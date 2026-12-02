import React, { useState, useEffect } from "react";

const PAYS_INSCRIPTION = [
  "France",
  "Congo-Brazzaville",
  "RDC",
  "S\u00e9n\u00e9gal",
  "C\u00f4te d'Ivoire",
  "Cameroun",
  "Gabon",
  "Belgique",
  "Suisse",
  "Canada",
  "\u00c9tats-Unis",
  "Autre"
];

const DEVISE_PAR_PAYS = {
  "France": "EUR",
  "Congo-Brazzaville": "XAF",
  "RDC": "CDF",
  "S\u00e9n\u00e9gal": "XOF",
  "C\u00f4te d'Ivoire": "XOF",
  "Cameroun": "XAF",
  "Gabon": "XAF",
  "Belgique": "EUR",
  "Suisse": "CHF",
  "Canada": "CAD",
  "\u00c9tats-Unis": "USD"
};

const PALETTE_DEFAUT = {
  primary: "#0f766e",
  secondary: "#2563eb",
  accent: "#f59e0b",
  text: "#ffffff",
  textSecondary: "#ffffff",
  textAccent: "#0f172a"
};

const normaliserPalette = (palette) => {
  const validColor = (value, fallback) => /^#[a-f\d]{6}$/i.test(value || "") ? value : fallback;
  const primary = validColor(palette?.primary, PALETTE_DEFAUT.primary);
  const secondary = validColor(palette?.secondary, PALETTE_DEFAUT.secondary);
  const accent = validColor(palette?.accent, PALETTE_DEFAUT.accent);
  return {
    primary,
    secondary,
    accent,
    text: couleurTexteLisible(primary),
    textSecondary: couleurTexteLisible(secondary),
    textAccent: couleurTexteLisible(accent)
  };
};

const hexVersRgb = (hex) => {
  const match = /^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(String(hex || ""));
  return match ? match.slice(1).map((value) => parseInt(value, 16)) : [15, 118, 110];
};

const couleurTexteLisible = (hex) => {
  const rgb = hexVersRgb(hex).map((value) => {
    const channel = value / 255;
    return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
  });
  const luminance = 0.2126 * rgb[0] + 0.7152 * rgb[1] + 0.0722 * rgb[2];
  const contrasteBlanc = 1.05 / (luminance + 0.05);
  const contrasteNoir = (luminance + 0.05) / 0.05;
  return contrasteBlanc >= contrasteNoir ? "#ffffff" : "#0f172a";
};

const ajusterCouleur = (hex, cible, ratio) => hexVersRgb(hex)
  .map((channel, index) => Math.round(channel + (cible[index] - channel) * ratio).toString(16).padStart(2, "0"))
  .join("");

function paletteDepuisImage(image) {
  const canvas = document.createElement("canvas");
  canvas.width = 64;
  canvas.height = 64;
  const context = canvas.getContext("2d", { willReadFrequently: true });
  if (!context) return null;
  context.drawImage(image, 0, 0, canvas.width, canvas.height);
  const pixels = context.getImageData(0, 0, canvas.width, canvas.height).data;
  const buckets = new Map();
  for (let index = 0; index < pixels.length; index += 4) {
    const [red, green, blue, alpha] = pixels.slice(index, index + 4);
    if (alpha < 96 || (red > 248 && green > 248 && blue > 248) || (red < 8 && green < 8 && blue < 8)) continue;
    const key = [red >> 4, green >> 4, blue >> 4].join(":");
    const bucket = buckets.get(key) || { count: 0, red: 0, green: 0, blue: 0 };
    bucket.count += 1;
    bucket.red += red;
    bucket.green += green;
    bucket.blue += blue;
    buckets.set(key, bucket);
  }
  const colors = [...buckets.values()]
    .sort((left, right) => right.count - left.count)
    .slice(0, 3)
    .map((bucket) => "#" + [bucket.red, bucket.green, bucket.blue]
      .map((value) => Math.round(value / bucket.count).toString(16).padStart(2, "0"))
      .join(""));
  if (colors.length === 0) return null;
  if (colors.length === 1) {
    colors.push("#" + ajusterCouleur(colors[0], [255, 255, 255], 0.24));
    colors.push("#" + ajusterCouleur(colors[0], [15, 23, 42], 0.28));
  } else if (colors.length === 2) {
    colors.push("#" + ajusterCouleur(colors[1], [15, 23, 42], 0.22));
  }
  return {
    primary: colors[0],
    secondary: colors[1],
    accent: colors[2],
    text: couleurTexteLisible(colors[0]),
    textSecondary: couleurTexteLisible(colors[1]),
    textAccent: couleurTexteLisible(colors[2])
  };
}

