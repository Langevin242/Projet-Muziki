/* MUZIKI_MEMBERS_AND_PAYMENT_TIME */
(function () {
  if (typeof window === "undefined" || window.__MUZIKI_MEMBERS_TIME_V4__) return;
  window.__MUZIKI_MEMBERS_TIME_V4__ = true;

  const MEMBERS = ["Alfred Mbandza","Brice Mbandza","Brice Matingou","Arnaud Nzoungou","Dalin Basimba","Hilaire Mbemba","Jacque Mousikanda","Gheotry Malonga","Tchitche Ngoma","Kembela Bihemi","Rock Vounzi","Karl Koubemba"];
  const MEMBER_ITEMS = MEMBERS.map((fullName, idx) => {
    const parts = fullName.split(" ");
    return {
      id: idx + 1,
      _id: idx + 1,
      membre_id: idx + 1,
      prenom: parts[0] || fullName,
      nom: parts.slice(1).join(" ") || fullName,
      name: fullName,
      fullName
    };
  });

  function formatFrDateTime(d = new Date()) {
    const jours = ["dimanche", "lundi", "mardi", "mercredi", "jeudi", "vendredi", "samedi"];
    const mois = ["janvier", "fevrier", "mars", "avril", "mai", "juin", "juillet", "aout", "septembre", "octobre", "novembre", "decembre"];
    const j = jours[d.getDay()] || "";
    const num = String(d.getDate()).padStart(2, "0");
    const m = mois[d.getMonth()] || "";
    const y = d.getFullYear();
    const hh = String(d.getHours()).padStart(2, "0");
    const mm = String(d.getMinutes()).padStart(2, "0");
    return `${j} ${num} ${m} ${y} a ${hh}h${mm}`;
  }

  let lastStamp = formatFrDateTime();
  let activeMember = MEMBERS[9] || MEMBERS[0];
  let activeMemberId = "10";

  function resolveId(nameOrVal) {
    const s = String(nameOrVal || "").trim().toLowerCase();
    if (/^\d+$/.test(s)) return s;
    const idx = MEMBERS.findIndex((m) => m.toLowerCase() === s || s.includes(m.toLowerCase()) || m.toLowerCase().includes(s));
    return idx >= 0 ? String(idx + 1) : (activeMemberId || "1");
  }

  function fixUrl(u) {
    if (typeof u !== "string" || !u.includes("/api/payer/")) return u;
    lastStamp = formatFrDateTime();
    const idToUse = resolveId(activeMemberId || activeMember);
    return u.replace(/\/api\/payer\/(undefined|null|[a-zA-Z0-9_%-]+)?(\?|$)/i, (match, cur, end) => {
      const cleanId = (!cur || cur === "undefined" || cur === "null") ? idToUse : cur;
      return `/api/payer/${encodeURIComponent(cleanId)}${end || ""}`;
    });
  }

  const origFetch = window.fetch;
  if (typeof origFetch === "function") {
    window.fetch = async function (input, init) {
      if (typeof input === "string") {
        input = fixUrl(input);
      } else if (input && typeof input.url === "string") {
        const nextUrl = fixUrl(input.url);
        if (nextUrl !== input.url) input = new Request(nextUrl, input);
      }
      const res = await origFetch.call(this, input, init);
      const reqUrl = typeof input === "string" ? input : (input && input.url ? input.url : "");
      const method = (init && init.method ? init.method : "GET").toUpperCase();
      if (method === "GET" && reqUrl.includes("/api/") && (reqUrl.includes("membre") || reqUrl.includes("retard") || reqUrl.includes("dashboard") || reqUrl.includes("tresorerie"))) {
        try {
          const json = await res.clone().json();
          if (Array.isArray(json)) {
            return new Response(JSON.stringify(MEMBER_ITEMS), { status: 200, headers: { "Content-Type": "application/json" } });
          }
          if (json && typeof json === "object") {
            if (Array.isArray(json.membres)) json.membres = MEMBER_ITEMS;
            if (Array.isArray(json.retards)) json.retards = MEMBER_ITEMS;
            return new Response(JSON.stringify(json), { status: 200, headers: { "Content-Type": "application/json" } });
          }
        } catch {}
      }
      return res;
    };
  }

  const origXhrOpen = XMLHttpRequest.prototype.open;
  XMLHttpRequest.prototype.open = function (method, url, ...rest) {
    return origXhrOpen.call(this, method, fixUrl(url), ...rest);
  };

  function syncDom() {
    if (!document.body) return;

    document.querySelectorAll("select").forEach((sel) => {
      const hasOld = Array.from(sel.options || []).some((o) => /jean mukendi/i.test(o.text || ""));
      if (hasOld) {
        sel.innerHTML = "";
        MEMBERS.forEach((fullName, i) => {
          const opt = document.createElement("option");
          opt.value = String(i + 1);
          opt.textContent = fullName;
          sel.appendChild(opt);
        });
        sel.value = activeMemberId || "1";
      }
      if (sel.options && sel.selectedIndex >= 0) {
        const txt = (sel.options[sel.selectedIndex].text || "").trim();
        if (MEMBERS.includes(txt)) {
          activeMember = txt;
          activeMemberId = resolveId(txt);
        }
      }
    });

    document.querySelectorAll("div, p, span, strong, li, label").forEach((el) => {
      if (!el.textContent) return;
      const txt = el.textContent.trim();
      if (el.children.length === 0 && /^Jean Mukendi$/i.test(txt)) {
        el.textContent = MEMBERS[0];
      } else if (el.children.length === 0 && (txt.includes("Derniere notif membre") || txt.includes("est confirmee par la tresorerie Muziki"))) {
        let next = txt.replace(/Bonjour\s+(undefined|Membre)/gi, "Bonjour " + activeMember);
        if (!next.includes("Paye le ")) {
          next = next.replace(/\.?$/, "") + ` (Paye le ${lastStamp}).`;
        }
        if (el.textContent !== next) el.textContent = next;
      }
    });

    const heading = Array.from(document.querySelectorAll("h1, h2, h3, h4, div, p, strong")).find((n) =>
      n.children.length <= 1 && /encaissement automatique/i.test((n.textContent || "").trim())
    );
    if (heading && heading.parentElement) {
      let infoBadge = heading.parentElement.querySelector("[data-muziki-pay-dt='1']");
      if (!infoBadge) {
        infoBadge = document.createElement("div");
        infoBadge.setAttribute("data-muziki-pay-dt", "1");
        infoBadge.style.cssText = "font-size:12px;color:#334155;margin:4px 0 8px;font-weight:600;";
        heading.insertAdjacentElement("afterend", infoBadge);
      }
      const expected = `Jour et heure du paiement : ${lastStamp}`;
      if (infoBadge.textContent !== expected) infoBadge.textContent = expected;
    }
  }

  document.addEventListener("change", (ev) => {
    const sel = ev.target;
    if (sel && sel.tagName === "SELECT" && sel.options && sel.selectedIndex >= 0) {
      const txt = (sel.options[sel.selectedIndex].text || "").trim();
      if (MEMBERS.includes(txt)) {
        activeMember = txt;
        activeMemberId = resolveId(txt);
      }
    }
  }, true);

  document.addEventListener("click", (ev) => {
    const btn = ev.target && ev.target.closest ? ev.target.closest("button") : null;
    if (!btn) return;
    const label = (btn.textContent || "").trim().toLowerCase();
    if (label.includes("encaisser") || label.includes("declencher") || label.includes("déclencher")) {
      lastStamp = formatFrDateTime();
      const row = btn.closest("div, li, tr, section");
      if (row) {
        const sel = row.querySelector("select");
        if (sel && sel.options && sel.selectedIndex >= 0) {
          const txt = (sel.options[sel.selectedIndex].text || "").trim();
          if (txt) { activeMember = txt; activeMemberId = resolveId(txt); }
        } else {
          const matched = MEMBERS.find((m) => (row.textContent || "").includes(m));
          if (matched) { activeMember = matched; activeMemberId = resolveId(matched); }
        }
      }
      setTimeout(syncDom, 100);
    }
  }, true);

  setInterval(syncDom, 700);
})();
/* END_MUZIKI_MEMBERS_AND_PAYMENT_TIME */
/* MUZIKI_ZERO_STATE */
(function () {
  if (typeof window === "undefined" || window.__MUZIKI_ZERO_ACTIVE__) return;
  window.__MUZIKI_ZERO_ACTIVE__ = true;

  const isBlankMode = () => localStorage.getItem("muziki_demo_mode") !== "1";

  window.resetMuzikiToZero = function () {
    try {
      const keysToRemove = [];
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        if (k) keysToRemove.push(k);
      }
      keysToRemove.forEach((k) => localStorage.removeItem(k));
      localStorage.setItem("muziki_blank_mode", "1");
      window.location.reload();
    } catch {}
  };

  const zeroPayload = {
    solde: 0,
    reste_net: 0,
    prets: 0,
    depenses: 0,
    membres: [],
    transactions: [],
    retards: [],
    score: 0,
    recouvrement: 0
  };

  const origFetch = window.fetch;
  if (typeof origFetch === "function") {
    window.fetch = async function (input, init) {
      const url = typeof input === "string" ? input : (input && input.url ? input.url : "");
      const method = (init && init.method ? init.method : "GET").toUpperCase();
      if (isBlankMode() && url.includes("projet-muziki.onrender.com/api/") && method === "GET") {
        if (url.includes("/membres") || url.includes("/retards") || url.includes("/transactions") || url.includes("/prets") || url.includes("/depenses")) {
          return new Response(JSON.stringify([]), { status: 200, headers: { "Content-Type": "application/json" } });
        }
        return new Response(JSON.stringify(zeroPayload), { status: 200, headers: { "Content-Type": "application/json" } });
      }
      return origFetch.call(this, input, init);
    };
  }

  const amountWithCountRegex = /^-?\d[\d\s]*\s*\$?(EUR|FCFA|XAF|XOF|USD|CAD|CHF)(\s*\(\d+\))?$/i;
  const currRegex = /(EUR|FCFA|XAF|XOF|USD|CAD|CHF)/i;
  const hasCountRegex = /\(\d+\)$/; 
  const lateRegex = /^Membres en retard\s*\(\d+\)$/i;
  const predRegex = /^Solde estime a 30 jours\s*:/i;
  const rateRegex = /^RECOUVREMENT TEMPS REEL$/i;
  const rateValRegex = /^\d+%\s*\(\d+\/\d+\)$/;

  function zeroDomAmounts() {
    if (!isBlankMode() || !document.body) return;
    const nodes = document.querySelectorAll("div, p, span, strong, h1, h2, h3, h4, a");
    for (let i = 0; i < nodes.length; i++) {
      const el = nodes[i];
      if (el.children.length === 0 && el.textContent) {
        const txt = el.textContent.trim();
        if (amountWithCountRegex.test(txt)) {
          const currMatch = txt.match(currRegex);
          const curr = currMatch ? currMatch[1].toUpperCase() : "EUR";
          const suffix = hasCountRegex.test(txt) ? " (0)" : "";
          const nextVal = "0 " + curr + suffix;
          if (el.textContent !== nextVal) el.textContent = nextVal;
        } else if (lateRegex.test(txt)) {
          if (el.textContent !== "Membres en retard (0)") el.textContent = "Membres en retard (0)";
        } else if (predRegex.test(txt)) {
          if (el.textContent !== "Solde estime a 30 jours : 0") el.textContent = "Solde estime a 30 jours : 0";
        } else if (rateValRegex.test(txt)) {
          if (el.textContent !== "0% (0/0)") el.textContent = "0% (0/0)";
        } else if (txt === "Les Amis de Kinsoundi") {
          el.textContent = "Mon Association";
        } else if (txt.includes("Bonjour undefined")) {
          el.textContent = txt.replace(/Bonjour undefined/g, "Bonjour Membre");
        }
      }
    }
  }

  function injectResetButton() {
    if (!document.body || document.getElementById("muziki-zero-btn")) return;
    const bar = Array.from(document.querySelectorAll("button")).find((b) =>
      /parametres installation|paramètres installation/i.test((b.textContent || "").trim())
    );
    if (!bar || !bar.parentElement) return;

    const btn = document.createElement("button");
    btn.id = "muziki-zero-btn";
    btn.type = "button";
    btn.textContent = "Mode vierge (0)";
    btn.style.cssText = "padding:6px 12px;border-radius:999px;border:1px solid #cbd5e1;background:#ffffff;color:#0f172a;font-weight:700;font-size:12px;cursor:pointer;margin-left:6px;";
    btn.addEventListener("click", () => {
      if (confirm("Remettre toutes les sommes et donnees a 0 ?")) {
        window.resetMuzikiToZero();
      }
    });
    bar.parentElement.appendChild(btn);
  }

  setInterval(() => {
    injectResetButton();
    zeroDomAmounts();
  }, 700);
})();
/* END_MUZIKI_ZERO_STATE */
/* MUZIKI_API_SAFEGUARD */
(function () {
  if (typeof window === "undefined" || window.__MUZIKI_SAFEGUARD_ACTIVE__) return;
  window.__MUZIKI_SAFEGUARD_ACTIVE__ = true;

  let lastClickedMemberName = "";
  let lastClickedMemberId = "";

  document.addEventListener("click", (ev) => {
    try {
      const btn = ev.target && ev.target.closest ? ev.target.closest("button") : null;
      if (!btn) return;
      const label = (btn.textContent || "").trim().toLowerCase();
      if (label === "encaisser" || label === "declencher auto" || label === "déclencher auto") {
        const row = btn.closest("div, li, tr");
        if (row) {
          const sel = row.querySelector("select");
          if (sel && sel.options && sel.selectedIndex >= 0) {
            lastClickedMemberId = sel.value || "";
            lastClickedMemberName = (sel.options[sel.selectedIndex].text || "").trim();
          } else {
            const rawText = (row.textContent || "").replace(/Contacter|Encaisser/gi, "").trim();
            if (rawText) lastClickedMemberName = rawText.split("\n")[0].trim();
          }
        }
      }
    } catch {}
  }, true);

  const origFetch = window.fetch;
  if (typeof origFetch === "function") {
    window.fetch = async function (input, init) {
      let url = typeof input === "string" ? input : (input && input.url ? input.url : "");
      if (url.includes("/api/payer/undefined") || /\/api\/payer\/?(\?|$)/.test(url)) {
        let resolvedId = lastClickedMemberId;
        if (!resolvedId && lastClickedMemberName) {
          try {
            const cached = JSON.parse(localStorage.getItem("muziki_membres") || "[]");
            const found = Array.isArray(cached) ? cached.find((m) => {
              const full = [m?.prenom, m?.nom].filter(Boolean).join(" ") || m?.name || m?.nom || "";
              return full.toLowerCase().includes(lastClickedMemberName.toLowerCase());
            }) : null;
            if (found) resolvedId = found.id ?? found._id ?? found.membreId ?? "";
          } catch {}
        }
        if (resolvedId) {
          url = url.replace("/api/payer/undefined", "/api/payer/" + encodeURIComponent(resolvedId))
                   .replace(/\/api\/payer\/?(\?|$)/, "/api/payer/" + encodeURIComponent(resolvedId) + "$1");
          if (typeof input === "string") input = url;
        }
      }
      return origFetch.call(this, input, init);
    };
  }

  setInterval(() => {
    try {
      document.querySelectorAll("div, p, span").forEach((el) => {
        if (el.children.length === 0 && el.textContent && el.textContent.includes("Bonjour undefined")) {
          const replacement = lastClickedMemberName || "Membre";
          el.textContent = el.textContent.replace("Bonjour undefined", "Bonjour " + replacement);
        }
      });
    } catch {}
  }, 500);
})();
/* END_MUZIKI_API_SAFEGUARD */

