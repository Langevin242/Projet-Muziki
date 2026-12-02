import React from "react";

const ORDRE_DEFAUT = ["cotisations", "virement", "stats", "suivi"];

export default function TresorerieModule({
  estAdmin = false,
  membresFiltres = [],
  getMoisMembre = () => [],
  getTotalCotiseMembre = () => 0,
  getNomMembreSafe = (m, idx) => m?.nom || m?.name || `Membre ${idx + 1}`,
  membreSelectionne = null,
  overridesMembres = null,
  deviseDefaut = "EUR",
  children = null,
}) {
  const [ongletActif, setOngletActif] = React.useState("cotisations");
  const [dragAdminActif, setDragAdminActif] = React.useState(false);
  const [dragSourceKey, setDragSourceKey] = React.useState(null);
  const [dragOverKey, setDragOverKey] = React.useState(null);
  const [ordreBlocs, setOrdreBlocs] = React.useState(ORDRE_DEFAUT);

  const handleDragStart = (e, key) => {
    if (!estAdmin || !dragAdminActif) return;
    setDragSourceKey(key);
    if (e?.dataTransfer) {
      e.dataTransfer.effectAllowed = "move";
      e.dataTransfer.setData("text/plain", key);
    }
  };

  const handleDragOver = (e, key) => {
    if (!estAdmin || !dragAdminActif) return;
    e.preventDefault();
    if (e?.dataTransfer) {
      e.dataTransfer.dropEffect = "move";
    }
    if (dragOverKey !== key) {
      setDragOverKey(key);
    }
  };

  const handleDrop = (e, targetKey) => {
    if (!estAdmin || !dragAdminActif) return;
    e.preventDefault();
    const sourceKey =
      dragSourceKey || (e?.dataTransfer ? e.dataTransfer.getData("text/plain") : null);
    if (!sourceKey || sourceKey === targetKey) {
      setDragSourceKey(null);
      setDragOverKey(null);
      return;
    }
    setOrdreBlocs((prev) => {
      const base = prev.length === 4 ? [...prev] : [...ORDRE_DEFAUT];
      const next = base.filter((k) => k !== sourceKey);
      const pos = next.indexOf(targetKey);
      next.splice(pos === -1 ? next.length : pos, 0, sourceKey);
      return next;
    });
    setDragSourceKey(null);
    setDragOverKey(null);
  };

  const handleDragEnd = () => {
    setDragSourceKey(null);
    setDragOverKey(null);
  };

  const cardStyleLocal = {
    backgroundColor: "#ffffff",
    borderRadius: "12px",
    padding: "14px",
    border: "1px solid #e2e8f0",
    boxShadow: "0 2px 8px rgba(15, 23, 42, 0.05)",
  };

  const tabs = [
    { id: "cotisations", label: "1. Tableau cotisations (Principal)", grad: "linear-gradient(135deg, #059669, #0d9488)" },
    { id: "virement", label: "2. Virement rapide", grad: "linear-gradient(135deg, #2563eb, #4f46e5)" },
    { id: "stats", label: "3. Synthèse & stats", grad: "linear-gradient(135deg, #ea580c, #db2777)" },
    { id: "suivi", label: "4. Suivi membres", grad: "linear-gradient(135deg, #7c3aed, #2563eb)" },
  ];

  const totalGeneral = membresFiltres.reduce(
    (acc, m, idx) => acc + Number(getTotalCotiseMembre(m, idx) || 0),
    0
  );

  const renderBlocContenu = (blocId) => {
    if (blocId === "cotisations") {
      return (
        <>
          <p style={{ margin: "0 0 8px 0", fontWeight: "800", fontSize: "14px", color: "#1e293b" }}>
            Tableau dynamique des cotisations
          </p>
          <div style={{ overflowX: "auto" }}>
            <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "12px" }}>
              <thead>
                <tr style={{ backgroundColor: "#f1f5f9", color: "#334155", textAlign: "left" }}>
                  <th style={{ padding: "7px 8px", borderBottom: "1px solid #cbd5e1" }}>Membre</th>
                  <th style={{ padding: "7px 8px", borderBottom: "1px solid #cbd5e1" }}>Mois cotises</th>
                  <th style={{ padding: "7px 8px", borderBottom: "1px solid #cbd5e1", textAlign: "right" }}>
                    Total
                  </th>
                </tr>
              </thead>
              <tbody>
                {membresFiltres.map((m, idx) => {
                  const moisMembre = getMoisMembre(m, idx);
                  const totalMembre = getTotalCotiseMembre(m, idx);
                  const estAJour = membreSelectionne?.statut === "paye" || moisMembre.length > 0;
                  return (
                    <tr
                      key={m?.id ?? idx}
                      style={{
                        backgroundColor: estAJour ? "#f0fdf4" : "#fff7ed",
                        borderBottom: "1px solid #e2e8f0",
                      }}
                    >
                      <td style={{ padding: "7px 8px", fontWeight: "700", color: "#1e293b" }}>
                        {getNomMembreSafe(m, idx, overridesMembres)}
                      </td>
                      <td style={{ padding: "7px 8px", color: "#334155" }}>
                        {moisMembre.length > 0
                          ? `${moisMembre.length} (${moisMembre.join(", ")})`
                          : "0 mois"}
                      </td>
                      <td
                        style={{
                          padding: "7px 8px",
                          textAlign: "right",
                          fontWeight: "800",
                          color: estAJour ? "#047857" : "#c2410c",
                        }}
                      >
                        {Number(totalMembre || 0).toLocaleString()} {deviseDefaut}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </>
      );
    }

    if (blocId === "virement") {
      return (
        <div>
          <p style={{ margin: "0 0 6px 0", fontWeight: "800", fontSize: "14px", color: "#1e293b" }}>
            Virement rapide & encaissement
          </p>
          {children || (
            <p style={{ margin: 0, fontSize: "12px", color: "#475569" }}>
              Sélectionnez un membre et un montant en {deviseDefaut} pour enregistrer un virement.
            </p>
          )}
        </div>
      );
    }

    if (blocId === "stats") {
      return (
        <div>
          <p style={{ margin: "0 0 6px 0", fontWeight: "800", fontSize: "14px", color: "#1e293b" }}>
            Synthèse & statistiques globales
          </p>
          <p style={{ margin: 0, fontSize: "12px", color: "#334155" }}>
            Membres suivis : <strong>{membresFiltres.length}</strong> — Total encaissé :{" "}
            <strong>
              {totalGeneral.toLocaleString()} {deviseDefaut}
            </strong>
          </p>
        </div>
      );
    }

    return (
      <div>
        <p style={{ margin: "0 0 6px 0", fontWeight: "800", fontSize: "14px", color: "#1e293b" }}>
          Suivi des membres & régularité
        </p>
        <p style={{ margin: 0, fontSize: "12px", color: "#475569" }}>
          {membresFiltres.length} profil(s) dans le périmètre filtré.
        </p>
      </div>
    );
  };

  // En mode drag admin actif, les 4 blocs sont visibles et déplaçables à la souris ;
  // en mode consultation normale, l'onglet actif est mis en avant en tête.
  const blocsAffiches = dragAdminActif
    ? ordreBlocs
    : [ongletActif, ...ordreBlocs.filter((id) => id !== ongletActif)];

  return (
    <div style={{ marginTop: "10px", marginBottom: "14px" }}>
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(2, minmax(0, 1fr))",
          gap: "8px",
          marginBottom: "10px",
        }}
      >
        {tabs.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setOngletActif(t.id)}
            style={{
              padding: "9px 10px",
              borderRadius: "10px",
              border: "none",
              cursor: "pointer",
              fontSize: "12px",
              fontWeight: "800",
              color: "#ffffff",
              background: ongletActif === t.id ? t.grad : "#475569",
            }}
          >
            {t.label}
          </button>
        ))}
      </div>

      {estAdmin && (
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            gap: "8px",
            marginBottom: "10px",
            padding: "8px 10px",
            borderRadius: "10px",
            backgroundColor: "#f8fafc",
            border: "1px dashed #6366f1",
            flexWrap: "wrap",
          }}
        >
          <button
            type="button"
            onClick={() => {
              setDragAdminActif((v) => !v);
              setDragSourceKey(null);
              setDragOverKey(null);
            }}
            style={{
              padding: "6px 10px",
              borderRadius: "8px",
              border: "none",
              cursor: "pointer",
              fontSize: "11px",
              fontWeight: "800",
              color: "#ffffff",
              background: dragAdminActif
                ? "linear-gradient(135deg, #ea580c, #db2777)"
                : "linear-gradient(135deg, #2563eb, #4f46e5)",
            }}
          >
            {dragAdminActif
              ? "Déplacement souris ACTIF (Admin — 4 blocs)"
              : "Déplacer blocs à la souris (Admin)"}
          </button>

          {dragAdminActif && (
            <button
              type="button"
              onClick={() => setOrdreBlocs([...ORDRE_DEFAUT])}
              style={{
                padding: "6px 10px",
                borderRadius: "8px",
                border: "1px solid #cbd5e1",
                backgroundColor: "#ffffff",
                color: "#1e293b",
                fontSize: "11px",
                fontWeight: "700",
                cursor: "pointer",
              }}
            >
              Réinitialiser ordre ({ordreBlocs.join(" > ")})
            </button>
          )}
        </div>
      )}

      <div style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
        {blocsAffiches.map((blocId) => {
          if (!dragAdminActif && blocId !== ongletActif) return null;
          const isTarget = estAdmin && dragAdminActif && dragOverKey === blocId && dragSourceKey !== blocId;
          const isDragging = estAdmin && dragAdminActif && dragSourceKey === blocId;

          return (
            <div
              key={blocId}
              draggable={Boolean(estAdmin && dragAdminActif)}
              onDragStart={(e) => handleDragStart(e, blocId)}
              onDragOver={(e) => handleDragOver(e, blocId)}
              onDrop={(e) => handleDrop(e, blocId)}
              onDragEnd={handleDragEnd}
              style={{
                ...cardStyleLocal,
                opacity: isDragging ? 0.65 : 1,
                outline: estAdmin && dragAdminActif ? "2px dashed #6366f1" : "none",
                borderColor: isTarget ? "#ea580c" : "#e2e8f0",
                backgroundColor: isTarget ? "#fff7ed" : "#ffffff",
                cursor: estAdmin && dragAdminActif ? "grab" : "default",
              }}
            >
              {estAdmin && dragAdminActif && (
                <div
                  style={{
                    fontSize: "11px",
                    fontWeight: "700",
                    color: "#4f46e5",
                    marginBottom: "6px",
                    userSelect: "none",
                  }}
                >
                  Bloc [{blocId}] — Glisser pour réordonner
                </div>
              )}
              {renderBlocContenu(blocId)}
            </div>
          );
        })}
      </div>
    </div>
  );
}
