import LangevincomButton from "./components/LangevincomButton";
/* MUZIKI_MEMBERS_AND_PAYMENT_TIME (dÃ©sactivÃ© pour diagnostic) */
/* MUZIKI_ZERO_STATE (dÃ©sactivÃ© pour diagnostic) */
/* MUZIKI_API_SAFEGUARD (dÃ©sactivÃ© pour diagnostic) */

import { CoucheInstallationMuziki } from "./muzikiFeatures";
import { canOpenApiModule } from "./auth/moduleAccess";
import { PasswordInput } from "./auth/PasswordInput";
import {
  getAuthenticatedDashboardRoute,
  getRoleRoute,
  getRoleMessagingRoute,
  parseAppEntryParams,
  stripAuthEntryParams,
  extractResetTokenFromLocation,
} from "./auth/entryRouting";
import { resolveRuntimeApiConfig } from "./auth/apiConfig";
import { readSignupResponse } from "./auth/signupResponse";
import {
  clearApiSession,
  readApiSession,
  readActiveModule,
  writeApiSession,
  writeActiveModule,
} from "./auth/sessionPersistence";
import RoleModuleOverview from "./components/RoleModuleOverview";
import SuperAdmin from "./components/SuperAdmin";
import TreasuryExcelTable from "./components/TreasuryExcelTable";
import BankAccountsPanel from "./components/BankAccountsPanel";
import AssociationMessaging from "./components/AssociationMessaging";
import PresidentMembersMenu from "./components/PresidentMembersMenu";
import MemberPasswordCard from './components/MemberPasswordCard';
import MentionsConfidentialiteModal from "./components/MentionsConfidentialiteModal";
import { MUZIKI_LEGAL_INFORMATION } from "./legalInformation";
import {
  applyMuzikiTheme,
  MUZIKI_APP_THEMES,
  normalizeMuzikiTheme,
  readMuzikiTheme,
} from "./muzikiThemes";
import {
  ecrireDeviseAssociation,
  formaterMontantAssocie,
  lireDeviseAssociation,
  normaliserDeviseMonetaire,
} from "./utils/currency";

const membreSelectionne = null;
import { useState, useEffect, useLayoutEffect } from 'react';
import axios from 'axios';

const API_CONFIG =
  typeof window !== 'undefined'
    ? resolveRuntimeApiConfig(
        typeof import.meta !== 'undefined' && import.meta.env
          ? import.meta.env.VITE_API_URL
          : '',
        window.location,
      )
    : resolveRuntimeApiConfig(
        typeof import.meta !== 'undefined' && import.meta.env
          ? import.meta.env.VITE_API_URL
          : '',
        { hostname: '' },
      );
const API = API_CONFIG.baseUrl;
const NOTICE_PDF_URL = API ? `${API}/api/notice-pdf` : "/api/notice-pdf";
const ENVIRONNEMENT_MUZIKI = String(
  (typeof import.meta !== 'undefined' && import.meta.env && import.meta.env.VITE_MUZIKI_ENVIRONMENT) || ''
).trim().toUpperCase();
const EST_PREPROD = ENVIRONNEMENT_MUZIKI === 'PREPROD';
const SUPPORT_EMAIL = 'langevincom@gmail.com';
const COTISATION_MENSUELLE = 0;
const maintenantPourInputLocal = () => {
  const date = new Date();
  date.setMinutes(date.getMinutes() - date.getTimezoneOffset());
  return date.toISOString().slice(0, 16);
};
const formaterDateHeureFr = (value) => {
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? 'Date invalide'
    : date.toLocaleString('fr-FR', {
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      });
};
const STORAGE_ARCHIVES_KEY = 'muziki_archives_ex_membres';
const STORAGE_OVERRIDES_KEY = 'muziki_membres_overrides';
const DUREE_ARCHIVE_MS = 2 * 365 * 24 * 60 * 60 * 1000;
const associationSettingsStorageKey = (session) =>
  session?.associationId
    ? `muziki_association_settings_${session.associationId}`
    : session?.associationName
      ? `muziki_association_settings_${encodeURIComponent(session.associationName)}`
      : null;
const associationLogoStorageKey = (session) =>
  session?.associationId
    ? `muziki_association_logo_${session.associationId}`
    : session?.associationName
      ? `muziki_association_logo_${encodeURIComponent(session.associationName)}`
      : null;

const formaterMonnaie = (value, currency = "EUR") =>
  formaterMontantAssocie(value, currency, false);

const formaterMonnaieCompacte = (value, currency = "EUR") =>
  formaterMontantAssocie(value, currency, true);

const MOTIFS_PRET = [
  "Urgence familiale",
  "Frais mÃ©dicaux",
  "Frais scolaires",
  "Transport",
  "Logement",
  "ActivitÃ© associative",
  "Aide exceptionnelle",
  "Remboursement diffÃ©rÃ©",
];
const MOTIFS_DEPENSE = [
  "Fournitures de bureau",
  "Location / salle",
  "Restauration / accueil",
  "Transport / dÃ©placement",
  "Communication",
  "Assurance",
  "Frais bancaires",
  "Maintenance",
  "Ã‰quipement",
  "ActivitÃ© associative",
];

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
    r: 'Le menu PrÃ©sident comporte 5 sections : ODJ/PV, paramÃ¨tres, suivi financier, messagerie et membres paginÃ©s avec statuts et actions internes.',
  },
  {
    q: '3. Ou sont conservees les donnees locales ?',
    r: 'Les donnees sont conservees dans ce navigateur et peuvent etre synchronisees avec l API configuree.',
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
    q: '8. Comment preparer le rapport financier avant une reunion ?',
    r: 'Dans Tresorier > Rapports, renseignez le titre/date de reunion puis cliquez sur Imprimer ou WhatsApp.',
  },
  {
    q: '9. Comment naviguer rapidement entre les ecrans ?',
    r: 'Utilisez "<- Arriere", "Avant ->", "Accueil" ou cliquez sur Muziki en haut.',
  },
];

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
    return 'Dans Ordre du jour et procÃ¨s-verbal, vous pouvez lancer un vote flash (Pour / Contre / Abstention) pendant une reunion.';
  }
  return 'Je peux vous aider sur : Modifier/Contacter, Radar & Simulateur What-If, Vote flash Ordre du jour et procÃ¨s-verbal, deploiement VITE_API_URL et rapports.';
}

function nettoyerArchivesExpirees(liste) {
  const maintenant = Date.now();
  return (liste || []).filter((item) => {
    if (!item || !item.expireAt) return true;
    return Number(item.expireAt) > maintenant;
  });
}

const associationScopedKey = (baseKey, session = null) => {
  const active = session || window?.MUZIKI_AUTH_CONTEXT || null;
  const associationId = String(active?.associationId || '').trim();
  return associationId ? `${baseKey}_${associationId}` : `${baseKey}_disconnected`;
};

function chargerArchivesDepuisStorage(session = null) {
  try {
    const brut = localStorage.getItem(associationScopedKey(STORAGE_ARCHIVES_KEY, session));
    if (!brut) return [];
    const parsed = JSON.parse(brut);
    const valides = nettoyerArchivesExpirees(Array.isArray(parsed) ? parsed : []);
    localStorage.setItem(STORAGE_ARCHIVES_KEY, JSON.stringify(valides));
    return valides;
  } catch (e) {
    return [];
  }
}

function sauvegarderArchivesDansStorage(liste, session = null) {
  try {
    const valides = nettoyerArchivesExpirees(liste);
    localStorage.setItem(associationScopedKey(STORAGE_ARCHIVES_KEY, session), JSON.stringify(valides));
  } catch (e) {
  }
}

function chargerOverridesMembres(session = null) {
  try {
    const brut = localStorage.getItem(associationScopedKey(STORAGE_OVERRIDES_KEY, session));
    if (!brut) return {};
    const parsed = JSON.parse(brut);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function sauvegarderOverridesMembres(overrides, session = null) {
  try {
    localStorage.setItem(associationScopedKey(STORAGE_OVERRIDES_KEY, session), JSON.stringify(overrides || {}));
  } catch (e) {
  }
}

const notifierErreurApi = (err, messageHttpParDefaut, showToast) => {
  if (err?.response?.status === 401) return;
  if (!err || !err.response) {
    showToast(`API inaccessible (${API}) : verifiez que le backend est demarre`);
  } else {
    showToast(`${messageHttpParDefaut} (HTTP ${err.response.status})`);
  }
};

const CACHE_API_PREFIX = 'muziki_api_cache_';

const lireCacheApi = (endpoint, fallback = []) => {
  try {
    const brut = localStorage.getItem(`${CACHE_API_PREFIX}${endpoint}`);
    if (!brut) return fallback;
    const parsed = JSON.parse(brut);
    return parsed ?? fallback;
  } catch {
    return fallback;
  }
};

const ecrireCacheApi = (endpoint, data) => {
  try {
    localStorage.setItem(`${CACHE_API_PREFIX}${endpoint}`, JSON.stringify(data));
  } catch {}
};

function appliquerSessionApi(session) {
  if (!session?.accessToken) return null;
  const context = {
    ...session,
    accessToken: session.accessToken,
    associationId: session.associationId || session.association_id || null,
    association_id: session.associationId || session.association_id || null,
    associationName: session.associationName || null,
    role: session.role || null,
    activeRole: session.activeRole || session.role || null,
    userId: session.userId || null,
    loginId: session.loginId || null,
    expiresAt: session.expiresAt,
    user: session.user && typeof session.user === 'object'
      ? session.user
      : {
          id: session.userId || null,
          loginId: session.loginId || null,
          role: session.role || null,
          associationId: session.associationId || session.association_id || null,
        },
  };
  window.MUZIKI_AUTH_CONTEXT = context;
  axios.defaults.withCredentials = true;
  axios.defaults.headers.common.Authorization = `Bearer ${context.accessToken}`;
  if (context.associationId) {
    axios.defaults.headers.common['X-Association-ID'] = context.associationId;
  } else {
    delete axios.defaults.headers.common['X-Association-ID'];
  }
  const persisted = writeApiSession(context);
  window.dispatchEvent(new Event('muziki:api-auth-changed'));
  return persisted || context;
}

function lireSessionApi() {
  return readApiSession();
}

function effacerSessionApi() {
  clearApiSession();
  delete axios.defaults.headers.common.Authorization;
  delete axios.defaults.headers.common['X-Association-ID'];
  window.MUZIKI_AUTH_CONTEXT = null;
  window.dispatchEvent(new Event('muziki:api-auth-changed'));
}

function nettoyerParametresEntreeAuth() {
  if (typeof window === 'undefined') return;
  const cleanUrl = stripAuthEntryParams(window.location);
  const currentUrl = `${window.location.pathname}${window.location.search}${window.location.hash}`;
  if (cleanUrl !== currentUrl) {
    window.history.replaceState(window.history.state, '', cleanUrl);
  }
}

const sessionInitialeApi = lireSessionApi();
if (sessionInitialeApi) appliquerSessionApi(sessionInitialeApi);
axios.defaults.withCredentials = true;

axios.interceptors.request.use((config) => {
  const session = lireSessionApi();
  if (session?.accessToken) {
    config.headers = config.headers || {};
    config.headers.Authorization = `Bearer ${session.accessToken}`;
    if (session.associationId) {
      config.headers['X-Association-ID'] = session.associationId;
    } else {
      delete config.headers['X-Association-ID'];
    }
  }
  return config;
});

let apiAuthBlockUntil = 0;
axios.interceptors.response.use(
  (response) => response,
  (error) => {
    const status = error?.response?.status;
    if (status === 404) {
      return Promise.reject(Object.assign(error, { muzikiSilent: true }));
    }
    if (status === 401) {
      const now = Date.now();
      if (now >= apiAuthBlockUntil) {
        apiAuthBlockUntil = now + 15000;
        effacerSessionApi();
      }
      return Promise.reject(Object.assign(error, { muzikiSilent: true }));
    }
    return Promise.reject(error);
  },
);

async function apiLoginWithEmail(email, password) {
  const response = await fetch(`${API}/api/auth/login`, {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ loginId: email, password }),
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const error = new Error(data.error || 'Adresse e-mail ou mot de passe incorrect.');
    error.status = response.status;
    throw error;
  }
  const session = { ...data, loginId: email };
  if (session.accessToken) appliquerSessionApi(session);
  return session;
}

async function apiForgotPassword(loginId) {
  const response = await fetch(`${API}/api/auth/forgot-password`, {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ loginId }),
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const error = new Error(data.error || 'La demande de rÃ©initialisation a Ã©chouÃ©.');
    error.status = response.status;
    throw error;
  }
  return data;
}

async function apiSignup({ email, password, firstName, lastName, role, associationName }) {
  const response = await fetch(`${API}/api/auth/signup`, {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      email,
      password,
      demo: false,
      firstName,
      lastName,
      role,
      associationName,
    }),
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const error = new Error(data.error || "Impossible d'effectuer l'inscription.");
    error.status = response.status;
    throw error;
  }
  const signupData = readSignupResponse({ status: response.status, data });
  if (signupData.accessToken) appliquerSessionApi(signupData);
  return signupData;
}

