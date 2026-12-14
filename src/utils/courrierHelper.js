import { resolveMuzikiLogoSrc, getExternalEmailLogoUrl } from "./logoHelper.js";
import { normaliserDeviseMonetaire } from "./currency.js";

export const DEFAULT_BRAND_THEME = {
  primaryColor: "#1d4ed8",
  secondaryColor: "#0f766e",
  softBgColor: "#eff6ff",
  borderColor: "#bfdbfe",
  textColor: "#0f172a"
};

function cleanText(value, fallback = "") {
  if (typeof value !== "string") return fallback;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : fallback;
}

export function resolveAssociationTheme(association = {}) {
  const safeAsso = association && typeof association === "object" ? association : {};
  const primary = cleanText(
    safeAsso.brandColor || safeAsso.primaryColor,
    DEFAULT_BRAND_THEME.primaryColor
  );
  const secondary = cleanText(
    safeAsso.secondaryColor,
    DEFAULT_BRAND_THEME.secondaryColor
  );

  return {
    primaryColor: primary,
    secondaryColor: secondary,
    softBgColor: cleanText(safeAsso.softBgColor, DEFAULT_BRAND_THEME.softBgColor),
    borderColor: cleanText(safeAsso.borderColor, DEFAULT_BRAND_THEME.borderColor),
    textColor: DEFAULT_BRAND_THEME.textColor
  };
}

export function getCourrierHeaderData(association = {}, options = {}) {
  const safeAsso = association && typeof association === "object" ? association : {};
  const safeOpts = options && typeof options === "object" ? options : {};
  const assoName = cleanText(safeAsso.nom || safeAsso.name, "Association Muziki");
  const treasurerName = cleanText(
    safeOpts.treasurerName || safeAsso.tresorier || safeAsso.treasurerName,
    "Le Trésorier"
  );
  const rawLogo = safeAsso.logoUrl || safeAsso.logo_url || "";
  const logoSrc = safeOpts.externalEmail
    ? getExternalEmailLogoUrl(safeOpts.appUrl, rawLogo)
    : resolveMuzikiLogoSrc(rawLogo);
  const theme = resolveAssociationTheme(safeAsso);

  return {
    assoName,
    treasurerName,
    logoSrc,
    theme
  };
}

// Modele 1 : Courrier / Bilan convivial (tutoiement, Cher membre [Prénom], signature tresorier)
export function buildConvivialBilanMessage(member = {}, association = {}, meta = {}) {
  const safeMember = member && typeof member === "object" ? member : {};
  const safeAsso = association && typeof association === "object" ? association : {};
  const safeMeta = meta && typeof meta === "object" ? meta : {};
  const firstName = cleanText(safeMember.prenom || safeMember.firstName, "membre");
  const phone = cleanText(safeMember.telephone || safeMember.phone, "");
  const address = cleanText(safeMember.adresse || safeMember.address, "");
  const refCode = cleanText(safeMeta.ref || safeMeta.reference, "BILAN");
  const stopDate = cleanText(safeMeta.dateLabel, "");

  const yearNum = Number(safeMeta.yearTotal ?? 0);
  const generalNum = Number(safeMeta.generalTotal ?? 0);
  const yearTotal = Number.isFinite(yearNum) ? yearNum.toFixed(2) : "0.00";
  const generalTotal = Number.isFinite(generalNum) ? generalNum.toFixed(2) : "0.00";
  const yearLabel = cleanText(safeMeta.yearLabel, "2026");
  const currency = normaliserDeviseMonetaire(
    safeMeta.currency || safeMeta.devise || safeAsso.currency || safeAsso.devise,
    "EUR",
  );

  const header = getCourrierHeaderData(association, safeMeta);
  const contactLine = [phone, address].filter(Boolean).join(" - ");

  const rawLines = [
    `${header.assoName} (${refCode})`,
    stopDate ? `Situation arrêtée au ${stopDate}` : "",
    "",
    `Cher membre ${firstName},`,
    "",
    "Je te partage ton point de situation à jour auprès de la trésorerie :",
    `- Total versé (${yearLabel}) : ${yearTotal} ${currency}`,
    `- Cumul général : ${generalTotal} ${currency}`,
    contactLine ? `- Coordonnées enregistrées : ${contactLine}` : "",
    "",
    "Si tu as la moindre question ou un ajustement à signaler, fais-moi signe directement. Merci beaucoup pour ta participation et ta confiance !",
    "",
    "Bien à toi,",
    header.treasurerName,
    `Trésorier - ${header.assoName}`
  ];

  const text = rawLines
    .filter((line, idx, arr) => !(line === "" && arr[idx - 1] === ""))
    .join("\n")
    .trim();

  return {
    text,
    header
  };
}

// Modele 2 : Bienvenue abonne professionnel avec tutoiement
export function buildWelcomeSubscriberMessage(member = {}, association = {}, options = {}) {
  const safeMember = member && typeof member === "object" ? member : {};
  const firstName = cleanText(safeMember.prenom || safeMember.firstName, "membre");
  const header = getCourrierHeaderData(association, options);

  const text = [
    `${header.assoName} - Confirmation d'adhésion`,
    "",
    `Cher membre ${firstName},`,
    "",
    `Je te souhaite la bienvenue au sein de ${header.assoName}. Ton inscription est désormais active, et je me réjouis de te compter parmi nos membres.`,
    "",
    "Tu peux dès à présent suivre ton dossier, consulter les informations de l'association et gérer tes cotisations en toute clarté. Si tu as la moindre question sur ta situation ou ton compte, n'hésite pas à revenir vers moi directement.",
    "",
    "Je te remercie pour ta confiance et ton engagement.",
    "",
    "Bien cordialement,",
    header.treasurerName,
    `Trésorier - ${header.assoName}`
  ].join("\n");

  return {
    text,
    header
  };
}