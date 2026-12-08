import React, { useEffect, useMemo, useState } from "react";

const normaliser = (value) => String(value || "").trim().toLowerCase();

function sommesParType(items, member, memberName, annee) {
  const lignes = items.filter((item) => {
    if (normaliser(item?.settlementStatus) === "rejected") return false;
    const anneeItem = Number(item?.annee ?? item?.year ?? (item?.date ? new Date(item.date).getFullYear() : 0));
    if (annee && anneeItem && anneeItem !== annee) return false;
    const itemId = item?.membreId ?? item?.memberId ?? item?.member_id ?? item?.membre_id;
    if (itemId != null && member?.id != null) return String(itemId) === String(member.id);
    return normaliser(item?.membreNom ?? item?.member ?? item?.nom_membre) === normaliser(memberName);
  });
  return lignes.reduce(
    (result, item) => {
      const montant = Number(item?.montant ?? item?.amount) || 0;
      const type = normaliser(item?.type ?? item?.categorie ?? item?.category);
      if (type.includes("exception")) result.exceptionnelles += montant;
      else if (type.includes("allocation")) result.allocations += montant;
      else if (type.includes("aide") || type.includes("activite") || type.includes("activité")) result.caisseActivite += montant;
      else result.mensuelles += montant;
      result.total += montant;
      return result;
    },
    { mensuelles: 0, caisseActivite: 0, exceptionnelles: 0, allocations: 0, total: 0 },
  );
}

function appliquerRectifications(cotisations, corrections, member) {
  for (const correction of corrections || []) {
    if (String(correction?.member_id ?? "") !== String(member?.id ?? "")) continue;
    const montant = Number(correction?.adjustment_amount) || 0;
    const type = normaliser(correction?.category);
    if (type.includes("exception")) cotisations.exceptionnelles += montant;
    else if (type.includes("allocation")) cotisations.allocations += montant;
    else if (type.includes("aide") || type.includes("activite") || type.includes("activité")) cotisations.caisseActivite += montant;
    else cotisations.mensuelles += montant;
    cotisations.total += montant;
  }
  return cotisations;
}

