import test from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import express from "express";
import { createPasswordReset } from "./passwordReset.js";

test("renouvellement : réponse neutre, jeton haché à usage unique, session_version incrémentée", async () => {
  const state = { user: { id: "user", email: "president@example.org", password_hash: "hash:Ancien1", session_version: 0 }, reset: null, cooldown: false };
  const sent = [];
  const run = async (sql, params = []) => {
    if (["BEGIN", "COMMIT", "ROLLBACK"].includes(sql)) return {};
    if (sql.includes("FROM users") && sql.includes("LOWER(login_id)")) {
      const found = params[0] === state.user.email;
      return { rowCount: found ? 1 : 0, rows: found ? [state.user] : [] };
    }
    if (sql.includes("INSERT INTO password_resets")) {
      if (state.cooldown) return { rowCount: 0, rows: [] };
      state.reset = { hash: params[1], expired: false };
      state.cooldown = true;
      return { rowCount: 1, rows: [{ user_id: "user" }] };
    }
    if (sql.includes("FROM password_resets r")) {
      const found = state.reset && !state.reset.expired && state.reset.hash === params[0];
      return { rowCount: found ? 1 : 0, rows: found ? [{ user_id: "user" }] : [] };
    }
    if (sql.startsWith("UPDATE users SET password_hash")) {
      state.user.password_hash = params[0]; state.user.session_version += 1; return {};
    }
    if (sql.startsWith("DELETE FROM password_resets")) { state.reset = null; return {}; }
    throw new Error(`Unexpected SQL: ${sql}`);
  };
  const pool = { query: run, connect: async () => ({ query: run, release() {} }) };
  let mailConfigured = true;
  const { router } = createPasswordReset({
    pool,
    hashPassword: async (password) => `hash:${password}`,
    validSignupPassword: (password) => /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d).{8,}$/.test(password),
    getMailConfig: () => {
      if (!mailConfigured) throw new Error("SMTP manquant");
      return { from: "relation@example.org", appUrl: "https://example.test", transport: { sendMail: async (message) => { sent.push(message); } } };
    },
  });
  const app = express();
  app.use(express.json(), router);
  const server = app.listen(0, "127.0.0.1");
  await new Promise((resolve) => server.once("listening", resolve));
  const post = (route, body) => fetch(`http://127.0.0.1:${server.address().port}${route}`, {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body),
  });
  try {
    mailConfigured = false;
    assert.equal((await post("/forgot-password", { loginId: "president@example.org" })).status, 503);
    mailConfigured = true;

    const unknown = await post("/forgot-password", { loginId: "inconnu@example.org" });
    const known = await post("/forgot-password", { loginId: "President@Example.org" });
    assert.equal(unknown.status, 202);
    assert.equal(known.status, 202);
    assert.deepEqual(await unknown.json(), await known.json());
    assert.equal(sent.length, 1);
    const token = sent[0].text.match(/#reset=([A-Za-z0-9_-]{43})/)[1];
    assert.equal(state.reset.hash, crypto.createHash("sha256").update(token).digest("hex"));
    assert.notEqual(state.reset.hash, token);

    assert.equal((await post("/forgot-password", { loginId: "president@example.org" })).status, 202);
    assert.equal(sent.length, 1);

    assert.equal((await post("/reset-password", { token, password: "faible" })).status, 400);
    assert.equal(state.user.session_version, 0);
    const done = await post("/reset-password", { token, password: "Nouveau-Mdp1" });
    assert.equal(done.status, 200);
    assert.equal(state.user.password_hash, "hash:Nouveau-Mdp1");
    assert.equal(state.user.session_version, 1);
    assert.equal((await post("/reset-password", { token, password: "Autre-Mdp1" })).status, 400);
    assert.equal(state.user.session_version, 1);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});