import { CoucheInstallationMuziki } from "./muzikiFeatures";

const membreSelectionne = null;
﻿import { useState, useEffect } from 'react';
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
  const [membreSelectionne, setMembreSelectionne] = useState(null);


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
          const statut = (membreSelectionne?.statut || '').trim().toLowerCase();
          if (STATUTS_RETIRES.includes(statut)) return false;
          if (idsRetires.has(String(membreSelectionne?.id))) return false;
          if (nomsRetires.has((membreSelectionne?.nom || '').trim().toLowerCase())) return false;
          return true;
        })
        .map((m) => {
          const ov = overridesActuels[String(membreSelectionne?.id)];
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
                        distantsFiltres.map((m, idx) => String(m.id || '').trim() + '::' + String(m.nom || '').trim().toLowerCase())
      );
      const locauxAajouter = locauxFiltres.filter((m) => {
                        const cle = String(membreSelectionne?.id || '').trim() + '::' + String(membreSelectionne?.nom || '').trim().toLowerCase();
        const nomDejaPresent = distantsFiltres.some(
          (d) => (d.nom || '').trim().toLowerCase() === (membreSelectionne?.nom || '').trim().toLowerCase()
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
    if (!membre) return '';
    const detteM = getTotalPretsDuMembre(membre.nom);
    if (motifMessageContact === 'convocation_reunion') {
      return `Bonjour ${(membre.nom) || "membre"}, vous etes convié(e) a la prochaine reunion Muziki (${titreReunion} - ${dateReunion}). Merci de confirmer votre presence.`;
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
          String(membreSelectionne?.id) !== String(actionMotif.id) &&
          (membreSelectionne?.nom || '').trim().toLowerCase() !== (actionMotif.nom || '').trim().toLowerCase()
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
                    .map((m, idx) => {
                      const detteM = getTotalPretsDuMembre(membreSelectionne?.nom);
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
                                  color: membreSelectionne?.statut === 'paye' ? '#059669' : '#ea580c',
                                  fontWeight: '600',
                                  margin: '2px 0 0 0',
                                }}
                              >
                                {membreSelectionne?.statut === 'paye' ? 'A JOUR' : 'NON A JOUR'}
                                {detteM > 0 ? ` • Dette : ${detteM.toLocaleString()} ${deviseDefaut}` : ''}
                              </p>
                              {(membreSelectionne?.telephone || membreSelectionne?.email) && (
                                <p style={{ fontSize: '11px', color: '#64748b', margin: '2px 0 0 0' }}>
                                  {membreSelectionne?.telephone || ''} {membreSelectionne?.telephone && membreSelectionne?.email ? '• ' : ''}
                                  {membreSelectionne?.email || ''}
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
      tiny.textContent = "Muziki";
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







/* MUZIKI_BRAND_FOOTER_LANGEVINCOM */
(function () {
  if (typeof window === "undefined") return;

  const DEV_KEY = "muziki_langevincom_info";
  const DEFAULT_INFO = {
    studio: "LANGEVINCOM",
    tel: "+33 0 00 00 00 00",
    mail: "contact@langevincom.fr",
    facebook: "https://facebook.com/langevincom",
    linkedin: "https://linkedin.com/company/langevincom",
    instagram: "https://instagram.com/langevincom"
  };

  let capturedTopLogoSvg = null;
  let capturedTopLogoHtml = "";

  function getInfo() {
    try {
      const raw = localStorage.getItem(DEV_KEY);
      return raw ? { ...DEFAULT_INFO, ...JSON.parse(raw) } : { ...DEFAULT_INFO };
    } catch {
      return { ...DEFAULT_INFO };
    }
  }

  function setInfo(val) {
    try {
      localStorage.setItem(DEV_KEY, JSON.stringify(val));
    } catch {}
  }

  function buildLogoNode() {
    if (capturedTopLogoSvg) {
      const clone = capturedTopLogoSvg.cloneNode(true);
      clone.style.width = "18px";
      clone.style.height = "18px";
      clone.style.display = "block";
      clone.style.flexShrink = "0";
      return clone;
    }
    if (capturedTopLogoHtml) {
      const span = document.createElement("span");
      span.innerHTML = capturedTopLogoHtml;
      span.style.display = "inline-flex";
      span.style.alignItems = "center";
      const s = span.querySelector("svg, img");
      if (s) {
        s.style.width = "18px";
        s.style.height = "18px";
        s.style.display = "block";
      }
      return span;
    }
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    svg.setAttribute("viewBox", "0 0 24 24");
    svg.setAttribute("width", "18");
    svg.setAttribute("height", "18");
    svg.style.display = "block";
    svg.style.flexShrink = "0";

    const rect = document.createElementNS("http://www.w3.org/2000/svg", "rect");
    rect.setAttribute("x", "1");
    rect.setAttribute("y", "1");
    rect.setAttribute("width", "22");
    rect.setAttribute("height", "22");
    rect.setAttribute("rx", "6");
    rect.setAttribute("fill", "#0f172a");
    svg.appendChild(rect);

    const bars = [
      { x: "6", y: "10", h: "7", c: "#38bdf8" },
      { x: "11", y: "6", h: "11", c: "#facc15" },
      { x: "16", y: "8", h: "9", c: "#4ade80" }
    ];
    bars.forEach((b) => {
      const el = document.createElementNS("http://www.w3.org/2000/svg", "rect");
      el.setAttribute("x", b.x);
      el.setAttribute("y", b.y);
      el.setAttribute("width", "2.6");
      el.setAttribute("height", b.h);
      el.setAttribute("rx", "1.2");
      el.setAttribute("fill", b.c);
      svg.appendChild(el);
    });
    return svg;
  }

  function maskAndMoveTopMuziki() {
    if (!document.body) return;
    const nodes = Array.from(document.querySelectorAll("div, span, a, button, header, nav"));
    for (let i = 0; i < nodes.length; i++) {
      const el = nodes[i];
      if (!el || !el.closest) continue;
      if (el.id === "muziki-footer-btn" || el.closest("#muziki-footer-btn") || el.closest("#muziki-dev-modal")) continue;

      const rect = el.getBoundingClientRect ? el.getBoundingClientRect() : null;
      if (!rect || rect.top > 180 || rect.height === 0 || rect.width === 0) continue;

      const txt = (el.textContent || "").trim();
      const parentTxt = (el.parentElement && (el.parentElement.textContent || "").trim()) || "";

      if (txt === "Muziki" && rect.left > window.innerWidth * 0.45 && rect.width < 220) {
        const media = el.parentElement && el.parentElement.querySelector ? el.parentElement.querySelector("svg, img") : null;
        if (media) {
          if (!capturedTopLogoSvg && media.tagName.toLowerCase() === "svg") {
            capturedTopLogoSvg = media.cloneNode(true);
          } else if (!capturedTopLogoHtml) {
            capturedTopLogoHtml = media.outerHTML;
          }
        }
        if (el.parentElement && el.parentElement.children.length <= 4 && el.parentElement.getBoundingClientRect().left > window.innerWidth * 0.45) {
          el.parentElement.style.setProperty("display", "none", "important");
        } else {
          el.style.setProperty("display", "none", "important");
        }
      } else if (!txt && rect.left > window.innerWidth * 0.45 && rect.width <= 80 && rect.height <= 80) {
        const hasSvgOrImg = el.querySelector && el.querySelector("svg, img, canvas");
        if (hasSvgOrImg || ["svg", "img", "canvas"].includes(el.tagName.toLowerCase())) {
          if (parentTxt.includes("Muziki") || parentTxt.includes("ESSAI")) {
            const media = el.tagName.toLowerCase() === "svg" || el.tagName.toLowerCase() === "img" ? el : el.querySelector("svg, img");
            if (media) {
              if (!capturedTopLogoSvg && media.tagName.toLowerCase() === "svg") {
                capturedTopLogoSvg = media.cloneNode(true);
              } else if (!capturedTopLogoHtml) {
                capturedTopLogoHtml = media.outerHTML;
              }
            }
            el.style.setProperty("display", "none", "important");
          }
        }
      }
    }
  }

  function showModal() {
    const prev = document.getElementById("muziki-dev-modal");
    if (prev) prev.remove();

    const info = getInfo();
    const wrap = document.createElement("div");
    wrap.id = "muziki-dev-modal";
    wrap.style.cssText = "position:fixed;inset:0;z-index:2147483647;display:flex;align-items:center;justify-content:center;background:rgba(15,23,42,0.65);padding:14px;font-family:system-ui,-apple-system,sans-serif;";

    const panel = document.createElement("div");
    panel.style.cssText = "width:100%;max-width:480px;max-height:88vh;overflow-y:auto;background:#fff;color:#0f172a;border-radius:16px;padding:18px;box-shadow:0 20px 45px rgba(0,0,0,0.35);";

    const top = document.createElement("div");
    top.style.cssText = "display:flex;align-items:center;justify-content:space-between;gap:10px;margin-bottom:12px;";

    const left = document.createElement("div");
    left.style.cssText = "display:flex;align-items:center;gap:8px;font-weight:800;font-size:16px;";
    left.appendChild(buildLogoNode());
    const lbl = document.createElement("span");
    lbl.textContent = "Muziki — Application & LANGEVINCOM";
    left.appendChild(lbl);

    const close = document.createElement("button");
    close.type = "button";
    close.textContent = "Fermer";
    close.style.cssText = "border:none;background:#0f172a;color:#fff;border-radius:8px;padding:6px 11px;font-weight:700;font-size:12px;cursor:pointer;";
    close.onclick = () => wrap.remove();

    top.appendChild(left);
    top.appendChild(close);

    const desc = document.createElement("p");
    desc.style.cssText = "margin:0 0 12px;padding:11px 12px;background:#f8fafc;border:1px solid #e2e8f0;border-radius:10px;font-size:13px;line-height:1.5;";
    desc.textContent = "Muziki est une application de gestion associative dediee au suivi des membres, des cotisations, des roles (President, Tresorerie, Secretaire) et de la tresorerie predictive.";

    const devBox = document.createElement("div");
    devBox.style.cssText = "padding:12px;background:#f1f5f9;border-radius:10px;font-size:13px;line-height:1.6;margin-bottom:12px;";
    devBox.innerHTML =
      "<div><strong>Developpeur :</strong> " + info.studio + "</div>" +
      "<div><strong>Telephone :</strong> <a href='tel:" + info.tel.replace(/\s+/g, "") + "' style='color:#1d4ed8;'>" + info.tel + "</a></div>" +
      "<div><strong>Mail :</strong> <a href='mailto:" + info.mail + "' style='color:#1d4ed8;'>" + info.mail + "</a></div>" +
      "<div><strong>Reseaux sociaux :</strong> " +
      "<a href='" + info.facebook + "' target='_blank' rel='noopener noreferrer' style='color:#1d4ed8;'>Facebook</a> · " +
      "<a href='" + info.linkedin + "' target='_blank' rel='noopener noreferrer' style='color:#1d4ed8;'>LinkedIn</a> · " +
      "<a href='" + info.instagram + "' target='_blank' rel='noopener noreferrer' style='color:#1d4ed8;'>Instagram</a></div>";

    const details = document.createElement("details");
    details.style.cssText = "border:1px solid #cbd5e1;border-radius:10px;padding:10px 12px;";
    const sum = document.createElement("summary");
    sum.textContent = "Modifier les informations LANGEVINCOM";
    sum.style.cssText = "font-size:12px;font-weight:700;cursor:pointer;color:#334155;";

    const form = document.createElement("form");
    form.style.cssText = "display:flex;flex-direction:column;gap:8px;margin-top:10px;";

    const makeField = (labelText, value) => {
      const l = document.createElement("label");
      l.style.cssText = "display:flex;flex-direction:column;gap:3px;font-size:12px;font-weight:600;color:#334155;";
      l.textContent = labelText;
      const i = document.createElement("input");
      i.type = "text";
      i.value = value;
      i.style.cssText = "padding:7px 9px;border:1px solid #cbd5e1;border-radius:8px;font-size:13px;font-weight:400;";
      l.appendChild(i);
      return { l, i };
    };

    const fTel = makeField("Telephone", info.tel);
    const fMail = makeField("Mail", info.mail);
    const fFb = makeField("Facebook", info.facebook);
    const fLi = makeField("LinkedIn", info.linkedin);
    const fIg = makeField("Instagram", info.instagram);

    const save = document.createElement("button");
    save.type = "submit";
    save.textContent = "Enregistrer";
    save.style.cssText = "padding:8px 12px;border:none;border-radius:8px;background:#1d4ed8;color:#fff;font-weight:700;font-size:13px;cursor:pointer;";

    form.appendChild(fTel.l);
    form.appendChild(fMail.l);
    form.appendChild(fFb.l);
    form.appendChild(fLi.l);
    form.appendChild(fIg.l);
    form.appendChild(save);

    form.onsubmit = (e) => {
      e.preventDefault();
      setInfo({
        studio: "LANGEVINCOM",
        tel: fTel.i.value.trim() || DEFAULT_INFO.tel,
        mail: fMail.i.value.trim() || DEFAULT_INFO.mail,
        facebook: fFb.i.value.trim() || DEFAULT_INFO.facebook,
        linkedin: fLi.i.value.trim() || DEFAULT_INFO.linkedin,
        instagram: fIg.i.value.trim() || DEFAULT_INFO.instagram
      });
      showModal();
    };

    details.appendChild(sum);
    details.appendChild(form);

    panel.appendChild(top);
    panel.appendChild(desc);
    panel.appendChild(devBox);
    panel.appendChild(details);
    wrap.appendChild(panel);
    wrap.onclick = (e) => { if (e.target === wrap) wrap.remove(); };
    document.body.appendChild(wrap);
  }

  function syncBottomLeftButton() {
    if (!document.body) return;
    maskAndMoveTopMuziki();

    let btn = document.getElementById("muziki-footer-btn");
    if (!btn) {
      btn = document.createElement("button");
      btn.id = "muziki-footer-btn";
      btn.type = "button";
      btn.style.cssText = "position:fixed;left:10px;bottom:8px;z-index:2147483646;display:inline-flex;align-items:center;gap:6px;padding:5px 11px;border-radius:999px;border:1px solid rgba(15,23,42,0.18);background:rgba(255,255,255,0.96);color:#0f172a;font-size:12px;font-weight:800;cursor:pointer;box-shadow:0 2px 8px rgba(0,0,0,0.12);";
      btn.onclick = (e) => {
        e.preventDefault();
        e.stopPropagation();
        showModal();
      };
      document.body.appendChild(btn);
    }

    if ((capturedTopLogoSvg || capturedTopLogoHtml) && !btn.dataset.logoSynced) {
      btn.dataset.logoSynced = "1";
      btn.innerHTML = "";
      btn.appendChild(buildLogoNode());
      const t = document.createElement("span");
      t.textContent = "Muziki";
      btn.appendChild(t);
    } else if (btn.children.length === 0) {
      btn.appendChild(buildLogoNode());
      const t = document.createElement("span");
      t.textContent = "Muziki";
      btn.appendChild(t);
    }
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", syncBottomLeftButton);
  } else {
    syncBottomLeftButton();
  }
  setInterval(syncBottomLeftButton, 600);
})();
/* END_MUZIKI_BRAND_FOOTER_LANGEVINCOM */




/* MUZIKI_TRESORERIE_MOBILE_DIAGRAMS */
(function () {
  if (typeof window === "undefined" || window.__MUZIKI_TRESORERIE_MOBILE_DIAGRAMS__) return;
  window.__MUZIKI_TRESORERIE_MOBILE_DIAGRAMS__ = true;

  const MONTHLY_EXPECTED_EUR = 25;

  const MOTIFS_LIST = [
    "Voiture en panne",
    "Perte d'emploi",
    "Parent malade",
    "Frais de scolarite",
    "Urgence medicale",
    "Logement / Loyer",
    "Materiel / Equipement",
    "Evenement associatif",
    "Autre motif (saisie libre)"
  ];

  const MEMBERS_12 = [
    "Alfred Mbandza",
    "Brice Mbandza",
    "Brice Matingou",
    "Arnaud Nzoungou",
    "Dalin Basimba",
    "Hilaire Mbemba",
    "Jacque Mousikanda",
    "Gheotry Malonga",
    "Tchitche Ngoma",
    "Kembela Bihemi",
    "Rock Vounzi",
    "Karl Koubemba"
  ];

  function isTresorerieScreen() {
    const bodyTxt = (document.body && document.body.innerText) || "";
    const hasTresorerieHeader = /muzikis*-s*tresorerie/i.test(bodyTxt) || /recouvrement temps reel/i.test(bodyTxt) || /solde du compte/i.test(bodyTxt);
    const isHomeOnly = /bienvenue sur muziki/i.test(bodyTxt) && !/recouvrement temps reel/i.test(bodyTxt) && !/solde du compte/i.test(bodyTxt);
    return hasTresorerieHeader && !isHomeOnly;
  }

  function getNowStamp() {
    const now = new Date();
    const dateStr = now.toLocaleDateString("fr-FR", {
      weekday: "long",
      day: "2-digit",
      month: "2-digit",
      year: "numeric"
    });
    const timeStr = now.toLocaleTimeString("fr-FR", {
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit"
    });
    return { dateStr, timeStr, isoStamp: now.toISOString(), fullLabel: dateStr + " a " + timeStr };
  }

  function setNativeInputValue(input, val) {
    if (!input) return;
    const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, "value")?.set;
    if (setter) {
      setter.call(input, val);
    } else {
      input.value = val;
    }
    input.dispatchEvent(new Event("input", { bubbles: true }));
    input.dispatchEvent(new Event("change", { bubbles: true }));
  }

  function upgradeMotifInputsToSelects() {
    if (!document.body) return;
    const inputs = Array.from(document.querySelectorAll("input[placeholder='Motif'], input[placeholder*='Motif' i]"));
    inputs.forEach((inp) => {
      if (inp.dataset.motifUpgraded === "1") return;
      inp.dataset.motifUpgraded = "1";

      const wrap = document.createElement("div");
      wrap.className = "muziki-motif-dropdown-wrap";
      wrap.style.cssText = "display:flex;flex-direction:column;gap:6px;margin:6px 0;width:100%;";

      const sel = document.createElement("select");
      sel.style.cssText = "width:100%;padding:11px 14px;border-radius:14px;border:1.5px solid #e2e8f0;background:linear-gradient(135deg,#ffffff,#f8fafc);color:#0f172a;font-size:14px;font-weight:600;box-shadow:0 4px 12px rgba(15,23,42,0.06);outline:none;";

      const ph = document.createElement("option");
      ph.value = "";
      ph.textContent = "Choisir un motif...";
      sel.appendChild(ph);

      MOTIFS_LIST.forEach((m) => {
        const op = document.createElement("option");
        op.value = m;
        op.textContent = m;
        sel.appendChild(op);
      });

      const customInp = inp.cloneNode(true);
      customInp.style.display = "none";
      customInp.placeholder = "Preciser le motif...";

      inp.style.display = "none";
      inp.parentNode.insertBefore(wrap, inp);
      wrap.appendChild(sel);
      wrap.appendChild(customInp);

      sel.addEventListener("change", () => {
        if (sel.value === "Autre motif (saisie libre)") {
          customInp.style.display = "block";
          customInp.focus();
          setNativeInputValue(inp, customInp.value || "");
        } else {
          customInp.style.display = "none";
          setNativeInputValue(inp, sel.value);
        }
      });

      customInp.addEventListener("input", () => {
        setNativeInputValue(inp, customInp.value);
      });
    });
  }

  function injectAutoDateTimeInEncaisserModal() {
    if (!document.body) return;
    const headings = Array.from(document.querySelectorAll("h1, h2, h3, h4, div, p, span, strong"));
    const modalTitle = headings.find((el) => {
      const t = (el.textContent || "").trim();
      return /^Encaissers*-/i.test(t) && el.children.length <= 2;
    });
    if (!modalTitle) return;

    const container = modalTitle.closest("div[style*='position: fixed'], div[class*='modal'], form") || modalTitle.parentElement;
    if (!container) return;

    const stamp = getNowStamp();
    let dtBox = container.querySelector("#muziki-encaisser-auto-dt");
    if (!dtBox) {
      dtBox = document.createElement("div");
      dtBox.id = "muziki-encaisser-auto-dt";
      dtBox.style.cssText = "margin:8px 0 12px;padding:11px 14px;border-radius:14px;background:linear-gradient(135deg,#ecfdf5,#eff6ff);border:1px solid #6ee7b7;color:#0f172a;font-size:12px;font-weight:700;text-align:center;";
      modalTitle.insertAdjacentElement("afterend", dtBox);
    }
    dtBox.dataset.isoTimestamp = stamp.isoStamp;
    dtBox.dataset.formattedDateTime = stamp.fullLabel;
    dtBox.textContent = "Enregistre auto : " + stamp.fullLabel + " · Base : " + MONTHLY_EXPECTED_EUR + " EUR/mois";
  }

  function applyExpectedMonthly25() {
    if (!document.body) return;
    const nodes = Array.from(document.querySelectorAll("div, p, span, strong, li, label"));
    nodes.forEach((el) => {
      if (el.children.length === 0 && el.textContent) {
        const txt = el.textContent.trim();
        if (/cotisation de 20 EUR/i.test(txt)) {
          el.textContent = txt.replace(/cotisation de 20 EUR/gi, "cotisation de " + MONTHLY_EXPECTED_EUR + " EUR");
        } else if (/montant mensuel attendus*:/i.test(txt) && txt.includes("20")) {
          el.textContent = txt.replace(/20/g, String(MONTHLY_EXPECTED_EUR));
        }
      }
    });
  }

  function buildPivotTableHtml(mode) {
    if (mode === "par_motif") {
      const rows = MOTIFS_LIST.filter((m) => !m.startsWith("Autre motif"))
        .map((m) => "<tr><td style='padding:7px 10px;border-bottom:1px solid #f1f5f9;font-weight:600;color:#0f172a;'>" + m + "</td><td style='padding:7px 10px;border-bottom:1px solid #f1f5f9;text-align:right;color:#7c3aed;font-weight:700;'>0</td><td style='padding:7px 10px;border-bottom:1px solid #f1f5f9;text-align:right;color:#059669;font-weight:700;'>0 EUR</td></tr>")
        .join("");
      return "<div style='overflow-x:auto;border-radius:12px;border:1px solid #e2e8f0;background:#fff;'><table style='width:100%;border-collapse:collapse;font-size:12px;'><thead><tr style='background:linear-gradient(90deg,#fdf2f8,#eff6ff);color:#0f172a;'><th style='padding:8px 10px;text-align:left;'>Motif</th><th style='padding:8px 10px;text-align:right;'>Cas</th><th style='padding:8px 10px;text-align:right;'>Total</th></tr></thead><tbody>" + rows + "</tbody></table></div>";
    }
    if (mode === "mensuel_25") {
      const expectedTotal = MEMBERS_12.length * MONTHLY_EXPECTED_EUR;
      return "<div style='padding:12px;border-radius:12px;background:linear-gradient(135deg,#fffbeb,#fdf2f8);border:1px solid #fde68a;font-size:12px;line-height:1.65;color:#0f172a;text-align:center;'><div><strong>Cotisation mensuelle :</strong> <span style='color:#db2777;font-weight:800;'>25 EUR / membre</span></div><div><strong>Membres actifs :</strong> <span style='color:#2563eb;font-weight:800;'>" + MEMBERS_12.length + "</span></div><div><strong>Objectif mensuel :</strong> <span style='color:#059669;font-weight:800;'>" + expectedTotal + " EUR</span></div></div>";
    }
    const memberRows = MEMBERS_12
      .map((name) => "<tr><td style='padding:6px 10px;border-bottom:1px solid #f1f5f9;font-weight:600;color:#0f172a;'>" + name + "</td><td style='padding:6px 10px;border-bottom:1px solid #f1f5f9;text-align:right;color:#2563eb;font-weight:700;'>25 EUR</td><td style='padding:6px 10px;border-bottom:1px solid #f1f5f9;text-align:right;color:#059669;font-weight:700;'>0 EUR</td></tr>")
      .join("");
    return "<div style='overflow-x:auto;border-radius:12px;border:1px solid #e2e8f0;background:#fff;'><table style='width:100%;border-collapse:collapse;font-size:12px;'><thead><tr style='background:linear-gradient(90deg,#eff6ff,#f0fdf4);color:#0f172a;'><th style='padding:8px 10px;text-align:left;'>Membre</th><th style='padding:8px 10px;text-align:right;'>Attendu</th><th style='padding:8px 10px;text-align:right;'>Paye</th></tr></thead><tbody>" + memberRows + "</tbody></table></div>";
  }

  function buildTrendDiagramHtml(diag) {
    if (diag === "neon_bars") {
      return "<div style='padding:12px;border-radius:14px;background:linear-gradient(135deg,#0f172a,#1e1b4b);color:#ffffff;font-size:12px;'>" +
        "<div style='font-weight:800;margin-bottom:10px;text-align:center;color:#f472b6;'>Flux Mensuels · Base 25 EUR</div>" +
        "<div style='display:flex;align-items:flex-end;justify-content:space-around;gap:8px;height:78px;padding:6px 4px;'>" +
        "<div style='display:flex;flex-direction:column;align-items:center;gap:4px;flex:1;'><div style='width:100%;max-width:26px;height:42px;border-radius:8px 8px 3px 3px;background:linear-gradient(180deg,#38bdf8,#2563eb);'></div><span style='font-size:10px;color:#cbd5e1;'>S1</span></div>" +
        "<div style='display:flex;flex-direction:column;align-items:center;gap:4px;flex:1;'><div style='width:100%;max-width:26px;height:58px;border-radius:8px 8px 3px 3px;background:linear-gradient(180deg,#a855f7,#ec4899);'></div><span style='font-size:10px;color:#cbd5e1;'>S2</span></div>" +
        "<div style='display:flex;flex-direction:column;align-items:center;gap:4px;flex:1;'><div style='width:100%;max-width:26px;height:36px;border-radius:8px 8px 3px 3px;background:linear-gradient(180deg,#fbbf24,#f97316);'></div><span style='font-size:10px;color:#cbd5e1;'>S3</span></div>" +
        "<div style='display:flex;flex-direction:column;align-items:center;gap:4px;flex:1;'><div style='width:100%;max-width:26px;height:68px;border-radius:8px 8px 3px 3px;background:linear-gradient(180deg,#34d399,#10b981);'></div><span style='font-size:10px;color:#cbd5e1;'>S4</span></div>" +
        "</div></div>";
    }
    if (diag === "vivid_donut") {
      return "<div style='padding:12px;border-radius:14px;background:#fff;border:1px solid #e2e8f0;display:flex;flex-direction:column;align-items:center;gap:10px;font-size:12px;'>" +
        "<div style='width:74px;height:74px;border-radius:999px;background:conic-gradient(#ff2a85 0% 32%, #00d2ff 32% 62%, #ffbe0b 62% 84%, #06d6a0 84% 100%);display:flex;align-items:center;justify-content:center;box-shadow:0 8px 20px rgba(255,42,133,0.22);'>" +
        "<div style='width:42px;height:42px;border-radius:999px;background:#ffffff;display:flex;align-items:center;justify-content:center;font-weight:800;font-size:11px;color:#0f172a;'>25</div></div>" +
        "<div style='display:flex;flex-wrap:wrap;justify-content:center;gap:6px;font-size:11px;'>" +
        "<span style='padding:2px 8px;border-radius:999px;background:#fdf2f8;color:#db2777;font-weight:700;'>● Panne auto</span>" +
        "<span style='padding:2px 8px;border-radius:999px;background:#eff6ff;color:#0284c7;font-weight:700;'>● Emploi</span>" +
        "<span style='padding:2px 8px;border-radius:999px;background:#fefce8;color:#ca8a04;font-weight:700;'>● Parent malade</span>" +
        "<span style='padding:2px 8px;border-radius:999px;background:#ecfdf5;color:#059669;font-weight:700;'>● Cotis 25</span>" +
        "</div></div>";
    }
    if (diag === "pulse_wave") {
      return "<div style='padding:12px;border-radius:14px;background:linear-gradient(135deg,#fff1f2,#eef2ff);border:1px solid #e0e7ff;font-size:12px;'>" +
        "<div style='font-weight:800;text-align:center;margin-bottom:8px;color:#4338ca;'>Dynamique Recouvrement (25 EUR)</div>" +
        "<svg viewBox='0 0 240 64' style='width:100%;height:64px;display:block;'>" +
        "<defs><linearGradient id='muzikiGradLine' x1='0%' y1='0%' x2='100%' y2='0%'><stop offset='0%' stop-color='#ec4899'/><stop offset='50%' stop-color='#8b5cf6'/><stop offset='100%' stop-color='#06b6d4'/></linearGradient></defs>" +
        "<path d='M 6 52 Q 55 46, 85 32 T 155 24 T 234 10' fill='none' stroke='url(#muzikiGradLine)' stroke-width='4' stroke-linecap='round'/>" +
        "<circle cx='85' cy='32' r='4.5' fill='#ec4899'/><circle cx='155' cy='24' r='4.5' fill='#8b5cf6'/><circle cx='234' cy='10' r='5' fill='#06b6d4'/>" +
        "</svg></div>";
    }
    if (diag === "gauge_25") {
      return "<div style='padding:12px;border-radius:14px;background:#ffffff;border:1px solid #e2e8f0;font-size:12px;'>" +
        "<div style='display:flex;justify-content:space-between;font-weight:800;margin-bottom:6px;'><span style='color:#0f172a;'>Objectif 25 EUR / mois</span><span style='color:#ec4899;'>300 EUR / 12m</span></div>" +
        "<div style='height:12px;width:100%;border-radius:999px;background:#f1f5f9;overflow:hidden;padding:2px;'>" +
        "<div style='height:100%;width:68%;border-radius:999px;background:linear-gradient(90deg,#f97316,#ec4899,#8b5cf6);'></div>" +
        "</div>" +
        "<div style='margin-top:8px;display:flex;justify-content:space-between;font-size:11px;color:#475569;'><span>0 EUR</span><span>Cible 25 EUR/pers</span><span>100%</span></div></div>";
    }
    return "<div style='padding:12px;border-radius:14px;background:linear-gradient(135deg,#f0f9ff,#fefce8);border:1px solid #bae6fd;font-size:12px;'>" +
      "<div style='font-weight:800;text-align:center;margin-bottom:8px;color:#0369a1;'>Comparatif Cible 25 EUR vs Reel</div>" +
      "<div style='display:flex;flex-direction:column;gap:8px;'>" +
      "<div><div style='display:flex;justify-content:space-between;font-size:11px;font-weight:700;margin-bottom:3px;'><span>Attendu (25 EUR/mois)</span><span>100%</span></div><div style='height:10px;border-radius:999px;background:#e0f2fe;overflow:hidden;'><div style='width:100%;height:100%;background:linear-gradient(90deg,#0284c7,#38bdf8);border-radius:999px;'></div></div></div>" +
      "<div><div style='display:flex;justify-content:space-between;font-size:11px;font-weight:700;margin-bottom:3px;'><span>Encaisse</span><span>0%</span></div><div style='height:10px;border-radius:999px;background:#dcfce7;overflow:hidden;'><div style='width:12%;height:100%;background:linear-gradient(90deg,#10b981,#a3e635);border-radius:999px;'></div></div></div>" +
      "</div></div>";
  }

  function syncTresorerieMenus() {
    const existing = document.getElementById("muziki-tcd-bi-suite");
    if (!isTresorerieScreen()) {
      if (existing) existing.remove();
      return;
    }
    if (existing) return;

    const anchor = Array.from(document.querySelectorAll("button")).find((b) =>
      /export csv|sauvegarde json|whatsapp/i.test((b.textContent || "").trim())
    );
    const parent = anchor ? anchor.parentElement : document.querySelector("main") || document.body;
    if (!parent) return;

    const suite = document.createElement("div");
    suite.id = "muziki-tcd-bi-suite";
    suite.style.cssText = "width:100%;max-width:560px;margin:16px auto;padding:16px 14px;border-radius:20px;background:linear-gradient(180deg,#ffffff 0%,#f8fafc 100%);border:1px solid #e2e8f0;box-shadow:0 12px 30px rgba(15,23,42,0.08);display:flex;flex-direction:column;align-items:center;gap:14px;box-sizing:border-box;";

    const badge = document.createElement("div");
    badge.style.cssText = "padding:5px 12px;border-radius:999px;background:linear-gradient(90deg,#ec4899,#8b5cf6,#06b6d4);color:#ffffff;font-size:11px;font-weight:800;letter-spacing:0.3px;text-align:center;";
    badge.textContent = "TRESORERIE MOBILE · COTISATION 25 EUR/MOIS";
    suite.appendChild(badge);

    const stack = document.createElement("div");
    stack.style.cssText = "width:100%;max-width:440px;margin:0 auto;display:flex;flex-direction:column;align-items:stretch;gap:14px;";

    // 1. Menu deroulant Tableau croise dynamique (sans Power BI)
    const tcdCard = document.createElement("div");
    tcdCard.style.cssText = "width:100%;border:1px solid #e2e8f0;border-radius:16px;padding:12px;background:#ffffff;box-shadow:0 4px 14px rgba(15,23,42,0.04);box-sizing:border-box;";

    const tcdLbl = document.createElement("label");
    tcdLbl.textContent = "Tableau croise dynamique";
    tcdLbl.style.cssText = "display:block;font-size:13px;font-weight:800;margin-bottom:8px;color:#0f172a;text-align:center;";

    const tcdSel = document.createElement("select");
    tcdSel.style.cssText = "width:100%;padding:10px 12px;border-radius:12px;border:1.5px solid #c4b5fd;background:#faf5ff;color:#3b0764;font-size:13px;font-weight:700;margin-bottom:10px;text-align:center;cursor:pointer;";
    [
      { v: "par_membre", l: "TCD par membre (25 EUR/mois)" },
      { v: "par_motif", l: "TCD par motif" },
      { v: "mensuel_25", l: "TCD objectif mensuel (25 EUR)" }
    ].forEach((o) => {
      const op = document.createElement("option");
      op.value = o.v;
      op.textContent = o.l;
      tcdSel.appendChild(op);
    });

    const tcdOut = document.createElement("div");
    tcdOut.innerHTML = buildPivotTableHtml(tcdSel.value);
    tcdSel.addEventListener("change", () => {
      tcdOut.innerHTML = buildPivotTableHtml(tcdSel.value);
    });

    tcdCard.appendChild(tcdLbl);
    tcdCard.appendChild(tcdSel);
    tcdCard.appendChild(tcdOut);

    // 2. Menu deroulant Diagrammes (couleurs vives, design tendance)
    const diagCard = document.createElement("div");
    diagCard.style.cssText = "width:100%;border:1px solid #e2e8f0;border-radius:16px;padding:12px;background:#ffffff;box-shadow:0 4px 14px rgba(15,23,42,0.04);box-sizing:border-box;";

    const diagLbl = document.createElement("label");
    diagLbl.textContent = "Diagrammes";
    diagLbl.style.cssText = "display:block;font-size:13px;font-weight:800;margin-bottom:8px;color:#0f172a;text-align:center;";

    const diagSel = document.createElement("select");
    diagSel.style.cssText = "width:100%;padding:10px 12px;border-radius:12px;border:1.5px solid #f9a8d4;background:#fdf2f8;color:#831843;font-size:13px;font-weight:700;margin-bottom:10px;text-align:center;cursor:pointer;";
    [
      { v: "neon_bars", l: "Barres Neon — Hebdo (25 EUR)" },
      { v: "vivid_donut", l: "Anneau Pop — Motifs & Cotisations" },
      { v: "pulse_wave", l: "Courbe Fluide — Recouvrement" },
      { v: "gauge_25", l: "Jauge Progression — Objectif 25 EUR" },
      { v: "compare_25", l: "Comparatif — Attendu vs Encaisse" }
    ].forEach((o) => {
      const op = document.createElement("option");
      op.value = o.v;
      op.textContent = o.l;
      diagSel.appendChild(op);
    });

    const diagOut = document.createElement("div");
    diagOut.innerHTML = buildTrendDiagramHtml(diagSel.value);
    diagSel.addEventListener("change", () => {
      diagOut.innerHTML = buildTrendDiagramHtml(diagSel.value);
    });

    diagCard.appendChild(diagLbl);
    diagCard.appendChild(diagSel);
    diagCard.appendChild(diagOut);

    stack.appendChild(tcdCard);
    stack.appendChild(diagCard);
    suite.appendChild(stack);

    if (anchor && anchor.parentElement) {
      anchor.parentElement.insertAdjacentElement("afterend", suite);
    } else {
      parent.appendChild(suite);
    }
  }

  document.addEventListener("click", (ev) => {
    const btn = ev.target && ev.target.closest ? ev.target.closest("button") : null;
    if (!btn) return;
    const label = (btn.textContent || "").trim().toLowerCase();
    if (label.includes("valider l'encaissement") || label.includes("encaisser")) {
      const stamp = getNowStamp();
      try {
        const hist = JSON.parse(localStorage.getItem("muziki_encaissements_horodates") || "[]");
        hist.unshift({ horodatage: stamp.fullLabel, iso: stamp.isoStamp, montantAttenduMensuel: MONTHLY_EXPECTED_EUR });
        localStorage.setItem("muziki_encaissements_horodates", JSON.stringify(hist.slice(0, 100)));
      } catch {}
    }
  }, true);

  function tickAll() {
    upgradeMotifInputsToSelects();
    injectAutoDateTimeInEncaisserModal();
    applyExpectedMonthly25();
    syncTresorerieMenus();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", tickAll);
  } else {
    tickAll();
  }
  setInterval(tickAll, 600);
})();
/* END_MUZIKI_TRESORERIE_MOBILE_DIAGRAMS */



/* MUZIKI_HIDE_ARCHIVED_CARDS */
(function () {
  if (typeof window === "undefined" || window.__MUZIKI_HIDE_ARCHIVED_CARDS__) return;
  window.__MUZIKI_HIDE_ARCHIVED_CARDS__ = true;

  const EXTRA_REMOVED_KEY = "muziki_membres_retires_liste";
  let lastClickedName = "";

  function norm(s) {
    return String(s || "").toLowerCase().replace(/[^a-zàâäéèêëîïôöùûüç0-9 ]+/gi, " ").replace(/\s+/g, " ").trim();
  }

  function collectArchivedNames() {
    const names = new Set();

    try {
      const raw = localStorage.getItem(EXTRA_REMOVED_KEY);
      const arr = raw ? JSON.parse(raw) : [];
      if (Array.isArray(arr)) {
        arr.forEach((item) => {
          const n = norm(item && item.nom ? item.nom : item);
          if (n) names.add(n);
        });
      }
    } catch (e) {}

    const allEls = Array.from(document.querySelectorAll("div, li, p, span, strong"));
    allEls.forEach((el) => {
      if (el.children.length > 2) return;
      const txt = (el.textContent || "").trim();
      if (txt.indexOf("Retire le") !== -1 || txt.indexOf("archive 2 ans") !== -1) {
        const beforeDash = txt.split(/[—–-]/)[0] || "";
        const cleaned = norm(beforeDash);
        if (cleaned) names.add(cleaned);
      }
    });

    return names;
  }

  function findMemberCardContainer(btn) {
    let cur = btn.parentElement;
    let best = cur;
    for (let depth = 0; depth < 5 && cur; depth++) {
      const txt = cur.textContent || "";
      const retireCount = (txt.match(/Retirer\s*\(motif\)/gi) || []).length;
      if (retireCount === 1) {
        best = cur;
      } else if (retireCount > 1) {
        break;
      }
      cur = cur.parentElement;
    }
    return best;
  }

  function extractCardName(card) {
    if (!card) return "";
    const heading = card.querySelector("h1, h2, h3, h4, strong, b");
    const raw = heading ? (heading.textContent || "") : ((card.textContent || "").split(/[\r\n]+/)[0] || "");
    return norm(raw.replace(/Modifier|Contacter|Retirer\s*\(motif\)|Retirer|NON A JOUR|A JOUR/gi, ""));
  }

  function syncHiddenArchivedCards() {
    if (!document.body) return;
    const archived = collectArchivedNames();
    if (archived.size === 0) return;

    const buttons = Array.from(document.querySelectorAll("button"));
    buttons.forEach((btn) => {
      const label = (btn.textContent || "").trim();
      if (!/^Retirer(\s*\(motif\))?$/i.test(label)) return;

      const card = findMemberCardContainer(btn);
      if (!card) return;
      if (card.textContent && card.textContent.indexOf("Archives ex-membres") !== -1) return;

      const cardName = extractCardName(card);
      if (!cardName) return;

      let matched = false;
      archived.forEach((archName) => {
        if (!archName) return;
        const archTokens = archName.split(" ").filter(Boolean);
        const cardTokens = cardName.split(" ").filter(Boolean);
        const lastArch = archTokens[archTokens.length - 1] || "";
        const lastCard = cardTokens[cardTokens.length - 1] || "";
        if (
          cardName === archName ||
          (lastArch && lastCard && lastArch === lastCard) ||
          cardName.indexOf(archName) !== -1 ||
          archName.indexOf(cardName) !== -1
        ) {
          matched = true;
        }
      });

      if (matched) {
        card.style.setProperty("display", "none", "important");
      } else {
        card.style.removeProperty("display");
      }
    });
  }

  document.addEventListener("click", (ev) => {
    const btn = ev.target && ev.target.closest ? ev.target.closest("button") : null;
    if (!btn) return;
    const label = (btn.textContent || "").trim().toLowerCase();

    if (label.indexOf("retirer") !== -1) {
      const card = findMemberCardContainer(btn);
      const n = extractCardName(card);
      if (n) lastClickedName = n;
    }

    if (lastClickedName && (label.indexOf("valider") !== -1 || label.indexOf("confirmer") !== -1 || label.indexOf("enregistrer") !== -1)) {
      try {
        const raw = localStorage.getItem(EXTRA_REMOVED_KEY);
        const arr = raw ? JSON.parse(raw) : [];
        const list = Array.isArray(arr) ? arr : [];
        if (!list.some((x) => norm(x && x.nom ? x.nom : x) === lastClickedName)) {
          list.push({ nom: lastClickedName, date: new Date().toISOString() });
          localStorage.setItem(EXTRA_REMOVED_KEY, JSON.stringify(list));
        }
      } catch (e) {}
      setTimeout(syncHiddenArchivedCards, 50);
    }
  }, true);

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", syncHiddenArchivedCards);
  } else {
    syncHiddenArchivedCards();
  }
  setInterval(syncHiddenArchivedCards, 350);
})();
/* END_MUZIKI_HIDE_ARCHIVED_CARDS */

/* MUZIKI_PRESERVE_MEMBER_EDIT */
(function () {
  if (typeof window === "undefined" || window.__MUZIKI_PRESERVE_MEMBER_EDIT__) return;
  window.__MUZIKI_PRESERVE_MEMBER_EDIT__ = true;

  const PROFILES_KEY = "muziki_membres_fiches_completes";
  const MEMBERS_STORE_KEY = "muziki_membres_actifs_clean";

  function normText(s) {
    return String(s || "")
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase()
      .replace(/[^a-z0-9 ]+/g, " ")
      .replace(/\s+/g, " ")
      .trim();
  }

  function fullNameKey(nom, prenom) {
    const a = normText(nom);
    const b = normText(prenom);
    if (a && b) return [a, b].sort().join("|");
    return (a + " " + b).trim().split(" ").filter(Boolean).sort().join("|");
  }

  function loadProfiles() {
    try {
      const raw = localStorage.getItem(PROFILES_KEY);
      const obj = raw ? JSON.parse(raw) : {};
      return obj && typeof obj === "object" ? obj : {};
    } catch (e) {
      return {};
    }
  }

  function saveProfile(key, data) {
    if (!key) return;
    try {
      const map = loadProfiles();
      map[key] = Object.assign({}, map[key] || {}, data);
      localStorage.setItem(PROFILES_KEY, JSON.stringify(map));
    } catch (e) {}
  }

  function getSavedMembers() {
    try {
      const raw = localStorage.getItem(MEMBERS_STORE_KEY);
      const arr = raw ? JSON.parse(raw) : [];
      return Array.isArray(arr) ? arr : [];
    } catch (e) {
      return [];
    }
  }

  function saveMembers(list) {
    try {
      localStorage.setItem(MEMBERS_STORE_KEY, JSON.stringify(list));
    } catch (e) {}
  }

  function findCardByButton(btn) {
    let cur = btn.parentElement;
    let best = cur;
    for (let i = 0; i < 7 && cur; i++) {
      const txt = cur.textContent || "";
      const c = (txt.match(/\bModifier\b/g) || []).length;
      if (c === 1) best = cur;
      else if (c > 1) break;
      cur = cur.parentElement;
    }
    return best;
  }

  function extractExistingFromStorageAndCard(card, fallbackLabel) {
    const cardText = card ? (card.innerText || card.textContent || "") : "";
    const linesArr = cardText
      .split(/[\r\n]+/)
      .map((s) => s.trim())
      .filter((s) => s && !/^(Modifier|Contacter|Retirer\s*\(motif\)|Retirer|NON A JOUR|A JOUR)$/i.test(s));

    const headingEl = card ? card.querySelector("h1, h2, h3, h4, strong, b") : null;
    const rawName = (headingEl ? headingEl.textContent : (linesArr[0] || fallbackLabel || ""))
      .replace(/Modifier|Contacter|Retirer\s*\(motif\)|Retirer|NON A JOUR|A JOUR/gi, "")
      .trim();

    const parts = rawName.split(/\s+/).filter(Boolean);
    let prenom = parts.length > 1 ? parts[0] : "";
    let nom = parts.length > 1 ? parts.slice(1).join(" ") : rawName;
    let telephone = "";
    let email = "";
    let adresse = "";
    let nomFemme = "";
    let nomsEnfants = "";
    let nombreEnfants = "0";
    let dateNaissance = "";
    let dateAdhesion = "";
    let cotisation = "25";

    // Extraire telephone ou mail presents directement sur la carte
    const telMatch = cardText.match(/(\+?\d[\d\s.-]{6,}\d)/);
    if (telMatch) telephone = telMatch[1].trim();
    const mailMatch = cardText.match(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i);
    if (mailMatch) email = mailMatch[0].trim();

    const targetNorm = normText(rawName);
    const targetKey = fullNameKey(nom, prenom) || targetNorm;

    // Chercher dans toutes les cles localStorage existantes
    try {
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        if (!k) continue;
        const parsed = JSON.parse(localStorage.getItem(k) || "null");
        const candidates = [];
        if (Array.isArray(parsed)) {
          parsed.forEach((item) => { if (item && typeof item === "object") candidates.push(item); });
        } else if (parsed && typeof parsed === "object") {
          Object.values(parsed).forEach((v) => { if (v && typeof v === "object") candidates.push(v); });
          candidates.push(parsed);
        }

        for (let j = 0; j < candidates.length; j++) {
          const c = candidates[j];
          const cFull = normText(((c.prenom || c.firstName || "") + " " + (c.nom || c.lastName || c.name || c.fullDisplay || "")).trim());
          const cKey = fullNameKey(c.nom || c.lastName || c.name || "", c.prenom || c.firstName || "");
          const isMatch = Boolean(
            (targetKey && cKey && cKey === targetKey) ||
            (targetNorm && cFull && (cFull === targetNorm || cFull.indexOf(targetNorm) !== -1 || targetNorm.indexOf(cFull) !== -1))
          );
          if (!isMatch) continue;

          if (c.nom || c.lastName) nom = String(c.nom || c.lastName).trim() || nom;
          if (c.prenom || c.firstName) prenom = String(c.prenom || c.firstName).trim() || prenom;
          if (c.nomFemme || c.epouse || c.femme || c.conjointe) nomFemme = String(c.nomFemme || c.epouse || c.femme || c.conjointe).trim() || nomFemme;
          if (c.nomsEnfants || c.enfantsNoms || c.enfants) {
            nomsEnfants = Array.isArray(c.enfants) ? c.enfants.join(", ") : String(c.nomsEnfants || c.enfantsNoms || c.enfants).trim();
          }
          if (c.nombreEnfants != null) nombreEnfants = String(c.nombreEnfants);
          else if (c.nbEnfants != null) nombreEnfants = String(c.nbEnfants);
          if (c.telephone || c.tel || c.phone) telephone = String(c.telephone || c.tel || c.phone).trim() || telephone;
          if (c.adresse || c.address) adresse = String(c.adresse || c.address).trim() || adresse;
          if (c.email || c.mail) email = String(c.email || c.mail).trim() || email;
          if (c.dateNaissance || c.naissance || c.birthDate) dateNaissance = String(c.dateNaissance || c.naissance || c.birthDate).trim() || dateNaissance;
          if (c.dateAdhesion || c.adhesion || c.joinDate) dateAdhesion = String(c.dateAdhesion || c.adhesion || c.joinDate).trim() || dateAdhesion;
          if (c.cotisation != null && Number(c.cotisation) > 0) cotisation = String(c.cotisation);
          else if (c.montantCotisation != null && Number(c.montantCotisation) > 0) cotisation = String(c.montantCotisation);
        }
      }
    } catch (e) {}

    return {
      card: card,
      lookupKey: fullNameKey(nom, prenom) || targetKey,
      fullDisplay: ((prenom + " " + nom).trim()) || rawName || "Membre",
      nom: nom,
      prenom: prenom,
      nomFemme: nomFemme,
      nomsEnfants: nomsEnfants,
      nombreEnfants: nombreEnfants,
      telephone: telephone,
      adresse: adresse,
      email: email,
      dateNaissance: dateNaissance,
      dateAdhesion: dateAdhesion,
      cotisation: cotisation
    };
  }

  function collectExistingFullNameKeys() {
    const keys = new Set();
    getSavedMembers().forEach((m) => {
      if (!m || m.retire) return;
      const k = fullNameKey(m.nom, m.prenom);
      if (k) keys.add(k);
    });
    Object.values(loadProfiles()).forEach((p) => {
      if (!p) return;
      const k = fullNameKey(p.nom, p.prenom);
      if (k) keys.add(k);
    });
    Array.from(document.querySelectorAll("button")).forEach((btn) => {
      if (!/^Modifier$/i.test((btn.textContent || "").trim())) return;
      const card = findCardByButton(btn);
      if (!card || card.style.display === "none") return;
      const titleEl = card.querySelector("h1, h2, h3, h4, strong, b");
      const raw = titleEl ? titleEl.textContent : ((card.textContent || "").split(/[\r\n]+/)[0] || "");
      const cleaned = raw.replace(/Modifier|Contacter|Retirer\s*\(motif\)|Retirer|NON A JOUR|A JOUR/gi, "").trim();
      const k = fullNameKey(cleaned, "");
      if (k && k.indexOf("|") !== -1) keys.add(k);
    });
    return keys;
  }

  function showDupAlert(msg) {
    if (!document.body) return;
    const prev = document.getElementById("muziki-dup-toast");
    if (prev) prev.remove();
    const toast = document.createElement("div");
    toast.id = "muziki-dup-toast";
    toast.style.cssText = "position:fixed;top:16px;left:50%;transform:translateX(-50%);z-index:2147483647;max-width:92vw;padding:12px 16px;border-radius:12px;background:#fef2f2;border:1.5px solid #ef4444;color:#991b1b;font-size:13px;font-weight:700;box-shadow:0 10px 25px rgba(15,23,42,0.18);text-align:center;";
    toast.textContent = msg;
    document.body.appendChild(toast);
    setTimeout(() => { if (toast.parentNode) toast.remove(); }, 3500);
  }

  function openFullMemberEditModal(initial) {
    if (!document.body || !initial) return;
    const prev = document.getElementById("muziki-clean-edit-modal");
    if (prev) prev.remove();

    const overlay = document.createElement("div");
    overlay.id = "muziki-clean-edit-modal";
    overlay.style.cssText = "position:fixed;inset:0;z-index:2147483647;background:rgba(15,23,42,0.58);display:flex;align-items:center;justify-content:center;padding:12px;font-family:system-ui,-apple-system,sans-serif;";

    const box = document.createElement("div");
    box.style.cssText = "width:100%;max-width:460px;max-height:90vh;overflow-y:auto;background:#ffffff;color:#0f172a;border-radius:18px;padding:18px;box-shadow:0 22px 50px rgba(0,0,0,0.3);display:flex;flex-direction:column;gap:11px;box-sizing:border-box;";

    const head = document.createElement("div");
    head.style.cssText = "display:flex;align-items:center;justify-content:space-between;gap:8px;position:sticky;top:0;background:#ffffff;padding-bottom:6px;z-index:2;";

    const hTitle = document.createElement("div");
    hTitle.style.cssText = "font-size:16px;font-weight:800;color:#0f172a;";
    const displayTitle = ((initial.prenom + " " + initial.nom).trim()) || initial.fullDisplay || "Membre";
    hTitle.textContent = "Modifier le membre : " + displayTitle;

    const btnClose = document.createElement("button");
    btnClose.type = "button";
    btnClose.textContent = "Fermer";
    btnClose.style.cssText = "border:none;background:#e2e8f0;color:#0f172a;border-radius:8px;padding:6px 11px;font-weight:700;font-size:12px;cursor:pointer;flex-shrink:0;";
    btnClose.onclick = () => overlay.remove();

    head.appendChild(hTitle);
    head.appendChild(btnClose);
    box.appendChild(head);

    const makeField = (labelTxt, val, inputType, placeholderTxt) => {
      const lbl = document.createElement("label");
      lbl.style.cssText = "display:flex;flex-direction:column;gap:4px;font-size:12px;font-weight:700;color:#334155;";
      lbl.textContent = labelTxt;
      const inp = document.createElement("input");
      inp.type = inputType || "text";
      inp.value = val != null ? String(val) : "";
      if (placeholderTxt) inp.placeholder = placeholderTxt;
      if (inputType === "number") {
        inp.min = "0";
        inp.step = "1";
      }
      inp.style.cssText = "width:100%;padding:9px 11px;border-radius:10px;border:1px solid #cbd5e1;font-size:14px;font-weight:500;color:#0f172a;background:#fff;box-sizing:border-box;";
      lbl.appendChild(inp);
      return { lbl, inp };
    };

    const fNom = makeField("Nom", initial.nom, "text", "Nom du membre");
    const fPrenom = makeField("Prenom", initial.prenom, "text", "Prenom du membre");
    const fFemme = makeField("Nom de la femme", initial.nomFemme, "text", "Nom et prenom de l'epouse");
    const fEnfantsNoms = makeField("Noms des enfants", initial.nomsEnfants, "text", "Ex. : Laurys, Pole-Sema");
    const fEnfantsNb = makeField("Nombre d'enfants", initial.nombreEnfants, "number", "0");
    const fTel = makeField("Numero de telephone", initial.telephone, "tel", "Ex. : +33 6 00 00 00 00");
    const fAdresse = makeField("Adresse", initial.adresse, "text", "Adresse postale complete");
    const fMail = makeField("Mail", initial.email, "email", "exemple@domaine.fr");
    const fNaissance = makeField("Date de naissance", initial.dateNaissance, "date", "");
    const fAdhesion = makeField("Date d'adhesion", initial.dateAdhesion, "date", "");
    const fCotis = makeField("Cotisation mensuelle (EUR)", initial.cotisation || "25", "number", "25");

    fEnfantsNoms.inp.addEventListener("blur", () => {
      const listNames = fEnfantsNoms.inp.value.split(/[,;/]+/).map((s) => s.trim()).filter(Boolean);
      if (listNames.length > 0 && (!fEnfantsNb.inp.value || Number(fEnfantsNb.inp.value) === 0)) {
        fEnfantsNb.inp.value = String(listNames.length);
      }
    });

    [fNom, fPrenom, fFemme, fEnfantsNoms, fEnfantsNb, fTel, fAdresse, fMail, fNaissance, fAdhesion, fCotis].forEach((f) => {
      box.appendChild(f.lbl);
    });

    const actions = document.createElement("div");
    actions.style.cssText = "display:flex;justify-content:flex-end;gap:8px;margin-top:6px;padding-top:8px;border-top:1px solid #e2e8f0;";

    const btnCancel = document.createElement("button");
    btnCancel.type = "button";
    btnCancel.textContent = "Annuler";
    btnCancel.style.cssText = "padding:9px 14px;border-radius:10px;border:1px solid #cbd5e1;background:#fff;color:#0f172a;font-weight:700;cursor:pointer;";
    btnCancel.onclick = () => overlay.remove();

    const btnSave = document.createElement("button");
    btnSave.type = "button";
    btnSave.textContent = "Enregistrer";
    btnSave.style.cssText = "padding:9px 14px;border-radius:10px;border:none;background:#1d4ed8;color:#fff;font-weight:700;cursor:pointer;";
    btnSave.onclick = () => {
      const nextNom = fNom.inp.value.trim() || initial.nom;
      const nextPrenom = fPrenom.inp.value.trim() || initial.prenom;
      const nextFull = ((nextPrenom + " " + nextNom).trim()) || nextNom || nextPrenom || displayTitle;
      const parsedNbEnfants = fEnfantsNb.inp.value !== "" ? Math.max(0, Number(fEnfantsNb.inp.value) || 0) : fEnfantsNoms.inp.value.split(/[,;/]+/).map((s) => s.trim()).filter(Boolean).length;
      const cotisVal = Number(fCotis.inp.value);
      const finalCotis = Number.isFinite(cotisVal) && cotisVal > 0 ? cotisVal : (Number(initial.cotisation) > 0 ? Number(initial.cotisation) : 25);

      const prevMap = loadProfiles();
      const oldProfile = (initial.lookupKey && prevMap[initial.lookupKey]) || {};

      const record = Object.assign({}, oldProfile, {
        nom: nextNom || nextFull,
        prenom: nextPrenom,
        fullDisplay: nextFull,
        nomFemme: fFemme.inp.value.trim() || oldProfile.nomFemme || "",
        nomsEnfants: fEnfantsNoms.inp.value.trim() || oldProfile.nomsEnfants || "",
        nombreEnfants: parsedNbEnfants,
        telephone: fTel.inp.value.trim() || oldProfile.telephone || "",
        adresse: fAdresse.inp.value.trim() || oldProfile.adresse || "",
        email: fMail.inp.value.trim() || oldProfile.email || "",
        dateNaissance: fNaissance.inp.value.trim() || oldProfile.dateNaissance || "",
        dateAdhesion: fAdhesion.inp.value.trim() || oldProfile.dateAdhesion || "",
        cotisation: finalCotis,
        retire: false,
        updatedAt: new Date().toISOString()
      });

      const nextKey = fullNameKey(record.nom, record.prenom) || normText(nextFull);
      saveProfile(nextKey, record);

      const membersList = getSavedMembers();
      const idx = membersList.findIndex((m) => {
        const mk = fullNameKey(m.nom, m.prenom) || normText(m.fullDisplay || m.nom);
        return (initial.lookupKey && mk === initial.lookupKey) || (nextKey && mk === nextKey);
      });
      if (idx !== -1) membersList[idx] = Object.assign({}, membersList[idx], record);
      else membersList.push(record);
      saveMembers(membersList);

      if (initial.card) {
        const headEl = initial.card.querySelector("h1, h2, h3, h4, strong, b");
        if (headEl) headEl.textContent = nextFull;
      }
      overlay.remove();
    };

    actions.appendChild(btnCancel);
    actions.appendChild(btnSave);
    box.appendChild(actions);

    overlay.appendChild(box);
    overlay.onclick = (e) => { if (e.target === overlay) overlay.remove(); };
    document.body.appendChild(overlay);
  }

  // Bloquer l'ajout d'un membre si nom + prenom existe deja
  document.addEventListener("click", (ev) => {
    const btn = ev.target && ev.target.closest ? ev.target.closest("button") : null;
    if (!btn) return;
    if (btn.closest("#muziki-clean-edit-modal")) return;
    const txt = (btn.textContent || "").trim().toLowerCase();

    if (/ajouter.*membre|enregistrer.*membre|valider.*membre|ajouter/i.test(txt) && !/retirer|modifier|encaisser|fermer|annuler/i.test(txt)) {
      const formScope = btn.closest("form, div, section") || document.body;
      const inputs = Array.from(formScope.querySelectorAll("input[type='text'], input:not([type])"));
      let nomVal = "";
      let prenomVal = "";
      inputs.forEach((inp) => {
        const hint = ((inp.labels && inp.labels[0] && inp.labels[0].textContent) || inp.placeholder || inp.name || inp.id || "").toLowerCase();
        if (hint.indexOf("prenom") !== -1) prenomVal = inp.value.trim();
        else if (hint.indexOf("nom") !== -1 && hint.indexOf("prenom") === -1 && hint.indexOf("femme") === -1 && hint.indexOf("enfant") === -1) nomVal = inp.value.trim();
      });
      if (!nomVal && !prenomVal && inputs.length >= 2) {
        nomVal = (inputs[0].value || "").trim();
        prenomVal = (inputs[1].value || "").trim();
      }
      const candidateKey = fullNameKey(nomVal, prenomVal);
      if (candidateKey && candidateKey.indexOf("|") !== -1) {
        const existing = collectExistingFullNameKeys();
        if (existing.has(candidateKey)) {
          ev.preventDefault();
          ev.stopPropagation();
          showDupAlert("Doublon refuse : un membre avec ce nom et prenom existe deja.");
        }
      }
    }
  }, true);

  // Intercepter le clic sur Modifier et ouvrir la fiche complete pre-remplie avec l'existant
  document.addEventListener("click", (ev) => {
    const btn = ev.target && ev.target.closest ? ev.target.closest("button") : null;
    if (!btn) return;
    if (btn.closest("#muziki-clean-edit-modal")) return;
    const label = (btn.textContent || "").trim();
    if (/^Modifier$/i.test(label)) {
      ev.preventDefault();
      ev.stopPropagation();
      const card = findCardByButton(btn);
      const prepared = extractExistingFromStorageAndCard(card, "");
      openFullMemberEditModal(prepared);
    }
  }, true);
})();
/* END_MUZIKI_PRESERVE_MEMBER_EDIT */

/* MUZIKI_SOMME_ZERO_DATE_MOIS_HEURE */
(function () {
  if (typeof window === "undefined" || window.__MUZIKI_SOMME_ZERO_DATE_MOIS_HEURE__) return;
  window.__MUZIKI_SOMME_ZERO_DATE_MOIS_HEURE__ = true;

  const STORE_HORODATES = "muziki_encaissements_horodates";
  const STORE_JOURNAL = "muziki_journal_encaissements";
  let lastModalSignature = "";
  let currentStampObj = buildDateTimeParts(new Date());

  function pad2(n) {
    return n < 10 ? "0" + String(n) : String(n);
  }

  function buildDateTimeParts(d) {
    const dt = d || new Date();
    const joursSemaine = ["dimanche", "lundi", "mardi", "mercredi", "jeudi", "vendredi", "samedi"];
    const moisNoms = ["janvier", "fevrier", "mars", "avril", "mai", "juin", "juillet", "aout", "septembre", "octobre", "novembre", "decembre"];
    const jourSemaine = joursSemaine[dt.getDay()] || "";
    const jourNum = pad2(dt.getDate());
    const moisNom = moisNoms[dt.getMonth()] || "";
    const moisNum = pad2(dt.getMonth() + 1);
    const annee = dt.getFullYear();
    const heures = pad2(dt.getHours());
    const minutes = pad2(dt.getMinutes());
    const secondes = pad2(dt.getSeconds());
    const heureFmt = heures + "h" + minutes + ":" + secondes;
    const resume = jourSemaine + " " + jourNum + " " + moisNom + " " + annee + " a " + heureFmt;
    return {
      jourSemaine: jourSemaine,
      jour: jourNum,
      mois: moisNom,
      moisNum: moisNum,
      annee: annee,
      heure: heureFmt,
      resume: resume,
      iso: dt.toISOString()
    };
  }

  function setInputValueReactSafe(input, val) {
    if (!input) return;
    const proto = window.HTMLInputElement && window.HTMLInputElement.prototype;
    const desc = proto ? Object.getOwnPropertyDescriptor(proto, "value") : null;
    if (desc && typeof desc.set === "function") {
      desc.set.call(input, String(val));
    } else {
      input.value = String(val);
    }
    input.dispatchEvent(new Event("input", { bubbles: true }));
    input.dispatchEvent(new Event("change", { bubbles: true }));
  }

  function findEncaisserContainer() {
    const all = Array.from(document.querySelectorAll("div, section, form"));
    for (let i = 0; i < all.length; i++) {
      const el = all[i];
      const t = el.textContent || "";
      if (t.indexOf("Encaisser -") !== -1 && t.indexOf("Somme encaissee") !== -1) {
        return el;
      }
    }
    return null;
  }

  function findSommeEncaisseeInput(modal) {
    if (!modal) return null;
    const labels = Array.from(modal.querySelectorAll("label, div, p, span"));
    const targetLbl = labels.find((l) => {
      const txt = (l.textContent || "").trim().toLowerCase();
      return txt === "somme encaissee" || txt === "somme encaisse" || txt.indexOf("somme encaiss") === 0;
    });
    if (targetLbl) {
      const direct = targetLbl.querySelector("input");
      if (direct) return direct;
      let sib = targetLbl.nextElementSibling;
      while (sib) {
        if (sib.tagName === "INPUT") return sib;
        const nested = sib.querySelector ? sib.querySelector("input") : null;
        if (nested) return nested;
        sib = sib.nextElementSibling;
      }
      if (targetLbl.parentElement) {
        const parentInp = targetLbl.parentElement.querySelector("input");
        if (parentInp) return parentInp;
      }
    }
    const inputs = Array.from(modal.querySelectorAll("input"));
    return inputs.find((inp) => !/^20[0-9]{2}$/.test(String(inp.value || "").trim())) || null;
  }

  function persistAutoDateTime(stamp, montant) {
    try {
      const hRaw = localStorage.getItem(STORE_HORODATES);
      const hList = hRaw ? JSON.parse(hRaw) : [];
      const safeH = Array.isArray(hList) ? hList : [];
      safeH.unshift({
        jour: stamp.jour,
        jourSemaine: stamp.jourSemaine,
        mois: stamp.mois,
        moisNum: stamp.moisNum,
        annee: stamp.annee,
        heure: stamp.heure,
        horodatage: stamp.resume,
        montant: montant != null ? montant : 0,
        iso: stamp.iso
      });
      localStorage.setItem(STORE_HORODATES, JSON.stringify(safeH.slice(0, 200)));
    } catch (e) {}

    try {
      const jRaw = localStorage.getItem(STORE_JOURNAL);
      const jList = jRaw ? JSON.parse(jRaw) : [];
      const safeJ = Array.isArray(jList) ? jList : [];
      safeJ.unshift({
        jour: stamp.jour,
        mois: stamp.mois,
        heure: stamp.heure,
        dateHeure: stamp.resume,
        montant: montant != null ? montant : 0,
        iso: stamp.iso
      });
      localStorage.setItem(STORE_JOURNAL, JSON.stringify(safeJ.slice(0, 200)));
    } catch (e) {}
  }

  function syncEncaisserZeroAndAutoStamp() {
    if (!document.body) return;
    const modal = findEncaisserContainer();
    if (!modal) {
      lastModalSignature = "";
      return;
    }

    const sig = (modal.textContent || "").slice(0, 120);
    if (sig !== lastModalSignature) {
      lastModalSignature = sig;
      currentStampObj = buildDateTimeParts(new Date());
      const inpInit = findSommeEncaisseeInput(modal);
      if (inpInit) {
        delete inpInit.dataset.userTouched;
        setInputValueReactSafe(inpInit, "0");
      }
    }

    const sommeInp = findSommeEncaisseeInput(modal);
    if (sommeInp && sommeInp.dataset.userTouched !== "1") {
      const curVal = String(sommeInp.value || "").trim();
      if (curVal !== "0") {
        setInputValueReactSafe(sommeInp, "0");
      }
    }

    const titleEl = Array.from(modal.querySelectorAll("h1, h2, h3, h4, div, p, span, strong")).find((el) => {
      const txt = (el.textContent || "").trim();
      return /^Encaisser\s*-/i.test(txt) && el.children.length <= 2;
    });

    let badge = modal.querySelector("#muziki-auto-j-m-h");
    if (!badge && titleEl) {
      badge = document.createElement("div");
      badge.id = "muziki-auto-j-m-h";
      badge.style.cssText = "margin:8px 0 12px;padding:9px 12px;border-radius:12px;background:#ecfdf5;border:1px solid #6ee7b7;color:#065f46;font-size:12px;font-weight:700;line-height:1.45;";
      titleEl.insertAdjacentElement("afterend", badge);
    }
    if (badge) {
      badge.textContent =
        "Auto -> Jour : " + currentStampObj.jour + " " + currentStampObj.jourSemaine +
        " | Mois : " + currentStampObj.mois + " (" + currentStampObj.moisNum + ")" +
        " | Heure : " + currentStampObj.heure;
    }
  }

  document.addEventListener("input", (ev) => {
    const el = ev.target;
    if (!el || el.tagName !== "INPUT") return;
    const modal = findEncaisserContainer();
    if (modal && modal.contains(el)) {
      const sommeInp = findSommeEncaisseeInput(modal);
      if (sommeInp && el === sommeInp) {
        el.dataset.userTouched = "1";
      }
    }
  }, true);

  document.addEventListener("click", (ev) => {
    const btn = ev.target && ev.target.closest ? ev.target.closest("button") : null;
    if (!btn) return;
    const lbl = (btn.textContent || "").trim().toLowerCase();

    if (lbl.indexOf("encaisser") !== -1 || lbl.indexOf("declencher") !== -1 || lbl.indexOf("déclencher") !== -1) {
      currentStampObj = buildDateTimeParts(new Date());
      const modal = findEncaisserContainer();
      const sommeInp = modal ? findSommeEncaisseeInput(modal) : null;
      const rawAmt = sommeInp ? Number(String(sommeInp.value || "0").replace(/[^0-9.,]/g, "").replace(",", ".")) : 0;
      const safeAmt = Number.isFinite(rawAmt) ? rawAmt : 0;
      persistAutoDateTime(currentStampObj, safeAmt);
      setTimeout(syncEncaisserZeroAndAutoStamp, 40);
    }
  }, true);

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", syncEncaisserZeroAndAutoStamp);
  } else {
    syncEncaisserZeroAndAutoStamp();
  }
  setInterval(syncEncaisserZeroAndAutoStamp, 300);
})();
/* END_MUZIKI_SOMME_ZERO_DATE_MOIS_HEURE */

/* MUZIKI_BANNER_REALTIME */
(function () {
  if (typeof window === "undefined" || window.__MUZIKI_BANNER_REALTIME__) return;
  window.__MUZIKI_BANNER_REALTIME__ = true;

  function formatReadableItem(item) {
    if (item == null) return "";
    if (typeof item === "string" || typeof item === "number" || typeof item === "boolean") {
      return String(item).trim();
    }
    if (Array.isArray(item)) {
      return item.map(formatReadableItem).filter(Boolean).join(" · ");
    }
    if (typeof item === "object") {
      const nom = item.nom || item.lastName || "";
      const prenom = item.prenom || item.firstName || "";
      const person = (prenom + " " + nom).trim();
      const label = item.label || item.titre || item.title || item.message || item.motif || item.name || person;
      const montant = item.montant != null ? (String(item.montant) + " EUR") : "";
      const dateInfo = item.dateHeure || item.horodatage || item.date || "";
      const parts = [label, montant, dateInfo].map((x) => String(x || "").trim()).filter(Boolean);
      if (parts.length > 0) return parts.join(" - ");
      const vals = Object.values(item)
        .filter((v) => v != null && typeof v !== "object" && typeof v !== "function")
        .map((v) => String(v).trim())
        .filter(Boolean);
      return vals.slice(0, 3).join(" · ");
    }
    return "";
  }

  function computeRealtimeSummary() {
    let totalEncaisse = 0;
    let nbEncaissements = 0;
    let dernierLibelle = "";

    try {
      const jRaw = localStorage.getItem("muziki_journal_encaissements");
      const jList = jRaw ? JSON.parse(jRaw) : [];
      if (Array.isArray(jList) && jList.length > 0) {
        nbEncaissements = jList.length;
        jList.forEach((row) => {
          const m = Number(row && row.montant != null ? row.montant : 0);
          if (Number.isFinite(m)) totalEncaisse += m;
        });
        dernierLibelle = formatReadableItem(jList[0]);
      }
    } catch (e) {}

    if (!dernierLibelle) {
      try {
        const hRaw = localStorage.getItem("muziki_encaissements_horodates");
        const hList = hRaw ? JSON.parse(hRaw) : [];
        if (Array.isArray(hList) && hList.length > 0) {
          dernierLibelle = formatReadableItem(hList[0]);
        }
      } catch (e) {}
    }

    const now = new Date();
    const hh = String(now.getHours()).padStart(2, "0");
    const mm = String(now.getMinutes()).padStart(2, "0");
    const ss = String(now.getSeconds()).padStart(2, "0");
    const clock = hh + "h" + mm + ":" + ss;

    if (dernierLibelle) {
      return "Temps reel (" + clock + ") · " + dernierLibelle + " · Encaissements : " + nbEncaissements + " (" + totalEncaisse + " EUR)";
    }
    return "Temps reel (" + clock + ") · Cotisation base : 25 EUR/mois · Encaissements : " + nbEncaissements + " (" + totalEncaisse + " EUR)";
  }

  function sanitizeObjectStringsInDom() {
    if (!document.body) return;
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT, null);
    const textNodes = [];
    let node = walker.nextNode();
    while (node) {
      if (node.nodeValue && node.nodeValue.indexOf("[object Object]") !== -1) {
        textNodes.push(node);
      }
      node = walker.nextNode();
    }

    textNodes.forEach((tn) => {
      const parent = tn.parentElement;
      const isBanner = Boolean(
        parent &&
        (parent.id === "muziki-live-banner" ||
         (parent.style && (parent.style.backgroundColor.indexOf("rgb(254") !== -1 || parent.style.background.indexOf("#fef") !== -1 || parent.style.background.indexOf("#fff") !== -1)))
      );
      if (isBanner) {
        tn.nodeValue = computeRealtimeSummary();
      } else {
        tn.nodeValue = tn.nodeValue
          .replace(/,\s*\[object Object\]/g, "")
          .replace(/\[object Object\]\s*,?/g, "")
          .replace(/\[object Object\]/g, "");
      }
    });
  }

  function ensureRealtimeBanner() {
    if (!document.body) return;
    sanitizeObjectStringsInDom();

    const soldeEl = Array.from(document.querySelectorAll("div, span, p, strong, h2, h3")).find((el) => {
      return (el.textContent || "").trim() === "Solde du compte";
    });
    if (!soldeEl) return;

    const card = soldeEl.closest("div");
    const grid = card ? card.parentElement : null;
    if (!grid || !grid.parentElement) return;

    let banner = document.getElementById("muziki-live-banner");
    if (!banner) {
      banner = document.createElement("div");
      banner.id = "muziki-live-banner";
      banner.style.cssText = "margin:0 0 12px;padding:10px 14px;border-radius:14px;background:linear-gradient(90deg,#fef9c3,#ffedd5);border:1px solid #fcd34d;color:#78350f;font-size:12px;font-weight:700;line-height:1.4;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;";
      grid.parentElement.insertBefore(banner, grid);
    }
    banner.textContent = computeRealtimeSummary();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", ensureRealtimeBanner);
  } else {
    ensureRealtimeBanner();
  }
  setInterval(ensureRealtimeBanner, 1000);
})();
/* END_MUZIKI_BANNER_REALTIME */

/* MUZIKI_STEP2_THREE_PILLARS */
(function () {
  if (typeof window === "undefined" || window.__MUZIKI_STEP2_THREE_PILLARS__) return;
  window.__MUZIKI_STEP2_THREE_PILLARS__ = true;

  const PROFILES_KEY = "muziki_membres_fiches_completes";
  const JOURNAL_KEY = "muziki_journal_encaissements";
  const REMOVED_KEY = "muziki_membres_retires_liste";

  function normText(s) {
    return String(s || "")
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase()
      .replace(/[^a-z0-9 ]+/g, " ")
      .replace(/\s+/g, " ")
      .trim();
  }

  function fullNameKey(nom, prenom) {
    const a = normText(nom);
    const b = normText(prenom);
    if (a && b) return [a, b].sort().join("|");
    return (a + " " + b).trim().split(" ").filter(Boolean).sort().join("|");
  }

  function readJson(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      if (!raw) return fallback;
      const p = JSON.parse(raw);
      return p != null ? p : fallback;
    } catch (e) {
      return fallback;
    }
  }

  function findMemberRow(btn) {
    let cur = btn.parentElement;
    for (let d = 0; d < 4 && cur; d++) {
      const txt = cur.textContent || "";
      const nbMod = (txt.match(/\bModifier\b/g) || []).length;
      if (nbMod === 1 && cur.children.length <= 6 && txt.indexOf("Archives ex-membres") === -1) {
        return cur;
      }
      if (nbMod > 1) break;
      cur = cur.parentElement;
    }
    return null;
  }

  // 1. Afficher les infos completes (conjointe, enfants, contact, dates, cotisation) sous le membre
  function renderMemberProfileSummaries() {
    if (!document.body) return;
    const profiles = readJson(PROFILES_KEY, {});
    const profileValues = Object.values(profiles || {});
    if (profileValues.length === 0) return;

    const buttons = Array.from(document.querySelectorAll("button"));
    buttons.forEach((btn) => {
      if (!/^Modifier$/i.test((btn.textContent || "").trim())) return;
      const row = findMemberRow(btn);
      if (!row || row.style.display === "none") return;
      const head = row.querySelector("h1, h2, h3, h4, strong, b");
      const rawName = (head ? head.textContent : ((row.textContent || "").split(/[\r\n]+/)[0] || ""))
        .replace(/Modifier|Contacter|Retirer\s*\(motif\)|Retirer|NON A JOUR|A JOUR/gi, "")
        .trim();
      const nKey = normText(rawName);
      if (!nKey) return;

      const matched = profileValues.find((p) => {
        if (!p) return false;
        const pFull = normText(((p.prenom || "") + " " + (p.nom || "") + " " + (p.fullDisplay || "")).trim());
        const pKey = fullNameKey(p.nom, p.prenom);
        const cKey = fullNameKey(rawName, "");
        return (cKey && pKey && cKey === pKey) || (pFull && (pFull === nKey || pFull.indexOf(nKey) !== -1 || nKey.indexOf(pFull) !== -1));
      });

      if (!matched) return;
      const chips = [];
      if (matched.nomFemme) chips.push("Epouse : " + matched.nomFemme);
      const nbKids = matched.nombreEnfants != null ? Number(matched.nombreEnfants) : 0;
      if (nbKids > 0 || matched.nomsEnfants) {
        chips.push("Enfants : " + nbKids + (matched.nomsEnfants ? " (" + matched.nomsEnfants + ")" : ""));
      }
      if (matched.telephone) chips.push("Tel : " + matched.telephone);
      if (matched.email) chips.push("Mail : " + matched.email);
      if (matched.adresse) chips.push("Adresse : " + matched.adresse);
      if (matched.dateNaissance) chips.push("Ne(e) : " + matched.dateNaissance);
      if (matched.dateAdhesion) chips.push("Adhesion : " + matched.dateAdhesion);
      if (matched.cotisation) chips.push("Cotisation : " + matched.cotisation + " EUR");

      let summaryEl = row.querySelector("#muziki-member-extra-summary");
      if (chips.length === 0) {
        if (summaryEl) summaryEl.remove();
        return;
      }
      if (!summaryEl) {
        summaryEl = document.createElement("div");
        summaryEl.id = "muziki-member-extra-summary";
        summaryEl.style.cssText = "margin-top:8px;padding-top:8px;border-top:1px dashed #e2e8f0;font-size:11px;line-height:1.45;color:#334155;display:flex;flex-wrap:wrap;gap:6px;";
        row.appendChild(summaryEl);
      }
      const nextTxt = chips.join(" · ");
      if (summaryEl.textContent !== nextTxt) {
        summaryEl.textContent = nextTxt;
      }
    });
  }

  // 2. Tresorerie en direct : solde synchronise + modele de relance rapide
  function syncLiveSoldeAndRelance() {
    if (!document.body) return;
    const journal = readJson(JOURNAL_KEY, []);
    const list = Array.isArray(journal) ? journal : [];
    let total = 0;
    list.forEach((item) => {
      const m = Number(item && item.montant != null ? item.montant : 0);
      if (Number.isFinite(m)) total += m;
    });

    const soldeLbl = Array.from(document.querySelectorAll("div, span, p, strong, h2, h3")).find((el) => {
      return (el.textContent || "").trim() === "Solde du compte";
    });
    if (soldeLbl && soldeLbl.parentElement) {
      const valEl = Array.from(soldeLbl.parentElement.querySelectorAll("div, span, p, strong")).find((el) => {
        return /\d+\s*EUR/i.test((el.textContent || "").trim()) && el.children.length === 0;
      });
      if (valEl && total > 0) {
        const targetVal = total + " EUR";
        if (valEl.textContent.trim() !== targetVal) valEl.textContent = targetVal;
      }
    }

    const isTreso = (/solde du compte/i.test(document.body.innerText || "") || /recouvrement temps reel/i.test(document.body.innerText || ""));
    let relanceBox = document.getElementById("muziki-relance-rapide");
    if (!isTreso) {
      if (relanceBox) relanceBox.remove();
      return;
    }
    if (!relanceBox) {
      const anchor = Array.from(document.querySelectorAll("button")).find((b) => {
        return /export csv|sauvegarde json|whatsapp/i.test((b.textContent || "").trim());
      });
      const targetParent = anchor ? anchor.parentElement : document.querySelector("main");
      if (!targetParent) return;
      relanceBox = document.createElement("div");
      relanceBox.id = "muziki-relance-rapide";
      relanceBox.style.cssText = "width:100%;max-width:460px;margin:12px auto;padding:12px 14px;border-radius:16px;background:#ffffff;border:1px solid #e2e8f0;box-shadow:0 8px 20px rgba(15,23,42,0.05);display:flex;flex-direction:column;gap:8px;box-sizing:border-box;font-family:system-ui,-apple-system,sans-serif;";
      const title = document.createElement("div");
      title.style.cssText = "font-size:12px;font-weight:800;color:#0f172a;text-align:center;";
      title.textContent = "Relance rapide cotisation (base 25 EUR)";
      const msg = document.createElement("div");
      msg.style.cssText = "font-size:12px;color:#334155;background:#f8fafc;padding:8px 10px;border-radius:10px;border:1px solid #e2e8f0;line-height:1.4;";
      msg.textContent = "Bonjour, rappel amical de la tresorerie Muziki concernant la cotisation (base 25 EUR/mois). Merci pour votre reglement.";
      const copyBtn = document.createElement("button");
      copyBtn.type = "button";
      copyBtn.textContent = "Copier le message de relance";
      copyBtn.style.cssText = "padding:8px 12px;border-radius:10px;border:none;background:#0f766e;color:#fff;font-size:12px;font-weight:700;cursor:pointer;";
      copyBtn.onclick = () => {
        if (navigator.clipboard && navigator.clipboard.writeText) {
          navigator.clipboard.writeText(msg.textContent).catch(() => {});
        }
        copyBtn.textContent = "Message copie !";
        setTimeout(() => { copyBtn.textContent = "Copier le message de relance"; }, 1800);
      };
      relanceBox.appendChild(title);
      relanceBox.appendChild(msg);
      relanceBox.appendChild(copyBtn);
      targetParent.insertAdjacentElement("afterend", relanceBox);
    }
  }

  // 3. Finition mobile-first : eviter le debordement horizontal et espacer proprement les actions
  function applyMobileFirstPolish() {
    if (!document.body) return;
    if (!document.getElementById("muziki-mobile-polish-style")) {
      const st = document.createElement("style");
      st.id = "muziki-mobile-polish-style";
      st.textContent = "html, body, #root { max-width: 100vw; overflow-x: hidden; } button, input, select { max-width: 100%; box-sizing: border-box; }";
      document.head.appendChild(st);
    }
  }

  // Enrichir l'export JSON pour inclure fiches completes, journal et archives
  document.addEventListener("click", (ev) => {
    const btn = ev.target && ev.target.closest ? ev.target.closest("button") : null;
    if (!btn) return;
    const lbl = (btn.textContent || "").trim().toLowerCase();
    if (lbl.indexOf("sauvegarde json") !== -1 || lbl.indexOf("export json") !== -1) {
      const bundle = {
        exportedAt: new Date().toISOString(),
        fichesCompletes: readJson(PROFILES_KEY, {}),
        journalEncaissements: readJson(JOURNAL_KEY, []),
        membresRetires: readJson(REMOVED_KEY, [])
      };
      window.__MUZIKI_FULL_BACKUP__ = bundle;
    }
  }, true);

  function tickStep2() {
    applyMobileFirstPolish();
    renderMemberProfileSummaries();
    syncLiveSoldeAndRelance();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", tickStep2);
  } else {
    tickStep2();
  }
  setInterval(tickStep2, 800);
})();
/* END_MUZIKI_STEP2_THREE_PILLARS */

/* MUZIKI_FIX_INSERT_BEFORE */
(function () {
  if (typeof window === "undefined" || window.__MUZIKI_FIX_INSERT_BEFORE__) return;
  window.__MUZIKI_FIX_INSERT_BEFORE__ = true;

  // 1. Garde-fou global sur Node.prototype.insertBefore et removeChild pour eviter NotFoundError
  try {
    const origInsertBefore = Node.prototype.insertBefore;
    Node.prototype.insertBefore = function (newNode, referenceNode) {
      try {
        if (!referenceNode) {
          return this.appendChild(newNode);
        }
        if (referenceNode.parentNode !== this) {
          return this.appendChild(newNode);
        }
        return origInsertBefore.call(this, newNode, referenceNode);
      } catch (e) {
        try {
          return this.appendChild(newNode);
        } catch (e2) {
          return newNode;
        }
      }
    };

    const origRemoveChild = Node.prototype.removeChild;
    Node.prototype.removeChild = function (child) {
      try {
        if (!child || child.parentNode !== this) {
          return child;
        }
        return origRemoveChild.call(this, child);
      } catch (e) {
        return child;
      }
    };
  } catch (e) {}

  // 2. Placer le bandeau et les widgets hors des nœuds mutes par React
  function getExternalOverlayHost() {
    if (!document.body) return null;
    let host = document.getElementById("muziki-external-widgets-host");
    if (!host) {
      host = document.createElement("div");
      host.id = "muziki-external-widgets-host";
      host.style.cssText = "width:100%;max-width:480px;margin:8px auto;padding:0 12px;box-sizing:border-box;";
      const root = document.getElementById("root");
      if (root && root.parentNode) {
        root.parentNode.insertBefore(host, root);
      } else {
        document.body.appendChild(host);
      }
    }
    return host;
  }

  function relocateInjectedNodesSafely() {
    if (!document.body) return;
    const host = getExternalOverlayHost();
    if (!host) return;
    const ids = ["muziki-live-banner", "muziki-mobile-tcd-diag", "muziki-relance-rapide"];
    ids.forEach((id) => {
      const el = document.getElementById(id);
      if (el && el.parentElement !== host) {
        host.appendChild(el);
      }
    });
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", relocateInjectedNodesSafely);
  } else {
    relocateInjectedNodesSafely();
  }
  setInterval(relocateInjectedNodesSafely, 700);
})();
/* END_MUZIKI_FIX_INSERT_BEFORE */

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

  const observer = new MutationObserver(() => {
    mountPresidentTabs();
  });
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
(function initMuzikiProfilEtSelectMembre() {
  if (typeof window === "undefined") return;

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

  const findExtraDataInStorage = (name) => {
    const clean = String(name || "").trim().toLowerCase();
    const result = {
      adresse: "",
      telephone: "",
      email: "",
      statut: "",
      conjoint: "",
      nbEnfants: "",
      nomsEnfants: "",
      nbFreresSoeurs: "",
      nomsFreresSoeurs: "",
      pere: "",
      mere: ""
    };
    if (!clean) return result;

    try {
      for (let i = 0; i < localStorage.length; i++) {
        const key = localStorage.key(i);
        if (!key || key === PROFILES_STORAGE_KEY || key === MEETING_STORAGE_KEY) continue;
        const val = localStorage.getItem(key);
        if (!val || !val.toLowerCase().includes(clean)) continue;
        const parsed = JSON.parse(val);
        const list = Array.isArray(parsed)
          ? parsed
          : (parsed && Array.isArray(parsed.membres) ? parsed.membres : []);
        const found = list.find((item) => {
          if (!item || typeof item !== "object") return false;
          const full = [item.prenom, item.nom, item.name, item.nomComplet]
            .filter(Boolean)
            .join(" ")
            .toLowerCase();
          return full.includes(clean) || clean.includes(full);
        });
        if (found) {
          if (!result.adresse) result.adresse = String(found.adresse || found.address || found.adresseComplete || found.rue || "").trim();
          if (!result.telephone) result.telephone = String(found.telephone || found.tel || found.phone || found.mobile || "").trim();
          if (!result.email) result.email = String(found.email || found.mail || found.courriel || "").trim();
          if (!result.statut) result.statut = String(found.statut || found.status || found.etat || "").trim();
          if (!result.conjoint) result.conjoint = String(found.epouse || found.conjoint || found.conjointe || found.spouse || "").trim();
          if (!result.nbEnfants) result.nbEnfants = String(found.nbEnfants || found.nombreEnfants || "").trim();
          if (!result.nomsEnfants) result.nomsEnfants = String(found.nomsEnfants || found.enfants || "").trim();
          if (!result.nbFreresSoeurs) result.nbFreresSoeurs = String(found.nbFreresSoeurs || found.nombreFreresSoeurs || "").trim();
          if (!result.nomsFreresSoeurs) result.nomsFreresSoeurs = String(found.nomsFreresSoeurs || found.freresSoeurs || "").trim();
          if (!result.pere) result.pere = String(found.pere || found.nomPrenomPere || "").trim();
          if (!result.mere) result.mere = String(found.mere || found.nomPrenomMere || "").trim();
        }
      }
    } catch (_) {}

    return result;
  };

  const getMemberProfileData = (memberName, fallbackStatus, cardEl) => {
    const clean = String(memberName || "").trim();
    const profiles = loadProfiles();
    const lower = clean.toLowerCase();

    let stored = profiles[clean];
    if (!stored) {
      const matchKey = Object.keys(profiles).find((k) => k.toLowerCase() === lower);
      if (matchKey) stored = profiles[matchKey];
    }

    let cardAddr = "";
    let cardPhone = "";
    let cardEmail = "";
    if (cardEl) {
      const txt = cardEl.innerText || "";
      const mAddr = txt.match(/(?:Adresse\s*:?\s*)([^\n]+)/i);
      if (mAddr && mAddr[1]) cardAddr = mAddr[1].trim();
      const mPhone = txt.match(/(?:T\u00e9l(?:\u00e9phone)?\s*:?\s*)([+0-9 .\-]{6,})/i);
      if (mPhone && mPhone[1]) cardPhone = mPhone[1].trim();
      const mEmail = txt.match(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i);
      if (mEmail && mEmail[0]) cardEmail = mEmail[0].trim();
    }

    const fromStorage = findExtraDataInStorage(clean);

    return {
      nom: (stored && stored.nom) || clean || "Membre",
      statut: (stored && stored.statut) || fallbackStatus || fromStorage.statut || "Non pr\u00e9cis\u00e9",
      adresse: (stored && stored.adresse) || cardAddr || fromStorage.adresse || "",
      telephone: (stored && stored.telephone) || cardPhone || fromStorage.telephone || "",
      email: (stored && stored.email) || cardEmail || fromStorage.email || "",
      conjoint: (stored && stored.conjoint) || fromStorage.conjoint || "",
      nbEnfants: (stored && stored.nbEnfants) || fromStorage.nbEnfants || "",
      nomsEnfants: (stored && stored.nomsEnfants) || fromStorage.nomsEnfants || "",
      nbFreresSoeurs: (stored && stored.nbFreresSoeurs) || fromStorage.nbFreresSoeurs || "",
      nomsFreresSoeurs: (stored && stored.nomsFreresSoeurs) || fromStorage.nomsFreresSoeurs || "",
      pere: (stored && stored.pere) || fromStorage.pere || "",
      mere: (stored && stored.mere) || fromStorage.mere || ""
    };
  };

  const collectKnownMembers = () => {
    const names = new Set();
    const profiles = loadProfiles();
    Object.keys(profiles).forEach((k) => {
      const p = profiles[k];
      const finalName = (p && p.nom ? p.nom : k || "").trim();
      if (finalName) names.add(finalName);
    });

    const allCards = Array.from(document.querySelectorAll("div, li, article, tr")).filter(
      (el) => !el.closest("#" + MODAL_ID) && !el.closest("#muziki-external-widgets-host")
    );

    allCards.forEach((card) => {
      const btns = Array.from(card.querySelectorAll("button")).filter((b) =>
        /^(Contacter|Retirer.*|Profil)$/i.test((b.textContent || "").trim())
      );
      if (btns.length >= 2 && btns.length <= 4) {
        const firstBtn = btns[0];
        const walker = document.createTreeWalker(card, NodeFilter.SHOW_TEXT);
        let node;
        while ((node = walker.nextNode())) {
          if (firstBtn.compareDocumentPosition(node) & Node.DOCUMENT_POSITION_FOLLOWING) break;
          const t = (node.textContent || "").trim();
          if (
            t &&
            t.length >= 3 &&
            t.length <= 60 &&
            !/^(Modifier|Contacter|Retirer.*|Profil|A JOUR|NON A JOUR|NON \u00c0 JOUR)$/i.test(t)
          ) {
            names.add(t);
            break;
          }
        }
      }
    });

    return Array.from(names);
  };

  const syncMeetingAddressIfSelected = (memberName, newAddress) => {
    const sel = document.getElementById(SELECT_ID);
    const addrInput = document.getElementById("muziki-pub-adresse");
    const nameInput = document.getElementById("muziki-pub-membre");
    if (sel && sel.value === memberName && addrInput) {
      addrInput.value = newAddress;
      addrInput.dispatchEvent(new Event("input", { bubbles: true }));
      addrInput.dispatchEvent(new Event("change", { bubbles: true }));
    }
    if (nameInput && nameInput.value.trim() === memberName && addrInput) {
      addrInput.value = newAddress;
      addrInput.dispatchEvent(new Event("input", { bubbles: true }));
      addrInput.dispatchEvent(new Event("change", { bubbles: true }));
    }
    const curMeeting = loadMeeting();
    if (curMeeting.membreHote === memberName) {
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

  const cleanupModifierButtonsAndAddProfil = () => {
    const cards = Array.from(document.querySelectorAll("div, li, article")).filter(
      (el) => !el.closest("#" + MODAL_ID) && !el.closest("#muziki-external-widgets-host")
    );

    cards.forEach((card) => {
      const allCardButtons = Array.from(card.querySelectorAll("button")).filter(
        (btn) => !btn.closest("#" + MODAL_ID) && !btn.closest("#muziki-external-widgets-host")
      );

      const modifierBtn = allCardButtons.find((b) => /^Modifier$/i.test((b.textContent || "").trim()));
      if (modifierBtn) {
        modifierBtn.remove();
      }

      const remainingBtns = Array.from(card.querySelectorAll("button")).filter((btn) => {
        if (btn.dataset.muzikiProfilBtn === "1") return false;
        const t = (btn.textContent || "").trim();
        return /^(Contacter|Retirer.*)$/i.test(t);
      });

      if (remainingBtns.length < 2) return;
      if (card.querySelector("button[data-muziki-profil-btn='1']")) return;

      const retirerBtn =
        remainingBtns.find((b) => /^Retirer/i.test((b.textContent || "").trim())) ||
        remainingBtns[remainingBtns.length - 1];
      const btnContainer = retirerBtn.parentElement;
      if (!btnContainer) return;

      let memberName = "";
      let statusText = "";
      const walker = document.createTreeWalker(card, NodeFilter.SHOW_TEXT);
      let n;
      while ((n = walker.nextNode())) {
        if (remainingBtns[0].compareDocumentPosition(n) & Node.DOCUMENT_POSITION_FOLLOWING) break;
        const txt = (n.textContent || "").trim();
        if (!txt) continue;
        if (/^(A JOUR|NON A JOUR|NON \u00c0 JOUR)$/i.test(txt)) {
          statusText = txt;
        } else if (!memberName && txt.length >= 2 && txt.length <= 65) {
          memberName = txt;
        }
      }

      const profilBtn = document.createElement("button");
      profilBtn.type = "button";
      profilBtn.textContent = "Profil";
      profilBtn.title = "Voir les informations du membre";
      profilBtn.dataset.muzikiProfilBtn = "1";
      profilBtn.style.cssText = retirerBtn.style.cssText || "";
      profilBtn.style.border = "1px solid #0284c7";
      profilBtn.style.background = "#f0f9ff";
      profilBtn.style.color = "#0369a1";
      profilBtn.style.fontWeight = "600";
      profilBtn.style.cursor = "pointer";

      profilBtn.addEventListener("click", (e) => {
        e.preventDefault();
        e.stopPropagation();
        openMemberProfileModal(memberName || "Membre", statusText, card);
      });

      btnContainer.appendChild(profilBtn);
    });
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
        nameInput.value = chosen;
        nameInput.dispatchEvent(new Event("input", { bubbles: true }));
        nameInput.dispatchEvent(new Event("change", { bubbles: true }));

        const prof = getMemberProfileData(chosen, "", null);
        if (prof && prof.adresse) {
          addrInput.value = prof.adresse;
          addrInput.dispatchEvent(new Event("input", { bubbles: true }));
          addrInput.dispatchEvent(new Event("change", { bubbles: true }));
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

  const runAll = () => {
    cleanupModifierButtonsAndAddProfil();
    enhanceMeetingMemberDropdown();
  };

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", runAll);
  } else {
    runAll();
  }

  const observer = new MutationObserver(() => runAll());
  observer.observe(document.body || document.documentElement, { childList: true, subtree: true });
  setTimeout(runAll, 250);
  setTimeout(runAll, 700);
})();
/* MUZIKI_PROFIL_MEMBRE_END */

