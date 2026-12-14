import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { MUZIKI_LEGAL_INFORMATION } from "../legalInformation";
import { normaliserDeviseMonetaire } from "../utils/currency";

const agentLabels = { help_desk: "Help Desk", bugs: "Bugs & Correctifs", mails: "Mails", finance: "Finance & Facturation", security: "Sécurité" };
const statusLabels = { draft: "Brouillon", approved: "Validé", sent: "Envoyé manuellement", discarded: "Sans suite" };
const statusColors = { draft: "#854d0e", approved: "#166534", sent: "#1d4ed8", discarded: "#475569" };
const aliasColors = { support: "#1d4ed8", relation: "#7e22ce" };
const aliasLabels = { support: "Support", relation: "Relation" };
const eventLabels = { received: "Message reçu", security_signal: "Alerte sécurité", edited: "Brouillon modifié", approved: "Réponse validée", sent: "Marqué envoyé", discarded: "Classé sans suite" };
const REFRESH_MS = 30000;

const panel = (accent) => ({ background: "var(--muziki-super-surface, var(--muziki-surface, #0D1424))", border: "1px solid var(--muziki-super-border, var(--muziki-border, #1F2A44))", borderLeft: `4px solid ${accent}`, borderRadius: 12, padding: 16, boxShadow: "0 12px 32px rgba(0,0,0,.18)", color: "var(--muziki-super-text, var(--muziki-text, #E6EDF7))" });
const badge = (color, solid = false) => ({ display: "inline-flex", alignItems: "center", justifyContent: "center", border: `1px solid ${color}`, background: solid ? color : "var(--muziki-super-surface-alt, rgba(7,11,20,.72))", color: solid ? "var(--muziki-on-accent, #07101F)" : color, borderRadius: 999, height: 22, padding: "0 8px", fontSize: 11, lineHeight: 1, fontWeight: 800, whiteSpace: "nowrap", width: "fit-content", minWidth: 0, verticalAlign: "middle" });
const chip = (color, active) => ({ ...badge(color, active), cursor: "pointer", font: "inherit", fontSize: 12, fontWeight: 700 });
const cellStyle = { padding: "10px 12px", borderBottom: "1px solid var(--muziki-super-border, var(--muziki-border, #1F2A44))", textAlign: "left", verticalAlign: "middle", color: "var(--muziki-super-text, var(--muziki-text, #DCE6F5))" };
const formatTime = (value) => new Date(value).toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit", second: "2-digit" });
const PRICE = MUZIKI_LEGAL_INFORMATION.subscriptionAmount;
const DAY = 86400000;
const healthColors = { ok: "#16a34a", warn: "#d97706", error: "#dc2626" };
const healthStates = { ok: "OK", warn: "Attention / Non configuré", error: "Erreur" };
const healthNames = { api: "API Render", database: "Base Neon PostgreSQL", mail: "Relais E-mail", stripe: "Stripe" };
const accountText = (account) => account ? `${account.email || account.login_id || "—"} · ${account.role}` : "Aucun compte rattaché";
const SUPPORTED_CURRENCIES = ["EUR", "XAF", "XOF", "USD", "CDF", "GBP"];
const normalizeAdminCurrency = (currency) => {
  const normalized = normaliserDeviseMonetaire(currency, "EUR");
  return SUPPORTED_CURRENCIES.includes(normalized) ? normalized : "EUR";
};
const csvCell = (value) => {
  const text = String(value ?? "");
  return `"${(/^[=+\-@\t\r]/.test(text) ? `'${text}` : text).replace(/"/g, '""')}"`;
};

function Sparkline({ values = [], color }) {
  values = Array.isArray(values) ? values : [];
  const max = Math.max(1, ...values);
  const points = values.map((value, index) => `${(index / Math.max(1, values.length - 1)) * 100},${28 - (value / max) * 26}`).join(" ");
  return <svg viewBox="0 0 100 30" preserveAspectRatio="none" aria-hidden="true" style={{ width: "100%", height: 30, display: "block", marginTop: 6 }}>
    <polyline points={points} fill="none" stroke={color} strokeWidth="2" vectorEffect="non-scaling-stroke" />
  </svg>;
}

// Série sur 30 jours : cumul (croissance) ou nombre par jour.
function dailySeries(dates, cumulative) {
  const today = new Date().setHours(0, 0, 0, 0);
  const buckets = Array(30).fill(0);
  let before = 0;
  for (const date of dates) {
    const time = new Date(date).getTime();
    if (Number.isNaN(time)) continue;
    const index = 29 - Math.floor((today - new Date(time).setHours(0, 0, 0, 0)) / DAY);
    if (index < 0) before += 1; else if (index < 30) buckets[index] += 1;
  }
  if (!cumulative) return buckets;
  let sum = before;
  return buckets.map((value) => (sum += value));
}

const AGENT_TEAM = [
  { id: "super", name: "Super-Agent", color: "#7c3aed", bg: "#f5f3ff", role: "Coordinateur : agrège les alertes, dédoublonne les tickets par utilisateur, prépare le brief quotidien. Les actions sensibles exigent une validation humaine." },
  { id: "mails", name: "Agent Mails", color: "#2563eb", bg: "#eff6ff", role: "Gestion des e-mails entrants et des brouillons de réponse." },
  { id: "help_desk", name: "Agent Help Desk", color: "#0d9488", bg: "#f0fdfa", role: "Traitement des tickets et des demandes des utilisateurs." },
  { id: "bugs", name: "Agent Bugs & Correctifs", color: "#ea580c", bg: "#fff7ed", role: "Suivi des bugs et des correctifs techniques." },
  { id: "security", name: "Agent Sécurité", color: "#dc2626", bg: "#fef2f2", role: "Surveillance sécurité, alertes et accès." },
  { id: "finance", name: "Agent Finance & Facturation", color: "#ca8a04", bg: "#fefce8", role: "Abonnements, paiements, encaissements et litiges." },
];

function AgentsTab({ tickets, overview, alertCount }) {
  const [openId, setOpenId] = useState("");
  const list = Array.isArray(tickets) ? tickets.filter(Boolean) : [];
  const events = Array.isArray(overview?.events) ? overview.events.filter(Boolean) : [];
  const forAgent = (id) => list.filter((ticket) => Array.isArray(ticket.agents) && ticket.agents.includes(id));
  const details = (agent) => {
    if (agent.id === "super") {
      return { activity: `${list.filter((t) => t.status === "draft").length} brouillon(s) à valider · ${alertCount} alerte(s)`,
        history: events.slice(0, 5).map((e) => `${new Date(e.created_at).toLocaleString("fr-FR")} · ${eventLabels[e.event] || e.event}`) };
    }
    const own = forAgent(agent.id);
    return { activity: `${own.filter((t) => t.status === "draft").length} brouillon(s) en attente · ${own.length} message(s) lié(s)`,
      history: own.slice(0, 5).map((t) => `${new Date(t.received_at).toLocaleString("fr-FR")} · ${t.subject || "Sans objet"} · ${statusLabels[t.status] || t.status}`) };
  };
  return <section style={panel("#7c3aed")}>
    <h3 style={{ marginTop: 0 }}>Équipe Super-Agent &amp; 5 Agents</h3>
    <p style={{ margin: "0 0 10px", fontSize: 13, color: "var(--muziki-super-muted, var(--muziki-muted, #475569))" }}>Lancement manuel uniquement : aucune boucle automatique, aucun envoi sans validation humaine.</p>
    {AGENT_TEAM.map((agent) => {
      const open = openId === agent.id;
      const info = details(agent);
      return <div key={agent.id} style={{ marginBottom: 6 }}>
        <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: 8, padding: "6px 10px", borderRadius: 8, border: `1px solid ${agent.color}`, borderLeft: `5px solid ${agent.color}`, background: agent.bg, fontSize: 13 }}>
          <strong style={{ color: agent.color }}>{agent.name}</strong>
          <button type="button" aria-expanded={open} onClick={() => setOpenId(open ? "" : agent.id)} style={{ padding: "2px 8px", fontSize: 12, fontWeight: 700, borderRadius: 6, border: `1px solid ${agent.color}`, background: open ? agent.color : "#fff", color: open ? "#fff" : agent.color, cursor: "pointer" }}>{open ? "Masquer" : "Détails"}</button>
        </div>
        {open && <div style={{ margin: "4px 0 0 12px", padding: 12, borderRadius: 8, background: agent.bg, border: `2px solid ${agent.color}`, fontSize: 13, display: "grid", gap: 6 }}>
          <div><strong>Rôle :</strong> {agent.role}</div>
          <div><strong>Activité en cours :</strong> {info.activity}</div>
          <div><strong>Traçabilité :</strong> lancement manuel, validation humaine requise.</div>
          <div><strong>Historique (5 max) :</strong>{info.history.length === 0 ? <span> aucune entrée.</span> : <ul style={{ margin: "4px 0 0", paddingLeft: 18 }}>{info.history.map((line, index) => <li key={index}>{line}</li>)}</ul>}</div>
        </div>}
      </div>;
    })}
  </section>;
}

