import test from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import express from "express";
import nodemailer from "nodemailer";
import { createRegistration, mailConfig } from "./registration.js";

test("configuration Gmail : STARTTLS sur 587 et TLS direct sur 465", () => {
  const keys = ["MUZIKI_SMTP_HOST", "MUZIKI_SMTP_PORT", "MUZIKI_SMTP_USER", "MUZIKI_SMTP_PASSWORD", "MUZIKI_MAIL_FROM", "MUZIKI_PUBLIC_APP_URL", "MUZIKI_MAIL_MODE"];
  const previous = Object.fromEntries(keys.map((key) => [key, process.env[key]]));
  try {
    Object.assign(process.env, {
      MUZIKI_SMTP_HOST: "smtp.gmail.com",
      MUZIKI_SMTP_USER: "langevincom@gmail.com",
      MUZIKI_SMTP_PASSWORD: "abcdefghijklmnop",
      MUZIKI_MAIL_FROM: "langevincom@gmail.com",
      MUZIKI_PUBLIC_APP_URL: "https://muzikigo.onrender.com",
      MUZIKI_MAIL_MODE: "smtp",
    });
    for (const [port, secure, requireTLS] of [["587", false, true], ["465", true, false]]) {
      process.env.MUZIKI_SMTP_PORT = port;
      const { transport } = mailConfig();
      assert.equal(transport.options.host, "smtp.gmail.com");
      assert.equal(transport.options.port, Number(port));
      assert.equal(transport.options.secure, secure);
      assert.equal(transport.options.requireTLS, requireTLS);
    }
    delete process.env.MUZIKI_SMTP_PASSWORD;
    assert.throws(() => mailConfig(), /MUZIKI_SMTP_PASSWORD/);
  } finally {
    for (const key of keys) {
      if (previous[key] === undefined) delete process.env[key];
      else process.env[key] = previous[key];
    }
  }
});

test("relais Gmail HTTPS : POST JSON, ok requis, sans SMTP", async () => {
  const keys = ["MUZIKI_GMAIL_WEBHOOK_URL", "MUZIKI_GMAIL_WEBHOOK_TOKEN", "MUZIKI_PUBLIC_APP_URL", "MUZIKI_MAIL_MODE", "MUZIKI_SMTP_HOST"];
  const previous = Object.fromEntries(keys.map((key) => [key, process.env[key]]));
  const realFetch = globalThis.fetch;
  try {
    delete process.env.MUZIKI_SMTP_HOST;
    Object.assign(process.env, {
      MUZIKI_GMAIL_WEBHOOK_URL: "https://script.example.test/exec",
      MUZIKI_GMAIL_WEBHOOK_TOKEN: "t0ken",
      MUZIKI_PUBLIC_APP_URL: "https://muzikigo.onrender.com",
      MUZIKI_MAIL_MODE: "smtp",
    });
    const calls = [];
    let reply = { ok: true };
    globalThis.fetch = async (url, init) => { calls.push({ url, init }); return { ok: true, status: 200, json: async () => reply }; };
    const { transport } = mailConfig();
    await transport.sendMail({ from: "a@b.fr", to: "x@y.fr", subject: "S", text: "T", html: '<img src="cid:muziki-logo">' });
    const body = JSON.parse(calls[0].init.body);
    assert.equal(calls[0].init.method, "POST");
    assert.equal(calls[0].init.headers["Content-Type"], "text/plain;charset=utf-8");
    assert.equal(body.token, "t0ken");
    assert.equal(body.fromName, "Muziki");
    assert.match(body.html, /muzikigo\.onrender\.com\/logo\.png/);
    reply = { ok: false, error: "x" };
    await assert.rejects(() => transport.sendMail({ to: "x@y.fr", subject: "S", text: "T" }), /Relais Gmail/);
    delete process.env.MUZIKI_GMAIL_WEBHOOK_TOKEN;
    assert.throws(() => mailConfig(), /MUZIKI_GMAIL_WEBHOOK_TOKEN/);
  } finally {
    globalThis.fetch = realFetch;
    for (const key of keys) {
      if (previous[key] === undefined) delete process.env[key];
      else process.env[key] = previous[key];
    }
  }
});

