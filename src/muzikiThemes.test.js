import test from "node:test";
import assert from "node:assert/strict";
import {
  applyMuzikiTheme,
  MUZIKI_APP_THEMES,
  getMuzikiThemeStorageKey,
  normalizeMuzikiTheme,
  readMuzikiTheme,
} from "./muzikiThemes.js";

test("les cinq thèmes Muziki sont normalisés et persistés par association", () => {
  assert.deepEqual(
    MUZIKI_APP_THEMES.map((theme) => theme.id),
    ["clair-classique", "sombre-nuit", "sable-terre", "ocean-ardoise", "sauge-douce"],
  );
  assert.equal(normalizeMuzikiTheme("sombre"), "sombre-nuit");
  assert.equal(normalizeMuzikiTheme("theme-inconnu"), "clair-classique");

  const values = new Map();
  const storage = {
    getItem: (key) => values.get(key) || null,
    setItem: (key, value) => values.set(key, value),
  };
  storage.setItem(getMuzikiThemeStorageKey("assoc-a"), "sauge-douce");
  storage.setItem(getMuzikiThemeStorageKey("assoc-b"), "ocean-ardoise");

  assert.equal(readMuzikiTheme(storage, "assoc-a"), "sauge-douce");
  assert.equal(readMuzikiTheme(storage, "assoc-b"), "ocean-ardoise");
  assert.equal(getMuzikiThemeStorageKey("assoc-a"), "muziki_theme_assoc-a");
});

test("le thème actif applique data-theme au document et persiste la sélection", () => {
  const values = new Map();
  const storage = {
    getItem: (key) => values.get(key) || null,
    setItem: (key, value) => values.set(key, value),
  };
  const root = { dataset: {} };

  assert.equal(applyMuzikiTheme("ocean-ardoise", "assoc-a", storage, root), "ocean-ardoise");
  assert.equal(root.dataset.theme, "ocean-ardoise");
  assert.equal(root.dataset.muzikiTheme, "ocean-ardoise");
  assert.equal(values.get("muziki_theme_assoc-a"), "ocean-ardoise");
});
