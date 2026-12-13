import test from "node:test";
import assert from "node:assert/strict";
import {
  API_SESSION_STORAGE_KEY,
  ACTIVE_MODULE_STORAGE_KEY,
  readApiSession,
  writeApiSession,
  clearApiSession,
  readActiveModule,
  writeActiveModule,
} from "./sessionPersistence.js";

function createStorage(initial = {}) {
  const values = new Map(Object.entries(initial));
  return {
    getItem: (key) => values.has(key) ? values.get(key) : null,
    setItem: (key, value) => values.set(key, String(value)),
    removeItem: (key) => values.delete(key),
  };
}

test("persiste et restaure token, utilisateur, rôle et association", () => {
  const storage = createStorage();
  const session = writeApiSession({
    accessToken: "token",
    associationId: "association-1",
    role: "treasurer",
    userId: "user-1",
    loginId: "tresorier@example.com",
  }, storage);

  assert.equal(storage.getItem(API_SESSION_STORAGE_KEY).includes('"association_id":"association-1"'), true);
  assert.equal(session.role, "treasurer");
  assert.equal(session.activeRole, "treasurer");
  assert.equal(session.user.loginId, "tresorier@example.com");
  assert.equal(readApiSession(storage).associationId, "association-1");
});

test("restaure le module actif pour la même association", () => {
  const storage = createStorage();
  const session = writeApiSession({
    accessToken: "token",
    associationId: "association-1",
    role: "president",
  }, storage);
  writeActiveModule(session, { vue: "president", sousPage: "finance" }, storage);

  assert.deepEqual(
    readActiveModule(session, storage),
    { vue: "president", sousPage: "finance" },
  );
  assert.equal(storage.getItem(ACTIVE_MODULE_STORAGE_KEY).includes("finance"), true);
});

test("supprime seulement la session persistée lors d'une déconnexion explicite", () => {
  const storage = createStorage({
    theme: "sombre",
  });
  storage.setItem(API_SESSION_STORAGE_KEY, JSON.stringify({ accessToken: "token" }));
  storage.setItem(ACTIVE_MODULE_STORAGE_KEY, JSON.stringify({ vue: "president" }));

  clearApiSession(storage);

  assert.equal(storage.getItem(API_SESSION_STORAGE_KEY), null);
  assert.equal(storage.getItem(ACTIVE_MODULE_STORAGE_KEY), null);
  assert.equal(storage.getItem("theme"), "sombre");
});
