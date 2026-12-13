import test from "node:test";
import assert from "node:assert/strict";
import {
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
