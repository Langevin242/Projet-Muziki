import test from "node:test";
import assert from "node:assert/strict";
import { MUZIKI_LEGAL_INFORMATION } from "./legalInformation.js";

test("les mentions légales Muziki contiennent les informations officielles", () => {
  assert.equal(MUZIKI_LEGAL_INFORMATION.editor, "Kembela BIHEMI — Entrepreneur Individuel (EI)");
  assert.equal(MUZIKI_LEGAL_INFORMATION.siret, "133 912 618 00013");
  assert.equal(MUZIKI_LEGAL_INFORMATION.siren, "133 912 618");
  assert.equal(MUZIKI_LEGAL_INFORMATION.contact, "langevincom@gmail.com");
  assert.match(MUZIKI_LEGAL_INFORMATION.hosting, /Render Services, Inc\./);
  assert.match(MUZIKI_LEGAL_INFORMATION.activity, /SaaS/);
  assert.equal(MUZIKI_LEGAL_INFORMATION.subscriptionAmount, 7.99);
  assert.equal(MUZIKI_LEGAL_INFORMATION.subscriptionPriceLabel, "7,99 € / mois");
  assert.equal(
    MUZIKI_LEGAL_INFORMATION.bankPartnerPackLabel,
    "Pack partenaire banque : 10 abonnements à 2 000 € / an",
  );
});
