import { useState, useEffect } from 'react';
import axios from 'axios';

const API =
  (typeof import.meta !== 'undefined' &&
    import.meta.env &&
    import.meta.env.VITE_API_URL) ||
  'http://localhost:8000';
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
            const cle = String((typeof membreSelectionne !== 'undefined' && membreSelectionne ? membreSelectionne.id : undefined) || '').trim() + '::' + String((typeof membreSelectionne !== 'undefined' && membreSelectionne ? membreSelectionne.nom : undefined) || '').trim().toLowerCase();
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

function chargerMembresMuziki() {
  const baseMembres = MEMBRES_MUZIKI_REQUIS.map((nomComplet, idx) => {
    const parties = nomComplet.trim().split(/\s+/);
    const prenom = parties[0] || nomComplet;
    const nom = parties.slice(1).join(" ") || nomComplet;
    return {
      id: idx + 1,
      nomComplet,
      nom,
      prenom,
      statut: "A jour",
      cotisationMensuelle: 2000,
      moisCotises: idx % 2 === 0 ? ["Jan", "Fev"] : ["Fev"],
      telephone: "",
      email: ""
    };
  });

  try {
    const raw = localStorage.getItem("muziki_membres_locaux");
    const parsed = raw ? JSON.parse(raw) : [];
    const liste = Array.isArray(parsed) ? parsed : [];
    const nomsExistants = new Set(
        liste.map((m) => String(m?.nomComplet || [m?.prenom, m?.nom].filter(Boolean).join(" ")).trim().toLowerCase())
    );
    const merged = [...liste];
    for (const item of baseMembres) {
      if (!nomsExistants.has(item.nomComplet.toLowerCase())) {
        merged.push(item);
      }
    }
    const finalList = merged.length > 0 ? merged : baseMembres;
    localStorage.setItem("muziki_membres_locaux", JSON.stringify(finalList));
    return finalList;
  } catch (e) {
    return baseMembres;
  }
}

function obtenirNomAssociationMuziki() {
  try {
    const v = localStorage.getItem("muziki_nom_association");
    return v && v.trim() ? v.trim() : "Muziki";
  } catch (e) {
    return "Muziki";
  }
}

function formaterMontantMuziki(montant, deviseCode) {
  const val = Number(montant || 0).toLocaleString("fr-FR");
  const code = String(deviseCode || "EUR").toUpperCase();
  if (code === "EUR") return `${val} `;
  if (code === "USD") return `${val} `$;
  if (code === "CDF") return `${val} `FC;
  if (code === "XAF") return `${val} `FCFA;
  return `${val} `import { useState, useEffect } from 'react';
import axios from 'axios';

const API =
  (typeof import.meta !== 'undefined' &&
    import.meta.env &&
    import.meta.env.VITE_API_URL) ||
  'http://localhost:8000';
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
            const cle = String((typeof membreSelectionne !== 'undefined' && membreSelectionne ? membreSelectionne.id : undefined) || '').trim() + '::' + String((typeof membreSelectionne !== 'undefined' && membreSelectionne ? membreSelectionne.nom : undefined) || '').trim().toLowerCase();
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

const MuzikiTresorierEncaissementPanel = ({
  membres,
  onEncaisser,
  deviseActuelle,
  nomAssociation,
  onChangerNomAssociation,
  onTelechargerAppli
}) => {
  const [ouvert, setOuvert] = React.useState(false);
  const [membreCible, setMembreCible] = React.useState(
    (membres && membres[0] && (membres[0].nomComplet || ${membres[0].prenom || ""} .trim())) || "Alfred Mbandza"
  );
  const [montantEncaisse, setMontantEncaisse] = React.useState("2000");
  const [modeEncaissement, setModeEncaissement] = React.useState("especes");
  const [envoyerNotif, setEnvoyerNotif] = React.useState(true);
  const [noteEncaissement, setNoteEncaissement] = React.useState("");
  const [nomAssoPerso, setNomAssoPerso] = React.useState(nomAssociation || "Muziki");
  const [ouvertDownload, setOuvertDownload] = React.useState(false);

  React.useEffect(() => {
    setNomAssoPerso(nomAssociation || "Muziki");
  }, [nomAssociation]);

  React.useEffect(() => {
    if (Array.isArray(membres) && membres.length > 0 && !membreCible) {
      const m0 = membres[0];
      setMembreCible(m0.nomComplet || ${m0.prenom || ""} .trim());
    }
  }, [membres, membreCible]);

  const handleValiderEncaissement = (e) => {
    e.preventDefault();
    const somme = parseFloat(String(montantEncaisse).replace(",", "."));
    if (!Number.isFinite(somme) || somme <= 0) return;
    if (typeof onEncaisser === "function") {
      onEncaisser({
        membre: membreCible,
        montant: somme,
        mode: modeEncaissement,
        notifier: envoyerNotif,
        note: noteEncaissement.trim(),
        date: new Date().toISOString()
      });
    }
    setNoteEncaissement("");
    setOuvert(false);
  };

  const handleConfirmerTelechargement = (e) => {
    e.preventDefault();
    const nomFinal = (nomAssoPerso || "Muziki").trim() || "Muziki";
    if (typeof onChangerNomAssociation === "function") {
      onChangerNomAssociation(nomFinal);
    }
    if (typeof onTelechargerAppli === "function") {
      onTelechargerAppli(nomFinal);
    }
    setOuvertDownload(false);
  };

  return (
    <div style={{ margin: "12px 0", padding: "12px", border: "1px solid #cbd5e1", borderRadius: "10px", background: "#f8fafc" }}>
      <div style={{ display: "flex", flexWrap: "wrap", gap: "8px", alignItems: "center", justifyContent: "space-between" }}>
        <div style={{ display: "flex", flexWrap: "wrap", gap: "8px", alignItems: "center" }}>
          <button
            type="button"
            onClick={() => setOuvert((v) => !v)}
            style={{ background: "#059669", color: "#fff", border: "none", borderRadius: "8px", padding: "8px 14px", fontWeight: 600, cursor: "pointer" }}
          >
            Encaisser
          </button>
          <span style={{ fontSize: "13px", color: "#334155" }}>
            Membres actifs : <strong>{Array.isArray(membres) ? membres.length : 0}</strong> • Association : <strong>{nomAssociation || "Muziki"}</strong>
          </span>
        </div>

        <button
          type="button"
          onClick={() => setOuvertDownload((v) => !v)}
          style={{ background: "#1d4ed8", color: "#fff", border: "none", borderRadius: "8px", padding: "8px 12px", fontWeight: 600, cursor: "pointer" }}
        >
          Télécharger l'application
        </button>
      </div>

      {ouvert && (
        <form onSubmit={handleValiderEncaissement} style={{ marginTop: "12px", padding: "12px", background: "#fff", borderRadius: "8px", border: "1px solid #e2e8f0", display: "grid", gap: "10px" }}>
          <div style={{ fontWeight: 700, color: "#0f172a" }}>Encaissement trésorier</div>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(170px, 1fr))", gap: "8px" }}>
            <label style={{ display: "flex", flexDirection: "column", fontSize: "12px", gap: "4px" }}>
              Membre
              <select
                value={membreCible}
                onChange={(e) => setMembreCible(e.target.value)}
                style={{ padding: "6px 8px", borderRadius: "6px", border: "1px solid #cbd5e1" }}
              >
                {(membres || []).map((m, i) => {
        liste.map((m) => String(m?.nomComplet || [m?.prenom, m?.nom].filter(Boolean).join(" ")).trim().toLowerCase())
                  return <option key={m?.id ?? i} value={label}>{label}</option>;
                })}
              </select>
            </label>

            <label style={{ display: "flex", flexDirection: "column", fontSize: "12px", gap: "4px" }}>
              Somme encaissée ({deviseActuelle || "EUR"})
              <input
                type="number"
                step="any"
                min="0.01"
                value={montantEncaisse}
                onChange={(e) => setMontantEncaisse(e.target.value)}
                required
                style={{ padding: "6px 8px", borderRadius: "6px", border: "1px solid #cbd5e1" }}
              />
            </label>

            <label style={{ display: "flex", flexDirection: "column", fontSize: "12px", gap: "4px" }}>
              Moyen de paiement
              <select
                value={modeEncaissement}
                onChange={(e) => setModeEncaissement(e.target.value)}
                style={{ padding: "6px 8px", borderRadius: "6px", border: "1px solid #cbd5e1" }}
              >
                <option value="especes">Espèces</option>
                <option value="cheque">Chèque</option>
              </select>
            </label>
          </div>

          <label style={{ display: "flex", flexDirection: "column", fontSize: "12px", gap: "4px" }}>
            Référence / commentaire (ex. n° chèque ou mois)
            <input
              type="text"
              placeholder="Optionnel..."
              value={noteEncaissement}
              onChange={(e) => setNoteEncaissement(e.target.value)}
              style={{ padding: "6px 8px", borderRadius: "6px", border: "1px solid #cbd5e1" }}
            />
          </label>

          <label style={{ display: "flex", alignItems: "center", gap: "8px", fontSize: "13px", cursor: "pointer" }}>
            <input
              type="checkbox"
              checked={envoyerNotif}
              onChange={(e) => setEnvoyerNotif(e.target.checked)}
            />
            Envoyer une notification (trésorier et membre)
          </label>

          <div style={{ display: "flex", gap: "8px", justifyContent: "flex-end" }}>
            <button type="button" onClick={() => setOuvert(false)} style={{ padding: "6px 12px", borderRadius: "6px", border: "1px solid #cbd5e1", background: "#fff", cursor: "pointer" }}>
              Annuler
            </button>
            <button type="submit" style={{ padding: "6px 14px", borderRadius: "6px", border: "none", background: "#059669", color: "#fff", fontWeight: 600, cursor: "pointer" }}>
              Valider l'encaissement
            </button>
          </div>
        </form>
      )}

      {ouvertDownload && (
        <form onSubmit={handleConfirmerTelechargement} style={{ marginTop: "12px", padding: "12px", background: "#fff", borderRadius: "8px", border: "1px solid #bfdbfe", display: "grid", gap: "10px" }}>
          <div style={{ fontWeight: 700, color: "#1e3a8a" }}>Personnaliser l'application au téléchargement</div>
          <label style={{ display: "flex", flexDirection: "column", fontSize: "12px", gap: "4px" }}>
            Nom de votre association
            <input
              type="text"
              value={nomAssoPerso}
              onChange={(e) => setNomAssoPerso(e.target.value)}
              required
              style={{ padding: "6px 8px", borderRadius: "6px", border: "1px solid #93c5fd" }}
            />
          </label>
          <div style={{ display: "flex", gap: "8px", justifyContent: "flex-end" }}>
            <button type="button" onClick={() => setOuvertDownload(false)} style={{ padding: "6px 12px", borderRadius: "6px", border: "1px solid #cbd5e1", background: "#fff", cursor: "pointer" }}>
              Fermer
            </button>
            <button type="submit" style={{ padding: "6px 14px", borderRadius: "6px", border: "none", background: "#1d4ed8", color: "#fff", fontWeight: 600, cursor: "pointer" }}>
              Télécharger ({nomAssoPerso || "Muziki"})
            </button>
          </div>
        </form>
      )}
    </div>
  );
};

