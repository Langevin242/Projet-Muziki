import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

test("l'accordéon bancaire est placé après Rapports financiers et replié par défaut", () => {
  const app = readFileSync(new URL("./App.jsx", import.meta.url), "utf8");
  const overview = readFileSync(new URL("./components/RoleModuleOverview.jsx", import.meta.url), "utf8");

  assert.match(app, /key: 'comptes_bancaires'/);
  assert.match(app, /title: 'Comptes bancaires & paramètres'/);
  assert.match(app, /color: '#16a34a'/);
  assert.match(app, /resetKey=\{sousPage\}/);

  const rapportsIndex = app.indexOf("title: 'Rapports financiers'");
  const bankIndex = app.indexOf("key: 'comptes_bancaires'");
  const messagingIndex = app.indexOf("key: 'messagerie'", rapportsIndex);
  assert.ok(rapportsIndex >= 0);
  assert.ok(bankIndex > rapportsIndex);
  assert.ok(messagingIndex > bankIndex);

  assert.match(overview, /useState\(false\)/);
  assert.match(overview, /setOpenMenu\(false\)/);
  assert.match(overview, /menus\.map\(\(menu\)/);
  assert.match(overview, /isOpen \? "▼" : "▶"/);
});
