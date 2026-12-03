import test from "node:test";
import assert from "node:assert/strict";
import { evaluatePasswordRules } from "./passwordRules.js";

test("mots de passe générés et exigences minimales", () => {
  for (const password of ["ChromePass123", "Abcd-123", "Abcd_123", "Abcdef1é", "Abc 1234"]) {
    assert.equal(evaluatePasswordRules(password).isValid, true, password);
  }
  for (const password of ["Abcd123", "ABCD1234", "abcd1234", "Abcdefgh", "Abcd123\n", `Abc1${"x".repeat(1021)}`]) {
    assert.equal(evaluatePasswordRules(password).isValid, false, JSON.stringify(password));
  }
});
