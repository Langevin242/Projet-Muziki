export const ROLE_ROUTES = Object.freeze({
  president: ["president", "dashboard"],
  tresorier: ["tresorier", "dashboard_tresorier"],
  secretaire: ["secretaire", "odj_pv"],
  membre: ["membre", "dashboard_membre"],
});

export function normalizeEntryRole(value) {
  const normalized = String(value || "")
    .trim()
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");

  const aliases = {
    president: "president",
    tresorier: "tresorier",
    treasurer: "tresorier",
    secretaire: "secretaire",
    secretary: "secretaire",
    membre: "membre",
    member: "membre",
  };

  return aliases[normalized] || null;
}

export function parseAppEntryParams(locationLike) {
  if (!locationLike) return { mode: null, role: null };

  const query = new URLSearchParams(locationLike.search || "");
  const hashText = String(locationLike.hash || "").replace(/^#/, "");
  const hash = new URLSearchParams(hashText);
  const read = (name) => query.get(name) || hash.get(name) || "";
  const view = String(read("view")).trim().toLowerCase();
  const auth = String(read("auth")).trim().toLowerCase();
  const role = normalizeEntryRole(read("role"));

  if (view === "signup" || view === "register" || (view !== "login" && (auth === "signup" || auth === "register"))) {
    return { mode: "signup", role };
  }
  if (view === "login" || auth === "login") {
    return { mode: "login", role };
  }
  if (role) {
    return { mode: "role", role };
  }
  return { mode: null, role: null };
}

export function getRoleRoute(role) {
  const normalized = normalizeEntryRole(role);
  return normalized ? ROLE_ROUTES[normalized] : null;
}
