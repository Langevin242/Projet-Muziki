import PDFDocument from "pdfkit";

export const NOTICE_PDF_FILENAME = "Notice_Utilisation_Muziki.pdf";
export const SUBSCRIPTION_AMOUNT_CENTS = 799;
export const SUBSCRIPTION_CURRENCY = "eur";
export const SUBSCRIPTION_INTERVAL = "month";
export const SUBSCRIPTION_PRICE_LABEL = "7,99 € / mois";
export const BANK_PARTNER_PACK_LABEL = "Pack partenaire banque : 10 abonnements à 2 000 € / an";

export function generateNoticePdf() {
  return new Promise((resolve, reject) => {
    const chunks = [];
    const doc = new PDFDocument({
      size: "A4",
      margins: { top: 50, bottom: 50, left: 54, right: 54 },
      info: {
        Title: "Notice d'utilisation — Muziki",
        Author: "Kembela BIHEMI — EI",
        Subject: "Notice d'utilisation de l'application Muziki",
        Creator: "Muziki",
      },
    });

    doc.on("data", (chunk) => chunks.push(chunk));
    doc.on("end", () => resolve(Buffer.concat(chunks)));
    doc.on("error", reject);

    doc.font("Helvetica-Bold").fontSize(20).fillColor("#1d4ed8")
      .text("Notice d'utilisation — Muziki", { align: "center" });
    doc.moveDown(0.35);
    doc.font("Helvetica").fontSize(11).fillColor("#475569")
      .text('« La clarté qui rassemble, la trace qui rassure. »', { align: "center" });
    doc.moveDown(1);

    doc.font("Helvetica-Bold").fontSize(14).fillColor("#0f172a")
      .text("1. Présentation générale");
    doc.font("Helvetica").fontSize(10.5).fillColor("#334155");
    doc.text(
      "Muziki est une application autonome de gestion associative. Elle centralise les informations des membres, "
      + "les cotisations, la trésorerie, les documents, les réunions, les messages internes et le suivi administratif.",
    );
    doc.moveDown(0.7);
    doc.text("L'objectif est de fournir une vue claire des activités de l'association tout en conservant une trace vérifiable des décisions et opérations.");

    doc.moveDown(0.8);
    doc.font("Helvetica-Bold").fontSize(14).fillColor("#0f172a")
      .text("2. Démarrage et configuration de l'association");
    doc.font("Helvetica").fontSize(10.5).fillColor("#334155");
    [
      "- Connectez-vous avec le compte président créé lors de l'inscription.",
      "- Ouvrez Paramètres dans le menu Président.",
      "- Renseignez le nom, les coordonnées, la devise, le pays et les informations utiles de l'association.",
      "- Configurez les membres du bureau, leurs rôles et leurs accès.",
      "- Vérifiez régulièrement les tableaux de bord, les cotisations et les soldes avant toute opération.",
    ].forEach((line) => doc.text(line));

    doc.moveDown(0.8);
    doc.font("Helvetica-Bold").fontSize(14).fillColor("#0f172a")
      .text("3. Sécurité des mots de passe");
    doc.font("Helvetica").fontSize(10.5).fillColor("#334155");
    doc.text("Chaque mot de passe doit contenir au moins 7 caractères et respecter toutes les règles suivantes :");
    [
      "- 7 caractères minimum.",
      "- 1 lettre majuscule.",
      "- 1 chiffre.",
      "- 1 caractère spécial.",
    ].forEach((line) => doc.text(line));
    doc.text("Utilisez un mot de passe unique, ne le partagez pas et clôturez la session sur un appareil partagé.");

    doc.moveDown(0.8);
    doc.font("Helvetica-Bold").fontSize(14).fillColor("#0f172a")
      .text("4. Cycle d'abonnement");
    doc.font("Helvetica").fontSize(10.5).fillColor("#334155");
    [
      "- 30 jours d'essai gratuit après l'activation du compte.",
      `- Tarif de référence après l'essai : ${SUBSCRIPTION_PRICE_LABEL}.`,
      "- Du jour J+1 au jour J+7 : période de grâce permettant de régulariser l'abonnement.",
      "- Au-delà du jour J+7 : mode consultation uniquement. Les modifications d'écriture restent bloquées jusqu'à régularisation.",
      `- ${BANK_PARTNER_PACK_LABEL}.`,
      "- Le modèle autonome de l'application reste disponible à 0 €.",
    ].forEach((line) => doc.text(line));

    doc.moveDown(0.8);
    doc.font("Helvetica-Bold").fontSize(14).fillColor("#0f172a")
      .text("5. Les quatre rôles");
    doc.font("Helvetica").fontSize(10.5).fillColor("#334155");
    doc.font("Helvetica-Bold").text("Président");
    doc.font("Helvetica").text(
      "Pilote l'association, consulte les tableaux de bord, participe aux orientations, configure les informations générales "
      + "et gère les membres du bureau ainsi que leurs rôles.",
    );
    doc.moveDown(0.35);
    doc.font("Helvetica-Bold").text("Trésorier");
    doc.font("Helvetica").text(
      "Gère les cotisations, encaissements, dépenses, prêts, soldes, rejets de chèques, dépôts et justificatifs financiers.",
    );
    doc.moveDown(0.35);
    doc.font("Helvetica-Bold").text("Secrétaire");
    doc.font("Helvetica").text(
      "Centralise les membres, convocations, réunions, comptes rendus, courriers, documents administratifs et activités de suivi.",
    );
    doc.moveDown(0.35);
    doc.font("Helvetica-Bold").text("Membre");
    doc.font("Helvetica").text(
      "Consulte les informations qui lui sont autorisées, suit son état financier, consulte les documents et utilise les demandes "
      + "de communication prévues par l'association.",
    );

    doc.moveDown(0.8);
    doc.font("Helvetica-Bold").fontSize(14).fillColor("#0f172a")
      .text("6. Sauvegardes et support");
    doc.font("Helvetica").fontSize(10.5).fillColor("#334155");
    doc.text(
      "Effectuez régulièrement des sauvegardes au format JSON ou CSV, puis conservez-les dans un emplacement sécurisé. "
      + "Les exports permettent de conserver une copie lisible des données et facilitent les audits internes.",
    );
    doc.moveDown(0.45);
    doc.text(
      "Le support intégré est disponible depuis Aide et Support : FAQ, messagerie, chat et contact avec le bureau ou l'assistance."
    );

    doc.moveDown(1);
    doc.font("Helvetica-Bold").fontSize(12).fillColor("#0f172a")
      .text("Mentions légales");
    doc.font("Helvetica").fontSize(10).fillColor("#334155");
    doc.text("Éditeur : Kembela BIHEMI");
    doc.text("Statut : Entrepreneur Individuel (EI)");
    doc.text("SIRET : 133 912 618 00013");
    doc.text("Contact professionnel : langevincom@gmail.com");

    const range = doc.bufferedPageRange();
    for (let pageIndex = range.start; pageIndex < range.start + range.count; pageIndex += 1) {
      doc.switchToPage(pageIndex);
      doc.font("Helvetica").fontSize(8).fillColor("#64748b");
      doc.text(
        "Muziki — Notice d'utilisation gratuite | Kembela BIHEMI — EI | SIRET : 133 912 618 00013",
        54,
        807,
        { align: "center", width: 487 },
      );
      doc.text(String(pageIndex + 1), 54, 821, { align: "right", width: 487 });
    }

    doc.end();
  });
}