const lireImage = (source) => new Promise((resolve, reject) => {
  const image = new Image();
  if (/^https?:\/\//i.test(source)) image.crossOrigin = "anonymous";
  image.onload = () => resolve(image);
  image.onerror = () => reject(new Error("Impossible de charger cette image."));
  image.src = source;
});

export const MUZIKI_THEMES_10 = [
  { id: "nantes-ardoise", nom: "Ardoise & Emeraude", bg: "linear-gradient(135deg, #f1f5f9 0%, #e2e8f0 100%)", accent: "#0f766e", text: "#0f172a" },
  { id: "sapologie-or", nom: "Sapologie Or & Nuit", bg: "linear-gradient(135deg, #0f172a 0%, #1e293b 100%)", accent: "#d97706", text: "#f8fafc" },
  { id: "brazza-savane", nom: "Savane & Terracotta", bg: "linear-gradient(135deg, #fff7ed 0%, #ffedd5 100%)", accent: "#c2410c", text: "#431407" },
  { id: "fleuve-bleu", nom: "Fleuve & Azur", bg: "linear-gradient(135deg, #eff6ff 0%, #dbeafe 100%)", accent: "#1d4ed8", text: "#1e3a8a" },
  { id: "foret-kongo", nom: "Foret Equatoriale", bg: "linear-gradient(135deg, #ecfdf5 0%, #d1fae5 100%)", accent: "#047857", text: "#064e3b" },
  { id: "crepuscule-violet", nom: "Crepuscule Doux", bg: "linear-gradient(135deg, #f5f3ff 0%, #ede9fe 100%)", accent: "#6d28d9", text: "#2e1065" },
  { id: "sable-chaud", nom: "Sable & Ambre", bg: "linear-gradient(135deg, #fefce8 0%, #fef08a 100%)", accent: "#b45309", text: "#451a03" },
  { id: "lagune-cyan", nom: "Lagune & Ocean", bg: "linear-gradient(135deg, #ecfeff 0%, #cffafe 100%)", accent: "#0e7490", text: "#164e63" },
  { id: "rose-corail", nom: "Corail & Lin", bg: "linear-gradient(135deg, #fff1f2 0%, #ffe4e6 100%)", accent: "#be123c", text: "#4c0519" },
  { id: "minimal-pur", nom: "Minimalisme Pur", bg: "#ffffff", accent: "#334155", text: "#0f172a" }
];

export function getCouleursDrapeauPays(pays) {
  const p = String(pays || "").trim().toLowerCase();
  if (p.includes("france") || p === "fr") {
    return "linear-gradient(90deg, #1d4ed8 0% 33.3%, #ffffff 33.3% 66.6%, #dc2626 66.6% 100%)";
  }
  if (p.includes("congo") && !p.includes("rd") && !p.includes("democratique")) {
    return "linear-gradient(135deg, #16a34a 0% 38%, #facc15 38% 62%, #dc2626 62% 100%)";
  }
  if (p.includes("rdc") || p.includes("rd congo") || p.includes("democratique")) {
    return "linear-gradient(135deg, #0284c7 0% 55%, #facc15 55% 78%, #dc2626 78% 100%)";
  }
  if (p.includes("belgique") || p.includes("belgium")) {
    return "linear-gradient(90deg, #0f172a 0% 33.3%, #facc15 33.3% 66.6%, #dc2626 66.6% 100%)";
  }
  if (p.includes("suisse") || p.includes("switzerland")) {
    return "linear-gradient(90deg, #dc2626 0% 100%)";
  }
  if (p.includes("canada")) {
    return "linear-gradient(90deg, #dc2626 0% 25%, #ffffff 25% 75%, #dc2626 75% 100%)";
  }
  if (p.includes("etats-unis") || p.includes("usa") || p.includes("united states")) {
    return "linear-gradient(90deg, #1e3a8a 0% 35%, #dc2626 35% 100%)";
  }
  return "linear-gradient(90deg, #334155 0% 100%)";
}

export function notifierInstallationEditeur(payload) {
  try {
    const existing = JSON.parse(localStorage.getItem("muziki_installations_suivi") || "[]");
    const list = Array.isArray(existing) ? existing : [];
    const entry = {
      id: "inst-" + Date.now(),
      destinataireNotification: "langevincom@gmail.com",
      dateInstallation: new Date().toISOString(),
      ...payload
    };
    const next = [entry, ...list];
    localStorage.setItem("muziki_installations_suivi", JSON.stringify(next));
    if (typeof fetch === "function") {
      const apiBase = (typeof import.meta !== "undefined" && import.meta.env && import.meta.env.VITE_API_URL)
        ? String(import.meta.env.VITE_API_URL).replace(/\/$/, "")
        : "";
      if (apiBase) {
        fetch(apiBase + "/api/installations/notify", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(entry)
        }).catch(() => {});
      }
    }
    return next;
  } catch {
    return [];
  }
}

