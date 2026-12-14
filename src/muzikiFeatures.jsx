import React, { useState, useEffect } from "react";
import { resolveRuntimeApiConfig } from "./auth/apiConfig.js";
import { MUZIKI_APP_THEMES, normalizeMuzikiTheme } from "./muzikiThemes";
import { normaliserDeviseMonetaire } from "./utils/currency";

const API_CONFIG = resolveRuntimeApiConfig(
  import.meta.env?.VITE_API_URL,
  typeof window !== "undefined" ? window.location : { hostname: "" },
);
const API_BASE = API_CONFIG.baseUrl;
const getApiAuthHeaders = () => {
  const context = typeof window !== "undefined" ? window.MUZIKI_AUTH_CONTEXT : null;
  return {
    ...(context?.accessToken ? { Authorization: `Bearer ${context.accessToken}` } : {}),
    ...(context?.associationId ? { "X-Association-ID": context.associationId } : {}),
  };
};

export const MUZIKI_THEMES_10 = MUZIKI_APP_THEMES.map((theme) => ({
  id: theme.id,
  nom: theme.label,
  bg: theme.id === "sombre-nuit"
    ? "linear-gradient(135deg, #0b1220 0%, #172033 100%)"
    : theme.id === "sable-terre"
      ? "linear-gradient(135deg, #f5efe3 0%, #fffaf0 100%)"
      : theme.id === "ocean-ardoise"
        ? "linear-gradient(135deg, #eaf1f5 0%, #f8fbfc 100%)"
        : theme.id === "sauge-douce"
          ? "linear-gradient(135deg, #edf3eb 0%, #f7faf5 100%)"
          : "linear-gradient(135deg, #f8fafc 0%, #ffffff 100%)",
  accent: theme.id === "sombre-nuit" ? "#60a5fa" : "#2563eb",
  text: theme.id === "sombre-nuit" ? "#f1f5f9" : "#0f172a",
}));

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
      const saved = JSON.parse(__muzikiScopedGet("muziki_config_installation") || "null");
      return saved && typeof saved === "object" ? saved : null;
    } catch {
      return null;
    }
  });
  const [afficherModalInstall, setAfficherModalInstall] = useState(false);
  const [formInstall, setFormInstall] = useState(() => {
    try {
      const saved = JSON.parse(__muzikiScopedGet("muziki_config_installation") || "null");
      return {
        montantMensuel: saved?.montantMensuel ?? "20",
        devise: normaliserDeviseMonetaire(saved?.devise, "EUR"),
        pays: saved?.pays ?? "France",
        email: saved?.email ?? "",
        nomAssociation: saved?.nomAssociation ?? "",
        themeId: normalizeMuzikiTheme(saved?.themeId),
      };
    } catch {
      return {
        montantMensuel: "20",
        devise: "EUR",
        pays: "France",
        email: "",
        nomAssociation: "",
        themeId: "clair-classique",
      };
    }
  });
  const [paiementStripe, setPaiementStripe] = useState({
    statut: "idle",
    message: "",
  });

  const fermerModalInstall = () => {
    setAfficherModalInstall(false);
  };

  const [etapeDoubleValidation, setEtapeDoubleValidation] = useState(false);
  const [messagePaiement, setMessagePaiement] = useState("");
  useEffect(() => {
    const changeTheme = (event) => {
      const themeId = normalizeMuzikiTheme(event.detail);
      if (!MUZIKI_THEMES_10.some((theme) => theme.id === themeId)) return;
      setFormInstall((prev) => ({ ...prev, themeId }));
      setConfigInstallation((prev) => ({ ...(prev || {}), themeId }));
      try {
        const saved = JSON.parse(__muzikiScopedGet("muziki_config_installation") || "null");
        __muzikiScopedSet("muziki_config_installation", JSON.stringify({ ...(saved || {}), themeId }));
      } catch {
        window.alert("Les couleurs ont été appliquées, mais n'ont pas pu être enregistrées sur cet appareil.");
      }
    };
    window.addEventListener("muziki:theme-changed", changeTheme);
    return () => window.removeEventListener("muziki:theme-changed", changeTheme);
  }, []);

  useEffect(() => {
    try {
      localStorage.removeItem("muziki_stripe_payment_link");
      localStorage.removeItem("muziki_stripe_pk");
      localStorage.removeItem("muziki_admin");
      localStorage.removeItem("muziki_installations_suivi");
      const saved = JSON.parse(__muzikiScopedGet("muziki_config_installation") || "null");
      if (saved && typeof saved === "object") {
        const cleaned = { ...saved };
        delete cleaned.carteTitulaire;
        delete cleaned.carteNumero;
        delete cleaned.carteExpiration;
        delete cleaned.carteCvc;
        __muzikiScopedSet("muziki_config_installation", JSON.stringify(cleaned));
      }
    } catch {
      setPaiementStripe({
        statut: "error",
        message: "Impossible de nettoyer les anciennes données de paiement locales.",
      });
    }
  }, []);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const billing = params.get("billing");
    const sessionId = params.get("session_id");
    if (billing !== "success" && billing !== "cancelled") return undefined;

    setAfficherModalInstall(true);
    if (billing === "cancelled") {
      setPaiementStripe({
        statut: "cancelled",
        message: "Paiement annulé. Aucune souscription n’a été activée.",
      });
      window.history.replaceState({}, "", window.location.pathname + window.location.hash);
      return undefined;
    }
    if (!API_BASE) {
      setPaiementStripe({
        statut: "error",
        message: API_CONFIG.error || "Le paiement sécurisé nécessite une API configurée via VITE_API_URL; l’essai local reste disponible.",
      });
      window.history.replaceState({}, "", window.location.pathname + window.location.hash);
      return undefined;
    }
    if (!sessionId) {
      setPaiementStripe({
        statut: "error",
        message: "Identifiant de paiement manquant; aucun paiement n’a été confirmé.",
      });
      return undefined;
    }

    window.history.replaceState({}, "", window.location.pathname + window.location.hash);
    setPaiementStripe({
      statut: "pending",
      message: "Paiement reçu par Stripe; attente de la confirmation sécurisée du serveur.",
    });

    let active = true;
    let timer;
    let attempts = 0;
    const verifierConfirmation = async () => {
      try {
        const response = await fetch(
          `${API_BASE}/api/stripe/payment-status/${encodeURIComponent(sessionId)}`,
          { credentials: "include", headers: getApiAuthHeaders() },
        );
        const result = await response.json();
        if (!active) return;
        if (!response.ok) throw new Error(result.detail || "État de paiement indisponible.");
        if (
          result.confirmedByWebhook === true &&
          result.paymentStatus === "paid" &&
          Number.isFinite(Number(result.currentPeriodEnd))
        ) {
          const finAbonnement = Number(result.currentPeriodEnd) * 1000;
          if (finAbonnement <= Date.now()) {
            throw new Error("La période Stripe retournée est déjà expirée.");
          }
          __muzikiScopedSet("muziki_abonnement_actif", "true");
          localStorage.setItem("muziki_abonnement_fin", String(finAbonnement));
          window.dispatchEvent(new Event("muziki:billing-verified"));
          setPaiementStripe({
            statut: "paid",
            message: `Paiement confirmé par webhook Stripe. Abonnement actif jusqu’au ${new Date(finAbonnement).toLocaleDateString("fr-FR")}.`,
          });
          return;
        }
        if (["failed", "canceled", "expired"].includes(result.paymentStatus)) {
          setPaiementStripe({
            statut: "error",
            message: "Stripe indique que le paiement n’a pas abouti; l’abonnement reste inactif.",
          });
          return;
        }
        attempts += 1;
        if (attempts >= 24) {
          setPaiementStripe({
            statut: "pending",
            message: "La confirmation webhook est toujours en attente. L’abonnement ne sera pas activé avant vérification.",
          });
          return;
        }
        timer = window.setTimeout(verifierConfirmation, 2500);
      } catch (error) {
        if (active) {
          setPaiementStripe({
            statut: "error",
            message: error.message || "Impossible de vérifier le paiement auprès du serveur.",
          });
        }
      }
    };
    verifierConfirmation();
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, []);

  useEffect(() => {
    if (!afficherModalInstall) return;
    const onKeyDown = (e) => {
      if (e.key === "Escape") {
        setEtapeDoubleValidation(false);
        setMessagePaiement("");
        setAfficherModalInstall(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [afficherModalInstall]);

  const enregistrerConfiguration = () => {
    const savedData = {
      nomAssociation: String(formInstall.nomAssociation || "").trim() || "Mon Association",
      montantMensuel: Number(formInstall.montantMensuel) || 0,
      devise: normaliserDeviseMonetaire(formInstall.devise, "EUR"),
      pays: String(formInstall.pays || "France").trim(),
      email: String(formInstall.email || "").trim(),
      themeId: normalizeMuzikiTheme(formInstall.themeId),
    };
    try {
      __muzikiScopedSet("muziki_config_installation", JSON.stringify(savedData));
    } catch {
      setPaiementStripe({
        statut: "error",
        message: "Impossible d’enregistrer la configuration sur cet appareil.",
      });
      return;
    }
    setConfigInstallation(savedData);
    setAfficherModalInstall(false);
  };

  const demarrerPaiementStripe = async () => {
    if (!API_BASE) {
      setPaiementStripe({
        statut: "error",
        message: API_CONFIG.error || "Configurez VITE_API_URL pour activer le paiement sécurisé. La configuration locale reste disponible.",
      });
      return;
    }
    setPaiementStripe({ statut: "starting", message: "Création sécurisée de la session Stripe…" });
    try {
      const response = await fetch(`${API_BASE}/api/stripe/checkout-session`, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json", ...getApiAuthHeaders() },
        body: JSON.stringify({ email: String(formInstall.email || "").trim() }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.detail || "Impossible de créer la session Stripe.");
      if (
        typeof result.url !== "string" ||
        !result.url.startsWith("https://checkout.stripe.com/")
      ) {
        throw new Error("Le serveur a retourné une adresse Stripe invalide.");
      }
      window.location.assign(result.url);
    } catch (error) {
      setPaiementStripe({
        statut: "error",
        message: error.message || "Le paiement sécurisé n’est pas disponible.",
      });
    }
  };

  return (
    <>
      {afficherModalInstall && (
        <div
          id="muziki-installation-modal-overlay"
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
            onClick={(e) => e.stopPropagation()}
            style={{
              position: "relative",
              width: "100%",
              maxWidth: "560px",
              maxHeight: "90vh",
              overflowY: "auto",
              background: "var(--muziki-surface, #ffffff)",
              color: "var(--muziki-text, #0f172a)",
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
                border: "1px solid var(--muziki-border, #cbd5e1)",
                background: "var(--muziki-surface-alt, #f8fafc)",
                color: "var(--muziki-text, #0f172a)",
                fontSize: "18px",
                fontWeight: "700",
                lineHeight: 1,
                cursor: "pointer"
              }}
            >
              ✕
            </button>

            <div style={{ paddingRight: "40px", marginBottom: "14px" }}>
              <div style={{ fontSize: "18px", fontWeight: "800", color: "var(--muziki-text, #0f172a)" }}>
                Installation &amp; Configuration — Muziki
              </div>
              <div style={{ fontSize: "12.5px", color: "var(--muziki-muted, #475569)", marginTop: "3px" }}>
                Configurez les informations de votre association et son thème.
              </div>
            </div>

            <div style={{ display: "grid", gap: "10px", marginBottom: "14px" }}>
              <label style={{ display: "block" }}>
                <strong>Nom de l&apos;association (affiche en en-tete)</strong>
                <input
                  type="text"
                  value={formInstall.nomAssociation}
                  onChange={(e) => setFormInstall((p) => ({ ...p, nomAssociation: e.target.value }))}
                  placeholder="Ex: Association Muziki"
                  style={{ width: "100%", padding: "7px 10px", borderRadius: "8px", border: "1px solid #cbd5e1", marginTop: "3px", boxSizing: "border-box" }}
                />
              </label>

              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "8px" }}>
                <label style={{ display: "block" }}>
                  <strong>Montant attendu par mois</strong>
                  <input
                    type="text"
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
                    <option value="EUR">EUR</option>
                    <option value="CDF">CDF</option>
                    <option value="USD">USD</option>
                    <option value="GBP">GBP</option>
                    <option value="XAF">XAF</option>
                    <option value="XOF">XOF</option>
                  </select>
                </label>
              </div>

              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "8px" }}>
                <label style={{ display: "block" }}>
                  <strong>Pays</strong>
                  <input
                    type="text"
                    value={formInstall.pays}
                    onChange={(e) => setFormInstall((p) => ({ ...p, pays: e.target.value }))}
                    placeholder="Ex: France"
                    style={{ width: "100%", padding: "7px 10px", borderRadius: "8px", border: "1px solid #cbd5e1", marginTop: "3px", boxSizing: "border-box" }}
                  />
                </label>
                <label style={{ display: "block" }}>
                  <strong>Adresse mail</strong>
                  <input
                    type="email"
                    value={formInstall.email}
                    onChange={(e) => setFormInstall((p) => ({ ...p, email: e.target.value }))}
                    placeholder="contact@association.org"
                    style={{ width: "100%", padding: "7px 10px", borderRadius: "8px", border: "1px solid #cbd5e1", marginTop: "3px", boxSizing: "border-box" }}
                  />
                </label>
              </div>

              <label style={{ display: "block" }}>
                <strong>Thème d&apos;écran &amp; fond (5 choix)</strong>
                <select
                  value={formInstall.themeId}
                  onChange={(e) => {
                    const themeId = normalizeMuzikiTheme(e.target.value);
                    setFormInstall((p) => ({ ...p, themeId }));
                    window.dispatchEvent(new CustomEvent("muziki:theme-changed", { detail: themeId }));
                  }}
                  style={{ width: "100%", padding: "7px 10px", borderRadius: "8px", border: "1px solid #cbd5e1", marginTop: "3px", background: "#fff", boxSizing: "border-box" }}
                >
                  {MUZIKI_THEMES_10.map((th) => (
                    <option key={th.id} value={th.id}>{th.nom}</option>
                  ))}
                </select>
              </label>

              <div style={{ padding: "11px", borderRadius: "10px", border: "1px solid var(--muziki-border, #cbd5e1)", backgroundColor: "var(--muziki-surface-alt, #f8fafc)", boxSizing: "border-box" }}>
                <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: "6px", marginBottom: "6px" }}>
                  <div style={{ fontWeight: "800", color: "var(--muziki-text, #0f172a)", fontSize: "13.5px" }}>
                    Paiement sécurisé par Stripe
                  </div>
                  <span style={{ fontSize: "11px", fontWeight: "700", color: "#065f46", background: "#d1fae5", padding: "2px 8px", borderRadius: "999px" }}>
                    Carte saisie uniquement sur Stripe Checkout
                  </span>
                </div>

                <div style={{ fontSize: "12px", color: "#334155", marginBottom: "9px", lineHeight: 1.45 }}>
                  Muziki ne collecte ni ne stocke votre numéro de carte, date d’expiration ou CVC. La session est créée par le serveur; l’abonnement ne s’active qu’après vérification du webhook Stripe.
                </div>

                <button
                  type="button"
                  onClick={demarrerPaiementStripe}
                  disabled={paiementStripe.statut === "starting"}
                  style={{ padding: "8px 14px", borderRadius: "8px", border: "none", backgroundColor: "#0f766e", color: "#ffffff", fontWeight: "800", fontSize: "12px", cursor: "pointer", opacity: paiementStripe.statut === "starting" ? 0.6 : 1 }}
                >
                  {paiementStripe.statut === "starting" ? "Connexion à Stripe…" : "Payer par carte avec Stripe"}
                </button>
                {paiementStripe.message && (
                  <p
                    role="status"
                    aria-live="polite"
                    style={{
                      margin: "9px 0 0",
                      color: paiementStripe.statut === "error" ? "#991b1b" : "#334155",
                      fontSize: "12px",
                      fontWeight: "700",
                    }}
                  >
                    {paiementStripe.message}
                  </p>
                )}
              </div>
            </div>

            <div style={{ display: "flex", justifyContent: "flex-end", gap: "8px", marginTop: "12px" }}>
              <button
                type="button"
                onClick={fermerModalInstall}
                style={{ padding: "8px 13px", borderRadius: "8px", border: "1px solid var(--muziki-border, #cbd5e1)", backgroundColor: "var(--muziki-surface-alt, #f8fafc)", color: "var(--muziki-text, #0f172a)", fontWeight: "700", fontSize: "12px", cursor: "pointer" }}
              >
                Fermer
              </button>
              <button
                type="button"
                onClick={enregistrerConfiguration}
                style={{ padding: "8px 14px", borderRadius: "8px", border: "none", backgroundColor: "#0f766e", color: "#ffffff", fontWeight: "800", fontSize: "12px", cursor: "pointer" }}
              >
                Enregistrer la configuration
              </button>
            </div>
          </div>
        </div>
      )}

      </>
  );
}