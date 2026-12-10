export function readSignupResponse(response) {
  const data = response?.data;
  if (response?.status !== 201 || !data || typeof data !== "object" || Array.isArray(data) ||
      typeof data.message !== "string" || !data.message.trim()) {
    throw new Error("Réponse d'inscription invalide : vérifiez VITE_API_URL ou le proxy /api vers le serveur backend.");
  }
  if (data.preview === true) {
    let url;
    try { url = new URL(data.verificationUrl); } catch { throw new Error("Lien de recette locale invalide."); }
    if (url.protocol !== "http:" || !["localhost", "127.0.0.1", "[::1]"].includes(url.hostname) ||
        !/^#verification=[A-Za-z0-9_-]{43}$/.test(url.hash)) {
      throw new Error("Lien de recette locale invalide.");
    }
  }
  if (data.unverifiedDemo === true) {
    if (typeof data.accessToken !== "string" || !data.accessToken.trim() ||
        typeof data.associationId !== "string" || !data.associationId.trim()) {
      throw new Error("Réponse de démo invalide : accès temporaire incomplet.");
    }
  }
  if (data.preview !== undefined && data.preview === false) {
    throw new Error("Réponse d'inscription invalide.");
  }
  return data;
}
