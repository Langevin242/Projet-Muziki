import MemberDashboard from './MemberDashboard';
import React, { useEffect, useMemo, useState } from "react";
import { normaliserDeviseMonetaire } from "../utils/currency";

const TABS_CONFIG = [
  { id: "accueil", label: "Accueil & Prochaine réunion", color: "#2563EB", bgTint: "#EFF6FF" },
  { id: "cotisations", label: "Cotisations & Paiements", color: "#059669", bgTint: "#ECFDF5" },
  { id: "presences", label: "Historique des présences", color: "#7C3AED", bgTint: "#F5F3FF" },
  { id: "agenda", label: "Agenda, Fêtes & Anniversaires", color: "#D97706", bgTint: "#FFFBEB" },
  { id: "comptes_rendus", label: "Comptes rendus", color: "#E11D48", bgTint: "#FFF1F2" },
];

function __muzikiPortalAssocId() {
  try {
    const direct =
      window.localStorage.getItem("muziki_association_id") ||
      window.localStorage.getItem("association_id") ||
      "";
    if (direct && String(direct).trim()) return String(direct).trim();
    const rawAccess = window.localStorage.getItem("muziki_access_state_v1");
    if (rawAccess) {
      const parsed = JSON.parse(rawAccess);
      const val =
        parsed?.associationId ||
        parsed?.association_id ||
        parsed?.activeAssociationId ||
        parsed?.state?.associationId ||
        "";
      if (val && String(val).trim()) return String(val).trim();
    }
  } catch {}
  return "default";
}

function __muzikiPortalScopedKey(baseKey) {
  const assocId = __muzikiPortalAssocId();
  return assocId === "default" ? baseKey : `${baseKey}__assoc_${assocId}`;
}

