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

export default function SuperAdmin({ api, headers, onClose }) {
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
  const selected = tickets.find((ticket) => ticket.id === selectedId);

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
      const [list, summary] = await Promise.all([request(`/tickets?${search}`), request("/overview")]);
      if (call !== latest.current) return;
      setTickets(list); setOverview(summary); setLive(true); setLastSync(new Date());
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

  const count = (status) => overview.counts.filter((item) => item.status === status).reduce((sum, item) => sum + item.count, 0);
  const countAlias = (alias) => overview.counts.filter((item) => item.alias === alias).reduce((sum, item) => sum + item.count, 0);
  const subCount = (status) => overview.associations.filter((item) => item.status === status).length;
  const alertCount = overview.events.filter((item) => item.event === "security_signal").length;
  const toggleFilter = (key, value) => setFilters((current) => ({ ...current, [key]: current[key] === value ? "" : value }));
  const openTab = (name, sub = "") => { setTab(name); setSubFilter(sub); };

  const associations = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return overview.associations.filter((item) => {
      if (subFilter === "unconfirmed" ? item.stripe_status : subFilter && item.status !== subFilter) return false;
      if (!needle) return true;
      return [item.name, item.id, item.status, item.stripe_status].some((value) => String(value || "").toLowerCase().includes(needle));
    });
  }, [overview.associations, query, subFilter]);

  const tickerItems = overview.events.slice(0, 12).map((event, index) => ({
    key: `${event.created_at}-${index}`,
    alert: event.event === "security_signal",
    text: `${new Date(event.created_at).toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" })} · ${eventLabels[event.event] || event.event} · ${aliasLabels[event.alias] || event.alias} · ${event.subject}`,
  }));

  const kpis = [
    { key: "todo", label: "Messages à traiter", value: count("draft"), color: "#2563eb", onClick: () => { setFilters({ alias: "", agent: "", status: "draft" }); openTab("messages"); } },
    { key: "active", label: "Associations actives", value: subCount("active"), color: "#16a34a", onClick: () => openTab("associations", "active") },
    { key: "trial", label: "Essais (trialing)", value: subCount("trialing"), color: "#d97706", onClick: () => openTab("associations", "trialing") },
    { key: "alerts", label: "Alertes", value: alertCount, color: "#dc2626", onClick: () => openTab("alerts") },
  ];
  const tabs = [
    { key: "messages", label: "Supervision Messages", badge: count("draft") },
    { key: "associations", label: "Associations & Abonnements", badge: overview.associations.length },
    { key: "alerts", label: "Journal des alertes", badge: alertCount },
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
      <section aria-label="Indicateurs" style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(190px, 1fr))", gap: 12 }}>
        {kpis.map((kpi) => <button key={kpi.key} type="button" onClick={kpi.onClick} style={{ ...panel(kpi.color), textAlign: "left", cursor: "pointer", font: "inherit", color: "inherit" }}>
          <span style={{ display: "block", fontSize: 13, color: "#475569" }}>{kpi.label}</span>
          <strong style={{ fontSize: 30, color: kpi.color }}>{kpi.value}</strong>
        </button>)}
      </section>
      <nav role="tablist" aria-label="Sections" style={{ display: "flex", flexWrap: "wrap", gap: 6, borderBottom: "2px solid #cbd5e1" }}>
        {tabs.map((item) => <button key={item.key} role="tab" type="button" aria-selected={tab === item.key} onClick={() => openTab(item.key, item.key === "associations" ? subFilter : "")}
          style={{ padding: "10px 14px", border: "none", borderBottom: `3px solid ${tab === item.key ? "#2563eb" : "transparent"}`, marginBottom: -2, background: "transparent", cursor: "pointer", font: "inherit", fontWeight: tab === item.key ? 700 : 500, color: tab === item.key ? "#1d4ed8" : "#334155" }}>
          {item.label} <span style={badge(tab === item.key ? "#2563eb" : "#64748b", tab === item.key)}>{item.badge}</span>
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
              <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>{selected.agents.map((agent) => <span key={agent} style={badge(agent === "security" ? "#b91c1c" : "#334155")}>{agentLabels[agent] || agent}</span>)}</div>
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
          <input type="search" aria-label="Rechercher une association" placeholder="Rechercher (nom, ID, statut)…" value={query} onChange={(e) => setQuery(e.target.value)} style={{ flex: "1 1 240px", padding: 8, boxSizing: "border-box" }} />
          {[["", "Toutes"], ["active", "active"], ["trialing", "trialing"], ["unconfirmed", "Stripe : non confirmé"]].map(([value, label]) => <button key={value || "all"} type="button" aria-pressed={subFilter === value} onClick={() => setSubFilter(value)} style={chip("#16a34a", subFilter === value)}>{label}</button>)}
        </div>
        <div style={{ overflowX: "auto" }}>
          <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 14 }}>
            <thead><tr style={{ background: "#f8fafc" }}>{["Association", "Abonnement", "Stripe", "Fin de période"].map((title) => <th key={title} scope="col" style={{ ...cellStyle, fontSize: 12, textTransform: "uppercase", color: "#475569" }}>{title}</th>)}</tr></thead>
            <tbody>
              {associations.length === 0 && <tr><td colSpan={4} style={cellStyle}>Aucune association ne correspond.</td></tr>}
              {associations.map((association) => <tr key={association.id}>
                <td style={cellStyle}>{association.name?.trim() ? <strong>{association.name}</strong> : <><strong style={{ color: "#64748b" }}>Association sans nom</strong><br /><small>ID {String(association.id).slice(0, 8)}</small></>}</td>
                <td style={cellStyle}><span style={badge(association.status === "active" ? "#16a34a" : association.status === "trialing" ? "#d97706" : "#64748b", association.status === "active" || association.status === "trialing")}>{association.status || "sans abonnement"}</span></td>
                <td style={cellStyle}><span style={badge(association.stripe_status ? "#16a34a" : "#b45309")}>{association.stripe_status ? `Stripe : ${association.stripe_status}` : "Stripe : non confirmé"}</span></td>
                <td style={cellStyle}>{association.current_period_end ? new Date(association.current_period_end).toLocaleDateString("fr-FR") : "—"}</td>
              </tr>)}
            </tbody>
          </table>
        </div>
      </section>}

      {tab === "alerts" && <section style={panel("#dc2626")}><h3 style={{ marginTop: 0 }}>Journal des alertes et statuts</h3>
        {overview.events.length === 0 && <p>Aucun événement enregistré.</p>}
        {overview.events.map((event, index) => <p key={`${event.created_at}-${index}`} style={{ margin: "0 0 6px", color: event.event === "security_signal" ? "#b91c1c" : "inherit", fontWeight: event.event === "security_signal" ? 700 : 400 }}>{new Date(event.created_at).toLocaleString("fr-FR")} · {event.alias} · {event.subject} · {eventLabels[event.event] || event.event}</p>)}
      </section>}
    </main>
  </div>;
}