const tabColors = { messages: "#2563eb", associations: "#16a34a", alerts: "#dc2626", agents: "#7c3aed" };
const smallBtn = { padding: "1px 6px", fontSize: 11, lineHeight: 1.3, cursor: "pointer", whiteSpace: "nowrap" };

export default function SuperAdmin({ api, headers, onClose, onCurrencyChanged }) {
  const [health, setHealth] = useState(null);
  const [healthOpen, setHealthOpen] = useState("");
  const [banner, setBanner] = useState({ message: "", active: false });
  const [bannerOpen, setBannerOpen] = useState(false);
  const [quickBusy, setQuickBusy] = useState("");
  const [globalQuery, setGlobalQuery] = useState("");
  const [searchFocus, setSearchFocus] = useState(false);
  const searchRef = useRef(null);
  const bannerLoaded = useRef(false);
  const [filters, setFilters] = useState({ alias: "", agent: "", status: "" });
  const [tickets, setTickets] = useState([]);
  const [overview, setOverview] = useState({ counts: [], associations: [], events: [] });
  const [selectedId, setSelectedId] = useState(null);
  const [draft, setDraft] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [tab, setTab] = useState("messages");
  const [query, setQuery] = useState("");
  const [subFilter, setSubFilter] = useState("");
  const [includeTestE2E, setIncludeTestE2E] = useState(false);
  const [drawerAssociationId, setDrawerAssociationId] = useState(null);
  const [drawerData, setDrawerData] = useState(null);
  const [drawerLoading, setDrawerLoading] = useState(false);
  const [historyFilter, setHistoryFilter] = useState("Toutes");
  const [currencyDrafts, setCurrencyDrafts] = useState({});
  const [lastSync, setLastSync] = useState(null);
  const [live, setLive] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const latest = useRef(0);
  const selected = (Array.isArray(tickets) ? tickets : []).find((ticket) => ticket?.id === selectedId);

  const request = async (path, options = {}) => {
    const response = await fetch(`${api}/api/super-admin${path}`, {
      credentials: "include",
      ...options, headers: { ...headers(), ...(options.body ? { "Content-Type": "application/json" } : {}) },
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data.error || "Opération impossible.");
    return data;
  };

  // Le rafraîchissement silencieux met à jour les listes mais jamais le brouillon en cours (état `draft` séparé).
  const load = useCallback(async (silent) => {
    const call = ++latest.current;
    const search = new URLSearchParams(Object.entries(filters).filter(([, value]) => value));
    if (!silent) setRefreshing(true);
    try {
      const started = performance.now();
      const [list, summary, healthData, bannerData] = await Promise.all([
        request(`/tickets?${search}`), request("/overview"),
        request("/health").then((data) => ({ ...(data || {}), api: { ...(data?.api || {}), latencyMs: Math.round(performance.now() - started) } })).catch(() => null),
        bannerLoaded.current && silent ? null : request("/banner").catch(() => null),
      ]);
      if (call !== latest.current) return;
      setTickets(Array.isArray(list) ? list : (Array.isArray(list?.tickets) ? list.tickets : [])); setOverview(summary && typeof summary === "object" ? summary : { counts: [], associations: [], events: [] }); setHealth(healthData); setLive(true); setLastSync(new Date());
      // La saisie de l'annonce n'est initialisée qu'une fois : jamais écrasée par un rafraîchissement.
      if (bannerData && !bannerLoaded.current) { bannerLoaded.current = true; setBanner({ message: bannerData.message || "", active: Boolean(bannerData.active) }); }
      if (!silent) setError("");
    } catch (err) {
      if (call !== latest.current) return;
      setLive(false);
      if (!silent) setError(err.message);
    } finally { if (call === latest.current) setRefreshing(false); }
  }, [api, filters]);

  const loadRef = useRef(load);
  loadRef.current = load;
  useEffect(() => { load(false); }, [load]);
  useEffect(() => {
    const timer = setInterval(() => loadRef.current(true), REFRESH_MS);
    return () => clearInterval(timer);
  }, []);
  useEffect(() => { setDraft(selected?.draft || ""); setNotice(""); }, [selectedId]);

  const update = async (changes) => {
    setError(""); setNotice(""); setBusy(true);
    try {
      const ticket = await request(`/tickets/${selected.id}`, { method: "PATCH", body: JSON.stringify(changes) });
      await load(false);
      setDraft(ticket.draft);
      setNotice(changes.draft !== undefined ? "Brouillon enregistré." : `Statut : ${statusLabels[ticket.status]}.`);
    } catch (err) { setError(err.message); } finally { setBusy(false); }
  };
  const copy = async () => {
    try { await navigator.clipboard.writeText(draft); setNotice("Brouillon copié."); setError(""); }
    catch { setError("Copie impossible : vérifiez les permissions du navigateur."); }
  };

  const count = (status) => (Array.isArray(overview?.counts) ? overview.counts : []).filter((item) => item.status === status).reduce((sum, item) => sum + item.count, 0);
  const countAlias = (alias) => (Array.isArray(overview?.counts) ? overview.counts : []).filter((item) => item.alias === alias).reduce((sum, item) => sum + item.count, 0);
  const subCount = (status) => (Array.isArray(overview?.associations) ? overview.associations : []).filter((item) => item.status === status).length;
  const alertCount = (Array.isArray(overview?.events) ? overview.events : []).filter((item) => item.event === "security_signal").length;
  const toggleFilter = (key, value) => setFilters((current) => ({ ...current, [key]: current[key] === value ? "" : value }));
  const openTab = (name, sub = "") => { setTab(name); setSubFilter(sub); };

  const isTestAssociation = (item) => {
    const text = [
      item?.name,
      item?.id,
      ...(item?.accounts || []).flatMap((account) => [account.email, account.login_id, account.role]),
    ].map((value) => String(value || "").toLowerCase()).join(" ");
    return text.includes("muziki-test.fr")
      || text.includes("argn")
      || text.includes("isolation e2e")
      || text.includes("e2e-probe")
      || text.includes("test e2e");
  };

  const subscriptionPhase = (item) => {
    if (item.status === "grace_period") return "grace";
    if (item.status === "read_only" || item.status === "canceled" || item.status === "read_only") return "read_only";
    if (item.status === "active") return "active";
    if (item.status === "trialing") return "trialing";
    return "unknown";
  };

  const openInspection = async (association) => {
    setDrawerAssociationId(association.id);
    setDrawerData(null);
    setHistoryFilter("Toutes");
    setDrawerLoading(true);
    setError("");
    try {
      setDrawerData(await request(`/associations/${association.id}/history`));
    } catch (err) {
      setError(err.message);
      setDrawerData({ error: err.message });
    } finally {
      setDrawerLoading(false);
    }
  };

  const attachTestObserver = async (association) => {
    setQuickBusy(`observer-${association.id}`);
    setError("");
    setNotice("");
    try {
      const result = await request(`/associations/${association.id}/test-observer`, { method: "POST" });
      setNotice(`Observateur attaché : ${result.member.email}. Identifiant membre : ${result.login.identifier}. Mot de passe par défaut : ${result.login.defaultPassword}`);
    } catch (err) {
      setError(err.message);
    } finally {
      setQuickBusy("");
    }
  };

  const deleteTestData = async (association) => {
    if (!window.confirm(`Supprimer définitivement toutes les données de test de « ${association.name || association.id} » ? Cette action est irréversible.`)) return;
    setQuickBusy(`cleanup-${association.id}`);
    setError("");
    setNotice("");
    try {
      await request(`/associations/${association.id}/test-data`, { method: "DELETE" });
      setNotice("Données de test supprimées.");
      setDrawerData(null);
      setDrawerAssociationId(null);
      await load(false);
    } catch (err) {
      setError(err.message);
    } finally {
      setQuickBusy("");
    }
  };

  const changeAssociationCurrency = async (association) => {
    const currentCurrency = normalizeAdminCurrency(association.currency || association.settings?.currency);
    const nextCurrency = normalizeAdminCurrency(currencyDrafts[association.id] || currentCurrency);
    if (nextCurrency === currentCurrency) {
      setNotice(`La devise est déjà ${nextCurrency}.`);
      setError("");
      return;
    }
    setQuickBusy(`currency-${association.id}`);
    setError("");
    setNotice("");
    try {
      const result = await request(`/associations/${association.id}/currency`, {
        method: "PATCH",
        body: JSON.stringify({ currency: nextCurrency }),
      });
      setOverview((current) => ({
        ...current,
        associations: (Array.isArray(current.associations) ? current.associations : []).map((item) =>
          item.id === association.id
            ? { ...item, currency: nextCurrency, settings: { ...(item.settings || {}), currency: nextCurrency } }
            : item
        ),
      }));
      setCurrencyDrafts((current) => ({ ...current, [association.id]: nextCurrency }));
      setDrawerData((current) => current?.association?.id === association.id
        ? {
            ...current,
            association: { ...current.association, currency: nextCurrency, updated_at: new Date().toISOString() },
          }
        : current);
      if (typeof onCurrencyChanged === "function") {
        onCurrencyChanged(association.id, nextCurrency);
      }
      setOverview((prev) => ({
        ...(prev || {}),
        associations: Array.isArray(prev?.associations)
          ? prev.associations.map((item) =>
              item.id === association.id
                ? { ...item, currency: nextCurrency, settings: { ...(item.settings || {}), currency: nextCurrency } }
                : item
            )
          : [],
      }));
      setCurrencyDrafts((prev) => ({ ...prev, [association.id]: nextCurrency }));
      setNotice(`${association.name || "Association"} : devise enregistrée ${oldCurrencyLabel(result.old_currency)} → ${nextCurrency}.`);
      await load(false);
    } catch (err) {
      setError(err.message);
    } finally {
      setQuickBusy("");
    }
  };

  const oldCurrencyLabel = (currency) => normalizeAdminCurrency(currency);

  const copyText = async (label, value) => {
    if (!value) return;
    try {
      await navigator.clipboard.writeText(String(value));
      setNotice(`${label} copié.`);
      setError("");
    } catch {
      setError("Copie impossible : vérifiez les permissions du navigateur.");
    }
  };

  const exportInspection = (format) => {
    if (!drawerData || drawerData.error) return;
    const association = drawerData.association;
    const payload = JSON.stringify(drawerData, null, 2);
    let blob;
    let filename;
    if (format === "json") {
      blob = new Blob([payload], { type: "application/json;charset=utf-8" });
      filename = `inspection-${association.id}.json`;
    } else {
      const head = ["Date", "Type", "Titre", "Détail", "Sévérité"];
      const rows = (drawerData.timeline || []).map((event) => [event.at, event.type, event.title, event.detail, event.severity]);
      blob = new Blob(["\uFEFF", [head, ...rows].map((row) => row.map(csvCell).join(";")).join("\r\n")], { type: "text/csv;charset=utf-8" });
      filename = `inspection-${association.id}.csv`;
    }
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
    setNotice(`Historique exporté en ${format.toUpperCase()}.`);
  };

  const associations = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return (Array.isArray(overview?.associations) ? overview.associations : []).filter((item) => {
      if (!includeTestE2E && isTestAssociation(item)) return false;
      if (subFilter === "unconfirmed" && item.stripe_status) return false;
      if (subFilter === "email_unverified") {
        const accounts = item.accounts || [];
        const hasUnverified = !item.contact?.email_verified_at
          || accounts.some((account) => !account.email_verified_at);
        if (!hasUnverified) return false;
      }
      if (subFilter === "grace" && subscriptionPhase(item) !== "grace") return false;
      if (subFilter === "read_only" && subscriptionPhase(item) !== "read_only") return false;
      if (subFilter === "trialing" && item.status !== "trialing") return false;
      if (subFilter === "active" && item.status !== "active") return false;
      if (!needle) return true;
      const accounts = (item.accounts || []).flatMap((account) => [account.email, account.login_id, account.role]);
      return [item.name, item.id, item.status, item.stripe_status, ...accounts].some((value) => String(value || "").toLowerCase().includes(needle));
    });
  }, [overview.associations, query, subFilter, includeTestE2E]);

  const results = useMemo(() => {
    const needle = globalQuery.trim().toLowerCase();
    if (needle.length < 2) return null;
    const has = (...values) => values.some((value) => String(value || "").toLowerCase().includes(needle));
    const accounts = (Array.isArray(overview?.associations) ? overview.associations : []).flatMap((item) => (item.accounts || []).map((account) => ({ ...account, associationName: item.name?.trim() || "Association sans nom" })));
    return {
      associations: (Array.isArray(overview?.associations) ? overview.associations : []).filter((item) => has(item.name, item.id)).slice(0, 5),
      accounts: accounts.filter((account) => has(account.email, account.login_id, account.role)).slice(0, 5),
      messages: tickets.filter((ticket) => has(ticket.subject, ticket.sender, ticket.summary)).slice(0, 5),
    };
  }, [globalQuery, overview.associations, tickets]);

  useEffect(() => {
    const onKey = (event) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k") { event.preventDefault(); searchRef.current?.focus(); searchRef.current?.select(); }
      else if (event.key === "Escape" && document.activeElement === searchRef.current) { setGlobalQuery(""); searchRef.current.blur(); }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
  const pick = (kind, item) => {
    setGlobalQuery(""); setSearchFocus(false);
    if (kind === "message") { setTab("messages"); setSelectedId(item.id); return; }
    setSubFilter(""); setQuery(kind === "account" ? item.email || item.login_id || "" : item.name?.trim() || item.id); setTab("associations");
  };

  const priorityAlerts = useMemo(() => {
    const alerts = [];
    for (const item of Array.isArray(overview?.associations) ? overview.associations : []) {
      if (!includeTestE2E && isTestAssociation(item)) continue;
      const phase = subscriptionPhase(item);
      const trialEnd = item.trial_ends_at || item.current_period_end;
      const graceEnd = item.grace_ends_at;
      if (trialEnd && item.status === "trialing") {
        const days = Math.ceil((new Date(trialEnd).getTime() - Date.now()) / DAY);
        if (days <= 7) alerts.push({
          id: `trial-${item.id}`, severity: days <= 2 ? "CRITIQUE" : "ALERTE",
          title: days < 0 ? "Essai expiré" : `Fin d'essai dans ${days} jour(s)`,
          association: item, detail: item.name?.trim() || item.id,
        });
      }
      if (phase === "grace") {
        const graceMs = graceEnd ? new Date(graceEnd).getTime() - Date.now() : -DAY;
        const graceDays = Math.ceil(graceMs / DAY);
        alerts.push({
          id: `grace-${item.id}`,
          severity: graceDays > 7 || graceDays < 0 ? "CRITIQUE" : "ALERTE",
          title: graceDays <= 0 ? "Période de grâce dépassée" : `Grâce J+${Math.max(1, 8 - graceDays)} à J+7`,
          association: item, detail: item.name?.trim() || item.id,
        });
      }
      if (!item.stripe_status) alerts.push({
        id: `stripe-${item.id}`, severity: "ALERTE",
        title: "Webhook Stripe / statut non confirmé", association: item, detail: item.name?.trim() || item.id,
      });
      const unverifiedAccount = (item.accounts || []).find((account) => !account.email_verified_at)
        || (item.contact && !item.contact.email_verified_at ? item.contact : null);
      if (unverifiedAccount) alerts.push({
        id: `email-${item.id}`, severity: "ALERTE",
        title: "E-mail du compte non validé", association: item,
        detail: unverifiedAccount.email || unverifiedAccount.login_id || item.name?.trim() || item.id,
      });
      for (const crisis of item.crisis_flags || []) alerts.push({
        id: `${crisis}-${item.id}`,
        severity: crisis.includes("RECTIFICATION") || crisis.includes("SECURITE") ? "CRITIQUE" : "ALERTE",
        title: crisis.replaceAll("_", " "),
        association: item, detail: item.name?.trim() || item.id,
      });
    }
    return alerts.sort((a, b) => (a.severity === "CRITIQUE" ? -1 : 1) - (b.severity === "CRITIQUE" ? -1 : 1)).slice(0, 12);
  }, [overview.associations, includeTestE2E]);
  const copyEmail = async (item) => {
    const email = item.contact?.email;
    if (!email) { setError("Aucune adresse e-mail pour ce responsable."); return; }
    try { await navigator.clipboard.writeText(email); setNotice(`E-mail copié : ${email}`); setError(""); } catch { setError("Copie impossible : vérifiez les permissions du navigateur."); }
  };
  const quick = async (name, path, options, done) => {
    setQuickBusy(name); setError(""); setNotice("");
    try { setNotice(done(await request(path, options))); } catch (err) { setError(err.message); } finally { setQuickBusy(""); }
  };
  const testMail = () => quick("mail", "/mail-test", { method: "POST" }, (data) => data.sent ? `E-mail de test envoyé à ${data.to}.` : data.detail);
  const syncStripe = () => quick("stripe", "/stripe-sync", { method: "POST" }, (data) => `Stripe : ${data.updated}/${data.checked} abonnement(s) synchronisé(s)${data.failed ? `, ${data.failed} en échec` : ""}.`)
    .then(() => load(false));
  const saveBanner = () => quick("banner", "/banner", { method: "PUT", body: JSON.stringify(banner) }, (data) => data.active ? "Annonce publiée." : "Annonce désactivée.");
  const resetPassword = (contact) => {
    if (!contact?.id) { setError("Aucun compte rattaché à réinitialiser."); return; }
    if (!window.confirm(`Envoyer un lien de réinitialisation à ${contact.email || contact.login_id} ?`)) return;
    quick(`reset-${contact.id}`, `/users/${contact.id}/reset-password`, { method: "POST", body: JSON.stringify({ mode: "link" }) }, (data) => data.resetUrl ? `${data.message} Lien : ${data.resetUrl}` : data.message);
  };
  const exportCsv = () => {
    const head = ["Association", "ID", "E-mail responsable", "Identifiant", "Rôle", "Autres comptes", "Abonnement", "Stripe", "Fin de période", "Créée le"];
    const rows = (Array.isArray(overview?.associations) ? overview.associations : []).map((item) => [
      item.name?.trim() || "Association sans nom", item.id, item.contact?.email, item.contact?.login_id, item.contact?.role,
      (item.accounts || []).filter((account) => account !== item.contact).map((account) => `${account.email || account.login_id} (${account.role})`).join(" | "),
      item.status || "sans abonnement", item.stripe_status || "non confirmé",
      item.current_period_end ? new Date(item.current_period_end).toISOString().slice(0, 10) : "", item.created_at ? new Date(item.created_at).toISOString().slice(0, 10) : "",
    ]);
    const blob = new Blob(["\uFEFF", [head, ...rows].map((row) => row.map(csvCell).join(";")).join("\r\n")], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url; link.download = `associations-muziki-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(link); link.click(); link.remove(); URL.revokeObjectURL(url);
    setNotice(`${rows.length} association(s) exportée(s).`);
  };
  const activeCount = subCount("active");
  const mrr = (activeCount * PRICE).toLocaleString("fr-FR", { style: "currency", currency: "EUR" });
  const byStatus = (status) => (Array.isArray(overview?.associations) ? overview.associations : []).filter((item) => item.status === status).map((item) => item.created_at);
  const received = (Array.isArray(overview?.events) ? overview.events : []).filter((item) => item.event === "received").map((item) => item.created_at);
  const alertDates = (Array.isArray(overview?.events) ? overview.events : []).filter((item) => item.event === "security_signal").map((item) => item.created_at);

  const tickerItems = (Array.isArray(overview?.events) ? overview.events : []).slice(0, 12).map((event, index) => ({
    key: `${event.created_at}-${index}`,
    alert: event.event === "security_signal",
    text: `${new Date(event.created_at).toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" })} · ${eventLabels[event.event] || event.event} · ${aliasLabels[event.alias] || event.alias} · ${event.subject}`,
  }));

  const kpis = [
    { key: "todo", label: "Messages à traiter", value: count("draft"), color: "#2563eb", series: dailySeries(received, false), onClick: () => { setFilters({ alias: "", agent: "", status: "draft" }); openTab("messages"); } },
    { key: "active", label: "Associations actives", value: activeCount, color: "#16a34a", series: dailySeries(byStatus("active"), true), onClick: () => openTab("associations", "active") },
    { key: "trial", label: "Essais (trialing)", value: subCount("trialing"), color: "#d97706", series: dailySeries(byStatus("trialing"), true), onClick: () => openTab("associations", "trialing") },
    { key: "alerts", label: "Alertes", value: alertCount, color: "#dc2626", series: dailySeries(alertDates, false), onClick: () => openTab("alerts") },
    { key: "mrr", label: `MRR estimé (actives × ${MUZIKI_LEGAL_INFORMATION.subscriptionPriceLabel})`, value: mrr, color: "#18C9A8", series: dailySeries(byStatus("active"), true).map((value) => value * PRICE), onClick: () => openTab("associations", "active") },
  ];
  const tabs = [
    { key: "messages", label: "Supervision Messages", badge: count("draft") },
    { key: "associations", label: "Associations & Abonnements", badge: (Array.isArray(overview?.associations) ? overview.associations.length : 0) },
    { key: "alerts", label: "Journal des alertes", badge: alertCount },
    { key: "agents", label: "Agents", badge: 6 },
  ];

  return <div className="sa-root" role="dialog" aria-modal="true" aria-label="Console Super-Admin" style={{ position: "fixed", inset: 0, zIndex: 100000, background: "var(--muziki-super-bg, var(--muziki-app-bg, #070B14))", overflowX: "hidden", overflowY: "auto", maxWidth: "100vw", boxSizing: "border-box", color: "var(--muziki-super-text, var(--muziki-text, #E6EDF7))" }}>
    <style>{`
      @keyframes sa-pulse { 0% { box-shadow: 0 0 0 0 rgba(34,197,94,.7); } 70% { box-shadow: 0 0 0 8px rgba(34,197,94,0); } 100% { box-shadow: 0 0 0 0 rgba(34,197,94,0); } }
      @keyframes sa-ticker { from { transform: translateX(0); } to { transform: translateX(-50%); } }
      .sa-ticker-track { display: inline-flex; white-space: nowrap; animation: sa-ticker var(--sa-duration, 40s) linear infinite; }
      .sa-ticker:hover .sa-ticker-track, .sa-ticker:focus-within .sa-ticker-track { animation-play-state: paused; }
      .sa-root button, .sa-root input, .sa-root select, .sa-root textarea { font: inherit; }
      .sa-root button { color: #E6EDF7; background: #111B2E; border: 1px solid #263553; border-radius: 8px; padding: 7px 10px; }
      .sa-root button:hover:not(:disabled) { border-color: #18C9A8; background: #15243A; }
      .sa-root button:disabled { opacity: .55; cursor: not-allowed; }
      .sa-root input, .sa-root select, .sa-root textarea { color: #E6EDF7; background: #0A1020; border: 1px solid #263553; border-radius: 8px; }
      .sa-root table { background: #0D1424; color: #E6EDF7; }
      .sa-root thead { background: #111B2E; }
      .sa-root tbody tr:hover { background: rgba(24,201,168,.055); }
      .sa-role-badge { display: inline-flex !important; align-items: center; height: 22px; max-height: 22px; width: fit-content; min-width: 0; padding: 0 8px; line-height: 1; white-space: nowrap; vertical-align: middle; }
      .sa-scrollbar { scrollbar-width: thin; scrollbar-color: #263553 #070B14; }
      @media (prefers-reduced-motion: reduce) { .sa-ticker-track { animation: none; } .sa-dot { animation: none !important; } }
    `}</style>
    <header style={{ position: "sticky", top: 0, zIndex: 2, background: "var(--muziki-super-surface, var(--muziki-surface, #0D1424))", color: "var(--muziki-super-text, var(--muziki-text, #F8FAFC))", borderBottom: "1px solid var(--muziki-super-border, var(--muziki-border, #1F2A44))", boxShadow: "0 8px 24px rgba(0,0,0,.28)" }}>
      <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "space-between", alignItems: "center", gap: 12, maxWidth: 1400, margin: "0 auto", padding: "14px 20px" }}>
        <div><h2 style={{ margin: 0, color: "var(--muziki-super-text, var(--muziki-text, #f8fafc))" }}>Console Super-Admin</h2><p style={{ margin: "6px 0 0", color: "var(--muziki-super-muted, var(--muziki-muted, #cbd5e1))" }}>Super-Agent · file de supervision — aucun envoi automatique</p></div>
        <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 12 }}>
          <div style={{ position: "relative" }}>
            <input ref={searchRef} type="search" aria-label="Recherche globale" placeholder="Recherche globale (Ctrl + K)" value={globalQuery}
              onChange={(e) => setGlobalQuery(e.target.value)} onFocus={() => setSearchFocus(true)} onBlur={() => setTimeout(() => setSearchFocus(false), 150)}
              style={{ width: 240, padding: "6px 10px", borderRadius: 8, border: "1px solid #475569", background: "#1e293b", color: "#f8fafc", boxSizing: "border-box" }} />
            {searchFocus && results && <div role="listbox" aria-label="Résultats" style={{ position: "absolute", right: 0, top: "110%", width: 340, maxHeight: 420, overflow: "auto", background: "var(--muziki-super-surface, var(--muziki-surface, #fff))", color: "var(--muziki-super-text, var(--muziki-text, #0f172a))", border: "1px solid var(--muziki-super-border, var(--muziki-border, #cbd5e1))", borderRadius: 10, boxShadow: "0 8px 24px rgba(15,23,42,.3)", padding: 8, zIndex: 5 }}>
              {[["Associations", "association", results.associations, (item) => item.name?.trim() || `Association sans nom · ${String(item.id).slice(0, 8)}`],
                ["Comptes", "account", results.accounts, (item) => `${item.email || item.login_id} · ${item.role} · ${item.associationName}`],
                ["Messages", "message", results.messages, (item) => `${item.subject} · ${item.sender}`]].map(([title, kind, items, label]) => items.length > 0 && <div key={kind}>
                <strong style={{ display: "block", fontSize: 11, textTransform: "uppercase", color: "#64748b", margin: "6px 4px 2px" }}>{title}</strong>
                {items.map((item) => <button key={`${item.id}`} type="button" role="option" onMouseDown={(e) => e.preventDefault()} onClick={() => pick(kind, item)} style={{ display: "block", width: "100%", textAlign: "left", padding: "6px 8px", border: "none", background: "transparent", cursor: "pointer", font: "inherit", fontSize: 13, overflowWrap: "anywhere" }}>{label(item)}</button>)}
              </div>)}
              {!results.associations.length && !results.accounts.length && !results.messages.length && <p style={{ margin: 6 }}>Aucun résultat.</p>}
            </div>}
          </div>
          <span role="status" style={{ display: "inline-flex", alignItems: "center", gap: 8, fontSize: 13, color: "#cbd5e1" }}>
            <span className="sa-dot" aria-hidden="true" style={{ width: 10, height: 10, borderRadius: "50%", background: live ? "#22c55e" : "#f59e0b", animation: live ? "sa-pulse 2s infinite" : "none" }} />
            {live ? "Temps réel" : "Hors ligne"} · {lastSync ? `synchro ${formatTime(lastSync)}` : "en attente"}
          </span>
          <button type="button" onClick={() => load(false)} disabled={refreshing}>{refreshing ? "Actualisation…" : "Actualiser"}</button>
          <button type="button" onClick={onClose}>Fermer</button>
        </div>
      </div>
      <div className="sa-ticker" aria-label="Derniers événements" style={{ overflow: "hidden", background: "var(--muziki-super-surface-alt, var(--muziki-surface-alt, #1e293b))", borderTop: "1px solid var(--muziki-super-border, var(--muziki-border, #334155))", fontSize: 12, lineHeight: "26px" }}>
        {tickerItems.length === 0
          ? <div style={{ maxWidth: 1400, margin: "0 auto", padding: "0 20px", color: "#94a3b8" }}>Aucun événement récent.</div>
          : <div className="sa-ticker-track" style={{ "--sa-duration": `${Math.max(24, tickerItems.length * 6)}s` }}>
            {[0, 1].map((dup) => <span key={dup} aria-hidden={dup === 1} style={{ display: "inline-flex" }}>
              {tickerItems.map((item) => <span key={item.key} style={{ padding: "0 24px", color: item.alert ? "#fca5a5" : "#e2e8f0" }}>{item.alert ? "⚠ " : "• "}{item.text}</span>)}
            </span>)}
          </div>}
      </div>
    </header>
    <main style={{ display: "grid", gap: 16, maxWidth: 1400, margin: "0 auto", padding: 20 }}>
      <section aria-label="Santé des services" style={{ display: "flex", flexWrap: "wrap", gap: 8, alignItems: "center", background: "var(--muziki-super-surface, var(--muziki-surface, #0D1424))", border: "1px solid var(--muziki-super-border, var(--muziki-border, #1F2A44))", borderRadius: 12, padding: "8px 12px" }}>
        <strong style={{ fontSize: 13 }}>Santé</strong>
        {Object.keys(healthNames).map((key) => {
          const item = health?.[key];
          const status = item?.status || "error";
          const detail = item ? `${item.detail}${item.latencyMs != null ? ` · ${item.latencyMs} ms` : ""}` : "Aucune réponse du serveur.";
          return <button key={key} type="button" title={detail} aria-expanded={healthOpen === key} onClick={() => setHealthOpen(healthOpen === key ? "" : key)} style={{ ...chip(healthColors[status], false), display: "inline-flex", alignItems: "center", gap: 6, background: "#fff" }}>
            <span aria-hidden="true" style={{ width: 8, height: 8, borderRadius: "50%", background: healthColors[status] }} />{healthNames[key]} · {healthStates[status]}{key === "api" && item?.latencyMs != null ? ` · ${item.latencyMs} ms` : ""}{key === "database" && item?.latencyMs != null ? ` · ${item.latencyMs} ms` : ""}
          </button>;
        })}
        {healthOpen && <span role="status" style={{ fontSize: 13, color: "#334155" }}>{healthNames[healthOpen]} : {health?.[healthOpen] ? `${health[healthOpen].detail}${healthOpen === "api" && health.api.uptimeSeconds != null ? ` (uptime ${health.api.uptimeSeconds} s)` : ""}` : "Aucune réponse du serveur."}</span>}
      </section>
      <section aria-label="Indicateurs" style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(190px, 1fr))", gap: 12 }}>
        {kpis.map((kpi) => <button key={kpi.key} type="button" onClick={kpi.onClick} style={{ ...panel(kpi.color), textAlign: "left", cursor: "pointer", font: "inherit", color: "inherit" }}>
          <span style={{ display: "block", fontSize: 13, color: "#475569" }}>{kpi.label}</span>
          <strong style={{ fontSize: 30, color: kpi.color }}>{kpi.value}</strong>
          <Sparkline values={kpi.series} color={kpi.color} />
          <small style={{ color: "#64748b" }}>30 derniers jours</small>
        </button>)}
      </section>
      <section aria-label="Actions rapides" style={{ ...panel("#0f172a"), display: "grid", gap: 10 }}>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 8, alignItems: "center" }}>
          <strong>Actions rapides</strong>
          <button type="button" disabled={Boolean(quickBusy)} onClick={testMail}>{quickBusy === "mail" ? "Envoi…" : "Tester l'envoi d'e-mail"}</button>
          <button type="button" disabled={Boolean(quickBusy)} onClick={syncStripe}>{quickBusy === "stripe" ? "Synchronisation…" : "Synchroniser / vérifier Stripe"}</button>
          <button type="button" onClick={exportCsv}>Exporter CSV</button>
          <button type="button" aria-expanded={bannerOpen} onClick={() => setBannerOpen(!bannerOpen)}>Bannière d'information{banner.active ? " (active)" : ""}</button>
        </div>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(210px, 1fr))", gap: 8, borderTop: "1px solid #1F2A44", paddingTop: 10 }}>
          <label style={{ display: "grid", gap: 4, color: "#94A3B8", fontSize: 12 }}>
            Recherche multi-critères
            <input type="search" aria-label="Recherche associations" placeholder="Nom, e-mail, rôle, ID…" value={query} onChange={(e) => setQuery(e.target.value)} style={{ width: "100%", boxSizing: "border-box", padding: "8px 10px" }} />
          </label>
          <label style={{ display: "grid", gap: 4, color: "#94A3B8", fontSize: 12 }}>
            Statut / anomalie
            <select value={subFilter} onChange={(e) => setSubFilter(e.target.value)} style={{ width: "100%", padding: "8px 10px" }}>
              <option value="">Tous les abonnements</option>
              <option value="active">Actif</option>
              <option value="trialing">Essai 30 jours</option>
              <option value="grace">Grâce J+1 à J+7</option>
              <option value="read_only">Lecture seule / dépassé J+7</option>
              <option value="unconfirmed">Stripe non confirmé</option>
              <option value="email_unverified">E-mail non validé</option>
            </select>
          </label>
          <label style={{ display: "flex", alignItems: "center", gap: 8, minHeight: 52, color: "#CBD5E1", fontSize: 12 }}>
            <input type="checkbox" checked={includeTestE2E} onChange={(e) => setIncludeTestE2E(e.target.checked)} />
            Inclure comptes test E2E
          </label>
          <button type="button" onClick={() => { setQuery(""); setSubFilter(""); setIncludeTestE2E(false); setTab("associations"); }} style={{ alignSelf: "end", height: 38 }}>
            Réinitialiser les filtres
          </button>
        </div>
        {bannerOpen && <div style={{ display: "grid", gap: 8 }}>
          <label htmlFor="sa-banner">Message d'annonce global (500 caractères max)</label>
          <textarea id="sa-banner" rows={2} maxLength={500} value={banner.message} onChange={(e) => setBanner({ ...banner, message: e.target.value })} style={{ width: "100%", boxSizing: "border-box" }} />
          <label><input type="checkbox" checked={banner.active} onChange={(e) => setBanner({ ...banner, active: e.target.checked })} /> Afficher la bannière à tous les utilisateurs</label>
<div><button type="button" disabled={quickBusy === "banner" || (banner.active && !banner.message.trim())} onClick={saveBanner}>Enregistrer l'annonce</button></div>
        </div>}
      </section>
      <section aria-label="Bandeau d'alertes prioritaires" style={{ ...panel("#F59E0B"), display: "grid", gap: 10 }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
          <div>
            <h3 style={{ margin: 0 }}>Alertes prioritaires</h3>
            <p style={{ margin: "4px 0 0", color: "#94A3B8", fontSize: 12 }}>Essais, grâce, Stripe, e-mails, finances et situations associatives.</p>
          </div>
          <span style={badge(priorityAlerts.some((alert) => alert.severity === "CRITIQUE") ? "#FB7185" : "#F59E0B", true)}>
            {priorityAlerts.some((alert) => alert.severity === "CRITIQUE") ? "CRITIQUE" : "ALERTE"} · {priorityAlerts.length}
          </span>
        </div>
        {priorityAlerts.length === 0
          ? <div style={{ border: "1px solid #1F4D45", background: "#0B1F1B", borderRadius: 10, padding: 12, color: "#86EFAC" }}>OK · aucune alerte prioritaire.</div>
          : <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(260px, 1fr))", gap: 8 }}>
            {priorityAlerts.map((alert) => {
              const severityColor = alert.severity === "CRITIQUE" ? "#FB7185" : alert.severity === "ALERTE" ? "#FBBF24" : "#60A5FA";
              return <article key={alert.id} style={{ border: `1px solid ${severityColor}55`, borderLeft: `4px solid ${severityColor}`, background: "#09101F", borderRadius: 10, padding: 10, display: "grid", gap: 6 }}>
                <div style={{ display: "flex", justifyContent: "space-between", gap: 8, alignItems: "center" }}>
                  <span style={badge(severityColor, true)}>{alert.severity}</span>
                  <button type="button" onClick={() => openInspection(alert.association)} style={{ fontSize: 11, padding: "4px 8px" }}>Inspecter</button>
                </div>
                <strong style={{ fontSize: 13 }}>{alert.title}</strong>
                <span style={{ color: "#94A3B8", fontSize: 12, overflowWrap: "anywhere" }}>{alert.detail}</span>
              </article>;
            })}
          </div>}
      </section>
      <nav role="tablist" aria-label="Sections" style={{ display: "flex", flexWrap: "wrap", gap: 6, borderBottom: "2px solid #cbd5e1" }}>
        {tabs.map((item) => <button key={item.key} role="tab" type="button" aria-selected={tab === item.key} onClick={() => openTab(item.key, item.key === "associations" ? subFilter : "")}
          style={{ padding: "10px 14px", border: "none", borderTop: `3px solid ${tabColors[item.key]}`, borderBottom: `3px solid ${tab === item.key ? tabColors[item.key] : "transparent"}`, marginBottom: -2, borderRadius: "8px 8px 0 0", background: tab === item.key ? "#fff" : `${tabColors[item.key]}14`, cursor: "pointer", font: "inherit", fontWeight: tab === item.key ? 700 : 500, color: tabColors[item.key] }}>
          {item.label} <span style={badge(tabColors[item.key], tab === item.key)}>{item.badge}</span>
        </button>)}
      </nav>
      {error && <p role="alert" style={{ color: "#b91c1c", margin: 0 }}>{error}</p>}
      {notice && <p role="status" style={{ color: "#166534", margin: 0 }}>{notice}</p>}

      {tab === "messages" && <>
        <section style={{ ...panel("#2563eb"), display: "grid", gap: 12 }} aria-label="Filtres de la file">
          <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }} aria-label="Compteurs">
            {Object.keys(aliasLabels).map((alias) => <button key={alias} type="button" aria-pressed={filters.alias === alias} onClick={() => toggleFilter("alias", alias)} style={chip(aliasColors[alias], filters.alias === alias)}>{aliasLabels[alias]} : {countAlias(alias)}</button>)}
            {Object.keys(statusLabels).map((status) => <button key={status} type="button" aria-pressed={filters.status === status} onClick={() => toggleFilter("status", status)} style={chip(statusColors[status], filters.status === status)}>{statusLabels[status]} : {count(status)}</button>)}
          </div>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 12 }}>
            <label>File <select value={filters.alias} onChange={(e) => setFilters({ ...filters, alias: e.target.value })}><option value="">Toutes</option><option value="support">Support</option><option value="relation">Relation client</option></select></label>
            <label>Agent <select value={filters.agent} onChange={(e) => setFilters({ ...filters, agent: e.target.value })}><option value="">Tous</option>{Object.entries(agentLabels).map(([key, label]) => <option value={key} key={key}>{label}</option>)}</select></label>
            <label>Statut <select value={filters.status} onChange={(e) => setFilters({ ...filters, status: e.target.value })}><option value="">Tous</option>{Object.entries(statusLabels).map(([key, label]) => <option value={key} key={key}>{label}</option>)}</select></label>
          </div>
        </section>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 340px), 1fr))", gap: 16, alignItems: "start" }}>
          <section style={panel("#2563eb")}><h3 style={{ marginTop: 0 }}>Messages ({tickets.length})</h3>
            {tickets.length === 0 && <p>Aucun message dans cette file.</p>}
            {tickets.map((ticket) => <button key={ticket.id} type="button" onClick={() => setSelectedId(ticket.id)} style={{ width: "100%", textAlign: "left", padding: 12, marginBottom: 8, border: `1px solid ${selectedId === ticket.id ? "#2563eb" : "#cbd5e1"}`, borderRadius: 8, background: selectedId === ticket.id ? "#eff6ff" : "#fff", cursor: "pointer", font: "inherit" }}>
              <strong>{ticket.subject}</strong><br /><span>{ticket.sender} · {new Date(ticket.received_at).toLocaleString("fr-FR")}</span><br />
              <span style={badge(aliasColors[ticket.alias] || "#334155")}>{ticket.alias}</span>{" "}<span style={badge(statusColors[ticket.status])}>{statusLabels[ticket.status]}</span>
            </button>)}
          </section>
          <section style={panel("#7e22ce")}><h3 style={{ marginTop: 0 }}>Détail et réponse</h3>
            {!selected ? <p>Sélectionnez un message.</p> : <>
              <div style={{ background: "#eff6ff", borderRadius: 8, padding: 12 }}><strong>Résumé</strong><p style={{ whiteSpace: "pre-wrap" }}>{selected.summary}</p></div>
              <p>Association : {selected.association_name || "Non identifiée"} · Expéditeur : {selected.sender}</p>
              <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>{(Array.isArray(selected.agents) ? selected.agents : []).map((agent) => <span key={agent} style={badge(agent === "security" ? "#b91c1c" : "#334155")}>{agentLabels[agent] || agent}</span>)}</div>
              <h4>Message original</h4><p style={{ whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}>{selected.body_text}</p>
              <label htmlFor="super-admin-draft">Brouillon de réponse</label><textarea id="super-admin-draft" value={draft} disabled={!["draft", "approved"].includes(selected.status)} onChange={(e) => setDraft(e.target.value)} rows={8} style={{ width: "100%", boxSizing: "border-box", marginTop: 6 }} />
              <div style={{ display: "flex", flexWrap: "wrap", gap: 8, marginTop: 8 }}>
                {["draft", "approved"].includes(selected.status) && <button type="button" disabled={busy || draft === selected.draft} onClick={() => update({ draft })}>Enregistrer le brouillon</button>}
                {selected.status === "draft" && <button type="button" disabled={busy || draft !== selected.draft} onClick={() => update({ status: "approved" })}>Valider</button>}
                <button type="button" onClick={copy}>Copier</button>
                {selected.status === "approved" && <button type="button" disabled={busy || draft !== selected.draft} onClick={() => update({ status: "sent" })}>Marquer envoyé manuellement</button>}
                {["draft", "approved"].includes(selected.status) && <button type="button" disabled={busy} onClick={() => update({ status: "discarded" })}>Classer sans suite</button>}
              </div>
            </>}
          </section>
        </div>
      </>}

      {tab === "associations" && <section style={panel("#16a34a")}>
        <h3 style={{ marginTop: 0 }}>Associations et abonnements · {MUZIKI_LEGAL_INFORMATION.subscriptionPriceLabel}</h3>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 8, alignItems: "center", marginBottom: 12 }}>
          <input type="search" aria-label="Rechercher une association" placeholder="Rechercher (nom, e-mail, identifiant, rôle, ID)…" value={query} onChange={(e) => setQuery(e.target.value)} style={{ flex: "1 1 240px", padding: 8, boxSizing: "border-box" }} />
          {[["", "Toutes"], ["active", "Actif"], ["trialing", "Essai"], ["grace", "Grâce"], ["read_only", "Lecture seule"], ["unconfirmed", "Stripe : non confirmé"], ["email_unverified", "E-mail non validé"]].map(([value, label]) => <button key={value || "all"} type="button" aria-pressed={subFilter === value} onClick={() => setSubFilter(value)} style={chip(value === "email_unverified" || value === "unconfirmed" ? "#FBBF24" : "#18C9A8", subFilter === value)}>{label}</button>)}
          <label style={{ display: "inline-flex", alignItems: "center", gap: 8, marginLeft: "auto", color: "#CBD5E1", fontSize: 12 }}>
            <input type="checkbox" checked={includeTestE2E} onChange={(e) => setIncludeTestE2E(e.target.checked)} />
            Inclure test E2E
          </label>
        </div>
        <div style={{ overflowX: "auto", maxWidth: "100%", boxSizing: "border-box" }}>
          <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 14 }}>
            <thead><tr style={{ background: "#111B2E" }}>{["Association", "Contact & comptes", "Abonnement", "Stripe", "Fin de période", "ID", "Actions"].map((title) => <th key={title} scope="col" style={{ ...cellStyle, fontSize: 12, textTransform: "uppercase", color: "#94A3B8" }}>{title}</th>)}</tr></thead>
            <tbody>
              {associations.length === 0 && <tr><td colSpan={7} style={cellStyle}>Aucune association ne correspond.</td></tr>}
              {associations.map((association) => <tr key={association.id}>
                              <td style={{ ...cellStyle, overflowWrap: "anywhere" }}>
                                <button type="button" onClick={() => openInspection(association)} style={{ border: "none", background: "transparent", padding: 0, color: "#F8FAFC", textAlign: "left", fontWeight: 800 }}>
                                  {association.name?.trim() || "Association sans nom"}
                                </button>
                                <div style={{ marginTop: 5 }}>
                                  <span title="Devise monétaire de l'association" style={{ ...badge("#18C9A8", false), fontSize: 11 }}>
                                    Devise · {normalizeAdminCurrency(association.currency || association.settings?.currency)}
                                  </span>
                                </div>
                                {isTestAssociation(association) && <span style={{ ...badge("#A78BFA", true), marginLeft: 8 }}>TEST E2E</span>}
                              </td>
                <td style={{ ...cellStyle, overflowWrap: "anywhere" }}>
                  {association.contact ? (
                    <>
                      <div style={{ display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
                        <strong>{association.contact.email || association.contact.login_id}</strong>
                        <span className="sa-role-badge" style={badge(association.contact.role === "president" ? "#60A5FA" : "#C4B5FD", false)}>{association.contact.role}</span>
                        {!association.contact.is_active && <span style={{ ...badge("#b91c1c", false), fontSize: 11, padding: "2px 8px", lineHeight: 1.2 }}>inactif</span>}
                        {!association.contact.email_verified_at && <span style={{ ...badge("#b45309", false), fontSize: 11, padding: "2px 8px", lineHeight: 1.2 }}>e-mail non validé</span>}
                      </div>
                      {association.contact.login_id && association.contact.login_id !== association.contact.email && (
                        <div><small style={{ color: "#475569" }}>Identifiant : {association.contact.login_id}</small></div>
                      )}
                    </>
                  ) : <span style={{ color: "#64748b" }}>Aucun compte rattaché</span>}
                  {(association.accounts || [])
                    .filter((account) => {
                      if (!association.contact) return true;
                      if (account === association.contact) return false;
                      if (account.id && association.contact.id && account.id === association.contact.id) return false;
                      const aKey = (account.email || account.login_id || "").toLowerCase();
                      const cKey = (association.contact.email || association.contact.login_id || "").toLowerCase();
                      return aKey && cKey ? aKey !== cKey : true;
                    })
                    .map((account) => (
                      <div key={account.id || account.email || account.login_id} style={{ marginTop: 2 }}>
                        <small style={{ color: "#334155" }}>+ {account.email || account.login_id} · {account.role}{account.is_active ? "" : " · inactif"}</small>
                      </div>
                    ))}
                </td>
                <td style={cellStyle}><span style={badge(association.status === "active" ? "#16a34a" : association.status === "trialing" ? "#d97706" : "#64748b", association.status === "active" || association.status === "trialing")}>{association.status || "sans abonnement"}</span></td>
                <td style={cellStyle}><span style={badge(association.stripe_status ? "#16a34a" : "#b45309")}>{association.stripe_status ? `Stripe : ${association.stripe_status}` : "Stripe : non confirmé"}</span></td>
                <td style={cellStyle}>{association.current_period_end ? new Date(association.current_period_end).toLocaleDateString("fr-FR") : "—"}</td>
                <td style={cellStyle}><small title={association.id}>{String(association.id).slice(0, 8)}</small></td>
                <td style={cellStyle}>
                  <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
                    <button type="button" onClick={() => openInspection(association)} style={smallBtn}>Historique</button>
                    <button type="button" disabled={!association.contact?.id || quickBusy === `reset-${association.contact?.id}`} onClick={() => resetPassword(association.contact)} style={smallBtn} title="Réinitialiser le mot de passe">Réinitialiser</button>
                    <label style={{ display: "inline-flex", alignItems: "center", gap: 5, fontSize: 11, color: "#CBD5E1" }}>
                      Devise
                      <select
                        aria-label={`Devise de ${association.name || "l'association"}`}
                        value={normalizeAdminCurrency(currencyDrafts[association.id] || association.currency || association.settings?.currency)}
                        onChange={(event) => setCurrencyDrafts((current) => ({ ...current, [association.id]: event.target.value }))}
                        disabled={quickBusy === `currency-${association.id}`}
                        style={{ maxWidth: 82, padding: "4px 6px", fontSize: 12 }}
                      >
                        {SUPPORTED_CURRENCIES.map((currency) => <option key={currency} value={currency}>{currency}</option>)}
                      </select>
                    </label>
                    <button
                      type="button"
                      disabled={quickBusy === `currency-${association.id}`}
                      onClick={() => changeAssociationCurrency(association)}
                      style={{ ...smallBtn, color: "#07101F", background: "#18C9A8", borderColor: "#18C9A8", fontWeight: 900 }}
                    >
                      {quickBusy === `currency-${association.id}` ? "Enregistrement…" : "Enregistrer"}
                    </button>
                  </div>
                </td>
              </tr>)}
            </tbody>
          </table>
        </div>
      </section>}

            {tab === "agents" && <AgentsTab tickets={tickets} overview={overview} alertCount={alertCount} />}
      {tab === "alerts" && <section style={panel("#dc2626")}><h3 style={{ marginTop: 0 }}>Journal des alertes et statuts</h3>
        {(Array.isArray(overview?.events) ? overview.events.length : 0) === 0 && <p>Aucun événement enregistré.</p>}
        {(Array.isArray(overview?.events) ? overview.events : []).map((event, index) => <p key={`${event.created_at}-${index}`} style={{ margin: "0 0 6px", color: event.event === "security_signal" ? "#b91c1c" : "inherit", fontWeight: event.event === "security_signal" ? 700 : 400 }}>{new Date(event.created_at).toLocaleString("fr-FR")} · {event.alias} · {event.subject} · {eventLabels[event.event] || event.event}</p>)}
      </section>}

      {drawerAssociationId && <>
        <div onMouseDown={() => { setDrawerAssociationId(null); setDrawerData(null); }} style={{ position: "fixed", inset: 0, zIndex: 100100, background: "rgba(2,6,23,.72)", backdropFilter: "blur(3px)" }} />
        <aside role="dialog" aria-label="Inspection de l'association" className="sa-scrollbar" style={{ position: "fixed", top: 0, right: 0, bottom: 0, zIndex: 100110, width: "min(560px, 94vw)", overflowY: "auto", background: "var(--muziki-super-surface, var(--muziki-surface, #0D1424))", borderLeft: "1px solid var(--muziki-super-border, var(--muziki-border, #263553))", boxShadow: "-20px 0 60px rgba(0,0,0,.45)", padding: 18, boxSizing: "border-box" }}>
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12, position: "sticky", top: -18, zIndex: 3, background: "var(--muziki-super-surface, var(--muziki-surface, #0D1424))", borderBottom: "1px solid var(--muziki-super-border, var(--muziki-border, #1F2A44))", padding: "10px 0 14px" }}>
            <div>
              <p style={{ margin: 0, color: "#18C9A8", fontSize: 11, fontWeight: 900, letterSpacing: "0.08em", textTransform: "uppercase" }}>Inspection chronologique</p>
              <h3 style={{ margin: "4px 0 0", color: "#F8FAFC" }}>{drawerData?.association?.name || "Chargement…"}</h3>
            </div>
            <button type="button" onClick={() => { setDrawerAssociationId(null); setDrawerData(null); }} aria-label="Fermer l'inspection">Fermer</button>
          </div>

          {drawerLoading && <p style={{ color: "#94A3B8" }}>Chargement des sources d'audit…</p>}
          {!drawerLoading && drawerData?.error && <p role="alert" style={{ color: "#FCA5A5" }}>{drawerData.error}</p>}
          {!drawerLoading && drawerData?.association && <>
            <section style={{ display: "grid", gap: 10, marginTop: 14 }}>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(2, minmax(0,1fr))", gap: 8 }}>
                <button type="button" onClick={() => copyText("ID association", drawerData.association.id)} style={{ textAlign: "left", display: "grid", gap: 3 }}>
                  <span style={{ color: "#94A3B8", fontSize: 10 }}>ID ASSOCIATION</span>
                  <strong style={{ fontSize: 12, overflowWrap: "anywhere" }}>{drawerData.association.id}</strong>
                </button>
                <button type="button" onClick={() => {
                  const president = (drawerData.roles || []).find((role) => role.role === "president");
                  copyText("Identifiant Président", president?.email || president?.login_id || "");
                }} style={{ textAlign: "left", display: "grid", gap: 3 }}>
                  <span style={{ color: "#94A3B8", fontSize: 10 }}>IDENTIFIANT PRÉSIDENT</span>
                  <strong style={{ fontSize: 12, overflowWrap: "anywhere" }}>
                    {(drawerData.roles || []).find((role) => role.role === "president")?.email || "Non trouvé"}
                  </strong>
                </button>
              </div>

              <div style={{ border: "1px solid #1F2A44", borderRadius: 10, padding: 12, background: "#09101F" }}>
                <h4 style={{ margin: "0 0 8px", color: "#C7D2FE" }}>Rôles actifs</h4>
                <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
                  {["president", "tresorier", "secretaire"].map((roleName) => {
                    const role = (drawerData.roles || []).find((item) => item.role === roleName && item.is_active);
                    return <span key={roleName} style={badge(role ? "#60A5FA" : "#64748B", false)}>
                      {roleName} · {role ? "actif" : "absent"}
                    </span>;
                  })}
                  <span style={badge("#C4B5FD", false)}>membre · {(drawerData.members || []).filter((member) => !member.archived_at).length}</span>
                </div>
                <div style={{ marginTop: 10, display: "flex", flexWrap: "wrap", gap: 6 }}>
                  {(drawerData.anomalies || []).length
                    ? drawerData.anomalies.map((anomaly, index) => <span key={`${anomaly.label}-${index}`} style={badge(anomaly.severity === "CRITIQUE" ? "#FB7185" : "#FBBF24", true)}>{anomaly.severity} · {anomaly.label}</span>)
                    : <span style={badge("#86EFAC", true)}>OK · aucune anomalie sensible</span>}
                </div>
              </div>

              <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
                <button type="button" onClick={() => exportInspection("json")} style={{ background: "#18C9A8", color: "#07101F", borderColor: "#18C9A8", fontWeight: 900 }}>Exporter JSON</button>
                <button type="button" onClick={() => exportInspection("csv")}>Exporter CSV</button>
                {drawerData.association.is_test && <>
                  <button type="button" disabled={Boolean(quickBusy)} onClick={() => attachTestObserver(drawerData.association ? (overview.associations || []).find((item) => item.id === drawerData.association.id) || drawerData.association : drawerData.association)}>
                    Rattacher l'admin comme observateur
                  </button>
                  <button type="button" disabled={Boolean(quickBusy)} onClick={() => deleteTestData(drawerData.association ? (overview.associations || []).find((item) => item.id === drawerData.association.id) || drawerData.association : drawerData.association)} style={{ borderColor: "#FB7185", color: "#FCA5A5" }}>
                    Supprimer les données test
                  </button>
                </>}
              </div>
            </section>

            <section style={{ marginTop: 14 }}>
              <div style={{ display: "flex", flexWrap: "wrap", gap: 6, marginBottom: 10 }}>
                {["Toutes", "Compte & Rôles", "Abonnement & Stripe", "Audit & Finances", "Sécurité / API"].map((filter) =>
                  <button key={filter} type="button" aria-pressed={historyFilter === filter} onClick={() => setHistoryFilter(filter)} style={chip(filter === "Toutes" ? "#18C9A8" : "#60A5FA", historyFilter === filter)}>{filter}</button>
                )}
              </div>
              <div style={{ position: "relative", display: "grid", gap: 8 }}>
                {(drawerData.timeline || []).filter((event) => historyFilter === "Toutes" || event.type === historyFilter).map((event, index) => {
                  const color = event.severity === "CRITIQUE" ? "#FB7185" : event.severity === "ALERTE" ? "#FBBF24" : event.severity === "OK" ? "#86EFAC" : "#60A5FA";
                  return <article key={`${event.at}-${index}`} style={{ display: "grid", gridTemplateColumns: "132px 1fr", gap: 10, border: "1px solid #1F2A44", borderLeft: `4px solid ${color}`, borderRadius: 10, background: "#09101F", padding: "10px 12px" }}>
                    <time style={{ color: "#94A3B8", fontSize: 11 }}>{new Date(event.at).toLocaleString("fr-FR")}</time>
                    <div>
                      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
                        <strong style={{ color: "#E6EDF7", fontSize: 13 }}>{event.title}</strong>
                        <span style={badge(color, true)}>{event.severity}</span>
                      </div>
                      <p style={{ margin: "5px 0 0", color: "#AFC0D6", fontSize: 12, overflowWrap: "anywhere" }}>{event.detail}</p>
                      <span style={{ display: "block", marginTop: 6, color: "#64748B", fontSize: 10 }}>{event.type}</span>
                    </div>
                  </article>;
                })}
                {(drawerData.timeline || []).filter((event) => historyFilter === "Toutes" || event.type === historyFilter).length === 0 &&
                  <p style={{ color: "#94A3B8" }}>Aucun événement pour ce filtre.</p>}
              </div>
            </section>
          </>}
        </aside>
      </>}
    </main>
  </div>;
}




