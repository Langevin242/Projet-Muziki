export const DEVISES_ASSOCIATION = ["EUR", "XAF", "XOF", "USD", "CDF", "GBP"];

export function normaliserDeviseMonetaire(valeur, repli = "EUR") {
  if (valeur && typeof valeur === "object") {
    return normaliserDeviseMonetaire(
      valeur.code || valeur.currency || valeur.devise || valeur.name,
      repli,
    );
  }

  const brut = String(valeur ?? "").trim().toUpperCase();
  if (!brut) return repli;
  if (brut.includes("CFA") || brut.includes("FCFA")) return brut.includes("XOF") ? "XOF" : "XAF";
  if (brut.includes("EURO") || brut.includes("\u20AC")) return "EUR";
  if (brut.includes("DOLLAR") || brut.includes("$")) return "USD";
  if (brut.includes("STERLING") || brut.includes("\u00A3")) return "GBP";
  if (brut.includes("CONGOLAIS") || brut.includes("CDF")) return "CDF";

  const code = brut.match(/\b([A-Z]{3})\b/)?.[1] || (brut.length === 3 ? brut : "");
  if (/^[A-Z]{3}$/.test(code)) return code;
  return repli;
}

export function montantSain(valeur) {
  const nombre = Number(valeur);
  return Number.isFinite(nombre) ? nombre : 0;
}

export function formaterMontantAssocie(valeur, devise = "EUR", compact = false) {
  const code = normaliserDeviseMonetaire(devise);
  try {
    return new Intl.NumberFormat("fr-FR", {
      style: "currency",
      currency: code,
      currencyDisplay: "code",
      ...(compact ? { notation: "compact" } : {}),
      minimumFractionDigits: 0,
      maximumFractionDigits: compact ? 1 : 2,
    }).format(montantSain(valeur));
  } catch {
    return `${montantSain(valeur).toLocaleString("fr-FR")} ${code}`;
  }
}

export function cleDeviseAssociation(session) {
  if (session?.associationId) return `muziki_association_settings_${session.associationId}`;
  if (session?.associationName) {
    return `muziki_association_settings_${encodeURIComponent(session.associationName)}`;
  }
  return null;
}

export function lireDeviseAssociation(session, storage = globalThis.localStorage) {
  const key = cleDeviseAssociation(session);
  if (!key) return "";
  try {
    const parsed = JSON.parse(storage?.getItem(key) || "null");
    return normaliserDeviseMonetaire(parsed?.currency || parsed?.devise, "");
  } catch {
    return "";
  }
}

export function ecrireDeviseAssociation(session, devise, storage = globalThis.localStorage, dispatch = true) {
  const code = normaliserDeviseMonetaire(devise);
  const key = cleDeviseAssociation(session);
  if (key) {
    try {
      const parsed = JSON.parse(storage?.getItem(key) || "{}");
      storage?.setItem(key, JSON.stringify({ ...(parsed || {}), currency: code }));
    } catch {}
  }
  if (dispatch && typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent("muziki:association-currency-changed", {
      detail: {
        associationId: String(session?.associationId || ""),
        currency: code,
      },
    }));
  }
  return code;
}
