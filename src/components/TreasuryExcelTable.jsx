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

function csvCell(value) {
  return `"${String(value ?? "").replace(/"/g, '""')}"`;
}

function downloadBlob(filename, content, type) {
  const blob = new Blob([content], { type });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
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
  role = "tresorier",
}) {
  const [recherche, setRecherche] = useState("");
  const [filtre, setFiltre] = useState("tous");
  const [tri, setTri] = useState("nom");
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [drawerRecherche, setDrawerRecherche] = useState("");
  const [drawerFiltre, setDrawerFiltre] = useState("tous");
  const [includeTestE2E, setIncludeTestE2E] = useState(false);
  const [detailsExpanded, setDetailsExpanded] = useState(false);
  const [pageTableau, setPageTableau] = useState(1);
  const deviseDemandee = String(devise || "").toUpperCase();
  const deviseActive = ["EUR", "USD", "GBP", "XAF", "CDF"].includes(deviseDemandee)
    ? deviseDemandee
    : "EUR";

  useEffect(() => {
    const onKeyDown = (event) => {
      if (event.key === "Escape") setDrawerOpen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  useEffect(() => {
    if (!drawerOpen) return undefined;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previousOverflow;
    };
  }, [drawerOpen]);

  const formatExact = (value) => formaterMonnaie(Number(value) || 0, deviseActive);
  const formatCompact = (value) => {
    const amount = Number(value) || 0;
    const sign = amount < 0 ? "-" : "";
    const absolute = Math.abs(amount);
    const compact =
      absolute >= 1000000000
        ? `${(absolute / 1000000000).toLocaleString("fr-FR", { maximumFractionDigits: 2 })} Md`
        : absolute >= 1000000
          ? `${(absolute / 1000000).toLocaleString("fr-FR", { maximumFractionDigits: 2 })} M`
          : absolute >= 1000
            ? `${(absolute / 1000).toLocaleString("fr-FR", { maximumFractionDigits: 2 })} k`
            : absolute.toLocaleString("fr-FR", { maximumFractionDigits: 2 });
    return `${sign}${compact} ${deviseActive}`;
  };

  const lignes = useMemo(() => {
    const maintenant = new Date();
    const moisEcoules = maintenant.getMonth() + 1;
    const annee = maintenant.getFullYear();
    const montantMensuel = Math.max(0, Number(montantAttendu) || 0);
    const cibleAnnuelle = montantMensuel * moisEcoules;
    const baremeDefini = montantMensuel > 0;
    return (membres || []).map((membre, index) => {
      const nomFallback = getNomMembre(membre, index);
      let prenom = String(membre?.prenom || membre?.first_name || "").trim();
      let nomFamille = String(membre?.nom || membre?.last_name || "").trim();
      if (!prenom && !nomFamille && nomFallback) {
        const parts = String(nomFallback).trim().split(/\s+/);
        prenom = parts.length > 1 ? parts.slice(0, -1).join(" ") : "";
        nomFamille = parts.length > 1 ? parts.at(-1) : parts[0] || "";
      }
      const nom = `${prenom} ${nomFamille.toUpperCase()}`.trim() || String(nomFallback || `Membre ${index + 1}`);
      const matricule = String(membre?.matricule || membre?.details?.matricule || "").trim()
        || `M-${String(membre?.id || "").slice(0, 8).toUpperCase() || String(index + 1).padStart(4, "0")}`;
      const cotisations = appliquerRectifications(
        sommesParType(historiqueCotisations, membre, nomFallback, annee),
        corrections,
        membre,
      );
      const soldeTotal = appliquerRectifications(
        sommesParType(historiqueCotisations, membre, nomFallback, 0),
        corrections,
        membre,
      ).total;
      const emprunts = (prets || [])
        .filter((pret) => normaliser(pret?.nom_membre ?? pret?.membreNom ?? pret?.member) === normaliser(nomFallback))
        .reduce((total, pret) => total + (Number(pret?.montant ?? pret?.amount) || 0), 0);
      const presenceMembre = (absences || []).filter((item) => {
        const itemId = item?.membreId ?? item?.memberId ?? item?.membre_id ?? item?.member_id;
        if (itemId != null && membre?.id != null) return String(itemId) === String(membre.id);
        return normaliser(item?.nom_membre ?? item?.membreNom ?? item?.nom) === normaliser(nomFallback);
      });
      const dette = baremeDefini ? Math.max(0, cibleAnnuelle - cotisations.mensuelles) : null;
      const avance = baremeDefini ? Math.max(0, cotisations.mensuelles - cibleAnnuelle) : 0;
      const pourcentageDette = baremeDefini
        ? Math.min(100, Math.round(((dette || 0) / cibleAnnuelle) * 100))
        : null;
      const isDemit = ["demissionnaire", "démissionnaire", "demission", "démission", "retired", "resigned"]
        .includes(normaliser(membre?.statut ?? membre?.status));
      const aJour = baremeDefini ? dette === 0 : null;
      const presences = presenceMembre.filter((item) => normaliser(item?.statut ?? item?.type) === "present").length;
      const eligible = baremeDefini && aJour === true && emprunts === 0;
      const echeanceImminente = !isDemit && baremeDefini && dette > 0 && dette <= montantMensuel;
      const status = isDemit
        ? "Démissionnaire"
        : aJour === true
          ? "À jour"
          : echeanceImminente
            ? "Échéance imminente"
            : baremeDefini
              ? "En retard"
              : "Non calculé";
      const rectifications = (corrections || [])
        .filter((correction) => String(correction?.member_id ?? "") === String(membre?.id ?? ""));
      const rectificationTotal = rectifications.reduce((sum, correction) => sum + (Number(correction?.adjustment_amount) || 0), 0);
      const entries = (historiqueCotisations || []).filter((item) => {
        const itemId = item?.membreId ?? item?.memberId ?? item?.member_id ?? item?.membre_id;
        if (itemId != null && membre?.id != null) return String(itemId) === String(membre.id);
        return normaliser(item?.membreNom ?? item?.member ?? item?.nom_membre) === normaliser(nomFallback);
      });
      const months = [...new Set(entries.map((item) => {
        const month = item?.mois ?? item?.month;
        if (month) return String(month);
        const date = item?.encaissementAt ?? item?.date ?? item?.paid_at;
        if (date) {
          const parsed = new Date(date);
          if (!Number.isNaN(parsed.getTime())) return parsed.toLocaleDateString("fr-FR", { month: "short", year: "numeric" });
        }
        return "";
      }).filter(Boolean))];
      const modes = [...new Set(entries.map((item) => {
        const location = normaliser(item?.paymentLocation ?? item?.payment_location);
        if (location === "cash") return "Espèces";
        if (location === "cheque") return "Chèque";
        if (location === "bank") return "Virement";
        const mode = String(item?.mode ?? item?.paymentMethod ?? item?.payment_method ?? "").trim();
        if (mode) return mode;
        return "Non renseigné";
      }))];
      const firstRectification = [...rectifications].sort((a, b) => new Date(a.created_at) - new Date(b.created_at))[0];
      const soldeInitial = firstRectification
        ? Number(firstRectification.before_amount) || 0
        : 0;
      const latestEntryDate = entries
        .map((item) => item?.encaissementAt ?? item?.date ?? item?.paid_at)
        .filter(Boolean)
        .map((date) => new Date(date))
        .filter((date) => !Number.isNaN(date.getTime()))
        .sort((a, b) => b - a)[0];
      const latestCorrectionDate = rectifications
        .map((item) => item?.created_at)
        .filter(Boolean)
        .map((date) => new Date(date))
        .filter((date) => !Number.isNaN(date.getTime()))
        .sort((a, b) => b - a)[0];
      return {
        id: membre?.id ?? `${nom}-${index}`,
        raw: membre,
        nom,
        nomFallback,
        matricule,
        telephone: String(membre?.telephone || membre?.phone || "").trim(),
        email: String(membre?.email || "").trim(),
        statut: status,
        dette,
        aJour,
        echeanceImminente,
        eligible,
        pourcentageDette,
        soldeInitial,
        soldeTotal,
        ...cotisations,
        attendu: cibleAnnuelle,
        avance,
        presences,
        reunions: presenceMembre.length,
        baremeDefini,
        emprunts,
        rectificationTotal,
        rectifications,
        months,
        modes,
        latestEntryDate,
        latestCorrectionDate,
      };
    });
  }, [absences, corrections, getNomMembre, historiqueCotisations, membres, montantAttendu, prets]);

  const isTestMember = (ligne) =>
    [ligne.nom, ligne.nomFallback, ligne.matricule, ligne.raw?.name, ligne.email]
      .map(normaliser)
      .some((value) => value.includes("test") || value.includes("e2e") || value.includes("argn") || value.includes("demonstration"));

  const lignesSansE2E = lignes.filter((ligne) => includeTestE2E || !isTestMember(ligne));
  const lignesVisibles = lignesSansE2E.filter((ligne) => {
    const haystack = normaliser(`${ligne.nom} ${ligne.matricule} ${ligne.telephone} ${ligne.email}`);
    const rechercheNormalisee = normaliser(recherche);
    const libelleSelection = normaliser(`${ligne.nom} (${ligne.matricule})`);
    if (rechercheNormalisee && !haystack.includes(rechercheNormalisee) && !libelleSelection.includes(rechercheNormalisee)) return false;
    if (filtre === "a_jour") return ligne.aJour === true;
    if (filtre === "retard") return ligne.statut === "En retard" || ligne.echeanceImminente;
    if (filtre === "imminent") return ligne.echeanceImminente;
    if (filtre === "demissionnaire") return ligne.statut === "Démissionnaire";
    if (filtre === "eligible") return ligne.eligible === true;
    return true;
  }).sort((a, b) => {
    if (tri === "cotise") return b.total - a.total;
    if (tri === "dette") return (b.dette ?? 0) - (a.dette ?? 0);
    return normaliser(a.nom).localeCompare(normaliser(b.nom));
  });

  useEffect(() => {
    setPageTableau(1);
  }, [recherche, filtre, tri, includeTestE2E]);

  const membresParPage = 10;
  const nombrePages = Math.max(1, Math.ceil(lignesVisibles.length / membresParPage));
  const pageCourante = Math.min(pageTableau, nombrePages);
  const debutPage = (pageCourante - 1) * membresParPage;
  const finPage = Math.min(debutPage + membresParPage, lignesVisibles.length);
  const lignesPage = lignesVisibles.slice(debutPage, finPage);
  const optionsMembres = [...lignesSansE2E]
    .sort((a, b) => normaliser(a.nom).localeCompare(normaliser(b.nom)))
    .map((ligne) => ({ id: ligne.id, label: `${ligne.nom} (${ligne.matricule})` }));

  const lignesDrawer = lignesSansE2E.filter((ligne) => {
    const haystack = normaliser(`${ligne.nom} ${ligne.matricule} ${ligne.telephone} ${ligne.email}`);
    if (drawerRecherche && !haystack.includes(normaliser(drawerRecherche))) return false;
    if (drawerFiltre === "a_jour") return ligne.statut === "À jour";
    if (drawerFiltre === "retard") return ligne.statut === "En retard";
    if (drawerFiltre === "imminent") return ligne.statut === "Échéance imminente";
    if (drawerFiltre === "demissionnaire") return ligne.statut === "Démissionnaire";
    return true;
  });

  const baremeDefini = lignes.length > 0 && lignes.every((line) => line.baremeDefini);
  const detteTotale = lignes.reduce((sum, line) => sum + (line.dette || 0), 0);
  const detteMoyenne = lignes.length ? detteTotale / lignes.length : 0;
  const recouvrement = lignes.reduce((sum, line) => sum + line.mensuelles, 0);
  const aJour = lignes.filter((line) => line.aJour === true).length;
  const enRetard = lignes.filter((line) => line.statut === "En retard").length;
  const enImminent = lignes.filter((line) => line.echeanceImminente).length;
  const enAvance = lignes.filter((line) => line.avance > 0).length;
  const eligibles = lignes.filter((line) => line.eligible).length;
  const recettes = lignes.reduce((sum, line) => sum + line.total, 0);
  const depensesExercice = (depenses || [])
    .filter((item) => !item.date || Number(new Date(item.date).getFullYear()) === new Date().getFullYear())
    .reduce((sum, item) => sum + (Number(item.montant ?? item.amount) || 0), 0);
  const resultat = recettes - depensesExercice;
  const plus = [...lignes].sort((a, b) => b.total - a.total)[0];
  const moins = [...lignes].sort((a, b) => a.total - b.total)[0];
  const tresorerieTotale = Number(soldeCompte) + Number(caisseEspeces) + Number(chequesEnPortefeuille) + Number(soldeEpargne) + Number(caisseActivite);
  const horsCaisseActivite = Number(soldeCompte) + Number(caisseEspeces) + Number(chequesEnPortefeuille) + Number(soldeEpargne);

  const primaryIndicators = [
    { label: "Trésorerie totale", value: formatCompact(tresorerieTotale), exact: formatExact(tresorerieTotale), background: "#ede9fe", color: "#6d28d9" },
    { label: "Compte courant", value: formatCompact(soldeCompte), exact: formatExact(soldeCompte), background: "#dbeafe", color: "#1d4ed8" },
    { label: "Dette à date", value: baremeDefini ? formatCompact(detteTotale) : "Non calculée", exact: baremeDefini ? formatExact(detteTotale) : "Configurez le montant mensuel attendu", background: "#fee2e2", color: "#b91c1c" },
    { label: "Recettes", value: formatCompact(recettes), exact: formatExact(recettes), background: "#dcfce7", color: "#166534" },
    { label: "Dépenses", value: formatCompact(depensesExercice), exact: formatExact(depensesExercice), background: "#ffedd5", color: "#9a3412" },
    { label: "Membres à jour / retard", value: `${aJour} / ${enRetard + enImminent}`, exact: `${aJour} à jour · ${enRetard} en retard · ${enImminent} imminente(s)`, background: "#eff6ff", color: "#1d4ed8" },
  ];

  const detailIndicators = [
    { label: "Caisse espèces", value: formatCompact(caisseEspeces), exact: formatExact(caisseEspeces) },
    { label: "Chèques en portefeuille", value: formatCompact(chequesEnPortefeuille), exact: formatExact(chequesEnPortefeuille) },
    { label: "Compte épargne", value: formatCompact(soldeEpargne), exact: formatExact(soldeEpargne) },
    { label: "Caisse d'activité", value: formatCompact(caisseActivite), exact: formatExact(caisseActivite) },
    { label: "Dette moyenne", value: baremeDefini ? formatCompact(detteMoyenne) : "Non calculée", exact: baremeDefini ? formatExact(detteMoyenne) : "Configurez le montant mensuel attendu" },
    { label: "Cotisations de l'exercice", value: formatCompact(recouvrement), exact: formatExact(recouvrement) },
    { label: "Membres en avance", value: String(enAvance), exact: `${enAvance} membre(s)` },
    { label: "Résultat", value: formatCompact(resultat), exact: formatExact(resultat) },
    { label: "Plus cotisé", value: plus ? `${plus.nom} · ${formatCompact(plus.total)}` : "Aucune donnée", exact: plus ? `${plus.nom} · ${formatExact(plus.total)}` : "Aucune donnée" },
    { label: "Moins cotisé", value: moins ? `${moins.nom} · ${formatCompact(moins.total)}` : "Aucune donnée", exact: moins ? `${moins.nom} · ${formatExact(moins.total)}` : "Aucune donnée" },
    { label: "Éligibles aides", value: String(eligibles), exact: `${eligibles} membre(s)` },
    { label: "Hors caisse d'activité", value: formatCompact(horsCaisseActivite), exact: formatExact(horsCaisseActivite) },
  ];

  const exportSummaryCsv = (visibleOnly = true) => {
    const source = visibleOnly ? lignesVisibles : lignesSansE2E;
    const headers = ["Membre", "Dette à date", "Statut", "Cotisations mensuelles", "Total cotisé", "Action / Observation"];
    const rows = source.map((ligne) => [
      csvCell(ligne.nom),
      csvCell((ligne.dette || 0).toFixed(2).replace(".", ",")),
      csvCell(ligne.statut),
      csvCell(`${(ligne.mensuelles || 0).toFixed(2).replace(".", ",")} / ${formatExact(ligne.attendu || 0)}`),
      csvCell((ligne.total || 0).toFixed(2).replace(".", ",")),
      csvCell("Inspecter"),
    ]);
    const totals = [
      csvCell("TOTAUX"),
      csvCell(detteTotale.toFixed(2).replace(".", ",")),
      csvCell(""),
      csvCell(recouvrement.toFixed(2).replace(".", ",")),
      csvCell(source.reduce((sum, ligne) => sum + (ligne.total || 0), 0).toFixed(2).replace(".", ",")),
      csvCell(""),
    ];
    const content = "\uFEFF" + [headers.map(csvCell).join(";"), ...rows.map((row) => row.join(";")), totals.join(";")].join("\r\n");
    downloadBlob(`muziki-synthese-6-colonnes-${new Date().toISOString().slice(0, 10)}.csv`, content, "text/csv;charset=utf-8");
  };

  const exportCompleteCsv = () => {
    const headers = [
      "Membre", "Matricule", "Contacts", "Solde initial", "Détail mois par mois",
      "Espèces", "Chèque", "Virement", "Avances", "Prêts / aides", "Rectifications",
      "Dates", "Action / Observation",
    ];
    const rows = lignesDrawer.map((ligne) => [
      csvCell(ligne.nom),
      csvCell(ligne.matricule),
      csvCell([ligne.telephone, ligne.email].filter(Boolean).join(" · ") || "Non renseigné"),
      csvCell(ligne.soldeInitial.toFixed(2).replace(".", ",")),
      csvCell(ligne.months.join(" · ") || "Aucun mois"),
      csvCell(ligne.modes.includes("Espèces") ? formatExact(ligne.mensuelles) : "0"),
      csvCell(ligne.modes.includes("Chèque") ? formatExact(ligne.mensuelles) : "0"),
      csvCell(ligne.modes.includes("Virement") ? formatExact(ligne.mensuelles) : "0"),
      csvCell(ligne.avance.toFixed(2).replace(".", ",")),
      csvCell(ligne.emprunts.toFixed(2).replace(".", ",")),
      csvCell(ligne.rectificationTotal.toFixed(2).replace(".", ",")),
      csvCell([
        ligne.latestEntryDate ? ligne.latestEntryDate.toLocaleString("fr-FR") : "",
        ligne.latestCorrectionDate ? `Rectification ${ligne.latestCorrectionDate.toLocaleString("fr-FR")}` : "",
      ].filter(Boolean).join(" · ") || "Aucune date"),
      csvCell("Inspecter"),
    ]);
    const content = "\uFEFF" + [headers.map(csvCell).join(";"), ...rows.map((row) => row.join(";"))].join("\r\n");
    downloadBlob(`muziki-detail-complet-${new Date().toISOString().slice(0, 10)}.csv`, content, "text/csv;charset=utf-8");
  };

  const exportExcel = async () => {
    try {
      const XLSX = await import("xlsx");
      const workbook = XLSX.utils.book_new();
      const moneyFormat = deviseActive === "EUR"
        ? '#,##0.00 [$€-40C]'
        : `#,##0.00 "${deviseActive}"`;
      const summaryHeader = ["Membre", "Dette à date", "Statut", "Cotisations mensuelles", "Total cotisé", "Action / Observation"];
      const summaryRows = lignesSansE2E.map((ligne) => [
        ligne.nom,
        ligne.dette || 0,
        ligne.statut,
        ligne.mensuelles || 0,
        ligne.total || 0,
        "Inspecter",
      ]);
      const totalsRow = [
        "TOTAUX",
        { t: "n", f: `SUM(B2:B${summaryRows.length + 1})`, z: moneyFormat },
        "",
        { t: "n", f: `SUM(D2:D${summaryRows.length + 1})`, z: moneyFormat },
        { t: "n", f: `SUM(E2:E${summaryRows.length + 1})`, z: moneyFormat },
        "",
      ];
      const summarySheet = XLSX.utils.aoa_to_sheet([summaryHeader, ...summaryRows, totalsRow]);
      ["B", "D", "E"].forEach((column) => {
        summaryRows.forEach((_, index) => {
          const cell = summarySheet[`${column}${index + 2}`];
          if (cell) cell.z = moneyFormat;
        });
      });
      summarySheet["!cols"] = [{ wch: 28 }, { wch: 18 }, { wch: 20 }, { wch: 22 }, { wch: 18 }, { wch: 20 }];
      summarySheet["!autofilter"] = { ref: `A1:F${summaryRows.length + 1}` };
      summarySheet["!freeze"] = { xSplit: 0, ySplit: 1 };
      summarySheet["!sheetViews"] = [{ state: "frozen", ySplit: 1 }];
      XLSX.utils.book_append_sheet(workbook, summarySheet, "Synthèse_6_colonnes");

      const detailHeader = [
        "Membre", "Matricule", "Contacts", "Solde initial", "Détail mois par mois",
        "Espèces", "Chèque", "Virement", "Avances", "Prêts / aides", "Rectifications",
        "Dates", "Action / Observation",
      ];
      const detailRows = lignesDrawer.map((ligne) => [
        ligne.nom,
        ligne.matricule,
        [ligne.telephone, ligne.email].filter(Boolean).join(" · ") || "Non renseigné",
        ligne.soldeInitial,
        ligne.months.join(" · ") || "Aucun mois",
        ligne.modes.includes("Espèces") ? ligne.mensuelles : 0,
        ligne.modes.includes("Chèque") ? ligne.mensuelles : 0,
        ligne.modes.includes("Virement") ? ligne.mensuelles : 0,
        ligne.avance,
        ligne.emprunts,
        ligne.rectificationTotal,
        [
          ligne.latestEntryDate ? ligne.latestEntryDate.toLocaleString("fr-FR") : "",
          ligne.latestCorrectionDate ? `Rectification ${ligne.latestCorrectionDate.toLocaleString("fr-FR")}` : "",
        ].filter(Boolean).join(" · ") || "Aucune date",
        "Inspecter",
      ]);
      const detailSheet = XLSX.utils.aoa_to_sheet([detailHeader, ...detailRows]);
      ["D", "F", "G", "H", "I", "J", "K"].forEach((column) => {
        detailRows.forEach((_, index) => {
          const cell = detailSheet[`${column}${index + 2}`];
          if (cell) cell.z = moneyFormat;
        });
      });
      detailSheet["!cols"] = detailHeader.map((_, index) => ({ wch: index === 4 ? 32 : 18 }));
      detailSheet["!autofilter"] = { ref: `A1:M${detailRows.length + 1}` };
      detailSheet["!freeze"] = { xSplit: 2, ySplit: 1 };
      detailSheet["!sheetViews"] = [{ state: "frozen", xSplit: 2, ySplit: 1 }];
      XLSX.utils.book_append_sheet(workbook, detailSheet, "Détail_Complet");
      XLSX.writeFile(workbook, `muziki-financier-${new Date().toISOString().slice(0, 10)}.xlsx`);
    } catch (error) {
      window.alert(`Export Excel indisponible : ${error?.message || "erreur inconnue"}`);
    }
  };

  const champ = {
    padding: "8px 10px",
    borderRadius: 8,
    border: "1px solid #cbd5e1",
    background: "#ffffff",
    color: "#0f172a",
    fontSize: 12,
  };

  return (
    <section
      aria-label="Tableau financier des membres"
      style={{
        marginBottom: 14,
        padding: 12,
        border: "1px solid #cbd5e1",
        borderRadius: 10,
        background: "#ffffff",
        boxSizing: "border-box",
      }}
    >
      <style>{`
        .muziki-finance-primary {
          display: grid;
          grid-template-columns: repeat(6, minmax(0, 1fr));
          gap: 6px;
          margin-bottom: 8px;
        }
        .muziki-finance-primary .muziki-kpi-card {
          min-width: 0;
          border-radius: 8px;
          padding: 7px 6px;
          text-align: center;
          overflow: hidden;
        }
        .muziki-finance-primary .muziki-kpi-label {
          font-size: 11px;
          line-height: 1.15;
          font-weight: 800;
          white-space: nowrap;
          overflow: hidden;
          text-overflow: ellipsis;
        }
        .muziki-finance-primary .muziki-kpi-value {
          min-width: 0;
          margin-top: 3px;
          color: #0f172a;
          font-size: 15px;
          line-height: 1.2;
          font-weight: 900;
          font-variant-numeric: tabular-nums;
          white-space: nowrap;
          overflow: hidden;
          text-overflow: ellipsis;
        }
        .muziki-finance-details {
          display: flex;
          gap: 6px;
          overflow-x: auto;
          margin-bottom: 10px;
          padding-bottom: 2px;
        }
        .muziki-finance-main-table {
          table-layout: fixed;
          width: 100%;
          border-collapse: separate;
          border-spacing: 0;
        }
        .muziki-finance-main-table th,
        .muziki-finance-main-table td {
          box-sizing: border-box;
          min-width: 0;
        }
        .muziki-finance-actions {
          display: flex;
          gap: 4px;
          flex-wrap: nowrap;
          justify-content: center;
          align-items: center;
          width: 100%;
          min-width: 0;
        }
        .muziki-finance-actions select {
          box-sizing: border-box;
          width: 70px;
          min-width: 70px;
          max-width: 100%;
        }
        @media (max-width: 700px) {
          .muziki-finance-primary {
            display: grid;
            grid-template-columns: repeat(2, minmax(0, 1fr));
          }
          .muziki-finance-main-table,
          .muziki-finance-main-table tbody {
            display: block;
            width: 100%;
          }
          .muziki-finance-main-table colgroup,
          .muziki-finance-main-table thead {
            display: none;
          }
          .muziki-finance-main-table tbody {
            display: grid;
            gap: 8px;
          }
          .muziki-finance-main-table tr {
            display: grid;
            grid-template-columns: repeat(2, minmax(0, 1fr));
            width: 100%;
            border: 1px solid #cbd5e1;
            border-radius: 10px;
            overflow: hidden;
            background: #fff;
          }
          .muziki-finance-main-table td {
            display: flex;
            min-width: 0;
            flex-direction: column;
            gap: 3px;
            border: 0;
            border-bottom: 1px solid #e2e8f0;
            border-right: 1px solid #e2e8f0;
            padding: 8px !important;
            white-space: normal !important;
          }
          .muziki-finance-main-table td::before {
            content: attr(data-label);
            color: #64748b;
            font-size: 10px;
            font-weight: 800;
          }
          .muziki-finance-main-table td:first-child,
          .muziki-finance-main-table td:last-child {
            grid-column: 1 / -1;
            border-right: 0;
          }
        }
      `}</style>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8, flexWrap: "wrap", marginBottom: 8 }}>
        <div>
          <h3 style={{ margin: 0, color: "#0f172a", fontSize: 16 }}>Situation financière des membres</h3>
          <p style={{ margin: "3px 0 0", color: "#64748b", fontSize: 11 }}>
            Montant attendu mensuel : {montantAttendu > 0 ? formatExact(montantAttendu) : "Non configuré"}
          </p>
        </div>
        <div style={{ display: "flex", gap: 7, flexWrap: "wrap" }}>
          <button type="button" onClick={() => setDrawerOpen(true)} style={{ padding: "8px 11px", borderRadius: 8, border: "1px solid #0f766e", background: "#0f766e", color: "#ffffff", fontWeight: 800, cursor: "pointer" }}>
            Tableau complet (toutes colonnes)
          </button>
          <button type="button" onClick={() => exportSummaryCsv(true)} style={{ padding: "8px 11px", borderRadius: 8, border: "1px solid #2563eb", background: "#eff6ff", color: "#1d4ed8", fontWeight: 800, cursor: "pointer" }}>
            CSV Synthèse
          </button>
        </div>
      </div>

      <div className="muziki-finance-primary" aria-label="Indicateurs financiers principaux">
        {primaryIndicators.map((indicator) => (
          <div className="muziki-kpi-card" key={indicator.label} title={indicator.exact} style={{ background: indicator.background, border: "1px solid #e2e8f0" }}>
            <div className="muziki-kpi-label" title={indicator.label} style={{ color: indicator.color }}>{indicator.label}</div>
            <div className="muziki-kpi-value" title={indicator.exact}>{indicator.value}</div>
          </div>
        ))}
      </div>

      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8, marginBottom: 6 }}>
        <button type="button" onClick={() => setDetailsExpanded((value) => !value)} aria-expanded={detailsExpanded} style={{ border: "1px solid #cbd5e1", background: "#f8fafc", color: "#334155", borderRadius: 8, padding: "7px 9px", fontSize: 12, fontWeight: 800, cursor: "pointer" }}>
          {detailsExpanded ? "Masquer les détails" : "Détails des comptes (12)"}
        </button>
        <label style={{ display: "flex", alignItems: "center", gap: 6, color: "#64748b", fontSize: 11 }}>
          <input type="checkbox" checked={includeTestE2E} onChange={(event) => setIncludeTestE2E(event.target.checked)} />
          Inclure test E2E
        </label>
      </div>
      {detailsExpanded && (
        <div className="muziki-finance-details" aria-label="Détails financiers secondaires">
          {detailIndicators.map((indicator) => (
            <div key={indicator.label} title={indicator.exact} style={{ flex: "0 0 150px", background: "#f8fafc", borderRadius: 8, border: "1px solid #e2e8f0", padding: "6px 7px" }}>
              <div style={{ color: "#64748b", fontSize: 11, lineHeight: 1.15, fontWeight: 800 }}>{indicator.label}</div>
              <div style={{ color: "#0f172a", fontSize: 14, lineHeight: 1.2, fontWeight: 900, marginTop: 3, fontVariantNumeric: "tabular-nums", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{indicator.value}</div>
            </div>
          ))}
        </div>
      )}

      <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 8 }}>
        <input
          type="search"
          list="muziki-membres-searchable"
          value={recherche}
          onChange={(event) => setRecherche(event.target.value === "Tous les membres" ? "" : event.target.value)}
          placeholder="Tous les membres"
          aria-label="Rechercher ou sélectionner un membre"
          autoComplete="off"
          style={{ ...champ, flex: "1 1 260px", minWidth: 0 }}
        />
        <datalist id="muziki-membres-searchable">
          <option value="Tous les membres" />
          {optionsMembres.map((option) => <option key={option.id} value={option.label} />)}
        </datalist>
        <select value={filtre} onChange={(event) => setFiltre(event.target.value)} style={champ} aria-label="Filtrer la situation financière">
          <option value="tous">Tous les membres</option>
          <option value="a_jour">À jour</option>
          <option value="imminent">Échéance imminente</option>
          <option value="retard">En retard</option>
          <option value="demissionnaire">Démissionnaires</option>
          <option value="eligible">Éligibles aux aides</option>
        </select>
        <select value={tri} onChange={(event) => setTri(event.target.value)} style={champ} aria-label="Trier les membres">
          <option value="nom">Trier par nom</option>
          <option value="cotise">Trier par cotisations</option>
          <option value="dette">Trier par dette</option>
        </select>
      </div>

      <div style={{ border: "1px solid #cbd5e1", borderRadius: 8, overflow: "hidden" }}>
        <table className="muziki-finance-main-table" style={{ fontSize: 12, color: "#1e293b" }}>
          <colgroup>
            <col style={{ width: "20%" }} />
            <col style={{ width: "15%" }} />
            <col style={{ width: "17%" }} />
            <col style={{ width: "18%" }} />
            <col style={{ width: "14%" }} />
            <col style={{ width: "16%" }} />
          </colgroup>
          <thead>
            <tr style={{ background: "#e2e8f0" }}>
              {["Membre", "Dette à date", "Statut", "Cotisations mensuelles", "Total cotisé", "Action"].map((header, index) => (
                <th key={header} scope="col" style={{ padding: "8px 7px", borderBottom: "1px solid #cbd5e1", textAlign: index === 1 || index === 3 || index === 4 ? "right" : "left", whiteSpace: "normal", fontWeight: 800, fontSize: 11 }}>
                  {header}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {lignesPage.length === 0 && (
              <tr><td colSpan={6} data-label="Résultat" style={{ padding: 20, textAlign: "center", color: "#64748b" }}>Aucun membre correspondant.</td></tr>
            )}
            {lignesPage.map((ligne, index) => (
              <tr key={ligne.id} style={{ background: (debutPage + index) % 2 ? "#f8fafc" : "#ffffff" }}>
                <td data-label="Membre" style={{ padding: "8px 7px", borderBottom: "1px solid #e2e8f0", fontWeight: 800, minWidth: 0 }}>
                  <div style={{ overflowWrap: "anywhere" }}>{ligne.nom}</div>
                  <div style={{ marginTop: 2, width: "fit-content", maxWidth: "100%", border: "1px solid #cbd5e1", borderRadius: 999, padding: "1px 5px", color: "#64748b", fontSize: 9, fontWeight: 700, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{ligne.matricule}</div>
                </td>
                <td data-label="Dette à date" title={ligne.baremeDefini ? `Attendu : ${formatExact(ligne.attendu)} · Réglé : ${formatExact(ligne.mensuelles)}` : "Montant mensuel non configuré"} style={{ padding: "8px 7px", borderBottom: "1px solid #e2e8f0", textAlign: "right", color: (ligne.dette || 0) > 0 ? "#b91c1c" : "#047857", fontWeight: 800, fontVariantNumeric: "tabular-nums", whiteSpace: "nowrap" }}>
                  {ligne.baremeDefini ? formatExact(ligne.dette) : "Non calculée"}
                </td>
                <td data-label="Statut" style={{ padding: "8px 7px", borderBottom: "1px solid #e2e8f0" }}>
                  <span title={ligne.statut} style={{ display: "inline-flex", alignItems: "center", gap: 5, maxWidth: "100%", borderRadius: 999, padding: "3px 7px", fontWeight: 800, fontSize: 10, whiteSpace: "nowrap", background: ligne.statut === "À jour" ? "#dcfce7" : ligne.statut === "Échéance imminente" ? "#fef3c7" : ligne.statut === "Démissionnaire" ? "#e2e8f0" : ligne.statut === "En retard" ? "#fee2e2" : "#f1f5f9", color: ligne.statut === "À jour" ? "#166534" : ligne.statut === "Échéance imminente" ? "#92400e" : ligne.statut === "Démissionnaire" ? "#475569" : ligne.statut === "En retard" ? "#991b1b" : "#64748b" }}>
                    <span aria-hidden="true" style={{ width: 7, height: 7, flex: "0 0 7px", borderRadius: "50%", background: ligne.statut === "À jour" ? "#22c55e" : ligne.statut === "Échéance imminente" ? "#f59e0b" : ligne.statut === "Démissionnaire" ? "#64748b" : "#dc2626" }} />
                    {ligne.statut === "Échéance imminente" ? "Échéance imminente" : ligne.statut}
                  </span>
                </td>
                <td data-label="Cotisations mensuelles" style={{ padding: "8px 7px", borderBottom: "1px solid #e2e8f0", textAlign: "right", fontVariantNumeric: "tabular-nums", whiteSpace: "nowrap" }}>
                  {formatExact(ligne.mensuelles)} <span style={{ color: "#64748b" }}>/{formatExact(ligne.attendu || 0)}</span>
                </td>
                <td data-label="Total cotisé" title={formatExact(ligne.total)} style={{ padding: "8px 7px", borderBottom: "1px solid #e2e8f0", textAlign: "right", fontWeight: 800, fontVariantNumeric: "tabular-nums", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{formatExact(ligne.total)}</td>
                <td data-label="Action" style={{ padding: "8px 5px", borderBottom: "1px solid #e2e8f0", textAlign: "center", overflow: "hidden" }}>
                  <div className="muziki-finance-actions">
                    <button type="button" onClick={() => setDrawerOpen(true)} style={{ border: "1px solid #0f766e", borderRadius: 7, background: "#f0fdfa", color: "#0f766e", fontWeight: 800, padding: "5px 6px", cursor: "pointer", whiteSpace: "nowrap" }}>Inspecter</button>
                    {role === "tresorier" && (onEncaisser || onRectifierSolde) && (
                      <select
                        aria-label={`Plus d'actions pour ${ligne.nom}`}
                        value=""
                        onChange={(event) => {
                          const action = event.target.value;
                          event.target.value = "";
                          if (action === "encaisser") onEncaisser?.(ligne.raw);
                          if (action === "rectifier") onRectifierSolde?.(ligne);
                        }}
                        style={{ height: 28, border: "1px solid #94a3b8", borderRadius: 7, background: "#f8fafc", color: "#334155", cursor: "pointer", fontWeight: 800, padding: "0 4px" }}
                      >
                        <option value="" disabled>Actions</option>
                        {onEncaisser && <option value="encaisser">Encaisser</option>}
                        {onRectifierSolde && <option value="rectifier">Rectifier</option>}
                      </select>
                    )}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="muziki-finance-pagination" aria-label="Pagination des membres" style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8, flexWrap: "wrap", marginTop: 8 }}>
        <span style={{ color: "#64748b", fontSize: 11 }}>Affichage {lignesVisibles.length ? debutPage + 1 : 0}–{finPage} sur {lignesVisibles.length} membres</span>
        <div style={{ display: "flex", alignItems: "center", gap: 4, flexWrap: "wrap", justifyContent: "flex-end" }}>
          <button type="button" onClick={() => setPageTableau(Math.max(1, pageCourante - 1))} disabled={pageCourante <= 1} style={{ ...champ, padding: "6px 9px", cursor: pageCourante <= 1 ? "not-allowed" : "pointer", opacity: pageCourante <= 1 ? 0.5 : 1 }}>Précédent</button>
          {Array.from({ length: nombrePages }, (_, index) => index + 1).map((page) => (
            <button key={page} type="button" onClick={() => setPageTableau(page)} aria-current={page === pageCourante ? "page" : undefined} style={{ ...champ, minWidth: 30, padding: "6px 8px", cursor: "pointer", background: page === pageCourante ? "#0f766e" : "#ffffff", color: page === pageCourante ? "#ffffff" : "#334155", borderColor: page === pageCourante ? "#0f766e" : "#cbd5e1", fontWeight: 800 }}>{page}</button>
          ))}
          <button type="button" onClick={() => setPageTableau(Math.min(nombrePages, pageCourante + 1))} disabled={pageCourante >= nombrePages} style={{ ...champ, padding: "6px 9px", cursor: pageCourante >= nombrePages ? "not-allowed" : "pointer", opacity: pageCourante >= nombrePages ? 0.5 : 1 }}>Suivant</button>
        </div>
      </div>

      {drawerOpen && (
        <div role="presentation" onMouseDown={(event) => event.target === event.currentTarget && setDrawerOpen(false)} style={{ position: "fixed", inset: 0, zIndex: 10000, background: "rgba(15,23,42,.38)", display: "flex", justifyContent: "flex-end" }}>
          <aside role="dialog" aria-modal="true" aria-label="Tableau financier complet" style={{ width: "min(1120px, 96vw)", height: "100vh", background: "#ffffff", boxShadow: "-18px 0 48px rgba(15,23,42,.28)", boxSizing: "border-box", padding: 14, overflow: "hidden", display: "flex", flexDirection: "column" }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, marginBottom: 10 }}>
              <div>
                <h2 style={{ margin: 0, color: "#0f172a", fontSize: 18 }}>Tableau financier complet</h2>
                <p style={{ margin: "3px 0 0", color: "#64748b", fontSize: 11 }}>Tous les détails financiers, paiements et rectifications</p>
              </div>
              <button type="button" onClick={() => setDrawerOpen(false)} aria-label="Fermer le tableau complet" style={{ border: "1px solid #cbd5e1", background: "#f8fafc", color: "#334155", borderRadius: 999, width: 36, height: 36, cursor: "pointer", fontWeight: 900 }}>×</button>
            </div>
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 8 }}>
              <input type="search" value={drawerRecherche} onChange={(event) => setDrawerRecherche(event.target.value)} placeholder="Rechercher membre, matricule, contact..." style={{ ...champ, flex: "1 1 220px" }} />
              <select value={drawerFiltre} onChange={(event) => setDrawerFiltre(event.target.value)} style={champ}>
                <option value="tous">Tous les statuts</option>
                <option value="a_jour">À jour</option>
                <option value="imminent">Échéance imminente</option>
                <option value="retard">En retard</option>
                <option value="demissionnaire">Démissionnaire</option>
              </select>
              <label style={{ display: "flex", alignItems: "center", gap: 6, color: "#64748b", fontSize: 11 }}>
                <input type="checkbox" checked={includeTestE2E} onChange={(event) => setIncludeTestE2E(event.target.checked)} />
                Inclure test E2E
              </label>
              <button type="button" onClick={exportCompleteCsv} style={{ ...champ, background: "#eff6ff", color: "#1d4ed8", fontWeight: 800, cursor: "pointer" }}>CSV Complet</button>
              <button type="button" onClick={exportExcel} style={{ ...champ, background: "#ecfdf5", color: "#047857", fontWeight: 800, cursor: "pointer" }}>Exporter Excel (.xlsx)</button>
            </div>
            <div style={{ overflow: "auto", flex: 1, border: "1px solid #cbd5e1", borderRadius: 8 }}>
              <table style={{ width: "100%", minWidth: 1500, borderCollapse: "separate", borderSpacing: 0, fontSize: 11, color: "#1e293b" }}>
                <thead>
                  <tr>
                    {["Membre", "Matricule", "Contacts", "Solde initial", "Détail mois par mois", "Espèces", "Chèque", "Virement", "Avances", "Prêts / aides", "Rectifications", "Dates", "Action"].map((header) => (
                      <th key={header} scope="col" style={{ position: "sticky", top: 0, zIndex: 2, padding: "9px 8px", border: "1px solid #cbd5e1", background: "#e2e8f0", whiteSpace: "nowrap", textAlign: header === "Membre" || header === "Matricule" || header === "Contacts" || header === "Détail mois par mois" || header === "Dates" ? "left" : "right" }}>{header}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {lignesDrawer.length === 0 && (
                    <tr><td colSpan={13} style={{ padding: 24, textAlign: "center", color: "#64748b" }}>Aucun membre correspondant.</td></tr>
                  )}
                  {lignesDrawer.map((ligne, index) => (
                    <tr key={ligne.id} style={{ background: index % 2 ? "#f8fafc" : "#ffffff" }}>
                      <td style={{ padding: "8px", border: "1px solid #e2e8f0", fontWeight: 800, whiteSpace: "nowrap" }}>{ligne.nom}</td>
                      <td style={{ padding: "8px", border: "1px solid #e2e8f0", whiteSpace: "nowrap" }}>{ligne.matricule}</td>
                      <td style={{ padding: "8px", border: "1px solid #e2e8f0", whiteSpace: "nowrap" }}>{ligne.telephone || "—"} · {ligne.email || "—"}</td>
                      <td style={{ padding: "8px", border: "1px solid #e2e8f0", textAlign: "right", fontVariantNumeric: "tabular-nums", whiteSpace: "nowrap" }}>{formatExact(ligne.soldeInitial)}</td>
                      <td style={{ padding: "8px", border: "1px solid #e2e8f0", whiteSpace: "nowrap" }}>{ligne.months.join(" · ") || "Aucun mois"}</td>
                      <td style={{ padding: "8px", border: "1px solid #e2e8f0", textAlign: "right", fontVariantNumeric: "tabular-nums", whiteSpace: "nowrap" }}>{ligne.modes.includes("Espèces") ? formatExact(ligne.mensuelles) : "0"}</td>
                      <td style={{ padding: "8px", border: "1px solid #e2e8f0", textAlign: "right", fontVariantNumeric: "tabular-nums", whiteSpace: "nowrap" }}>{ligne.modes.includes("Chèque") ? formatExact(ligne.mensuelles) : "0"}</td>
                      <td style={{ padding: "8px", border: "1px solid #e2e8f0", textAlign: "right", fontVariantNumeric: "tabular-nums", whiteSpace: "nowrap" }}>{ligne.modes.includes("Virement") ? formatExact(ligne.mensuelles) : "0"}</td>
                      <td style={{ padding: "8px", border: "1px solid #e2e8f0", textAlign: "right", fontVariantNumeric: "tabular-nums", whiteSpace: "nowrap" }}>{formatExact(ligne.avance)}</td>
                      <td style={{ padding: "8px", border: "1px solid #e2e8f0", textAlign: "right", fontVariantNumeric: "tabular-nums", whiteSpace: "nowrap" }}>{formatExact(ligne.emprunts)}</td>
                      <td style={{ padding: "8px", border: "1px solid #e2e8f0", textAlign: "right", fontVariantNumeric: "tabular-nums", whiteSpace: "nowrap" }}>{formatExact(ligne.rectificationTotal)}</td>
                      <td style={{ padding: "8px", border: "1px solid #e2e8f0", whiteSpace: "nowrap" }}>
                        {ligne.latestEntryDate ? ligne.latestEntryDate.toLocaleString("fr-FR") : "Aucun paiement"}
                        {ligne.latestCorrectionDate ? ` · Rectification ${ligne.latestCorrectionDate.toLocaleString("fr-FR")}` : ""}
                      </td>
                      <td style={{ padding: "8px", border: "1px solid #e2e8f0", whiteSpace: "nowrap" }}>
                        {role === "tresorier" && onEncaisser && (
                          <button type="button" onClick={() => onEncaisser(ligne.raw)} style={{ border: "1px solid #047857", borderRadius: 7, background: "#ecfdf5", color: "#047857", fontWeight: 800, padding: "5px 7px", cursor: "pointer", marginRight: 5 }}>Encaisser</button>
                        )}
                        {role === "tresorier" && onRectifierSolde && (
                          <button type="button" onClick={() => onRectifierSolde(ligne)} style={{ border: "1px solid #b45309", borderRadius: 7, background: "#fffbeb", color: "#92400e", fontWeight: 800, padding: "5px 7px", cursor: "pointer" }}>Rectifier</button>
                        )}
                        {role !== "tresorier" && <span style={{ color: "#64748b" }}>Consultation</span>}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </aside>
        </div>
      )}
    </section>
  );
}
