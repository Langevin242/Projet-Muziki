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
  let overviewSql = "";
  pool.query = async (sql, args) => {
    if (sql.includes("JOIN associations")) return { rowCount: 1, rows: [{ role: "super_admin", session_version: 0 }] };
    if (sql.includes("FROM associations a LEFT JOIN LATERAL")) {
      overviewSql = sql;
      return { rows: [{ id: associationId, name: "Asso", created_at: new Date().toISOString(), status: "trialing", stripe_status: null, currency: "XAF", subscription_currency: "eur" }] };
    }
    if (sql.includes("trial_ends_at, grace_ends_at") && sql.includes("FROM subscriptions") && sql.includes("ORDER BY updated_at")) return { rowCount: 1, rows: [{ id: "s", status: "active", stripe_status: "active", trial_ends_at: null, grace_ends_at: null, current_period_end: null }] };
    if (sql.includes("GROUP BY alias")) return { rows: [] };
    if (sql.includes("inbound_mail_events e")) return { rows: [] };
    if (sql.includes("SELECT id, association_id, email, login_id, role, is_active, email_verified_at, created_at")) return { rows: [
      { id: "a", association_id: associationId, email: "s@x.fr", login_id: "staff", role: "secretary", is_active: true, email_verified_at: new Date().toISOString() },
      { id: "b", association_id: associationId, email: "p@x.fr", login_id: "pres", role: "president", is_active: true, email_verified_at: new Date().toISOString() },
    ] };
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
    assert.equal(association.currency, "XAF");
    assert.equal(association.subscription_currency, "eur");
    assert.match(overviewSql, /s\.currency\s+AS\s+subscription_currency/i);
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

test("console super-admin : changement de devise isolé et journalisé", async () => {
  const originalQuery = pool.query;
  const originalConnect = pool.connect;
  const targetAssociationId = "44444444-4444-4444-8444-444444444444";
  let role = "president";
  let settings = { currency: "EUR" };
  let auditInsert = null;
  pool.query = async (sql) => {
    if (sql.includes("JOIN associations")) return { rowCount: 1, rows: [{ role, session_version: 0 }] };
    if (sql.includes("FROM subscriptions")) return { rowCount: 1, rows: [{ status: "active" }] };
    throw new Error(`Unexpected query: ${sql}`);
  };
  pool.connect = async () => ({
    query: async (sql, args) => {
      if (["BEGIN", "COMMIT", "ROLLBACK"].includes(sql)) return { rowCount: 0, rows: [] };
      if (sql.includes("FROM associations WHERE id = $1 FOR UPDATE")) {
        return { rowCount: 1, rows: [{ id: targetAssociationId, name: "Association cible", settings }] };
      }
      if (sql.includes("FROM users WHERE id = $1 LIMIT 1")) {
        return { rowCount: 1, rows: [{ id: userId, email: "super@muziki.test", login_id: "super@muziki.test", role: "super_admin", association_id: associationId }] };
      }
      if (sql.includes("UPDATE associations")) {
        assert.equal(args[0], targetAssociationId);
        assert.equal(args[1], "XAF");
        settings = { ...settings, currency: args[1] };
        return { rowCount: 1, rows: [{ id: args[0], name: "Association cible", settings }] };
      }
      if (sql.includes("UPDATE association_bank_accounts")) {
        assert.equal(args[0], targetAssociationId);
        assert.equal(args[1], "XAF");
        return { rowCount: 1, rows: [] };
      }
      if (sql.includes("INSERT INTO audit_logs")) {
        auditInsert = args;
        return { rowCount: 1, rows: [{ id: "audit-1", created_at: new Date().toISOString() }] };
      }
      throw new Error(`Unexpected transaction query: ${sql}`);
    },
    release: () => {},
  });
  const server = app.listen(0, "127.0.0.1");
  await new Promise((resolve) => server.once("listening", resolve));
  const call = (path, options = {}) => fetch(`http://127.0.0.1:${server.address().port}/api/super-admin${path}`, {
    ...options,
    headers: {
      Authorization: `Bearer ${token()}`,
      "X-Association-ID": associationId,
      "Content-Type": "application/json",
    },
  });
  try {
    assert.equal((await call(`/associations/${targetAssociationId}/currency`, { method: "PATCH", body: JSON.stringify({ currency: "XAF" }) })).status, 403);
    role = "super_admin";
    assert.equal((await call(`/associations/${targetAssociationId}/currency`, { method: "PATCH", body: JSON.stringify({ currency: "BAD" }) })).status, 400);
    const response = await call(`/associations/${targetAssociationId}/currency`, { method: "PATCH", body: JSON.stringify({ currency: "XAF" }) });
    assert.equal(response.status, 200);
    const result = await response.json();
    assert.equal(result.updated, true);
    assert.equal(result.old_currency, "EUR");
    assert.equal(result.association.currency, "XAF");
    assert.equal(settings.currency, "XAF");
    assert.equal(auditInsert[0], targetAssociationId);
    assert.equal(auditInsert[4], "XAF");
    assert.match(auditInsert[5], /devise/);
    assert.match(auditInsert[6], /EUR/);
  } finally {
    pool.query = originalQuery;
    pool.connect = originalConnect;
    await new Promise((resolve) => server.close(resolve));
  }
});

test("console super-admin : historique d'association chronologique et sans secret", async () => {
  const original = pool.query;
  const now = new Date().toISOString();
  pool.query = async (sql, args) => {
    if (sql.includes("JOIN associations")) return { rowCount: 1, rows: [{ role: "super_admin", session_version: 0 }] };
    if (sql.includes("FROM subscriptions")) return { rowCount: 1, rows: [{ status: "active", stripe_status: "active", trial_ends_at: null, grace_ends_at: null, current_period_end: null }] };
    if (sql.includes("FROM associations WHERE id = $1")) return { rowCount: 1, rows: [{ id: associationId, name: "Association Test E2E", created_at: now, updated_at: now }] };
    if (sql.includes("FROM users WHERE association_id = $1")) return { rows: [
      { id: userId, association_id: associationId, email: "president@muziki-test.fr", login_id: "president@muziki-test.fr", role: "president", is_active: true, email_verified_at: null, created_at: now },
    ] };
    if (sql.includes("FROM subscriptions WHERE association_id = $1")) return { rows: [
      { id: "sub-1", status: "trialing", stripe_status: null, trial_ends_at: now, grace_ends_at: null, current_period_end: now, created_at: now, updated_at: now },
    ] };
    if (sql.includes("FROM stripe_events")) return { rows: [{ event_id: "evt-1", event_type: "invoice.payment_failed", created_at: now }] };
    if (sql.includes("FROM login_events")) return { rows: [{ id: 1, login_identifier: "president@muziki-test.fr", role: "president", success: true, ip_masked: "127.0.0.xxx", device_summary: "Chrome · Linux", created_at: now }] };
    if (sql.includes("FROM office_handovers")) return { rows: [] };
    if (sql.includes("FROM office_role_assignments")) return { rows: [] };
    if (sql.includes("FROM treasury_corrections")) return { rows: [
      { id: "corr-1", member_name: "Membre Test", currency: "EUR", before_amount: 100, adjustment_amount: 10, after_amount: 110, reason: "Contestée", corrected_by_name: "Trésorier", corrected_by_role: "tresorier", created_at: now },
    ] };
    if (sql.includes("FROM members WHERE association_id = $1")) return { rows: [
      { id: "member-1", first_name: "Membre", last_name: "Test", email: "membre@muziki-test.fr", status: "active", created_at: now },
    ] };
    if (sql.includes("FROM inbound_mail_tickets t")) return { rows: [
      { id: "mail-1", subject: "Contestée", sender: "membre@muziki-test.fr", status: "draft", agents: ["security"], created_at: now },
    ] };
    throw new Error(`Unexpected query: ${sql}`);
  };
  const server = app.listen(0, "127.0.0.1");
  await new Promise((resolve) => server.once("listening", resolve));
  try {
    const response = await fetch(`http://127.0.0.1:${server.address().port}/api/super-admin/associations/${associationId}/history`, {
      headers: { Authorization: `Bearer ${token()}`, "Content-Type": "application/json" },
    });
    assert.equal(response.status, 200);
    const data = await response.json();
    assert.equal(data.association.id, associationId);
    assert.equal(data.association.is_test, true);
    assert.ok(Array.isArray(data.roles));
    assert.ok(Array.isArray(data.timeline));
    assert.ok(data.timeline.length >= 4);
    assert.ok(data.anomalies.some((anomaly) => anomaly.label.includes("E-mail")));
    assert.ok(!JSON.stringify(data).includes("password_hash"));
  } finally {
    pool.query = original;
    await new Promise((resolve) => server.close(resolve));
  }
});
