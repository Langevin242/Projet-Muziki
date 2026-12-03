import React from "react";

export default function TresorerieModule({
  membresFiltres = [],
  formaterMontant,
  getMoisMembre = () => [],
  getTotalCotiseMembre = () => 0,
  getNomMembreSafe = (m, idx) => m?.nom || m?.name || `Membre ${idx + 1}`,
  membreSelectionne = null,
  overridesMembres = null,
  deviseDefaut = "EUR",
  historiqueCotisations = [],
  prets = [],
  depenses = [],
  soldeCompte = 0,
  cotisationMensuelle = 0,
}) {
  const [ongletActif, setOngletActif] = React.useState("cotisations");

  React.useEffect(() => {
    if (typeof window === "undefined") return;
    const members = membresFiltres.map((member, index) => ({
      id: member?.id ?? String(index),
      name: getNomMembreSafe(member, index, overridesMembres),
      phone: member?.telephone || member?.phone || "",
      status: member?.statut || "retard",
      totalContributions: Number(getTotalCotiseMembre(member, index)) || 0,
      paidMonths: getMoisMembre(member, index),
    }));
    const recordedContributions = historiqueCotisations.map((item) => ({
      member: item.membreNom || item.member || "",
      amount: Number(item.montant ?? item.amount) || 0,
      year: item.annee || item.year || "",
      month: item.mois || item.month || "",
      mode: item.mode || item.payment_method || "",
      date: item.date || item.paid_at || "",
    }));
    const membersWithoutDatedPayments = members.filter((member) =>
      !recordedContributions.some((item) => item.member === member.name)
    );
    const generatedContributions = membersWithoutDatedPayments.flatMap((member) => {
      const months = member.paidMonths.length
        ? member.paidMonths
        : member.totalContributions > 0
          ? ["Cotisation"]
          : [];
      const amountPerMonth = months.length
        ? member.totalContributions / months.length
        : 0;
      return months.map((month) => ({
        member: member.name,
        amount: amountPerMonth,
        year: new Date().getFullYear(),
        month,
        mode: "Non renseigné",
        date: "",
      }));
    });
    const financeData = {
      members,
      contributions: [...recordedContributions, ...generatedContributions],
      loans: prets,
      expenses: depenses,
      balance: Number(soldeCompte) || 0,
      currency: deviseDefaut,
      monthlyTarget: Number(cotisationMensuelle) || 0,
    };
    window.MUZIKI_FINANCIAL_DATA = financeData;
    window.dispatchEvent(new Event("muziki:finance-data-updated"));
  }, [
    membresFiltres,
    getNomMembreSafe,
    overridesMembres,
    getTotalCotiseMembre,
    getMoisMembre,
    historiqueCotisations,
    prets,
    depenses,
    soldeCompte,
    deviseDefaut,
    cotisationMensuelle,
  ]);

  const cardStyleLocal = {
    backgroundColor: "#ffffff",
    borderRadius: "12px",
    padding: "14px",
    border: "1px solid #e2e8f0",
    boxShadow: "0 2px 8px rgba(15, 23, 42, 0.05)",
  };

  const tabs = [
    { id: "cotisations", label: "Cotisations", grad: "linear-gradient(135deg, #059669, #0d9488)" },
    { id: "virement", label: "Virement & Reçu WA", grad: "linear-gradient(135deg, #0f766e, #2563eb)" },
  ];

  const renderBloc = (blocId) => {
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
                  <th style={{ padding: "7px 8px", borderBottom: "1px solid #cbd5e1", textAlign: "right" }}>Total</th>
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
                        {moisMembre.length > 0 ? `${moisMembre.length} (${moisMembre.join(", ")})` : "0 mois"}
                      </td>
                      <td
                        style={{
                          padding: "7px 8px",
                          textAlign: "right",
                          fontWeight: "800",
                          color: estAJour ? "#047857" : "#c2410c",
                        }}
                      >
                        {typeof formaterMontant === "function"
                          ? formaterMontant(totalMembre, deviseDefaut)
                          : `${Number(totalMembre || 0).toLocaleString()} ${deviseDefaut}`}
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
          <p style={{ margin: "0 0 6px 0", fontWeight: "800", fontSize: "14px", color: "#0f766e" }}>
            Enregistrer un virement & générer un reçu WhatsApp
          </p>
          <div id="muziki-virement-wa-anchor" />
        </div>
      );
    }

    return null;
  };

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
              padding: "9px 8px",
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

      <div style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
        {tabs.map((tab) => (
          <div
            key={tab.id}
            style={{
              ...cardStyleLocal,
              display: tab.id === ongletActif ? "block" : "none",
            }}
          >
            {renderBloc(tab.id)}
          </div>
        ))}
      </div>
    </div>
  );
}
