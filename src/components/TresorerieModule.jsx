import React from "react";
import PaginationMembres, { TAILLE_PAGE_MEMBRES } from "./PaginationMembres";
import { normaliserDeviseMonetaire } from "../utils/currency";

export default function TresorerieModule({
  membresFiltres = [],
  formaterMontant,
  getMoisMembre = () => [],
  getTotalCotiseMembre = () => 0,
  getNomMembreSafe = (m, idx) => [m?.prenom || m?.first_name, m?.nom || m?.last_name || m?.name].filter(Boolean).join(" ") || `Membre ${idx + 1}`,
  membreSelectionne = null,
  overridesMembres = null,
  deviseDefaut = "EUR",
  historiqueCotisations = [],
  prets = [],
  depenses = [],
  soldeCompte = 0,
  cotisationMensuelle = 0,
  membres = [],
  absences = [],
}) {
  const deviseActive = normaliserDeviseMonetaire(deviseDefaut, "EUR");
  const [ongletActif, setOngletActif] = React.useState("cotisations");
  const anneeCourante = new Date().getFullYear();
  const [filtreSituation, setFiltreSituation] = React.useState("tous");
  const [anneeSituation, setAnneeSituation] = React.useState(String(anneeCourante));
  const [rechercheSituation, setRechercheSituation] = React.useState("");
  const [pageSituation, setPageSituation] = React.useState(1);

  React.useEffect(() => {
    setPageSituation(1);
  }, [filtreSituation, anneeSituation, rechercheSituation]);

  const anneesDisponibles = React.useMemo(() => {
    const set = new Set([anneeCourante, anneeCourante - 1]);
    historiqueCotisations.forEach((h) => {
      const a = Number(h?.annee ?? h?.year);
      if (a) set.add(a);
    });
    return [...set].sort((a, b) => b - a);
  }, [historiqueCotisations, anneeCourante]);

  const lignesSituation = React.useMemo(() => {
    const annee = Number(anneeSituation);
    const cible = Number(cotisationMensuelle) || 0;
    const moisEcoules = annee < anneeCourante ? 12 : annee > anneeCourante ? 0 : new Date().getMonth() + 1;
    const norm = (v) => String(v || "").trim().toLowerCase();
    const source = membres.length ? membres : membresFiltres;
    return source.map((m, idx) => {
      const nom = getNomMembreSafe(m, idx, overridesMembres);
      const lignes = historiqueCotisations.filter((h) => {
        if (Number(h?.annee ?? h?.year) !== annee) return false;
        const idH = h?.membreId ?? h?.member_id;
        if (idH != null && m?.id != null) return String(idH) === String(m.id);
        return norm(h?.membreNom || h?.member) === norm(nom);
      });
      const somme = (type) =>
        lignes
          .filter((h) => (type ? h?.type === type : h?.type !== "aide" && h?.type !== "exceptionnelle"))
          .reduce((s, h) => s + (Number(h?.montant ?? h?.amount) || 0), 0);
      let mensuelles = somme(null);
      if (!lignes.length && annee === anneeCourante) mensuelles = Number(getTotalCotiseMembre(m, idx)) || 0;
      const aides = somme("aide");
      const exceptionnelles = somme("exceptionnelle");
      const total = mensuelles + aides + exceptionnelles;
      const solde = mensuelles - cible * moisEcoules;
      const aJour = solde >= 0;
      const dettes = prets
        .filter((p) => norm(p?.nom_membre) === norm(nom))
        .reduce((s, p) => s + (Number(p?.montant) || 0), 0);
      const mesAbsences = absences.filter((a) => {
        const idA = a?.membre_id ?? a?.membreId;
        if (idA != null && m?.id != null) return String(idA) === String(m.id);
        return norm(a?.nom_membre || a?.membreNom || a?.nom) === norm(nom);
      });
      const nbPresences = mesAbsences.filter((a) => norm(a?.statut ?? a?.type) === "present").length;
      return {
        key: m?.id ?? idx,
        nom,
        solde,
        aJour,
        eligible: aJour && dettes <= 0,
        pct: cible > 0 ? Math.round((mensuelles / (cible * 12)) * 100) : 0,
        mensuelles,
        aides,
        exceptionnelles,
        total,
        presences: nbPresences,
        absences: mesAbsences.length - nbPresences,
      };
    });
  }, [membres, membresFiltres, historiqueCotisations, absences, prets, anneeSituation, anneeCourante,
    cotisationMensuelle, getNomMembreSafe, getTotalCotiseMembre, overridesMembres]);

  const lignesAffichees = lignesSituation.filter((l) => {
    if (rechercheSituation && !l.nom.toLowerCase().includes(rechercheSituation.trim().toLowerCase())) return false;
    if (filtreSituation === "a_jour") return l.aJour;
    if (filtreSituation === "en_retard") return !l.aJour;
    if (filtreSituation === "eligible_credit") return l.eligible;
    return true;
  });

  const nbPagesSituation = Math.max(1, Math.ceil(lignesAffichees.length / TAILLE_PAGE_MEMBRES));
  const pageSituationCourante = Math.min(pageSituation, nbPagesSituation);
  const lignesPage = lignesAffichees.slice(
    (pageSituationCourante - 1) * TAILLE_PAGE_MEMBRES,
    pageSituationCourante * TAILLE_PAGE_MEMBRES
  );

  const fmt = (v) =>
    typeof formaterMontant === "function"
      ? formaterMontant(v, deviseActive)
      : `${Number(v || 0).toLocaleString()} ${deviseActive}`;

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
      currency: deviseActive,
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
    deviseActive,
    cotisationMensuelle,
  ]);

  const cardStyleLocal = {
    backgroundColor: "var(--muziki-surface, #ffffff)",
    borderRadius: "12px",
    padding: "14px",
    border: "1px solid var(--muziki-border, #e2e8f0)",
    boxShadow: "0 2px 8px rgba(15, 23, 42, 0.05)",
    color: "var(--muziki-text, #0f172a)",
  };

  const tabs = [
    { id: "cotisations", label: "Cotisations", grad: "linear-gradient(135deg, #059669, #0d9488)" },
    { id: "virement", label: "Virement & Reçu WA", grad: "linear-gradient(135deg, #0f766e, #2563eb)" },
    { id: "situation", label: "Situation membres", grad: "linear-gradient(135deg, #7c3aed, #2563eb)" },
  ];

  const renderSituation = () => {
    const th = { padding: "7px 8px", borderBottom: "1px solid var(--muziki-border, #cbd5e1)", whiteSpace: "nowrap", color: "var(--muziki-text, #0f172a)" };
    const thR = { ...th, textAlign: "right" };
    const td = { padding: "7px 8px" };
    const tdR = { ...td, textAlign: "right" };
    const somme = (cle) => lignesAffichees.reduce((s, l) => s + l[cle], 0);
    const champ = { padding: "7px 8px", borderRadius: "8px", border: "1px solid var(--muziki-border, #cbd5e1)", fontSize: "12px", background: "var(--muziki-surface, #ffffff)", color: "var(--muziki-text, #0f172a)" };
    return (
      <div style={{ width: "100%" }}>
        <div style={{ display: "flex", flexWrap: "wrap", gap: "8px", marginBottom: "10px" }}>
          <select value={filtreSituation} onChange={(e) => setFiltreSituation(e.target.value)} style={champ}>
            <option value="tous">Tous les membres</option>
            <option value="a_jour">Membres à jour de cotisation</option>
            <option value="en_retard">Membres en retard</option>
            <option value="eligible_credit">Éligibles crédit / aide</option>
          </select>
          <select value={anneeSituation} onChange={(e) => setAnneeSituation(e.target.value)} style={champ}>
            {anneesDisponibles.map((a) => (
              <option key={a} value={String(a)}>{a}</option>
            ))}
          </select>
          <input
            type="search"
            placeholder="Rechercher un membre..."
            value={rechercheSituation}
            onChange={(e) => setRechercheSituation(e.target.value)}
            style={{ ...champ, flex: "1 1 160px" }}
          />
        </div>
        <p style={{ margin: "0 0 8px 0", fontWeight: "800", fontSize: "14px", color: "var(--muziki-text, #1e293b)" }}>
          Situation individuelle des membres
        </p>
        <div style={{ overflowX: "auto" }}>
          <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "12px" }}>
            <thead>
              <tr style={{ backgroundColor: "var(--muziki-surface-alt, #f1f5f9)", color: "var(--muziki-text, #334155)", textAlign: "left" }}>
                <th style={th}>Membre</th>
                <th style={thR}>Solde à date</th>
                <th style={th}>Statut</th>
                <th style={th}>Éligibilité crédit / aide</th>
                <th style={thR}>% Cotisé</th>
                <th style={thR}>Cotisations mensuelles</th>
                <th style={thR}>Aides d'activité</th>
                <th style={thR}>Cotisations exceptionnelles</th>
                <th style={thR}>Total versé sur l'année</th>
                <th style={th}>Absences / Présences</th>
              </tr>
            </thead>
            <tbody>
              {lignesAffichees.length === 0 && (
                <tr>
                  <td colSpan={10} style={{ ...td, color: "var(--muziki-muted, #64748b)" }}>Aucun membre.</td>
                </tr>
              )}
              {lignesPage.map((l) => (
                <tr key={l.key} style={{ borderBottom: "1px solid var(--muziki-border, #e2e8f0)" }}>
                  <td style={{ ...td, fontWeight: "700", color: "var(--muziki-text, #1e293b)" }}>{l.nom}</td>
                  <td style={{ ...tdR, fontWeight: "700", color: l.solde >= 0 ? "#047857" : "#c2410c" }}>{fmt(l.solde)}</td>
                  <td style={td}>
                    <span
                      style={{
                        padding: "2px 8px",
                        borderRadius: "999px",
                        fontWeight: "800",
                        backgroundColor: l.aJour ? "#dcfce7" : "#ffedd5",
                        color: l.aJour ? "#166534" : "#9a3412",
                      }}
                    >
                      {l.aJour ? "À jour" : "En retard"}
                    </span>
                  </td>
                  <td style={td}>{l.eligible ? "Éligible" : "Non éligible"}</td>
                  <td style={tdR}>{l.pct} %</td>
                  <td style={tdR}>{fmt(l.mensuelles)}</td>
                  <td style={tdR}>{fmt(l.aides)}</td>
                  <td style={tdR}>{fmt(l.exceptionnelles)}</td>
                  <td style={{ ...tdR, fontWeight: "800" }}>{fmt(l.total)}</td>
                  <td style={td}>{l.absences} / {l.presences}</td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr style={{ backgroundColor: "var(--muziki-surface-alt, #f1f5f9)", fontWeight: "800", color: "var(--muziki-text, #1e293b)" }}>
                <td style={td}>Total ({lignesAffichees.length})</td>
                <td style={tdR}>{fmt(somme("solde"))}</td>
                <td style={td}></td>
                <td style={td}></td>
                <td style={td}></td>
                <td style={tdR}>{fmt(somme("mensuelles"))}</td>
                <td style={tdR}>{fmt(somme("aides"))}</td>
                <td style={tdR}>{fmt(somme("exceptionnelles"))}</td>
                <td style={tdR}>{fmt(somme("total"))}</td>
                <td style={td}>{somme("absences")} / {somme("presences")}</td>
              </tr>
            </tfoot>
          </table>
        </div>
        <PaginationMembres page={pageSituationCourante} nbPages={nbPagesSituation} onChange={setPageSituation} />
      </div>
    );
  };

  const renderBloc = (blocId) => {
    if (blocId === "situation") return renderSituation();

    if (blocId === "cotisations") {
      return (
        <>
          <p style={{ margin: "0 0 8px 0", fontWeight: "800", fontSize: "14px", color: "var(--muziki-text, #1e293b)" }}>
            Tableau dynamique des cotisations
          </p>
          <div style={{ overflowX: "auto" }}>
            <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "12px" }}>
              <thead>
                <tr style={{ backgroundColor: "var(--muziki-surface-alt, #f1f5f9)", color: "var(--muziki-text, #334155)", textAlign: "left" }}>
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
                        backgroundColor: estAJour ? "var(--muziki-success-soft, var(--muziki-surface-alt, #f0fdf4))" : "var(--muziki-warning-soft, var(--muziki-surface-alt, #fff7ed))",
                        borderBottom: "1px solid var(--muziki-border, #e2e8f0)",
                      }}
                    >
                      <td style={{ padding: "7px 8px", fontWeight: "700", color: "var(--muziki-text, #1e293b)" }}>
                        {getNomMembreSafe(m, idx, overridesMembres)}
                      </td>
                      <td style={{ padding: "7px 8px", color: "var(--muziki-muted, #334155)" }}>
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
                          ? formaterMontant(totalMembre, deviseActive)
                          : `${Number(totalMembre || 0).toLocaleString()} ${deviseActive}`}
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
          gridTemplateColumns: "repeat(3, minmax(0, 1fr))",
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
