export const ROLE_ROUTES = Object.freeze({
  president: ["president", "dashboard"],
  tresorier: ["tresorier", "dashboard_tresorier"],
  secretaire: ["secretaire", "odj_pv"],
  membre: ["membre", "dashboard_membre"],
});

export const MESSAGING_SUBPAGE = "messagerie";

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

export function getAuthenticatedDashboardRoute(session) {
  if (!session?.accessToken) return null;
  const role = String(session.role || session.activeRole || "").trim().toLowerCase();
  if (role === "super_admin" || role === "superadmin") {
    return ROLE_ROUTES.president;
  }
  return getRoleRoute(role);
}

export function getRoleMessagingRoute(role) {
  const route = getRoleRoute(role);
  return route ? [route[0], MESSAGING_SUBPAGE] : null;
}

export function stripAuthEntryParams(locationLike) {
  if (!locationLike) return "";
  const fallback = `http://localhost${locationLike.search || ""}${locationLike.hash || ""}`;
  const url = new URL(locationLike.href || fallback);
  for (const name of ["view", "auth", "role"]) {
    url.searchParams.delete(name);
  }

  const hashText = String(url.hash || "").replace(/^#/, "");
  if (hashText) {
    const hashParams = new URLSearchParams(hashText);
    for (const name of ["view", "auth", "role"]) {
      hashParams.delete(name);
    }
    const cleanedHash = hashParams.toString();
    url.hash = cleanedHash ? `#${cleanedHash}` : "";
  }

  return `${url.pathname}${url.search}${url.hash}`;
}

export function extractResetTokenFromLocation(locationLike) {
  if (!locationLike) return "";
  const hashText = String(locationLike.hash || "").replace(/^#/, "");
  if (hashText) {
    const hashParams = new URLSearchParams(hashText);
    const fromHash = String(hashParams.get("reset") || "").trim();
    if (/^[A-Za-z0-9_-]{43}$/.test(fromHash)) return fromHash;
  }
  const searchText = String(locationLike.search || "").replace(/^\?/, "");
  if (searchText) {
    const searchParams = new URLSearchParams(searchText);
    const fromSearch = String(searchParams.get("reset") || "").trim();
    if (/^[A-Za-z0-9_-]{43}$/.test(fromSearch)) return fromSearch;
  }
  return "";
}
