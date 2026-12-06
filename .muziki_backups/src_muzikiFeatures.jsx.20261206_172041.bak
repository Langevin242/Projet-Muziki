import React, { useState, useEffect } from "react";
import { resolveApiConfig } from "./auth/apiConfig.js";

const API_CONFIG = resolveApiConfig(import.meta.env?.VITE_API_URL);
const API_BASE = API_CONFIG.baseUrl;
const getApiAuthHeaders = () => {
  const context = typeof window !== "undefined" ? window.MUZIKI_AUTH_CONTEXT : null;
  return {
    ...(context?.accessToken ? { Authorization: `Bearer ${context.accessToken}` } : {}),
    ...(context?.associationId ? { "X-Association-ID": context.associationId } : {}),
  };
};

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
  const [formInstall, setFormInstall] = useState(() => {
    try {
      const saved = JSON.parse(localStorage.getItem("muziki_config_installation") || "null");
      return {
        montantMensuel: saved?.montantMensuel ?? "20",
        devise: saved?.devise ?? "EUR",
        pays: saved?.pays ?? "France",
        email: saved?.email ?? "",
        nomAssociation: saved?.nomAssociation ?? "",
        themeId: saved?.themeId ?? "nantes-ardoise",
      };
    } catch {
      return {
        montantMensuel: "20",
        devise: "EUR",
        pays: "France",
        email: "",
        nomAssociation: "",
        themeId: "nantes-ardoise",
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
      const themeId = event.detail;
      if (!MUZIKI_THEMES_10.some((theme) => theme.id === themeId)) return;
      setFormInstall((prev) => ({ ...prev, themeId }));
      setConfigInstallation((prev) => ({ ...(prev || {}), themeId }));
      try {
        const saved = JSON.parse(localStorage.getItem("muziki_config_installation") || "null");
        localStorage.setItem("muziki_config_installation", JSON.stringify({ ...(saved || {}), themeId }));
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
      const saved = JSON.parse(localStorage.getItem("muziki_config_installation") || "null");
      if (saved && typeof saved === "object") {
        const cleaned = { ...saved };
        delete cleaned.carteTitulaire;
        delete cleaned.carteNumero;
        delete cleaned.carteExpiration;
        delete cleaned.carteCvc;
        localStorage.setItem("muziki_config_installation", JSON.stringify(cleaned));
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
          { headers: getApiAuthHeaders() },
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
          localStorage.setItem("muziki_abonnement_actif", "true");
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
      devise: String(formInstall.devise || "EUR").toUpperCase(),
      pays: String(formInstall.pays || "France").trim(),
      email: String(formInstall.email || "").trim(),
      themeId: formInstall.themeId || "nantes-ardoise",
    };
    try {
      localStorage.setItem("muziki_config_installation", JSON.stringify(savedData));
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

  const themeActif = MUZIKI_THEMES_10.find((t) => t.id === (configInstallation?.themeId || formInstall.themeId)) || MUZIKI_THEMES_10[0];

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
                    <option value="EUR">EUR ()</option>
                    <option value="CDF">CDF (FC)</option>
                    <option value="USD">USD ($)</option>
                    <option value="XAF">XAF (FCFA)</option>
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

              <div style={{ padding: "11px", borderRadius: "10px", border: "1px solid #cbd5e1", backgroundColor: "#f8fafc", boxSizing: "border-box" }}>
                <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: "6px", marginBottom: "6px" }}>
                  <div style={{ fontWeight: "800", color: "#0f172a", fontSize: "13.5px" }}>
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
                style={{ padding: "8px 13px", borderRadius: "8px", border: "1px solid #cbd5e1", backgroundColor: "#f8fafc", color: "#0f172a", fontWeight: "700", fontSize: "12px", cursor: "pointer" }}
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
        </div>
      </div>

      </>
  );
}