import React, { useEffect, useMemo, useState } from "react";
import axios from "axios";
import { formaterMontantAssocie } from "../utils/currency";

const PAGE_SIZE = 10;
const REMINDER_DELAY_MS = 24 * 60 * 60 * 1000;
const REMINDER_REASONS = [
  { code: "cotisation_retard", label: "Cotisation en retard" },
  { code: "rappel_echeance", label: "Rappel d'échéance" },
  { code: "absence_reunion", label: "Absence aux réunions" },
  { code: "retard_seances", label: "Retard aux séances" },
  { code: "confirmation_presence", label: "Confirmation de présence (réunion / AG)" },
  { code: "document_manquant", label: "Document manquant" },
  { code: "engagement_attente", label: "Engagement / tâche en attente" },
  { code: "reprise_contact", label: "Reprise de contact (membre inactif)" },
];

export { REMINDER_REASONS };

export default function PresidentMembersMenu({
  apiUrl,
  associationId,
  associationName,
  members = [],
  getMemberName,
  isMemberUpToDate,
  getMemberHistory = () => [],
  getMemberRole = () => "Membre",
  getMemberTotal = () => 0,
  currency = "EUR",
  onContact,
  onReminder,
  onAddMember,
}) {
  const [search, setSearch] = useState("");
  
  const [showAddForm, setShowAddForm] = useState(false);
  const [addSubmitting, setAddSubmitting] = useState(false);
  const [addFeedback, setAddFeedback] = useState(null);
  const [newMemberForm, setNewMemberForm] = useState({
    nomComplet: "",
    matricule: "",
    telephone: "",
    email: "",
    adresse: "",
    conjoint: "",
    enfants: "",
    pere: "",
    mere: "",
  });
const [filter, setFilter] = useState("all");
  const [page, setPage] = useState(1);
  const [profileMember, setProfileMember] = useState(null);
  const memberLoginEmail = String(profileMember?.email || "").trim().toLowerCase();
  const [reminderStatus, setReminderStatus] = useState({});
  const [reminderHistory, setReminderHistory] = useState({});
  const [reminderModal, setReminderModal] = useState(null);
  const [confirmationMessage, setConfirmationMessage] = useState("");

  const reminderStorageKey = associationId
    ? `muziki_member_reminders_${associationId}`
    : "muziki_member_reminders";

  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(reminderStorageKey) || "{}");
      const now = Date.now();
      const active = Object.fromEntries(
        Object.entries(saved).filter(([, value]) =>
          Number(value?.sentAt) > 0 && now - Number(value.sentAt) < REMINDER_DELAY_MS
        ),
      );
      setReminderStatus(active);
    } catch {
      setReminderStatus({});
    }
  }, [reminderStorageKey]);

  useEffect(() => {
    let cancelled = false;
    if (!associationId || !apiUrl) return undefined;
    axios.get(`${apiUrl}/api/messages/reminders`)
      .then((response) => {
        if (cancelled) return;
        const events = Array.isArray(response.data) ? response.data : [];
        const history = {};
        const active = {};
        const now = Date.now();
        events.forEach((event) => {
          const memberId = String(event.recipient_id || "");
          if (!memberId) return;
          if (!history[memberId] || new Date(event.sent_at).getTime() > new Date(history[memberId].sent_at).getTime()) {
            history[memberId] = event;
          }
          const sentAt = new Date(event.sent_at).getTime();
          if (Number.isFinite(sentAt) && now - sentAt < REMINDER_DELAY_MS) {
            active[memberId] = {
              sentAt,
              reasonCode: event.reason_code,
              status: "sent",
            };
          }
        });
        setReminderHistory(history);
        setReminderStatus((previous) => ({ ...active, ...previous }));
      })
      .catch(() => {});
    return () => { cancelled = true; };
  }, [apiUrl, associationId]);

  useEffect(() => {
    setPage(1);
  }, [search, filter, members.length]);

  const filteredMembers = useMemo(() => {
    const query = search.trim().toLowerCase();
    return [...(Array.isArray(members) ? members : [])]
      .filter((member) => {
        const name = String(getMemberName(member) || "").toLowerCase();
        if (query && !name.includes(query)) return false;
        const upToDate = Boolean(isMemberUpToDate(member));
        if (filter === "up_to_date") return upToDate;
        if (filter === "late") return !upToDate;
        return true;
      })
      .sort((left, right) =>
        String(getMemberName(left) || "").localeCompare(
          String(getMemberName(right) || ""),
          "fr",
          { sensitivity: "base" },
        ),
      );
  }, [members, search, filter, getMemberName, isMemberUpToDate]);

  const pageCount = Math.max(1, Math.ceil(filteredMembers.length / PAGE_SIZE));
  const safePage = Math.min(page, pageCount);
  const visibleMembers = filteredMembers.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

  const rememberReminder = (memberId, reasonCode) => {
    setReminderStatus((previous) => {
      const next = {
        ...previous,
        [memberId]: { sentAt: Date.now(), reasonCode, status: "sent" },
      };
      try {
        localStorage.setItem(reminderStorageKey, JSON.stringify(next));
      } catch {
        // L'état serveur reste la source de vérité; cet état local évite les relances immédiates sur cet appareil.
      }
      return next;
    });
  };

  const buildReminderDraft = (member, reasonCode) => {
    const name = String(getMemberName(member) || "").trim();
    const firstName = name.split(/\s+/)[0] || "cher membre";
    const association = String(associationName || "").trim() || "votre association";
    const reason = REMINDER_REASONS.find((item) => item.code === reasonCode);
    const reasonLabel = reason?.label || "Relance";
    return `Bonjour ${firstName},\n\nConcernant « ${reasonLabel} », le bureau de ${association} souhaite prendre des nouvelles avec vous et vous inviter à régulariser cette situation dans les meilleurs délais.\n\nMerci pour votre attention et votre collaboration.\n\nBien cordialement,\nLe bureau de ${association}`;
  };

  const openReminderSelector = (member) => {
    const memberId = String(member.id || "");
    if (!memberId) return;
    if (reminderStatus[memberId]?.status === "sent") {
      setReminderStatus((previous) => ({
        ...previous,
        [memberId]: { ...previous[memberId], status: "duplicate" },
      }));
      return;
    }
    setConfirmationMessage("");
    setReminderModal({
      member,
      reasonCode: "cotisation_retard",
      message: buildReminderDraft(member, "cotisation_retard"),
    });
  };

  const updateReminderReason = (reasonCode) => {
    setReminderModal((previous) => previous
      ? { ...previous, reasonCode, message: buildReminderDraft(previous.member, reasonCode) }
      : previous);
  };

  const sendReminder = async () => {
    if (!reminderModal) return;
    const member = reminderModal.member;
    const memberId = String(member.id || "");
    if (!memberId) return;
    setReminderStatus((previous) => ({
      ...previous,
      [memberId]: { sentAt: previous[memberId]?.sentAt || Date.now(), status: "sending" },
    }));
    try {
      const result = await onReminder(member, reminderModal.reasonCode, reminderModal.message);
      if (result?.duplicate) {
        setReminderStatus((previous) => ({
          ...previous,
          [memberId]: { sentAt: Date.now(), status: "duplicate" },
        }));
        setConfirmationMessage("Une relance identique existe déjà pour ce membre.");
        return;
      }
      rememberReminder(memberId, reminderModal.reasonCode);
      setReminderHistory((previous) => ({
        ...previous,
        [memberId]: {
          recipient_id: memberId,
          reason_code: reminderModal.reasonCode,
          sent_at: new Date().toISOString(),
        },
      }));
      setReminderStatus((previous) => ({
        ...previous,
        [memberId]: {
          sentAt: Date.now(),
          reasonCode: reminderModal.reasonCode,
          status: "sent",
        },
      }));
      setConfirmationMessage(`Relance envoyée à ${getMemberName(member)}.`);
      setReminderModal(null);
    } catch (error) {
      setReminderStatus((previous) => ({
        ...previous,
        [memberId]: { sentAt: previous[memberId]?.sentAt || 0, status: "error" },
      }));
      setConfirmationMessage("L'envoi de la relance a échoué.");
    }
  };

  const formatMoney = (value) => formaterMontantAssocie(value, currency);

  const formatDate = (value) => {
    if (!value) return "Date inconnue";
    const date = new Date(value);
    return Number.isNaN(date.getTime())
      ? "Date inconnue"
      : date.toLocaleString("fr-FR", {
          day: "2-digit",
          month: "2-digit",
          year: "numeric",
          hour: "2-digit",
          minute: "2-digit",
        });
  };

  return (
    <div>
      {confirmationMessage && (
        <div
          role="status"
          style={{
            marginBottom: 8,
            border: "1px solid #a7f3d0",
            borderRadius: 8,
            background: "#ecfdf5",
            color: "#047857",
            padding: "7px 9px",
            fontWeight: 800,
            fontSize: 12,
          }}
        >
          {confirmationMessage}
        </div>
      )}
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center", marginBottom: 10 }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, flexWrap: "wrap", marginBottom: 10 }}>
          <button
            type="button"
            onClick={() => { setAddFeedback(null); setShowAddForm((prev) => !prev); }}
            style={{
              border: "1px solid #1d4ed8",
              borderRadius: 10,
              background: showAddForm ? "#eff6ff" : "#1d4ed8",
              color: showAddForm ? "#1d4ed8" : "#ffffff",
              padding: "8px 14px",
              fontSize: 13,
              fontWeight: 700,
              cursor: "pointer",
            }}
          >
            {showAddForm ? "Fermer" : "+ Ajouter un membre"}
          </button>
        </div>
        {addFeedback && (
          <div style={{ marginBottom: 10, padding: "8px 12px", borderRadius: 8, fontSize: 13, background: addFeedback.ok ? "#ecfdf5" : "#fef2f2", color: addFeedback.ok ? "#065f46" : "#991b1b", border: `1px solid ${addFeedback.ok ? "#a7f3d0" : "#fecaca"}` }}>
            {addFeedback.message}
          </div>
        )}
        {showAddForm && (
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              const nomComplet = String(newMemberForm.nomComplet || "").trim();
              if (!nomComplet) {
                setAddFeedback({ ok: false, message: "Le nom complet est obligatoire." });
                return;
              }
              setAddSubmitting(true);
              setAddFeedback(null);
              const payload = {
                nom: nomComplet,
                nom_complet: nomComplet,
                matricule: String(newMemberForm.matricule || "").trim(),
                telephone: String(newMemberForm.telephone || "").trim(),
                email: String(newMemberForm.email || "").trim(),
                adresse: String(newMemberForm.adresse || "").trim(),
                conjoint: String(newMemberForm.conjoint || "").trim(),
                enfants: String(newMemberForm.enfants || "").trim(),
                pere: String(newMemberForm.pere || "").trim(),
                mere: String(newMemberForm.mere || "").trim(),
              };
              try {
                if (typeof onAddMember === "function") {
                  await onAddMember(payload);
                } else if (apiUrl) {
                  await axios.post(`${apiUrl}/api/members`, payload, associationId ? { params: { associationId } } : undefined);
                }
                setAddFeedback({ ok: true, message: `Membre "${nomComplet}" ajouté.` });
                setNewMemberForm({ nomComplet: "", matricule: "", telephone: "", email: "", adresse: "", conjoint: "", enfants: "", pere: "", mere: "" });
                setShowAddForm(false);
              } catch (err) {
                setAddFeedback({ ok: false, message: err?.response?.data?.message || err?.message || "Erreur lors de l'ajout du membre." });
              } finally {
                setAddSubmitting(false);
              }
            }}
            style={{ border: "1px solid #cbd5e1", borderRadius: 14, background: "#ffffff", padding: 18, marginBottom: 14, display: "grid", gap: 10 }}
          >
            <div style={{ fontSize: 16, fontWeight: 800, color: "#312e81" }}>Ajouter un membre</div>
            <input type="text" placeholder="Nom complet *" value={newMemberForm.nomComplet} onChange={(e) => setNewMemberForm((p) => ({ ...p, nomComplet: e.target.value }))} style={{ width: "100%", boxSizing: "border-box", padding: "10px 12px", borderRadius: 8, border: "1px solid #cbd5e1", fontSize: 14 }} />
            <input type="text" placeholder="Matricule" value={newMemberForm.matricule} onChange={(e) => setNewMemberForm((p) => ({ ...p, matricule: e.target.value }))} style={{ width: "100%", boxSizing: "border-box", padding: "10px 12px", borderRadius: 8, border: "1px solid #cbd5e1", fontSize: 14 }} />
            <input type="text" placeholder="Telephone" value={newMemberForm.telephone} onChange={(e) => setNewMemberForm((p) => ({ ...p, telephone: e.target.value }))} style={{ width: "100%", boxSizing: "border-box", padding: "10px 12px", borderRadius: 8, border: "1px solid #cbd5e1", fontSize: 14 }} />
            <input type="email" placeholder="Email" value={newMemberForm.email} onChange={(e) => setNewMemberForm((p) => ({ ...p, email: e.target.value }))} style={{ width: "100%", boxSizing: "border-box", padding: "10px 12px", borderRadius: 8, border: "1px solid #cbd5e1", fontSize: 14 }} />
            <input type="text" placeholder="Adresse" value={newMemberForm.adresse} onChange={(e) => setNewMemberForm((p) => ({ ...p, adresse: e.target.value }))} style={{ width: "100%", boxSizing: "border-box", padding: "10px 12px", borderRadius: 8, border: "1px solid #cbd5e1", fontSize: 14 }} />
            <div style={{ border: "1px solid #e2e8f0", borderRadius: 10, padding: 12, display: "grid", gap: 10, background: "#f8fafc" }}>
              <input type="text" placeholder="Nom du conjoint" value={newMemberForm.conjoint} onChange={(e) => setNewMemberForm((p) => ({ ...p, conjoint: e.target.value }))} style={{ width: "100%", boxSizing: "border-box", padding: "10px 12px", borderRadius: 8, border: "1px solid #cbd5e1", background: "#ffffff", fontSize: 14 }} />
              <input type="text" placeholder="Noms des enfants (virgules)" value={newMemberForm.enfants} onChange={(e) => setNewMemberForm((p) => ({ ...p, enfants: e.target.value }))} style={{ width: "100%", boxSizing: "border-box", padding: "10px 12px", borderRadius: 8, border: "1px solid #cbd5e1", background: "#ffffff", fontSize: 14 }} />
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))", gap: 10 }}>
                <input type="text" placeholder="Nom du pere" value={newMemberForm.pere} onChange={(e) => setNewMemberForm((p) => ({ ...p, pere: e.target.value }))} style={{ width: "100%", boxSizing: "border-box", padding: "10px 12px", borderRadius: 8, border: "1px solid #cbd5e1", background: "#ffffff", fontSize: 14 }} />
                <input type="text" placeholder="Nom de la mere" value={newMemberForm.mere} onChange={(e) => setNewMemberForm((p) => ({ ...p, mere: e.target.value }))} style={{ width: "100%", boxSizing: "border-box", padding: "10px 12px", borderRadius: 8, border: "1px solid #cbd5e1", background: "#ffffff", fontSize: 14 }} />
              </div>
            </div>
            <button type="submit" disabled={addSubmitting} style={{ width: "100%", border: "none", borderRadius: 10, background: "#1e293b", color: "#ffffff", padding: "12px 16px", fontSize: 14, fontWeight: 700, cursor: addSubmitting ? "wait" : "pointer" }}>
              {addSubmitting ? "Enregistrement..." : "Enregistrer"}
            </button>
          </form>
        )}
        <input
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          placeholder="Rechercher par nom..."
          aria-label="Rechercher un membre"
          style={{
            flex: "1 1 220px",
            minWidth: 180,
            border: "1px solid #cbd5e1",
            borderRadius: 8,
            padding: "8px 10px",
          }}
        />
        <div style={{ display: "flex", gap: 5, flexWrap: "wrap" }}>
          {[
            ["all", "Tous"],
            ["up_to_date", "À jour"],
            ["late", "En retard"],
          ].map(([value, label]) => (
            <button
              key={value}
              type="button"
              onClick={() => setFilter(value)}
              style={{
                border: `1px solid ${filter === value ? "#2563eb" : "#cbd5e1"}`,
                borderRadius: 999,
                background: filter === value ? "#2563eb" : "#fff",
                color: filter === value ? "#fff" : "#334155",
                padding: "7px 10px",
                fontSize: 11,
                fontWeight: 900,
                cursor: "pointer",
              }}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      <div aria-live="polite" style={{ display: "grid", gap: 7 }}>
        {visibleMembers.length === 0 ? (
          <div style={{ border: "1px dashed #cbd5e1", borderRadius: 10, padding: 14, textAlign: "center", color: "#64748b" }}>
            Aucun membre ne correspond à cette recherche.
          </div>
        ) : (
          visibleMembers.map((member) => {
            const memberId = String(member.id || "");
            const upToDate = Boolean(isMemberUpToDate(member));
            const status = reminderStatus[memberId]?.status;
            const reminderLabel =
              status === "sending"
                ? "Envoi..."
                : status === "sent"
                  ? "Relancé"
                  : status === "duplicate"
                    ? "Déjà relancé"
                    : status === "error"
                      ? "Réessayer"
                      : "Relancer";
            return (
              <div
                key={memberId || getMemberName(member)}
                style={{
                  display: "grid",
                  gridTemplateColumns: "minmax(170px, 1fr) auto",
                  alignItems: "center",
                  gap: 8,
                  border: "1px solid var(--muziki-border, #e2e8f0)",
                  borderRadius: 10,
                  padding: "9px 10px",
                  background: "var(--muziki-surface, #fff)",
                }}
              >
                <div style={{ display: "flex", alignItems: "center", gap: 9, minWidth: 0 }}>
                  <span
                    title={upToDate ? "À jour de cotisation" : "Non à jour de cotisation"}
                    aria-label={upToDate ? "À jour" : "En retard"}
                    style={{
                      width: 12,
                      height: 12,
                      flex: "0 0 12px",
                      borderRadius: "50%",
                      background: upToDate ? "#2563eb" : "#dc2626",
                      boxShadow: `0 0 0 3px ${upToDate ? "#dbeafe" : "#fee2e2"}`,
                    }}
                  />
                  <div style={{ minWidth: 0 }}>
                    <strong style={{ display: "block", color: "#0f172a", overflow: "hidden", textOverflow: "ellipsis" }}>
                      {getMemberName(member)}
                    </strong>
                    <span style={{ color: upToDate ? "#1d4ed8" : "#b91c1c", fontSize: 11, fontWeight: 800 }}>
                      {upToDate ? "À jour" : "En retard"} · {formatMoney(getMemberTotal(member))}
                    </span>
                  </div>
                </div>
                <div style={{ display: "flex", gap: 5, justifyContent: "flex-end", flexWrap: "wrap" }}>
                  <button type="button" onClick={() => onContact(member)} style={memberActionStyle("#0f766e", "#ecfdf5", "#a7f3d0")}>
                    Contact
                  </button>
                  <button
                    type="button"
                    onClick={() => openReminderSelector(member)}
                    disabled={status === "sending"}
                    style={memberActionStyle(
                      status === "sent" || status === "duplicate" ? "#64748b" : "#b45309",
                      status === "sent" || status === "duplicate" ? "#f1f5f9" : "#fffbeb",
                      status === "sent" || status === "duplicate" ? "#cbd5e1" : "#fde68a",
                    )}
                  >
                    {reminderLabel}
                  </button>
                  <button type="button" onClick={() => setProfileMember(member)} style={memberActionStyle("#1d4ed8", "#eff6ff", "#bfdbfe")}>
                    Fiche
                  </button>
<button
  type="button"
  onClick={() => {
    if (typeof onEditMember === "function") onEditMember(member);
    else if (typeof onModifierMembre === "function") onModifierMembre(member);
    else if (typeof ouvrirFicheMembre === "function") ouvrirFicheMembre(member);
    else if (typeof onSelectMember === "function") onSelectMember(member);
  }}
  style={{
    padding: "6px 12px",
    borderRadius: 10,
    border: "1px solid #bfdbfe",
    background: "#eff6ff",
    color: "#1d4ed8",
    fontWeight: 600,
    fontSize: 13,
    cursor: "pointer",
    flexShrink: 0
  }}
>
  Modifier
</button>
<button
  type="button"
  onClick={() => {
    const motifs = [
      "Démission",
      "Radiation",
      "Décès",
      "Suspension",
      "Départ / déménagement",
      "Doublon de fiche",
      "Non-renouvellement / inactivité",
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
    subtitle.textContent = "Faites défiler et sélectionnez un motif :";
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
        const libre = window.prompt("Précisez le motif du retrait (obligatoire) :");
        if (!libre || !libre.trim()) return;
        motifFinal = libre.trim();
      }
      overlay.remove();
      if (typeof onRemoveMember === "function") onRemoveMember(member, motifFinal);
      else if (typeof onRetirerMembre === "function") onRetirerMembre(member, motifFinal);
    });

    actions.appendChild(cancelBtn);
    actions.appendChild(confirmBtn);
    box.appendChild(title);
    box.appendChild(subtitle);
    box.appendChild(list);
    box.appendChild(actions);
    overlay.appendChild(box);
    document.body.appendChild(overlay);
  }}
  style={{
    padding: "6px 12px",
    borderRadius: 10,
    border: "1px solid #fecaca",
    background: "#fef2f2",
    color: "#dc2626",
    fontWeight: 600,
    fontSize: 13,
    cursor: "pointer",
    flexShrink: 0
  }}
>
  Retirer (motif)
</button>
                </div>
              </div>
            );
          })
        )}
      </div>

      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8, marginTop: 10 }}>
        <button
          type="button"
          onClick={() => setPage((current) => Math.max(1, current - 1))}
          disabled={safePage <= 1}
          style={paginationStyle(safePage <= 1)}
        >
          Précédent
        </button>
        <span style={{ color: "#475569", fontSize: 12, fontWeight: 800 }}>
          Page {safePage} / {pageCount} · {filteredMembers.length} membre{filteredMembers.length > 1 ? "s" : ""}
        </span>
        <button
          type="button"
          onClick={() => setPage((current) => Math.min(pageCount, current + 1))}
          disabled={safePage >= pageCount}
          style={paginationStyle(safePage >= pageCount)}
        >
          Suivant
        </button>
      </div>

      {reminderModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Relancer ${getMemberName(reminderModal.member)}`}
          onClick={() => setReminderModal(null)}
          style={{
            position: "fixed",
            inset: 0,
            zIndex: 82,
            background: "rgba(15,23,42,.62)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            padding: 16,
          }}
        >
          <div
            onClick={(event) => event.stopPropagation()}
            style={{
              width: "100%",
              maxWidth: 560,
              borderRadius: 14,
              background: "var(--muziki-surface, #fff)",
              padding: 18,
              boxSizing: "border-box",
            }}
          >
            <h3 style={{ margin: "0 0 4px", color: "#0f172a" }}>
              Relancer {getMemberName(reminderModal.member)}
            </h3>
            <p style={{ margin: "0 0 12px", color: "#64748b", fontSize: 12 }}>
              Choisissez un motif puis personnalisez le message avant l'envoi interne.
            </p>

            <label style={{ display: "block", color: "#334155", fontSize: 12, fontWeight: 800, marginBottom: 5 }}>
              Motif de relance
            </label>
            <select
              value={reminderModal.reasonCode}
              onChange={(event) => updateReminderReason(event.target.value)}
              style={{
                width: "100%",
                boxSizing: "border-box",
                border: "1px solid #cbd5e1",
                borderRadius: 8,
                padding: "9px 10px",
                marginBottom: 10,
                background: "var(--muziki-surface, #fff)",
              }}
            >
              {REMINDER_REASONS.map((reason) => (
                <option key={reason.code} value={reason.code}>{reason.label}</option>
              ))}
            </select>

            <label style={{ display: "block", color: "#334155", fontSize: 12, fontWeight: 800, marginBottom: 5 }}>
              Message interne
            </label>
            <textarea
              value={reminderModal.message}
              onChange={(event) => setReminderModal((previous) =>
                previous ? { ...previous, message: event.target.value } : previous
              )}
              maxLength={5000}
              rows={8}
              style={{
                width: "100%",
                boxSizing: "border-box",
                resize: "vertical",
                border: "1px solid #cbd5e1",
                borderRadius: 8,
                padding: "9px 10px",
                fontFamily: "inherit",
                lineHeight: 1.45,
              }}
            />

            <div style={{ display: "flex", justifyContent: "flex-end", gap: 8, marginTop: 12 }}>
              <button
                type="button"
                onClick={() => setReminderModal(null)}
                style={memberActionStyle("#334155", "#f1f5f9", "#cbd5e1")}
              >
                Annuler
              </button>
              <button
                type="button"
                onClick={sendReminder}
                disabled={!reminderModal.message.trim() || reminderStatus[String(reminderModal.member.id || "")]?.status === "sending"}
                style={memberActionStyle(
                  reminderModal.message.trim() ? "#fff" : "#94a3b8",
                  reminderModal.message.trim() ? "#b45309" : "#f1f5f9",
                  reminderModal.message.trim() ? "#b45309" : "#cbd5e1",
                )}
              >
                Envoyer la relance
              </button>
            </div>
          </div>
        </div>
      )}

      {profileMember && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Fiche de ${getMemberName(profileMember)}`}
          onClick={() => setProfileMember(null)}
          style={{
            position: "fixed",
            inset: 0,
            zIndex: 80,
            background: "rgba(15,23,42,.62)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            padding: 16,
          }}
        >
          <div
            onClick={(event) => event.stopPropagation()}
            style={{
              width: "100%",
              maxWidth: 520,
              maxHeight: "88vh",
              overflowY: "auto",
              borderRadius: 14,
              background: "var(--muziki-surface, #fff)",
              padding: 18,
              boxSizing: "border-box",
            }}
          >
            <div style={{ display: "flex", justifyContent: "space-between", gap: 10, alignItems: "flex-start" }}>
              <div>
                <h3 style={{ margin: 0, color: "#0f172a" }}>{getMemberName(profileMember)}</h3>
                <p style={{ margin: "4px 0 0", color: "#64748b", fontSize: 12 }}>
                  Rôle : {getMemberRole(profileMember)}
                </p>
              </div>
              <button type="button" onClick={() => setProfileMember(null)} aria-label="Fermer la fiche" style={{ border: 0, background: "#f1f5f9", borderRadius: 8, padding: "7px 9px", cursor: "pointer", fontWeight: 900 }}>
                Fermer
              </button>
            </div>

            <div style={{ display: "grid", gridTemplateColumns: "repeat(2, minmax(0, 1fr))", gap: 8, marginTop: 12 }}>
              <ProfileField label="Téléphone" value={profileMember.telephone || profileMember.phone || "Non renseigné"} />
              <ProfileField label="E-mail" value={profileMember.email || "Non renseigné"} />
              <ProfileField label="Adresse" value={profileMember.adresse || profileMember.address || "Non renseignée"} />
              <ProfileField label="Statut" value={Boolean(isMemberUpToDate(profileMember)) ? "À jour" : "En retard"} color={Boolean(isMemberUpToDate(profileMember)) ? "#1d4ed8" : "#b91c1c"} />
            </div>
            <div style={{ marginTop: 10, border: "1px solid #e2e8f0", borderRadius: 9, padding: 9, background: "#f8fafc" }}>
  <div style={{ color: "#64748b", fontSize: 10, fontWeight: 800, textTransform: "uppercase" }}>
    Identifiant de connexion
  </div>
  <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8, marginTop: 4 }}>
    <strong style={{ color: "#0f172a", fontSize: 12, wordBreak: "break-word" }}>
      {memberLoginEmail || "Aucun e-mail renseigné"}
    </strong>
    {memberLoginEmail && (
      <button
        type="button"
        onClick={() => {
          navigator.clipboard?.writeText(memberLoginEmail);
          setConfirmationMessage(`Identifiant copié : ${memberLoginEmail}`);
        }}
        style={memberActionStyle("#1d4ed8", "#eff6ff", "#bfdbfe")}
      >
        Copier
      </button>
    )}
  </div>
