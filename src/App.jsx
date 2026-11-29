import React, { useState, useEffect } from "react";
import axios from "axios";

const API =
  (typeof import.meta !== "undefined" &&
    import.meta.env &&
    import.meta.env.VITE_API_URL) ||
  "http://localhost:8000";
const SUPPORT_EMAIL = "langevincom@gmail.com";
const COTISATION_MENSUELLE = 2000;
const STORAGE_ARCHIVES_KEY = "muziki_archives_ex_membres";
const STORAGE_OVERRIDES_KEY = "muziki_membres_overrides";
const STORAGE_LOCAUX_KEY = "muziki_membres_locaux";
const STORAGE_ASSO_KEY = "muziki_nom_association";
const STORAGE_DEVISE_KEY = "muziki_devise_defaut";
const DUREE_ARCHIVE_MS = 2 * 365 * 24 * 60 * 60 * 1000;

const DUREE_ESSAI_JOURS = 30;
const DUREE_ESSAI_MS = DUREE_ESSAI_JOURS * 24 * 60 * 60 * 1000;
const STORAGE_ESSAI_KEY = "muziki_essai_debut";
const STORAGE_ABONNEMENT_KEY = "muziki_abonnement_actif";

const MEMBRES_MUZIKI_REQUIS = [
  "Alfred Mbandza",
  "Brice Mbandza",
  "Brice Matingou",
  "Arnaud Nzoungou",
  "Dalin Basimba",
  "Hilaire Mbemba",
  "Jacque Mousikanda",
  "Gheotry Malonga",
  "Tchitche Ngoma",
  "Rock Vounzi",
  "Karl Koubemba"
];

const DEVISES_DISPONIBLES = [
  { code: "EUR", label: "EUR (€)" },
  { code: "USD", label: "USD ($)" },
  { code: "CDF", label: "CDF (FC)" },
  { code: "XAF", label: "XAF (FCFA)" }
];

const MOIS_LISTE = [
  "Jan", "Fev", "Mar", "Avr", "Mai", "Juin",
  "Juil", "Aou", "Sep", "Oct", "Nov", "Dec"
];

const MOTIFS_RETRAIT = [
  { value: "demission", label: "Demission" },
  { value: "radiation", label: "Radiation" },
  { value: "suspension", label: "Suspension" },
  { value: "deces", label: "Deces" }
];

const STATUTS_RETIRES = ["demission", "radiation", "suspension", "deces"];

const FAQ_ITEMS = [
  {
    q: "1. Comment modifier le profil d un membre ou le contacter ?",
    r: "Sur chaque carte membre, utilisez \"Modifier\" pour mettre a jour ses coordonnees et sa famille, ou \"Contacter\" pour appeler, envoyer un e-mail, ouvrir WhatsApp ou generer un message intelligent."
  },
  {
    q: "2. Quelles sont les nouveautes dans le menu President ?",
    r: "Le menu President se concentre sur Dashboard et ODJ & PV avec votes flash de reunion pour un pilotage clair."
  },
  {
    q: "3. Comment fonctionne l essai gratuit de 30 jours ?",
    r: "Pendant 30 jours, toutes les fonctionnalites sont actives sans plafond de membres ni blocage d options."
  },
  {
    q: "4. Combien de temps les profils des ex-membres sont-ils archives ?",
    r: "Les profils retires sont archives pendant 2 ans et exclus de la liste des membres actifs."
  },
  {
    q: "5. Que se passe-t-il si un membre a un pret ou une dette en cours lors du retrait ?",
    r: "Une alerte rouge affiche le montant total et le motif des engagements en cours et exige une confirmation explicite."
  },
  {
    q: "6. Comment utiliser le Radar Predictif et le Simulateur What-If ?",
    r: "Le Radar estime le solde a 30 jours et le simulateur permet de tester un taux de recouvrement ou un ecart de caisse en direct."
  },
  {
    q: "7. Comment preparer le deploiement / production avec une URL API distante ?",
    r: "Definissez VITE_API_URL dans un fichier .env (ex: VITE_API_URL=https://api.votredomaine.com) avant de lancer le build."
  },
  {
    q: "8. Comment relier l application a la banque et recevoir des notifications ?",
    r: "Dans Tresorier > Banque & Rap., activez la liaison bancaire optionnelle pour suivre les mouvements en temps reel."
  },
  {
    q: "9. Comment preparer le rapport financier avant une reunion ?",
    r: "Dans Tresorier > Banque & Rap., renseignez le titre/date de reunion puis cliquez sur Imprimer ou WhatsApp."
  },
  {
    q: "10. Comment naviguer rapidement entre les ecrans ?",
    r: "Utilisez \"<- Arriere\", \"Avant ->\", \"Accueil\" ou cliquez sur Muziki en haut."
  }
];

function obtenirNomMembre(membre, indexFallback) {
  if (!membre) return "Membre " + ((indexFallback || 0) + 1);
  if (membre.nom && String(membre.nom).trim()) {
    return String(membre.nom).trim();
  }
  if (membre.nomComplet && String(membre.nomComplet).trim()) {
    return String(membre.nomComplet).trim();
  }
  var combine = [membre.prenom, membre.nom].filter(Boolean).join(" ").trim();
  return combine || ("Membre " + ((indexFallback || 0) + 1));
}

function chargerMembresParDefaut() {
  var baseMembres = MEMBRES_MUZIKI_REQUIS.map(function (nomComplet, idx) {
    var parties = nomComplet.trim().split(/\s+/);
    var prenom = parties[0] || nomComplet;
    var nomFamille = parties.slice(1).join(" ") || nomComplet;
    return {
      id: idx + 1,
      nom: nomComplet,
      nomComplet: nomComplet,
      prenom: prenom,
      nomFamille: nomFamille,
      statut: "A jour",
      cotisationMensuelle: COTISATION_MENSUELLE,
      mois_cotises: idx % 2 === 0 ? ["Jan", "Fev"] : ["Fev"],
      telephone: "",
      email: "",
      adresse: ""
    };
  });

  try {
    var raw = localStorage.getItem(STORAGE_LOCAUX_KEY);
    var parsed = raw ? JSON.parse(raw) : [];
    var liste = Array.isArray(parsed) ? parsed : [];
    var existants = {};
    liste.forEach(function (m, idx) {
      var cle = obtenirNomMembre(m, idx).toLowerCase();
      existants[cle] = true;
    });
    var fusion = liste.slice();
    baseMembres.forEach(function (item) {
      if (!existants[item.nom.toLowerCase()]) {
        fusion.push(item);
      }
    });
    var resultat = fusion.length > 0 ? fusion : baseMembres;
    localStorage.setItem(STORAGE_LOCAUX_KEY, JSON.stringify(resultat));
    return resultat;
  } catch (e) {
    return baseMembres;
  }
}

function obtenirNomAssociationMuziki() {
  try {
    var val = localStorage.getItem(STORAGE_ASSO_KEY);
    return val && val.trim() ? val.trim() : "Muziki";
  } catch (e) {
    return "Muziki";
  }
}

function obtenirDeviseDefautMuziki() {
  try {
    var val = localStorage.getItem(STORAGE_DEVISE_KEY);
    return val && val.trim() ? val.trim().toUpperCase() : "EUR";
  } catch (e) {
    return "EUR";
  }
}

function formaterMontantMuziki(montant, deviseCode) {
  var n = Number(montant);
  var val = Number.isFinite(n) ? n.toLocaleString("fr-FR") : "0";
  var code = String(deviseCode || "EUR").trim().toUpperCase();
  if (code === "EUR") return val + " EUR";
  if (code === "USD") return val + " USD";
  if (code === "CDF") return val + " CDF";
  if (code === "XAF") return val + " XAF";
  return val + " " + code;
}

function getEtatEssai() {
  try {
    const abonne = localStorage.getItem(STORAGE_ABONNEMENT_KEY) === "true";
    if (abonne) {
      return { abonne: true, expire: false, joursRestants: DUREE_ESSAI_JOURS };
    }
    let debut = Number(localStorage.getItem(STORAGE_ESSAI_KEY));
    if (!debut || Number.isNaN(debut)) {
      debut = Date.now();
      localStorage.setItem(STORAGE_ESSAI_KEY, String(debut));
    }
    const ecouleMs = Math.max(0, Date.now() - debut);
    const restantMs = Math.max(0, DUREE_ESSAI_MS - ecouleMs);
    const joursRestants = Math.ceil(restantMs / (24 * 60 * 60 * 1000));
    return {
      abonne: false,
      expire: restantMs <= 0,
      joursRestants
    };
  } catch {
    return { abonne: false, expire: false, joursRestants: DUREE_ESSAI_JOURS };
  }
}

function genererReponseIA(question) {
  const txt = question.toLowerCase();
  if (txt.includes("modifier") || txt.includes("contacter") || txt.includes("whatsapp")) {
    return "Chaque carte membre propose \"Modifier\" (edition complete du profil) et \"Contacter\" (appel, mail, WhatsApp et redaction assistee).";
  }
  if (txt.includes("radar") || txt.includes("predict") || txt.includes("simul")) {
    return "Le Radar Predictif simule la projection a 30 jours et le simulateur What-If ajuste le recouvrement et les ecarts de caisse en direct.";
  }
  if (txt.includes("prod") || txt.includes("url") || txt.includes("env") || txt.includes("deploi")) {
    return "L application lit VITE_API_URL si defini (sinon http://localhost:8000), ideal pour basculer vers un serveur de production.";
  }
  if (txt.includes("vote") || txt.includes("odj") || txt.includes("pv")) {
    return "Dans ODJ & PV, vous pouvez lancer un vote flash (Pour / Contre / Abstention) pendant une reunion.";
  }
  return "Je peux vous aider sur : Modifier/Contacter, Radar & Simulateur What-If, Vote flash ODJ/PV, deploiement VITE_API_URL et rapports.";
}

function nettoyerArchivesExpirees(liste) {
  const maintenant = Date.now();
  return (liste || []).filter((item) => {
    if (!item || !item.expireAt) return true;
    return Number(item.expireAt) > maintenant;
  });
}

function chargerArchivesDepuisStorage() {
  try {
    const brut = localStorage.getItem(STORAGE_ARCHIVES_KEY);
    if (!brut) return [];
    const parsed = JSON.parse(brut);
    const valides = nettoyerArchivesExpirees(Array.isArray(parsed) ? parsed : []);
    localStorage.setItem(STORAGE_ARCHIVES_KEY, JSON.stringify(valides));
    return valides;
  } catch (e) {
    console.error("Erreur lecture archives ex-membres:", e);
    return [];
  }
}

function sauvegarderArchivesDansStorage(liste) {
  try {
    const valides = nettoyerArchivesExpirees(liste);
    localStorage.setItem(STORAGE_ARCHIVES_KEY, JSON.stringify(valides));
  } catch (e) {
    console.error("Erreur sauvegarde archives ex-membres:", e);
  }
}