export default function App() {
  const [etatEssai, setEtatEssai] = useState(() => getEtatEssai());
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
  const [membreSelectionne, setMembreSelectionne] = useState(null);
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
    const timer = setInterval(() => {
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
          const statut = ((typeof membreSelectionne !== 'undefined' && membreSelectionne ? membreSelectionne.statut : undefined) || '').trim().toLowerCase();
          if (STATUTS_RETIRES.includes(statut)) return false;
          if (idsRetires.has(String((typeof membreSelectionne !== 'undefined' && membreSelectionne ? membreSelectionne.id : undefined)))) return false;
          if (nomsRetires.has(((typeof membreSelectionne !== 'undefined' && membreSelectionne ? membreSelectionne.nom : undefined) || '').trim().toLowerCase())) return false;
          return true;
        })
        .map((m) => {
          const ov = overridesActuels[String((typeof membreSelectionne !== 'undefined' && membreSelectionne ? membreSelectionne.id : undefined))];
          return ov ? { ...m, ...ov } : m;
        });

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
                        distantsFiltres.map((m) => String(m.id || '').trim() + '::' + String(m.nom || '').trim().toLowerCase())
      );
      const locauxAajouter = locauxFiltres.filter((m) => {
                        const cle = String((typeof membreSelectionne !== 'undefined' && membreSelectionne ? membreSelectionne.id : undefined) || '').trim() + '::' + String((typeof membreSelectionne !== 'undefined' && membreSelectionne ? membreSelectionne.nom : undefined) || '').trim().toLowerCase();
        const nomDejaPresent = distantsFiltres.some(
          (d) => (d.nom || '').trim().toLowerCase() === ((typeof membreSelectionne !== 'undefined' && membreSelectionne ? membreSelectionne.nom : undefined) || '').trim().toLowerCase()
        );
        return !clesExistantes.has(cle) && !nomDejaPresent;
      });
      const membresActifs = [...distantsFiltres, ...locauxAajouter];

      setMembres(membresActifs);
      setDashboard(rDash.data || null);
      setDocs(rDocs.data || []);
      setDepenses(rDep.data || []);
      setPrets(rPrets.data || []);
      setAbsences(rAbs.data || []);

      setMoisParMembre((prev) => {
        const next = { ...prev };
        membresActifs.forEach((m, idx) => {
          if (!next[(typeof membreSelectionne !== 'undefined' && membreSelectionne ? membreSelectionne.id : undefined)]) {
            next[(typeof membreSelectionne !== 'undefined' && membreSelectionne ? membreSelectionne.id : undefined)] = getMoisCotisesPourMembre(m, idx);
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
    if (!membre) return '';
    const detteM = getTotalPretsDuMembre(membre.nom);
    if (motifMessageContact === 'convocation_reunion') {
      return `Bonjour ${membre.nom}, vous etes convié(e) a la prochaine reunion Muziki (${titreReunion} - ${dateReunion}). Merci de confirmer votre presence.`;
    }
    if (motifMessageContact === 'suivi_pret') {
      return `Bonjour ${membre.nom}, petit point transparent de la tresorerie Muziki : votre suivi pret/dette affiche actuellement ${detteM.toLocaleString()} ${deviseDefaut}.`;
    }
    return `Bonjour ${membre.nom}, rappel amical de la tresorerie Muziki concernant la cotisation mensuelle (${COTISATION_MENSUELLE.toLocaleString()} ${deviseDefaut}). Merci pour votre regularite.`;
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
          String((typeof membreSelectionne !== 'undefined' && membreSelectionne ? membreSelectionne.id : undefined)) !== String(actionMotif.id) &&
          ((typeof membreSelectionne !== 'undefined' && membreSelectionne ? membreSelectionne.nom : undefined) || '').trim().toLowerCase() !== (actionMotif.nom || '').trim().toLowerCase()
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
      const nouveauMembreObjet = {
        id: 'local-' + Date.now(),
        nom: nom.trim(),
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
        `Bonjour ${membre.nom},`,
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
      const totPret = getTotalPretsDuMembre((typeof membreSelectionne !== 'undefined' && membreSelectionne ? membreSelectionne.nom : undefined));
      return [
        `"${((typeof membreSelectionne !== 'undefined' && membreSelectionne ? membreSelectionne.nom : undefined) || '').replace(/"/g, '""')}"`,
        `"${(typeof membreSelectionne !== 'undefined' && membreSelectionne ? membreSelectionne.statut : undefined) === 'paye' ? 'A JOUR' : 'NON A JOUR'}"`,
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
  const soldeCompte = dashboard ? Number(dashboard.tresorerie) : 0;
  const resteNetEstime = Math.max(0, soldeCompte - totalPretsEnCours);
  const tauxRecouvrementPct =
    membres.length > 0 ? Math.round((membresAJour.length / membres.length) * 100) : 0;

  const fluxMensuelAttendu = membres.length * COTISATION_MENSUELLE;
  const projection30j = Math.round(
    soldeCompte + fluxMensuelAttendu * (tauxRecouvrementPct / 100) - totalPretsEnCours * 0.25
  );
  const projectionSimulee30j = Math.round(
    soldeCompte +
      fluxMensuelAttendu * (simRecouvrementPct / 100) +
      Number(simAjustementCaisse || 0) -
      totalPretsEnCours * 0.25
  );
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
    const matchNom = ((typeof membreSelectionne !== 'undefined' && membreSelectionne ? membreSelectionne.nom : undefined) || '').toLowerCase().includes(recherche.toLowerCase());
    if (!matchNom) return false;
    if (filtreStatut === 'paye') return (typeof membreSelectionne !== 'undefined' && membreSelectionne ? membreSelectionne.statut : undefined) === 'paye';
    if (filtreStatut === 'retard') return (typeof membreSelectionne !== 'undefined' && membreSelectionne ? membreSelectionne.statut : undefined) !== 'paye';
    return true;
  });

  const construireTexteRapportFinancier = () => {
    const lignesMembres = membres.map((m, idx) => {
      const mois = getMoisMembre(m, idx);
      const tot = getTotalCotiseMembre(m, idx);
      return `• ${(typeof membreSelectionne !== 'undefined' && membreSelectionne ? membreSelectionne.nom : undefined)} : ${tot.toLocaleString()} ${deviseDefaut} (${mois.length} mois : ${mois.length > 0 ? mois.join(', ') : 'aucun'})`;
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
      ? `Membres non a jour (${membresNonAJour.length}) : ${membresNonAJour.map((m) => m.nom).join(', ')}`
      : 'Tous les membres sont a jour';

  const texteAbsencesDeux =
    absencesRepetees.length > 0
      ? `Absences repetees de suite (2+) : ${absencesRepetees.map((a) => `${a.nom} (${a.total} absences)`).join(', ')}`
      : 'Aucune absence repetee de suite (2+)';

  const bandeauMessage = `${texteNonAJour}   ///   ${texteAbsencesDeux}   ///   `;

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
          <div style={{ padding: '12px 14px', borderRadius: '12px', border: '1px solid #cbd5e1', backgroundColor: '#f8fafc', marginBottom: '14px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '10px', flexWrap: 'wrap' }}><div><div style={{ fontSize: '12px', fontWeight: '800', color: '#0f172a' }}>Devise de l'application</div><div style={{ fontSize: '11px', color: '#475569' }}>Choisie au demarrage pour toute la tresorerie et les membres</div></div><select value={deviseDefaut || 'EUR'} onChange={(e) => changerDeviseAccueil(e.target.value)} style={{ padding: '8px 12px', borderRadius: '8px', border: '1px solid #94a3b8', backgroundColor: '#ffffff', color: '#0f172a', fontSize: '12px', fontWeight: '700', cursor: 'pointer' }}><option value='EUR'>EUR ()</option><option value='CDF'>CDF (FC)</option><option value='USD'>USD ($)</option><option value='XAF'>XAF (FCFA)</option></select></div>
          </div>

          <div onClick={allerAccueil} style={{ display: 'flex', alignItems: 'center', gap: '6px', cursor: 'pointer' }}>
            {logoValide && (
              <img
                src="/logo.png"
                alt="Muziki"
                onError={() => setLogoValide(false)}
                style={{ width: '24px', height: '24px', objectFit: 'contain' }}
              />
            )}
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
                  MUZIKI PULSE • RADAR FUTURISTE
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

                {/* SIMULATEUR WHAT-IF */}
                <div style={cardStyle}>
                  <p style={{ margin: '0 0 6px 0', fontWeight: '800', fontSize: '13px', color: '#1e293b' }}>
                    Simulateur What-If (Scenario de caisse)
                  </p>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '11px', color: '#475569', marginBottom: '4px' }}>
                    <span>Recouvrement simule : <strong>{simRecouvrementPct}%</strong></span>
                    <span>Ajustement : <strong>{Number(simAjustementCaisse || 0).toLocaleString()} ${deviseDefaut}</strong></span>
                  </div>
                  <input
                    type="range"
                    min="0"
                    max="100"
                    value={simRecouvrementPct}
                    onChange={(e) => setSimRecouvrementPct(Number(e.target.value))}
                    style={{ width: '100%', marginBottom: '8px' }}
                  />
                  <input
                    type="number"
                    placeholder="Ajustement ponctuel (+/- ${deviseDefaut})"
                    value={simAjustementCaisse}
                    onChange={(e) => setSimAjustementCaisse(e.target.value)}
                    style={{ ...inputStyle, marginBottom: '8px', fontSize: '13px', padding: '8px 10px' }}
                  />
                  <p style={{ margin: 0, fontSize: '12px', fontWeight: '800', color: '#047857' }}>
                    Scenario simule a 30j : {projectionSimulee30j.toLocaleString()} ${deviseDefaut}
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
                  <div style={{ padding: '10px', backgroundColor: '#f8fafc', borderRadius: '8px', border: '1px solid #e2e8f0', marginBottom: '12px' }}><p style={{ margin: '0 0 6px 0', fontSize: '12px', fontWeight: '700', color: '#0f172a' }}>Encaissement automatique (Virement / PayPal / Wero / Mobile Money)</p><div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}><select value={membreAutoId || (membresNonAJour[0] && membresNonAJour[0].id) || ''} onChange={(e) => setMembreAutoId(e.target.value)} style={{ ...inputStyle, flex: 1, minWidth: '150px', marginBottom: 0 }}>{membresNonAJour.map((m) => (<option key={m.id} value={m.id}>{m.nom}</option>))}</select><select value={modeAuto} onChange={(e) => setModeAuto(e.target.value)} style={{ ...inputStyle, width: '145px', marginBottom: 0 }}><option value='virement'>Virement</option><option value='paypal'>PayPal</option><option value='wero'>Wero</option><option value='mobile_money'>Mobile Money</option></select><button type='button' onClick={() => { const cibleId = membreAutoId || (membresNonAJour[0] && membresNonAJour[0].id); const cible = membresNonAJour.find((m) => String(m.id) === String(cibleId)) || membresNonAJour[0]; if (!cible) { showToast('Aucun membre en retard'); return; } declencherPaiementAutomatique(cible.id, cible.nom, modeAuto, COTISATION_MENSUELLE, new Date().getFullYear()); }} style={{ padding: '9px 12px', borderRadius: '8px', border: 'none', backgroundColor: '#0284c7', color: '#ffffff', fontSize: '12px', fontWeight: '700', cursor: 'pointer' }}>Declencher auto</button></div>{notificationsMembres.length > 0 && (<div style={{ marginTop: '8px', fontSize: '11px', color: '#334155', backgroundColor: '#ffffff', padding: '6px 8px', borderRadius: '6px', border: '1px solid #e2e8f0' }}><strong>Derniere notif membre :</strong> {notificationsMembres[0].message}</div>)}</div>
                  {membresNonAJour.length === 0 ? (
                    <p style={{ margin: 0, fontSize: '12px', color: '#059669', fontWeight: '600' }}>
                      Aucun membre en retard : caisse a jour.
                    </p>
                  ) : (
                    membresNonAJour.map((m) => (
                      <div
                        key={(typeof membreSelectionne !== 'undefined' && membreSelectionne ? membreSelectionne.id : undefined)}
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
                        <span style={{ fontWeight: '700', color: '#9a3412' }}>{(typeof membreSelectionne !== 'undefined' && membreSelectionne ? membreSelectionne.nom : undefined)}</span>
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
                            onClick={() => setEncaissementModal({ membreId: (typeof membreSelectionne !== 'undefined' && membreSelectionne ? membreSelectionne.id : undefined), membreNom: (typeof membreSelectionne !== 'undefined' && membreSelectionne ? membreSelectionne.nom : undefined), montant: String(COTISATION_MENSUELLE), annee: String(new Date().getFullYear()), mode: 'especes' })}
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
                          const estAJour = (typeof membreSelectionne !== 'undefined' && membreSelectionne ? membreSelectionne.statut : undefined) === 'paye' || moisMembre.length > 0;
                          return (
                            <tr
                              key={(typeof membreSelectionne !== 'undefined' && membreSelectionne ? membreSelectionne.id : undefined)}
                              style={{
                                backgroundColor: estAJour ? '#f0fdf4' : '#fff7ed',
                                borderBottom: '1px solid #e2e8f0',
                              }}
                            >
                              <td style={{ padding: '7px 8px', fontWeight: '700', color: '#1e293b' }}>{(typeof membreSelectionne !== 'undefined' && membreSelectionne ? membreSelectionne.nom : undefined)}</td>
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
                            <tr key={(typeof membreSelectionne !== 'undefined' && membreSelectionne ? membreSelectionne.id : undefined)} style={{ borderBottom: '1px solid #e2e8f0' }}>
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
                                {(typeof membreSelectionne !== 'undefined' && membreSelectionne ? membreSelectionne.nom : undefined)}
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
                  const estAJour = (typeof membreSelectionne !== 'undefined' && membreSelectionne ? membreSelectionne.statut : undefined) === 'paye' || moisMembre.length > 0;
                  return (
                    <div
                      key={(typeof membreSelectionne !== 'undefined' && membreSelectionne ? membreSelectionne.id : undefined)}
                      style={{
                        ...cardStyle,
                        borderLeft: `5px solid ${estAJour ? '#10b981' : '#f97316'}`,
                        borderColor: estAJour ? '#6ee7b7' : '#fdba74',
                        backgroundColor: estAJour ? '#f0fdf4' : '#fff7ed',
                      }}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '8px' }}>
                        <div>
                          <p style={{ fontWeight: '800', margin: 0, color: '#1e293b' }}>{(typeof membreSelectionne !== 'undefined' && membreSelectionne ? membreSelectionne.nom : undefined)}</p>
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
                            onClick={() => setEncaissementModal({ membreId: (typeof membreSelectionne !== 'undefined' && membreSelectionne ? membreSelectionne.id : undefined), membreNom: (typeof membreSelectionne !== 'undefined' && membreSelectionne ? membreSelectionne.nom : undefined), montant: String(COTISATION_MENSUELLE), annee: String(new Date().getFullYear()), mode: 'especes' })}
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
                      placeholder="Nom complet *"
                      value={nom}
                      onChange={(e) => setNom(e.target.value)}
                      style={inputStyle}
                      required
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

                  <input
                    placeholder="Rechercher un membre..."
                    value={recherche}
                    onChange={(e) => setRecherche(e.target.value)}
                    style={inputStyle}
                  />

                  {membres
                    .filter((m) => (m.nom || '').toLowerCase().includes(recherche.toLowerCase()))
                    .map((m) => {
                      const detteM = getTotalPretsDuMembre((typeof membreSelectionne !== 'undefined' && membreSelectionne ? membreSelectionne.nom : undefined));
                      return (
                        <div
                          key={(typeof membreSelectionne !== 'undefined' && membreSelectionne ? membreSelectionne.id : undefined)}
                          onClick={() => setMembreSelectionne(m)}
                          style={{ ...cardStyle, padding: '13px', cursor: 'pointer' }}
                        >
                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '8px' }}>
                            <div>
                              <p style={{ fontWeight: '700', margin: 0, color: '#1e293b' }}>{(typeof membreSelectionne !== 'undefined' && membreSelectionne ? membreSelectionne.nom : undefined)}</p>
                              <p
                                style={{
                                  fontSize: '12px',
                                  color: (typeof membreSelectionne !== 'undefined' && membreSelectionne ? membreSelectionne.statut : undefined) === 'paye' ? '#059669' : '#ea580c',
                                  fontWeight: '600',
                                  margin: '2px 0 0 0',
                                }}
                              >
                                {(typeof membreSelectionne !== 'undefined' && membreSelectionne ? membreSelectionne.statut : undefined) === 'paye' ? 'A JOUR' : 'NON A JOUR'}
                                {detteM > 0 ? ` • Dette : ${detteM.toLocaleString()} ${deviseDefaut}` : ''}
                              </p>
                              {((typeof membreSelectionne !== 'undefined' && membreSelectionne ? membreSelectionne.telephone : undefined) || (typeof membreSelectionne !== 'undefined' && membreSelectionne ? membreSelectionne.email : undefined)) && (
                                <p style={{ fontSize: '11px', color: '#64748b', margin: '2px 0 0 0' }}>
                                  {(typeof membreSelectionne !== 'undefined' && membreSelectionne ? membreSelectionne.telephone : undefined) || ''} {(typeof membreSelectionne !== 'undefined' && membreSelectionne ? membreSelectionne.telephone : undefined) && (typeof membreSelectionne !== 'undefined' && membreSelectionne ? membreSelectionne.email : undefined) ? '• ' : ''}
                                  {(typeof membreSelectionne !== 'undefined' && membreSelectionne ? membreSelectionne.email : undefined) || ''}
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
;
}

const MuzikiTresorierEncaissementPanel = ({
  membres,
  onEncaisser,
  deviseActuelle,
  nomAssociation,
  onChangerNomAssociation,
  onTelechargerAppli
}) => {
  const [ouvert, setOuvert] = React.useState(false);
  const [membreCible, setMembreCible] = React.useState(
    (membres && membres[0] && (membres[0].nomComplet || ${membres[0].prenom || ""} .trim())) || "Alfred Mbandza"
  );
  const [montantEncaisse, setMontantEncaisse] = React.useState("2000");
  const [modeEncaissement, setModeEncaissement] = React.useState("especes");
  const [envoyerNotif, setEnvoyerNotif] = React.useState(true);
  const [noteEncaissement, setNoteEncaissement] = React.useState("");
  const [nomAssoPerso, setNomAssoPerso] = React.useState(nomAssociation || "Muziki");
  const [ouvertDownload, setOuvertDownload] = React.useState(false);

  React.useEffect(() => {
    setNomAssoPerso(nomAssociation || "Muziki");
  }, [nomAssociation]);

  React.useEffect(() => {
    if (Array.isArray(membres) && membres.length > 0 && !membreCible) {
      const m0 = membres[0];
      setMembreCible(m0.nomComplet || ${m0.prenom || ""} .trim());
    }
  }, [membres, membreCible]);

  const handleValiderEncaissement = (e) => {
    e.preventDefault();
    const somme = parseFloat(String(montantEncaisse).replace(",", "."));
    if (!Number.isFinite(somme) || somme <= 0) return;
    if (typeof onEncaisser === "function") {
      onEncaisser({
        membre: membreCible,
        montant: somme,
        mode: modeEncaissement,
        notifier: envoyerNotif,
        note: noteEncaissement.trim(),
        date: new Date().toISOString()
      });
    }
    setNoteEncaissement("");
    setOuvert(false);
  };

  const handleConfirmerTelechargement = (e) => {
    e.preventDefault();
    const nomFinal = (nomAssoPerso || "Muziki").trim() || "Muziki";
    if (typeof onChangerNomAssociation === "function") {
      onChangerNomAssociation(nomFinal);
    }
    if (typeof onTelechargerAppli === "function") {
      onTelechargerAppli(nomFinal);
    }
    setOuvertDownload(false);
  };

  return (
    <div style={{ margin: "12px 0", padding: "12px", border: "1px solid #cbd5e1", borderRadius: "10px", background: "#f8fafc" }}>
      <div style={{ display: "flex", flexWrap: "wrap", gap: "8px", alignItems: "center", justifyContent: "space-between" }}>
        <div style={{ display: "flex", flexWrap: "wrap", gap: "8px", alignItems: "center" }}>
          <button
            type="button"
            onClick={() => setOuvert((v) => !v)}
            style={{ background: "#059669", color: "#fff", border: "none", borderRadius: "8px", padding: "8px 14px", fontWeight: 600, cursor: "pointer" }}
          >
            Encaisser
          </button>
          <span style={{ fontSize: "13px", color: "#334155" }}>
            Membres actifs : <strong>{Array.isArray(membres) ? membres.length : 0}</strong> • Association : <strong>{nomAssociation || "Muziki"}</strong>
          </span>
        </div>

        <button
          type="button"
          onClick={() => setOuvertDownload((v) => !v)}
          style={{ background: "#1d4ed8", color: "#fff", border: "none", borderRadius: "8px", padding: "8px 12px", fontWeight: 600, cursor: "pointer" }}
        >
          Télécharger l'application
        </button>
      </div>

      {ouvert && (
        <form onSubmit={handleValiderEncaissement} style={{ marginTop: "12px", padding: "12px", background: "#fff", borderRadius: "8px", border: "1px solid #e2e8f0", display: "grid", gap: "10px" }}>
          <div style={{ fontWeight: 700, color: "#0f172a" }}>Encaissement trésorier</div>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(170px, 1fr))", gap: "8px" }}>
            <label style={{ display: "flex", flexDirection: "column", fontSize: "12px", gap: "4px" }}>
              Membre
              <select
                value={membreCible}
                onChange={(e) => setMembreCible(e.target.value)}
                style={{ padding: "6px 8px", borderRadius: "6px", border: "1px solid #cbd5e1" }}
              >
                {(membres || []).map((m, i) => {
        liste.map((m) => String(m?.nomComplet || [m?.prenom, m?.nom].filter(Boolean).join(" ")).trim().toLowerCase())
                  return <option key={m?.id ?? i} value={label}>{label}</option>;
                })}
              </select>
            </label>

            <label style={{ display: "flex", flexDirection: "column", fontSize: "12px", gap: "4px" }}>
              Somme encaissée ({deviseActuelle || "EUR"})
              <input
                type="number"
                step="any"
                min="0.01"
                value={montantEncaisse}
                onChange={(e) => setMontantEncaisse(e.target.value)}
                required
                style={{ padding: "6px 8px", borderRadius: "6px", border: "1px solid #cbd5e1" }}
              />
            </label>

            <label style={{ display: "flex", flexDirection: "column", fontSize: "12px", gap: "4px" }}>
              Moyen de paiement
              <select
                value={modeEncaissement}
                onChange={(e) => setModeEncaissement(e.target.value)}
                style={{ padding: "6px 8px", borderRadius: "6px", border: "1px solid #cbd5e1" }}
              >
                <option value="especes">Espèces</option>
                <option value="cheque">Chèque</option>
              </select>
            </label>
          </div>

          <label style={{ display: "flex", flexDirection: "column", fontSize: "12px", gap: "4px" }}>
            Référence / commentaire (ex. n° chèque ou mois)
            <input
              type="text"
              placeholder="Optionnel..."
              value={noteEncaissement}
              onChange={(e) => setNoteEncaissement(e.target.value)}
              style={{ padding: "6px 8px", borderRadius: "6px", border: "1px solid #cbd5e1" }}
            />
          </label>

          <label style={{ display: "flex", alignItems: "center", gap: "8px", fontSize: "13px", cursor: "pointer" }}>
            <input
              type="checkbox"
              checked={envoyerNotif}
              onChange={(e) => setEnvoyerNotif(e.target.checked)}
            />
            Envoyer une notification (trésorier et membre)
          </label>

          <div style={{ display: "flex", gap: "8px", justifyContent: "flex-end" }}>
            <button type="button" onClick={() => setOuvert(false)} style={{ padding: "6px 12px", borderRadius: "6px", border: "1px solid #cbd5e1", background: "#fff", cursor: "pointer" }}>
              Annuler
            </button>
            <button type="submit" style={{ padding: "6px 14px", borderRadius: "6px", border: "none", background: "#059669", color: "#fff", fontWeight: 600, cursor: "pointer" }}>
              Valider l'encaissement
            </button>
          </div>
        </form>
      )}

      {ouvertDownload && (
        <form onSubmit={handleConfirmerTelechargement} style={{ marginTop: "12px", padding: "12px", background: "#fff", borderRadius: "8px", border: "1px solid #bfdbfe", display: "grid", gap: "10px" }}>
          <div style={{ fontWeight: 700, color: "#1e3a8a" }}>Personnaliser l'application au téléchargement</div>
          <label style={{ display: "flex", flexDirection: "column", fontSize: "12px", gap: "4px" }}>
            Nom de votre association
            <input
              type="text"
              value={nomAssoPerso}
              onChange={(e) => setNomAssoPerso(e.target.value)}
              required
              style={{ padding: "6px 8px", borderRadius: "6px", border: "1px solid #93c5fd" }}
            />
          </label>
          <div style={{ display: "flex", gap: "8px", justifyContent: "flex-end" }}>
            <button type="button" onClick={() => setOuvertDownload(false)} style={{ padding: "6px 12px", borderRadius: "6px", border: "1px solid #cbd5e1", background: "#fff", cursor: "pointer" }}>
              Fermer
            </button>
            <button type="submit" style={{ padding: "6px 14px", borderRadius: "6px", border: "none", background: "#1d4ed8", color: "#fff", fontWeight: 600, cursor: "pointer" }}>
              Télécharger ({nomAssoPerso || "Muziki"})
            </button>
          </div>
        </form>
      )}
    </div>
  );
};

export default function App() {
  const [etatEssai, setEtatEssai] = useState(() => getEtatEssai());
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
  const [membreSelectionne, setMembreSelectionne] = useState(null);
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
    const timer = setInterval(() => {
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
          const statut = ((typeof membreSelectionne !== 'undefined' && membreSelectionne ? membreSelectionne.statut : undefined) || '').trim().toLowerCase();
          if (STATUTS_RETIRES.includes(statut)) return false;
          if (idsRetires.has(String((typeof membreSelectionne !== 'undefined' && membreSelectionne ? membreSelectionne.id : undefined)))) return false;
          if (nomsRetires.has(((typeof membreSelectionne !== 'undefined' && membreSelectionne ? membreSelectionne.nom : undefined) || '').trim().toLowerCase())) return false;
          return true;
        })
        .map((m) => {
          const ov = overridesActuels[String((typeof membreSelectionne !== 'undefined' && membreSelectionne ? membreSelectionne.id : undefined))];
          return ov ? { ...m, ...ov } : m;
        });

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
                        distantsFiltres.map((m) => String(m.id || '').trim() + '::' + String(m.nom || '').trim().toLowerCase())
      );
      const locauxAajouter = locauxFiltres.filter((m) => {
                        const cle = String((typeof membreSelectionne !== 'undefined' && membreSelectionne ? membreSelectionne.id : undefined) || '').trim() + '::' + String((typeof membreSelectionne !== 'undefined' && membreSelectionne ? membreSelectionne.nom : undefined) || '').trim().toLowerCase();
        const nomDejaPresent = distantsFiltres.some(
          (d) => (d.nom || '').trim().toLowerCase() === ((typeof membreSelectionne !== 'undefined' && membreSelectionne ? membreSelectionne.nom : undefined) || '').trim().toLowerCase()
        );
        return !clesExistantes.has(cle) && !nomDejaPresent;
      });
      const membresActifs = [...distantsFiltres, ...locauxAajouter];

      setMembres(membresActifs);
      setDashboard(rDash.data || null);
      setDocs(rDocs.data || []);
      setDepenses(rDep.data || []);
      setPrets(rPrets.data || []);
      setAbsences(rAbs.data || []);

      setMoisParMembre((prev) => {
        const next = { ...prev };
        membresActifs.forEach((m, idx) => {
          if (!next[(typeof membreSelectionne !== 'undefined' && membreSelectionne ? membreSelectionne.id : undefined)]) {
            next[(typeof membreSelectionne !== 'undefined' && membreSelectionne ? membreSelectionne.id : undefined)] = getMoisCotisesPourMembre(m, idx);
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
    if (!membre) return '';
    const detteM = getTotalPretsDuMembre(membre.nom);
    if (motifMessageContact === 'convocation_reunion') {
      return `Bonjour ${membre.nom}, vous etes convié(e) a la prochaine reunion Muziki (${titreReunion} - ${dateReunion}). Merci de confirmer votre presence.`;
    }
    if (motifMessageContact === 'suivi_pret') {
      return `Bonjour ${membre.nom}, petit point transparent de la tresorerie Muziki : votre suivi pret/dette affiche actuellement ${detteM.toLocaleString()} ${deviseDefaut}.`;
    }
    return `Bonjour ${membre.nom}, rappel amical de la tresorerie Muziki concernant la cotisation mensuelle (${COTISATION_MENSUELLE.toLocaleString()} ${deviseDefaut}). Merci pour votre regularite.`;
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
          String((typeof membreSelectionne !== 'undefined' && membreSelectionne ? membreSelectionne.id : undefined)) !== String(actionMotif.id) &&
          ((typeof membreSelectionne !== 'undefined' && membreSelectionne ? membreSelectionne.nom : undefined) || '').trim().toLowerCase() !== (actionMotif.nom || '').trim().toLowerCase()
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
      const nouveauMembreObjet = {
        id: 'local-' + Date.now(),
        nom: nom.trim(),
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
        `Bonjour ${membre.nom},`,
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
      const totPret = getTotalPretsDuMembre((typeof membreSelectionne !== 'undefined' && membreSelectionne ? membreSelectionne.nom : undefined));
      return [
        `"${((typeof membreSelectionne !== 'undefined' && membreSelectionne ? membreSelectionne.nom : undefined) || '').replace(/"/g, '""')}"`,
        `"${(typeof membreSelectionne !== 'undefined' && membreSelectionne ? membreSelectionne.statut : undefined) === 'paye' ? 'A JOUR' : 'NON A JOUR'}"`,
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
  const soldeCompte = dashboard ? Number(dashboard.tresorerie) : 0;
  const resteNetEstime = Math.max(0, soldeCompte - totalPretsEnCours);
  const tauxRecouvrementPct =
    membres.length > 0 ? Math.round((membresAJour.length / membres.length) * 100) : 0;

  const fluxMensuelAttendu = membres.length * COTISATION_MENSUELLE;
  const projection30j = Math.round(
    soldeCompte + fluxMensuelAttendu * (tauxRecouvrementPct / 100) - totalPretsEnCours * 0.25
  );
  const projectionSimulee30j = Math.round(
    soldeCompte +
      fluxMensuelAttendu * (simRecouvrementPct / 100) +
      Number(simAjustementCaisse || 0) -
      totalPretsEnCours * 0.25
  );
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
    const matchNom = ((typeof membreSelectionne !== 'undefined' && membreSelectionne ? membreSelectionne.nom : undefined) || '').toLowerCase().includes(recherche.toLowerCase());
    if (!matchNom) return false;
    if (filtreStatut === 'paye') return (typeof membreSelectionne !== 'undefined' && membreSelectionne ? membreSelectionne.statut : undefined) === 'paye';
    if (filtreStatut === 'retard') return (typeof membreSelectionne !== 'undefined' && membreSelectionne ? membreSelectionne.statut : undefined) !== 'paye';
    return true;
  });

  const construireTexteRapportFinancier = () => {
    const lignesMembres = membres.map((m, idx) => {
      const mois = getMoisMembre(m, idx);
      const tot = getTotalCotiseMembre(m, idx);
      return `• ${(typeof membreSelectionne !== 'undefined' && membreSelectionne ? membreSelectionne.nom : undefined)} : ${tot.toLocaleString()} ${deviseDefaut} (${mois.length} mois : ${mois.length > 0 ? mois.join(', ') : 'aucun'})`;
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
      ? `Membres non a jour (${membresNonAJour.length}) : ${membresNonAJour.map((m) => m.nom).join(', ')}`
      : 'Tous les membres sont a jour';

  const texteAbsencesDeux =
    absencesRepetees.length > 0
      ? `Absences repetees de suite (2+) : ${absencesRepetees.map((a) => `${a.nom} (${a.total} absences)`).join(', ')}`
      : 'Aucune absence repetee de suite (2+)';

  const bandeauMessage = `${texteNonAJour}   ///   ${texteAbsencesDeux}   ///   `;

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
          <div style={{ padding: '12px 14px', borderRadius: '12px', border: '1px solid #cbd5e1', backgroundColor: '#f8fafc', marginBottom: '14px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '10px', flexWrap: 'wrap' }}><div><div style={{ fontSize: '12px', fontWeight: '800', color: '#0f172a' }}>Devise de l'application</div><div style={{ fontSize: '11px', color: '#475569' }}>Choisie au demarrage pour toute la tresorerie et les membres</div></div><select value={deviseDefaut || 'EUR'} onChange={(e) => changerDeviseAccueil(e.target.value)} style={{ padding: '8px 12px', borderRadius: '8px', border: '1px solid #94a3b8', backgroundColor: '#ffffff', color: '#0f172a', fontSize: '12px', fontWeight: '700', cursor: 'pointer' }}><option value='EUR'>EUR ()</option><option value='CDF'>CDF (FC)</option><option value='USD'>USD ($)</option><option value='XAF'>XAF (FCFA)</option></select></div>
          </div>

          <div onClick={allerAccueil} style={{ display: 'flex', alignItems: 'center', gap: '6px', cursor: 'pointer' }}>
            {logoValide && (
              <img
                src="/logo.png"
                alt="Muziki"
                onError={() => setLogoValide(false)}
                style={{ width: '24px', height: '24px', objectFit: 'contain' }}
              />
            )}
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
                  MUZIKI PULSE • RADAR FUTURISTE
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

                {/* SIMULATEUR WHAT-IF */}
                <div style={cardStyle}>
                  <p style={{ margin: '0 0 6px 0', fontWeight: '800', fontSize: '13px', color: '#1e293b' }}>
                    Simulateur What-If (Scenario de caisse)
                  </p>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '11px', color: '#475569', marginBottom: '4px' }}>
                    <span>Recouvrement simule : <strong>{simRecouvrementPct}%</strong></span>
                    <span>Ajustement : <strong>{Number(simAjustementCaisse || 0).toLocaleString()} ${deviseDefaut}</strong></span>
                  </div>
                  <input
                    type="range"
                    min="0"
                    max="100"
                    value={simRecouvrementPct}
                    onChange={(e) => setSimRecouvrementPct(Number(e.target.value))}
                    style={{ width: '100%', marginBottom: '8px' }}
                  />
                  <input
                    type="number"
                    placeholder="Ajustement ponctuel (+/- ${deviseDefaut})"
                    value={simAjustementCaisse}
                    onChange={(e) => setSimAjustementCaisse(e.target.value)}
                    style={{ ...inputStyle, marginBottom: '8px', fontSize: '13px', padding: '8px 10px' }}
                  />
                  <p style={{ margin: 0, fontSize: '12px', fontWeight: '800', color: '#047857' }}>
                    Scenario simule a 30j : {projectionSimulee30j.toLocaleString()} ${deviseDefaut}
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
                  <div style={{ padding: '10px', backgroundColor: '#f8fafc', borderRadius: '8px', border: '1px solid #e2e8f0', marginBottom: '12px' }}><p style={{ margin: '0 0 6px 0', fontSize: '12px', fontWeight: '700', color: '#0f172a' }}>Encaissement automatique (Virement / PayPal / Wero / Mobile Money)</p><div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}><select value={membreAutoId || (membresNonAJour[0] && membresNonAJour[0].id) || ''} onChange={(e) => setMembreAutoId(e.target.value)} style={{ ...inputStyle, flex: 1, minWidth: '150px', marginBottom: 0 }}>{membresNonAJour.map((m) => (<option key={m.id} value={m.id}>{m.nom}</option>))}</select><select value={modeAuto} onChange={(e) => setModeAuto(e.target.value)} style={{ ...inputStyle, width: '145px', marginBottom: 0 }}><option value='virement'>Virement</option><option value='paypal'>PayPal</option><option value='wero'>Wero</option><option value='mobile_money'>Mobile Money</option></select><button type='button' onClick={() => { const cibleId = membreAutoId || (membresNonAJour[0] && membresNonAJour[0].id); const cible = membresNonAJour.find((m) => String(m.id) === String(cibleId)) || membresNonAJour[0]; if (!cible) { showToast('Aucun membre en retard'); return; } declencherPaiementAutomatique(cible.id, cible.nom, modeAuto, COTISATION_MENSUELLE, new Date().getFullYear()); }} style={{ padding: '9px 12px', borderRadius: '8px', border: 'none', backgroundColor: '#0284c7', color: '#ffffff', fontSize: '12px', fontWeight: '700', cursor: 'pointer' }}>Declencher auto</button></div>{notificationsMembres.length > 0 && (<div style={{ marginTop: '8px', fontSize: '11px', color: '#334155', backgroundColor: '#ffffff', padding: '6px 8px', borderRadius: '6px', border: '1px solid #e2e8f0' }}><strong>Derniere notif membre :</strong> {notificationsMembres[0].message}</div>)}</div>
                  {membresNonAJour.length === 0 ? (
                    <p style={{ margin: 0, fontSize: '12px', color: '#059669', fontWeight: '600' }}>
                      Aucun membre en retard : caisse a jour.
                    </p>
                  ) : (
                    membresNonAJour.map((m) => (
                      <div
                        key={(typeof membreSelectionne !== 'undefined' && membreSelectionne ? membreSelectionne.id : undefined)}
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
                        <span style={{ fontWeight: '700', color: '#9a3412' }}>{(typeof membreSelectionne !== 'undefined' && membreSelectionne ? membreSelectionne.nom : undefined)}</span>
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
                            onClick={() => setEncaissementModal({ membreId: (typeof membreSelectionne !== 'undefined' && membreSelectionne ? membreSelectionne.id : undefined), membreNom: (typeof membreSelectionne !== 'undefined' && membreSelectionne ? membreSelectionne.nom : undefined), montant: String(COTISATION_MENSUELLE), annee: String(new Date().getFullYear()), mode: 'especes' })}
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
                          const estAJour = (typeof membreSelectionne !== 'undefined' && membreSelectionne ? membreSelectionne.statut : undefined) === 'paye' || moisMembre.length > 0;
                          return (
                            <tr
                              key={(typeof membreSelectionne !== 'undefined' && membreSelectionne ? membreSelectionne.id : undefined)}
                              style={{
                                backgroundColor: estAJour ? '#f0fdf4' : '#fff7ed',
                                borderBottom: '1px solid #e2e8f0',
                              }}
                            >
                              <td style={{ padding: '7px 8px', fontWeight: '700', color: '#1e293b' }}>{(typeof membreSelectionne !== 'undefined' && membreSelectionne ? membreSelectionne.nom : undefined)}</td>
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
                            <tr key={(typeof membreSelectionne !== 'undefined' && membreSelectionne ? membreSelectionne.id : undefined)} style={{ borderBottom: '1px solid #e2e8f0' }}>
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
                                {(typeof membreSelectionne !== 'undefined' && membreSelectionne ? membreSelectionne.nom : undefined)}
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
                  const estAJour = (typeof membreSelectionne !== 'undefined' && membreSelectionne ? membreSelectionne.statut : undefined) === 'paye' || moisMembre.length > 0;
                  return (
                    <div
                      key={(typeof membreSelectionne !== 'undefined' && membreSelectionne ? membreSelectionne.id : undefined)}
                      style={{
                        ...cardStyle,
                        borderLeft: `5px solid ${estAJour ? '#10b981' : '#f97316'}`,
                        borderColor: estAJour ? '#6ee7b7' : '#fdba74',
                        backgroundColor: estAJour ? '#f0fdf4' : '#fff7ed',
                      }}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '8px' }}>
                        <div>
                          <p style={{ fontWeight: '800', margin: 0, color: '#1e293b' }}>{(typeof membreSelectionne !== 'undefined' && membreSelectionne ? membreSelectionne.nom : undefined)}</p>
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
                            onClick={() => setEncaissementModal({ membreId: (typeof membreSelectionne !== 'undefined' && membreSelectionne ? membreSelectionne.id : undefined), membreNom: (typeof membreSelectionne !== 'undefined' && membreSelectionne ? membreSelectionne.nom : undefined), montant: String(COTISATION_MENSUELLE), annee: String(new Date().getFullYear()), mode: 'especes' })}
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
                      placeholder="Nom complet *"
                      value={nom}
                      onChange={(e) => setNom(e.target.value)}
                      style={inputStyle}
                      required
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

                  <input
                    placeholder="Rechercher un membre..."
                    value={recherche}
                    onChange={(e) => setRecherche(e.target.value)}
                    style={inputStyle}
                  />

                  {membres
                    .filter((m) => (m.nom || '').toLowerCase().includes(recherche.toLowerCase()))
                    .map((m) => {
                      const detteM = getTotalPretsDuMembre((typeof membreSelectionne !== 'undefined' && membreSelectionne ? membreSelectionne.nom : undefined));
                      return (
                        <div
                          key={(typeof membreSelectionne !== 'undefined' && membreSelectionne ? membreSelectionne.id : undefined)}
                          onClick={() => setMembreSelectionne(m)}
                          style={{ ...cardStyle, padding: '13px', cursor: 'pointer' }}
                        >
                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '8px' }}>
                            <div>
                              <p style={{ fontWeight: '700', margin: 0, color: '#1e293b' }}>{(typeof membreSelectionne !== 'undefined' && membreSelectionne ? membreSelectionne.nom : undefined)}</p>
                              <p
                                style={{
                                  fontSize: '12px',
                                  color: (typeof membreSelectionne !== 'undefined' && membreSelectionne ? membreSelectionne.statut : undefined) === 'paye' ? '#059669' : '#ea580c',
                                  fontWeight: '600',
                                  margin: '2px 0 0 0',
                                }}
                              >
                                {(typeof membreSelectionne !== 'undefined' && membreSelectionne ? membreSelectionne.statut : undefined) === 'paye' ? 'A JOUR' : 'NON A JOUR'}
                                {detteM > 0 ? ` • Dette : ${detteM.toLocaleString()} ${deviseDefaut}` : ''}
                              </p>
                              {((typeof membreSelectionne !== 'undefined' && membreSelectionne ? membreSelectionne.telephone : undefined) || (typeof membreSelectionne !== 'undefined' && membreSelectionne ? membreSelectionne.email : undefined)) && (
                                <p style={{ fontSize: '11px', color: '#64748b', margin: '2px 0 0 0' }}>
                                  {(typeof membreSelectionne !== 'undefined' && membreSelectionne ? membreSelectionne.telephone : undefined) || ''} {(typeof membreSelectionne !== 'undefined' && membreSelectionne ? membreSelectionne.telephone : undefined) && (typeof membreSelectionne !== 'undefined' && membreSelectionne ? membreSelectionne.email : undefined) ? '• ' : ''}
                                  {(typeof membreSelectionne !== 'undefined' && membreSelectionne ? membreSelectionne.email : undefined) || ''}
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