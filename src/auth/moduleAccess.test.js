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
    assert.equal(canOpenApiModule({ role }, ownModule), false);
    assert.equal(canOpenApiModule({ role }, "hub"), false);
    assert.equal(canOpenApiModule(session, "hub"), true);
  }
});

test("seul le super_admin identifié peut ouvrir les quatre modules", () => {
  for (const module of ["president", "tresorier", "secretaire", "membre"]) {
    assert.equal(
      canOpenApiModule({
        accessToken: "token",
        role: "super_admin",
        loginId: "Langevincom@gmail.com",
      }, module),
      true,
    );
  }
  assert.equal(canOpenApiModule({ role: "super_admin" }, "president"), false);
  assert.equal(canOpenApiModule({ accessToken: "token", role: "super_admin" }, "president"), false);
  assert.equal(canOpenApiModule({ role: "super_admin", email: "autre@example.com" }, "president"), false);
  assert.equal(canOpenApiModule(null, "president"), false);
});
