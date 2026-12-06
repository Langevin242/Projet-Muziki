import React, { useState } from "react";
import MentionsConfidentialiteModal from "./MentionsConfidentialiteModal";

export default function AcceptationLegaleCheckbox({
  checked,
  onChange,
  error = "",
  required = true,
  id = "acceptation-legale-muziki",
}) {
  const [modalOuverte, setModalOuverte] = useState(false);

  const ouvrirDocument = (e) => {
    e.preventDefault();
    setModalOuverte(true);
  };

  return (
    <div style={{ marginTop: "12px", marginBottom: "14px" }}>
      <label
        htmlFor={id}
        style={{
          display: "flex",
          alignItems: "flex-start",
          gap: "10px",
          cursor: "pointer",
          fontSize: "13px",
          lineHeight: 1.45,
          color: "#1e293b",
        }}
      >
        <input
          id={id}
          type="checkbox"
          checked={Boolean(checked)}
          required={required}
          onChange={(e) => onChange(e.target.checked)}
          style={{
            marginTop: "3px",
            width: "16px",
            height: "16px",
            accentColor: "#0f766e",
            cursor: "pointer",
            flexShrink: 0,
          }}
        />
        <span>
          J&apos;ai lu et j&apos;accepte les{" "}
          <button
            type="button"
            onClick={ouvrirDocument}
            style={{
              background: "none",
              border: "none",
              padding: 0,
              color: "#0f766e",
              fontWeight: 600,
              textDecoration: "underline",
              cursor: "pointer",
              fontSize: "inherit",
            }}
          >
            Mentions légales, CGU et Politique de confidentialité
          </button>{" "}
          de Muziki.
        </span>
      </label>

      {error ? (
        <p
          role="alert"
          style={{
            margin: "6px 0 0 26px",
            color: "#b91c1c",
            fontSize: "12px",
            fontWeight: 500,
          }}
        >
          {error}
        </p>
      ) : null}

      <MentionsConfidentialiteModal
        isOpen={modalOuverte}
        onClose={() => setModalOuverte(false)}
      />
    </div>
  );
}