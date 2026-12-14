export function normalizeAssociationCurrency(value, fallback = "EUR") {
  if (value && typeof value === "object") {
    return normalizeAssociationCurrency(value.code || value.currency || value.devise, fallback);
  }
  const raw = String(value ?? "").trim().toUpperCase();
  if (!raw) return fallback;
  if (raw.includes("CFA") || raw.includes("FCFA")) return raw.includes("XOF") ? "XOF" : "XAF";
  if (raw.includes("EURO") || raw.includes("\u20AC")) return "EUR";
  if (raw.includes("DOLLAR") || raw.includes("$")) return "USD";
  if (raw.includes("STERLING") || raw.includes("\u00A3")) return "GBP";
  if (raw.includes("CONGOLAIS") || raw.includes("CDF")) return "CDF";
  const code = raw.match(/\b([A-Z]{3})\b/)?.[1] || (raw.length === 3 ? raw : "");
  return /^[A-Z]{3}$/.test(code) ? code : fallback;
}
