export const API_SESSION_STORAGE_KEY = "muziki_api_session";
export const ACTIVE_MODULE_STORAGE_KEY = "muziki_active_module";

export function normalizeApiSession(saved) {
  if (!saved || typeof saved !== "object" || !saved.accessToken) return null;
  if (saved.expiresAt && saved.expiresAt <= Date.now()) return null;

  const role = String(saved.role || saved.activeRole || "").trim().toLowerCase();
  const associationId = String(saved.associationId || saved.association_id || "").trim();
  const loginId = String(saved.loginId || saved.user?.loginId || saved.user?.email || "").trim();
  const userId = String(saved.userId || saved.user?.id || "").trim();
  const normalizedRole = loginId.toLowerCase() === "langevincom@gmail.com" ? "super_admin" : role;
  const user = saved.user && typeof saved.user === "object"
    ? {
        ...saved.user,
        id: String(saved.user.id || userId),
        loginId: String(saved.user.loginId || saved.user.email || loginId),
        role: normalizedRole,
        associationId: associationId || null,
      }
    : {
        id: userId,
        loginId,
        role: normalizedRole,
        associationId: associationId || null,
      };

  return {
    ...saved,
    accessToken: saved.accessToken,
    associationId: associationId || null,
    association_id: associationId || null,
    role: normalizedRole || null,
    activeRole: normalizedRole || null,
    userId: userId || null,
    loginId,
    user,
  };
}

export function readApiSession(storage = globalThis.localStorage) {
  try {
    const saved = JSON.parse(storage?.getItem(API_SESSION_STORAGE_KEY) || "null");
    const normalized = normalizeApiSession(saved);
    if (!normalized && saved?.accessToken) {
      storage.removeItem(API_SESSION_STORAGE_KEY);
    }
    return normalized;
  } catch {
    return null;
  }
}

export function writeApiSession(session, storage = globalThis.localStorage) {
  const normalized = normalizeApiSession(session);
  if (!normalized) return null;
  try {
    storage?.setItem(API_SESSION_STORAGE_KEY, JSON.stringify(normalized));
  } catch {}
  return normalized;
}

export function clearApiSession(storage = globalThis.localStorage) {
  try {
    storage?.removeItem(API_SESSION_STORAGE_KEY);
    storage?.removeItem(ACTIVE_MODULE_STORAGE_KEY);
  } catch {}
}

export function readActiveModule(session, storage = globalThis.localStorage) {
  if (!session?.accessToken) return null;
  try {
    const saved = JSON.parse(storage?.getItem(ACTIVE_MODULE_STORAGE_KEY) || "null");
    if (!saved || typeof saved !== "object") return null;
    const associationId = String(session.associationId || session.association_id || "").trim();
    if (associationId && String(saved.associationId || "").trim() !== associationId) return null;
    const vue = String(saved.vue || "").trim();
    const sousPage = String(saved.sousPage || "").trim();
    if (!vue) return null;
    return { vue, sousPage: sousPage || "dashboard" };
  } catch {
    return null;
  }
}

export function writeActiveModule(session, route, storage = globalThis.localStorage) {
  if (!session?.accessToken || !route?.vue) return;
  try {
    storage?.setItem(ACTIVE_MODULE_STORAGE_KEY, JSON.stringify({
      associationId: String(session.associationId || session.association_id || "").trim(),
      vue: route.vue,
      sousPage: route.sousPage || "dashboard",
    }));
  } catch {}
}
