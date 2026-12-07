export function canOpenApiModule(context, view) {
  if (!context?.accessToken) return false;

  const role = String(context.role || "").trim().toLowerCase();
  const loginId = String(context.loginId || context.email || "").trim().toLowerCase();
  if (view === "hub") return true;
  if (role === "super_admin" || role === "superadmin") {
    return loginId === "langevincom@gmail.com";
  }

  const moduleRoles = {
    president: ["president"],
    tresorier: ["tresorier", "treasurer"],
    secretaire: ["secretaire", "secretary"],
    membre: ["membre", "member"],
  };

  return (moduleRoles[view] || []).includes(role);
}
