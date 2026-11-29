import React, { useState } from "react";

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
              <strong>{inst.nomAssociation || "Association"}</strong> — {inst.pays || "Pays non precise"} ({inst.devise || "EUR"}) • Cotisation attendue : {inst.montantMensuel || 0}/mois • Mail : {inst.email || "-"} • Paiement : {inst.carteValidee ? "Carte enregistree" : "En attente"}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export function BarreSupportEtMarqueMuziki({ pays, onOuvrirDashboard }) {
  const drapeauBg = getCouleursDrapeauPays(pays);
  const estClair = String(pays || "").toLowerCase().includes("france") || String(pays || "").toLowerCase() === "fr";
  return (
    <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: "10px", padding: "10px 14px", borderTop: "1px solid #e2e8f0", marginTop: "16px", flexWrap: "wrap" }}>
      <div style={{ display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
        <a
          href="mailto:langevincom@gmail.com?subject=Support%20Muziki"
          style={{
            display: "inline-flex",
            alignItems: "center",
            gap: "6px",
            padding: "5px 10px",
            borderRadius: "999px",
            background: drapeauBg,
            color: estClair ? "#0f172a" : "#ffffff",
            border: "1px solid rgba(15, 23, 42, 0.25)",
            fontSize: "11px",
            fontWeight: "800",
            textDecoration: "none",
            textShadow: estClair ? "0 0 4px #ffffff" : "0 1px 2px rgba(0,0,0,0.45)"
          }}
        >
          Support ({pays || "Global"})
        </a>
        <span style={{ fontSize: "12px", fontWeight: "800", color: "#334155", letterSpacing: "0.02em" }}>
          Muziki
        </span>
      </div>
      {typeof onOuvrirDashboard === "function" && (
        <button
          type="button"
          onClick={onOuvrirDashboard}
          style={{ padding: "5px 10px", borderRadius: "8px", border: "1px solid #cbd5e1", backgroundColor: "#ffffff", color: "#0f172a", fontSize: "11px", fontWeight: "700", cursor: "pointer" }}
        >
          Dashboard installations
        </button>
      )}
    </div>
  );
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

  const themeActif = MUZIKI_THEMES_10.find((t) => t.id === (configInstallation?.themeId || formInstall.themeId)) || MUZIKI_THEMES_10[0];

  return (
    <>
      {afficherModalInstall && (
        <div style={{ position: "fixed", inset: 0, backgroundColor: "rgba(15, 23, 42, 0.65)", zIndex: 9999, display: "flex", alignItems: "center", justifyContent: "center", padding: "14px", overflowY: "auto" }}>
          <div style={{ width: "100%", maxWidth: "540px", backgroundColor: "#ffffff", borderRadius: "14px", padding: "18px", border: "1px solid #cbd5e1", maxHeight: "92vh", overflowY: "auto" }}>
            <h3 style={{ margin: "0 0 6px 0", fontSize: "16px", fontWeight: "800", color: "#0f172a" }}>
              Installation & Configuration — Muziki
            </h3>
            <p style={{ margin: "0 0 12px 0", fontSize: "12px", color: "#475569" }}>
              Parametrez votre association, votre theme et votre inscription. Une notification sera envoyee a langevincom@gmail.com.
            </p>
            <div style={{ display: "grid", gap: "8px", fontSize: "12px" }}>
              <label>
                <strong>Nom de l'association (affiche en en-tete)</strong>
                <input type="text" value={formInstall.nomAssociation} onChange={(e) => setFormInstall((p) => ({ ...p, nomAssociation: e.target.value }))} placeholder="Ex: Association Muziki" style={{ width: "100%", padding: "7px 10px", borderRadius: "8px", border: "1px solid #cbd5e1", marginTop: "3px" }} />
              </label>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "8px" }}>
                <label>
                  <strong>Montant attendu par mois</strong>
                  <input type="number" min="0" value={formInstall.montantMensuel} onChange={(e) => setFormInstall((p) => ({ ...p, montantMensuel: e.target.value }))} style={{ width: "100%", padding: "7px 10px", borderRadius: "8px", border: "1px solid #cbd5e1", marginTop: "3px" }} />
                </label>
                <label>
                  <strong>Devise utilisee</strong>
                  <select value={formInstall.devise} onChange={(e) => setFormInstall((p) => ({ ...p, devise: e.target.value }))} style={{ width: "100%", padding: "7px 10px", borderRadius: "8px", border: "1px solid #cbd5e1", marginTop: "3px" }}>
                    <option value="EUR">EUR ()</option>
                    <option value="CDF">CDF (FC)</option>
                    <option value="USD">USD ($)</option>
                    <option value="XAF">XAF (FCFA)</option>
                  </select>
                </label>
              </div>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "8px" }}>
                <label>
                  <strong>Pays</strong>
                  <input type="text" value={formInstall.pays} onChange={(e) => setFormInstall((p) => ({ ...p, pays: e.target.value }))} placeholder="Ex: France" style={{ width: "100%", padding: "7px 10px", borderRadius: "8px", border: "1px solid #cbd5e1", marginTop: "3px" }} />
                </label>
                <label>
                  <strong>Adresse mail</strong>
                  <input type="email" value={formInstall.email} onChange={(e) => setFormInstall((p) => ({ ...p, email: e.target.value }))} placeholder="contact@association.org" style={{ width: "100%", padding: "7px 10px", borderRadius: "8px", border: "1px solid #cbd5e1", marginTop: "3px" }} />
                </label>
              </div>
              <label>
                <strong>Theme d'ecran & fond (10 choix)</strong>
                <select value={formInstall.themeId} onChange={(e) => setFormInstall((p) => ({ ...p, themeId: e.target.value }))} style={{ width: "100%", padding: "7px 10px", borderRadius: "8px", border: "1px solid #cbd5e1", marginTop: "3px" }}>
                  {MUZIKI_THEMES_10.map((th) => (
                    <option key={th.id} value={th.id}>{th.nom}</option>
                  ))}
                </select>
              </label>
              <div style={{ padding: "10px", borderRadius: "10px", border: "1px solid #e2e8f0", backgroundColor: "#f8fafc" }}>
                <div style={{ fontWeight: "800", marginBottom: "6px", color: "#0f172a" }}>Inscription — Paiement par carte bancaire</div>
                <div style={{ display: "grid", gap: "6px" }}>
                  <input type="text" value={formInstall.carteTitulaire} onChange={(e) => setFormInstall((p) => ({ ...p, carteTitulaire: e.target.value }))} placeholder="Titulaire de la carte" style={{ width: "100%", padding: "6px 9px", borderRadius: "7px", border: "1px solid #cbd5e1" }} />
                  <input type="text" value={formInstall.carteNumero} onChange={(e) => setFormInstall((p) => ({ ...p, carteNumero: e.target.value }))} placeholder="Numero de carte bancaire" style={{ width: "100%", padding: "6px 9px", borderRadius: "7px", border: "1px solid #cbd5e1" }} />
                  <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "6px" }}>
                    <input type="text" value={formInstall.carteExpiration} onChange={(e) => setFormInstall((p) => ({ ...p, carteExpiration: e.target.value }))} placeholder="MM/AA" style={{ padding: "6px 9px", borderRadius: "7px", border: "1px solid #cbd5e1" }} />
                    <input type="text" value={formInstall.carteCvc} onChange={(e) => setFormInstall((p) => ({ ...p, carteCvc: e.target.value }))} placeholder="CVC" style={{ padding: "6px 9px", borderRadius: "7px", border: "1px solid #cbd5e1" }} />
                  </div>
                </div>
              </div>
            </div>
            <div style={{ display: "flex", justifyContent: "flex-end", gap: "8px", marginTop: "14px" }}>
              <button
                type="button"
                onClick={() => {
                  const carteOk = Boolean(String(formInstall.carteNumero || "").replace(/\s+/g, "").length >= 12);
                  const savedData = {
                    nomAssociation: String(formInstall.nomAssociation || "").trim() || "Mon Association",
                    montantMensuel: Number(formInstall.montantMensuel) || 0,
                    devise: String(formInstall.devise || "EUR").toUpperCase(),
                    pays: String(formInstall.pays || "France").trim(),
                    email: String(formInstall.email || "").trim(),
                    themeId: formInstall.themeId || "nantes-ardoise",
                    carteValidee: carteOk
                  };
                  try { localStorage.setItem("muziki_config_installation", JSON.stringify(savedData)); } catch {}
                  setConfigInstallation(savedData);
                  const nextList = notifierInstallationEditeur(savedData);
                  setListeInstallations(nextList);
                  setAfficherModalInstall(false);
                }}
                style={{ padding: "8px 14px", borderRadius: "8px", border: "none", backgroundColor: "#0f766e", color: "#ffffff", fontWeight: "800", fontSize: "12px", cursor: "pointer" }}
              >
                Valider l'installation & inscrire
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
      <BarreSupportEtMarqueMuziki
        pays={configInstallation?.pays || formInstall.pays || "France"}
        onOuvrirDashboard={() => setAfficherDashboardInstallations(true)}
      />
    </>
  );
}