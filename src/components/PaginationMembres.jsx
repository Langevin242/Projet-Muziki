import React from "react";

export const TAILLE_PAGE_MEMBRES = 15;

export default function PaginationMembres({ page, nbPages, onChange }) {
  if (nbPages <= 1) return null;
  const bouton = (actif, desactive) => ({
    padding: "6px 10px",
    borderRadius: "8px",
    border: "1px solid #cbd5e1",
    backgroundColor: actif ? "#0f766e" : "#ffffff",
    color: actif ? "#ffffff" : "#0f172a",
    fontSize: "12px",
    fontWeight: "700",
    cursor: desactive ? "default" : "pointer",
    opacity: desactive ? 0.5 : 1,
  });
  return (
    <div style={{ display: "flex", flexWrap: "wrap", gap: "6px", justifyContent: "center", margin: "10px 0" }}>
      <button type="button" disabled={page <= 1} onClick={() => onChange(page - 1)} style={bouton(false, page <= 1)}>
        Précédent
      </button>
      {Array.from({ length: nbPages }, (_, i) => i + 1).map((n) => (
        <button key={n} type="button" onClick={() => onChange(n)} style={bouton(n === page, false)}>
          {n}
        </button>
      ))}
      <button
        type="button"
        disabled={page >= nbPages}
        onClick={() => onChange(page + 1)}
        style={bouton(false, page >= nbPages)}
      >
        Suivant
      </button>
    </div>
  );
}
