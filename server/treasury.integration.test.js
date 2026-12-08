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
    "005_user_session_version.sql",
    "007_email_verification.sql",
    "008_unverified_demo.sql",
    "012_association_messages.sql",
    "013_treasury_corrections.sql",
    "014_members_composite_key.sql",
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

  try {
    let response = await fetch(`${baseUrl}/api/dashboard`, {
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
      }),
    });
    assert.equal(response.status, 201);
    const contribution = await response.json();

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
    assert.deepEqual(await response.json().then((body) => body.sources), {
      transactions: -10,
      contributions: 100,
      corrections: 0,
    });

    response = await fetch(`${baseUrl}/api/treasury/corrections`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${treasurerToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        memberId: member.id,
        contributionId: contribution.id,
        targetType: "member_balance",
        newAmount: 80,
        currency: "EUR",
        reason: "Erreur de report corrigée",
      }),
    });
    assert.equal(response.status, 201);
    const correction = await response.json();
    assert.equal(correction.before_amount, 100);
    assert.equal(correction.adjustment_amount, -20);
    assert.equal(correction.after_amount, 80);

    response = await fetch(`${baseUrl}/api/treasury/corrections`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${treasurerToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        memberId: otherMember.rows[0].id,
        targetType: "member_balance",
        newAmount: 1,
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
    assert.equal(unread.count, 1);
    assert.match(unread.messages[0].body, /Erreur de report corrigée/);

    response = await fetch(`${baseUrl}/api/dashboard`, {
      headers: { Authorization: `Bearer ${treasurerToken}` },
    });
    const dashboard = await response.json();
    assert.equal(dashboard.solde, 70);
    assert.deepEqual(dashboard.sources, {
      transactions: -10,
      contributions: 100,
      corrections: -20,
    });
  } finally {
    await new Promise((resolve) => server.close(resolve));
    pool.query = originalQuery;
    pool.connect = originalConnect;
    await db.close();
  }
});
