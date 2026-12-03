import test from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import { app, pool } from "./index.js";

process.env.JWT_SECRET = "test-jwt";
const associationId = "11111111-1111-4111-8111-111111111111";
const userId = "22222222-2222-4222-8222-222222222222";
function token() {
  const encode = (value) => Buffer.from(JSON.stringify(value)).toString("base64url");
  const unsigned = `${encode({ alg: "HS256" })}.${encode({ sub: userId, association_id: associationId, session_version: 0, exp: Math.floor(Date.now() / 1000) + 60 })}`;
  return `${unsigned}.${crypto.createHmac("sha256", process.env.JWT_SECRET).update(unsigned).digest("base64url")}`;
}

test("console super-admin : comptes sans secret, santé, test e-mail, annonce", async () => {
  const original = pool.query;
  let banner = { message: "", active: false };
  pool.query = async (sql, args) => {
    if (sql.includes("JOIN associations")) return { rowCount: 1, rows: [{ role: "super_admin", session_version: 0 }] };
    if (sql.includes("trial_ends_at, grace_ends_at") && sql.includes("FROM subscriptions") && sql.includes("ORDER BY updated_at")) return { rowCount: 1, rows: [{ id: "s", status: "active", stripe_status: "active", trial_ends_at: null, grace_ends_at: null, current_period_end: null }] };
    if (sql.includes("GROUP BY alias")) return { rows: [] };
    if (sql.includes("FROM associations a")) return { rows: [{ id: associationId, name: "Asso", created_at: new Date().toISOString(), status: "trialing", stripe_status: null }] };
    if (sql.includes("inbound_mail_events e")) return { rows: [] };
    if (sql.includes("FROM users")) return { rows: [
      { id: "a", association_id: associationId, email: "s@x.fr", login_id: "staff", role: "secretary", is_active: true },
      { id: "b", association_id: associationId, email: "p@x.fr", login_id: "pres", role: "president", is_active: true },
    ] };
    if (sql.includes("SELECT email FROM users")) return { rows: [{ email: "root@x.fr" }] };
    if (sql.trim() === "SELECT 1") return { rows: [{ "?column?": 1 }] };
    if (sql.includes("site_announcement")) {
      if (sql.includes("INSERT")) banner = { message: args[0], active: args[1] };
      return { rows: [banner] };
    }
    throw new Error(`Unexpected query: ${sql}`);
  };
  const server = app.listen(0, "127.0.0.1");
  await new Promise((resolve) => server.once("listening", resolve));
  const port = server.address().port;
  const call = (path, options = {}) => fetch(`http://127.0.0.1:${port}/api${path}`, {
    ...options, headers: { Authorization: `Bearer ${token()}`, "Content-Type": "application/json" },
  });
  const savedUrl = process.env.MUZIKI_PUBLIC_APP_URL;
  delete process.env.MUZIKI_PUBLIC_APP_URL;
  try {
    const overview = await (await call("/super-admin/overview")).json();
    const [association] = overview.associations;
    assert.equal(association.contact.role, "president");
    assert.equal(association.accounts.length, 2);
    assert.ok(!JSON.stringify(overview).includes("password_hash"));

    const health = await (await call("/super-admin/health")).json();
    assert.equal(health.database.status, "ok");
    assert.equal(health.mail.status, "warn");

    const mail = await call("/super-admin/mail-test", { method: "POST" });
    assert.equal(mail.status, 503);
    assert.equal((await mail.json()).code, "MAIL_NOT_CONFIGURED");

    assert.equal((await call("/super-admin/stripe-sync", { method: "POST" })).status, 503);
    assert.equal((await call("/super-admin/banner", { method: "PUT", body: JSON.stringify({ active: true, message: " " }) })).status, 400);
    assert.equal((await call("/super-admin/banner", { method: "PUT", body: JSON.stringify({ active: true, message: "Maintenance" }) })).status, 200);
    const publicBanner = await (await fetch(`http://127.0.0.1:${port}/api/announcement`)).json();
    assert.deepEqual(publicBanner, { active: true, message: "Maintenance" });
  } finally {
    if (savedUrl !== undefined) process.env.MUZIKI_PUBLIC_APP_URL = savedUrl;
    pool.query = original;
    await new Promise((resolve) => server.close(resolve));
  }
});
