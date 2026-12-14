import React, { useEffect, useMemo, useState } from "react";
import { normaliserDeviseMonetaire } from "../utils/currency";

const ONGLETS_MEMBRE = [
  { id: "accueil", label: "Accueil & Réunion", color: "#2563EB", softBg: "#EFF6FF", border: "#93C5FD" },
  { id: "cotisations", label: "Cotisations", color: "#059669", softBg: "#ECFDF5", border: "#6EE7B7" },
  { id: "presences", label: "Présences", color: "#7C3AED", softBg: "#F5F3FF", border: "#C4B5FD" },
  { id: "agenda", label: "Agenda & Fêtes", color: "#D97706", softBg: "#FFFBEB", border: "#FCD34D" },
  { id: "comptes_rendus", label: "Comptes rendus", color: "#E11D48", softBg: "#FFF1F2", border: "#FDA4AF" },
];

const normaliserTexteLogin = (val) =>
  String(val || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "");

export function genererIdentifiantMembre(membre, index = 0, existants = new Set()) {
  const det = membre?.details && typeof membre.details === "object" ? membre.details : {};
  const prenom = String(
    membre?.prenom ?? membre?.["prénom"] ?? membre?.first_name ?? membre?.firstName ?? det?.prenom ?? ""
  ).trim();
  const nom = String(
    membre?.nom ?? membre?.last_name ?? membre?.lastName ?? det?.nom ?? membre?.name ?? ""
  ).trim();

  const nomClean = normaliserTexteLogin(nom) || `membre${index + 1}`;
  const initPrenom = normaliserTexteLogin(prenom).slice(0, 1) || "m";
  const base = `${nomClean}${initPrenom}`;

  if (!existants || !(existants instanceof Set)) return base;
  if (!existants.has(base)) {
    existants.add(base);
    return base;
  }
  let suffix = 1;
  while (existants.has(`${base}${suffix}`)) {
    suffix += 1;
  }
  const uniqueLogin = `${base}${suffix}`;
  existants.add(uniqueLogin);
  return uniqueLogin;
}

