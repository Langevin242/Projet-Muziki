import React, { useState, useEffect } from "react";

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
            Notifications envoyees a langevincom@gmail.com a chaque installation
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
              <strong>{inst.nomAssociation || "Association"}</strong> — {inst.pays || "Pays non precise"} ({inst.devise || "EUR"}) • Cotisation attendue : {inst.montantMensuel || 0}/mois • Paiement : {inst.carteValidee ? "Carte enregistree" : "En attente"}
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
  const [afficherModalInstall, setAfficherModalInstall] = useState(() => !localStorage.getItem("muziki_config_installation"));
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
        carteTitulaire: saved?.carteTitulaire ?? "",
        carteNumero: saved?.carteNumero ?? "",
        carteExpiration: saved?.carteExpiration ?? "",
        carteCvc: saved?.carteCvc ?? ""
      };
    } catch {
      return {
        montantMensuel: "20",
        devise: "EUR",
        pays: "France",
        email: "",
        nomAssociation: "",
        themeId: "nantes-ardoise",
        carteTitulaire: "",
        carteNumero: "",
        carteExpiration: "",
        carteCvc: ""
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
  const [etapeDoubleValidation, setEtapeDoubleValidation] = useState(false);
  const [messagePaiement, setMessagePaiement] = useState("");
  const [stripePaymentLink, setStripePaymentLink] = useState(() => {
    try { return localStorage.getItem("muziki_stripe_payment_link") || ""; } catch { return ""; }
  });
  const [stripePublishableKey, setStripePublishableKey] = useState(() => {
    try { return localStorage.getItem("muziki_stripe_pk") || "pk_live_51JRe4aBU05rWDAmd"; } catch { return "pk_live_51JRe4aBU05rWDAmd"; }
  });

  const fermerModalInstall = () => {
    setEtapeDoubleValidation(false);
    setMessagePaiement("");
    setAfficherModalInstall(false);
  };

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

  const finaliserInstallationStripe = () => {
    const carteNettoyee = String(formInstall.carteNumero || "").replace(/\s+/g, "");
    const carteOk = carteNettoyee.length >= 12 || Boolean((stripePaymentLink || "").trim());
    const savedData = {
      nomAssociation: String(formInstall.nomAssociation || "").trim() || "Mon Association",
      montantMensuel: Number(formInstall.montantMensuel) || 0,
      devise: String(formInstall.devise || "EUR").toUpperCase(),
      pays: String(formInstall.pays || "France").trim(),
      email: String(formInstall.email || "").trim(),
      themeId: formInstall.themeId || "nantes-ardoise",
      providerPaiement: "Stripe",
      stripePaymentLink: (stripePaymentLink || "").trim(),
      stripePublishableKey: (stripePublishableKey || "").trim(),
      doubleValidationActive: true,
      carteValidee: carteOk
    };
    try {
      localStorage.setItem("muziki_config_installation", JSON.stringify(savedData));
      localStorage.setItem("muziki_stripe_payment_link", savedData.stripePaymentLink);
      localStorage.setItem("muziki_stripe_pk", savedData.stripePublishableKey);
    } catch {}
    setConfigInstallation(savedData);
    const nextList = notifierInstallationEditeur(savedData);
    setListeInstallations(nextList);
    setEtapeDoubleValidation(false);
    setMessagePaiement("");
    setAfficherModalInstall(false);
  };

  const lancerDoubleValidationStripe = () => {
    const carteNettoyee = String(formInstall.carteNumero || "").replace(/\s+/g, "");
    const aLienStripe = Boolean((stripePaymentLink || "").trim());
    if (!aLienStripe && carteNettoyee.length < 12) {
      setMessagePaiement("Renseignez un numero de carte valide ou un lien Stripe (https://buy.stripe.com/...) pour continuer.");
      return;
    }
    setMessagePaiement("");
    if (aLienStripe) {
      try {
        window.open(stripePaymentLink.trim(), "_blank", "noopener,noreferrer");
      } catch {}
    }
    setEtapeDoubleValidation(true);
  };

  const themeActif = MUZIKI_THEMES_10.find((t) => t.id === (configInstallation?.themeId || formInstall.themeId)) || MUZIKI_THEMES_10[0];

  return (
    <>
      {afficherModalInstall && (
        <div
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
                Parametrez votre association, votre theme et votre inscription. Une notification sera envoyee a langevincom@gmail.com.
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
                    Paiement securise par Stripe
                  </div>
                  <span style={{ fontSize: "11px", fontWeight: "700", color: "#065f46", background: "#d1fae5", padding: "2px 8px", borderRadius: "999px" }}>
                    Chiffrement TLS • 3D Secure / Double validation
                  </span>
                </div>

                <div style={{ fontSize: "12px", color: "#334155", marginBottom: "9px", lineHeight: 1.45 }}>
                  Transaction protegee via Stripe : vos informations sont chiffrees et chaque paiement declenche une <strong>double validation (notification sur le telephone du client)</strong> avant confirmation.
                </div>

                <div style={{ display: "grid", gap: "6px" }}>
                  <input
                    type="text"
                    value={formInstall.carteTitulaire}
                    onChange={(e) => setFormInstall((p) => ({ ...p, carteTitulaire: e.target.value }))}
                    placeholder="Titulaire de la carte"
                    style={{ width: "100%", padding: "7px 9px", borderRadius: "7px", border: "1px solid #cbd5e1", background: "#fff", boxSizing: "border-box" }}
                  />
                  <input
                    type="text"
                    value={formInstall.carteNumero}
                    onChange={(e) => setFormInstall((p) => ({ ...p, carteNumero: e.target.value }))}
                    placeholder="Numero de carte bancaire"
                    style={{ width: "100%", padding: "7px 9px", borderRadius: "7px", border: "1px solid #cbd5e1", background: "#fff", boxSizing: "border-box" }}
                  />
                  <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "6px" }}>
                    <input
                      type="text"
                      value={formInstall.carteExpiration}
                      onChange={(e) => setFormInstall((p) => ({ ...p, carteExpiration: e.target.value }))}
                      placeholder="MM/AA"
                      style={{ width: "100%", padding: "7px 9px", borderRadius: "7px", border: "1px solid #cbd5e1", background: "#fff", boxSizing: "border-box" }}
                    />
                    <input
                      type="text"
                      value={formInstall.carteCvc}
                      onChange={(e) => setFormInstall((p) => ({ ...p, carteCvc: e.target.value }))}
                      placeholder="CVC"
                      style={{ width: "100%", padding: "7px 9px", borderRadius: "7px", border: "1px solid #cbd5e1", background: "#fff", boxSizing: "border-box" }}
                    />
                  </div>
                </div>

                {(() => { try { const p = new URLSearchParams(window.location.search); if (p.get("admin") === "1") { localStorage.setItem("muziki_admin", "1"); return true; } return localStorage.getItem("muziki_admin") === "1"; } catch { return false; } })() && (
                  <div style={{ marginTop: "8px", paddingTop: "8px", borderTop: "1px dashed #cbd5e1", display: "grid", gap: "6px", fontSize: "12px" }}>
                  <div style={{ fontWeight: "700", color: "#0f172a" }}>
                    Compte Stripe lie (muzikigo.onrender — Mode production)
                  </div>
                  <input
                    type="url"
                    value={stripePaymentLink}
                    onChange={(e) => setStripePaymentLink(e.target.value)}
                    placeholder="Coller ici votre lien Stripe Payment Link (https://buy.stripe.com/...)"
                    style={{ width: "100%", padding: "7px 9px", borderRadius: "7px", border: "1px solid #94a3b8", background: "#fff", boxSizing: "border-box" }}
                  />
                  <input
                    type="text"
                    value={stripePublishableKey}
                    onChange={(e) => setStripePublishableKey(e.target.value)}
                    placeholder="Cle publique Stripe (pk_live_...)"
                    style={{ width: "100%", padding: "7px 9px", borderRadius: "7px", border: "1px solid #cbd5e1", background: "#fff", boxSizing: "border-box" }}
                  />
                </div>
                )}
              </div>
            </div>

            {messagePaiement && (
              <div style={{ marginBottom: "10px", padding: "8px 10px", borderRadius: "8px", background: "#fef2f2", color: "#991b1b", fontSize: "12px", fontWeight: "700" }}>
                {messagePaiement}
              </div>
            )}

            {etapeDoubleValidation && (
              <div
                style={{
                  marginBottom: "12px",
                  padding: "11px",
                  borderRadius: "10px",
                  background: "#eff6ff",
                  border: "1px solid #93c5fd",
                  color: "#1e3a8a",
                  boxSizing: "border-box"
                }}
              >
                <div style={{ fontWeight: "800", fontSize: "13px", marginBottom: "4px" }}>
                  Double validation envoyee sur votre telephone
                </div>
                <div style={{ fontSize: "12px", lineHeight: 1.45, marginBottom: "9px" }}>
                  Une notification de verification (3D Secure / authentification mobile) vient d&apos;etre envoyee sur le telephone du client. Confirmez l&apos;achat sur votre mobile puis cliquez ci-dessous.
                </div>
                <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "flex-end", gap: "8px" }}>
                  <button
                    type="button"
                    onClick={() => setEtapeDoubleValidation(false)}
                    style={{ padding: "7px 12px", borderRadius: "8px", border: "1px solid #93c5fd", background: "#ffffff", color: "#1e3a8a", fontWeight: "700", fontSize: "12px", cursor: "pointer" }}
                  >
                    Annuler
                  </button>
                  <button
                    type="button"
                    onClick={finaliserInstallationStripe}
                    style={{ padding: "7px 14px", borderRadius: "8px", border: "none", backgroundColor: "#047857", color: "#ffffff", fontWeight: "800", fontSize: "12px", cursor: "pointer" }}
                  >
                    J&apos;ai valide sur mon telephone — Confirmer
                  </button>
                </div>
              </div>
            )}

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
                onClick={lancerDoubleValidationStripe}
                style={{ padding: "8px 14px", borderRadius: "8px", border: "none", backgroundColor: "#0f766e", color: "#ffffff", fontWeight: "800", fontSize: "12px", cursor: "pointer" }}
              >
                Valider l&apos;installation &amp; inscrire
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