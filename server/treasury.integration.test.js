import assert from "node:assert/strict";
import crypto from "node:crypto";
import fs from "node:fs/promises";
import test from "node:test";
import { PGlite } from "@electric-sql/pglite";
import { app, pool } from "./index.js";

function accessToken(user, associationId, role) {
  const payload = {
    sub: user,
    association_id: associationId,
    role,
    session_version: 0,
    iat: Math.floor(Date.now() / 1000),
    exp: Math.floor(Date.now() / 1000) + 3600,
  };
  const encode = (value) => Buffer.from(value).toString("base64url");
  const unsigned = `${encode(JSON.stringify({ alg: "HS256", typ: "JWT" }))}.${encode(JSON.stringify(payload))}`;
  const signature = crypto.createHmac("sha256", process.env.JWT_SECRET).update(unsigned).digest("base64url");
  return `${unsigned}.${signature}`;
}

test("treasury is association-scoped and corrections stay atomic with notifications", async () => {
  process.env.JWT_SECRET = "treasury-test-secret";
  const db = new PGlite();
  const root = new URL("../db/", import.meta.url);
  await db.exec(await fs.readFile(new URL("schema.sql", root), "utf8"));
  for (const migration of [
    "004_association_settings.sql",
    "005_user_session_version.sql",
    "007_email_verification.sql",
    "008_unverified_demo.sql",
    "012_association_messages.sql",
    "013_treasury_corrections.sql",
    "014_members_composite_key.sql",
    "015_cash_cheques.sql",
    "016_encaissement_context.sql",
    "017_member_messaging.sql",
    "018_message_recipients.sql",
    "021_remove_bank_statement_imports.sql",
    "022_member_reminders.sql",
    "023_bank_accounts.sql",
    "024_association_currency_sync.sql",
  ]) {
    await db.exec(await fs.readFile(new URL(`migrations/${migration}`, root), "utf8"));
  }

  const association = await db.query(
    "INSERT INTO associations (name) VALUES ('Association test') RETURNING id",
  );
  const otherAssociation = await db.query(
    "INSERT INTO associations (name) VALUES ('Autre association') RETURNING id",
  );
  const associationId = association.rows[0].id;
  const otherAssociationId = otherAssociation.rows[0].id;
  await db.query(
    "INSERT INTO subscriptions (association_id, status) VALUES ($1, 'trialing'), ($2, 'trialing')",
    [associationId, otherAssociationId],
  );
  const treasurer = await db.query(
    `INSERT INTO users
       (association_id, login_id, email, password_hash, role, is_active, email_verified_at)
     VALUES ($1, 'tresorier@test.invalid', 'tresorier@test.invalid', 'unused',
             'tresorier', TRUE, NOW())
     RETURNING id`,
    [associationId],
  );
  const president = await db.query(
    `INSERT INTO users
       (association_id, login_id, email, password_hash, role, is_active, email_verified_at)
     VALUES ($1, 'president@test.invalid', 'president@test.invalid', 'unused',
             'president', TRUE, NOW())
     RETURNING id`,
    [associationId],
  );
  const otherMember = await db.query(
    `INSERT INTO members (association_id, first_name, last_name)
     VALUES ($1, 'Autre', 'Membre') RETURNING id`,
    [otherAssociationId],
  );
  const memberUserA = await db.query(
    `INSERT INTO users
       (association_id, login_id, email, password_hash, role, is_active, email_verified_at)
     VALUES ($1, 'membre.a@test.invalid', 'membre.a@test.invalid', 'unused',
             'member', TRUE, NOW())
     RETURNING id`,
    [associationId],
  );
  const memberUserB = await db.query(
    `INSERT INTO users
       (association_id, login_id, email, password_hash, role, is_active, email_verified_at)
     VALUES ($1, 'membre.b@test.invalid', 'membre.b@test.invalid', 'unused',
             'member', TRUE, NOW())
     RETURNING id`,
    [associationId],
  );
  const secretary = await db.query(
    `INSERT INTO users
       (association_id, login_id, email, password_hash, role, is_active, email_verified_at)
     VALUES ($1, 'secretaire@test.invalid', 'secretaire@test.invalid', 'unused',
             'secretaire', TRUE, NOW())
     RETURNING id`,
    [associationId],
  );
  const memberA = await db.query(
    `INSERT INTO members (association_id, first_name, last_name, email, member_login)
     VALUES ($1, 'Membre', 'Alpha', 'membre.a@test.invalid', 'membre.a')
     RETURNING id`,
    [associationId],
  );
  const memberB = await db.query(
    `INSERT INTO members (association_id, first_name, last_name, email, member_login)
     VALUES ($1, 'Membre', 'Bravo', 'membre.b@test.invalid', 'membre.b')
     RETURNING id`,
    [associationId],
  );

  const originalQuery = pool.query;
  const originalConnect = pool.connect;
  const connect = async () => ({ query: (sql, params) => db.query(sql, params), release() {} });
  pool.query = (sql, params) => db.query(sql, params);
  pool.connect = connect;
  const server = app.listen(0, "127.0.0.1");
  await new Promise((resolve) => server.once("listening", resolve));
  const baseUrl = `http://127.0.0.1:${server.address().port}`;
  const treasurerToken = accessToken(treasurer.rows[0].id, associationId, "tresorier");
  const presidentToken = accessToken(president.rows[0].id, associationId, "president");
  const memberAToken = accessToken(memberUserA.rows[0].id, associationId, "member");
  const memberBToken = accessToken(memberUserB.rows[0].id, associationId, "member");
  const secretaryToken = accessToken(secretary.rows[0].id, associationId, "secretaire");

  try {
    let response;
    for (const [method, path] of [
      ["GET", "/api/banking/reference"],
      ["PUT", "/api/banking/reference"],
      ["DELETE", "/api/banking/reference"],
      ["POST", "/api/banking/import"],
    ]) {
      response = await fetch(`${baseUrl}${path}`, {
        method,
        headers: {
          Authorization: `Bearer ${treasurerToken}`,
          "Content-Type": "application/json",
        },
      });
      assert.equal(response.status, 404);
    }

    response = await fetch(`${baseUrl}/api/dashboard`, {
      headers: { Authorization: `Bearer ${treasurerToken}` },
    });
    assert.equal(response.status, 200);
    assert.equal((await response.json()).solde, 0);

    response = await fetch(`${baseUrl}/api/members`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${treasurerToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ prenom: "Aline", nom: "Test", devise: "EUR" }),
    });
    assert.equal(response.status, 201);
    const member = await response.json();

    response = await fetch(`${baseUrl}/api/messages`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${memberAToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        channel: "inter_members",
        recipientType: "member",
        recipientId: memberB.rows[0].id,
        body: "Message privé entre membres",
      }),
    });
    assert.equal(response.status, 201);
    const privateMessage = await response.json();

    response = await fetch(`${baseUrl}/api/messages/reminder`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${presidentToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        recipientId: memberA.rows[0].id,
        amount: 20,
        currency: "EUR",
        reasonCode: "cotisation_retard",
        body: "Rappel interne Muziki pour Membre,\n\nVotre cotisation est en retard.",
      }),
    });
    assert.equal(response.status, 201);
    const reminder = await response.json();
    assert.equal(reminder.channel, "inter_members");
    assert.equal(reminder.recipient_id, memberA.rows[0].id);
    assert.equal(reminder.reminder.reason_code, "cotisation_retard");
    assert.match(reminder.body, /Rappel interne Muziki/);

    response = await fetch(`${baseUrl}/api/messages/reminder`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${presidentToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        recipientId: memberA.rows[0].id,
        amount: 20,
        currency: "EUR",
        reasonCode: "cotisation_retard",
      }),
    });
    assert.equal(response.status, 409);
    assert.equal((await response.json()).duplicate, true);

    response = await fetch(`${baseUrl}/api/messages/reminders?recipientId=${memberA.rows[0].id}`, {
      headers: { Authorization: `Bearer ${presidentToken}` },
    });
    assert.equal(response.status, 200);
    const reminderHistory = await response.json();
    assert.equal(reminderHistory.length, 1);
    assert.equal(reminderHistory[0].recipient_id, memberA.rows[0].id);
    assert.equal(reminderHistory[0].reason_code, "cotisation_retard");

    response = await fetch(`${baseUrl}/api/messages/reminders?recipientId=${memberA.rows[0].id}`, {
      headers: { Authorization: `Bearer ${memberAToken}` },
    });
    assert.equal(response.status, 403);

    response = await fetch(`${baseUrl}/api/messages/reminder`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${memberAToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        recipientId: memberB.rows[0].id,
        amount: 20,
        currency: "EUR",
        reasonCode: "rappel_echeance",
      }),
    });
    assert.equal(response.status, 403);

    response = await fetch(`${baseUrl}/api/messages/unread`, {
      headers: { Authorization: `Bearer ${memberBToken}` },
    });
    assert.equal((await response.json()).count, 1);

    response = await fetch(`${baseUrl}/api/messages/recipients`, {
      headers: { Authorization: `Bearer ${memberAToken}` },
    });
    const recipients = await response.json();
    assert.ok(recipients.some((recipient) => recipient.id === treasurer.rows[0].id && recipient.role === "tresorier"));
    assert.ok(recipients.some((recipient) => recipient.id === secretary.rows[0].id && recipient.role === "secretaire"));
    assert.ok(recipients.some((recipient) => recipient.id === president.rows[0].id && recipient.role === "president"));
    assert.ok(!recipients.some((recipient) => recipient.id === memberA.rows[0].id));

    response = await fetch(`${baseUrl}/api/messages`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${memberAToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        channel: "inter_members",
        recipientType: "member",
        recipientId: treasurer.rows[0].id,
        body: "Message direct au Trésorier",
      }),
    });
    assert.equal(response.status, 201);

    response = await fetch(`${baseUrl}/api/messages/unread`, {
      headers: { Authorization: `Bearer ${treasurerToken}` },
    });
    assert.equal((await response.json()).count, 1);

    response = await fetch(`${baseUrl}/api/messages?channel=inter_members&peerId=${memberA.rows[0].id}`, {
      headers: { Authorization: `Bearer ${memberBToken}` },
    });
    const memberThread = await response.json();
    assert.equal(memberThread.length, 1);
    assert.equal(memberThread[0].id, privateMessage.id);
    assert.equal(memberThread[0].is_mine, false);

    response = await fetch(`${baseUrl}/api/messages/read`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${memberBToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ messageIds: [privateMessage.id] }),
    });
    assert.equal(response.status, 200);

    response = await fetch(`${baseUrl}/api/messages/unread`, {
      headers: { Authorization: `Bearer ${memberBToken}` },
    });
    assert.equal((await response.json()).count, 0);

    response = await fetch(`${baseUrl}/api/messages?channel=inter_members&peerId=${memberB.rows[0].id}`, {
      headers: { Authorization: `Bearer ${memberAToken}` },
    });
    const readByRecipient = await response.json();
    assert.equal(readByRecipient[0].is_read, true);

    response = await fetch(`${baseUrl}/api/messages`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${memberAToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        channel: "inter_members",
        recipientType: "member",
        recipientId: otherMember.rows[0].id,
        body: "Tentative inter-association",
      }),
    });
    assert.equal(response.status, 403);

    response = await fetch(`${baseUrl}/api/messages`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${memberAToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        channel: "inter_members",
        recipientType: "member",
        recipientId: president.rows[0].id,
        body: "Demande adressée au bureau",
      }),
    });
    assert.equal(response.status, 201);

    response = await fetch(`${baseUrl}/api/messages`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${memberAToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        channel: "inter_members",
        recipientType: "member",
        recipientId: secretary.rows[0].id,
        body: "Message direct au Secrétaire",
      }),
    });
    assert.equal(response.status, 201);

    response = await fetch(`${baseUrl}/api/messages/unread`, {
      headers: { Authorization: `Bearer ${secretaryToken}` },
    });
    assert.equal((await response.json()).count, 1);

    response = await fetch(`${baseUrl}/api/cotisations`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${presidentToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ memberId: member.id, montant: 1, devise: "EUR", mode: "especes" }),
    });
    assert.equal(response.status, 403);

    response = await fetch(`${baseUrl}/api/cotisations`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${treasurerToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        memberId: member.id,
        montant: 100,
        devise: "EUR",
        mode: "especes",
        annee: 2025,
        encaissement_at: "2025-12-08T09:35:00.000Z",
        paymentContext: "Autre (préciser)",
        paymentContextDetail: "Recette de la kermesse",
      }),
    });
    assert.equal(response.status, 201);
    const contribution = await response.json();
    assert.equal(contribution.paymentLocation, "cash");
    assert.equal(contribution.settlementStatus, "available");
    assert.ok(contribution.receiptReference);
    assert.equal(contribution.encaissementAt, "2025-12-08T09:35:00.000Z");
    assert.equal(contribution.annee, 2025);
    assert.equal(contribution.paymentContextDetail, "Recette de la kermesse");

    response = await fetch(`${baseUrl}/api/depenses`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${treasurerToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ motif: "Fournitures", montant: 10, devise: "EUR" }),
    });
    assert.equal(response.status, 201);

    response = await fetch(`${baseUrl}/api/dashboard`, {
      headers: { Authorization: `Bearer ${treasurerToken}` },
    });
    let dashboard = await response.json();
    assert.deepEqual(dashboard.sources, {
      transactions: -10,
      contributions: 100,
      corrections: 0,
    });
    assert.equal(dashboard.compteCourant, -10);
    assert.equal(dashboard.caisseEspeces, 100);
    assert.equal(dashboard.chequesEnPortefeuille, 0);
    assert.equal(dashboard.tresorerieTotal, 90);

    response = await fetch(`${baseUrl}/api/cotisations`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${treasurerToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        memberId: member.id,
        montant: 40,
        devise: "EUR",
        mode: "cheque",
      }),
    });
    assert.equal(response.status, 400);

    response = await fetch(`${baseUrl}/api/cotisations`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${treasurerToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        memberId: member.id,
        montant: 40,
        devise: "EUR",
        mode: "cheque",
        chequeNumber: "CHQ-0001",
        bankName: "Banque test",
        chequeHolder: "Aline Test",
        chequeDate: "2026-12-08",
      }),
    });
    assert.equal(response.status, 201);
    const cheque = await response.json();
    assert.equal(cheque.settlementStatus, "pending");

    response = await fetch(`${baseUrl}/api/dashboard`, {
      headers: { Authorization: `Bearer ${treasurerToken}` },
    });
    dashboard = await response.json();
    assert.equal(dashboard.caisseEspeces, 100);
    assert.equal(dashboard.chequesEnPortefeuille, 40);
    assert.equal(dashboard.tresorerieTotal, 130);

    response = await fetch(`${baseUrl}/api/cotisations/${cheque.id}/reject`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${treasurerToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ reason: "Provision insuffisante" }),
    });
    assert.equal(response.status, 200);

    response = await fetch(`${baseUrl}/api/treasury/corrections`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${treasurerToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        memberId: member.id,
        contributionId: cheque.id,
        targetType: "financial_entry",
        operation: "add",
        amount: 1,
        currency: "EUR",
        reason: "Tentative sur chèque rejeté",
      }),
    });
    assert.equal(response.status, 409);

    response = await fetch(`${baseUrl}/api/cotisations/${contribution.id}/deposit`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${treasurerToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ reference: "Bordereau 2026-001" }),
    });
    assert.equal(response.status, 200);

    response = await fetch(`${baseUrl}/api/dashboard`, {
      headers: { Authorization: `Bearer ${treasurerToken}` },
    });
    dashboard = await response.json();
    assert.equal(dashboard.compteCourant, 90);
    assert.equal(dashboard.caisseEspeces, 0);
    assert.equal(dashboard.chequesEnPortefeuille, 0);
    assert.equal(dashboard.tresorerieTotal, 90);

    response = await fetch(`${baseUrl}/api/cotisations`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${treasurerToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        memberId: member.id,
        montant: 20,
        devise: "EUR",
        mode: "cheque",
        chequeNumber: "CHQ-0002",
        bankName: "Banque test",
        chequeHolder: "Aline Test",
        chequeDate: "2026-12-08",
      }),
    });
    assert.equal(response.status, 201);
    const depositedCheque = await response.json();

    response = await fetch(`${baseUrl}/api/cotisations/${depositedCheque.id}/deposit`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${treasurerToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ reference: "Bordereau 2026-002" }),
    });
    assert.equal(response.status, 200);

    response = await fetch(`${baseUrl}/api/dashboard`, {
      headers: { Authorization: `Bearer ${treasurerToken}` },
    });
    dashboard = await response.json();
    assert.equal(dashboard.compteCourant, 110);
    assert.equal(dashboard.caisseEspeces, 0);
    assert.equal(dashboard.chequesEnPortefeuille, 0);
    assert.equal(dashboard.tresorerieTotal, 110);

    response = await fetch(`${baseUrl}/api/treasury/corrections`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${treasurerToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        memberId: member.id,
        targetType: "member_balance",
        operation: "add",
        amount: 10,
        currency: "EUR",
        reason: "Ajout documenté",
      }),
    });
    assert.equal(response.status, 201);
    const correction = await response.json();
    assert.equal(correction.before_amount, 120);
    assert.equal(correction.adjustment_amount, 10);
    assert.equal(correction.after_amount, 130);

    response = await fetch(`${baseUrl}/api/treasury/corrections`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${treasurerToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        memberId: member.id,
        targetType: "member_balance",
        operation: "remove",
        amount: 30,
        currency: "EUR",
        reason: "Retrait documenté",
      }),
    });
    assert.equal(response.status, 201);
    const removal = await response.json();
    assert.equal(removal.adjustment_amount, -30);
    assert.equal(removal.after_amount, 100);

    response = await fetch(`${baseUrl}/api/treasury/corrections`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${treasurerToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        memberId: otherMember.rows[0].id,
        targetType: "member_balance",
        operation: "add",
        amount: 1,
        currency: "EUR",
        reason: "Tentative inter-association",
      }),
    });
    assert.equal(response.status, 404);

    response = await fetch(`${baseUrl}/api/messages/unread`, {
      headers: { Authorization: `Bearer ${presidentToken}` },
    });
    assert.equal(response.status, 200);
    const unread = await response.json();
    assert.equal(unread.count, 3);
    assert.match(unread.messages.map((message) => message.body).join("\n"), /Demande adressée au bureau/);
    assert.match(unread.messages.map((message) => message.body).join("\n"), /Ajout documenté/);
    assert.match(unread.messages.map((message) => message.body).join("\n"), /Retrait documenté/);

    response = await fetch(`${baseUrl}/api/dashboard`, {
      headers: { Authorization: `Bearer ${treasurerToken}` },
    });
    dashboard = await response.json();
    assert.equal(dashboard.solde, 90);
    assert.deepEqual(dashboard.sources, {
      transactions: -10,
      contributions: 120,
      corrections: -20,
    });

    response = await fetch(`${baseUrl}/api/treasury/bank-accounts/compte_courant/opening-balance`, {
      method: "PUT",
      headers: {
        Authorization: `Bearer ${memberAToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ amount: 50, reason: "Reprise autorisée uniquement au bureau" }),
    });
    assert.equal(response.status, 403);

    response = await fetch(`${baseUrl}/api/treasury/transfers`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${secretaryToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        fromAccountCode: "compte_courant",
        toAccountCode: "compte_epargne",
        amount: 1,
        reason: "Tentative interdite au Secrétaire",
      }),
    });
    assert.equal(response.status, 403);

    response = await fetch(`${baseUrl}/api/treasury/bank-accounts/compte_courant/opening-balance`, {
      method: "PUT",
      headers: {
        Authorization: `Bearer ${treasurerToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ amount: 50, reason: "court" }),
    });
    assert.equal(response.status, 400);

    for (const [accountCode, amount] of [
      ["compte_courant", 50],
      ["compte_epargne", 20],
    ]) {
      response = await fetch(`${baseUrl}/api/treasury/bank-accounts/${accountCode}/opening-balance`, {
        method: "PUT",
        headers: {
          Authorization: `Bearer ${treasurerToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ amount, reason: `Reprise validée sur relevé pour ${accountCode}` }),
      });
      assert.equal(response.status, 200);
    }

    response = await fetch(`${baseUrl}/api/treasury/transfers`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${treasurerToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        fromAccountCode: "compte_courant",
        toAccountCode: "compte_epargne",
        amount: 60,
        reason: "Placement de la trésorerie excédentaire",
      }),
    });
    assert.equal(response.status, 201);

    response = await fetch(`${baseUrl}/api/treasury/transfers`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${treasurerToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        fromAccountCode: "compte_epargne",
        toAccountCode: "compte_courant",
        amount: 1000,
        reason: "Tentative de virement supérieur au solde",
      }),
    });
    assert.equal(response.status, 409);

    response = await fetch(`${baseUrl}/api/dashboard`, {
      headers: { Authorization: `Bearer ${treasurerToken}` },
    });
    dashboard = await response.json();
    assert.equal(dashboard.compteCourant, 80);
    assert.equal(dashboard.soldeEpargne, 80);
    assert.equal(dashboard.tresorerieTotal, 160);

    response = await fetch(`${baseUrl}/api/cotisations`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${treasurerToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        memberId: member.id,
        montant: 10,
        devise: "EUR",
        mode: "virement",
        bankAccountCode: "compte_epargne",
      }),
    });
    assert.equal(response.status, 201);

    response = await fetch(`${baseUrl}/api/depenses`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${treasurerToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        motif: "Frais bancaires épargne",
        montant: 2,
        devise: "EUR",
        bankAccountCode: "compte_epargne",
      }),
    });
    assert.equal(response.status, 201);

    response = await fetch(`${baseUrl}/api/dashboard`, {
      headers: { Authorization: `Bearer ${treasurerToken}` },
    });
    dashboard = await response.json();
    assert.equal(dashboard.compteCourant, 80);
    assert.equal(dashboard.soldeEpargne, 88);
    assert.equal(dashboard.sources.contributions, 130);
    assert.equal(dashboard.sources.corrections, -20);

    response = await fetch(`${baseUrl}/api/treasury/bank-audit`, {
      headers: { Authorization: `Bearer ${presidentToken}` },
    });
    assert.equal(response.status, 200);
    const bankAudit = await response.json();
    assert.equal(bankAudit.filter((entry) => entry.action === "SOLDE_INITIAL_REPRISE").length, 2);
    assert.equal(bankAudit.filter((entry) => entry.action === "VIREMENT_INTERNE").length, 1);
    assert.equal(bankAudit.filter((entry) => entry.action === "RECTIFICATION_TRESORERIE").length, 2);
  } finally {
    await new Promise((resolve) => server.close(resolve));
    pool.query = originalQuery;
    pool.connect = originalConnect;
    await db.close();
  }
});