export function DashboardInstallationsEditeur({ installations = [], onFermer = null }) {
  return (
    <div style={{ padding: "14px", borderRadius: "12px", border: "1px solid #cbd5e1", backgroundColor: "#ffffff", marginTop: "12px" }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "10px" }}>
        <div>
          <div style={{ fontSize: "14px", fontWeight: "800", color: "#0f172a" }}>
            Suivi global des installations Muziki ({installations.length})
          </div>
          <div style={{ fontSize: "11px", color: "#475569" }}>
            Inscriptions enregistrees sur cet appareil
          </div>
        </div>
        {typeof onFermer === "function" && (
          <button type="button" onClick={onFermer} style={{ padding: "5px 10px", borderRadius: "8px", border: "1px solid #cbd5e1", backgroundColor: "#f8fafc", cursor: "pointer", fontSize: "12px", fontWeight: "700" }}>
            Fermer
          </button>
        )}
      </div>
      {installations.length === 0 ? (
        <div style={{ fontSize: "12px", color: "#64748b" }}>Aucune installation enregistree pour le moment.</div>
      ) : (
        <div style={{ display: "grid", gap: "8px" }}>
          {installations.map((inst) => (
            <div key={inst.id} style={{ padding: "10px 12px", borderRadius: "8px", border: "1px solid #e2e8f0", backgroundColor: "#f8fafc", fontSize: "12px" }}>
              <strong>{inst.nomAssociation || "Association"}</strong> — {inst.pays || "Pays non precise"} ({inst.devise || "EUR"}) • Cotisation attendue : {inst.montantMensuel || 0}/mois • Paiement : {inst.paiementConfigure ? "Lien de paiement configure" : "Configuration enregistree"}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}



export function getStylePaysMenus(pays) {
  const bg = getCouleursDrapeauPays(pays);
  const p = String(pays || "").trim().toLowerCase();
  const clair = p.includes("france") || p === "fr" || p.includes("canada");
  return {
    background: bg,
    color: clair ? "#0f172a" : "#ffffff",
    textShadow: clair ? "0 0 4px rgba(255,255,255,0.85)" : "0 1px 2px rgba(0,0,0,0.45)"
  };
}
if (typeof window !== "undefined") {
  window.MUZIKI_GET_PAYS_STYLE = getStylePaysMenus;
}

export function CoucheInstallationMuziki() {
  const [configInstallation, setConfigInstallation] = useState(() => {
    try {
      const saved = JSON.parse(localStorage.getItem("muziki_config_installation") || "null");
      return saved && typeof saved === "object" ? saved : null;
    } catch {
      return null;
    }
  });
  const [afficherModalInstall, setAfficherModalInstall] = useState(false);
  const [logoErreur, setLogoErreur] = useState("");
  const [brandColors, setBrandColors] = useState(() => {
    try {
      const saved = JSON.parse(localStorage.getItem("muziki_config_installation") || "null");
      return normaliserPalette(saved?.brandColors || PALETTE_DEFAUT);
    } catch {
      return PALETTE_DEFAUT;
    }
  });
  const [formInstall, setFormInstall] = useState(() => {
    try {
      const saved = JSON.parse(localStorage.getItem("muziki_config_installation") || "null");
      const savedCountry = saved?.pays || "France";
      const paysConnu = PAYS_INSCRIPTION.includes(savedCountry);
      return {
        montantMensuel: saved?.montantMensuel ?? "20",
        devise: saved?.devise ?? "EUR",
        pays: paysConnu ? savedCountry : "Autre",
        paysAutre: paysConnu ? "" : savedCountry,
        email: saved?.email ?? "",
        nomAssociation: saved?.nomAssociation ?? saved?.nom ?? "",
        logo: saved?.logo ?? saved?.logoUrl ?? "",
        slogan: saved?.slogan ?? saved?.deviseSlogan ?? "",
        numeroEnregistrement: saved?.numeroEnregistrement ?? saved?.rna ?? saved?.siret ?? "",
        tresorierNom: saved?.tresorierNom ?? saved?.nomTresorier ?? "",
        adresseSiege: saved?.adresseSiege ?? saved?.adresse ?? "",
        telephone: saved?.telephone ?? "",
        themeId: saved?.themeId ?? "nantes-ardoise",
      };
    } catch {
      return {
        montantMensuel: "20",
        devise: "EUR",
        pays: "France",
        paysAutre: "",
        email: "",
        nomAssociation: "",
        logo: "",
        slogan: "",
        numeroEnregistrement: "",
        tresorierNom: "",
        adresseSiege: "",
        telephone: "",
        themeId: "nantes-ardoise",
      };
    }
  });
  const [listeInstallations, setListeInstallations] = useState(() => {
    try {
      const arr = JSON.parse(localStorage.getItem("muziki_installations_suivi") || "[]");
      return Array.isArray(arr) ? arr : [];
    } catch {
      return [];
    }
  });
  const [afficherDashboardInstallations, setAfficherDashboardInstallations] = useState(false);
  const [installationError, setInstallationError] = useState("");
  const [stripePaymentLink, setStripePaymentLink] = useState(() => {
    try { return localStorage.getItem("muziki_stripe_payment_link") || ""; } catch { return ""; }
  });
  const [stripePublishableKey, setStripePublishableKey] = useState(() => {
    try { return localStorage.getItem("muziki_stripe_pk") || "pk_live_51JRe4aBU05rWDAmd"; } catch { return "pk_live_51JRe4aBU05rWDAmd"; }
  });

  useEffect(() => {
    const ouvrirInscription = () => setAfficherModalInstall(true);
    window.addEventListener("muziki:open-signup", ouvrirInscription);
    return () => window.removeEventListener("muziki:open-signup", ouvrirInscription);
  }, []);

  useEffect(() => {
    const root = document.documentElement;
    root.style.setProperty("--brand-primary", brandColors.primary || PALETTE_DEFAUT.primary);
    root.style.setProperty("--brand-secondary", brandColors.secondary || PALETTE_DEFAUT.secondary);
    root.style.setProperty("--brand-accent", brandColors.accent || PALETTE_DEFAUT.accent);
    root.style.setProperty("--brand-on-primary", brandColors.text || couleurTexteLisible(brandColors.primary || PALETTE_DEFAUT.primary));
    root.style.setProperty("--brand-on-secondary", brandColors.textSecondary || couleurTexteLisible(brandColors.secondary || PALETTE_DEFAUT.secondary));
    root.style.setProperty("--brand-on-accent", brandColors.textAccent || couleurTexteLisible(brandColors.accent || PALETTE_DEFAUT.accent));
  }, [brandColors]);

  useEffect(() => {
    if (!formInstall.logo) return undefined;
    let actif = true;
    lireImage(formInstall.logo)
      .then((image) => {
        if (!actif) return;
        const palette = paletteDepuisImage(image);
        if (palette) setBrandColors(palette);
      })
      .catch((error) => {
        if (actif) setLogoErreur(error instanceof Error ? `Palette du logo indisponible : ${error.message}` : "Palette du logo indisponible.");
      });
    return () => { actif = false; };
  }, [formInstall.logo]);

  const traiterLogo = (event) => {
    const file = event.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      setLogoErreur("Choisissez un fichier image.");
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setLogoErreur("Le logo doit faire moins de 5 Mo.");
      return;
    }
    const reader = new FileReader();
    reader.onerror = () => setLogoErreur("La lecture du logo a echoue.");
    reader.onload = async () => {
      try {
        const image = await lireImage(String(reader.result || ""));
        const scale = Math.min(1, 800 / image.naturalWidth, 800 / image.naturalHeight);
        const canvas = document.createElement("canvas");
        canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
        canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
        const context = canvas.getContext("2d");
        if (!context) throw new Error("Le navigateur ne peut pas traiter cette image.");
        context.drawImage(image, 0, 0, canvas.width, canvas.height);
        const logo = canvas.toDataURL(file.type === "image/png" ? "image/png" : "image/jpeg", 0.86);
        const palette = paletteDepuisImage(await lireImage(logo));
        setFormInstall((previous) => ({ ...previous, logo }));
        if (palette) setBrandColors(palette);
        setLogoErreur("");
      } catch (error) {
        setLogoErreur(error instanceof Error ? error.message : "Le logo n'a pas pu etre traite.");
      }
    };
    reader.readAsDataURL(file);
  };

  const fermerModalInstall = () => {
    setInstallationError("");
    setAfficherModalInstall(false);
  };

  useEffect(() => {
    if (!afficherModalInstall) return;
    const onKeyDown = (e) => {
      if (e.key === "Escape") {
        setInstallationError("");
        setAfficherModalInstall(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [afficherModalInstall]);

  const enregistrerConfigurationAssociation = () => {
    const nomAssociation = String(formInstall.nomAssociation || "").trim();
    const montantMensuel = Number(formInstall.montantMensuel);
    if (!nomAssociation) {
      setInstallationError("Le nom de l'association est requis.");
      return;
    }
    if (!Number.isFinite(montantMensuel) || montantMensuel <= 0) {
      setInstallationError("Le montant mensuel doit etre superieur a zero.");
      return;
    }
    const email = String(formInstall.email || "").trim();
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      setInstallationError("L'adresse e-mail n'est pas valide.");
      return;
    }
    if (formInstall.pays === "Autre" && !String(formInstall.paysAutre || "").trim()) {
      setInstallationError("Precisez le pays selectionne.");
      return;
    }
    const pays = formInstall.pays === "Autre"
      ? String(formInstall.paysAutre || "Autre").trim() || "Autre"
      : String(formInstall.pays || "France").trim();
    const savedData = {
      nom: nomAssociation,
      nomAssociation,
      logo: String(formInstall.logo || "").trim(),
      slogan: String(formInstall.slogan || "").trim(),
      numeroEnregistrement: String(formInstall.numeroEnregistrement || "").trim(),
      tresorierNom: String(formInstall.tresorierNom || "").trim(),
      adresse: String(formInstall.adresseSiege || "").trim(),
      adresseSiege: String(formInstall.adresseSiege || "").trim(),
      telephone: String(formInstall.telephone || "").trim(),
      montantMensuel,
      cotisationMensuelle: montantMensuel,
      devise: String(formInstall.devise || "EUR").toUpperCase(),
      pays,
      email,
      themeId: formInstall.themeId || "nantes-ardoise",
      brandColors,
      providerPaiement: "Stripe",
      stripePaymentLink: (stripePaymentLink || "").trim(),
      stripePublishableKey: (stripePublishableKey || "").trim(),
      paiementConfigure: Boolean((stripePaymentLink || "").trim())
    };
    try {
      localStorage.setItem("muziki_config_installation", JSON.stringify(savedData));
      localStorage.setItem("muziki_stripe_payment_link", savedData.stripePaymentLink);
      localStorage.setItem("muziki_stripe_pk", savedData.stripePublishableKey);
    } catch (error) {
      setInstallationError(error instanceof Error ? `Impossible d'enregistrer la configuration : ${error.message}` : "Impossible d'enregistrer la configuration.");
      return;
    }
    setInstallationError("");
    setConfigInstallation(savedData);
    window.dispatchEvent(new CustomEvent("muziki:association-config-updated", { detail: savedData }));
    const dataSuivi = { ...savedData, logo: savedData.logo.startsWith("data:image/") ? "[logo local]" : savedData.logo };
    const nextList = notifierInstallationEditeur(dataSuivi);
    setListeInstallations(nextList);
    setAfficherModalInstall(false);
  };

  const themeActif = MUZIKI_THEMES_10.find((t) => t.id === (configInstallation?.themeId || formInstall.themeId)) || MUZIKI_THEMES_10[0];

  return (
    <>
      <style>{`
        .muziki-install-overlay { padding: 16px; }
        .muziki-install-modal { max-width: 1080px !important; }
        .muziki-install-body { display: grid; grid-template-columns: minmax(0, 1.35fr) minmax(260px, .65fr); gap: 18px; align-items: start; }
        .muziki-install-fields { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px; margin-bottom: 14px; }
        .muziki-install-wide { grid-column: 1 / -1; }
        .muziki-install-field-pair { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px; }
        .muziki-install-preview { position: sticky; top: 0; border: 1px solid #cbd5e1; border-radius: 12px; padding: 16px; background: #f8fafc; }
        .muziki-install-preview-mark { height: 6px; border-radius: 999px; margin: 12px 0; background: linear-gradient(90deg, var(--brand-primary), var(--brand-secondary), var(--brand-accent)); }
        .muziki-install-modal input, .muziki-install-modal select { min-width: 0; max-width: 100%; box-sizing: border-box; }
        @media (min-width: 641px) and (max-width: 1024px) {
          .muziki-install-modal { max-width: 860px !important; }
          .muziki-install-body { grid-template-columns: minmax(0, 1fr); }
          .muziki-install-preview { display: none; }
        }
        @media (max-width: 640px) {
          .muziki-install-overlay { padding: 0; align-items: stretch !important; }
          .muziki-install-modal { width: 100% !important; max-width: 100% !important; max-height: 100dvh !important; min-height: 100dvh; border-radius: 0 !important; padding: 18px 14px !important; }
          .muziki-install-body, .muziki-install-fields, .muziki-install-field-pair { grid-template-columns: minmax(0, 1fr) !important; }
          .muziki-install-wide { grid-column: auto; }
          .muziki-install-preview { display: none; }
          .muziki-install-modal button { min-height: 44px; }
          .muziki-install-actions { flex-direction: column-reverse; }
        }
      `}</style>
      {afficherModalInstall && (
        <div
          className="muziki-install-overlay"
          onClick={fermerModalInstall}
          style={{
            position: "fixed",
            inset: 0,
            background: "rgba(15, 23, 42, 0.65)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            padding: "16px",
            zIndex: 9999,
            overflowY: "auto",
            boxSizing: "border-box"
          }}
        >
          <div
            className="muziki-install-modal"
            onClick={(e) => e.stopPropagation()}
            style={{
              position: "relative",
              width: "100%",
              maxWidth: "100%",
              maxHeight: "90vh",
              overflowY: "auto",
              background: "#ffffff",
              color: "#0f172a",
              borderRadius: "14px",
              padding: "20px 22px",
              boxShadow: "0 20px 50px rgba(0, 0, 0, 0.35)",
              boxSizing: "border-box"
            }}
          >
            <button
              type="button"
              onClick={fermerModalInstall}
              aria-label="Fermer la fenetre"
              title="Fermer"
              style={{
                position: "absolute",
                top: "14px",
                right: "14px",
                width: "34px",
                height: "34px",
                borderRadius: "999px",
                border: "1px solid #cbd5e1",
                background: "#f8fafc",
                color: "#0f172a",
                fontSize: "18px",
                fontWeight: "700",
                lineHeight: 1,
                cursor: "pointer"
              }}
            >
              ✕
            </button>

            <div style={{ paddingRight: "40px", marginBottom: "14px" }}>
              <div style={{ fontSize: "18px", fontWeight: "800", color: "#0f172a" }}>
                Installation &amp; Configuration — Muziki
              </div>
              <div style={{ fontSize: "12.5px", color: "#475569", marginTop: "3px" }}>
                Enregistrez les coordonnees et le theme de votre association.
              </div>
            </div>

            <div className="muziki-install-body">
            <div className="muziki-install-fields">
              <label className="muziki-install-wide" style={{ display: "block" }}>
                <strong>Nom de l&apos;association (affiche en en-tete)</strong>
                <input
                  type="text"
                  value={formInstall.nomAssociation}
                  onChange={(e) => setFormInstall((p) => ({ ...p, nomAssociation: e.target.value }))}
                  placeholder="Ex: Association Muziki"
                  style={{ width: "100%", padding: "7px 10px", borderRadius: "8px", border: "1px solid #cbd5e1", marginTop: "3px", boxSizing: "border-box" }}
                />
              </label>

              <label className="muziki-install-wide" style={{ display: "block" }}>
                <strong>Logo de l&apos;association</strong>
                <input type="file" accept="image/*" onChange={traiterLogo} style={{ display: "block", width: "100%", padding: "7px 10px", borderRadius: "8px", border: "1px solid #cbd5e1", marginTop: "3px", background: "#fff" }} />
                {formInstall.logo && <img src={formInstall.logo} alt="Apercu du logo" style={{ display: "block", maxWidth: "100%", maxHeight: "110px", objectFit: "contain", marginTop: "8px", borderRadius: "8px" }} />}
                {logoErreur && <span role="alert" style={{ display: "block", color: "#b91c1c", marginTop: "4px", fontSize: "12px" }}>{logoErreur}</span>}
              </label>

              <label className="muziki-install-wide" style={{ display: "block" }}>
                <strong>Devise / Slogan de l&apos;association</strong>
                <input type="text" value={formInstall.slogan} onChange={(e) => setFormInstall((p) => ({ ...p, slogan: e.target.value }))} placeholder="Unite - Solidarite - Progres" style={{ width: "100%", padding: "7px 10px", borderRadius: "8px", border: "1px solid #cbd5e1", marginTop: "3px" }} />
              </label>

              <div className="muziki-install-field-pair">
                <label style={{ display: "block" }}>
                  <strong>Montant attendu par mois</strong>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={formInstall.montantMensuel}
                    onChange={(e) => setFormInstall((p) => ({ ...p, montantMensuel: e.target.value }))}
                    style={{ width: "100%", padding: "7px 10px", borderRadius: "8px", border: "1px solid #cbd5e1", marginTop: "3px", boxSizing: "border-box" }}
                  />
                </label>
                <label style={{ display: "block" }}>
                  <strong>Devise utilisee</strong>
                  <select
                    value={formInstall.devise}
                    onChange={(e) => setFormInstall((p) => ({ ...p, devise: e.target.value }))}
                    style={{ width: "100%", padding: "7px 10px", borderRadius: "8px", border: "1px solid #cbd5e1", marginTop: "3px", background: "#fff", boxSizing: "border-box" }}
                  >
                    <option value="EUR">EUR (euro)</option>
                    <option value="XAF">XAF (FCFA)</option>
                    <option value="XOF">XOF (FCFA)</option>
                    <option value="CDF">CDF (FC)</option>
                    <option value="USD">USD ($)</option>
                    <option value="CAD">CAD ($)</option>
                    <option value="CHF">CHF</option>
                  </select>
                </label>
              </div>

              <div className="muziki-install-field-pair">
                <label style={{ display: "block" }}>
                  <strong>Pays</strong>
                  <select
                    value={formInstall.pays}
                    onChange={(e) => setFormInstall((p) => ({ ...p, pays: e.target.value, devise: DEVISE_PAR_PAYS[e.target.value] || p.devise }))}
                    style={{ width: "100%", padding: "7px 10px", borderRadius: "8px", border: "1px solid #cbd5e1", marginTop: "3px", background: "#fff", boxSizing: "border-box" }}
                  >
                    {PAYS_INSCRIPTION.map((pays) => <option key={pays} value={pays}>{pays}</option>)}
                  </select>
                  {formInstall.pays === "Autre" && <input type="text" value={formInstall.paysAutre} onChange={(e) => setFormInstall((p) => ({ ...p, paysAutre: e.target.value }))} placeholder="Precisez le pays" style={{ width: "100%", padding: "7px 10px", borderRadius: "8px", border: "1px solid #cbd5e1", marginTop: "6px" }} />}
                </label>
                <label style={{ display: "block" }}>
                  <strong>Adresse e-mail</strong>
                  <input
                    type="email"
                    value={formInstall.email}
                    onChange={(e) => setFormInstall((p) => ({ ...p, email: e.target.value }))}
                    placeholder="contact@association.org"
                    style={{ width: "100%", padding: "7px 10px", borderRadius: "8px", border: "1px solid #cbd5e1", marginTop: "3px", boxSizing: "border-box" }}
                  />
                </label>
              </div>

              <label className="muziki-install-wide" style={{ display: "block" }}>
                <strong>Adresse du siege</strong>
                <input type="text" value={formInstall.adresseSiege} onChange={(e) => setFormInstall((p) => ({ ...p, adresseSiege: e.target.value }))} placeholder="Numero, rue, code postal, ville" style={{ width: "100%", padding: "7px 10px", borderRadius: "8px", border: "1px solid #cbd5e1", marginTop: "3px" }} />
              </label>
              <div className="muziki-install-field-pair">
                <label style={{ display: "block" }}>
                  <strong>Telephone</strong>
                  <input type="tel" value={formInstall.telephone} onChange={(e) => setFormInstall((p) => ({ ...p, telephone: e.target.value }))} placeholder="+33 6 ... / +242 ..." style={{ width: "100%", padding: "7px 10px", borderRadius: "8px", border: "1px solid #cbd5e1", marginTop: "3px" }} />
                </label>
                <label style={{ display: "block" }}>
                  <strong>Numero d&apos;enregistrement / RNA / SIRET (optionnel)</strong>
                  <input type="text" value={formInstall.numeroEnregistrement} onChange={(e) => setFormInstall((p) => ({ ...p, numeroEnregistrement: e.target.value }))} style={{ width: "100%", padding: "7px 10px", borderRadius: "8px", border: "1px solid #cbd5e1", marginTop: "3px" }} />
                </label>
              </div>
              <label className="muziki-install-wide" style={{ display: "block" }}>
                <strong>Nom du Tresorier</strong>
                <input type="text" value={formInstall.tresorierNom} onChange={(e) => setFormInstall((p) => ({ ...p, tresorierNom: e.target.value }))} style={{ width: "100%", padding: "7px 10px", borderRadius: "8px", border: "1px solid #cbd5e1", marginTop: "3px" }} />
              </label>

              <label className="muziki-install-wide" style={{ display: "block" }}>
                <strong>Theme d&apos;ecran &amp; fond (10 choix)</strong>
                <select
                  value={formInstall.themeId}
                  onChange={(e) => setFormInstall((p) => ({ ...p, themeId: e.target.value }))}
                  style={{ width: "100%", padding: "7px 10px", borderRadius: "8px", border: "1px solid #cbd5e1", marginTop: "3px", background: "#fff", boxSizing: "border-box" }}
                >
                  {MUZIKI_THEMES_10.map((th) => (
                    <option key={th.id} value={th.id}>{th.nom}</option>
                  ))}
                </select>
              </label>

              <div className="muziki-install-wide" style={{ padding: "11px", borderRadius: "10px", border: "1px solid #cbd5e1", backgroundColor: "#f8fafc", boxSizing: "border-box" }}>
                <div style={{ fontWeight: "800", color: "#0f172a", fontSize: "13px" }}>Paiement en ligne (optionnel)</div>
                <p style={{ margin: "6px 0", fontSize: "12px", color: "#475569", lineHeight: 1.5 }}>Aucune donnee de carte bancaire n'est collectee ici. Un lien de paiement externe peut etre configure par l'administrateur.</p>
                {(() => { try { const p = new URLSearchParams(window.location.search); if (p.get("admin") === "1") { localStorage.setItem("muziki_admin", "1"); return true; } return localStorage.getItem("muziki_admin") === "1"; } catch { return false; } })() && (
                  <div style={{ display: "grid", gap: "6px", fontSize: "12px" }}>
                    <input type="url" value={stripePaymentLink} onChange={(e) => setStripePaymentLink(e.target.value)} placeholder="Lien Stripe Payment Link (https://buy.stripe.com/...)" style={{ width: "100%", padding: "7px 9px", borderRadius: "7px", border: "1px solid #94a3b8", background: "#fff" }} />
                    <input type="text" value={stripePublishableKey} onChange={(e) => setStripePublishableKey(e.target.value)} placeholder="Cle publique Stripe (pk_live_...)" style={{ width: "100%", padding: "7px 9px", borderRadius: "7px", border: "1px solid #cbd5e1", background: "#fff" }} />
                  </div>
                )}
              </div>
            </div>
            <aside className="muziki-install-preview" aria-label="Apercu de l'en-tete des documents">
              <div style={{ fontSize: "11px", fontWeight: "800", color: "#64748b", textTransform: "uppercase", letterSpacing: ".06em" }}>Apercu PDF / e-mail</div>
              {formInstall.logo && <img src={formInstall.logo} alt="Logo de l'association" style={{ display: "block", maxWidth: "100%", maxHeight: "130px", objectFit: "contain", margin: "14px auto" }} />}
              <div style={{ color: "var(--brand-primary)", fontSize: "18px", fontWeight: "900", overflowWrap: "anywhere" }}>{formInstall.nomAssociation || "Nom de l'association"}</div>
              {formInstall.slogan && <div style={{ color: "var(--brand-secondary)", marginTop: "4px", fontWeight: "700" }}>{formInstall.slogan}</div>}
              <div className="muziki-install-preview-mark" />
              <div style={{ color: "#475569", fontSize: "12px", lineHeight: 1.6 }}>{[formInstall.adresseSiege, formInstall.telephone, formInstall.email].filter(Boolean).join(" | ") || "Adresse | Telephone | E-mail"}</div>
              <div style={{ display: "flex", gap: "8px", marginTop: "14px" }}>{[brandColors.primary, brandColors.secondary, brandColors.accent].map((color) => <span key={color} style={{ width: "28px", height: "28px", borderRadius: "50%", background: color, border: "1px solid #cbd5e1" }} />)}</div>
            </aside>
            </div>

            {installationError && <div role="alert" style={{ marginTop: "10px", padding: "8px 10px", borderRadius: "8px", background: "#fef2f2", color: "#991b1b", fontSize: "12px", fontWeight: "700" }}>{installationError}</div>}

            <div className="muziki-install-actions" style={{ display: "flex", justifyContent: "flex-end", gap: "8px", marginTop: "12px" }}>
              <button
                type="button"
                onClick={fermerModalInstall}
                style={{ padding: "8px 13px", borderRadius: "8px", border: "1px solid #cbd5e1", backgroundColor: "#f8fafc", color: "#0f172a", fontWeight: "700", fontSize: "12px", cursor: "pointer" }}
              >
                Fermer
              </button>
              <button
                type="button"
                onClick={enregistrerConfigurationAssociation}
                style={{ padding: "8px 14px", borderRadius: "8px", border: "none", backgroundColor: "#0f766e", color: "#ffffff", fontWeight: "800", fontSize: "12px", cursor: "pointer" }}
              >
                Enregistrer l&apos;inscription
              </button>
            </div>
          </div>
        </div>
      )}

      <div style={{ background: themeActif.bg, color: themeActif.text, padding: "10px 14px", borderBottom: "1px solid #cbd5e1", display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: "8px" }}>
        <div style={{ fontSize: "16px", fontWeight: "900" }}>
          {configInstallation?.nomAssociation || formInstall.nomAssociation || "Muziki"}
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
          <select
            aria-label="Choisir le theme"
            value={configInstallation?.themeId || formInstall.themeId || "nantes-ardoise"}
            onChange={(e) => {
              const newTheme = e.target.value;
              setFormInstall((p) => ({ ...p, themeId: newTheme }));
              setConfigInstallation((prev) => {
                const updated = { ...(prev || {}), themeId: newTheme };
                try { localStorage.setItem("muziki_config_installation", JSON.stringify(updated)); } catch {}
                return updated;
              });
            }}
            style={{ padding: "4px 8px", borderRadius: "7px", border: "1px solid #94a3b8", fontSize: "11px", fontWeight: "700", backgroundColor: "#ffffff", color: "#0f172a" }}
          >
            {MUZIKI_THEMES_10.map((th) => (
              <option key={th.id} value={th.id}>Theme : {th.nom}</option>
            ))}
          </select>
          <button
            type="button"
            onClick={() => setAfficherModalInstall(true)}
            style={{ padding: "4px 9px", borderRadius: "7px", border: "1px solid #94a3b8", backgroundColor: "#ffffff", color: "#0f172a", fontSize: "11px", fontWeight: "700", cursor: "pointer" }}
          >
            Parametres installation
          </button>
          <button
            type="button"
            onClick={() => setAfficherDashboardInstallations((v) => !v)}
            style={{ padding: "4px 9px", borderRadius: "7px", border: "1px solid #94a3b8", backgroundColor: "#ffffff", color: "#0f172a", fontSize: "11px", fontWeight: "700", cursor: "pointer" }}
          >
            Dashboard ({listeInstallations.length})
          </button>
        </div>
      </div>

      {afficherDashboardInstallations && (
        <DashboardInstallationsEditeur
          installations={listeInstallations}
          onFermer={() => setAfficherDashboardInstallations(false)}
        />
      )}

      <DashboardInstallationsEditeur installations={listeInstallations} />
      </>
  );
}