</div>

            {reminderHistory[String(profileMember.id || "")] && (
              <div style={{ marginTop: 10, border: "1px solid #fde68a", borderRadius: 9, background: "#fffbeb", padding: 9 }}>
                <strong style={{ color: "#92400e", fontSize: 12 }}>Dernière relance</strong>
                <div style={{ marginTop: 4, color: "#78350f", fontSize: 12 }}>
                  {REMINDER_REASONS.find((reason) =>
                    reason.code === reminderHistory[String(profileMember.id || "")]?.reason_code
                  )?.label || "Relance"} · {formatDate(reminderHistory[String(profileMember.id || "")]?.sent_at)}
                </div>
              </div>
            )}

            <div style={{ marginTop: 12, border: "1px solid var(--muziki-border, #e2e8f0)", borderRadius: 10, padding: 10 }}>
              <strong style={{ color: "#334155" }}>Historique de cotisation</strong>
              <p style={{ margin: "5px 0 8px", color: "#64748b", fontSize: 12 }}>
                Total enregistré : {formatMoney(getMemberTotal(profileMember))}
              </p>
              <div style={{ display: "grid", gap: 6 }}>
                {getMemberHistory(profileMember).length ? (
                  getMemberHistory(profileMember).slice(0, 10).map((entry, index) => (
                    <div key={entry.id || index} style={{ display: "flex", justifyContent: "space-between", gap: 8, borderBottom: "1px solid #f1f5f9", paddingBottom: 5, fontSize: 12 }}>
                      <span>{formatDate(entry.date || entry.encaissementAt || entry.created_at || entry.paid_at)}</span>
                      <strong>{formatMoney(entry.montant ?? entry.amount)}</strong>
                    </div>
                  ))
                ) : (
                  <span style={{ color: "#64748b", fontSize: 12 }}>Aucune cotisation enregistrée.</span>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function ProfileField({ label, value, color = "#334155" }) {
  return (
    <div style={{ border: "1px solid var(--muziki-border, #e2e8f0)", borderRadius: 9, padding: 9 }}>
      <div style={{ color: "#64748b", fontSize: 10, fontWeight: 800, textTransform: "uppercase" }}>{label}</div>
      <div style={{ marginTop: 3, color, fontSize: 12, fontWeight: 800, wordBreak: "break-word" }}>{value}</div>
    </div>
  );
}

function memberActionStyle(color, background, border) {
  return {
    border: `1px solid ${border}`,
    borderRadius: 8,
    background,
    color,
    padding: "7px 9px",
    fontSize: 11,
    fontWeight: 900,
    cursor: "pointer",
  };
}

function paginationStyle(disabled) {
  return {
    border: "1px solid #cbd5e1",
    borderRadius: 8,
    background: disabled ? "#f1f5f9" : "#fff",
    color: disabled ? "#94a3b8" : "#334155",
    padding: "8px 10px",
    fontSize: 12,
    fontWeight: 800,
    cursor: disabled ? "not-allowed" : "pointer",
  };
}
