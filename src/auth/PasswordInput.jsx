import { useState } from "react";

export function PasswordInput({ style, ...props }) {
  const [visible, setVisible] = useState(false);
  const toggleLabel = visible ? "Masquer le mot de passe" : "Afficher le mot de passe";

  return (
    <div style={{ display: "flex", alignItems: "stretch", gap: 6, width: "100%" }}>
      <input {...props} style={{ ...style, flex: 1, minWidth: 0, marginBottom: 0 }} type={visible ? "text" : "password"} />
      <button
        type="button"
        aria-pressed={visible}
        aria-label={toggleLabel}
        onClick={() => setVisible((current) => !current)}
        style={{
          alignSelf: "stretch",
          border: "1px solid #cbd5e1",
          borderRadius: 8,
          background: "transparent",
          color: "inherit",
          padding: "8px 10px",
          fontSize: 12,
          fontWeight: 700,
          cursor: "pointer",
          whiteSpace: "nowrap",
        }}
      >
        {visible ? "Masquer" : "Afficher"}
      </button>
    </div>
  );
}

// Pour les modales construites en DOM : ajoute la case sous chaque champ mot de passe de `root`.
export function attachPasswordToggles(root) {
  root.querySelectorAll("input[type='password']").forEach((input) => {
    const row = document.createElement("label");
    row.style.cssText = "display:block;font-size:12px;font-weight:400;margin-top:4px;";
    const box = document.createElement("input");
    box.type = "checkbox";
    box.addEventListener("change", () => { input.type = box.checked ? "text" : "password"; });
    row.append(box, " Afficher le mot de passe");
    (input.closest("label") || input).insertAdjacentElement("afterend", row);
  });
}
