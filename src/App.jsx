import {
  ADMIN_BACKUP_CREDENTIALS,
  LOCAL_ADMIN_SESSION_KEY,
  ACCESS_STATE_STORAGE_KEY,
  createAccessState,
  isFirstTrialMonthActive,
  authenticateMainLogin,
} from "./auth/muzikiAuth";
import { MuzikiSignupForm, ModuleAccessGate } from "./auth/MuzikiAuthComponents";
import LangevincomButton from "./components/LangevincomButton";
/* MUZIKI_MEMBERS_AND_PAYMENT_TIME (désactivé pour diagnostic) */
/* MUZIKI_ZERO_STATE (désactivé pour diagnostic) */
/* MUZIKI_API_SAFEGUARD (désactivé pour diagnostic) */

import { CoucheInstallationMuziki } from "./muzikiFeatures";

const membreSelectionne = null;
﻿import { useState, useEffect } from 'react';
import axios from 'axios';

const API =
  (typeof import.meta !== 'undefined' &&
    import.meta.env &&
    import.meta.env.VITE_API_URL) ||
  '';
const SUPPORT_EMAIL = 'langevincom@gmail.com';
const COTISATION_MENSUELLE = 2000;
const STORAGE_ARCHIVES_KEY = 'muziki_archives_ex_membres';
const STORAGE_OVERRIDES_KEY = 'muziki_membres_overrides';
const DUREE_ARCHIVE_MS = 2 * 365 * 24 * 60 * 60 * 1000;

const DUREE_ESSAI_JOURS = 30;
const DUREE_ESSAI_MS = DUREE_ESSAI_JOURS * 24 * 60 * 60 * 1000;
const STORAGE_ESSAI_KEY = 'muziki_essai_debut';
const STORAGE_ABONNEMENT_KEY = 'muziki_abonnement_actif';

const MOIS_LISTE = [
  'Jan', 'Fev', 'Mar', 'Avr', 'Mai', 'Juin',
  'Juil', 'Aou', 'Sep', 'Oct', 'Nov', 'Dec',
];

const MOTIFS_RETRAIT = [
  { value: 'demission', label: 'Demission' },
  { value: 'radiation', label: 'Radiation' },
  { value: 'suspension', label: 'Suspension' },
  { value: 'deces', label: 'Deces' },
];

const STATUTS_RETIRES = ['demission', 'radiation', 'suspension', 'deces'];

const FAQ_ITEMS = [
  {
    q: '1. Comment modifier le profil d un membre ou le contacter ?',
    r: 'Sur chaque carte membre, utilisez "Modifier" pour mettre a jour ses coordonnees et sa famille, ou "Contacter" pour appeler, envoyer un e-mail, ouvrir WhatsApp ou generer un message intelligent.',
  },
  {
    q: '2. Quelles sont les nouveautes dans le menu President ?',
    r: 'Le menu President se concentre sur Dashboard et ODJ & PV avec votes flash de reunion pour un pilotage clair.',
  },
  {
    q: '3. Comment fonctionne l essai gratuit de 30 jours ?',
    r: 'Pendant 30 jours, toutes les fonctionnalites sont actives sans plafond de membres ni blocage d options.',
  },
  {
    q: '4. Combien de temps les profils des ex-membres sont-ils archives ?',
    r: 'Les profils retires sont archives pendant 2 ans et exclus de la liste des membres actifs.',
  },
  {
    q: '5. Que se passe-t-il si un membre a un pret ou une dette en cours lors du retrait ?',
    r: 'Une alerte rouge affiche le montant total et le motif des engagements en cours et exige une confirmation explicite.',
  },
  {
    q: '6. Comment utiliser le Radar Predictif et le Simulateur What-If ?',
    r: 'Le Radar estime le solde a 30 jours et le simulateur permet de tester un taux de recouvrement ou un ecart de caisse en direct.',
  },
  {
    q: '7. Comment preparer le deploiement / production avec une URL API distante ?',
    r: 'Definissez VITE_API_URL dans un fichier .env (ex: VITE_API_URL=https://api.votredomaine.com) avant de lancer le build.',
  },
  {
    q: '8. Comment relier l application a la banque et recevoir des notifications ?',
    r: 'Dans Tresorier > Banque & Rap., activez la liaison bancaire optionnelle pour suivre les mouvements en temps reel.',
  },
  {
    q: '9. Comment preparer le rapport financier avant une reunion ?',
    r: 'Dans Tresorier > Banque & Rap., renseignez le titre/date de reunion puis cliquez sur Imprimer ou WhatsApp.',
  },
  {
    q: '10. Comment naviguer rapidement entre les ecrans ?',
    r: 'Utilisez "<- Arriere", "Avant ->", "Accueil" ou cliquez sur Muziki en haut.',
  },
];

function getEtatEssai() {
  try {
    const abonne = localStorage.getItem(STORAGE_ABONNEMENT_KEY) === 'true';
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
      joursRestants,
    };
  } catch {
    return { abonne: false, expire: false, joursRestants: DUREE_ESSAI_JOURS };
  }
}

function genererReponseIA(question) {
  const txt = question.toLowerCase();
  if (txt.includes('modifier') || txt.includes('contacter') || txt.includes('whatsapp')) {
    return 'Chaque carte membre propose "Modifier" (edition complete du profil) et "Contacter" (appel, mail, WhatsApp et redaction assistee).';
  }
  if (txt.includes('radar') || txt.includes('predict') || txt.includes('simul')) {
    return 'Le Radar Predictif simule la projection a 30 jours et le simulateur What-If ajuste le recouvrement et les ecarts de caisse en direct.';
  }
  if (txt.includes('prod') || txt.includes('url') || txt.includes('env') || txt.includes('deploi')) {
    return 'L application lit VITE_API_URL si defini (sinon http://localhost:8000), ideal pour basculer vers un serveur de production.';
  }
  if (txt.includes('vote') || txt.includes('odj') || txt.includes('pv')) {
    return 'Dans ODJ & PV, vous pouvez lancer un vote flash (Pour / Contre / Abstention) pendant une reunion.';
  }
  return 'Je peux vous aider sur : Modifier/Contacter, Radar & Simulateur What-If, Vote flash ODJ/PV, deploiement VITE_API_URL et rapports.';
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
    console.error('Erreur lecture archives ex-membres:', e);
    return [];
  }
}

function sauvegarderArchivesDansStorage(liste) {
  try {
    const valides = nettoyerArchivesExpirees(liste);
    localStorage.setItem(STORAGE_ARCHIVES_KEY, JSON.stringify(valides));
  } catch (e) {
    console.error('Erreur sauvegarde archives ex-membres:', e);
  }
}

function chargerOverridesMembres() {
  try {
    const brut = localStorage.getItem(STORAGE_OVERRIDES_KEY);
    if (!brut) return {};
    const parsed = JSON.parse(brut);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function sauvegarderOverridesMembres(overrides) {
  try {
    localStorage.setItem(STORAGE_OVERRIDES_KEY, JSON.stringify(overrides || {}));
  } catch (e) {
    console.error('Erreur sauvegarde modifications membres:', e);
  }
}

const notifierErreurApi = (err, messageHttpParDefaut, showToast) => {
  if (!err || !err.response) {
    showToast(`API inaccessible (${API}) : verifiez que le backend est demarre`);
  } else {
    showToast(`${messageHttpParDefaut} (HTTP ${err.response.status})`);
  }
};

function calculerAbsencesRepetees(listeAbsences) {
  const compteur = {};
  for (const a of listeAbsences || []) {
            const cle = String(membreSelectionne?.id || '').trim() + '::' + String(membreSelectionne?.nom || '').trim().toLowerCase();
    if (!cle) continue;
    compteur[cle] = (compteur[cle] || 0) + 1;
  }
  return Object.entries(compteur)
    .filter(([, nb]) => nb >= 2)
    .map(([nomMembre, nb]) => ({ nom: nomMembre, total: nb }));
}

function getMoisCotisesPourMembre(membre, indexMembre) {
  if (Array.isArray(membre.mois_cotises)) {
    return membre.mois_cotises;
  }
  if (membre.statut === 'paye') {
    const nb = Math.min(12, Math.max(1, (indexMembre % 6) + 1));
    return MOIS_LISTE.slice(0, nb);
  }
  return indexMembre % 2 === 0 ? ['Jan'] : [];
}

function genererBadgeNumerique(membre) {
  const base = `${membre.id || 'M'}-${(membre.nom || 'MEMBRE').replace(/\s+/g, '').toUpperCase()}`;
  let hash = 0;
  for (let i = 0; i < base.length; i += 1) {
    hash = (hash * 31 + base.charCodeAt(i)) % 999999;
  }
  return `MZK-${String(membre.id || 0).padStart(3, '0')}-${String(hash).padStart(6, '0')}`;
}




function nomMembreDurci(m, idx = 0, overrides = null) {
  if (!m || typeof m !== "object") {
    return "Membre #" + (Number(idx) + 1);
  }
  const idKey = m.id !== undefined && m.id !== null ? String(m.id).trim() : "";
  const ov = (overrides && typeof overrides === "object" && idKey && overrides[idKey] && typeof overrides[idKey] === "object")
    ? overrides[idKey]
    : null;
  const champs = [
    ov && ov.nom,
    ov && ov.name,
    ov && ov.nom_complet,
    m.nom,
    m.name,
    m.nom_complet,
    m.nomComplet,
    m.fullName,
    m.displayName,
    m.pseudo,
    [m.prenom, m.nom_famille || m.nomFamille].map((x) => (typeof x === "string" ? x.trim() : "")).filter(Boolean).join(" "),
    m.email,
    idKey ? ("Membre " + idKey) : ""
  ];
  for (const val of champs) {
    if (typeof val === "string" && val.trim().length > 0) {
      return val.trim();
    }
  }
  return "Membre #" + (Number(idx) + 1);
}



function resoudreNomMembreTransparent(m, idx = 0, overrides = null) {
  if (!m || typeof m !== "object") return "Membre #" + (Number(idx) + 1);
  const idStr = m.id !== undefined && m.id !== null ? String(m.id).trim() : "";
  const ov = (overrides && typeof overrides === "object" && idStr && overrides[idStr] && typeof overrides[idStr] === "object")
    ? overrides[idStr]
    : null;
  const candidat = (ov && (ov.nom || ov.name || ov.nom_complet))
    || m.nom
    || m.name
    || m.nom_complet
    || m.nomComplet
    || m.fullName
    || m.displayName
    || m.pseudo
    || [m.prenom, m.nom_famille || m.nomFamille].filter((x) => typeof x === "string" && x.trim()).join(" ")
    || m.email
    || "";
  const propre = String(candidat || "").trim();
  return propre || ("Membre #" + (Number(idx) + 1));
}


function getNomMembreSafe(m, idx = 0, overrides = null) {
  const n = idx + 1;
  if (typeof m === "string") return m.trim() || ("Membre #" + n);
  if (!m || typeof m !== "object") return "Membre #" + n;
  const obj = m.membre || m.user || m.data || m;
  const id = obj.id ?? m.id ?? "";
  const ov = (overrides && typeof overrides === "object" && id !== "" && overrides[String(id)]) || {};
  const list = [
    ov.nom, ov.name, ov.nom_complet,
    obj.nom, obj.name, obj.nom_complet, obj.nomComplet, obj.fullName, obj.displayName, obj.pseudo,
    m.nom, m.name, m.nom_complet, m.membreNom,
    [obj.prenom || m.prenom, obj.nom_famille || obj.nomFamille || m.nom_famille || m.nomFamille].filter(Boolean).join(" "),
    obj.email || m.email,
    obj.telephone || m.telephone
  ];
  for (const val of list) {
    if (typeof val === "string" && val.trim()) return val.trim();
  }
  return "Membre #" + n;
}



function masquerDeviseRole() {
  try {
    const vals = [
      typeof vue !== "undefined" ? vue : "",
      typeof role !== "undefined" ? role : "",
      typeof roleActif !== "undefined" ? roleActif : "",
      typeof profil !== "undefined" ? profil : "",
      typeof profilActif !== "undefined" ? profilActif : "",
      typeof moduleActif !== "undefined" ? moduleActif : "",
      typeof ongletActif !== "undefined" ? ongletActif : "",
      typeof modeActif !== "undefined" ? modeActif : "",
      typeof ecranActif !== "undefined" ? ecranActif : "",
      typeof pageActuelle !== "undefined" ? pageActuelle : ""
    ].map((x) => String(x || "").toLowerCase());

    if (vals.some((v) => v.includes("tresor") || v.includes("president") || v.includes("secret"))) {
      return true;
    }
    if (typeof window !== "undefined") {
      const loc = (String(window.location.hash || "") + " " + String(window.location.pathname || "")).toLowerCase();
      if (loc.includes("tresor") || loc.includes("president") || loc.includes("secret")) {
        return true;
      }
    }
    if (typeof document !== "undefined" && document.body) {
      const bodyTxt = String(document.body.innerText || "").toLowerCase();
      if (
        bodyTxt.includes("muziki - tresorier") ||
        bodyTxt.includes("muziki - president") ||
        bodyTxt.includes("muziki - secretaire")
      ) {
        return true;
      }
    }
  } catch {}
  return false;
}

export default function App() {
  const [notificationsPresident, setNotificationsPresident] = useState(() => {
    try {
      const raw = localStorage.getItem("muziki_notifications_president");
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed : [];
    } catch (_) {
      return [];
    }
  });
  const [archivesOuvertesSecretaire, setArchivesOuvertesSecretaire] = useState(false);
  const [sousMenuArchiveActif, setSousMenuArchiveActif] = useState("ex-membres");

  const [membreSelectionne, setMembreSelectionne] = useState(null);


  const [etatEssai, setEtatEssai] = useState(() => getEtatEssai());
  const [muzikiAccessState, setMuzikiAccessState] = useState(() => {
    try {
      const raw = localStorage.getItem(ACCESS_STATE_STORAGE_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  });
  const [muzikiSession, setMuzikiSession] = useState(() => {
    try {
      if (localStorage.getItem(LOCAL_ADMIN_SESSION_KEY) === "active") {
        return { authenticated: true, role: "admin", isAdmin: true, mode: "LOCAL_PRIMARY_ADMIN" };
      }
    } catch {}
    return { authenticated: false, role: null, isAdmin: false, mode: "GUEST" };
  });
  const [adminLoginId, setAdminLoginId] = useState("");
  const [adminPassword, setAdminPassword] = useState("");
  const [adminLoginMsg, setAdminLoginMsg] = useState("");
  const [presidentNoticeMail, setPresidentNoticeMail] = useState(null);
  const [showSignupPanel, setShowSignupPanel] = useState(false);

  const sauvegarderMuzikiAccessState = (nextState) => {
    setMuzikiAccessState(nextState);
    try {
      localStorage.setItem(ACCESS_STATE_STORAGE_KEY, JSON.stringify(nextState));
    } catch {}
  };

  const handleAdminOrBureauLogin = (e) => {
    e.preventDefault();
    const res = authenticateMainLogin({
      state: muzikiAccessState,
      loginId: adminLoginId,
      password: adminPassword,
      storage: localStorage,
    });
    if (!res.authenticated) {
      setAdminLoginMsg("Identifiant ou mot de passe incorrect.");
      return;
    }
    setMuzikiSession(res);
    setAdminLoginMsg(
      res.isAdmin
        ? "Session admin active (connexion automatique sur ce poste ou via identifiants admin)."
        : "Session bureau ouverte avec les identifiants transmis par le President."
    );
  };
  const [membresLocaux, setMembresLocaux] = useState(() => {
    try {
      const raw = localStorage.getItem('muziki_membres_locaux');
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  });
  const [membres, setMembres] = useState(() => {
    try {
      const raw = localStorage.getItem('muziki_membres_locaux');
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  });
  const [overridesMembres, setOverridesMembres] = useState(() => chargerOverridesMembres());
  const [dashboard, setDashboard] = useState(null);
  const [docs, setDocs] = useState([]);
  const [depenses, setDepenses] = useState([]);
  const [prets, setPrets] = useState([]);
  const [absences, setAbsences] = useState([]);
  const [logoValide, setLogoValide] = useState(true);

  const [membresRetires, setMembresRetires] = useState(() => chargerArchivesDepuisStorage());
  const [motifRetraitChoisi, setMotifRetraitChoisi] = useState('demission');
  const [detailRetrait, setDetailRetrait] = useState('');
  const [alerteDetteConfirmee, setAlerteDetteConfirmee] = useState(false);

  const [membreAEditer, setMembreAEditer] = useState(null);
  const [formEdit, setFormEdit] = useState({
    nom: '',
    telephone: '',
    email: '',
    adresse: '',
    nom_conjoint: '',
    noms_enfants: '',
    nom_pere: '',
    nom_mere: '',
  });

  const [membreAContacter, setMembreAContacter] = useState(null);
  const [motifMessageContact, setMotifMessageContact] = useState('rappel_cotisation');

  // Simulateur What-If Trésorier
  const [simRecouvrementPct, setSimRecouvrementPct] = useState(80);
  const [simAjustementCaisse, setSimAjustementCaisse] = useState(0);

  // Vote flash en réunion (ODJ & PV)
  const [motionVote, setMotionVote] = useState('Adoption du budget mensuel');
  const [votesPour, setVotesPour] = useState(0);
  const [votesContre, setVotesContre] = useState(0);
  const [votesAbstention, setVotesAbstention] = useState(0);

  const [journalAudit, setJournalAudit] = useState([
    {
      id: 'audit-init',
      heure: 'Systeme',
      categorie: 'TRANSPARENCE',
      detail: 'Journal financier actif : chaque paiement, pret, depense, modification ou retrait est trace.',
    },
  ]);

  const [moisParMembre, setMoisParMembre] = useState({});
  const [encaissementModal, setEncaissementModal] = useState(null);
  const [deviseDefaut, setDeviseDefaut] = useState(() => {
    try {
      return localStorage.getItem('muziki_devise_defaut') || 'EUR';
    } catch {
      return 'EUR';
    }
  });
  const [deviseInscription, setDeviseInscription] = useState('EUR');
  const [historiqueCotisations, setHistoriqueCotisations] = useState(() => { try { return JSON.parse(localStorage.getItem('muziki_historique_cotisations') || '[]'); } catch { return []; } });
  const [notificationsMembres, setNotificationsMembres] = useState(() => { try { return JSON.parse(localStorage.getItem('muziki_notifications_membres') || '[]'); } catch { return []; } });
  const [membreAutoId, setMembreAutoId] = useState('');
  const [modeAuto, setModeAuto] = useState('virement');
  const [optCroiseLeft1, setOptCroiseLeft1] = useState('membre_mois');
  const [optDynamiqueLeft2, setOptDynamiqueLeft2] = useState('tous_mouvements');
  const [optDiagrammeRight1, setOptDiagrammeRight1] = useState('barres_annuelles');
  const [optPowerBIRight2, setOptPowerBIRight2] = useState('modele_cotisations');
  const [rechercheMembreCotis, setRechercheMembreCotis] = useState('');

  const [banqueReliee, setBanqueReliee] = useState(false);
  const [banqueNom, setBanqueNom] = useState('Rawbank / EquityBCDC');
  const [banqueIban, setBanqueIban] = useState('');
  const [notificationsBanque, setNotificationsBanque] = useState([
    {
      id: 'init-1',
      heure: 'Temps reel',
      texte: 'Module bancaire pret : activez la liaison pour recevoir les mouvements en direct.',
    },
  ]);

  const [titreReunion, setTitreReunion] = useState('Reunion mensuelle Muziki');
  const [dateReunion, setDateReunion] = useState(() => new Date().toISOString().slice(0, 10));
  const [noteReunion, setNoteReunion] = useState('');
  const [rapportApercu, setRapportApercu] = useState(false);

  const [historique, setHistorique] = useState([{ vue: 'hub', sousPage: 'dashboard' }]);
  const [indexHist, setIndexHist] = useState(0);

  const courant = historique[indexHist] || { vue: 'hub', sousPage: 'dashboard' };
  const vue = courant.vue;
  const sousPage = courant.sousPage;

  const [recherche, setRecherche] = useState('');
  const [filtreStatut, setFiltreStatut] = useState('tous');
  const [filtreMoisCroise, setFiltreMoisCroise] = useState('tous');

  const [nom, setNom] = useState('');
  const [telephone, setTelephone] = useState('');
  const [email, setEmail] = useState('');
  const [adresse, setAdresse] = useState('');
  const [nomConjoint, setNomConjoint] = useState('');
  const [nomsEnfants, setNomsEnfants] = useState('');
  const [nomPere, setNomPere] = useState('');
  const [nomMere, setNomMere] = useState('');

  const [depMotif, setDepMotif] = useState('');
  const [depMontant, setDepMontant] = useState('');

  const [pretNom, setPretNom] = useState('');
  const [pretMontant, setPretMontant] = useState('');
  const [pretMotif, setPretMotif] = useState('');

  const [docTitre, setDocTitre] = useState('');
  const [docType, setDocType] = useState('ordre_du_jour');
  const [docDate, setDocDate] = useState('');
  const [docContenu, setDocContenu] = useState('');

  const [toast, setToast] = useState({ show: false, message: '' });
  const [actionMotif, setActionMotif] = useState(null);
  const [etatFinancierMembre, setEtatFinancierMembre] = useState(null);
  const [docApercuImpression, setDocApercuImpression] = useState(null);

  const [supportOuvert, setSupportOuvert] = useState(false);
  const [ongletSupport, setOngletSupport] = useState('ia');
  const [chatInput, setChatInput] = useState('');
  const [chatMessages, setChatMessages] = useState([
    {
      auteur: 'ia',
      texte: 'Bonjour ! Je suis l assistant IA de Muziki. Posez-moi une question sur l application.',
    },
  ]);
  const [mailNom, setMailNom] = useState('');
  const [mailObjet, setMailObjet] = useState('Demande assistance Muziki');
  const [mailMessage, setMailMessage] = useState('');
  const [faqOuverte, setFaqOuverte] = useState(0);

  const showToast = (message) => {
    setToast({ show: true, message });
    setTimeout(() => setToast({ show: false, message: '' }), 3200);
  };

  const verifierAccesEcriture = () => {
    const actuel = getEtatEssai();
    setEtatEssai(actuel);
    if (!actuel.abonne && actuel.expire) {
      showToast('Essai gratuit de 30 jours termine : activez l abonnement dans Support pour modifier les donnees.');
      return false;
    }
    return true;
  };

  const tracerAudit = (categorie, detail) => {
    const heure = new Date().toLocaleTimeString('fr-FR', {
      hour: '2-digit',
      minute: '2-digit',
    });
    setJournalAudit((prev) => [
      { id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`, heure, categorie, detail },
      ...prev.slice(0, 19),
    ]);
  };

  const ajouterNotificationBanque = (texte) => {
    const maintenant = new Date().toLocaleTimeString('fr-FR', {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });
    setNotificationsBanque((prev) => [
      { id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`, heure: maintenant, texte },
      ...prev.slice(0, 14),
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
    setRecherche('');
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
    naviguer('hub', 'dashboard');
  };

  const allerArriere = () => {
    if (supportOuvert) {
      setSupportOuvert(false);
      return;
    }
    if (membreAEditer) {
      setMembreAEditer(null);
      return;
    }
    if (membreAContacter) {
      setMembreAContacter(null);
      return;
    }
    if (etatFinancierMembre) {
      setEtatFinancierMembre(null);
      return;
    }
    if (docApercuImpression) {
      setDocApercuImpression(null);
      return;
    }
    if (rapportApercu) {
      setRapportApercu(false);
      return;
    }
    if (actionMotif) {
      setActionMotif(null);
      setAlerteDetteConfirmee(false);
      return;
    }
    if (membreSelectionne) {
      setMembreSelectionne(null);
      return;
    }
    if (indexHist > 0) {
      setIndexHist(indexHist - 1);
    } else if (vue !== 'hub') {
      naviguer('hub', 'dashboard');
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
    const timer = ((fn, ms) => { console.debug('interval skipped'); return 0; })(() => {
      chargerDonnees();
      ajouterNotificationBanque(
        `Synchro ${banqueNom || 'Banque'} : solde et mouvements verifies en temps reel.`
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
      archivesActives.map((a) => (a.nom || '').trim().toLowerCase()).filter(Boolean)
    );

    const appliquerFiltreEtOverrides = (listeBrute) =>
      (listeBrute || [])
        .filter((m) => {
          const statut = (m?.statut || '').trim().toLowerCase();
          if (STATUTS_RETIRES.includes(statut)) return false;
          if (idsRetires.has(String(m?.id))) return false;
          if (nomsRetires.has((m?.nom || '').trim().toLowerCase())) return false;
          return true;
        })
        .map((m) => {
          const ov = overridesActuels[String(m?.id)];
          return ov ? { ...m, ...ov } : m;
        });

    if (!API) {
      let locauxActuels = [];
      try {
        const rawLoc = localStorage.getItem('muziki_membres_locaux');
        locauxActuels = rawLoc ? JSON.parse(rawLoc) : [];
        if (!Array.isArray(locauxActuels)) locauxActuels = [];
      } catch {
        locauxActuels = [];
      }
      const locauxFiltres = appliquerFiltreEtOverrides(locauxActuels);
      setMembres(locauxFiltres);
      return;
    }

    try {
      const [rMembres, rDash, rDocs, rDep, rPrets, rAbs] = await Promise.all([
        axios.get(`${API}/api/membres`),
        axios.get(`${API}/api/dashboard`),
        axios.get(`${API}/api/documents`),
        axios.get(`${API}/api/depenses`),
        axios.get(`${API}/api/prets`),
        axios.get(`${API}/api/absences`),
      ]);

      let locauxActuels = [];
      try {
        const rawLoc = localStorage.getItem('muziki_membres_locaux');
        locauxActuels = rawLoc ? JSON.parse(rawLoc) : [];
        if (!Array.isArray(locauxActuels)) locauxActuels = [];
      } catch {
        locauxActuels = [];
      }
      const distantsFiltres = appliquerFiltreEtOverrides(rMembres.data || []);
      const locauxFiltres = appliquerFiltreEtOverrides(locauxActuels);
      const clesExistantes = new Set(
                        distantsFiltres.map((m, idx) => String(m.id || '').trim() + '::' + String(m.nom || '').trim().toLowerCase())
      );
      const locauxAajouter = locauxFiltres.filter((m) => {
        const cle = String(m?.id || '').trim() + '::' + String(m?.nom || '').trim().toLowerCase();
        const nomDejaPresent = distantsFiltres.some(
          (d) => (d.nom || '').trim().toLowerCase() === (m?.nom || '').trim().toLowerCase()
        );
        return !clesExistantes.has(cle) && !nomDejaPresent;
      });
      const membresActifs = [...distantsFiltres, ...locauxAajouter];

      const estInstallConfiguree = Boolean(localStorage.getItem('muziki_install_validee'));
      if (!estInstallConfiguree && locauxActuels.length === 0) {
        setMembres([]);
        setDashboard({ solde: 0, membres: [], pretsEnCours: 0, tauxRecouvrement: 0 });
        setDocs([]);
        setDepenses([]);
        setPrets([]);
        setAbsences([]);
      } else {
        setMembres(membresActifs);
        setDashboard(rDash.data || null);
        setDocs(rDocs.data || []);
        setDepenses(rDep.data || []);
        setPrets(rPrets.data || []);
        setAbsences(rAbs.data || []);
      }

      setMoisParMembre((prev) => {
        const next = { ...prev };
        membresActifs.forEach((m, idx) => {
          if (!next[membreSelectionne?.id]) {
            next[membreSelectionne?.id] = getMoisCotisesPourMembre(m, idx);
          }
        });
        return next;
      });
    } catch (e) {
      console.error(e);
      setMembres((prev) => appliquerFiltreEtOverrides(prev));
    }
  };

  const ouvrirModaleEditionMembre = (membre, e) => {
    if (e && e.stopPropagation) e.stopPropagation();
    setMembreAEditer(membre);
    setFormEdit({
      nom: membre.nom || '',
      telephone: membre.telephone || '',
      email: membre.email || '',
      adresse: membre.adresse || '',
      nom_conjoint: membre.nom_conjoint || '',
      noms_enfants: membre.noms_enfants || '',
      nom_pere: membre.nom_pere || '',
      nom_mere: membre.nom_mere || '',
    });
  };

  const sauvegarderEditionMembre = async (e) => {
    e.preventDefault();
    if (!membreAEditer) return;
    if (!verifierAccesEcriture()) return;

    const payload = {
      nom: formEdit.nom.trim() || membreAEditer.nom,
      telephone: formEdit.telephone.trim(),
      email: formEdit.email.trim(),
      adresse: formEdit.adresse.trim(),
      nom_conjoint: formEdit.nom_conjoint.trim(),
      noms_enfants: formEdit.noms_enfants.trim(),
      nom_pere: formEdit.nom_pere.trim(),
      nom_mere: formEdit.nom_mere.trim(),
    };

    try {
      await axios.put(`${API}/api/membres/${membreAEditer.id}`, payload);
    } catch (err) {
      if (!err || !err.response) {
        showToast('API hors ligne : modification enregistree localement');
      } else if (err.response.status !== 404 && err.response.status !== 405) {
        notifierErreurApi(err, 'Erreur modification membre', showToast);
        return;
      }
    }

    const nextOverrides = {
      ...overridesMembres,
      [String(membreAEditer.id)]: payload,
    };
    setOverridesMembres(nextOverrides);
    sauvegarderOverridesMembres(nextOverrides);

    setMembres((prev) =>
      prev.map((m) => (String(m.id) === String(membreAEditer.id) ? { ...m, ...payload } : m))
    );
    if (membreSelectionne && String(membreSelectionne.id) === String(membreAEditer.id)) {
      setMembreSelectionne({ ...membreSelectionne, ...payload });
    }

    tracerAudit('MODIFICATION MEMBRE', `Profil mis a jour : ${payload.nom}`);
    showToast(`Profil de ${payload.nom} mis a jour`);
    setMembreAEditer(null);
  };

  const ouvrirModaleContactMembre = (membre, e) => {
    if (e && e.stopPropagation) e.stopPropagation();
    setMotifMessageContact('rappel_cotisation');
    setMembreAContacter(membre);
  };

  const construireMessageContact = (membre) => {
    const m = membre || membreAContacter || {};
    const detteM = typeof getTotalPretsDuMembre === "function" ? getTotalPretsDuMembre(m.nom) : 0;
    const cotisMt = typeof COTISATION_MENSUELLE !== "undefined" ? COTISATION_MENSUELLE : 2000;
    const dev = String(typeof deviseDefaut !== "undefined" ? deviseDefaut : "EUR").replace(/\$\s*EUR/gi, "EUR") || "EUR";
    const corpsMsg = detteM > 0
      ? `Nous faisons le point sur votre situation financière au sein de l'association : votre suivi prêt/dette affiche actuellement ${Number(detteM).toLocaleString()} ${dev}. Nous restons à votre disposition pour convenir des modalités de règlement.`
      : `Nous vous adressons un rappel amical concernant la cotisation mensuelle (${Number(cotisMt).toLocaleString()} ${dev}). Nous vous remercions par avance pour votre régularité.`;
    const courrier = genererCourrierNotification({
      membre: m,
      expediteurRole: typeof vue !== "undefined" ? vue : "Trésorier",
      objet: detteM > 0 ? "Point de situation prêt / dette" : "Rappel de cotisation mensuelle",
      corps: corpsMsg,
    });
    return courrier.texte;
  };;

  const nettoyerTelephonePourLien = (tel) => (tel || '').replace(/[^\d+]/g, '');

  const getPretsDuMembre = (nomMembre) =>
    prets.filter(
      (p) => (p.nom_membre || '').trim().toLowerCase() === (nomMembre || '').trim().toLowerCase()
    );

  const getTotalPretsDuMembre = (nomMembre) =>
    getPretsDuMembre(nomMembre).reduce((somme, p) => somme + (Number(p.montant) || 0), 0);

  const getMoisMembre = (membre, index = 0) => {
    if (moisParMembre[membre.id]) return moisParMembre[membre.id];
    return getMoisCotisesPourMembre(membre, index);
  };

  const basculerMoisMembre = (membre, moisCode, index = 0) => {
    if (!verifierAccesEcriture()) return;
    const actuels = getMoisMembre(membre, index);
    const existe = actuels.includes(moisCode);
    const misAJour = existe ? actuels.filter((x) => x !== moisCode) : [...actuels, moisCode];
    setMoisParMembre((prev) => ({ ...prev, [membre.id]: misAJour }));
    tracerAudit(
      'COTISATION',
      `${membre.nom} : mois ${moisCode} ${existe ? 'retire' : 'valide'} (${misAJour.length} mois)`
    );
    showToast(
      `${membre.nom} : ${moisCode} ${existe ? 'retire' : 'ajoute'} (${misAJour.length} mois)`
    );
    if (banqueReliee) {
      ajouterNotificationBanque(
        `Cotisation ${moisCode} ${existe ? 'annulee' : 'validee'} pour ${membre.nom}.`
      );
    }
  };


  const envoyerNotificationsPaiement = (nomMembre, montantNum, anneeNum, modePaiement) => {
    const labelMode = String(modePaiement || 'especes').toUpperCase();
    const mtTexte = Number(montantNum || COTISATION_MENSUELLE).toLocaleString() + ' ' + deviseDefaut;
    const msgTresorier = 'Tresorier : paiement ' + labelMode + ' de ' + mtTexte + ' (' + anneeNum + ') recu pour ' + nomMembre + '.';
    const msgMembre = 'Bonjour ' + nomMembre + ', votre cotisation de ' + mtTexte + ' (' + anneeNum + ') via ' + labelMode + ' est confirmee par la tresorerie Muziki.';
    if (typeof ajouterNotificationBanque === 'function') {
      ajouterNotificationBanque(msgTresorier);
    }
    setNotificationsMembres((prev) => {
      const maj = [{ id: Date.now() + Math.random(), membreNom: nomMembre, mode: labelMode, montant: montantNum, annee: anneeNum, message: msgMembre, date: new Date().toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' }) }, ...prev].slice(0, 40);
      try { localStorage.setItem('muziki_notifications_membres', JSON.stringify(maj)); } catch {}
      return maj;
    });
    showToast('Notif Tresorier & Membre (' + nomMembre + ' - ' + labelMode + ')');
  };

  const declencherPaiementAutomatique = async (membreId, nomMembre, modePaiement, montantSaisi, anneeSaisie) => {
    const montantNum = Number(montantSaisi) > 0 ? Number(montantSaisi) : Number(COTISATION_MENSUELLE);
    const anneeNum = Number(anneeSaisie) || new Date().getFullYear();
    const nouvelleLigne = { id: Date.now(), membreId, membreNom: nomMembre, montant: montantNum, annee: anneeNum, mode: modePaiement, automatique: true, date: new Date().toISOString() };
    setHistoriqueCotisations((prev) => {
      const maj = [...prev, nouvelleLigne];
      try { localStorage.setItem('muziki_historique_cotisations', JSON.stringify(maj)); } catch {}
      return maj;
    });
    await validerPaiement(membreId, nomMembre, modePaiement);
    envoyerNotificationsPaiement(nomMembre, montantNum, anneeNum, modePaiement);
  };
  const changerDeviseAccueil = (nouvelleDevise) => {
    const dev = String(nouvelleDevise || 'EUR').toUpperCase();
    setDeviseDefaut(dev);
    if (typeof setDeviseInscription === 'function') {
      setDeviseInscription(dev);
    }
    try {
      localStorage.setItem('muziki_devise_defaut', dev);
    } catch {}
    if (typeof showToast === 'function') {
      showToast('Devise active : ' + dev);
    }
  };

  const validerPaiement = async (id, nomMembre, modePaiement) => {
    if (!verifierAccesEcriture()) return;
    try {
      await axios.post(`${API}/api/payer/${id}?mode=${encodeURIComponent(modePaiement)}`);
      const moisCourant = MOIS_LISTE[new Date().getMonth()];
      setMoisParMembre((prev) => {
        const actuels = prev[id] || [];
        return {
          ...prev,
          [id]: actuels.includes(moisCourant) ? actuels : [...actuels, moisCourant],
        };
      });
      tracerAudit('PAIEMENT', `${nomMembre} : cotisation validée (${modePaiement})`);
      showToast(`Paiement (${modePaiement}) valide pour ${nomMembre}`);
      if (banqueReliee) {
        ajouterNotificationBanque(
          `Mouvement +${COTISATION_MENSUELLE.toLocaleString()} ${deviseDefaut} (${modePaiement}) : ${nomMembre}`
        );
      }
      chargerDonnees();
    } catch (e) {
      notifierErreurApi(e, 'Erreur lors de la validation du paiement', showToast);
    }
  };

  const ouvrirModaleRetrait = (membre, e) => {
    if (e && e.stopPropagation) e.stopPropagation();
    setMotifRetraitChoisi('demission');
    setDetailRetrait('');
    setAlerteDetteConfirmee(false);
    setActionMotif(membre);
  };

  const confirmerRetraitMembre = async (e) => {
    if (e && e.preventDefault) e.preventDefault();
    if (!actionMotif) return;
    if (!verifierAccesEcriture()) return;

    const pretsMembre = getPretsDuMembre(actionMotif.nom);
    const totalDetteMembre = getTotalPretsDuMembre(actionMotif.nom);

    if (totalDetteMembre > 0 && !alerteDetteConfirmee) {
      showToast(
        `Alerte : ${actionMotif.nom} a ${totalDetteMembre.toLocaleString()} ${deviseDefaut} de pret/dette. Confirmez la case d alerte.`
      );
      return;
    }

    const motifObj = MOTIFS_RETRAIT.find((m) => m.value === motifRetraitChoisi) || MOTIFS_RETRAIT[0];
    const mentionDette =
      totalDetteMembre > 0
        ? ` [ALERTE DETTE: ${totalDetteMembre.toLocaleString()} ${deviseDefaut} sur ${pretsMembre.length} pret(s)]`
        : '';
    const justificationTexte = detailRetrait.trim()
      ? `${motifObj.label} — ${detailRetrait.trim()}${mentionDette}`
      : `${motifObj.label}${mentionDette}`;

    try {
      await axios.patch(`${API}/api/membres/${actionMotif.id}/statut`, {
        statut: motifRetraitChoisi,
        motif: justificationTexte,
      });
    } catch (err) {
      if (!err || !err.response) {
        showToast('API hors ligne : retrait archive localement pour 2 ans');
      } else if (err.response.status !== 404 && err.response.status !== 405) {
        notifierErreurApi(err, 'Erreur lors du retrait du membre', showToast);
        return;
      }
    }

    const maintenant = Date.now();
    const nouvelArchive = {
      id: actionMotif.id,
      nom: actionMotif.nom,
      telephone: actionMotif.telephone || '',
      email: actionMotif.email || '',
      adresse: actionMotif.adresse || '',
      motif: motifObj.label,
      statut: motifRetraitChoisi,
      detail: detailRetrait.trim(),
      detteMontant: totalDetteMembre,
      date: new Date(maintenant).toLocaleDateString('fr-FR'),
      archiveAt: maintenant,
      expireAt: maintenant + DUREE_ARCHIVE_MS,
    };

    const archivesMisesAJour = nettoyerArchivesExpirees([
      nouvelArchive,
      ...membresRetires.filter((r) => String(r.id) !== String(actionMotif.id)),
    ]);

    setMembresRetires(archivesMisesAJour);
    sauvegarderArchivesDansStorage(archivesMisesAJour);

    setMembres((prev) =>
      prev.filter(
        (m) =>
          String(m?.id) !== String(actionMotif.id) &&
          (m?.nom || '').trim().toLowerCase() !== (actionMotif.nom || '').trim().toLowerCase()
      )
    );

    tracerAudit('RETRAIT MEMBRE', `${actionMotif.nom} retiré et archivé 2 ans (${justificationTexte})`);
    showToast(`${actionMotif.nom} retiré et archivé 2 ans (${motifObj.label})`);
    setActionMotif(null);
    setMembreSelectionne(null);
    setDetailRetrait('');
    setAlerteDetteConfirmee(false);
    chargerDonnees();
  };

  const ajouterDepense = async (e) => {
    e.preventDefault();
    if (!verifierAccesEcriture()) return;
    try {
      const mt = parseFloat(depMontant);
      await axios.post(`${API}/api/depenses`, {
        motif: depMotif,
        montant: mt,
      });
      tracerAudit('DEPENSE', `-${Number(mt).toLocaleString()} ${deviseDefaut} pour "${depMotif}"`);
      showToast('Depense enregistree');
      if (banqueReliee) {
        ajouterNotificationBanque(
          `Debit / Depense -${Number(mt).toLocaleString()} ${deviseDefaut} (${depMotif})`
        );
      }
      setDepMotif('');
      setDepMontant('');
      chargerDonnees();
    } catch (err) {
      notifierErreurApi(err, 'Erreur ajout depense', showToast);
    }
  };

  const ajouterPret = async (e) => {
    e.preventDefault();
    if (!verifierAccesEcriture()) return;
    try {
      const mt = parseFloat(pretMontant);
      await axios.post(`${API}/api/prets`, {
        nom_membre: pretNom,
        montant: mt,
        motif: pretMotif,
      });
      tracerAudit('PRET / DETTE', `${pretNom} : ${Number(mt).toLocaleString()} ${deviseDefaut} (${pretMotif})`);
      showToast('Pret / dette enregistre');
      if (banqueReliee) {
        ajouterNotificationBanque(
          `Pret / dette enregistre : ${pretNom} (${Number(mt).toLocaleString()} ${deviseDefaut})`
        );
      }
      setPretNom('');
      setPretMontant('');
      setPretMotif('');
      chargerDonnees();
    } catch (err) {
      notifierErreurApi(err, 'Erreur ajout pret', showToast);
    }
  };

  const ajouterDoc = async (e) => {
    e.preventDefault();
    if (!verifierAccesEcriture()) return;
    try {
      await axios.post(`${API}/api/documents`, {
        titre: docTitre,
        type_doc: docType,
        date_evenement: docDate,
        contenu: docContenu,
      });
      showToast('Document publie');
      setDocTitre('');
      setDocDate('');
      setDocContenu('');
      chargerDonnees();
    } catch (err) {
      notifierErreurApi(err, 'Erreur publication', showToast);
    }
  };

  const ajouterMembre = async (e) => {
    e.preventDefault();
    if (!verifierAccesEcriture()) return;
    try {
      if (API) {
        await axios.post(`${API}/api/membres`, {
        nom,
        telephone,
        email,
        adresse,
        nom_conjoint: nomConjoint,
        noms_enfants: nomsEnfants,
        nom_pere: nomPere,
        nom_mere: nomMere,
        devise: deviseInscription,
        });
      }
      const nouveauMembreObjet = {
        id: 'local-' + Date.now(),
        nom: nom.trim(), prenom: (prenom || '').trim(), freresSoeurs, prenomPere: (prenomPere || '').trim(), prenomMere: (prenomMere || '').trim(),
        telephone: telephone.trim(),
        email: email.trim(),
        adresse: adresse.trim(),
        nom_conjoint: nomConjoint.trim(),
        noms_enfants: nomsEnfants.trim(),
        nom_pere: nomPere.trim(),
        nom_mere: nomMere.trim(),
        devise: deviseInscription,
        statut: 'retard',
      };
      setMembresLocaux((prev) => {
        const maj = [...prev, nouveauMembreObjet];
        try {
          localStorage.setItem('muziki_membres_locaux', JSON.stringify(maj));
        } catch {}
        return maj;
      });
      setMembres((prev) => {
        const existe = prev.some(
          (m) => (m.nom || '').trim().toLowerCase() === nouveauMembreObjet.nom.toLowerCase()
        );
        return existe ? prev : [...prev, nouveauMembreObjet];
      });
      tracerAudit('MEMBRE', `Nouveau membre ajouté : ${nom}`);
      showToast('Membre ajoute');
      setNom('');
      setTelephone('');
      setEmail('');
      setAdresse('');
      setNomConjoint('');
      setNomsEnfants('');
      setNomPere('');
      setNomMere('');
      setDeviseInscription('EUR');
      chargerDonnees();
    } catch (err) {
      notifierErreurApi(err, 'Erreur ajout membre', showToast);
    }
  };

  const exporterSnapshotJson = () => {
    const payload = {
      exporteLe: new Date().toISOString(),
      apiCible: API,
      membres,
      archivesExMembres: membresRetires,
      overridesMembres,
      depenses,
      prets,
      documents: docs,
      voteReunion: {
        motion: motionVote,
        pour: votesPour,
        contre: votesContre,
        abstention: votesAbstention,
      },
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const lien = document.createElement('a');
    lien.href = url;
    lien.setAttribute('download', `muziki-snapshot-${new Date().toISOString().slice(0, 10)}.json`);
    document.body.appendChild(lien);
    lien.click();
    document.body.removeChild(lien);
    URL.revokeObjectURL(url);
    tracerAudit('SAUVEGARDE JSON', 'Snapshot JSON complet exporté');
    showToast('Sauvegarde JSON telechargee');
  };

  const toggleLiaisonBancaire = () => {
    const prochainEtat = !banqueReliee;
    setBanqueReliee(prochainEtat);
    if (prochainEtat) {
      const libelle = banqueNom.trim() || 'Compte bancaire';
      ajouterNotificationBanque(
        `Liaison activee avec ${libelle}${banqueIban ? ` (${banqueIban})` : ''} : suivi en temps reel actif.`
      );
      tracerAudit('BANQUE', `Liaison temps reel activée (${libelle})`);
      showToast('Liaison bancaire activee (temps reel)');
    } else {
      ajouterNotificationBanque('Liaison bancaire mise en pause.');
      tracerAudit('BANQUE', 'Liaison temps reel mise en pause');
      showToast('Liaison bancaire desactivee');
    }
  };

  const envoyerChatIA = (e) => {
    e.preventDefault();
    const q = chatInput.trim();
    if (!q) return;
    const reponse = genererReponseIA(q);
    setChatMessages((prev) => [
      ...prev,
      { auteur: 'user', texte: q },
      { auteur: 'ia', texte: reponse },
    ]);
    setChatInput('');
  };

  const envoyerMailSupport = (e) => {
    e.preventDefault();
    const sujet = encodeURIComponent(mailObjet || 'Support Muziki');
    const corps = encodeURIComponent(
      `Expediteur : ${mailNom || 'Utilisateur Muziki'}\n\n${mailMessage}`
    );
    window.location.href = `mailto:${SUPPORT_EMAIL}?subject=${sujet}&body=${corps}`;
    showToast(`Messagerie ouverte vers ${SUPPORT_EMAIL}`);
  };

  const copierEmailSupport = () => {
    if (navigator.clipboard) {
      navigator.clipboard.writeText(SUPPORT_EMAIL);
      showToast(`Adresse copiee : ${SUPPORT_EMAIL}`);
    }
  };

  const getTotalCotiseMembre = (membre, index = 0) => {
    const nbMois = getMoisMembre(membre, index).length;
    if (nbMois > 0) return nbMois * COTISATION_MENSUELLE;
    return membre.statut === 'paye' ? COTISATION_MENSUELLE : 0;
  };

  const imprimerEtatFinancierPdf = (membre, index = 0) => {
    setEtatFinancierMembre({
      ...membre,
      _totalCotise: getTotalCotiseMembre(membre, index),
      _mois: getMoisMembre(membre, index),
    });
    setTimeout(() => {
      window.print();
    }, 150);
  };

  const envoyerEtatFinancierMail = (membre, index = 0) => {
    const pretsMembre = getPretsDuMembre(membre.nom);
    const totalDetteMembre = getTotalPretsDuMembre(membre.nom);
    const totalCotise = getTotalCotiseMembre(membre, index);
    const moisListe = getMoisMembre(membre, index);
    const sujet = encodeURIComponent(`Muziki - Etat financier de ${membre.nom}`);
    const corps = encodeURIComponent(
      [
        `Bonjour ${(membre.nom) || "membre"},`,
        '',
        `Voici votre etat financier transparent au sein de Muziki :`,
        `- Statut cotisation : ${(membre.statut || 'retard').toUpperCase()}`,
        `- Mois cotises (${moisListe.length}) : ${moisListe.length > 0 ? moisListe.join(', ') : 'Aucun'}`,
        `- Cotisations totales versees : ${totalCotise.toLocaleString()} ${deviseDefaut}`,
        `- Prets / dettes en cours (${pretsMembre.length}) : ${totalDetteMembre.toLocaleString()} ${deviseDefaut}`,
        '',
        `Cordialement,`,
        `La Tresorerie - Muziki`,
      ].join('\n')
    );

    if (membre.email) {
      window.location.href = `mailto:${membre.email}?subject=${sujet}&body=${corps}`;
      showToast(`Mail prepare pour ${membre.email}`);
    } else {
      window.location.href = `mailto:?subject=${sujet}&body=${corps}`;
      showToast(`Aucun email enregistre pour ${membre.nom} : brouillon ouvert`);
    }
  };

  const exporterCsvTransparence = () => {
    const entetes = ['Membre', 'Statut', 'Nb Mois Cotises', 'Mois Cotises', 'Total Cotise (${deviseDefaut})', 'Prets En Cours (${deviseDefaut})'];
    const lignes = membres.map((m, idx) => {
      const mois = getMoisMembre(m, idx);
      const totCot = getTotalCotiseMembre(m, idx);
      const totPret = getTotalPretsDuMembre(membreSelectionne?.nom);
      return [
        `"${(membreSelectionne?.nom || '').replace(/"/g, '""')}"`,
        `"${membreSelectionne?.statut === 'paye' ? 'A JOUR' : 'NON A JOUR'}"`,
        mois.length,
        `"${mois.join(' ')}"`,
        totCot,
        totPret,
      ].join(';');
    });
    const csvContent = '\uFEFF' + [entetes.join(';'), ...lignes].join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const lien = document.createElement('a');
    lien.href = url;
    lien.setAttribute('download', `muziki-transparence-financiere-${new Date().toISOString().slice(0, 10)}.csv`);
    document.body.appendChild(lien);
    lien.click();
    document.body.removeChild(lien);
    URL.revokeObjectURL(url);
    tracerAudit('EXPORT CSV', 'Export CSV de transparence financière téléchargé');
    showToast('Export CSV telecharge');
  };

  const imprimerDocument = (doc) => {
    setDocApercuImpression(doc);
    setTimeout(() => {
      window.print();
    }, 150);
  };

  const membresAJour = membres.filter((m) => m.statut === 'paye');
  const membresNonAJour = membres.filter((m) => m.statut !== 'paye');
  const absencesRepetees = calculerAbsencesRepetees(absences);
  const totalPretsEnCours = prets.reduce((acc, p) => acc + (Number(p.montant) || 0), 0);
  const totalDepensesEnCours = depenses.reduce((acc, d) => acc + (Number(d.montant) || 0), 0);
  const totalCotisationsGlobales = membres.reduce(
    (acc, m, idx) => acc + getTotalCotiseMembre(m, idx),
    0
  );
  const soldeCompte = dashboard ? (Number(dashboard.tresorerie ?? dashboard.solde) || 0) : 0;
  const resteNetEstime = Math.max(0, soldeCompte - totalPretsEnCours);
  const tauxRecouvrementPct =
    membres.length > 0 ? Math.round((membresAJour.length / membres.length) * 100) : 0;

  const fluxMensuelAttendu = membres.length * COTISATION_MENSUELLE;
  const projection30j = Math.round(
    (Number(soldeCompte) || 0) +
      (Number(fluxMensuelAttendu) || 0) * ((Number(tauxRecouvrementPct) || 0) / 100) -
      (Number(totalPretsEnCours) || 0) * 0.25
  ) || 0;
  const projectionSimulee30j = Math.round(
    (Number(soldeCompte) || 0) +
      (Number(fluxMensuelAttendu) || 0) * ((Number(simRecouvrementPct) || 0) / 100) +
      (Number(simAjustementCaisse) || 0) -
      (Number(totalPretsEnCours) || 0) * 0.25
  ) || 0;
  const scoreSanteFinanciere = Math.min(
    100,
    Math.max(15, Math.round(tauxRecouvrementPct * 0.75 + (soldeCompte >= totalPretsEnCours ? 25 : 5)))
  );

  const totalVotes = votesPour + votesContre + votesAbstention;
  const pctPour = totalVotes > 0 ? Math.round((votesPour / totalVotes) * 100) : 0;
  const pctContre = totalVotes > 0 ? Math.round((votesContre / totalVotes) * 100) : 0;
  const pctAbstention = totalVotes > 0 ? Math.max(0, 100 - pctPour - pctContre) : 0;

  const ordresDuJour = docs.filter((d) => d.type_doc === 'ordre_du_jour');
  const comptesRendus = docs.filter((d) => d.type_doc === 'compte_rendu');

  const membresFiltresTresorerie = membres.filter((m) => {
    const matchNom = (membreSelectionne?.nom || '').toLowerCase().includes(recherche.toLowerCase());
    if (!matchNom) return false;
    if (filtreStatut === 'paye') return membreSelectionne?.statut === 'paye';
    if (filtreStatut === 'retard') return membreSelectionne?.statut !== 'paye';
    return true;
  });

  const construireTexteRapportFinancier = () => {
    const lignesMembres = membres.map((m, idx) => {
      const mois = getMoisMembre(m, idx);
      const tot = getTotalCotiseMembre(m, idx);
      return `• ${getNomMembreSafe(m, idx, typeof overridesMembres !== 'undefined' ? overridesMembres : null)} : ${tot.toLocaleString()} ${deviseDefaut} (${mois.length} mois : ${mois.length > 0 ? mois.join(', ') : 'aucun'})`;
    });

    return [
      `*RAPPORT FINANCIER - ${titreReunion.toUpperCase()}*`,
      `Date reunion : ${dateReunion || 'Non precisee'}`,
      `Banque reliee : ${banqueReliee ? `OUI (${banqueNom || 'Compte actif'})` : 'Non'}`,
      '',
      `*SYNTHESE TRESORERIE*`,
      `- Solde du compte : ${soldeCompte.toLocaleString()} ${deviseDefaut}`,
      `- Projection 30j (Radar IA) : ${projection30j.toLocaleString()} ${deviseDefaut} (Indice ${scoreSanteFinanciere}/100)`,
      `- Taux de recouvrement : ${tauxRecouvrementPct}% (${membresAJour.length}/${membres.length})`,
      `- Total cotisations membres : ${totalCotisationsGlobales.toLocaleString()} ${deviseDefaut}`,
      `- Prets / dettes en cours (${prets.length}) : ${totalPretsEnCours.toLocaleString()} ${deviseDefaut}`,
      `- Reste net hors prets : ${resteNetEstime.toLocaleString()} ${deviseDefaut}`,
      `- Depenses enregistrees (${depenses.length}) : ${totalDepensesEnCours.toLocaleString()} ${deviseDefaut}`,
      '',
      `*DETAIL COTISATIONS PAR MEMBRE*`,
      ...(lignesMembres.length > 0 ? lignesMembres : ['Aucun membre enregistre']),
      ...(noteReunion.trim() ? ['', `*NOTES*`, noteReunion.trim()] : []),
    ].join('\n');
  };

  const imprimerRapportReunion = () => {
    setRapportApercu(true);
    setTimeout(() => {
      window.print();
    }, 150);
  };

  const envoyerRapportWhatsApp = () => {
    const texte = construireTexteRapportFinancier();
    const url = `https://wa.me/?text=${encodeURIComponent(texte)}`;
    window.open(url, '_blank', 'noopener,noreferrer');
    showToast('Rapport financier prepare pour WhatsApp');
  };

  const libelleVueHeader =
    vue === 'president'
      ? 'President'
      : vue === 'tresorier'
      ? 'Tresorier'
      : vue === 'secretaire'
      ? 'Secretaire'
      : '';

  const colors = {
    president: { primary: '#F59E0B', bg: '#FFFBEB', text: '#B45309' },
    tresorier: { primary: '#10B981', bg: '#ECFDF5', text: '#047857' },
    secretaire: { primary: '#6366F1', bg: '#EEF2FF', text: '#4338CA' },
  };

  const containerStyle = {
    fontFamily: 'system-ui, -apple-system, sans-serif',
    backgroundColor: '#f8fafc',
    minHeight: '100vh',
    paddingBottom: '70px',
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
  };
  const headerStyle = {
    backgroundColor: '#ffffff',
    borderBottom: '1px solid #e2e8f0',
    padding: '10px 16px',
    position: 'sticky',
    top: 0,
    zIndex: 10,
    width: '100%',
  };
  const mainStyle = {
    padding: '16px',
    maxWidth: '460px',
    width: '100%',
    boxSizing: 'border-box',
  };
  const cardStyle = {
    backgroundColor: 'white',
    borderRadius: '16px',
    border: '1px solid #e2e8f0',
    padding: '16px',
    marginBottom: '14px',
    boxShadow: '0 2px 4px rgba(0,0,0,0.02)',
  };
  const inputStyle = {
    width: '100%',
    padding: '10px 12px',
    borderRadius: '8px',
    border: '1px solid #cbd5e1',
    marginBottom: '10px',
    boxSizing: 'border-box',
    fontSize: '14px',
    outline: 'none',
    backgroundColor: '#ffffff',
  };
  const btnPrimary = (color) => ({
    width: '100%',
    backgroundColor: color,
    color: 'white',
    border: 'none',
    padding: '11px',
    borderRadius: '10px',
    fontSize: '13px',
    fontWeight: '700',
    cursor: 'pointer',
    marginBottom: '8px',
  });

  const peutAllerArriere =
    indexHist > 0 ||
    vue !== 'hub' ||
    Boolean(membreSelectionne) ||
    Boolean(actionMotif) ||
    Boolean(membreAEditer) ||
    Boolean(membreAContacter) ||
    Boolean(etatFinancierMembre) ||
    Boolean(docApercuImpression) ||
    Boolean(rapportApercu) ||
    supportOuvert;
  const peutAllerAvant = indexHist < historique.length - 1;

  const texteNonAJour =
    membresNonAJour.length > 0
      ? `Membres non a jour (${membresNonAJour.length}) : ${membresNonAJour.map((m, idx) => {
                      const nomM = resoudreNomMembreTransparent(m, idx, overridesMembres);
                      const anneeCourante = String(new Date().getFullYear());
                      const montantDefaut = String(typeof COTISATION_MENSUELLE !== 'undefined' ? COTISATION_MENSUELLE : 20);
                      return (
                        <div
                          key={m?.id ?? idx}
                          style={{
                            display: 'flex',
                            flexWrap: 'wrap',
                            justifyContent: 'space-between',
                            alignItems: 'center',
                            gap: '6px',
                            padding: '7px 10px',
                            borderRadius: '8px',
                            backgroundColor: '#fff7ed',
                            border: '1px solid #fed7aa',
                            marginBottom: '6px',
                            fontSize: '12px',
                          }}
                        >
      <CoucheInstallationMuziki />
                          <span style={{ fontWeight: '700', color: '#9a3412' }}>{nomM}</span>
                          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '5px' }}>
                            <button
                              type="button"
                              onClick={() => {
                                if (typeof ouvrirModaleEditionMembre === 'function') {
                                  ouvrirModaleEditionMembre({ ...m, nom: nomM });
                                }
                                if (typeof setJournalAudit === 'function') {
                                  setJournalAudit((prev) => [{
                                    id: 'mod-cot-' + Date.now(),
                                    heure: new Date().toLocaleTimeString(),
                                    categorie: 'CORRECTION_PROFIL',
                                    detail: 'Correction profil/cotisation pour ' + nomM,
                                  }, ...(prev || [])]);
                                }
                              }}
                              style={{
                                padding: '4px 8px',
                                borderRadius: '6px',
                                border: '1px solid #94a3b8',
                                backgroundColor: '#f8fafc',
                                color: '#0f172a',
                                fontSize: '11px',
                                fontWeight: '700',
                                cursor: 'pointer',
                              }}
                            >
                              Modifier profil
                            </button>
                            <button
                              type="button"
                              onClick={(e) => ouvrirModaleContactMembre(m, e)}
                              style={{
                                padding: '4px 8px',
                                borderRadius: '6px',
                                border: '1px solid #cbd5e1',
                                backgroundColor: '#ffffff',
                                color: '#1e293b',
                                fontSize: '11px',
                                fontWeight: '700',
                                cursor: 'pointer',
                              }}
                            >
                              Contacter
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                setEncaissementModal({
                                  membreId: m?.id ?? null,
                                  membreNom: nomM,
                                  montant: montantDefaut,
                                  annee: anneeCourante,
                                  mode: 'especes',
                                })
                              }
                              style={{
                                padding: '4px 9px',
                                borderRadius: '6px',
                                border: 'none',
                                backgroundColor: '#10b981',
                                color: '#ffffff',
                                fontSize: '11px',
                                fontWeight: '700',
                                cursor: 'pointer',
                              }}
                            >
                              Encaisser
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                const mt = Number(montantDefaut) || 20;
                                const refVir = 'VIR-' + Date.now().toString().slice(-6);
                                const dateJour = new Date().toISOString().slice(0, 10);
                                const mvt = {
                                  id: 'vir-' + Date.now(),
                                  membreId: m?.id ?? null,
                                  membreNom: nomM,
                                  montant: mt,
                                  devise: deviseDefaut || 'EUR',
                                  mode: 'virement',
                                  annee: anneeCourante,
                                  date: dateJour,
                                  reference: refVir,
                                  confirmationMembre: 'Confirme automatiquement au membre',
                                };
                                if (typeof setHistoriqueCotisations === 'function') {
                                  setHistoriqueCotisations((prev) => {
                                    const next = [mvt, ...(prev || [])];
                                    try { localStorage.setItem('muziki_historique_cotisations', JSON.stringify(next)); } catch {}
                                    return next;
                                  });
                                }
                                if (typeof setNotificationsMembres === 'function') {
                                  setNotificationsMembres((prev) => {
                                    const next = [{
                                      id: 'conf-vir-' + Date.now(),
                                      membreNom: nomM,
                                      message: 'Confirmation automatique : votre virement de ' + mt + ' ' + (deviseDefaut || 'EUR') + ' (ref ' + refVir + ') est bien encaisse.',
                                      date: new Date().toLocaleString(),
                                    }, ...(prev || [])];
                                    try { localStorage.setItem('muziki_notifications_membres', JSON.stringify(next)); } catch {}
                                    return next;
                                  });
                                }
                                if (typeof ajouterNotificationBanque === 'function') {
                                  ajouterNotificationBanque('Tresorier : virement de ' + mt + ' ' + (deviseDefaut || 'EUR') + ' encaisse pour ' + nomM + ' (' + refVir + ').');
                                }
                                if (typeof setJournalAudit === 'function') {
                                  setJournalAudit((prev) => [{
                                    id: 'aud-vir-' + Date.now(),
                                    heure: new Date().toLocaleTimeString(),
                                    categorie: 'VIREMENT_ENCAISSE',
                                    detail: 'Virement ' + mt + ' ' + (deviseDefaut || 'EUR') + ' pour ' + nomM + ' (' + refVir + ') -> encaisse & membre confirme.',
                                  }, ...(prev || [])]);
                                }
                                if (typeof showToast === 'function') {
                                  showToast('Virement encaisse & membre confirme : ' + nomM);
                                }
                              }}
                              style={{
                                padding: '4px 9px',
                                borderRadius: '6px',
                                border: 'none',
                                backgroundColor: '#1d4ed8',
                                color: '#ffffff',
                                fontSize: '11px',
                                fontWeight: '700',
                                cursor: 'pointer',
                              }}
                            >
                              Virement → Encaisser
                            </button>
                          </div>
                        </div>
                      );
                    }).join(', ')}`
      : 'Tous les membres sont a jour';

  const texteAbsencesDeux =
    absencesRepetees.length > 0
      ? `Absences repetees de suite (2+) : ${absencesRepetees.map((a) => `${a.nom} (${a.total} absences)`).join(', ')}`
      : 'Aucune absence repetee de suite (2+)';

  const bandeauMessage = `${texteNonAJour}   ///   ${texteAbsencesDeux}   ///   `;


  /* MUZIKI_COURRIER_NOTIF_START */
  const resolveCiviliteMembre = (membre) => {
    const raw = String(
      membre?.civilite || membre?.genre || membre?.sexe || membre?.titre || ""
    ).trim().toLowerCase();
    if (/^(mme|madame|f|femme|féminin|feminin)/.test(raw)) return "Madame";
    if (/^(m.|mr|monsieur|m|homme|masculin)/.test(raw)) return "Monsieur";
    return "Madame / Monsieur";
  };

  const resolveTitreExpediteur = (role) => {
    const r = String(role || "").trim().toLowerCase();
    if (r.includes("tresor") || r.includes("trésor")) return "Le Trésorier / La Trésorière";
    if (r.includes("presid") || r.includes("présid")) return "Le Président / La Présidente";
    if (r.includes("secret") || r.includes("secrét")) return "Le Secrétaire / La Secrétaire";
    if (r.includes("admin") || r.includes("bureau")) return "Le Bureau de l'Association";
    return role ? String(role).trim() : "Le Bureau de l'Association";
  };

  const genererCourrierNotification = ({
    membre = {},
    expediteurRole = "Trésorier",
    expediteurNom = "",
    objet = "Information de la trésorerie",
    corps = "",
    reference = "",
  } = {}) => {
    let nomAsso = "Association Muziki";
    let villeAsso = "";
    try {
      const cfgRaw = localStorage.getItem("muziki_config_installation");
      if (cfgRaw) {
        const cfg = JSON.parse(cfgRaw);
        if (cfg?.nomAssociation) nomAsso = String(cfg.nomAssociation).trim();
        if (cfg?.ville) villeAsso = String(cfg.ville).trim();
      }
    } catch (_) {}

    const dateCourrier = new Date().toLocaleDateString("fr-FR", {
      day: "numeric",
      month: "long",
      year: "numeric",
    });

    const civilite = resolveCiviliteMembre(membre);
    const nomComplet = String(
      membre?.nom || membre?.nomComplet || membre?.fullName || "Membre"
    ).trim();
    const titreSignataire = resolveTitreExpediteur(expediteurRole);
    const enteteLieuDate = villeAsso
      ? `${villeAsso}, le ${dateCourrier}`
      : `Le ${dateCourrier}`;

    const lignes = [
      `${nomAsso.toUpperCase()}`,
      enteteLieuDate,
      "",
      `${civilite} ${nomComplet},`,
      "",
      `Objet : ${objet}${reference ? ` (Réf. : ${reference})` : ""}`,
      "",
      String(corps || "").trim(),
      "",
      "Cordialement,",
      "",
      titreSignataire,
      expediteurNom ? `${expediteurNom} — ${nomAsso}` : nomAsso,
    ];

    return {
      entete: nomAsso,
      date: dateCourrier,
      destinataire: `${civilite} ${nomComplet}`,
      expediteur: titreSignataire,
      texte: lignes.join("\n"),
    };
  };
  /* MUZIKI_COURRIER_NOTIF_END */

  /* MUZIKI_COURRIER_WIRE_START */
  const [courrierApercu, setCourrierApercu] = useState(null);

  const notifierMembreAvecCourrier = ({
    membre = {},
    expediteurRole = "Trésorier",
    expediteurNom = "",
    objet = "Notification de l'association",
    corps = "",
    reference = "",
    ouvrirApercu = true,
  } = {}) => {
    const courrier = genererCourrierNotification({
      membre,
      expediteurRole,
      expediteurNom,
      objet,
      corps,
      reference,
    });

    const nomDest = String(membre?.nom || membre?.nomComplet || "Membre").trim();
    const notifItem = {
      id: `courrier-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      date: courrier.date,
      membre: nomDest,
      destinataire: courrier.destinataire,
      association: courrier.entete,
      expediteur: courrier.expediteur,
      objet,
      message: courrier.texte,
      courrierTexte: courrier.texte,
      lu: false,
    };

    if (typeof setNotificationsMembres === "function") {
      setNotificationsMembres((prev) => [notifItem, ...(Array.isArray(prev) ? prev : [])]);
    }
    if (typeof tracerAudit === "function") {
      tracerAudit(
        "COURRIER",
        `Courrier envoyé à ${courrier.destinataire} (${objet}) — Signé : ${courrier.expediteur}`
      );
    }
    if (ouvrirApercu) {
      setCourrierApercu(notifItem);
    }
    return notifItem;
  };
  /* MUZIKI_COURRIER_WIRE_END */

  /* MUZIKI_FORM_MEMBRE_CHAMPS_START */
  const [prenom, setPrenom] = useState("");
  const [freresSoeurs, setFreresSoeurs] = useState("");
  const [prenomPere, setPrenomPere] = useState("");
  const [prenomMere, setPrenomMere] = useState("");
  /* MUZIKI_FORM_MEMBRE_CHAMPS_END */

  /* MUZIKI_PURGE_FICTIFS_START */
  useEffect(() => {
    const estBanni = (item) => {
      const n = String(item?.nom || item?.nomComplet || item || "").trim().toLowerCase();
      return ["marie kabila", "jean mukendi", "sylvie ngoy"].some((b) => n.includes(b));
    };

    if (typeof setMembres === "function") {
      setMembres((prev) => (Array.isArray(prev) ? prev.filter((m) => !estBanni(m)) : prev));
    }

    try {
      for (let i = localStorage.length - 1; i >= 0; i--) {
        const key = localStorage.key(i);
        if (!key) continue;
        const raw = localStorage.getItem(key);
        if (!raw) continue;
        if (["marie kabila", "jean mukendi", "sylvie ngoy"].some((b) => raw.toLowerCase().includes(b))) {
          try {
            const parsed = JSON.parse(raw);
            if (Array.isArray(parsed)) {
              const nettoye = parsed.filter((entry) => !estBanni(entry));
              localStorage.setItem(key, JSON.stringify(nettoye));
            } else if (parsed && typeof parsed === "object" && Array.isArray(parsed.membres)) {
              parsed.membres = parsed.membres.filter((m) => !estBanni(m));
              localStorage.setItem(key, JSON.stringify(parsed));
            }
          } catch (_) {}
        }
      }
    } catch (_) {}
  }, []);
  /* MUZIKI_PURGE_FICTIFS_END */

  /* MUZIKI_SYNC_LOCAL_MEMBRES_START */
  useEffect(() => {
    if (typeof setMembres !== "function") return;
    try {
      const raw = localStorage.getItem("muziki_membres_locaux");
      if (!raw) return;
      const locaux = JSON.parse(raw);
      if (!Array.isArray(locaux) || locaux.length === 0) return;

      setMembres((prev) => {
        const base = Array.isArray(prev) ? prev : [];
        const idsConnus = new Set(base.map((m) => String(m?.id || "")).filter(Boolean));
        const nomsConnus = new Set(
          base.map((m) => String(m?.nom || "").trim().toLowerCase()).filter(Boolean)
        );
        const ajouts = locaux.filter((loc) => {
          const idLoc = String(loc?.id || "");
          const nomLoc = String(loc?.nom || "").trim().toLowerCase();
          if (idLoc && idsConnus.has(idLoc)) return false;
          if (nomLoc && nomsConnus.has(nomLoc)) return false;
          return true;
        });
        return ajouts.length > 0 ? [...base, ...ajouts] : base;
      });
    } catch (_) {}
  }, []);
  /* MUZIKI_SYNC_LOCAL_MEMBRES_END */

  /* MUZIKI_PROD_CLEAN_START */
  useEffect(() => {
    const clesSimuOuDemo = [
      "muziki_president_votes_v1",
      "muziki_pv_jour_votes_v1",
      "muziki_archives_votes_v1",
      "muziki_teams_messages_v1",
      "muziki_tresor_notif_acquittement_v1",
      "muziki_tresor_recus_archives_v1",
      "muziki_installations_suivi",
    ];

    const nomsSimules = ["marie kabila", "jean mukendi", "sylvie ngoy"];
    const estSimule = (val) => {
      const txt = JSON.stringify(val || "").toLowerCase();
      return nomsSimules.some((n) => txt.includes(n)) || txt.includes("validation du calendrier");
    };

    if (typeof setMembres === "function") {
      setMembres((prev) => (Array.isArray(prev) ? prev.filter((m) => !estSimule(m)) : []));
    }

    try {
      for (let i = localStorage.length - 1; i >= 0; i--) {
        const key = localStorage.key(i);
        if (!key) continue;
        if (!key.startsWith("muziki_")) continue;

        const raw = localStorage.getItem(key);
        if (!raw) continue;

        if (clesSimuOuDemo.includes(key) && estSimule(raw)) {
          localStorage.setItem(key, "[]");
          continue;
        }

        let modifie = false;
        let nextRaw = raw;

        if (nomsSimules.some((n) => raw.toLowerCase().includes(n))) {
          try {
            const parsed = JSON.parse(raw);
            if (Array.isArray(parsed)) {
              nextRaw = JSON.stringify(parsed.filter((el) => !estSimule(el)));
              modifie = true;
            } else if (parsed && typeof parsed === "object") {
              if (Array.isArray(parsed.membres)) {
                parsed.membres = parsed.membres.filter((m) => !estSimule(m));
              }
              if (Array.isArray(parsed.prets)) {
                parsed.prets = parsed.prets.filter((p) => !estSimule(p));
              }
              nextRaw = JSON.stringify(parsed);
              modifie = true;
            }
          } catch (_) {}
        }

        if (/\$\s*EUR/i.test(nextRaw)) {
          nextRaw = nextRaw.replace(/\$\s*EUR/gi, "EUR");
          modifie = true;
        }

        if (modifie) {
          localStorage.setItem(key, nextRaw);
        }
      }
    } catch (_) {}
  }, []);
  /* MUZIKI_PROD_CLEAN_END */

  /* MUZIKI_ORDER_EDIT_MODAL_START */
  useEffect(() => {
    const arrange = () => {
      try {
        const headings = Array.from(document.querySelectorAll("h1, h2, h3, h4, p, div, span"));
        const titleEl = headings.find((el) => (el.textContent || "").trim() === "Modifier le membre");
        if (!titleEl) return;

        let modalBox = titleEl.parentElement;
        while (modalBox && modalBox !== document.body) {
          const hasSaveBtn = Array.from(modalBox.querySelectorAll("button")).some((b) =>
            (b.textContent || "").includes("Enregistrer les modifications")
          );
          if (hasSaveBtn) break;
          modalBox = modalBox.parentElement;
        }
        if (!modalBox || modalBox === document.body) return;

        const saveBtn = Array.from(modalBox.querySelectorAll("button")).find((b) =>
          (b.textContent || "").includes("Enregistrer les modifications")
        );
        const container = saveBtn ? saveBtn.parentElement : modalBox;
        if (!container) return;

        container.style.display = "flex";
        container.style.flexDirection = "column";
        container.style.gap = "8px";

        let nomsParentsOrder = 40;
        const children = Array.from(container.children);

        // 1er passage : positionner le titre, les boutons, le prenom du membre et les noms des parents
        children.forEach((child, index) => {
          if (child === titleEl || child.contains(titleEl)) {
            child.style.order = "-100";
            return;
          }
          const txt = (child.textContent || "").toLowerCase();
          if (txt.includes("enregistrer les modifications")) {
            child.style.order = "200";
            return;
          }
          if (txt.includes("annuler") && child.tagName === "BUTTON") {
            child.style.order = "210";
            return;
          }

          const inputs = Array.from(child.querySelectorAll("input, select, textarea"));
          const hasPrenomMembre = inputs.some((inp) =>
            (inp.placeholder || "").toLowerCase().includes("prenom du membre")
          );
          const hasParentsPrenoms = inputs.some((inp) =>
            ["prenom du pere", "prenom de la mere"].includes((inp.placeholder || "").toLowerCase())
          );
          const hasFreres = inputs.some((inp) =>
            (inp.placeholder || "").toLowerCase().includes("freres et soeurs")
          );

          // Detecter le groupe des noms des parents (deux champs cote a cote contenant les noms de famille des parents)
          const isTwoColInputs =
            inputs.length === 2 &&
            inputs.every((i) => i.tagName === "INPUT") &&
            !hasParentsPrenoms;

          if (hasPrenomMembre) {
            child.style.order = "5";
          } else if (isTwoColInputs) {
            const ord = index * 5 + 10;
            nomsParentsOrder = ord;
            child.style.order = String(ord);
          } else if (hasParentsPrenoms) {
            child.style.order = "99"; // ajuste juste apres le 1er passage
          } else if (hasFreres) {
            child.style.order = "120";
          } else {
            child.style.order = String(index * 5);
          }
        });

        // 2e passage : placer strictement la case des prenoms des parents juste sous celle des noms des parents
        children.forEach((child) => {
          const inputs = Array.from(child.querySelectorAll("input, select, textarea"));
          const hasParentsPrenoms = inputs.some((inp) =>
            ["prenom du pere", "prenom de la mere"].includes((inp.placeholder || "").toLowerCase())
          );
          if (hasParentsPrenoms) {
            child.style.order = String(nomsParentsOrder + 1);
          }
        });
      } catch (_) {}
    };

    arrange();
    const obs = new MutationObserver(arrange);
    obs.observe(document.body, { childList: true, subtree: true });
    return () => obs.disconnect();
  }, []);
  /* MUZIKI_ORDER_EDIT_MODAL_END */

  /* MUZIKI_DOM_PURGE_BANNIS_START */
  useEffect(() => {
    const cibles = ["marie kabila", "jean mukendi", "sylvie ngoy"];
    const previousMembresRef = { current: null };
    let isSyncing = false;
    let rafId = null;

    const isOwnMutation = (mutations) => {
      if (!mutations || mutations.length === 0) return false;
      return mutations.every((m) => {
        const targetEl = m.target && m.target.nodeType === 1 ? m.target : m.target && m.target.parentElement;
        if (!targetEl) return false;
        return Boolean(
          targetEl.closest &&
            targetEl.closest(
              "#muziki-president-notifications-box, #muziki-secretaire-archives-panel, #muziki-secretaire-archive-trigger"
            )
        );
      });
    };

    const enrichirEtSynchroniser = () => {
      if (isSyncing || window.__MUZIKI_STOP_OBS__) return;
      isSyncing = true;
      try {
        let locMap = new Map();
        try {
          const rawLoc = localStorage.getItem("muziki_membres_locaux");
          const arrLoc = rawLoc ? JSON.parse(rawLoc) : [];
          if (Array.isArray(arrLoc)) {
            arrLoc.forEach((m) => {
              const k = (m?.nom || "").trim().toLowerCase();
              if (k) locMap.set(k, m);
            });
          }
        } catch (_) {}

        const cards = Array.from(document.querySelectorAll("div, li, tr")).filter((el) => {
          if (el === document.body || el.id === "root") return false;
          if (el.closest && (el.closest("form") || el.closest("[role='dialog']") || el.closest("#muziki-sup-modal"))) return false;
          const btns = Array.from(el.querySelectorAll("button")).map((b) => (b.textContent || "").trim().toLowerCase());
          const hasActions = btns.includes("modifier") && btns.some((t) => t.startsWith("retirer"));
          if (!hasActions) return false;
          const hasNested = Array.from(el.children).some((ch) => {
            const cBtns = Array.from(ch.querySelectorAll("button")).map((b) => (b.textContent || "").trim().toLowerCase());
            return cBtns.includes("modifier") && cBtns.some((t) => t.startsWith("retirer"));
          });
          return !hasNested;
        });

        cards.forEach((card) => {
          const leaves = Array.from(card.querySelectorAll("h1, h2, h3, h4, strong, b, span, p, div")).filter(
            (n) => n.children.length === 0 && !n.closest("button")
          );
          const nameNode = leaves.find((n) => {
            const t = (n.textContent || "").trim();
            if (!t || t.length > 80) return false;
            const low = t.toLowerCase();
            if (["modifier", "contacter", "a jour", "non a jour", "non à jour", "non Ã  jour"].includes(low)) return false;
            if (t.includes("@") || /^[+]?\d[\d\s.-]{5,}$/.test(t) || t.includes("•")) return false;
            return true;
          });
          if (!nameNode) return;
          const currentTxt = (nameNode.textContent || "").trim();
          const parts = currentTxt.split(/\s+/);
          const locMatch = locMap.get((parts[0] || currentTxt).toLowerCase());
          const prenomLoc = (locMatch?.prenom || "").trim();
          if (prenomLoc && !currentTxt.toLowerCase().includes(prenomLoc.toLowerCase())) {
            const nextTxt = currentTxt + " " + prenomLoc;
            if (nameNode.textContent !== nextTxt) nameNode.textContent = nextTxt;
          }
        });

        const currentNames = cards
          .map((card) => {
            const leaves = Array.from(card.querySelectorAll("h1, h2, h3, h4, strong, b, span, p, div")).filter(
              (n) => n.children.length === 0 && !n.closest("button")
            );
            const nameNode = leaves.find((n) => {
              const t = (n.textContent || "").trim();
              if (!t || t.length > 80) return false;
              const low = t.toLowerCase();
              if (["modifier", "contacter", "a jour", "non a jour", "non à jour", "non Ã  jour"].includes(low)) return false;
              if (t.includes("@") || /^[+]?\d[\d\s.-]{5,}$/.test(t) || t.includes("•")) return false;
              return true;
            });
            return (nameNode?.textContent || "").trim();
          })
          .filter((n) => n && !cibles.some((c) => n.toLowerCase().includes(c)));

        if (previousMembresRef.current !== null) {
          const prevSet = new Set(previousMembresRef.current.map((x) => x.toLowerCase()));
          const currSet = new Set(currentNames.map((x) => x.toLowerCase()));

          currentNames.forEach((nomComplet) => {
            if (!prevSet.has(nomComplet.toLowerCase())) {
              const [nPart, ...pPart] = nomComplet.split(/\s+/);
              ajouterNotificationPresident("AJOUT", { nom: nPart, prenom: pPart.join(" ") });
            }
          });

          previousMembresRef.current.forEach((nomComplet) => {
            if (!currSet.has(nomComplet.toLowerCase())) {
              const [nPart, ...pPart] = nomComplet.split(/\s+/);
              ajouterNotificationPresident("RETRAIT", { nom: nPart, prenom: pPart.join(" ") }, "Retrait membre");
            }
          });
        }
        previousMembresRef.current = currentNames;

        const archiveBlocks = Array.from(document.querySelectorAll("section, aside, div, nav")).filter((el) => {
          if (el === document.body || el.id === "root") return false;
          if (el.id === "muziki-secretaire-archives-panel" || el.closest("#muziki-secretaire-archives-panel")) return false;
          const txt = (el.textContent || "").toLowerCase();
          const hasArchiveTitle = txt.includes("archives ex-membres") || (txt.includes("archives") && txt.includes("sous-menu"));
          if (!hasArchiveTitle) return false;
          return txt.length < 2500;
        });
        archiveBlocks.forEach((blk) => {
          if (blk.style.display !== "none") blk.style.display = "none";
        });

        const isSecretaireView = (document.body.textContent || "").toLowerCase().includes("ajouter un membre");
        if (isSecretaireView && !document.getElementById("muziki-secretaire-archive-trigger")) {
          const addHeading = Array.from(document.querySelectorAll("h1, h2, h3, h4, p, div")).find(
            (el) => (el.textContent || "").trim().toLowerCase() === "ajouter un membre"
          );
          const host = addHeading?.parentElement;
          if (host) {
            const bar = document.createElement("div");
            bar.id = "muziki-secretaire-archive-trigger";
            bar.style.cssText = "display:flex;justify-content:flex-end;margin-bottom:8px;";

            const btn = document.createElement("button");
            btn.type = "button";
            btn.textContent = "Archives";
            btn.style.cssText =
              "font-size:11px;padding:4px 10px;border-radius:999px;border:1px solid #cbd5e1;background:#f8fafc;color:#475569;cursor:pointer;font-weight:600;";
            btn.onclick = () => {
              setArchivesOuvertesSecretaire((v) => !v);
            };
            bar.appendChild(btn);
            host.insertBefore(bar, host.firstChild);
          }
        }

        let secPanel = document.getElementById("muziki-secretaire-archives-panel");
        if (archivesOuvertesSecretaire && isSecretaireView) {
          if (!secPanel) {
            secPanel = document.createElement("div");
            secPanel.id = "muziki-secretaire-archives-panel";
            secPanel.style.cssText =
              "margin:12px 0;padding:12px;border-radius:12px;border:1px solid #e2e8f0;background:#f8fafc;font-size:12px;";
            const searchInput = Array.from(document.querySelectorAll("input")).find((inp) =>
              (inp.placeholder || "").toLowerCase().includes("rechercher un membre")
            );
            if (searchInput?.parentElement) {
              searchInput.parentElement.insertBefore(secPanel, searchInput);
            } else {
              document.body.appendChild(secPanel);
            }
          }
          const retiresList = Array.isArray(membresRetires) ? membresRetires : [];
          secPanel.innerHTML = `
            <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:8px;">
              <strong style="color:#1e293b;">Archives (Secretaire)</strong>
              <span style="color:#64748b;font-size:11px;">Sous-menus</span>
            </div>
            <div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:10px;">
              <button type="button" data-sub="ex-membres" style="padding:4px 8px;border-radius:8px;border:1px solid #cbd5e1;background:${sousMenuArchiveActif === "ex-membres" ? "#1e293b" : "#fff"};color:${sousMenuArchiveActif === "ex-membres" ? "#fff" : "#334155"};cursor:pointer;font-size:11px;">Ex-membres (${retiresList.length})</button>
              <button type="button" data-sub="notifications" style="padding:4px 8px;border-radius:8px;border:1px solid #cbd5e1;background:${sousMenuArchiveActif === "notifications" ? "#1e293b" : "#fff"};color:${sousMenuArchiveActif === "notifications" ? "#fff" : "#334155"};cursor:pointer;font-size:11px;">Notifications President (${notificationsPresident.length})</button>
              <button type="button" data-sub="journal" style="padding:4px 8px;border-radius:8px;border:1px solid #cbd5e1;background:${sousMenuArchiveActif === "journal" ? "#1e293b" : "#fff"};color:${sousMenuArchiveActif === "journal" ? "#fff" : "#334155"};cursor:pointer;font-size:11px;">Journal mouvements</button>
            </div>
            <div id="muziki-secretaire-archive-body" style="color:#334155;"></div>
          `;
          secPanel.querySelectorAll("button[data-sub]").forEach((b) => {
            b.onclick = () => setSousMenuArchiveActif(b.getAttribute("data-sub") || "ex-membres");
          });
          const bodyEl = secPanel.querySelector("#muziki-secretaire-archive-body");
          if (bodyEl) {
            if (sousMenuArchiveActif === "ex-membres") {
              bodyEl.innerHTML = retiresList.length
                ? retiresList.map((r) => `<div style="padding:4px 0;border-bottom:1px solid #e2e8f0;">${r.nom || ""} ${r.prenom || ""} — ${r.motif || "Retire"}</div>`).join("")
                : "<div>Aucun membre archive.</div>";
            } else if (sousMenuArchiveActif === "notifications") {
              bodyEl.innerHTML = notificationsPresident.length
                ? notificationsPresident.map((n) => `<div style="padding:4px 0;border-bottom:1px solid #e2e8f0;">[${n.date}] <strong>${n.type}</strong> : ${n.identite} ${n.motif ? "(" + n.motif + ")" : ""}</div>`).join("")
                : "<div>Aucune notification archivee.</div>";
            } else {
              bodyEl.innerHTML = notificationsPresident.length
                ? notificationsPresident.map((n) => `<div style="padding:4px 0;border-bottom:1px solid #e2e8f0;">${n.date} — ${n.type} de ${n.identite} (archivee)</div>`).join("")
                : "<div>Aucun mouvement enregistre.</div>";
            }
          }
        } else if (secPanel) {
          secPanel.remove();
        }

        const isPresidentView = (document.body.textContent || "").toLowerCase().includes("president");
        let presBox = document.getElementById("muziki-president-notifications-box");
        if (isPresidentView && !isSecretaireView) {
          if (!presBox) {
            presBox = document.createElement("div");
            presBox.id = "muziki-president-notifications-box";
            presBox.style.cssText =
              "margin:12px 0;padding:12px;border-radius:12px;border:1px solid #bfdbfe;background:#eff6ff;font-size:12px;";
            document.body.insertBefore(presBox, document.body.firstChild);
          }
          presBox.innerHTML = `
            <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;">
              <strong style="color:#1e3a8a;">Notifications President (archivees : ${notificationsPresident.length})</strong>
            </div>
            ${
              notificationsPresident.length
                ? notificationsPresident
                    .slice(0, 8)
                    .map(
                      (n) =>
                        `<div style="padding:4px 0;border-bottom:1px solid #dbeafe;color:#1e293b;"><strong>${n.type}</strong> — ${n.identite} <span style="color:#64748b;">(${n.date})</span> ${n.motif ? "— Motif : " + n.motif : ""}</div>`
                    )
                    .join("")
                : `<div style="color:#475569;">Aucune notification d'ajout ou de retrait de membre pour le moment.</div>`
            }
          `;
        } else if (presBox) {
          presBox.remove();
        }
      } catch (_) {}
      finally {
        setTimeout(() => {
          isSyncing = false;
        }, 120);
      }
    };

    const scheduleSync = () => {
      if (isSyncing || rafId !== null) return;
      rafId = requestAnimationFrame(() => {
        rafId = null;
        enrichirEtSynchroniser();
      });
    };

    enrichirEtSynchroniser();
    const obs = new MutationObserver((mutations) => {
      if (isSyncing || isOwnMutation(mutations)) return;
      scheduleSync();
    });
    obs.observe(document.body, { childList: true, subtree: true });
    return () => {
      if (rafId !== null) cancelAnimationFrame(rafId);
      obs.disconnect();
    };
  }, [notificationsPresident, archivesOuvertesSecretaire, sousMenuArchiveActif, membresRetires]);
  /* MUZIKI_NOTIFS_ARCHIVES_END */
  const pretsMembreRetrait = actionMotif ? getPretsDuMembre(actionMotif.nom) : [];
  const totalDetteMembreRetrait = actionMotif ? getTotalPretsDuMembre(actionMotif.nom) : 0;

  return (
    <div style={containerStyle}>
      <style>{`
        @keyframes muzikiDefile {
          0% { transform: translateX(0%); }
          100% { transform: translateX(-50%); }
        }
        .muziki-ticker-track {
          display: inline-flex;
          white-space: nowrap;
          animation: muzikiDefile 22s linear infinite;
        }
        .muziki-ticker-wrap:hover .muziki-ticker-track {
          animation-play-state: paused;
        }
      `}</style>

      {toast.show && (
        <div
          style={{
            position: 'fixed',
            top: '20px',
            left: '50%',
            transform: 'translateX(-50%)',
            backgroundColor: '#1e293b',
            color: 'white',
            padding: '11px 20px',
            borderRadius: '30px',
            fontWeight: '500',
            fontSize: '13px',
            zIndex: 120,
            width: '88%',
            maxWidth: '380px',
            textAlign: 'center',
          }}
        >
          {toast.message}
        </div>
      )}

      <header style={headerStyle}>
        <div
          style={{
            maxWidth: '460px',
            margin: '0 auto',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '6px',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '5px', flexWrap: 'wrap' }}>
            <button
              onClick={allerArriere}
              disabled={!peutAllerArriere}
              title="Arriere"
              style={{
                background: peutAllerArriere ? '#f1f5f9' : '#f8fafc',
                border: '1px solid #e2e8f0',
                borderRadius: '8px',
                fontSize: '12px',
                cursor: peutAllerArriere ? 'pointer' : 'not-allowed',
                color: peutAllerArriere ? '#1e293b' : '#cbd5e1',
                padding: '5px 8px',
                fontWeight: '700',
              }}
            >
              &lt;- Arriere
            </button>
            <button
              onClick={allerAvant}
              disabled={!peutAllerAvant}
              title="Avant"
              style={{
                background: peutAllerAvant ? '#f1f5f9' : '#f8fafc',
                border: '1px solid #e2e8f0',
                borderRadius: '8px',
                fontSize: '12px',
                cursor: peutAllerAvant ? 'pointer' : 'not-allowed',
                color: peutAllerAvant ? '#1e293b' : '#cbd5e1',
                padding: '5px 8px',
                fontWeight: '700',
              }}
            >
              Avant -&gt;
            </button>
            <button
              onClick={allerAccueil}
              title="Accueil"
              style={{
                background: vue === 'hub' ? '#e2e8f0' : '#f1f5f9',
                border: '1px solid #cbd5e1',
                borderRadius: '8px',
                fontSize: '12px',
                cursor: 'pointer',
                color: '#1e293b',
                padding: '5px 9px',
                fontWeight: '700',
              }}
            >
              Accueil
            </button>
          <button
            type="button"
            onClick={() => setShowSignupPanel(true)}
            style={{
              padding: "5px 11px",
              borderRadius: "8px",
              border: "1px solid #cbd5e1",
              backgroundColor: "#ffffff",
              color: "#0f172a",
              fontWeight: "700",
              fontSize: "12px",
              cursor: "pointer",
              whiteSpace: "nowrap"
            }}
          >
            Connexion
          </button>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>

            <div onClick={allerAccueil} style={{ display: 'flex', alignItems: 'center', gap: '6px', cursor: 'pointer' }}>
              <span style={{ fontSize: '15px', fontWeight: '800', color: '#1e293b' }}>
                Muziki{libelleVueHeader ? ` - ${libelleVueHeader}` : ''}
              </span>
              <span
                style={{
                  fontSize: '10px',
                  fontWeight: '800',
                  padding: '2px 7px',
                  borderRadius: '999px',
                  backgroundColor: etatEssai.abonne
                    ? '#dcfce7'
                    : etatEssai.expire
                    ? '#fee2e2'
                    : '#fef3c7',
                  color: etatEssai.abonne
                    ? '#047857'
                    : etatEssai.expire
                    ? '#991b1b'
                    : '#92400e',
                }}
              >
                {etatEssai.abonne
                  ? 'PRO'
                  : etatEssai.expire
                  ? 'EXPIRE'
                  : `ESSAI ${etatEssai.joursRestants}J`}
              </span>
            </div>
          </div>
        </div>
      </header>

      <main style={mainStyle}>
        {vue === 'hub' && (
          <>
            <p style={{ fontSize: '14px', color: '#64748b', marginBottom: '12px' }}>
              Bienvenue sur <strong>Muziki</strong>{' '}
              {!etatEssai.abonne && !etatEssai.expire && (
                <span>• Essai gratuit complet ({etatEssai.joursRestants}j restants)</span>
              )}
            </p>

            <div
              style={{
                ...cardStyle,
                background: 'linear-gradient(135deg, #0f172a 0%, #1e293b 100%)',
                color: '#f8fafc',
                borderColor: '#334155',
                padding: '14px 16px',
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
                <span style={{ fontSize: '10px', fontWeight: '800', letterSpacing: '0.06em', color: '#38bdf8' }}>
                  TRESORIE PREDICTIVE
                </span>
                <span style={{ fontSize: '11px', fontWeight: '800', color: '#34d399' }}>
                  SANTE {scoreSanteFinanciere}/100
                </span>
              </div>
              <p style={{ margin: '0 0 8px 0', fontSize: '12px', color: '#e2e8f0' }}>
                Projection 30j : <strong>{projection30j.toLocaleString()} ${deviseDefaut}</strong> • API :{' '}
                <span style={{ color: '#93c5fd', fontSize: '11px' }}>{API}</span>
              </p>
              <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                <button
                  type="button"
                  onClick={() => naviguer('secretaire', 'membres')}
                  style={{
                    padding: '5px 9px',
                    borderRadius: '8px',
                    border: '1px solid #475569',
                    backgroundColor: 'rgba(255,255,255,0.08)',
                    color: '#ffffff',
                    fontSize: '11px',
                    fontWeight: '700',
                    cursor: 'pointer',
                  }}
                >
                  + Gerer membres
                </button>
                <button
                  type="button"
                  onClick={() => naviguer('tresorier', 'dashboard_tresorier')}
                  style={{
                    padding: '5px 9px',
                    borderRadius: '8px',
                    border: '1px solid #10b981',
                    backgroundColor: 'rgba(16,185,129,0.18)',
                    color: '#6ee7b7',
                    fontSize: '11px',
                    fontWeight: '700',
                    cursor: 'pointer',
                  }}
                >
                  Radar &amp; Simulateur
                </button>
              </div>
            </div>

            <div
              style={{
                ...cardStyle,
                borderLeft: `6px solid ${colors.president.primary}`,
                cursor: 'pointer',
                padding: '22px 20px',
              }}
              onClick={() => naviguer('president', 'dashboard')}
            >
              <h2 style={{ margin: 0, fontSize: '19px', color: '#1e293b' }}>President</h2>
            </div>
            <div
              style={{
                ...cardStyle,
                borderLeft: `6px solid ${colors.tresorier.primary}`,
                cursor: 'pointer',
                padding: '22px 20px',
              }}
              onClick={() => naviguer('tresorier', 'dashboard_tresorier')}
            >
              <h2 style={{ margin: 0, fontSize: '19px', color: '#1e293b' }}>Tresorier</h2>
            </div>
            <div
              style={{
                ...cardStyle,
                borderLeft: `6px solid ${colors.secretaire.primary}`,
                cursor: 'pointer',
                padding: '22px 20px',
              }}
              onClick={() => naviguer('secretaire', 'odj_pv')}
            >
              <h2 style={{ margin: 0, fontSize: '19px', color: '#1e293b' }}>Secretaire</h2>
            </div>
          </>
        )}

        {/* MENU PRESIDENT (uniquement Dashboard et ODJ & PV) */}
        {vue === 'president' && (
          <>
            <div style={{ display: 'flex', gap: '8px', marginBottom: '14px' }}>
              <button
                onClick={() => naviguer('president', 'dashboard')}
                style={{
                  ...btnPrimary(colors.president.primary),
                  flex: 1,
                  marginBottom: 0,
                  opacity: sousPage === 'dashboard' ? 1 : 0.65,
                  fontSize: '12px',
                  padding: '10px 8px',
                }}
              >
                Dashboard
              </button>
              <button
                onClick={() => naviguer('president', 'odj_pv')}
                style={{
                  ...btnPrimary('#0f766e'),
                  flex: 1,
                  marginBottom: 0,
                  opacity: sousPage === 'odj_pv' ? 1 : 0.65,
                  fontSize: '12px',
                  padding: '10px 8px',
                }}
              >
                ODJ &amp; PV
              </button>
            </div>

            {sousPage === 'dashboard' && (
              <>
                <div
                  className="muziki-ticker-wrap"
                  style={{
                    backgroundColor: '#fef3c7',
                    border: '1px solid #f59e0b',
                    borderRadius: '10px',
                    padding: '8px 0',
                    marginBottom: '14px',
                    overflow: 'hidden',
                  }}
                >
                  <div className="muziki-ticker-track">
                    <span style={{ fontSize: '12px', fontWeight: '700', color: '#92400e', paddingRight: '24px' }}>
                      {bandeauMessage}
                    </span>
                    <span style={{ fontSize: '12px', fontWeight: '700', color: '#92400e', paddingRight: '24px' }}>
                      {bandeauMessage}
                    </span>
                  </div>
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px', marginBottom: '12px' }}>
                  <div style={{ ...cardStyle, marginBottom: 0, backgroundColor: colors.president.bg, borderColor: colors.president.primary }}>
                    <p style={{ fontSize: '12px', color: colors.president.text, margin: 0, fontWeight: '600' }}>
                      Solde du compte
                    </p>
                    <p style={{ fontSize: '18px', fontWeight: '800', margin: '4px 0', color: '#1e293b' }}>
                      {soldeCompte.toLocaleString()} ${deviseDefaut}
                    </p>
                  </div>
                  <div style={{ ...cardStyle, marginBottom: 0 }}>
                    <p style={{ fontSize: '12px', color: '#64748b', margin: 0, fontWeight: '600' }}>
                      Membres inscrits
                    </p>
                    <p style={{ fontSize: '18px', fontWeight: '800', margin: '4px 0', color: '#1e293b' }}>
                      {membres.length} ({membresAJour.length} a jour)
                    </p>
                  </div>
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px', marginBottom: '14px' }}>
                  <div style={{ ...cardStyle, marginBottom: 0, padding: '12px' }}>
                    <p style={{ fontSize: '11px', color: '#64748b', margin: 0, fontWeight: '600' }}>
                      Membres non a jour
                    </p>
                    <p style={{ fontSize: '16px', fontWeight: '800', margin: '3px 0 0 0', color: '#ea580c' }}>
                      {membresNonAJour.length}
                    </p>
                  </div>
                  <div style={{ ...cardStyle, marginBottom: 0, padding: '12px' }}>
                    <p style={{ fontSize: '11px', color: '#64748b', margin: 0, fontWeight: '600' }}>
                      Projection 30j
                    </p>
                    <p style={{ fontSize: '15px', fontWeight: '800', margin: '3px 0 0 0', color: '#047857' }}>
                      {projection30j.toLocaleString()} ${deviseDefaut}
                    </p>
                  </div>
                </div>

                <div style={cardStyle}>
                  <p style={{ margin: '0 0 6px 0', fontWeight: '800', fontSize: '14px', color: '#1e293b' }}>
                    Synthese Presidentielle
                  </p>
                  <p style={{ margin: '0 0 10px 0', fontSize: '12px', color: '#475569', lineHeight: 1.45 }}>
                    Taux de recouvrement actuel : <strong>{tauxRecouvrementPct}%</strong> • Prets en cours :{' '}
                    <strong>{totalPretsEnCours.toLocaleString()} ${deviseDefaut}</strong> • Documents publies :{' '}
                    <strong>{docs.length}</strong>.
                  </p>
                  <button
                    type="button"
                    onClick={() => naviguer('president', 'odj_pv')}
                    style={{
                      padding: '8px 12px',
                      borderRadius: '8px',
                      backgroundColor: '#f0fdfa',
                      color: '#0f766e',
                      border: '1px solid #99f6e4',
                      fontSize: '12px',
                      fontWeight: '700',
                      cursor: 'pointer',
                    }}
                  >
                    Consulter ODJ &amp; PV ({docs.length})
                  </button>
                </div>
              </>
            )}

            {sousPage === 'odj_pv' && (
              <>
                {/* VOTE FLASH DE REUNION */}
                <div style={{ ...cardStyle, borderLeft: '4px solid #0f766e' }}>
                  <p style={{ margin: '0 0 8px 0', fontWeight: '800', fontSize: '14px', color: '#0f766e' }}>
                    Vote Flash en Reunion
                  </p>
                  <input
                    placeholder="Sujet / motion soumise au vote..."
                    value={motionVote}
                    onChange={(e) => setMotionVote(e.target.value)}
                    style={inputStyle}
                  />
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '6px', marginBottom: '8px' }}>
                    <button
                      type="button"
                      onClick={() => setVotesPour((v) => v + 1)}
                      style={{
                        padding: '8px 6px',
                        borderRadius: '8px',
                        border: '1px solid #86efac',
                        backgroundColor: '#dcfce7',
                        color: '#166534',
                        fontSize: '11px',
                        fontWeight: '800',
                        cursor: 'pointer',
                      }}
                    >
                      Pour ({votesPour})
                    </button>
                    <button
                      type="button"
                      onClick={() => setVotesContre((v) => v + 1)}
                      style={{
                        padding: '8px 6px',
                        borderRadius: '8px',
                        border: '1px solid #fca5a5',
                        backgroundColor: '#fee2e2',
                        color: '#991b1b',
                        fontSize: '11px',
                        fontWeight: '800',
                        cursor: 'pointer',
                      }}
                    >
                      Contre ({votesContre})
                    </button>
                    <button
                      type="button"
                      onClick={() => setVotesAbstention((v) => v + 1)}
                      style={{
                        padding: '8px 6px',
                        borderRadius: '8px',
                        border: '1px solid #cbd5e1',
                        backgroundColor: '#f1f5f9',
                        color: '#334155',
                        fontSize: '11px',
                        fontWeight: '800',
                        cursor: 'pointer',
                      }}
                    >
                      Abst. ({votesAbstention})
                    </button>
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '11px', color: '#475569' }}>
                    <span>
                      Total : <strong>{totalVotes}</strong> vote(s) — Pour <strong>{pctPour}%</strong> • Contre{' '}
                      <strong>{pctContre}%</strong> • Abst. <strong>{pctAbstention}%</strong>
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setVotesPour(0);
                        setVotesContre(0);
                        setVotesAbstention(0);
                        showToast('Compteur de vote reinitialise');
                      }}
                      style={{
                        background: 'transparent',
                        border: 'none',
                        color: '#0f766e',
                        fontWeight: '700',
                        cursor: 'pointer',
                        textDecoration: 'underline',
                      }}
                    >
                      Reset
                    </button>
                  </div>
                </div>

                <h3 style={{ fontSize: '15px', color: '#1e293b', margin: '0 0 8px 0' }}>
                  Ordres du jour ({ordresDuJour.length})
                </h3>
                {ordresDuJour.length === 0 ? (
                  <div style={cardStyle}>
                    <p style={{ margin: 0, fontSize: '13px', color: '#64748b' }}>Aucun ordre du jour publie.</p>
                  </div>
                ) : (
                  ordresDuJour.map((odj) => (
                    <div key={odj.id} style={{ ...cardStyle, borderLeft: `4px solid ${colors.president.primary}` }}>
                      <p style={{ margin: '0 0 4px 0', fontWeight: '700', fontSize: '15px', color: '#1e293b' }}>
                        {odj.titre}
                      </p>
                      {odj.date_evenement && (
                        <p style={{ margin: '0 0 8px 0', fontSize: '12px', color: '#64748b' }}>
                          Date : {odj.date_evenement}
                        </p>
                      )}
                      <p style={{ margin: '0 0 10px 0', fontSize: '13px', color: '#334155', whiteSpace: 'pre-line' }}>
                        {odj.contenu}
                      </p>
                      <button
                        onClick={() => imprimerDocument(odj)}
                        style={{
                          padding: '7px 12px',
                          borderRadius: '8px',
                          backgroundColor: colors.president.bg,
                          color: colors.president.text,
                          border: `1px solid ${colors.president.primary}`,
                          fontSize: '12px',
                          fontWeight: '700',
                          cursor: 'pointer',
                        }}
                      >
                        Imprimer l ordre du jour
                      </button>
                    </div>
                  ))
                )}

                <h3 style={{ fontSize: '15px', color: '#1e293b', margin: '14px 0 8px 0' }}>
                  Proces-verbaux / Comptes rendus ({comptesRendus.length})
                </h3>
                {comptesRendus.length === 0 ? (
                  <div style={cardStyle}>
                    <p style={{ margin: 0, fontSize: '13px', color: '#64748b' }}>Aucun proces-verbal publie.</p>
                  </div>
                ) : (
                  comptesRendus.map((pv) => (
                    <div key={pv.id} style={{ ...cardStyle, borderLeft: '4px solid #0f766e' }}>
                      <p style={{ margin: '0 0 4px 0', fontWeight: '700', fontSize: '15px', color: '#1e293b' }}>
                        {pv.titre}
                      </p>
                      {pv.date_evenement && (
                        <p style={{ margin: '0 0 8px 0', fontSize: '12px', color: '#64748b' }}>
                          Date : {pv.date_evenement}
                        </p>
                      )}
                      <p style={{ margin: '0 0 10px 0', fontSize: '13px', color: '#334155', whiteSpace: 'pre-line' }}>
                        {pv.contenu}
                      </p>
                      <button
                        onClick={() => imprimerDocument(pv)}
                        style={{
                          padding: '7px 12px',
                          borderRadius: '8px',
                          backgroundColor: '#f0fdfa',
                          color: '#0f766e',
                          border: '1px solid #99f6e4',
                          fontSize: '12px',
                          fontWeight: '700',
                          cursor: 'pointer',
                        }}
                      >
                        Imprimer le proces-verbal
                      </button>
                    </div>
                  ))
                )}
              </>
            )}
          </>
        )}

        {/* MENU TRESORIER DYNAMIQUE, TRANSPARENT & PREDICTIF */}
        {vue === 'tresorier' && (
          <>
            <div style={{ display: 'flex', gap: '5px', marginBottom: '14px', flexWrap: 'wrap' }}>
              <button
                onClick={() => naviguer('tresorier', 'dashboard_tresorier')}
                style={{
                  ...btnPrimary('#047857'),
                  flex: 1,
                  minWidth: '82px',
                  marginBottom: 0,
                  opacity: sousPage === 'dashboard_tresorier' ? 1 : 0.65,
                  fontSize: '11px',
                  padding: '9px 6px',
                }}
              >
                Dashboard
              </button>
              <button
                onClick={() => naviguer('tresorier', 'cotisations')}
                style={{
                  ...btnPrimary(colors.tresorier.primary),
                  flex: 1,
                  minWidth: '85px',
                  marginBottom: 0,
                  opacity: sousPage === 'cotisations' ? 1 : 0.65,
                  fontSize: '11px',
                  padding: '9px 6px',
                }}
              >
                Cotisations
              </button>
              <button
                onClick={() => naviguer('tresorier', 'prets')}
                style={{
                  ...btnPrimary('#1e293b'),
                  flex: 1,
                  minWidth: '92px',
                  marginBottom: 0,
                  opacity: sousPage === 'prets' ? 1 : 0.65,
                  fontSize: '11px',
                  padding: '9px 6px',
                }}
              >
                Prets &amp; Dep.
              </button>
              <button
                onClick={() => naviguer('tresorier', 'banque_rapport')}
                style={{
                  ...btnPrimary('#0369a1'),
                  flex: 1,
                  minWidth: '95px',
                  marginBottom: 0,
                  opacity: sousPage === 'banque_rapport' ? 1 : 0.65,
                  fontSize: '11px',
                  padding: '9px 6px',
                }}
              >
                Banque &amp; Rap.
              </button>
            </div>

            {sousPage === 'dashboard_tresorier' && (
              <>
                <div
                  style={{
                    background: 'linear-gradient(135deg, #064e3b 0%, #0f172a 100%)',
                    color: '#ffffff',
                    borderRadius: '14px',
                    padding: '13px 15px',
                    marginBottom: '12px',
                    border: '1px solid #10b981',
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '4px' }}>
                    <span style={{ fontSize: '10px', fontWeight: '800', letterSpacing: '0.06em', color: '#6ee7b7' }}>
                      RADAR PREDICTIF 30J • IA FINANCIERE
                    </span>
                    <span style={{ fontSize: '11px', fontWeight: '800', color: '#fde68a' }}>
                      SCORE {scoreSanteFinanciere}/100
                    </span>
                  </div>
                  <p style={{ margin: 0, fontSize: '13px', fontWeight: '700' }}>
                    Solde estime a 30 jours : {projection30j.toLocaleString()} ${deviseDefaut}
                  </p>
                  <p style={{ margin: '3px 0 0 0', fontSize: '11px', color: '#d1fae5' }}>
                    Base sur {membres.length} membres ({COTISATION_MENSUELLE.toLocaleString()} ${deviseDefaut}/mois) et {tauxRecouvrementPct}% de recouvrement.
                  </p>
                </div>

                

                 <div
                  style={{
                    backgroundColor: '#ecfdf5',
                    border: '1px solid #10b981',
                    borderRadius: '12px',
                    padding: '12px 14px',
                    marginBottom: '12px',
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
                    <span style={{ fontSize: '12px', fontWeight: '800', color: '#065f46' }}>
                      RECOUVREMENT TEMPS REEL
                    </span>
                    <span style={{ fontSize: '13px', fontWeight: '800', color: '#047857' }}>
                      {tauxRecouvrementPct}% ({membresAJour.length}/{membres.length})
                    </span>
                  </div>
                  <div style={{ width: '100%', height: '8px', backgroundColor: '#d1fae5', borderRadius: '999px', overflow: 'hidden' }}>
                    <div
                      style={{
                        width: `${Math.min(100, Math.max(0, tauxRecouvrementPct))}%`,
                        height: '100%',
                        backgroundColor: tauxRecouvrementPct >= 70 ? '#10b981' : tauxRecouvrementPct >= 40 ? '#f59e0b' : '#ef4444',
                        transition: 'width 0.3s ease',
                      }}
                    />
                  </div>
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px', marginBottom: '10px' }}>
                  <div style={{ ...cardStyle, marginBottom: 0, backgroundColor: colors.tresorier.bg, borderColor: colors.tresorier.primary }}>
                    <p style={{ margin: 0, fontSize: '11px', color: colors.tresorier.text, fontWeight: '700' }}>
                      SOLDE DU COMPTE
                    </p>
                    <p style={{ margin: '4px 0 0 0', fontSize: '17px', fontWeight: '800', color: '#065f46' }}>
                      {soldeCompte.toLocaleString()} ${deviseDefaut}
                    </p>
                  </div>
                  <div style={{ ...cardStyle, marginBottom: 0, backgroundColor: '#eff6ff', borderColor: '#60a5fa' }}>
                    <p style={{ margin: 0, fontSize: '11px', color: '#1d4ed8', fontWeight: '700' }}>
                      RESTE NET HORS PRETS
                    </p>
                    <p style={{ margin: '4px 0 0 0', fontSize: '17px', fontWeight: '800', color: '#1e3a8a' }}>
                      {resteNetEstime.toLocaleString()} ${deviseDefaut}
                    </p>
                  </div>
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px', marginBottom: '12px' }}>
                  <div style={{ ...cardStyle, marginBottom: 0, padding: '12px' }}>
                    <p style={{ margin: 0, fontSize: '11px', color: '#64748b', fontWeight: '600' }}>
                      PRETS / DETTES ACTIFS
                    </p>
                    <p style={{ margin: '3px 0 0 0', fontSize: '15px', fontWeight: '800', color: '#b45309' }}>
                      {totalPretsEnCours.toLocaleString()} ${deviseDefaut} ({prets.length})
                    </p>
                  </div>
                  <div style={{ ...cardStyle, marginBottom: 0, padding: '12px' }}>
                    <p style={{ margin: 0, fontSize: '11px', color: '#64748b', fontWeight: '600' }}>
                      DEPENSES TOTALES
                    </p>
                    <p style={{ margin: '3px 0 0 0', fontSize: '15px', fontWeight: '800', color: '#dc2626' }}>
                      {totalDepensesEnCours.toLocaleString()} ${deviseDefaut} ({depenses.length})
                    </p>
                  </div>
                </div>

                <div style={{ display: 'flex', gap: '6px', marginBottom: '14px', flexWrap: 'wrap' }}>
                  <button
                    type="button"
                    onClick={exporterCsvTransparence}
                    style={{
                      flex: 1,
                      minWidth: '100px',
                      padding: '9px 10px',
                      borderRadius: '10px',
                      border: '1px solid #cbd5e1',
                      backgroundColor: '#ffffff',
                      color: '#1e293b',
                      fontSize: '12px',
                      fontWeight: '700',
                      cursor: 'pointer',
                    }}
                  >
                    Export CSV
                  </button>
                  <button
                    type="button"
                    onClick={exporterSnapshotJson}
                    style={{
                      flex: 1,
                      minWidth: '100px',
                      padding: '9px 10px',
                      borderRadius: '10px',
                      border: '1px solid #cbd5e1',
                      backgroundColor: '#f8fafc',
                      color: '#0f172a',
                      fontSize: '12px',
                      fontWeight: '700',
                      cursor: 'pointer',
                    }}
                  >
                    Sauvegarde JSON
                  </button>
                  <button
                    type="button"
                    onClick={envoyerRapportWhatsApp}
                    style={{
                      flex: 1,
                      minWidth: '100px',
                      padding: '9px 10px',
                      borderRadius: '10px',
                      border: 'none',
                      backgroundColor: '#16a34a',
                      color: '#ffffff',
                      fontSize: '12px',
                      fontWeight: '700',
                      cursor: 'pointer',
                    }}
                  >
                    WhatsApp
                  </button>
                </div>

                <div style={cardStyle}>
                  <p style={{ margin: '0 0 8px 0', fontWeight: '800', fontSize: '14px', color: '#1e293b' }}>
                    Membres en retard ({membresNonAJour.length})
                  </p>
                  <div style={{ padding: '10px', backgroundColor: '#f8fafc', borderRadius: '8px', border: '1px solid #e2e8f0', marginBottom: '12px' }}><p style={{ margin: '0 0 6px 0', fontSize: '12px', fontWeight: '700', color: '#0f172a' }}>Encaissement automatique (Virement / PayPal / Wero / Mobile Money)</p><div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}><select value={membreAutoId || (membresNonAJour[0] && membresNonAJour[0].id) || ''} onChange={(e) => setMembreAutoId(e.target.value)} style={{ ...inputStyle, flex: 1, minWidth: '150px', marginBottom: 0 }}>{membresNonAJour.map((m, idx) => (<option key={m.id} value={m.id}>{m.nom}</option>))}</select><select value={modeAuto} onChange={(e) => setModeAuto(e.target.value)} style={{ ...inputStyle, width: '145px', marginBottom: 0 }}><option value='virement'>Virement</option><option value='paypal'>PayPal</option><option value='wero'>Wero</option><option value='mobile_money'>Mobile Money</option></select><button type='button' onClick={() => { const cibleId = membreAutoId || (membresNonAJour[0] && membresNonAJour[0].id); const cible = membresNonAJour.find((m) => String(m.id) === String(cibleId)) || membresNonAJour[0]; if (!cible) { showToast('Aucun membre en retard'); return; } declencherPaiementAutomatique(cible.id, cible.nom, modeAuto, COTISATION_MENSUELLE, new Date().getFullYear()); }} style={{ padding: '9px 12px', borderRadius: '8px', border: 'none', backgroundColor: '#0284c7', color: '#ffffff', fontSize: '12px', fontWeight: '700', cursor: 'pointer' }}>Declencher auto</button></div>{notificationsMembres.length > 0 && (<div style={{ marginTop: '8px', fontSize: '11px', color: '#334155', backgroundColor: '#ffffff', padding: '6px 8px', borderRadius: '6px', border: '1px solid #e2e8f0' }}><strong>Derniere notif membre :</strong> {notificationsMembres[0].message}</div>)}</div>
                  {membresNonAJour.length === 0 ? (
                    <p style={{ margin: 0, fontSize: '12px', color: '#059669', fontWeight: '600' }}>
                      Aucun membre en retard : caisse a jour.
                    </p>
                  ) : (
                    membresNonAJour.map((m, idx) => (
                      <div
                        key={m?.id ?? idx}
                        style={{
                          display: 'flex',
                          justifyContent: 'space-between',
                          alignItems: 'center',
                          padding: '7px 10px',
                          borderRadius: '8px',
                          backgroundColor: '#fff7ed',
                          border: '1px solid #fed7aa',
                          marginBottom: '6px',
                          fontSize: '12px',
                        }}
                      >
                        <span style={{ fontWeight: '700', color: '#9a3412' }}>{getNomMembreSafe(m, idx, typeof overridesMembres !== 'undefined' ? overridesMembres : null)}</span>
                        <div style={{ display: 'flex', gap: '5px' }}>
                          <button
                            type="button"
                            onClick={(e) => ouvrirModaleContactMembre(m, e)}
                            style={{
                              padding: '4px 8px',
                              borderRadius: '6px',
                              border: '1px solid #cbd5e1',
                              backgroundColor: '#ffffff',
                              color: '#1e293b',
                              fontSize: '11px',
                              fontWeight: '700',
                              cursor: 'pointer',
                            }}
                          >
                            Contacter
                          </button>
                          <button
                            type="button"
                            onClick={() => setEncaissementModal({ membreId: membreSelectionne?.id, membreNom: membreSelectionne?.nom, montant: String(COTISATION_MENSUELLE), annee: String(new Date().getFullYear()), mode: 'especes' })}
                            style={{
                              padding: '4px 9px',
                              borderRadius: '6px',
                              border: 'none',
                              backgroundColor: '#10b981',
                              color: '#ffffff',
                              fontSize: '11px',
                              fontWeight: '700',
                              cursor: 'pointer',
                            }}
                          >
                            Encaisser
                          </button>
                        </div>
                      </div>
                    ))
                  )}
                </div>

                <div style={cardStyle}>
                  <p style={{ margin: '0 0 8px 0', fontWeight: '800', fontSize: '14px', color: '#1e293b' }}>
                    Journal d audit &amp; tracabilite ({journalAudit.length})
                  </p>
                  {journalAudit.map((entry) => (
                    <div
                      key={entry.id}
                      style={{
                        padding: '7px 10px',
                        borderRadius: '8px',
                        backgroundColor: '#f8fafc',
                        border: '1px solid #e2e8f0',
                        marginBottom: '6px',
                        fontSize: '12px',
                      }}
                    >
                      <span style={{ fontWeight: '800', color: '#047857' }}>[{entry.categorie}]</span>{' '}
                      <span style={{ color: '#64748b', fontSize: '11px' }}>({entry.heure})</span>{' '}
                      <span style={{ color: '#1e293b' }}>{entry.detail}</span>
                    </div>
                  ))}
                </div>
              </>
            )}

            {sousPage === 'cotisations' && (
  <div style={{ padding: '12px', borderRadius: '12px', border: '1px solid #cbd5e1', backgroundColor: '#ffffff', marginBottom: '14px' }}>
    <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: '8px', marginBottom: '10px' }}>
      <div>
        <div style={{ fontSize: '14px', fontWeight: '800', color: '#0f172a' }}>Cotisations - Transparence Claire comme l'Eau de Roche</div>
        <div style={{ fontSize: '11px', color: '#475569' }}>Chaque encaissement (especes, cheque, virement) est trace, notifie et archive par annee.</div>
      </div>
      <button type="button" onClick={() => typeof genererExportAnnuelTresorerie === 'function' && genererExportAnnuelTresorerie(historiqueCotisations || [], deviseDefaut || 'EUR')} style={{ padding: '7px 12px', borderRadius: '8px', border: 'none', backgroundColor: '#047857', color: '#ffffff', fontSize: '11px', fontWeight: '700', cursor: 'pointer' }}>Export Excel / CSV (Annee par Annee)</button>
    </div>
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '12px', alignItems: 'start' }}>
      <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', padding: '10px', borderRadius: '10px', backgroundColor: '#f8fafc', border: '1px solid #e2e8f0' }}>
        <label style={{ fontSize: '11px', fontWeight: '700', color: '#1e293b' }}>
          Tableau croise (Gauche 1)
          <select value={optCroiseLeft1} onChange={(e) => setOptCroiseLeft1(e.target.value)} style={{ display: 'block', width: '100%', marginTop: '4px', padding: '6px', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '11px' }}>
            <option value="membre_mois">Croise : Membre x Mois</option>
            <option value="membre_mode">Croise : Membre x Mode paiement</option>
            <option value="annee_statut">Croise : Annee x Statut</option>
          </select>
        </label>
        <label style={{ fontSize: '11px', fontWeight: '700', color: '#1e293b' }}>
          Tableau dynamique (Gauche 2)
          <select value={optDynamiqueLeft2} onChange={(e) => setOptDynamiqueLeft2(e.target.value)} style={{ display: 'block', width: '100%', marginTop: '4px', padding: '6px', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '11px' }}>
            <option value="tous_mouvements">Dynamique : Tous les mouvements</option>
            <option value="especes_cheques">Dynamique : Especes & Cheques</option>
            <option value="virements_confirmes">Dynamique : Virements confirmes</option>
          </select>
        </label>
      </div>
      <div style={{ padding: '10px', borderRadius: '10px', backgroundColor: '#f8fafc', border: '1px solid #cbd5e1' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '6px', marginBottom: '8px' }}>
          <strong style={{ fontSize: '12px', color: '#0f172a' }}>Membres ({(membres || []).length})</strong>
          <input type="text" placeholder="Filtrer membre..." value={rechercheMembreCotis} onChange={(e) => setRechercheMembreCotis(e.target.value)} style={{ padding: '5px 8px', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '11px' }} />
        </div>
        <div style={{ maxHeight: '320px', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '6px' }}>
          {(membres || []).filter((m) => !rechercheMembreCotis.trim() || String(m.nom || '').toLowerCase().includes(rechercheMembreCotis.trim().toLowerCase())).map((m, idx) => {
            const nomM = m.nom || ('Membre ' + (idx + 1));
            const anneeActuelle = String(new Date().getFullYear());
            return (
              <div key={m.id || idx} style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: '6px', padding: '7px 8px', borderRadius: '8px', backgroundColor: '#ffffff', border: '1px solid #e2e8f0' }}>
                <div style={{ fontSize: '12px', fontWeight: '700', color: '#0f172a' }}>{nomM}</div>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '4px' }}>
                  <button type="button" onClick={() => { if (typeof ouvrirModaleEditionMembre === 'function') ouvrirModaleEditionMembre(m); if (typeof setJournalAudit === 'function') setJournalAudit((p) => [{ id: 'err-cot-' + Date.now(), heure: new Date().toLocaleTimeString(), categorie: 'CORRECTION_PROFIL', detail: 'Ouverture correction profil/cotisation pour ' + nomM }, ...(p || [])]); }} style={{ padding: '4px 7px', borderRadius: '6px', border: '1px solid #94a3b8', backgroundColor: '#f1f5f9', color: '#0f172a', fontSize: '10px', fontWeight: '700', cursor: 'pointer' }}>Modifier profil</button>
                  <button type="button" onClick={() => { if (typeof setEncaissementModal === 'function') setEncaissementModal({ membreId: m.id || null, membreNom: nomM, montant: String(typeof COTISATION_MENSUELLE !== 'undefined' ? COTISATION_MENSUELLE : 20), annee: anneeActuelle, mode: 'especes' }); }} style={{ padding: '4px 7px', borderRadius: '6px', border: 'none', backgroundColor: '#047857', color: '#ffffff', fontSize: '10px', fontWeight: '700', cursor: 'pointer' }}>Encaisser (Esp./Cheque)</button>
                  <button type="button" onClick={() => { const mt = Number(typeof COTISATION_MENSUELLE !== 'undefined' ? COTISATION_MENSUELLE : 20); const refVir = 'VIR-' + Date.now().toString().slice(-6); const dateJour = new Date().toISOString().slice(0, 10); const mvt = { id: 'vir-' + Date.now(), membreId: m.id || null, membreNom: nomM, montant: mt, devise: deviseDefaut || 'EUR', mode: 'virement', annee: anneeActuelle, date: dateJour, reference: refVir, confirmationMembre: 'Confirme automatiquement au membre' }; if (typeof setHistoriqueCotisations === 'function') setHistoriqueCotisations((p) => { const nx = [mvt, ...(p || [])]; try { localStorage.setItem('muziki_historique_cotisations', JSON.stringify(nx)); } catch {} return nx; }); if (typeof setNotificationsMembres === 'function') setNotificationsMembres((p) => { const nx = [{ id: 'conf-' + Date.now(), membreNom: nomM, message: 'Confirmation automatique : virement de ' + mt + ' ' + (deviseDefaut || 'EUR') + ' (ref ' + refVir + ') encaisse.', date: new Date().toLocaleString() }, ...(p || [])]; try { localStorage.setItem('muziki_notifications_membres', JSON.stringify(nx)); } catch {} return nx; }); if (typeof ajouterNotificationBanque === 'function') ajouterNotificationBanque('Tresorier : virement de ' + mt + ' ' + (deviseDefaut || 'EUR') + ' impacte pour ' + nomM + ' (' + refVir + ').'); if (typeof setJournalAudit === 'function') setJournalAudit((p) => [{ id: 'aud-v-' + Date.now(), heure: new Date().toLocaleTimeString(), categorie: 'VIREMENT_AUTO', detail: 'Virement ' + mt + ' ' + (deviseDefaut || 'EUR') + ' pour ' + nomM + ' (' + refVir + ') -> encaisse & membre confirme.' }, ...(p || [])]); if (typeof showToast === 'function') showToast('Virement encaisse & membre confirme : ' + nomM); }} style={{ padding: '4px 7px', borderRadius: '6px', border: 'none', backgroundColor: '#1d4ed8', color: '#ffffff', fontSize: '10px', fontWeight: '700', cursor: 'pointer' }}>Virement → Encaisser</button>
                </div>
              </div>
            );
          })}
        </div>
      </div>
      <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', padding: '10px', borderRadius: '10px', backgroundColor: '#f8fafc', border: '1px solid #e2e8f0' }}>
        <label style={{ fontSize: '11px', fontWeight: '700', color: '#1e293b' }}>
          Diagramme (Droite 1)
          <select value={optDiagrammeRight1} onChange={(e) => setOptDiagrammeRight1(e.target.value)} style={{ display: 'block', width: '100%', marginTop: '4px', padding: '6px', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '11px' }}>
            <option value="barres_annuelles">Diagramme : Cotisations par annee</option>
            <option value="camembert_modes">Diagramme : Especes / Cheque / Virement</option>
            <option value="tendance_recouvrement">Diagramme : Taux de recouvrement</option>
          </select>
        </label>
        <label style={{ fontSize: '11px', fontWeight: '700', color: '#1e293b' }}>
          Power BI (Droite 2)
          <select value={optPowerBIRight2} onChange={(e) => setOptPowerBIRight2(e.target.value)} style={{ display: 'block', width: '100%', marginTop: '4px', padding: '6px', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '11px' }}>
            <option value="modele_cotisations">Power BI : Jeu de donnees Cotisations</option>
            <option value="audit_transparence">Power BI : Piste d'audit & confirmations</option>
            <option value="rapprochement_bancaire">Power BI : Rapprochement RIB & virements</option>
          </select>
        </label>

  /* MUZIKI_COURRIER_MODAL_START */
  {courrierApercu && (
    <div
      style={{
        position: "fixed",
        inset: 0,
        backgroundColor: "rgba(15, 23, 42, 0.55)",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        padding: "16px",
        zIndex: 99999,
      }}
    >
      <div
        style={{
          backgroundColor: "#ffffff",
          color: "#0f172a",
          borderRadius: "12px",
          maxWidth: "620px",
          width: "100%",
          padding: "20px",
          boxShadow: "0 20px 45px rgba(15, 23, 42, 0.25)",
          border: "1px solid #cbd5e1",
        }}
      >
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "12px" }}>
          <div>
            <div style={{ fontSize: "12px", fontWeight: 700, textTransform: "uppercase", color: "#0369a1" }}>
              {courrierApercu.association} • {courrierApercu.date}
            </div>
            <div style={{ fontSize: "16px", fontWeight: 700 }}>
              Courrier officiel — {courrierApercu.destinataire}
            </div>
          </div>
          <button
            type="button"
            onClick={() => setCourrierApercu(null)}
            style={{
              padding: "6px 10px",
              borderRadius: "8px",
              border: "1px solid #cbd5e1",
              background: "#f8fafc",
              cursor: "pointer",
              fontWeight: 600,
            }}
          >
            Fermer
          </button>
        </div>

        <pre
          style={{
            whiteSpace: "pre-wrap",
            fontFamily: "inherit",
            backgroundColor: "#f8fafc",
            border: "1px solid #e2e8f0",
            borderRadius: "8px",
            padding: "14px",
            fontSize: "13.5px",
            lineHeight: 1.55,
            maxHeight: "55vh",
            overflowY: "auto",
            marginBottom: "14px",
          }}
        >
          {courrierApercu.courrierTexte || courrierApercu.message}
        </pre>

        <div style={{ display: "flex", gap: "8px", justifyContent: "flex-end", flexWrap: "wrap" }}>
          <button
            type="button"
            onClick={() => {
              try {
                navigator.clipboard?.writeText(courrierApercu.courrierTexte || courrierApercu.message || "");
              } catch (_) {}
            }}
            style={{
              padding: "8px 14px",
              borderRadius: "8px",
              border: "1px solid #0284c7",
              background: "#e0f2fe",
              color: "#0369a1",
              cursor: "pointer",
              fontWeight: 600,
            }}
          >
            Copier le courrier
          </button>
          <button
            type="button"
            onClick={() => {
              try {
                const win = window.open("", "_blank", "width=720,height=640");
                if (win) {
                  const safeText = String(courrierApercu.courrierTexte || courrierApercu.message || "")
                    .replace(/&/g, "&amp;")
                    .replace(/</g, "&lt;")
                    .replace(/>/g, "&gt;");
                  win.document.write(`<html><body style="font-family:Arial,sans-serif;padding:32px;line-height:1.6;"><pre style="white-space:pre-wrap;font-family:inherit;">${safeText}</pre></body></html>`);
                  win.document.close();
                  win.print();
                }
              } catch (_) {}
            }}
            style={{
              padding: "8px 14px",
              borderRadius: "8px",
              border: "none",
              background: "#0f172a",
              color: "#ffffff",
              cursor: "pointer",
              fontWeight: 600,
            }}
          >
            Imprimer / PDF
          </button>
        </div>
      </div>
    </div>
  )}
  /* MUZIKI_COURRIER_MODAL_END */

      </div>
    </div>
    <div style={{ marginTop: '10px', padding: '8px 10px', borderRadius: '8px', backgroundColor: '#f1f5f9', fontSize: '11px', color: '#334155' }}>
      <strong>Transparence active :</strong> Croise = <code>{optCroiseLeft1}</code> | Dynamique = <code>{optDynamiqueLeft2}</code> | Diagramme = <code>{optDiagrammeRight1}</code> | Power BI = <code>{optPowerBIRight2}</code> | Mouvements archives : <strong>{(historiqueCotisations || []).length}</strong>
    </div>
  </div>,
              <>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px', marginBottom: '10px' }}>
                  <div style={{ ...cardStyle, marginBottom: 0, backgroundColor: colors.tresorier.bg, borderColor: colors.tresorier.primary }}>
                    <p style={{ margin: 0, fontSize: '11px', color: colors.tresorier.text, fontWeight: '700' }}>
                      SOLDE TEMPS REEL
                    </p>
                    <p style={{ margin: '4px 0 0 0', fontSize: '17px', fontWeight: '800', color: '#065f46' }}>
                      {soldeCompte.toLocaleString()} ${deviseDefaut}
                    </p>
                  </div>
                  <div style={{ ...cardStyle, marginBottom: 0, backgroundColor: '#eff6ff', borderColor: '#60a5fa' }}>
                    <p style={{ margin: 0, fontSize: '11px', color: '#1d4ed8', fontWeight: '700' }}>
                      TOTAL COTISATIONS
                    </p>
                    <p style={{ margin: '4px 0 0 0', fontSize: '17px', fontWeight: '800', color: '#1e3a8a' }}>
                      {totalCotisationsGlobales.toLocaleString()} ${deviseDefaut}
                    </p>
                  </div>
                </div>

                <div style={{ display: 'flex', gap: '6px', marginBottom: '10px' }}>
                  <button
                    onClick={() => setFiltreStatut('tous')}
                    style={{
                      flex: 1,
                      padding: '7px',
                      borderRadius: '8px',
                      border: '1px solid #cbd5e1',
                      backgroundColor: filtreStatut === 'tous' ? '#1e293b' : '#ffffff',
                      color: filtreStatut === 'tous' ? '#ffffff' : '#334155',
                      fontSize: '12px',
                      fontWeight: '700',
                      cursor: 'pointer',
                    }}
                  >
                    Tous ({membres.length})
                  </button>
                  <button
                    onClick={() => setFiltreStatut('paye')}
                    style={{
                      flex: 1,
                      padding: '7px',
                      borderRadius: '8px',
                      border: '1px solid #a7f3d0',
                      backgroundColor: filtreStatut === 'paye' ? '#059669' : '#ecfdf5',
                      color: filtreStatut === 'paye' ? '#ffffff' : '#047857',
                      fontSize: '12px',
                      fontWeight: '700',
                      cursor: 'pointer',
                    }}
                  >
                    A jour ({membresAJour.length})
                  </button>
                  <button
                    onClick={() => setFiltreStatut('retard')}
                    style={{
                      flex: 1,
                      padding: '7px',
                      borderRadius: '8px',
                      border: '1px solid #fed7aa',
                      backgroundColor: filtreStatut === 'retard' ? '#ea580c' : '#fff7ed',
                      color: filtreStatut === 'retard' ? '#ffffff' : '#c2410c',
                      fontSize: '12px',
                      fontWeight: '700',
                      cursor: 'pointer',
                    }}
                  >
                    Non a jour ({membresNonAJour.length})
                  </button>
                </div>

                <input
                  placeholder="Filtrer dynamiquement par membre..."
                  value={recherche}
                  onChange={(e) => setRecherche(e.target.value)}
                  style={inputStyle}
                />

                <div style={cardStyle}>
                  <p style={{ margin: '0 0 8px 0', fontWeight: '800', fontSize: '14px', color: '#1e293b' }}>
                    Tableau dynamique des cotisations
                  </p>
                  <div style={{ overflowX: 'auto' }}>
                    <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '12px' }}>
                      <thead>
                        <tr style={{ backgroundColor: '#f1f5f9', color: '#334155', textAlign: 'left' }}>
                          <th style={{ padding: '7px 8px', borderBottom: '1px solid #cbd5e1' }}>Membre</th>
                          <th style={{ padding: '7px 8px', borderBottom: '1px solid #cbd5e1' }}>Mois cotises</th>
                          <th style={{ padding: '7px 8px', borderBottom: '1px solid #cbd5e1', textAlign: 'right' }}>
                            Total
                          </th>
                        </tr>
                      </thead>
                      <tbody>
                        {membresFiltresTresorerie.map((m, idx) => {
                          const moisMembre = getMoisMembre(m, idx);
                          const totalMembre = getTotalCotiseMembre(m, idx);
                          const estAJour = membreSelectionne?.statut === 'paye' || moisMembre.length > 0;
                          return (
                            <tr
                              key={m?.id ?? idx}
                              style={{
                                backgroundColor: estAJour ? '#f0fdf4' : '#fff7ed',
                                borderBottom: '1px solid #e2e8f0',
                              }}
                            >
                              <td style={{ padding: '7px 8px', fontWeight: '700', color: '#1e293b' }}>{getNomMembreSafe(m, idx, typeof overridesMembres !== 'undefined' ? overridesMembres : null)}</td>
                              <td style={{ padding: '7px 8px', color: '#334155' }}>
                                {moisMembre.length > 0
                                  ? `${moisMembre.length} (${moisMembre.join(', ')})`
                                  : '0 mois'}
                              </td>
                              <td
                                style={{
                                  padding: '7px 8px',
                                  textAlign: 'right',
                                  fontWeight: '800',
                                  color: estAJour ? '#047857' : '#c2410c',
                                }}
                              >
                                {totalMembre.toLocaleString()} ${deviseDefaut}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>

                <div style={cardStyle}>
                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      gap: '8px',
                      marginBottom: '8px',
                      flexWrap: 'wrap',
                    }}
                  >
                    <p style={{ margin: 0, fontWeight: '800', fontSize: '14px', color: '#1e293b' }}>
                      Tableau croise (Membre x Mois)
                    </p>
                    <select
                      value={filtreMoisCroise}
                      onChange={(e) => setFiltreMoisCroise(e.target.value)}
                      style={{
                        padding: '5px 8px',
                        borderRadius: '7px',
                        border: '1px solid #cbd5e1',
                        fontSize: '11px',
                        fontWeight: '700',
                        backgroundColor: '#f8fafc',
                      }}
                    >
                      <option value="tous">Tous les mois (Jan-Dec)</option>
                      {MOIS_LISTE.map((mois) => (
                        <option key={mois} value={mois}>
                          Mois : {mois}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div style={{ overflowX: 'auto' }}>
                    <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '11px' }}>
                      <thead>
                        <tr style={{ backgroundColor: '#0f172a', color: '#ffffff' }}>
                          <th style={{ padding: '6px', textAlign: 'left', position: 'sticky', left: 0, backgroundColor: '#0f172a' }}>
                            Membre
                          </th>
                          {(filtreMoisCroise === 'tous' ? MOIS_LISTE : [filtreMoisCroise]).map((mois) => (
                            <th key={mois} style={{ padding: '6px', textAlign: 'center' }}>
                              {mois}
                            </th>
                          ))}
                          <th style={{ padding: '6px', textAlign: 'right' }}>Total</th>
                        </tr>
                      </thead>
                      <tbody>
                        {membresFiltresTresorerie.map((m, idx) => {
                          const moisMembre = getMoisMembre(m, idx);
                          const totalMembre = getTotalCotiseMembre(m, idx);
                          const moisAffiches = filtreMoisCroise === 'tous' ? MOIS_LISTE : [filtreMoisCroise];
                          return (
                            <tr key={m?.id ?? idx} style={{ borderBottom: '1px solid #e2e8f0' }}>
                              <td
                                style={{
                                  padding: '6px',
                                  fontWeight: '700',
                                  color: '#1e293b',
                                  backgroundColor: '#ffffff',
                                  position: 'sticky',
                                  left: 0,
                                }}
                              >
                                {getNomMembreSafe(m, idx, typeof overridesMembres !== 'undefined' ? overridesMembres : null)}
                              </td>
                              {moisAffiches.map((mois) => {
                                const payeMois = moisMembre.includes(mois);
                                return (
                                  <td key={mois} style={{ padding: '4px', textAlign: 'center' }}>
                                    <button
                                      type="button"
                                      onClick={() => basculerMoisMembre(m, mois, idx)}
                                      style={{
                                        width: '100%',
                                        minWidth: '28px',
                                        padding: '4px',
                                        borderRadius: '5px',
                                        border: payeMois ? '1px solid #10b981' : '1px solid #fca5a5',
                                        backgroundColor: payeMois ? '#dcfce7' : '#fee2e2',
                                        color: payeMois ? '#065f46' : '#991b1b',
                                        fontWeight: '800',
                                        fontSize: '10px',
                                        cursor: 'pointer',
                                      }}
                                    >
                                      {payeMois ? 'OK' : '-'}
                                    </button>
                                  </td>
                                );
                              })}
                              <td style={{ padding: '6px', textAlign: 'right', fontWeight: '800', color: '#047857' }}>
                                {totalMembre.toLocaleString()}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>

                {membresFiltresTresorerie.map((m, idx) => {
                  const moisMembre = getMoisMembre(m, idx);
                  const totalMembre = getTotalCotiseMembre(m, idx);
                  const estAJour = membreSelectionne?.statut === 'paye' || moisMembre.length > 0;
                  return (
                    <div
                      key={m?.id ?? idx}
                      style={{
                        ...cardStyle,
                        borderLeft: `5px solid ${estAJour ? '#10b981' : '#f97316'}`,
                        borderColor: estAJour ? '#6ee7b7' : '#fdba74',
                        backgroundColor: estAJour ? '#f0fdf4' : '#fff7ed',
                      }}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '8px' }}>
                        <div>
                          <p style={{ fontWeight: '800', margin: 0, color: '#1e293b' }}>{getNomMembreSafe(m, idx, typeof overridesMembres !== 'undefined' ? overridesMembres : null)}</p>
                          <p
                            style={{
                              fontSize: '12px',
                              color: estAJour ? '#047857' : '#c2410c',
                              fontWeight: '700',
                              margin: '2px 0 0 0',
                            }}
                          >
                            {estAJour ? 'A JOUR' : 'NON A JOUR'} • Total : {totalMembre.toLocaleString()} ${deviseDefaut}
                          </p>
                          <p style={{ fontSize: '11px', color: '#475569', margin: '2px 0 0 0' }}>
                            Mois cotises ({moisMembre.length}) :{' '}
                            {moisMembre.length > 0 ? moisMembre.join(', ') : 'Aucun mois valide'}
                          </p>
                        </div>

                        <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                          <button
                            type="button"
                            onClick={(e) => ouvrirModaleContactMembre(m, e)}
                            style={{
                              padding: '6px 9px',
                              borderRadius: '7px',
                              backgroundColor: '#ffffff',
                              color: '#0f172a',
                              border: '1px solid #cbd5e1',
                              fontSize: '11px',
                              fontWeight: '700',
                              cursor: 'pointer',
                            }}
                          >
                            Contacter
                          </button>
                          <button
                            onClick={() => setEncaissementModal({ membreId: membreSelectionne?.id, membreNom: membreSelectionne?.nom, montant: String(COTISATION_MENSUELLE), annee: String(new Date().getFullYear()), mode: 'especes' })}
                            style={{
                              padding: '6px 9px',
                              borderRadius: '7px',
                              backgroundColor: colors.tresorier.primary,
                              color: 'white',
                              border: 'none',
                              fontSize: '11px',
                              fontWeight: '700',
                              cursor: 'pointer',
                            }}
                          >
                            Valider Especes
                          </button>
                        </div>
                      </div>

                      <div
                        style={{
                          display: 'flex',
                          gap: '8px',
                          marginTop: '12px',
                          paddingTop: '10px',
                          borderTop: '1px solid #cbd5e1',
                        }}
                      >
                        <button
                          onClick={() => imprimerEtatFinancierPdf(m, idx)}
                          style={{
                            flex: 1,
                            padding: '7px 10px',
                            borderRadius: '8px',
                            backgroundColor: '#ffffff',
                            color: '#1e293b',
                            border: '1px solid #cbd5e1',
                            fontSize: '12px',
                            fontWeight: '700',
                            cursor: 'pointer',
                          }}
                        >
                          Etat financier (PDF)
                        </button>
                        <button
                          onClick={() => envoyerEtatFinancierMail(m, idx)}
                          style={{
                            flex: 1,
                            padding: '7px 10px',
                            borderRadius: '8px',
                            backgroundColor: '#f8fafc',
                            color: '#0f172a',
                            border: '1px solid #cbd5e1',
                            fontSize: '12px',
                            fontWeight: '700',
                            cursor: 'pointer',
                          }}
                        >
                          Envoyer par mail
                        </button>
                      </div>
                    </div>
                  );
                })}
              </>
            )}

            {sousPage === 'prets' && (
              <>
                <h3 style={{ fontSize: '15px', color: '#1e293b', margin: '0 0 8px 0' }}>
                  Prets et dettes en cours ({prets.length}) — Total : {Number(totalPretsEnCours).toLocaleString()} ${deviseDefaut}
                </h3>
                {prets.length === 0 ? (
                  <div style={cardStyle}>
                    <p style={{ margin: 0, fontSize: '13px', color: '#64748b' }}>Aucune dette ni pret en cours.</p>
                  </div>
                ) : (
                  prets.map((p) => (
                    <div key={p.id} style={{ ...cardStyle, padding: '13px', borderLeft: '4px solid #f59e0b' }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                        <strong>{p.nom_membre}</strong>
                        <span style={{ fontWeight: '700', color: '#b45309' }}>
                          {Number(p.montant).toLocaleString()} ${deviseDefaut}
                        </span>
                      </div>
                      <p style={{ margin: '4px 0 0 0', fontSize: '12px', color: '#64748b' }}>
                        Motif : {p.motif} {p.date ? `• ${p.date}` : ''}
                      </p>
                    </div>
                  ))
                )}

                <form onSubmit={ajouterPret} style={cardStyle}>
                  <p style={{ fontWeight: '700', marginBottom: '10px', color: '#1e293b' }}>
                    Ajouter un pret / dette
                  </p>
                  <input
                    placeholder="Nom du membre"
                    value={pretNom}
                    onChange={(e) => setPretNom(e.target.value)}
                    style={inputStyle}
                    required
                  />
                  <input
                    placeholder="Montant (${deviseDefaut})"
                    type="number"
                    value={pretMontant}
                    onChange={(e) => setPretMontant(e.target.value)}
                    style={inputStyle}
                    required
                  />
                  <input
                    placeholder="Motif"
                    value={pretMotif}
                    onChange={(e) => setPretMotif(e.target.value)}
                    style={inputStyle}
                    required
                  />
                  <button type="submit" style={btnPrimary('#1e293b')}>
                    Enregistrer le pret / dette
                  </button>
                </form>

                <form onSubmit={ajouterDepense} style={cardStyle}>
                  <p style={{ fontWeight: '700', marginBottom: '10px', color: '#1e293b' }}>
                    Enregistrer une depense ({Number(totalDepensesEnCours).toLocaleString()} ${deviseDefaut})
                  </p>
                  <input
                    placeholder="Motif"
                    value={depMotif}
                    onChange={(e) => setDepMotif(e.target.value)}
                    style={inputStyle}
                    required
                  />
                  <input
                    placeholder="Montant (${deviseDefaut})"
                    type="number"
                    value={depMontant}
                    onChange={(e) => setDepMontant(e.target.value)}
                    style={inputStyle}
                    required
                  />
                  <button type="submit" style={btnPrimary('#dc2626')}>
                    Deduire de la caisse
                  </button>
                </form>

                {depenses.map((d) => (
                  <div key={d.id} style={{ ...cardStyle, padding: '12px' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                      <span style={{ fontSize: '13px', fontWeight: '600' }}>{d.motif}</span>
                      <span style={{ fontSize: '13px', fontWeight: '700', color: '#dc2626' }}>
                        -{Number(d.montant).toLocaleString()} ${deviseDefaut}
                      </span>
                    </div>
                  </div>
                ))}
              </>
            )}

            {sousPage === 'banque_rapport' && (
              <>
                <div style={cardStyle}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px' }}>
                    <div>
                      <p style={{ margin: 0, fontWeight: '800', fontSize: '14px', color: '#1e293b' }}>
                        Liaison bancaire (optionnelle)
                      </p>
                      <p style={{ margin: '2px 0 0 0', fontSize: '11px', color: '#64748b' }}>
                        Suivi des mouvements en temps reel et notifications
                      </p>
                    </div>
                    <span
                      style={{
                        padding: '4px 9px',
                        borderRadius: '999px',
                        fontSize: '11px',
                        fontWeight: '800',
                        backgroundColor: banqueReliee ? '#dcfce7' : '#f1f5f9',
                        color: banqueReliee ? '#047857' : '#475569',
                      }}
                    >
                      {banqueReliee ? 'CONNECTEE' : 'NON RELIEE'}
                    </span>
                  </div>

                  <input
                    placeholder="Nom de la banque (ex: Rawbank, BCDC, Caisse...)"
                    value={banqueNom}
                    onChange={(e) => setBanqueNom(e.target.value)}
                    style={inputStyle}
                  />
                  <input
                    placeholder="Reference / IBAN / Numero de compte (optionnel)"
                    value={banqueIban}
                    onChange={(e) => setBanqueIban(e.target.value)}
                    style={inputStyle}
                  />

                  <div style={{ display: 'flex', gap: '8px' }}>
                    <button
                      type="button"
                      onClick={toggleLiaisonBancaire}
                      style={{
                        ...btnPrimary(banqueReliee ? '#dc2626' : '#0369a1'),
                        flex: 1,
                        marginBottom: 0,
                      }}
                    >
                      {banqueReliee ? 'Desactiver la liaison' : 'Relier a la banque'}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        chargerDonnees();
                        ajouterNotificationBanque(
                          `Verification manuelle : solde ${soldeCompte.toLocaleString()} ${deviseDefaut}.`
                        );
                        showToast('Mouvements synchronises');
                      }}
                      style={{
                        padding: '11px 12px',
                        borderRadius: '10px',
                        border: '1px solid #cbd5e1',
                        backgroundColor: '#f8fafc',
                        fontWeight: '700',
                        fontSize: '12px',
                        cursor: 'pointer',
                      }}
                    >
                      Actualiser
                    </button>
                  </div>
                </div>

                <div style={cardStyle}>
                  <p style={{ margin: '0 0 8px 0', fontWeight: '800', fontSize: '14px', color: '#1e293b' }}>
                    Notifications temps reel ({notificationsBanque.length})
                  </p>
                  {notificationsBanque.map((n) => (
                    <div
                      key={n.id}
                      style={{
                        padding: '8px 10px',
                        borderRadius: '8px',
                        backgroundColor: '#f8fafc',
                        border: '1px solid #e2e8f0',
                        marginBottom: '6px',
                        fontSize: '12px',
                      }}
                    >
                      <strong style={{ color: '#0369a1' }}>[{n.heure}]</strong>{' '}
                      <span style={{ color: '#1e293b' }}>{n.texte}</span>
                    </div>
                  ))}
                </div>

                <div style={cardStyle}>
                  <p style={{ margin: '0 0 10px 0', fontWeight: '800', fontSize: '14px', color: '#1e293b' }}>
                    Rapport financier avant reunion
                  </p>
                  <input
                    placeholder="Titre de la reunion"
                    value={titreReunion}
                    onChange={(e) => setTitreReunion(e.target.value)}
                    style={inputStyle}
                  />
                  <input
                    type="date"
                    value={dateReunion}
                    onChange={(e) => setDateReunion(e.target.value)}
                    style={inputStyle}
                  />
                  <textarea
                    placeholder="Point d attention / observations pour la reunion (optionnel)..."
                    value={noteReunion}
                    onChange={(e) => setNoteReunion(e.target.value)}
                    style={{ ...inputStyle, height: '65px' }}
                  />

                  <div style={{ display: 'flex', gap: '8px' }}>
                    <button
                      type="button"
                      onClick={imprimerRapportReunion}
                      style={{
                        ...btnPrimary('#1e293b'),
                        flex: 1,
                        marginBottom: 0,
                      }}
                    >
                      Imprimer le rapport
                    </button>
                    <button
                      type="button"
                      onClick={envoyerRapportWhatsApp}
                      style={{
                        ...btnPrimary('#16a34a'),
                        flex: 1,
                        marginBottom: 0,
                      }}
                    >
                      Envoyer sur WhatsApp
                    </button>
                  </div>
                </div>
              </>
            )}
          </>
        )}

        {/* MENU SECRETAIRE */}
        {vue === 'secretaire' && (
          <>
            <div style={{ display: 'flex', gap: '6px', marginBottom: '14px', flexWrap: 'wrap' }}>
              <button
                onClick={() => naviguer('secretaire', 'odj_pv')}
                style={{
                  ...btnPrimary(colors.secretaire.primary),
                  flex: 1,
                  minWidth: '95px',
                  marginBottom: 0,
                  opacity: sousPage === 'odj_pv' ? 1 : 0.65,
                  fontSize: '11px',
                  padding: '9px 6px',
                }}
              >
                ODJ &amp; PV Ant.
              </button>
              <button
                onClick={() => naviguer('secretaire', 'membres')}
                style={{
                  ...btnPrimary('#334155'),
                  flex: 1,
                  minWidth: '85px',
                  marginBottom: 0,
                  opacity: sousPage === 'membres' ? 1 : 0.65,
                  fontSize: '11px',
                  padding: '9px 6px',
                }}
              >
                Membres
              </button>
              <button
                onClick={() => naviguer('secretaire', 'docs')}
                style={{
                  ...btnPrimary('#0f766e'),
                  flex: 1,
                  minWidth: '85px',
                  marginBottom: 0,
                  opacity: sousPage === 'docs' ? 1 : 0.65,
                  fontSize: '11px',
                  padding: '9px 6px',
                }}
              >
                Publier Doc
              </button>
            </div>

            {sousPage === 'odj_pv' && (
              <>
                <h3 style={{ fontSize: '15px', color: '#1e293b', margin: '0 0 8px 0' }}>
                  Ordres du jour ({ordresDuJour.length})
                </h3>
                {ordresDuJour.length === 0 ? (
                  <div style={cardStyle}>
                    <p style={{ margin: 0, fontSize: '13px', color: '#64748b' }}>Aucun ordre du jour enregistre.</p>
                  </div>
                ) : (
                  ordresDuJour.map((odj) => (
                    <div key={odj.id} style={{ ...cardStyle, borderLeft: `4px solid ${colors.secretaire.primary}` }}>
                      <p style={{ margin: '0 0 4px 0', fontWeight: '700', fontSize: '15px', color: '#1e293b' }}>
                        {odj.titre}
                      </p>
                      {odj.date_evenement && (
                        <p style={{ margin: '0 0 8px 0', fontSize: '12px', color: '#64748b' }}>
                          Date : {odj.date_evenement}
                        </p>
                      )}
                      <p style={{ margin: '0 0 10px 0', fontSize: '13px', color: '#334155', whiteSpace: 'pre-line' }}>
                        {odj.contenu}
                      </p>
                      <button
                        onClick={() => imprimerDocument(odj)}
                        style={{
                          padding: '7px 12px',
                          borderRadius: '8px',
                          backgroundColor: colors.secretaire.bg,
                          color: colors.secretaire.text,
                          border: `1px solid ${colors.secretaire.primary}`,
                          fontSize: '12px',
                          fontWeight: '700',
                          cursor: 'pointer',
                        }}
                      >
                        Imprimer l ordre du jour
                      </button>
                    </div>
                  ))
                )}

                <h3 style={{ fontSize: '15px', color: '#1e293b', margin: '14px 0 8px 0' }}>
                  Proces-verbaux des reunions anterieures ({comptesRendus.length})
                </h3>
                {comptesRendus.length === 0 ? (
                  <div style={cardStyle}>
                    <p style={{ margin: 0, fontSize: '13px', color: '#64748b' }}>Aucun proces-verbal anterieur.</p>
                  </div>
                ) : (
                  comptesRendus.map((pv) => (
                    <div key={pv.id} style={{ ...cardStyle, borderLeft: '4px solid #0f766e' }}>
                      <p style={{ margin: '0 0 4px 0', fontWeight: '700', fontSize: '15px', color: '#1e293b' }}>
                        {pv.titre}
                      </p>
                      {pv.date_evenement && (
                        <p style={{ margin: '0 0 8px 0', fontSize: '12px', color: '#64748b' }}>
                          Reunion du : {pv.date_evenement}
                        </p>
                      )}
                      <p style={{ margin: '0 0 10px 0', fontSize: '13px', color: '#334155', whiteSpace: 'pre-line' }}>
                        {pv.contenu}
                      </p>
                      <button
                        onClick={() => imprimerDocument(pv)}
                        style={{
                          padding: '7px 12px',
                          borderRadius: '8px',
                          backgroundColor: '#f0fdfa',
                          color: '#0f766e',
                          border: '1px solid #99f6e4',
                          fontSize: '12px',
                          fontWeight: '700',
                          cursor: 'pointer',
                        }}
                      >
                        Imprimer le proces-verbal
                      </button>
                    </div>
                  ))
                )}
              </>
            )}

            {sousPage === 'membres' &&
              (!membreSelectionne ? (
                <>
                  <form onSubmit={ajouterMembre} style={cardStyle}>
                    <p style={{ fontWeight: '700', marginBottom: '12px', color: colors.secretaire.text }}>
                      Ajouter un membre
                    </p>
                    <input
                      placeholder="nom *"
                      value={nom}
                      onChange={(e) => setNom(e.target.value)}
                      style={inputStyle}
                      required
                    />
                    <input
                      placeholder="Prénom"
                      value={prenom}
                      onChange={(e) => setPrenom(e.target.value)}
                      style={inputStyle}
                    />
                    <input
                      placeholder="Telephone"
                      value={telephone}
                      onChange={(e) => setTelephone(e.target.value)}
                      style={inputStyle}
                    />
                    <input
                      placeholder="Email"
                      type="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      style={inputStyle}
                    />
                    <input
                      placeholder="Adresse"
                      value={adresse}
                      onChange={(e) => setAdresse(e.target.value)}
                      style={inputStyle}
                    />
                    <div
                      style={{
                        padding: '10px',
                        backgroundColor: '#f8fafc',
                        borderRadius: '8px',
                        border: '1px solid #e2e8f0',
                        marginBottom: '10px',
                      }}
                    >
                      <input
                        placeholder="Nom du conjoint"
                        value={nomConjoint}
                        onChange={(e) => setNomConjoint(e.target.value)}
                        style={inputStyle}
                      />
                      <input
                        placeholder="Noms des enfants (virgules)"
                        value={nomsEnfants}
                        onChange={(e) => setNomsEnfants(e.target.value)}
                        style={inputStyle}
                      />
                      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px' }}>
                        <input
                          placeholder="Nom du pere"
                          value={nomPere}
                          onChange={(e) => setNomPere(e.target.value)}
                          style={inputStyle}
                        />
                        <input
                          placeholder="Nom de la mere"
                          value={nomMere}
                          onChange={(e) => setNomMere(e.target.value)}
                          style={inputStyle}
                        />
                      </div>
                      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px', marginTop: '8px' }}>
                        <input
                          placeholder="Prénom du père"
                          value={prenomPere}
                          onChange={(e) => setPrenomPere(e.target.value)}
                          style={inputStyle}
                        />
                        <input
                          placeholder="Prénom de la mère"
                          value={prenomMere}
                          onChange={(e) => setPrenomMere(e.target.value)}
                          style={inputStyle}
                        />
                      </div>
                      <div style={{ marginTop: '8px' }}>
                        <input type="text" placeholder="Noms et prenoms des freres et soeurs (ex. : Bihemi Paul, Bihemi Jeanne)" value={typeof freresSoeurs !== "undefined" ? freresSoeurs : ""} onChange={(e) => typeof setFreresSoeurs === "function" && setFreresSoeurs(e.target.value)} style={typeof inputStyle !== "undefined" ? inputStyle : { width: "100%", padding: "10px", borderRadius: "10px", border: "1px solid #cbd5e1" }} />
                      </div>
                    </div>
                    <button type="submit" style={btnPrimary('#1e293b')}>
                      Enregistrer
                    </button>
                  </form>

                  <input
                    placeholder="Rechercher un membre..."
                    value={recherche}
                    onChange={(e) => setRecherche(e.target.value)}
                    style={inputStyle}
                  />

                  {membres
                    .filter((m) => {
                      const nomM = (m?.nom || '').trim().toLowerCase();
                      if (!nomM || ['marie kabila', 'jean mukendi', 'sylvie ngoy'].includes(nomM)) return false;
                      const estRetire = (membresRetires || []).some(
                        (r) =>
                          (r?.id !== undefined && m?.id !== undefined && String(r.id) === String(m.id)) ||
                          ((r?.nom || '').trim().toLowerCase() !== '' &&
                            (r?.nom || '').trim().toLowerCase() === nomM)
                      );
                      if (estRetire) return false;
                      return (m.nom || '').toLowerCase().includes(recherche.toLowerCase());
                    })
                    .map((m, idx) => {
                      const detteM = getTotalPretsDuMembre(m?.nom);
                      return (
                        <div
                          key={m?.id ?? idx}
                          onClick={() => setMembreSelectionne(m)}
                          style={{ ...cardStyle, padding: '13px', cursor: 'pointer' }}
                        >
                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '8px' }}>
                            <div>
                              <p style={{ fontWeight: '700', margin: 0, color: '#1e293b' }}>{getNomMembreSafe(m, idx, typeof overridesMembres !== 'undefined' ? overridesMembres : null)}</p>
                              <p
                                style={{
                                  fontSize: '12px',
                                  color: m?.statut === 'paye' ? '#059669' : '#ea580c',
                                  fontWeight: '600',
                                  margin: '2px 0 0 0',
                                }}
                              >
                                {m?.statut === 'paye' ? 'A JOUR' : 'NON A JOUR'}
                                {detteM > 0 ? ` • Dette : ${detteM.toLocaleString()} ${deviseDefaut}` : ''}
                              </p>
                              {(m?.telephone || m?.email) && (
                                <p style={{ fontSize: '11px', color: '#64748b', margin: '2px 0 0 0' }}>
                                  {m?.telephone || ''} {m?.telephone && m?.email ? '• ' : ''}
                                  {m?.email || ''}
                                </p>
                              )}
                            </div>

                            <div style={{ display: 'flex', gap: '5px', flexWrap: 'wrap', justifyContent: 'flex-end' }}>
                              <button
                                type="button"
                                onClick={(e) => ouvrirModaleEditionMembre(m, e)}
                                style={{
                                  padding: '6px 9px',
                                  borderRadius: '8px',
                                  backgroundColor: '#eff6ff',
                                  color: '#1d4ed8',
                                  border: '1px solid #bfdbfe',
                                  fontSize: '11px',
                                  fontWeight: '700',
                                  cursor: 'pointer',
                                }}
                              >
                                Modifier
                              </button>
                              <button
                                type="button"
                                onClick={(e) => ouvrirModaleContactMembre(m, e)}
                                style={{
                                  padding: '6px 9px',
                                  borderRadius: '8px',
                                  backgroundColor: '#ecfdf5',
                                  color: '#047857',
                                  border: '1px solid #a7f3d0',
                                  fontSize: '11px',
                                  fontWeight: '700',
                                  cursor: 'pointer',
                                }}
                              >
                                Contacter
                              </button>
                              <button
                                type="button"
                                onClick={(e) => ouvrirModaleRetrait(m, e)}
                                style={{
                                  padding: '6px 9px',
                                  borderRadius: '8px',
                                  backgroundColor: '#fef2f2',
                                  color: '#dc2626',
                                  border: '1px solid #fecaca',
                                  fontSize: '11px',
                                  fontWeight: '700',
                                  cursor: 'pointer',
                                }}
                              >
                                Retirer (motif)
                              </button>
                            </div>
                          </div>
                        </div>
                      );
                    })}

                  {membresRetires.length > 0 && (
                    <div style={{ ...cardStyle, borderLeft: '4px solid #dc2626' }}>
                      <p style={{ margin: '0 0 8px 0', fontWeight: '800', fontSize: '13px', color: '#991b1b' }}>
                        Archives ex-membres (2 ans) ({membresRetires.length})
                      </p>
                      {membresRetires.map((r, i) => (
                        <div
                          key={`${r.id}-${i}`}
                          style={{
                            fontSize: '12px',
                            marginBottom: '6px',
                            paddingBottom: '6px',
                            borderBottom: '1px solid #f1f5f9',
                            color: '#334155',
                          }}
                        >
                          <strong>{r.nom}</strong> — <span>{r.motif}</span>
                          {r.detail ? ` (${r.detail})` : ''}
                          {r.detteMontant > 0 ? ` — Dette tracee : ${Number(r.detteMontant).toLocaleString()} ${deviseDefaut}` : ''} •{' '}
                          <span style={{ color: '#64748b' }}>Retire le {r.date} (archive 2 ans)</span>
                        </div>
                      ))}
                    </div>
                  )}
                </>
              ) : (
                <div style={cardStyle}>
                  <h2 style={{ margin: 0, fontSize: '20px', color: '#1e293b' }}>{membreSelectionne.nom}</h2>
                  <p style={{ fontSize: '11px', fontWeight: '700', color: '#4338CA', margin: '4px 0 0 0' }}>
                    ID Pass Numérique : {genererBadgeNumerique(membreSelectionne)}
                  </p>
                  {membreSelectionne.telephone && (
                    <p style={{ fontSize: '13px', color: '#475569', margin: '8px 0 0 0' }}>
                      Tel : {membreSelectionne.telephone}
                    </p>
                  )}
                  {membreSelectionne.email && (
                    <p style={{ fontSize: '13px', color: '#475569', margin: '4px 0 0 0' }}>
                      Email : {membreSelectionne.email}
                    </p>
                  )}
                  {membreSelectionne.adresse && (
                    <p style={{ fontSize: '13px', color: '#475569', margin: '4px 0 0 0' }}>
                      Adresse : {membreSelectionne.adresse}
                    </p>
                  )}
                  <div style={{ display: 'flex', gap: '8px', marginTop: '14px' }}>
                    <button
                      type="button"
                      onClick={(e) => ouvrirModaleEditionMembre(membreSelectionne, e)}
                      style={{
                        flex: 1,
                        padding: '10px',
                        borderRadius: '8px',
                        backgroundColor: '#eff6ff',
                        color: '#1d4ed8',
                        border: '1px solid #bfdbfe',
                        fontWeight: '700',
                        cursor: 'pointer',
                      }}
                    >
                      Modifier
                    </button>
                    <button
                      type="button"
                      onClick={(e) => ouvrirModaleContactMembre(membreSelectionne, e)}
                      style={{
                        flex: 1,
                        padding: '10px',
                        borderRadius: '8px',
                        backgroundColor: '#ecfdf5',
                        color: '#047857',
                        border: '1px solid #a7f3d0',
                        fontWeight: '700',
                        cursor: 'pointer',
                      }}
                    >
                      Contacter
                    </button>
                  </div>
                  <div style={{ marginTop: '12px' }}>
                    <button
                      type="button"
                      onClick={(e) => ouvrirModaleRetrait(membreSelectionne, e)}
                      style={{
                        width: '100%',
                        padding: '11px',
                        borderRadius: '8px',
                        backgroundColor: '#fef2f2',
                        color: '#dc2626',
                        border: '1px solid #fecaca',
                        fontWeight: '700',
                        cursor: 'pointer',
                      }}
                    >
                      Retirer le membre (Demission / Radiation / Suspension / Deces)
                    </button>
                  </div>
                </div>
              ))}

            {sousPage === 'docs' && (
              <>
                <form onSubmit={ajouterDoc} style={cardStyle}>
                  <p style={{ fontWeight: '700', marginBottom: '12px', color: colors.secretaire.text }}>
                    Publier un document (ODJ / Proces-verbal / Activite)
                  </p>
                  <input
                    placeholder="Titre"
                    value={docTitre}
                    onChange={(e) => setDocTitre(e.target.value)}
                    style={inputStyle}
                    required
                  />
                  <select value={docType} onChange={(e) => setDocType(e.target.value)} style={inputStyle}>
                    <option value="ordre_du_jour">Ordre du jour</option>
                    <option value="compte_rendu">Proces-verbal / Compte rendu</option>
                    <option value="activite">Activite / Fete</option>
                  </select>
                  <input
                    type="date"
                    value={docDate}
                    onChange={(e) => setDocDate(e.target.value)}
                    style={inputStyle}
                    required
                  />
                  <textarea
                    placeholder="Contenu..."
                    value={docContenu}
                    onChange={(e) => setDocContenu(e.target.value)}
                    style={{ ...inputStyle, height: '80px' }}
                    required
                  />
                  <button type="submit" style={btnPrimary(colors.secretaire.primary)}>
                    Publier
                  </button>
                </form>

                {docs.map((d) => (
                  <div key={d.id} style={{ ...cardStyle, borderLeft: `4px solid ${colors.secretaire.primary}` }}>
                    <span
                      style={{
                        fontSize: '11px',
                        backgroundColor: colors.secretaire.bg,
                        color: colors.secretaire.text,
                        padding: '2px 8px',
                        borderRadius: '10px',
                        fontWeight: '700',
                      }}
                    >
                      {(d.type_doc || '').toUpperCase()}
                    </span>
                    <p style={{ fontWeight: '700', margin: '8px 0 4px 0', fontSize: '15px' }}>{d.titre}</p>
                    {d.date_evenement && (
                      <p style={{ fontSize: '12px', color: '#64748b', margin: '0 0 6px 0' }}>
                        Date : {d.date_evenement}
                      </p>
                    )}
                    <p style={{ fontSize: '13px', color: '#475569', margin: '0 0 10px 0' }}>{d.contenu}</p>
                    <button
                      onClick={() => imprimerDocument(d)}
                      style={{
                        padding: '6px 12px',
                        borderRadius: '8px',
                        backgroundColor: '#f8fafc',
                        color: '#1e293b',
                        border: '1px solid #cbd5e1',
                        fontSize: '12px',
                        fontWeight: '700',
                        cursor: 'pointer',
                      }}
                    >
                      Imprimer
                    </button>
                  </div>
                ))}
              </>
            )}
          </>
        )}
      </main>

      {/* MODALE MODIFIER MEMBRE */}
      {membreAEditer && (
        <div
          style={{
            position: 'fixed',
            top: 0,
            left: 0,
            right: 0,
            bottom: 0,
            backgroundColor: 'rgba(15,23,42,0.65)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 75,
            padding: '16px',
          }}
        >
          <form
            onSubmit={sauvegarderEditionMembre}
            style={{
              backgroundColor: 'white',
              borderRadius: '16px',
              padding: '20px',
              width: '100%',
              maxWidth: '400px',
              maxHeight: '88vh',
              overflowY: 'auto',
            }}
          >
            <h2 style={{ margin: '0 0 10px 0', fontSize: '18px', color: '#1e293b' }}>
              Modifier le membre
            </h2>
            <input
              placeholder="Nom complet *"
              value={formEdit.nom}
              onChange={(e) => setFormEdit({ ...formEdit, nom: e.target.value })}
              style={inputStyle}
              required
            />
            <input
              placeholder="Telephone"
              value={formEdit.telephone}
              onChange={(e) => setFormEdit({ ...formEdit, telephone: e.target.value })}
              style={inputStyle}
            />
            <input
              placeholder="Email"
              type="email"
              value={formEdit.email}
              onChange={(e) => setFormEdit({ ...formEdit, email: e.target.value })}
              style={inputStyle}
            />
            <input
              placeholder="Adresse"
              value={formEdit.adresse}
              onChange={(e) => setFormEdit({ ...formEdit, adresse: e.target.value })}
              style={inputStyle}
            />
            <input
              placeholder="Nom du conjoint"
              value={formEdit.nom_conjoint}
              onChange={(e) => setFormEdit({ ...formEdit, nom_conjoint: e.target.value })}
              style={inputStyle}
            />
            <input
              placeholder="Noms des enfants"
              value={formEdit.noms_enfants}
              onChange={(e) => setFormEdit({ ...formEdit, noms_enfants: e.target.value })}
              style={inputStyle}
            />
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px' }}>
              <input
                placeholder="Nom du pere"
                value={formEdit.nom_pere}
                onChange={(e) => setFormEdit({ ...formEdit, nom_pere: e.target.value })}
                style={inputStyle}
              />
              <input
                placeholder="Nom de la mere"
                value={formEdit.nom_mere}
                onChange={(e) => setFormEdit({ ...formEdit, nom_mere: e.target.value })}
                style={inputStyle}
              />
            </div>


{/* MUZIKI_EDIT_ALL_FIELDS_START */}
{(() => {
  const candidats = [
    typeof membreEnEdition !== "undefined" ? membreEnEdition : null,
    typeof membreModif !== "undefined" ? membreModif : null,
    typeof membreEdition !== "undefined" ? membreEdition : null,
    typeof editMembre !== "undefined" ? editMembre : null,
    typeof membreSelectionne !== "undefined" ? membreSelectionne : null,
  ].filter((x) => x && typeof x === "object");

  let cur = candidats[0] || {};
  try {
    const rawLoc = localStorage.getItem("muziki_membres_locaux");
    if (rawLoc) {
      const arrLoc = JSON.parse(rawLoc);
      if (Array.isArray(arrLoc) && arrLoc.length > 0) {
        const matchLoc = arrLoc.find(
          (m) =>
            (cur.id && String(m?.id) === String(cur.id)) ||
            (cur.nom && String(m?.nom || "").trim().toLowerCase() === String(cur.nom || "").trim().toLowerCase()) ||
            (cur.email && String(m?.email || "").trim().toLowerCase() === String(cur.email || "").trim().toLowerCase())
        ) || arrLoc[0];
        if (matchLoc && typeof matchLoc === "object") {
          cur = { ...matchLoc, ...cur };
        }
      }
    }
  } catch (_) {}

  const setters = [
    typeof setMembreEnEdition === "function" ? setMembreEnEdition : null,
    typeof setMembreModif === "function" ? setMembreModif : null,
    typeof setMembreEdition === "function" ? setMembreEdition : null,
    typeof setEditMembre === "function" ? setEditMembre : null,
    typeof setMembreSelectionne === "function" ? setMembreSelectionne : null,
  ].filter(Boolean);

  const updateField = (field, val) => {
    const nextObj = { ...cur, [field]: val };
    setters.forEach((fn) => {
      try {
        fn((prev) => (prev && typeof prev === "object" ? { ...prev, [field]: val } : nextObj));
      } catch (_) {}
    });

    if (typeof setMembres === "function") {
      setMembres((prev) =>
        Array.isArray(prev)
          ? prev.map((m) => {
              const sameId = cur.id && String(m?.id) === String(cur.id);
              const sameNom = cur.nom && String(m?.nom || "").trim().toLowerCase() === String(cur.nom || "").trim().toLowerCase();
              return sameId || sameNom ? { ...m, [field]: val } : m;
            })
          : prev
      );
    }

    try {
      const rawLoc = localStorage.getItem("muziki_membres_locaux");
      if (rawLoc) {
        const arrLoc = JSON.parse(rawLoc);
        if (Array.isArray(arrLoc)) {
          const majLoc = arrLoc.map((m) => {
            const sameId = cur.id && String(m?.id) === String(cur.id);
            const sameNom = cur.nom && String(m?.nom || "").trim().toLowerCase() === String(cur.nom || "").trim().toLowerCase();
            return sameId || sameNom ? { ...m, [field]: val } : m;
          });
          localStorage.setItem("muziki_membres_locaux", JSON.stringify(majLoc));
        }
      }
    } catch (_) {}
  };

  const baseInputStyle =
    typeof inputStyle !== "undefined"
      ? inputStyle
      : { width: "100%", padding: "10px", borderRadius: "10px", border: "1px solid #cbd5e1" };

  return (
    <div style={{ display: "grid", gap: "8px", marginBottom: "10px" }}>
      <div>
        <label style={{ display: "block", fontSize: "11px", fontWeight: "700", color: "#475569", marginBottom: "3px" }}>
          Prenom
        </label>
        <input
          type="text"
          placeholder="Prenom du membre"
          value={cur.prenom || ""}
          onChange={(e) => updateField("prenom", e.target.value)}
          style={baseInputStyle}
        />
      </div>

      <div>
        <label style={{ display: "block", fontSize: "11px", fontWeight: "700", color: "#475569", marginBottom: "3px" }}>
          Prenoms des parents (Pere / Mere)
        </label>
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "8px" }}>
          <input
            type="text"
            placeholder="Prenom du pere"
            value={cur.prenomPere || ""}
            onChange={(e) => updateField("prenomPere", e.target.value)}
            style={baseInputStyle}
          />
          <input
            type="text"
            placeholder="Prenom de la mere"
            value={cur.prenomMere || ""}
            onChange={(e) => updateField("prenomMere", e.target.value)}
            style={baseInputStyle}
          />
        </div>
      </div>

      <div>
        <label style={{ display: "block", fontSize: "11px", fontWeight: "700", color: "#475569", marginBottom: "3px" }}>
          Freres et soeurs (noms et prenoms)
        </label>
        <input
          type="text"
          placeholder="Noms et prenoms des freres et soeurs (ex. : Bihemi Paul, Bihemi Jeanne)"
          value={cur.freresSoeurs || ""}
          onChange={(e) => updateField("freresSoeurs", e.target.value)}
          style={baseInputStyle}
        />
      </div>
    </div>
  );
})()}
{/* MUZIKI_EDIT_ALL_FIELDS_END */}

<button type="submit" style={btnPrimary('#1d4ed8')}>
              Enregistrer les modifications
            </button>
            <button
              type="button"
              onClick={() => setMembreAEditer(null)}
              style={{
                width: '100%',
                background: 'transparent',
                border: 'none',
                padding: '8px',
                color: '#64748b',
                fontWeight: '600',
                cursor: 'pointer',
              }}
            >
              Annuler
            </button>
          </form>
        </div>
      )}

      {/* MODALE CONTACTER MEMBRE + PASS NUMERIQUE */}
      {membreAContacter && (
        <div
          style={{
            position: 'fixed',
            top: 0,
            left: 0,
            right: 0,
            bottom: 0,
            backgroundColor: 'rgba(15,23,42,0.65)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 75,
            padding: '16px',
          }}
        >
          <div
            style={{
              backgroundColor: 'white',
              borderRadius: '16px',
              padding: '20px',
              width: '100%',
              maxWidth: '400px',
              maxHeight: '88vh',
              overflowY: 'auto',
            }}
          >
            <h2 style={{ margin: '0 0 4px 0', fontSize: '18px', color: '#1e293b' }}>
              Contacter {membreAContacter.nom}
            </h2>
            <p style={{ margin: '0 0 10px 0', fontSize: '11px', fontWeight: '700', color: '#047857' }}>
              Pass Numérique : {genererBadgeNumerique(membreAContacter)}
            </p>

            <div style={{ display: 'flex', gap: '8px', marginBottom: '12px', flexWrap: 'wrap' }}>
              {membreAContacter.telephone ? (
                <a
                  href={`tel:${nettoyerTelephonePourLien(membreAContacter.telephone)}`}
                  style={{
                    flex: 1,
                    padding: '9px',
                    borderRadius: '9px',
                    backgroundColor: '#ecfdf5',
                    color: '#047857',
                    border: '1px solid #a7f3d0',
                    fontSize: '12px',
                    fontWeight: '700',
                    textDecoration: 'none',
                    textAlign: 'center',
                  }}
                >
                  Appeler ({membreAContacter.telephone})
                </a>
              ) : (
                <button
                  type="button"
                  onClick={() => showToast('Aucun numero enregistre')}
                  style={{
                    flex: 1,
                    padding: '9px',
                    borderRadius: '9px',
                    backgroundColor: '#f1f5f9',
                    color: '#94a3b8',
                    border: '1px solid #e2e8f0',
                    fontSize: '12px',
                    fontWeight: '700',
                    cursor: 'pointer',
                  }}
                >
                  Tel absent
                </button>
              )}

              {membreAContacter.email ? (
                <a
                  href={`mailto:${membreAContacter.email}?subject=${encodeURIComponent(
                    `Muziki - Message pour ${membreAContacter.nom}`
                  )}&body=${encodeURIComponent(construireMessageContact(membreAContacter))}`}
                  style={{
                    flex: 1,
                    padding: '9px',
                    borderRadius: '9px',
                    backgroundColor: '#eff6ff',
                    color: '#1d4ed8',
                    border: '1px solid #bfdbfe',
                    fontSize: '12px',
                    fontWeight: '700',
                    textDecoration: 'none',
                    textAlign: 'center',
                  }}
                >
                  E-mail
                </a>
              ) : (
                <button
                  type="button"
                  onClick={() => showToast('Aucun e-mail enregistre')}
                  style={{
                    flex: 1,
                    padding: '9px',
                    borderRadius: '9px',
                    backgroundColor: '#f1f5f9',
                    color: '#94a3b8',
                    border: '1px solid #e2e8f0',
                    fontSize: '12px',
                    fontWeight: '700',
                    cursor: 'pointer',
                  }}
                >
                  Mail absent
                </button>
              )}
            </div>

            <label style={{ display: 'block', fontSize: '12px', fontWeight: '700', color: '#334155', marginBottom: '4px' }}>
              Message intelligent (WhatsApp / Mail) :
            </label>
            <select
              value={motifMessageContact}
              onChange={(e) => setMotifMessageContact(e.target.value)}
              style={inputStyle}
            >
              <option value="rappel_cotisation">Rappel cotisation amical</option>
              <option value="convocation_reunion">Convocation reunion</option>
              <option value="suivi_pret">Suivi pret / dette transparent</option>
            </select>

            <textarea
              readOnly
              value={construireMessageContact(membreAContacter)}
              style={{ ...inputStyle, height: '82px', backgroundColor: '#f8fafc', fontSize: '12px' }}
            />

            <a
              href={`https://wa.me/${nettoyerTelephonePourLien(membreAContacter.telephone).replace(/^\+/, '')}?text=${encodeURIComponent(
                construireMessageContact(membreAContacter)
              )}`}
              target="_blank"
              rel="noopener noreferrer"
              onClick={() =>
                tracerAudit('CONTACT', `Message prepare pour ${membreAContacter.nom} (${motifMessageContact})`)
              }
              style={{
                display: 'block',
                width: '100%',
                boxSizing: 'border-box',
                backgroundColor: '#16a34a',
                color: '#ffffff',
                textAlign: 'center',
                padding: '11px',
                borderRadius: '10px',
                fontSize: '13px',
                fontWeight: '700',
                textDecoration: 'none',
                marginBottom: '8px',
              }}
            >
              Envoyer sur WhatsApp
            </a>

            <button
              type="button"
              onClick={() => setMembreAContacter(null)}
              style={{
                width: '100%',
                background: '#f1f5f9',
                border: '1px solid #cbd5e1',
                borderRadius: '10px',
                padding: '9px',
                color: '#334155',
                fontWeight: '700',
                cursor: 'pointer',
              }}
            >
              Fermer
            </button>
          </div>
        </div>
      )}

      {/* APERCU RAPPORT FINANCIER REUNION */}
      {rapportApercu && (
        <div
          style={{
            position: 'fixed',
            top: 0,
            left: 0,
            right: 0,
            bottom: 0,
            backgroundColor: 'rgba(15,23,42,0.65)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 70,
            padding: '16px',
          }}
        >
          <div
            style={{
              backgroundColor: 'white',
              borderRadius: '14px',
              padding: '20px',
              width: '100%',
              maxWidth: '420px',
              maxHeight: '85vh',
              overflowY: 'auto',
            }}
          >
            <h2 style={{ margin: '0 0 8px 0', fontSize: '17px' }}>Rapport financier — {titreReunion}</h2>
            <pre
              style={{
                whiteSpace: 'pre-wrap',
                fontFamily: 'inherit',
                fontSize: '12px',
                backgroundColor: '#f8fafc',
                padding: '12px',
                borderRadius: '10px',
                border: '1px solid #e2e8f0',
              }}
            >
              {construireTexteRapportFinancier()}
            </pre>
            <div style={{ display: 'flex', gap: '8px', marginTop: '12px' }}>
              <button onClick={() => window.print()} style={{ ...btnPrimary('#1e293b'), flex: 1, marginBottom: 0 }}>
                Imprimer
              </button>
              <button
                type="button"
                onClick={envoyerRapportWhatsApp}
                style={{ ...btnPrimary('#16a34a'), flex: 1, marginBottom: 0 }}
              >
                WhatsApp
              </button>
              <button
                type="button"
                onClick={() => setRapportApercu(false)}
                style={{
                  padding: '11px 12px',
                  borderRadius: '10px',
                  border: '1px solid #cbd5e1',
                  background: '#f8fafc',
                  fontWeight: '600',
                  cursor: 'pointer',
                }}
              >
                Fermer
              </button>
            </div>
          </div>
        </div>
      )}

      {/* SUPPORT */}
      {supportOuvert && (
        <div
          style={{
            position: 'fixed',
            top: 0,
            left: 0,
            right: 0,
            bottom: 0,
            backgroundColor: 'rgba(15,23,42,0.6)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 80,
            padding: '14px',
          }}
        >
          <div
            style={{
              backgroundColor: 'white',
              borderRadius: '18px',
              padding: '18px',
              width: '100%',
              maxWidth: '420px',
              maxHeight: '86vh',
              display: 'flex',
              flexDirection: 'column',
              boxShadow: '0 20px 40px rgba(15,23,42,0.25)',
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px' }}>
              <div>
                <h2 style={{ margin: 0, fontSize: '17px', color: '#1e293b' }}>Support Muziki</h2>
                <p style={{ margin: '2px 0 0 0', fontSize: '11px', color: '#64748b' }}>{SUPPORT_EMAIL}</p>
              </div>
              <button
                onClick={() => setSupportOuvert(false)}
                style={{
                  background: '#f1f5f9',
                  border: '1px solid #e2e8f0',
                  borderRadius: '8px',
                  padding: '5px 10px',
                  fontSize: '12px',
                  fontWeight: '700',
                  cursor: 'pointer',
                  color: '#334155',
                }}
              >
                Fermer
              </button>
            </div>

            <div
              style={{
                backgroundColor: '#f8fafc',
                border: '1px solid #e2e8f0',
                borderRadius: '10px',
                padding: '8px 10px',
                marginBottom: '10px',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                gap: '8px',
              }}
            >
              <span style={{ fontSize: '11px', color: '#334155', fontWeight: '600' }}>
                {etatEssai.abonne
                  ? 'Abonnement actif (acces illimite)'
                  : etatEssai.expire
                  ? 'Essai 30 jours expire'
                  : `Essai gratuit : ${etatEssai.joursRestants}j restants`}
              </span>
              {!etatEssai.abonne && (
                <button
                  type="button"
                  onClick={() => {
                    localStorage.setItem(STORAGE_ABONNEMENT_KEY, 'true');
                    setEtatEssai(getEtatEssai());
                    showToast('Abonnement Muziki active');
                  }}
                  style={{
                    padding: '4px 9px',
                    borderRadius: '7px',
                    border: '1px solid #10b981',
                    backgroundColor: '#ecfdf5',
                    color: '#047857',
                    fontSize: '11px',
                    fontWeight: '700',
                    cursor: 'pointer',
                  }}
                >
                  Activer
                </button>
              )}
            </div>

            <div style={{ display: 'flex', gap: '6px', marginBottom: '12px' }}>
              <button
                onClick={() => setOngletSupport('ia')}
                style={{
                  flex: 1,
                  padding: '8px',
                  borderRadius: '8px',
                  border: 'none',
                  backgroundColor: ongletSupport === 'ia' ? '#1e293b' : '#f1f5f9',
                  color: ongletSupport === 'ia' ? 'white' : '#334155',
                  fontSize: '12px',
                  fontWeight: '700',
                  cursor: 'pointer',
                }}
              >
                Chat IA
              </button>
              <button
                onClick={() => setOngletSupport('mail')}
                style={{
                  flex: 1,
                  padding: '8px',
                  borderRadius: '8px',
                  border: 'none',
                  backgroundColor: ongletSupport === 'mail' ? '#1e293b' : '#f1f5f9',
                  color: ongletSupport === 'mail' ? 'white' : '#334155',
                  fontSize: '12px',
                  fontWeight: '700',
                  cursor: 'pointer',
                }}
              >
                Messagerie
              </button>
              <button
                onClick={() => setOngletSupport('faq')}
                style={{
                  flex: 1,
                  padding: '8px',
                  borderRadius: '8px',
                  border: 'none',
                  backgroundColor: ongletSupport === 'faq' ? '#1e293b' : '#f1f5f9',
                  color: ongletSupport === 'faq' ? 'white' : '#334155',
                  fontSize: '12px',
                  fontWeight: '700',
                  cursor: 'pointer',
                }}
              >
                FAQ (10)
              </button>
            </div>

            {ongletSupport === 'ia' && (
              <div style={{ display: 'flex', flexDirection: 'column', flex: 1, overflow: 'hidden' }}>
                <div
                  style={{
                    flex: 1,
                    overflowY: 'auto',
                    backgroundColor: '#f8fafc',
                    borderRadius: '12px',
                    border: '1px solid #e2e8f0',
                    padding: '10px',
                    marginBottom: '10px',
                    minHeight: '210px',
                    maxHeight: '300px',
                  }}
                >
                  {chatMessages.map((msg, i) => (
                    <div
                      key={i}
                      style={{
                        display: 'flex',
                        justifyContent: msg.auteur === 'user' ? 'flex-end' : 'flex-start',
                        marginBottom: '8px',
                      }}
                    >
                      <div
                        style={{
                          maxWidth: '84%',
                          padding: '9px 12px',
                          borderRadius: '12px',
                          fontSize: '13px',
                          lineHeight: 1.4,
                          backgroundColor: msg.auteur === 'user' ? '#1e293b' : '#ffffff',
                          color: msg.auteur === 'user' ? '#ffffff' : '#1e293b',
                          border: msg.auteur === 'ia' ? '1px solid #e2e8f0' : 'none',
                        }}
                      >
                        {msg.texte}
                      </div>
                    </div>
                  ))}
                </div>
                <form onSubmit={envoyerChatIA} style={{ display: 'flex', gap: '6px' }}>
                  <input
                    placeholder="Posez votre question..."
                    value={chatInput}
                    onChange={(e) => setChatInput(e.target.value)}
                    style={{ ...inputStyle, marginBottom: 0, flex: 1 }}
                  />
                  <button
                    type="submit"
                    style={{
                      backgroundColor: '#1e293b',
                      color: 'white',
                      border: 'none',
                      borderRadius: '8px',
                      padding: '0 14px',
                      fontWeight: '700',
                      fontSize: '13px',
                      cursor: 'pointer',
                    }}
                  >
                    Envoyer
                  </button>
                </form>
              </div>
            )}

            {ongletSupport === 'mail' && (
              <form onSubmit={envoyerMailSupport} style={{ overflowY: 'auto' }}>
                <p style={{ fontSize: '12px', color: '#475569', margin: '0 0 10px 0' }}>
                  Destinataire : <strong>{SUPPORT_EMAIL}</strong>{' '}
                  <button
                    type="button"
                    onClick={copierEmailSupport}
                    style={{
                      marginLeft: '6px',
                      fontSize: '11px',
                      padding: '2px 7px',
                      borderRadius: '6px',
                      border: '1px solid #cbd5e1',
                      background: '#f8fafc',
                      cursor: 'pointer',
                    }}
                  >
                    Copier
                  </button>
                </p>
                <input
                  placeholder="Votre nom"
                  value={mailNom}
                  onChange={(e) => setMailNom(e.target.value)}
                  style={inputStyle}
                  required
                />
                <input
                  placeholder="Objet du mail"
                  value={mailObjet}
                  onChange={(e) => setMailObjet(e.target.value)}
                  style={inputStyle}
                  required
                />
                <textarea
                  placeholder="Votre message au support..."
                  value={mailMessage}
                  onChange={(e) => setMailMessage(e.target.value)}
                  style={{ ...inputStyle, height: '110px' }}
                  required
                />
                <button type="submit" style={btnPrimary('#1e293b')}>
                  Envoyer le mail
                </button>
              </form>
            )}

            {ongletSupport === 'faq' && (
              <div style={{ overflowY: 'auto', paddingRight: '2px' }}>
                {FAQ_ITEMS.map((item, index) => {
                  const ouvert = faqOuverte === index;
                  return (
                    <div
                      key={index}
                      style={{
                        border: '1px solid #e2e8f0',
                        borderRadius: '10px',
                        marginBottom: '8px',
                        backgroundColor: ouvert ? '#f8fafc' : '#ffffff',
                      }}
                    >
                      <button
                        type="button"
                        onClick={() => setFaqOuverte(ouvert ? -1 : index)}
                        style={{
                          width: '100%',
                          textAlign: 'left',
                          background: 'transparent',
                          border: 'none',
                          padding: '10px 12px',
                          fontSize: '13px',
                          fontWeight: '700',
                          color: '#1e293b',
                          cursor: 'pointer',
                          display: 'flex',
                          justifyContent: 'space-between',
                          alignItems: 'center',
                          gap: '8px',
                        }}
                      >
                        <span>{item.q}</span>
                        <span>{ouvert ? '-' : '+'}</span>
                      </button>
                      {ouvert && (
                        <p style={{ margin: 0, padding: '0 12px 10px 12px', fontSize: '12px', color: '#475569', lineHeight: 1.45 }}>
                          {item.r}
                        </p>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* APERCU ETAT FINANCIER MEMBRE */}
      {etatFinancierMembre && (
        <div
          style={{
            position: 'fixed',
            top: 0,
            left: 0,
            right: 0,
            bottom: 0,
            backgroundColor: 'rgba(15,23,42,0.65)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 60,
            padding: '16px',
          }}
        >
          <div style={{ backgroundColor: 'white', borderRadius: '14px', padding: '22px', width: '100%', maxWidth: '380px' }}>
            <h2 style={{ margin: '0 0 6px 0', fontSize: '18px' }}>Muziki — Etat financier</h2>
            <p style={{ margin: '0 0 12px 0', fontSize: '14px', fontWeight: '700' }}>{etatFinancierMembre.nom}</p>
            <p style={{ margin: '4px 0', fontSize: '13px' }}>
              Statut : <strong>{etatFinancierMembre.statut === 'paye' ? 'A JOUR' : 'NON A JOUR'}</strong>
            </p>
            <p style={{ margin: '4px 0', fontSize: '13px' }}>
              Cotisations totales versees :{' '}
              <strong>{(etatFinancierMembre._totalCotise || 0).toLocaleString()} ${deviseDefaut}</strong>
            </p>
            <p style={{ margin: '4px 0', fontSize: '13px' }}>
              Mois cotises :{' '}
              <strong>
                {Array.isArray(etatFinancierMembre._mois) && etatFinancierMembre._mois.length > 0
                  ? etatFinancierMembre._mois.join(', ')
                  : 'Aucun'}
              </strong>
            </p>
            <p style={{ margin: '4px 0 14px 0', fontSize: '13px' }}>
              Prets / dettes en cours :{' '}
              <strong>{getTotalPretsDuMembre(etatFinancierMembre.nom).toLocaleString()} ${deviseDefaut}</strong>
            </p>
            <div style={{ display: 'flex', gap: '8px' }}>
              <button onClick={() => window.print()} style={{ ...btnPrimary('#1e293b'), flex: 1, marginBottom: 0 }}>
                Enregistrer PDF / Imprimer
              </button>
              <button
                onClick={() => setEtatFinancierMembre(null)}
                style={{
                  padding: '11px 14px',
                  borderRadius: '10px',
                  border: '1px solid #cbd5e1',
                  background: '#f8fafc',
                  fontWeight: '600',
                  cursor: 'pointer',
                }}
              >
                Fermer
              </button>
            </div>
          </div>
        </div>
      )}

      {/* APERCU DOCUMENT / PV / ODJ */}
      {docApercuImpression && (
        <div
          style={{
            position: 'fixed',
            top: 0,
            left: 0,
            right: 0,
            bottom: 0,
            backgroundColor: 'rgba(15,23,42,0.65)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 60,
            padding: '16px',
          }}
        >
          <div style={{ backgroundColor: 'white', borderRadius: '14px', padding: '22px', width: '100%', maxWidth: '380px' }}>
            <p style={{ margin: '0 0 4px 0', fontSize: '11px', fontWeight: '700', color: '#64748b' }}>
              MUZIKI — {(docApercuImpression.type_doc || '').toUpperCase()}
            </p>
            <h2 style={{ margin: '0 0 8px 0', fontSize: '18px' }}>{docApercuImpression.titre}</h2>
            {docApercuImpression.date_evenement && (
              <p style={{ margin: '0 0 10px 0', fontSize: '12px', color: '#64748b' }}>
                Date : {docApercuImpression.date_evenement}
              </p>
            )}
            <p style={{ margin: '0 0 16px 0', fontSize: '13px', whiteSpace: 'pre-line' }}>
              {docApercuImpression.contenu}
            </p>
            <div style={{ display: 'flex', gap: '8px' }}>
              <button onClick={() => window.print()} style={{ ...btnPrimary('#1e293b'), flex: 1, marginBottom: 0 }}>
                Imprimer
              </button>
              <button
                onClick={() => setDocApercuImpression(null)}
                style={{
                  padding: '11px 14px',
                  borderRadius: '10px',
                  border: '1px solid #cbd5e1',
                  background: '#f8fafc',
                  fontWeight: '600',
                  cursor: 'pointer',
                }}
              >
                Fermer
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODALE RETRAIT MEMBRE AVEC ALERTE DETTE / PRET EN COURS */}
      {actionMotif && (
        <div
          style={{
            position: 'fixed',
            top: 0,
            left: 0,
            right: 0,
            bottom: 0,
            backgroundColor: 'rgba(15,23,42,0.6)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 50,
            padding: '20px',
          }}
        >
          <form
            onSubmit={confirmerRetraitMembre}
            style={{ backgroundColor: 'white', borderRadius: '16px', padding: '22px', width: '100%', maxWidth: '380px' }}
          >
            <h2 style={{ fontSize: '18px', margin: '0 0 6px 0', color: '#1e293b' }}>
              Retirer {actionMotif.nom}
            </h2>
            <p style={{ fontSize: '12px', color: '#64748b', margin: '0 0 12px 0' }}>
              Selectionnez un motif obligatoire de retrait (archivage 2 ans) :
            </p>

            {totalDetteMembreRetrait > 0 && (
              <div
                style={{
                  backgroundColor: '#fef2f2',
                  border: '1.5px solid #ef4444',
                  borderRadius: '12px',
                  padding: '12px',
                  marginBottom: '12px',
                }}
              >
                <p style={{ margin: '0 0 4px 0', fontSize: '12px', fontWeight: '800', color: '#991b1b' }}>
                  ALERTE : PRET / DETTE EN COURS ({totalDetteMembreRetrait.toLocaleString()} ${deviseDefaut})
                </p>
                <p style={{ margin: '0 0 8px 0', fontSize: '11px', color: '#7f1d1d', lineHeight: 1.4 }}>
                  Ce membre a {pretsMembreRetrait.length} engagement(s) financier(s) non soldé(s) :
                </p>
                {pretsMembreRetrait.map((p, idxP) => (
                  <p key={p.id || idxP} style={{ margin: '0 0 4px 0', fontSize: '11px', fontWeight: '700', color: '#991b1b' }}>
                    • {Number(p.montant || 0).toLocaleString()} ${deviseDefaut} — {p.motif || 'Pret / dette'}
                  </p>
                ))}
                <label
                  style={{
                    display: 'flex',
                    alignItems: 'flex-start',
                    gap: '8px',
                    marginTop: '8px',
                    fontSize: '11px',
                    fontWeight: '700',
                    color: '#7f1d1d',
                    cursor: 'pointer',
                  }}
                >
                  <input
                    type="checkbox"
                    checked={alerteDetteConfirmee}
                    onChange={(e) => setAlerteDetteConfirmee(e.target.checked)}
                    style={{ marginTop: '2px' }}
                  />
                  <span>
                    Je confirme avoir pris connaissance de cette dette/pret afin d eviter tout litige financier.
                  </span>
                </label>
              </div>
            )}

            <select
              value={motifRetraitChoisi}
              onChange={(e) => setMotifRetraitChoisi(e.target.value)}
              style={inputStyle}
              required
            >
              {MOTIFS_RETRAIT.map((m) => (
                <option key={m.value} value={m.value}>
                  {m.label}
                </option>
              ))}
            </select>

            <input
              placeholder="Precision / date / contexte (optionnel)"
              value={detailRetrait}
              onChange={(e) => setDetailRetrait(e.target.value)}
              style={inputStyle}
            />

            <button type="submit" style={btnPrimary('#dc2626')}>
              Confirmer le retrait
            </button>
            <button
              type="button"
              onClick={() => {
                setActionMotif(null);
                setDetailRetrait('');
                setAlerteDetteConfirmee(false);
              }}
              style={{
                width: '100%',
                background: 'transparent',
                border: 'none',
                padding: '10px',
                color: '#64748b',
                fontWeight: '600',
                cursor: 'pointer',
              }}
            >
              Annuler
            </button>
          </form>
        </div>
      )}

      <footer
        style={{
          position: 'fixed',
          bottom: 0,
          left: 0,
          right: 0,
          backgroundColor: 'rgba(248, 250, 252, 0.94)',
          borderTop: '1px solid #e2e8f0',
          padding: '7px 14px',
          display: 'flex',
          justifyContent: 'center',
          zIndex: 20,
        }}
      >
        <button
          type="button"
          onClick={() => setSupportOuvert(true)}
          style={{
            fontSize: '11px',
            color: '#475569',
            padding: '4px 12px',
            borderRadius: '999px',
            backgroundColor: '#ffffff',
            border: '1px solid #cbd5e1',
            cursor: 'pointer',
            fontWeight: '600',
          }}
        >
          Support ({SUPPORT_EMAIL})
        </button>
      </footer>
    
      {encaissementModal && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            backgroundColor: 'rgba(15, 23, 42, 0.55)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 9999,
            padding: '16px',
          }}
        >
          <div
            style={{
              ...cardStyle,
              width: '100%',
              maxWidth: '380px',
              backgroundColor: '#ffffff',
              margin: 0,
            }}
          >
            <p style={{ margin: '0 0 8px 0', fontWeight: '800', fontSize: '15px', color: '#1e293b' }}>
              Encaisser - {encaissementModal.membreNom}
            </p>
            <label style={{ display: 'block', fontSize: '12px', fontWeight: '600', color: '#334155', marginBottom: '4px' }}>Mode de reglement</label>
            <select value={encaissementModal.mode || 'especes'} onChange={(e) => setEncaissementModal((prev) => ({ ...prev, mode: e.target.value }))} style={{ ...inputStyle, marginBottom: '10px' }}><option value='especes'>Especes</option><option value='cheque'>Cheque</option></select>
            <label style={{ display: 'block', fontSize: '12px', fontWeight: '600', color: '#334155', marginBottom: '4px' }}>
              Somme encaissee
            </label>
            <input
              type="number"
              min="0"
              step="any"
              value={encaissementModal.montant}
              onChange={(e) =>
                setEncaissementModal((prev) => ({ ...prev, montant: e.target.value }))
              }
              style={{ ...inputStyle, marginBottom: '10px' }}
            />
            <label style={{ display: 'block', fontSize: '12px', fontWeight: '600', color: '#334155', marginBottom: '4px' }}>
              Annee de cotisation
            </label>
            <input
              type="number"
              min="2000"
              max="2100"
              value={encaissementModal.annee}
              onChange={(e) =>
                setEncaissementModal((prev) => ({ ...prev, annee: e.target.value }))
              }
              style={{ ...inputStyle, marginBottom: '14px' }}
            />
            <div style={{ display: 'flex', gap: '8px', justifyContent: 'flex-end' }}>
              <button
                type="button"
                onClick={() => setEncaissementModal(null)}
                style={{
                  padding: '8px 12px',
                  borderRadius: '8px',
                  border: '1px solid #cbd5e1',
                  backgroundColor: '#ffffff',
                  color: '#334155',
                  fontSize: '12px',
                  fontWeight: '700',
                  cursor: 'pointer',
                }}
              >
                Annuler
              </button>
              <button
                type="button"
                onClick={() => {
                  const montantNum = Number(encaissementModal.montant);
                  if (!montantNum || montantNum <= 0) {
                    showToast('Entrez une somme valide');
                    return;
                  }
                  const anneeNum = Number(encaissementModal.annee) || new Date().getFullYear();
                  const nouvelleLigne = {
                    id: Date.now(),
                    membreId: encaissementModal.membreId,
                    membreNom: encaissementModal.membreNom,
                    montant: montantNum,
                    annee: anneeNum,
                    mode: encaissementModal.mode || 'especes',
                    date: new Date().toISOString(),
                  };
                  setHistoriqueCotisations((prev) => {
                    const maj = [...prev, nouvelleLigne];
                    try {
                      localStorage.setItem('muziki_historique_cotisations', JSON.stringify(maj));
                    } catch {}
                    return maj;
                  });
                  validerPaiement(
                    encaissementModal.membreId,
                    encaissementModal.membreNom,
                    encaissementModal.mode || 'especes'
                  );
                  showToast('Encaissement valide (' + montantNum.toLocaleString() + ' - ' + anneeNum + ')');
                  envoyerNotificationsPaiement(encaissementModal.membreNom, montantNum, anneeNum, encaissementModal.mode || 'especes');
                  setEncaissementModal(null);
                }}
                style={{
                  padding: '8px 14px',
                  borderRadius: '8px',
                  border: 'none',
                  backgroundColor: '#10b981',
                  color: '#ffffff',
                  fontSize: '12px',
                  fontWeight: '700',
                  cursor: 'pointer',
                }}
              >
                Valider l&apos;encaissement
              </button>
            </div>
          </div>
        </div>
      )}
</div>
  );
}
















/* MUZIKI_DIRECT_UI_CONTROLLER */
(function () {
  if (typeof window === "undefined") return;

  const FAQ_LIST = [{"q":"1. Comment configurer mon association ?","a":"Renseignez les informations de votre association, la cotisation, la devise et le pays lors de l'installation."},{"q":"2. A quoi sert le role President ?","a":"Il donne la vue d'ensemble de l'association, des decisions et de la Tresorerie Predictive."},{"q":"3. A quoi sert le role Tresorier / Tresorerie ?","a":"Il gere les cotisations, depenses, prets, soldes et la Tresorerie Predictive."},{"q":"4. A quoi sert le role Secretaire ?","a":"Il centralise les comptes rendus, convocations, documents et suivi administratif."},{"q":"5. Ou s'affiche la Tresorerie Predictive ?","a":"Uniquement dans President et Tresorerie, jamais sur l'accueil ni dans Secretaire."},{"q":"6. Pourquoi les boutons changent-ils de couleur ?","a":"Ils prennent automatiquement les couleurs du drapeau du pays d'installation."},{"q":"7. Comment fonctionne l'essai gratuit ?","a":"L'application propose un essai complet de 30 jours avec compteur des jours restants."},{"q":"8. Les donnees sont-elles conservees ?","a":"Les parametres et donnees sont persistes localement et synchronises selon la configuration."},{"q":"9. L'interface est-elle adaptee au mobile ?","a":"Oui : boutons larges, textes centres et tiroir d'aide adapte au telephone."},{"q":"10. Comment contacter le support ?","a":"Ouvrez Aide et Support puis choisissez Chat, FAQ ou Messagerie."}];
  const QUICK_PROMPTS = [
    "Comment gerer les cotisations ?",
    "A quoi sert la Tresorerie Predictive ?",
    "Quels sont les roles disponibles ?",
    "Comment changer les couleurs du pays ?"
  ];

  let voiceReplyEnabled = true;
  let isApplying = false;
  let lastRun = 0;
  let pendingTimer = null;

  function getSupportEmail() {
    try {
      const cfg = JSON.parse(localStorage.getItem("muziki_config_installation") || "null");
      if (cfg && typeof cfg.emailSupport === "string" && cfg.emailSupport.trim()) {
        return cfg.emailSupport.trim();
      }
      if (cfg && typeof cfg.email === "string" && cfg.email.trim()) {
        return cfg.email.trim();
      }
    } catch {}
    return "";
  }

  function themeForCountry(raw) {
    const p = String(raw || "").trim().toLowerCase();
    if (!p) {
      return { bg: "linear-gradient(135deg, #1e293b 0%, #334155 100%)", fg: "#ffffff", shadow: "0 1px 3px rgba(0,0,0,0.45)" };
    }
    if (p.includes("congo") && !p.includes("rd") && !p.includes("democratique")) {
      return { bg: "linear-gradient(135deg, #16a34a 0% 38%, #facc15 38% 62%, #dc2626 62% 100%)", fg: "#ffffff", shadow: "0 1px 3px rgba(0,0,0,0.65)" };
    }
    if (p.includes("rdc") || p.includes("rd congo") || p.includes("democratique")) {
      return { bg: "linear-gradient(135deg, #0284c7 0% 55%, #facc15 55% 78%, #dc2626 78% 100%)", fg: "#ffffff", shadow: "0 1px 3px rgba(0,0,0,0.65)" };
    }
    if (p.includes("belgique") || p.includes("belgium")) {
      return { bg: "linear-gradient(90deg, #0f172a 0% 33.3%, #facc15 33.3% 66.6%, #dc2626 66.6% 100%)", fg: "#ffffff", shadow: "0 1px 3px rgba(0,0,0,0.65)" };
    }
    if (p.includes("suisse") || p.includes("switzerland")) {
      return { bg: "#dc2626", fg: "#ffffff", shadow: "0 1px 3px rgba(0,0,0,0.5)" };
    }
    if (p.includes("canada")) {
      return { bg: "linear-gradient(90deg, #dc2626 0% 25%, #ffffff 25% 75%, #dc2626 75% 100%)", fg: "#0f172a", shadow: "0 0 6px rgba(255,255,255,0.95)" };
    }
    if (p.includes("france")) {
      return { bg: "linear-gradient(90deg, #1d4ed8 0% 33.3%, #ffffff 33.3% 66.6%, #dc2626 66.6% 100%)", fg: "#0f172a", shadow: "0 0 6px rgba(255,255,255,0.95)" };
    }
    return { bg: "linear-gradient(135deg, #1e293b 0%, #334155 100%)", fg: "#ffffff", shadow: "0 1px 3px rgba(0,0,0,0.45)" };
  }

  function smartChatReply(text) {
    const q = String(text || "").toLowerCase();
    if (q.includes("tresor") || q.includes("trésor") || q.includes("predict") || q.includes("radar")) {
      return "La Tresorerie Predictive projette l'evolution financiere sur 30 jours. Elle est reservee aux espaces President et Tresorerie.";
    }
    if (q.includes("cotis") || q.includes("montant") || q.includes("retard") || q.includes("paiement")) {
      return "Les cotisations et suivis financiers se gerent dans l'espace Tresorerie selon la devise et les regles de votre association.";
    }
    if (q.includes("role") || q.includes("president") || q.includes("président") || q.includes("secretaire") || q.includes("secrétaire")) {
      return "Trois espaces sont disponibles : President (vue globale et decisions), Tresorerie/Tresorier (finances et previsionnel) et Secretaire (documents et suivi administratif).";
    }
    if (q.includes("pays") || q.includes("couleur") || q.includes("drapeau") || q.includes("theme")) {
      return "Les boutons de role adaptent automatiquement leurs couleurs au pays choisi lors de l'installation.";
    }
    if (q.includes("reunion") || q.includes("compte rendu") || q.includes("convocation")) {
      return "Les reunions, comptes rendus et notes d'organisation relavent de l'espace Secretaire et de la coordination du bureau.";
    }
    if (q.includes("install") || q.includes("vierge") || q.includes("reset") || q.includes("acheteur")) {
      return "Chaque installation peut etre configuree avec les propres informations de l'association sans donnees personnelles pre-remplies.";
    }
    return "Assistant Muziki : je peux vous renseigner sur les cotisations, la Tresorerie Predictive, les roles (President, Tresorerie, Secretaire), les couleurs pays ou l'organisation des reunions.";
  }

  function stopSpeech() {
    try {
      if (typeof window.speechSynthesis !== "undefined") {
        window.speechSynthesis.cancel();
      }
    } catch {}
  }

  function speakText(txt) {
    try {
      if (!voiceReplyEnabled || typeof window.speechSynthesis === "undefined") return;
      window.speechSynthesis.cancel();
      const utter = new SpeechSynthesisUtterance(txt);
      utter.lang = "fr-FR";
      window.speechSynthesis.speak(utter);
    } catch {}
  }

  function ensureModalAndFooter() {
    if (!document.body) return;

    const oldFloating = document.getElementById("muziki-sup-btn");
    if (oldFloating) oldFloating.remove();

    if (!document.getElementById("muziki-tiny-footer")) {
      const tiny = document.createElement("div");
      tiny.id = "muziki-tiny-footer";
      tiny.textContent = ""; tiny.style.display = "none";
      tiny.style.cssText = "position:fixed;left:10px;bottom:6px;z-index:99990;font-size:10px;line-height:1;color:rgba(15,23,42,0.45);letter-spacing:0.4px;pointer-events:none;user-select:none;";
      document.body.appendChild(tiny);
    }

    if (document.getElementById("muziki-sup-modal")) return;

    const modal = document.createElement("div");
    modal.id = "muziki-sup-modal";
    modal.style.cssText = "position:fixed;inset:0;z-index:99999;display:none;align-items:flex-end;justify-content:center;background:rgba(15,23,42,0.55);padding:12px;";

    const card = document.createElement("div");
    card.style.cssText = "width:100%;max-width:520px;max-height:86vh;background:#ffffff;color:#0f172a;border-radius:18px;overflow:hidden;display:flex;flex-direction:column;box-shadow:0 20px 45px rgba(0,0,0,0.35);font-family:system-ui,sans-serif;";

    const topBar = document.createElement("div");
    topBar.style.cssText = "display:flex;align-items:center;justify-content:space-between;padding:14px 16px;background:#0f172a;color:#ffffff;";
    const hTitle = document.createElement("span");
    hTitle.textContent = "Aide et Support";
    hTitle.style.fontWeight = "800";
    const closeBtn = document.createElement("button");
    closeBtn.type = "button";
    closeBtn.textContent = "Fermer";
    closeBtn.style.cssText = "background:rgba(255,255,255,0.16);color:#ffffff;border:none;border-radius:8px;padding:6px 10px;font-weight:700;cursor:pointer;";
    topBar.appendChild(hTitle);
    topBar.appendChild(closeBtn);

    const tabRow = document.createElement("div");
    tabRow.style.cssText = "display:grid;grid-template-columns:1fr 1fr 1fr;gap:6px;padding:10px;background:#f1f5f9;border-bottom:1px solid #e2e8f0;";
    const bChat = document.createElement("button");
    bChat.type = "button";
    bChat.textContent = "Chat";
    const bFaq = document.createElement("button");
    bFaq.type = "button";
    bFaq.textContent = "FAQ (10 Q/R)";
    const bMail = document.createElement("button");
    bMail.type = "button";
    bMail.textContent = "Messagerie";
    [bChat, bFaq, bMail].forEach((b) => {
      b.style.cssText = "padding:9px 6px;border-radius:10px;border:none;font-weight:700;font-size:12px;cursor:pointer;text-align:center;";
    });
    tabRow.appendChild(bChat);
    tabRow.appendChild(bFaq);
    tabRow.appendChild(bMail);

    const content = document.createElement("div");
    content.style.cssText = "padding:14px;overflow-y:auto;flex:1;";

    function markTab(active) {
      [bChat, bFaq, bMail].forEach((b) => {
        b.style.background = b === active ? "#0f172a" : "#e2e8f0";
        b.style.color = b === active ? "#ffffff" : "#0f172a";
      });
    }

    function openChat() {
      markTab(bChat);
      content.innerHTML = "";

      const voiceBar = document.createElement("div");
      voiceBar.style.cssText = "display:flex;flex-wrap:wrap;align-items:center;gap:6px;margin-bottom:8px;";

      const micBtn = document.createElement("button");
      micBtn.type = "button";
      micBtn.textContent = "Micro vocal";
      micBtn.style.cssText = "padding:7px 11px;border-radius:10px;border:1px solid #cbd5e1;background:#f8fafc;color:#0f172a;font-weight:700;font-size:12px;cursor:pointer;";

      const ttsBtn = document.createElement("button");
      ttsBtn.type = "button";
      ttsBtn.textContent = voiceReplyEnabled ? "Voix : ON" : "Voix : OFF";
      ttsBtn.style.cssText = "padding:7px 11px;border-radius:10px;border:1px solid #cbd5e1;background:#f8fafc;color:#0f172a;font-weight:700;font-size:12px;cursor:pointer;";
      ttsBtn.addEventListener("click", () => {
        voiceReplyEnabled = !voiceReplyEnabled;
        if (!voiceReplyEnabled) stopSpeech();
        ttsBtn.textContent = voiceReplyEnabled ? "Voix : ON" : "Voix : OFF";
      });

      const stopBtn = document.createElement("button");
      stopBtn.type = "button";
      stopBtn.textContent = "Stop voix";
      stopBtn.style.cssText = "padding:7px 11px;border-radius:10px;border:1px solid #cbd5e1;background:#fef2f2;color:#b91c1c;font-weight:700;font-size:12px;cursor:pointer;";
      stopBtn.addEventListener("click", stopSpeech);

      voiceBar.appendChild(micBtn);
      voiceBar.appendChild(ttsBtn);
      voiceBar.appendChild(stopBtn);

      const quickWrap = document.createElement("div");
      quickWrap.style.cssText = "display:flex;flex-wrap:wrap;gap:6px;margin-bottom:10px;";

      const list = document.createElement("div");
      list.style.cssText = "display:flex;flex-direction:column;gap:8px;margin-bottom:12px;max-height:190px;overflow-y:auto;";
      const hi = document.createElement("div");
      hi.textContent = "Bonjour ! Choisissez une question rapide, ecrivez ou utilisez le micro vocal.";
      hi.style.cssText = "background:#f1f5f9;padding:10px 12px;border-radius:12px;font-size:13px;";
      list.appendChild(hi);

      const form = document.createElement("form");
      form.style.cssText = "display:flex;gap:8px;";
      const input = document.createElement("input");
      input.type = "text";
      input.placeholder = "Votre question...";
      input.required = true;
      input.style.cssText = "flex:1;padding:10px 12px;border-radius:12px;border:1px solid #cbd5e1;font-size:14px;";
      const submit = document.createElement("button");
      submit.type = "submit";
      submit.textContent = "Envoyer";
      submit.style.cssText = "padding:10px 14px;border-radius:12px;border:none;background:#2563eb;color:#ffffff;font-weight:700;cursor:pointer;";
      form.appendChild(input);
      form.appendChild(submit);

      const pushExchange = (questionText) => {
        const cleanQ = String(questionText || "").trim();
        if (!cleanQ) return;
        const u = document.createElement("div");
        u.textContent = cleanQ;
        u.style.cssText = "align-self:flex-end;background:#2563eb;color:#ffffff;padding:9px 12px;border-radius:12px;font-size:13px;max-width:85%;";
        const reply = smartChatReply(cleanQ);
        const a = document.createElement("div");
        a.textContent = reply;
        a.style.cssText = "align-self:flex-start;background:#f1f5f9;color:#0f172a;padding:10px 12px;border-radius:12px;font-size:13px;max-width:90%;";
        list.appendChild(u);
        list.appendChild(a);
        list.scrollTop = list.scrollHeight;
        speakText(reply);
      };

      QUICK_PROMPTS.forEach((qp) => {
        const chip = document.createElement("button");
        chip.type = "button";
        chip.textContent = qp;
        chip.style.cssText = "padding:6px 10px;border-radius:999px;border:1px solid #cbd5e1;background:#f8fafc;color:#1e293b;font-size:11px;font-weight:600;cursor:pointer;";
        chip.addEventListener("click", () => pushExchange(qp));
        quickWrap.appendChild(chip);
      });

      const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
      if (SpeechRec) {
        micBtn.addEventListener("click", () => {
          try {
            stopSpeech();
            const rec = new SpeechRec();
            rec.lang = "fr-FR";
            micBtn.textContent = "Ecoute...";
            rec.onresult = (ev) => {
              const spoken = ev.results?.[0]?.[0]?.transcript || "";
              if (spoken) {
                input.value = spoken;
                pushExchange(spoken);
                input.value = "";
              }
            };
            rec.onend = () => { micBtn.textContent = "Micro vocal"; };
            rec.onerror = () => { micBtn.textContent = "Micro vocal"; };
            rec.start();
          } catch {
            micBtn.textContent = "Micro vocal";
          }
        });
      } else {
        micBtn.addEventListener("click", () => {
          const note = document.createElement("div");
          note.textContent = "Dictee vocale non disponible sur ce navigateur.";
          note.style.cssText = "font-size:12px;color:#64748b;margin-bottom:6px;";
          list.appendChild(note);
        });
      }

      form.addEventListener("submit", (ev) => {
        ev.preventDefault();
        const val = input.value.trim();
        if (!val) return;
        pushExchange(val);
        input.value = "";
      });

      content.appendChild(voiceBar);
      content.appendChild(quickWrap);
      content.appendChild(list);
      content.appendChild(form);
    }

    function openFaq() {
      stopSpeech();
      markTab(bFaq);
      content.innerHTML = "";
      FAQ_LIST.forEach((item) => {
        const det = document.createElement("details");
        det.style.cssText = "margin-bottom:8px;border:1px solid #e2e8f0;border-radius:12px;padding:10px 12px;background:#f8fafc;";
        const sum = document.createElement("summary");
        sum.textContent = item.q;
        sum.style.cssText = "font-weight:700;font-size:13px;cursor:pointer;";
        const p = document.createElement("p");
        p.textContent = item.a;
        p.style.cssText = "margin:8px 0 0;font-size:13px;color:#334155;";
        det.appendChild(sum);
        det.appendChild(p);
        content.appendChild(det);
      });
    }

    function openMail() {
      stopSpeech();
      markTab(bMail);
      content.innerHTML = "";
      const form = document.createElement("form");
      form.style.cssText = "display:flex;flex-direction:column;gap:10px;";

      const destInput = document.createElement("input");
      destInput.type = "email";
      destInput.placeholder = "Destinataire support (optionnel)";
      destInput.value = getSupportEmail();
      destInput.style.cssText = "padding:10px 12px;border-radius:12px;border:1px solid #cbd5e1;font-size:14px;";

      const subj = document.createElement("input");
      subj.type = "text";
      subj.placeholder = "Sujet du message";
      subj.required = true;
      subj.style.cssText = "padding:10px 12px;border-radius:12px;border:1px solid #cbd5e1;font-size:14px;";

      const bodyTxt = document.createElement("textarea");
      bodyTxt.rows = 4;
      bodyTxt.placeholder = "Votre message...";
      bodyTxt.required = true;
      bodyTxt.style.cssText = "padding:10px 12px;border-radius:12px;border:1px solid #cbd5e1;font-size:14px;";

      const statusLine = document.createElement("div");
      statusLine.style.cssText = "font-size:12px;color:#334155;";

      const sendBtn = document.createElement("button");
      sendBtn.type = "submit";
      sendBtn.textContent = "Preparer l'envoi mail";
      sendBtn.style.cssText = "padding:12px;border-radius:12px;border:none;background:#0f172a;color:#ffffff;font-weight:700;font-size:14px;cursor:pointer;text-align:center;";

      form.appendChild(destInput);
      form.appendChild(subj);
      form.appendChild(bodyTxt);
      form.appendChild(sendBtn);
      form.appendChild(statusLine);

      form.addEventListener("submit", (ev) => {
        ev.preventDefault();
        const toAddr = encodeURIComponent(destInput.value.trim());
        const sVal = encodeURIComponent(subj.value.trim());
        const bVal = encodeURIComponent(bodyTxt.value.trim());
        window.location.href = "mailto:" + toAddr + "?subject=" + sVal + "&body=" + bVal;
        statusLine.textContent = "Messagerie ouverte pour votre message.";
      });

      content.appendChild(form);
    }

    bChat.addEventListener("click", openChat);
    bFaq.addEventListener("click", openFaq);
    bMail.addEventListener("click", openMail);
    closeBtn.addEventListener("click", () => {
      stopSpeech();
      modal.style.display = "none";
    });
    modal.addEventListener("click", (ev) => {
      if (ev.target === modal) {
        stopSpeech();
        modal.style.display = "none";
      }
    });
    window.__OPEN_MUZIKI_HELP__ = () => { openChat(); modal.style.display = "flex"; };

    card.appendChild(topBar);
    card.appendChild(tabRow);
    card.appendChild(content);
    modal.appendChild(card);
    document.body.appendChild(modal);
  }

  function applyUiNow() {
    if (isApplying || !document.body) return;
    const now = Date.now();
    if (now - lastRun < 600) return;
    isApplying = true;
    try {
      ensureModalAndFooter();
      document.documentElement.style.setProperty("width", "100%", "important");
      document.documentElement.style.setProperty("min-height", "100dvh", "important");
      document.body.style.setProperty("width", "100%", "important");
      document.body.style.setProperty("min-height", "100dvh", "important");
      document.body.style.setProperty("margin", "0", "important");
      document.body.style.setProperty("max-width", "100%", "important");

      let pays = window.MUZIKI_PAYS_ACTIF || "";
      try {
        const cfg = JSON.parse(localStorage.getItem("muziki_config_installation") || "null");
        if (cfg && cfg.pays) pays = cfg.pays;
      } catch {}
      const th = themeForCountry(pays);

      const els = Array.from(document.querySelectorAll("button, a, div, p, span"));
      for (let i = 0; i < els.length; i++) {
        const el = els[i];
        if (el.closest && (el.closest("#muziki-sup-modal") || el.id === "muziki-tiny-footer")) continue;
        const raw = el.textContent || "";
        const norm = raw.replace(/\s+/g, " ").trim().toLowerCase();

        if (
          (norm.startsWith("suivi global des installations muziki") && raw.length < 360) ||
          (norm.startsWith("notifications envoyees a ") && raw.length < 160) ||
          (raw.includes("Cotisation attendue") && raw.includes("Paiement :") && raw.length < 220)
        ) {
          if (el.style.display !== "none") el.style.setProperty("display", "none", "important");
          continue;
        }
        if (/^dashboard(\s*\(\d+\))?$/i.test(norm) && el.children.length <= 2) {
          if (el.style.display !== "none") el.style.setProperty("display", "none", "important");
          continue;
        }

        if (el.children.length <= 2 && (norm.startsWith("support (") || norm === "support et aide" || norm === "aide et support")) {
          if (el.textContent !== "Aide et Support") el.textContent = "Aide et Support";
          el.style.setProperty("text-align", "center", "important");
          el.style.setProperty("display", "inline-flex", "important");
          el.style.setProperty("align-items", "center", "important");
          el.style.setProperty("justify-content", "center", "important");
          if (!el.dataset.mHelpBound) {
            el.dataset.mHelpBound = "1";
            el.addEventListener("click", (ev) => {
              ev.preventDefault();
              ev.stopPropagation();
              if (typeof window.__OPEN_MUZIKI_HELP__ === "function") window.__OPEN_MUZIKI_HELP__();
            });
          }
          continue;
        }

        const isRole =
          norm === "president" || norm === "président" ||
          norm === "tresorier" || norm === "trésorier" ||
          norm === "tresorerie" || norm === "trésorerie" ||
          norm === "secretaire" || norm === "secrétaire";

        if (isRole && el.children.length <= 2) {
          el.setAttribute("data-m-role", "1");
          el.style.setProperty("background", "#ffffff", "important");
          el.style.setProperty("color", "#0f172a", "important");
          el.style.setProperty("text-shadow", "none", "important");
          el.style.setProperty("font-weight", "800", "important");
          el.style.setProperty("font-size", "17px", "important");
          el.style.setProperty("min-height", "58px", "important");
          el.style.setProperty("border-radius", "16px", "important");
          el.style.setProperty("border", "1px solid rgba(15, 23, 42, 0.18)", "important");
          el.style.setProperty("box-shadow", "0 6px 16px rgba(15, 23, 42, 0.14)", "important");
          el.style.setProperty("display", "flex", "important");
          el.style.setProperty("align-items", "center", "important");
          el.style.setProperty("justify-content", "center", "important");
          el.style.setProperty("text-align", "center", "important");
          el.style.setProperty("width", "100%", "important");

          if (!el.dataset.mRoleBound) {
            el.dataset.mRoleBound = "1";
            el.addEventListener("click", () => {
              if (norm.startsWith("presid") || norm.startsWith("présid")) window.__MUZIKI_ACTIVE_ROLE__ = "president";
              else if (norm.startsWith("tresor") || norm.startsWith("trésor")) window.__MUZIKI_ACTIVE_ROLE__ = "tresorerie";
              else window.__MUZIKI_ACTIVE_ROLE__ = "secretaire";
              scheduleApply(120);
            });
          }
        } else if (/^(accueil|<- arriere|<- arrière)$/i.test(norm) && el.children.length <= 2 && !el.dataset.mHomeBound) {
          el.dataset.mHomeBound = "1";
          el.addEventListener("click", () => {
            window.__MUZIKI_ACTIVE_ROLE__ = "";
            scheduleApply(120);
          });
        }
      }

      const showPred = window.__MUZIKI_ACTIVE_ROLE__ === "president" || window.__MUZIKI_ACTIVE_ROLE__ === "tresorerie";
      const boxes = Array.from(document.querySelectorAll("div, section"));
      for (let j = 0; j < boxes.length; j++) {
        const box = boxes[j];
        if (box.closest && box.closest("#muziki-sup-modal")) continue;
        const txt = box.textContent || "";
        if (txt.length > 0 && txt.length < 450 && !txt.includes("Suivi global des installations") && (txt.includes("TRESORIE PREDICTIVE") || txt.includes("Projection 30j")) && txt.includes("Radar & Simulateur")) {
          const targetDisp = showPred ? "" : "none";
          if (box.style.display !== targetDisp) box.style.setProperty("display", targetDisp, "important");
        }
      }
    } catch {} finally {
      lastRun = Date.now();
      isApplying = false;
    }
  }

  function scheduleApply(delay = 250) {
    if (pendingTimer) clearTimeout(pendingTimer);
    pendingTimer = setTimeout(applyUiNow, delay);
  }

  if (!window.__MUZIKI_MOBILE_UI_BOOTED__) {
    window.__MUZIKI_MOBILE_UI_BOOTED__ = true;
    const boot = () => {
      applyUiNow();
      setTimeout(() => scheduleApply(50), 650);
    };
    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot);
    else boot();
    window.addEventListener("storage", () => scheduleApply(200));
    window.addEventListener("muziki:pays-change", () => scheduleApply(200));
    document.addEventListener("click", () => scheduleApply(350), { passive: true });
  }
})();







/* MUZIKI_BRAND_FOOTER_LANGEVINCOM (désactivé pour diagnostic) */




/* MUZIKI_TRESORERIE_MOBILE_DIAGRAMS (désactivé pour diagnostic) */



/* MUZIKI_HIDE_ARCHIVED_CARDS (désactivé pour diagnostic) */

/* MUZIKI_PRESERVE_MEMBER_EDIT (désactivé pour diagnostic) */

/* MUZIKI_SOMME_ZERO_DATE_MOIS_HEURE (désactivé pour diagnostic) */

/* MUZIKI_BANNER_REALTIME (désactivé pour diagnostic) */

/* MUZIKI_STEP2_THREE_PILLARS (désactivé pour diagnostic) */

/* MUZIKI_FIX_INSERT_BEFORE (désactivé pour diagnostic) */

/* MUZIKI_SOLDE_TABS_FIX_START */
(function initMuzikiSoldeAndTabsFix() {
  if (typeof window === "undefined") return;

  const BAR_ID = "muziki-president-tabs-bar";
  const TABS = [
    { key: "synthese", label: "Synth\u00e8se" },
    { key: "membres", label: "Membres" },
    { key: "cotisations", label: "Cotisations" },
    { key: "odj_pv", label: "ODJ & PV" },
    { key: "archives", label: "Archives" }
  ];

  const computeCanonicalSolde = () => {
    try {
      const rawJournal = localStorage.getItem("muziki_journal_encaissements");
      if (rawJournal) {
        const parsed = JSON.parse(rawJournal);
        if (Array.isArray(parsed) && parsed.length > 0) {
          const sum = parsed.reduce((acc, item) => acc + (Number(item && item.montant) || 0), 0);
          if (sum > 0) return sum;
        }
      }
      const rawHorodates = localStorage.getItem("muziki_encaissements_horodates");
      if (rawHorodates) {
        const parsedH = JSON.parse(rawHorodates);
        if (Array.isArray(parsedH) && parsedH.length > 0) {
          const sumH = parsedH.reduce((acc, item) => acc + (Number(item && item.montant) || 0), 0);
          if (sumH > 0) return sumH;
        }
      }
    } catch (_) {}
    return null;
  };

  const syncSoldeDisplay = () => {
    const canonical = computeCanonicalSolde();
    if (canonical === null) return;

    const cards = Array.from(document.querySelectorAll("div, section, article"));
    cards.forEach((el) => {
      if (el.closest("#" + BAR_ID) || el.closest("#muziki-external-widgets-host")) return;
      const txt = (el.textContent || "").trim();
      if (/Solde du compte/i.test(txt) && txt.length < 120) {
        const numNodes = Array.from(el.querySelectorAll("*")).filter((n) => {
          const t = (n.textContent || "").trim();
          return /^0\s*EUR$/i.test(t) && n.children.length === 0;
        });
        numNodes.forEach((n) => {
          n.textContent = canonical + " EUR";
        });
      }
    });
  };

  const isPresidentContext = () => {
    const bodyText = document.body ? document.body.innerText || "" : "";
    return /Synth\u00e8se Pr\u00e9sidentielle|Solde du compte|Membres inscrits|ODJ & PV/i.test(bodyText);
  };

  const navigateOrScroll = (key, label) => {
    const candidates = Array.from(document.querySelectorAll("button, a, [role=tab]")).filter(
      (el) => !el.closest("#" + BAR_ID) && !el.closest("#muziki-external-widgets-host")
    );

    const matchBtn = candidates.find((el) => {
      const t = (el.textContent || "").trim().toLowerCase();
      if (!t) return false;
      if (key === "odj_pv") return t.includes("odj") || t.includes("pv");
      if (key === "synthese") return t.includes("synth") || t.includes("solde");
      if (key === "membres") return t.includes("membre");
      if (key === "cotisations") return t.includes("cotisation") || t.includes("tr\u00e9sor") || t.includes("tresor");
      if (key === "archives") return t.includes("archiv") || t.includes("historique") || t.includes("ex-membre");
      return t.includes(label.toLowerCase());
    });

    if (matchBtn) {
      matchBtn.click();
      return;
    }

    const sections = Array.from(document.querySelectorAll("h1, h2, h3, h4, div, section"));
    const targetSec = sections.find((el) => {
      if (el.closest("#" + BAR_ID)) return false;
      const t = (el.textContent || "").trim().toLowerCase();
      if (t.length > 140) return false;
      if (key === "synthese") return t.includes("synth\u00e8se pr\u00e9sidentielle") || t.includes("solde du compte");
      if (key === "cotisations") return t.includes("tr\u00e9sorerie") || t.includes("tresorerie") || t.includes("tableau crois\u00e9");
      if (key === "odj_pv") return t.includes("odj") || t.includes("pv");
      return false;
    });

    if (targetSec && typeof targetSec.scrollIntoView === "function") {
      targetSec.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  };

  const mountPresidentTabs = () => {
    syncSoldeDisplay();

    const existing = document.getElementById(BAR_ID);
    if (!isPresidentContext()) {
      if (existing) existing.remove();
      return;
    }

    let bar = existing;
    if (!bar) {
      bar = document.createElement("div");
      bar.id = BAR_ID;
      bar.setAttribute("role", "tablist");
      bar.style.cssText = [
        "display:flex",
        "flex-wrap:wrap",
        "gap:8px",
        "padding:10px 12px",
        "margin:10px auto",
        "width:calc(100% - 24px)",
        "max-width:960px",
        "background:#f8fafc",
        "border:1px solid #cbd5e1",
        "border-radius:10px",
        "box-sizing:border-box"
      ].join(";");

      TABS.forEach((tab, index) => {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.setAttribute("role", "tab");
        btn.dataset.presTab = tab.key;
        btn.textContent = tab.label;
        btn.style.cssText = [
          "padding:8px 12px",
          "border-radius:8px",
          "border:1px solid #0f766e",
          "background:" + (index === 0 ? "#0f766e" : "#ffffff"),
          "color:" + (index === 0 ? "#ffffff" : "#0f172a"),
          "font-weight:700",
          "font-size:13px",
          "cursor:pointer",
          "white-space:nowrap"
        ].join(";");

        btn.addEventListener("click", (e) => {
          e.preventDefault();
          e.stopPropagation();
          bar.querySelectorAll("button[data-pres-tab]").forEach((b) => {
            const active = b === btn;
            b.style.background = active ? "#0f766e" : "#ffffff";
            b.style.color = active ? "#ffffff" : "#0f172a";
          });
          navigateOrScroll(tab.key, tab.label);
        });

        bar.appendChild(btn);
      });
    }

    const anchor = Array.from(document.querySelectorAll("button, div, section")).find((el) => {
      if (el.closest("#" + BAR_ID) || el.closest("#muziki-external-widgets-host")) return false;
      const t = (el.textContent || "").trim();
      return /^ODJ & PV$/i.test(t) || /Solde du compte/i.test(t);
    });

    if (anchor && anchor.parentElement && !anchor.parentElement.contains(bar)) {
      anchor.parentElement.insertBefore(bar, anchor);
    } else if (!bar.parentElement) {
      const root = document.getElementById("root") || document.body;
      root.insertBefore(bar, root.firstChild);
    }
  };

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", mountPresidentTabs);
  } else {
    mountPresidentTabs();
  }

  const observer = { observe() {}, disconnect() {}, takeRecords() { return []; } };
  observer.observe(document.body || document.documentElement, { childList: true, subtree: true });
  setTimeout(mountPresidentTabs, 300);
})();
/* MUZIKI_SOLDE_TABS_FIX_END */

/* MUZIKI_NEXT_MEETING_START */
(function initMuzikiNextMeetingCreator() {
  if (typeof window === "undefined") return;

  const STORAGE_KEY = "muziki_prochaine_reunion";
  const PANEL_ID = "muziki-next-meeting-panel";
  const SUMMARY_ID = "muziki-next-meeting-summary";

  const loadMeeting = () => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) return JSON.parse(raw);
    } catch (_) {}
    return {
      date: "",
      heure: "",
      lieuType: "chez_membre",
      membreNom: "",
      adresseMembre: "",
      lieuAutre: ""
    };
  };

  const saveMeeting = (data) => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
    } catch (_) {}
  };

  const esc = (val) => String(val || "").replace(/'/g, "&#39;");

  const formatMeetingSummary = (data) => {
    if (!data || (!data.date && !data.adresseMembre && !data.lieuAutre && !data.membreNom)) {
      return "";
    }
    const datePart = data.date
      ? "Date : " + data.date + (data.heure ? " \u00e0 " + data.heure : "")
      : "";

    let lieuPart = "";
    if (data.lieuType === "chez_membre") {
      const qui = data.membreNom ? " chez " + data.membreNom : " chez un membre";
      const adr = data.adresseMembre ? " \u2014 Adresse : " + data.adresseMembre : "";
      lieuPart = "Lieu : R\u00e9union" + qui + adr;
    } else {
      lieuPart = "Lieu : " + (data.lieuAutre || "\u00c0 d\u00e9finir");
    }

    return [datePart, lieuPart].filter(Boolean).join(" | ");
  };

  const renderSummaryBanner = () => {
    const data = loadMeeting();
    const summaryText = formatMeetingSummary(data);
    let banner = document.getElementById(SUMMARY_ID);

    if (!summaryText) {
      if (banner) banner.remove();
      return;
    }

    if (!banner) {
      banner = document.createElement("div");
      banner.id = SUMMARY_ID;
      banner.style.cssText = [
        "margin:10px auto",
        "width:calc(100% - 24px)",
        "max-width:960px",
        "padding:10px 14px",
        "border-radius:10px",
        "background:#ecfeff",
        "border:1px solid #0891b2",
        "color:#0f172a",
        "font-size:13px",
        "font-weight:600",
        "box-sizing:border-box"
      ].join(";");
    }

    banner.textContent = "Prochaine r\u00e9union : " + summaryText;

    const root = document.getElementById("root") || document.body;
    if (banner.parentElement !== root) {
      root.insertBefore(banner, root.firstChild);
    }
  };

  const openOrToggleMeetingPanel = () => {
    let panel = document.getElementById(PANEL_ID);
    if (panel) {
      panel.remove();
      return;
    }

    const current = loadMeeting();
    panel = document.createElement("div");
    panel.id = PANEL_ID;
    panel.style.cssText = [
      "position:fixed",
      "top:64px",
      "right:16px",
      "z-index:9999",
      "width:min(420px, calc(100vw - 32px))",
      "background:#ffffff",
      "border:1px solid #cbd5e1",
      "border-radius:12px",
      "padding:16px",
      "box-shadow:0 12px 30px rgba(15,23,42,0.18)",
      "color:#0f172a",
      "font-size:13px",
      "box-sizing:border-box"
    ].join(";");

    panel.innerHTML =
      "<div style='display:flex;justify-content:space-between;align-items:center;margin-bottom:10px;'>" +
        "<strong style='font-size:14px;'>Lieu et date de la prochaine r\u00e9union</strong>" +
        "<button type='button' id='muziki-close-meeting' style='border:none;background:transparent;font-size:16px;cursor:pointer;'>&times;</button>" +
      "</div>" +
      "<label style='display:block;margin-bottom:8px;font-weight:600;'>Date de la r\u00e9union" +
        "<input type='date' id='muziki-meeting-date' value='" + esc(current.date) + "' style='display:block;width:100%;margin-top:4px;padding:7px;border:1px solid #cbd5e1;border-radius:8px;box-sizing:border-box;' />" +
      "</label>" +
      "<label style='display:block;margin-bottom:8px;font-weight:600;'>Heure (optionnel)" +
        "<input type='time' id='muziki-meeting-time' value='" + esc(current.heure) + "' style='display:block;width:100%;margin-top:4px;padding:7px;border:1px solid #cbd5e1;border-radius:8px;box-sizing:border-box;' />" +
      "</label>" +
      "<label style='display:block;margin-bottom:8px;font-weight:600;'>Type de lieu" +
        "<select id='muziki-meeting-lieu-type' style='display:block;width:100%;margin-top:4px;padding:7px;border:1px solid #cbd5e1;border-radius:8px;box-sizing:border-box;'>" +
          "<option value='chez_membre' " + (current.lieuType === "chez_membre" ? "selected" : "") + ">Chez un membre</option>" +
          "<option value='autre' " + (current.lieuType === "autre" ? "selected" : "") + ">Autre lieu / Salle / En ligne</option>" +
        "</select>" +
      "</label>" +
      "<div id='muziki-membre-fields' style='display:" + (current.lieuType === "chez_membre" ? "block" : "none") + ";background:#f8fafc;padding:10px;border-radius:8px;border:1px solid #e2e8f0;margin-bottom:10px;'>" +
        "<label style='display:block;margin-bottom:8px;font-weight:600;'>Nom du membre h\u00f4te" +
          "<input type='text' id='muziki-meeting-membre' value='" + esc(current.membreNom) + "' placeholder='Ex. : Kembela Bihemi' style='display:block;width:100%;margin-top:4px;padding:7px;border:1px solid #cbd5e1;border-radius:8px;background:#fff;box-sizing:border-box;' />" +
        "</label>" +
        "<label style='display:block;font-weight:600;'>Adresse compl\u00e8te chez le membre" +
          "<input type='text' id='muziki-meeting-adresse' value='" + esc(current.adresseMembre) + "' placeholder='N\u00b0, rue, code postal, ville' style='display:block;width:100%;margin-top:4px;padding:7px;border:1px solid #cbd5e1;border-radius:8px;background:#fff;box-sizing:border-box;' />" +
        "</label>" +
      "</div>" +
      "<div id='muziki-autre-fields' style='display:" + (current.lieuType !== "chez_membre" ? "block" : "none") + ";margin-bottom:10px;'>" +
        "<label style='display:block;font-weight:600;'>Lieu de la r\u00e9union" +
          "<input type='text' id='muziki-meeting-autre' value='" + esc(current.lieuAutre) + "' placeholder='Ex. : Salle municipale ou visio' style='display:block;width:100%;margin-top:4px;padding:7px;border:1px solid #cbd5e1;border-radius:8px;box-sizing:border-box;' />" +
        "</label>" +
      "</div>" +
      "<div style='display:flex;gap:8px;justify-content:flex-end;'>" +
        "<button type='button' id='muziki-save-meeting' style='padding:8px 14px;border-radius:8px;border:none;background:#0f766e;color:#ffffff;font-weight:700;cursor:pointer;'>Enregistrer</button>" +
      "</div>";

    document.body.appendChild(panel);

    const selectLieu = panel.querySelector("#muziki-meeting-lieu-type");
    const membreBox = panel.querySelector("#muziki-membre-fields");
    const autreBox = panel.querySelector("#muziki-autre-fields");

    selectLieu.addEventListener("change", () => {
      const isMembre = selectLieu.value === "chez_membre";
      membreBox.style.display = isMembre ? "block" : "none";
      autreBox.style.display = isMembre ? "none" : "block";
    });

    panel.querySelector("#muziki-close-meeting").addEventListener("click", () => panel.remove());

    panel.querySelector("#muziki-save-meeting").addEventListener("click", () => {
      const nextData = {
        date: panel.querySelector("#muziki-meeting-date").value,
        heure: panel.querySelector("#muziki-meeting-time").value,
        lieuType: selectLieu.value,
        membreNom: panel.querySelector("#muziki-meeting-membre").value.trim(),
        adresseMembre: panel.querySelector("#muziki-meeting-adresse").value.trim(),
        lieuAutre: panel.querySelector("#muziki-meeting-autre").value.trim()
      };
      saveMeeting(nextData);
      renderSummaryBanner();
      panel.remove();
    });
  };

  const attachToCreateMenu = () => {
    renderSummaryBanner();

    const selects = Array.from(document.querySelectorAll("select")).filter(
      (s) => !s.closest("#" + PANEL_ID)
    );

    selects.forEach((sel) => {
      const optionsText = Array.from(sel.options).map((o) => (o.textContent || "").toLowerCase());
      const looksLikeCreateMenu =
        optionsText.some((t) => t.includes("cr\u00e9er") || t.includes("creer") || t.includes("nouveau") || t.includes("ajouter")) ||
        (sel.getAttribute("aria-label") || "").toLowerCase().includes("cr\u00e9er") ||
        (sel.getAttribute("aria-label") || "").toLowerCase().includes("creer");

      if (!looksLikeCreateMenu) return;

      const existingOpt = Array.from(sel.options).find((o) => o.value === "prochaine_reunion");
      if (!existingOpt) {
        const opt = document.createElement("option");
        opt.value = "prochaine_reunion";
        opt.textContent = "Lieu et date de la prochaine r\u00e9union";
        sel.appendChild(opt);
      }

      if (!sel.dataset.muzikiMeetingBound) {
        sel.dataset.muzikiMeetingBound = "1";
        sel.addEventListener("change", () => {
          if (sel.value === "prochaine_reunion") {
            openOrToggleMeetingPanel();
            sel.selectedIndex = 0;
          }
        });
      }
    });
  };

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", attachToCreateMenu);
  } else {
    attachToCreateMenu();
  }

  const obs = new MutationObserver(() => attachToCreateMenu());
  obs.observe(document.body || document.documentElement, { childList: true, subtree: true });
  setTimeout(attachToCreateMenu, 300);
})();
/* MUZIKI_NEXT_MEETING_END */

/* MUZIKI_PUBLIER_REUNION_START */
(function initMuzikiPublierReunion() {
  if (typeof window === "undefined") return;

  const STORAGE_KEY = "muziki_prochaine_reunion";
  const BOX_ID = "muziki-publier-reunion-box";

  const loadReunion = () => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) return JSON.parse(raw);
    } catch (_) {}
    return {
      dateReunion: "",
      heureReunion: "",
      typeLieu: "chez_membre",
      membreHote: "",
      adresseMembre: "",
      lieuAutre: ""
    };
  };

  const saveReunion = (val) => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(val));
    } catch (_) {}
  };

  const escHtml = (s) => String(s || "").replace(/'/g, "&#39;");

  const buildReunionText = (val) => {
    const parts = [];
    if (val.dateReunion) {
      parts.push("Prochaine r\u00e9union : " + val.dateReunion + (val.heureReunion ? " \u00e0 " + val.heureReunion : ""));
    }
    if (val.typeLieu === "chez_membre") {
      const membre = val.membreHote ? " chez " + val.membreHote : " chez un membre";
      const adr = val.adresseMembre ? " \u2014 Adresse : " + val.adresseMembre : "";
      parts.push("Lieu : R\u00e9union" + membre + adr);
    } else if (val.lieuAutre) {
      parts.push("Lieu : " + val.lieuAutre);
    }
    return parts.join(" | ");
  };

  const injectIntoPublierForm = () => {
    const bodyText = document.body ? document.body.innerText || "" : "";
    const isPublierScreen = /Publier un document/i.test(bodyText);
    const existing = document.getElementById(BOX_ID);

    if (!isPublierScreen) {
      if (existing) existing.remove();
      return;
    }

    const publishBtn = Array.from(document.querySelectorAll("button")).find((btn) => {
      if (btn.closest("#" + BOX_ID) || btn.closest("#muziki-external-widgets-host")) return false;
      return /^Publier$/i.test((btn.textContent || "").trim());
    });

    if (!publishBtn || !publishBtn.parentElement) return;
    if (existing) return;

    const current = loadReunion();
    const box = document.createElement("div");
    box.id = BOX_ID;
    box.style.cssText = [
      "margin:12px 0",
      "padding:12px",
      "border-radius:10px",
      "background:#f8fafc",
      "border:1px solid #cbd5e1",
      "box-sizing:border-box",
      "font-size:13px",
      "color:#0f172a"
    ].join(";");

    box.innerHTML =
      "<div style='font-weight:700;margin-bottom:8px;color:#334155;'>Lieu et date de la prochaine r\u00e9union</div>" +
      "<div style='display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-bottom:8px;'>" +
        "<label style='font-weight:600;font-size:12px;'>Date r\u00e9union" +
          "<input type='date' id='muziki-pub-date' value='" + escHtml(current.dateReunion) + "' style='display:block;width:100%;margin-top:4px;padding:7px;border:1px solid #cbd5e1;border-radius:8px;background:#fff;box-sizing:border-box;' />" +
        "</label>" +
        "<label style='font-weight:600;font-size:12px;'>Heure (optionnel)" +
          "<input type='time' id='muziki-pub-heure' value='" + escHtml(current.heureReunion) + "' style='display:block;width:100%;margin-top:4px;padding:7px;border:1px solid #cbd5e1;border-radius:8px;background:#fff;box-sizing:border-box;' />" +
        "</label>" +
      "</div>" +
      "<label style='display:block;font-weight:600;font-size:12px;margin-bottom:8px;'>Lieu de la r\u00e9union" +
        "<select id='muziki-pub-lieu-type' style='display:block;width:100%;margin-top:4px;padding:7px;border:1px solid #cbd5e1;border-radius:8px;background:#fff;box-sizing:border-box;'>" +
          "<option value='chez_membre' " + (current.typeLieu === "chez_membre" ? "selected" : "") + ">Chez un membre</option>" +
          "<option value='autre' " + (current.typeLieu === "autre" ? "selected" : "") + ">Autre lieu / Salle / En ligne</option>" +
        "</select>" +
      "</label>" +
      "<div id='muziki-pub-membre-wrap' style='display:" + (current.typeLieu === "chez_membre" ? "block" : "none") + ";'>" +
        "<label style='display:block;font-weight:600;font-size:12px;margin-bottom:8px;'>Nom du membre" +
          "<input type='text' id='muziki-pub-membre' value='" + escHtml(current.membreHote) + "' placeholder='Nom du membre chez qui se tient la r\u00e9union' style='display:block;width:100%;margin-top:4px;padding:7px;border:1px solid #cbd5e1;border-radius:8px;background:#fff;box-sizing:border-box;' />" +
        "</label>" +
        "<label style='display:block;font-weight:600;font-size:12px;'>Adresse compl\u00e8te du membre" +
          "<input type='text' id='muziki-pub-adresse' value='" + escHtml(current.adresseMembre) + "' placeholder='Adresse compl\u00e8te chez le membre' style='display:block;width:100%;margin-top:4px;padding:7px;border:1px solid #cbd5e1;border-radius:8px;background:#fff;box-sizing:border-box;' />" +
        "</label>" +
      "</div>" +
      "<div id='muziki-pub-autre-wrap' style='display:" + (current.typeLieu !== "chez_membre" ? "block" : "none") + ";'>" +
        "<label style='display:block;font-weight:600;font-size:12px;'>Pr\u00e9ciser le lieu" +
          "<input type='text' id='muziki-pub-autre' value='" + escHtml(current.lieuAutre) + "' placeholder='Lieu de la prochaine r\u00e9union' style='display:block;width:100%;margin-top:4px;padding:7px;border:1px solid #cbd5e1;border-radius:8px;background:#fff;box-sizing:border-box;' />" +
        "</label>" +
      "</div>";

    publishBtn.parentElement.insertBefore(box, publishBtn);

    const selLieu = box.querySelector("#muziki-pub-lieu-type");
    const membreWrap = box.querySelector("#muziki-pub-membre-wrap");
    const autreWrap = box.querySelector("#muziki-pub-autre-wrap");

    const persistCurrent = () => {
      const next = {
        dateReunion: box.querySelector("#muziki-pub-date").value,
        heureReunion: box.querySelector("#muziki-pub-heure").value,
        typeLieu: selLieu.value,
        membreHote: box.querySelector("#muziki-pub-membre").value.trim(),
        adresseMembre: box.querySelector("#muziki-pub-adresse").value.trim(),
        lieuAutre: box.querySelector("#muziki-pub-autre").value.trim()
      };
      saveReunion(next);
      return next;
    };

    selLieu.addEventListener("change", () => {
      const isMembre = selLieu.value === "chez_membre";
      membreWrap.style.display = isMembre ? "block" : "none";
      autreWrap.style.display = isMembre ? "none" : "block";
      persistCurrent();
    });

    box.querySelectorAll("input").forEach((inp) => {
      inp.addEventListener("input", persistCurrent);
      inp.addEventListener("change", persistCurrent);
    });

    publishBtn.addEventListener("click", () => {
      const infoText = buildReunionText(persistCurrent());
      if (!infoText) return;
      const textarea = document.querySelector("textarea");
      if (textarea && !textarea.value.includes(infoText)) {
        const setter = Object.getOwnPropertyDescriptor(window.HTMLTextAreaElement.prototype, "value");
        const nextVal = textarea.value ? textarea.value.trim() + "\n\n" + infoText : infoText;
        if (setter && setter.set) {
          setter.set.call(textarea, nextVal);
          textarea.dispatchEvent(new Event("input", { bubbles: true }));
          textarea.dispatchEvent(new Event("change", { bubbles: true }));
        } else {
          textarea.value = nextVal;
        }
      }
    }, true);
  };

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", injectIntoPublierForm);
  } else {
    injectIntoPublierForm();
  }

  const obs = new MutationObserver(() => injectIntoPublierForm());
  obs.observe(document.body || document.documentElement, { childList: true, subtree: true });
  setTimeout(injectIntoPublierForm, 250);
})();
/* MUZIKI_PUBLIER_REUNION_END */

/* MUZIKI_PROFIL_MEMBRE_START */
(function initMuzikiProfilEtSelectMembreSafe() {
  if (typeof window === "undefined") return;
  if (window.__MUZIKI_PROFIL_SAFE_LOADED__) return;
  window.__MUZIKI_PROFIL_SAFE_LOADED__ = true;

  const PROFILES_STORAGE_KEY = "muziki_profils_membres";
  const ADDR_STORAGE_KEY = "muziki_adresses_membres";
  const MEETING_STORAGE_KEY = "muziki_prochaine_reunion";
  const MODAL_ID = "muziki-membre-profil-modal";
  const SELECT_ID = "muziki-meeting-membre-select";

  const loadProfiles = () => {
    try {
      const raw = localStorage.getItem(PROFILES_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === "object") return parsed;
      }
    } catch (_) {}
    return {};
  };

  const saveProfile = (originalKey, profileObj) => {
    if (!profileObj || !profileObj.nom) return;
    const map = loadProfiles();
    const cleanName = String(profileObj.nom).trim();
    if (originalKey && originalKey.trim() && originalKey.trim() !== cleanName) {
      delete map[originalKey.trim()];
    }
    map[cleanName] = {
      nom: cleanName,
      statut: String(profileObj.statut || "").trim(),
      telephone: String(profileObj.telephone || "").trim(),
      email: String(profileObj.email || "").trim(),
      adresse: String(profileObj.adresse || "").trim(),
      conjoint: String(profileObj.conjoint || "").trim(),
      nbEnfants: String(profileObj.nbEnfants || "").trim(),
      nomsEnfants: String(profileObj.nomsEnfants || "").trim(),
      nbFreresSoeurs: String(profileObj.nbFreresSoeurs || "").trim(),
      nomsFreresSoeurs: String(profileObj.nomsFreresSoeurs || "").trim(),
      pere: String(profileObj.pere || "").trim(),
      mere: String(profileObj.mere || "").trim()
    };
    try {
      localStorage.setItem(PROFILES_STORAGE_KEY, JSON.stringify(map));
    } catch (_) {}

    try {
      const addrRaw = localStorage.getItem(ADDR_STORAGE_KEY);
      const addrMap = addrRaw ? JSON.parse(addrRaw) : {};
      if (originalKey && originalKey.trim() && originalKey.trim() !== cleanName) {
        delete addrMap[originalKey.trim()];
      }
      addrMap[cleanName] = map[cleanName].adresse;
      localStorage.setItem(ADDR_STORAGE_KEY, JSON.stringify(addrMap));
    } catch (_) {}
  };

  const loadMeeting = () => {
    try {
      const raw = localStorage.getItem(MEETING_STORAGE_KEY);
      if (raw) return JSON.parse(raw);
    } catch (_) {}
    return {
      dateReunion: "",
      heureReunion: "",
      typeLieu: "chez_membre",
      membreHote: "",
      adresseMembre: "",
      lieuAutre: ""
    };
  };

  const saveMeeting = (next) => {
    try {
      localStorage.setItem(MEETING_STORAGE_KEY, JSON.stringify(next));
    } catch (_) {}
  };

  const esc = (v) => String(v || "").replace(/'/g, "&#39;");

  const extractNameAndStatusFromCard = (card) => {
    let memberName = "";
    let statusText = "";

    const ignored = new Set([
      "modifier",
      "contacter",
      "retirer",
      "retirer (motif)",
      "profil",
      "a jour",
      "non a jour",
      "non \u00e0 jour",
      "synth\u00e8se",
      "synthese",
      "membres",
      "cotisations",
      "odj & pv",
      "archives"
    ]);

    const nodes = Array.from(card.querySelectorAll("h1, h2, h3, h4, strong, b, span, p, div"))
      .filter((el) => el.children.length === 0)
      .slice(0, 10);

    for (const el of nodes) {
      const txt = (el.textContent || "").trim();
      if (!txt) continue;
      if (/^(a jour|non a jour|non \u00e0 jour)$/i.test(txt)) {
        statusText = txt;
        continue;
      }
      const lower = txt.toLowerCase();
      if (ignored.has(lower) || /^retirer/i.test(lower)) continue;
      if (!memberName && txt.length >= 2 && txt.length <= 55) {
        memberName = txt;
      }
    }

    return { memberName, statusText };
  };

  const readDomFormHints = (memberName) => {
    const hints = { adresse: "", telephone: "", email: "", conjoint: "", nomsEnfants: "" };
    const clean = String(memberName || "").trim().toLowerCase();
    const inputs = Array.from(document.querySelectorAll("input, textarea")).filter(
      (el) => !el.closest("#" + MODAL_ID)
    );

    inputs.forEach((inp) => {
      const ph = (inp.getAttribute("placeholder") || "").toLowerCase();
      const val = (inp.value || "").trim();
      if (!val) return;
      if (!hints.telephone && /t\u00e9l|tel|phone/i.test(ph)) hints.telephone = val;
      if (!hints.email && /mail|courriel/i.test(ph)) hints.email = val;
      if (!hints.adresse && /adresse/i.test(ph)) hints.adresse = val;
      if (!hints.conjoint && /conjoint|\u00e9pouse|epouse/i.test(ph)) hints.conjoint = val;
      if (!hints.nomsEnfants && /enfants/i.test(ph)) hints.nomsEnfants = val;
    });

    if (clean) {
      try {
        for (let i = 0; i < localStorage.length; i++) {
          const key = localStorage.key(i);
          if (!key || key === PROFILES_STORAGE_KEY || key === MEETING_STORAGE_KEY) continue;
          const raw = localStorage.getItem(key);
          if (!raw || !raw.toLowerCase().includes(clean)) continue;
          const parsed = JSON.parse(raw);
          const arr = Array.isArray(parsed)
            ? parsed
            : (parsed && Array.isArray(parsed.membres) ? parsed.membres : []);
          const item = arr.find((entry) => {
            if (!entry || typeof entry !== "object") return false;
            const full = [entry.prenom, entry.nom, entry.name, entry.nomComplet]
              .filter(Boolean)
              .join(" ")
              .toLowerCase();
            return full.includes(clean) || clean.includes(full);
          });
          if (item) {
            if (!hints.adresse) hints.adresse = String(item.adresse || item.address || item.adresseComplete || "").trim();
            if (!hints.telephone) hints.telephone = String(item.telephone || item.tel || item.phone || "").trim();
            if (!hints.email) hints.email = String(item.email || item.mail || "").trim();
            if (!hints.conjoint) hints.conjoint = String(item.conjoint || item.epouse || item.conjointe || "").trim();
            if (!hints.nomsEnfants) hints.nomsEnfants = String(item.nomsEnfants || item.enfants || "").trim();
          }
        }
      } catch (_) {}
    }

    return hints;
  };

  const getMemberProfileData = (memberName, fallbackStatus, cardEl) => {
    const clean = String(memberName || "").trim();
    const profiles = loadProfiles();
    const lower = clean.toLowerCase();

    let stored = profiles[clean];
    if (!stored && clean) {
      const matchKey = Object.keys(profiles).find((k) => k.toLowerCase() === lower);
      if (matchKey) stored = profiles[matchKey];
    }

    let cardAddr = "";
    if (cardEl) {
      const txt = cardEl.textContent || "";
      const mAddr = txt.match(/(?:Adresse\s*:?\s*)([^\n]+)/i);
      if (mAddr && mAddr[1]) cardAddr = mAddr[1].trim();
    }

    const hints = readDomFormHints(clean);

    return {
      nom: (stored && stored.nom) || clean || "Membre",
      statut: (stored && stored.statut) || fallbackStatus || "Non pr\u00e9cis\u00e9",
      adresse: (stored && stored.adresse) || cardAddr || hints.adresse || "",
      telephone: (stored && stored.telephone) || hints.telephone || "",
      email: (stored && stored.email) || hints.email || "",
      conjoint: (stored && stored.conjoint) || hints.conjoint || "",
      nbEnfants: (stored && stored.nbEnfants) || "",
      nomsEnfants: (stored && stored.nomsEnfants) || hints.nomsEnfants || "",
      nbFreresSoeurs: (stored && stored.nbFreresSoeurs) || "",
      nomsFreresSoeurs: (stored && stored.nomsFreresSoeurs) || "",
      pere: (stored && stored.pere) || "",
      mere: (stored && stored.mere) || ""
    };
  };

  const collectKnownMembers = () => {
    const names = new Set();
    const profiles = loadProfiles();
    Object.keys(profiles).forEach((k) => {
      const p = profiles[k];
      const finalName = (p && p.nom ? p.nom : k || "").trim();
      if (finalName && !/^synth\u00e8se$/i.test(finalName)) names.add(finalName);
    });

    const profilBtns = Array.from(document.querySelectorAll("button[data-muziki-profil-btn='1']"));
    profilBtns.forEach((btn) => {
      const mName = btn.dataset.muzikiMemberName || "";
      if (mName && !/^synth\u00e8se$/i.test(mName)) names.add(mName);
    });

    return Array.from(names);
  };

  const syncMeetingAddressIfSelected = (memberName, newAddress) => {
    const sel = document.getElementById(SELECT_ID);
    const addrInput = document.getElementById("muziki-pub-adresse");
    const nameInput = document.getElementById("muziki-pub-membre");
    if (sel && sel.value === memberName && addrInput && addrInput.value !== newAddress) {
      addrInput.value = newAddress;
    }
    if (nameInput && nameInput.value.trim() === memberName && addrInput && addrInput.value !== newAddress) {
      addrInput.value = newAddress;
    }
    const curMeeting = loadMeeting();
    if (curMeeting.membreHote === memberName && curMeeting.adresseMembre !== newAddress) {
      saveMeeting({ ...curMeeting, adresseMembre: newAddress });
    }
  };

  const openMemberProfileModal = (rawName, fallbackStatus, cardEl) => {
    const existing = document.getElementById(MODAL_ID);
    if (existing) existing.remove();

    let currentProfile = getMemberProfileData(rawName, fallbackStatus, cardEl);
    let isEditingProfile = false;

    const modal = document.createElement("div");
    modal.id = MODAL_ID;
    modal.style.cssText = [
      "position:fixed",
      "inset:0",
      "z-index:10000",
      "background:rgba(15,23,42,0.45)",
      "display:flex",
      "align-items:center",
      "justify-content:center",
      "padding:14px",
      "box-sizing:border-box"
    ].join(";");

    const readFormStateFromModal = () => {
      const addrInput = modal.querySelector("#muziki-profil-addr-input");
      const nomInput = modal.querySelector("#muziki-edit-nom");
      const statutSel = modal.querySelector("#muziki-edit-statut");
      const telInput = modal.querySelector("#muziki-edit-tel");
      const emailInput = modal.querySelector("#muziki-edit-email");
      const conjointInput = modal.querySelector("#muziki-edit-conjoint");
      const nbEnfantsInput = modal.querySelector("#muziki-edit-nb-enfants");
      const nomsEnfantsInput = modal.querySelector("#muziki-edit-noms-enfants");
      const nbFreresInput = modal.querySelector("#muziki-edit-nb-freres");
      const nomsFreresInput = modal.querySelector("#muziki-edit-noms-freres");
      const pereInput = modal.querySelector("#muziki-edit-pere");
      const mereInput = modal.querySelector("#muziki-edit-mere");

      return {
        nom: nomInput ? nomInput.value.trim() || currentProfile.nom : currentProfile.nom,
        statut: statutSel ? statutSel.value : currentProfile.statut,
        telephone: telInput ? telInput.value.trim() : currentProfile.telephone,
        email: emailInput ? emailInput.value.trim() : currentProfile.email,
        adresse: addrInput ? addrInput.value.trim() : currentProfile.adresse,
        conjoint: conjointInput ? conjointInput.value.trim() : currentProfile.conjoint,
        nbEnfants: nbEnfantsInput ? nbEnfantsInput.value.trim() : currentProfile.nbEnfants,
        nomsEnfants: nomsEnfantsInput ? nomsEnfantsInput.value.trim() : currentProfile.nomsEnfants,
        nbFreresSoeurs: nbFreresInput ? nbFreresInput.value.trim() : currentProfile.nbFreresSoeurs,
        nomsFreresSoeurs: nomsFreresInput ? nomsFreresInput.value.trim() : currentProfile.nomsFreresSoeurs,
        pere: pereInput ? pereInput.value.trim() : currentProfile.pere,
        mere: mereInput ? mereInput.value.trim() : currentProfile.mere
      };
    };

    const renderModalContent = () => {
      const enfantsResume =
        currentProfile.nbEnfants || currentProfile.nomsEnfants
          ? (currentProfile.nbEnfants ? currentProfile.nbEnfants + " enfant(s)" : "") +
            (currentProfile.nbEnfants && currentProfile.nomsEnfants ? " — " : "") +
            (currentProfile.nomsEnfants || "")
          : "Non renseign\u00e9";

      const freresResume =
        currentProfile.nbFreresSoeurs || currentProfile.nomsFreresSoeurs
          ? (currentProfile.nbFreresSoeurs ? currentProfile.nbFreresSoeurs + " fr\u00e8re(s) / s\u0153ur(s)" : "") +
            (currentProfile.nbFreresSoeurs && currentProfile.nomsFreresSoeurs ? " — " : "") +
            (currentProfile.nomsFreresSoeurs || "")
          : "Non renseign\u00e9";

      modal.innerHTML =
        "<div style='width:min(520px,100%);max-height:90vh;overflow-y:auto;background:#ffffff;border-radius:12px;padding:18px;box-shadow:0 18px 40px rgba(15,23,42,0.28);color:#0f172a;font-size:13px;box-sizing:border-box;'>" +
          "<div style='display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:12px;'>" +
            "<div style='display:flex;align-items:center;gap:8px;'>" +
              "<strong style='font-size:15px;'>Informations du membre</strong>" +
              "<button type='button' id='muziki-toggle-edit-profil' style='padding:3px 9px;font-size:11px;font-weight:700;border-radius:6px;border:1px solid #0284c7;background:" + (isEditingProfile ? "#0284c7" : "#f0f9ff") + ";color:" + (isEditingProfile ? "#ffffff" : "#0369a1") + ";cursor:pointer;'>" +
                (isEditingProfile ? "Aper\u00e7u" : "Modifier") +
              "</button>" +
            "</div>" +
            "<button type='button' id='muziki-close-profil' style='border:none;background:transparent;font-size:18px;cursor:pointer;line-height:1;'>&times;</button>" +
          "</div>" +

          (!isEditingProfile
            ? "<div style='background:#f8fafc;border:1px solid #e2e8f0;border-radius:10px;padding:12px;margin-bottom:12px;line-height:1.6;'>" +
                "<div><strong>Nom :</strong> " + esc(currentProfile.nom) + "</div>" +
                "<div><strong>Statut :</strong> " + esc(currentProfile.statut) + "</div>" +
                "<div><strong>Adresse :</strong> " + esc(currentProfile.adresse || "Non renseign\u00e9e") + "</div>" +
                "<div><strong>T\u00e9l\u00e9phone :</strong> " + esc(currentProfile.telephone || "Non renseign\u00e9") + "</div>" +
                "<div><strong>E-mail :</strong> " + esc(currentProfile.email || "Non renseign\u00e9") + "</div>" +
                "<hr style='border:none;border-top:1px solid #e2e8f0;margin:8px 0;' />" +
                "<div><strong>\u00c9pouse / conjoint(e) :</strong> " + esc(currentProfile.conjoint || "Non renseign\u00e9(e)") + "</div>" +
                "<div><strong>Enfants (nombre et noms) :</strong> " + esc(enfantsResume) + "</div>" +
                "<div><strong>Fr\u00e8res et s\u0153urs (nombre et noms) :</strong> " + esc(freresResume) + "</div>" +
                "<div><strong>P\u00e8re (nom et pr\u00e9nom) :</strong> " + esc(currentProfile.pere || "Non renseign\u00e9") + "</div>" +
                "<div><strong>M\u00e8re (nom et pr\u00e9nom) :</strong> " + esc(currentProfile.mere || "Non renseign\u00e9e") + "</div>" +
              "</div>"
            : "<div style='background:#f8fafc;border:1px solid #cbd5e1;border-radius:10px;padding:12px;margin-bottom:12px;'>" +
                "<label style='display:block;font-weight:600;font-size:12px;margin-bottom:8px;'>Nom complet" +
                  "<input type='text' id='muziki-edit-nom' value='" + esc(currentProfile.nom) + "' style='display:block;width:100%;margin-top:3px;padding:7px;border:1px solid #cbd5e1;border-radius:8px;background:#fff;box-sizing:border-box;' />" +
                "</label>" +
                "<label style='display:block;font-weight:600;font-size:12px;margin-bottom:8px;'>Statut" +
                  "<select id='muziki-edit-statut' style='display:block;width:100%;margin-top:3px;padding:7px;border:1px solid #cbd5e1;border-radius:8px;background:#fff;box-sizing:border-box;'>" +
                    "<option value='A JOUR' " + (/^a jour$/i.test(currentProfile.statut) ? "selected" : "") + ">A JOUR</option>" +
                    "<option value='NON A JOUR' " + (/non.*jour/i.test(currentProfile.statut) ? "selected" : "") + ">NON A JOUR</option>" +
                  "</select>" +
                "</label>" +
                "<div style='display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-bottom:8px;'>" +
                  "<label style='font-weight:600;font-size:12px;'>T\u00e9l\u00e9phone" +
                    "<input type='text' id='muziki-edit-tel' value='" + esc(currentProfile.telephone) + "' placeholder='06 ...' style='display:block;width:100%;margin-top:3px;padding:7px;border:1px solid #cbd5e1;border-radius:8px;background:#fff;box-sizing:border-box;' />" +
                  "</label>" +
                  "<label style='font-weight:600;font-size:12px;'>E-mail" +
                    "<input type='email' id='muziki-edit-email' value='" + esc(currentProfile.email) + "' placeholder='nom@exemple.fr' style='display:block;width:100%;margin-top:3px;padding:7px;border:1px solid #cbd5e1;border-radius:8px;background:#fff;box-sizing:border-box;' />" +
                  "</label>" +
                "</div>" +
                "<hr style='border:none;border-top:1px solid #cbd5e1;margin:10px 0;' />" +
                "<div style='font-weight:700;font-size:12px;color:#0369a1;margin-bottom:8px;'>Informations familiales</div>" +
                "<label style='display:block;font-weight:600;font-size:12px;margin-bottom:8px;'>\u00c9pouse / conjoint(e) (nom et pr\u00e9nom)" +
                  "<input type='text' id='muziki-edit-conjoint' value='" + esc(currentProfile.conjoint) + "' placeholder='Nom et pr\u00e9nom de l\u0027\u00e9pouse ou conjoint(e)' style='display:block;width:100%;margin-top:3px;padding:7px;border:1px solid #cbd5e1;border-radius:8px;background:#fff;box-sizing:border-box;' />" +
                "</label>" +
                "<div style='display:grid;grid-template-columns:110px 1fr;gap:8px;margin-bottom:8px;'>" +
                  "<label style='font-weight:600;font-size:12px;'>Nb enfants" +
                    "<input type='number' min='0' id='muziki-edit-nb-enfants' value='" + esc(currentProfile.nbEnfants) + "' placeholder='0' style='display:block;width:100%;margin-top:3px;padding:7px;border:1px solid #cbd5e1;border-radius:8px;background:#fff;box-sizing:border-box;' />" +
                  "</label>" +
                  "<label style='font-weight:600;font-size:12px;'>Noms des enfants" +
                    "<input type='text' id='muziki-edit-noms-enfants' value='" + esc(currentProfile.nomsEnfants) + "' placeholder='Pr\u00e9noms / noms s\u00e9par\u00e9s par virgule' style='display:block;width:100%;margin-top:3px;padding:7px;border:1px solid #cbd5e1;border-radius:8px;background:#fff;box-sizing:border-box;' />" +
                  "</label>" +
                "</div>" +
                "<div style='display:grid;grid-template-columns:110px 1fr;gap:8px;margin-bottom:8px;'>" +
                  "<label style='font-weight:600;font-size:12px;'>Nb fr\u00e8res/s\u0153urs" +
                    "<input type='number' min='0' id='muziki-edit-nb-freres' value='" + esc(currentProfile.nbFreresSoeurs) + "' placeholder='0' style='display:block;width:100%;margin-top:3px;padding:7px;border:1px solid #cbd5e1;border-radius:8px;background:#fff;box-sizing:border-box;' />" +
                  "</label>" +
                  "<label style='font-weight:600;font-size:12px;'>Noms des fr\u00e8res et s\u0153urs" +
                    "<input type='text' id='muziki-edit-noms-freres' value='" + esc(currentProfile.nomsFreresSoeurs) + "' placeholder='Noms et pr\u00e9noms des fr\u00e8res et s\u0153urs' style='display:block;width:100%;margin-top:3px;padding:7px;border:1px solid #cbd5e1;border-radius:8px;background:#fff;box-sizing:border-box;' />" +
                  "</label>" +
                "</div>" +
                "<div style='display:grid;grid-template-columns:1fr 1fr;gap:8px;'>" +
                  "<label style='font-weight:600;font-size:12px;'>P\u00e8re (nom et pr\u00e9nom)" +
                    "<input type='text' id='muziki-edit-pere' value='" + esc(currentProfile.pere) + "' placeholder='Nom et pr\u00e9nom du p\u00e8re' style='display:block;width:100%;margin-top:3px;padding:7px;border:1px solid #cbd5e1;border-radius:8px;background:#fff;box-sizing:border-box;' />" +
                  "</label>" +
                  "<label style='font-weight:600;font-size:12px;'>M\u00e8re (nom et pr\u00e9nom)" +
                    "<input type='text' id='muziki-edit-mere' value='" + esc(currentProfile.mere) + "' placeholder='Nom et pr\u00e9nom de la m\u00e8re' style='display:block;width:100%;margin-top:3px;padding:7px;border:1px solid #cbd5e1;border-radius:8px;background:#fff;box-sizing:border-box;' />" +
                  "</label>" +
                "</div>" +
              "</div>") +

          "<label style='display:block;font-weight:600;font-size:12px;margin-bottom:12px;'>Adresse rapide du membre (pour les r\u00e9unions)" +
            "<input type='text' id='muziki-profil-addr-input' value='" + esc(currentProfile.adresse) + "' placeholder='Ex. : 4 All\u00e9e Pauline Isabelle Utile, 44200 Nantes' style='display:block;width:100%;margin-top:4px;padding:8px;border:1px solid #cbd5e1;border-radius:8px;box-sizing:border-box;' />" +
          "</label>" +

          "<div style='display:flex;gap:8px;justify-content:flex-end;'>" +
            "<button type='button' id='muziki-cancel-profil' style='padding:8px 12px;border-radius:8px;border:1px solid #cbd5e1;background:#ffffff;color:#0f172a;font-weight:600;cursor:pointer;'>Fermer</button>" +
            "<button type='button' id='muziki-save-profil-all' style='padding:8px 14px;border-radius:8px;border:none;background:#0f766e;color:#ffffff;font-weight:700;cursor:pointer;'>Enregistrer</button>" +
          "</div>" +
          "</div>";



      

      modal.querySelector("#muziki-close-profil").addEventListener("click", () => modal.remove());
      modal.querySelector("#muziki-cancel-profil").addEventListener("click", () => modal.remove());

      modal.querySelector("#muziki-toggle-edit-profil").addEventListener("click", () => {
        currentProfile = readFormStateFromModal();
        isEditingProfile = !isEditingProfile;
        renderModalContent();
      });

      modal.querySelector("#muziki-save-profil-all").addEventListener("click", () => {
        const updated = readFormStateFromModal();
        saveProfile(rawName, updated);
        syncMeetingAddressIfSelected(updated.nom, updated.adresse);
        enhanceMeetingMemberDropdown();
        modal.remove();
      });
    };

    renderModalContent();
    document.body.appendChild(modal);

    modal.addEventListener("click", (e) => {
      if (e.target === modal) modal.remove();
    });
  };

  let isRunning = false;
  const cleanupModifierButtonsAndAddProfil = () => {
    if (isRunning || document.getElementById(MODAL_ID)) return;
    isRunning = true;
    try {
      const allBtns = Array.from(document.querySelectorAll("button")).filter(
        (btn) => !btn.closest("#" + MODAL_ID) && !btn.closest("#muziki-external-widgets-host")
      );

      allBtns.forEach((btn) => {
        if (/^Modifier$/i.test((btn.textContent || "").trim())) {
          btn.remove();
        }
      });

      const retirerButtons = Array.from(document.querySelectorAll("button")).filter((btn) => {
        if (btn.closest("#" + MODAL_ID) || btn.closest("#muziki-external-widgets-host")) return false;
        if (btn.dataset.muzikiProfilBtn === "1") return false;
        return /^Retirer/i.test((btn.textContent || "").trim());
      });

      retirerButtons.forEach((retirerBtn) => {
        const parent = retirerBtn.parentElement;
        if (!parent) return;
        if (parent.querySelector("button[data-muziki-profil-btn='1']")) return;

        let card = parent;
        for (let i = 0; i < 4 && card.parentElement; i++) {
          card = card.parentElement;
          if (card.querySelectorAll("button").length >= 2) break;
        }

        const { memberName, statusText } = extractNameAndStatusFromCard(card);
        if (!memberName || /^synth\u00e8se$/i.test(memberName)) return;

        const profilBtn = document.createElement("button");
        profilBtn.type = "button";
        profilBtn.textContent = "Profil";
        profilBtn.title = "Voir les informations du membre";
        profilBtn.dataset.muzikiProfilBtn = "1";
        profilBtn.dataset.muzikiMemberName = memberName;
        profilBtn.style.cssText = retirerBtn.style.cssText || "";
        profilBtn.style.border = "1px solid #0284c7";
        profilBtn.style.background = "#f0f9ff";
        profilBtn.style.color = "#0369a1";
        profilBtn.style.fontWeight = "600";
        profilBtn.style.cursor = "pointer";

        profilBtn.addEventListener("click", (e) => {
          e.preventDefault();
          e.stopPropagation();
          openMemberProfileModal(memberName, statusText, card);
        });

        parent.appendChild(profilBtn);
      });
    } finally {
      isRunning = false;
    }
  };

  const enhanceMeetingMemberDropdown = () => {
    const addrInput = document.getElementById("muziki-pub-adresse");
    const nameInput = document.getElementById("muziki-pub-membre");
    const membreWrap = document.getElementById("muziki-pub-membre-wrap");
    if (!addrInput || !nameInput || !membreWrap) return;

    const members = collectKnownMembers();
    let dropdown = document.getElementById(SELECT_ID);

    if (!dropdown) {
      dropdown = document.createElement("select");
      dropdown.id = SELECT_ID;
      dropdown.style.cssText =
        "display:block;width:100%;margin-top:4px;margin-bottom:8px;padding:7px;border:1px solid #0284c7;border-radius:8px;background:#f0f9ff;color:#0f172a;font-weight:600;box-sizing:border-box;";

      const label = document.createElement("label");
      label.style.cssText = "display:block;font-weight:600;font-size:12px;margin-bottom:4px;color:#0369a1;";
      label.textContent = "S\u00e9lectionner un membre (remplit l\u0027adresse ci-dessous)";

      membreWrap.insertBefore(label, membreWrap.firstChild);
      label.appendChild(dropdown);

      dropdown.addEventListener("change", () => {
        const chosen = dropdown.value;
        if (!chosen) return;
        if (nameInput.value !== chosen) {
          nameInput.value = chosen;
        }
        const prof = getMemberProfileData(chosen, "", null);
        if (prof && prof.adresse && addrInput.value !== prof.adresse) {
          addrInput.value = prof.adresse;
        }
      });
    }

    const currentVal = dropdown.value || nameInput.value || "";
    const optionsHtml =
      "<option value=''>-- Choisir un membre --</option>" +
      members
        .map((m) => "<option value='" + esc(m) + "'" + (m === currentVal ? " selected" : "") + ">" + esc(m) + "</option>")
        .join("");

    if (dropdown.innerHTML !== optionsHtml) {
      dropdown.innerHTML = optionsHtml;
    }
  };

  const tick = () => {
    if (document.getElementById(MODAL_ID)) return;
    cleanupModifierButtonsAndAddProfil();
    enhanceMeetingMemberDropdown();
  };

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", () => setTimeout(tick, 200));
  } else {
    setTimeout(tick, 200);
  }

  window.addEventListener("hashchange", () => setTimeout(tick, 200));
  window.addEventListener("popstate", () => setTimeout(tick, 200));
  ((fn, ms) => { console.debug('interval skipped'); return 0; })(tick, 2500);
})();
/* MUZIKI_PROFIL_MEMBRE_END */



if (typeof window !== "undefined" && !window.__MUZIKI_CONNEXION_BOUND__) {
  window.__MUZIKI_CONNEXION_BOUND__ = true;
  window.addEventListener("muziki:open-signup", () => {
    if (document.getElementById("muziki-connexion-modal-overlay")) return;
    const savedRaw = (() => { try { return JSON.parse(localStorage.getItem("muziki_config_installation") || "{}"); } catch (_) { return {}; } })();
    const overlay = document.createElement("div");
    overlay.id = "muziki-connexion-modal-overlay";
    overlay.style.cssText = "position:fixed;inset:0;z-index:99999;background:rgba(15,23,42,0.58);display:flex;align-items:center;justify-content:center;padding:14px;box-sizing:border-box;";
    overlay.innerHTML =
      "<div style='width:100%;max-width:520px;max-height:90dvh;overflow-y:auto;background:#ffffff;color:#0f172a;border-radius:14px;padding:18px;box-shadow:0 20px 45px rgba(15,23,42,0.3);box-sizing:border-box;font-family:inherit;'>" +
        "<div style='display:flex;justify-content:space-between;align-items:center;margin-bottom:12px;'>" +
          "<h3 style='margin:0;font-size:17px;font-weight:800;'>Inscription / Configuration Association</h3>" +
          "<button type='button' id='mc-close-top' style='border:1px solid #cbd5e1;background:#f8fafc;color:#0f172a;border-radius:8px;padding:4px 10px;font-weight:700;cursor:pointer;'>Fermer</button>" +
        "</div>" +
        "<form id='mc-signup-form' style='display:flex;flex-direction:column;gap:10px;font-size:13px;'>" +
          "<label style='font-weight:700;'>Nom de l'association<input name='nom' type='text' required value='" + (savedRaw.nom || "").replace(/'/g, "&#39;") + "' placeholder='Ex. : Association Muziki' style='display:block;width:100%;margin-top:4px;padding:8px;border-radius:8px;border:1px solid #cbd5e1;background:#ffffff;color:#0f172a;box-sizing:border-box;' /></label>" +
          "<label style='font-weight:700;'>Logo (URL ou fichier dans /public, ex. : /logo.png)<input name='logo' type='text' value='" + (savedRaw.logo || "").replace(/'/g, "&#39;") + "' placeholder='/logo.png' style='display:block;width:100%;margin-top:4px;padding:8px;border-radius:8px;border:1px solid #cbd5e1;background:#ffffff;color:#0f172a;box-sizing:border-box;' /></label>" +
          "<label style='font-weight:700;'>Adresse du siege<input name='adresseSiege' type='text' required value='" + (savedRaw.adresseSiege || "").replace(/'/g, "&#39;") + "' placeholder='N°, rue, code postal, ville' style='display:block;width:100%;margin-top:4px;padding:8px;border-radius:8px;border:1px solid #cbd5e1;background:#ffffff;color:#0f172a;box-sizing:border-box;' /></label>" +
          "<label style='font-weight:700;'>Telephone<input name='telephone' type='tel' required value='" + (savedRaw.telephone || "").replace(/'/g, "&#39;") + "' placeholder='+33 6 ... / +242 ...' style='display:block;width:100%;margin-top:4px;padding:8px;border-radius:8px;border:1px solid #cbd5e1;background:#ffffff;color:#0f172a;box-sizing:border-box;' /></label>" +
          "<label style='font-weight:700;'>Adresse e-mail<input name='email' type='email' required value='" + (savedRaw.email || "").replace(/'/g, "&#39;") + "' placeholder='president@association.org' style='display:block;width:100%;margin-top:4px;padding:8px;border-radius:8px;border:1px solid #cbd5e1;background:#ffffff;color:#0f172a;box-sizing:border-box;' /></label>" +
          "<label style='font-weight:700;'>Nom du President<input name='presidentNom' type='text' value='" + (savedRaw.presidentNom || "").replace(/'/g, "&#39;") + "' placeholder='Prenom et nom' style='display:block;width:100%;margin-top:4px;padding:8px;border-radius:8px;border:1px solid #cbd5e1;background:#ffffff;color:#0f172a;box-sizing:border-box;' /></label>" +
          "<div style='display:grid;grid-template-columns:1fr 1fr;gap:8px;'>" +
            "<label style='font-weight:700;'>Pays<input name='pays' type='text' value='" + (savedRaw.pays || "").replace(/'/g, "&#39;") + "' placeholder='France / Congo...' style='display:block;width:100%;margin-top:4px;padding:8px;border-radius:8px;border:1px solid #cbd5e1;background:#ffffff;color:#0f172a;box-sizing:border-box;' /></label>" +
            "<label style='font-weight:700;'>Devise & Cotisation<input name='cotisation' type='text' value='" + (savedRaw.cotisation || "").replace(/'/g, "&#39;") + "' placeholder='20 EUR ou 2000 XAF' style='display:block;width:100%;margin-top:4px;padding:8px;border-radius:8px;border:1px solid #cbd5e1;background:#ffffff;color:#0f172a;box-sizing:border-box;' /></label>" +
          "</div>" +
          "<div style='display:flex;justify-content:flex-end;gap:8px;margin-top:8px;'>" +
            "<button type='button' id='mc-cancel' style='padding:9px 14px;border-radius:8px;border:1px solid #cbd5e1;background:#f8fafc;color:#0f172a;font-weight:700;cursor:pointer;'>Annuler</button>" +
            "<button type='submit' style='padding:9px 16px;border-radius:8px;border:none;background:#0f766e;color:#ffffff;font-weight:800;cursor:pointer;'>Enregistrer l'inscription</button>" +
          "</div>" +
        "</form>" +
      "</div>";
    document.body.appendChild(overlay);
    const closeModal = () => overlay.remove();
    overlay.querySelector("#mc-close-top").addEventListener("click", closeModal);
    overlay.querySelector("#mc-cancel").addEventListener("click", closeModal);
    overlay.querySelector("#mc-signup-form").addEventListener("submit", (ev) => {
      ev.preventDefault();
      const fd = new FormData(ev.currentTarget);
      const data = {
        nom: String(fd.get("nom") || "").trim(),
        logo: String(fd.get("logo") || "").trim(),
        adresseSiege: String(fd.get("adresseSiege") || "").trim(),
        telephone: String(fd.get("telephone") || "").trim(),
        email: String(fd.get("email") || "").trim(),
        presidentNom: String(fd.get("presidentNom") || "").trim(),
        pays: String(fd.get("pays") || "").trim(),
        cotisation: String(fd.get("cotisation") || "").trim(),
        updatedAt: new Date().toISOString()
      };
      try {
        localStorage.setItem("muziki_config_installation", JSON.stringify(data));
        localStorage.setItem("muziki_inscription_complete", "true");
      } catch (_) {}
      closeModal();
    });
  });
}








/* MUZIKI_REUNION_PRESENCE_START */
if (typeof window !== "undefined" && !window.__MUZIKI_REUNION_PRESENCE_V2__) {
  window.__MUZIKI_REUNION_PRESENCE_V2__ = true;

  const MOTIFS_PREDEFINIS = [
    "Cotisation mensuelle",
    "Achat materiel / logistique",
    "Location salle / reunion",
    "Evenement / ceremonie",
    "Aide / solidarite membre",
    "Frais bancaires / administratifs",
    "Autre motif (saisie libre)"
  ];

  const removeUnwantedButtons = () => {
    document.getElementById("muziki-btn-connexion")?.remove();
    document.querySelectorAll("button").forEach((btn) => {
      const label = (btn.textContent || "").trim().toLowerCase().replace(/\s+/g, " ");
      if (label === "connexion" || label === "parametres installation" || label === "paramètres installation") {
        btn.style.setProperty("display", "none", "important");
        btn.setAttribute("disabled", "true");
        btn.remove();
      }
    });
  };

  const collectMemberNames = () => {
    const names = new Set();
    try {
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i) || "";
        if (k.toLowerCase().includes("membre") || k.toLowerCase().includes("member") || k.toLowerCase().includes("adherent")) {
          const val = JSON.parse(localStorage.getItem(k) || "null");
          const walk = (item) => {
            if (!item) return;
            if (Array.isArray(item)) return item.forEach(walk);
            if (typeof item === "object") {
              const candidate = item.nomComplet || item.fullName || item.name || item.nom || item.prenom;
              if (typeof candidate === "string" && candidate.trim().length > 1 && !candidate.includes("@")) {
                names.add(candidate.trim());
              }
              Object.values(item).forEach((v) => {
                if (typeof v === "object") walk(v);
              });
            }
          };
          walk(val);
        }
      }
    } catch (_) {}

    document.querySelectorAll("select option").forEach((opt) => {
      const t = (opt.textContent || "").trim();
      if (t && !t.startsWith("--") && !t.toLowerCase().includes("choisir") && !t.toLowerCase().includes("theme")) {
        names.add(t);
      }
    });

    if (names.size === 0) {
      ["Membre 1", "Membre 2", "Membre 3", "Membre 4"].forEach((n) => names.add(n));
    }
    return Array.from(names);
  };

  const enhanceMotifSelects = () => {
    document.querySelectorAll("input").forEach((inp) => {
      if (inp.dataset.muzikiMotifDone === "1") return;
      const ph = (inp.getAttribute("placeholder") || "").trim().toLowerCase();
      if (ph === "motif" || ph.startsWith("motif ")) {
        inp.dataset.muzikiMotifDone = "1";
        const sel = document.createElement("select");
        sel.className = inp.className;
        sel.style.cssText = inp.style.cssText || "width:100%;padding:8px 10px;border-radius:8px;border:1px solid #cbd5e1;background:#ffffff;color:#0f172a;margin-bottom:6px;box-sizing:border-box;";
        MOTIFS_PREDEFINIS.forEach((m) => {
          const o = document.createElement("option");
          o.value = m;
          o.textContent = m;
          sel.appendChild(o);
        });

        const reminder = document.createElement("div");
        reminder.style.cssText = "font-size:11px;font-weight:700;color:#0f766e;margin:2px 0 6px 0;";
        reminder.textContent = "Rappel : Trois jours avant la reunion";

        inp.style.display = "none";
        sel.value = inp.value && MOTIFS_PREDEFINIS.includes(inp.value) ? inp.value : MOTIFS_PREDEFINIS[0];
        inp.value = sel.value === "Autre motif (saisie libre)" ? "" : sel.value;

        sel.addEventListener("change", () => {
          if (sel.value === "Autre motif (saisie libre)") {
            inp.style.display = "block";
            inp.placeholder = "Precisez le motif (trois jours avant la reunion)";
            inp.value = "";
            inp.focus();
          } else {
            inp.style.display = "none";
            inp.value = sel.value;
          }
          inp.dispatchEvent(new Event("input", { bubbles: true }));
          inp.dispatchEvent(new Event("change", { bubbles: true }));
        });

        inp.insertAdjacentElement("beforebegin", sel);
        sel.insertAdjacentElement("afterend", reminder);
      }
    });
  };

  const syncCompteRenduPresence = (presents, absents) => {
    const resumeLine =
      "Presents (" + presents.length + ") : " + (presents.length ? presents.join(", ") : "Aucun") +
      " | Absents (" + absents.length + ") : " + (absents.length ? absents.join(", ") : "Aucun");

    try {
      localStorage.setItem("muziki_reunion_presence", JSON.stringify({ presents, absents, updatedAt: new Date().toISOString() }));
    } catch (_) {}

    const blockText = [
      "--- PRESENCE REUNION (Trois jours avant la reunion) ---",
      "Presents : " + (presents.length ? presents.join(", ") : "Aucun"),
      "Absents : " + (absents.length ? absents.join(", ") : "Aucun"),
      "------------------------------------------------------"
    ].join("\n");

    const targets = Array.from(document.querySelectorAll("textarea, [contenteditable='true']"));
    targets.forEach((el) => {
      const ctxText = ((el.getAttribute("placeholder") || "") + " " + (el.parentElement ? el.parentElement.textContent : "")).toLowerCase();
      const isCr = ctxText.includes("compte rendu") || ctxText.includes("cr ") || ctxText.includes("reunion") || ctxText.includes("réunion");
      if (!isCr) return;

      const current = el.tagName === "TEXTAREA" ? el.value : (el.textContent || "");
      const cleaned = current.replace(/--- PRESENCE REUNION[\s\S]*?------------------------------------------------------\n?/g, "").trimEnd();
      const nextVal = cleaned ? (cleaned + "\n\n" + blockText) : blockText;

      if (el.tagName === "TEXTAREA") {
        if (el.value !== nextVal) {
          el.value = nextVal;
          el.dispatchEvent(new Event("input", { bubbles: true }));
          el.dispatchEvent(new Event("change", { bubbles: true }));
        }
      } else if (el.textContent !== nextVal) {
        el.textContent = nextVal;
      }
    });

    const crBox = document.getElementById("muziki-cr-presence-preview");
    if (crBox) {
      crBox.textContent = resumeLine;
    }
  };

  const ensurePresenceTwoColumns = () => {
    if (document.getElementById("muziki-presence-2col-panel")) return;
    const allEls = Array.from(document.querySelectorAll("h1, h2, h3, h4, button, div, label, span"));
    const anchor = allEls.find((el) => {
      const txt = (el.textContent || "").trim().toLowerCase();
      return txt === "compte rendu" || txt.startsWith("compte rendu") || txt.includes("nouvelle reunion") || txt.includes("nouvelle réunion");
    });
    if (!anchor || !anchor.parentElement) return;

    const saved = (() => {
      try { return JSON.parse(localStorage.getItem("muziki_reunion_presence") || "{}"); } catch (_) { return {}; }
    })();
    const presentsSet = new Set(Array.isArray(saved.presents) ? saved.presents : []);

    const panel = document.createElement("div");
    panel.id = "muziki-presence-2col-panel";
    panel.style.cssText = "margin:10px 0;padding:12px;border:1px solid #cbd5e1;border-radius:12px;background:#f8fafc;color:#0f172a;font-size:13px;";

    const renderColumns = () => {
      const allNow = collectMemberNames();
      const presents = allNow.filter((m) => presentsSet.has(m));
      const absents = allNow.filter((m) => !presentsSet.has(m));

      panel.innerHTML =
        "<div style='display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:8px;flex-wrap:wrap;'>" +
          "<strong style='font-size:13px;'>Appel des membres - Trois jours avant la reunion</strong>" +
          "<span style='font-size:11px;font-weight:700;color:#0f766e;'>Presents : " + presents.length + " | Absents : " + absents.length + "</span>" +
        "</div>" +
        "<div style='display:grid;grid-template-columns:1fr 1fr;gap:10px;'>" +
          "<div style='background:#ffffff;border:1px solid #cbd5e1;border-radius:10px;padding:10px;'>" +
            "<div style='font-weight:800;color:#0f766e;margin-bottom:6px;'>1. Presents (cocher)</div>" +
            "<div id='mp-col-presents' style='display:flex;flex-direction:column;gap:6px;max-height:180px;overflow-y:auto;'>" +
              allNow.map((m) => {
                const checked = presentsSet.has(m) ? "checked" : "";
                return "<label style='display:flex;align-items:center;gap:7px;cursor:pointer;font-weight:600;'><input type='checkbox' class='mp-chk' data-member='" + m.replace(/"/g, "&quot;") + "' " + checked + " /><span>" + m + "</span></label>";
              }).join("") +
            "</div>" +
          "</div>" +
          "<div style='background:#ffffff;border:1px solid #cbd5e1;border-radius:10px;padding:10px;'>" +
            "<div style='font-weight:800;color:#b91c1c;margin-bottom:6px;'>2. Absents (automatique)</div>" +
            "<ul id='mp-col-absents' style='margin:0;padding-left:16px;display:flex;flex-direction:column;gap:4px;max-height:180px;overflow-y:auto;'>" +
              (absents.length ? absents.map((a) => "<li>" + a + "</li>").join("") : "<li style='color:#64748b;'>Aucun absent</li>") +
            "</ul>" +
          "</div>" +
        "</div>" +
        "<div id='muziki-cr-presence-preview' style='margin-top:8px;padding:8px 10px;border-radius:8px;background:#ecfdf5;border:1px solid #a7f3d0;color:#065f46;font-size:12px;font-weight:700;'></div>";

      panel.querySelectorAll(".mp-chk").forEach((chk) => {
        chk.addEventListener("change", () => {
          const name = chk.getAttribute("data-member") || "";
          if (chk.checked) presentsSet.add(name);
          else presentsSet.delete(name);
          renderColumns();
        });
      });

      syncCompteRenduPresence(presents, absents);
    };

    anchor.insertAdjacentElement("afterend", panel);
    renderColumns();
  };

  const runAll = () => {
    removeUnwantedButtons();
    enhanceMotifSelects();
    ensurePresenceTwoColumns();
  };

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", () => { runAll(); setTimeout(runAll, 300); setTimeout(runAll, 900); });
  } else {
    runAll(); setTimeout(runAll, 300); setTimeout(runAll, 900);
  }

  const obs = new MutationObserver(() => runAll());
  obs.observe(document.documentElement, { childList: true, subtree: true });
}
/* MUZIKI_REUNION_PRESENCE_END */

/* MUZIKI_COTIS_VIREMENT_START */
if (typeof window !== "undefined" && !window.__MUZIKI_COTIS_VIREMENT_V1__) {
  window.__MUZIKI_COTIS_VIREMENT_V1__ = true;

  const MONTHS = ["Jan", "Fev", "Mar", "Avr", "Mai", "Juin", "Juil", "Aou", "Sep", "Oct", "Nov", "Dec"];
  const TABLE_CHOICES = [
    "Tableau dynamique",
    "Tableau croise (Membre x Mois)",
    "Retards & regularisation",
    "Journal des virements",
    "Recapitulatif annuel par membre"
  ];
  const CHART_CHOICES = [
    "Cotisations par membre",
    "Evolution mensuelle (Jan-Dec)",
    "Taux de regularisation",
    "Modes de paiement",
    "Cumul vs objectif annuel"
  ];

  const esc = (v) =>
    String(v || "")
      .replace(/&/g, "&amp;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;")
      .replace(/</g, "&lt;");

  const readStore = (k, fb) => {
    try {
      const v = localStorage.getItem(k);
      return v ? JSON.parse(v) : fb;
    } catch (_) {
      return fb;
    }
  };

  const writeStore = (k, v) => {
    try {
      localStorage.setItem(k, JSON.stringify(v));
    } catch (_) {}
  };

  const getMembersWithMeta = () => {
    const map = new Map();
    const addMember = (name, phone) => {
      const clean = String(name || "").trim();
      if (!clean || clean.length < 2 || clean.includes("@")) return;
      const prev = map.get(clean) || { name: clean, phone: "" };
      if (phone && !prev.phone) prev.phone = String(phone).trim();
      map.set(clean, prev);
    };

    try {
      for (let i = 0; i < localStorage.length; i++) {
        const key = localStorage.key(i) || "";
        if (/membre|member|adherent/i.test(key)) {
          const parsed = JSON.parse(localStorage.getItem(key) || "null");
          const scan = (obj) => {
            if (!obj) return;
            if (Array.isArray(obj)) return obj.forEach(scan);
            if (typeof obj === "object") {
              const nm = obj.nomComplet || obj.fullName || obj.name || obj.nom || obj.prenom;
              const ph = obj.telephone || obj.phone || obj.tel || obj.whatsapp || "";
              if (typeof nm === "string") addMember(nm, ph);
              Object.values(obj).forEach((v) => {
                if (typeof v === "object") scan(v);
              });
            }
          };
          scan(parsed);
        }
      }
    } catch (_) {}

    if (map.size === 0) {
      ["Kembela", "Moussa K.", "Fatou D.", "Jean-Luc M.", "Clarisse B."].forEach((n) => addMember(n, ""));
    }
    return Array.from(map.values());
  };

  const buildWhatsappReceiptUrl = (tx) => {
    const cfg = readStore("muziki_config_installation", {});
    const asso = cfg.nom || "Association Muziki";
    const dev = cfg.devise || "EUR ()";
    const text = [
      "🧾 *RECU DE VIREMENT — " + asso + "*",
      "Membre : *" + tx.member + "*",
      "Mois concerne : *" + tx.month + " " + tx.year + "*",
      "Montant recu : *" + tx.amount + " " + dev + "*",
      "Reference : " + (tx.reference || "VIR-" + tx.id.slice(-6)),
      "Date : " + tx.dateLabel,
      "Statut : Enregistre et valide ✅"
    ].join("\n");

    const digits = String(tx.phone || "").replace(/[^0-9]/g, "");
    const encoded = encodeURIComponent(text);
    return digits ? ("https://wa.me/" + digits + "?text=" + encoded) : ("https://wa.me/?text=" + encoded);
  };

  const renderTableView = (tableType, members, selectedMember, virements, monthlyTarget) => {
    const filtered = selectedMember === "__ALL__" ? members : members.filter((m) => m.name === selectedMember);

    if (tableType === "Tableau croise (Membre x Mois)") {
      return (
        "<div style='overflow-x:auto;'>" +
          "<table style='width:100%;border-collapse:collapse;font-size:12px;'>" +
            "<thead><tr style='background:#0f172a;color:#ffffff;'><th style='padding:7px;text-align:left;'>Membre</th>" +
              MONTHS.map((mo) => "<th style='padding:7px;text-align:center;'>" + mo + "</th>").join("") +
            "</tr></thead><tbody>" +
            filtered.map((m) => {
              const cells = MONTHS.map((mo) => {
                const paid = virements.some((v) => v.member === m.name && v.month === mo);
                return "<td style='padding:6px;text-align:center;border-bottom:1px solid #e2e8f0;background:" + (paid ? "#dcfce7;color:#166534;font-weight:800;" : "#fef2f2;color:#991b1b;") + "'>" + (paid ? "OK" : "-") + "</td>";
              }).join("");
              return "<tr><td style='padding:7px;font-weight:700;border-bottom:1px solid #e2e8f0;'>" + esc(m.name) + "</td>" + cells + "</tr>";
            }).join("") +
          "</tbody></table>" +
        "</div>"
      );
    }

    if (tableType === "Retards & regularisation") {
      return (
        "<table style='width:100%;border-collapse:collapse;font-size:12px;'>" +
          "<thead><tr style='background:#f1f5f9;color:#0f172a;'><th style='padding:7px;text-align:left;'>Membre</th><th style='padding:7px;text-align:center;'>Mois cotises</th><th style='padding:7px;text-align:center;'>Mois restants</th><th style='padding:7px;text-align:left;'>Statut</th></tr></thead><tbody>" +
          filtered.map((m) => {
            const monthsPaid = new Set(virements.filter((v) => v.member === m.name).map((v) => v.month));
            const rest = 12 - monthsPaid.size;
            const st = rest === 0 ? "A jour ✅" : ("En attente (" + rest + " mois) ⏳");
            return "<tr><td style='padding:7px;font-weight:700;border-bottom:1px solid #e2e8f0;'>" + esc(m.name) + "</td><td style='padding:7px;text-align:center;border-bottom:1px solid #e2e8f0;'>" + monthsPaid.size + " / 12</td><td style='padding:7px;text-align:center;border-bottom:1px solid #e2e8f0;'>" + rest + "</td><td style='padding:7px;border-bottom:1px solid #e2e8f0;font-weight:700;'>" + st + "</td></tr>";
          }).join("") +
        "</tbody></table>"
      );
    }

    if (tableType === "Journal des virements") {
      const list = selectedMember === "__ALL__" ? virements : virements.filter((v) => v.member === selectedMember);
      if (!list.length) return "<div style='font-size:12px;color:#64748b;'>Aucun virement enregistre pour le moment.</div>";
      return (
        "<table style='width:100%;border-collapse:collapse;font-size:12px;'>" +
          "<thead><tr style='background:#f1f5f9;color:#0f172a;'><th style='padding:7px;text-align:left;'>Date</th><th style='padding:7px;text-align:left;'>Membre</th><th style='padding:7px;text-align:left;'>Mois</th><th style='padding:7px;text-align:right;'>Montant</th><th style='padding:7px;text-align:center;'>Recu WA</th></tr></thead><tbody>" +
          list.map((v) =>
            "<tr><td style='padding:7px;border-bottom:1px solid #e2e8f0;'>" + esc(v.dateLabel) + "</td>" +
            "<td style='padding:7px;font-weight:700;border-bottom:1px solid #e2e8f0;'>" + esc(v.member) + "</td>" +
            "<td style='padding:7px;border-bottom:1px solid #e2e8f0;'>" + esc(v.month) + " " + esc(v.year) + "</td>" +
            "<td style='padding:7px;text-align:right;font-weight:800;color:#0f766e;border-bottom:1px solid #e2e8f0;'>" + esc(v.amount) + "</td>" +
            "<td style='padding:7px;text-align:center;border-bottom:1px solid #e2e8f0;'><a href='" + buildWhatsappReceiptUrl(v) + "' target='_blank' rel='noopener' style='color:#0f766e;font-weight:800;text-decoration:none;'>Envoyer recu</a></td></tr>"
          ).join("") +
        "</tbody></table>"
      );
    }

    if (tableType === "Recapitulatif annuel par membre") {
      const goal = monthlyTarget * 12;
      return (
        "<table style='width:100%;border-collapse:collapse;font-size:12px;'>" +
          "<thead><tr style='background:#f1f5f9;color:#0f172a;'><th style='padding:7px;text-align:left;'>Membre</th><th style='padding:7px;text-align:right;'>Total verse</th><th style='padding:7px;text-align:right;'>Objectif annuel</th><th style='padding:7px;text-align:right;'>Ecart</th></tr></thead><tbody>" +
          filtered.map((m) => {
            const sum = virements.filter((v) => v.member === m.name).reduce((acc, x) => acc + (parseFloat(x.amount) || 0), 0);
            const diff = sum - goal;
            return "<tr><td style='padding:7px;font-weight:700;border-bottom:1px solid #e2e8f0;'>" + esc(m.name) + "</td><td style='padding:7px;text-align:right;border-bottom:1px solid #e2e8f0;'>" + sum.toFixed(2) + "</td><td style='padding:7px;text-align:right;border-bottom:1px solid #e2e8f0;'>" + goal.toFixed(2) + "</td><td style='padding:7px;text-align:right;font-weight:700;color:" + (diff >= 0 ? "#0f766e" : "#b91c1c") + ";border-bottom:1px solid #e2e8f0;'>" + (diff >= 0 ? "+" : "") + diff.toFixed(2) + "</td></tr>";
          }).join("") +
        "</tbody></table>"
      );
    }

    return (
      "<table style='width:100%;border-collapse:collapse;font-size:12px;'>" +
        "<thead><tr style='background:#f1f5f9;color:#0f172a;'><th style='padding:7px;text-align:left;'>Membre</th><th style='padding:7px;text-align:left;'>Mois cotises</th><th style='padding:7px;text-align:right;'>Total</th></tr></thead><tbody>" +
        filtered.map((m) => {
          const rowsM = virements.filter((v) => v.member === m.name);
          const moList = Array.from(new Set(rowsM.map((r) => r.month)));
          const total = rowsM.reduce((acc, r) => acc + (parseFloat(r.amount) || 0), 0);
          return "<tr><td style='padding:7px;font-weight:700;border-bottom:1px solid #e2e8f0;'>" + esc(m.name) + "</td><td style='padding:7px;border-bottom:1px solid #e2e8f0;'>" + (moList.length ? (moList.length + " (" + moList.join(", ") + ")") : "0 mois") + "</td><td style='padding:7px;text-align:right;font-weight:800;color:#0f766e;border-bottom:1px solid #e2e8f0;'>" + total.toFixed(2) + "</td></tr>";
        }).join("") +
      "</tbody></table>"
    );
  };

  const renderChartView = (chartType, members, virements, monthlyTarget) => {
    const items = (chartType === "Evolution mensuelle (Jan-Dec)"
      ? MONTHS.map((mo) => ({
          label: mo,
          val: virements.filter((v) => v.month === mo).reduce((a, b) => a + (parseFloat(b.amount) || 0), 0)
        }))
      : members.map((m) => ({
          label: m.name,
          val: virements.filter((v) => v.member === m.name).reduce((a, b) => a + (parseFloat(b.amount) || 0), 0)
        }))
    );
    const maxVal = Math.max(1, ...items.map((x) => x.val));

    return (
      "<div style='display:flex;flex-direction:column;gap:8px;'>" +
        "<div style='font-size:12px;font-weight:800;color:#0f172a;'>Diagramme : " + esc(chartType) + " (Objectif/mois : " + monthlyTarget + ")</div>" +
        items.map((it) => {
          const pct = Math.min(100, Math.round((it.val / maxVal) * 100));
          return (
            "<div style='display:grid;grid-template-columns:120px 1fr 70px;gap:8px;align-items:center;font-size:12px;'>" +
              "<span style='font-weight:700;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;'>" + esc(it.label) + "</span>" +
              "<div style='height:12px;background:#e2e8f0;border-radius:999px;overflow:hidden;'><div style='height:100%;width:" + pct + "%;background:#0f766e;'></div></div>" +
              "<span style='text-align:right;font-weight:700;'>" + it.val.toFixed(0) + "</span>" +
            "</div>"
          );
        }).join("") +
      "</div>"
    );
  };

  const ensureCotisationsHub = () => {
    if (document.getElementById("muziki-cotisations-hub")) return;
    const allEls = Array.from(document.querySelectorAll("h1, h2, h3, h4, button, div, span, label"));
    const cotisAnchor = allEls.find((el) => {
      const t = (el.textContent || "").trim().toLowerCase();
      return t === "tableau dynamique des cotisations" || t === "cotisations" || t.startsWith("cotisations ");
    });
    if (!cotisAnchor || !cotisAnchor.parentElement) return;

    const cfg = readStore("muziki_config_installation", {});
    const cotisCfg = readStore("muziki_cotisation_mensuelle", {});
    const monthlyTarget = parseFloat(cotisCfg.montant || cfg.cotisationMensuelle || "20") || 20;
    let selectedMember = "__ALL__";
    let selectedTable = TABLE_CHOICES[0];
    let selectedChart = CHART_CHOICES[0];
    let activePanel = "table";

    const hub = document.createElement("div");
    hub.id = "muziki-cotisations-hub";
    hub.style.cssText = "margin:12px 0;padding:14px;border:1px solid #cbd5e1;border-radius:14px;background:#ffffff;color:#0f172a;box-shadow:0 4px 16px rgba(15,23,42,0.06);";

    const redraw = () => {
      const members = getMembersWithMeta();
      const virements = readStore("muziki_virements_recus", []);

      hub.innerHTML =
        "<div style='display:grid;grid-template-columns:220px 1fr;gap:12px;align-items:start;'>" +
          "<div style='background:#f8fafc;border:1px solid #e2e8f0;border-radius:10px;padding:10px;'>" +
            "<div style='font-size:12px;font-weight:800;margin-bottom:8px;'>Membres</div>" +
            "<div style='display:flex;flex-direction:column;gap:5px;max-height:220px;overflow-y:auto;'>" +
              "<button type='button' class='mcot-mbtn' data-m='__ALL__' style='text-align:left;padding:6px 8px;border-radius:7px;border:1px solid #cbd5e1;background:" + (selectedMember === "__ALL__" ? "#0f766e;color:#fff" : "#fff;color:#0f172a") + ";font-size:12px;font-weight:700;cursor:pointer;'>Tous les membres (" + members.length + ")</button>" +
              members.map((m) =>
                "<button type='button' class='mcot-mbtn' data-m='" + esc(m.name) + "' style='text-align:left;padding:6px 8px;border-radius:7px;border:1px solid #cbd5e1;background:" + (selectedMember === m.name ? "#0f766e;color:#fff" : "#fff;color:#0f172a") + ";font-size:12px;font-weight:600;cursor:pointer;'>" + esc(m.name) + "</button>"
              ).join("") +
            "</div>" +
          "</div>" +
          "<div style='display:flex;flex-direction:column;gap:10px;'>" +
            "<div style='display:flex;flex-wrap:wrap;gap:8px;align-items:center;'>" +
              "<label style='font-size:12px;font-weight:700;'>Tableaux : <select id='mcot-sel-table' style='padding:6px 10px;border-radius:8px;border:1px solid #cbd5e1;background:#f8fafc;color:#0f172a;font-weight:700;'>" +
                TABLE_CHOICES.map((t) => "<option value='" + esc(t) + "'" + (t === selectedTable ? " selected" : "") + ">" + esc(t) + "</option>").join("") +
              "</select></label>" +
              "<label style='font-size:12px;font-weight:700;'>Diagrammes : <select id='mcot-sel-chart' style='padding:6px 10px;border-radius:8px;border:1px solid #cbd5e1;background:#f8fafc;color:#0f172a;font-weight:700;'>" +
                CHART_CHOICES.map((c) => "<option value='" + esc(c) + "'" + (c === selectedChart ? " selected" : "") + ">" + esc(c) + "</option>").join("") +
              "</select></label>" +
            "</div>" +
            "<div style='padding:10px;border:1px solid #e2e8f0;border-radius:10px;background:#f8fafc;'>" +
              (activePanel === "table"
                ? renderTableView(selectedTable, members, selectedMember, virements, monthlyTarget)
                : renderChartView(selectedChart, members, virements, monthlyTarget)) +
            "</div>" +
            "<form id='mcot-virement-form' style='padding:10px;border:1px solid #cbd5e1;border-radius:10px;background:#f0fdfa;display:grid;grid-template-columns:repeat(4,1fr);gap:8px;align-items:end;'>" +
              "<div style='grid-column:1/-1;font-size:12px;font-weight:800;color:#0f766e;'>Enregistrer un virement &amp; generer recu WhatsApp</div>" +
              "<select name='vMember' style='padding:7px;border-radius:7px;border:1px solid #cbd5e1;background:#fff;color:#0f172a;font-size:12px;'>" +
                members.map((m) => "<option value='" + esc(m.name) + "'" + (selectedMember === m.name ? " selected" : "") + ">" + esc(m.name) + "</option>").join("") +
              "</select>" +
              "<select name='vMonth' style='padding:7px;border-radius:7px;border:1px solid #cbd5e1;background:#fff;color:#0f172a;font-size:12px;'>" +
                MONTHS.map((mo) => "<option value='" + mo + "'>" + mo + "</option>").join("") +
              "</select>" +
              "<input name='vAmount' type='number' step='0.01' required value='" + monthlyTarget + "' placeholder='Montant' style='padding:7px;border-radius:7px;border:1px solid #cbd5e1;background:#fff;color:#0f172a;font-size:12px;' />" +
              "<button type='submit' style='padding:8px 10px;border-radius:7px;border:none;background:#0f766e;color:#fff;font-weight:800;font-size:12px;cursor:pointer;'>Valider virement + Recu WA</button>" +
            "</form>" +
            "<div id='mcot-receipt-box' style='font-size:12px;'></div>" +
          "</div>" +
        "</div>";

      hub.querySelectorAll(".mcot-mbtn").forEach((b) => {
        b.addEventListener("click", () => {
          selectedMember = b.getAttribute("data-m") || "__ALL__";
          redraw();
        });
      });

      const tSel = hub.querySelector("#mcot-sel-table");
      if (tSel) {
        tSel.addEventListener("change", () => {
          selectedTable = tSel.value;
          activePanel = "table";
          redraw();
        });
      }

      const cSel = hub.querySelector("#mcot-sel-chart");
      if (cSel) {
        cSel.addEventListener("change", () => {
          selectedChart = cSel.value;
          activePanel = "chart";
          redraw();
        });
      }

      const vForm = hub.querySelector("#mcot-virement-form");
      if (vForm) {
        vForm.addEventListener("submit", (e) => {
          e.preventDefault();
          const fd = new FormData(e.currentTarget);
          const mName = String(fd.get("vMember") || members[0].name);
          const mObj = members.find((x) => x.name === mName) || { name: mName, phone: "" };
          const tx = {
            id: "vir-" + Date.now(),
            member: mName,
            phone: mObj.phone || "",
            month: String(fd.get("vMonth") || "Jan"),
            year: String(new Date().getFullYear()),
            amount: String(fd.get("vAmount") || monthlyTarget),
            reference: "VIR-" + String(Date.now()).slice(-6),
            dateLabel: new Date().toLocaleDateString("fr-FR")
          };

          const currentV = readStore("muziki_virements_recus", []);
          currentV.unshift(tx);
          writeStore("muziki_virements_recus", currentV);

          const waUrl = buildWhatsappReceiptUrl(tx);
          const box = hub.querySelector("#mcot-receipt-box");
          if (box) {
            box.innerHTML =
              "<div style='padding:9px 12px;border-radius:9px;background:#ecfdf5;border:1px solid #6ee7b7;color:#065f46;display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;'>" +
                "<span>Virement enregistre pour <strong>" + esc(tx.member) + "</strong> (" + esc(tx.amount) + " — " + esc(tx.month) + ").</span>" +
                "<a href='" + waUrl + "' target='_blank' rel='noopener' style='padding:6px 11px;border-radius:7px;background:#16a34a;color:#fff;font-weight:800;text-decoration:none;'>Ouvrir recu WhatsApp</a>" +
              "</div>";
          }

          activePanel = "table";
          selectedTable = "Journal des virements";
          redraw();
        });
      }
    };

    cotisAnchor.insertAdjacentElement("afterend", hub);
    redraw();
  };

  const bootCotis = () => {
    ensureCotisationsHub();
  };

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", () => { bootCotis(); setTimeout(bootCotis, 400); });
  } else {
    bootCotis(); setTimeout(bootCotis, 400);
  }
  const obs = new MutationObserver(() => bootCotis());
  obs.observe(document.documentElement, { childList: true, subtree: true });
}
/* MUZIKI_COTIS_VIREMENT_END */

/* MUZIKI_MEMBRES_ACTIONS_START */
if (typeof window !== "undefined" && !window.__MUZIKI_MEMBRES_ACTIONS_V2__) {
  window.__MUZIKI_MEMBRES_ACTIONS_V2__ = true;

  const MONTHS_LIST = ["Jan", "Fev", "Mar", "Avr", "Mai", "Juin", "Juil", "Aou", "Sep", "Oct", "Nov", "Dec"];

  const escA = (v) =>
    String(v || "")
      .replace(/&/g, "&amp;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;")
      .replace(/</g, "&lt;");

  const getStore = (k, fb) => {
    try {
      const rawV = localStorage.getItem(k);
      return rawV ? JSON.parse(rawV) : fb;
    } catch (_) {
      return fb;
    }
  };

  const setStore = (k, v) => {
    try {
      localStorage.setItem(k, JSON.stringify(v));
    } catch (_) {}
  };

  const getMembersList = () => {
    const map = new Map();
    const put = (name, phone) => {
      const n = String(name || "").trim();
      if (!n || n.length < 2 || n.includes("@")) return;
      const prev = map.get(n) || { name: n, phone: "" };
      if (phone && !prev.phone) prev.phone = String(phone).trim();
      map.set(n, prev);
    };

    try {
      for (let i = 0; i < localStorage.length; i++) {
        const key = localStorage.key(i) || "";
        if (/membre|member|adherent/i.test(key)) {
          const parsed = JSON.parse(localStorage.getItem(key) || "null");
          const walk = (item) => {
            if (!item) return;
            if (Array.isArray(item)) return item.forEach(walk);
            if (typeof item === "object") {
              const nm = item.nomComplet || item.fullName || item.name || item.nom || item.prenom;
              const ph = item.telephone || item.phone || item.tel || item.whatsapp || "";
              if (typeof nm === "string") put(nm, ph);
              Object.values(item).forEach((v) => {
                if (typeof v === "object") walk(v);
              });
            }
          };
          walk(parsed);
        }
      }
    } catch (_) {}

    if (map.size === 0) {
      ["Kembela", "Moussa K.", "Fatou D.", "Jean-Luc M.", "Clarisse B."].forEach((n) => put(n, ""));
    }
    return Array.from(map.values());
  };

  const getMemberPayments = (memberName) => {
    const virements = getStore("muziki_virements_recus", []);
    const encaissements = getStore("muziki_encaissements_membres", []);
    const combined = [
      ...(Array.isArray(virements) ? virements : []).map((v) => ({
        id: v.id || ("vir-" + Math.random()),
        member: v.member,
        mode: v.mode || "Virement",
        month: v.month || "Jan",
        year: String(v.year || new Date().getFullYear()),
        amount: parseFloat(v.amount) || 0,
        dateExact: v.dateExact || v.dateLabel || "",
        timeExact: v.timeExact || "",
        ts: v.ts || 0
      })),
      ...(Array.isArray(encaissements) ? encaissements : []).map((e) => ({
        id: e.id || ("enc-" + Math.random()),
        member: e.member,
        mode: e.mode || "Espece",
        month: e.month || "Jan",
        year: String(e.year || new Date().getFullYear()),
        amount: parseFloat(e.amount) || 0,
        dateExact: e.dateExact || "",
        timeExact: e.timeExact || "",
        ts: e.ts || 0
      }))
    ];

    return combined
      .filter((p) => p.member === memberName)
      .sort((a, b) => (b.ts || 0) - (a.ts || 0));
  };

  const openActionModal = (memberObj, tabName, onRefresh) => {
    document.getElementById("muziki-member-action-modal")?.remove();
    const cfg = getStore("muziki_config_installation", {});
    const cotisCfg = getStore("muziki_cotisation_mensuelle", {});
    const devise = cotisCfg.devise || cfg.devise || "EUR ()";
    const asso = cfg.nom || "Association Muziki";
    const defaultAmt = parseFloat(cotisCfg.montant || cfg.cotisationMensuelle || "20") || 20;

    let currentTab = tabName || "encaisser";

    const modal = document.createElement("div");
    modal.id = "muziki-member-action-modal";
    modal.style.cssText = "position:fixed;inset:0;z-index:2147483647;background:rgba(15,23,42,0.62);display:flex;align-items:center;justify-content:center;padding:12px;box-sizing:border-box;";

    const renderBody = () => {
      const history = getMemberPayments(memberObj.name);
      const byYear = {};
      history.forEach((h) => {
        const y = h.year || String(new Date().getFullYear());
        if (!byYear[y]) byYear[y] = [];
        byYear[y].push(h);
      });
      const yearsSorted = Object.keys(byYear).sort((a, b) => Number(b) - Number(a));
      const totalAll = history.reduce((s, x) => s + (parseFloat(x.amount) || 0), 0);

      let tabContent = "";

      if (currentTab === "encaisser") {
        tabContent =
          "<form id='mma-enc-form' style='display:flex;flex-direction:column;gap:10px;font-size:13px;'>" +
            "<div style='display:grid;grid-template-columns:1fr 1fr;gap:8px;'>" +
              "<label style='font-weight:700;'>Mode de paiement" +
                "<select name='mode' style='display:block;width:100%;margin-top:4px;padding:8px;border-radius:8px;border:1px solid #cbd5e1;background:#fff;color:#0f172a;'>" +
                  "<option value='Espece'>Espece</option>" +
                  "<option value='Cheque'>Cheque</option>" +
                "</select>" +
              "</label>" +
              "<label style='font-weight:700;'>Mois concerne" +
                "<select name='month' style='display:block;width:100%;margin-top:4px;padding:8px;border-radius:8px;border:1px solid #cbd5e1;background:#fff;color:#0f172a;'>" +
                  MONTHS_LIST.map((m) => "<option value='" + m + "'>" + m + "</option>").join("") +
                "</select>" +
              "</label>" +
            "</div>" +
            "<div style='display:grid;grid-template-columns:1fr 1fr;gap:8px;'>" +
              "<label style='font-weight:700;'>Montant (" + escA(devise) + ")" +
                "<input name='amount' type='number' step='0.01' min='0.01' required value='" + defaultAmt + "' style='display:block;width:100%;margin-top:4px;padding:8px;border-radius:8px;border:1px solid #cbd5e1;background:#fff;color:#0f172a;box-sizing:border-box;' />" +
              "</label>" +
              "<label style='font-weight:700;'>Annee" +
                "<input name='year' type='number' min='2020' max='2099' required value='" + new Date().getFullYear() + "' style='display:block;width:100%;margin-top:4px;padding:8px;border-radius:8px;border:1px solid #cbd5e1;background:#fff;color:#0f172a;box-sizing:border-box;' />" +
              "</label>" +
            "</div>" +
            "<label style='font-weight:700;'>Reference / N? cheque / Observation" +
              "<input name='ref' type='text' placeholder='Ex. : Cheque n?4521 ou billetage' style='display:block;width:100%;margin-top:4px;padding:8px;border-radius:8px;border:1px solid #cbd5e1;background:#fff;color:#0f172a;box-sizing:border-box;' />" +
            "</label>" +
            "<div style='display:flex;justify-content:flex-end;gap:8px;margin-top:4px;'>" +
              "<button type='submit' style='padding:9px 16px;border-radius:8px;border:none;background:#0f766e;color:#fff;font-weight:800;cursor:pointer;'>Valider l'encaissement</button>" +
            "</div>" +
          "</form>";
      } else if (currentTab === "historique") {
        tabContent =
          "<div style='display:flex;flex-direction:column;gap:10px;max-height:58dvh;overflow-y:auto;'>" +
            "<div style='padding:8px 10px;border-radius:8px;background:#f0fdfa;border:1px solid #99f6e4;font-size:12px;font-weight:800;color:#0f766e;'>" +
              "Total cumule : " + totalAll.toFixed(2) + " " + escA(devise) + " (" + history.length + " paiement(s))" +
            "</div>" +
            (yearsSorted.length === 0
              ? "<div style='font-size:12px;color:#64748b;padding:8px;'>Aucun paiement enregistre pour " + escA(memberObj.name) + ".</div>"
              : yearsSorted.map((yr) => {
                  const rows = byYear[yr];
                  const yrSum = rows.reduce((a, b) => a + (parseFloat(b.amount) || 0), 0);
                  return (
                    "<div style='border:1px solid #e2e8f0;border-radius:10px;padding:10px;background:#f8fafc;'>" +
                      "<div style='display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;'>" +
                        "<strong style='font-size:13px;color:#0f172a;'>Annee " + escA(yr) + "</strong>" +
                        "<span style='font-size:12px;font-weight:800;color:#0f766e;'>" + yrSum.toFixed(2) + " " + escA(devise) + "</span>" +
                      "</div>" +
                      "<table style='width:100%;border-collapse:collapse;font-size:12px;'>" +
                        "<thead><tr style='background:#e2e8f0;color:#0f172a;'><th style='padding:5px;text-align:left;'>Date</th><th style='padding:5px;text-align:left;'>Heure</th><th style='padding:5px;text-align:left;'>Mois</th><th style='padding:5px;text-align:left;'>Mode</th><th style='padding:5px;text-align:right;'>Montant</th></tr></thead>" +
                        "<tbody>" +
                          rows.map((r) =>
                            "<tr>" +
                              "<td style='padding:5px;border-bottom:1px solid #e2e8f0;'>" + escA(r.dateExact || "-") + "</td>" +
                              "<td style='padding:5px;border-bottom:1px solid #e2e8f0;'>" + escA(r.timeExact || "-") + "</td>" +
                              "<td style='padding:5px;border-bottom:1px solid #e2e8f0;'>" + escA(r.month) + "</td>" +
                              "<td style='padding:5px;border-bottom:1px solid #e2e8f0;font-weight:700;'>" + escA(r.mode) + "</td>" +
                              "<td style='padding:5px;border-bottom:1px solid #e2e8f0;text-align:right;font-weight:800;color:#0f766e;'>" + (parseFloat(r.amount) || 0).toFixed(2) + " " + escA(devise) + "</td>" +
                            "</tr>"
                          ).join("") +
                        "</tbody>" +
                      "</table>" +
                    "</div>"
                  );
                }).join("")
            ) +
          "</div>";
      } else {
        const lastPay = history[0];
        const yearNow = String(new Date().getFullYear());
        const yearTotal = (byYear[yearNow] || []).reduce((a, b) => a + (parseFloat(b.amount) || 0), 0);

        const msgBilan = [
          "BILAN - " + asso,
          "Membre : " + memberObj.name,
          "Situation arretee au " + new Date().toLocaleDateString("fr-FR") + " a " + new Date().toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" }),
          "Total verse (" + yearNow + ") : " + yearTotal.toFixed(2) + " " + devise,
          "Cumul general : " + totalAll.toFixed(2) + " " + devise
        ].join("\n");

        const msgPaiement = lastPay
          ? [
              "CONFIRMATION DE PAIEMENT - " + asso,
              "Membre : " + memberObj.name,
              "Montant : " + (parseFloat(lastPay.amount) || 0).toFixed(2) + " " + devise + " (" + lastPay.mode + ")",
              "Mois : " + lastPay.month + " " + lastPay.year,
              "Date & heure : " + (lastPay.dateExact || "") + " " + (lastPay.timeExact || "")
            ].join("\n")
          : [
              "RAPPEL COTISATION - " + asso,
              "Bonjour " + memberObj.name + ", merci de nous transmettre votre reglement mensuel (" + defaultAmt.toFixed(2) + " " + devise + ")."
            ].join("\n");

        const msgHisto = [
          "HISTORIQUE ANNUEL (" + yearNow + ") - " + asso,
          "Membre : " + memberObj.name,
          "Total " + yearNow + " : " + yearTotal.toFixed(2) + " " + devise + " (" + (byYear[yearNow] || []).length + " reglement(s))",
          ((byYear[yearNow] || []).map((x) => "- " + x.month + " (" + (x.dateExact || "") + " " + (x.timeExact || "") + ") : " + (parseFloat(x.amount) || 0).toFixed(2) + " " + devise + " [" + x.mode + "]").join("\n") || "Aucun paiement cette annee.")
        ].join("\n");

        const digits = String(memberObj.phone || "").replace(/[^0-9]/g, "");
        const mkWa = (txt) => digits ? ("https://wa.me/" + digits + "?text=" + encodeURIComponent(txt)) : ("https://wa.me/?text=" + encodeURIComponent(txt));

        tabContent =
          "<div style='display:flex;flex-direction:column;gap:10px;font-size:12px;'>" +
            "<div style='display:flex;gap:6px;flex-wrap:wrap;'>" +
              "<button type='button' class='mma-tpl' data-tpl='bilan' style='padding:6px 10px;border-radius:7px;border:1px solid #0f766e;background:#f0fdfa;color:#0f766e;font-weight:800;cursor:pointer;'>Bilan</button>" +
              "<button type='button' class='mma-tpl' data-tpl='paiement' style='padding:6px 10px;border-radius:7px;border:1px solid #0f766e;background:#f0fdfa;color:#0f766e;font-weight:800;cursor:pointer;'>Paiement</button>" +
              "<button type='button' class='mma-tpl' data-tpl='historique' style='padding:6px 10px;border-radius:7px;border:1px solid #0f766e;background:#f0fdfa;color:#0f766e;font-weight:800;cursor:pointer;'>Historique annuel</button>" +
            "</div>" +
            "<textarea id='mma-msg-area' rows='6' style='width:100%;padding:8px;border-radius:8px;border:1px solid #cbd5e1;background:#f8fafc;color:#0f172a;font-family:inherit;font-size:12px;box-sizing:border-box;'>" + escA(msgBilan) + "</textarea>" +
            "<div style='display:flex;justify-content:flex-end;'>" +
              "<a id='mma-wa-send' href='" + mkWa(msgBilan) + "' target='_blank' rel='noopener' style='padding:8px 14px;border-radius:8px;background:#16a34a;color:#fff;font-weight:800;text-decoration:none;'>Envoyer sur WhatsApp</a>" +
            "</div>" +
          "</div>";
      }

      modal.innerHTML =
        "<div style='width:100%;max-width:560px;max-height:90dvh;overflow-y:auto;background:#fff;color:#0f172a;border-radius:14px;padding:16px;box-shadow:0 24px 60px rgba(15,23,42,0.35);box-sizing:border-box;font-family:system-ui,-apple-system,sans-serif;'>" +
          "<div style='display:flex;justify-content:space-between;align-items:center;margin-bottom:10px;'>" +
            "<div style='font-size:16px;font-weight:800;'>" + escA(memberObj.name) + "</div>" +
            "<button type='button' id='mma-close' style='border:1px solid #cbd5e1;background:#f8fafc;color:#0f172a;border-radius:8px;padding:4px 10px;font-weight:700;cursor:pointer;'>Fermer</button>" +
          "</div>" +
          "<div style='display:flex;gap:6px;margin-bottom:12px;border-bottom:1px solid #e2e8f0;padding-bottom:8px;'>" +
            "<button type='button' class='mma-tab' data-t='encaisser' style='padding:6px 12px;border-radius:8px;border:1px solid #cbd5e1;background:" + (currentTab === "encaisser" ? "#0f766e;color:#fff" : "#f8fafc;color:#0f172a") + ";font-weight:700;font-size:12px;cursor:pointer;'>Encaisser</button>" +
            "<button type='button' class='mma-tab' data-t='historique' style='padding:6px 12px;border-radius:8px;border:1px solid #cbd5e1;background:" + (currentTab === "historique" ? "#0f766e;color:#fff" : "#f8fafc;color:#0f172a") + ";font-weight:700;font-size:12px;cursor:pointer;'>Historique</button>" +
            "<button type='button' class='mma-tab' data-t='contacter' style='padding:6px 12px;border-radius:8px;border:1px solid #cbd5e1;background:" + (currentTab === "contacter" ? "#0f766e;color:#fff" : "#f8fafc;color:#0f172a") + ";font-weight:700;font-size:12px;cursor:pointer;'>Contacter</button>" +
          "</div>" +
          tabContent +
        "</div>";

      modal.querySelector("#mma-close").addEventListener("click", () => modal.remove());
      modal.querySelectorAll(".mma-tab").forEach((tb) => {
        tb.addEventListener("click", () => {
          currentTab = tb.getAttribute("data-t") || "encaisser";
          renderBody();
        });
      });

      const encForm = modal.querySelector("#mma-enc-form");
      if (encForm) {
        encForm.addEventListener("submit", (e) => {
          e.preventDefault();
          const fd = new FormData(e.currentTarget);
          const now = new Date();
          const rec = {
            id: "enc-" + Date.now(),
            member: memberObj.name,
            mode: String(fd.get("mode") || "Espece"),
            month: String(fd.get("month") || "Jan"),
            year: String(fd.get("year") || now.getFullYear()),
            amount: parseFloat(String(fd.get("amount") || "0")) || 0,
            ref: String(fd.get("ref") || "").trim(),
            dateExact: now.toLocaleDateString("fr-FR"),
            timeExact: now.toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit", second: "2-digit" }),
            ts: now.getTime()
          };
          const list = getStore("muziki_encaissements_membres", []);
          list.unshift(rec);
          setStore("muziki_encaissements_membres", list);
          if (typeof onRefresh === "function") onRefresh();
          currentTab = "historique";
          renderBody();
        });
      }

      const area = modal.querySelector("#mma-msg-area");
      const sendLink = modal.querySelector("#mma-wa-send");
      const digits = String(memberObj.phone || "").replace(/[^0-9]/g, "");
      const updateLink = () => {
        if (!area || !sendLink) return;
        const txt = area.value || "";
        sendLink.href = digits ? ("https://wa.me/" + digits + "?text=" + encodeURIComponent(txt)) : ("https://wa.me/?text=" + encodeURIComponent(txt));
      };
      if (area) {
        area.addEventListener("input", updateLink);
      }
      modal.querySelectorAll(".mma-tpl").forEach((b) => {
        b.addEventListener("click", () => {
          if (!area) return;
          const kind = b.getAttribute("data-tpl");
          if (kind === "bilan") area.value = msgBilan;
          else if (kind === "paiement") area.value = msgPaiement;
          else area.value = msgHisto;
          updateLink();
        });
      });
    };

    document.body.appendChild(modal);
    renderBody();
  };

  const ensureMembersErgonomicColumn = () => {
    if (document.getElementById("muziki-members-ergonomic-col")) return;
    const allEls = Array.from(document.querySelectorAll("h1, h2, h3, h4, button, div, span, label"));
    const anchor = allEls.find((el) => {
      const t = (el.textContent || "").trim().toLowerCase();
      return t === "tableau dynamique des cotisations" || t === "cotisations" || t.startsWith("cotisations ");
    });
    if (!anchor || !anchor.parentElement) return;

    const col = document.createElement("div");
    col.id = "muziki-members-ergonomic-col";
    col.style.cssText = "margin:12px 0;padding:12px;border:1px solid #cbd5e1;border-radius:14px;background:#ffffff;color:#0f172a;box-shadow:0 4px 14px rgba(15,23,42,0.05);";

    const renderList = () => {
      const members = getMembersList();
      col.innerHTML =
        "<div style='display:flex;justify-content:space-between;align-items:center;margin-bottom:10px;'>" +
          "<strong style='font-size:14px;'>Membres (" + members.length + ")</strong>" +
          "<span style='font-size:11px;color:#64748b;font-weight:600;'>Actions rapides par membre</span>" +
        "</div>" +
        "<div style='display:flex;flex-direction:column;gap:8px;'>" +
          members.map((m) =>
            "<div style='display:flex;justify-content:space-between;align-items:center;gap:10px;padding:9px 12px;border:1px solid #e2e8f0;border-radius:10px;background:#f8fafc;flex-wrap:wrap;'>" +
              "<span style='font-weight:800;font-size:13px;color:#0f172a;'>" + escA(m.name) + "</span>" +
              "<div style='display:flex;gap:6px;flex-wrap:wrap;'>" +
                "<button type='button' class='mma-act-btn' data-m='" + escA(m.name) + "' data-a='encaisser' style='padding:5px 10px;border-radius:7px;border:none;background:#0f766e;color:#fff;font-weight:700;font-size:12px;cursor:pointer;'>Encaisser</button>" +
                "<button type='button' class='mma-act-btn' data-m='" + escA(m.name) + "' data-a='historique' style='padding:5px 10px;border-radius:7px;border:1px solid #cbd5e1;background:#fff;color:#0f172a;font-weight:700;font-size:12px;cursor:pointer;'>Historique</button>" +
                "<button type='button' class='mma-act-btn' data-m='" + escA(m.name) + "' data-a='contacter' style='padding:5px 10px;border-radius:7px;border:1px solid #16a34a;background:#f0fdf4;color:#15803d;font-weight:700;font-size:12px;cursor:pointer;'>Contacter</button>" +
              "</div>" +
            "</div>"
          ).join("") +
        "</div>";

      col.querySelectorAll(".mma-act-btn").forEach((btn) => {
        btn.addEventListener("click", () => {
          const mName = btn.getAttribute("data-m") || "";
          const act = btn.getAttribute("data-a") || "encaisser";
          const mObj = getMembersList().find((x) => x.name === mName) || { name: mName, phone: "" };
          openActionModal(mObj, act, renderList);
        });
      });
    };

    anchor.insertAdjacentElement("beforebegin", col);
    renderList();
  };

  const bootMA = () => {
    ensureMembersErgonomicColumn();
  };

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", () => { bootMA(); setTimeout(bootMA, 400); });
  } else {
    bootMA(); setTimeout(bootMA, 400);
  }
  const obs = new MutationObserver(() => bootMA());
  obs.observe(document.documentElement, { childList: true, subtree: true });
}
/* MUZIKI_MEMBRES_ACTIONS_END */

/* MUZIKI_RETIRE_RETARD_AUTO_START */
if (typeof window !== "undefined" && !window.__MUZIKI_RETIRE_RETARD_AUTO_V2__) {
  window.__MUZIKI_RETIRE_RETARD_AUTO_V2__ = true;

  const restoreRoot = () => {
    const root = document.getElementById("root");
    if (root && root.getAttribute("data-muziki-hidden") === "1") {
      root.removeAttribute("data-muziki-hidden");
      root.style.removeProperty("display");
    }
    document.querySelectorAll('[data-muziki-hidden="1"]').forEach((el) => {
      if (el.id === "root" || el.id === "app" || el.tagName === "BODY" || el.tagName === "HTML") {
        el.removeAttribute("data-muziki-hidden");
        el.style.removeProperty("display");
      }
    });
  };

  const removeRetardAndAutoBlock = () => {
    restoreRoot();
    const keywords = ["membres en retard", "encaissement automatique", "declencher auto", "d?clencher auto"];
    const nodes = Array.from(document.querySelectorAll("section, article, aside, form, div"));

    for (const el of nodes) {
      if (!el || el.id === "root" || el.id === "app" || el.tagName === "BODY" || el.tagName === "HTML") continue;
      if (el.contains(document.getElementById("root"))) continue;
      if (
        el.id === "muziki-members-ergonomic-col" ||
        el.id === "muziki-cotisations-hub" ||
        el.id === "muziki-member-action-modal" ||
        el.id === "muziki-presence-2col-panel" ||
        el.id === "muziki-president-notifications-box"
      ) continue;
      if (el.closest && (
        el.closest("#muziki-members-ergonomic-col") ||
        el.closest("#muziki-cotisations-hub") ||
        el.closest("#muziki-presence-2col-panel")
      )) continue;

      const txt = (el.textContent || "").trim().toLowerCase().replace(/\s+/g, " ");
      if (!keywords.some((k) => txt.includes(k))) continue;

      // Cibler uniquement un bloc compact (jamais un grand conteneur de page)
      const hasNavOrMain = el.querySelector("nav, header, main") || el.querySelectorAll("button, a, input, select").length > 14;
      if (hasNavOrMain || txt.length > 900) continue;

      el.style.setProperty("display", "none", "important");
      el.setAttribute("data-muziki-hidden", "1");
    }
  };

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", () => { removeRetardAndAutoBlock(); setTimeout(removeRetardAndAutoBlock, 300); setTimeout(removeRetardAndAutoBlock, 900); });
  } else {
    removeRetardAndAutoBlock(); setTimeout(removeRetardAndAutoBlock, 300); setTimeout(removeRetardAndAutoBlock, 900);
  }

  const obs = new MutationObserver(() => removeRetardAndAutoBlock());
  obs.observe(document.documentElement, { childList: true, subtree: true });
}
/* MUZIKI_RETIRE_RETARD_AUTO_END */

/* MUZIKI_EXCEL_MULTI_START */
if (typeof window !== "undefined" && !window.__MUZIKI_EXCEL_MULTI_V3__) {
  window.__MUZIKI_EXCEL_MULTI_V3__ = true;

  const YEAR_SHEETS = ["2026", "2027", "2028"];
  const EXTRA_SHEETS = [
    "Synthese 2026-2028",
    "Journal mouvements",
    "Retards & regularisation",
    "Bilan mensuel J-3",
    "Presences & Reunions"
  ];
  const ALL_SHEETS = [...YEAR_SHEETS, ...EXTRA_SHEETS];
  const EXCEL_MONTHS = ["Jan", "Fev", "Mar", "Avr", "Mai", "Juin", "Juil", "Aou", "Sep", "Oct", "Nov", "Dec"];

  const escX = (v) =>
    String(v || "")
      .replace(/&/g, "&amp;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;")
      .replace(/</g, "&lt;");

  const getExcelStore = (k, fb) => {
    try {
      const r = localStorage.getItem(k);
      return r ? JSON.parse(r) : fb;
    } catch (_) {
      return fb;
    }
  };

  const getExcelMembers = () => {
    const names = new Set();
    try {
      for (let i = 0; i < localStorage.length; i++) {
        const key = localStorage.key(i) || "";
        if (/membre|member|adherent/i.test(key)) {
          const parsed = JSON.parse(localStorage.getItem(key) || "null");
          const walk = (obj) => {
            if (!obj) return;
            if (Array.isArray(obj)) return obj.forEach(walk);
            if (typeof obj === "object") {
              const nm = obj.nomComplet || obj.fullName || obj.name || obj.nom || obj.prenom;
              if (typeof nm === "string" && nm.trim().length > 1 && !nm.includes("@")) names.add(nm.trim());
              Object.values(obj).forEach((v) => {
                if (typeof v === "object") walk(v);
              });
            }
          };
          walk(parsed);
        }
      }
    } catch (_) {}
    if (names.size === 0) ["Kembela", "Moussa K.", "Fatou D.", "Jean-Luc M.", "Clarisse B."].forEach((n) => names.add(n));
    return Array.from(names);
  };

  const getAllTransactions = () => {
    const vir = getExcelStore("muziki_virements_recus", []);
    const enc = getExcelStore("muziki_encaissements_membres", []);
    return [
      ...(Array.isArray(vir) ? vir : []).map((v) => ({
        member: v.member || "",
        month: v.month || "Jan",
        year: String(v.year || "2026"),
        amount: parseFloat(v.amount) || 0,
        mode: v.mode || "Virement",
        dateLabel: v.dateExact || v.dateLabel || ""
      })),
      ...(Array.isArray(enc) ? enc : []).map((e) => ({
        member: e.member || "",
        month: e.month || "Jan",
        year: String(e.year || "2026"),
        amount: parseFloat(e.amount) || 0,
        mode: e.mode || "Espece",
        dateLabel: e.dateExact || ""
      }))
    ];
  };

  const buildSheetRows = (sheetName, members, allTx, memberFilter) => {
    const listMembers = memberFilter === "__ALL__" ? members : members.filter((m) => m === memberFilter);

    if (YEAR_SHEETS.includes(sheetName)) {
      const yrTx = allTx.filter((t) => String(t.year) === sheetName);
      const headers = ["Membre", ...EXCEL_MONTHS, "Total " + sheetName];
      const rows = listMembers.map((m) => {
        let sum = 0;
        const vals = EXCEL_MONTHS.map((mo) => {
          const v = yrTx.filter((t) => t.member === m && t.month === mo).reduce((a, b) => a + b.amount, 0);
          sum += v;
          return v.toFixed(2);
        });
        return [m, ...vals, sum.toFixed(2)];
      });
      return { headers, rows };
    }

    if (sheetName === "Synthese 2026-2028") {
      const headers = ["Membre", "2026", "2027", "2028", "Cumul 3 ans"];
      const rows = listMembers.map((m) => {
        const s26 = allTx.filter((t) => t.member === m && t.year === "2026").reduce((a, b) => a + b.amount, 0);
        const s27 = allTx.filter((t) => t.member === m && t.year === "2027").reduce((a, b) => a + b.amount, 0);
        const s28 = allTx.filter((t) => t.member === m && t.year === "2028").reduce((a, b) => a + b.amount, 0);
        return [m, s26.toFixed(2), s27.toFixed(2), s28.toFixed(2), (s26 + s27 + s28).toFixed(2)];
      });
      return { headers, rows };
    }

    if (sheetName === "Journal mouvements") {
      const filteredTx = memberFilter === "__ALL__" ? allTx : allTx.filter((t) => t.member === memberFilter);
      const headers = ["Date", "Annee", "Mois", "Membre", "Mode", "Montant"];
      const rows = filteredTx.map((t) => [t.dateLabel || "-", t.year, t.month, t.member, t.mode, t.amount.toFixed(2)]);
      return { headers, rows };
    }

    if (sheetName === "Retards & regularisation") {
      const headers = ["Membre", "Mois payes (2026)", "Mois restants", "Statut"];
      const rows = listMembers.map((m) => {
        const paidMonths = new Set(allTx.filter((t) => t.member === m && t.year === "2026").map((t) => t.month));
        const rem = Math.max(0, 12 - paidMonths.size);
        return [m, String(paidMonths.size), String(rem), rem === 0 ? "A jour" : "En attente"];
      });
      return { headers, rows };
    }

    if (sheetName === "Bilan mensuel J-3") {
      const totalCotis = allTx.reduce((a, b) => a + b.amount, 0);
      const headers = ["Indicateur", "Valeur"];
      const rows = [
        ["Periode de reference", "J-3 avant reunion"],
        ["Total cotisations enregistrees", totalCotis.toFixed(2)],
        ["Nombre de membres actifs", String(listMembers.length)],
        ["Nombre de mouvements", String(allTx.length)]
      ];
      return { headers, rows };
    }

    const pres = getExcelStore("muziki_reunion_presence", { presents: [], absents: [] });
    const pList = Array.isArray(pres.presents) ? pres.presents : [];
    const headers = ["Membre", "Dernier statut reunion"];
    const rows = listMembers.map((m) => [m, pList.includes(m) ? "Present" : "Absent / Non pointe"]);
    return { headers, rows };
  };

  const buildWorkbookXml = (members, allTx, memberFilter) => {
    const sheetsXml = ALL_SHEETS.map((sh) => {
      const { headers, rows } = buildSheetRows(sh, members, allTx, memberFilter);
      const headXml = headers.map((h) => "<Cell><Data ss:Type='String'>" + escX(h) + "</Data></Cell>").join("");
      const bodyXml = rows
        .map((r) => "<Row>" + r.map((c, idx) => {
          const isNum = idx > 0 && !isNaN(Number(c)) && String(c).trim() !== "";
          const cellType = isNum ? "Number" : "String";
          return "<Cell><Data ss:Type='" + cellType + "'>" + escX(c) + "</Data></Cell>";
        }).join("") + "</Row>")
        .join("");
      const safeName = sh.slice(0, 31).replace(/[\/?*[]:]/g, "-");
      return "<Worksheet ss:Name='" + escX(safeName) + "'><Table><Row>" + headXml + "</Row>" + bodyXml + "</Table></Worksheet>";
    }).join("");

    return (
      "<?xml version='1.0' encoding='UTF-8'?>" +
      "<?mso-application progid='Excel.Sheet'?>" +
      "<Workbook xmlns='urn:schemas-microsoft-com:office:spreadsheet' xmlns:ss='urn:schemas-microsoft-com:office:spreadsheet'>" +
      sheetsXml +
      "</Workbook>"
    );
  };

  const ensureExcelDropdownBox = () => {
    if (document.getElementById("muziki-excel-multi-dropdown")) return;
    const hub = document.getElementById("muziki-cotisations-hub");
    if (!hub || !hub.parentElement) return;

    let activeSheet = "2026";
    let memberFilter = "__ALL__";

    const box = document.createElement("div");
    box.id = "muziki-excel-multi-dropdown";
    box.style.cssText = "margin:10px 0;padding:10px 12px;border:1px solid #cbd5e1;border-radius:12px;background:#f8fafc;color:#0f172a;font-size:12px;";

    const renderExcelBox = () => {
      const members = getExcelMembers();
      const allTx = getAllTransactions();
      const { headers, rows } = buildSheetRows(activeSheet, members, allTx, memberFilter);

      box.innerHTML =
        "<div style='display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;'>" +
          "<div style='display:flex;gap:8px;align-items:center;flex-wrap:wrap;'>" +
            "<label style='font-weight:800;display:flex;align-items:center;gap:6px;'>Fichier Excel :" +
              "<select id='mxl-sheet-select' style='padding:6px 10px;border-radius:8px;border:1px solid #cbd5e1;background:#fff;color:#0f172a;font-weight:700;'>" +
                ALL_SHEETS.map((s) => "<option value='" + escX(s) + "'" + (s === activeSheet ? " selected" : "") + ">" + escX(s) + "</option>").join("") +
              "</select>" +
            "</label>" +
            "<select id='mxl-member-select' style='padding:6px 10px;border-radius:8px;border:1px solid #cbd5e1;background:#fff;color:#0f172a;font-weight:700;'>" +
              "<option value='__ALL__'" + (memberFilter === "__ALL__" ? " selected" : "") + ">Tous les membres</option>" +
              members.map((m) => "<option value='" + escX(m) + "'" + (memberFilter === m ? " selected" : "") + ">" + escX(m) + "</option>").join("") +
            "</select>" +
          "</div>" +
          "<button type='button' id='mxl-download-btn' style='padding:7px 12px;border-radius:8px;border:none;background:#0f766e;color:#fff;font-weight:800;cursor:pointer;'>Telecharger Classeur Complet (.xls)</button>" +
        "</div>" +
        "<div style='margin-top:8px;overflow-x:auto;background:#fff;border:1px solid #e2e8f0;border-radius:8px;padding:6px;'>" +
          "<table style='width:100%;border-collapse:collapse;font-size:11px;'>" +
            "<thead><tr style='background:#0f172a;color:#fff;'>" +
              headers.map((h, i) => "<th style='padding:5px;text-align:" + (i === 0 ? "left" : "center") + ";'>" + escX(h) + "</th>").join("") +
            "</tr></thead><tbody>" +
            (rows.length
              ? rows.map((r) =>
                  "<tr>" +
                    r.map((c, i) => "<td style='padding:5px;text-align:" + (i === 0 ? "left" : "center") + ";font-weight:" + (i === 0 || i === r.length - 1 ? "700" : "400") + ";border-bottom:1px solid #e2e8f0;'>" + escX(c) + "</td>").join("") +
                  "</tr>"
                ).join("")
              : "<tr><td colspan='" + headers.length + "' style='padding:8px;text-align:center;color:#64748b;'>Aucune donnee pour cette selection.</td></tr>") +
          "</tbody></table>" +
        "</div>";

      const sSel = box.querySelector("#mxl-sheet-select");
      if (sSel) sSel.addEventListener("change", () => { activeSheet = sSel.value; renderExcelBox(); });

      const mSel = box.querySelector("#mxl-member-select");
      if (mSel) mSel.addEventListener("change", () => { memberFilter = mSel.value; renderExcelBox(); });

      const dlBtn = box.querySelector("#mxl-download-btn");
      if (dlBtn) {
        dlBtn.addEventListener("click", () => {
          const xml = buildWorkbookXml(members, allTx, memberFilter);
          const blob = new Blob([xml], { type: "application/vnd.ms-excel;charset=utf-8;" });
          const url = URL.createObjectURL(blob);
          const a = document.createElement("a");
          a.href = url;
          a.download = "Muziki_Classeur_Complet_2026_2028.xls";
          document.body.appendChild(a);
          a.click();
          a.remove();
          URL.revokeObjectURL(url);
        });
      }
    };

    hub.insertAdjacentElement("afterend", box);
    renderExcelBox();
  };

  const bootExcel = () => ensureExcelDropdownBox();
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", () => { bootExcel(); setTimeout(bootExcel, 400); });
  } else {
    bootExcel(); setTimeout(bootExcel, 400);
  }
  const obs = new MutationObserver(() => bootExcel());
  obs.observe(document.documentElement, { childList: true, subtree: true });
}
/* MUZIKI_EXCEL_MULTI_END */

/* MUZIKI_LAYOUT_COMPACT_START */
if (typeof window !== "undefined" && !window.__MUZIKI_LAYOUT_COMPACT_V1__) {
  window.__MUZIKI_LAYOUT_COMPACT_V1__ = true;

  const COMP_MONTHS = ["Jan", "Fev", "Mar", "Avr", "Mai", "Juin", "Juil", "Aou", "Sep", "Oct", "Nov", "Dec"];
  const EXCEL_SHEETS = [
    "Excel : Onglet 2026",
    "Excel : Onglet 2027",
    "Excel : Onglet 2028",
    "Excel : Synthese 2026-2028",
    "Excel : Journal mouvements",
    "Excel : Retards & regularisation",
    "Excel : Bilan mensuel J-3",
    "Excel : Presences & Reunions"
  ];

  const escC = (v) =>
    String(v || "")
      .replace(/&/g, "&amp;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;")
      .replace(/</g, "&lt;");

  const readC = (k, fb) => {
    try {
      const r = localStorage.getItem(k);
      return r ? JSON.parse(r) : fb;
    } catch (_) {
      return fb;
    }
  };

  const getAllTxC = () => {
    const vir = readC("muziki_virements_recus", []);
    const enc = readC("muziki_encaissements_membres", []);
    return [
      ...(Array.isArray(vir) ? vir : []).map((v) => ({
        member: v.member || "",
        month: v.month || "Jan",
        year: String(v.year || "2026"),
        amount: parseFloat(v.amount) || 0,
        mode: v.mode || "Virement",
        dateLabel: v.dateExact || v.dateLabel || ""
      })),
      ...(Array.isArray(enc) ? enc : []).map((e) => ({
        member: e.member || "",
        month: e.month || "Jan",
        year: String(e.year || "2026"),
        amount: parseFloat(e.amount) || 0,
        mode: e.mode || "Espece",
        dateLabel: e.dateExact || ""
      }))
    ];
  };

  const getMembersC = () => {
    const names = new Set();
    try {
      for (let i = 0; i < localStorage.length; i++) {
        const key = localStorage.key(i) || "";
        if (/membre|member|adherent/i.test(key)) {
          const parsed = JSON.parse(localStorage.getItem(key) || "null");
          const walk = (obj) => {
            if (!obj) return;
            if (Array.isArray(obj)) return obj.forEach(walk);
            if (typeof obj === "object") {
              const nm = obj.nomComplet || obj.fullName || obj.name || obj.nom || obj.prenom;
              if (typeof nm === "string" && nm.trim().length > 1 && !nm.includes("@")) names.add(nm.trim());
              Object.values(obj).forEach((v) => {
                if (typeof v === "object") walk(v);
              });
            }
          };
          walk(parsed);
        }
      }
    } catch (_) {}
    if (names.size === 0) ["Kembela", "Moussa K.", "Fatou D.", "Jean-Luc M.", "Clarisse B."].forEach((n) => names.add(n));
    return Array.from(names);
  };

  const buildExcelSheetHtml = (label, members, allTx) => {
    const clean = label.replace(/^Excels*:s*/i, "");
    const listM = members;

    if (["Onglet 2026", "Onglet 2027", "Onglet 2028"].includes(clean)) {
      const yr = clean.replace("Onglet ", "");
      const yrTx = allTx.filter((t) => String(t.year) === yr);
      return (
        "<div style='display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;gap:8px;flex-wrap:wrap;'>" +
          "<strong style='font-size:12px;'>Classeur Excel ? " + escC(clean) + "</strong>" +
          "<button type='button' id='mcot-export-xls-btn' style='padding:5px 10px;border-radius:7px;border:none;background:#0f766e;color:#fff;font-weight:800;font-size:11px;cursor:pointer;'>Exporter .xls (2026-2028)</button>" +
        "</div>" +
        "<div style='overflow-x:auto;'><table style='width:100%;border-collapse:collapse;font-size:11px;'>" +
          "<thead><tr style='background:#0f172a;color:#fff;'><th style='padding:5px;text-align:left;'>Membre</th>" +
            COMP_MONTHS.map((m) => "<th style='padding:5px;text-align:center;'>" + m + "</th>").join("") +
            "<th style='padding:5px;text-align:right;'>Total</th></tr></thead><tbody>" +
          listM.map((m) => {
            const tot = yrTx.filter((t) => t.member === m).reduce((a, b) => a + b.amount, 0);
            return "<tr><td style='padding:5px;font-weight:700;border-bottom:1px solid #e2e8f0;'>" + escC(m) + "</td>" +
              COMP_MONTHS.map((mo) => {
                const v = yrTx.filter((t) => t.member === m && t.month === mo).reduce((a, b) => a + b.amount, 0);
                return "<td style='padding:5px;text-align:center;border-bottom:1px solid #e2e8f0;'>" + (v > 0 ? v.toFixed(0) : "-") + "</td>";
              }).join("") +
              "<td style='padding:5px;text-align:right;font-weight:800;color:#0f766e;border-bottom:1px solid #e2e8f0;'>" + tot.toFixed(2) + "</td></tr>";
          }).join("") +
        "</tbody></table></div>"
      );
    }

    if (clean === "Synthese 2026-2028") {
      return (
        "<div style='overflow-x:auto;'><table style='width:100%;border-collapse:collapse;font-size:11px;'>" +
          "<thead><tr style='background:#0f172a;color:#fff;'><th style='padding:5px;text-align:left;'>Membre</th><th style='padding:5px;text-align:right;'>2026</th><th style='padding:5px;text-align:right;'>2027</th><th style='padding:5px;text-align:right;'>2028</th><th style='padding:5px;text-align:right;'>Cumul</th></tr></thead><tbody>" +
          listM.map((m) => {
            const s26 = allTx.filter((t) => t.member === m && t.year === "2026").reduce((a, b) => a + b.amount, 0);
            const s27 = allTx.filter((t) => t.member === m && t.year === "2027").reduce((a, b) => a + b.amount, 0);
            const s28 = allTx.filter((t) => t.member === m && t.year === "2028").reduce((a, b) => a + b.amount, 0);
            return "<tr><td style='padding:5px;font-weight:700;border-bottom:1px solid #e2e8f0;'>" + escC(m) + "</td><td style='padding:5px;text-align:right;border-bottom:1px solid #e2e8f0;'>" + s26.toFixed(2) + "</td><td style='padding:5px;text-align:right;border-bottom:1px solid #e2e8f0;'>" + s27.toFixed(2) + "</td><td style='padding:5px;text-align:right;border-bottom:1px solid #e2e8f0;'>" + s28.toFixed(2) + "</td><td style='padding:5px;text-align:right;font-weight:800;color:#0f766e;border-bottom:1px solid #e2e8f0;'>" + (s26 + s27 + s28).toFixed(2) + "</td></tr>";
          }).join("") +
        "</tbody></table></div>"
      );
    }

    if (clean === "Journal mouvements") {
      return (
        "<div style='overflow-x:auto;'><table style='width:100%;border-collapse:collapse;font-size:11px;'>" +
          "<thead><tr style='background:#f1f5f9;color:#0f172a;'><th style='padding:5px;text-align:left;'>Date</th><th style='padding:5px;text-align:left;'>Membre</th><th style='padding:5px;text-align:left;'>Mois</th><th style='padding:5px;text-align:left;'>Mode</th><th style='padding:5px;text-align:right;'>Montant</th></tr></thead><tbody>" +
          (allTx.length
            ? allTx.map((t) => "<tr><td style='padding:5px;border-bottom:1px solid #e2e8f0;'>" + escC(t.dateLabel || "-") + "</td><td style='padding:5px;font-weight:700;border-bottom:1px solid #e2e8f0;'>" + escC(t.member) + "</td><td style='padding:5px;border-bottom:1px solid #e2e8f0;'>" + escC(t.month + " " + t.year) + "</td><td style='padding:5px;border-bottom:1px solid #e2e8f0;'>" + escC(t.mode) + "</td><td style='padding:5px;text-align:right;font-weight:800;color:#0f766e;border-bottom:1px solid #e2e8f0;'>" + t.amount.toFixed(2) + "</td></tr>").join("")
            : "<tr><td colspan='5' style='padding:8px;text-align:center;color:#64748b;'>Aucun mouvement.</td></tr>") +
        "</tbody></table></div>"
      );
    }

    if (clean === "Retards & regularisation") {
      return (
        "<table style='width:100%;border-collapse:collapse;font-size:11px;'>" +
          "<thead><tr style='background:#f1f5f9;color:#0f172a;'><th style='padding:5px;text-align:left;'>Membre</th><th style='padding:5px;text-align:center;'>Mois payes</th><th style='padding:5px;text-align:center;'>Restants</th><th style='padding:5px;text-align:left;'>Statut</th></tr></thead><tbody>" +
          listM.map((m) => {
            const paid = new Set(allTx.filter((t) => t.member === m && t.year === "2026").map((t) => t.month));
            const rem = Math.max(0, 12 - paid.size);
            return "<tr><td style='padding:5px;font-weight:700;border-bottom:1px solid #e2e8f0;'>" + escC(m) + "</td><td style='padding:5px;text-align:center;border-bottom:1px solid #e2e8f0;'>" + paid.size + "/12</td><td style='padding:5px;text-align:center;border-bottom:1px solid #e2e8f0;'>" + rem + "</td><td style='padding:5px;font-weight:700;border-bottom:1px solid #e2e8f0;'>" + (rem === 0 ? "A jour" : "En attente") + "</td></tr>";
          }).join("") +
        "</tbody></table>"
      );
    }

    if (clean === "Bilan mensuel J-3") {
      const sumAll = allTx.reduce((a, b) => a + b.amount, 0);
      return "<div style='font-size:11px;line-height:1.6;'><strong>Bilan J-3 :</strong> Total cotisations enregistrees = <strong>" + sumAll.toFixed(2) + "</strong> | Membres = <strong>" + listM.length + "</strong> | Mouvements = <strong>" + allTx.length + "</strong>.</div>";
    }

    const pres = readC("muziki_reunion_presence", { presents: [] });
    const pArr = Array.isArray(pres.presents) ? pres.presents : [];
    return "<div style='font-size:11px;line-height:1.6;'><strong>Presences &amp; Reunions :</strong> " + listM.map((m) => escC(m) + " (" + (pArr.includes(m) ? "Present" : "Absent") + ")").join(" ? ") + "</div>";
  };

  const triggerXlsDownload = (members, allTx) => {
    const sheets = ["2026", "2027", "2028"].map((yr) => {
      const yrTx = allTx.filter((t) => String(t.year) === yr);
      const head = ["Membre", ...COMP_MONTHS, "Total"].map((h) => "<Cell><Data ss:Type='String'>" + escC(h) + "</Data></Cell>").join("");
      const body = members.map((m) => {
        const tot = yrTx.filter((t) => t.member === m).reduce((a, b) => a + b.amount, 0);
        const cells = COMP_MONTHS.map((mo) => {
          const v = yrTx.filter((t) => t.member === m && t.month === mo).reduce((a, b) => a + b.amount, 0);
          return "<Cell><Data ss:Type='Number'>" + v.toFixed(2) + "</Data></Cell>";
        }).join("");
        return "<Row><Cell><Data ss:Type='String'>" + escC(m) + "</Data></Cell>" + cells + "<Cell><Data ss:Type='Number'>" + tot.toFixed(2) + "</Data></Cell></Row>";
      }).join("");
      return "<Worksheet ss:Name='" + yr + "'><Table><Row>" + head + "</Row>" + body + "</Table></Worksheet>";
    }).join("");

    const xml = "<?xml version='1.0' encoding='UTF-8'?><Workbook xmlns='urn:schemas-microsoft-com:office:spreadsheet' xmlns:ss='urn:schemas-microsoft-com:office:spreadsheet'>" + sheets + "</Workbook>";
    const blob = new Blob([xml], { type: "application/vnd.ms-excel;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "Muziki_2026_2028.xls";
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  const applyCompactLayout = () => {
    // 1. Retirer l'ancien bloc Excel autonome s'il existe, et injecter ses options dans #mcot-sel-table
    document.getElementById("muziki-excel-multi-dropdown")?.remove();
    const tSel = document.getElementById("mcot-sel-table");
    if (tSel) {
      EXCEL_SHEETS.forEach((optLabel) => {
        if (!Array.from(tSel.options).some((o) => o.value === optLabel)) {
          const opt = document.createElement("option");
          opt.value = optLabel;
          opt.textContent = optLabel;
          tSel.appendChild(opt);
        }
      });

      const hub = document.getElementById("muziki-cotisations-hub");
      if (hub && String(tSel.value || "").startsWith("Excel :")) {
        let excelSlot = hub.querySelector("#mcot-excel-inline-slot");
        if (!excelSlot) {
          excelSlot = document.createElement("div");
          excelSlot.id = "mcot-excel-inline-slot";
          excelSlot.style.cssText = "margin-top:8px;padding:8px;border:1px solid #cbd5e1;border-radius:8px;background:#ffffff;";
          hub.appendChild(excelSlot);
        }
        const members = getMembersC();
        const allTx = getAllTxC();
        excelSlot.innerHTML = buildExcelSheetHtml(tSel.value, members, allTx);
        const expBtn = excelSlot.querySelector("#mcot-export-xls-btn");
        if (expBtn) expBtn.addEventListener("click", () => triggerXlsDownload(members, allTx));
      } else {
        document.getElementById("mcot-excel-inline-slot")?.remove();
      }
    }

    // 2. Placer les boutons principaux en haut en grille compacte de 4 colonnes
    const topBar = document.querySelector("header, nav, .top-bar, .navbar") || document.body.firstElementChild;
    const actionBtns = Array.from(document.querySelectorAll("button")).filter((b) => {
      if (b.closest("#muziki-members-ergonomic-col") || b.closest("#muziki-cotisations-hub") || b.closest("#muziki-member-action-modal")) return false;
      const t = (b.textContent || "").trim();
      return t.length > 0 && t.length <= 28;
    });

    if (actionBtns.length >= 4) {
      let grid4 = document.getElementById("muziki-top-4col-actions");
      if (!grid4) {
        grid4 = document.createElement("div");
        grid4.id = "muziki-top-4col-actions";
        grid4.style.cssText = "display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:6px;margin:8px 0;padding:6px;background:#f8fafc;border:1px solid #e2e8f0;border-radius:10px;";
        if (topBar && topBar.parentElement) {
          topBar.insertAdjacentElement("afterend", grid4);
        } else {
          document.body.prepend(grid4);
        }
      }

      actionBtns.slice(0, 8).forEach((btn) => {
        btn.style.setProperty("padding", "5px 8px", "important");
        btn.style.setProperty("font-size", "11px", "important");
        btn.style.setProperty("min-height", "28px", "important");
        btn.style.setProperty("width", "100%", "important");
        btn.style.setProperty("white-space", "nowrap", "important");
        btn.style.setProperty("overflow", "hidden", "important");
        btn.style.setProperty("text-overflow", "ellipsis", "important");
        if (btn.parentElement !== grid4) {
          grid4.appendChild(btn);
        }
      });
    }

    // 3. S'assurer que la colonne des membres est bien en dessous des boutons du haut
    const grid4Ref = document.getElementById("muziki-top-4col-actions");
    const membersCol = document.getElementById("muziki-members-ergonomic-col");
    if (grid4Ref && membersCol && grid4Ref.parentElement === membersCol.parentElement) {
      if (membersCol.compareDocumentPosition(grid4Ref) & Node.DOCUMENT_POSITION_FOLLOWING) {
        grid4Ref.insertAdjacentElement("afterend", membersCol);
      }
    }
  };

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", () => { applyCompactLayout(); setTimeout(applyCompactLayout, 400); });
  } else {
    applyCompactLayout(); setTimeout(applyCompactLayout, 400);
  }
  const obs = new MutationObserver(() => applyCompactLayout());
  obs.observe(document.documentElement, { childList: true, subtree: true });
}
/* MUZIKI_LAYOUT_COMPACT_END */

/* MUZIKI_PRESIDENT_MODULE_START */
if (typeof window !== "undefined" && !window.__MUZIKI_REMOVE_ONLY_TWO_BOXES_V2__) {
  window.__MUZIKI_REMOVE_ONLY_TWO_BOXES_V2__ = true;

  let timerId = null;

  const runOnceClean = () => {
    const root = document.getElementById("root");
    if (root) {
      root.removeAttribute("data-muziki-hidden");
      root.style.removeProperty("display");
    }

    document.getElementById("muziki-president-isolated-box")?.remove();
    document.getElementById("muziki-president-module")?.remove();

    const notifBox = document.getElementById("muziki-president-notifications-box");
    if (notifBox) {
      notifBox.style.setProperty("display", "none", "important");
    }

    const leaves = Array.from(document.querySelectorAll("div, section, article"));
    for (let i = 0; i < leaves.length; i++) {
      const el = leaves[i];
      if (!el || el.id === "root" || el.id === "app" || el.tagName === "BODY" || el.tagName === "HTML") continue;
      if (root && el.contains(root)) continue;

      const rawText = (el.textContent || "").trim();
      if (!rawText || rawText.length > 260) continue;

      const lower = rawText.toLowerCase();
      const isNotif = lower.startsWith("notifications president") || lower.startsWith("notifications pr?sident");
      const isTresorerie = lower.includes("tresorie predictive") || lower.includes("tr?sorie pr?dictive");

      if (isNotif || isTresorerie) {
        if (el.querySelectorAll("button, a, input, select").length <= 2) {
          el.style.setProperty("display", "none", "important");
        }
      }
    }
  };

  const scheduleClean = () => {
    if (timerId) clearTimeout(timerId);
    timerId = setTimeout(runOnceClean, 180);
  };

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", () => {
      runOnceClean();
      setTimeout(runOnceClean, 500);
    }, { once: true });
  } else {
    runOnceClean();
    setTimeout(runOnceClean, 500);
  }

  window.addEventListener("hashchange", scheduleClean);
  window.addEventListener("popstate", scheduleClean);
}
/* MUZIKI_PRESIDENT_MODULE_END */

/* MUZIKI_CLEAN_STABLE_START */
if (typeof window !== "undefined" && !window.__MUZIKI_CLEAN_STABLE_V1__) {
  window.__MUZIKI_CLEAN_STABLE_V1__ = true;

  const cleanTargetBoxes = () => {
    const root = document.getElementById("root");
    if (root) {
      root.removeAttribute("data-muziki-hidden");
      root.style.removeProperty("display");
    }

    const notif = document.getElementById("muziki-president-notifications-box");
    if (notif) {
      notif.style.setProperty("display", "none", "important");
    }

    const allDivs = document.querySelectorAll("div, section, article");
    for (let i = 0; i < allDivs.length; i++) {
      const el = allDivs[i];
      if (!el || el.id === "root" || el.id === "app" || el.tagName === "BODY" || el.tagName === "HTML") continue;
      if (root && el.contains(root)) continue;
      const t = (el.textContent || "").trim().toLowerCase();
      if (!t || t.length > 260) continue;
      if (
        (t.startsWith("notifications president") || t.startsWith("notifications pr?sident") || t.includes("tresorie predictive") || t.includes("tr?sorie pr?dictive")) &&
        el.querySelectorAll("button, a, input, select").length <= 2
      ) {
        el.style.setProperty("display", "none", "important");
      }
    }
  };

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", () => {
      cleanTargetBoxes();
      setTimeout(cleanTargetBoxes, 400);
    }, { once: true });
  } else {
    cleanTargetBoxes();
    setTimeout(cleanTargetBoxes, 400);
  }
}
/* MUZIKI_CLEAN_STABLE_END */

/* MUZIKI_BUREAU_CLEAN_V1_START */
if (typeof window !== "undefined" && !window.__MUZIKI_BUREAU_CLEAN_V1__) {
  window.__MUZIKI_BUREAU_CLEAN_V1__ = true;

  const MONTHS_B = ["Jan", "Fev", "Mar", "Avr", "Mai", "Juin", "Juil", "Aou", "Sep", "Oct", "Nov", "Dec"];
  const SHEETS_B = [
    "2026",
    "2027",
    "2028",
    "Synthese 2026-2028",
    "Journal mouvements",
    "Retards & regularisation",
    "Bilan mensuel J-3",
    "Presences & Reunions"
  ];

  const escB = (v) =>
    String(v || "")
      .replace(/&/g, "&amp;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;")
      .replace(/</g, "&lt;");

  const readB = (k, fb) => {
    try {
      const r = localStorage.getItem(k);
      return r ? JSON.parse(r) : fb;
    } catch (_) {
      return fb;
    }
  };

  const getMembersB = () => {
    const set = new Set();
    try {
      for (let i = 0; i < localStorage.length; i++) {
        const key = localStorage.key(i) || "";
        if (/membre|member|adherent/i.test(key)) {
          const p = JSON.parse(localStorage.getItem(key) || "null");
          const walk = (o) => {
            if (!o) return;
            if (Array.isArray(o)) return o.forEach(walk);
            if (typeof o === "object") {
              const nm = o.nomComplet || o.fullName || o.name || o.nom || o.prenom;
              if (typeof nm === "string" && nm.trim().length > 1 && !nm.includes("@")) set.add(nm.trim());
              Object.values(o).forEach((v) => { if (typeof v === "object") walk(v); });
            }
          };
          walk(p);
        }
      }
    } catch (_) {}
    if (set.size === 0) ["Kembela", "Moussa K.", "Fatou D.", "Jean-Luc M.", "Clarisse B."].forEach((n) => set.add(n));
    return Array.from(set);
  };

  const getTxB = () => {
    const vir = readB("muziki_virements_recus", []);
    const enc = readB("muziki_encaissements_membres", []);
    return [
      ...(Array.isArray(vir) ? vir : []).map((v) => ({
        member: v.member || "",
        month: v.month || "Jan",
        year: String(v.year || "2026"),
        amount: parseFloat(v.amount) || 0,
        mode: v.mode || "Virement",
        dateLabel: v.dateExact || v.dateLabel || ""
      })),
      ...(Array.isArray(enc) ? enc : []).map((e) => ({
        member: e.member || "",
        month: e.month || "Jan",
        year: String(e.year || "2026"),
        amount: parseFloat(e.amount) || 0,
        mode: e.mode || "Espece",
        dateLabel: e.dateExact || ""
      }))
    ];
  };

  const buildWorkbookXmlB = (members, tx) => {
    const sheetsXml = SHEETS_B.map((sh) => {
      let headers = ["Membre", "Valeur"];
      let rows = [];

      if (["2026", "2027", "2028"].includes(sh)) {
        const yrTx = tx.filter((t) => String(t.year) === sh);
        headers = ["Membre", ...MONTHS_B, "Total " + sh];
        rows = members.map((m) => {
          let s = 0;
          const vals = MONTHS_B.map((mo) => {
            const v = yrTx.filter((t) => t.member === m && t.month === mo).reduce((a, b) => a + b.amount, 0);
            s += v;
            return v.toFixed(2);
          });
          return [m, ...vals, s.toFixed(2)];
        });
      } else if (sh === "Synthese 2026-2028") {
        headers = ["Membre", "2026", "2027", "2028", "Cumul"];
        rows = members.map((m) => {
          const s26 = tx.filter((t) => t.member === m && t.year === "2026").reduce((a, b) => a + b.amount, 0);
          const s27 = tx.filter((t) => t.member === m && t.year === "2027").reduce((a, b) => a + b.amount, 0);
          const s28 = tx.filter((t) => t.member === m && t.year === "2028").reduce((a, b) => a + b.amount, 0);
          return [m, s26.toFixed(2), s27.toFixed(2), s28.toFixed(2), (s26 + s27 + s28).toFixed(2)];
        });
      } else if (sh === "Journal mouvements") {
        headers = ["Date", "Annee", "Mois", "Membre", "Mode", "Montant"];
        rows = tx.map((t) => [t.dateLabel || "-", t.year, t.month, t.member, t.mode, t.amount.toFixed(2)]);
      } else if (sh === "Retards & regularisation") {
        headers = ["Membre", "Mois payes", "Restants", "Statut"];
        rows = members.map((m) => {
          const paid = new Set(tx.filter((t) => t.member === m && t.year === "2026").map((t) => t.month));
          const rem = Math.max(0, 12 - paid.size);
          return [m, String(paid.size), String(rem), rem === 0 ? "A jour" : "En attente"];
        });
      } else if (sh === "Bilan mensuel J-3") {
        headers = ["Indicateur", "Valeur"];
        rows = [
          ["Total cotisations", tx.reduce((a, b) => a + b.amount, 0).toFixed(2)],
          ["Nombre de membres", String(members.length)],
          ["Nombre de mouvements", String(tx.length)]
        ];
      } else {
        const pres = readB("muziki_reunion_presence", { presents: [] });
        const pList = Array.isArray(pres.presents) ? pres.presents : [];
        headers = ["Membre", "Presence reunion"];
        rows = members.map((m) => [m, pList.includes(m) ? "Present" : "Absent / Non pointe"]);
      }

      const headXml = headers.map((h) => "<Cell><Data ss:Type='String'>" + escB(h) + "</Data></Cell>").join("");
      const bodyXml = rows
        .map((r) => "<Row>" + r.map((c, idx) => {
          const isNum = idx > 0 && !isNaN(Number(c)) && String(c).trim() !== "";
          return "<Cell><Data ss:Type='" + (isNum ? "Number" : "String") + "'>" + escB(c) + "</Data></Cell>";
        }).join("") + "</Row>")
        .join("");
      const safeName = sh.slice(0, 31).replace(/[\/?*[]:]/g, "-");
      return "<Worksheet ss:Name='" + escB(safeName) + "'><Table><Row>" + headXml + "</Row>" + bodyXml + "</Table></Worksheet>";
    }).join("");

    return "<?xml version='1.0' encoding='UTF-8'?><Workbook xmlns='urn:schemas-microsoft-com:office:spreadsheet' xmlns:ss='urn:schemas-microsoft-com:office:spreadsheet'>" + sheetsXml + "</Workbook>";
  };

  const downloadFileB = (filename, content, mime) => {
    const blob = new Blob([content], { type: mime || "application/octet-stream;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  // CRC32 + archive ZIP standard sans dependance externe
  const crc32Table = (() => {
    const t = new Uint32Array(256);
    for (let i = 0; i < 256; i++) {
      let c = i;
      for (let k = 0; k < 8; k++) c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
      t[i] = c >>> 0;
    }
    return t;
  })();

  const crc32B = (buf) => {
    let c = 0xffffffff;
    for (let i = 0; i < buf.length; i++) c = crc32Table[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
    return (c ^ 0xffffffff) >>> 0;
  };

  const buildSimpleZipB = (files) => {
    const enc = new TextEncoder();
    const localParts = [];
    const centralParts = [];
    let offset = 0;

    files.forEach((f) => {
      const nameBytes = enc.encode(f.name);
      const dataBytes = enc.encode(f.content);
      const crc = crc32B(dataBytes);
      const size = dataBytes.length;

      const lh = new Uint8Array(30 + nameBytes.length);
      const dv = new DataView(lh.buffer);
      dv.setUint32(0, 0x04034b50, true);
      dv.setUint16(4, 20, true);
      dv.setUint16(6, 0x0800, true);
      dv.setUint16(8, 0, true);
      dv.setUint16(10, 0, true);
      dv.setUint16(12, 0, true);
      dv.setUint32(14, crc, true);
      dv.setUint32(18, size, true);
      dv.setUint32(22, size, true);
      dv.setUint16(26, nameBytes.length, true);
      dv.setUint16(28, 0, true);
      lh.set(nameBytes, 30);

      localParts.push(lh, dataBytes);

      const ch = new Uint8Array(46 + nameBytes.length);
      const cdv = new DataView(ch.buffer);
      cdv.setUint32(0, 0x02014b50, true);
      cdv.setUint16(4, 20, true);
      cdv.setUint16(6, 20, true);
      cdv.setUint16(8, 0x0800, true);
      cdv.setUint16(10, 0, true);
      cdv.setUint16(12, 0, true);
      cdv.setUint16(14, 0, true);
      cdv.setUint32(16, crc, true);
      cdv.setUint32(20, size, true);
      cdv.setUint32(24, size, true);
      cdv.setUint16(28, nameBytes.length, true);
      cdv.setUint16(30, 0, true);
      cdv.setUint16(32, 0, true);
      cdv.setUint16(34, 0, true);
      cdv.setUint16(36, 0, true);
      cdv.setUint32(38, 0, true);
      cdv.setUint32(42, offset, true);
      ch.set(nameBytes, 46);

      centralParts.push(ch);
      offset += lh.length + dataBytes.length;
    });

    const centralSize = centralParts.reduce((a, b) => a + b.length, 0);
    const eocd = new Uint8Array(22);
    const edv = new DataView(eocd.buffer);
    edv.setUint32(0, 0x06054b50, true);
    edv.setUint16(4, 0, true);
    edv.setUint16(6, 0, true);
    edv.setUint16(8, files.length, true);
    edv.setUint16(10, files.length, true);
    edv.setUint32(12, centralSize, true);
    edv.setUint32(16, offset, true);
    edv.setUint16(20, 0, true);

    return new Blob([...localParts, ...centralParts, eocd], { type: "application/zip" });
  };

  const renderBureauBarAndPanel = () => {
    const root = document.getElementById("root");
    if (!root) return;

    const notif = document.getElementById("muziki-president-notifications-box");
    if (notif) notif.style.setProperty("display", "none", "important");

    document.getElementById("muziki-top-4col-actions")?.remove();

    let bar = document.getElementById("muziki-bureau-4col-bar");
    if (!bar) {
      bar = document.createElement("div");
      bar.id = "muziki-bureau-4col-bar";
      bar.style.cssText = "display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:6px;margin:8px auto;max-width:960px;padding:6px;background:#f8fafc;border:1px solid #cbd5e1;border-radius:10px;";
      bar.innerHTML =
        "<button type='button' id='mb-btn-xls' style='padding:6px 8px;font-size:11px;font-weight:800;border:none;border-radius:7px;background:#0f766e;color:#fff;cursor:pointer;'>Export Excel (.xls)</button>" +
        "<button type='button' id='mb-btn-zip' style='padding:6px 8px;font-size:11px;font-weight:800;border:none;border-radius:7px;background:#1e293b;color:#fff;cursor:pointer;'>Archive ZIP</button>" +
        "<button type='button' id='mb-btn-toggle' style='padding:6px 8px;font-size:11px;font-weight:800;border:1px solid #cbd5e1;border-radius:7px;background:#fff;color:#0f172a;cursor:pointer;'>Membres &amp; Tableaux</button>" +
        "<button type='button' id='mb-btn-home' style='padding:6px 8px;font-size:11px;font-weight:800;border:1px solid #cbd5e1;border-radius:7px;background:#fff;color:#0f172a;cursor:pointer;'>Accueil Roles</button>";
      root.insertAdjacentElement("beforebegin", bar);

      bar.querySelector("#mb-btn-xls").addEventListener("click", () => {
        const xml = buildWorkbookXmlB(getMembersB(), getTxB());
        downloadFileB("Muziki_Classeur_2026_2028.xls", xml, "application/vnd.ms-excel;charset=utf-8;");
      });

      bar.querySelector("#mb-btn-zip").addEventListener("click", () => {
        const members = getMembersB();
        const tx = getTxB();
        const xml = buildWorkbookXmlB(members, tx);
        const zipBlob = buildSimpleZipB([
          { name: "Muziki_Classeur_2026_2028.xls", content: xml },
          { name: "mouvements.json", content: JSON.stringify(tx, null, 2) },
          { name: "membres.json", content: JSON.stringify(members, null, 2) }
        ]);
        const url = URL.createObjectURL(zipBlob);
        const a = document.createElement("a");
        a.href = url;
        a.download = "Muziki_Archive_Bureau.zip";
        document.body.appendChild(a);
        a.click();
        a.remove();
        URL.revokeObjectURL(url);
      });

      bar.querySelector("#mb-btn-toggle").addEventListener("click", () => {
        const p = document.getElementById("muziki-bureau-workspace-panel");
        if (p) p.style.display = p.style.display === "none" ? "block" : "none";
      });

      bar.querySelector("#mb-btn-home").addEventListener("click", () => {
        window.location.hash = "";
        window.location.reload();
      });
    }

    let panel = document.getElementById("muziki-bureau-workspace-panel");
    if (!panel) {
      panel = document.createElement("div");
      panel.id = "muziki-bureau-workspace-panel";
      panel.style.cssText = "margin:8px auto 14px;max-width:960px;padding:12px;border:1px solid #cbd5e1;border-radius:12px;background:#ffffff;color:#0f172a;font-size:12px;";
      bar.insertAdjacentElement("afterend", panel);

      const drawPanel = () => {
        const members = getMembersB();
        const tx = getTxB();
        panel.innerHTML =
          "<div style='display:grid;grid-template-columns:220px 1fr;gap:12px;'>" +
            "<div style='border:1px solid #e2e8f0;border-radius:10px;padding:8px;background:#f8fafc;'>" +
              "<div style='font-weight:800;margin-bottom:6px;'>Membres (" + members.length + ")</div>" +
              members.map((m) => "<div style='padding:4px 6px;border-bottom:1px solid #e2e8f0;font-weight:700;'>" + escB(m) + "</div>").join("") +
            "</div>" +
            "<div style='border:1px solid #e2e8f0;border-radius:10px;padding:8px;'>" +
              "<div style='font-weight:800;margin-bottom:6px;'>Suivi cotisations &amp; classeur multi-onglets (2026-2028)</div>" +
              "<div style='color:#475569;font-size:11px;'>Mouvements enregistres : <strong>" + tx.length + "</strong> ? Utilise les boutons <strong>Export Excel (.xls)</strong> ou <strong>Archive ZIP</strong> en haut.</div>" +
            "</div>" +
          "</div>";
      };
      drawPanel();
    }
  };

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", () => {
      renderBureauBarAndPanel();
      setTimeout(renderBureauBarAndPanel, 350);
    }, { once: true });
  } else {
    renderBureauBarAndPanel();
    setTimeout(renderBureauBarAndPanel, 350);
  }
}
/* MUZIKI_BUREAU_CLEAN_V1_END */

/* MUZIKI_NAV_ARROWS_MENU_START */
if (typeof window !== "undefined" && !window.__MUZIKI_NAV_ARROWS_MENU_V1__) {
  window.__MUZIKI_NAV_ARROWS_MENU_V1__ = true;

  const restoreArrowsAndMenu = () => {
    const root = document.getElementById("root");
    if (!root) return;

    // 1. S'assurer qu'aucun bouton/lien contenant une fleche ou "menu" n'est masque
    const allInteractives = Array.from(document.querySelectorAll("button, a, [role='button']"));
    allInteractives.forEach((el) => {
      if (el.id === "muziki-nav-arrows-menu-bar" || el.closest("#muziki-nav-arrows-menu-bar")) return;
      const txt = (el.textContent || "").trim().toLowerCase();
      const aria = ((el.getAttribute("aria-label") || "") + " " + (el.getAttribute("title") || "")).toLowerCase();
      if (
        txt.includes("menu") ||
        aria.includes("menu") ||
        txt.includes("?") ||
        txt.includes("?") ||
        txt.includes("retour") ||
        txt.includes("precedent") ||
        txt.includes("pr?c?dent") ||
        txt.includes("suivant")
      ) {
        if (el.style.display === "none") {
          el.style.removeProperty("display");
        }
        el.style.setProperty("visibility", "visible", "important");
        el.style.setProperty("opacity", "1", "important");
      }
    });

    // 2. Placer une barre compacte avec fleches (<- / ->) et bouton Menu en haut
    let navBar = document.getElementById("muziki-nav-arrows-menu-bar");
    if (!navBar) {
      navBar = document.createElement("div");
      navBar.id = "muziki-nav-arrows-menu-bar";
      navBar.style.cssText =
        "display:flex;align-items:center;justify-content:space-between;gap:8px;" +
        "margin:8px auto 6px;max-width:960px;padding:6px 10px;" +
        "background:#ffffff;border:1px solid #cbd5e1;border-radius:10px;position:relative;z-index:50;";

      navBar.innerHTML =
        "<div style='display:flex;align-items:center;gap:6px;'>" +
          "<button type='button' id='mnav-prev' title='Precedent' style='padding:5px 10px;font-size:12px;font-weight:800;border:1px solid #cbd5e1;border-radius:7px;background:#f8fafc;color:#0f172a;cursor:pointer;'>?</button>" +
          "<button type='button' id='mnav-next' title='Suivant' style='padding:5px 10px;font-size:12px;font-weight:800;border:1px solid #cbd5e1;border-radius:7px;background:#f8fafc;color:#0f172a;cursor:pointer;'>?</button>" +
          "<button type='button' id='mnav-menu' style='padding:5px 12px;font-size:12px;font-weight:800;border:none;border-radius:7px;background:#0f172a;color:#ffffff;cursor:pointer;'>? Menu</button>" +
        "</div>" +
        "<div id='mnav-quick-drawer' style='display:none;align-items:center;gap:6px;flex-wrap:wrap;'>" +
          "<button type='button' data-role='accueil' style='padding:4px 8px;font-size:11px;font-weight:700;border:1px solid #cbd5e1;border-radius:6px;background:#fff;color:#0f172a;cursor:pointer;'>Accueil</button>" +
          "<button type='button' data-role='president' style='padding:4px 8px;font-size:11px;font-weight:700;border:1px solid #cbd5e1;border-radius:6px;background:#fff;color:#0f172a;cursor:pointer;'>President</button>" +
          "<button type='button' data-role='tresorier' style='padding:4px 8px;font-size:11px;font-weight:700;border:1px solid #cbd5e1;border-radius:6px;background:#fff;color:#0f172a;cursor:pointer;'>Tresorier</button>" +
          "<button type='button' data-role='secretaire' style='padding:4px 8px;font-size:11px;font-weight:700;border:1px solid #cbd5e1;border-radius:6px;background:#fff;color:#0f172a;cursor:pointer;'>Secretaire</button>" +
        "</div>";

      root.insertAdjacentElement("beforebegin", navBar);

      navBar.querySelector("#mnav-prev").addEventListener("click", () => {
        window.history.back();
      });

      navBar.querySelector("#mnav-next").addEventListener("click", () => {
        window.history.forward();
      });

      navBar.querySelector("#mnav-menu").addEventListener("click", () => {
        const drawer = navBar.querySelector("#mnav-quick-drawer");
        if (!drawer) return;
        drawer.style.display = drawer.style.display === "none" ? "flex" : "none";
      });

      navBar.querySelectorAll("[data-role]").forEach((b) => {
        b.addEventListener("click", () => {
          const targetRole = (b.getAttribute("data-role") || "").toLowerCase();
          if (targetRole === "accueil") {
            window.location.hash = "";
            window.location.reload();
            return;
          }
          const matchBtn = Array.from(document.querySelectorAll("button, a, [role='button']")).find((cand) => {
            if (cand.closest("#muziki-nav-arrows-menu-bar")) return false;
            const t = (cand.textContent || "").trim().toLowerCase();
            return t === targetRole || t.startsWith(targetRole + " ");
          });
          if (matchBtn) matchBtn.click();
        });
      });
    }
  };

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", () => {
      restoreArrowsAndMenu();
      setTimeout(restoreArrowsAndMenu, 350);
    }, { once: true });
  } else {
    restoreArrowsAndMenu();
    setTimeout(restoreArrowsAndMenu, 350);
  }
}
/* MUZIKI_NAV_ARROWS_MENU_END */
