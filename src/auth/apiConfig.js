export function resolveApiConfig(value) {
  const raw = typeof value === "string" ? value.trim() : "";
  if (!raw) return { configured: false, baseUrl: "", error: "" };
  const error = "VITE_API_URL doit contenir l'URL HTTP(S) du serveur API, sans identifiants ni paramètres.";
  try {
    const url = new URL(raw);
    if (!["http:", "https:"].includes(url.protocol) || url.username || url.password || url.search || url.hash) {
      return { configured: true, baseUrl: "", error };
    }
    return { configured: true, baseUrl: url.href.replace(/\/+$/, ""), error: "" };
  } catch {
    return { configured: true, baseUrl: "", error };
  }
}
