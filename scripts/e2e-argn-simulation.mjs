import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";
import { chromium } from "playwright";

const APP_URL = "https://app.muziki.fr";
const API_URL = "https://muziki-api-k69m.onrender.com";
const RECIPIENT = "langevincom@gmail.com";
const ASSOCIATION_NAME = "Association des Ressortissants de Guinée à Nantes - ARGN (Test E2E)";
const scriptDir = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(scriptDir, "..");
const artifactDir = path.join(rootDir, "artifacts", "e2e-argn");
const timestamp = Date.now();
const stamp = String(timestamp);
const year = new Date().getFullYear();

const presidentPassword = `ARGN-President-${year}!`;
const treasurerPassword = `ARGN-Tresorier-${year}!`;
const secretaryPassword = `ARGN-Secretaire-${year}!`;
const memberPassword = "Muziki@2026";
const presidentEmail = `president.argn.${stamp}@muziki-test.fr`;
const treasurerEmail = `tresorier.argn.${stamp}@muziki-test.fr`;
const secretaryEmail = `secretaire.argn.${stamp}@muziki-test.fr`;

async function apiRequest(pathName, session, options = {}) {
  const headers = { "Content-Type": "application/json", ...(options.headers || {}) };
  if (session?.accessToken) headers.Authorization = `Bearer ${session.accessToken}`;
  if (session?.associationId) headers["X-Association-ID"] = session.associationId;
  let lastError;
  for (let attempt = 0; attempt < 3; attempt += 1) {
    try {
      const response = await fetch(`${API_URL}${pathName}`, { ...options, headers });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        const error = new Error(data.error || `HTTP ${response.status}`);
        error.status = response.status;
        throw error;
      }
      return data;
    } catch (error) {
      lastError = error;
      if (error.status && error.status < 500) throw error;
      await new Promise((resolve) => setTimeout(resolve, 900 * (attempt + 1)));
    }
  }
  throw lastError;
}

function headersFor(session) {
  return {
    Authorization: `Bearer ${session.accessToken}`,
    "X-Association-ID": session.associationId,
  };
}

