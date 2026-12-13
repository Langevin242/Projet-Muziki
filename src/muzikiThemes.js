export const MUZIKI_APP_THEMES = [
  { id: "clair-classique", label: "Clair Classique" },
  { id: "sombre-nuit", label: "Sombre Nuit" },
  { id: "sable-terre", label: "Sable & Terre" },
  { id: "ocean-ardoise", label: "Océan Ardoise" },
  { id: "sauge-douce", label: "Sauge Douce" },
];

export const LEGACY_THEME_IDS = {
  clair: "clair-classique",
  sombre: "sombre-nuit",
  emeraude: "sauge-douce",
  cobalt: "ocean-ardoise",
  ambre: "sable-terre",
  "nantes-ardoise": "clair-classique",
  "sapologie-or": "sombre-nuit",
  "brazza-savane": "sable-terre",
  "fleuve-bleu": "ocean-ardoise",
  "foret-kongo": "sauge-douce",
  "crepuscule-violet": "clair-classique",
  "sable-chaud": "sable-terre",
  "lagune-cyan": "ocean-ardoise",
  "rose-corail": "sable-terre",
  "minimal-pur": "clair-classique",
};

export function normalizeMuzikiTheme(themeId) {
  const value = String(themeId || "").trim();
  if (MUZIKI_APP_THEMES.some((theme) => theme.id === value)) return value;
  return LEGACY_THEME_IDS[value] || "clair-classique";
}

export function getMuzikiThemeStorageKey(associationId) {
  const id = String(associationId || "").trim();
  return id ? `muziki_theme_${id}` : "muziki_theme_disconnected";
}

export function readMuzikiTheme(storage, associationId) {
  if (!storage) return "clair-classique";
  const scopedKey = getMuzikiThemeStorageKey(associationId);
  return normalizeMuzikiTheme(
    storage.getItem(scopedKey) || "clair-classique",
  );
}

export function applyMuzikiTheme(themeId, associationId, storage, root) {
  const normalized = normalizeMuzikiTheme(themeId);
  try {
    storage?.setItem(getMuzikiThemeStorageKey(associationId), normalized);
  } catch {}

  if (root?.dataset) {
    root.dataset.theme = normalized;
    root.dataset.muzikiTheme = normalized;
  }
  return normalized;
}
