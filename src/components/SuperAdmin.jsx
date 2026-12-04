import { useCallback, useEffect, useMemo, useRef, useState } from "react";

const agentLabels = { help_desk: "Help Desk", bugs: "Bugs & Correctifs", mails: "Mails", finance: "Finance & Facturation", security: "Sécurité" };
const statusLabels = { draft: "Brouillon", approved: "Validé", sent: "Envoyé manuellement", discarded: "Sans suite" };
const statusColors = { draft: "#854d0e", approved: "#166534", sent: "#1d4ed8", discarded: "#475569" };
const aliasColors = { support: "#1d4ed8", relation: "#7e22ce" };
const aliasLabels = { support: "Support", relation: "Relation" };
const eventLabels = { received: "Message reçu", security_signal: "Alerte sécurité", edited: "Brouillon modifié", approved: "Réponse validée", sent: "Marqué envoyé", discarded: "Classé sans suite" };
const REFRESH_MS = 30000;

const panel = (accent) => ({ background: "#fff", border: "1px solid #e2e8f0", borderLeft: `4px solid ${accent}`, borderRadius: 12, padding: 16, boxShadow: "0 1px 2px rgba(15,23,42,.06)" });
const badge = (color, solid = false) => ({ display: "inline-block", border: `1px solid ${color}`, background: solid ? color : "transparent", color: solid ? "#fff" : color, borderRadius: 20, padding: "2px 8px", fontSize: 12, fontWeight: 700, whiteSpace: "nowrap" });
const chip = (color, active) => ({ ...badge(color, active), cursor: "pointer", font: "inherit", fontSize: 12, fontWeight: 700 });
const cellStyle = { padding: "8px 10px", borderBottom: "1px solid #e2e8f0", textAlign: "left", verticalAlign: "top" };
const formatTime = (value) => new Date(value).toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit", second: "2-digit" });
const PRICE = 5.99;
const DAY = 86400000;
const healthColors = { ok: "#16a34a", warn: "#d97706", error: "#dc2626" };
const healthStates = { ok: "OK", warn: "Attention / Non configuré", error: "Erreur" };
const healthNames = { api: "API Render", database: "Base Neon PostgreSQL", mail: "Relais E-mail", stripe: "Stripe" };
const accountText = (account) => account ? `${account.email || account.login_id || "—"} · ${account.role}` : "Aucun compte rattaché";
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
    <p style={{ margin: "0 0 10px", fontSize: 13, color: "#475569" }}>Lancement manuel uniquement : aucune boucle automatique, aucun envoi sans validation humaine.</p>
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