const formaterDateFr = (isoOrDate) => {
  if (!isoOrDate) return "Date à préciser";
  const d = new Date(isoOrDate);
  if (Number.isNaN(d.getTime())) return String(isoOrDate);
  return d.toLocaleDateString("fr-FR", {
    weekday: "short",
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
};

const estAJourDeJours = (dateStr, joursCible = 2) => {
  if (!dateStr) return false;
  const cible = new Date(dateStr);
  if (Number.isNaN(cible.getTime())) return false;
  const diffMs = cible.getTime() - Date.now();
  const diffJours = diffMs / (1000 * 60 * 60 * 24);
  return diffJours >= 0 && diffJours <= joursCible + 0.5;
};

const construireLienWhatsApp = (telephone, message) => {
  const digits = String(telephone || "").replace(/[^0-9]/g, "");
  const encoded = encodeURIComponent(String(message || ""));
  return digits ? `https://wa.me/${digits}?text=${encoded}` : `https://wa.me/?text=${encoded}`;
};

export default function EspaceMembreModule({
  membres = [],
  cotisationMensuelle = 0,
  deviseDefaut = "EUR",
  historiqueCotisations = [],
  absences = [],
  reunions = [],
  evenements = [],
  comptesRendus = [],
  formaterMontant,
  getNomMembreSafe,
  onSoumettreDeclarationPaiement,
  onChangerMotDePasseMembre,
}) {
  const deviseActive = normaliserDeviseMonetaire(deviseDefaut, "EUR");
  const [ongletActif, setOngletActif] = useState("accueil");
  const [syncTick, setSyncTick] = useState(0);

  // Authentification locale sur l'appareil (identifiant sauvegardé hors vidage cache)
  const [identifiantSaisi, setIdentifiantSaisi] = useState(() => {
    try {
      return window.localStorage.getItem("muziki_membre_login_saved") || "";
    } catch {
      return "";
    }
  });
  const [motDePasseSaisi, setMotDePasseSaisi] = useState("");
  const [resterConnecte, setResterConnecte] = useState(true);
  const [erreurConnexion, setErreurConnexion] = useState("");
  const [membreConnecteId, setMembreConnecteId] = useState(() => {
    try {
      return window.localStorage.getItem("muziki_membre_session_id") || "";
    } catch {
      return "";
    }
  });

  // Mot de passe & 1re connexion obligatoire
  const [nouveauMdp, setNouveauMdp] = useState("");
  const [confirmationMdp, setConfirmationMdp] = useState("");
  const [messageMdp, setMessageMdp] = useState("");

  // Déclaration de paiement par le membre (statut En attente de validation Trésorier)
  const [montantPaiement, setMontantPaiement] = useState(String(Number(cotisationMensuelle) || 0));
  const [moisPaiement, setMoisPaiement] = useState(() => {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
  });
  const [modePaiement, setModePaiement] = useState("virement");
  const [referencePaiement, setReferencePaiement] = useState("");
  const [declarationsLocales, setDeclarationsLocales] = useState(() => {
    try {
      const raw = window.localStorage.getItem("muziki_declarations_paiement_membre");
      return raw ? JSON.parse(raw) : [];
    } catch {
      return [];
    }
  });
  const [feedbackPaiement, setFeedbackPaiement] = useState("");

  useEffect(() => {
    setMontantPaiement(String(Number(cotisationMensuelle) || 0));
  }, [cotisationMensuelle]);

  // Synchronisation réactive avec les autres modules (événements custom & storage)
  useEffect(() => {
    const rafraichir = () => setSyncTick((t) => t + 1);
    window.addEventListener("muziki:finance-data-updated", rafraichir);
    window.addEventListener("muziki:data-updated", rafraichir);
    window.addEventListener("storage", rafraichir);
    return () => {
      window.removeEventListener("muziki:finance-data-updated", rafraichir);
      window.removeEventListener("muziki:data-updated", rafraichir);
      window.removeEventListener("storage", rafraichir);
    };
  }, []);

  const membresAvecLogin = useMemo(() => {
    const vus = new Set();
    return (Array.isArray(membres) ? membres : []).map((m, idx) => {
      const login = m?.member_login || m?.memberLogin || genererIdentifiantMembre(m, idx, vus);
      const nomComplet =
        typeof getNomMembreSafe === "function"
          ? getNomMembreSafe(m, idx)
          : [m?.prenom || m?.first_name, m?.nom || m?.last_name || m?.name].filter(Boolean).join(" ") ||
            `Membre ${idx + 1}`;
      const det = m?.details && typeof m.details === "object" ? m.details : {};
      const motDePasseInitial =
        m?.mot_de_passe_initial || m?.initial_password || det?.motDePasseInitial || "Muziki2026!";
      const doitChangerMdp = Boolean(
        m?.must_change_password ?? m?.mustChangePassword ?? det?.must_change_password ?? true
      );
      return {
        ...m,
        _login: login,
        _nomComplet: nomComplet,
        _motDePasseInitial: motDePasseInitial,
        _doitChangerMdp: doitChangerMdp,
      };
    });
  }, [membres, getNomMembreSafe, syncTick]);

  const membreActif = useMemo(() => {
    if (!membreConnecteId) return null;
    return (
      membresAvecLogin.find((m) => String(m?.id ?? m?._login) === String(membreConnecteId)) || null
    );
  }, [membresAvecLogin, membreConnecteId]);

  const formatDevise = (valeur) => {
    const num = Number(valeur) || 0;
    if (typeof formaterMontant === "function") {
      return formaterMontant(num, deviseActive);
    }
    return `${num.toLocaleString("fr-FR")} ${deviseActive}`;
  };

  // Calcul statut cotisation & pastille rouge clignotante ALERTE !!! / verte
  const situationCotisation = useMemo(() => {
    const tarifMensuel = Number(cotisationMensuelle) || 0;
    const moisEcoules = Math.max(1, new Date().getMonth() + 1);
    const attendu = tarifMensuel > 0 ? tarifMensuel * moisEcoules : 0;

    const versementsValides = (Array.isArray(historiqueCotisations) ? historiqueCotisations : [])
      .filter((h) => {
        if (!membreActif) return false;
        const idMatch =
          (h?.membreId ?? h?.member_id) != null &&
          membreActif?.id != null &&
          String(h.membreId ?? h.member_id) === String(membreActif.id);
        const nomMatch =
          String(h?.membreNom || h?.member || "").trim().toLowerCase() ===
          String(membreActif?._nomComplet || "").trim().toLowerCase();
        return idMatch || nomMatch;
      });

    const totalPaye = versementsValides.reduce((acc, item) => acc + (Number(item?.montant ?? item?.amount) || 0), 0);
    const soldeRestant = Math.max(0, attendu - totalPaye);
    const moisRetard = tarifMensuel > 0 && soldeRestant > 0 ? Math.max(1, Math.ceil(soldeRestant / tarifMensuel)) : 0;
    const estAJour = soldeRestant <= 0 && (tarifMensuel === 0 || totalPaye >= attendu);

    const enAttente = declarationsLocales.filter(
      (d) => String(d.membreId) === String(membreActif?.id ?? membreActif?._login) && d.statut === "En attente de validation"
    );

    return {
      tarifMensuel,
      totalPaye,
      soldeRestant,
      moisRetard,
      estAJour,
      versementsValides,
      enAttente,
    };
  }, [cotisationMensuelle, historiqueCotisations, membreActif, declarationsLocales, syncTick]);

  // Historique présences du membre
  const presencesMembre = useMemo(() => {
    if (!membreActif) return [];
    return (Array.isArray(absences) ? absences : []).filter((a) => {
      const idMatch =
        (a?.membreId ?? a?.member_id) != null &&
        membreActif?.id != null &&
        String(a.membreId ?? a.member_id) === String(membreActif.id);
      const nomMatch =
        String(a?.membreNom || a?.member || "").trim().toLowerCase() ===
        String(membreActif?._nomComplet || "").trim().toLowerCase();
      return idMatch || nomMatch;
    });
  }, [absences, membreActif, syncTick]);

  // Agenda : réunions, fêtes, mariages, anniversaires
  const listeAgenda = useMemo(() => {
    const items = [];
    (Array.isArray(reunions) ? reunions : []).forEach((r, idx) => {
      items.push({
        id: r?.id || `reunion-${idx}`,
        type: "Réunion",
        titre: r?.titre || r?.title || r?.sujet || "Réunion associative",
        date: r?.date || r?.starts_at || r?.dateReunion || "",
        lieu: r?.lieu || r?.location || "À confirmer",
      });
    });
    (Array.isArray(evenements) ? evenements : []).forEach((ev, idx) => {
      items.push({
        id: ev?.id || `event-${idx}`,
        type: ev?.type || ev?.event_type || "Événement",
        titre: ev?.titre || ev?.title || "Événement de l'association",
        date: ev?.date || ev?.starts_at || "",
        lieu: ev?.lieu || ev?.location_or_link || "À confirmer",
      });
    });
    membresAvecLogin.forEach((m, idx) => {
      const naissance = m?.date_naissance || m?.birth_date || m?.details?.dateNaissance;
      if (naissance) {
        const d = new Date(naissance);
        if (!Number.isNaN(d.getTime())) {
          const now = new Date();
          const prochainAnniv = new Date(now.getFullYear(), d.getMonth(), d.getDate());
          if (prochainAnniv < now) prochainAnniv.setFullYear(now.getFullYear() + 1);
          items.push({
            id: `anniv-${m?.id ?? idx}`,
            type: "Anniversaire",
            titre: `Anniversaire de ${m._nomComplet}`,
            date: prochainAnniv.toISOString(),
            lieu: "Vie associative",
          });
        }
      }
    });
    return items.sort((a, b) => new Date(a.date || "2099-12-31") - new Date(b.date || "2099-12-31"));
  }, [reunions, evenements, membresAvecLogin, syncTick]);

  const prochaineReunion = useMemo(() => {
    const futures = listeAgenda.filter((item) => {
      if (!item.date) return false;
      const d = new Date(item.date);
      return !Number.isNaN(d.getTime()) && d.getTime() >= Date.now() - 3600 * 1000;
    });
    return futures[0] || listeAgenda[0] || null;
  }, [listeAgenda]);

  const handleConnexion = (e) => {
    e.preventDefault();
    const loginNettoye = normaliserTexteLogin(identifiantSaisi);
    const mdpNettoye = String(motDePasseSaisi || "").trim();

    if (!loginNettoye || !mdpNettoye) {
      setErreurConnexion("Saisis ton identifiant (nom + initiale du prénom) et ton mot de passe.");
      return;
    }

    const mdpPersos = (() => {
      try {
        return JSON.parse(window.localStorage.getItem("muziki_membre_passwords") || "{}");
      } catch {
        return {};
      }
    })();

    const trouve = membresAvecLogin.find((m) => normaliserTexteLogin(m._login) === loginNettoye);
    if (!trouve) {
      setErreurConnexion("Identifiant membre introuvable. Vérifie nom + initiale du prénom.");
      return;
    }

    const cleMembre = String(trouve.id ?? trouve._login);
    const mdpAttendu = mdpPersos[cleMembre] || trouve._motDePasseInitial;
    if (mdpNettoye !== mdpAttendu) {
      setErreurConnexion("Mot de passe incorrect.");
      return;
    }

    setErreurConnexion("");
    setMembreConnecteId(cleMembre);
    setMotDePasseSaisi("");

    try {
      window.localStorage.setItem("muziki_membre_login_saved", trouve._login);
      if (resterConnecte) {
        window.localStorage.setItem("muziki_membre_session_id", cleMembre);
      } else {
        window.localStorage.removeItem("muziki_membre_session_id");
      }
    } catch {
      // Ignorer erreurs stockage privé
    }
  };

  const handleDeconnexion = () => {
    setMembreConnecteId("");
    try {
      window.localStorage.removeItem("muziki_membre_session_id");
    } catch {
      // Ignorer
    }
  };

  const handleValiderNouveauMotDePasse = (e) => {
    e.preventDefault();
    if (nouveauMdp.trim().length < 6) {
      setMessageMdp("Choisis un mot de passe d'au moins 6 caractères.");
      return;
    }
    if (nouveauMdp !== confirmationMdp) {
      setMessageMdp("La confirmation ne correspond pas au nouveau mot de passe.");
      return;
    }

    const cleMembre = String(membreActif?.id ?? membreActif?._login);
    try {
      const mdpPersos = JSON.parse(window.localStorage.getItem("muziki_membre_passwords") || "{}");
      const changedFlags = JSON.parse(window.localStorage.getItem("muziki_membre_pwd_changed") || "{}");
      mdpPersos[cleMembre] = nouveauMdp.trim();
      changedFlags[cleMembre] = true;
      window.localStorage.setItem("muziki_membre_passwords", JSON.stringify(mdpPersos));
      window.localStorage.setItem("muziki_membre_pwd_changed", JSON.stringify(changedFlags));
    } catch {
      // Ignorer
    }

    if (typeof onChangerMotDePasseMembre === "function") {
      onChangerMotDePasseMembre(membreActif, nouveauMdp.trim());
    }

    setNouveauMdp("");
    setConfirmationMdp("");
    setMessageMdp("Mot de passe mis à jour avec succès.");
    setSyncTick((t) => t + 1);
  };

  const doitChangerMdpActif = useMemo(() => {
    if (!membreActif) return false;
    const cleMembre = String(membreActif.id ?? membreActif._login);
    try {
      const changedFlags = JSON.parse(window.localStorage.getItem("muziki_membre_pwd_changed") || "{}");
      if (changedFlags[cleMembre]) return false;
    } catch {
      // Ignorer
    }
    return Boolean(membreActif._doitChangerMdp);
  }, [membreActif, syncTick]);

  const handleDeclarerPaiement = (e) => {
    e.preventDefault();
    const montantNum = Number(montantPaiement) || 0;
    if (montantNum <= 0) {
      setFeedbackPaiement("Indique un montant supérieur à 0.");
      return;
    }
    const nouvelleDecl = {
      id: `decl-${Date.now()}`,
      membreId: membreActif?.id ?? membreActif?._login,
      membreNom: membreActif?._nomComplet,
      mois: moisPaiement,
      montant: montantNum,
      devise: deviseActive,
      mode: modePaiement,
      reference: referencePaiement.trim() || `REF-${Date.now().toString().slice(-6)}`,
      statut: "En attente de validation",
      dateDeclaration: new Date().toISOString(),
    };
    const maj = [nouvelleDecl, ...declarationsLocales];
    setDeclarationsLocales(maj);
    try {
      window.localStorage.setItem("muziki_declarations_paiement_membre", JSON.stringify(maj));
    } catch {
      // Ignorer
    }
    if (typeof onSoumettreDeclarationPaiement === "function") {
      onSoumettreDeclarationPaiement(nouvelleDecl);
    }
    setReferencePaiement("");
    setFeedbackPaiement("Paiement déclaré : statut « En attente de validation » transmis au Trésorier.");
  };

  // Écran de connexion Membre
  if (!membreActif) {
    return (
      <div style={{ maxWidth: "460px", margin: "24px auto", padding: "20px", borderRadius: "14px", border: "1px solid var(--muziki-border, #cbd5e1)", backgroundColor: "var(--muziki-surface, #ffffff)", color: "var(--muziki-text, #0f172a)" }}>
        <span style={{ display: "inline-block", padding: "4px 10px", borderRadius: "999px", backgroundColor: "#EFF6FF", color: "#2563EB", fontWeight: "700", fontSize: "12px" }}>
          ESPACE MEMBRE MUZIKI
        </span>
        <h2 style={{ margin: "10px 0 6px", fontSize: "20px", color: "var(--muziki-text, #0f172a)" }}>Connexion Membre</h2>
        <p style={{ margin: "0 0 16px", fontSize: "13px", color: "var(--muziki-muted, #475569)" }}>
          Identifiant : <strong>nom de famille + initiale du prénom</strong> (ex. <code>mbakar</code>). Mot de passe initial fourni par le Président.
        </p>

        <form onSubmit={handleConnexion} style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
          <div>
            <label style={{ display: "block", fontSize: "12px", fontWeight: "700", marginBottom: "4px", color: "var(--muziki-text, #1e293b)" }}>
              Identifiant membre
            </label>
            <input
              type="text"
              value={identifiantSaisi}
              onChange={(e) => setIdentifiantSaisi(e.target.value)}
              placeholder="ex. mbakar"
              style={{ width: "100%", padding: "10px 12px", borderRadius: "8px", border: "1px solid #cbd5e1", fontSize: "14px" }}
            />
          </div>

          <div>
            <label style={{ display: "block", fontSize: "12px", fontWeight: "700", marginBottom: "4px", color: "var(--muziki-text, #1e293b)" }}>
              Mot de passe
            </label>
            <input
              type="password"
              value={motDePasseSaisi}
              onChange={(e) => setMotDePasseSaisi(e.target.value)}
              placeholder="Mot de passe"
              style={{ width: "100%", padding: "10px 12px", borderRadius: "8px", border: "1px solid #cbd5e1", fontSize: "14px" }}
            />
          </div>

          <label style={{ display: "flex", alignItems: "center", gap: "8px", fontSize: "12px", color: "#334155", cursor: "pointer" }}>
            <input
              type="checkbox"
              checked={resterConnecte}
              onChange={(e) => setResterConnecte(e.target.checked)}
            />
            Mémoriser sur cet appareil (sauf vidage du cache ou déconnexion)
          </label>

          {erreurConnexion && (
            <div style={{ padding: "10px", borderRadius: "8px", backgroundColor: "#FEF2F2", color: "#B91C1C", fontSize: "12px", fontWeight: "700" }}>
              {erreurConnexion}
            </div>
          )}

          <button
            type="submit"
            style={{ padding: "11px 14px", borderRadius: "8px", border: "none", backgroundColor: "#2563EB", color: "#ffffff", fontWeight: "700", fontSize: "14px", cursor: "pointer" }}
          >
            Se connecter à mon espace
          </button>
        </form>
      </div>
    );
  }

  // Blocage 1re connexion : changement de mot de passe obligatoire
  if (doitChangerMdpActif) {
    return (
      <div style={{ maxWidth: "460px", margin: "24px auto", padding: "20px", borderRadius: "14px", border: "2px solid var(--muziki-warning, #D97706)", backgroundColor: "var(--muziki-surface-alt, #FFFBEB)", color: "var(--muziki-text, #0f172a)" }}>
        <span style={{ display: "inline-block", padding: "4px 10px", borderRadius: "999px", backgroundColor: "#D97706", color: "#ffffff", fontWeight: "700", fontSize: "12px" }}>
          PREMIÈRE CONNEXION — ACTION REQUISE
        </span>
        <h2 style={{ margin: "10px 0 6px", fontSize: "19px", color: "var(--muziki-text, #0f172a)" }}>
          Définis ton mot de passe personnel
        </h2>
        <p style={{ margin: "0 0 14px", fontSize: "13px", color: "#334155" }}>
          Bonjour <strong>{membreActif._nomComplet}</strong> (identifiant : <code>{membreActif._login}</code>). Remplace le mot de passe initial créé par le Président avant d'accéder à ton espace.
        </p>

        <form onSubmit={handleValiderNouveauMotDePasse} style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
          <input
            type="password"
            value={nouveauMdp}
            onChange={(e) => setNouveauMdp(e.target.value)}
            placeholder="Nouveau mot de passe (min. 6 caractères)"
            style={{ padding: "10px 12px", borderRadius: "8px", border: "1px solid #cbd5e1", backgroundColor: "#ffffff" }}
          />
          <input
            type="password"
            value={confirmationMdp}
            onChange={(e) => setConfirmationMdp(e.target.value)}
            placeholder="Confirmer le nouveau mot de passe"
            style={{ padding: "10px 12px", borderRadius: "8px", border: "1px solid #cbd5e1", backgroundColor: "#ffffff" }}
          />
          {messageMdp && (
            <div style={{ fontSize: "12px", fontWeight: "700", color: "#B91C1C" }}>{messageMdp}</div>
          )}
          <div style={{ display: "flex", gap: "8px", marginTop: "4px" }}>
            <button
              type="submit"
              style={{ flex: 1, padding: "10px 12px", borderRadius: "8px", border: "none", backgroundColor: "#059669", color: "#ffffff", fontWeight: "700", cursor: "pointer" }}
            >
              Valider mon mot de passe
            </button>
            <button
              type="button"
              onClick={handleDeconnexion}
              style={{ padding: "10px 12px", borderRadius: "8px", border: "1px solid #cbd5e1", backgroundColor: "#ffffff", color: "#334155", fontWeight: "600", cursor: "pointer" }}
            >
              Déconnexion
            </button>
          </div>
        </form>
      </div>
    );
  }

  const ongletCourantObj = ONGLETS_MEMBRE.find((o) => o.id === ongletActif) || ONGLETS_MEMBRE[0];
  const dernierCompteRendu = Array.isArray(comptesRendus) && comptesRendus.length > 0 ? comptesRendus[0] : null;

  return (
    <div style={{ maxWidth: "960px", margin: "0 auto", padding: "16px", fontFamily: "system-ui, -apple-system, sans-serif" }}>
      <style>{`
        @keyframes muzikiPulseAlert {
          0%, 100% { opacity: 1; transform: scale(1); }
          50% { opacity: 0.35; transform: scale(1.04); }
        }
        .muziki-pastille-alerte {
          animation: muzikiPulseAlert 1.1s infinite;
        }
      `}</style>

      {/* En-tête rapide : Identité + Pastille rouge clignotante ALERTE !!! ou verte */}
      <div
        style={{
          display: "flex",
          flexWrap: "wrap",
          justifyContent: "space-between",
          alignItems: "center",
          gap: "12px",
          padding: "14px 16px",
          borderRadius: "14px",
          backgroundColor: "var(--muziki-ticker-bg, #0f172a)",
          color: "var(--muziki-ticker-text, #ffffff)",
          marginBottom: "14px",
        }}
      >
        <div>
          <div style={{ fontSize: "12px", color: "#94a3b8" }}>
            Identifiant : <strong style={{ color: "#e2e8f0" }}>{membreActif._login}</strong>
          </div>
          <h2 style={{ margin: "2px 0 0", fontSize: "20px", fontWeight: "800" }}>
            {membreActif._nomComplet}
          </h2>
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: "10px", flexWrap: "wrap" }}>
          {situationCotisation.estAJour ? (
            <span
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: "8px",
                padding: "7px 14px",
                borderRadius: "999px",
                backgroundColor: "#16A34A",
                color: "#ffffff",
                fontWeight: "800",
                fontSize: "13px",
              }}
            >
              <span style={{ width: "10px", height: "10px", borderRadius: "50%", backgroundColor: "#DCFCE7" }} />
              À JOUR
            </span>
          ) : (
            <button
              type="button"
              onClick={() => setOngletActif("cotisations")}
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: "8px",
                padding: "7px 14px",
                borderRadius: "999px",
                backgroundColor: "#DC2626",
                color: "#ffffff",
                fontWeight: "800",
                fontSize: "13px",
                border: "2px solid #FCA5A5",
                cursor: "pointer",
              }}
            >
              <span
                className="muziki-pastille-alerte"
                style={{ width: "11px", height: "11px", borderRadius: "50%", backgroundColor: "#FEF08A" }}
              />
              ALERTE !!! ({situationCotisation.moisRetard} mois • {formatDevise(situationCotisation.soldeRestant)})
            </button>
          )}

          <button
            type="button"
            onClick={handleDeconnexion}
            style={{
              padding: "7px 12px",
              borderRadius: "8px",
              border: "1px solid #334155",
              backgroundColor: "#1e293b",
              color: "#e2e8f0",
              fontSize: "12px",
              fontWeight: "600",
              cursor: "pointer",
            }}
          >
            Déconnexion
          </button>
        </div>
      </div>

      {/* Onglets aux couleurs vives et contrastées (aucun module bureau exposé) */}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))", gap: "8px", marginBottom: "16px" }}>
        {ONGLETS_MEMBRE.map((ong) => {
          const actif = ong.id === ongletActif;
          return (
            <button
              key={ong.id}
              type="button"
              onClick={() => setOngletActif(ong.id)}
              style={{
                padding: "11px 12px",
                borderRadius: "10px",
                border: actif ? `2px solid ${ong.color}` : `1px solid ${ong.border}`,
                backgroundColor: actif ? ong.color : ong.softBg,
                color: actif ? "#ffffff" : ong.color,
                fontWeight: "800",
                fontSize: "13px",
                cursor: "pointer",
                textAlign: "center",
              }}
            >
              {ong.label}
            </button>
          );
        })}
      </div>

      {/* Conteneur principal coloré selon l'onglet actif */}
      <div
        style={{
          padding: "16px",
          borderRadius: "14px",
          border: `2px solid ${ongletCourantObj.color}`,
          backgroundColor: "var(--muziki-surface, #ffffff)",
          color: "var(--muziki-text, #0f172a)",
        }}
      >
        {ongletActif === "accueil" && (
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(240px, 1fr))", gap: "12px" }}>
            <div style={{ padding: "14px", borderRadius: "10px", backgroundColor: "#EFF6FF", border: "1px solid #BFDBFE" }}>
              <div style={{ fontSize: "11px", fontWeight: "800", color: "#2563EB" }}>PROCHAINE RÉUNION</div>
              <div style={{ fontSize: "16px", fontWeight: "800", color: "var(--muziki-text, #0f172a)", marginTop: "4px" }}>
                {prochaineReunion ? prochaineReunion.titre : "Aucune réunion planifiée"}
              </div>
              <div style={{ fontSize: "13px", color: "#334155", marginTop: "4px" }}>
                {prochaineReunion ? `${formaterDateFr(prochaineReunion.date)} • ${prochaineReunion.lieu}` : "Consultez l'agenda"}
              </div>
            </div>

            <div style={{ padding: "14px", borderRadius: "10px", backgroundColor: "#ECFDF5", border: "1px solid #A7F3D0" }}>
              <div style={{ fontSize: "11px", fontWeight: "800", color: "#059669" }}>MA SITUATION COTISATION</div>
              <div style={{ fontSize: "16px", fontWeight: "800", color: "var(--muziki-text, #0f172a)", marginTop: "4px" }}>
                {situationCotisation.estAJour
                  ? "À jour"
                  : `ALERTE !!! Reste ${formatDevise(situationCotisation.soldeRestant)}`}
              </div>
              <div style={{ fontSize: "12px", color: "#334155", marginTop: "4px" }}>
                Cotisation mensuelle : {formatDevise(situationCotisation.tarifMensuel)} • Payé : {formatDevise(situationCotisation.totalPaye)}
              </div>
              <button
                type="button"
                onClick={() => setOngletActif("cotisations")}
                style={{
                  marginTop: "10px",
                  padding: "7px 12px",
                  borderRadius: "8px",
                  border: "none",
                  backgroundColor: "#059669",
                  color: "#ffffff",
                  fontWeight: "700",
                  fontSize: "12px",
                  cursor: "pointer",
                }}
              >
                Payer / Déclarer cotisation
              </button>
            </div>

            <div style={{ padding: "14px", borderRadius: "10px", backgroundColor: "#FFF1F2", border: "1px solid #FECDD3" }}>
              <div style={{ fontSize: "11px", fontWeight: "800", color: "#E11D48" }}>DERNIER COMPTE RENDU</div>
              <div style={{ fontSize: "15px", fontWeight: "800", color: "var(--muziki-text, #0f172a)", marginTop: "4px" }}>
                {dernierCompteRendu?.titre || dernierCompteRendu?.title || "Aucun compte rendu publié"}
              </div>
              <div style={{ fontSize: "12px", color: "#334155", marginTop: "4px" }}>
                {dernierCompteRendu?.resume || dernierCompteRendu?.summary || "Rendez-vous dans l'onglet Comptes rendus."}
              </div>
            </div>
          </div>
        )}

        {ongletActif === "cotisations" && (
          <div>
            <h3 style={{ margin: "0 0 12px", color: "#059669" }}>Mes cotisations & Paiement</h3>

            <form onSubmit={handleDeclarerPaiement} style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(160px, 1fr))", gap: "10px", padding: "12px", borderRadius: "10px", backgroundColor: "#ECFDF5", marginBottom: "14px" }}>
              <input
                type="month"
                value={moisPaiement}
                onChange={(e) => setMoisPaiement(e.target.value)}
                style={{ padding: "8px 10px", borderRadius: "8px", border: "1px solid #A7F3D0", backgroundColor: "#ffffff" }}
              />
              <input
                type="number"
                min="0"
                step="any"
                value={montantPaiement}
                onChange={(e) => setMontantPaiement(e.target.value)}
                placeholder={`Montant (${deviseActive})`}
                style={{ padding: "8px 10px", borderRadius: "8px", border: "1px solid #A7F3D0", backgroundColor: "#ffffff" }}
              />
              <select
                value={modePaiement}
                onChange={(e) => setModePaiement(e.target.value)}
                style={{ padding: "8px 10px", borderRadius: "8px", border: "1px solid #A7F3D0", backgroundColor: "#ffffff" }}
              >
                <option value="virement">Virement</option>
                <option value="mobile_money">Mobile Money</option>
                <option value="especes">Espèces</option>
                <option value="wero">Wero / PayPal</option>
              </select>
              <input
                type="text"
                value={referencePaiement}
                onChange={(e) => setReferencePaiement(e.target.value)}
                placeholder="Référence / reçu"
                style={{ padding: "8px 10px", borderRadius: "8px", border: "1px solid #A7F3D0", backgroundColor: "#ffffff" }}
              />
              <button
                type="submit"
                style={{ padding: "9px 12px", borderRadius: "8px", border: "none", backgroundColor: "#059669", color: "#ffffff", fontWeight: "800", cursor: "pointer" }}
              >
                Payer / Soumettre
              </button>
            </form>

            {feedbackPaiement && (
              <div style={{ marginBottom: "12px", padding: "10px", borderRadius: "8px", backgroundColor: "#F0FDF4", color: "#166534", fontSize: "12px", fontWeight: "700" }}>
                {feedbackPaiement}
              </div>
            )}

            <div style={{ fontSize: "13px", fontWeight: "700", marginBottom: "8px", color: "var(--muziki-text, #0f172a)" }}>
              Déclarations en attente de validation Trésorier ({situationCotisation.enAttente.length}) & Versements enregistrés ({situationCotisation.versementsValides.length})
            </div>

            <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
              {situationCotisation.enAttente.map((d) => (
                <div key={d.id} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "10px 12px", borderRadius: "8px", backgroundColor: "#FFFBEB", border: "1px solid #FDE68A" }}>
                  <div>
                    <strong>{d.mois}</strong> • {d.mode} • Réf : <code>{d.reference}</code>
                  </div>
                  <div style={{ fontWeight: "800", color: "#B45309" }}>
                    {formatDevise(d.montant)} — {d.statut}
                  </div>
                </div>
              ))}
              {situationCotisation.versementsValides.map((v, idx) => (
                <div key={v?.id || idx} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "10px 12px", borderRadius: "8px", backgroundColor: "#F8FAFC", border: "1px solid #E2E8F0" }}>
                  <div>
                    <strong>{v?.mois || v?.month || formaterDateFr(v?.date)}</strong> • {v?.mode || "Cotisation"}
                  </div>
                  <div style={{ fontWeight: "800", color: "#059669" }}>
                    {formatDevise(v?.montant ?? v?.amount)} — Validé
                  </div>
                </div>
              ))}
              {situationCotisation.enAttente.length === 0 && situationCotisation.versementsValides.length === 0 && (
                <div style={{ fontSize: "13px", color: "#64748b" }}>Aucune cotisation enregistrée pour le moment.</div>
              )}
            </div>
          </div>
        )}

        {ongletActif === "presences" && (
          <div>
            <h3 style={{ margin: "0 0 10px", color: "#7C3AED" }}>Historique de mes présences</h3>
            {presencesMembre.length === 0 ? (
              <p style={{ margin: 0, fontSize: "13px", color: "#475569" }}>
                Aucune absence signalée sur ton dossier à ce jour.
              </p>
            ) : (
              <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
                {presencesMembre.map((p, idx) => (
                  <div key={p?.id || idx} style={{ display: "flex", justifyContent: "space-between", padding: "10px 12px", borderRadius: "8px", backgroundColor: "#F5F3FF", border: "1px solid #DDD6FE" }}>
                    <span>{formaterDateFr(p?.date)} — {p?.motif || p?.reason || "Réunion"}</span>
                    <strong style={{ color: "#7C3AED" }}>{p?.statut || "Absent"}</strong>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {ongletActif === "agenda" && (
          <div>
            <h3 style={{ margin: "0 0 10px", color: "#D97706" }}>Réunions, Fêtes, Mariages & Anniversaires (Rappels J-2)</h3>
            <div style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
              {listeAgenda.map((item) => {
                const rappelJ2Actif = estAJourDeJours(item.date, 2);
                const texteWhatsApp = `Rappel Muziki (J-2) : ${item.type} - ${item.titre} le ${formaterDateFr(item.date)} (${item.lieu}).`;
                const lienWa = construireLienWhatsApp(membreActif?.telephone || membreActif?.phone, texteWhatsApp);
                return (
                  <div
                    key={item.id}
                    style={{
                      display: "flex",
                      flexWrap: "wrap",
                      justifyContent: "space-between",
                      alignItems: "center",
                      gap: "10px",
                      padding: "12px",
                      borderRadius: "10px",
                      backgroundColor: rappelJ2Actif ? "#FEF3C7" : "#FFFBEB",
                      border: rappelJ2Actif ? "2px solid #D97706" : "1px solid #FDE68A",
                    }}
                  >
                    <div>
                      <span style={{ display: "inline-block", padding: "2px 8px", borderRadius: "999px", backgroundColor: "#D97706", color: "#ffffff", fontSize: "11px", fontWeight: "700", marginRight: "8px" }}>
                        {item.type}
                      </span>
                      {rappelJ2Actif && (
                        <span style={{ display: "inline-block", padding: "2px 8px", borderRadius: "999px", backgroundColor: "#DC2626", color: "#ffffff", fontSize: "11px", fontWeight: "800", marginRight: "8px" }}>
                          RAPPEL J-2
                        </span>
                      )}
                      <strong style={{ color: "var(--muziki-text, #0f172a)" }}>{item.titre}</strong>
                      <div style={{ fontSize: "12px", color: "#475569", marginTop: "3px" }}>
                        {formaterDateFr(item.date)} • {item.lieu}
                      </div>
                    </div>

                    <a
                      href={lienWa}
                      target="_blank"
                      rel="noreferrer"
                      style={{
                        padding: "7px 11px",
                        borderRadius: "8px",
                        backgroundColor: "#16A34A",
                        color: "#ffffff",
                        textDecoration: "none",
                        fontSize: "12px",
                        fontWeight: "700",
                      }}
                    >
                      WhatsApp J-2
                    </a>
                  </div>
                );
              })}
              {listeAgenda.length === 0 && (
                <div style={{ fontSize: "13px", color: "#64748b" }}>Aucun événement programmé pour le moment.</div>
              )}
            </div>
          </div>
        )}

        {ongletActif === "comptes_rendus" && (
          <div>
            <h3 style={{ margin: "0 0 10px", color: "#E11D48" }}>Comptes rendus de réunion</h3>
            {prochaineReunion && (
              <div style={{ padding: "10px 12px", borderRadius: "8px", backgroundColor: "#EFF6FF", border: "1px solid #BFDBFE", marginBottom: "12px", fontSize: "13px", color: "#1E3A8A" }}>
                <strong>Prochaine réunion :</strong> {prochaineReunion.titre} — {formaterDateFr(prochaineReunion.date)} ({prochaineReunion.lieu})
              </div>
            )}
            {Array.isArray(comptesRendus) && comptesRendus.length > 0 ? (
              <div style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
                {comptesRendus.map((cr, idx) => (
                  <div key={cr?.id || idx} style={{ padding: "12px", borderRadius: "10px", backgroundColor: "#FFF1F2", border: "1px solid #FECDD3" }}>
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                      <strong style={{ color: "var(--muziki-text, #0f172a)" }}>{cr?.titre || cr?.title || `Compte rendu #${idx + 1}`}</strong>
                      <span style={{ fontSize: "12px", color: "#881337" }}>{formaterDateFr(cr?.date)}</span>
                    </div>
                    <p style={{ margin: "6px 0 0", fontSize: "13px", color: "#334155", whiteSpace: "pre-line" }}>
                      {cr?.contenu || cr?.content || cr?.resume || ""}
                    </p>
                  </div>
                ))}
              </div>
            ) : (
              <div style={{ fontSize: "13px", color: "#64748b" }}>Aucun compte rendu disponible pour le moment.</div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}