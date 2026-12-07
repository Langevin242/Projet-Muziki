import test from "node:test";
import assert from "node:assert/strict";
import { canOpenApiModule } from "./moduleAccess.js";

test("chaque utilisateur ne peut ouvrir que son module", () => {
  const cases = [
    ["president", "president"],
    ["tresorier", "tresorier"],
    ["treasurer", "tresorier"],
    ["secretaire", "secretaire"],
    ["secretary", "secretaire"],
    ["membre", "membre"],
    ["member", "membre"],
  ];

  for (const [role, ownModule] of cases) {
    const session = { accessToken: "token", role };
    assert.equal(canOpenApiModule(session, ownModule), true);
    for (const module of ["president", "tresorier", "secretaire", "membre"]) {
      if (module !== ownModule) assert.equal(canOpenApiModule(session, module), false);
    }
    assert.equal(canOpenApiModule({ role }, ownModule), true);
    assert.equal(canOpenApiModule({ role }, "hub"), false);
  }
});

test("le super_admin peut ouvrir les quatre modules", () => {
  for (const module of ["president", "tresorier", "secretaire", "membre"]) {
    assert.equal(canOpenApiModule({ accessToken: "token", role: "super_admin" }, module), true);
  }
  assert.equal(canOpenApiModule(null, "president"), true);
});