function chargerOverridesMembres() {
  try {
    const brut = localStorage.getItem(STORAGE_OVERRIDES_KEY);
    if (!brut) return {};
    const parsed = JSON.parse(brut);
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}

function sauvegarderOverridesMembres(overrides) {
  try {
    localStorage.setItem(STORAGE_OVERRIDES_KEY, JSON.stringify(overrides || {}));
  } catch (e) {
    console.error("Erreur sauvegarde modifications membres:", e);
  }
}

const notifierErreurApi = (err, messageHttpParDefaut, showToast) => {
  if (!err || !err.response) {
    showToast(`API inaccessible (${API}) : mode local actif`);
  } else {
    showToast(`${messageHttpParDefaut} (HTTP ${err.response.status})`);
  }
};

function calculerAbsencesRepetees(listeAbsences) {
  const compteur = {};
  for (const a of listeAbsences || []) {
    const cle = (a.nom_membre || "").trim();
    if (!cle) continue;
    compteur[cle] = (compteur[cle] || 0) + 1;
  }
  return Object.entries(compteur)
    .filter(([, nb]) => nb >= 2)
    .map(([nomMembre, nb]) => ({ nom: nomMembre, total: nb }));
}

function getMoisCotisesPourMembre(membre, indexMembre) {
  if (Array.isArray(membre && membre.mois_cotises)) {
    return membre.mois_cotises;
  }
  if (Array.isArray(membre && membre.moisCotises)) {
    return membre.moisCotises;
  }
  if (membre && membre.statut === "paye") {
    const nb = Math.min(12, Math.max(1, (indexMembre % 6) + 1));
    return MOIS_LISTE.slice(0, nb);
  }
  return indexMembre % 2 === 0 ? ["Jan", "Fev"] : ["Fev"];
}

function genererBadgeNumerique(membre) {
  const nomRef = obtenirNomMembre(membre, 0);
  const base = `${(membre && membre.id) || "M"}-${nomRef.replace(/\s+/g, "").toUpperCase()}`;
  let hash = 0;
  for (let i = 0; i < base.length; i += 1) {
    hash = (hash * 31 + base.charCodeAt(i)) % 999999;
  }
  return `MZK-${String((membre && membre.id) || 0).padStart(3, "0")}-${String(hash).padStart(6, "0")}`;
}

export default function App() {
  const [nomAssociation, setNomAssociation] = useState(() => obtenirNomAssociationMuziki());
  const [devise, setDevise] = useState(() => obtenirDeviseDefautMuziki());
  const [etatEssai, setEtatEssai] = useState(() => getEtatEssai());
  const [membres, setMembres] = useState(() => chargerMembresParDefaut());
  const [overridesMembres, setOverridesMembres] = useState(() => chargerOverridesMembres());
  const [dashboard, setDashboard] = useState(null);
  const [docs, setDocs] = useState([]);
  const [depenses, setDepenses] = useState([]);
  const [prets, setPrets] = useState([]);
  const [absences, setAbsences] = useState([]);
  const [logoValide, setLogoValide] = useState(true);

  const [membresRetires, setMembresRetires] = useState(() => chargerArchivesDepuisStorage());
  const [motifRetraitChoisi, setMotifRetraitChoisi] = useState("demission");
  const [detailRetrait, setDetailRetrait] = useState("");
  const [alerteDetteConfirmee, setAlerteDetteConfirmee] = useState(false);

  const [membreAEditer, setMembreAEditer] = useState(null);
  const [formEdit, setFormEdit] = useState({
    nom: "",
    telephone: "",
    email: "",
    adresse: "",
    nom_conjoint: "",
    noms_enfants: "",
    nom_pere: "",
    nom_mere: ""
  });

  const [membreAContacter, setMembreAContacter] = useState(null);
  const [motifMessageContact, setMotifMessageContact] = useState("rappel_cotisation");

  const [simRecouvrementPct, setSimRecouvrementPct] = useState(80);
  const [simAjustementCaisse, setSimAjustementCaisse] = useState(0);

  const [motionVote, setMotionVote] = useState("Adoption du budget mensuel");
  const [votesPour, setVotesPour] = useState(0);
  const [votesContre, setVotesContre] = useState(0);
  const [votesAbstention, setVotesAbstention] = useState(0);

  const [journalAudit, setJournalAudit] = useState([
    {
      id: "audit-init",
      heure: "Systeme",
      categorie: "TRANSPARENCE",
      detail: "Journal financier actif : chaque paiement, pret, depense, modification ou retrait est trace."
    }
  ]);

  const [moisParMembre, setMoisParMembre] = useState({});

  const [banqueReliee, setBanqueReliee] = useState(false);
  const [banqueNom, setBanqueNom] = useState("Rawbank / EquityBCDC");
  const [banqueIban, setBanqueIban] = useState("");
  const [notificationsBanque, setNotificationsBanque] = useState([
    {
      id: "init-1",
      heure: "Temps reel",
      texte: "Module bancaire pret : activez la liaison pour recevoir les mouvements en direct."
    }
  ]);

  const [titreReunion, setTitreReunion] = useState("Reunion mensuelle Muziki");
  const [dateReunion, setDateReunion] = useState(() => new Date().toISOString().slice(0, 10));
  const [noteReunion, setNoteReunion] = useState("");
  const [rapportApercu, setRapportApercu] = useState(false);

  const [historique, setHistorique] = useState([{ vue: "tresorier", sousPage: "dashboard" }]);
  const [indexHist, setIndexHist] = useState(0);

  const courant = historique[indexHist] || { vue: "tresorier", sousPage: "dashboard" };
  const vue = courant.vue;
  const sousPage = courant.sousPage;

  const [recherche, setRecherche] = useState("");
  const [filtreStatut, setFiltreStatut] = useState("tous");
  const [filtreMoisCroise, setFiltreMoisCroise] = useState("tous");

  const [nom, setNom] = useState("");
  const [telephone, setTelephone] = useState("");
  const [email, setEmail] = useState("");
  const [adresse, setAdresse] = useState("");
  const [nomConjoint, setNomConjoint] = useState("");
  const [nomsEnfants, setNomsEnfants] = useState("");
  const [nomPere, setNomPere] = useState("");
  const [nomMere, setNomMere] = useState("");

  const [depMotif, setDepMotif] = useState("");
  const [depMontant, setDepMontant] = useState("");

  const [pretNom, setPretNom] = useState("");
  const [pretMontant, setPretMontant] = useState("");
  const [pretMotif, setPretMotif] = useState("");

  const [docTitre, setDocTitre] = useState("");
  const [docType, setDocType] = useState("ordre_du_jour");
  const [docDate, setDocDate] = useState("");
  const [docContenu, setDocContenu] = useState("");

  const [toast, setToast] = useState({ show: false, message: "" });
  const [membreSelectionne, setMembreSelectionne] = useState(null);
  const [actionMotif, setActionMotif] = useState(null);
  const [etatFinancierMembre, setEtatFinancierMembre] = useState(null);
  const [docApercuImpression, setDocApercuImpression] = useState(null);

  const [supportOuvert, setSupportOuvert] = useState(false);
  const [ongletSupport, setOngletSupport] = useState("ia");
  const [chatInput, setChatInput] = useState("");
  const [chatMessages, setChatMessages] = useState([
    {
      auteur: "ia",
      texte: "Bonjour ! Je suis l assistant IA de Muziki. Posez-moi une question sur l application."
    }
  ]);
  const [mailNom, setMailNom] = useState("");
  const [mailObjet, setMailObjet] = useState("Demande assistance Muziki");
  const [mailMessage, setMailMessage] = useState("");
  const [faqOuverte, setFaqOuverte] = useState(0);

  const showToast = (message) => {
    setToast({ show: true, message });
    setTimeout(() => setToast({ show: false, message: "" }), 3200);
  };

  const handleChangerDevise = (nouvelleDevise) => {
    const code = String(nouvelleDevise || "EUR").trim().toUpperCase();
    setDevise(code);
    try {
      localStorage.setItem(STORAGE_DEVISE_KEY, code);
    } catch {
      // ignorer erreur stockage
    }
    showToast("Devise enregistrée : " + code);
  };

  const handleChangerNomAssociation = (nouveauNom) => {
    const propre = String(nouveauNom || "Muziki").trim() || "Muziki";
    setNomAssociation(propre);
    try {
      localStorage.setItem(STORAGE_ASSO_KEY, propre);
    } catch {
      // ignorer erreur stockage
    }
  };

  const verifierAccesEcriture = () => {
    const actuel = getEtatEssai();
    setEtatEssai(actuel);
    if (!actuel.abonne && actuel.expire) {
      showToast("Essai gratuit de 30 jours termine : activez l abonnement dans Support pour modifier les donnees.");
      return false;
    }
    return true;
  };

  const tracerAudit = (categorie, detail) => {
    const heure = new Date().toLocaleTimeString("fr-FR", {
      hour: "2-digit",
      minute: "2-digit"
    });
    setJournalAudit((prev) => [
      { id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`, heure, categorie, detail },
      ...prev.slice(0, 19)
    ]);
  };

  const ajouterNotificationBanque = (texte) => {
    const maintenant = new Date().toLocaleTimeString("fr-FR", {
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit"
    });
    setNotificationsBanque((prev) => [
      { id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`, heure: maintenant, texte },
      ...prev.slice(0, 14)
    ]);
  };

  const naviguer = (nouvelleVue, nouvelleSousPage) => {
    const cible = { vue: nouvelleVue, sousPage: nouvelleSousPage };
    if (courant.vue === cible.vue && courant.sousPage === cible.sousPage) return;
    const suite = historique.slice(0, indexHist + 1);
    suite.push(cible);
    setHistorique(suite);
    setIndexHist(suite.length - 1);
    setMembreSelectionne(null);
    setRecherche("");
  };

  const allerAccueil = () => {
    setSupportOuvert(false);
    setEtatFinancierMembre(null);
    setDocApercuImpression(null);
    setRapportApercu(false);
    setMembreSelectionne(null);
    setActionMotif(null);
    setMembreAEditer(null);
    setMembreAContacter(null);
    setAlerteDetteConfirmee(false);
    naviguer("hub", "dashboard");
  };

  const allerArriere = () => {
    if (supportOuvert) return setSupportOuvert(false);
    if (membreAEditer) return setMembreAEditer(null);
    if (membreAContacter) return setMembreAContacter(null);
    if (etatFinancierMembre) return setEtatFinancierMembre(null);
    if (docApercuImpression) return setDocApercuImpression(null);
    if (rapportApercu) return setRapportApercu(false);
    if (actionMotif) {
      setActionMotif(null);
      setAlerteDetteConfirmee(false);
      return;
    }
    if (membreSelectionne) return setMembreSelectionne(null);
    if (indexHist > 0) {
      setIndexHist(indexHist - 1);
    } else if (vue !== "hub") {
      naviguer("hub", "dashboard");
    }
  };

  const allerAvant = () => {
    if (indexHist < historique.length - 1) {
      setIndexHist(indexHist + 1);
      setMembreSelectionne(null);
      setEtatFinancierMembre(null);
      setDocApercuImpression(null);
      setRapportApercu(false);
    }
  };

  useEffect(() => {
    setEtatEssai(getEtatEssai());
    chargerDonnees();
  }, [vue, sousPage]);

  useEffect(() => {
    if (!banqueReliee) return;
    const timer = setInterval(() => {
      chargerDonnees();
      ajouterNotificationBanque(
        `Synchro ${banqueNom || "Banque"} : solde et mouvements verifies en temps reel.`
      );
    }, 20000);
    return () => clearInterval(timer);
  }, [banqueReliee, banqueNom]);

  const chargerDonnees = async () => {
    const archivesActives = chargerArchivesDepuisStorage();
    setMembresRetires(archivesActives);
    const overridesActuels = chargerOverridesMembres();
    setOverridesMembres(overridesActuels);

    const idsRetires = new Set(archivesActives.map((a) => String(a.id)));
    const nomsRetires = new Set(
      archivesActives.map((a) => obtenirNomMembre(a, 0).trim().toLowerCase()).filter(Boolean)
    );

    const appliquerFiltreEtOverrides = (listeBrute) => {
      const base = Array.isArray(listeBrute) && listeBrute.length > 0 ? listeBrute : chargerMembresParDefaut();
      return base
        .filter((m, idx) => {
          const statut = (m.statut || "").trim().toLowerCase();
          if (STATUTS_RETIRES.includes(statut)) return false;
          if (idsRetires.has(String(m.id))) return false;
          if (nomsRetires.has(obtenirNomMembre(m, idx).trim().toLowerCase())) return false;
          return true;
        })
        .map((m, idx) => {
          const ov = overridesActuels[String(m.id)];
          const nomPropre = obtenirNomMembre(ov ? { ...m, ...ov } : m, idx);
          return { ...m, ...(ov || {}), nom: nomPropre, nomComplet: nomPropre };
        });
    };

    try {
      const [rMembres, rDash, rDocs, rDep, rPrets, rAbs] = await Promise.all([
        axios.get(`${API}/api/membres`),
        axios.get(`${API}/api/dashboard`),
        axios.get(`${API}/api/documents`),
        axios.get(`${API}/api/depenses`),
        axios.get(`${API}/api/prets`),
        axios.get(`${API}/api/absences`)
      ]);

      const brutsApi = Array.isArray(rMembres.data) ? rMembres.data : [];
      const candidats = brutsApi.length > 0 ? brutsApi : chargerMembresParDefaut();
      let membresActifs = appliquerFiltreEtOverrides(candidats);
      if (!Array.isArray(membresActifs) || membresActifs.length === 0) {
        membresActifs = chargerMembresParDefaut();
      }
      setMembres(membresActifs);
      setDashboard(rDash.data || null);
      setDocs(rDocs.data || []);
      setDepenses(rDep.data || []);
      setPrets(rPrets.data || []);
      setAbsences(rAbs.data || []);

      setMoisParMembre((prev) => {
        const next = { ...prev };
        membresActifs.forEach((m, idx) => {
          if (!next[m.id]) {
            next[m.id] = getMoisCotisesPourMembre(m, idx);
          }
        });
        return next;
      });
    } catch {
      setMembres((prev) => {
        const res = appliquerFiltreEtOverrides(prev);
        return Array.isArray(res) && res.length > 0 ? res : chargerMembresParDefaut();
      });
    }
  };

  const ouvrirModaleEditionMembre = (membre, e) => {
    if (e && e.stopPropagation) e.stopPropagation();
    setMembreAEditer(membre);
    setFormEdit({
      nom: obtenirNomMembre(membre, 0),
      telephone: membre.telephone || "",
      email: membre.email || "",
      adresse: membre.adresse || "",
      nom_conjoint: membre.nom_conjoint || "",
      noms_enfants: membre.noms_enfants || "",
      nom_pere: membre.nom_pere || "",
      nom_mere: membre.nom_mere || ""
    });
  };

  const sauvegarderEditionMembre = async (e) => {
    e.preventDefault();
    if (!membreAEditer) return;
    if (!verifierAccesEcriture()) return;

    const nomValide = formEdit.nom.trim() || obtenirNomMembre(membreAEditer, 0);
    const payload = {
      nom: nomValide,
      nomComplet: nomValide,
      telephone: formEdit.telephone.trim(),
      email: formEdit.email.trim(),
      adresse: formEdit.adresse.trim(),
      nom_conjoint: formEdit.nom_conjoint.trim(),
      noms_enfants: formEdit.noms_enfants.trim(),
      nom_pere: formEdit.nom_pere.trim(),
      nom_mere: formEdit.nom_mere.trim()
    };

    try {
      await axios.put(`${API}/api/membres/${membreAEditer.id}`, payload);
    } catch (err) {
      if (err && err.response && err.response.status !== 404 && err.response.status !== 405) {
        notifierErreurApi(err, "Erreur modification membre", showToast);
        return;
      }
    }

    const nextOverrides = {
      ...overridesMembres,
      [String(membreAEditer.id)]: payload
    };
    setOverridesMembres(nextOverrides);
    sauvegarderOverridesMembres(nextOverrides);

    setMembres((prev) => {
      const maj = prev.map((m) => (String(m.id) === String(membreAEditer.id) ? { ...m, ...payload } : m));
      try {
        localStorage.setItem(STORAGE_LOCAUX_KEY, JSON.stringify(maj));
      } catch {
        // ignorer
      }
      return maj;
    });

    tracerAudit("MODIFICATION MEMBRE", `Profil mis a jour : ${payload.nom}`);
    showToast(`Profil de ${payload.nom} mis a jour`);
    setMembreAEditer(null);
  };

  const ouvrirModaleContactMembre = (membre, e) => {
    if (e && e.stopPropagation) e.stopPropagation();
    setMotifMessageContact("rappel_cotisation");
    setMembreAContacter(membre);
  };

  const construireMessageContact = (membre) => {
    if (!membre) return "";
    const nomM = obtenirNomMembre(membre, 0);
    const detteM = getTotalPretsDuMembre(nomM);
    if (motifMessageContact === "convocation_reunion") {
      return `Bonjour ${nomM}, vous etes convie(e) a la prochaine reunion ${nomAssociation} (${titreReunion} - ${dateReunion}).`;
    }
    if (motifMessageContact === "suivi_pret") {
      return `Bonjour ${nomM}, suivi pret/dette ${nomAssociation} : ${formaterMontantMuziki(detteM, devise)}.`;
    }
    return `Bonjour ${nomM}, rappel cotisation mensuelle (${formaterMontantMuziki(COTISATION_MENSUELLE, devise)}) pour ${nomAssociation}.`;
  };

  const nettoyerTelephonePourLien = (tel) => (tel || "").replace(/[^\d+]/g, "");

  const getPretsDuMembre = (nomMembre) =>
    prets.filter(
      (p) => (p.nom_membre || "").trim().toLowerCase() === (nomMembre || "").trim().toLowerCase()
    );

  const getTotalPretsDuMembre = (nomMembre) =>
    getPretsDuMembre(nomMembre).reduce((somme, p) => somme + (Number(p.montant) || 0), 0);

  const getMoisMembre = (membre, index = 0) => {
    if (membre && membre.id != null && moisParMembre[membre.id]) {
      return moisParMembre[membre.id];
    }
    return getMoisCotisesPourMembre(membre, index);
  };

  const basculerMoisMembre = (membre, moisCode, index = 0) => {
    if (!verifierAccesEcriture()) return;
    const nomM = obtenirNomMembre(membre, index);
    const actuels = getMoisMembre(membre, index);
    const existe = actuels.includes(moisCode);
    const misAJour = existe ? actuels.filter((x) => x !== moisCode) : [...actuels, moisCode];
    setMoisParMembre((prev) => ({ ...prev, [membre.id]: misAJour }));
    tracerAudit("COTISATION", `${nomM} : mois ${moisCode} ${existe ? "retire" : "valide"} (${misAJour.length} mois)`);
    showToast(`${nomM} : ${moisCode} ${existe ? "retire" : "ajoute"} (${misAJour.length} mois)`);
  };

  const validerPaiement = async (id, nomMembre, modePaiement, montantOverride) => {
    if (!verifierAccesEcriture()) return;
    const mt = Number(montantOverride) > 0 ? Number(montantOverride) : COTISATION_MENSUELLE;
    try {
      await axios.post(`${API}/api/payer/${id}?mode=${encodeURIComponent(modePaiement)}`);
    } catch {
      // fonctionnement local maintenu si API hors ligne
    }
    const moisCourant = MOIS_LISTE[new Date().getMonth()];
    setMoisParMembre((prev) => {
      const actuels = prev[id] || [];
      return {
        ...prev,
        [id]: actuels.includes(moisCourant) ? actuels : [...actuels, moisCourant]
      };
    });
    tracerAudit("PAIEMENT", `${nomMembre} : ${formaterMontantMuziki(mt, devise)} (${modePaiement})`);
    showToast(`Paiement (${modePaiement}) valide pour ${nomMembre}`);
  };

  const ouvrirModaleRetrait = (membre, e) => {
    if (e && e.stopPropagation) e.stopPropagation();
    setMotifRetraitChoisi("demission");
    setDetailRetrait("");
    setAlerteDetteConfirmee(false);
    setActionMotif(membre);
  };

  const confirmerRetraitMembre = async (e) => {
    if (e && e.preventDefault) e.preventDefault();
    if (!actionMotif) return;
    if (!verifierAccesEcriture()) return;

    const nomCible = obtenirNomMembre(actionMotif, 0);
    const totalDetteMembre = getTotalPretsDuMembre(nomCible);
    if (totalDetteMembre > 0 && !alerteDetteConfirmee) {
      showToast(`Alerte : ${nomCible} a ${formaterMontantMuziki(totalDetteMembre, devise)} de pret/dette.`);
      return;
    }

    const motifObj = MOTIFS_RETRAIT.find((m) => m.value === motifRetraitChoisi) || MOTIFS_RETRAIT[0];
    try {
      await axios.patch(`${API}/api/membres/${actionMotif.id}/statut`, {
        statut: motifRetraitChoisi,
        motif: detailRetrait.trim() || motifObj.label
      });
    } catch {
      // archivage local maintenu
    }

    const maintenant = Date.now();
    const nouvelArchive = {
      id: actionMotif.id,
      nom: nomCible,
      telephone: actionMotif.telephone || "",
      email: actionMotif.email || "",
      adresse: actionMotif.adresse || "",
      motif: motifObj.label,
      statut: motifRetraitChoisi,
      detail: detailRetrait.trim(),
      detteMontant: totalDetteMembre,
      date: new Date(maintenant).toLocaleDateString("fr-FR"),
      archiveAt: maintenant,
      expireAt: maintenant + DUREE_ARCHIVE_MS
    };

    const archivesMisesAJour = nettoyerArchivesExpirees([
      nouvelArchive,
      ...membresRetires.filter((r) => String(r.id) !== String(actionMotif.id))
    ]);

    setMembresRetires(archivesMisesAJour);
    sauvegarderArchivesDansStorage(archivesMisesAJour);

    setMembres((prev) => {
      const filtres = prev.filter(
        (m, i) =>
          String(m.id) !== String(actionMotif.id) &&
          obtenirNomMembre(m, i).trim().toLowerCase() !== nomCible.trim().toLowerCase()
      );
      try {
        localStorage.setItem(STORAGE_LOCAUX_KEY, JSON.stringify(filtres));
      } catch {
        // ignorer
      }
      return filtres;
    });

    tracerAudit("RETRAIT MEMBRE", `${nomCible} retire et archive 2 ans (${motifObj.label})`);
    showToast(`${nomCible} retire et archive 2 ans (${motifObj.label})`);
    setActionMotif(null);
    setMembreSelectionne(null);
    setDetailRetrait("");
    setAlerteDetteConfirmee(false);
  };

  const ajouterDepense = async (e) => {
    e.preventDefault();
    if (!verifierAccesEcriture()) return;
    const mt = parseFloat(depMontant);
    try {
      await axios.post(`${API}/api/depenses`, { motif: depMotif, montant: mt });
    } catch {
      // local
    }
    setDepenses((prev) => [{ id: Date.now(), motif: depMotif, montant: mt }, ...prev]);
    tracerAudit("DEPENSE", `-${formaterMontantMuziki(mt, devise)} pour "${depMotif}"`);
    showToast("Depense enregistree");
    setDepMotif("");
    setDepMontant("");
  };

  const ajouterPret = async (e) => {
    e.preventDefault();
    if (!verifierAccesEcriture()) return;
    const mt = parseFloat(pretMontant);
    try {
      await axios.post(`${API}/api/prets`, { nom_membre: pretNom, montant: mt, motif: pretMotif });
    } catch {
      // local
    }
    setPrets((prev) => [{ id: Date.now(), nom_membre: pretNom, montant: mt, motif: pretMotif }, ...prev]);
    tracerAudit("PRET / DETTE", `${pretNom} : ${formaterMontantMuziki(mt, devise)} (${pretMotif})`);
    showToast("Pret / dette enregistre");
    setPretNom("");
    setPretMontant("");
    setPretMotif("");
  };

  const ajouterDoc = async (e) => {
    e.preventDefault();
    if (!verifierAccesEcriture()) return;
    const nouveauDoc = {
      id: Date.now(),
      titre: docTitre,
      type_doc: docType,
      date_evenement: docDate,
      contenu: docContenu
    };
    try {
      await axios.post(`${API}/api/documents`, nouveauDoc);
    } catch {
      // local
    }
    setDocs((prev) => [nouveauDoc, ...prev]);
    showToast("Document publie");
    setDocTitre("");
    setDocDate("");
    setDocContenu("");
  };

  const ajouterMembre = async (e) => {
    e.preventDefault();
    if (!verifierAccesEcriture()) return;
    const nomNet = nom.trim();
    if (!nomNet) return;
    const nouveau = {
      id: Date.now(),
      nom: nomNet,
      nomComplet: nomNet,
      telephone,
      email,
      adresse,
      nom_conjoint: nomConjoint,
      noms_enfants: nomsEnfants,
      nom_pere: nomPere,
      nom_mere: nomMere,
      mois_cotises: ["Jan"]
    };
    try {
      await axios.post(`${API}/api/membres`, nouveau);
    } catch {
      // local
    }
    setMembres((prev) => {
      const maj = prev.concat(nouveau);
      try {
        localStorage.setItem(STORAGE_LOCAUX_KEY, JSON.stringify(maj));
      } catch {
        // ignorer
      }
      return maj;
    });
    tracerAudit("MEMBRE", `Nouveau membre ajoute : ${nomNet}`);
    showToast("Membre ajoute");
    setNom("");
    setTelephone("");
    setEmail("");
    setAdresse("");
    setNomConjoint("");
    setNomsEnfants("");
    setNomPere("");
    setNomMere("");
  };

  const exporterSnapshotJson = (nomPersonnalise) => {
    const assoFinal = String(nomPersonnalise || nomAssociation || "Muziki").trim() || "Muziki";
    handleChangerNomAssociation(assoFinal);
    const payload = {
      application: "Muziki",
      association: assoFinal,
      devise,
      exporteLe: new Date().toISOString(),
      membres,
      archivesExMembres: membresRetires,
      depenses,
      prets,
      documents: docs
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const lien = document.createElement("a");
    const slug = assoFinal.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "muziki";
    lien.href = url;
    lien.download = `${slug}-snapshot-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(lien);
    lien.click();
    document.body.removeChild(lien);
    URL.revokeObjectURL(url);
    tracerAudit("SAUVEGARDE JSON", `Snapshot exporte pour ${assoFinal}`);
    showToast(`Configuration telechargee pour ${assoFinal}`);
  };

  const toggleLiaisonBancaire = () => {
    const prochainEtat = !banqueReliee;
    setBanqueReliee(prochainEtat);
    ajouterNotificationBanque(
      prochainEtat
        ? `Liaison activee avec ${banqueNom || "Compte bancaire"}`
        : "Liaison bancaire mise en pause."
    );
    showToast(prochainEtat ? "Liaison bancaire activee" : "Liaison bancaire desactivee");
  };

  const envoyerChatIA = (e) => {
    e.preventDefault();
    const q = chatInput.trim();
    if (!q) return;
    setChatMessages((prev) => [
      ...prev,
      { auteur: "user", texte: q },
      { auteur: "ia", texte: genererReponseIA(q) }
    ]);
    setChatInput("");
  };

  const envoyerMailSupport = (e) => {
    e.preventDefault();
    const sujet = encodeURIComponent(mailObjet || "Support Muziki");
    const corps = encodeURIComponent(`Expediteur : ${mailNom || "Utilisateur Muziki"}\n\n${mailMessage}`);
    window.location.href = `mailto:${SUPPORT_EMAIL}?subject=${sujet}&body=${corps}`;
    showToast(`Messagerie ouverte vers ${SUPPORT_EMAIL}`);
  };

  const copierEmailSupport = () => {
    if (navigator.clipboard) {
      navigator.clipboard.writeText(SUPPORT_EMAIL);
      showToast(`Adresse copiee : ${SUPPORT_EMAIL}`);
    }
  };

  const getTotalCotiseMembre = (membre, index = 0) =>
    getMoisMembre(membre, index).length * COTISATION_MENSUELLE;

  const activerAbonnementEssai = () => {
    try {
      localStorage.setItem(STORAGE_ABONNEMENT_KEY, "true");
    } catch {
      // ignorer
    }
    setEtatEssai(getEtatEssai());
    showToast("Abonnement Muziki active");
  };

  const reinitialiserEssai30Jours = () => {
    try {
      localStorage.removeItem(STORAGE_ABONNEMENT_KEY);
      localStorage.setItem(STORAGE_ESSAI_KEY, String(Date.now()));
    } catch {
      // ignorer
    }
    setEtatEssai(getEtatEssai());
    showToast("Essai de 30 jours reinitialise");
  };

  const enregistrerVoteFlash = (choix) => {
    if (!verifierAccesEcriture()) return;
    if (choix === "pour") setVotesPour((v) => v + 1);
    else if (choix === "contre") setVotesContre((v) => v + 1);
    else setVotesAbstention((v) => v + 1);
    tracerAudit("VOTE ODJ/PV", `Vote "${choix.toUpperCase()}" sur : ${motionVote}`);
  };

  const reinitialiserVoteFlash = () => {
    if (!verifierAccesEcriture()) return;
    setVotesPour(0);
    setVotesContre(0);
    setVotesAbstention(0);
  };

  const membresFiltres = membres.filter((m, idx) => {
    const q = recherche.trim().toLowerCase();
    const nomStr = obtenirNomMembre(m, idx).toLowerCase();
    const telStr = (m.telephone || "").toLowerCase();
    const emailStr = (m.email || "").toLowerCase();
    const matchTexte = !q || nomStr.includes(q) || telStr.includes(q) || emailStr.includes(q);
    if (!matchTexte) return false;
    const moisM = getMoisMembre(m, idx);
    const estAJour = moisM.length >= 2 || (m.statut || "").toLowerCase() === "paye";
    if (filtreStatut === "a_jour") return estAJour;
    if (filtreStatut === "en_retard") return !estAJour;
    return true;
  });

  const totalCotisationsCalcule = membres.reduce(
    (somme, m, idx) => somme + getTotalCotiseMembre(m, idx),
    0
  );
  const totalDepensesCalcule = depenses.reduce(
    (somme, d) => somme + (Number(d.montant) || 0),
    0
  );
  const totalPretsCalcule = prets.reduce(
    (somme, p) => somme + (Number(p.montant) || 0),
    0
  );
  const soldeReelCalcule =
    dashboard && typeof dashboard.solde === "number"
      ? dashboard.solde
      : totalCotisationsCalcule - totalDepensesCalcule + Number(simAjustementCaisse || 0);

  const projection30Jours = Math.round(
    soldeReelCalcule +
      membres.length * COTISATION_MENSUELLE * (Number(simRecouvrementPct || 0) / 100) +
      Number(simAjustementCaisse || 0)
  );

  const alertesAbsences = calculerAbsencesRepetees(absences);
  const detteActionRetrait = actionMotif ? getTotalPretsDuMembre(obtenirNomMembre(actionMotif, 0)) : 0;
  const pretsActionRetrait = actionMotif ? getPretsDuMembre(obtenirNomMembre(actionMotif, 0)) : [];

  return (
    <div style={{ minHeight: "100vh", background: "#f8fafc", color: "#0f172a", fontFamily: "system-ui, -apple-system, sans-serif", paddingBottom: "64px" }}>
      {toast.show && (
        <div style={{ position: "fixed", top: "16px", right: "16px", zIndex: 9999, background: "#0f172a", color: "#fff", padding: "10px 16px", borderRadius: "10px", fontSize: "13px", fontWeight: 600 }}>
          {toast.message}
        </div>
      )}

      <header style={{ background: "#ffffff", borderBottom: "1px solid #e2e8f0", padding: "12px 16px", position: "sticky", top: 0, zIndex: 100 }}>
        <div style={{ maxWidth: "1120px", margin: "0 auto", display: "flex", flexWrap: "wrap", gap: "10px", alignItems: "center", justifyContent: "space-between" }}>
          <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
            <button type="button" onClick={allerAccueil} style={{ display: "flex", alignItems: "center", gap: "8px", background: "transparent", border: "none", cursor: "pointer", padding: 0, textAlign: "left" }}>
              {logoValide && (
                <img
                  src="/logo-muziki.png"
                  alt="Muziki"
                  onError={() => setLogoValide(false)}
                  style={{ width: "32px", height: "32px", borderRadius: "8px", objectFit: "cover" }}
                />
              )}
              <div>
                <div style={{ fontWeight: 800, fontSize: "18px", color: "#0f172a" }}>{nomAssociation}</div>
                <div style={{ fontSize: "11px", color: "#64748b" }}>Muziki • {membres.length} membres</div>
              </div>
            </button>

            <span style={{ background: "#fef3c7", color: "#92400e", fontSize: "11px", fontWeight: 700, padding: "3px 8px", borderRadius: "999px" }}>
              {etatEssai.abonne ? "ABONNEMENT ACTIF" : etatEssai.expire ? "ESSAI EXPIRE" : `ESSAI ${etatEssai.joursRestants}J`}
            </span>
          </div>

          <div style={{ display: "flex", flexWrap: "wrap", gap: "6px", alignItems: "center" }}>
            <label style={{ display: "flex", alignItems: "center", gap: "4px", fontSize: "12px" }}>
              Devise :
              <select
                value={devise}
                onChange={(e) => handleChangerDevise(e.target.value)}
                style={{ padding: "5px 8px", borderRadius: "6px", border: "1px solid #cbd5e1", background: "#fff", fontSize: "12px" }}
              >
                {DEVISES_DISPONIBLES.map((d) => (
                  <option key={d.code} value={d.code}>{d.label}</option>
                ))}
              </select>
            </label>

            <button type="button" onClick={allerArriere} style={{ padding: "6px 10px", borderRadius: "6px", border: "1px solid #cbd5e1", background: "#fff", cursor: "pointer", fontSize: "12px" }}>&lt;- Arriere</button>
            <button type="button" onClick={allerAvant} style={{ padding: "6px 10px", borderRadius: "6px", border: "1px solid #cbd5e1", background: "#fff", cursor: "pointer", fontSize: "12px" }}>Avant -&gt;</button>
            <button type="button" onClick={allerAccueil} style={{ padding: "6px 10px", borderRadius: "6px", border: "1px solid #cbd5e1", background: vue === "hub" ? "#0f172a" : "#fff", color: vue === "hub" ? "#fff" : "#0f172a", cursor: "pointer", fontSize: "12px", fontWeight: 600 }}>Accueil</button>
            <button type="button" onClick={() => naviguer("tresorier", "dashboard")} style={{ padding: "6px 12px", borderRadius: "6px", border: "1px solid #059669", background: vue === "tresorier" ? "#059669" : "#fff", color: vue === "tresorier" ? "#fff" : "#059669", cursor: "pointer", fontSize: "12px", fontWeight: 700 }}>Tresorier</button>
            <button type="button" onClick={() => naviguer("president", "dashboard")} style={{ padding: "6px 12px", borderRadius: "6px", border: "1px solid #1d4ed8", background: vue === "president" ? "#1d4ed8" : "#fff", color: vue === "president" ? "#fff" : "#1d4ed8", cursor: "pointer", fontSize: "12px", fontWeight: 700 }}>President</button>
            <button type="button" onClick={() => naviguer("secretaire", "membres")} style={{ padding: "6px 12px", borderRadius: "6px", border: "1px solid #7c3aed", background: vue === "secretaire" ? "#7c3aed" : "#fff", color: vue === "secretaire" ? "#fff" : "#7c3aed", cursor: "pointer", fontSize: "12px", fontWeight: 700 }}>Secretaire</button>
            <button type="button" onClick={() => setSupportOuvert(true)} style={{ padding: "6px 12px", borderRadius: "6px", border: "none", background: "#0f172a", color: "#fff", cursor: "pointer", fontSize: "12px", fontWeight: 600 }}>Support</button>
          </div>
        </div>
      </header>

      <main style={{ maxWidth: "1120px", margin: "18px auto", padding: "0 16px" }}>
        {vue === "hub" && (
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(260px, 1fr))", gap: "16px" }}>
            <div style={{ background: "#fff", border: "1px solid #e2e8f0", borderRadius: "12px", padding: "18px" }}>
              <h2 style={{ marginTop: 0, color: "#059669" }}>Espace Tresorier</h2>
              <p style={{ fontSize: "13px", color: "#475569" }}>Dashboard, cotisations, prets & depenses, banque & rapports, Radar Predictif et Simulateur What-If.</p>
              <button type="button" onClick={() => naviguer("tresorier", "dashboard")} style={{ background: "#059669", color: "#fff", border: "none", borderRadius: "8px", padding: "8px 14px", fontWeight: 700, cursor: "pointer" }}>Ouvrir Tresorier</button>
            </div>
            <div style={{ background: "#fff", border: "1px solid #e2e8f0", borderRadius: "12px", padding: "18px" }}>
              <h2 style={{ marginTop: 0, color: "#1d4ed8" }}>Espace President</h2>
              <p style={{ fontSize: "13px", color: "#475569" }}>Pilotage, Dashboard et ODJ & PV avec vote flash en reunion.</p>
              <button type="button" onClick={() => naviguer("president", "dashboard")} style={{ background: "#1d4ed8", color: "#fff", border: "none", borderRadius: "8px", padding: "8px 14px", fontWeight: 700, cursor: "pointer" }}>Ouvrir President</button>
            </div>
            <div style={{ background: "#fff", border: "1px solid #e2e8f0", borderRadius: "12px", padding: "18px" }}>
              <h2 style={{ marginTop: 0, color: "#7c3aed" }}>Espace Secretaire</h2>
              <p style={{ fontSize: "13px", color: "#475569" }}>Membres, badges numeriques, retraits avec alerte dette et archives ex-membres (2 ans).</p>
              <button type="button" onClick={() => naviguer("secretaire", "membres")} style={{ background: "#7c3aed", color: "#fff", border: "none", borderRadius: "8px", padding: "8px 14px", fontWeight: 700, cursor: "pointer" }}>Ouvrir Secretaire</button>
            </div>
          </div>
        )}

        {vue === "tresorier" && (
          <div>
            <div style={{ display: "flex", flexWrap: "wrap", gap: "8px", marginBottom: "14px" }}>
              {[
                ["dashboard", "Dashboard"],
                ["cotisations", "Cotisations"],
                ["prets", "Prets & Dep."],
                ["banque", "Banque & Rap."]
              ].map(([cle, libelle]) => (
                <button
                  key={cle}
                  type="button"
                  onClick={() => naviguer("tresorier", cle)}
                  style={{
                    padding: "7px 14px",
                    borderRadius: "8px",
                    border: "1px solid #cbd5e1",
                    background: sousPage === cle ? "#059669" : "#fff",
                    color: sousPage === cle ? "#fff" : "#0f172a",
                    fontWeight: 700,
                    cursor: "pointer",
                    fontSize: "13px"
                  }}
                >
                  {libelle}
                </button>
              ))}
            </div>

            {sousPage === "dashboard" && (
              <div style={{ display: "grid", gap: "14px" }}>
                <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: "12px" }}>
                  <div style={{ background: "#f0fdf4", border: "1px solid #bbf7d0", borderRadius: "10px", padding: "14px" }}>
                    <div style={{ fontSize: "12px", fontWeight: 700, color: "#166534" }}>SOLDE TEMPS REEL</div>
                    <div style={{ fontSize: "22px", fontWeight: 800, marginTop: "4px" }}>{formaterMontantMuziki(soldeReelCalcule, devise)}</div>
                  </div>
                  <div style={{ background: "#eff6ff", border: "1px solid #bfdbfe", borderRadius: "10px", padding: "14px" }}>
                    <div style={{ fontSize: "12px", fontWeight: 700, color: "#1e40af" }}>TOTAL COTISATIONS</div>
                    <div style={{ fontSize: "22px", fontWeight: 800, marginTop: "4px" }}>{formaterMontantMuziki(totalCotisationsCalcule, devise)}</div>
                  </div>
                  <div style={{ background: "#fef2f2", border: "1px solid #fecaca", borderRadius: "10px", padding: "14px" }}>
                    <div style={{ fontSize: "12px", fontWeight: 700, color: "#991b1b" }}>DEPENSES / PRETS</div>
                    <div style={{ fontSize: "22px", fontWeight: 800, marginTop: "4px" }}>
                      {formaterMontantMuziki(totalDepensesCalcule, devise)} / {formaterMontantMuziki(totalPretsCalcule, devise)}
                    </div>
                  </div>
                </div>

                <div style={{ background: "#fff", border: "1px solid #e2e8f0", borderRadius: "10px", padding: "14px", display: "grid", gap: "10px" }}>
                  <div style={{ fontWeight: 800 }}>Radar Predictif (30j) & Simulateur What-If</div>
                  <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: "10px" }}>
                    <label style={{ fontSize: "12px", display: "grid", gap: "4px" }}>
                      Taux de recouvrement estime ({simRecouvrementPct}%)
                      <input type="range" min="0" max="100" value={simRecouvrementPct} onChange={(e) => setSimRecouvrementPct(Number(e.target.value))} />
                    </label>
                    <label style={{ fontSize: "12px", display: "grid", gap: "4px" }}>
                      Ajustement / ecart de caisse ({devise})
                      <input type="number" value={simAjustementCaisse} onChange={(e) => setSimAjustementCaisse(Number(e.target.value) || 0)} style={{ padding: "6px 8px", borderRadius: "6px", border: "1px solid #cbd5e1" }} />
                    </label>
                  </div>
                  <div style={{ fontSize: "14px", fontWeight: 700 }}>
                    Projection estimee a 30 jours : {formaterMontantMuziki(projection30Jours, devise)}
                  </div>
                </div>
              </div>
            )}

            {sousPage === "cotisations" && (
              <div style={{ background: "#fff", border: "1px solid #e2e8f0", borderRadius: "10px", padding: "14px", display: "grid", gap: "12px" }}>
                <div style={{ display: "flex", flexWrap: "wrap", gap: "8px", alignItems: "center" }}>
                  <button type="button" onClick={() => setFiltreStatut("tous")} style={{ padding: "6px 12px", borderRadius: "6px", border: "1px solid #cbd5e1", background: filtreStatut === "tous" ? "#0f172a" : "#fff", color: filtreStatut === "tous" ? "#fff" : "#0f172a", cursor: "pointer" }}>Tous ({membres.length})</button>
                  <button type="button" onClick={() => setFiltreStatut("a_jour")} style={{ padding: "6px 12px", borderRadius: "6px", border: "1px solid #cbd5e1", background: filtreStatut === "a_jour" ? "#059669" : "#fff", color: filtreStatut === "a_jour" ? "#fff" : "#0f172a", cursor: "pointer" }}>A jour</button>
                  <button type="button" onClick={() => setFiltreStatut("en_retard")} style={{ padding: "6px 12px", borderRadius: "6px", border: "1px solid #cbd5e1", background: filtreStatut === "en_retard" ? "#d97706" : "#fff", color: filtreStatut === "en_retard" ? "#fff" : "#0f172a", cursor: "pointer" }}>En retard</button>
                  <input type="text" placeholder="Filtrer dynamiquement par membre..." value={recherche} onChange={(e) => setRecherche(e.target.value)} style={{ flex: "1 1 200px", padding: "6px 10px", borderRadius: "6px", border: "1px solid #cbd5e1" }} />
                </div>

                <div style={{ overflowX: "auto" }}>
                  <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "13px" }}>
                    <thead>
                      <tr style={{ background: "#f1f5f9", textAlign: "left" }}>
                        <th style={{ padding: "10px" }}>Membre</th>
                        <th style={{ padding: "10px" }}>Mois cotises</th>
                        <th style={{ padding: "10px" }}>Total</th>
                        <th style={{ padding: "10px" }}>Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {membresFiltres.map((m, idx) => {
                        const nomM = obtenirNomMembre(m, idx);
                        const moisM = getMoisMembre(m, idx);
                        return (
                          <tr key={m.id || idx} style={{ borderTop: "1px solid #e2e8f0" }}>
                            <td style={{ padding: "10px", fontWeight: 700 }}>{nomM}</td>
                            <td style={{ padding: "10px" }}>
                              <div style={{ display: "flex", flexWrap: "wrap", gap: "4px" }}>
                                {MOIS_LISTE.map((moisCode) => {
                                  const actif = moisM.includes(moisCode);
                                  return (
                                    <button
                                      key={moisCode}
                                      type="button"
                                      onClick={() => basculerMoisMembre(m, moisCode, idx)}
                                      style={{
                                        padding: "2px 6px",
                                        borderRadius: "4px",
                                        border: "1px solid",
                                        borderColor: actif ? "#16a34a" : "#fecaca",
                                        background: actif ? "#dcfce7" : "#fef2f2",
                                        color: actif ? "#166534" : "#991b1b",
                                        fontSize: "11px",
                                        cursor: "pointer"
                                      }}
                                    >
                                      {moisCode}
                                    </button>
                                  );
                                })}
                              </div>
                            </td>
                            <td style={{ padding: "10px", fontWeight: 700 }}>{formaterMontantMuziki(getTotalCotiseMembre(m, idx), devise)}</td>
                            <td style={{ padding: "10px", display: "flex", gap: "6px" }}>
                              <button type="button" onClick={() => validerPaiement(m.id, nomM, "especes")} style={{ padding: "4px 8px", borderRadius: "6px", border: "none", background: "#059669", color: "#fff", cursor: "pointer", fontSize: "12px" }}>Especes</button>
                              <button type="button" onClick={() => validerPaiement(m.id, nomM, "cheque")} style={{ padding: "4px 8px", borderRadius: "6px", border: "none", background: "#1d4ed8", color: "#fff", cursor: "pointer", fontSize: "12px" }}>Cheque</button>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>

                <div>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "8px", flexWrap: "wrap", gap: "8px" }}>
                    <div style={{ fontWeight: 700 }}>Tableau croise (Membre x Mois)</div>
                    <select value={filtreMoisCroise} onChange={(e) => setFiltreMoisCroise(e.target.value)} style={{ padding: "5px 8px", borderRadius: "6px", border: "1px solid #cbd5e1", fontSize: "12px" }}>
                      <option value="tous">Tous les mois (Jan-Dec)</option>
                      {MOIS_LISTE.map((ms) => <option key={ms} value={ms}>{ms}</option>)}
                    </select>
                  </div>
                  <div style={{ overflowX: "auto" }}>
                    <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "12px" }}>
                      <thead>
                        <tr style={{ background: "#0f172a", color: "#fff" }}>
                          <th style={{ padding: "8px", textAlign: "left" }}>Membre</th>
                          {(filtreMoisCroise === "tous" ? MOIS_LISTE : [filtreMoisCroise]).map((ms) => (
                            <th key={ms} style={{ padding: "8px", textAlign: "center" }}>{ms}</th>
                          ))}
                        </tr>
                      </thead>
                      <tbody>
                        {membresFiltres.map((m, idx) => {
                          const nomM = obtenirNomMembre(m, idx);
                          const moisM = getMoisMembre(m, idx);
                          const colonnes = filtreMoisCroise === "tous" ? MOIS_LISTE : [filtreMoisCroise];
                          return (
                            <tr key={m.id || idx} style={{ borderTop: "1px solid #e2e8f0" }}>
                              <td style={{ padding: "8px", fontWeight: 600 }}>{nomM}</td>
                              {colonnes.map((ms) => {
                                const ok = moisM.includes(ms);
                                return (
                                  <td key={ms} style={{ padding: "8px", textAlign: "center" }}>
                                    <span style={{ padding: "2px 7px", borderRadius: "6px", background: ok ? "#dcfce7" : "#fee2e2", color: ok ? "#166534" : "#991b1b", fontWeight: 700 }}>
                                      {ok ? "OK" : "-"}
                                    </span>
                                  </td>
                                );
                              })}
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            )}

            {sousPage === "prets" && (
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(280px, 1fr))", gap: "14px" }}>
                <form onSubmit={ajouterDepense} style={{ background: "#fff", border: "1px solid #e2e8f0", borderRadius: "10px", padding: "14px", display: "grid", gap: "8px" }}>
                  <div style={{ fontWeight: 800 }}>Nouvelle depense</div>
                  <input type="text" placeholder="Motif" value={depMotif} onChange={(e) => setDepMotif(e.target.value)} required style={{ padding: "8px", borderRadius: "6px", border: "1px solid #cbd5e1" }} />
                  <input type="number" step="any" placeholder="Montant" value={depMontant} onChange={(e) => setDepMontant(e.target.value)} required style={{ padding: "8px", borderRadius: "6px", border: "1px solid #cbd5e1" }} />
                  <button type="submit" style={{ padding: "8px 12px", borderRadius: "6px", border: "none", background: "#dc2626", color: "#fff", fontWeight: 700, cursor: "pointer" }}>Enregistrer depense</button>
                </form>

                <form onSubmit={ajouterPret} style={{ background: "#fff", border: "1px solid #e2e8f0", borderRadius: "10px", padding: "14px", display: "grid", gap: "8px" }}>
                  <div style={{ fontWeight: 800 }}>Nouveau pret / dette</div>
                  <input type="text" placeholder="Nom du membre" value={pretNom} onChange={(e) => setPretNom(e.target.value)} required style={{ padding: "8px", borderRadius: "6px", border: "1px solid #cbd5e1" }} />
                  <input type="number" step="any" placeholder="Montant" value={pretMontant} onChange={(e) => setPretMontant(e.target.value)} required style={{ padding: "8px", borderRadius: "6px", border: "1px solid #cbd5e1" }} />
                  <input type="text" placeholder="Motif" value={pretMotif} onChange={(e) => setPretMotif(e.target.value)} required style={{ padding: "8px", borderRadius: "6px", border: "1px solid #cbd5e1" }} />
                  <button type="submit" style={{ padding: "8px 12px", borderRadius: "6px", border: "none", background: "#d97706", color: "#fff", fontWeight: 700, cursor: "pointer" }}>Enregistrer pret / dette</button>
                </form>
              </div>
            )}

            {sousPage === "banque" && (
              <div style={{ background: "#fff", border: "1px solid #e2e8f0", borderRadius: "10px", padding: "14px", display: "grid", gap: "12px" }}>
                <div style={{ display: "flex", flexWrap: "wrap", gap: "10px", alignItems: "center", justifyContent: "space-between" }}>
                  <div>
                    <div style={{ fontWeight: 800 }}>Banque & Rapports de reunion</div>
                    <div style={{ fontSize: "12px", color: "#64748b" }}>Statut liaison : <strong>{banqueReliee ? "Active (temps reel)" : "Inactive"}</strong></div>
                  </div>
                  <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
                    <button type="button" onClick={toggleLiaisonBancaire} style={{ padding: "7px 12px", borderRadius: "6px", border: "none", background: banqueReliee ? "#dc2626" : "#059669", color: "#fff", fontWeight: 700, cursor: "pointer" }}>
                      {banqueReliee ? "Mettre en pause" : "Activer liaison bancaire"}
                    </button>
                    <button type="button" onClick={() => exporterSnapshotJson(nomAssociation)} style={{ padding: "7px 12px", borderRadius: "6px", border: "1px solid #cbd5e1", background: "#fff", fontWeight: 700, cursor: "pointer" }}>
                      Telecharger / Export JSON
                    </button>
                  </div>
                </div>

                <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))", gap: "8px" }}>
                  <input type="text" placeholder="Nom de l'association" value={nomAssociation} onChange={(e) => handleChangerNomAssociation(e.target.value)} style={{ padding: "7px 10px", borderRadius: "6px", border: "1px solid #cbd5e1" }} />
                  <input type="text" placeholder="Banque" value={banqueNom} onChange={(e) => setBanqueNom(e.target.value)} style={{ padding: "7px 10px", borderRadius: "6px", border: "1px solid #cbd5e1" }} />
                  <input type="text" placeholder="IBAN / Compte (optionnel)" value={banqueIban} onChange={(e) => setBanqueIban(e.target.value)} style={{ padding: "7px 10px", borderRadius: "6px", border: "1px solid #cbd5e1" }} />
                  <input type="text" placeholder="Titre reunion" value={titreReunion} onChange={(e) => setTitreReunion(e.target.value)} style={{ padding: "7px 10px", borderRadius: "6px", border: "1px solid #cbd5e1" }} />
                  <input type="date" value={dateReunion} onChange={(e) => setDateReunion(e.target.value)} style={{ padding: "7px 10px", borderRadius: "6px", border: "1px solid #cbd5e1" }} />
                </div>

                <textarea rows={2} placeholder="Notes de reunion / rapport financier..." value={noteReunion} onChange={(e) => setNoteReunion(e.target.value)} style={{ padding: "8px 10px", borderRadius: "6px", border: "1px solid #cbd5e1" }} />

                <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
                  <button type="button" onClick={() => setRapportApercu((v) => !v)} style={{ padding: "7px 12px", borderRadius: "6px", border: "none", background: "#1d4ed8", color: "#fff", fontWeight: 700, cursor: "pointer" }}>
                    {rapportApercu ? "Masquer rapport" : "Apercu rapport"}
                  </button>
                  <button type="button" onClick={() => window.print()} style={{ padding: "7px 12px", borderRadius: "6px", border: "1px solid #cbd5e1", background: "#fff", fontWeight: 700, cursor: "pointer" }}>
                    Imprimer
                  </button>
                </div>

                {rapportApercu && (
                  <div style={{ padding: "12px", borderRadius: "8px", background: "#f8fafc", border: "1px solid #cbd5e1", fontSize: "13px" }}>
                    <strong>{titreReunion}</strong> ({dateReunion}) — Solde : <strong>{formaterMontantMuziki(soldeReelCalcule, devise)}</strong>
                    {noteReunion && <p style={{ marginBottom: 0 }}>{noteReunion}</p>}
                  </div>
                )}

                <div>
                  <div style={{ fontWeight: 700, marginBottom: "6px", fontSize: "13px" }}>Notifications bancaires</div>
                  <ul style={{ margin: 0, paddingLeft: "18px", fontSize: "12px" }}>
                    {notificationsBanque.map((n) => (
                      <li key={n.id}><strong>[{n.heure}]</strong> {n.texte}</li>
                    ))}
                  </ul>
                </div>
              </div>
            )}
          </div>
        )}

        {vue === "president" && (
          <div style={{ background: "#fff", border: "1px solid #e2e8f0", borderRadius: "10px", padding: "16px", display: "grid", gap: "14px" }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "8px" }}>
              <h2 style={{ margin: 0, color: "#1d4ed8" }}>Espace President — Dashboard & ODJ / PV</h2>
              <div style={{ display: "flex", gap: "8px" }}>
                <button type="button" onClick={() => naviguer("president", "dashboard")} style={{ padding: "6px 12px", borderRadius: "6px", border: "1px solid #cbd5e1", background: sousPage === "dashboard" ? "#1d4ed8" : "#fff", color: sousPage === "dashboard" ? "#fff" : "#0f172a", cursor: "pointer", fontSize: "12px", fontWeight: 700 }}>Dashboard</button>
                <button type="button" onClick={() => naviguer("president", "odj_pv")} style={{ padding: "6px 12px", borderRadius: "6px", border: "1px solid #cbd5e1", background: sousPage === "odj_pv" ? "#1d4ed8" : "#fff", color: sousPage === "odj_pv" ? "#fff" : "#0f172a", cursor: "pointer", fontSize: "12px", fontWeight: 700 }}>ODJ & PV</button>
              </div>
            </div>

            {sousPage === "dashboard" && (
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: "12px" }}>
                <div style={{ padding: "12px", borderRadius: "8px", background: "#eff6ff", border: "1px solid #bfdbfe" }}>
                  <div style={{ fontSize: "12px", fontWeight: 700 }}>SOLDE GLOBAL</div>
                  <div style={{ fontSize: "20px", fontWeight: 800 }}>{formaterMontantMuziki(soldeReelCalcule, devise)}</div>
                </div>
                <div style={{ padding: "12px", borderRadius: "8px", background: "#f8fafc", border: "1px solid #e2e8f0" }}>
                  <div style={{ fontSize: "12px", fontWeight: 700 }}>ABSENCES REPETEES (&gt;=2)</div>
                  <div style={{ fontSize: "20px", fontWeight: 800 }}>{alertesAbsences.length}</div>
                </div>
              </div>
            )}

            {sousPage === "odj_pv" && (
              <div style={{ display: "grid", gap: "12px" }}>
                <div style={{ padding: "12px", borderRadius: "8px", border: "1px solid #dbeafe", background: "#f8fafc", display: "grid", gap: "8px" }}>
                  <div style={{ fontWeight: 800 }}>Vote flash en reunion</div>
                  <input type="text" value={motionVote} onChange={(e) => setMotionVote(e.target.value)} placeholder="Intitule de la motion..." style={{ padding: "7px 10px", borderRadius: "6px", border: "1px solid #cbd5e1" }} />
                  <div style={{ display: "flex", flexWrap: "wrap", gap: "8px" }}>
                    <button type="button" onClick={() => enregistrerVoteFlash("pour")} style={{ padding: "6px 12px", borderRadius: "6px", border: "none", background: "#059669", color: "#fff", fontWeight: 700, cursor: "pointer" }}>Pour ({votesPour})</button>
                    <button type="button" onClick={() => enregistrerVoteFlash("contre")} style={{ padding: "6px 12px", borderRadius: "6px", border: "none", background: "#dc2626", color: "#fff", fontWeight: 700, cursor: "pointer" }}>Contre ({votesContre})</button>
                    <button type="button" onClick={() => enregistrerVoteFlash("abstention")} style={{ padding: "6px 12px", borderRadius: "6px", border: "none", background: "#475569", color: "#fff", fontWeight: 700, cursor: "pointer" }}>Abstention ({votesAbstention})</button>
                    <button type="button" onClick={reinitialiserVoteFlash} style={{ padding: "6px 12px", borderRadius: "6px", border: "1px solid #cbd5e1", background: "#fff", cursor: "pointer" }}>Reset votes</button>
                  </div>
                </div>

                <form onSubmit={ajouterDoc} style={{ display: "grid", gap: "8px" }}>
                  <div style={{ fontWeight: 800 }}>Publier un ODJ / PV</div>
                  <input type="text" placeholder="Titre du document" value={docTitre} onChange={(e) => setDocTitre(e.target.value)} required style={{ padding: "8px", borderRadius: "6px", border: "1px solid #cbd5e1" }} />
                  <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))", gap: "8px" }}>
                    <select value={docType} onChange={(e) => setDocType(e.target.value)} style={{ padding: "8px", borderRadius: "6px", border: "1px solid #cbd5e1" }}>
                      <option value="ordre_du_jour">Ordre du jour</option>
                      <option value="pv">Proces-verbal (PV)</option>
                    </select>
                    <input type="date" value={docDate} onChange={(e) => setDocDate(e.target.value)} style={{ padding: "8px", borderRadius: "6px", border: "1px solid #cbd5e1" }} />
                  </div>
                  <textarea rows={3} placeholder="Contenu..." value={docContenu} onChange={(e) => setDocContenu(e.target.value)} required style={{ padding: "8px", borderRadius: "6px", border: "1px solid #cbd5e1" }} />
                  <button type="submit" style={{ padding: "8px 14px", borderRadius: "6px", border: "none", background: "#1d4ed8", color: "#fff", fontWeight: 700, cursor: "pointer", width: "fit-content" }}>Publier document</button>
                </form>

                {docs.length > 0 && (
                  <div style={{ display: "grid", gap: "8px" }}>
                    {docs.map((d, i) => (
                      <div key={d.id || i} style={{ padding: "10px", borderRadius: "8px", border: "1px solid #e2e8f0" }}>
                        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "8px" }}>
                          <strong>{d.titre}</strong>
                          <button type="button" onClick={() => setDocApercuImpression(d)} style={{ padding: "4px 8px", borderRadius: "6px", border: "1px solid #cbd5e1", background: "#fff", cursor: "pointer", fontSize: "12px" }}>Apercu</button>
                        </div>
                        <div style={{ fontSize: "12px", color: "#64748b" }}>{d.type_doc} {d.date_evenement ? `• ${d.date_evenement}` : ""}</div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {vue === "secretaire" && (
          <div style={{ background: "#fff", border: "1px solid #e2e8f0", borderRadius: "10px", padding: "16px", display: "grid", gap: "14px" }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "8px" }}>
              <h2 style={{ margin: 0, color: "#7c3aed" }}>Espace Secretaire — Membres & Archives</h2>
              <div style={{ display: "flex", gap: "8px" }}>
                <button type="button" onClick={() => naviguer("secretaire", "membres")} style={{ padding: "6px 12px", borderRadius: "6px", border: "1px solid #cbd5e1", background: sousPage === "membres" ? "#7c3aed" : "#fff", color: sousPage === "membres" ? "#fff" : "#0f172a", cursor: "pointer", fontSize: "12px", fontWeight: 700 }}>Membres ({membres.length})</button>
                <button type="button" onClick={() => naviguer("secretaire", "archives")} style={{ padding: "6px 12px", borderRadius: "6px", border: "1px solid #cbd5e1", background: sousPage === "archives" ? "#7c3aed" : "#fff", color: sousPage === "archives" ? "#fff" : "#0f172a", cursor: "pointer", fontSize: "12px", fontWeight: 700 }}>Archives ex-membres ({membresRetires.length})</button>
              </div>
            </div>

            {sousPage === "membres" && (
              <div style={{ display: "grid", gap: "14px" }}>
                <form onSubmit={ajouterMembre} style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))", gap: "8px", padding: "12px", borderRadius: "8px", background: "#f8fafc", border: "1px solid #e2e8f0" }}>
                  <input type="text" placeholder="Nom complet *" value={nom} onChange={(e) => setNom(e.target.value)} required style={{ padding: "7px 10px", borderRadius: "6px", border: "1px solid #cbd5e1" }} />
                  <input type="text" placeholder="Telephone" value={telephone} onChange={(e) => setTelephone(e.target.value)} style={{ padding: "7px 10px", borderRadius: "6px", border: "1px solid #cbd5e1" }} />
                  <input type="email" placeholder="Email" value={email} onChange={(e) => setEmail(e.target.value)} style={{ padding: "7px 10px", borderRadius: "6px", border: "1px solid #cbd5e1" }} />
                  <input type="text" placeholder="Adresse" value={adresse} onChange={(e) => setAdresse(e.target.value)} style={{ padding: "7px 10px", borderRadius: "6px", border: "1px solid #cbd5e1" }} />
                  <input type="text" placeholder="Conjoint(e)" value={nomConjoint} onChange={(e) => setNomConjoint(e.target.value)} style={{ padding: "7px 10px", borderRadius: "6px", border: "1px solid #cbd5e1" }} />
                  <input type="text" placeholder="Enfants" value={nomsEnfants} onChange={(e) => setNomsEnfants(e.target.value)} style={{ padding: "7px 10px", borderRadius: "6px", border: "1px solid #cbd5e1" }} />
                  <input type="text" placeholder="Pere" value={nomPere} onChange={(e) => setNomPere(e.target.value)} style={{ padding: "7px 10px", borderRadius: "6px", border: "1px solid #cbd5e1" }} />
                  <input type="text" placeholder="Mere" value={nomMere} onChange={(e) => setNomMere(e.target.value)} style={{ padding: "7px 10px", borderRadius: "6px", border: "1px solid #cbd5e1" }} />
                  <button type="submit" style={{ padding: "8px 12px", borderRadius: "6px", border: "none", background: "#7c3aed", color: "#fff", fontWeight: 700, cursor: "pointer" }}>Ajouter membre</button>
                </form>

                <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(260px, 1fr))", gap: "10px" }}>
                  {membres.map((m, i) => {
                    const nomM = obtenirNomMembre(m, i);
                    return (
                      <div key={m.id || i} style={{ border: "1px solid #e2e8f0", borderRadius: "8px", padding: "12px", display: "grid", gap: "6px" }}>
                        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                          <strong>{nomM}</strong>
                          <span style={{ fontSize: "11px", color: "#64748b" }}>{genererBadgeNumerique(m)}</span>
                        </div>
                        <div style={{ fontSize: "12px", color: "#475569" }}>
                          {m.telephone ? `Tel : ${m.telephone}` : "Tel absent"} {m.telephone && m.email ? "• " : ""}{m.email || ""}
                        </div>
                        <div style={{ display: "flex", gap: "6px", flexWrap: "wrap", marginTop: "4px" }}>
                          <button type="button" onClick={(e) => ouvrirModaleEditionMembre(m, e)} style={{ padding: "4px 8px", borderRadius: "6px", border: "1px solid #cbd5e1", background: "#fff", cursor: "pointer", fontSize: "12px" }}>Modifier</button>
                          <button type="button" onClick={(e) => ouvrirModaleContactMembre(m, e)} style={{ padding: "4px 8px", borderRadius: "6px", border: "1px solid #cbd5e1", background: "#fff", cursor: "pointer", fontSize: "12px" }}>Contacter</button>
                          <button type="button" onClick={() => setEtatFinancierMembre(m)} style={{ padding: "4px 8px", borderRadius: "6px", border: "1px solid #cbd5e1", background: "#fff", cursor: "pointer", fontSize: "12px" }}>Etat financier</button>
                          <button type="button" onClick={(e) => ouvrirModaleRetrait(m, e)} style={{ padding: "4px 8px", borderRadius: "6px", border: "none", background: "#fee2e2", color: "#991b1b", cursor: "pointer", fontSize: "12px", fontWeight: 600 }}>Retirer</button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {sousPage === "archives" && (
              <div style={{ display: "grid", gap: "8px" }}>
                {membresRetires.length === 0 ? (
                  <div style={{ fontSize: "13px", color: "#64748b" }}>Aucun ex-membre archive sur les 2 dernieres annees.</div>
                ) : (
                  membresRetires.map((arch, i) => (
                    <div key={arch.id || i} style={{ padding: "10px", borderRadius: "8px", border: "1px solid #e2e8f0", background: "#f8fafc", fontSize: "13px" }}>
                      <strong>{arch.nom}</strong> — {arch.motif} ({arch.date || "Date non precisee"})
                      {arch.detail && <div style={{ fontSize: "12px", color: "#475569" }}>{arch.detail}</div>}
                    </div>
                  ))
                )}
              </div>
            )}
          </div>
        )}

        <section style={{ marginTop: "18px", background: "#fff", border: "1px solid #e2e8f0", borderRadius: "10px", padding: "14px" }}>
          <div style={{ fontWeight: 700, fontSize: "13px", marginBottom: "6px" }}>Journal de transparence</div>
          <ul style={{ margin: 0, paddingLeft: "18px", fontSize: "12px", color: "#334155" }}>
            {journalAudit.slice(0, 6).map((item) => (
              <li key={item.id}>
                <strong>[{item.heure}] {item.categorie} :</strong> {item.detail}
              </li>
            ))}
          </ul>
        </section>
      </main>

      {membreAEditer && (
        <div style={{ position: "fixed", inset: 0, background: "rgba(15,23,42,0.5)", display: "flex", alignItems: "center", justifyContent: "center", zIndex: 500, padding: "16px" }}>
          <form onSubmit={sauvegarderEditionMembre} style={{ background: "#fff", borderRadius: "12px", padding: "18px", width: "100%", maxWidth: "480px", display: "grid", gap: "8px" }}>
            <h3 style={{ marginTop: 0 }}>Modifier le profil — {obtenirNomMembre(membreAEditer, 0)}</h3>
            <input type="text" placeholder="Nom" value={formEdit.nom} onChange={(e) => setFormEdit({ ...formEdit, nom: e.target.value })} required style={{ padding: "7px 10px", borderRadius: "6px", border: "1px solid #cbd5e1" }} />
            <input type="text" placeholder="Telephone" value={formEdit.telephone} onChange={(e) => setFormEdit({ ...formEdit, telephone: e.target.value })} style={{ padding: "7px 10px", borderRadius: "6px", border: "1px solid #cbd5e1" }} />
            <input type="email" placeholder="Email" value={formEdit.email} onChange={(e) => setFormEdit({ ...formEdit, email: e.target.value })} style={{ padding: "7px 10px", borderRadius: "6px", border: "1px solid #cbd5e1" }} />
            <input type="text" placeholder="Adresse" value={formEdit.adresse} onChange={(e) => setFormEdit({ ...formEdit, adresse: e.target.value })} style={{ padding: "7px 10px", borderRadius: "6px", border: "1px solid #cbd5e1" }} />
            <input type="text" placeholder="Conjoint(e)" value={formEdit.nom_conjoint} onChange={(e) => setFormEdit({ ...formEdit, nom_conjoint: e.target.value })} style={{ padding: "7px 10px", borderRadius: "6px", border: "1px solid #cbd5e1" }} />
            <input type="text" placeholder="Enfants" value={formEdit.noms_enfants} onChange={(e) => setFormEdit({ ...formEdit, noms_enfants: e.target.value })} style={{ padding: "7px 10px", borderRadius: "6px", border: "1px solid #cbd5e1" }} />
            <input type="text" placeholder="Pere" value={formEdit.nom_pere} onChange={(e) => setFormEdit({ ...formEdit, nom_pere: e.target.value })} style={{ padding: "7px 10px", borderRadius: "6px", border: "1px solid #cbd5e1" }} />
            <input type="text" placeholder="Mere" value={formEdit.nom_mere} onChange={(e) => setFormEdit({ ...formEdit, nom_mere: e.target.value })} style={{ padding: "7px 10px", borderRadius: "6px", border: "1px solid #cbd5e1" }} />
            <div style={{ display: "flex", justifyContent: "flex-end", gap: "8px", marginTop: "6px" }}>
              <button type="button" onClick={() => setMembreAEditer(null)} style={{ padding: "7px 12px", borderRadius: "6px", border: "1px solid #cbd5e1", background: "#fff", cursor: "pointer" }}>Annuler</button>
              <button type="submit" style={{ padding: "7px 14px", borderRadius: "6px", border: "none", background: "#1d4ed8", color: "#fff", fontWeight: 700, cursor: "pointer" }}>Enregistrer</button>
            </div>
          </form>
        </div>
      )}

      {membreAContacter && (
        <div style={{ position: "fixed", inset: 0, background: "rgba(15,23,42,0.5)", display: "flex", alignItems: "center", justifyContent: "center", zIndex: 500, padding: "16px" }}>
          <div style={{ background: "#fff", borderRadius: "12px", padding: "18px", width: "100%", maxWidth: "480px", display: "grid", gap: "10px" }}>
            <h3 style={{ marginTop: 0 }}>Contacter {obtenirNomMembre(membreAContacter, 0)}</h3>
            <select value={motifMessageContact} onChange={(e) => setMotifMessageContact(e.target.value)} style={{ padding: "7px 10px", borderRadius: "6px", border: "1px solid #cbd5e1" }}>
              <option value="rappel_cotisation">Rappel cotisation</option>
              <option value="convocation_reunion">Convocation reunion</option>
              <option value="suivi_pret">Suivi pret / dette</option>
            </select>
            <textarea rows={3} readOnly value={construireMessageContact(membreAContacter)} style={{ padding: "8px", borderRadius: "6px", border: "1px solid #cbd5e1", background: "#f8fafc", fontSize: "12px" }} />
            <div style={{ display: "flex", flexWrap: "wrap", gap: "8px", justifyContent: "space-between" }}>
              <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
                {membreAContacter.telephone && (
                  <>
                    <a href={`tel:${nettoyerTelephonePourLien(membreAContacter.telephone)}`} style={{ padding: "6px 10px", borderRadius: "6px", background: "#0f172a", color: "#fff", textDecoration: "none", fontSize: "12px", fontWeight: 600 }}>Appeler</a>
                    <a href={`https://wa.me/${nettoyerTelephonePourLien(membreAContacter.telephone).replace(/^\+/, "")}?text=${encodeURIComponent(construireMessageContact(membreAContacter))}`} target="_blank" rel="noreferrer" style={{ padding: "6px 10px", borderRadius: "6px", background: "#16a34a", color: "#fff", textDecoration: "none", fontSize: "12px", fontWeight: 600 }}>WhatsApp</a>
                  </>
                )}
                {membreAContacter.email && (
                  <a href={`mailto:${membreAContacter.email}?subject=${encodeURIComponent(`Muziki - Message pour ${obtenirNomMembre(membreAContacter, 0)}`)}&body=${encodeURIComponent(construireMessageContact(membreAContacter))}`} style={{ padding: "6px 10px", borderRadius: "6px", background: "#1d4ed8", color: "#fff", textDecoration: "none", fontSize: "12px", fontWeight: 600 }}>E-mail</a>
                )}
              </div>
              <button type="button" onClick={() => setMembreAContacter(null)} style={{ padding: "6px 12px", borderRadius: "6px", border: "1px solid #cbd5e1", background: "#fff", cursor: "pointer" }}>Fermer</button>
            </div>
          </div>
        </div>
      )}

      {actionMotif && (
        <div style={{ position: "fixed", inset: 0, background: "rgba(15,23,42,0.5)", display: "flex", alignItems: "center", justifyContent: "center", zIndex: 500, padding: "16px" }}>
          <form onSubmit={confirmerRetraitMembre} style={{ background: "#fff", borderRadius: "12px", padding: "18px", width: "100%", maxWidth: "460px", display: "grid", gap: "10px" }}>
            <h3 style={{ marginTop: 0, color: "#991b1b" }}>Retirer {obtenirNomMembre(actionMotif, 0)}</h3>
            {detteActionRetrait > 0 && (
              <div style={{ padding: "10px", borderRadius: "8px", background: "#fef2f2", border: "1px solid #fecaca", color: "#991b1b", fontSize: "12px" }}>
                <strong>Alerte engagement en cours :</strong> {formaterMontantMuziki(detteActionRetrait, devise)} ({pretsActionRetrait.length} pret(s)/dette(s)).
                <label style={{ display: "flex", alignItems: "center", gap: "6px", marginTop: "6px", cursor: "pointer" }}>
                  <input type="checkbox" checked={alerteDetteConfirmee} onChange={(e) => setAlerteDetteConfirmee(e.target.checked)} />
                  Je confirme avoir pris acte de cet engagement
                </label>
              </div>
            )}
            <select value={motifRetraitChoisi} onChange={(e) => setMotifRetraitChoisi(e.target.value)} style={{ padding: "7px 10px", borderRadius: "6px", border: "1px solid #cbd5e1" }}>
              {MOTIFS_RETRAIT.map((m) => <option key={m.value} value={m.value}>{m.label}</option>)}
            </select>
            <input type="text" placeholder="Precision / observation..." value={detailRetrait} onChange={(e) => setDetailRetrait(e.target.value)} style={{ padding: "7px 10px", borderRadius: "6px", border: "1px solid #cbd5e1" }} />
            <div style={{ display: "flex", justifyContent: "flex-end", gap: "8px" }}>
              <button type="button" onClick={() => setActionMotif(null)} style={{ padding: "7px 12px", borderRadius: "6px", border: "1px solid #cbd5e1", background: "#fff", cursor: "pointer" }}>Annuler</button>
              <button type="submit" style={{ padding: "7px 14px", borderRadius: "6px", border: "none", background: "#dc2626", color: "#fff", fontWeight: 700, cursor: "pointer" }}>Confirmer le retrait</button>
            </div>
          </form>
        </div>
      )}

      {etatFinancierMembre && (
        <div style={{ position: "fixed", inset: 0, background: "rgba(15,23,42,0.5)", display: "flex", alignItems: "center", justifyContent: "center", zIndex: 500, padding: "16px" }}>
          <div style={{ background: "#fff", borderRadius: "12px", padding: "18px", width: "100%", maxWidth: "420px", display: "grid", gap: "8px" }}>
            <h3 style={{ marginTop: 0 }}>Etat financier — {obtenirNomMembre(etatFinancierMembre, 0)}</h3>
            <div style={{ fontSize: "13px" }}>Total cotise : <strong>{formaterMontantMuziki(getTotalCotiseMembre(etatFinancierMembre), devise)}</strong></div>
            <div style={{ fontSize: "13px" }}>Prets / dettes : <strong>{formaterMontantMuziki(getTotalPretsDuMembre(obtenirNomMembre(etatFinancierMembre, 0)), devise)}</strong></div>
            <button type="button" onClick={() => setEtatFinancierMembre(null)} style={{ marginTop: "8px", padding: "7px 12px", borderRadius: "6px", border: "1px solid #cbd5e1", background: "#fff", cursor: "pointer", justifySelf: "end" }}>Fermer</button>
          </div>
        </div>
      )}

      {docApercuImpression && (
        <div style={{ position: "fixed", inset: 0, background: "rgba(15,23,42,0.5)", display: "flex", alignItems: "center", justifyContent: "center", zIndex: 500, padding: "16px" }}>
          <div style={{ background: "#fff", borderRadius: "12px", padding: "18px", width: "100%", maxWidth: "520px", display: "grid", gap: "10px" }}>
            <h3 style={{ marginTop: 0 }}>{docApercuImpression.titre}</h3>
            <div style={{ fontSize: "12px", color: "#64748b" }}>Type : {docApercuImpression.type_doc} {docApercuImpression.date_evenement ? `• Date : ${docApercuImpression.date_evenement}` : ""}</div>
            <p style={{ whiteSpace: "pre-wrap", fontSize: "13px", margin: 0 }}>{docApercuImpression.contenu}</p>
            <div style={{ display: "flex", justifyContent: "flex-end", gap: "8px" }}>
              <button type="button" onClick={() => window.print()} style={{ padding: "7px 12px", borderRadius: "6px", border: "none", background: "#1d4ed8", color: "#fff", cursor: "pointer" }}>Imprimer</button>
              <button type="button" onClick={() => setDocApercuImpression(null)} style={{ padding: "7px 12px", borderRadius: "6px", border: "1px solid #cbd5e1", background: "#fff", cursor: "pointer" }}>Fermer</button>
            </div>
          </div>
        </div>
      )}

      {supportOuvert && (
        <div style={{ position: "fixed", inset: 0, background: "rgba(15,23,42,0.5)", display: "flex", justifyContent: "flex-end", zIndex: 600 }}>
          <div style={{ background: "#fff", width: "100%", maxWidth: "420px", height: "100%", padding: "18px", display: "flex", flexDirection: "column", gap: "12px", overflowY: "auto" }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <strong>Support Muziki</strong>
              <button type="button" onClick={() => setSupportOuvert(false)} style={{ border: "none", background: "transparent", fontSize: "18px", cursor: "pointer" }}>×</button>
            </div>

            <div style={{ display: "flex", gap: "6px" }}>
              {[["ia", "Assistant IA"], ["faq", "FAQ"], ["mail", "Contact"]].map(([tab, label]) => (
                <button key={tab} type="button" onClick={() => setOngletSupport(tab)} style={{ padding: "6px 10px", borderRadius: "6px", border: "1px solid #cbd5e1", background: ongletSupport === tab ? "#0f172a" : "#fff", color: ongletSupport === tab ? "#fff" : "#0f172a", cursor: "pointer", fontSize: "12px" }}>{label}</button>
              ))}
            </div>

            {ongletSupport === "ia" && (
              <div style={{ display: "grid", gap: "8px", flex: 1 }}>
                <div style={{ display: "grid", gap: "6px", maxHeight: "260px", overflowY: "auto" }}>
                  {chatMessages.map((m, idx) => (
                    <div key={idx} style={{ padding: "8px 10px", borderRadius: "8px", background: m.auteur === "user" ? "#eff6ff" : "#f1f5f9", fontSize: "12px" }}>
                      <strong>{m.auteur === "user" ? "Vous" : "IA"} :</strong> {m.texte}
                    </div>
                  ))}
                </div>
                <form onSubmit={envoyerChatIA} style={{ display: "flex", gap: "6px", alignSelf: "end" }}>
                  <input type="text" value={chatInput} onChange={(e) => setChatInput(e.target.value)} placeholder="Votre question..." style={{ flex: 1, padding: "7px 10px", borderRadius: "6px", border: "1px solid #cbd5e1" }} />
                  <button type="submit" style={{ padding: "7px 12px", borderRadius: "6px", border: "none", background: "#0f172a", color: "#fff", cursor: "pointer" }}>Envoyer</button>
                </form>
              </div>
            )}

            {ongletSupport === "faq" && (
              <div style={{ display: "grid", gap: "8px" }}>
                {FAQ_ITEMS.map((item, idx) => (
                  <div key={idx} style={{ border: "1px solid #e2e8f0", borderRadius: "8px", padding: "8px" }}>
                    <button type="button" onClick={() => setFaqOuverte(faqOuverte === idx ? -1 : idx)} style={{ width: "100%", textAlign: "left", background: "transparent", border: "none", fontWeight: 700, fontSize: "12px", cursor: "pointer", padding: 0 }}>{item.q}</button>
                    {faqOuverte === idx && <p style={{ margin: "6px 0 0", fontSize: "12px", color: "#475569" }}>{item.r}</p>}
                  </div>
                ))}
              </div>
            )}

            {ongletSupport === "mail" && (
              <form onSubmit={envoyerMailSupport} style={{ display: "grid", gap: "8px" }}>
                <div style={{ fontSize: "12px", display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                  <span>{SUPPORT_EMAIL}</span>
                  <button type="button" onClick={copierEmailSupport} style={{ padding: "3px 8px", borderRadius: "6px", border: "1px solid #cbd5e1", background: "#fff", cursor: "pointer", fontSize: "11px" }}>Copier</button>
                </div>
                <input type="text" placeholder="Votre nom" value={mailNom} onChange={(e) => setMailNom(e.target.value)} style={{ padding: "7px 10px", borderRadius: "6px", border: "1px solid #cbd5e1" }} />
                <input type="text" placeholder="Objet" value={mailObjet} onChange={(e) => setMailObjet(e.target.value)} style={{ padding: "7px 10px", borderRadius: "6px", border: "1px solid #cbd5e1" }} />
                <textarea rows={4} placeholder="Votre message..." value={mailMessage} onChange={(e) => setMailMessage(e.target.value)} required style={{ padding: "8px", borderRadius: "6px", border: "1px solid #cbd5e1" }} />
                <button type="submit" style={{ padding: "8px 12px", borderRadius: "6px", border: "none", background: "#1d4ed8", color: "#fff", fontWeight: 700, cursor: "pointer" }}>Ouvrir la messagerie</button>
                <div style={{ display: "flex", gap: "8px", marginTop: "8px" }}>
                  {!etatEssai.abonne && (
                    <button type="button" onClick={activerAbonnementEssai} style={{ padding: "6px 10px", borderRadius: "6px", border: "none", background: "#059669", color: "#fff", fontSize: "12px", cursor: "pointer" }}>Activer abonnement</button>
                  )}
                  <button type="button" onClick={reinitialiserEssai30Jours} style={{ padding: "6px 10px", borderRadius: "6px", border: "1px solid #cbd5e1", background: "#fff", fontSize: "12px", cursor: "pointer" }}>Reset essai 30j</button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}

      <footer style={{ position: "fixed", bottom: 0, left: 0, right: 0, background: "#ffffff", borderTop: "1px solid #e2e8f0", padding: "8px 16px", textAlign: "center", fontSize: "12px" }}>
        <button type="button" onClick={() => { setSupportOuvert(true); setOngletSupport("mail"); }} style={{ background: "transparent", border: "1px solid #cbd5e1", borderRadius: "999px", padding: "4px 12px", cursor: "pointer", color: "#334155", fontWeight: 600 }}>
          Support ({SUPPORT_EMAIL})
        </button>
      </footer>
    </div>
  );
}
