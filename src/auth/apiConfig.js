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

export function resolveRuntimeApiConfig(value, locationLike) {
  const buildConfig = resolveApiConfig(value);
  if (buildConfig.configured) return buildConfig;

  const hostname = String(locationLike?.hostname || "")
    .trim()
    .toLowerCase();

  if (hostname === "localhost" || hostname === "127.0.0.1" || hostname === "[::1]") {
    return {
      configured: true,
      baseUrl: "http://localhost:8000",
      error: "",
    };
  }

  if (hostname === "app.muziki.fr" || hostname === "muzikigo.onrender.com") {
    return {
      configured: true,
      baseUrl: "https://muziki-api-k69m.onrender.com",
      error: "",
    };
  }

  return buildConfig;
}
