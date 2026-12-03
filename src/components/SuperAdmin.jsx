import { useEffect, useState } from "react";

const agentLabels = { help_desk: "Help Desk", bugs: "Bugs & Correctifs", mails: "Mails", finance: "Finance & Facturation", security: "Sécurité" };
const statusLabels = { draft: "Brouillon", approved: "Validé", sent: "Envoyé manuellement", discarded: "Sans suite" };
const statusColors = { draft: "#854d0e", approved: "#166534", sent: "#1d4ed8", discarded: "#475569" };
const panel = { background: "#fff", border: "1px solid #cbd5e1", borderRadius: 12, padding: 16 };
const badge = (color) => ({ display: "inline-block", border: `1px solid ${color}`, color, borderRadius: 20, padding: "2px 8px", fontSize: 12, fontWeight: 700 });

export default function SuperAdmin({ api, headers, onClose }) {
  const [filters, setFilters] = useState({ alias: "", agent: "", status: "" });
  const [tickets, setTickets] = useState([]);
  const [overview, setOverview] = useState({ counts: [], associations: [], events: [] });
  const [selectedId, setSelectedId] = useState(null);
  const [draft, setDraft] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const selected = tickets.find((ticket) => ticket.id === selectedId);

  const request = async (path, options = {}) => {
    const response = await fetch(`${api}/api/super-admin${path}`, {
      ...options, headers: { ...headers(), ...(options.body ? { "Content-Type": "application/json" } : {}) },
    });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || "Opération impossible.");
    return data;
  };
  const refresh = async () => {
    const query = new URLSearchParams(Object.entries(filters).filter(([, value]) => value));
    const [list, summary] = await Promise.all([request(`/tickets?${query}`), request("/overview")]);
    setTickets(list); setOverview(summary);
    setSelectedId((id) => list.some((item) => item.id === id) ? id : null);
  };
  useEffect(() => {
    let active = true;
    const query = new URLSearchParams(Object.entries(filters).filter(([, value]) => value));
    Promise.all([request(`/tickets?${query}`), request("/overview")])
      .then(([list, summary]) => { if (active) { setTickets(list); setOverview(summary); setSelectedId(null); setError(""); } })
      .catch((err) => { if (active) setError(err.message); });
    return () => { active = false; };
  }, [api, filters]);
  useEffect(() => { setDraft(selected?.draft || ""); setNotice(""); }, [selectedId]);

  const update = async (changes) => {
    setError(""); setNotice(""); setBusy(true);
    try {
      const ticket = await request(`/tickets/${selected.id}`, { method: "PATCH", body: JSON.stringify(changes) });
      await refresh();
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

  return <div role="dialog" aria-modal="true" aria-label="Console Super-Admin" style={{ position: "fixed", inset: 0, zIndex: 100000, background: "#f1f5f9", overflow: "auto", color: "#0f172a", padding: 20 }}>
    <header style={{ display: "flex", flexWrap: "wrap", justifyContent: "space-between", alignItems: "center", gap: 12, maxWidth: 1400, margin: "0 auto 16px" }}>
      <div><h2 style={{ margin: 0 }}>Console Super-Admin</h2><p style={{ margin: "6px 0 0" }}>Super-Agent · file de supervision — aucun envoi automatique</p></div>
      <button type="button" onClick={onClose}>Fermer</button>
    </header>
    <main style={{ display: "grid", gap: 16, maxWidth: 1400, margin: "auto" }}>
      <section style={{ ...panel, display: "flex", flexWrap: "wrap", gap: 12 }} aria-label="Compteurs">
        <span style={badge("#1d4ed8")}>Support : {countAlias("support")}</span>
        <span style={badge("#7e22ce")}>Relation : {countAlias("relation")}</span>
        {Object.keys(statusLabels).map((status) => <span key={status} style={badge(statusColors[status])}>{statusLabels[status]} : {count(status)}</span>)}
      </section>
      <section style={{ ...panel, display: "flex", flexWrap: "wrap", gap: 12 }}>
        <label>File <select value={filters.alias} onChange={(e) => setFilters({ ...filters, alias: e.target.value })}><option value="">Toutes</option><option value="support">Support</option><option value="relation">Relation client</option></select></label>
        <label>Agent <select value={filters.agent} onChange={(e) => setFilters({ ...filters, agent: e.target.value })}><option value="">Tous</option>{Object.entries(agentLabels).map(([key, label]) => <option value={key} key={key}>{label}</option>)}</select></label>
        <label>Statut <select value={filters.status} onChange={(e) => setFilters({ ...filters, status: e.target.value })}><option value="">Tous</option>{Object.entries(statusLabels).map(([key, label]) => <option value={key} key={key}>{label}</option>)}</select></label>
      </section>
      {error && <p role="alert" style={{ color: "#b91c1c" }}>{error}</p>}
      {notice && <p role="status" style={{ color: "#166534" }}>{notice}</p>}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 340px), 1fr))", gap: 16 }}>
        <section style={panel}><h3>Messages ({tickets.length})</h3>
          {tickets.length === 0 && <p>Aucun message dans cette file.</p>}
          {tickets.map((ticket) => <button key={ticket.id} type="button" onClick={() => setSelectedId(ticket.id)} style={{ width: "100%", textAlign: "left", padding: 12, marginBottom: 8, border: `1px solid ${selectedId === ticket.id ? "#2563eb" : "#cbd5e1"}`, borderRadius: 8, background: "#fff", cursor: "pointer" }}>
            <strong>{ticket.subject}</strong><br /><span>{ticket.sender} · {new Date(ticket.received_at).toLocaleString("fr-FR")}</span><br />
            <span style={badge(ticket.alias === "support" ? "#1d4ed8" : "#7e22ce")}>{ticket.alias}</span>{" "}<span style={badge(statusColors[ticket.status])}>{statusLabels[ticket.status]}</span>
          </button>)}
        </section>
        <section style={panel}><h3>Détail et réponse</h3>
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
      <section style={panel}><h3>Associations et abonnements · 5,99 € / mois</h3>
        {overview.associations.map((association) => <p key={association.id}>{association.name} — {association.status || "sans abonnement"} · Stripe : {association.stripe_status || "non confirmé"}</p>)}
      </section>
      <section style={panel}><h3>Journal des alertes et statuts</h3>
        {overview.events.map((event, index) => <p key={`${event.created_at}-${index}`}>{new Date(event.created_at).toLocaleString("fr-FR")} · {event.alias} · {event.subject} · {event.event}</p>)}
      </section>
    </main>
  </div>;
}
