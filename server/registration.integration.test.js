import test from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import fs from "node:fs/promises";
import { PGlite } from "@electric-sql/pglite";
import express from "express";
import { createRegistration } from "./registration.js";
import { app as api, pool as apiPool } from "./index.js";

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
  const migration = await fs.readFile(new URL("migrations/007_email_verification.sql", root), "utf8");
  await db.exec(migration);
  await db.exec(migration);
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
  const salt = Buffer.alloc(16, 1);
  const passwordHash = `pbkdf2-sha256$310000$${salt.toString("base64")}$${crypto.pbkdf2Sync("Strong1!", salt, 310000, 32, "sha256").toString("base64")}`;
  const registration = createRegistration({
    pool, hashPassword: async () => passwordHash,
    verifyPassword: async (value, hash) => value === "Strong1!" && hash === passwordHash,
    validSignupPassword: (value) => value === "Strong1!",
    createAccessToken: (user) => ({ accessToken: "session", associationId: user.association_id }),
    getMailConfig: () => ({ from: "sender@example.org", appUrl: "https://example.org", transport: { sendMail: async (mail) => sent.push(mail) } }),
  });
  const app = express();
  app.use(express.json(), registration.router);
  const server = app.listen(0, "127.0.0.1");
  await new Promise((resolve) => server.once("listening", resolve));
  const originalQuery = apiPool.query;
  apiPool.query = (sql, params) => db.query(sql, params);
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
    for (const demo of [true, false]) {
      const email = `${demo ? "demo" : "payant"}@example.org`;
      let response = await post("/signup", { email, password: "Strong1!", demo });
      assert.equal(response.status, 201);
      assert.equal("accessToken" in await response.json(), false);
      const pending = await db.query(
        "SELECT is_active, email_verified_at FROM users WHERE email = $1", [email],
      );
      assert.equal(pending.rows[0].is_active, false);
      assert.equal(pending.rows[0].email_verified_at, null);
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
  } finally {
    await new Promise((resolve) => server.close(resolve));
    await new Promise((resolve) => apiServer.close(resolve));
    apiPool.query = originalQuery;
    await apiPool.end();
    await db.close();
  }
});
