export const MUZIKI_DEFAULT_LOGO = "/logo-m.svg";

export function resolveMuzikiLogoSrc(associationLogoUrl) {
  if (typeof associationLogoUrl === "string" && associationLogoUrl.trim().length > 0) {
    return associationLogoUrl.trim();
  }
  return MUZIKI_DEFAULT_LOGO;
}

export function handleLogoFallback(event, fallbackSrc = MUZIKI_DEFAULT_LOGO) {
  const img = event && event.currentTarget;
  if (!img) return;
  if (img.dataset && img.dataset.fallbackApplied === "true") return;
  if (img.dataset) {
    img.dataset.fallbackApplied = "true";
  }
  if (img.src && !img.src.endsWith(fallbackSrc)) {
    img.src = fallbackSrc;
  }
}

export function getExternalEmailLogoUrl(appUrl, associationLogoUrl) {
  const baseUrl =
    typeof appUrl === "string" && appUrl.trim().length > 0
      ? appUrl.trim().replace(/\/+$/, "")
      : "https://muzikigo.onrender.com";

  if (typeof associationLogoUrl === "string" && associationLogoUrl.trim().length > 0) {
    const trimmed = associationLogoUrl.trim();
    if (/^https?:\/\//i.test(trimmed)) {
      return trimmed;
    }
    return `${baseUrl}${trimmed.startsWith("/") ? "" : "/"}${trimmed}`;
  }

  return `${baseUrl}${MUZIKI_DEFAULT_LOGO}`;
}