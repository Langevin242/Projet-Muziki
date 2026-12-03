import test from "node:test";
import assert from "node:assert/strict";
import { resolveApiConfig } from "./apiConfig.js";

test("accepte uniquement une URL API absolue HTTP(S) sans données sensibles", () => {
  assert.deepEqual(resolveApiConfig(""), { configured: false, baseUrl: "", error: "" });
  assert.deepEqual(resolveApiConfig(" https://api.example.org/ "), {
    configured: true, baseUrl: "https://api.example.org", error: "",
  });
  assert.equal(resolveApiConfig("http://localhost:8000").baseUrl, "http://localhost:8000");
  for (const value of ["not-a-url", "/api", "ftp://api.example.org", "https://user:pass@api.example.org", "https://api.example.org/?token=secret", "https://api.example.org/#secret"]) {
    const result = resolveApiConfig(value);
    assert.equal(result.configured, true, value);
    assert.equal(result.baseUrl, "", value);
    assert.ok(result.error);
    assert.equal(result.error.includes(value), false);
  }
});