export default function MemberPortalV2({
  member,
  memberSessionToken,
  mustChangePassword: initialMustChange = false,
  deviseActive: deviseActiveProp = "EUR",
  cotisations = [],
  presences = [],
  comptesRendus = [],
  onPasswordChanged,
  onPayNow,
  onLogout,
}) {
  const deviseActive = normaliserDeviseMonetaire(deviseActiveProp, "EUR");
  const [activeTab, setActiveTab] = useState("accueil");
  const [mustChangePwd, setMustChangePwd] = useState(Boolean(initialMustChange));
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [pwdError, setPwdError] = useState("");
  const [savingPwd, setSavingPwd] = useState(false);

  const [eventsList, setEventsList] = useState([]);
  const [remindersJ2, setRemindersJ2] = useState([]);
  const [eventType, setEventType] = useState("reunion");
  const [eventTitle, setEventTitle] = useState("");
  const [eventLocation, setEventLocation] = useState("");
  const [eventDate, setEventDate] = useState("");
  const [eventMsg, setEventMsg] = useState("");

  useEffect(() => {
    setMustChangePwd(Boolean(initialMustChange));
  }, [initialMustChange]);

  const assocId = __muzikiPortalAssocId();

  useEffect(() => {
    let cancelled = false;
    async function loadEventsAndReminders() {
      if (!assocId || assocId === "default") return;
      try {
        const headers = { "X-Association-ID": assocId };
        const [evRes, remRes] = await Promise.all([
          fetch("/api/events", { credentials: "include", headers }),
          fetch("/api/reminders/j2", { credentials: "include", headers }),
        ]);
        if (!cancelled && evRes.ok) {
          const evData = await evRes.json();
          if (Array.isArray(evData)) setEventsList(evData);
        }
        if (!cancelled && remRes.ok) {
          const remData = await remRes.json();
          if (Array.isArray(remData)) setRemindersJ2(remData);
        }
      } catch {}
    }
    loadEventsAndReminders();
    return () => {
      cancelled = true;
    };
  }, [assocId]);

  const memberSummary = useMemo(() => {
    const memberId = member?.id;
    const memberEmail = String(member?.email || "").toLowerCase();
    const memberName = `${member?.first_name || ""} ${member?.last_name || ""}`.trim().toLowerCase();

    const mine = (Array.isArray(cotisations) ? cotisations : []).filter((c) => {
      if (memberId && (c.membreId === memberId || c.member_id === memberId)) return true;
      if (memberEmail && String(c.email || "").toLowerCase() === memberEmail) return true;
      if (memberName && String(c.membreNom || c.member_name || "").toLowerCase() === memberName) return true;
      return false;
    });

    const unpaid = mine.filter((c) => c.statut === "retard" || c.status === "retard" || c.aJour === false);
    const pending = mine.filter((c) => c.statut === "pending" || c.status === "pending");
    const restantMontant = unpaid.reduce((sum, item) => sum + (Number(item.montant ?? item.reste ?? item.amount) || 0), 0);
    const moisRestants = unpaid
      .map((item) => item.mois || item.periode || item.month || item.date)
      .filter(Boolean);

    const isUpToDate =
      unpaid.length === 0 &&
      restantMontant <= 0 &&
      String(member?.status || "").toLowerCase() !== "retard";

    return { mine, unpaid, pending, restantMontant, moisRestants, isUpToDate };
  }, [member, cotisations]);

  const nextMeeting = useMemo(() => {
    const now = Date.now();
    const upcoming = (Array.isArray(eventsList) ? eventsList : [])
      .filter((e) => e.event_type === "reunion" || e.event_type === "assemblee")
      .filter((e) => new Date(e.starts_at).getTime() >= now - 3600 * 1000)
      .sort((a, b) => new Date(a.starts_at) - new Date(b.starts_at));
    return upcoming[0] || null;
  }, [eventsList]);

  async function handleFirstLoginPasswordSubmit(e) {
    e.preventDefault();
    setPwdError("");
    if (newPassword.length < 6) {
      setPwdError("Le nouveau mot de passe doit contenir au moins 6 caractères.");
      return;
    }
    if (newPassword !== confirmPassword) {
      setPwdError("Les deux mots de passe ne correspondent pas.");
      return;
    }

    setSavingPwd(true);
    try {
      const res = await fetch("/api/member-portal/change-password", {
        method: "POST",
        credentials: "include",
        headers: {
          "Content-Type": "application/json",
          ...(assocId && assocId !== "default" ? { "X-Association-ID": assocId } : {}),
          ...(memberSessionToken ? { "X-Member-Session": memberSessionToken } : {}),
        },
        body: JSON.stringify({
          memberSessionToken,
          newPassword,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setPwdError(data?.error || "Impossible de mettre à jour le mot de passe.");
        return;
      }
      try {
        window.localStorage.setItem(__muzikiPortalScopedKey("muziki_membre_pwd_changed"), "true");
      } catch {}
      setMustChangePwd(false);
      setNewPassword("");
      setConfirmPassword("");
      if (typeof onPasswordChanged === "function") onPasswordChanged();
    } catch {
      setPwdError("Erreur réseau lors de la mise à jour du mot de passe.");
    } finally {
      setSavingPwd(false);
    }
  }

  async function handleAddEvent(e) {
    e.preventDefault();
    setEventMsg("");
    if (!eventTitle.trim() || !eventDate) {
      setEventMsg("Veuillez saisir un titre et une date/heure.");
      return;
    }
    try {
      const res = await fetch("/api/events", {
        method: "POST",
        credentials: "include",
        headers: {
          "Content-Type": "application/json",
          ...(assocId && assocId !== "default" ? { "X-Association-ID": assocId } : {}),
        },
        body: JSON.stringify({
          event_type: eventType,
          title: eventTitle.trim(),
          location: eventLocation.trim() || null,
          starts_at: new Date(eventDate).toISOString(),
        }),
      });
      const created = await res.json().catch(() => ({}));
      if (!res.ok) {
        setEventMsg(created?.error || "Impossible d'ajouter l'événement.");
        return;
      }
      setEventsList((prev) => [...prev, created].sort((a, b) => new Date(a.starts_at) - new Date(b.starts_at)));
      setEventTitle("");
      setEventLocation("");
      setEventDate("");
      setEventMsg("Événement enregistré et rappel WhatsApp J-2 planifié.");

      const remRes = await fetch("/api/reminders/j2", {
        credentials: "include",
        headers: assocId && assocId !== "default" ? { "X-Association-ID": assocId } : {},
      });
      if (remRes.ok) {
        const remData = await remRes.json();
        if (Array.isArray(remData)) setRemindersJ2(remData);
      }
    } catch {
      setEventMsg("Erreur réseau lors de la création de l'événement.");
    }
  }

  if (mustChangePwd) {
    return (
      <div style={{ maxWidth: 460, margin: "40px auto", padding: 24, borderRadius: 12, border: "1px solid var(--muziki-border, #e5e7eb)", background: "var(--muziki-surface, #ffffff)", color: "var(--muziki-text, #111827)" }}>
        <h2 style={{ marginTop: 0, color: "var(--muziki-text, #111827)" }}>Première connexion - Changement de mot de passe obligatoire</h2>
        <p style={{ color: "var(--muziki-muted, #4b5563)", fontSize: 14 }}>
          Pour sécuriser votre accès membre ({member?.member_login || member?.email || "compte membre"}), définissez votre mot de passe personnel avant d'accéder à l'espace.
        </p>
        <form onSubmit={handleFirstLoginPasswordSubmit} style={{ display: "flex", flexDirection: "column", gap: 12 }}>
          <label style={{ fontSize: 13, fontWeight: 600 }}>
            Nouveau mot de passe
            <input
              type="password"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              required
              minLength={6}
              style={{ width: "100%", marginTop: 4, padding: 10, borderRadius: 8, border: "1px solid #cbd5e1", boxSizing: "border-box" }}
            />
          </label>
          <label style={{ fontSize: 13, fontWeight: 600 }}>
            Confirmer le mot de passe
            <input
              type="password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              required
              minLength={6}
              style={{ width: "100%", marginTop: 4, padding: 10, borderRadius: 8, border: "1px solid #cbd5e1", boxSizing: "border-box" }}
            />
          </label>
          {pwdError ? <div style={{ color: "#dc2626", fontSize: 13, fontWeight: 600 }}>{pwdError}</div> : null}
          <div style={{ display: "flex", gap: 10, marginTop: 6 }}>
            <button
              type="submit"
              disabled={savingPwd}
              style={{ flex: 1, padding: "10px 14px", borderRadius: 8, border: "none", background: "#2563EB", color: "#fff", fontWeight: 700, cursor: "pointer" }}
            >
              {savingPwd ? "Validation..." : "Enregistrer mon mot de passe"}
            </button>
            {typeof onLogout === "function" ? (
              <button
                type="button"
                onClick={onLogout}
                style={{ padding: "10px 14px", borderRadius: 8, border: "1px solid #cbd5e1",                 background: "var(--muziki-surface-alt, #f8fafc)", color: "#334155", cursor: "pointer" }}
              >
                Déconnexion
              </button>
            ) : null}
          </div>
        </form>
      </div>
    );
  }

  const currentTabMeta = TABS_CONFIG.find((t) => t.id === activeTab) || TABS_CONFIG[0];

  return (
    <div style={{ maxWidth: 1040, margin: "20px auto", padding: "0 16px" }}>
      <style>{`
        @keyframes muzikiPulseAlert {
          0%, 100% { opacity: 1; transform: scale(1); }
          50% { opacity: 0.35; transform: scale(0.97); }
        }
        .muziki-blink-alert {
          animation: muzikiPulseAlert 1s infinite;
        }
      `}</style>

      <div
        style={{
          display: "flex",
          flexWrap: "wrap",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 12,
          padding: 16,
          borderRadius: 12,
          background: "var(--muziki-surface, #ffffff)",
          border: "1px solid var(--muziki-border, #e2e8f0)",
          marginBottom: 14,
        }}
      >
        <div>
          <div style={{ fontSize: 18, fontWeight: 700, color: "var(--muziki-text, #0f172a)" }}>
            Espace Membre - {member?.first_name || ""} {member?.last_name || ""}
          </div>
          <div style={{ fontSize: 12, color: "var(--muziki-muted, #64748b)" }}>
            Identifiant : <strong>{member?.member_login || member?.email || "Membre"}</strong>
          </div>
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
          {memberSummary.isUpToDate ? (
            <span
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: 8,
                padding: "8px 14px",
                borderRadius: 999,
                background: "#DCFCE7",
                color: "#166534",
                fontWeight: 700,
                fontSize: 13,
              }}
            >
              <span style={{ width: 10, height: 10, borderRadius: "50%", background: "#16A34A", display: "inline-block" }} />
              À jour de cotisations
            </span>
          ) : (
            <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
              <span
                className="muziki-blink-alert"
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  gap: 8,
                  padding: "8px 14px",
                  borderRadius: 999,
                  background: "#FEE2E2",
                  color: "#B91C1C",
                  border: "1px solid #EF4444",
                  fontWeight: 800,
                  fontSize: 13,
                }}
              >
                <span style={{ width: 10, height: 10, borderRadius: "50%", background: "#DC2626", display: "inline-block" }} />
                ALERTE !!! - Reste : {memberSummary.restantMontant} {deviseActive}
                {memberSummary.moisRestants.length > 0 ? ` (${memberSummary.moisRestants.join(", ")})` : ""}
              </span>
              <button
                type="button"
                onClick={() => {
                  setActiveTab("cotisations");
                  if (typeof onPayNow === "function") onPayNow(memberSummary);
                }}
                style={{
                  padding: "8px 14px",
                  borderRadius: 8,
                  border: "none",
                  background: "#059669",
                  color: "#ffffff",
                  fontWeight: 700,
                  fontSize: 13,
                  cursor: "pointer",
                }}
              >
                Régulariser / Payer
              </button>
            </div>
          )}

          {typeof onLogout === "function" ? (
            <button
              type="button"
              onClick={onLogout}
              style={{ padding: "8px 12px", borderRadius: 8, border: "1px solid #cbd5e1", background: "#f8fafc", cursor: "pointer" }}
            >
              Déconnexion
            </button>
          ) : null}
        </div>
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(175px, 1fr))", gap: 8, marginBottom: 16 }}>
        {TABS_CONFIG.map((tab) => {
          const isActive = tab.id === activeTab;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              style={{
                padding: "12px 12px",
                borderRadius: 10,
                border: `2px solid ${tab.color}`,
                background: isActive ? tab.color : tab.bgTint,
                color: isActive ? "#ffffff" : tab.color,
                fontWeight: 700,
                fontSize: 13,
                cursor: "pointer",
                textAlign: "center",
              }}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      <div
        style={{
          padding: 20,
          borderRadius: 12,
          background: "var(--muziki-surface, #ffffff)",
          border: `1px solid ${currentTabMeta.color}40`,
          background: "var(--muziki-surface, #ffffff)",
          color: "var(--muziki-text, #0f172a)",
        }}
      >
        {activeTab === "accueil" && (
          <div>
            <MemberDashboard member={member} token={memberSessionToken} devise={deviseActive} />
            <h3 style={{ marginTop: 20, color: "#2563EB" }}>Prochaine réunion</h3>
            {nextMeeting ? (
              <div style={{ padding: 14, borderRadius: 8, background: "#EFF6FF", borderLeft: "4px solid #2563EB" }}>
                <div style={{ fontWeight: 700, fontSize: 15 }}>{nextMeeting.title}</div>
                <div style={{ fontSize: 13, color: "#334155", marginTop: 4 }}>
                  Date : {new Date(nextMeeting.starts_at).toLocaleString("fr-FR")}
                  {nextMeeting.location ? ` - Lieu : ${nextMeeting.location}` : ""}
                </div>
              </div>
            ) : (
              <p style={{ color: "#475569" }}>Aucune réunion à venir programmée pour le moment.</p>
            )}
          </div>
        )}

        {activeTab === "cotisations" && (
          <div>
            <h3 style={{ marginTop: 0, color: "#059669" }}>Cotisations & Paiements</h3>
            <p style={{ fontSize: 13, color: "#475569" }}>
              Déclarations en attente de validation : <strong>{memberSummary.pending.length}</strong> - Montant restant :{" "}
              <strong>{memberSummary.restantMontant} {deviseActive}</strong>
            </p>
            {memberSummary.mine.length === 0 ? (
              <p style={{ color: "#64748b" }}>Aucune cotisation enregistrée sur ce compte membre.</p>
            ) : (
              <ul style={{ paddingLeft: 18 }}>
                {memberSummary.mine.map((c, idx) => (
                  <li key={c.id || idx} style={{ marginBottom: 6 }}>
                    {c.mois || c.periode || c.date || "Cotisation"} - {Number(c.montant ?? c.amount) || 0}{" "}
                    {deviseActive} ({c.statut || c.status || "enregistré"})
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}

        {activeTab === "presences" && (
          <div>
            <h3 style={{ marginTop: 0, color: "#7C3AED" }}>Historique des présences</h3>
            {Array.isArray(presences) && presences.length > 0 ? (
              <ul style={{ paddingLeft: 18 }}>
                {presences.map((p, idx) => (
                  <li key={p.id || idx} style={{ marginBottom: 6 }}>
                    {p.date || p.seance || "Séance"} - {p.statut || p.presence || "Présent"}
                  </li>
                ))}
              </ul>
            ) : (
              <p style={{ color: "#64748b" }}>Aucun historique de présence disponible.</p>
            )}
          </div>
        )}

        {activeTab === "agenda" && (
          <div>
            <h3 style={{ marginTop: 0, color: "#D97706" }}>Agenda, Fêtes & Anniversaires</h3>
            <form onSubmit={handleAddEvent} style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(160px, 1fr))", gap: 8, marginBottom: 16 }}>
              <select value={eventType} onChange={(e) => setEventType(e.target.value)} style={{ padding: 8, borderRadius: 8, border: "1px solid #cbd5e1" }}>
                <option value="reunion">Réunion</option>
                <option value="assemblee">Assemblée</option>
                <option value="fete">Fête</option>
                <option value="mariage">Mariage</option>
                <option value="anniversaire">Anniversaire</option>
              </select>
              <input
                type="text"
                placeholder="Titre de l'événement"
                value={eventTitle}
                onChange={(e) => setEventTitle(e.target.value)}
                style={{ padding: 8, borderRadius: 8, border: "1px solid #cbd5e1" }}
              />
              <input
                type="text"
                placeholder="Lieu (optionnel)"
                value={eventLocation}
                onChange={(e) => setEventLocation(e.target.value)}
                style={{ padding: 8, borderRadius: 8, border: "1px solid #cbd5e1" }}
              />
              <input
                type="datetime-local"
                value={eventDate}
                onChange={(e) => setEventDate(e.target.value)}
                style={{ padding: 8, borderRadius: 8, border: "1px solid #cbd5e1" }}
              />
              <button
                type="submit"
                style={{ padding: "8px 12px", borderRadius: 8, border: "none", background: "#D97706", color: "#fff", fontWeight: 700, cursor: "pointer" }}
              >
                Ajouter + Rappel J-2
              </button>
            </form>
            {eventMsg ? <div style={{ marginBottom: 12, fontSize: 13, fontWeight: 600, color: "#92400E" }}>{eventMsg}</div> : null}

            <div style={{ marginBottom: 14 }}>
              <strong>Événements :</strong>
              {eventsList.length === 0 ? (
                <p style={{ color: "#64748b", fontSize: 13 }}>Aucun événement planifié.</p>
              ) : (
                <ul style={{ paddingLeft: 18 }}>
                  {eventsList.map((ev) => (
                    <li key={ev.id} style={{ marginBottom: 5 }}>
                      [{ev.event_type}] <strong>{ev.title}</strong> - {new Date(ev.starts_at).toLocaleString("fr-FR")}
                      {ev.location ? ` (${ev.location})` : ""}
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <div>
              <strong>Rappels WhatsApp J-2 :</strong>
              {remindersJ2.length === 0 ? (
                <p style={{ color: "#64748b", fontSize: 13 }}>Aucun rappel J-2 planifié.</p>
              ) : (
                <ul style={{ paddingLeft: 18 }}>
                  {remindersJ2.map((r) => (
                    <li key={r.id} style={{ marginBottom: 5 }}>
                      {r.message_text} <em>(prévu le {String(r.reminder_date).slice(0, 10)} - {r.status})</em>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        )}

        {activeTab === "comptes_rendus" && (
          <div>
            <h3 style={{ marginTop: 0, color: "#E11D48" }}>Comptes rendus</h3>
            {Array.isArray(comptesRendus) && comptesRendus.length > 0 ? (
              <ul style={{ paddingLeft: 18 }}>
                {comptesRendus.map((cr, idx) => (
                  <li key={cr.id || idx} style={{ marginBottom: 8 }}>
                    <strong>{cr.titre || cr.title || "Compte rendu"}</strong>
                    {cr.date ? ` - ${cr.date}` : ""}
                    {cr.resume || cr.contenu ? <div style={{ fontSize: 13, color: "#475569" }}>{cr.resume || cr.contenu}</div> : null}
                  </li>
                ))}
              </ul>
            ) : (
              <p style={{ color: "#64748b" }}>Aucun compte rendu publié pour le moment.</p>
            )}
          </div>
        )}
      </div>
    </div>
  );
}