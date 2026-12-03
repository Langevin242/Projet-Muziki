import test from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import { app, pool } from "./index.js";

process.env.JWT_SECRET = "test-jwt";
process.env.MUZIKI_INBOUND_WEBHOOK_SECRET = "test-inbound";
process.env.MUZIKI_SUPPORT_ALIAS = "langevincom+support@gmail.com";
process.env.MUZIKI_RELATION_ALIAS = "langevincom+relation@gmail.com";
const associationId = "11111111-1111-4111-8111-111111111111";
const userId = "22222222-2222-4222-8222-222222222222";
const ticketId = "33333333-3333-4333-8333-333333333333";
function token() {
  const encode = (value) => Buffer.from(JSON.stringify(value)).toString("base64url");
  const unsigned = `${encode({ alg: "HS256" })}.${encode({ sub: userId, association_id: associationId, session_version: 0, exp: Math.floor(Date.now() / 1000) + 60 })}`;
  return `${unsigned}.${crypto.createHmac("sha256", process.env.JWT_SECRET).update(unsigned).digest("base64url")}`;
}

test("webhook limité aux alias, idempotent et console réservée au rôle serveur", async () => {
  const original = pool.query;
  let role = "president";
  let stored = null;
  pool.query = async (sql, args) => {
    if (sql.includes("JOIN associations")) return { rowCount: 1, rows: [{ role, session_version: 0 }] };
    if (sql.includes("FROM subscriptions")) return { rowCount: 1, rows: [{ status: "active" }] };
    if (sql.includes("LOWER(email)")) return { rows: [{ id: userId, association_id: associationId }] };
    if (sql.includes("WITH inserted")) {
      if (stored && args[0] && args[0] === stored.messageId) return { rowCount: 0, rows: [] };
      stored = { messageId: args[0], alias: args[1], sender: args[2], body: args[4], associationId: args[6], userId: args[7], agents: args[8], draft: args[10], status: "draft" };
      return { rowCount: 1, rows: [{ id: ticketId }] };
    }
    if (sql.includes("WITH updated")) {
      const [id, draft, status] = args;
      if (id !== ticketId || !["draft", "approved"].includes(stored.status) ||
          (status && (draft || !((status === "approved" && stored.status === "draft") || (status === "sent" && stored.status === "approved") || status === "discarded")))) {
        return { rowCount: 0, rows: [] };
      }
      if (draft) { stored.draft = draft; if (stored.status === "approved") stored.status = "draft"; }
      if (status) stored.status = status;
      return { rowCount: 1, rows: [stored] };
    }
    if (sql.includes("FROM inbound_mail_tickets t")) return { rows: stored ? [stored] : [] };
    throw new Error(`Unexpected query: ${sql}`);
  };
  const server = app.listen(0, "127.0.0.1");
  await new Promise((resolve) => server.once("listening", resolve));
  const base = `http://127.0.0.1:${server.address().port}/api/super-admin`;
  const webhook = (payload, secret = "test-inbound") => fetch(`${base}/inbound-mail`, {
    method: "POST", headers: { "Content-Type": "application/json", "X-Muziki-Webhook-Secret": secret }, body: JSON.stringify(payload),
  });
  const authorized = (path, options = {}) => fetch(base + path, {
    ...options, headers: { Authorization: `Bearer ${token()}`, "Content-Type": "application/json" },
  });
  const mail = { deliveredTo: "Support <LANGEVINCOM+SUPPORT@gmail.com>", from: "Client <client@example.org>", subject: "Bug et sécurité", text: "Bonjour", messageId: "gmail-123" };
  try {
    assert.equal((await webhook(mail, "wrong")).status, 401);
    assert.equal((await webhook(mail, "")).status, 401);
    assert.equal((await webhook({ ...mail, deliveredTo: "autre@gmail.com" })).status, 400);
    assert.equal((await webhook(mail)).status, 201);
    assert.deepEqual(stored.agents, ["help_desk", "bugs", "security"]);
    assert.equal(stored.associationId, associationId);
    assert.equal(stored.userId, userId);
    assert.equal((await (await webhook(mail)).json()).duplicate, true);
    assert.equal((await authorized("/tickets")).status, 403);
    assert.equal((await authorized(`/tickets/${ticketId}`, { method: "PATCH", body: JSON.stringify({ status: "approved" }) })).status, 403);
    role = "super_admin";
    assert.equal((await authorized("/tickets")).status, 200);
    const change = (body) => authorized(`/tickets/${ticketId}`, { method: "PATCH", body: JSON.stringify(body) });
    assert.equal((await change({ status: "sent" })).status, 409);
    assert.equal((await change({ status: "approved" })).status, 200);
    assert.equal((await change({ draft: "Réponse modifiée" })).status, 200);
    assert.equal(stored.status, "draft");
    assert.equal((await change({ status: "sent" })).status, 409);
    assert.equal((await change({ status: "approved" })).status, 200);
    assert.equal((await change({ status: "sent" })).status, 200);
    assert.equal((await change({ draft: "Interdit" })).status, 409);
    assert.equal((await webhook({ ...mail, messageId: "2", to: "langevincom+support@gmail.com", deliveredTo: "langevincom+relation@gmail.com", subject: "Facturation", html: "<b>Bonjour</b>", text: undefined })).status, 201);
    assert.deepEqual(stored.agents, ["mails", "finance"]);
    assert.equal(stored.body, "Bonjour");
    assert.equal((await change({ status: "discarded" })).status, 200);
    assert.equal((await change({ status: "approved" })).status, 409);
    assert.equal((await webhook({ ...mail, messageId: null })).status, 201);
    assert.equal((await webhook({ ...mail, messageId: null })).status, 201);
  } finally {
    pool.query = original;
    await new Promise((resolve) => server.close(resolve));
    await pool.end();
  }
});
