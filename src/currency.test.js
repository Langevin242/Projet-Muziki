import test from "node:test";
import assert from "node:assert/strict";
import {
  ecrireDeviseAssociation,
  formaterMontantAssocie,
  lireDeviseAssociation,
  normaliserDeviseMonetaire,
} from "./utils/currency.js";

test("normalise les devises et les alias CFA sans valeur parasite", () => {
  assert.equal(normaliserDeviseMonetaire(" eur "), "EUR");
  assert.equal(normaliserDeviseMonetaire("\u20AC"), "EUR");
  assert.equal(normaliserDeviseMonetaire("CFA"), "XAF");
  assert.equal(normaliserDeviseMonetaire("XOF"), "XOF");
  assert.equal(normaliserDeviseMonetaire("$"), "USD");
  assert.equal(normaliserDeviseMonetaire({ currency: "GBP" }), "GBP");
  assert.equal(normaliserDeviseMonetaire("[object Object]", "EUR"), "EUR");
  assert.equal(normaliserDeviseMonetaire("devise inconnue", "EUR"), "EUR");
});

test("formatte les montants avec un code de devise unique", () => {
  const eur = formaterMontantAssocie(12.5, "EUR");
  const cfa = formaterMontantAssocie(2500, "CFA");
  assert.match(eur, /EUR/);
  assert.doesNotMatch(eur, /\$/);
  assert.match(cfa, /XAF/);
  assert.doesNotMatch(cfa, /NaN|undefined|\[object Object\]/);
  assert.doesNotMatch(formaterMontantAssocie(Number.NaN, "XOF"), /NaN|undefined/);
});

test("stocke la devise dans la clé de l'association", () => {
  const values = new Map();
  const storage = {
    getItem: (key) => values.get(key) ?? null,
    setItem: (key, value) => values.set(key, value),
  };
  const session = { associationId: "assoc-a", associationName: "Association A" };
  assert.equal(ecrireDeviseAssociation(session, "CFA", storage), "XAF");
  assert.equal(lireDeviseAssociation(session, storage), "XAF");
});
