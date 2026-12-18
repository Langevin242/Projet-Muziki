import React, { useEffect, useMemo, useState } from "react";

const ROLE_OPTIONS = [
  { value: "tresorier", label: "Trésorier" },
  { value: "secretaire", label: "Secrétaire" },
];

function normalizeRole(role) {
  const value = String(role || "")
    .trim()
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
  if (value === "tresorier") return "tresorier";
  if (value === "secretaire") return "secretaire";
  return "";
}

export default function MemberPasswordCard({
  members = [],
  selectedMemberId = "",
  onSelectMemberId,
  defaultRole = "",
  cardStyle = {},
  inputStyle = {},
}) {
  const [role, setRole] = useState("tresorier");
  const [loading, setLoading] = useState(false);
  const [feedback, setFeedback] = useState(null);

  const selectedMember = useMemo(() => {
    if (!selectedMemberId) return null;
    return (
      members.find((m) => String(m.id || m.nom) === String(selectedMemberId)) ||
      null
    );
  }, [members, selectedMemberId]);

  const loginEmail = String(selectedMember?.email || "").trim().toLowerCase();

  useEffect(() => {
    setFeedback(null);
    const normalized = normalizeRole(defaultRole);
    setRole(normalized || "tresorier");
  }, [selectedMemberId, defaultRole]);

  const handleSendInvite = async () => {
    if (!selectedMember || !loginEmail || loading) return;
    const roleLabel =
      ROLE_OPTIONS.find((opt) => opt.value === role)?.label || role;
    const confirmed = window.confirm(
      `Envoyer un lien d'activation à ${loginEmail} pour le rôle ${roleLabel} ?\nLe lien sera valable 60 minutes.`
    );
    if (!confirmed) return;

    setLoading(true);
    setFeedback(null);
    try {
      const response = await fetch("/api/auth/invite-bureau", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          memberId: selectedMember.id || selectedMember.nom,
          email: loginEmail,
          nom: selectedMember.nom || "",
          role,
        }),
      });

      const data = await response.json().catch(() => ({}));

      if (!response.ok) {
        throw new Error(
          data.error || data.message || `Erreur serveur (HTTP ${response.status}).`
        );
      }

      // Ne jamais afficher un succès vert si le backend signale un échec ou une absence de confirmation d'envoi
      if (data.sent === false || data.delivered === false || data.ok === false) {
        throw new Error(
          data.error ||
            data.message ||
            "Invitation enregistrée mais l'envoi d'e-mail n'a pas été confirmé par le serveur."
        );
      }

      const statusNote = data.deliveryStatus ? ` (${data.deliveryStatus})` : "";
      setFeedback({
        ok: true,
        message:
          data.message ||
          `Lien d'activation envoyé à ${loginEmail}${statusNote} (valable 60 minutes).`,
      });
    } catch (err) {
      setFeedback({
        ok: false,
        message: err.message || "Erreur réseau lors de l'envoi de l'invitation.",
      });
    } finally {
      setLoading(false);
    }
  };

  return (
    <div style={{ ...cardStyle, borderTop: "6px solid #ec4899" }}>
      <h3 style={{ margin: "0 0 10px 0", color: "#be185d" }}>
        Accès des membres du bureau
      </h3>

      <select
        value={selectedMemberId}
        onChange={(e) => onSelectMemberId && onSelectMemberId(e.target.value)}
        style={inputStyle}
      >
        <option value="">Choisir un membre</option>
        {members.map((m) => (
          <option key={m.id || m.nom} value={String(m.id || m.nom)}>
            {m.nom}
          </option>
        ))}
      </select>

      {selectedMember && !loginEmail && (
        <div
          style={{
            marginTop: 10,
            padding: "10px 12px",
            borderRadius: 8,
            background: "#fef2f2",
            border: "1px solid #fecaca",
            color: "#991b1b",
            fontSize: 13,
            fontWeight: 600,
          }}
        >
          Ce membre n'a pas d'adresse e-mail renseignée. Ajoutez son e-mail dans
          sa fiche pour pouvoir lui envoyer un lien d'activation.
        </div>
      )}

      {selectedMember && loginEmail && (
        <div style={{ marginTop: 12, display: "grid", gap: 10 }}>
          <div>
            <div style={{ fontSize: 12, fontWeight: 700, color: "#475569", marginBottom: 4 }}>
              Adresse e-mail du membre
            </div>
            <input
              type="text"
              readOnly
              value={loginEmail}
              style={{ ...inputStyle, marginBottom: 0, background: "#f8fafc" }}
            />
          </div>

          <div>
            <div style={{ fontSize: 12, fontWeight: 700, color: "#475569", marginBottom: 4 }}>
              Rôle à attribuer
            </div>
            <select
              value={role}
              onChange={(e) => setRole(e.target.value)}
              disabled={loading}
              style={{ ...inputStyle, marginBottom: 0 }}
            >
              {ROLE_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>

          <button
            type="button"
            onClick={handleSendInvite}
            disabled={loading}
            style={{
              padding: "10px 14px",
              borderRadius: 8,
              border: "none",
              background: loading ? "#f472b6" : "#be185d",
              color: "#fff",
              fontWeight: 700,
              cursor: loading ? "wait" : "pointer",
            }}
          >
            {loading ? "Envoi en cours..." : "Envoyer un lien d'activation"}
          </button>

          {feedback && (
            <div
              style={{
                padding: "9px 12px",
                borderRadius: 8,
                fontSize: 13,
                fontWeight: 600,
                background: feedback.ok ? "#ecfdf5" : "#fef2f2",
                border: `1px solid ${feedback.ok ? "#a7f3d0" : "#fecaca"}`,
                color: feedback.ok ? "#065f46" : "#991b1b",
              }}
            >
              {feedback.message}
            </div>
          )}
        </div>
      )}
    </div>
  );
}