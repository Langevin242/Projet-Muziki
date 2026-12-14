import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  getAuthenticatedDashboardRoute,
  getRoleRoute,
  getRoleMessagingRoute,
  normalizeEntryRole,
  parseAppEntryParams,
  stripAuthEntryParams,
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

test("normalise les rôles compatibles avec les vues directes", () => {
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

test("retourne le tableau de bord du rôle actif pour une session restaurée", () => {
  assert.deepEqual(
    getAuthenticatedDashboardRoute({ accessToken: "token", role: "president" }),
    ["president", "dashboard"],
  );
  assert.deepEqual(
    getAuthenticatedDashboardRoute({ accessToken: "token", role: "treasurer" }),
    ["tresorier", "dashboard_tresorier"],
  );
  assert.deepEqual(
    getAuthenticatedDashboardRoute({ accessToken: "token", role: "secretary" }),
    ["secretaire", "odj_pv"],
  );
  assert.deepEqual(
    getAuthenticatedDashboardRoute({ accessToken: "token", role: "member" }),
    ["membre", "dashboard_membre"],
  );
  assert.deepEqual(
    getAuthenticatedDashboardRoute({ accessToken: "token", role: "super_admin" }),
    ["president", "dashboard"],
  );
  assert.equal(getAuthenticatedDashboardRoute(null), null);
});

test("retourne la sous-page Messagerie pour chaque rôle autorisé", () => {
  assert.deepEqual(getRoleMessagingRoute("president"), ["president", "messagerie"]);
  assert.deepEqual(getRoleMessagingRoute("treasurer"), ["tresorier", "messagerie"]);
  assert.deepEqual(getRoleMessagingRoute("secretary"), ["secretaire", "messagerie"]);
  assert.deepEqual(getRoleMessagingRoute("member"), ["membre", "messagerie"]);
  assert.equal(getRoleMessagingRoute("inconnu"), null);
});

test("retire les paramètres d'authentification sans supprimer les autres paramètres", () => {
  assert.equal(
    stripAuthEntryParams({
      href: "https://app.muziki.fr/?view=login&role=president&billing=success",
      search: "?view=login&role=president&billing=success",
      hash: "",
    }),
    "/?billing=success",
  );
  assert.equal(
    stripAuthEntryParams({
      href: "https://app.muziki.fr/#auth=signup&role=secretaire&demo=true",
      search: "",
      hash: "#auth=signup&role=secretaire&demo=true",
    }),
    "/#demo=true",
  );
});

test("l'écran d'accueil ne rend plus la grille des quatre rôles", () => {
  const app = readFileSync(new URL("../App.jsx", import.meta.url), "utf8");

  assert.doesNotMatch(app, /muziki-role-grid/);
  assert.doesNotMatch(app, /descriptionCarte/);
  assert.match(app, /const routeAuthentifiee = getAuthenticatedDashboardRoute\(apiSession\)/);
  assert.match(app, /naviguer\(routeAuthentifiee\[0\], routeAuthentifiee\[1\]\)/);
});
