import test from "node:test";
import assert from "node:assert/strict";
import { canOpenApiModule } from "./moduleAccess.js";

test("seul le Président connecté par API peut ouvrir son module", () => {
  for (const role of ["treasurer", "secretaire", null]) {
    assert.equal(canOpenApiModule({ accessToken: "token", role }, "president"), false);
    assert.equal(canOpenApiModule({ accessToken: "token", role }, "tresorier"), true);
    assert.equal(canOpenApiModule({ accessToken: "token", role }, "secretaire"), true);
  }
  assert.equal(canOpenApiModule({ accessToken: "token", role: "president" }, "president"), true);
  assert.equal(canOpenApiModule(null, "president"), true);
});
