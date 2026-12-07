export function canOpenApiModule(context, view) {
  if (!context) return true;

  const role = String(context.role || "").toLowerCase();
  if (role === "super_admin" || role === "superadmin") return true;

  const moduleRoles = {
    president: ["president"],
    tresorier: ["tresorier", "treasurer"],
    secretaire: ["secretaire", "secretary"],
    membre: ["membre", "member"],
  };

  return (moduleRoles[view] || []).includes(role);
}