test("la file vide ne dépend pas de la configuration SMTP", async () => {
  let checked = false;
  const registration = createRegistration({
    pool: { connect: async () => ({
      query: async (sql) => sql.includes("SELECT q.user_id") ? { rowCount: 0, rows: [] } : {},
      release() {},
    }) },
    getMailConfig: () => { checked = true; throw new Error("SMTP indisponible"); },
  });
  await registration.sendPendingWelcome();
  assert.equal(checked, false);
});

test("inscription, renouvellement, activation unique et reprise de l'e-mail de bienvenue", async () => {
  process.env.JWT_SECRET = "test-only";
  const state = { user: null, verification: null, subscription: 0, welcome: null };
  let smtpFailure = false;
  const sent = [];
  const pool = {
    async connect() {
      return {
        async query(sql, params = []) {
          if (["BEGIN", "COMMIT", "ROLLBACK"].includes(sql)) return {};
          if (sql.includes("FROM users WHERE LOWER(login_id)")) {
            return { rowCount: state.user ? 1 : 0, rows: state.user ? [state.user] : [] };
          }
          if (sql.startsWith("INSERT INTO associations")) return { rows: [{ id: "association" }] };
          if (sql.startsWith("INSERT INTO users")) {
            state.user = { id: "user", association_id: "association", email: params[1], password_hash: params[2], email_verified_at: null, is_active: false };
            return { rows: [state.user] };
          }
          if (sql.startsWith("UPDATE users SET password_hash")) { state.user.password_hash = params[0]; return {}; }
          if (sql.includes("INSERT INTO signup_verifications")) {
            state.verification = { user_id: params[0], hash: params[1], demo: params[2], expired: false };
            return {};
          }
          if (sql.includes("FROM signup_verifications v")) {
            const v = state.verification;
            const found = v && !v.expired && v.hash === params[0] && !state.user.email_verified_at && !state.user.is_active;
            return { rowCount: found ? 1 : 0, rows: found ? [{ user_id: v.user_id, demo: v.demo, association_id: state.user.association_id, password_hash: state.user.password_hash }] : [] };
          }
          if (sql.includes("UPDATE users SET is_active = TRUE")) {
            state.user.is_active = true; state.user.email_verified_at = new Date();
            return { rows: [{ ...state.user, role: "president", session_version: 0 }] };
          }
          if (sql.startsWith("DELETE FROM signup_verifications")) { state.verification = null; return {}; }
          if (sql.startsWith("INSERT INTO subscriptions")) { state.subscription++; return {}; }
          if (sql.includes("SELECT id FROM subscriptions WHERE association_id")) {
            return { rowCount: state.subscription ? 1 : 0, rows: state.subscription ? [{ id: "subscription" }] : [] };
          }
          if (sql.startsWith("INSERT INTO welcome_mail_queue")) { state.welcome = { sent: false, attempts: 0 }; return {}; }
          if (sql.includes("SELECT q.user_id, u.email")) {
            const found = state.welcome && !state.welcome.sent;
            return { rowCount: found ? 1 : 0, rows: found ? [{ user_id: "user", email: state.user.email }] : [] };
          }
          if (sql.includes("SET sent_at = NOW()")) { state.welcome.sent = true; return {}; }
          if (sql.includes("SET attempts = attempts + 1")) { state.welcome.attempts++; return {}; }
          throw new Error(`Unexpected SQL: ${sql}`);
        },
        release() {},
      };
    },
  };
  const registration = createRegistration({
    pool,
    hashPassword: async (password) => `hash:${password}`,
    verifyPassword: async (password, hash) => hash === `hash:${password}`,
    validSignupPassword: (password) => password === "Strong1!",
    createAccessToken: (user) => ({ accessToken: "session", associationId: user.association_id }),
    getMailConfig: () => ({
      from: "langevincom+relation@gmail.com", appUrl: "https://example.test",
      transport: { sendMail: async (message) => { if (smtpFailure) throw new Error("SMTP unavailable"); sent.push(message); } },
    }),
  });
  const app = express();
  app.use(express.json(), registration.router);
  const server = app.listen(0, "127.0.0.1");
  await new Promise((resolve) => server.once("listening", resolve));
  const post = (route, body) => fetch(`http://127.0.0.1:${server.address().port}${route}`, {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body),
  });
  const tokenFrom = (message) => message.text.match(/#verification=([A-Za-z0-9_-]+)/)[1];
  try {
    let response = await post("/signup", { email: "PRESIDENT@example.org", password: "Strong1!", demo: true });
    assert.equal(response.status, 201);
    assert.equal(state.user.is_active, false);
    assert.equal(state.subscription, 0);
    assert.match(sent[0].html, /alt="Muziki"/);
    assert.match(sent[0].text, /7,99 € \/ mois/);
    assert.match(sent[0].text, /30 jours d'essai gratuit/);
    assert.match(sent[0].text, /J\+1 à J\+7/);
    assert.match(sent[0].text, /lecture seule/);
    assert.match(sent[0].text, /Pack partenaire banque : 10 abonnements à 2 000 € \/ an/);
    assert.match(sent[0].text, /modèle autonome reste à 0 €/);
    assert.match(sent[0].text, /Kembela BIHEMI — EI \| SIRET : 133 912 618 00013 \| langevincom@gmail\.com/);
    assert.ok(sent[0].attachments.some((attachment) => attachment.cid === "muziki-logo"));
    const signupNotice = sent[0].attachments.find((attachment) => attachment.filename === "Notice_Utilisation_Muziki.pdf");
    assert.ok(signupNotice);
    assert.equal(signupNotice.contentType, "application/pdf");
    assert.ok(Buffer.isBuffer(signupNotice.content));
    assert.equal(signupNotice.content.subarray(0, 5).toString(), "%PDF-");
    const rendered = await nodemailer.createTransport({ streamTransport: true, buffer: true }).sendMail(sent[0]);
    assert.match(rendered.message.toString(), /Content-ID: <muziki-logo>/i);
    const first = tokenFrom(sent[0]);
    assert.equal(state.verification.hash, crypto.createHash("sha256").update(first).digest("hex"));
    assert.notEqual(state.verification.hash, first);
    state.verification.expired = true;
    response = await post("/verify-email", { token: first, password: "Strong1!" });
    assert.equal(response.status, 400);
    assert.equal(state.user.is_active, false);

    smtpFailure = true;
    response = await post("/signup", { email: "president@example.org", password: "Strong1!", demo: false });
    assert.equal(response.status, 502);
    smtpFailure = false;
    response = await post("/signup", { email: "president@example.org", password: "Strong1!", demo: false });
    assert.equal(response.status, 201);
    const second = tokenFrom(sent[1]);
    assert.notEqual(first, second);
    response = await post("/verify-email", { token: first, password: "Strong1!" });
    assert.equal(response.status, 400);
    response = await post("/verify-email", { token: second, password: "wrong" });
    assert.equal(response.status, 400);
    assert.equal(state.user.is_active, false);
    response = await post("/verify-email", { token: second, password: "Strong1!" });
    assert.equal(response.status, 200);
    assert.equal((await response.json()).demo, false);
    assert.equal(state.user.is_active, true);
    assert.equal(state.subscription, 1);
    response = await post("/verify-email", { token: second, password: "Strong1!" });
    assert.equal(response.status, 400);
    assert.equal(state.subscription, 1);
    smtpFailure = true;
    await registration.sendPendingWelcome();
    assert.equal(state.welcome.attempts, 1);
    assert.equal(state.welcome.sent, false);
    smtpFailure = false;
    await registration.sendPendingWelcome();
    assert.equal(state.welcome.sent, true);
    assert.match(sent[2].html, /alt="Muziki"/);
    assert.match(sent[2].text, /langevincom\+support@gmail\.com/);
    assert.match(sent[2].text, /langevincom\+relation@gmail\.com/);
    assert.match(sent[2].text, /7,99 € \/ mois/);
    assert.match(sent[2].text, /Pack partenaire banque : 10 abonnements à 2 000 € \/ an/);
    assert.match(sent[2].text, /Kembela BIHEMI — EI \| SIRET : 133 912 618 00013 \| langevincom@gmail\.com/);
    assert.ok(sent[2].attachments.some((attachment) => attachment.filename === "notice-modules-muziki.txt"));
    assert.ok(sent[2].attachments.some((attachment) =>
      attachment.filename === "Notice_Utilisation_Muziki.pdf"
      && attachment.contentType === "application/pdf"
      && Buffer.isBuffer(attachment.content)
    ));
    await registration.sendPendingWelcome();
    assert.equal(sent.length, 3);
    response = await post("/signup", { email: "president@example.org", password: "Strong1!", demo: true });
    assert.equal(response.status, 409);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});
