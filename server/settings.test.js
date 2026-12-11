import test from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import { app, pool } from "./index.js";

process.env.JWT_SECRET = "test-secret";
const associationId = "11111111-1111-4111-8111-111111111111";
const otherId = "22222222-2222-4222-8222-222222222222";
const salt = Buffer.alloc(16, 1);
const passwordHash = `pbkdf2-sha256$310000$${salt.toString("base64")}$${crypto.pbkdf2Sync("Anc1!", salt, 310000, 32, "sha256").toString("base64")}`;
function token(role = "president", version = 0, association = associationId, legacy = false) {
  const encode = (value) => Buffer.from(JSON.stringify(value)).toString("base64url");
  const claims = { sub: "33333333-3333-4333-8333-333333333333", association_id: association, role, exp: Math.floor(Date.now() / 1000) + 60 };
  if (!legacy) claims.session_version = version;
  const unsigned = `${encode({ alg: "HS256" })}.${encode(claims)}`;
  return `${unsigned}.${crypto.createHmac("sha256", process.env.JWT_SECRET).update(unsigned).digest("base64url")}`;
}

test("les paramètres et l'export exigent le rôle courant et la bonne association", async () => {
  let role = "president";
  const associations = {
    [associationId]: { name: "Association A", settings: { country: "France" } },
    [otherId]: { name: "Association B", settings: { country: "Belgique" } },
  };
  let storedPasswordHash = passwordHash;
  let sessionVersion = 0;
  const originalQuery = pool.query;
  const originalConnect = pool.connect;
  pool.query = async (sql, params) => {
    if (sql.includes("WHERE LOWER(u.login_id)")) {
      return params[0] === "ancien-identifiant" ? { rows: [{ id: "33333333-3333-4333-8333-333333333333", association_id: associationId, role, password_hash: storedPasswordHash, session_version: sessionVersion }] } : { rows: [] };
    }
    if (sql.includes("JOIN associations")) return { rowCount: 1, rows: [{ role, session_version: sessionVersion }] };
    if (sql.includes("FROM subscriptions")) return { rowCount: 1, rows: [{ status: "active" }] };
    if (sql.includes("SELECT name, settings")) return { rowCount: 1, rows: [associations[params[0]]] };
    if (sql.includes("SELECT settings FROM associations")) return { rowCount: 1, rows: [{ settings: associations[params[0]]?.settings || {} }] };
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
        assert.match(sql, /CASE WHEN LOWER\(email\) = \$1 THEN login_id ELSE \$1 END/);
        if (params[1]) { storedPasswordHash = params[1]; sessionVersion++; }
        assert.equal(params[3], associationId);
        return { rowCount: 1 };
      }
      if (sql.includes("SELECT id, association_id, role, session_version")) return { rows: [{ id: "33333333-3333-4333-8333-333333333333", association_id: associationId, role: "president", session_version: sessionVersion }] };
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
    response = await request("/api/association/settings", token("president", "0"));
    assert.equal(response.status, 401);
    const legacyToken = token("president", 0, associationId, true);
    response = await request("/api/association/settings", legacyToken);
    assert.equal(response.status, 200);
    response = await fetch(`${base}/api/auth/login`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ loginId: "ancien-identifiant", password: "Anc1!" }) });
    assert.equal(response.status, 200);
    const login = await response.json();
    const claims = JSON.parse(Buffer.from(login.accessToken.split(".")[1], "base64url").toString());
    assert.equal(claims.session_version, 0);
    assert.equal("credential_version" in claims, false);
    assert.equal(JSON.stringify(claims).includes(passwordHash), false);
    response = await fetch(`${base}/api/auth/signup`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email: "ancien-identifiant", password: "Ancien1!", associationName: "Association", presidentName: "Président", country: "France", currency: "EUR", contribution: 5 }) });
    assert.equal(response.status, 400);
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
    response = await request("/api/association/settings", legacyToken, { "Content-Type": "application/json" }, {
      method: "PUT",
      body: JSON.stringify({ name: "Association A", presidentName: "Président", country: "France", currency: "EUR", contribution: 5, accounts: { president: { email: "a@example.org", password: "" }, treasurer: {}, secretaire: {} } }),
    });
    assert.equal(response.status, 200);
    assert.equal(sessionVersion, 0);
    response = await request("/api/association/settings", legacyToken, { "Content-Type": "application/json" }, {
      method: "PUT",
      body: JSON.stringify({ name: "Association A", presidentName: "Président", country: "France", currency: "XAF", contribution: 5, accounts: { president: { email: "a@example.org", password: "" }, treasurer: {}, secretaire: {} } }),
    });
    assert.equal(response.status, 409);
    response = await request("/api/association/settings", legacyToken);
    assert.equal(response.status, 200);
    response = await request("/api/association/settings", token(), { "Content-Type": "application/json" }, {
      method: "PUT",
      body: JSON.stringify({ name: "Association A modifiée", presidentName: "Président", country: "France", currency: "EUR", contribution: 5, accounts: { president: { email: "a@example.org", password: "Nouveau-1" }, treasurer: {}, secretaire: {} } }),
    });
    assert.equal(response.status, 200);
    const saved = await response.json();
    assert.equal(JSON.stringify(saved).includes("Nouveau-1"), false);
    assert.equal(JSON.stringify(saved).includes(storedPasswordHash), false);
    assert.equal(associations[otherId].name, "Association B");
    response = await request("/api/association/settings", token());
    assert.equal(response.status, 401);
    response = await request("/api/association/settings", legacyToken);
    assert.equal(response.status, 401);
    response = await request("/api/association/settings", login.accessToken);
    assert.equal(response.status, 401);
    response = await request("/api/association/settings", saved.session.accessToken);
    assert.equal((await response.json()).name, "Association A modifiée");
    const newClaims = JSON.parse(Buffer.from(saved.session.accessToken.split(".")[1], "base64url").toString());
    assert.equal(newClaims.session_version, 1);
    assert.equal("credential_version" in newClaims, false);
    response = await request("/api/association/settings", token("president", sessionVersion, otherId));
    assert.equal((await response.json()).name, "Association B");
    response = await request("/api/association/export.csv", token("president", sessionVersion, otherId));
    const csv = await response.text();
    assert.equal(response.status, 200);
    assert.equal(csv.includes("Association B"), true);
    assert.equal(csv.includes("Association A modifiée"), false);
    assert.equal(csv.includes(storedPasswordHash), false);
    assert.equal(csv.includes("Nouveau-1"), false);
  } finally {
    pool.query = originalQuery;
    pool.connect = originalConnect;
    await new Promise((resolve) => server.close(resolve));
    await pool.end();
  }
});