async function apiLogout() {
  try {
    await fetch(`${API}/api/auth/logout`, {
      method: 'POST',
      credentials: 'include',
      headers: {
        'Content-Type': 'application/json',
        ...(window.MUZIKI_AUTH_CONTEXT?.accessToken
          ? { Authorization: `Bearer ${window.MUZIKI_AUTH_CONTEXT.accessToken}` }
          : {}),
      },
    });
  } catch {
  }
  effacerSessionApi();
}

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
  return [];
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
  const initialEntryIntent = typeof window !== 'undefined'
    ? parseAppEntryParams(window.location)
    : { mode: null, role: null };
  const [membreSelectionne, setMembreSelectionne] = useState(null);
  const [themeSelectionne, setThemeSelectionne] = useState(() => {
    try {
      return readMuzikiTheme(localStorage, sessionInitialeApi?.associationId);
    } catch {
      return 'clair-classique';
    }
  });
  const [modalAcces, setModalAcces] = useState(() => {
    const restoredSession = lireSessionApi();
    if (restoredSession?.accessToken) return null;
    if (initialEntryIntent.mode === 'login' || initialEntryIntent.mode === 'signup') return 'accueil';
    if (initialEntryIntent.mode === 'role') {
      const currentSession = lireSessionApi();
      return currentSession?.accessToken && canOpenApiModule(currentSession, initialEntryIntent.role)
        ? null
        : 'accueil';
    }
    return null;
  });
  const [superAdminOuvert, setSuperAdminOuvert] = useState(false);
  const [demoOuvert, setDemoOuvert] = useState(false);
  const [demoAgrandie, setDemoAgrandie] = useState(false);
  const [statutAbonnement, setStatutAbonnement] = useState(null);
  const [modeAcces, setModeAcces] = useState(() => {
    if (typeof window !== 'undefined' && extractResetTokenFromLocation(window.location)) return 'renouvellement';
    return initialEntryIntent.mode === 'signup' ? 'inscription' : 'connexion';
  });
  const [resetToken, setResetToken] = useState('');
  const [resetPasswordConfirm, setResetPasswordConfirm] = useState('');
  const [apiSession, setApiSession] = useState(() => lireSessionApi());
  const [destinationConnexion, setDestinationConnexion] = useState(
    initialEntryIntent.role ? [initialEntryIntent.role] : null,
  );
  const [loginId, setLoginId] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [loginFeedback, setLoginFeedback] = useState('');
  const [signupFirstName, setSignupFirstName] = useState('');
  const [signupLastName, setSignupLastName] = useState('');
  const [signupEmail, setSignupEmail] = useState('');
  const [signupPassword, setSignupPassword] = useState('');
  const [signupRole, setSignupRole] = useState(initialEntryIntent.role || 'president');
  const [signupAssociation, setSignupAssociation] = useState('');
  const [memberCredentials, setMemberCredentials] = useState(() => {
    try {
      const parsed = JSON.parse(localStorage.getItem('muziki_member_credentials') || '{}');
      return parsed && typeof parsed === 'object' ? parsed : {};
    } catch {
      return {};
    }
  });
  const [memberPasswordDraft, setMemberPasswordDraft] = useState('');
  const [memberSession, setMemberSession] = useState(() => {
    const role = String(sessionInitialeApi?.role || '').toLowerCase();
    return ['membre', 'member'].includes(role)
      ? { id: sessionInitialeApi.userId || sessionInitialeApi.loginId, nom: sessionInitialeApi.loginId || 'Membre', email: sessionInitialeApi.loginId || '' }
      : null;
  });
  const [memberMustChangePassword, setMemberMustChangePassword] = useState(false);
  const [memberNewPassword, setMemberNewPassword] = useState('');
  const [associationLogo, setAssociationLogo] = useState(() => {
    return '';
  });
  const [roleAssignments, setRoleAssignments] = useState(() => {
    try {
      const parsed = JSON.parse(localStorage.getItem('muziki_role_assignments') || '{}');
      return parsed && typeof parsed === 'object' ? parsed : {};
    } catch {
      return {};
    }
  });
  const [roleAssignmentDraft, setRoleAssignmentDraft] = useState({ memberId: '', role: 'membre' });
  const [associationSettingsDraft, setAssociationSettingsDraft] = useState({
    name: '',
    motto: '',
    exercise: '',
    periodicity: 'mensuelle',
    displayBalances: 'detail',
    bannerAlerts: true,
    interModuleMessaging: true,
    treasuryRectifications: true,
  });

  useEffect(() => {
    const settingsKey = associationSettingsStorageKey(apiSession);
    const logoKey = associationLogoStorageKey(apiSession);
    if (!settingsKey) {
      setAssociationSettingsDraft({
        name: '',
        motto: '',
        exercise: '',
        periodicity: 'mensuelle',
        displayBalances: 'detail',
        bannerAlerts: true,
        interModuleMessaging: true,
        treasuryRectifications: true,
      });
      setAssociationLogo('');
      setDeviseDefaut("EUR");
      setDeviseInscription("EUR");
      setDeviseVerrouillee(false);
      return;
    }
    try {
      const parsed = JSON.parse(localStorage.getItem(settingsKey) || 'null');
      setAssociationSettingsDraft((previous) => ({
        ...previous,
        ...(parsed && typeof parsed === 'object' ? parsed : {}),
        name: parsed?.name || apiSession.associationName || '',
      }));
      if (parsed?.currency) {
        setDeviseDefaut(normaliserDeviseMonetaire(parsed.currency));
        setDeviseVerrouillee(true);
      } else {
        setDeviseDefaut("EUR");
        setDeviseInscription("EUR");
        setDeviseVerrouillee(false);
      }
      if (parsed?.expectedAmount !== undefined) setMontantAttenduMensuel(Math.max(0, Number(parsed.expectedAmount) || 0));
    } catch {
      setAssociationSettingsDraft((previous) => ({ ...previous, name: apiSession.associationName || '' }));
    }
    try {
      setAssociationLogo(logoKey ? (localStorage.getItem(logoKey) || '') : '');
    } catch {
      setAssociationLogo('');
    }
  }, [apiSession?.associationId, apiSession?.associationName]);


  const [membresLocaux, setMembresLocaux] = useState([]);
  const [membres, setMembres] = useState([]);
  const [overridesMembres, setOverridesMembres] = useState(() => chargerOverridesMembres(apiSession));
  const [dashboard, setDashboard] = useState(null);
  const [docs, setDocs] = useState([]);
  const [depenses, setDepenses] = useState([]);
  const [prets, setPrets] = useState([]);
  const [absences, setAbsences] = useState([]);
  const [logoValide, setLogoValide] = useState(true);

  const [membresRetires, setMembresRetires] = useState(() => chargerArchivesDepuisStorage(apiSession));

  const [motifModalMember, setMotifModalMember] = useState(null);
  const [motifChoisi, setMotifChoisi] = useState("DÃ©mission");
  const [motifAutreTexte, setMotifAutreTexte] = useState("");
  const [motifRetraitChoisi, setMotifRetraitChoisi] = useState('demission');
  const [detailRetrait, setDetailRetrait] = useState('');
  const [alerteDetteConfirmee, setAlerteDetteConfirmee] = useState(false);

  const [membreAEditer, setMembreAEditer] = useState(null);
  const [formEdit, setFormEdit] = useState({
    nom: '',
    matricule: '',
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

  // Simulateur What-If TrÃ©sorier
  const [simRecouvrementPct, setSimRecouvrementPct] = useState(80);
  const [simAjustementCaisse, setSimAjustementCaisse] = useState(0);

  // Vote flash en rÃ©union (Ordre du jour et procÃ¨s-verbal)
  const [motionVote, setMotionVote] = useState('Adoption du budget mensuel');
  const [votesPour, setVotesPour] = useState(0);
  const [votesContre, setVotesContre] = useState(0);
  const [votesAbstention, setVotesAbstention] = useState(0);

  const [journalAudit, setJournalAudit] = useState([]);

  const [moisParMembre, setMoisParMembre] = useState({});
  const [encaissementModal, setEncaissementModal] = useState(null);
  const [correctionModal, setCorrectionModal] = useState(null);
  const [deviseDefaut, setDeviseDefaut] = useState(() =>
    lireDeviseAssociation(apiSession) || "EUR"
  );
  const [deviseVerrouillee, setDeviseVerrouillee] = useState(false);
  const [deviseInscription, setDeviseInscription] = useState(() =>
    lireDeviseAssociation(apiSession) || 'EUR'
  );
  const [historiqueCotisations, setHistoriqueCotisations] = useState([]);
  const [treasuryCorrections, setTreasuryCorrections] = useState([]);
  const [montantAttenduMensuel, setMontantAttenduMensuel] = useState(COTISATION_MENSUELLE);
  const [notificationsMembres, setNotificationsMembres] = useState([]);
  const [membreAutoId, setMembreAutoId] = useState('');
  const [modeAuto, setModeAuto] = useState('virement');
  const [optCroiseLeft1, setOptCroiseLeft1] = useState('membre_mois');
  const [optDynamiqueLeft2, setOptDynamiqueLeft2] = useState('tous_mouvements');
  const [optDiagrammeRight1, setOptDiagrammeRight1] = useState('barres_annuelles');
  const [optPowerBIRight2, setOptPowerBIRight2] = useState('modele_cotisations');
  const [rechercheMembreCotis, setRechercheMembreCotis] = useState('');

  const [titreReunion, setTitreReunion] = useState('');
  const [dateReunion, setDateReunion] = useState(() => new Date().toISOString().slice(0, 10));
  const [noteReunion, setNoteReunion] = useState('');
  const [rapportApercu, setRapportApercu] = useState(false);

  const [historique, setHistorique] = useState(() => {
    const currentSession = lireSessionApi();
    if (currentSession?.accessToken) {
      const activeModule = readActiveModule(currentSession);
      if (activeModule && activeModule.vue !== 'hub' && canOpenApiModule(currentSession, activeModule.vue)) {
        return [activeModule];
      }
      if (initialEntryIntent.mode === 'login' || initialEntryIntent.mode === 'signup' || initialEntryIntent.mode === 'role') {
        const roleRoute = getAuthenticatedDashboardRoute(currentSession);
        if (roleRoute) return [{ vue: roleRoute[0], sousPage: roleRoute[1] }];
      }
      const roleRoute = getAuthenticatedDashboardRoute(currentSession);
      if (roleRoute) return [{ vue: roleRoute[0], sousPage: roleRoute[1] }];
    }
    if (initialEntryIntent.mode === 'role') {
      if (currentSession?.accessToken && canOpenApiModule(currentSession, initialEntryIntent.role)) {
        const route = getRoleRoute(initialEntryIntent.role);
        if (route) return [{ vue: route[0], sousPage: route[1] }];
      }
    }
    return [{ vue: 'hub', sousPage: 'dashboard' }];
  });
  const [indexHist, setIndexHist] = useState(0);

  const courant = historique[indexHist] || { vue: 'hub', sousPage: 'dashboard' };
  const vue = courant.vue;
  const sousPage = courant.sousPage;

  const [recherche, setRecherche] = useState('');
  const [filtreStatut, setFiltreStatut] = useState('tous');
  const [filtreMoisCroise, setFiltreMoisCroise] = useState('tous');

  const [nom, setNom] = useState('');
  const [matriculeMembre, setMatriculeMembre] = useState('');
  const [telephone, setTelephone] = useState('');
  const [email, setEmail] = useState('');
  const [adresse, setAdresse] = useState('');
  const [nomConjoint, setNomConjoint] = useState('');
  const [nomsEnfants, setNomsEnfants] = useState('');
  const [nomPere, setNomPere] = useState('');
  const [nomMere, setNomMere] = useState('');

  const [depMotif, setDepMotif] = useState('');
  const [depMotifDetail, setDepMotifDetail] = useState('');
  const [depMontant, setDepMontant] = useState('');
  const [depCompteBancaire, setDepCompteBancaire] = useState('compte_courant');

  const [pretNom, setPretNom] = useState('');
  const [pretMontant, setPretMontant] = useState('');
  const [pretMotif, setPretMotif] = useState('');
  const [pretMotifDetail, setPretMotifDetail] = useState('');

  const [docTitre, setDocTitre] = useState('');
  const [docType, setDocType] = useState('ordre_du_jour');
  const [docDate, setDocDate] = useState('');
  const [docContenu, setDocContenu] = useState('');

  const [toast, setToast] = useState({ show: false, message: '' });
  const [actionMotif, setActionMotif] = useState(null);
  const [etatFinancierMembre, setEtatFinancierMembre] = useState(null);
  const [docApercuImpression, setDocApercuImpression] = useState(null);

  const [supportOuvert, setSupportOuvert] = useState(false);
  const [mentionsLegalesOuvertes, setMentionsLegalesOuvertes] = useState(false);
  const [unreadMessages, setUnreadMessages] = useState([]);
  const [messageAlertTarget, setMessageAlertTarget] = useState({ channel: '', messageId: '', recipientId: '' });
  const [ongletSupport, setOngletSupport] = useState('ia');
  const [chatInput, setChatInput] = useState('');
  const [chatMessages, setChatMessages] = useState([
  ]);
  const [mailNom, setMailNom] = useState('');
  const [mailObjet, setMailObjet] = useState('Demande assistance Muziki');
  const [mailMessage, setMailMessage] = useState('');
  const [faqOuverte, setFaqOuverte] = useState(0);

  const showToast = (message) => {
    setToast({ show: true, message });
    setTimeout(() => setToast({ show: false, message: '' }), 3200);
  };

  useEffect(() => {
    if (!apiSession?.associationId || !apiSession?.userId || String(apiSession.role || '').toLowerCase() === 'super_admin') {
      setUnreadMessages([]);
      return undefined;
    }
    const chargerMessagesNonLus = async () => {
      try {
        const response = await axios.get(`${API}/api/messages/unread`, {
          params: { readerId: apiSession.userId },
        });
        setUnreadMessages(Array.isArray(response.data?.messages) ? response.data.messages : []);
      } catch {
        setUnreadMessages([]);
      }
    };
    chargerMessagesNonLus();
    const timer = window.setInterval(chargerMessagesNonLus, 4000);
    return () => window.clearInterval(timer);
  }, [apiSession?.associationId, apiSession?.userId, apiSession?.role]);

  const verifierAccesEcriture = () => {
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

  const sauvegarderMontantAttendu = async () => {
    const montant = Math.max(0, Number(montantAttenduMensuel) || 0);
    setMontantAttenduMensuel(montant);
    try {
      const responseParametres = await axios.get(`${API}/api/association/settings`);
      const actuel = responseParametres.data || {};
      const comptes = actuel.accounts || {};
      await axios.put(`${API}/api/association/settings`, {
        name: actuel.name || apiSession?.associationName || 'Association',
        presidentName: actuel.presidentName || actuel.name || apiSession?.associationName || 'PrÃ©sident',
        logo: actuel.logo || '',
        motto: actuel.motto || '',
        address: actuel.address || '',
        phone: actuel.phone || '',
        country: actuel.country || 'France',
        currency: normaliserDeviseMonetaire(actuel.currency || deviseDefaut, "EUR"),
        contribution: montant,
        accounts: {
          president: { email: comptes.president || apiSession?.loginId || '', password: '' },
          treasurer: { email: comptes.treasurer || '', password: '' },
          secretaire: { email: comptes.secretaire || '', password: '' },
        },
      });
      ecrireCacheApi('association-settings', { ...actuel, contribution: montant });
      showToast('Montant attendu enregistrÃ© et synchronisÃ©.');
    } catch {
      showToast('Ã‰chec de lâ€™enregistrement du montant attendu dans lâ€™API.');
    }
  };

  const sauvegarderParametresAssociation = async () => {
    const settingsKey = associationSettingsStorageKey(apiSession);
    if (!settingsKey) {
      showToast('Aucune association active Ã   configurer');
      return;
    }
    const payload = {
      ...associationSettingsDraft,
      name: associationSettingsDraft.name.trim(),
      expectedAmount: montantAttenduMensuel,
      currency: normaliserDeviseMonetaire(deviseDefaut, "EUR"),
      updatedAt: new Date().toISOString(),
    };
    try {
      localStorage.setItem(settingsKey, JSON.stringify(payload));
      if (payload.name) {
        setApiSession((previous) => previous ? { ...previous, associationName: payload.name } : previous);
      }
      const responseParametres = await axios.get(`${API}/api/association/settings`);
      const actuel = responseParametres.data || {};
      const comptes = actuel.accounts || {};
      await axios.put(`${API}/api/association/settings`, {
        name: payload.name,
        presidentName: actuel.presidentName || actuel.name || apiSession?.associationName || 'PrÃ©sident',
        logo: actuel.logo || associationLogo,
        motto: payload.motto || actuel.motto || '',
        address: actuel.address || '',
        phone: actuel.phone || '',
        country: actuel.country || 'France',
        currency: payload.currency,
        contribution: Number(montantAttenduMensuel) || 0,
        accounts: {
          president: { email: comptes.president || apiSession?.loginId || '', password: '' },
          treasurer: { email: comptes.treasurer || '', password: '' },
          secretaire: { email: comptes.secretaire || '', password: '' },
        },
      });
      const currencyAppliquee = normaliserDeviseMonetaire(payload.currency, "EUR");
      setDeviseDefaut(currencyAppliquee);
      setDeviseInscription(currencyAppliquee);
      ecrireDeviseAssociation(apiSession, currencyAppliquee, localStorage);
      setDeviseVerrouillee(true);
      showToast('ParamÃ¨tres de lâ€™association active enregistrÃ©s');
    } catch {
      showToast('Impossible dâ€™enregistrer les paramÃ¨tres. Une devise verrouillÃ©e ne peut Ãªtre changÃ©e que par le Super-Admin.');
    }
  };

  const ouvrirMessagerieAssociation = (message) => {
    const selected = message && typeof message === "object" && message.id ? message : unreadMessages[0];
    axios.post(`${API}/api/messages/read`, { readerId: apiSession?.userId, messageIds: [] }).catch(() => {});
    setMessageAlertTarget({
      channel: selected?.channel || '',
      messageId: selected?.id || '',
      recipientId: selected?.channel === 'inter_members'
        ? String(selected?.recipient_id === apiSession?.userId ? selected?.author_id : selected?.recipient_id || '')
        : '',
    });
    setSupportOuvert(false);
    setOngletSupport('association');
    const role = String(apiSession?.role || '').trim().toLowerCase();
    const normalizedRole = ['treasurer', 'tresorier'].includes(role)
      ? 'tresorier'
      : ['secretary', 'secretaire'].includes(role)
        ? 'secretaire'
        : ['member', 'membre'].includes(role)
          ? 'membre'
          : 'president';
    const messagingRoute = getRoleMessagingRoute(normalizedRole);
    if (messagingRoute) {
      (typeof naviguer === "function" ? naviguer : (() => {}))(messagingRoute[0], messagingRoute[1]);
    }
  };

  const ouvrirAccesCentral = (destination = null, mode = 'connexion') => {
    setDestinationConnexion(destination);
    if (Array.isArray(destination)) {
      const rolesInscription = {
        president: 'president',
        tresorier: 'tresorier',
        secretaire: 'secretaire',
        membre: 'membre',
      };
      setSignupRole(rolesInscription[destination[0]] || 'president');
    }
    setLoginId('');
    setLoginPassword('');
    setSignupFirstName('');
    setSignupLastName('');
    setSignupEmail('');
    setSignupPassword('');
    setSignupAssociation('');
    setModeAcces(mode);
    setLoginFeedback('');
    setModalAcces('accueil');
  };

  const fermerModalAcces = () => {
    setModalAcces(null);
  };

  useEffect(() => {
    if (!modalAcces) return undefined;

    const fermerAvecEchap = (event) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        fermerModalAcces();
      }
    };

    window.addEventListener('keydown', fermerAvecEchap);
    return () => window.removeEventListener('keydown', fermerAvecEchap);
  }, [modalAcces]);

  useEffect(() => {
    const appliquerEntreeUrl = () => {
      const tokenFromUrl = typeof window !== 'undefined'
        ? extractResetTokenFromLocation(window.location)
        : '';
      if (tokenFromUrl) {
        try {
          if (typeof effacerSessionApi === 'function') effacerSessionApi();
          localStorage.removeItem('muziki_api_session');
          sessionStorage.removeItem('muziki_api_session');
        } catch {}
        setApiSession(null);
        setDestinationConnexion(null);
        setResetToken(tokenFromUrl);
        setModeAcces('renouvellement');
        setModalAcces('accueil');
        setLoginFeedback('');
        const cleanHash = String(window.location.hash || '')
          .replace(/^#/, '')
          .split('&')
          .filter((p) => p && !p.startsWith('reset='))
          .join('&');
        const nextUrl = `${window.location.pathname}${window.location.search}${cleanHash ? `#${cleanHash}` : ''}`;
        window.history.replaceState(window.history.state, '', nextUrl);
        return;
      }
      const intent = typeof window !== 'undefined'
        ? parseAppEntryParams(window.location)
        : { mode: null, role: null };

      if (intent.mode === 'signup') {
        if (lireSessionApi()?.accessToken) {
          nettoyerParametresEntreeAuth();
          setDestinationConnexion(null);
          setModalAcces(null);
          const restoredSession = lireSessionApi();
          const restoredModule = readActiveModule(restoredSession);
          const authenticatedRoute = getAuthenticatedDashboardRoute(restoredSession);
          const routeToRestore = restoredModule
            && restoredModule.vue !== 'hub'
            && canOpenApiModule(restoredSession, restoredModule.vue)
              ? restoredModule
              : authenticatedRoute
                ? { vue: authenticatedRoute[0], sousPage: authenticatedRoute[1] }
                : null;
          if (routeToRestore) {
            setHistorique([routeToRestore]);
            setIndexHist(0);
          }
          return;
        }
        if (intent.role) setSignupRole(intent.role);
        setDestinationConnexion(intent.role ? [intent.role] : null);
        setModeAcces('inscription');
        setLoginFeedback('');
        setModalAcces('accueil');
        return;
      }

      if (intent.mode === 'login') {
        if (lireSessionApi()?.accessToken) {
          nettoyerParametresEntreeAuth();
          setDestinationConnexion(null);
          setModalAcces(null);
          const restoredSession = lireSessionApi();
          const restoredModule = readActiveModule(restoredSession);
          const authenticatedRoute = getAuthenticatedDashboardRoute(restoredSession);
          const routeToRestore = restoredModule
            && restoredModule.vue !== 'hub'
            && canOpenApiModule(restoredSession, restoredModule.vue)
              ? restoredModule
              : authenticatedRoute
                ? { vue: authenticatedRoute[0], sousPage: authenticatedRoute[1] }
                : null;
          if (routeToRestore) {
            setHistorique([routeToRestore]);
            setIndexHist(0);
          }
          return;
        }
        setDestinationConnexion(intent.role ? [intent.role] : null);
        if (intent.role) setSignupRole(intent.role);
        setModeAcces('connexion');
        setLoginFeedback('');
        setModalAcces('accueil');
        return;
      }

      if (intent.mode === 'role') {
        const currentSession = lireSessionApi();
        const route = getRoleRoute(intent.role);
        if (currentSession?.accessToken && route && canOpenApiModule(currentSession, intent.role)) {
          setDestinationConnexion(null);
          setModalAcces(null);
          setHistorique([{ vue: route[0], sousPage: route[1] }]);
          setIndexHist(0);
          setMembreSelectionne(null);
          return;
        }
        if (currentSession?.accessToken) {
          const authenticatedRoute = getAuthenticatedDashboardRoute(currentSession);
          setDestinationConnexion(null);
          setModalAcces(null);
          if (authenticatedRoute) {
            setHistorique([{ vue: authenticatedRoute[0], sousPage: authenticatedRoute[1] }]);
            setIndexHist(0);
          }
          setMembreSelectionne(null);
          return;
        }
        setDestinationConnexion([intent.role]);
        setSignupRole(intent.role);
        setModeAcces('connexion');
        setLoginFeedback('');
        setModalAcces('accueil');
        return;
      }

      setDestinationConnexion(null);
      setModalAcces(null);
      const restoredSession = lireSessionApi();
      const restoredModule = readActiveModule(restoredSession);
      if (restoredSession?.accessToken && restoredModule && canOpenApiModule(restoredSession, restoredModule.vue)) {
        setHistorique([restoredModule.vue === 'hub' ? {
          vue: getAuthenticatedDashboardRoute(restoredSession)?.[0] || 'hub',
          sousPage: getAuthenticatedDashboardRoute(restoredSession)?.[1] || 'dashboard',
        } : restoredModule]);
        setIndexHist(0);
      } else {
        const authenticatedRoute = getAuthenticatedDashboardRoute(restoredSession);
        setHistorique([authenticatedRoute
          ? { vue: authenticatedRoute[0], sousPage: authenticatedRoute[1] }
          : { vue: 'hub', sousPage: 'dashboard' }]);
        setIndexHist(0);
      }
      setMembreSelectionne(null);
    };

    appliquerEntreeUrl();
    window.addEventListener('popstate', appliquerEntreeUrl);
    window.addEventListener('hashchange', appliquerEntreeUrl);
    return () => {
      window.removeEventListener('popstate', appliquerEntreeUrl);
      window.removeEventListener('hashchange', appliquerEntreeUrl);
    };
  }, []);


  const naviguer = (nouvelleVue, nouvelleSousPage, sessionActive = apiSession) => {
    if (nouvelleVue !== 'hub' && !sessionActive) {
      return;
    }
    if (nouvelleVue !== 'hub' && !canOpenApiModule(sessionActive, nouvelleVue)) {
      return;
    }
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
    const routeAuthentifiee = getAuthenticatedDashboardRoute(apiSession);
    if (routeAuthentifiee) {
      naviguer(routeAuthentifiee[0], routeAuthentifiee[1]);
      return;
    }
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
      const cible = historique[indexHist - 1];
      if (!cible || (cible.vue !== 'hub' && !canOpenApiModule(apiSession, cible.vue))) {
        showToast('AccÃ¨s refusÃ© Ã   ce module pour le compte connectÃ©.');
        return;
      }
      setIndexHist(indexHist - 1);
    } else if (vue !== 'hub') {
      const routeAuthentifiee = getAuthenticatedDashboardRoute(apiSession);
      if (routeAuthentifiee) {
        naviguer(routeAuthentifiee[0], routeAuthentifiee[1]);
      } else {
        naviguer('hub', 'dashboard');
      }
    }
  };

  const allerAvant = () => {
    if (indexHist < historique.length - 1) {
      const cible = historique[indexHist + 1];
      if (cible && cible.vue !== 'hub' && !canOpenApiModule(apiSession, cible.vue)) {
        showToast('AccÃ¨s refusÃ© Ã   ce module pour le compte connectÃ©.');
        return;
      }
      setIndexHist(indexHist + 1);
      setMembreSelectionne(null);
      setEtatFinancierMembre(null);
      setDocApercuImpression(null);
      setRapportApercu(false);
    }
  };

  useEffect(() => {
    chargerDonnees();
  }, [vue, sousPage, apiSession?.accessToken]);

  useEffect(() => {
    const session = lireSessionApi();
    if (!session?.accessToken) return undefined;

    let actif = true;
    const verifierSession = async () => {
      try {
        const response = await fetch(`${API}/api/auth/me`, {
          method: 'GET',
          credentials: 'include',
          headers: {
            Authorization: `Bearer ${session.accessToken}`,
            ...(session.associationId ? { 'X-Association-ID': session.associationId } : {}),
          },
        });
        if (!actif) return;
        if (response.status === 401) {
          effacerSessionApi();
          setModeAcces('connexion');
          setDestinationConnexion(null);
          setModalAcces(null);
          return;
        }
        if (!response.ok) return;
        const verified = await response.json().catch(() => null);
        if (!verified || !actif) return;
        const normalized = appliquerSessionApi({
          ...session,
          ...verified,
          accessToken: verified.accessToken || session.accessToken,
        });
        if (normalized) setApiSession(normalized);
      } catch {
        // Le rÃ©seau peut Ãªtre temporairement indisponible : conserver la session locale.
      }
    };

    void verifierSession();
    return () => {
      actif = false;
    };
  }, []);

  useEffect(() => {
    if (apiSession?.accessToken) {
      writeActiveModule(apiSession, { vue, sousPage });
    }
  }, [apiSession?.accessToken, apiSession?.associationId, vue, sousPage]);

  useEffect(() => {
    if (!apiSession?.accessToken) {
      setStatutAbonnement(null);
      setDemoOuvert(false);
      return undefined;
    }

    let actif = true;
    const chargerStatutAbonnement = async () => {
      try {
        const response = await axios.get(`${API}/api/subscription/status`);
        if (actif) setStatutAbonnement(response.data || null);
      } catch {
        if (actif) setStatutAbonnement(null);
      }
    };

    chargerStatutAbonnement();
    return () => {
      actif = false;
    };
  }, [apiSession?.accessToken, apiSession?.associationId]);

  useEffect(() => {
    const synchroniserSession = () => {
      const session = lireSessionApi();
      setApiSession(session);
      if (!session) {
        setMemberSession(null);
        setHistorique([{ vue: 'hub', sousPage: 'dashboard' }]);
        setIndexHist(0);
        setModalAcces(null);
      }
    };
    window.addEventListener('muziki:api-auth-changed', synchroniserSession);
    return () => window.removeEventListener('muziki:api-auth-changed', synchroniserSession);
  }, []);

  useEffect(() => {
    if (!apiSession?.accessToken) return undefined;
    let actif = true;
    const synchroniserDevise = async () => {
      try {
        const response = await axios.get(`${API}/api/association/currency`);
        if (!actif) return;
        const currency = normaliserDeviseMonetaire(response.data?.currency, "EUR");
        setDeviseDefaut(currency);
        setDeviseInscription(currency);
        setDeviseVerrouillee(Boolean(response.data?.locked));
        ecrireDeviseAssociation(apiSession, currency, localStorage, false);
      } catch {
        if (!actif) return;
        setDeviseDefaut((current) => normaliserDeviseMonetaire(current, "EUR"));
      }
    };
    synchroniserDevise();
    const onCurrencyChanged = (event) => {
      const detail = event?.detail || {};
      if (
        !detail.associationId ||
        String(detail.associationId) !== String(apiSession.associationId || "")
      ) return;
      const currency = normaliserDeviseMonetaire(detail.currency, "EUR");
      setDeviseDefaut(currency);
      setDeviseInscription(currency);
      setDeviseVerrouillee(true);
      ecrireDeviseAssociation(apiSession, currency, localStorage, false);
    };
    const onStorageChanged = (event) => {
      const key = associationSettingsStorageKey(apiSession);
      if (event.key !== key) return;
      try {
        const parsed = JSON.parse(event.newValue || "null");
        if (parsed?.currency) {
          const currency = normaliserDeviseMonetaire(parsed.currency, "EUR");
          setDeviseDefaut(currency);
          setDeviseInscription(currency);
        }
      } catch {}
    };
    window.addEventListener("muziki:association-currency-changed", onCurrencyChanged);
    window.addEventListener("storage", onStorageChanged);
    return () => {
      actif = false;
      window.removeEventListener("muziki:association-currency-changed", onCurrencyChanged);
      window.removeEventListener("storage", onStorageChanged);
    };
  }, [apiSession?.accessToken, apiSession?.associationId]);

  useLayoutEffect(() => {
    const normalized = applyMuzikiTheme(
      themeSelectionne,
      apiSession?.associationId,
      typeof localStorage !== 'undefined' ? localStorage : null,
      document.documentElement,
    );
    setThemeSelectionne((current) => (
      normalizeMuzikiTheme(current) === normalized ? current : normalized
    ));
  }, [themeSelectionne, apiSession?.associationId]);

  useEffect(() => {
    try {
      setThemeSelectionne(readMuzikiTheme(localStorage, apiSession?.associationId));
    } catch {
      setThemeSelectionne('clair-classique');
    }
  }, [apiSession?.associationId]);

  useEffect(() => {
    const appliquerThemeExterne = (event) => {
      setThemeSelectionne(normalizeMuzikiTheme(event?.detail));
    };
    window.addEventListener('muziki:theme-changed', appliquerThemeExterne);
    return () => window.removeEventListener('muziki:theme-changed', appliquerThemeExterne);
  }, []);

  useEffect(() => {
    const appliquerMontantStocke = () => {
      try {
        const config = JSON.parse(localStorage.getItem('muziki_config_installation') || 'null');
        const montant = Number(config?.montantMensuel);
        if (Number.isFinite(montant) && montant >= 0) setMontantAttenduMensuel(montant);
      } catch {}
    };
    const surChangement = (event) => {
      if (event.type === 'storage' && event.key !== 'muziki_config_installation') return;
      if (event.type === 'muziki:expected-contribution-changed') {
        const montant = Number(event.detail);
        if (Number.isFinite(montant) && montant >= 0) setMontantAttenduMensuel(montant);
        return;
      }
      appliquerMontantStocke();
    };
    window.addEventListener('storage', surChangement);
    window.addEventListener('muziki:expected-contribution-changed', surChangement);
    return () => {
      window.removeEventListener('storage', surChangement);
      window.removeEventListener('muziki:expected-contribution-changed', surChangement);
    };
  }, []);

  useEffect(() => {
    if (!apiSession?.accessToken || String(apiSession.role || '').toLowerCase() === 'super_admin') return undefined;
    const synchroniser = () => {
      chargerDonnees();
    };
    const timer = window.setInterval(synchroniser, 20000);
    const reprendre = () => document.visibilityState === 'visible' && synchroniser();
    document.addEventListener('visibilitychange', reprendre);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', reprendre);
    };
  }, [apiSession?.accessToken, apiSession?.role]);

  const chargerDonnees = async (sessionActive = apiSession) => {
    if (!sessionActive?.accessToken || String(sessionActive.role || '').toLowerCase() === 'super_admin') {
      setMembres([]);
      setMembresLocaux([]);
      setDashboard({ solde: 0, membres: [], pretsEnCours: 0, tauxRecouvrement: 0 });
      setDocs([]);
      setDepenses([]);
      setPrets([]);
      setAbsences([]);
      setHistoriqueCotisations([]);
      setTreasuryCorrections([]);
      setNotificationsMembres([]);
      setMembresRetires([]);
      return;
    }

    const archivesActives = chargerArchivesDepuisStorage(sessionActive);
    setMembresRetires(archivesActives);
    const overridesActuels = chargerOverridesMembres(sessionActive);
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

    try {
      const [rDash, rMembers, rDocs, rDep, rPrets, rAbs, rCorrections] = await Promise.all([
        axios.get(`${API}/api/dashboard`),
        axios.get(`${API}/api/members`),
        axios.get(`${API}/api/documents`),
        axios.get(`${API}/api/depenses`),
        axios.get(`${API}/api/prets`),
        axios.get(`${API}/api/absences`),
        axios.get(`${API}/api/treasury/corrections`),
      ]);
      setTreasuryCorrections(Array.isArray(rCorrections.data) ? rCorrections.data : []);
      ecrireCacheApi('dashboard', rDash.data || null);
      ecrireCacheApi('membres', Array.isArray(rMembers.data) ? rMembers.data : []);
      ecrireCacheApi('documents', rDocs.data || []);
      const depensesSynchronisees = Array.isArray(rDep.data) ? rDep.data : [];
      const pretsSynchronises = Array.isArray(rPrets.data) ? rPrets.data : [];
      const absencesSynchronisees = Array.isArray(rAbs.data) ? rAbs.data : [];
      ecrireCacheApi('depenses', depensesSynchronisees);
      ecrireCacheApi('prets', pretsSynchronises);
      ecrireCacheApi('absences', absencesSynchronisees);

      try {
        const reponseCotisations = await axios.get(`${API}/api/cotisations`);
        const distantes = Array.isArray(reponseCotisations.data) ? reponseCotisations.data : [];
        const fusion = new Map();
        distantes.forEach((ligne) => {
          const cle = [
            ligne?.membreId ?? ligne?.memberId ?? '',
            Number(ligne?.montant ?? ligne?.amount) || 0,
            String(ligne?.date || '').slice(0, 10),
            String(ligne?.type || 'mensuelle').toLowerCase(),
          ].join('|');
          fusion.set(cle, ligne);
        });
        const cotisationsFusionnees = [...fusion.values()];
        setHistoriqueCotisations(cotisationsFusionnees);
        localStorage.setItem('muziki_historique_cotisations', JSON.stringify(cotisationsFusionnees));
        ecrireCacheApi('cotisations', cotisationsFusionnees);
      } catch {
        setHistoriqueCotisations([]);
      }

      try {
        const reponseMontant = await axios.get(`${API}/api/association/contribution`);
        const montant = Number(reponseMontant.data?.contribution);
        if (Number.isFinite(montant) && montant >= 0) {
          setMontantAttenduMensuel(montant);
          const configLocale = JSON.parse(localStorage.getItem('muziki_config_installation') || '{}') || {};
          localStorage.setItem('muziki_config_installation', JSON.stringify({ ...configLocale, montantMensuel: montant }));
          ecrireCacheApi('association-contribution', reponseMontant.data || {});
        }
      } catch {
        setMontantAttenduMensuel(0);
      }

      const distantsFiltres = appliquerFiltreEtOverrides(Array.isArray(rMembers.data) ? rMembers.data : []);
      const membresActifs = distantsFiltres;

      setMembres(membresActifs);
      setDashboard(rDash.data || null);
      setDocs(rDocs.data || []);
      setDepenses(depensesSynchronisees);
      setPrets(pretsSynchronises);
      setAbsences(absencesSynchronisees);

      setMoisParMembre((prev) => {
        const next = { ...prev };
        membresActifs.forEach((m, idx) => {
          if (!next[membreSelectionne?.id]) {
            next[membreSelectionne?.id] = getMoisCotisesPourMembre(m, idx);
          }
        });
        return next;
      });
    } catch {
      setMembres([]);
      setDashboard({ solde: 0, membres: [], pretsEnCours: 0, tauxRecouvrement: 0 });
      setDocs([]);
      setDepenses([]);
      setPrets([]);
      setAbsences([]);
      setHistoriqueCotisations([]);
      setTreasuryCorrections([]);
      setNotificationsMembres([]);
    }
  };

  const rectifierTresorerie = async (event) => {
    event.preventDefault();
    if (!correctionModal) return;
    const amount = Number(correctionModal.amount);
    const beforeAmount = Number(correctionModal.beforeAmount);
    const operation = correctionModal.operation;
    const reason = String(correctionModal.reason || "").trim();
    const adjustment = operation === 'add' ? amount : -amount;
    if (!['add', 'remove'].includes(operation) || !Number.isFinite(amount) || amount <= 0) {
      showToast('Choisissez Ajouter ou Retirer et saisissez un montant positif.');
      return;
    }
    if (operation === 'remove' && beforeAmount - amount < 0) {
      showToast('Le retrait ne peut pas rendre le solde nÃ©gatif.');
      return;
    }
    if (reason.length < 10) {
      showToast('Le motif de rectification doit contenir au moins 10 caractÃ¨res.');
      return;
    }
    try {
      const response = await axios.post(`${API}/api/treasury/corrections`, {
        memberId: correctionModal.memberId,
        contributionId: correctionModal.contributionId || null,
        targetType: correctionModal.targetType,
        operation,
        amount,
        currency: deviseDefaut,
        reason,
      });
      setTreasuryCorrections((current) => [response.data, ...current.filter((item) => item.id !== response.data.id)]);
      tracerAudit(
        'RECTIFICATION TRESORERIE',
        `${correctionModal.memberName} : ${adjustment >= 0 ? '+' : ''}${adjustment.toLocaleString('fr-FR')} ${deviseDefaut} â€” ${reason}`,
      );
      setCorrectionModal(null);
      await chargerDonnees();
      showToast('Rectification enregistrÃ©e et PrÃ©sident notifiÃ©.');
    } catch (error) {
      showToast(error?.response?.data?.error || 'Impossible dâ€™enregistrer la rectification.');
    }
  };

  const ouvrirModaleEditionMembre = (membre, e) => {
    if (!membre) return;
    if (e && e.stopPropagation) e.stopPropagation();
    setMembreAEditer(membre);
    setFormEdit({
      nom: membre.nom || '',
      matricule: membre.matricule || '',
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
      matricule: formEdit.matricule.trim(),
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
    sauvegarderOverridesMembres(nextOverrides, apiSession);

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

  const contacterMembreEnInterne = (membre) => {
    if (!membre?.id) {
      showToast('Ce membre doit Ãªtre enregistrÃ© dans lâ€™API.');
      return;
    }
    setMessageAlertTarget({
      channel: 'inter_members',
      messageId: '',
      recipientId: String(membre.id),
    });
    naviguer('president', 'messagerie');
  };

  const rappelerMembreCotisation = async (membre, reasonCode = 'cotisation_retard', customBody = '') => {
    if (!membre?.id) throw new Error('Identifiant membre manquant.');
    const montant = Number(montantAttenduMensuel) || 0;
    try {
      await axios.post(`${API}/api/messages/reminder`, {
        recipientId: membre.id,
        amount: montant,
        currency: deviseDefaut || 'EUR',
        reasonCode,
        body: customBody,
      });
      tracerAudit('RELANCE COTISATION', `Relance Â« ${reasonCode} Â» envoyÃ©e Ã   ${(typeof getNomMembreSafe === "function" ? getNomMembreSafe : (() => 0))(membre, 0, overridesMembres)}`);
      showToast(`Relance envoyÃ©e Ã   ${(typeof getNomMembreSafe === "function" ? getNomMembreSafe : (() => 0))(membre, 0, overridesMembres)}`);
      await chargerDonnees();
      return { duplicate: false };
    } catch (error) {
      if (error?.response?.status === 409 || error?.response?.data?.duplicate) {
        showToast('Une relance rÃ©cente existe dÃ©jÃ   pour ce membre');
        return { duplicate: true };
      }
      notifierErreurApi(error, 'Impossible dâ€™envoyer la relance', showToast);
      throw error;
    }
  };

  const construireMessageContact = (membre) => {
    if (!membre) return '';
    const detteM = (typeof getTotalPretsDuMembre === "function" ? getTotalPretsDuMembre : (() => 0))(membre.nom);
    if (motifMessageContact === 'convocation_reunion') {
      return `Bonjour ${(membre.nom) || "membre"}, vous etes conviÃ©(e) a la prochaine reunion Muziki (${titreReunion} - ${dateReunion}). Merci de confirmer votre presence.`;
    }
    if (motifMessageContact === 'suivi_pret') {
      return `Bonjour ${(membre.nom) || "membre"}, petit point transparent de la tresorerie Muziki : votre suivi pret/dette affiche actuellement ${detteM.toLocaleString()} ${deviseDefaut}.`;
    }
    return `Bonjour ${(membre.nom) || "membre"}, rappel amical de la tresorerie Muziki concernant la cotisation mensuelle (${COTISATION_MENSUELLE.toLocaleString()} ${deviseDefaut}). Merci pour votre regularite.`;
  };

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
  };


  const envoyerNotificationsPaiement = (nomMembre, montantNum, anneeNum, modePaiement) => {
    const labelMode = String(modePaiement || 'especes').toUpperCase();
    const mtTexte = Number(montantNum || COTISATION_MENSUELLE).toLocaleString() + ' ' + deviseDefaut;
    const msgMembre = 'Bonjour ' + nomMembre + ', votre cotisation de ' + mtTexte + ' (' + anneeNum + ') via ' + labelMode + ' est confirmee par la tresorerie Muziki.';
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
    const enregistre = await validerPaiement(membreId, nomMembre, modePaiement, montantNum, anneeNum);
    if (!enregistre) return;
    envoyerNotificationsPaiement(nomMembre, montantNum, anneeNum, modePaiement);
  };
  const changerDeviseAccueil = (nouvelleDevise) => {
    const dev = normaliserDeviseMonetaire(nouvelleDevise, 'EUR');
    setDeviseDefaut(dev);
    setDeviseVerrouillee(true);
    if (typeof setDeviseInscription === 'function') {
      setDeviseInscription(dev);
    }
    ecrireDeviseAssociation(apiSession, dev, localStorage);
    if (typeof showToast === 'function') {
      showToast('Devise active : ' + dev);
    }
  };

  const validerPaiement = async (id, nomMembre, modePaiement, montantSaisi, anneeSaisie, detailsPaiement = {}) => {
    if (!verifierAccesEcriture()) return;
    const montant = Number(montantSaisi) > 0 ? Number(montantSaisi) : montantAttenduMensuel;
    const datePaiement = new Date();
    const identifiantDistant = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(String(id || ''));
    if (!identifiantDistant) {
      showToast('Le membre doit Ãªtre enregistrÃ© dans lâ€™API avant un paiement.');
      return false;
    }
    try {
      await axios.post(`${API}/api/cotisations`, {
        membreId: id,
        membreNom: nomMembre,
        montant,
        devise: deviseDefaut,
        annee: Number(anneeSaisie) || datePaiement.getFullYear(),
        mode: modePaiement,
        type: String(detailsPaiement.paymentContextType || 'mensuelle'),
        encaissement_at: detailsPaiement.encaissementAt
          ? new Date(detailsPaiement.encaissementAt).toISOString()
          : datePaiement.toISOString(),
        paymentContext: String(detailsPaiement.paymentContext || 'Cotisation mensuelle'),
        paymentContextDetail: String(detailsPaiement.paymentContextDetail || '').trim(),
        chequeNumber: String(detailsPaiement.chequeNumber || '').trim(),
        bankName: String(detailsPaiement.bankName || '').trim(),
        chequeHolder: String(detailsPaiement.chequeHolder || '').trim(),
        chequeDate: String(detailsPaiement.chequeDate || '').trim(),
        bankAccountCode: String(detailsPaiement.bankAccountCode || 'compte_courant'),
      });
      const moisCourant = MOIS_LISTE[new Date().getMonth()];
      setMoisParMembre((prev) => {
        const actuels = prev[id] || [];
        return {
          ...prev,
          [id]: actuels.includes(moisCourant) ? actuels : [...actuels, moisCourant],
        };
      });
      tracerAudit('PAIEMENT', `${nomMembre} : cotisation validÃ©e (${modePaiement})`);
      showToast(`Paiement (${modePaiement}) valide pour ${nomMembre}`);
      await chargerDonnees();
      return true;
    } catch (error) {
      notifierErreurApi(error, 'Impossible dâ€™enregistrer la cotisation', showToast);
      return false;
    }
  };

  const remettreReglementEnBanque = async (paiement) => {
    if (!verifierAccesEcriture()) return;
    const reference = window.prompt(
      `RÃ©fÃ©rence de remise en banque pour ${paiement.membreNom || 'ce rÃ¨glement'}`,
      '',
    );
    if (reference === null) return;
    try {
      await axios.post(`${API}/api/cotisations/${paiement.id}/deposit`, { reference });
      await chargerDonnees();
      showToast('Remise en banque enregistrÃ©e. Le compte courant a Ã©tÃ© crÃ©ditÃ©.');
    } catch (error) {
      notifierErreurApi(error, 'Impossible dâ€™enregistrer la remise', showToast);
    }
  };

  const signalerChequeImpaye = async (paiement) => {
    if (!verifierAccesEcriture()) return;
    const reason = String(window.prompt('Motif obligatoire du chÃ¨que rejetÃ© / impayÃ©', '') || '').trim();
    if (reason.length < 3) {
      showToast('Le motif du chÃ¨que impayÃ© est obligatoire.');
      return;
    }
    try {
      await axios.post(`${API}/api/cotisations/${paiement.id}/reject`, { reason });
      await chargerDonnees();
      showToast('ChÃ¨que signalÃ© impayÃ© et retirÃ© des soldes.');
    } catch (error) {
      notifierErreurApi(error, 'Impossible de signaler le chÃ¨que impayÃ©', showToast);
    }
  };

  const ouvrirRecuEncaissement = (paiement) => {
    const fenetre = window.open('', '_blank');
    if (!fenetre) {
      showToast("Le navigateur a bloquÃ© l'ouverture du reÃ§u.");
      return;
    }
    fenetre.opener = null;
    const documentRecu = fenetre.document;
    const titre = documentRecu.createElement('h1');
    titre.textContent = 'ReÃ§u dâ€™encaissement Muziki';
    documentRecu.body.appendChild(titre);
    const lignes = [
      `RÃ©fÃ©rence : ${paiement.receiptReference || 'Non attribuÃ©e'}`,
      `Membre : ${paiement.membreNom || 'Membre'}`,
      `Montant : ${formaterMonnaie(paiement.montant, paiement.devise || deviseDefaut)}`,
      `Date et heure : ${formaterDateHeureFr(paiement.encaissementAt || paiement.date)}`,
      `Mode : ${paiement.mode || ''}`,
      `Contexte : ${paiement.paymentContext === 'Autre (prÃ©ciser)' ? paiement.paymentContextDetail : paiement.paymentContext}`,
      `AnnÃ©e de cotisation : ${paiement.annee || ''}`,
      `Statut : ${paiement.settlementStatus || 'available'}`,
    ];
    lignes.forEach((texte) => {
      const ligne = documentRecu.createElement('p');
      ligne.textContent = texte;
      documentRecu.body.appendChild(ligne);
    });
    const bouton = documentRecu.createElement('button');
    bouton.type = 'button';
    bouton.textContent = 'Imprimer le reÃ§u';
    bouton.addEventListener('click', () => fenetre.print());
    documentRecu.body.appendChild(bouton);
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
    const totalDetteMembre = (typeof getTotalPretsDuMembre === "function" ? getTotalPretsDuMembre : (() => 0))(actionMotif.nom);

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
      ? `${motifObj.label} â€” ${detailRetrait.trim()}${mentionDette}`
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
    sauvegarderArchivesDansStorage(archivesMisesAJour, apiSession);

    setMembres((prev) =>
      prev.filter(
        (m) =>
          String(m?.id) !== String(actionMotif.id) &&
          (m?.nom || '').trim().toLowerCase() !== (actionMotif.nom || '').trim().toLowerCase()
      )
    );

    tracerAudit('RETRAIT MEMBRE', `${actionMotif.nom} retirÃ© et archivÃ© 2 ans (${justificationTexte})`);
    showToast(`${actionMotif.nom} retirÃ© et archivÃ© 2 ans (${motifObj.label})`);
    setActionMotif(null);
    setMembreSelectionne(null);
    setDetailRetrait('');
    setAlerteDetteConfirmee(false);
    chargerDonnees();
  };

  const ajouterDepense = async (e) => {
    e.preventDefault();
    if (!verifierAccesEcriture()) return;
    const motifFinal = depMotif === 'Autre motif'
      ? String(depMotifDetail || '').trim()
      : depMotif;
    if (!motifFinal) {
      showToast('SÃ©lectionnez un motif ou prÃ©cisez Â« Autre motif Â».');
      return;
    }
    try {
      const mt = parseFloat(depMontant);
      await axios.post(`${API}/api/depenses`, {
        motif: motifFinal,
        montant: mt,
        devise: deviseDefaut,
        bankAccountCode: depCompteBancaire,
      });
      tracerAudit('DEPENSE', `-${Number(mt).toLocaleString()} ${deviseDefaut} pour "${motifFinal}"`);
      showToast('Depense enregistree');
      setDepMotif('');
      setDepMotifDetail('');
      setDepMontant('');
      setDepCompteBancaire('compte_courant');
      chargerDonnees();
    } catch (err) {
      notifierErreurApi(err, 'Erreur ajout depense', showToast);
    }
  };

  const ajouterPret = async (e) => {
    e.preventDefault();
    if (!verifierAccesEcriture()) return;
    const motifFinal = pretMotif === 'Autre motif'
      ? String(pretMotifDetail || '').trim()
      : pretMotif;
    if (!pretNom) {
      showToast('SÃ©lectionnez un membre.');
      return;
    }
    if (!motifFinal) {
      showToast('SÃ©lectionnez un motif ou prÃ©cisez Â« Autre motif Â».');
      return;
    }
    try {
      const mt = parseFloat(pretMontant);
      await axios.post(`${API}/api/prets`, {
        nom_membre: pretNom,
        montant: mt,
        motif: motifFinal,
        devise: deviseDefaut,
      });
      tracerAudit('PRET / DETTE', `${pretNom} : ${Number(mt).toLocaleString()} ${deviseDefaut} (${motifFinal})`);
      showToast('Pret / dette enregistre');
      setPretNom('');
      setPretMontant('');
      setPretMotif('');
      setPretMotifDetail('');
      chargerDonnees();
    } catch (err) {
      const pretLocal = {
        id: `local-${Date.now()}`,
        nom_membre: pretNom,
        montant: parseFloat(pretMontant),
        motif: pretMotif === 'Autre motif' ? String(pretMotifDetail || '').trim() : pretMotif,
        devise: deviseDefaut,
        date: new Date().toISOString().slice(0, 10),
      };
      setPrets((prev) => {
        const maj = [pretLocal, ...prev];
        ecrireCacheApi('prets', maj);
        return maj;
      });
      showToast('PrÃªt enregistrÃ© localement. Synchronisation API Ã   la reprise.');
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
      const response = await axios.post(`${API}/api/members`, {
        nom,
        matricule: matriculeMembre,
        telephone,
        email,
        adresse,
        nom_conjoint: nomConjoint,
        noms_enfants: nomsEnfants,
        nom_pere: nomPere,
        nom_mere: nomMere,
        devise: deviseInscription,
      });
      const nouveauMembre = response.data;
      setMembres((prev) => {
        const existe = prev.some((m) => String(m.id) === String(nouveauMembre.id));
        return existe ? prev : [...prev, nouveauMembre];
      });
      tracerAudit('MEMBRE', `Nouveau membre ajoutÃ© : ${nouveauMembre.nom}`);
      showToast('Membre ajoutÃ©');
      setNom('');
      setMatriculeMembre('');
      setTelephone('');
      setEmail('');
      setAdresse('');
      setNomConjoint('');
      setNomsEnfants('');
      setNomPere('');
      setNomMere('');
      setDeviseInscription(deviseDefaut || 'EUR');
      chargerDonnees();
    } catch (err) {
      notifierErreurApi(err, 'Erreur ajout membre', showToast);
    }
  };

  const telechargerObjetJson = (nomFichier, payload) => {
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const lien = document.createElement('a');
    lien.href = url;
    lien.setAttribute('download', nomFichier);
    document.body.appendChild(lien);
    lien.click();
    document.body.removeChild(lien);
    URL.revokeObjectURL(url);
  };

  const creerDonneesModule = (module) => {
    const moduleNormalise = String(module || '').toLowerCase();
    const metadonnees = {
      exporteLe: new Date().toISOString(),
      module,
      association: apiSession?.associationName || '',
    };

    if (moduleNormalise === 'president') {
      return {
        ...metadonnees,
        Archives: {
          'Tresorerie-Cotisations': { membres, cotisations: historiqueCotisations, depenses, prets, devise: deviseDefaut },
          'Ordres-du-jour-et-Proces-verbaux': { ordresDuJour, comptesRendus, dateReunion, vote: { motionVote, votesPour, votesContre, votesAbstention } },
          'Membres-et-Presences': { membres, membresRetires, absences, roles: roleAssignments },
          'Messagerie': { notifications: notificationsMembres },
          'Parametres-et-Documents': { association: apiSession?.associationName || '', logo: associationLogo, deviseDefaut, documents: docs },
        },
      };
    }

    if (moduleNormalise === 'tresorier') {
      return { ...metadonnees, cotisations: historiqueCotisations, membres, depenses, prets, devise: deviseDefaut };
    }

    if (moduleNormalise === 'secretaire') {
      return { ...metadonnees, membres, membresRetires, absences, ordresDuJour, comptesRendus, documents: docs, dateReunion };
    }

    const identifiantMembre = String(memberSession?.id || memberSession?.nom || '').trim();
    const nomMembre = String(memberSession?.nom || '').trim().toLowerCase();
    return {
      ...metadonnees,
      membre: memberSession,
      cotisations: historiqueCotisations.filter((item) => {
        const identifiantPaiement = String(item?.memberId || item?.membreId || item?.member || item?.membre || '').trim();
        return identifiantPaiement === identifiantMembre || identifiantPaiement.toLowerCase() === nomMembre;
      }),
      absences: absences.filter((item) => String(item?.nom || item?.membreNom || item?.memberName || '').trim().toLowerCase() === nomMembre),
      documentsPublies: docs,
    };
  };

  const exporterDonneesModule = (module) => {
    const payload = creerDonneesModule(module);
    const libelle = String(module || 'module').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    telechargerObjetJson(`muziki-${libelle}-${new Date().toISOString().slice(0, 10)}.json`, payload);
    tracerAudit('EXPORT MODULE', `DonnÃ©es ${module} exportÃ©es`);
    showToast(`Export ${module} tÃ©lÃ©chargÃ©`);
  };

  const archiverModule = (module) => {
    const record = {
      module,
      archivedAt: new Date().toISOString(),
      data: creerDonneesModule(module),
    };
    let archives = [];
    try { archives = JSON.parse(localStorage.getItem('muziki_archives_modules') || '[]'); } catch { archives = []; }
    archives = [record, ...(Array.isArray(archives) ? archives : [])].slice(0, 100);
    localStorage.setItem('muziki_archives_modules', JSON.stringify(archives));
    tracerAudit('ARCHIVAGE MODULE', `Archive locale crÃ©Ã©e pour ${module}`);
    showToast(`Archive ${module} enregistrÃ©e dans Archives`);
  };

  const archiverExporterPresident = () => {
    const structure = creerDonneesModule('President');
    let archives = [];
    try { archives = JSON.parse(localStorage.getItem('muziki_archives_application') || '[]'); } catch { archives = []; }
    archives = [{ archivedAt: new Date().toISOString(), structure }, ...(Array.isArray(archives) ? archives : [])].slice(0, 50);
    localStorage.setItem('muziki_archives_application', JSON.stringify(archives));
    telechargerObjetJson(`Archives-Muziki-${new Date().toISOString().slice(0, 10)}.json`, structure);
    tracerAudit('ARCHIVE GLOBALE', 'Application exportÃ©e et archivÃ©e par thÃ¨mes');
    showToast('Archive globale organisÃ©e tÃ©lÃ©chargÃ©e');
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
    const cotisations = historiqueCotisations
      .filter((item) =>
        String(item?.membreId ?? item?.memberId ?? item?.member_id ?? '') === String(membre?.id ?? '')
        && String(item?.settlementStatus || '').toLowerCase() !== 'rejected'
      )
      .reduce((total, item) => total + (Number(item?.montant ?? item?.amount) || 0), 0);
    const corrections = treasuryCorrections
      .filter((item) => String(item?.member_id ?? '') === String(membre?.id ?? ''))
      .reduce((total, item) => total + (Number(item?.adjustment_amount) || 0), 0);
    return cotisations + corrections;
  };

  const imprimerEtatFinancierPdf = (membre, index = 0) => {
    setEtatFinancierMembre({
      ...membre,
      _totalCotise: (typeof getTotalCotiseMembre === "function" ? getTotalCotiseMembre : (() => 0))(membre, index),
      _mois: getMoisMembre(membre, index),
    });
    setTimeout(() => {
      window.print();
    }, 150);
  };

  const envoyerEtatFinancierMail = (membre, index = 0) => {
    const pretsMembre = getPretsDuMembre(membre.nom);
    const totalDetteMembre = (typeof getTotalPretsDuMembre === "function" ? getTotalPretsDuMembre : (() => 0))(membre.nom);
    const totalCotise = (typeof getTotalCotiseMembre === "function" ? getTotalCotiseMembre : (() => 0))(membre, index);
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
    const entetes = ['Membre', 'Dette Ã   date', 'Statut', 'Cotisations mensuelles', `Total cotisÃ© (${deviseDefaut})`, 'Action / Observation'];
    const lignes = membres.map((m, idx) => {
      const mois = getMoisMembre(m, idx);
      const nom = (typeof getNomMembreSafe === "function" ? getNomMembreSafe : (() => 0))(m, idx, overridesMembres);
      const totCot = Number((typeof getTotalCotiseMembre === "function" ? getTotalCotiseMembre : (() => 0))(m, idx)) || 0;
      const totPret = (typeof getTotalPretsDuMembre === "function" ? getTotalPretsDuMembre : (() => 0))(nom);
      const dette = montantAttenduMensuel > 0
        ? Math.max(0, (montantAttenduMensuel * (new Date().getMonth() + 1)) - (mois.length > 0 ? totCot : 0))
        : 0;
      const statut = totPret > 0 || dette > 0 ? 'En retard' : 'Ã€â‚¬ jour';
      const cotiseMensuel = mois.length > 0 ? totCot / Math.max(1, mois.length) : 0;
      const csvCell = (value) => `"${String(value ?? '').replace(/"/g, '""')}"`;
      return [
        csvCell(`${nom}${m?.matricule ? ` [${m.matricule}]` : ''}`),
        csvCell(dette.toFixed(2).replace('.', ',')),
        csvCell(statut),
        csvCell(`${cotiseMensuel.toFixed(2).replace('.', ',')} / ${Number(montantAttenduMensuel || 0).toFixed(2).replace('.', ',')} ${deviseDefaut}`),
        csvCell(totCot.toFixed(2).replace('.', ',')),
        csvCell('Inspecter'),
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
    tracerAudit('EXPORT CSV', 'Export CSV de transparence financiÃ¨re tÃ©lÃ©chargÃ©');
    showToast('Export CSV telecharge');
  };

  const imprimerDocument = (doc) => {
    setDocApercuImpression(doc);
    setTimeout(() => {
      window.print();
    }, 150);
  };

  const membreEstAJour = (membre, index = 0) => {
    if (montantAttenduMensuel <= 0) return true;
    const total = (typeof getTotalCotiseMembre === "function" ? getTotalCotiseMembre : (() => 0))(membre, index);
    return total >= montantAttenduMensuel * (new Date().getMonth() + 1);
  };
  const membresAJour = membres.filter((membre, index) => membreEstAJour(membre, index));
  const membresNonAJour = membres.filter((m) => !membresAJour.includes(m));
  const absencesRepetees = calculerAbsencesRepetees(absences);
  const totalPretsEnCours = prets.reduce((acc, p) => acc + (Number(p.montant) || 0), 0);
  const totalDepensesEnCours = depenses.reduce((acc, d) => acc + (Number(d.montant) || 0), 0);
  const totalCotisationsGlobales = membres.reduce(
    (acc, m, idx) => acc + (typeof getTotalCotiseMembre === "function" ? getTotalCotiseMembre : (() => 0))(m, idx),
    0
  );
  const soldeCompte = dashboard ? (Number(dashboard.compteCourant ?? dashboard.tresorerie ?? dashboard.solde) || 0) : 0;
  const soldeEpargne = dashboard ? (Number(dashboard.soldeEpargne) || 0) : 0;
  const caisseEspeces = dashboard ? (Number(dashboard.caisseEspeces) || 0) : 0;
  const chequesEnPortefeuille = dashboard ? (Number(dashboard.chequesEnPortefeuille) || 0) : 0;
  const caisseActivite = dashboard ? (Number(dashboard.caisseActivite) || 0) : 0;
  const tauxRecouvrementPct =
    membres.length > 0 ? Math.round((membresAJour.length / membres.length) * 100) : 0;

  const fluxMensuelAttendu = membres.length * montantAttenduMensuel;
  const soldeBancaireConsolide = soldeCompte + soldeEpargne;
  const activiteFinanciereDisponible =
    (Boolean(dashboard?.soldesRepriseDefinis) && soldeBancaireConsolide !== 0)
    || (
      membres.length > 0
      && (
        historiqueCotisations.length > 0
        || totalCotisationsGlobales > 0
        || soldeBancaireConsolide !== 0
        || prets.length > 0
        || depenses.length > 0
      )
    );
  const projection30j = activiteFinanciereDisponible
    ? Math.max(0, Math.round(
        soldeBancaireConsolide +
          (Number(fluxMensuelAttendu) || 0) * ((Number(tauxRecouvrementPct) || 0) / 100) -
          (Number(totalPretsEnCours) || 0) * 0.25,
      ))
    : 0;
  const projectionSimulee30j = activiteFinanciereDisponible
    ? Math.max(0, Math.round(
        soldeBancaireConsolide +
          (Number(fluxMensuelAttendu) || 0) * ((Number(simRecouvrementPct) || 0) / 100) +
          (Number(simAjustementCaisse) || 0) -
          (Number(totalPretsEnCours) || 0) * 0.25,
      ))
    : 0;
  const scoreSanteFinanciere = activiteFinanciereDisponible
    ? Math.min(100, Math.max(0, Math.round(tauxRecouvrementPct * 0.75 + (soldeCompte >= totalPretsEnCours ? 25 : 5))))
    : 0;
  const indicateurSante = activiteFinanciereDisponible ? `${scoreSanteFinanciere}/100` : 'Aucune donnÃ©e';
  const indicateurProjection = activiteFinanciereDisponible ? formaterMonnaie(projection30j, deviseDefaut) : 'Aucune donnÃ©e';
  const indicateurRecouvrement = membres.length > 0 ? `${tauxRecouvrementPct}%` : 'Aucun membre';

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
      const tot = (typeof getTotalCotiseMembre === "function" ? getTotalCotiseMembre : (() => 0))(m, idx);
      return `Ã¢â‚¬Â¢ ${(typeof getNomMembreSafe === "function" ? getNomMembreSafe : (() => 0))(m, idx, typeof overridesMembres !== 'undefined' ? overridesMembres : null)} : ${tot.toLocaleString()} ${deviseDefaut} (${mois.length} mois : ${mois.length > 0 ? mois.join(', ') : 'aucun'})`;
    });

    return [
      `*RAPPORT FINANCIER - ${titreReunion.toUpperCase()}*`,
      `Date reunion : ${dateReunion || 'Non precisee'}`,
      '',
      `*SYNTHESE TRESORERIE*`,
      `- Solde du compte : ${activiteFinanciereDisponible ? `${soldeCompte.toLocaleString()} ${deviseDefaut}` : 'Aucune donnÃ©e'}`,
      `- Compte Ã©pargne : ${formaterMonnaie(soldeEpargne, deviseDefaut)}`,
      `- Projection 30j : ${indicateurProjection}${activiteFinanciereDisponible ? ` (Indice ${scoreSanteFinanciere}/100)` : ''}`,
      `- Taux de recouvrement : ${membres.length > 0 ? `${tauxRecouvrementPct}% (${membresAJour.length}/${membres.length})` : 'Aucun membre'}`,
      `- Total cotisations membres : ${activiteFinanciereDisponible ? `${totalCotisationsGlobales.toLocaleString()} ${deviseDefaut}` : 'Aucune donnÃ©e'}`,
      `- Prets / dettes en cours : ${prets.length > 0 ? `${prets.length} - ${totalPretsEnCours.toLocaleString()} ${deviseDefaut}` : 'Aucun engagement'}`,
      `- Depenses enregistrees : ${depenses.length > 0 ? `${depenses.length} - ${totalDepensesEnCours.toLocaleString()} ${deviseDefaut}` : 'Aucune dÃ©pense'}`,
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
      ? 'PrÃ©sident'
      : vue === 'tresorier'
      ? 'TrÃ©sorier'
      : vue === 'secretaire'
      ? 'SecrÃ©taire'
      : vue === 'membre'
      ? 'Membre'
      : '';
  const roleSession = String(apiSession?.role || '').toLowerCase();
  const libelleRoleSession = {
    president: 'PrÃ©sident',
    tresorier: 'TrÃ©sorier',
    treasurer: 'TrÃ©sorier',
    secretaire: 'SecrÃ©taire',
    secretary: 'SecrÃ©taire',
    membre: 'Membre',
    member: 'Membre',
    super_admin: 'Super administrateur',
    superadmin: 'Super administrateur',
  }[roleSession] || apiSession?.role || '';

  const colors = {
    president: { primary: '#F59E0B', bg: '#FFFBEB', text: '#B45309' },
    tresorier: { primary: '#10B981', bg: '#ECFDF5', text: '#047857' },
    secretaire: { primary: '#6366F1', bg: '#EEF2FF', text: '#4338CA' },
    membre: { primary: '#EC4899', bg: '#FDF2F8', text: '#BE185D' },
  };

  const containerStyle = {
    fontFamily: 'system-ui, -apple-system, sans-serif',
    backgroundColor: 'var(--muziki-app-bg, #f8fafc)',
    color: 'var(--muziki-text, #0f172a)',
    minHeight: '100vh',
    paddingBottom: '70px',
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
  };
  const headerStyle = {
    backgroundColor: 'var(--muziki-header-bg, var(--muziki-surface, #ffffff))',
    borderBottom: '1px solid var(--muziki-border, #e2e8f0)',
    padding: '10px 16px',
    position: 'sticky',
    top: 0,
    zIndex: 10,
    width: '100%',
    maxWidth: '100%',
    boxSizing: 'border-box',
  };
  const mainStyle = {
    padding: '16px',
    maxWidth: '920px',
    width: '100%',
    boxSizing: 'border-box',
  };
  const cardStyle = {
    backgroundColor: 'var(--muziki-surface, #ffffff)',
    color: 'var(--muziki-text, #0f172a)',
    borderRadius: '16px',
    border: '1px solid var(--muziki-border, #e2e8f0)',
    padding: '16px',
    marginBottom: '14px',
    boxShadow: '0 2px 4px rgba(0,0,0,0.02)',
  };
  const inputStyle = {
    width: '100%',
    padding: '10px 12px',
    borderRadius: '8px',
    border: '1px solid var(--muziki-border, #cbd5e1)',
    marginBottom: '10px',
    boxSizing: 'border-box',
    fontSize: '14px',
    outline: 'none',
    backgroundColor: 'var(--muziki-surface, #ffffff)',
    color: 'var(--muziki-text, #0f172a)',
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
    cursor: 'default',
    marginBottom: '8px',
  });

  const finEssaiMs = new Date(statutAbonnement?.trialEndsAt || '').getTime();
  const joursRestantsEssai = Number.isFinite(finEssaiMs) && finEssaiMs > Date.now()
    ? Math.max(1, Math.ceil((finEssaiMs - Date.now()) / (24 * 60 * 60 * 1000)))
    : 0;
  const essaiGratuitActif = Boolean(
    apiSession?.accessToken &&
    String(apiSession.role || '').toLowerCase() !== 'super_admin' &&
    String(apiSession.role || '').toLowerCase() !== 'superadmin' &&
    statutAbonnement?.status === 'trialing' &&
    String(statutAbonnement.associationId || '') === String(apiSession.associationId || '') &&
    joursRestantsEssai > 0
  );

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
  const afficherVitrine = !apiSession && !memberSession;

  const texteNonAJour = membres.length === 0
    ? 'Aucun membre inscrit pour le moment'
    : membresNonAJour.length > 0
      ? `Membres non Ã   jour (${membresNonAJour.length}) : ${membresNonAJour
        .map((m, idx) => resoudreNomMembreTransparent(m, idx, overridesMembres))
        .join(', ')}`
      : 'Tous les membres sont Ã   jour';

  const texteAbsencesDeux =
    absencesRepetees.length > 0
      ? `Absences repetees de suite (2+) : ${absencesRepetees.map((a) => `${a.nom} (${a.total} absences)`).join(', ')}`
      : 'Aucune absence repetee de suite (2+)';

  const bandeauMessage = `${texteNonAJour}   ///   ${texteAbsencesDeux}   ///   `;
  const apercuMessagesNonLus = unreadMessages
    .slice(0, 3)
    .map((message) => {
      const canal = message.channel === 'inter_members' ? 'Inter-membres' : 'Inter-modules';
      const expediteur = String(message.author_name || message.author_role || 'Utilisateur').trim();
      const texte = String(message.body || '').replace(/\s+/g, ' ').trim();
      return `${canal} Â· ${expediteur}${texte ? ` : ${texte}` : ''}`;
    })
    .filter(Boolean)
    .join(' /// ');

  const pretsMembreRetrait = actionMotif ? getPretsDuMembre(actionMotif.nom) : [];
  const totalDetteMembreRetrait = actionMotif ? (typeof getTotalPretsDuMembre === "function" ? getTotalPretsDuMembre : (() => 0))(actionMotif.nom) : 0;

  return (
    <div
      style={containerStyle}
      data-theme={normalizeMuzikiTheme(themeSelectionne)}
      data-muziki-theme={normalizeMuzikiTheme(themeSelectionne)}
    >
      <style>{`
        body:has([data-muziki-theme]) { background: var(--muziki-app-bg); color: var(--muziki-text); }
        [data-muziki-theme] input,
        [data-muziki-theme] select,
        [data-muziki-theme] textarea {
          background: var(--muziki-surface);
          color: var(--muziki-text);
          border-color: var(--muziki-border);
        }
        [data-muziki-theme="sombre-nuit"] input,
        [data-muziki-theme="sombre-nuit"] select,
        [data-muziki-theme="sombre-nuit"] textarea {
          background: var(--muziki-surface-alt) !important;
          color: #f8fafc !important;
          border-color: var(--muziki-border) !important;
        }
        [data-muziki-theme] section,
        [data-muziki-theme] article {
          color: var(--muziki-text);
        }
        @keyframes muzikiDefile {
          0% { transform: translate3d(0, 0, 0); }
          100% { transform: translate3d(-50%, 0, 0); }
        }
        .muziki-ticker-track {
          display: flex;
          width: max-content;
          min-width: 100%;
          align-items: center;
          white-space: nowrap;
          animation: muzikiDefile 24s linear infinite;
          will-change: transform;
        }
        .muziki-ticker-track > span {
          flex: 0 0 auto;
          box-sizing: border-box;
        }
        .muziki-ticker-wrap {
          position: relative;
          box-sizing: border-box;
          width: 100%;
          max-width: 100%;
          min-height: 42px;
          display: flex;
          align-items: center;
          overflow: hidden;
          contain: layout paint;
          padding-inline: 0;
          color: var(--muziki-ticker-text, #f8fafc) !important;
          background: var(--muziki-ticker-bg, #0f172a) !important;
        }
        .muziki-ticker-wrap:hover .muziki-ticker-track,
        .muziki-ticker-wrap:focus-within .muziki-ticker-track {
          animation-play-state: paused;
        }
        @media (prefers-reduced-motion: reduce) {
          .muziki-ticker-track { animation: none; }
          .muziki-ticker-track > span[aria-hidden="true"] { display: none; }
          .muziki-ticker-track > span { white-space: normal; }
        }
        @media (max-width: 520px) {
          .muziki-footer { grid-template-columns: auto minmax(0, 1fr) auto !important; padding-inline: 10px !important; gap: 6px !important; }
          .muziki-footer-legal { min-width: 0; padding: 4px 6px !important; font-size: 9px !important; }
          .muziki-footer-support { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; padding: 4px 8px !important; font-size: 10px !important; }
          .muziki-footer-admin { padding: 4px 2px !important; font-size: 8px !important; }
        }
        @media print {
          body * { visibility: hidden !important; }
          .muziki-member-dashboard, .muziki-member-dashboard * { visibility: visible !important; }
          .muziki-member-dashboard {
            position: absolute;
            left: 0;
            top: 0;
            width: 100%;
            max-width: none;
            background: #ffffff;
          }
          .muziki-no-print { display: none !important; }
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

      <MentionsConfidentialiteModal
        isOpen={mentionsLegalesOuvertes}
        onClose={() => setMentionsLegalesOuvertes(false)}
      />

      {afficherVitrine && (
        <section
          data-testid="muziki-vitrine"
          aria-label="Page d'accueil Muziki"
          style={{
            width: '100%',
            minHeight: '100vh',
            background: 'linear-gradient(180deg, #f8fafc 0%, #eff6ff 58%, #ecfdf5 100%)',
            boxSizing: 'border-box',
            paddingBottom: '48px',
          }}
        >
          <div
            style={{
              width: '100%',
              background: '#0f172a',
              color: '#e2e8f0',
              textAlign: 'center',
              padding: '7px 12px',
              fontSize: '11px',
              fontWeight: '700',
              letterSpacing: '0.04em',
              boxSizing: 'border-box',
            }}
          >
            Cotisations Â· TrÃ©sorerie Â· RÃ©unions Â· Messagerie associative
          </div>

          <header
            style={{
              width: '100%',
              maxWidth: '1040px',
              margin: '0 auto',
              minHeight: '76px',
              padding: '12px 16px',
              boxSizing: 'border-box',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: '12px',
              borderBottom: '1px solid #e2e8f0',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', minWidth: 0 }}>
              <img
                src="/logo-m.svg"
                alt="Logo Muziki"
                style={{ width: '46px', height: '46px', objectFit: 'cover', borderRadius: '11px', marginRight: '10px' }}
              />
              <div style={{ minWidth: 0 }}>
                <div style={{ fontSize: '20px', lineHeight: 1.05, fontWeight: '900', color: '#0f172a' }}>Muziki</div>
                <div style={{ marginTop: '4px', fontSize: '11px', color: '#64748b' }}>Pilotage associatif transparent</div>
              </div>
            </div>
            <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', justifyContent: 'flex-end' }}>
              <button
                type="button"
                aria-label="Ouvrir Muziki"
                onClick={() => ouvrirAccesCentral(null, 'connexion')}
                style={{
                  border: '1px solid #0f766e',
                  background: '#ffffff',
                  color: '#0f766e',
                  borderRadius: '10px',
                  padding: '9px 12px',
                  fontSize: '12px',
                  fontWeight: '800',
                  cursor: 'pointer',
                }}
              >
                Connexion
              </button>
              <button
                type="button"
                aria-label="Tester l'application Muziki"
                onClick={() => ouvrirAccesCentral(null, 'inscription')}
                style={{
                  border: '1px solid #0f766e',
                  background: '#0f766e',
                  color: '#ffffff',
                  borderRadius: '10px',
                  padding: '9px 12px',
                  fontSize: '12px',
                  fontWeight: '800',
                  cursor: 'pointer',
                  boxShadow: '0 8px 18px rgba(15,118,110,0.18)',
                }}
              >
                Essayer / CrÃ©er un compte
              </button>
            </div>
          </header>

          <main
            style={{
              width: '100%',
              maxWidth: '1040px',
              margin: '0 auto',
              boxSizing: 'border-box',
              padding: '36px 16px 0',
            }}
          >
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))',
                gap: '24px',
                alignItems: 'center',
              }}
            >
              <div>
                <span
                  style={{
                    display: 'inline-flex',
                    border: '1px solid #bae6fd',
                    borderRadius: '999px',
                    background: '#eff6ff',
                    color: '#1d4ed8',
                    padding: '6px 10px',
                    fontSize: '11px',
                    fontWeight: '800',
                  }}
                >
                  Une application, quatre rÃ´les
                </span>
                <h1 style={{ margin: '14px 0 10px', maxWidth: '620px', fontSize: 'clamp(32px, 5vw, 54px)', lineHeight: 1.02, letterSpacing: '-0.035em', color: '#0f172a' }}>
                  GÃ©rer votre association avec clartÃ©.
                </h1>
                <p style={{ margin: '0 0 18px', maxWidth: '620px', fontSize: '16px', lineHeight: 1.65, color: '#475569' }}>
                  Muziki centralise les cotisations, la trÃ©sorerie, les rÃ©unions, les documents et les Ã©changes des membres dans un espace partagÃ© et transparent.
                </p>
                <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                  <button
                    type="button"
                    onClick={() => ouvrirAccesCentral(null, 'connexion')}
                    style={{
                      border: '1px solid #0f766e',
                      borderRadius: '10px',
                      background: '#0f766e',
                      color: '#ffffff',
                      padding: '12px 16px',
                      fontSize: '13px',
                      fontWeight: '800',
                      cursor: 'pointer',
                    }}
                  >
                    Connexion
                  </button>
                  <button
                    type="button"
                    onClick={() => ouvrirAccesCentral(null, 'inscription')}
                    style={{
                      border: '1px solid #94a3b8',
                      borderRadius: '10px',
                      background: '#ffffff',
                      color: '#334155',
                      padding: '12px 16px',
                      fontSize: '13px',
                      fontWeight: '800',
                      cursor: 'pointer',
                    }}
                  >
                    Essayer / CrÃ©er un compte
                  </button>
                </div>
              </div>

              <div
                aria-label="AperÃ§u des quatre rÃ´les Muziki"
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(2, minmax(0, 1fr))',
                  gap: '10px',
                }}
              >
                {[
                  { role: 'TrÃ©sorier', text: 'Cotisations, dÃ©penses, prÃªts et rapports', color: '#047857', background: '#ecfdf5' },
                  { role: 'PrÃ©sident', text: 'Pilotage, dÃ©cisions et vision globale', color: '#b45309', background: '#fffbeb' },
                  { role: 'SecrÃ©taire', text: 'Membres, rÃ©unions, documents et PV', color: '#4338ca', background: '#eef2ff' },
                  { role: 'Membre', text: 'Cotisations, prÃ©sences et activitÃ©s', color: '#be185d', background: '#fdf2f8' },
                ].map((item) => (
                  <article
                    key={item.role}
                    style={{
                      minHeight: '138px',
                      border: `1px solid ${item.color}55`,
                      borderTop: `5px solid ${item.color}`,
                      borderRadius: '14px',
                      background: item.background,
                      color: '#0f172a',
                      padding: '16px',
                      textAlign: 'left',
                      boxShadow: '0 10px 24px rgba(15,23,42,0.06)',
                    }}
                  >
                    <strong style={{ display: 'block', fontSize: '16px', color: item.color }}>{item.role}</strong>
                    <span style={{ display: 'block', marginTop: '8px', fontSize: '12px', lineHeight: 1.45, color: '#475569' }}>{item.text}</span>
                  </article>
                ))}
              </div>
            </div>

            <section
              aria-labelledby="muziki-before-after"
              style={{
                marginTop: '38px',
                border: '1px solid #cbd5e1',
                borderRadius: '18px',
                background: 'rgba(255,255,255,0.88)',
                padding: '22px',
                boxShadow: '0 18px 45px rgba(15,23,42,0.07)',
              }}
            >
              <h2 id="muziki-before-after" style={{ margin: '0 0 14px', fontSize: '20px', color: '#0f172a' }}>Avant / AprÃ¨s Muziki</h2>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '12px' }}>
                <div style={{ borderRadius: '12px', border: '1px solid #fecaca', background: '#fef2f2', padding: '14px' }}>
                  <strong style={{ color: '#991b1b', fontSize: '13px' }}>Avant</strong>
                  <p style={{ margin: '8px 0 0', color: '#7f1d1d', fontSize: '12px', lineHeight: 1.55 }}>
                    Suivis dispersÃ©s, fichiers difficiles Ã   comparer et informations comptables peu accessibles.
                  </p>
                </div>
                <div style={{ borderRadius: '12px', border: '1px solid #a7f3d0', background: '#ecfdf5', padding: '14px' }}>
                  <strong style={{ color: '#047857', fontSize: '13px' }}>AprÃ¨s</strong>
                  <p style={{ margin: '8px 0 0', color: '#065f46', fontSize: '12px', lineHeight: 1.55 }}>
                    Un espace unique pour piloter les rÃ´les, suivre la caisse et partager les dÃ©cisions.
                  </p>
                </div>
              </div>
            </section>
          </main>
          <footer
            style={{
              width: "100%",
              minHeight: "48px",
              boxSizing: "border-box",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              borderTop: "1px solid var(--muziki-border)",
              background: "var(--muziki-surface)",
              marginTop: "36px",
              padding: "8px 16px",
            }}
          >
            <button
              type="button"
              onClick={() => setMentionsLegalesOuvertes(true)}
              style={{
                border: "none",
                background: "transparent",
                color: "var(--muziki-muted)",
                padding: "4px 8px",
                fontSize: "11px",
                textDecoration: "underline",
                textUnderlineOffset: "3px",
                cursor: "pointer",
                fontWeight: "700",
              }}
            >
              Mentions lÃ©gales
            </button>
          </footer>
        </section>
      )}

      {!afficherVitrine && (
      <header style={headerStyle}>
        <div
          style={{
            width: '100%',
            maxWidth: '920px',
            minWidth: 0,
            margin: '0 auto 8px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '10px',
            boxSizing: 'border-box',
          }}
        >
          <div
            onClick={allerAccueil}
            style={{ display: 'flex', alignItems: 'center', cursor: 'pointer' }}
          >
            <img
              src={associationLogo || '/logo-m.svg'}
              alt={associationLogo ? 'Logo association' : 'Logo Muziki'}
              style={{ width: '32px', height: '32px', objectFit: 'cover', borderRadius: '7px', marginRight: '7px' }}
            />
            <span style={{ fontSize: '16px', fontWeight: '800', color: '#1e293b' }}>
              Muziki{libelleVueHeader ? ` - ${libelleVueHeader}` : ''}
            </span>
            {EST_PREPROD && (
              <span style={{
                marginLeft: '8px',
                border: '1px solid #d97706',
                borderRadius: '999px',
                background: '#fffbeb',
                color: '#92400e',
                padding: '2px 7px',
                fontSize: '9px',
                fontWeight: '900',
                letterSpacing: '0.08em',
              }}>
                PREPROD
              </span>
            )}
          </div>
          {apiSession && (
            <div
              style={{
                minWidth: 0,
                flex: 1,
                display: 'flex',
                justifyContent: 'center',
                gap: '6px',
                flexWrap: 'wrap',
                textAlign: 'center',
              }}
            >
              {apiSession.associationName && (
                <span style={{ maxWidth: '260px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', fontSize: '11px', color: '#334155', fontWeight: '800' }}>
                  {apiSession.associationName}
                </span>
              )}
              {libelleRoleSession && (
                <span style={{ border: '1px solid #a7f3d0', borderRadius: '999px', background: '#ecfdf5', color: '#047857', padding: '3px 8px', fontSize: '10px', fontWeight: '900' }}>
                  {libelleRoleSession}
                </span>
              )}
            </div>
          )}
          <select
            value={themeSelectionne}
            onChange={(e) => setThemeSelectionne(normalizeMuzikiTheme(e.target.value))}
            aria-label="SÃ©lecteur de thÃ¨me"
            title="ThÃ¨me"
            style={{
              border: '1px solid var(--muziki-border, #cbd5e1)',
              borderRadius: '8px',
              backgroundColor: 'var(--muziki-surface, #ffffff)',
              color: 'var(--muziki-text, #334155)',
              padding: '5px 8px',
              fontSize: '12px',
              fontWeight: '700',
            }}
          >
            {MUZIKI_APP_THEMES.map((theme) => (
              <option key={theme.id} value={theme.id}>{theme.label}</option>
            ))}
          </select>
        </div>

        <div
          style={{
            width: '100%',
            maxWidth: '920px',
            minWidth: 0,
            margin: '0 auto',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: '8px',
            flexWrap: 'wrap',
            boxSizing: 'border-box',
          }}
        >
            <button
              onClick={allerArriere}
              disabled={!peutAllerArriere}
              title="ArriÃ¨re"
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
              â† ArriÃ¨re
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
              Avant â†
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
            {!apiSession && (
              <>
                <button
                  type="button"
                  onClick={() => ouvrirAccesCentral(null, 'connexion')}
                  aria-label="Ouvrir Muziki"
                  style={{
                    background: '#0f766e',
                    border: '1px solid #0f766e',
                    borderRadius: '8px',
                    fontSize: '12px',
                    cursor: 'pointer',
                    color: '#ffffff',
                    padding: '5px 9px',
                    fontWeight: '700',
                  }}
                >
                  Connexion
                </button>
                <button
                  type="button"
                  onClick={() => ouvrirAccesCentral(null, 'inscription')}
                  aria-label="Tester l'application Muziki"
                  style={{
                    background: '#ffffff',
                    border: '1px solid #0f766e',
                    borderRadius: '8px',
                    fontSize: '12px',
                    cursor: 'pointer',
                    color: '#0f766e',
                    padding: '5px 9px',
                    fontWeight: '700',
                  }}
                >
                  Essayer
                </button>
              </>
            )}
            {essaiGratuitActif && (
              <button
                type="button"
                onClick={() => {
                  setDemoAgrandie(false);
                  setDemoOuvert(true);
                }}
                aria-label={`Ouvrir la dÃ©mo : ${joursRestantsEssai} jour${joursRestantsEssai > 1 ? 's' : ''} restants`}
                style={{
                  background: '#fffbeb',
                  border: '1px solid #f59e0b',
                  borderRadius: '8px',
                  fontSize: '12px',
                  cursor: 'pointer',
                  color: '#92400e',
                  padding: '5px 9px',
                  fontWeight: '800',
                }}
              >
                DÃ©mo Â· {joursRestantsEssai} jour{joursRestantsEssai > 1 ? 's' : ''} restant{joursRestantsEssai > 1 ? 's' : ''}
              </button>
            )}
            {String(apiSession?.role || '').toLowerCase() === 'super_admin' && (
              <>
                <select
                  value={String(apiSession.loginId || loginId || 'langevincom@gmail.com').toLowerCase()}
                  onChange={(e) => {
                    setLoginId(e.target.value);
                    setLoginPassword('');
                    setModeAcces('connexion');
                    setLoginFeedback(`Authentification requise pour basculer vers ${e.target.value}.`);
                    setDestinationConnexion(null);
                    setModalAcces('basculer');
                  }}
                  aria-label="Basculer de compte"
                  title="Bascule rapide de compte"
                  style={{
                    maxWidth: '180px',
                    border: '1px solid #7c3aed',
                    borderRadius: '8px',
                    background: '#f5f3ff',
                    color: '#5b21b6',
                    padding: '5px 7px',
                    fontSize: '11px',
                    fontWeight: '700',
                  }}
                >
                  <option value="langevincom@gmail.com">langevincom@gmail.com</option>
                  <option value="lakembe4@yahoo.fr">lakembe4@yahoo.fr</option>
                </select>
                <button
                  type="button"
                  onClick={() => setSuperAdminOuvert(true)}
                  style={{
                    background: '#7c3aed',
                    border: '1px solid #7c3aed',
                    borderRadius: '8px',
                    fontSize: '12px',
                    cursor: 'pointer',
                    color: '#fff',
                    padding: '5px 9px',
                    fontWeight: '700',
                  }}
                >
                  Console de supervision
                </button>
              </>
            )}
            {apiSession && (
              <button
                type="button"
                onClick={() => {
                  setApiSession(null);
                  setMemberSession(null);
                  setSuperAdminOuvert(false);
                  setMembres([]);
                  setMembresLocaux([]);
                  setDashboard({ solde: 0, membres: [], pretsEnCours: 0, tauxRecouvrement: 0 });
                  setDocs([]);
                  setDepenses([]);
                  setPrets([]);
                  setAbsences([]);
                  setHistoriqueCotisations([]);
                  setTreasuryCorrections([]);
                  setNotificationsMembres([]);
                  setHistorique([{ vue: 'hub', sousPage: 'dashboard' }]);
                  setIndexHist(0);
                  void apiLogout();
                  allerAccueil();
                  showToast('Session dÃ©connectÃ©e');
                }}
                style={{
                  background: '#fef2f2',
                  border: '1px solid #fecaca',
                  borderRadius: '8px',
                  fontSize: '12px',
                  cursor: 'pointer',
                  color: '#b91c1c',
                  padding: '5px 9px',
                  fontWeight: '700',
                }}
              >
                DÃ©connexion
              </button>
            )}
        </div>
      </header>
      )}

      {!afficherVitrine && (
      <main style={mainStyle}>
        {vue === 'hub' && (
          <>
            <p style={{ fontSize: '14px', color: '#64748b', marginBottom: '12px' }}>
              Bienvenue sur <strong>Muziki</strong>
              {apiSession?.associationName ? <> Â· Association : <strong>{apiSession.associationName}</strong></> : ''}
              {apiSession?.role ? <> Â· RÃ´le : <strong>{libelleRoleSession}</strong></> : ''}
            </p>
            <p style={{ margin: '-4px 0 12px', maxWidth: '980px', color: '#475569', fontSize: '13px', lineHeight: 1.55 }}>
              Muziki est une plateforme web qui aide les associations Ã   gÃ©rer en toute transparence leurs cotisations, leur trÃ©sorerie, leurs rÃ©unions et leurs Ã©changes entre membres et bureaux selon les rÃ´les.
            </p>
            {String(apiSession?.role || '').toLowerCase() === 'super_admin' && (
              <label style={{ ...cardStyle, display: 'flex', alignItems: 'center', gap: '8px', padding: '8px 10px', marginBottom: '12px', fontSize: '12px', fontWeight: '700' }}>
                Association pilotÃ©e
                <select
                  value={apiSession.associationName || ''}
                  onChange={(e) => {
                    const next = { ...apiSession, associationName: e.target.value };
                    setApiSession(next);
                    appliquerSessionApi(next);
                    showToast(`Association sÃ©lectionnÃ©e : ${e.target.value}`);
                  }}
                  style={{ ...inputStyle, width: 'auto', minWidth: '210px', marginBottom: 0 }}
                >
                  <option value="">Aucune association active</option>
                  {apiSession.associationName && (
                    <option value={apiSession.associationName}>{apiSession.associationName}</option>
                  )}
                </select>
              </label>
            )}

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
                  TRÃ‰SORERIE PRÃ‰DICTIVE
                </span>
                <span style={{ fontSize: '11px', fontWeight: '800', color: '#34d399' }}>
                  SANTÃ‰ {indicateurSante}
                </span>
              </div>
              <p style={{ margin: '0 0 8px 0', fontSize: '12px', color: '#e2e8f0' }}>
                Projection 30j : <strong>{indicateurProjection}</strong> Ã¢â‚¬Â¢ API :{' '}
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
                  + GÃ©rer les membres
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

          </>
        )}

        {vue === 'membre' && (
          <div className="muziki-member-dashboard">
            {memberMustChangePassword ? (
              <div style={{ ...cardStyle, borderTop: '6px solid #dc2626' }}>
                <h2 style={{ margin: '0 0 8px 0', color: '#991b1b' }}>Changer votre mot de passe</h2>
                <p style={{ margin: '0 0 12px 0', fontSize: '12px', color: '#64748b' }}>
                  Cette modification est obligatoire aprÃ¨s la premiÃ¨re connexion.
                </p>
                <input
                  placeholder="Nouveau mot de passe"
                  type="password"
                  value={memberNewPassword}
                  onChange={(e) => setMemberNewPassword(e.target.value)}
                  style={inputStyle}
                />
                <button
                  type="button"
                  onClick={() => {
                    if (memberNewPassword.trim().length < 6) {
                      showToast('Minimum 6 caractÃ¨res');
                      return;
                    }
                    const key = String(memberSession.id || memberSession.nom).trim().toLowerCase();
                    const next = { ...memberCredentials, [key]: { password: memberNewPassword.trim(), changed: true } };
                    setMemberCredentials(next);
                    try { localStorage.setItem('muziki_member_credentials', JSON.stringify(next)); } catch {}
                    setMemberNewPassword('');
                    setMemberMustChangePassword(false);
                    showToast('Mot de passe membre modifiÃ©');
                  }}
                  style={btnPrimary('#dc2626')}
                >
                  Valider le nouveau mot de passe
                </button>
              </div>
            ) : (
              (() => {
                const sessionMembreActive = memberSession || {
                  id: apiSession?.userId || apiSession?.loginId || 'super-admin',
                  nom: apiSession?.loginId || 'Super administrateur',
                  email: apiSession?.loginId || '',
                  statut: 'paye',
                };
                const idx = membres.findIndex((m) =>
                  String(m.id || m.nom) === String(sessionMembreActive.id || sessionMembreActive.nom)
                  || (
                    apiSession?.loginId
                    && String(m.email || '').toLowerCase() === String(apiSession.loginId).toLowerCase()
                  )
                );
                const membreConnecte = membres[idx] || sessionMembreActive;
                const messagingMemberId = String(membreConnecte?.id || apiSession?.userId || '');
                const isLate = !membreEstAJour(membreConnecte, idx >= 0 ? idx : 0);
                const months = getMoisMembre(membreConnecte, idx >= 0 ? idx : 0);
                const memberAbsences = (absences || []).filter((a) => {
                  const name = a?.nom || a?.membreNom || a?.memberName || '';
                  return String(name).trim().toLowerCase() === String(sessionMembreActive.nom).trim().toLowerCase();
                });
                const hasTwoAbsences = memberAbsences.length >= 2;
                let reunion = null;
                try { reunion = JSON.parse(localStorage.getItem('muziki_prochaine_reunion') || 'null'); } catch {}
                const reunionText = reunion?.dateReunion
                  ? `Prochaine rÃ©union : ${reunion.dateReunion}${reunion.heureReunion ? ` Ã   ${reunion.heureReunion}` : ''}${reunion.lieuAutre ? ` - ${reunion.lieuAutre}` : ''}`
                  : `Prochaine activitÃ© : ${dateReunion || 'Ã   confirmer'}`;
                return (
                  <>
                    <RoleModuleOverview
                      role="Membre"
                      accent={colors.membre.primary}
                      title={`Espace de ${sessionMembreActive.nom}`}
                      ticker={`${isLate ? 'Cotisations non Ã   jour' : 'Cotisations Ã   jour'} /// ${reunionText}`}
                      tickerItems={[
                        { key: 'member-status', label: isLate ? 'Statut : cotisations non Ã   jour' : 'Statut : cotisations Ã   jour', alert: isLate, onClick: () => naviguer('membre', 'dashboard_membre') },
                        { key: 'member-contributions', label: `Total cotisÃ© : ${formaterMonnaie((typeof getTotalCotiseMembre === "function" ? getTotalCotiseMembre : (() => 0))(membreConnecte, idx >= 0 ? idx : 0), deviseDefaut)}`, onClick: () => naviguer('membre', 'dashboard_membre') },
                        { key: 'member-debt', label: `Dette Ã   date : ${formaterMonnaie(Math.max(0, (Number(montantAttenduMensuel) || 0) * (new Date().getMonth() + 1) - (Number((typeof getTotalCotiseMembre === "function" ? getTotalCotiseMembre : (() => 0))(membreConnecte, idx >= 0 ? idx : 0)) || 0)), deviseDefaut)}` },
                        { key: 'member-loans', label: `PrÃªts en cours : ${formaterMonnaie((typeof getTotalPretsDuMembre === "function" ? getTotalPretsDuMembre : (() => 0))((typeof getNomMembreSafe === "function" ? getNomMembreSafe : (() => 0))(membreConnecte, idx >= 0 ? idx : 0, overridesMembres)), deviseDefaut)}` },
                        { key: 'member-activity', label: reunionText },
                        { key: 'member-alerts', label: `${unreadMessages.length} message(s) non lu(s)`, alert: unreadMessages.length > 0, onClick: ouvrirMessagerieAssociation },
                      ]}
                      onTickerClick={ouvrirMessagerieAssociation}
                      metrics={[
                        { label: 'Ma dette Ã   date', value: formaterMonnaieCompacte(Math.max(0, (Number(montantAttenduMensuel) || 0) * (new Date().getMonth() + 1) - (Number((typeof getTotalCotiseMembre === "function" ? getTotalCotiseMembre : (() => 0))(membreConnecte, idx >= 0 ? idx : 0)) || 0)), deviseDefaut), exact: formaterMonnaie(Math.max(0, (Number(montantAttenduMensuel) || 0) * (new Date().getMonth() + 1) - (Number((typeof getTotalCotiseMembre === "function" ? getTotalCotiseMembre : (() => 0))(membreConnecte, idx >= 0 ? idx : 0)) || 0)), deviseDefaut), color: '#dc2626', background: '#fef2f2' },
                        { label: 'Mon statut', value: isLate ? 'Non Ã   jour' : 'Ã€â‚¬ jour', color: isLate ? '#dc2626' : '#059669', background: isLate ? '#fef2f2' : '#ecfdf5' },
                        { label: 'Cotisations mensuelles', value: formaterMonnaieCompacte(montantAttenduMensuel, deviseDefaut), exact: formaterMonnaie(montantAttenduMensuel, deviseDefaut), color: '#2563eb', background: '#eff6ff' },
                        { label: 'Total cotisÃ©', value: formaterMonnaieCompacte((typeof getTotalCotiseMembre === "function" ? getTotalCotiseMembre : (() => 0))(membreConnecte, idx >= 0 ? idx : 0), deviseDefaut), exact: formaterMonnaie((typeof getTotalCotiseMembre === "function" ? getTotalCotiseMembre : (() => 0))(membreConnecte, idx >= 0 ? idx : 0), deviseDefaut), color: '#0f766e', background: '#f0fdfa' },
                        { label: 'Prochaine Ã©chÃ©ance', value: new Date(new Date().getFullYear(), new Date().getMonth() + 1, 1).toLocaleDateString('fr-FR'), exact: 'Premier jour du mois prochain', color: '#7c3aed', background: '#f5f3ff' },
                        { label: 'PrÃªts en cours', value: formaterMonnaieCompacte((typeof getTotalPretsDuMembre === "function" ? getTotalPretsDuMembre : (() => 0))((typeof getNomMembreSafe === "function" ? getNomMembreSafe : (() => 0))(membreConnecte, idx >= 0 ? idx : 0, overridesMembres)), deviseDefaut), exact: formaterMonnaie((typeof getTotalPretsDuMembre === "function" ? getTotalPretsDuMembre : (() => 0))((typeof getNomMembreSafe === "function" ? getNomMembreSafe : (() => 0))(membreConnecte, idx >= 0 ? idx : 0, overridesMembres)), deviseDefaut), color: '#d97706', background: '#fffbeb' },
                      ]}
                      menus={[
                        { key: 'cotisations', title: 'Mes cotisations', description: months.length > 0 ? `Mois enregistrÃ©s : ${months.join(', ')}.` : 'Aucune cotisation enregistrÃ©e.' },
                        { key: 'presences', title: 'Mes prÃ©sences', description: memberAbsences.length > 0 ? `${memberAbsences.length} absence(s) enregistrÃ©e(s).` : 'Aucune absence enregistrÃ©e.' },
                        { key: 'reunions', title: 'RÃ©unions et procÃ¨s-verbaux', description: `${reunionText}. ${comptesRendus[0] ? comptesRendus[0].titre : 'Aucun procÃ¨s-verbal publiÃ©.'}` },
                        { key: 'profil', title: 'Mon profil et mes demandes', description: `Membre : ${sessionMembreActive.nom}. Statut : ${isLate ? 'non Ã   jour' : 'Ã   jour'}.`, actionLabel: 'Contacter le bureau', onClick: () => { window.location.href = `mailto:${SUPPORT_EMAIL}?subject=${encodeURIComponent(`Demande de ${sessionMembreActive.nom}`)}`; } },
                        { key: 'messagerie', title: `Messagerie${unreadMessages.length ? ` â€” ${unreadMessages.length} non lu(s)` : ''}`, description: 'Ã‰changer avec les membres ou contacter le bureau dans cette association.', actionLabel: 'Ouvrir la Messagerie', onClick: ouvrirMessagerieAssociation },
                      ]}
                      onExport={() => exporterDonneesModule('Membre')}
                      onArchive={() => archiverModule('Membre')}
                    />
                    {sousPage === 'messagerie' && (
                      <div
                        id="messagerie-intermembres"
                        style={{ marginTop: 10, border: '1px solid #d946ef', borderRadius: 10, background: 'linear-gradient(135deg, #fdf2f8 0%, #f5f3ff 100%)', padding: 10 }}
                      >
                        <h3 style={{ margin: '0 0 5px', color: '#a21caf', fontSize: 16 }}>
                          Messagerie{unreadMessages.length ? ` â€” ${unreadMessages.length} non lu(s)` : ''}
                        </h3>
                        <p style={{ margin: '5px 0 8px', color: '#701a75', fontSize: 11 }}>
                          Ã‰changes privÃ©s : seuls les participants au message dans cette association peuvent le consulter.
                        </p>
                      <AssociationMessaging
                        apiUrl={API}
                        associationId={apiSession?.associationId}
                        role={apiSession?.role}
                        userId={messagingMemberId}
                        userName={sessionMembreActive.nom}
                        members={membres}
                        memberMode
                      />
                      </div>
                    )}
                  </>
                );
              })()
            )}
          </div>
        )}

        {/* MENU PRESIDENT (Dashboard et Ordre du jour et procÃ¨s-verbal) */}
        {vue === 'president' && (
          <>
            <RoleModuleOverview
              role="PrÃ©sident"
              accent={colors.president.primary}
              title="Pilotage de lâ€™association"
              ticker={`${unreadMessages.length ? `Alerte : ${unreadMessages.length} message(s) non lu(s) /// ${apercuMessagesNonLus} /// ` : ''}${bandeauMessage} /// Documents : ${docs.length} /// SantÃ© financiÃ¨re : ${indicateurSante}`}
              onTickerClick={unreadMessages.length ? ouvrirMessagerieAssociation : undefined}
              tickerItems={[
                { key: 'treasury-summary', label: `TrÃ©sorerie Â· ${formaterMonnaie(soldeCompte, deviseDefaut)} Â· recouvrement ${indicateurRecouvrement}`, onClick: () => naviguer('president', 'finance') },
                { key: 'savings-summary', label: `Compte Ã©pargne Â· ${formaterMonnaie(soldeEpargne, deviseDefaut)}`, onClick: () => naviguer('president', 'finance') },
                { key: 'members-summary', label: `Membres Â· ${membres.length} inscrits Â· ${membresAJour.length} Ã   jour Â· ${membresNonAJour.length} en retard`, onClick: () => naviguer('president', 'dashboard') },
                { key: 'governance-summary', label: `Gouvernance / ODJ & PV Â· ${ordresDuJour.length} ODJ Â· ${comptesRendus.length} PV`, onClick: () => naviguer('president', 'odj_pv') },
                { key: 'documents-summary', label: `Documents / Validations Â· ${docs.length} document(s) Â· ${unreadMessages.length} validation(s)`, onClick: () => naviguer('president', 'odj_pv') },
                { key: 'messages-summary', label: `Messagerie Â· ${unreadMessages.length} message(s) non lu(s)`, alert: unreadMessages.length > 0, onClick: ouvrirMessagerieAssociation },
              ]}
              metrics={[
                { label: 'Solde du compte', value: formaterMonnaieCompacte(soldeCompte, deviseDefaut), exact: formaterMonnaie(soldeCompte, deviseDefaut), color: colors.president.text, background: colors.president.bg },
                { label: 'Membres inscrits', value: membres.length, color: '#2563eb', background: '#eff6ff' },
                { label: 'Membres Ã   jour', value: membres.length > 0 ? membresAJour.length : 'Aucun membre', color: '#059669', background: '#ecfdf5' },
                { label: 'Projection 30 jours', value: activiteFinanciereDisponible ? formaterMonnaieCompacte(projection30j, deviseDefaut) : 'Aucune donnÃ©e', exact: indicateurProjection, color: '#7c3aed', background: '#f5f3ff' },
                { label: 'Taux de recouvrement', value: indicateurRecouvrement, color: '#0f766e', background: '#f0fdfa' },
                { label: 'Documents / Validations', value: `${docs.length} / ${unreadMessages.length}`, exact: `${docs.length} document(s) Â· ${unreadMessages.length} validation(s) ou alerte(s)`, color: '#dc2626', background: '#fef2f2' },
              ]}
              menus={[
                { key: 'reunions', title: 'Ordre du jour et procÃ¨s-verbal', description: 'Votes, ordres du jour, procÃ¨s-verbaux et dÃ©cisions de rÃ©union.', actionLabel: 'Consulter Ordre du jour et procÃ¨s-verbal', onClick: () => naviguer('president', 'odj_pv') },
                { key: 'settings', title: 'ParamÃ¨tres de lâ€™association', description: 'Logo PNG, configuration de lâ€™association, rÃ´les et mots de passe.', actionLabel: 'Ouvrir les paramÃ¨tres', onClick: () => naviguer('president', 'parametres') },
                { key: 'finance', title: 'Suivi financier', description: 'Recouvrement, prÃªts, dÃ©penses et situation financiÃ¨re complÃ¨te.', actionLabel: 'Ouvrir le suivi financier', onClick: () => naviguer('president', 'finance') },
                { key: 'messagerie', title: `Messagerie${unreadMessages.length ? ` â€” ${unreadMessages.length} non lu(s)` : ''}`, description: 'Coordonner les rÃ´les et Ã©changer avec les membres de cette association.', actionLabel: 'Ouvrir la Messagerie', onClick: ouvrirMessagerieAssociation },
                {
                  key: 'membres',
                  title: 'Membres',
                  description: `${membres.length} membre(s) actif(s) Â· ${membresAJour.length} Ã   jour Â· ${membresNonAJour.length} en retard`,
                  content: (
                    <PresidentMembersMenu
                      apiUrl={API}
                      associationId={apiSession?.associationId}
                      associationName={apiSession?.associationName}
                      members={membres}
                      getMemberName={(member) => (typeof getNomMembreSafe === "function" ? getNomMembreSafe : (() => 0))(member, membres.findIndex((item) => item.id === member.id), overridesMembres)}
                      isMemberUpToDate={(member) => membreEstAJour(member, membres.findIndex((item) => item.id === member.id))}
                      getMemberHistory={(member) => historiqueCotisations
                        .filter((entry) =>
                          String(entry?.membreId ?? entry?.memberId ?? entry?.member_id ?? '') === String(member.id || '')
                          && String(entry?.settlementStatus || '').toLowerCase() !== 'rejected'
                        )
                        .sort((left, right) =>
                          new Date(right?.date || right?.encaissementAt || 0).getTime()
                          - new Date(left?.date || left?.encaissementAt || 0).getTime()
                        )}
                      getMemberRole={(member) =>
                        member.role
                        || member.details?.role
                        || member.details?.statutRole
                        || 'Membre'
                      }
                      getMemberTotal={(member) => (typeof getTotalCotiseMembre === "function" ? getTotalCotiseMembre : (() => 0))(member, membres.findIndex((item) => item.id === member.id))}
                      currency={deviseDefaut || 'EUR'}
                      onContact={contacterMembreEnInterne}
                      onReminder={rappelerMembreCotisation}
                      onEditMember={ouvrirModaleEditionMembre}
                      onRemoveMember={ouvrirModaleRetrait}
                    />
                  ),
                },
              ]}
              onOpenSettings={() => naviguer('president', 'parametres')}
              onExport={() => exporterDonneesModule('President')}
              onArchive={archiverExporterPresident}
            >
            </RoleModuleOverview>

            {sousPage === 'messagerie' && (
              <div style={{ ...cardStyle, borderLeft: '4px solid #0f766e' }}>
                <h3 style={{ margin: '0 0 4px', color: '#0f766e', fontSize: 16 }}>
                  Messagerie{unreadMessages.length ? ` â€” ${unreadMessages.length} non lu(s)` : ''}
                </h3>
                <p style={{ margin: '0 0 8px', color: '#64748b', fontSize: 12 }}>
                  Conversations rÃ©servÃ©es Ã   l'association active et aux rÃ´les autorisÃ©s.
                </p>
                <AssociationMessaging
                  apiUrl={API}
                  associationId={apiSession?.associationId}
                  role={apiSession?.role}
                  userId={apiSession?.userId}
                  userName={apiSession?.loginId || apiSession?.associationName || 'PrÃ©sident'}
                  members={membres}
                  openChannel={messageAlertTarget.channel}
                  openMessageId={messageAlertTarget.messageId}
                  openRecipientId={messageAlertTarget.recipientId}
                />
              </div>
            )}

            {sousPage === 'finance' && (
              <TreasuryExcelTable
                role="president"
                membres={membres}
                historiqueCotisations={historiqueCotisations}
                prets={prets}
                absences={absences}
                montantAttendu={montantAttenduMensuel}
                devise={deviseDefaut}
                depenses={depenses}
                soldeCompte={soldeCompte}
                soldeEpargne={soldeEpargne}
                caisseEspeces={caisseEspeces}
                chequesEnPortefeuille={chequesEnPortefeuille}
                caisseActivite={caisseActivite}
                getNomMembre={(membre, index) => (typeof getNomMembreSafe === "function" ? getNomMembreSafe : (() => 0))(membre, index, overridesMembres)}
                formaterMonnaie={formaterMonnaie}
                corrections={treasuryCorrections}
              />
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
                      Total : <strong>{totalVotes}</strong> vote(s) â€” Pour <strong>{pctPour}%</strong> Ã¢â‚¬Â¢ Contre{' '}
                      <strong>{pctContre}%</strong> Ã¢â‚¬Â¢ Abst. <strong>{pctAbstention}%</strong>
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
            {sousPage === 'parametres' && (
              <>
                <div style={{ ...cardStyle, borderTop: '6px solid #7c3aed' }}>
                  <h3 style={{ margin: '0 0 10px 0', color: '#6d28d9' }}>IdentitÃ© et exercice de lâ€™association</h3>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 8 }}>
                    <label style={{ fontSize: 12, fontWeight: 800, color: '#334155' }}>
                      Nom de lâ€™association
                      <input
                        value={associationSettingsDraft.name}
                        onChange={(event) => setAssociationSettingsDraft((previous) => ({ ...previous, name: event.target.value }))}
                        placeholder="Nom officiel"
                        style={inputStyle}
                      />
                    </label>
                    <label style={{ fontSize: 12, fontWeight: 800, color: '#334155' }}>
                      Devise
                      <select
                        value={deviseDefaut}
                        onChange={(event) => setDeviseDefaut(normaliserDeviseMonetaire(event.target.value, "EUR"))}
                        disabled={deviseVerrouillee && String(apiSession?.role || '').toLowerCase() !== 'super_admin'}
                        title={deviseVerrouillee ? 'Devise verrouillÃ©e : seule une modification demandÃ©e au Super-Admin est possible.' : 'Choisir la devise de lâ€™association'}
                        style={{ ...inputStyle, opacity: deviseVerrouillee ? 0.72 : 1 }}
                      >
                        <option value="">SÃ©lectionner</option>
                        <option value="EUR">EUR</option>
                        <option value="USD">USD</option>
                        <option value="GBP">GBP</option>
                        <option value="XAF">XAF</option>
                        <option value="XOF">XOF</option>
                        <option value="CDF">CDF</option>
                      </select>
                    </label>
                    <label style={{ fontSize: 12, fontWeight: 800, color: '#334155' }}>
                      PÃ©riode / exercice en cours
                      <input
                        value={associationSettingsDraft.exercise}
                        onChange={(event) => setAssociationSettingsDraft((previous) => ({ ...previous, exercise: event.target.value }))}
                        placeholder="Ex. 2026-2027"
                        style={inputStyle}
                      />
                    </label>
                    <label style={{ gridColumn: '1 / -1', fontSize: 12, fontWeight: 800, color: '#334155' }}>
                      Devise / devise gÃ©nÃ©rale / motto
                      <input
                        value={associationSettingsDraft.motto}
                        onChange={(event) => setAssociationSettingsDraft((previous) => ({ ...previous, motto: event.target.value }))}
                        placeholder="Devise ou slogan"
                        style={inputStyle}
                      />
                    </label>
                  </div>
                  <button type="button" onClick={sauvegarderParametresAssociation} style={{ ...btnPrimary('#7c3aed'), width: 'auto', marginTop: 10, marginBottom: 0 }}>
                    Enregistrer les paramÃ¨tres
                  </button>
                </div>

                <div style={{ ...cardStyle, borderTop: '6px solid #0f766e' }}>
                  <h3 style={{ margin: '0 0 10px 0', color: '#0f766e' }}>Montant attendu mensuel</h3>
                  <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'end' }}>
                    <label style={{ flex: '1 1 180px', fontSize: 12, fontWeight: 800, color: '#334155' }}>
                      Montant attendu par membre ({deviseDefaut})
                      <input
                        type="number"
                        min="0"
                        step="0.01"
                        value={montantAttenduMensuel}
                        onChange={(event) => setMontantAttenduMensuel(Math.max(0, Number(event.target.value) || 0))}
                        style={inputStyle}
                      />
                    </label>
                    <label style={{ flex: '1 1 180px', fontSize: 12, fontWeight: 800, color: '#334155' }}>
                      PÃ©riodicitÃ©
                      <select
                        value={associationSettingsDraft.periodicity}
                        onChange={(event) => setAssociationSettingsDraft((previous) => ({ ...previous, periodicity: event.target.value }))}
                        style={inputStyle}
                      >
                        <option value="mensuelle">Mensuelle</option>
                        <option value="trimestrielle">Trimestrielle</option>
                        <option value="semestrielle">Semestrielle</option>
                        <option value="annuelle">Annuelle</option>
                      </select>
                    </label>
                    <label style={{ flex: '1 1 180px', fontSize: 12, fontWeight: 800, color: '#334155' }}>
                      Affichage des soldes
                      <select
                        value={associationSettingsDraft.displayBalances}
                        onChange={(event) => setAssociationSettingsDraft((previous) => ({ ...previous, displayBalances: event.target.value }))}
                        style={inputStyle}
                      >
                        <option value="detail">DÃ©tail</option>
                        <option value="total">Total uniquement</option>
                        <option value="cache">Masquer les soldes</option>
                      </select>
                    </label>
                    <button type="button" onClick={sauvegarderMontantAttendu} style={{ ...btnPrimary('#0f766e'), width: 'auto', marginBottom: 10 }}>
                      Enregistrer le montant
                    </button>
                  </div>
                  <p style={{ margin: 0, color: '#64748b', fontSize: 11 }}>Ce montant pilote la dette Ã   date et le pourcentage de dette du tableau TrÃ©sorerie.</p>
                </div>

                <div style={{ ...cardStyle, borderTop: '6px solid #7c3aed' }}>
                  <h3 style={{ margin: '0 0 10px 0', color: '#6d28d9' }}>ParamÃ¨tres de lâ€™association</h3>
                  <label style={{ display: 'block', fontSize: '12px', fontWeight: '800', color: '#334155', marginBottom: '8px' }}>
                    Logo PNG de lâ€™association
                    <input
                      type="file"
                      accept="image/png"
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        if (!file) return;
                        if (file.type !== 'image/png') {
                          showToast('Veuillez choisir un fichier PNG');
                          return;
                        }
                        const reader = new FileReader();
                        reader.onload = () => {
                          const value = String(reader.result || '');
                          setAssociationLogo(value);
                          const logoKey = associationLogoStorageKey(apiSession);
                          try { if (logoKey) localStorage.setItem(logoKey, value); } catch {}
                          showToast('Logo PNG enregistrÃ©');
                        };
                        reader.readAsDataURL(file);
                      }}
                      style={{ display: 'block', width: '100%', marginTop: '6px' }}
                    />
                  </label>
                  {associationLogo ? (
                    <div style={{ padding: '12px', borderRadius: '12px', border: '1px solid #ddd6fe', background: '#faf5ff', textAlign: 'center' }}>
                      <img src={associationLogo} alt="AperÃ§u du logo" style={{ maxWidth: '180px', maxHeight: '100px', objectFit: 'contain' }} />
                      <button
                        type="button"
                        onClick={() => {
                          setAssociationLogo('');
                          const logoKey = associationLogoStorageKey(apiSession);
                          try { if (logoKey) localStorage.removeItem(logoKey); } catch {}
                        }}
                        style={{ ...btnPrimary('#dc2626'), marginTop: '10px', marginBottom: 0 }}
                      >
                        Retirer le logo
                      </button>
                    </div>
                  ) : (
                    <p style={{ margin: 0, fontSize: '12px', color: '#64748b' }}>Aucun logo PNG enregistrÃ©.</p>
                  )}
                </div>

                <div style={{ ...cardStyle, borderTop: '6px solid #f59e0b' }}>
                  <h3 style={{ margin: '0 0 10px 0', color: '#b45309' }}>Notifications et alertes</h3>
                  {[
                    ['bannerAlerts', 'Bandeau dÃ©filant des alertes'],
                    ['interModuleMessaging', 'Messagerie inter-modules'],
                    ['treasuryRectifications', 'Rectifications du TrÃ©sorier'],
                  ].map(([key, label]) => (
                    <label key={key} style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 8, fontSize: 13, color: '#334155' }}>
                      <input
                        type="checkbox"
                        checked={Boolean(associationSettingsDraft[key])}
                        onChange={(event) => setAssociationSettingsDraft((previous) => ({ ...previous, [key]: event.target.checked }))}
                      />
                      {label}
                    </label>
                  ))}
                  <button type="button" onClick={sauvegarderParametresAssociation} style={{ ...btnPrimary('#d97706'), width: 'auto', marginTop: 6, marginBottom: 0 }}>
                    Enregistrer les notifications
                  </button>
                </div>

                <div style={{ ...cardStyle, borderTop: '6px solid #334155' }}>
                  <h3 style={{ margin: '0 0 10px 0', color: '#334155' }}>Archivage et export des donnÃ©es</h3>
                  <p style={{ margin: '0 0 10px', fontSize: 12, color: '#64748b' }}>
                    Les opÃ©rations concernent uniquement lâ€™association actuellement active.
                  </p>
                  <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                    <button type="button" onClick={() => archiverExporterPresident()} style={{ ...btnPrimary('#334155'), width: 'auto', marginBottom: 0 }}>
                      Archiver et exporter
                    </button>
                    <button type="button" onClick={() => exporterDonneesModule('President')} style={{ ...btnPrimary('#0369a1'), width: 'auto', marginBottom: 0 }}>
                      Export propre JSON
                    </button>
                  </div>
                </div>

                <div style={{ ...cardStyle, borderTop: '6px solid #0ea5e9' }}>
                  <h3 style={{ margin: '0 0 10px 0', color: '#0369a1' }}>RÃ©partition des rÃ´les</h3>
                  <select
                    value={roleAssignmentDraft.memberId}
                    onChange={(e) => setRoleAssignmentDraft((prev) => ({ ...prev, memberId: e.target.value }))}
                    style={inputStyle}
                  >
                    <option value="">Choisir un membre</option>
                    {membres.map((m) => (
                      <option key={m.id || m.nom} value={String(m.id || m.nom)}>{m.nom}</option>
                    ))}
                  </select>
                  <select
                    value={roleAssignmentDraft.role}
                    onChange={(e) => setRoleAssignmentDraft((prev) => ({ ...prev, role: e.target.value }))}
                    style={inputStyle}
                  >
                    <option value="membre">Membre</option>
                    <option value="president">PrÃ©sident</option>
                    <option value="tresorier">TrÃ©sorier</option>
                    <option value="secretaire">SecrÃ©taire</option>
                  </select>
                  <button
                    type="button"
                    onClick={() => {
                      if (!roleAssignmentDraft.memberId) {
                        showToast('Choisissez un membre');
                        return;
                      }
                      const next = { ...roleAssignments, [roleAssignmentDraft.memberId]: roleAssignmentDraft.role };
                      setRoleAssignments(next);
                      try { localStorage.setItem('muziki_role_assignments', JSON.stringify(next)); } catch {}
                      showToast('RÃ´le membre enregistrÃ©');
                    }}
                    style={btnPrimary('#0284c7')}
                  >
                    Enregistrer la rÃ©partition
                  </button>
                  {Object.keys(roleAssignments).length > 0 && (
                    <div style={{ marginTop: '8px', fontSize: '12px', color: '#334155' }}>
                      {Object.entries(roleAssignments).map(([id, role]) => (
                        <div key={id} style={{ padding: '6px 0', borderTop: '1px solid #e2e8f0' }}>
                          <strong>{membres.find((m) => String(m.id || m.nom) === id)?.nom || id}</strong> â€” {role}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
                <MemberPasswordCard
                  members={membres}
                  selectedMemberId={roleAssignmentDraft.memberId}
                  onSelectMemberId={(memberId) => setRoleAssignmentDraft((prev) => ({ ...prev, memberId }))}
                  defaultRole={roleAssignmentDraft.role}
                  cardStyle={cardStyle}
                  inputStyle={inputStyle}
                />
              </>
            )}
          </>
        )}

        {/* MENU TRESORIER DYNAMIQUE, TRANSPARENT & PREDICTIF */}
        {vue === 'tresorier' && (
          <>
            <RoleModuleOverview
              role="TrÃ©sorier"
              accent={colors.tresorier.primary}
              title="TrÃ©sorerie, cotisations et rapports"
              ticker={`${unreadMessages.length ? `Alerte : ${unreadMessages.length} message(s) en attente /// ` : ''}Solde : ${activiteFinanciereDisponible ? formaterMonnaie(soldeCompte, deviseDefaut) : 'Aucune donnÃ©e'} /// Recouvrement : ${indicateurRecouvrement} /// PrÃªts actifs : ${prets.length} /// DÃ©penses : ${depenses.length}`}
              onTickerClick={unreadMessages.length ? ouvrirMessagerieAssociation : undefined}
              tickerItems={[
                { key: 'solde', label: `Solde : ${activiteFinanciereDisponible ? formaterMonnaie(soldeCompte, deviseDefaut) : 'Aucune donnÃ©e'}`, onClick: () => naviguer('tresorier', 'dashboard_tresorier') },
                { key: 'epargne', label: `Compte Ã©pargne : ${formaterMonnaie(soldeEpargne, deviseDefaut)}`, onClick: () => naviguer('tresorier', 'dashboard_tresorier') },
                { key: 'recouvrement', label: `Recouvrement : ${indicateurRecouvrement}`, onClick: () => naviguer('tresorier', 'cotisations') },
                { key: 'prets', label: `PrÃªts actifs : ${prets.length} Â· ${formaterMonnaie(totalPretsEnCours, deviseDefaut)}`, onClick: () => naviguer('tresorier', 'prets') },
                { key: 'depenses', label: `DÃ©penses : ${depenses.length} Â· ${formaterMonnaie(totalDepensesEnCours, deviseDefaut)}`, onClick: () => naviguer('tresorier', 'prets') },
                { key: 'messages', label: `${unreadMessages.length} notification(s)`, alert: unreadMessages.length > 0, onClick: unreadMessages.length ? ouvrirMessagerieAssociation : () => naviguer('tresorier', 'cotisations') },
              ]}
              metrics={[
                { label: 'Solde du compte', value: formaterMonnaieCompacte(soldeCompte, deviseDefaut), exact: formaterMonnaie(soldeCompte, deviseDefaut), color: colors.tresorier.text, background: colors.tresorier.bg },
                { label: 'Recouvrement', value: indicateurRecouvrement, color: '#2563eb', background: '#eff6ff' },
                { label: 'Compte Ã©pargne', value: formaterMonnaieCompacte(soldeEpargne, deviseDefaut), exact: formaterMonnaie(soldeEpargne, deviseDefaut), color: '#7c3aed', background: '#f5f3ff' },
                { label: 'DÃ©penses', value: formaterMonnaieCompacte(totalDepensesEnCours, deviseDefaut), exact: formaterMonnaie(totalDepensesEnCours, deviseDefaut), color: '#dc2626', background: '#fef2f2' },
                { label: 'Membres Ã   jour', value: `${membresAJour.length} / ${membres.length}`, exact: `${membresAJour.length} membre(s) Ã   jour sur ${membres.length}`, color: '#059669', background: '#ecfdf5' },
                { label: 'PrÃªts actifs', value: prets.length, exact: `${prets.length} prÃªt(s) Â· ${formaterMonnaie(totalPretsEnCours, deviseDefaut)}`, color: '#d97706', background: '#fffbeb' },
              ]}
              menus={[
                {
                  key: 'pilotage',
                  title: 'Pilotage et projection',
                  description: `Compte courant : ${formaterMonnaie(soldeCompte, deviseDefaut)} Ã¢â‚¬Â¢ Compte Ã©pargne : ${formaterMonnaie(soldeEpargne, deviseDefaut)} Ã¢â‚¬Â¢ Recouvrement : ${indicateurRecouvrement} Ã¢â‚¬Â¢ Projection 30 jours : ${indicateurProjection}.`,
                },
                { key: 'cotisations', title: 'Cotisations et encaissements', description: 'Suivi des membres, paiements, reÃ§us et tableaux annuels.', actionLabel: 'Ouvrir les cotisations', onClick: () => naviguer('tresorier', 'cotisations') },
                { key: 'engagements', title: 'PrÃªts, dettes et dÃ©penses', description: 'Gestion des engagements, dÃ©penses et contrÃ´les de caisse.', actionLabel: 'Ouvrir prÃªts et dÃ©penses', onClick: () => naviguer('tresorier', 'prets') },
                {
                  key: 'rapports',
                  title: 'Rapports financiers',
                  description: 'Rapports financiers, exports et archivage.',
                  actionLabel: 'Ouvrir les rapports',
                  onClick: () => naviguer('tresorier', 'rapports'),
                  actions: [
                    { label: 'Exporter CSV', onClick: exporterCsvTransparence },
                    { label: 'Exporter JSON', onClick: () => exporterDonneesModule('Tresorier') },
                    { label: 'WhatsApp', onClick: envoyerRapportWhatsApp, color: '#16a34a' },
                    { label: 'Archiver', onClick: () => archiverModule('Tresorier'), color: '#334155' },
                  ],
                },
                {
                  key: 'comptes_bancaires',
                  title: 'Comptes bancaires & paramÃ¨tres',
                  description: 'Soldes de reprise, virements internes et journal dâ€™audit bancaire de lâ€™association.',
                  color: '#16a34a',
                  content: (
                    <BankAccountsPanel
                      apiUrl={API}
                      currency={deviseDefaut}
                      onChanged={chargerDonnees}
                      onAudit={tracerAudit}
                      showToast={showToast}
                    />
                  ),
                },
                { key: 'messagerie', title: `Messagerie${unreadMessages.length ? ` â€” ${unreadMessages.length} non lu(s)` : ''}`, description: 'Communiquer avec les membres et les autres rÃ´les du bureau.', actionLabel: 'Ouvrir la Messagerie', onClick: ouvrirMessagerieAssociation },
              ]}
              onOpenSettings={() => naviguer('tresorier', 'dashboard_tresorier')}
              resetKey={sousPage}
            >
              {sousPage === 'messagerie' && (
                <div style={{ ...cardStyle, borderLeft: '4px solid #16a34a' }}>
                  <h3 style={{ margin: '0 0 4px', color: '#15803d', fontSize: 16 }}>
                    Messagerie{unreadMessages.length ? ` â€” ${unreadMessages.length} non lu(s)` : ''}
                  </h3>
                  <p style={{ margin: '0 0 8px', color: '#64748b', fontSize: 12 }}>
                    Conversations rÃ©servÃ©es Ã   l'association active et aux rÃ´les autorisÃ©s.
                  </p>
                  <AssociationMessaging
                    apiUrl={API}
                    associationId={apiSession?.associationId}
                    role={apiSession?.role}
                    userId={apiSession?.userId}
                    userName={apiSession?.loginId || apiSession?.associationName || 'TrÃ©sorier'}
                    members={membres}
                    openChannel={messageAlertTarget.channel}
                    openMessageId={messageAlertTarget.messageId}
                  />
                </div>
              )}
              {sousPage === 'cotisations' && (
                <TreasuryExcelTable
                role="tresorier"
                membres={membres}
                historiqueCotisations={historiqueCotisations}
                prets={prets}
                absences={absences}
                montantAttendu={montantAttenduMensuel}
                devise={deviseDefaut}
                depenses={depenses}
                soldeCompte={soldeCompte}
                soldeEpargne={soldeEpargne}
                caisseEspeces={caisseEspeces}
                chequesEnPortefeuille={chequesEnPortefeuille}
                caisseActivite={caisseActivite}
                getNomMembre={(membre, index) => (typeof getNomMembreSafe === "function" ? getNomMembreSafe : (() => 0))(membre, index, overridesMembres)}
                formaterMonnaie={formaterMonnaie}
                corrections={treasuryCorrections}
                onRectifierSolde={(ligne) => setCorrectionModal({
                  targetType: 'member_balance',
                  memberId: ligne.id,
                  memberName: ligne.nom,
                  beforeAmount: Number(ligne.soldeTotal) || 0,
                  operation: 'add',
                  amount: '',
                  reason: '',
                  label: `Solde de ${ligne.nom}`,
                })}
                onRectifierEntree={(entree, membre) => setCorrectionModal({
                  targetType: 'financial_entry',
                  memberId: entree.membreId ?? entree.memberId ?? entree.member_id ?? membre?.id,
                  contributionId: entree.id,
                  memberName: entree.membreNom ?? membre?.nom ?? membre?.name ?? 'Membre',
                  beforeAmount: Number(entree.montant ?? entree.amount) || 0,
                  operation: 'add',
                  amount: '',
                  reason: '',
                  label: `EntrÃ©e financiÃ¨re de ${entree.membreNom ?? membre?.nom ?? 'ce membre'}`,
                })}
                onEncaisser={(membre) => setEncaissementModal({
                  membreId: membre.id,
                  membreNom: membre.nom,
                  mode: 'especes',
                  montant: '',
                  annee: new Date().getFullYear(),
                  paymentContext: 'Cotisation mensuelle',
                  paymentContextType: 'mensuelle',
                  paymentContextDetail: '',
                  bankAccountCode: 'compte_courant',
                  encaissementAt: maintenantPourInputLocal(),
                  chequeNumber: '',
                  bankName: '',
                  chequeHolder: membre.nom,
                  chequeDate: new Date().toISOString().slice(0, 10),
                })}
                  onRemettreEnBanque={remettreReglementEnBanque}
                  onSignalerChequeImpaye={signalerChequeImpaye}
                  onOuvrirRecu={ouvrirRecuEncaissement}
                />
              )}
            </RoleModuleOverview>

            {sousPage === 'prets' && (
              <>
                <h3 style={{ fontSize: '15px', color: '#1e293b', margin: '0 0 8px 0' }}>
                  Prets et dettes en cours ({prets.length}) â€” Total : {formaterMonnaie(totalPretsEnCours, deviseDefaut)}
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
                          {formaterMonnaie(p.montant, deviseDefaut)}
                        </span>
                      </div>
                      <p style={{ margin: '4px 0 0 0', fontSize: '12px', color: '#64748b' }}>
                        Motif : {p.motif} {p.date ? `Ã¢â‚¬Â¢ ${p.date}` : ''}
                      </p>
                    </div>
                  ))
                )}

                <form onSubmit={ajouterPret} style={cardStyle}>
                  <p style={{ fontWeight: '700', marginBottom: '10px', color: '#1e293b' }}>
                    Ajouter un pret / dette
                  </p>
                  <select
                    value={pretNom}
                    onChange={(e) => setPretNom(e.target.value)}
                    style={inputStyle}
                    required
                  >
                    <option value="">SÃ©lectionner un membre...</option>
                    {membres.map((membre, index) => {
                      const nom = (typeof getNomMembreSafe === "function" ? getNomMembreSafe : (() => 0))(membre, index, overridesMembres);
                      const matricule = membre.matricule || membre.details?.matricule || `M-${String(membre.id || '').slice(0, 8).toUpperCase() || String(index + 1).padStart(4, '0')}`;
                      return (
                        <option key={membre.id || nom} value={nom}>
                          {nom} â€” {matricule}
                        </option>
                      );
                    })}
                  </select>
                  <input
                    placeholder={`Montant (${deviseDefaut})`}
                    type="number"
                    min="0"
                    step="0.01"
                    value={pretMontant}
                    onChange={(e) => setPretMontant(e.target.value)}
                    style={inputStyle}
                    required
                  />
                  <select
                    value={pretMotif}
                    onChange={(e) => setPretMotif(e.target.value)}
                    style={inputStyle}
                    required
                  >
                    <option value="">SÃ©lectionner un motif...</option>
                    {MOTIFS_PRET.map((motif) => <option key={motif} value={motif}>{motif}</option>)}
                    <option value="Autre motif">Autre motif</option>
                  </select>
                  {pretMotif === 'Autre motif' && (
                    <input
                      placeholder="PrÃ©cisez le motif"
                      value={pretMotifDetail}
                      onChange={(e) => setPretMotifDetail(e.target.value)}
                      style={inputStyle}
                      required
                    />
                  )}
                  <button type="submit" style={btnPrimary('#1e293b')}>
                    Enregistrer le pret / dette
                  </button>
                </form>

                <form onSubmit={ajouterDepense} style={cardStyle}>
                  <p style={{ fontWeight: '700', marginBottom: '10px', color: '#1e293b' }}>
                    Enregistrer une depense ({formaterMonnaie(totalDepensesEnCours, deviseDefaut)})
                  </p>
                  <select
                    value={depMotif}
                    onChange={(e) => setDepMotif(e.target.value)}
                    style={inputStyle}
                    required
                  >
                    <option value="">SÃ©lectionner un motif...</option>
                    {MOTIFS_DEPENSE.map((motif) => <option key={motif} value={motif}>{motif}</option>)}
                    <option value="Autre motif">Autre motif</option>
                  </select>
                  {depMotif === 'Autre motif' && (
                    <input
                      placeholder="PrÃ©cisez le motif"
                      value={depMotifDetail}
                      onChange={(e) => setDepMotifDetail(e.target.value)}
                      style={inputStyle}
                      required
                    />
                  )}
                  <input
                    placeholder={`Montant (${deviseDefaut})`}
                    type="number"
                    min="0"
                    step="0.01"
                    value={depMontant}
                    onChange={(e) => setDepMontant(e.target.value)}
                    style={inputStyle}
                    required
                  />
                  <select
                    value={depCompteBancaire}
                    onChange={(e) => setDepCompteBancaire(e.target.value)}
                    style={inputStyle}
                    aria-label="Compte bancaire dÃ©bitÃ©"
                  >
                    <option value="compte_courant">Compte courant / chÃ¨que</option>
                    <option value="compte_epargne">Compte Ã©pargne</option>
                  </select>
                  <button type="submit" style={btnPrimary('#dc2626')}>
                    DÃ©duire du compte sÃ©lectionnÃ©
                  </button>
                </form>

                {depenses.map((d) => (
                  <div key={d.id} style={{ ...cardStyle, padding: '12px' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                      <span style={{ fontSize: '13px', fontWeight: '600' }}>{d.motif}</span>
                      <span style={{ fontSize: '13px', fontWeight: '700', color: '#dc2626' }}>
                        -{formaterMonnaie(d.montant, deviseDefaut)}
                      </span>
                    </div>
                  </div>
                ))}
              </>
            )}

            {sousPage === 'rapports' && (
              <>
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
            <RoleModuleOverview
              role="SecrÃ©taire"
              accent={colors.secretaire.primary}
              title="Administration et vie associative"
              ticker={`${ordresDuJour.length} ordre(s) du jour /// ${comptesRendus.length} procÃ¨s-verbal(aux) /// ${docs.length} document(s)`}
              tickerItems={[
                { key: 'secretariat-odj', label: `SecrÃ©tariat Â· ODJ : ${ordresDuJour.length}`, onClick: () => naviguer('secretaire', 'odj_pv') },
                { key: 'secretariat-pv', label: `SecrÃ©tariat Â· PV : ${comptesRendus.length}`, onClick: () => naviguer('secretaire', 'odj_pv') },
                { key: 'secretariat-documents', label: `SecrÃ©tariat Â· Documents : ${docs.length}`, onClick: () => naviguer('secretaire', 'docs') },
                { key: 'secretariat-meeting', label: `Prochaine rÃ©union : ${dateReunion}`, onClick: () => naviguer('secretaire', 'odj_pv') },
                { key: 'secretariat-presence', label: `PrÃ©sences / absences suivies : ${absences.length}`, onClick: () => naviguer('secretaire', 'membres') },
                { key: 'secretariat-members', label: `Membres Â· ${membres.length} actifs Â· ${membresAJour.length} Ã   jour`, onClick: () => naviguer('secretaire', 'membres') },
                { key: 'secretariat-treasury', label: `TrÃ©sorerie Â· ${formaterMonnaieCompacte(soldeCompte, deviseDefaut)} Â· recouvrement ${indicateurRecouvrement}`, onClick: () => naviguer('president', 'finance') },
                { key: 'secretariat-messages', label: `${unreadMessages.length} message(s) Ã   traiter`, alert: unreadMessages.length > 0, onClick: unreadMessages.length ? ouvrirMessagerieAssociation : undefined },
              ]}
              onTickerClick={unreadMessages.length ? ouvrirMessagerieAssociation : undefined}
              metrics={[
                { label: 'Membres actifs', value: membres.length, color: colors.secretaire.text, background: colors.secretaire.bg },
                { label: 'Ordres du jour', value: ordresDuJour.length, color: '#2563eb', background: '#eff6ff' },
                { label: 'ProcÃ¨s-verbaux', value: comptesRendus.length, color: '#0f766e', background: '#f0fdfa' },
                { label: 'Absences suivies', value: absences.length, color: '#dc2626', background: '#fef2f2' },
                { label: 'Documents', value: docs.length, color: '#7c3aed', background: '#f5f3ff' },
                { label: 'Messages non lus', value: unreadMessages.length, color: unreadMessages.length > 0 ? '#d97706' : '#059669', background: unreadMessages.length > 0 ? '#fffbeb' : '#ecfdf5' },
              ]}
              menus={[
                { key: 'reunions', title: 'Ordre du jour et procÃ¨s-verbal', description: 'Historique des rÃ©unions, convocations, dÃ©cisions et documents publiÃ©s.', actionLabel: 'Consulter les rÃ©unions', onClick: () => naviguer('secretaire', 'odj_pv') },
                { key: 'membres', title: 'Membres et prÃ©sences', description: 'CrÃ©ation, recherche, profils, prÃ©sences, absences et archives.', actionLabel: 'GÃ©rer les membres', onClick: () => naviguer('secretaire', 'membres') },
                { key: 'documents', title: 'Publication de documents', description: 'CrÃ©er et diffuser les ordres du jour, procÃ¨s-verbaux et activitÃ©s.', actionLabel: 'Publier un document', onClick: () => naviguer('secretaire', 'docs') },
                { key: 'agenda', title: 'Agenda et communications', description: 'Prochaine rÃ©union, rappels, informations et coordination avec le bureau.', actionLabel: 'Ouvrir Ordre du jour et procÃ¨s-verbal', onClick: () => naviguer('secretaire', 'odj_pv') },
                { key: 'messagerie', title: `Messagerie${unreadMessages.length ? ` â€” ${unreadMessages.length} non lu(s)` : ''}`, description: 'Ã‰changer avec les membres et coordonner les communications du bureau.', actionLabel: 'Ouvrir la Messagerie', onClick: ouvrirMessagerieAssociation },
              ]}
              onExport={() => exporterDonneesModule('Secretaire')}
              onArchive={() => archiverModule('Secretaire')}
            />
            {sousPage === 'messagerie' && (
              <div style={{ ...cardStyle, borderLeft: '4px solid #ec4899' }}>
                <h3 style={{ margin: '0 0 4px', color: '#be185d', fontSize: 16 }}>
                  Messagerie{unreadMessages.length ? ` â€” ${unreadMessages.length} non lu(s)` : ''}
                </h3>
                <p style={{ margin: '0 0 8px', color: '#64748b', fontSize: 12 }}>
                  Conversations rÃ©servÃ©es Ã   l'association active et aux rÃ´les autorisÃ©s.
                </p>
                <AssociationMessaging
                  apiUrl={API}
                  associationId={apiSession?.associationId}
                  role={apiSession?.role}
                  userId={apiSession?.userId}
                  userName={apiSession?.loginId || apiSession?.associationName || 'SecrÃ©taire'}
                  members={membres}
                  openChannel={messageAlertTarget.channel}
                  openMessageId={messageAlertTarget.messageId}
                />
              </div>
            )}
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
                      placeholder="Nom complet *"
                      value={nom}
                      onChange={(e) => setNom(e.target.value)}
                      style={inputStyle}
                      required
                    />
                    <input
                      placeholder="Matricule"
                      value={matriculeMembre}
                      onChange={(e) => setMatriculeMembre(e.target.value)}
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
                    </div>
                    <button type="submit" style={btnPrimary('#1e293b')}>
                      Enregistrer
                    </button>
                  </form>

                  <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 8 }}>
                    <input
                      placeholder="Rechercher un membre..."
                      value={recherche}
                      onChange={(e) => setRecherche(e.target.value)}
                      style={{ ...inputStyle, flex: '1 1 220px', marginBottom: 0 }}
                    />
                    <select
                      value={filtreStatut}
                      onChange={(e) => setFiltreStatut(e.target.value)}
                      style={{ ...inputStyle, width: 'auto', marginBottom: 0 }}
                    >
                      <option value="tous">Tous les statuts</option>
                      <option value="paye">Ã€â‚¬ jour</option>
                      <option value="retard">Non Ã   jour</option>
                    </select>
                  </div>

                  {membres
                    .filter((m) => {
                      const estRetire = (membresRetires || []).some(
                        (r) =>
                          (r?.id !== undefined && m?.id !== undefined && String(r.id) === String(m.id)) ||
                          ((r?.nom || '').trim().toLowerCase() !== '' &&
                            (r?.nom || '').trim().toLowerCase() === (m?.nom || '').trim().toLowerCase())
                      );
                      if (estRetire) return false;
                      if (!String(m.nom || '').toLowerCase().includes(recherche.toLowerCase())) return false;
                      if (filtreStatut === 'paye') return m?.statut === 'paye';
                      if (filtreStatut === 'retard') return m?.statut !== 'paye';
                      return true;
                    })
                    .map((m, idx) => {
                      const detteM = (typeof getTotalPretsDuMembre === "function" ? getTotalPretsDuMembre : (() => 0))(m?.nom);
                      return (
                        <div
                          key={m?.id ?? idx}
                          onClick={() => setMembreSelectionne(m)}
                          style={{ ...cardStyle, padding: '13px', cursor: 'pointer' }}
                        >
                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '8px' }}>
                            <div>
                              <p style={{ fontWeight: '700', margin: 0, color: '#1e293b' }}>{(typeof getNomMembreSafe === "function" ? getNomMembreSafe : (() => 0))(m, idx, typeof overridesMembres !== 'undefined' ? overridesMembres : null)}</p>
                              <div style={{ display: 'flex', alignItems: 'center', gap: 6, margin: '5px 0 0 0', flexWrap: 'wrap' }}>
                                {m?.statut === 'paye' ? (
                                  <><span title="Ã€â‚¬ jour" style={{ width: 10, height: 10, borderRadius: '50%', background: '#2563eb', display: 'inline-block' }} /><span style={{ fontSize: '12px', color: '#2563eb', fontWeight: '800' }}>Ã€â‚¬ jour</span></>
                                ) : (
                                  <span style={{ background: '#fee2e2', color: '#b91c1c', border: '1px solid #fecaca', borderRadius: 999, padding: '2px 7px', fontSize: '11px', fontWeight: '900' }}>Alerte - non Ã   jour</span>
                                )}
                                {detteM > 0 ? <span style={{ fontSize: '11px', color: '#ea580c', fontWeight: '700' }}>Dette : {detteM.toLocaleString()} {deviseDefaut}</span> : null}
                              </div>
                              {(m?.telephone || m?.email) && (
                                <p style={{ fontSize: '11px', color: '#64748b', margin: '2px 0 0 0' }}>
                                  {m?.telephone || ''} {m?.telephone && m?.email ? 'Ã¢â‚¬Â¢ ' : ''}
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
                              <button onClick={() => {
  const motifs = [
    "DÃ©mission",
    "Radiation",
    "DÃ©cÃ¨s",
    "Suspension",
    "DÃ©part / dÃ©mÃ©nagement",
    "Doublon de fiche",
    "Non-renouvellement / inactivitÃ©",
    "Autre motif (saisie libre)"
  ];

  const overlay = document.createElement("div");
  overlay.style.cssText = "position:fixed;inset:0;background:rgba(15,23,42,.45);display:flex;align-items:center;justify-content:center;z-index:10060;padding:16px;";

  const box = document.createElement("div");
  box.style.cssText = "width:100%;max-width:400px;background:#fff;border-radius:14px;padding:18px;box-shadow:0 20px 50px rgba(0,0,0,.25);font-family:inherit;";

  const title = document.createElement("h3");
  title.textContent = "Motif du retrait";
  title.style.cssText = "margin:0 0 6px;font-size:17px;color:#0f172a;";

  const subtitle = document.createElement("p");
  subtitle.textContent = "Faites dÃ©filer et sÃ©lectionnez un motif :";
  subtitle.style.cssText = "margin:0 0 12px;font-size:13px;color:#475569;";

  const list = document.createElement("div");
  list.style.cssText = "max-height:190px;overflow-y:auto;display:flex;flex-direction:column;gap:6px;border:1px solid #e2e8f0;border-radius:10px;padding:8px;margin-bottom:12px;";

  let selected = motifs[0];
  const rows = [];

  motifs.forEach((label, idx) => {
    const item = document.createElement("button");
    item.type = "button";
    item.textContent = label;
    const active = idx === 0;
    item.style.cssText = active
      ? "text-align:left;padding:9px 12px;border-radius:8px;border:1px solid #fca5a5;background:#fef2f2;color:#b91c1c;font-weight:600;cursor:pointer;"
      : "text-align:left;padding:9px 12px;border-radius:8px;border:1px solid #e2e8f0;background:#fff;color:#1e293b;font-weight:500;cursor:pointer;";
    item.addEventListener("click", () => {
      selected = label;
      rows.forEach((r) => {
        r.style.border = "1px solid #e2e8f0";
        r.style.background = "#fff";
        r.style.color = "#1e293b";
        r.style.fontWeight = "500";
      });
      item.style.border = "1px solid #fca5a5";
      item.style.background = "#fef2f2";
      item.style.color = "#b91c1c";
      item.style.fontWeight = "600";
    });
    rows.push(item);
    list.appendChild(item);
  });

  const actions = document.createElement("div");
  actions.style.cssText = "display:flex;justify-content:flex-end;gap:8px;";

  const cancelBtn = document.createElement("button");
  cancelBtn.type = "button";
  cancelBtn.textContent = "Annuler";
  cancelBtn.style.cssText = "padding:8px 14px;border-radius:8px;border:1px solid #cbd5e1;background:#f8fafc;color:#334155;cursor:pointer;";
  cancelBtn.addEventListener("click", () => overlay.remove());

  const confirmBtn = document.createElement("button");
  confirmBtn.type = "button";
  confirmBtn.textContent = "Valider le retrait";
  confirmBtn.style.cssText = "padding:8px 14px;border-radius:8px;border:none;background:#dc2626;color:#fff;font-weight:600;cursor:pointer;";
  confirmBtn.addEventListener("click", () => {
    let motifFinal = selected;
    if (selected === "Autre motif (saisie libre)") {
      const libre = window.prompt("PrÃ©cisez le motif du retrait (obligatoire) :");
      if (!libre || !libre.trim()) return;
      motifFinal = libre.trim();
    }
    overlay.remove();
    if (typeof onRemoveMember === "function") onRemoveMember(x, motifFinal);
else if (typeof onRetirerMembre === "function") onRetirerMembre(x, motifFinal);
else {
  if (typeof archiverModule === "function") { archiverModule(x, motifFinal); }
}
  });

  actions.appendChild(cancelBtn);
  actions.appendChild(confirmBtn);
  box.appendChild(title);
  box.appendChild(subtitle);
  box.appendChild(list);
  box.appendChild(actions);
  overlay.appendChild(box);
  document.body.appendChild(overlay);
}}>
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
                          <strong>{r.nom}</strong> â€” <span>{r.motif}</span>
                          {r.detail ? ` (${r.detail})` : ''}
                          {r.detteMontant > 0 ? ` â€” Dette tracee : ${Number(r.detteMontant).toLocaleString()} ${deviseDefaut}` : ''} Ã¢â‚¬Â¢{' '}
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
                    ID Pass NumÃ©rique : {genererBadgeNumerique(membreSelectionne)}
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
                  <div style={{ marginTop: '12px', padding: '10px', borderRadius: '10px', background: '#fdf2f8', border: '1px solid #fbcfe8' }}>
                    <label style={{ display: 'block', fontSize: '12px', fontWeight: '800', color: '#be185d', marginBottom: '6px' }}>
                      Mot de passe initial du membre
                    </label>
                  </div>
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
      )}

      {superAdminOuvert && String(apiSession?.role || '').toLowerCase() === 'super_admin' && (
        <SuperAdmin
          api={API}
          headers={() => ({
            Authorization: `Bearer ${apiSession.accessToken}`,
            ...(apiSession.associationId ? { 'X-Association-ID': apiSession.associationId } : {}),
          })}
          onClose={() => setSuperAdminOuvert(false)}
          onCurrencyChanged={(associationId, currency) => {
            if (String(apiSession.associationId || '') === String(associationId || '')) {
              changerDeviseAccueil(currency);
            }
          }}
        />
      )}

      {demoOuvert && essaiGratuitActif && (
        <div
          role="presentation"
          onClick={(event) => {
            if (event.target === event.currentTarget) {
              setDemoOuvert(false);
              setDemoAgrandie(false);
            }
          }}
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 130,
            display: 'flex',
            alignItems: demoAgrandie ? 'stretch' : 'center',
            justifyContent: 'center',
            padding: demoAgrandie ? '10px' : '16px',
            background: 'rgba(15, 23, 42, 0.58)',
          }}
        >
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby="muziki-demo-title"
            style={{
              width: '100%',
              maxWidth: demoAgrandie ? 'none' : '780px',
              maxHeight: demoAgrandie ? 'none' : '88vh',
              overflowY: 'auto',
              boxSizing: 'border-box',
              borderRadius: demoAgrandie ? '6px' : '8px',
              border: '1px solid #cbd5e1',
              background: '#ffffff',
              boxShadow: '0 24px 70px rgba(15, 23, 42, 0.35)',
            }}
          >
            <div style={{ position: 'sticky', top: 0, zIndex: 2, display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '12px', padding: '14px 18px', borderBottom: '1px solid #e2e8f0', background: '#0f172a', color: '#ffffff' }}>
              <div>
                <p style={{ margin: 0, color: '#fbbf24', fontSize: '11px', fontWeight: '800' }}>OFFRE D'ESSAI</p>
                <h2 id="muziki-demo-title" style={{ margin: '2px 0 0', fontSize: '20px' }}>DÃ©mo Muziki Â· guide des fonctions</h2>
              </div>
              <div style={{ display: 'flex', gap: '7px', flexShrink: 0 }}>
                <button type="button" onClick={() => setDemoAgrandie((value) => !value)} style={{ padding: '7px 9px', border: '1px solid #64748b', borderRadius: '6px', background: '#1e293b', color: '#ffffff', cursor: 'pointer', fontWeight: '700' }}>
                  {demoAgrandie ? 'RÃ©duire' : 'Agrandir'}
                </button>
                <button type="button" aria-label="Fermer la dÃ©mo" onClick={() => { setDemoOuvert(false); setDemoAgrandie(false); }} style={{ padding: '7px 9px', border: '1px solid #64748b', borderRadius: '6px', background: '#ffffff', color: '#0f172a', cursor: 'pointer', fontWeight: '700' }}>
                  Fermer
                </button>
              </div>
            </div>

            <div style={{ padding: demoAgrandie ? '22px' : '18px' }}>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))', gap: '10px', marginBottom: '16px' }}>
                <div style={{ padding: '13px', border: '1px solid #a7f3d0', borderRadius: '6px', background: '#ecfdf5' }}>
                  <div style={{ color: '#047857', fontSize: '11px', fontWeight: '800' }}>OFFRE</div>
                  <div style={{ marginTop: '4px', color: '#064e3b', fontSize: '18px', fontWeight: '900' }}>30 jours d'essai gratuit</div>
                  <div style={{ marginTop: '4px', color: '#065f46', fontSize: '12px', fontWeight: '800' }}>
                    {MUZIKI_LEGAL_INFORMATION.subscriptionPriceLabel} aprÃ¨s l'essai
                  </div>
                </div>
                <div style={{ padding: '13px', border: '1px solid #fde68a', borderRadius: '6px', background: '#fffbeb' }}>
                  <div style={{ color: '#92400e', fontSize: '11px', fontWeight: '800' }}>TEMPS RESTANT</div>
                  <div style={{ marginTop: '4px', color: '#78350f', fontSize: '18px', fontWeight: '900' }}>{joursRestantsEssai} jour{joursRestantsEssai > 1 ? 's' : ''}</div>
                </div>
                <div style={{ padding: '13px', border: '1px solid #bfdbfe', borderRadius: '6px', background: '#eff6ff' }}>
                  <div style={{ color: '#1d4ed8', fontSize: '11px', fontWeight: '800' }}>STATUT</div>
                  <div style={{ marginTop: '4px', color: '#1e3a8a', fontSize: '18px', fontWeight: '900' }}>PÃ©riode d'essai active</div>
                </div>
              </div>

              <p style={{ margin: '0 0 16px', color: '#475569', fontSize: '13px', lineHeight: 1.55 }}>
                Fin de la gratuitÃ© : <strong>{new Date(finEssaiMs).toLocaleString('fr-FR', { dateStyle: 'long', timeStyle: 'short', timeZone: 'Europe/Paris' })} (Europe/Paris)</strong>.
                {' '}Ã€â‚¬ J+1, une pÃ©riode de grÃ¢ce de 7 jours s'applique jusqu'Ã   J+7 ; au-delÃ  , l'espace passe en mode consultation jusqu'Ã   rÃ©gularisation.
                {' '}<strong>{MUZIKI_LEGAL_INFORMATION.bankPartnerPackLabel}</strong>.
                Ce panneau est un guide de consultation : il n'insÃ¨re, ne simule et ne prÃ©-remplit aucune donnÃ©e dans Muziki ni dans la base.
              </p>

              <div style={{ display: 'grid', gridTemplateColumns: demoAgrandie ? 'repeat(2, minmax(0, 1fr))' : '1fr', gap: '12px' }}>
                <article style={{ border: '1px solid #fde68a', borderLeft: '5px solid #f59e0b', borderRadius: '6px', padding: '13px' }}>
                  <h3 style={{ margin: 0, color: '#92400e', fontSize: '15px' }}>PrÃ©sident</h3>
                  <p style={{ margin: '6px 0 0', color: '#475569', fontSize: '12px', lineHeight: 1.5 }}>Pilotage de l'association, paramÃ¨tres, rÃ´les, synthÃ¨se financiÃ¨re, rÃ©unions, ordre du jour et procÃ¨s-verbaux.</p>
                </article>
                <article style={{ border: '1px solid #a7f3d0', borderLeft: '5px solid #10b981', borderRadius: '6px', padding: '13px' }}>
                  <h3 style={{ margin: 0, color: '#047857', fontSize: '15px' }}>TrÃ©sorier</h3>
                  <p style={{ margin: '6px 0 0', color: '#475569', fontSize: '12px', lineHeight: 1.5 }}>Cotisations, dÃ©penses, prÃªts, comptes et rapports. Toute rectification de trÃ©sorerie exige un motif obligatoire et dÃ©clenche une notification automatique au PrÃ©sident.</p>
                </article>
                <article style={{ border: '1px solid #c7d2fe', borderLeft: '5px solid #6366f1', borderRadius: '6px', padding: '13px' }}>
                  <h3 style={{ margin: 0, color: '#4338ca', fontSize: '15px' }}>SecrÃ©taire</h3>
                  <p style={{ margin: '6px 0 0', color: '#475569', fontSize: '12px', lineHeight: 1.5 }}>Gestion des membres, des documents, des absences, des rÃ©unions, de l'ordre du jour et des procÃ¨s-verbaux.</p>
                </article>
                <article style={{ border: '1px solid #fbcfe8', borderLeft: '5px solid #ec4899', borderRadius: '6px', padding: '13px' }}>
                  <h3 style={{ margin: 0, color: '#be185d', fontSize: '15px' }}>Membre</h3>
                  <p style={{ margin: '6px 0 0', color: '#475569', fontSize: '12px', lineHeight: 1.5 }}>Suivi individuel des cotisations, prÃ©sences, activitÃ©s, documents publiÃ©s et demandes au bureau.</p>
                </article>
                <article style={{ gridColumn: '1 / -1', border: '1px solid #bae6fd', borderLeft: '5px solid #0ea5e9', borderRadius: '6px', padding: '13px' }}>
                  <h3 style={{ margin: 0, color: '#0369a1', fontSize: '15px' }}>Messagerie et alertes</h3>
                  <p style={{ margin: '6px 0 0', color: '#475569', fontSize: '12px', lineHeight: 1.5 }}>Les Ã©changes inter-modules et inter-membres restent isolÃ©s par association. Les nouveaux messages alimentent le bandeau dÃ©filant d'alertes, qui les rend visibles dans les espaces autorisÃ©s.</p>
                </article>
                <article style={{ gridColumn: '1 / -1', border: '1px solid #cbd5e1', borderLeft: '5px solid #334155', borderRadius: '6px', padding: '13px' }}>
                  <h3 style={{ margin: 0, color: '#334155', fontSize: '15px' }}>Mode Agrandir</h3>
                  <p style={{ margin: '6px 0 0', color: '#475569', fontSize: '12px', lineHeight: 1.5 }}>Le tableau financier du TrÃ©sorier propose les modes Agrandir et RÃ©duire pour faciliter la lecture des tableaux. Ce panneau DÃ©mo dispose aussi de ce contrÃ´le sans modifier vos donnÃ©es.</p>
                </article>
              </div>
            </div>
          </section>
        </div>
      )}

      {modalAcces && (
        <div
          role="presentation"
          onClick={(e) => e.target === e.currentTarget && fermerModalAcces()}
          style={{
            position: 'fixed',
            inset: 0,
            backgroundColor: 'rgba(15,23,42,0.45)',
            zIndex: 140,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '16px',
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="muziki-auth-title"
            style={{ ...cardStyle, width: '100%', maxWidth: '420px', maxHeight: '86vh', overflowY: 'auto', margin: 0 }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px' }}>
              <h2 id="muziki-auth-title" style={{ margin: 0, fontSize: '18px' }}>
                {modeAcces === 'oubli' ? 'Connexion - Inscription Â· Mot de passe oubliÃ©' : 'Connexion - Inscription'}
              </h2>
              <div style={{ display: 'flex', gap: '6px', alignItems: 'center' }}>
                <button
                  type="button"
                  onClick={fermerModalAcces}
                  aria-label="Fermer"
                  title="Fermer"
                  style={{ width: '32px', height: '32px', border: '1px solid #cbd5e1', borderRadius: '8px', background: '#f8fafc', padding: 0, cursor: 'pointer', fontSize: '18px', lineHeight: 1 }}
                >
                  Ã€â€”
                </button>
                <button type="button" onClick={fermerModalAcces} style={{ border: '1px solid #cbd5e1', borderRadius: '8px', background: '#f8fafc', padding: '5px 9px', cursor: 'pointer' }}>
                  Fermer
                </button>
              </div>
            </div>
            {destinationConnexion && (
              <p style={{ margin: '0 0 10px', padding: '8px 10px', borderRadius: 8, background: '#eff6ff', color: '#1e3a8a', fontSize: 12, fontWeight: 700 }}>
                Module demandÃ© : {String(destinationConnexion[0] || '').charAt(0).toUpperCase() + String(destinationConnexion[0] || '').slice(1)}
              </p>
            )}
            <div style={{ display: 'flex', gap: '6px', marginBottom: '14px' }}>
              <button type="button" onClick={() => { setModeAcces('connexion'); setLoginFeedback(''); }} style={{ ...btnPrimary(modeAcces === 'connexion' ? '#0f766e' : '#e2e8f0'), color: modeAcces === 'connexion' ? '#fff' : '#334155', flex: 1, marginBottom: 0, padding: '8px' }}>Connexion</button>
              <button type="button" onClick={() => { setModeAcces('inscription'); setLoginFeedback(''); }} style={{ ...btnPrimary(modeAcces === 'inscription' ? '#0f766e' : '#e2e8f0'), color: modeAcces === 'inscription' ? '#fff' : '#334155', flex: 1, marginBottom: 0, padding: '8px' }}>Inscription</button>
            </div>
            {modeAcces === 'inscription' && (
              <div style={{ marginBottom: '12px', padding: '10px', borderRadius: '8px', border: '1px solid #a7f3d0', background: '#f0fdf4', color: '#065f46', fontSize: '12px', lineHeight: 1.45 }}>
                <strong>30 jours d'essai gratuit.</strong> Puis <strong>{MUZIKI_LEGAL_INFORMATION.subscriptionPriceLabel}</strong>.
                {' '}PÃ©riode de grÃ¢ce de J+1 Ã   J+7, puis mode consultation au-delÃ   jusqu'Ã   rÃ©gularisation.
                {' '}<strong>{MUZIKI_LEGAL_INFORMATION.bankPartnerPackLabel}</strong>.
              </div>
            )}
            {modeAcces === 'renouvellement' ? (
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  if (!resetToken) {
                    setLoginFeedback('Lien de renouvellement invalide ou expirÃ©.');
                    return;
                  }
                  if (loginPassword.length < 8 || !/[A-Z]/.test(loginPassword) || !/[a-z]/.test(loginPassword) || !/[0-9]/.test(loginPassword)) {
                    setLoginFeedback('8 caractÃ¨res minimum avec majuscule, minuscule et chiffre.');
                    return;
                  }
                  if (loginPassword !== resetPasswordConfirm) {
                    setLoginFeedback('Les deux mots de passe ne correspondent pas.');
                    return;
                  }
                  setLoginFeedback('Mise Ã  jour du mot de passeâ€¦');
                  try {
                    const res = await fetch('/api/auth/reset-password', {
                      method: 'POST',
                      headers: { 'Content-Type': 'application/json' },
                      body: JSON.stringify({ token: resetToken, password: loginPassword }),
                    });
                    const data = await res.json().catch(() => ({}));
                    if (!res.ok) {
                      setLoginFeedback(data.message || 'Lien invalide ou expirÃ©.');
                      return;
                    }
                    setResetToken('');
                    setLoginPassword('');
                    setResetPasswordConfirm('');
                    setModeAcces('connexion');
                    setLoginFeedback(data.message || 'Mot de passe mis Ã  jour. Vous pouvez vous connecter.');
                  } catch (error) {
                    setLoginFeedback(error.message || 'Erreur rÃ©seau lors du renouvellement.');
                  }
                }}
              >
                <p style={{ margin: '0 0 10px', fontSize: '12px', lineHeight: 1.5, color: '#64748b' }}>
                  Choisissez votre nouveau mot de passe pour le compte Muziki.
                </p>
                <label style={{ display: 'block', fontSize: '12px', fontWeight: '700', marginBottom: '8px' }}>
                  Nouveau mot de passe
                  <input type="password" value={loginPassword} onChange={(e) => setLoginPassword(e.target.value)} required style={inputStyle} />
                </label>
                <label style={{ display: 'block', fontSize: '12px', fontWeight: '700', marginBottom: '8px' }}>
                  Confirmer le mot de passe
                  <input type="password" value={resetPasswordConfirm} onChange={(e) => setResetPasswordConfirm(e.target.value)} required style={inputStyle} />
                </label>
                {loginFeedback && <p style={{ fontSize: '12px', color: '#334155' }}>{loginFeedback}</p>}
                <button type="submit" style={btnPrimary('#0f766e')}>Enregistrer le nouveau mot de passe</button>
                <button type="button" onClick={() => { setModeAcces('connexion'); setLoginFeedback(''); }} style={{ ...btnPrimary('#e2e8f0'), color: '#334155' }}>Retour Ã  la connexion</button>
              </form>
            ) : modeAcces === 'oubli' ? (
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  const email = loginId.trim().toLowerCase();
                  if (!email) {
                    setLoginFeedback('Saisissez votre adresse e-mail.');
                    return;
                  }
                  setLoginFeedback('Demande de rÃ©initialisation en coursÃ¢â‚¬Â¦');
                  try {
                    const result = await apiForgotPassword(email);
                    setLoginFeedback(result.message || 'Si ce compte existe, un e-mail de rÃ©initialisation a Ã©tÃ© envoyÃ©.');
                  } catch (error) {
                    setLoginFeedback(error.message || 'RÃ©initialisation temporairement indisponible. Contactez le support.');
                  }
                }}
              >
                <p style={{ margin: '0 0 10px', fontSize: '12px', lineHeight: 1.5, color: '#64748b' }}>
                  Saisissez â€™adresse e-mail du compte. Un lien de renouvellement vous sera envoyÃ© si le compte existe.
                </p>
                <label style={{ display: 'block', fontSize: '12px', fontWeight: '700', marginBottom: '8px' }}>
                  Adresse e-mail
                  <input type="email" value={loginId} onChange={(e) => setLoginId(e.target.value)} required style={inputStyle} />
                </label>
                {loginFeedback && <p style={{ fontSize: '12px', color: '#334155' }}>{loginFeedback}</p>}
                <button type="submit" style={btnPrimary('#0f766e')}>Envoyer le lien de rÃ©initialisation</button>
                <button type="button" onClick={() => { setModeAcces('connexion'); setLoginFeedback(''); }} style={{ ...btnPrimary('#e2e8f0'), color: '#334155' }}>Retour Ã   la connexion</button>
              </form>
            ) : modeAcces === 'inscription' ? (
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  const email = signupEmail.trim().toLowerCase();
                  if (!signupFirstName.trim() || !signupLastName.trim() || !email || !signupPassword) {
                    setLoginFeedback('Nom, prÃ©nom, adresse e-mail et mot de passe sont requis.');
                    return;
                  }
                  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
                    setLoginFeedback('Adresse e-mail invalide.');
                    return;
                  }
                  setLoginFeedback('CrÃ©ation du compte en coursÃ¢â‚¬Â¦');
                  try {
                    const result = await apiSignup({
                      email,
                      password: signupPassword,
                      firstName: signupFirstName.trim(),
                      lastName: signupLastName.trim(),
                      role: signupRole,
                      associationName: signupAssociation.trim(),
                    });
                    if (result.accessToken) {
                      const normalizedSession = { ...result, loginId: email, role: result.role || signupRole };
                      setApiSession(normalizedSession);
                      setLoginPassword('');
                      setSignupPassword('');
                      setDestinationConnexion(null);
                      const destination = getAuthenticatedDashboardRoute(normalizedSession);
                      await chargerDonnees(normalizedSession);
                      if (destination) {
                        setHistorique([{ vue: destination[0], sousPage: destination[1] }]);
                        setIndexHist(0);
                        setMembreSelectionne(null);
                      }
                      setModalAcces(null);
                      nettoyerParametresEntreeAuth();
                      showToast(normalizedSession.associationName ? `Compte crÃ©Ã© et connectÃ© Ã   ${normalizedSession.associationName}` : 'Compte crÃ©Ã©. Session ouverte.');
                      return;
                    }
                    setLoginFeedback('Inscription crÃ©Ã©e. VÃ©rifiez votre e-mail si une validation est demandÃ©e.');
                    setModeAcces('connexion');
                    setLoginId(email);
                    setLoginPassword(signupPassword);
                    setSignupPassword('');
                  } catch (error) {
                    if (error.status === 409) {
                      setLoginFeedback(error.message);
                      return;
                    }
                    if (error.status) {
                      setLoginFeedback(error.message);
                      return;
                    }
                    setLoginFeedback('API momentanÃ©ment indisponible. Aucune inscription locale nâ€™a Ã©tÃ© crÃ©Ã©e.');
                  }
                }}
              >
                <label style={{ display: 'block', fontSize: '12px', fontWeight: '700', marginBottom: '8px' }}>
                  PrÃ©nom
                  <input type="text" value={signupFirstName} onChange={(e) => setSignupFirstName(e.target.value)} required style={inputStyle} />
                </label>
                <label style={{ display: 'block', fontSize: '12px', fontWeight: '700', marginBottom: '8px' }}>
                  Nom
                  <input type="text" value={signupLastName} onChange={(e) => setSignupLastName(e.target.value)} required style={inputStyle} />
                </label>
                <label style={{ display: 'block', fontSize: '12px', fontWeight: '700', marginBottom: '8px' }}>
                  Adresse e-mail
                  <input type="email" value={signupEmail} onChange={(e) => setSignupEmail(e.target.value)} required style={inputStyle} />
                </label>
                <div style={{ display: 'block', fontSize: '12px', fontWeight: '700', marginBottom: '8px' }}>
                  <label htmlFor="signup-password">Mot de passe</label>
                  <PasswordInput id="signup-password" value={signupPassword} onChange={(e) => setSignupPassword(e.target.value)} autoComplete="new-password" required style={inputStyle} />
                </div>
                <label style={{ display: 'block', fontSize: '12px', fontWeight: '700', marginBottom: '8px' }}>
                  RÃ´le
                  <select value={signupRole} onChange={(e) => setSignupRole(e.target.value)} style={inputStyle}>
                    <option value="president">PrÃ©sident</option>
                    <option value="tresorier">TrÃ©sorier</option>
                    <option value="secretaire">SecrÃ©taire</option>
                    <option value="membre">Membre</option>
                  </select>
                </label>
                <label style={{ display: 'block', fontSize: '12px', fontWeight: '700', marginBottom: '8px' }}>
                  Association (optionnel)
                  <input type="text" value={signupAssociation} onChange={(e) => setSignupAssociation(e.target.value)} style={inputStyle} />
                </label>
                {loginFeedback && <p style={{ fontSize: '12px', color: '#334155' }}>{loginFeedback}</p>}
                <button type="submit" style={btnPrimary('#0f766e')}>CrÃ©er mon compte</button>
              </form>
            ) : (
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  const email = loginId.trim().toLowerCase();
                  if (!email || !loginPassword) {
                    setLoginFeedback('Adresse e-mail et mot de passe requis.');
                    return;
                  }
                  try {
                    const session = await apiLoginWithEmail(email, loginPassword);
                    const normalizedSession =
                      email === 'langevincom@gmail.com'
                        ? { ...session, role: 'super_admin' }
                        : session;
                    if (normalizedSession.role === 'super_admin' && !normalizedSession.associationName) {
                      normalizedSession.associationName = '';
                    }
                    if (normalizedSession.role === 'super_admin') {
                      appliquerSessionApi(normalizedSession);
                    }
                    setApiSession(normalizedSession);
                    setLoginFeedback(normalizedSession.accessToken ? 'Connexion rÃ©ussie.' : 'Session ouverte.');
                    setLoginPassword('');
                    const role = String(normalizedSession.role || '').toLowerCase();
                    const destination = getAuthenticatedDashboardRoute(normalizedSession);
                    if (['membre', 'member'].includes(role)) {
                      setMemberSession({ id: normalizedSession.userId || email, nom: email, email });
                    }
                    await chargerDonnees(normalizedSession);
                    if (destination) {
                      const nextHistory = [{ vue: destination[0], sousPage: destination[1] }];
                      setHistorique(nextHistory);
                      setIndexHist(0);
                      setMembreSelectionne(null);
                    }
                    nettoyerParametresEntreeAuth();
                    setDestinationConnexion(null);
                    setModalAcces(null);
                    showToast(normalizedSession.associationName ? `ConnectÃ© Ã   ${normalizedSession.associationName}` : 'Connexion rÃ©ussie.');
                    return;
                  } catch (error) {
                    if (error.status === 401) {
                      setLoginFeedback('Adresse e-mail ou mot de passe incorrect.');
                      return;
                    }
                    if (error.status) {
                      setLoginFeedback(error.message);
                      return;
                    }
                    setLoginFeedback(
                      API
                        ? `API indisponible sur ${API}. Connexion impossible ; aucune session locale nâ€™est disponible.`
                        : 'VITE_API_URL est absent du build. Connexion impossible ; aucune session locale nâ€™est disponible.',
                    );
                  }
                }}
              >
                <label style={{ display: 'block', fontSize: '12px', fontWeight: '700', marginBottom: '8px' }}>
                  Adresse e-mail
                  <input type="email" value={loginId} onChange={(e) => setLoginId(e.target.value)} required style={inputStyle} />
                </label>
                <div style={{ display: 'block', fontSize: '12px', fontWeight: '700', marginBottom: '8px' }}>
                  <label htmlFor="login-password">Mot de passe</label>
                  <PasswordInput id="login-password" value={loginPassword} onChange={(e) => setLoginPassword(e.target.value)} autoComplete="current-password" required style={inputStyle} />
                </div>
                <button
                  type="button"
                  onClick={() => { setModeAcces('oubli'); setLoginFeedback(''); }}
                  style={{ border: 0, background: 'transparent', color: '#0f766e', fontWeight: '700', padding: 0, margin: '0 0 12px', cursor: 'pointer' }}
                >
                  Jâ€™ai oubliÃ© mon mot de passe
                </button>
                {loginFeedback && <p style={{ fontSize: '12px', color: '#334155' }}>{loginFeedback}</p>}
                <button type="submit" style={btnPrimary('#0f766e')}>Se connecter</button>
              </form>
            )}
          </div>
        </div>
      )}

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
            zIndex: 10050,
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
              placeholder="Matricule"
              value={formEdit.matricule}
              onChange={(e) => setFormEdit({ ...formEdit, matricule: e.target.value })}
              style={inputStyle}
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
              Pass NumÃ©rique : {genererBadgeNumerique(membreAContacter)}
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
            <h2 style={{ margin: '0 0 8px 0', fontSize: '17px' }}>Rapport financier â€” {titreReunion}</h2>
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
              padding: '24px',
              width: '100%',
              maxWidth: '920px',
              maxHeight: '88vh',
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
                Acces application disponible
              </span>
              <a
                href={NOTICE_PDF_URL}
                download="Notice_Utilisation_Muziki.pdf"
                target="_blank"
                rel="noopener noreferrer"
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  minHeight: '34px',
                  padding: '8px 12px',
                  borderRadius: '8px',
                  background: 'var(--muziki-accent)',
                  color: 'var(--muziki-on-accent)',
                  border: '1px solid var(--muziki-accent-strong)',
                  fontSize: '12px',
                  fontWeight: '800',
                  textDecoration: 'none',
                  whiteSpace: 'nowrap',
                  cursor: 'pointer',
                }}
              >
                TÃ©lÃ©charger la notice PDF
              </a>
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
                onClick={() => setOngletSupport('association')}
                style={{
                  flex: 1,
                  padding: '8px',
                  borderRadius: '8px',
                  border: 'none',
                  backgroundColor: ongletSupport === 'association' ? '#1e293b' : '#f1f5f9',
                  color: ongletSupport === 'association' ? 'white' : '#334155',
                  fontSize: '12px',
                  fontWeight: '700',
                  cursor: 'pointer',
                }}
              >
                Association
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

            {ongletSupport === 'association' && (
              <AssociationMessaging
                apiUrl={API}
                associationId={apiSession?.associationId}
                role={apiSession?.role}
                userId={apiSession?.userId}
                userName={apiSession?.loginId || apiSession?.associationName || 'Utilisateur'}
                members={membres}
                openChannel={messageAlertTarget.channel}
                openMessageId={messageAlertTarget.messageId}
              />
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
      {/* muziki-modal-motifs-react */}
      {motifModalMember && (
        <div
          onClick={() => setMotifModalMember(null)}
          style={{
            position: "fixed",
            inset: 0,
            background: "rgba(15, 23, 42, 0.55)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            zIndex: 2147483647,
            padding: 16
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              width: "100%",
              maxWidth: 420,
              background: "#ffffff",
              borderRadius: 14,
              padding: 18,
              boxShadow: "0 20px 50px rgba(0, 0, 0, 0.35)"
            }}
          >
            <h3 style={{ margin: "0 0 6px", fontSize: 17, color: "#0f172a" }}>
              Motif du retrait
            </h3>
            <p style={{ margin: "0 0 12px", fontSize: 13, color: "#475569" }}>
              Membre : <strong>{motifModalMember.nom || motifModalMember.name || [motifModalMember.prenom, motifModalMember.nomFamille].filter(Boolean).join(" ") || "Membre"}</strong> â€” faites dÃ©filer et choisissez un motif :
            </p>
            <div
              style={{
                maxHeight: 195,
                overflowY: "auto",
                display: "flex",
                flexDirection: "column",
                gap: 6,
                border: "1px solid #e2e8f0",
                borderRadius: 10,
                padding: 8,
                marginBottom: 12
              }}
            >
              {[
                "DÃ©mission",
                "Radiation",
                "DÃ©cÃ¨s",
                "Suspension",
                "DÃ©part / dÃ©mÃ©nagement",
                "Doublon de fiche",
                "Non-renouvellement / inactivitÃ©",
                "Autre motif (saisie libre)"
              ].map((mLabel) => {
                const actif = motifChoisi === mLabel;
                return (
                  <button
                    key={mLabel}
                    type="button"
                    onClick={() => setMotifChoisi(mLabel)}
                    style={{
                      textAlign: "left",
                      padding: "9px 12px",
                      borderRadius: 8,
                      border: actif ? "1px solid #fca5a5" : "1px solid #e2e8f0",
                      background: actif ? "#fef2f2" : "#ffffff",
                      color: actif ? "#b91c1c" : "#1e293b",
                      fontWeight: actif ? 700 : 500,
                      cursor: "pointer"
                    }}
                  >
                    {mLabel}
                  </button>
                );
              })}
            </div>
            {motifChoisi === "Autre motif (saisie libre)" && (
              <input
                type="text"
                value={motifAutreTexte}
                onChange={(e) => setMotifAutreTexte(e.target.value)}
                placeholder="PrÃ©cisez le motif du retrait..."
                style={{
                  width: "100%",
                  padding: "8px 10px",
                  borderRadius: 8,
                  border: "1px solid #cbd5e1",
                  marginBottom: 12,
                  boxSizing: "border-box"
                }}
              />
            )}
            <div style={{ display: "flex", justifyContent: "flex-end", gap: 8 }}>
              <button
                type="button"
                onClick={() => setMotifModalMember(null)}
                style={{
                  padding: "8px 14px",
                  borderRadius: 8,
                  border: "1px solid #cbd5e1",
                  background: "#f8fafc",
                  color: "#334155",
                  cursor: "pointer"
                }}
              >
                Annuler
              </button>
              <button
                type="button"
                onClick={() => {
                  const finalMotif = motifChoisi === "Autre motif (saisie libre)"
                    ? motifAutreTexte.trim()
                    : motifChoisi;
                  if (!finalMotif) return;
                  const cible = motifModalMember;
                  setMotifModalMember(null);
                  const archiveEntry = {
                    ...cible,
                    motifRetrait: finalMotif,
                    dateRetrait: new Date().toISOString()
                  };
                  if (typeof setMembresRetires === "function") {
                    setMembresRetires((prev) => Array.isArray(prev) ? [archiveEntry, ...prev] : [archiveEntry]);
                  }
                  if (typeof setMembres === "function") {
                    setMembres((prev) => Array.isArray(prev) ? prev.filter((item) => !(item === cible || (item && cible.id && item.id === cible.id))) : prev);
                  }
                  if (typeof showToast === "function") showToast("Membre retirÃ© (" + finalMotif + ")");
                }}
                style={{
                  padding: "8px 14px",
                  borderRadius: 8,
                  border: "none",
                  background: "#dc2626",
                  color: "#ffffff",
                  fontWeight: 600,
                  cursor: "pointer"
                }}
              >
                Valider le retrait
              </button>
            </div>
          </div>
        </div>
      )}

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
            <h2 style={{ margin: '0 0 6px 0', fontSize: '18px' }}>Muziki â€” Etat financier</h2>
            <p style={{ margin: '0 0 12px 0', fontSize: '14px', fontWeight: '700' }}>{etatFinancierMembre.nom}</p>
            <p style={{ margin: '4px 0', fontSize: '13px' }}>
              Statut : <strong>{etatFinancierMembre.statut === 'paye' ? 'A JOUR' : 'NON A JOUR'}</strong>
            </p>
            <p style={{ margin: '4px 0', fontSize: '13px' }}>
              Cotisations totales versees :{' '}
              <strong>{formaterMonnaie(etatFinancierMembre._totalCotise, deviseDefaut)}</strong>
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
              <strong>{formaterMonnaie((typeof getTotalPretsDuMembre === "function" ? getTotalPretsDuMembre : (() => 0))(etatFinancierMembre.nom), deviseDefaut)}</strong>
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
              MUZIKI â€” {(docApercuImpression.type_doc || '').toUpperCase()}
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
                  ALERTE : PRET / DETTE EN COURS ({formaterMonnaie(totalDetteMembreRetrait, deviseDefaut)})
                </p>
                <p style={{ margin: '0 0 8px 0', fontSize: '11px', color: '#7f1d1d', lineHeight: 1.4 }}>
                  Ce membre a {pretsMembreRetrait.length} engagement(s) financier(s) non soldÃ©(s) :
                </p>
                {pretsMembreRetrait.map((p, idxP) => (
                  <p key={p.id || idxP} style={{ margin: '0 0 4px 0', fontSize: '11px', fontWeight: '700', color: '#991b1b' }}>
                    Ã¢â‚¬Â¢ {formaterMonnaie(p.montant, deviseDefaut)} â€” {p.motif || 'Pret / dette'}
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

      {!afficherVitrine && (
      <footer
        className="muziki-footer"
        style={{
          position: 'fixed',
          bottom: 0,
          left: 0,
          right: 0,
          backgroundColor: 'rgba(248, 250, 252, 0.94)',
          borderTop: '1px solid #e2e8f0',
          padding: '7px 14px calc(7px + env(safe-area-inset-bottom))',
          display: 'grid',
          gridTemplateColumns: 'minmax(0, 1fr) auto minmax(0, 1fr)',
          alignItems: 'center',
          gap: '10px',
          boxSizing: 'border-box',
          minHeight: '46px',
          backdropFilter: 'blur(8px)',
          zIndex: 20,
        }}
      >
        <button
          type="button"
          className="muziki-footer-legal"
          onClick={() => setMentionsLegalesOuvertes(true)}
          style={{
            justifySelf: "start",
            border: "none",
            background: "transparent",
            color: "var(--muziki-muted)",
            padding: "4px 6px",
            fontSize: "10px",
            textDecoration: "underline",
            textUnderlineOffset: "3px",
            cursor: "pointer",
            fontWeight: "700",
          }}
        >
          Mentions lÃ©gales
        </button>
        <button
          type="button"
          className="muziki-footer-support"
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
        <button
          type="button"
          className="muziki-footer-admin"
          title="Administration"
          onClick={() => {}}
          style={{
            justifySelf: 'end',
            fontSize: '9px',
            color: '#64748b',
            padding: '4px 7px',
            border: 'none',
            background: 'transparent',
            cursor: 'pointer',
            fontWeight: '600',
          }}
        >
          Administration
        </button>
      </footer>
      )}

      {correctionModal && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            backgroundColor: 'rgba(15, 23, 42, 0.55)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 10000,
            padding: '16px',
          }}
        >
          <form
            onSubmit={rectifierTresorerie}
            style={{ ...cardStyle, width: '100%', maxWidth: '420px', backgroundColor: '#ffffff', margin: 0 }}
          >
            <h2 style={{ margin: '0 0 6px', fontSize: 18, color: '#7c2d12' }}>Rectification de trÃ©sorerie</h2>
            <p style={{ margin: '0 0 12px', color: '#64748b', fontSize: 12 }}>
              {correctionModal.label} Â· valeur actuelle :{' '}
              <strong>{formaterMonnaie(correctionModal.beforeAmount, deviseDefaut)}</strong>
            </p>
            <label style={{ display: 'block', fontSize: 12, fontWeight: 800, color: '#334155', marginBottom: 4 }}>
              OpÃ©ration
            </label>
            <div style={{ display: 'flex', gap: 8, marginBottom: 10 }}>
              <button
                type="button"
                onClick={() => setCorrectionModal((current) => ({ ...current, operation: 'add' }))}
                style={{ flex: 1, padding: '9px 10px', borderRadius: 8, border: '1px solid #15803d', background: correctionModal.operation === 'add' ? '#15803d' : '#f0fdf4', color: correctionModal.operation === 'add' ? '#fff' : '#166534', fontWeight: 800, cursor: 'pointer' }}
              >
                Ajouter (+)
              </button>
              <button
                type="button"
                onClick={() => setCorrectionModal((current) => ({ ...current, operation: 'remove' }))}
                style={{ flex: 1, padding: '9px 10px', borderRadius: 8, border: '1px solid #b91c1c', background: correctionModal.operation === 'remove' ? '#b91c1c' : '#fef2f2', color: correctionModal.operation === 'remove' ? '#fff' : '#991b1b', fontWeight: 800, cursor: 'pointer' }}
              >
                Retirer (-)
              </button>
            </div>
            <label style={{ display: 'block', fontSize: 12, fontWeight: 800, color: '#334155', marginBottom: 4 }}>
              Montant Ã   {correctionModal.operation === 'remove' ? 'retirer' : 'ajouter'} ({deviseDefaut})
            </label>
            <input
              type="number"
              min="0.01"
              step="0.01"
              required
              value={correctionModal.amount}
              onChange={(event) => setCorrectionModal((current) => ({ ...current, amount: event.target.value }))}
              style={inputStyle}
            />
            <label style={{ display: 'block', fontSize: 12, fontWeight: 800, color: '#334155', marginBottom: 4 }}>
              Motif obligatoire
            </label>
            <textarea
              required
              minLength={3}
              maxLength={500}
              value={correctionModal.reason}
              onChange={(event) => setCorrectionModal((current) => ({ ...current, reason: event.target.value }))}
              placeholder="Expliquez la raison de la rectification"
              style={{ ...inputStyle, minHeight: 90, resize: 'vertical' }}
            />
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
              <button
                type="button"
                onClick={() => setCorrectionModal(null)}
                style={{ padding: '8px 12px', borderRadius: 8, border: '1px solid #cbd5e1', background: '#fff', color: '#334155', fontWeight: 700, cursor: 'pointer' }}
              >
                Annuler
              </button>
              <button
                type="submit"
                disabled={String(correctionModal.reason || "").trim().length < 10}
                style={{ padding: '8px 14px', borderRadius: 8, border: 0, background: '#b45309', color: '#fff', fontWeight: 800, cursor: 'pointer' }}
              >
                Enregistrer et notifier le PrÃ©sident
              </button>
            </div>
          </form>
        </div>
      )}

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
            <label style={{ display: 'block', fontSize: '12px', fontWeight: '600', color: '#334155', marginBottom: '4px' }}>Mode de rÃ¨glement</label>
            <select value={encaissementModal.mode || 'especes'} onChange={(e) => setEncaissementModal((prev) => ({ ...prev, mode: e.target.value }))} style={{ ...inputStyle, marginBottom: '10px' }}>
              <option value="especes">EspÃ¨ces</option>
              <option value="cheque">ChÃ¨que</option>
              <option value="virement">Virement</option>
              <option value="carte">Carte</option>
              <option value="mobile">Paiement mobile</option>
              <option value="autre">Autre</option>
            </select>
            <label style={{ display: 'block', fontSize: '12px', fontWeight: '600', color: '#334155', marginBottom: '4px' }}>
              Compte bancaire cible
            </label>
            <select
              value={encaissementModal.bankAccountCode || 'compte_courant'}
              onChange={(e) => setEncaissementModal((prev) => ({ ...prev, bankAccountCode: e.target.value }))}
              style={{ ...inputStyle, marginBottom: '10px' }}
            >
              <option value="compte_courant">Compte courant / chÃ¨que</option>
              <option value="compte_epargne">Compte Ã©pargne</option>
            </select>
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
              RÃ©fÃ©rence / contexte
            </label>
            <select
              required
              value={encaissementModal.paymentContext || 'Cotisation mensuelle'}
              onChange={(e) => {
                const context = e.target.value;
                const type = {
                  'Cotisation mensuelle': 'mensuelle',
                  'Cotisation exceptionnelle': 'exceptionnelle',
                  "Caisse d'activitÃ© / Ã‰vÃ©nement": 'activite',
                  'Remboursement prÃªt / dette': 'remboursement',
                  "AdhÃ©sion / Droit d'entrÃ©e": 'adhesion',
                  'Autre (prÃ©ciser)': 'autre',
                }[context];
                setEncaissementModal((prev) => ({ ...prev, paymentContext: context, paymentContextType: type }));
              }}
              style={{ ...inputStyle, marginBottom: '10px' }}
            >
              <option>Cotisation mensuelle</option>
              <option>Cotisation exceptionnelle</option>
              <option>Caisse d'activitÃ© / Ã‰vÃ©nement</option>
              <option>Remboursement prÃªt / dette</option>
              <option>AdhÃ©sion / Droit d'entrÃ©e</option>
              <option>Autre (prÃ©ciser)</option>
            </select>
            {encaissementModal.paymentContext === 'Autre (prÃ©ciser)' && (
              <input
                required
                maxLength={255}
                value={encaissementModal.paymentContextDetail || ''}
                onChange={(e) => setEncaissementModal((prev) => ({ ...prev, paymentContextDetail: e.target.value }))}
                placeholder="PrÃ©cisez le contexte *"
                style={{ ...inputStyle, marginBottom: '10px' }}
              />
            )}
            {encaissementModal.mode === 'cheque' && (
              <>
                <label style={{ display: 'block', fontSize: 12, fontWeight: 700, color: '#334155', marginBottom: 4 }}>NumÃ©ro de chÃ¨que *</label>
                <input required value={encaissementModal.chequeNumber || ''} onChange={(e) => setEncaissementModal((prev) => ({ ...prev, chequeNumber: e.target.value }))} style={{ ...inputStyle, marginBottom: 8 }} />
                <label style={{ display: 'block', fontSize: 12, fontWeight: 700, color: '#334155', marginBottom: 4 }}>Banque Ã©mettrice *</label>
                <input required value={encaissementModal.bankName || ''} onChange={(e) => setEncaissementModal((prev) => ({ ...prev, bankName: e.target.value }))} style={{ ...inputStyle, marginBottom: 8 }} />
                <label style={{ display: 'block', fontSize: 12, fontWeight: 700, color: '#334155', marginBottom: 4 }}>Titulaire *</label>
                <input required value={encaissementModal.chequeHolder || ''} onChange={(e) => setEncaissementModal((prev) => ({ ...prev, chequeHolder: e.target.value }))} style={{ ...inputStyle, marginBottom: 8 }} />
                <label style={{ display: 'block', fontSize: 12, fontWeight: 700, color: '#334155', marginBottom: 4 }}>Date du chÃ¨que *</label>
                <input type="date" required value={encaissementModal.chequeDate || ''} onChange={(e) => setEncaissementModal((prev) => ({ ...prev, chequeDate: e.target.value }))} style={{ ...inputStyle, marginBottom: 10 }} />
              </>
            )}
            <label style={{ display: 'block', fontSize: '12px', fontWeight: '600', color: '#334155', marginBottom: '4px' }}>
              Date et heure de l'encaissement
            </label>
            <input
              type="datetime-local"
              required
              value={encaissementModal.encaissementAt || ''}
              onChange={(e) => {
                const value = e.target.value;
                setEncaissementModal((prev) => ({
                  ...prev,
                  encaissementAt: value,
                  annee: value ? new Date(value).getFullYear() : prev.annee,
                }));
              }}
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
                onClick={async () => {
                  const montantNum = Number(encaissementModal.montant);
                  if (!montantNum || montantNum <= 0) {
                    showToast('Entrez une somme valide');
                    return;
                  }
                  if (!encaissementModal.encaissementAt || Number.isNaN(new Date(encaissementModal.encaissementAt).getTime())) {
                    showToast("La date et l'heure d'encaissement sont obligatoires.");
                    return;
                  }
                  if (
                    encaissementModal.paymentContext === 'Autre (prÃ©ciser)'
                    && !String(encaissementModal.paymentContextDetail || '').trim()
                  ) {
                    showToast('PrÃ©cisez le contexte personnalisÃ©.');
                    return;
                  }
                  if (encaissementModal.mode === 'cheque' && (
                    !String(encaissementModal.chequeNumber || '').trim()
                    || !String(encaissementModal.bankName || '').trim()
                    || !String(encaissementModal.chequeHolder || '').trim()
                    || !String(encaissementModal.chequeDate || '').trim()
                  )) {
                    showToast('NumÃ©ro, banque, titulaire et date du chÃ¨que sont obligatoires.');
                    return;
                  }
                  const anneeNum = Number(encaissementModal.annee) || new Date().getFullYear();
                  const enregistre = await validerPaiement(
                    encaissementModal.membreId,
                    encaissementModal.membreNom,
                    encaissementModal.mode || 'especes',
                    montantNum,
                    anneeNum,
                    encaissementModal,
                  );
                  if (!enregistre) return;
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

  const FAQ_LIST = [{"q":"1. Comment configurer mon association ?","a":"Renseignez les informations de votre association, la cotisation, la devise et le pays lors de l'installation."},{"q":"2. A quoi sert le role President ?","a":"Il donne la vue d'ensemble de l'association, des decisions et de la Tresorerie Predictive."},{"q":"3. A quoi sert le role Tresorier / Tresorerie ?","a":"Il gere les cotisations, depenses, prets, soldes et la Tresorerie Predictive."},{"q":"4. A quoi sert le role Secretaire ?","a":"Il centralise les comptes rendus, convocations, documents et suivi administratif."},{"q":"5. Ou s'affiche la Tresorerie Predictive ?","a":"Uniquement dans President et Tresorerie, jamais sur l'accueil ni dans Secretaire."},{"q":"6. Pourquoi les boutons changent-ils de couleur ?","a":"Ils prennent automatiquement les couleurs du drapeau du pays d'installation."},{"q":"7. Ou sont conservees les donnees ?","a":"Les parametres et donnees sont persistes localement et synchronises selon la configuration."},{"q":"8. Les donnees sont-elles conservees ?","a":"Les parametres et donnees sont persistes localement et synchronises selon la configuration."},{"q":"9. L'interface est-elle adaptee au mobile ?","a":"Oui : boutons larges, textes centres et tiroir d'aide adapte au telephone."},{"q":"10. Comment contacter le support ?","a":"Ouvrez Aide et Support puis choisissez Chat, FAQ ou Messagerie."}];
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
    if (q.includes("tresor") || q.includes("trÃ©sor") || q.includes("predict") || q.includes("radar")) {
      return "La Tresorerie Predictive projette l'evolution financiere sur 30 jours. Elle est reservee aux espaces President et Tresorerie.";
    }
    if (q.includes("cotis") || q.includes("montant") || q.includes("retard") || q.includes("paiement")) {
      return "Les cotisations et suivis financiers se gerent dans l'espace Tresorerie selon la devise et les regles de votre association.";
    }
    if (q.includes("role") || q.includes("president") || q.includes("prÃ©sident") || q.includes("secretaire") || q.includes("secrÃ©taire")) {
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
    card.style.cssText = "width:94vw;max-width:920px;max-height:88vh;background:#ffffff;color:#0f172a;border-radius:18px;overflow:hidden;display:flex;flex-direction:column;box-shadow:0 20px 45px rgba(0,0,0,0.35);font-family:system-ui,sans-serif;";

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
          norm === "president" || norm === "prÃ©sident" ||
          norm === "tresorier" || norm === "trÃ©sorier" ||
          norm === "tresorerie" || norm === "trÃ©sorerie" ||
          norm === "secretaire" || norm === "secrÃ©taire";

        if (isRole && el.children.length <= 2) {
          el.setAttribute("data-m-role", "1");
          el.style.setProperty("background", th.bg, "important");
          el.style.setProperty("color", th.fg, "important");
          el.style.setProperty("text-shadow", th.shadow, "important");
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
              if (norm.startsWith("presid") || norm.startsWith("prÃ©sid")) window.__MUZIKI_ACTIVE_ROLE__ = "president";
              else if (norm.startsWith("tresor") || norm.startsWith("trÃ©sor")) window.__MUZIKI_ACTIVE_ROLE__ = "tresorerie";
              else window.__MUZIKI_ACTIVE_ROLE__ = "secretaire";
              scheduleApply(120);
            });
          }
        } else if (/^(accueil|<- arriere|<- arriÃ¨re)$/i.test(norm) && el.children.length <= 2 && !el.dataset.mHomeBound) {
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







/* MUZIKI_BRAND_FOOTER_LANGEVINCOM (dÃ©sactivÃ© pour diagnostic) */




/* MUZIKI_TRESORERIE_MOBILE_DIAGRAMS (dÃ©sactivÃ© pour diagnostic) */



/* MUZIKI_HIDE_ARCHIVED_CARDS (dÃ©sactivÃ© pour diagnostic) */

/* MUZIKI_PRESERVE_MEMBER_EDIT (dÃ©sactivÃ© pour diagnostic) */

/* MUZIKI_SOMME_ZERO_DATE_MOIS_HEURE (dÃ©sactivÃ© pour diagnostic) */

/* MUZIKI_BANNER_REALTIME (dÃ©sactivÃ© pour diagnostic) */

/* MUZIKI_STEP2_THREE_PILLARS (dÃ©sactivÃ© pour diagnostic) */

/* MUZIKI_FIX_INSERT_BEFORE (dÃ©sactivÃ© pour diagnostic) */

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
            (currentProfile.nbEnfants && currentProfile.nomsEnfants ? " â€” " : "") +
            (currentProfile.nomsEnfants || "")
          : "Non renseign\u00e9";

      const freresResume =
        currentProfile.nbFreresSoeurs || currentProfile.nomsFreresSoeurs
          ? (currentProfile.nbFreresSoeurs ? currentProfile.nbFreresSoeurs + " fr\u00e8re(s) / s\u0153ur(s)" : "") +
            (currentProfile.nbFreresSoeurs && currentProfile.nomsFreresSoeurs ? " â€” " : "") +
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
        if (!btn.dataset.muzikiKeep && /^Modifier$/i.test((btn.textContent || "").trim())) {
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