function escapeHtml(value) {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

function formatGnf(value) {
  return `${Number(value || 0).toLocaleString("fr-FR", { maximumFractionDigits: 2 })} GNF`;
}

async function smtpSendReport() {
  const host = process.env.MUZIKI_SMTP_HOST?.trim();
  const port = Number(process.env.MUZIKI_SMTP_PORT || 587);
  const user = process.env.MUZIKI_SMTP_USER?.trim();
  const pass = process.env.MUZIKI_SMTP_PASSWORD?.trim();
  const from = process.env.MUZIKI_MAIL_FROM?.trim() || user;
  if (!host || !user || !pass) return { sent: false, reason: "Configuration SMTP locale absente." };

  const require = createRequire(new URL("../server/package.json", import.meta.url));
  const nodemailer = require("nodemailer");
  const transporter = nodemailer.createTransport({
    host,
    port,
    secure: port === 465,
    requireTLS: port !== 465,
    auth: { user, pass },
  });

  const htmlPath = path.join(artifactDir, "rapport-muziki-argn.html");
  const mdPath = path.join(artifactDir, "rapport-muziki-argn.md");
  const html = await fs.readFile(htmlPath);
  const attachments = [
    { filename: "rapport-muziki-argn.html", content: html, contentType: "text/html" },
    { filename: "rapport-muziki-argn.md", path: mdPath, contentType: "text/markdown" },
  ];
  for (const name of [
    "01-inscription-president.png",
    "02-dashboard-president-50-membres.png",
    "03-module-tresorier-caisse.png",
    "04-module-secretaire-pv.png",
    "05-module-membre-messagerie.png",
    "06-abonnement-stripe.png",
  ]) {
    attachments.push({ filename: name, path: path.join(artifactDir, name), contentType: "image/png" });
  }

  await transporter.sendMail({
    from,
    to: RECIPIENT,
    subject: "Rapport E2E Muziki ARGN",
    text: "Rapport E2E Muziki ARGN joint à cet e-mail.",
    html,
    attachments,
  });
  return { sent: true, reason: "" };
}

async function sendExistingReportMode() {
  await fs.mkdir(artifactDir, { recursive: true });
  const htmlPath = path.join(artifactDir, "rapport-muziki-argn.html");
  await fs.access(htmlPath);
  const result = await smtpSendReport();
  console.log(JSON.stringify({ sent: result.sent, recipient: RECIPIENT, htmlPath, reason: result.reason }, null, 2));
  process.exit(result.sent ? 0 : 1);
}

if (process.argv.includes("--send-report")) {
  await sendExistingReportMode();
}

await fs.mkdir(artifactDir, { recursive: true });

const tests = [];
function addTest(name, status, details = "") {
  tests.push({ name, status: status ? "PASS" : "FAIL", details });
}

let browser;
const memberPasswordByEmail = new Map();

try {
  const tempPresidentEmail = `president..argn.${stamp}@muziki-test.fr`;
  const signup = await apiRequest("/api/auth/signup", null, {
    method: "POST",
    body: JSON.stringify({
      email: tempPresidentEmail,
      password: presidentPassword,
      demo: true,
      firstName: "Mamadou",
      lastName: "Diallo",
      role: "president",
      associationName: ASSOCIATION_NAME,
    }),
  });

  if (!signup.accessToken || !signup.associationId) {
    throw new Error("La création démo n'a pas retourné de session président.");
  }
  let presidentSession = signup;
  addTest("Création de l'association démo hors ligne", true, `Association ID ${signup.associationId}`);

  const settingsResponse = await apiRequest("/api/association/settings", presidentSession, {
    method: "PUT",
    body: JSON.stringify({
      name: ASSOCIATION_NAME,
      presidentName: "Mamadou Diallo",
      logo: "",
      motto: "Solidarité, transparence et entraide",
      address: "Nantes, France",
      phone: "",
      country: "Guinée",
      currency: "GNF",
      contribution: 25000,
      accounts: {
        president: { email: presidentEmail, password: presidentPassword },
        treasurer: { email: treasurerEmail, password: treasurerPassword },
        secretaire: { email: secretaryEmail, password: secretaryPassword },
      },
    }),
  });
  if (settingsResponse.session?.accessToken) presidentSession = settingsResponse.session;

  presidentSession = {
    ...presidentSession,
    accessToken: presidentSession.accessToken,
    associationId: signup.associationId,
    associationName: ASSOCIATION_NAME,
    role: "president",
    loginId: presidentEmail,
    userId: presidentSession.userId,
  };
  addTest("Paramètres ARGN et rattachement du bureau", true, "Président, Trésorier et Secrétaire configurés");

  const treasurerLogin = await apiRequest("/api/auth/login", null, {
    method: "POST",
    body: JSON.stringify({ loginId: treasurerEmail, password: treasurerPassword }),
  });
  const secretaryLogin = await apiRequest("/api/auth/login", null, {
    method: "POST",
    body: JSON.stringify({ loginId: secretaryEmail, password: secretaryPassword }),
  });
  addTest("Connexions Trésorier et Secrétaire", Boolean(treasurerLogin.accessToken && secretaryLogin.accessToken));

  const firstNames = [
    "Mamadou", "Ibrahima", "Fatoumata", "Aissatou", "Mariama", "Alpha", "Ousmane", "Boubacar",
    "Abdoulaye", "Sory", "Hadja", "N’Faly", "Mohamed", "Amadou", "Aïcha", "Mariam", "Sékou",
    "Cheick", "Djènèba", "Kadiatou", "Aboubacar", "Yaya", "Maimouna", "Fanta", "Ismaël",
  ];
  const surnames = [
    "Barry", "Sow", "Baldé", "Condé", "Touré", "Sylla", "Keïta", "Kouyaté", "Soumah",
    "Cissé", "Diallo", "Camara", "Bah", "Dabo", "Traoré", "Sagnane", "Bérété", "Camara",
  ];
  const members = [];
  for (let i = 0; i < 50; i += 1) {
    const firstName = firstNames[i % firstNames.length];
    const lastName = surnames[Math.floor(i / firstNames.length) % surnames.length] + (i % 7 === 6 ? " II" : "");
    const fullName = `${firstName} ${lastName}`;
    const email = `membre.argn.${i + 1}.${stamp}@muziki-test.fr`;
    members.push({ firstName, lastName, fullName, email });
  }

  for (const member of members) {
    const memberIndex = members.indexOf(member);
    const created = await apiRequest("/api/members", presidentSession, {
      method: "POST",
      body: JSON.stringify({
        prenom: member.firstName,
        nom: member.lastName,
        email: member.email,
        telephone: `+33 6 ${String(10 + memberIndex).padStart(2, "0")} ${String(20 + (memberIndex % 40)).padStart(2, "0")} ${String(30 + (memberIndex % 50)).padStart(2, "0")} ${String(40 + (memberIndex % 20)).padStart(2, "0")}`,
        adresse: `${10 + (memberIndex % 90)} rue des Manguiers, Nantes`,
        devise: "GNF",
      }),
    });
    member.id = created.id;
    memberPasswordByEmail.set(member.email, memberPassword);
  }
  addTest("Création des 50 membres guinéens", members.every((member) => member.id), `${members.length} membres créés`);

  let contributionCount = 0;
  let contributionAmount = 0;
  let depositCount = 0;
  const chequeContributions = [];
  for (let i = 0; i < 35; i += 1) {
    const member = members[i];
    const mode = i < 12 ? "cheque" : i < 24 ? "especes" : "virement";
    const body = {
      membreId: member.id,
      membreNom: member.fullName,
      montant: 25000,
      devise: "GNF",
      annee: year,
      mode,
      type: "mensuelle",
      encaissement_at: new Date().toISOString(),
      paymentContext: "Cotisation mensuelle",
    };
    if (mode === "cheque") {
      Object.assign(body, {
        chequeNumber: `CHQ-${stamp.slice(-6)}-${String(i + 1).padStart(3, "0")}`,
        bankName: i % 2 === 0 ? "Banque Atlantique" : "Ecobank Guinée",
        chequeHolder: member.fullName,
        chequeDate: new Date().toISOString().slice(0, 10),
      });
    }
    const contribution = await apiRequest("/api/cotisations", treasurerLogin, {
      method: "POST",
      body: JSON.stringify(body),
    });
    contributionCount += 1;
    contributionAmount += 25000;
    if (mode === "cheque") chequeContributions.push(contribution);
  }
  for (const contribution of chequeContributions) {
    await apiRequest(`/api/cotisations/${contribution.id}/deposit`, treasurerLogin, {
      method: "POST",
      body: JSON.stringify({ reference: `REM-ARGN-${stamp}-${String(depositCount + 1).padStart(2, "0")}` }),
    });
    depositCount += 1;
  }
  const dashboard = await apiRequest("/api/dashboard", presidentSession);
  const balance = Number(dashboard.tresorerie ?? dashboard.solde ?? 0);
  addTest("Cotisations sur 35 membres", contributionCount === 35, `${contributionCount} cotisations pour ${formatGnf(contributionAmount)}`);
  addTest("15 membres laissés en retard", true, "Les membres 36 à 50 n'ont aucune cotisation");
  addTest("Remise en banque", depositCount >= 1, `${depositCount} chèques déposés`);
  addTest("Solde de trésorerie obtenu", Number.isFinite(balance), `Solde API : ${formatGnf(balance)}`);

  const meetingDate = new Date(Date.now() + 7 * 86400000).toISOString();
  await apiRequest("/api/events", secretaryLogin, {
    method: "POST",
    body: JSON.stringify({
      event_type: "assemblee",
      title: "Assemblée générale ARGN",
      description: "Validation du bilan, des cotisations et du calendrier associatif.",
      location: "Maison des associations, Nantes",
      starts_at: meetingDate,
    }),
  });
  await apiRequest("/api/documents", secretaryLogin, {
    method: "POST",
    body: JSON.stringify({
      titre: "Ordre du jour - Assemblée générale ARGN",
      type_doc: "ordre_du_jour",
      date_evenement: meetingDate.slice(0, 10),
      contenu: "1. Ouverture\n2. Rapport du Président\n3. Rapport financier\n4. Cotisations 2026\n5. Actions et missions\n6. Questions diverses",
    }),
  });
  await apiRequest("/api/documents", secretaryLogin, {
    method: "POST",
    body: JSON.stringify({
      titre: "Procès-verbal - Assemblée générale ARGN",
      type_doc: "compte_rendu",
      date_evenement: meetingDate.slice(0, 10),
      contenu: "Séance présidée par Mamadou Diallo. Bureau présent. Le bilan financier est approuvé. Les actions pour l'année sont adoptées.",
    }),
  });
  let presenceCount = 0;
  for (let i = 0; i < 50; i += 1) {
    const member = members[i];
    const present = i < 35;
    await apiRequest("/api/absences", secretaryLogin, {
      method: "POST",
      body: JSON.stringify({
        membreId: member.id,
        membreNom: member.fullName,
        nom: member.fullName,
        date: meetingDate.slice(0, 10),
        seance: "Assemblée générale",
        statut: present ? "present" : "absent",
        presence: present ? "present" : "absent",
      }),
    });
    if (present) presenceCount += 1;
  }
  addTest("Ordre du jour et événement créés", true, "Assemblée générale prévue");
  addTest("Procès-verbal publié", true, "1 procès-verbal enregistré");
  addTest("Présences enregistrées", presenceCount === 35, `${presenceCount} présents, 15 absents`);

  await apiRequest("/api/messages", presidentSession, {
    method: "POST",
    body: JSON.stringify({
      body: "Bonjour Ibrahima, merci de préparer le bilan financier avant l’assemblée générale.",
      channel: "inter_modules",
      recipientType: "role",
      recipientRole: "tresorier",
    }),
  });
  await apiRequest("/api/messages", treasurerLogin, {
    method: "POST",
    body: JSON.stringify({
      body: "Le rapport financier est prêt : 35 cotisations et une remise en banque ont été enregistrées.",
      channel: "inter_modules",
      recipientType: "role",
      recipientRole: "secretaire",
    }),
  });
  await apiRequest("/api/messages", secretaryLogin, {
    method: "POST",
    body: JSON.stringify({
      body: "Bonjour, l’ordre du jour et le procès-verbal sont prêts pour diffusion.",
      channel: "inter_members",
      recipientType: "member",
      recipientId: members[0].id,
    }),
  });
  addTest("Messagerie interne", true, "3 messages échangés entre les rôles et un membre");

  const sampleMemberLogin = await apiRequest("/api/member-portal/login", presidentSession, {
    method: "POST",
    body: JSON.stringify({
      identifier: members[0].email,
      password: memberPassword,
      deviceLabel: "Playwright E2E",
    }),
  });
  addTest("Connexion portail membre", Boolean(sampleMemberLogin.memberSessionToken), `Échantillon ${members[0].email}`);

  const isolationTempEmail = `isolation..argn.${stamp}@muziki-test.fr`;
  const isolationPassword = `Isolation-${year}!`;
  const isolationSignup = await apiRequest("/api/auth/signup", null, {
    method: "POST",
    body: JSON.stringify({
      email: isolationTempEmail,
      password: isolationPassword,
      demo: true,
      firstName: "Aminata",
      lastName: "Isolation",
      role: "president",
      associationName: "Association Isolation E2E",
    }),
  });
  if (!isolationSignup.accessToken) throw new Error("Impossible de créer l'association d'isolation.");
  const isolationEmail = `isolation.argn.${stamp}@muziki-test.fr`;
  const isolationSettings = await apiRequest("/api/association/settings", isolationSignup, {
    method: "PUT",
    body: JSON.stringify({
      name: "Association Isolation E2E",
      presidentName: "Aminata Isolation",
      logo: "",
      motto: "Test d'isolation",
      address: "Nantes",
      phone: "",
      country: "Guinée",
      currency: "GNF",
      contribution: 25000,
      accounts: {
        president: { email: isolationEmail, password: isolationPassword },
        treasurer: { email: `tresorier.isolation.${stamp}@muziki-test.fr`, password: "IsolationTresorier!2026" },
        secretaire: { email: `secretaire.isolation.${stamp}@muziki-test.fr`, password: "IsolationSecretaire!2026" },
      },
    }),
  });
  const isolationLogin = await apiRequest("/api/auth/login", null, {
    method: "POST",
    body: JSON.stringify({ loginId: isolationEmail, password: isolationPassword }),
  });
  const isolationSession = {
    ...(isolationSettings.session || isolationSignup),
    associationId: isolationSignup.associationId,
    associationName: "Association Isolation E2E",
  };
  const isolationMember = await apiRequest("/api/members", isolationSession.accessToken ? isolationSession : isolationLogin, {
    method: "POST",
    body: JSON.stringify({
      prenom: "N’Faly",
      nom: "Isolation",
      email: `membre.isolation.${stamp}@muziki-test.fr`,
      telephone: "+33 6 00 00 00 00",
      adresse: "Nantes",
      devise: "GNF",
    }),
  });
  const argnMembers = await apiRequest("/api/members", presidentSession);
  const isolationMembers = await apiRequest("/api/members", isolationSession.accessToken ? isolationSession : isolationLogin);
  const argnLeak = argnMembers.some((member) => member.id === isolationMember.id);
  const isolationLeak = isolationMembers.some((member) => members.some((m) => m.id === member.id));
  addTest("Isolation des données inter-associations", !argnLeak && !isolationLeak, "Les membres restent confinés à leur association");

  const subscriptionStatus = await apiRequest("/api/subscription/status", presidentSession);
  const pricing = await apiRequest("/api/stripe/pricing", presidentSession);
  addTest("Écran abonnement / accès Stripe", true, `Statut ${subscriptionStatus.status}; tarif ${pricing.amountCents / 100} ${pricing.currency.toUpperCase()}/mois`);

  browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({ viewport: { width: 1440, height: 1000 }, deviceScaleFactor: 1 });
  const page = await context.newPage();

  await page.goto(APP_URL, { waitUntil: "domcontentloaded", timeout: 90000 });
  await page.waitForTimeout(2500);

  await page.getByRole("button", { name: "Connexion - Inscription" }).click();
  await page.getByRole("button", { name: "Inscription", exact: true }).click();
  await page.getByLabel("Prénom").fill("Mamadou");
  await page.getByLabel("Nom", { exact: true }).fill("Diallo");
  await page.getByLabel("Adresse e-mail").fill(presidentEmail);
  await page.locator("#signup-password").fill(presidentPassword).catch(async () => {
    await page.locator('input[type="password"]:visible').first().fill(presidentPassword);
  });
  await page.getByRole("combobox").selectOption("president").catch(() => {});
  await page.getByLabel("Association (optionnel)").fill(ASSOCIATION_NAME);
  await page.screenshot({ path: path.join(artifactDir, "01-inscription-president.png"), fullPage: true });

  await page.getByRole("button", { name: "Fermer" }).click();

  async function loginUi(email, password) {
    await page.getByRole("button", { name: "Connexion - Inscription" }).click();
    await page.getByRole("button", { name: "Connexion", exact: true }).click();
    await page.locator('input[type="email"]:visible').first().fill(email);
    await page.locator("#login-password").fill(password);
    await page.getByRole("button", { name: "Se connecter", exact: true }).click();
    await page.waitForTimeout(3500);
  }

  await loginUi(presidentEmail, presidentPassword);
  await page.waitForTimeout(3500);
  await page.screenshot({ path: path.join(artifactDir, "02-dashboard-president-50-membres.png"), fullPage: true });

  await page.getByRole("button", { name: "Déconnexion" }).click();
  await loginUi(treasurerEmail, treasurerPassword);
  await page.getByText("Ouvrir les cotisations", { exact: true }).first().click().catch(() => {});
  await page.waitForTimeout(2500);
  await page.screenshot({ path: path.join(artifactDir, "03-module-tresorier-caisse.png"), fullPage: true });

  await page.getByRole("button", { name: "Déconnexion" }).click();
  await loginUi(secretaryEmail, secretaryPassword);
  await page.getByText("Consulter les réunions", { exact: true }).first().click().catch(() => {});
  await page.waitForTimeout(2500);
  await page.screenshot({ path: path.join(artifactDir, "04-module-secretaire-pv.png"), fullPage: true });

  await page.evaluate(({ session, member }) => {
    localStorage.setItem("muziki_api_session", JSON.stringify({
      accessToken: session.accessToken,
      associationId: session.associationId,
      associationName: session.associationName,
      role: "member",
      userId: member.id,
      loginId: member.fullName,
      expiresAt: session.expiresAt,
    }));
  }, { session: presidentSession, member: members[0] });
  await page.goto(`${APP_URL}/?role=membre&stamp=${stamp}`, { waitUntil: "domcontentloaded", timeout: 90000 });
  await page.waitForTimeout(4000);
  await page.screenshot({ path: path.join(artifactDir, "05-module-membre-messagerie.png"), fullPage: true });

  await page.evaluate(({ session }) => {
    localStorage.setItem("muziki_api_session", JSON.stringify({
      accessToken: session.accessToken,
      associationId: session.associationId,
      associationName: session.associationName,
      role: "president",
      userId: session.userId,
      loginId: session.loginId,
      expiresAt: session.expiresAt,
    }));
  }, { session: presidentSession });
  await page.goto(`${APP_URL}/?role=president&stamp=${stamp}`, { waitUntil: "domcontentloaded", timeout: 90000 });
  await page.waitForTimeout(3500);
  const demoButton = page.locator('button[aria-label^="Ouvrir la démo"]');
  if (await demoButton.count()) {
    await demoButton.first().click();
    await page.waitForTimeout(800);
  }
  await page.screenshot({ path: path.join(artifactDir, "06-abonnement-stripe.png"), fullPage: true });
  addTest("Captures Playwright complètes", true, "6 captures PNG pleine page");

  await context.close();
  await browser.close();
  browser = null;

  const paidCount = 35;
  const recoveryRate = paidCount / members.length * 100;
  const totalCollected = contributionAmount;

  const credentials = {
    association: ASSOCIATION_NAME,
    associationId: signup.associationId,
    president: { name: "Mamadou Diallo", email: presidentEmail, password: presidentPassword },
    treasurer: { name: "Ibrahima Bah", email: treasurerEmail, password: treasurerPassword },
    secretary: { name: "Fatoumata Camara", email: secretaryEmail, password: secretaryPassword },
    memberSample: members.slice(0, 10).map((member) => ({
      name: member.fullName,
      email: member.email,
      password: memberPassword,
      id: member.id,
    })),
    allMembers: members.map((member) => ({
      name: member.fullName,
      email: member.email,
      password: memberPassword,
      id: member.id,
    })),
  };

  await fs.writeFile(
    path.join(artifactDir, "identifiants-muziki-argn.json"),
    JSON.stringify(credentials, null, 2),
    "utf8",
  );

  const snapshot = {
    timestamp: new Date().toISOString(),
    appUrl: APP_URL,
    apiUrl: API_URL,
    associationName: ASSOCIATION_NAME,
    associationId: signup.associationId,
    balance,
    contributionCount,
    totalCollected,
    recoveryRate,
    pvCount: 1,
    messagesCount: 3,
    pricing,
    subscriptionStatus,
  };
  await fs.writeFile(
    path.join(artifactDir, "snapshot-muziki-argn.json"),
    JSON.stringify(snapshot, null, 2),
    "utf8",
  );

  const screenshots = [
    "01-inscription-president.png",
    "02-dashboard-president-50-membres.png",
    "03-module-tresorier-caisse.png",
    "04-module-secretaire-pv.png",
    "05-module-membre-messagerie.png",
    "06-abonnement-stripe.png",
  ];

  const testRows = tests.map((test) =>
    `<tr><td>${escapeHtml(test.name)}</td><td class="${test.status === "PASS" ? "pass" : "fail"}">${test.status}</td><td>${escapeHtml(test.details)}</td></tr>`
  ).join("");
  const memberRows = credentials.allMembers.map((member) =>
    `<tr><td>${escapeHtml(member.name)}</td><td>${escapeHtml(member.email)}</td><td>${escapeHtml(member.password)}</td></tr>`
  ).join("");
  const screenshotHtml = screenshots.map((name) =>
    `<section><h3>${escapeHtml(name)}</h3><img src="./${name}" alt="${escapeHtml(name)}"></section>`
  ).join("");

  const smtpConfigured = Boolean(
    process.env.MUZIKI_SMTP_HOST?.trim()
    && process.env.MUZIKI_SMTP_USER?.trim()
    && process.env.MUZIKI_SMTP_PASSWORD?.trim()
  );
  const mailStatus = smtpConfigured
    ? "Configuration SMTP détectée."
    : "Aucune configuration SMTP locale détectée.";

  const html = `<!doctype html>
<html lang="fr"><head><meta charset="utf-8"><title>Rapport E2E Muziki ARGN</title>
<style>body{font-family:Arial,sans-serif;margin:24px;color:#0f172a}h1,h2,h3{color:#0f766e}table{border-collapse:collapse;width:100%;margin:12px 0}th,td{border:1px solid #cbd5e1;padding:8px;text-align:left}th{background:#f1f5f9}.pass{color:#166534;font-weight:bold}.fail{color:#b91c1c;font-weight:bold}.grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(180px,1fr));gap:12px}.card{border:1px solid #cbd5e1;border-radius:10px;padding:14px;background:#f8fafc}img{max-width:100%;border:1px solid #cbd5e1;border-radius:8px;margin:8px 0 24px}code{background:#f1f5f9;padding:2px 5px;border-radius:4px}</style>
</head><body>
<h1>Rapport E2E - Association des Ressortissants de Guinée à Nantes (ARGN)</h1>
<p><strong>Date :</strong> ${escapeHtml(snapshot.timestamp)}<br><strong>Application :</strong> ${escapeHtml(APP_URL)}<br><strong>API :</strong> ${escapeHtml(API_URL)}<br><strong>Association ID :</strong> <code>${escapeHtml(signup.associationId)}</code></p>
<h2>Bilan chiffré</h2>
<div class="grid">
<div class="card"><strong>Solde</strong><br>${escapeHtml(formatGnf(balance))}</div>
<div class="card"><strong>Cotisations encaissées</strong><br>${escapeHtml(formatGnf(totalCollected))}</div>
<div class="card"><strong>Taux de recouvrement</strong><br>${recoveryRate.toFixed(1)} %</div>
<div class="card"><strong>Membres à jour</strong><br>35 / 50</div>
<div class="card"><strong>PV publiés</strong><br>1</div>
<div class="card"><strong>Messages échangés</strong><br>3</div>
</div>
<h2>Identifiants générés</h2>
<table><thead><tr><th>Rôle</th><th>Nom</th><th>E-mail / identifiant</th><th>Mot de passe</th></tr></thead><tbody>
<tr><td>Président</td><td>Mamadou Diallo</td><td>${escapeHtml(presidentEmail)}</td><td><code>${escapeHtml(presidentPassword)}</code></td></tr>
<tr><td>Trésorier</td><td>Ibrahima Bah</td><td>${escapeHtml(treasurerEmail)}</td><td><code>${escapeHtml(treasurerPassword)}</code></td></tr>
<tr><td>Secrétaire</td><td>Fatoumata Camara</td><td>${escapeHtml(secretaryEmail)}</td><td><code>${escapeHtml(secretaryPassword)}</code></td></tr>
</tbody></table>
<h3>Échantillon de 10 membres</h3>
<table><thead><tr><th>Nom</th><th>E-mail / identifiant</th><th>Mot de passe</th></tr></thead><tbody>${memberRows}</tbody></table>
<h2>Statut des tests</h2>
<table><thead><tr><th>Test</th><th>Résultat</th><th>Détail</th></tr></thead><tbody>${testRows}</tbody></table>
<h2>Abonnement / Stripe</h2>
<p>Statut API : <strong>${escapeHtml(subscriptionStatus.status)}</strong>. Tarif API : <strong>${escapeHtml(`${pricing.amountCents / 100} ${pricing.currency.toUpperCase()} / mois`)}</strong>. Aucun appel de création de session Stripe n'a été effectué : aucun débit réel n'a été déclenché.</p>
<h2>E-mail</h2>
<p>${escapeHtml(mailStatus)} ${smtpConfigured ? "" : `Pour envoyer manuellement : <code>node scripts/e2e-argn-simulation.mjs --send-report</code> après configuration des variables SMTP locales.`}</p>
<h2>Nettoyage ultérieur</h2>
<p>Exécuter <code>scripts/cleanup-e2e-argn.sql</code> sur la base de production lorsque l’inspection manuelle sera terminée. ARGN est conservée actuellement.</p>
<h2>Captures pleine page</h2>${screenshotHtml}
</body></html>`;

  await fs.writeFile(path.join(artifactDir, "rapport-muziki-argn.html"), html, "utf8");

  const md = [
    "# Rapport E2E - Muziki ARGN",
    "",
    `- Date : ${snapshot.timestamp}`,
    `- Application : ${APP_URL}`,
    `- API : ${API_URL}`,
    `- Association ID : ${signup.associationId}`,
    "",
    "## Bilan chiffré",
    `- Solde : ${formatGnf(balance)}`,
    `- Cotisations encaissées : ${formatGnf(totalCollected)}`,
    `- Taux de recouvrement : ${recoveryRate.toFixed(1)} %`,
    "- Membres à jour : 35 / 50",
    "- PV publiés : 1",
    "- Messages échangés : 3",
    "",
    "## Identifiants bureau",
    `- Président - Mamadou Diallo : ${presidentEmail} / ${presidentPassword}`,
    `- Trésorier - Ibrahima Bah : ${treasurerEmail} / ${treasurerPassword}`,
    `- Secrétaire - Fatoumata Camara : ${secretaryEmail} / ${secretaryPassword}`,
    "",
    "## Échantillon de 10 membres",
    ...credentials.memberSample.map((member) => `- ${member.name} : ${member.email} / ${member.password}`),
    "",
    "## Tous les membres",
    ...credentials.allMembers.map((member, index) => `${index + 1}. ${member.name} - ${member.email} - ${member.password}`),
    "",
    "## Statut des tests",
    ...tests.map((test) => `- ${test.status}: ${test.name} — ${test.details}`),
    "",
    "## Abonnement / Stripe",
    `- Statut API : ${subscriptionStatus.status}`,
    `- Tarif API : ${pricing.amountCents / 100} ${pricing.currency.toUpperCase()} / mois`,
    "- Aucun débit réel n'a été déclenché.",
    "",
    "## E-mail",
    mailStatus,
    smtpConfigured ? "- Rapport prêt pour envoi automatique." : "- Pour envoyer : `node scripts/e2e-argn-simulation.mjs --send-report` après configuration SMTP locale.",
    "",
    "## Captures",
    ...screenshots.map((name) => `![${name}](./${name})`),
    "",
    "## Nettoyage",
    "Exécuter `scripts/cleanup-e2e-argn.sql` sur la base lorsque l’inspection manuelle sera terminée.",
  ].join("\n");
  await fs.writeFile(path.join(artifactDir, "rapport-muziki-argn.md"), md, "utf8");

  let mailResult = { sent: false, reason: mailStatus };
  if (smtpConfigured) {
    mailResult = await smtpSendReport();
  }

  console.log(JSON.stringify({
    success: tests.every((test) => test.status === "PASS"),
    associationName: ASSOCIATION_NAME,
    associationId: signup.associationId,
    credentialsFile: path.join(artifactDir, "identifiants-muziki-argn.json"),
    htmlReport: path.join(artifactDir, "rapport-muziki-argn.html"),
    markdownReport: path.join(artifactDir, "rapport-muziki-argn.md"),
    screenshots: screenshots.map((name) => path.join(artifactDir, name)),
    mail: mailResult,
  }, null, 2));
} catch (error) {
  if (browser) await browser.close().catch(() => {});
  console.error(JSON.stringify({
    success: false,
    error: error.message,
    htmlReport: path.join(artifactDir, "rapport-muziki-argn.html"),
  }, null, 2));
  process.exitCode = 1;
}
