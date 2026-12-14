import test from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import fs from "node:fs/promises";
import { PGlite } from "@electric-sql/pglite";
import express from "express";
import { createRegistration } from "./registration.js";
import { app as api, pool as apiPool } from "./index.js";
import {
  SUBSCRIPTION_AMOUNT_CENTS,
  SUBSCRIPTION_CURRENCY,
  SUBSCRIPTION_INTERVAL,
  BANK_PARTNER_PACK_LABEL,
} from "./utils/noticePdf.js";

test("migrations PostgreSQL et activation des inscriptions démo et payante", async () => {
  process.env.JWT_SECRET = "test-only";
  const db = new PGlite();
  const root = new URL("../db/", import.meta.url);
  const schema = await fs.readFile(new URL("schema.sql", root), "utf8");
  const migrations = (await fs.readdir(new URL("migrations/", root))).filter((name) => name.endsWith(".sql")).sort();
  await db.exec(schema);
  for (const name of migrations.filter((name) => name < "007")) {
    await db.exec(await fs.readFile(new URL(`migrations/${name}`, root), "utf8"));
  }
  const oldAssociation = await db.query("INSERT INTO associations (name) VALUES ('Ancienne') RETURNING id");
  await db.query(
    "INSERT INTO users (association_id, login_id, email, password_hash) VALUES ($1, $2, $2, $3)",
    [oldAssociation.rows[0].id, "ancien@example.org", "hash"],
  );
  for (const name of migrations.filter((name) => name >= "007")) {
    const migration = await fs.readFile(new URL(`migrations/${name}`, root), "utf8");
    await db.exec(migration);
  }
  const oldUser = await db.query("SELECT email_verified_at, is_active FROM users WHERE login_id = $1", ["ancien@example.org"]);
  assert.ok(oldUser.rows[0].email_verified_at);
  assert.equal(oldUser.rows[0].is_active, true);

  const pool = {
    connect: async () => ({
      query: async (sql, params) => {
        const result = await db.query(sql, params);
        return result;
      },
      release() {},
    }),
  };
  const sent = [];
  let smtpFailure = false;
  const salt = Buffer.alloc(16, 1);
  const passwordHash = `pbkdf2-sha256$310000$${salt.toString("base64")}$${crypto.pbkdf2Sync("Strong1!", salt, 310000, 32, "sha256").toString("base64")}`;
  const registration = createRegistration({
    pool, hashPassword: async () => passwordHash,
    verifyPassword: async (value, hash) => value === "Strong1!" && hash === passwordHash,
    validSignupPassword: (value) => value === "Strong1!",
    createAccessToken: (user) => ({ accessToken: "session", associationId: user.association_id }),
    getMailConfig: () => ({ from: "sender@example.org", appUrl: "https://example.org", transport: { sendMail: async (mail) => {
      if (smtpFailure) throw new Error("SMTP unavailable");
      sent.push(mail);
    } } }),
  });
  const app = express();
  app.use(express.json(), registration.router);
  const server = app.listen(0, "127.0.0.1");
  await new Promise((resolve) => server.once("listening", resolve));
  const originalQuery = apiPool.query;
  const originalConnect = apiPool.connect;
  apiPool.query = (sql, params) => db.query(sql, params);
  apiPool.connect = pool.connect;
  const apiServer = api.listen(0, "127.0.0.1");
  await new Promise((resolve) => apiServer.once("listening", resolve));
  const post = (route, body) => fetch(`http://127.0.0.1:${server.address().port}${route}`, {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body),
  });
  const login = (email) => fetch(`http://127.0.0.1:${apiServer.address().port}/api/auth/login`, {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ loginId: email, password: "Strong1!" }),
  });
  try {
    const noticeResponse = await fetch(`http://127.0.0.1:${apiServer.address().port}/api/notice-pdf`);
    assert.equal(noticeResponse.status, 200);
    assert.equal(noticeResponse.headers.get("content-type"), "application/pdf");
    assert.match(noticeResponse.headers.get("content-disposition") || "", /Notice_Utilisation_Muziki\.pdf/);
    const noticeBuffer = Buffer.from(await noticeResponse.arrayBuffer());
    assert.equal(noticeBuffer.subarray(0, 5).toString(), "%PDF-");
    const pricingResponse = await fetch(`http://127.0.0.1:${apiServer.address().port}/api/stripe/pricing`);
    assert.equal(pricingResponse.status, 401);
    assert.deepEqual(
      { amountCents: SUBSCRIPTION_AMOUNT_CENTS, currency: SUBSCRIPTION_CURRENCY, interval: SUBSCRIPTION_INTERVAL },
      { amountCents: 799, currency: "eur", interval: "month" },
    );

    for (const demo of [true, false]) {
      const email = `${demo ? "demo" : "payant"}@example.org`;
      let response = await post("/signup", { email, password: "Strong1!", demo });
      assert.equal(response.status, 201);
      assert.equal("accessToken" in await response.json(), false);
      assert.match(sent.at(-1).text, /7,99 € \/ mois/);
      assert.match(sent.at(-1).text, /30 jours d'essai gratuit/);
      assert.match(sent.at(-1).text, /J\+1 à J\+7/);
      assert.match(sent.at(-1).text, /lecture seule/);
      assert.match(sent.at(-1).text, new RegExp(BANK_PARTNER_PACK_LABEL.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")));
      assert.ok(sent.at(-1).attachments.some((attachment) =>
        attachment.filename === "Notice_Utilisation_Muziki.pdf"
        && attachment.contentType === "application/pdf"
        && Buffer.isBuffer(attachment.content)
      ));
      const pending = await db.query(
        "SELECT is_active, email_verified_at FROM users WHERE email = $1", [email],
      );
      assert.equal(pending.rows[0].is_active, false);
      assert.equal(pending.rows[0].email_verified_at, null);
      const pendingToken = await db.query(
        "SELECT v.demo, v.token_hash FROM signup_verifications v JOIN users u ON u.id = v.user_id WHERE u.email = $1", [email],
      );
      assert.equal(pendingToken.rows[0].demo, demo);
      assert.equal(pendingToken.rows[0].token_hash.length, 64);
      assert.equal((await login(email)).status, 401);
      let token = sent.at(-1).text.match(/#verification=([A-Za-z0-9_-]+)/)[1];
      if (demo) {
        await db.query("UPDATE signup_verifications SET expires_at = NOW() - INTERVAL '1 second'");
        assert.equal((await post("/verify-email", { token, password: "Strong1!" })).status, 400);
        assert.equal((await post("/signup", { email, password: "Strong1!", demo })).status, 201);
        token = sent.at(-1).text.match(/#verification=([A-Za-z0-9_-]+)/)[1];
      }
      response = await post("/verify-email", { token, password: "wrong" });
      assert.equal(response.status, 400);
      response = await post("/verify-email", { token, password: "Strong1!" });
      assert.equal(response.status, 200);
      assert.equal((await response.json()).demo, demo);
      response = await post("/verify-email", { token, password: "Strong1!" });
      assert.equal(response.status, 400);
      await registration.sendPendingWelcome();
      const verified = await db.query("SELECT is_active, email_verified_at FROM users WHERE email = $1", [email]);
      assert.equal(verified.rows[0].is_active, true);
      assert.ok(verified.rows[0].email_verified_at);
      assert.equal((await login(email)).status, 200);
    }
    const jobs = await db.query("SELECT sent_at FROM welcome_mail_queue");
    assert.equal(jobs.rows.length, 2);
    assert.ok(jobs.rows.every((row) => row.sent_at));
    const subs = await db.query("SELECT count(*)::int AS count FROM subscriptions");
    assert.equal(subs.rows[0].count, 2);

    process.env.MUZIKI_INBOUND_WEBHOOK_SECRET = "test-inbound";
    process.env.MUZIKI_SUPPORT_ALIAS = "langevincom+support@gmail.com";
    process.env.MUZIKI_RELATION_ALIAS = "langevincom+relation@gmail.com";
    const apiBase = `http://127.0.0.1:${apiServer.address().port}`;
    const mail = { to: "langevincom+support@gmail.com", from: "demo@example.org", subject: "Bug", text: "Bonjour", messageId: "test-idempotence" };
    const webhook = (payload, secret) => fetch(`${apiBase}/api/super-admin/inbound-mail`, {
      method: "POST", headers: { "Content-Type": "application/json", ...(secret ? { "X-Muziki-Webhook-Secret": secret } : {}) },
      body: JSON.stringify(payload),
    });
    assert.equal((await webhook(mail)).status, 401);
    assert.equal((await webhook({ ...mail, to: "outside@example.org" }, "test-inbound")).status, 400);
    assert.equal((await webhook(mail, "test-inbound")).status, 201);
    const duplicate = await webhook(mail, "test-inbound");
    assert.equal(duplicate.status, 200);
    assert.equal((await duplicate.json()).duplicate, true);
    const tickets = await db.query("SELECT status, user_id FROM inbound_mail_tickets");
    assert.equal(tickets.rows.length, 1);
    assert.equal(tickets.rows[0].status, "draft");
    assert.ok(tickets.rows[0].user_id);
    const session = await (await login("demo@example.org")).json();
    const member = await db.query(
      `INSERT INTO members (association_id, first_name, last_name)
       VALUES ($1, 'Aline', 'Test') RETURNING id`,
      [session.associationId],
    );
    await db.query(
      `INSERT INTO contributions
         (association_id, member_id, amount, currency, payment_method, contribution_year)
       VALUES ($1, $2, 100, 'EUR', 'type:mensuelle;mode:especes', EXTRACT(YEAR FROM NOW())::INTEGER)`,
      [session.associationId, member.rows[0].id],
    );
    await db.query(
      `INSERT INTO users
         (association_id, login_id, email, password_hash, role, is_active, email_verified_at)
       VALUES ($1, 'tresorier@example.org', 'tresorier@example.org', $2, 'tresorier', TRUE, NOW())`,
      [session.associationId, passwordHash],
    );
    const treasurerSession = await (await login("tresorier@example.org")).json();
    const correctionPayload = {
      memberId: member.rows[0].id,
      targetType: "member_balance",
      adjustment: -10,
      currency: "EUR",
      reason: "Erreur de saisie corrigée",
      authorName: "Trésorier Test",
    };
    assert.equal((await fetch(`${apiBase}/api/treasury/corrections`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${session.accessToken}` },
      body: JSON.stringify(correctionPayload),
    })).status, 403);
    assert.equal((await fetch(`${apiBase}/api/treasury/corrections`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${treasurerSession.accessToken}`,
      },
      body: JSON.stringify({ ...correctionPayload, reason: "" }),
    })).status, 400);
    const correctionResponse = await fetch(`${apiBase}/api/treasury/corrections`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${treasurerSession.accessToken}`,
      },
      body: JSON.stringify(correctionPayload),
    });
    assert.equal(correctionResponse.status, 201);
    const correction = await correctionResponse.json();
    assert.equal(correction.before_amount, 100);
    assert.equal(correction.adjustment_amount, -10);
    assert.equal(correction.after_amount, 90);
    const presidentSession = await (await login("demo@example.org")).json();
    const presidentHeaders = { Authorization: `Bearer ${presidentSession.accessToken}` };
    const presidentMessages = await (await fetch(`${apiBase}/api/messages/unread`, {
      headers: presidentHeaders,
    })).json();
    assert.equal(presidentMessages.count, 1);
    assert.match(presidentMessages.messages[0].body, /Rectification du solde membre/);
    assert.match(presidentMessages.messages[0].body, /-10\.00 EUR/);
    assert.match(presidentMessages.messages[0].body, /Erreur de saisie corrigée/);
    assert.equal((await fetch(`${apiBase}/api/messages/read`, {
      method: "POST",
      headers: { "Content-Type": "application/json", ...presidentHeaders },
      body: JSON.stringify({ messageIds: [presidentMessages.messages[0].id] }),
    })).status, 200);
    const presidentUnreadAfterRead = await (await fetch(`${apiBase}/api/messages/unread`, {
      headers: presidentHeaders,
    })).json();
    assert.equal(presidentUnreadAfterRead.count, 0);

    const queue = () => fetch(`${apiBase}/api/super-admin/tickets`, { headers: { Authorization: `Bearer ${session.accessToken}` } });
    assert.equal((await queue()).status, 403);
    await db.query("UPDATE users SET role = 'super_admin' WHERE email = $1", ["demo@example.org"]);
    const superAdminLogin = await login("demo@example.org");
    assert.equal(superAdminLogin.status, 200);
    const superAdminSession = await superAdminLogin.json();
    assert.equal(superAdminSession.role, "super_admin");
    assert.equal(superAdminSession.associationId, session.associationId);
    assert.equal((await queue()).status, 200);

    assert.equal((await post("/signup", { email: "attente@example.org", password: "Strong1!", demo: true })).status, 201);
    smtpFailure = true;
    assert.equal((await post("/signup", { email: "attente@example.org", password: "Strong1!", demo: true })).status, 502);
    const pendingAfterFailure = await db.query("SELECT is_active, unverified_demo FROM users WHERE email = $1", ["attente@example.org"]);
    assert.deepEqual(pendingAfterFailure.rows[0], { is_active: false, unverified_demo: false });
    let response = await post("/signup", { email: "echec@example.org", password: "Strong1!", demo: true });
    assert.equal(response.status, 201);
    assert.equal((await response.json()).unverifiedDemo, true);
    let fallback = await db.query("SELECT is_active, email_verified_at, unverified_demo FROM users WHERE email = $1", ["echec@example.org"]);
    assert.deepEqual(fallback.rows[0], { is_active: true, email_verified_at: null, unverified_demo: true });
    assert.equal((await login("echec@example.org")).status, 200);
    assert.equal((await post("/signup", { email: "payant@example.org", password: "Strong1!", demo: true })).status, 409);
    smtpFailure = false;
    response = await post("/signup", { email: "echec@example.org", password: "Strong1!", demo: true });
    assert.equal(response.status, 201);
    const laterToken = sent.at(-1).text.match(/#verification=([A-Za-z0-9_-]+)/)[1];
    response = await post("/verify-email", { token: laterToken, password: "Strong1!" });
    assert.equal(response.status, 200);
    fallback = await db.query("SELECT is_active, email_verified_at, unverified_demo FROM users WHERE email = $1", ["echec@example.org"]);
    assert.ok(fallback.rows[0].email_verified_at);
    assert.equal(fallback.rows[0].unverified_demo, false);
    const subsForFallback = await db.query("SELECT COUNT(*)::int AS count FROM subscriptions WHERE association_id = (SELECT association_id FROM users WHERE email = $1)", ["echec@example.org"]);
    assert.equal(subsForFallback.rows[0].count, 1);

    process.env.MUZIKI_PUBLIC_APP_URL = "http://localhost:5173";
    const signup = (headers = {}, email = "apercu@example.org", demo = true) => fetch(`${apiBase}/api/auth/signup`, {
      method: "POST", headers: { "Content-Type": "application/json", ...headers },
      body: JSON.stringify({ email, password: "Google-Abcd_123", demo }),
    });
    process.env.MUZIKI_MAIL_MODE = "smtp";
    delete process.env.MUZIKI_SMTP_HOST;
    delete process.env.MUZIKI_SMTP_USER;
    delete process.env.MUZIKI_SMTP_PASSWORD;
    const notConfigured = await signup({}, "sans-smtp@example.org");
    assert.equal(notConfigured.status, 201);
    const demoData = await notConfigured.json();
    assert.equal(demoData.unverifiedDemo, true);
    assert.ok(demoData.accessToken);
    const demoUser = await db.query("SELECT is_active, email_verified_at, unverified_demo FROM users WHERE email = $1", ["sans-smtp@example.org"]);
    assert.deepEqual(demoUser.rows[0], { is_active: true, email_verified_at: null, unverified_demo: true });
    const authHeaders = { Authorization: `Bearer ${demoData.accessToken}` };
    assert.equal((await fetch(`${apiBase}/api/association/settings`, { headers: authHeaders })).status, 200);
    assert.equal((await fetch(`${apiBase}/api/auth/login`, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ loginId: "sans-smtp@example.org", password: "Google-Abcd_123" }),
    })).status, 200);
    const wrongPassword = await fetch(`${apiBase}/api/auth/signup`, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: "sans-smtp@example.org", password: "Wrong-Abcd_123", demo: true }),
    });
    assert.equal(wrongPassword.status, 409);
    assert.equal((await signup({}, "sans-smtp@example.org")).status, 503);
    const paidNotConfigured = await signup({}, "payant-sans-smtp@example.org", false);
    assert.equal(paidNotConfigured.status, 503);
    const notConfiguredData = await paidNotConfigured.json();
    assert.equal(notConfiguredData.code, "MAIL_NOT_CONFIGURED");
    assert.match(notConfiguredData.error, /inscription n'a pas été effectuée/);
    assert.equal((await db.query("SELECT COUNT(*)::int AS count FROM users WHERE email = 'payant-sans-smtp@example.org'")).rows[0].count, 0);
    process.env.MUZIKI_MAIL_MODE = "preview";
    process.env.NODE_ENV = "production";
    assert.equal((await signup()).status, 503);
    process.env.NODE_ENV = "test";
    assert.equal((await signup({ "X-Forwarded-For": "203.0.113.1" })).status, 403);
    const preview = await signup();
    assert.equal(preview.status, 201);
    const previewData = await preview.json();
    assert.equal(previewData.preview, true);
    const previewToken = new URL(previewData.verificationUrl).hash.split("=")[1];
    const pendingPreview = await db.query(
      `SELECT u.is_active, v.token_hash FROM users u JOIN signup_verifications v ON v.user_id = u.id WHERE u.email = $1`,
      ["apercu@example.org"],
    );
    assert.equal(pendingPreview.rows[0].is_active, false);
    assert.equal(pendingPreview.rows[0].token_hash, crypto.createHash("sha256").update(previewToken).digest("hex"));
    const previewVerification = await fetch(`${apiBase}/api/auth/verify-email`, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ token: previewToken, password: "Google-Abcd_123" }),
    });
    assert.equal(previewVerification.status, 200);
    const chromeLogin = await fetch(`${apiBase}/api/auth/login`, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ loginId: "apercu@example.org", password: "Google-Abcd_123" }),
    });
    assert.equal(chromeLogin.status, 200);
  } finally {
    await new Promise((resolve) => server.close(resolve));
    await new Promise((resolve) => apiServer.close(resolve));
    apiPool.query = originalQuery;
    apiPool.connect = originalConnect;
    await apiPool.end();
    await db.close();
  }
});
