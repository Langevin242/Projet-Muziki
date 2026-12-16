import React, { useState } from "react";

export default function MemberPasswordCard({
  member,
  apiBaseUrl = "",
  onResetSuccess,
  onToast,
}) {
  const [passwordDraft, setPasswordDraft] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const memberId = member?.id || "";
  const memberLabel =
    member?.full_name ||
    member?.nom ||
    [member?.prenom, member?.nom].filter(Boolean).join(" ") ||
    "Membre";

  const notify = (msg) => {
    if (typeof onToast === "function") onToast(msg);
  };

  const handleApplyReset = async () => {
    const trimmed = passwordDraft.trim();
    if (!memberId) {
      notify("Sélectionnez un membre valide avant de réinitialiser.");
      return;
    }
    if (trimmed.length < 6) {
      notify("Minimum 6 caractères");
      return;
    }

    setSubmitting(true);
    try {
      const base = String(apiBaseUrl || "").replace(/\/+$/, "");
      const url = `${base}/api/members/${encodeURIComponent(memberId)}/reset-password`;
      const res = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ newPassword: trimmed, password: trimmed }),
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data?.error || data?.message || `HTTP ${res.status}`);
      }

      setPasswordDraft("");
      notify("Mot de passe provisoire enregistré (changement requis à la connexion)");
      if (typeof onResetSuccess === "function") {
        onResetSuccess({ memberId, password: trimmed, data });
      }
    } catch (err) {
      notify(`Erreur réinitialisation : ${err.message}`);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div style={{ border: "1px solid #f9a8d4", borderRadius: "8px", padding: "12px", marginTop: "12px" }}>
      <h3 style={{ margin: "0 0 8px 0", color: "#be185d" }}>Mot de passe des membres</h3>
      <p style={{ margin: "0 0 8px 0", fontSize: "0.9rem" }}>
        Cible : <strong>{memberLabel}</strong>
      </p>
      <input
        type="text"
        value={passwordDraft}
        onChange={(e) => setPasswordDraft(e.target.value)}
        placeholder="Définir ou remettre un mot de passe provisoire"
        disabled={submitting}
        style={{ width: "100%", padding: "8px", marginBottom: "8px", boxSizing: "border-box" }}
      />
      <button
        type="button"
        onClick={handleApplyReset}
        disabled={submitting || !memberId}
        style={{
          backgroundColor: "#be185d",
          color: "#fff",
          border: "none",
          borderRadius: "6px",
          padding: "8px 14px",
          cursor: submitting ? "wait" : "pointer",
        }}
      >
        {submitting ? "Application..." : "Appliquer"}
      </button>
    </div>
  );
}
