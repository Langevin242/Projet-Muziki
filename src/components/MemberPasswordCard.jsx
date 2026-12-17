import React, { useEffect, useMemo, useState } from "react";
import { generateMemberPassword } from "../utils/generateMemberPassword";

export default function MemberPasswordCard({
  members = [],
  selectedMemberId = "",
  onSelectMemberId,
  cardStyle = {},
  inputStyle = {},
}) {
  const [password, setPassword] = useState("");
  const [copied, setCopied] = useState("");

  const selectedMember = useMemo(() => {
    if (!selectedMemberId) return null;
    return (
      members.find((m) => String(m.id || m.nom) === String(selectedMemberId)) ||
      null
    );
  }, [members, selectedMemberId]);

  const loginEmail = String(selectedMember?.email || "").trim().toLowerCase();

  useEffect(() => {
    setCopied("");
    if (selectedMember && loginEmail) {
      setPassword(generateMemberPassword(12));
    } else {
      setPassword("");
    }
  }, [selectedMemberId, selectedMember, loginEmail]);

  const copyText = async (text, label) => {
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
      setCopied(label);
      setTimeout(() => setCopied(""), 2500);
    } catch {
      window.prompt("Copiez manuellement :", text);
    }
  };

  return (
    <div style={{ ...cardStyle, borderTop: "6px solid #ec4899" }}>
      <h3 style={{ margin: "0 0 10px 0", color: "#be185d" }}>
        Mot de passe des membres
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
          sa fiche pour générer ses identifiants de connexion.
        </div>
      )}

      {selectedMember && loginEmail && (
        <div style={{ marginTop: 12, display: "grid", gap: 10 }}>
          <div>
            <div style={{ fontSize: 12, fontWeight: 700, color: "#475569", marginBottom: 4 }}>
              Identifiant (adresse e-mail)
            </div>
            <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
              <input
                type="text"
                readOnly
                value={loginEmail}
                style={{ ...inputStyle, marginBottom: 0, flex: 1, background: "#f8fafc" }}
              />
              <button
                type="button"
                onClick={() => copyText(loginEmail, "email")}
                style={{
                  padding: "9px 12px",
                  borderRadius: 8,
                  border: "1px solid #cbd5e1",
                  background: "#fff",
                  color: "#334155",
                  fontWeight: 600,
                  cursor: "pointer",
                  whiteSpace: "nowrap",
                }}
              >
                {copied === "email" ? "Copié" : "Copier"}
              </button>
            </div>
          </div>

          <div>
            <div style={{ fontSize: 12, fontWeight: 700, color: "#475569", marginBottom: 4 }}>
              Mot de passe généré automatiquement
            </div>
            <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
              <input
                type="text"
                readOnly
                value={password}
                style={{
                  ...inputStyle,
                  marginBottom: 0,
                  flex: 1,
                  minWidth: 160,
                  background: "#fdf2f8",
                  borderColor: "#fbcfe8",
                  fontFamily: "monospace",
                  fontWeight: 700,
                  color: "#9d174d",
                }}
              />
              <button
                type="button"
                onClick={() => {
                  setCopied("");
                  setPassword(generateMemberPassword(12));
                }}
                style={{
                  padding: "9px 12px",
                  borderRadius: 8,
                  border: "1px solid #f472b6",
                  background: "#fff",
                  color: "#be185d",
                  fontWeight: 700,
                  cursor: "pointer",
                  whiteSpace: "nowrap",
                }}
              >
                Régénérer
              </button>
            </div>
          </div>

          <button
            type="button"
            onClick={() =>
              copyText(
                `Identifiant : ${loginEmail}\nMot de passe : ${password}`,
                "all"
              )
            }
            style={{
              padding: "10px 14px",
              borderRadius: 8,
              border: "none",
              background: "#be185d",
              color: "#fff",
              fontWeight: 700,
              cursor: "pointer",
            }}
          >
            {copied === "all"
              ? "Identifiant et mot de passe copiés !"
              : "Copier identifiant + mot de passe"}
          </button>
        </div>
      )}
    </div>
  );
}
