import test from "node:test";
import assert from "node:assert/strict";
import { readSignupResponse } from "./signupResponse.js";

test("refuse un faux succès du site statique et accepte les réponses de l'API", () => {
  for (const response of [
    { status: 200, data: "" },
    { status: 200, data: "<html></html>" },
    { status: 201, data: "" },
    { status: 201, data: {} },
  ]) {
    assert.throws(() => readSignupResponse(response), /VITE_API_URL/);
  }
  assert.equal(readSignupResponse({ status: 201, data: { message: "Vérifiez votre e-mail" } }).message, "Vérifiez votre e-mail");
  const token = "A".repeat(43);
  assert.equal(readSignupResponse({ status: 201, data: { message: "Aperçu", preview: true, verificationUrl: `http://localhost:5173/#verification=${token}` } }).preview, true);
  assert.throws(() => readSignupResponse({ status: 201, data: { message: "Aperçu", preview: true, verificationUrl: `https://example.org/#verification=${token}` } }), /invalide/);
});