export default function SuperAdmin({ api, headers, onClose }) {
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
  const [lastSync, setLastSync] = useState(null);
  const [live, setLive] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const latest = useRef(0);
  const selected = (Array.isArray(tickets) ? tickets : []).find((ticket) => ticket?.id === selectedId);

  const request = async (path, options = {}) => {
    const response = await fetch(`${api}/api/super-admin${path}`, {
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

  const associations = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return (Array.isArray(overview?.associations) ? overview.associations : []).filter((item) => {
      if (subFilter === "unconfirmed" ? item.stripe_status : subFilter && item.status !== subFilter) return false;
      if (!needle) return true;
      const accounts = (item.accounts || []).flatMap((account) => [account.email, account.login_id, account.role]);
      return [item.name, item.id, item.status, item.stripe_status, ...accounts].some((value) => String(value || "").toLowerCase().includes(needle));
    });
  }, [overview.associations, query, subFilter]);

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

  const monitored = useMemo(() => (Array.isArray(overview?.associations) ? overview.associations : []).filter((item) => {
    const soon = item.status === "trialing" && item.current_period_end && new Date(item.current_period_end).getTime() <= Date.now() + 5 * DAY;
    return soon || !item.stripe_status;
  }), [overview.associations]);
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
    { key: "mrr", label: "MRR estimé (actives × 5,99 €)", value: mrr, color: "#0f766e", series: dailySeries(byStatus("active"), true).map((value) => value * PRICE), onClick: () => openTab("associations", "active") },
  ];
  const tabs = [
    { key: "messages", label: "Supervision Messages", badge: count("draft") },
    { key: "associations", label: "Associations & Abonnements", badge: (Array.isArray(overview?.associations) ? overview.associations.length : 0) },
    { key: "alerts", label: "Journal des alertes", badge: alertCount },
    { key: "agents", label: "Agents", badge: 6 },
  ];

  return <div role="dialog" aria-modal="true" aria-label="Console Super-Admin" style={{ position: "fixed", inset: 0, zIndex: 100000, background: "#f1f5f9", overflow: "auto", color: "#0f172a" }}>
    <style>{`
      @keyframes sa-pulse { 0% { box-shadow: 0 0 0 0 rgba(34,197,94,.7); } 70% { box-shadow: 0 0 0 8px rgba(34,197,94,0); } 100% { box-shadow: 0 0 0 0 rgba(34,197,94,0); } }
      @keyframes sa-ticker { from { transform: translateX(0); } to { transform: translateX(-50%); } }
      .sa-ticker-track { display: inline-flex; white-space: nowrap; animation: sa-ticker var(--sa-duration, 40s) linear infinite; }
      .sa-ticker:hover .sa-ticker-track, .sa-ticker:focus-within .sa-ticker-track { animation-play-state: paused; }
      @media (prefers-reduced-motion: reduce) { .sa-ticker-track { animation: none; } .sa-dot { animation: none !important; } }
    `}</style>
    <header style={{ position: "sticky", top: 0, zIndex: 2, background: "#0f172a", color: "#f8fafc", boxShadow: "0 2px 8px rgba(15,23,42,.35)" }}>
      <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "space-between", alignItems: "center", gap: 12, maxWidth: 1400, margin: "0 auto", padding: "14px 20px" }}>
        <div><h2 style={{ margin: 0, color: "#f8fafc" }}>Console Super-Admin</h2><p style={{ margin: "6px 0 0", color: "#cbd5e1" }}>Super-Agent · file de supervision — aucun envoi automatique</p></div>
        <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 12 }}>
          <div style={{ position: "relative" }}>
            <input ref={searchRef} type="search" aria-label="Recherche globale" placeholder="Recherche globale (Ctrl + K)" value={globalQuery}
              onChange={(e) => setGlobalQuery(e.target.value)} onFocus={() => setSearchFocus(true)} onBlur={() => setTimeout(() => setSearchFocus(false), 150)}
              style={{ width: 240, padding: "6px 10px", borderRadius: 8, border: "1px solid #475569", background: "#1e293b", color: "#f8fafc", boxSizing: "border-box" }} />
            {searchFocus && results && <div role="listbox" aria-label="Résultats" style={{ position: "absolute", right: 0, top: "110%", width: 340, maxHeight: 420, overflow: "auto", background: "#fff", color: "#0f172a", border: "1px solid #cbd5e1", borderRadius: 10, boxShadow: "0 8px 24px rgba(15,23,42,.3)", padding: 8, zIndex: 5 }}>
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
      <div className="sa-ticker" aria-label="Derniers événements" style={{ overflow: "hidden", background: "#1e293b", borderTop: "1px solid #334155", fontSize: 12, lineHeight: "26px" }}>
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
      <section aria-label="Santé des services" style={{ display: "flex", flexWrap: "wrap", gap: 8, alignItems: "center", background: "#fff", border: "1px solid #e2e8f0", borderRadius: 12, padding: "8px 12px" }}>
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
        {bannerOpen && <div style={{ display: "grid", gap: 8 }}>
          <label htmlFor="sa-banner">Message d'annonce global (500 caractères max)</label>
          <textarea id="sa-banner" rows={2} maxLength={500} value={banner.message} onChange={(e) => setBanner({ ...banner, message: e.target.value })} style={{ width: "100%", boxSizing: "border-box" }} />
          <label><input type="checkbox" checked={banner.active} onChange={(e) => setBanner({ ...banner, active: e.target.checked })} /> Afficher la bannière à tous les utilisateurs</label>
<div><button type="button" disabled={quickBusy === "banner" || (banner.active && !banner.message.trim())} onClick={saveBanner}>Enregistrer l'annonce</button></div>
        </div>}
      </section>
      <section aria-label="À surveiller" style={panel("#d97706")}>
        <h3 style={{ marginTop: 0 }}>Essais proches de l'expiration &amp; Stripe à surveiller ({monitored.length})</h3>
        {monitored.length === 0 && <p style={{ margin: 0 }}>Rien à surveiller pour le moment.</p>}
        {monitored.slice(0, 8).map((item) => {
          const days = item.current_period_end ? Math.ceil((new Date(item.current_period_end).getTime() - Date.now()) / DAY) : null;
          return <div key={item.id} style={{ display: "flex", flexWrap: "wrap", gap: 8, alignItems: "center", padding: "6px 0", borderTop: "1px solid #e2e8f0" }}>
            <strong>{item.name?.trim() || `Association sans nom · ${String(item.id).slice(0, 8)}`}</strong>
            {item.status === "trialing" && days != null && days <= 5 && <span style={badge("#d97706")}>{days < 0 ? `Essai expiré depuis ${-days} j` : `Essai : ${days} j restant(s)`}</span>}
            {!item.stripe_status && <span style={badge("#b45309")}>Stripe : non confirmé</span>}
            <span style={{ color: "#475569", overflowWrap: "anywhere" }}>{accountText(item.contact)}</span>
            <button type="button" onClick={() => { setSubFilter(""); setQuery(item.name?.trim() || item.id); setTab("associations"); }}>Filtrer</button>
            <button type="button" onClick={() => copyEmail(item)}>Copier l'e-mail</button>
          </div>;
        })}
        {monitored.length > 8 && <p style={{ margin: "8px 0 0", color: "#475569" }}>… et {monitored.length - 8} autre(s) dans l'onglet Associations.</p>}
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
        <h3 style={{ marginTop: 0 }}>Associations et abonnements · 5,99 € / mois</h3>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 8, alignItems: "center", marginBottom: 12 }}>
          <input type="search" aria-label="Rechercher une association" placeholder="Rechercher (nom, e-mail, identifiant, rôle, ID)…" value={query} onChange={(e) => setQuery(e.target.value)} style={{ flex: "1 1 240px", padding: 8, boxSizing: "border-box" }} />
          {[["", "Toutes"], ["active", "active"], ["trialing", "trialing"], ["unconfirmed", "Stripe : non confirmé"]].map(([value, label]) => <button key={value || "all"} type="button" aria-pressed={subFilter === value} onClick={() => setSubFilter(value)} style={chip("#16a34a", subFilter === value)}>{label}</button>)}
        </div>
        <div style={{ overflowX: "auto" }}>
          <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 14 }}>
            <thead><tr style={{ background: "#f8fafc" }}>{["Association", "Contact & comptes", "Abonnement", "Stripe", "Fin de période", "ID", "Actions"].map((title) => <th key={title} scope="col" style={{ ...cellStyle, fontSize: 12, textTransform: "uppercase", color: "#475569" }}>{title}</th>)}</tr></thead>
            <tbody>
              {associations.length === 0 && <tr><td colSpan={7} style={cellStyle}>Aucune association ne correspond.</td></tr>}
              {associations.map((association) => <tr key={association.id}>
                              <td style={{ ...cellStyle, overflowWrap: "anywhere" }}><strong>{association.name?.trim() || "Association sans nom"}</strong></td>
                <td style={{ ...cellStyle, overflowWrap: "anywhere" }}>
                  {association.contact ? (
                    <>
                      <div style={{ display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
                        <strong>{association.contact.email || association.contact.login_id}</strong>
                        <span style={{ ...badge(association.contact.role === "president" ? "#1d4ed8" : "#7e22ce", false), fontSize: 10, padding: "1px 6px", lineHeight: 1.2, width: "auto", minWidth: 0, display: "inline-flex", alignItems: "center" }}>{association.contact.role}</span>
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
                <td style={cellStyle}><button type="button" disabled={!association.contact?.id || quickBusy === `reset-${association.contact?.id}`} onClick={() => resetPassword(association.contact)} style={smallBtn} title="Réinitialiser le mot de passe">Réinitialiser</button></td>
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
    </main>
  </div>;
}




