import test from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import { app, pool } from "./index.js";

process.env.JWT_SECRET = "test-secret";
const associationId = "11111111-1111-4111-8111-111111111111";
const otherId = "22222222-2222-4222-8222-222222222222";
const passwordHash = "protected-password";
const version = crypto.createHash("sha256").update(passwordHash).digest("hex");
function token(role = "president", credentialVersion = version, association = associationId) {
  const encode = (value) => Buffer.from(JSON.stringify(value)).toString("base64url");
  const unsigned = `${encode({ alg: "HS256" })}.${encode({ sub: "33333333-3333-4333-8333-333333333333", association_id: association, role, credential_version: credentialVersion, exp: Math.floor(Date.now() / 1000) + 60 })}`;
  return `${unsigned}.${crypto.createHmac("sha256", process.env.JWT_SECRET).update(unsigned).digest("base64url")}`;
}

test("les paramètres et l'export exigent le rôle courant et la bonne association", async () => {
  let role = "president";
  const associations = {
    [associationId]: { name: "Association A", settings: { country: "France" } },
    [otherId]: { name: "Association B", settings: { country: "Belgique" } },
  };
  let storedPasswordHash = passwordHash;
  const originalQuery = pool.query;
  const originalConnect = pool.connect;
  pool.query = async (sql, params) => {
    if (sql.includes("JOIN associations")) return { rowCount: 1, rows: [{ role, password_hash: storedPasswordHash }] };
    if (sql.includes("FROM subscriptions")) return { rowCount: 1, rows: [{ status: "active" }] };
    if (sql.includes("SELECT name, settings")) return { rowCount: 1, rows: [associations[params[0]]] };
    if (sql.includes("SELECT role, email FROM users")) return { rows: [{ role: "president", email: "a@example.org" }] };
    if (sql.includes("SELECT role, email, is_active, created_at FROM users")) return { rows: [{ role: "president", email: "a@example.org", is_active: true }] };
    if (/SELECT \* FROM (members|contributions|transactions|minutes)/.test(sql)) {
      return { rows: [{ association_id: params[0], description: `Données ${params[0]}` }] };
    }
    throw new Error(`Unexpected query: ${sql}`);
  };
  pool.connect = async () => ({
    query: async (sql, params) => {
      if (["BEGIN", "COMMIT", "ROLLBACK"].includes(sql)) return {};
      if (sql.includes("SELECT id FROM associations")) return { rowCount: 1 };
      if (sql.includes("UPDATE associations")) {
        associations[params[2]] = { name: params[0], settings: JSON.parse(params[1]) };
        return { rowCount: 1 };
      }
      if (sql.includes("SELECT id, is_active FROM users")) {
        return params[1] === "president" ? { rowCount: 1, rows: [{ id: "president-id", is_active: true }] } : { rowCount: 0, rows: [] };
      }
      if (sql.includes("UPDATE users SET email")) {
        if (params[1]) storedPasswordHash = params[1];
        assert.equal(params[3], associationId);
        return { rowCount: 1 };
      }
      if (sql.includes("SELECT id, association_id, role, password_hash")) return { rows: [{ id: "33333333-3333-4333-8333-333333333333", association_id: associationId, role: "president", password_hash: storedPasswordHash }] };
      throw new Error(`Unexpected transaction query: ${sql}`);
    },
    release: () => {},
  });
  const server = app.listen(0, "127.0.0.1");
  await new Promise((resolve) => server.once("listening", resolve));
  const base = `http://127.0.0.1:${server.address().port}`;
  const request = (path, accessToken, headers = {}, options = {}) => fetch(base + path, { ...options, headers: { Authorization: `Bearer ${accessToken}`, ...headers } });
  try {
    let response = await request("/api/association/settings", token(), { "X-Association-ID": otherId });
    assert.equal(response.status, 403);
    response = await request("/api/association/settings", token("president", "old-version"));
    assert.equal(response.status, 401);
    role = "treasurer";
    for (const [path, method] of [["/api/association/settings", "GET"], ["/api/association/settings", "PUT"], ["/api/association/export.csv", "GET"]]) {
      response = await request(path, token("president"), {}, { method });
      assert.equal(response.status, 403);
    }
    role = "secretaire";
    response = await request("/api/association/settings", token("president"));
    assert.equal(response.status, 403);
    role = "president";
    response = await request("/api/association/settings", token());
    assert.equal(response.status, 200);
    const data = await response.json();
    assert.equal(data.name, "Association A");
    assert.equal(JSON.stringify(data).includes(passwordHash), false);
    response = await request("/api/association/settings", token(), { "Content-Type": "application/json" }, {
      method: "PUT",
      body: JSON.stringify({ name: "Association A", presidentName: "Président", country: "France", currency: "EUR", contribution: 5, accounts: { president: { email: "a@example.org", password: "weak" }, treasurer: {}, secretaire: {} } }),
    });
    assert.equal(response.status, 400);
    response = await request("/api/association/settings", token(), { "Content-Type": "application/json" }, {
      method: "PUT",
      body: JSON.stringify({ name: "Association A modifiée", presidentName: "Président", country: "France", currency: "EUR", contribution: 5, accounts: { president: { email: "a@example.org", password: "Nouveau1!" }, treasurer: {}, secretaire: {} } }),
    });
    assert.equal(response.status, 200);
    const saved = await response.json();
    assert.equal(JSON.stringify(saved).includes("Nouveau1!"), false);
    assert.equal(JSON.stringify(saved).includes(storedPasswordHash), false);
    assert.equal(associations[otherId].name, "Association B");
    response = await request("/api/association/settings", token());
    assert.equal(response.status, 401);
    response = await request("/api/association/settings", saved.session.accessToken);
    assert.equal((await response.json()).name, "Association A modifiée");
    const newVersion = crypto.createHash("sha256").update(storedPasswordHash).digest("hex");
    response = await request("/api/association/settings", token("president", newVersion, otherId));
    assert.equal((await response.json()).name, "Association B");
    response = await request("/api/association/export.csv", token("president", newVersion, otherId));
    const csv = await response.text();
    assert.equal(response.status, 200);
    assert.equal(csv.includes("Association B"), true);
    assert.equal(csv.includes("Association A modifiée"), false);
    assert.equal(csv.includes(storedPasswordHash), false);
    assert.equal(csv.includes("Nouveau1!"), false);
  } finally {
    pool.query = originalQuery;
    pool.connect = originalConnect;
    await new Promise((resolve) => server.close(resolve));
    await pool.end();
  }
});
