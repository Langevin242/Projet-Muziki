import { useState } from "react";

export function PasswordInput({ style, ...props }) {
  const [visible, setVisible] = useState(false);
  return (
    <>
      <input {...props} style={style} type={visible ? "text" : "password"} />
      <span style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 12, fontWeight: 400, lineHeight: 1.4, marginTop: 10 }}>
        <input type="checkbox" checked={visible} onChange={(e) => setVisible(e.target.checked)} /> Afficher le mot de passe
      </span>
    </>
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
