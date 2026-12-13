import test from "node:test";
import assert from "node:assert/strict";
import {
  getRoleRoute,
  normalizeEntryRole,
  parseAppEntryParams,
} from "./entryRouting.js";

test("parse les paramètres de connexion et d'inscription depuis query ou hash", () => {
  assert.deepEqual(
    parseAppEntryParams({ search: "?view=login&role=president", hash: "" }),
    { mode: "login", role: "president" },
  );
  assert.deepEqual(
    parseAppEntryParams({ search: "", hash: "#auth=signup&role=secretaire" }),
    { mode: "signup", role: "secretaire" },
  );
  assert.deepEqual(
    parseAppEntryParams({ search: "", hash: "#role=member" }),
    { mode: "role", role: "membre" },
  );
});

test("normalise les rôles compatibles avec les cartes actuelles", () => {
  assert.equal(normalizeEntryRole("treasurer"), "tresorier");
  assert.equal(normalizeEntryRole("secrétaire"), "secretaire");
  assert.equal(normalizeEntryRole("Membre"), "membre");
  assert.equal(normalizeEntryRole("inconnu"), null);
});

test("retourne uniquement les routes internes réelles", () => {
  assert.deepEqual(getRoleRoute("president"), ["president", "dashboard"]);
  assert.deepEqual(getRoleRoute("treasurer"), ["tresorier", "dashboard_tresorier"]);
  assert.deepEqual(getRoleRoute("member"), ["membre", "dashboard_membre"]);
  assert.equal(getRoleRoute("inconnu"), null);
});

test("inscription reste prioritaire lorsque view contient signup", () => {
  assert.deepEqual(
    parseAppEntryParams({ search: "?view=signup&auth=login&role=tresorier", hash: "" }),
    { mode: "signup", role: "tresorier" },
  );
  assert.deepEqual(
    parseAppEntryParams({ search: "?auth=signup&role=secretaire", hash: "" }),
    { mode: "signup", role: "secretaire" },
  );
  assert.deepEqual(
    parseAppEntryParams({ search: "?view=register", hash: "" }),
    { mode: "signup", role: null },
  );
});

test("cible tous les rôles et conserve l'accueil sans paramètre", () => {
  assert.deepEqual(
    parseAppEntryParams({ search: "?view=signup", hash: "" }),
    { mode: "signup", role: null },
  );
  for (const [input, role] of [
    ["president", "president"],
    ["tresorier", "tresorier"],
    ["secretaire", "secretaire"],
    ["membre", "membre"],
  ]) {
    assert.deepEqual(
      parseAppEntryParams({ search: `?role=${input}`, hash: "" }),
      { mode: "role", role },
    );
  }
  assert.deepEqual(
    parseAppEntryParams({ search: "", hash: "" }),
    { mode: null, role: null },
  );
});