export default function TreasuryExcelTable({
  membres,
  historiqueCotisations,
  prets,
  absences,
  montantAttendu,
  devise,
  getNomMembre,
  formaterMonnaie,
  depenses = [],
  soldeCompte = 0,
  soldeEpargne = 0,
  caisseEspeces = 0,
  chequesEnPortefeuille = 0,
  caisseActivite = 0,
  corrections = [],
  onRectifierSolde,
  onRectifierEntree,
  onEncaisser,
  onRemettreEnBanque,
  onSignalerChequeImpaye,
  onOuvrirRecu,
}) {
  const [recherche, setRecherche] = useState("");
  const [filtre, setFiltre] = useState("tous");
  const [tri, setTri] = useState("nom");
  const [agrandi, setAgrandit] = useState(false);

  useEffect(() => {
    const onKeyDown = (event) => {
      if (event.key === "Escape") setAgrandit(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  useEffect(() => {
    if (!agrandi) return undefined;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previousOverflow;
    };
  }, [agrandi]);

  const lignes = useMemo(() => {
    const maintenant = new Date();
    const moisEcoules = maintenant.getMonth() + 1;
    const annee = maintenant.getFullYear();
    const montantMensuel = Math.max(0, Number(montantAttendu) || 0);
    const cibleAnnuelle = montantMensuel * moisEcoules;
    const baremeDefini = montantMensuel > 0;
    return (membres || []).map((membre, index) => {
      const nom = getNomMembre(membre, index);
      const cotisations = appliquerRectifications(
        sommesParType(historiqueCotisations, membre, nom, annee),
        corrections,
        membre,
      );
      const soldeTotal = appliquerRectifications(
        sommesParType(historiqueCotisations, membre, nom, 0),
        corrections,
        membre,
      ).total;
      const emprunts = (prets || [])
        .filter((pret) => normaliser(pret?.nom_membre ?? pret?.membreNom ?? pret?.member) === normaliser(nom))
        .reduce((total, pret) => total + (Number(pret?.montant ?? pret?.amount) || 0), 0);
      const presenceMembre = (absences || []).filter((item) => {
        const itemId = item?.membreId ?? item?.memberId ?? item?.membre_id ?? item?.member_id;
        if (itemId != null && membre?.id != null) return String(itemId) === String(membre.id);
        return normaliser(item?.nom_membre ?? item?.membreNom ?? item?.nom) === normaliser(nom);
      });
      const dette = baremeDefini
        ? Math.max(0, cibleAnnuelle - cotisations.mensuelles)
        : null;
      const pourcentageDette = baremeDefini
        ? Math.min(100, Math.round((dette / cibleAnnuelle) * 100))
        : null;
      const aJour = baremeDefini ? dette === 0 : null;
      const presences = presenceMembre.filter((item) => normaliser(item?.statut ?? item?.type) === "present").length;
      const eligible = baremeDefini && aJour === true && emprunts === 0;
      const eligibiliteMotif = !baremeDefini
        ? "Montant mensuel non configuré"
        : aJour !== true
          ? "Cotisations mensuelles en retard"
          : emprunts > 0
            ? "Prêt ou dette en cours"
            : "À jour, sans prêt en cours";
      return {
        id: membre?.id ?? `${nom}-${index}`,
        nom,
        dette,
        aJour,
        eligible,
        eligibiliteMotif,
        pourcentageDette,
        soldeTotal,
        ...cotisations,
        presences,
        reunions: presenceMembre.length,
        baremeDefini,
        emprunts,
      };
    });
  }, [absences, corrections, getNomMembre, historiqueCotisations, membres, montantAttendu, prets]);

  const lignesVisibles = lignes.filter((ligne) => {
    if (recherche && !normaliser(ligne.nom).includes(normaliser(recherche))) return false;
    if (filtre === "a_jour") return ligne.aJour === true;
    if (filtre === "retard") return ligne.aJour === false;
    if (filtre === "eligible") return ligne.eligible === true;
    return true;
  }).sort((a, b) => {
    if (tri === "cotise") return b.total - a.total;
    if (tri === "dette") return (b.dette ?? 0) - (a.dette ?? 0);
    return normaliser(a.nom).localeCompare(normaliser(b.nom));
  });

  const format = (value) => formaterMonnaie(Number(value) || 0, devise);
  const champ = {
    padding: "8px 10px",
    borderRadius: 8,
    border: "1px solid #cbd5e1",
    background: "#ffffff",
    color: "#0f172a",
    fontSize: 12,
  };
  const th = {
    position: "sticky",
    top: 0,
    zIndex: 2,
    padding: "9px 10px",
    border: "1px solid #cbd5e1",
    background: "#e2e8f0",
    color: "#0f172a",
    textAlign: "left",
    whiteSpace: "nowrap",
    fontWeight: 800,
  };
  const td = { padding: "8px 10px", border: "1px solid #e2e8f0", whiteSpace: "nowrap" };

  return (
    <section
      aria-label="Tableau financier des membres"
      style={{
        ...(agrandi ? {
          position: "fixed",
          inset: 10,
          zIndex: 9998,
          padding: 14,
          background: "#ffffff",
          overflow: "auto",
          boxShadow: "0 18px 60px rgba(15,23,42,.35)",
        } : {
          marginBottom: 14,
          padding: 12,
          border: "1px solid #cbd5e1",
          borderRadius: 8,
          background: "#ffffff",
        }),
        boxSizing: "border-box",
      }}
    >
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8, flexWrap: "wrap", marginBottom: 10 }}>
        <div>
          <h3 style={{ margin: 0, color: "#0f172a", fontSize: 16 }}>Situation financière des membres</h3>
          <p style={{ margin: "3px 0 0", color: "#64748b", fontSize: 11 }}>
            Montant attendu mensuel : {montantAttendu > 0 ? format(montantAttendu) : "Non configuré dans le module Président"}
          </p>
          <p style={{ margin: "3px 0 0", color: "#475569", fontSize: 11 }}>
            Dette = cotisations mensuelles attendues de janvier à {new Date().toLocaleDateString("fr-FR", { month: "long" })} − cotisations mensuelles réelles de l’exercice.
          </p>
          <p title="La présence est informative pour le moment et n'est pas utilisée comme critère d'éligibilité." style={{ margin: "4px 0 0", color: "#7c2d12", fontSize: 11 }}>
            Critères d’éligibilité actuels : cotisations mensuelles à jour et aucun prêt/dette en cours. La présence et l’ancienneté ne sont pas appliquées.
          </p>
        </div>
        <button type="button" onClick={() => setAgrandit((value) => !value)} style={{ padding: "8px 11px", borderRadius: 8, border: "1px solid #0f766e", background: "#0f766e", color: "#ffffff", fontWeight: 800, cursor: "pointer" }}>
          {agrandi ? "Réduire" : "Agrandir"}
        </button>
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(150px,1fr))", gap: 8, marginBottom: 10 }}>
        {[
          ["Compte courant", soldeCompte, "#dbeafe", "#1d4ed8"],
          ["Caisse espèces", caisseEspeces, "#fef3c7", "#92400e"],
          ["Chèques en portefeuille", chequesEnPortefeuille, "#fce7f3", "#be185d"],
          ["Compte épargne", soldeEpargne, "#dcfce7", "#166534"],
          ["Caisse d'activité", caisseActivite, "#fef3c7", "#92400e"],
          ["Trésorerie totale", Number(soldeCompte) + Number(caisseEspeces) + Number(chequesEnPortefeuille) + Number(soldeEpargne) + Number(caisseActivite), "#ede9fe", "#6d28d9"],
          ["Hors caisse d'activité", Number(soldeCompte) + Number(caisseEspeces) + Number(chequesEnPortefeuille) + Number(soldeEpargne), "#e0f2fe", "#0369a1"],
        ].map(([label, value, background, color]) => (
          <div key={label} style={{ background, borderRadius: 10, padding: "10px 12px", border: "1px solid #e2e8f0" }}>
            <div style={{ color, fontSize: 10, fontWeight: 800 }}>{label}</div>
            <div style={{ color: "#0f172a", fontSize: 16, fontWeight: 900, marginTop: 3 }}>{format(value)}</div>
          </div>
        ))}
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(140px,1fr))", gap: 8, marginBottom: 10 }}>
        {(() => {
          const baremeDefini = lignes.length > 0 && lignes.every((line) => line.baremeDefini);
          const dette = lignes.reduce((sum, line) => sum + (line.dette || 0), 0);
          const detteMoyenne = lignes.length ? dette / lignes.length : 0;
          const recouvrement = lignes.reduce((sum, line) => sum + line.mensuelles, 0);
          const aJour = lignes.filter((line) => line.aJour === true).length;
          const enAvance = lignes.filter((line) => line.total > 0 && line.dette === 0).length;
          const enRetard = lignes.filter((line) => line.aJour === false).length;
          return [
            ["Dette à date", baremeDefini ? format(dette) : "Non calculée"],
            ["Dette moyenne", baremeDefini ? format(detteMoyenne) : "Non calculée"],
            ["Cotisations mensuelles de l'exercice", format(recouvrement)],
            ["Membres à jour", String(aJour)],
            ["Membres en avance", String(enAvance)],
            ["Membres en retard", String(enRetard)],
          ].map(([label, value]) => (
            <div key={label} style={{ padding: 9, border: "1px solid #cbd5e1", borderRadius: 8, background: "#f8fafc" }}>
              <div style={{ color: "#64748b", fontSize: 10, fontWeight: 800 }}>{label}</div>
              <div style={{ color: "#0f172a", fontSize: 14, fontWeight: 900, marginTop: 3 }}>{value}</div>
            </div>
          ));
        })()}
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(180px,1fr))", gap: 8, marginBottom: 10 }}>
        {(() => {
          const recettes = lignes.reduce((sum, line) => sum + line.total, 0);
          const depensesExercice = (depenses || [])
            .filter((item) => !item.date || Number(new Date(item.date).getFullYear()) === new Date().getFullYear())
            .reduce((sum, item) => sum + (Number(item.montant ?? item.amount) || 0), 0);
          const resultat = recettes - depensesExercice;
          const plus = [...lignes].sort((a, b) => b.total - a.total)[0];
          const moins = [...lignes].sort((a, b) => a.total - b.total)[0];
          return [
            ["Recettes de l'exercice", format(recettes), "#dcfce7", "#166534"],
            ["Dépenses de l'exercice", format(depensesExercice), "#fee2e2", "#991b1b"],
            ["Résultat de l'exercice", format(resultat), resultat >= 0 ? "#dbeafe" : "#ffedd5", resultat >= 0 ? "#1d4ed8" : "#9a3412"],
            ["Plus cotisé", plus ? `${plus.nom} · ${format(plus.total)}` : "Aucune donnée", "#f5f3ff", "#6d28d9"],
            ["Moins cotisé", moins ? `${moins.nom} · ${format(moins.total)}` : "Aucune donnée", "#f8fafc", "#475569"],
          ].map(([label, value, background, color]) => (
            <div key={label} style={{ background, borderRadius: 8, border: "1px solid #e2e8f0", padding: 10 }}>
              <div style={{ color, fontSize: 10, fontWeight: 800 }}>{label}</div>
              <div style={{ color: "#0f172a", fontSize: 13, fontWeight: 900, marginTop: 4 }}>{value}</div>
            </div>
          ));
        })()}
      </div>
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 10 }}>
        <input type="search" value={recherche} onChange={(event) => setRecherche(event.target.value)} placeholder="Rechercher un membre..." style={{ ...champ, flex: "1 1 220px" }} />
        <select value={filtre} onChange={(event) => setFiltre(event.target.value)} style={champ} aria-label="Filtrer la situation financière">
          <option value="tous">Tous les membres</option>
          <option value="a_jour">À jour</option>
          <option value="retard">En retard</option>
          <option value="eligible">Éligibles aux aides</option>
        </select>
        <select value={tri} onChange={(event) => setTri(event.target.value)} style={champ} aria-label="Trier les membres">
          <option value="nom">Trier par nom</option>
          <option value="cotise">Trier par cotisations</option>
          <option value="dette">Trier par dette</option>
        </select>
      </div>
      <div style={{ overflow: "auto", maxHeight: agrandi ? "calc(100vh - 160px)" : 560, border: "1px solid #cbd5e1" }}>
        <table style={{ width: "100%", minWidth: 1550, borderCollapse: "separate", borderSpacing: 0, fontSize: 12, color: "#1e293b" }}>
          <thead>
            <tr>
              <th style={{ ...th, left: 0, zIndex: 3 }}>Membre</th>
              <th style={th}>Dette à date</th>
              <th style={th}>Statut</th>
              <th style={th}>Éligibilité aux aides</th>
              <th style={th}>% dette</th>
              <th style={th}>Cotisations mensuelles</th>
              <th style={th}>Caisse d'activité</th>
              <th style={th}>Cotisations exceptionnelles</th>
              <th style={th}>Total cotisé</th>
              <th style={th}>Présence aux réunions</th>
              <th style={th}>Emprunts en cours</th>
              <th style={th}>Allocations perçues</th>
              <th style={th}>Action</th>
            </tr>
          </thead>
          <tbody>
            {lignesVisibles.length === 0 && (
              <tr><td colSpan={13} style={{ ...td, padding: 24, textAlign: "center", color: "#64748b" }}>Aucun membre correspondant.</td></tr>
            )}
            {lignesVisibles.map((ligne, index) => (
              <tr key={ligne.id} style={{ background: index % 2 ? "#f8fafc" : "#ffffff" }}>
                <td style={{ ...td, position: "sticky", left: 0, zIndex: 1, background: index % 2 ? "#f8fafc" : "#ffffff", fontWeight: 800 }}>{ligne.nom}</td>
                <td
                  title={ligne.baremeDefini ? `Attendu : ${format(Number(montantAttendu) * (new Date().getMonth() + 1))} · Cotisé : ${format(ligne.mensuelles)}` : "Configurez le montant mensuel attendu pour calculer la dette."}
                  style={{ ...td, textAlign: "right", color: ligne.dette > 0 ? "#b91c1c" : "#047857", fontWeight: 800 }}
                >
                  {ligne.baremeDefini ? format(ligne.dette) : "Non calculée"}
                </td>
                <td style={td}>
                  <span style={{ display: "inline-flex", alignItems: "center", gap: 6, fontWeight: 800, color: ligne.aJour === null ? "#64748b" : ligne.aJour ? "#1d4ed8" : "#b91c1c" }}>
                    <span aria-hidden="true" style={{ width: 9, height: 9, borderRadius: "50%", background: ligne.aJour === null ? "#94a3b8" : ligne.aJour ? "#2563eb" : "#dc2626" }} />
                    {ligne.aJour === null ? "Non calculé" : ligne.aJour ? "À jour" : "En retard"}
                  </span>
                </td>
                <td title={ligne.eligibiliteMotif} style={{ ...td, color: ligne.eligible ? "#047857" : "#64748b", fontWeight: 700 }}>
                  {!ligne.baremeDefini ? "Indéterminée" : ligne.eligible ? "Éligible" : "Non éligible"}
                  <div style={{ marginTop: 2, fontSize: 10, color: "#64748b", fontWeight: 500 }}>{ligne.eligibiliteMotif}</div>
                </td>
                <td title={ligne.baremeDefini ? `${format(ligne.dette)} sur ${format(Number(montantAttendu) * (new Date().getMonth() + 1))} attendus` : "Le pourcentage nécessite un montant mensuel configuré."} style={{ ...td, textAlign: "right", fontWeight: 700 }}>
                  {ligne.baremeDefini ? `${ligne.pourcentageDette} %` : "—"}
                </td>
                <td style={{ ...td, textAlign: "right" }}>{format(ligne.mensuelles)}</td>
                <td style={{ ...td, textAlign: "right" }}>{format(ligne.caisseActivite)}</td>
                <td style={{ ...td, textAlign: "right" }}>{format(ligne.exceptionnelles)}</td>
                <td style={{ ...td, textAlign: "right", fontWeight: 800 }}>{format(ligne.total)}</td>
                <td style={{ ...td, textAlign: "center" }}>{ligne.presences} / {ligne.reunions}</td>
                <td style={{ ...td, textAlign: "right", color: ligne.emprunts > 0 ? "#b45309" : "#0f172a" }}>{format(ligne.emprunts)}</td>
                <td style={{ ...td, textAlign: "right" }}>{format(ligne.allocations)}</td>
                <td style={td}>
                  {onEncaisser && (
                    <button
                      type="button"
                      onClick={() => onEncaisser(ligne)}
                      style={{ border: "1px solid #047857", borderRadius: 7, background: "#ecfdf5", color: "#047857", fontWeight: 800, padding: "5px 8px", cursor: "pointer", marginRight: 6 }}
                    >
                      Encaisser
                    </button>
                  )}
                  {onRectifierSolde && (
                    <button
                      type="button"
                      onClick={() => onRectifierSolde(ligne)}
                      style={{ border: "1px solid #b45309", borderRadius: 7, background: "#fffbeb", color: "#92400e", fontWeight: 800, padding: "5px 8px", cursor: "pointer" }}
                    >
                      Rectifier le solde
                    </button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div style={{ marginTop: 12, borderTop: "1px solid #e2e8f0", paddingTop: 12 }}>
        <h4 style={{ margin: "0 0 8px", color: "#0f172a" }}>Entrées financières récentes</h4>
        <div style={{ display: "grid", gap: 7 }}>
          {(historiqueCotisations || []).slice(0, 30).map((entree, index) => {
            const membre = (membres || []).find(
              (item) => String(item.id) === String(entree.membreId ?? entree.memberId ?? entree.member_id),
            );
            const ajustementsEntree = (corrections || [])
              .filter((item) => String(item.contribution_id || "") === String(entree.id || ""))
              .reduce((sum, item) => sum + (Number(item.adjustment_amount) || 0), 0);
            const montantRectifie = (Number(entree.montant ?? entree.amount) || 0) + ajustementsEntree;
            return (
              <div key={entree.id || index} style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10, padding: "8px 10px", border: "1px solid #e2e8f0", borderRadius: 8, background: "#f8fafc", flexWrap: "wrap" }}>
                <span style={{ fontSize: 12, color: "#334155" }}>
                  <strong>{entree.membreNom || membre?.nom || "Membre"}</strong> · {format(montantRectifie)} · {entree.encaissementAt || entree.date ? new Date(entree.encaissementAt || entree.date).toLocaleString("fr-FR", { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" }) : ""}
                  {" · "}{entree.settlementStatus === "pending" ? "Chèque en portefeuille" : entree.settlementStatus === "deposited" ? "Remis en banque" : entree.settlementStatus === "rejected" ? `Chèque rejeté${entree.rejectionReason ? ` : ${entree.rejectionReason}` : ""}` : entree.paymentLocation === "cash" ? "Caisse espèces" : "Compte courant"}
                  {entree.paymentContext ? ` · ${entree.paymentContext === "Autre (préciser)" ? entree.paymentContextDetail : entree.paymentContext}` : ""}
                  {entree.receiptReference ? ` · ${entree.receiptReference}` : ""}
                  {entree.chequeNumber ? ` · Chèque ${entree.chequeNumber} (${entree.bankName || "banque"})` : ""}
                </span>
                {onOuvrirRecu && (
                  <button type="button" onClick={() => onOuvrirRecu(entree)} style={{ border: "1px solid #475569", borderRadius: 7, background: "#f8fafc", color: "#334155", fontWeight: 800, padding: "5px 8px", cursor: "pointer" }}>
                    Ouvrir le reçu
                  </button>
                )}
                {onRemettreEnBanque && ["cash", "cheque"].includes(entree.paymentLocation) && ["available", "pending"].includes(entree.settlementStatus) && (
                  <button type="button" onClick={() => onRemettreEnBanque(entree)} style={{ border: "1px solid #1d4ed8", borderRadius: 7, background: "#eff6ff", color: "#1d4ed8", fontWeight: 800, padding: "5px 8px", cursor: "pointer" }}>
                    Remettre en banque
                  </button>
                )}
                {onSignalerChequeImpaye && entree.paymentLocation === "cheque" && entree.settlementStatus === "pending" && (
                  <button type="button" onClick={() => onSignalerChequeImpaye(entree)} style={{ border: "1px solid #b91c1c", borderRadius: 7, background: "#fef2f2", color: "#b91c1c", fontWeight: 800, padding: "5px 8px", cursor: "pointer" }}>
                    Signaler impayé
                  </button>
                )}
                {onRectifierEntree && entree.settlementStatus !== "rejected" && (
                  <button
                    type="button"
                    onClick={() => onRectifierEntree({ ...entree, montant: montantRectifie }, membre)}
                    style={{ border: "1px solid #b45309", borderRadius: 7, background: "#fff", color: "#92400e", fontWeight: 800, padding: "5px 8px", cursor: "pointer" }}
                  >
                    Rectifier l’entrée
                  </button>
                )}
              </div>
            );
          })}
          {!historiqueCotisations?.length && <p style={{ margin: 0, color: "#64748b", fontSize: 12 }}>Aucune entrée financière.</p>}
        </div>
      </div>
      <div style={{ marginTop: 12, borderTop: "1px solid #e2e8f0", paddingTop: 12 }}>
        <h4 style={{ margin: "0 0 8px", color: "#0f172a" }}>Historique des rectifications ({corrections.length})</h4>
        <div style={{ display: "grid", gap: 7 }}>
          {corrections.map((correction) => (
            <div key={correction.id} style={{ padding: "8px 10px", border: "1px solid #fed7aa", borderRadius: 8, background: "#fff7ed", fontSize: 12, color: "#7c2d12" }}>
              <strong>{correction.member_name}</strong> · {correction.target_type === "financial_entry" ? "entrée financière" : "solde membre"} ·
              {" "}{correction.adjustment_amount >= 0 ? "+" : ""}{format(correction.adjustment_amount)}
              {" "}({format(correction.before_amount)} → {format(correction.after_amount)})
              <div style={{ marginTop: 3 }}><strong>Motif :</strong> {correction.reason}</div>
              <div style={{ marginTop: 3, color: "#9a3412" }}>
                {correction.corrected_by_name} · {correction.created_at ? new Date(correction.created_at).toLocaleString("fr-FR") : ""}
              </div>
            </div>
          ))}
          {!corrections.length && <p style={{ margin: 0, color: "#64748b", fontSize: 12 }}>Aucune rectification enregistrée.</p>}
        </div>
      </div>
    </section>
  );
}
