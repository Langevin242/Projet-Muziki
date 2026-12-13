import assert from "node:assert/strict";
import test from "node:test";
import { bankTransactionFingerprint, parseBankStatement } from "./bankStatements.js";

test("parseBankStatement parses French CSV and keeps debit signs", () => {
  const transactions = parseBankStatement({
    fileName: "releve.csv",
    content: "Date;Libellé;Débit;Crédit;Référence\n10/01/2026;Fournitures;12,50;;A-1\n11/01/2026;Cotisation;;25,00;A-2",
  });

  assert.deepEqual(transactions.map(({ bookedAt, amount }) => ({ bookedAt, amount })), [
    { bookedAt: "2026-01-10", amount: -12.5 },
    { bookedAt: "2026-01-11", amount: 25 },
  ]);
});

test("parseBankStatement parses OFX and creates stable fingerprints", () => {
  const transactions = parseBankStatement({
    fileName: "releve.ofx",
    content: "<OFX><STMTTRN><DTPOSTED>20260110<TRNAMT>-3.50<FITID>X-1<NAME>Achat\n</STMTTRN><STMTTRN><DTPOSTED>20260111<TRNAMT>10.00<FITID>X-2<MEMO>Versement</STMTTRN></OFX>",
  });

  assert.equal(transactions.length, 2);
  assert.equal(transactions[0].amount, -3.5);
  assert.equal(bankTransactionFingerprint(transactions[0]), bankTransactionFingerprint(transactions[0]));
  assert.throws(
    () => parseBankStatement({ fileName: "releve.xlsx", content: "invalide" }),
    /CSV ou OFX/,
  );
});
