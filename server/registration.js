import { renderMuzikiHeader } from "./muziki-header.js";

import crypto from "node:crypto";
import path from "node:path";
import { fileURLToPath } from "node:url";
import express from "express";
import nodemailer from "nodemailer";
import {
  generateNoticePdf,
  NOTICE_PDF_FILENAME,
  SUBSCRIPTION_PRICE_LABEL,
  BANK_PARTNER_PACK_LABEL,
} from "./utils/noticePdf.js";

const logoPath = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "public", "logo.png");
const hashToken = (token) => crypto.createHash("sha256").update(token).digest("hex");
const emailPattern = /^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-z0-9](?:[a-z0-9.-]*[a-z0-9])?\.[a-z]{2,}$/i;

export function mailConfig() {
  const { MUZIKI_SMTP_HOST: host, MUZIKI_SMTP_USER: user, MUZIKI_SMTP_PASSWORD: pass } = process.env;
  const from = process.env.MUZIKI_MAIL_FROM || "langevincom+relation@gmail.com";
  const port = Number(process.env.MUZIKI_SMTP_PORT || 587);
  const mode = process.env.MUZIKI_MAIL_MODE || "smtp";
  let appUrl;
  try { appUrl = new URL(process.env.MUZIKI_PUBLIC_APP_URL || ""); } catch {
    throw new Error("MUZIKI_PUBLIC_APP_URL manquante ou invalide.");
  }
  if (mode === "preview") {
    if (process.env.NODE_ENV !== "test" || process.env.RENDER ||
        appUrl.protocol !== "http:" || !["localhost", "127.0.0.1", "[::1]"].includes(appUrl.hostname) ||
        appUrl.username || appUrl.password || appUrl.search || appUrl.hash) {
      throw new Error("Le mode aperçu est réservé à la recette locale.");
    }
    return { preview: true, from, appUrl: appUrl.href.replace(/\/+$/, "") };
  }
  if (mode !== "smtp") throw new Error("Mode d'envoi invalide.");
  const webhookUrl = process.env.MUZIKI_GMAIL_WEBHOOK_URL?.trim();
  if (webhookUrl) {
    const token = process.env.MUZIKI_GMAIL_WEBHOOK_TOKEN?.trim();
    if (!token) throw new Error("Configuration relais Gmail manquante : MUZIKI_GMAIL_WEBHOOK_TOKEN.");
    let relay;
    try { relay = new URL(webhookUrl); } catch { throw new Error("MUZIKI_GMAIL_WEBHOOK_URL invalide."); }
    if (relay.protocol !== "https:") throw new Error("MUZIKI_GMAIL_WEBHOOK_URL doit utiliser https.");
    const baseUrl = appUrl.href.replace(/\/+$/, "");
    return { transport: { sendMail: (message) => sendViaWebhook(relay.href, token, message, baseUrl) }, from, appUrl: baseUrl };
  }
  const missing = ["MUZIKI_SMTP_HOST", "MUZIKI_SMTP_USER", "MUZIKI_SMTP_PASSWORD"]
    .filter((name) => !process.env[name]?.trim());
  if (missing.length) throw new Error(`Configuration SMTP manquante : ${missing.join(", ")}.`);
  if ((!["https:", "http:"].includes(appUrl.protocol)) ||
      (appUrl.protocol !== "https:" && !["localhost", "127.0.0.1", "[::1]"].includes(appUrl.hostname)) ||
      appUrl.username || appUrl.password || appUrl.search || appUrl.hash ||
      host !== host.trim() || user !== user.trim() || pass !== pass.trim() ||
      !Number.isInteger(port) || port < 1 || port > 65535 ||
      !emailPattern.test(from)) {
    throw new Error("Configuration SMTP ou URL publique invalide.");
  }
  const transport = nodemailer.createTransport({
    host, port, secure: port === 465, requireTLS: port !== 465,
    auth: { user, pass }, connectionTimeout: 10000, greetingTimeout: 10000, socketTimeout: 20000,
  });
  return { transport, from, appUrl: appUrl.href.replace(/\/+$/, "") };
}

async function sendViaWebhook(url, token, message, appUrl) {
  const extra = (message.attachments || []).filter((a) => typeof a.content === "string");
  const binaryAttachments = (message.attachments || [])
    .filter((a) => Buffer.isBuffer(a.content))
    .map((a) => ({
      filename: a.filename,
      contentType: a.contentType || "application/octet-stream",
      contentBase64: a.content.toString("base64"),
    }));
  const text = [message.text, ...extra.map((a) => `\n---\n${a.content}`)].join("");
  const escape = (value) => value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  const html = [
    (message.html || "").replace(/cid:muziki-logo/g, `${appUrl}/logo.png`),
    ...extra.map((a) => `<hr><pre style="white-space:pre-wrap;font-family:inherit">${escape(a.content)}</pre>`),
  ].join("");
  const response = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "text/plain;charset=utf-8" },
    body: JSON.stringify({
      token,
      to: message.to,
      subject: message.subject,
      text,
      html,
      attachments: binaryAttachments,
      fromName: "Muziki",
      replyTo: message.replyTo || message.from,
    }),
    redirect: "follow",
    signal: AbortSignal.timeout(20000),
  });
  let result = null;
  try { result = await response.json(); } catch { /* réponse non JSON */ }
  if (!response.ok || result?.ok !== true) {
    console.error(`Relais Gmail : échec d'envoi (HTTP ${response.status}${result?.error ? `, ${String(result.error).slice(0, 200)}` : ""}).`);
    throw new Error("Relais Gmail : envoi refusé ou indisponible.");
  }
  return result;
}

async function createNoticePdfAttachment() {
  try {
    const pdfBuffer = await generateNoticePdf();
    return {
      filename: NOTICE_PDF_FILENAME,
      content: pdfBuffer,
      contentType: "application/pdf",
    };
  } catch (error) {
    console.error("Muziki PDF notice generation failed:", error.message);
    return null;
  }
}

function verificationMessage(from, to, appUrl, token, noticeAttachment) {
  const url = `${appUrl}/#verification=${token}`;
  const htmlUrl = url.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  const legalSignatureText = "Kembela BIHEMI — EI | SIRET : 133 912 618 00013 | langevincom@gmail.com";
  const legalSignatureHtml = "Kembela BIHEMI — EI | SIRET : 133 912 618 00013 | <a href=\"mailto:langevincom@gmail.com\">langevincom@gmail.com</a>";
  return {
    from, to, subject: "Muziki — validez votre adresse e-mail",
    text: `Bonjour,\n\nPour activer votre compte Muziki, ouvrez ce lien puis confirmez :\n${url}\n\nCe lien expire dans 24 heures et ne peut être utilisé qu'une fois.\nSi vous n'êtes pas à l'origine de cette demande, ignorez cet e-mail.\n\nTarif de référence : ${SUBSCRIPTION_PRICE_LABEL}, après 30 jours d'essai gratuit. Une période de grâce s'applique de J+1 à J+7, puis l'espace passe en lecture seule jusqu'à régularisation. ${BANK_PARTNER_PACK_LABEL}. Le modèle autonome reste à 0 €.\n\nL'équipe Muziki\n\n${legalSignatureText}`,
    html: `
${renderMuzikiHeader({ docType: "Muziki", subtitle: "Gestion et vie associative", docMeta: "Notice & Compte" })}
<p>Bonjour,</p><p>Pour activer votre compte Muziki, <a href="${htmlUrl}">validez votre adresse e-mail</a> puis confirmez votre mot de passe.</p><p>Ce lien expire dans 24 heures et ne peut être utilisé qu'une fois. Si vous n'êtes pas à l'origine de cette demande, ignorez cet e-mail.</p><p><strong>Tarif de référence : ${SUBSCRIPTION_PRICE_LABEL}</strong>, après 30 jours d'essai gratuit. Une période de grâce s'applique de J+1 à J+7, puis l'espace passe en lecture seule jusqu'à régularisation. <strong>${BANK_PARTNER_PACK_LABEL}</strong>. Le modèle autonome reste à <strong>0 €</strong>.</p><p>L'équipe Muziki</p><hr><p style="font-size:12px;color:#475569;">${legalSignatureHtml}</p>`,
    attachments: [
      { filename: "logo.png", path: logoPath, cid: "muziki-logo" },
      ...(noticeAttachment ? [noticeAttachment] : []),
    ],
  };
}

function welcomeMessage(from, to, noticeAttachment) {
  const logoUrl = `${String(process.env.MUZIKI_PUBLIC_APP_URL || "").replace(/\/+$/, "")}/logo-m.png`;
  const supportMail = "langevincom+support@gmail.com";
  const relationMail = "langevincom+relation@gmail.com";
  const legalSignatureText = "Kembela BIHEMI — EI | SIRET : 133 912 618 00013 | langevincom@gmail.com";
  const legalSignatureHtml = "Kembela BIHEMI — EI | SIRET : 133 912 618 00013 | <a href=\"mailto:langevincom@gmail.com\">langevincom@gmail.com</a>";

  const bodyHtml = `
<div style="font-family: Arial, sans-serif; color: #111111; line-height: 1.5; max-width: 600px;">
  <div style="margin-bottom: 16px;">
    <img src="${logoUrl}" alt="Muziki" width="64" height="64" style="display: block; border-radius: 14px;" />
  </div>
  <p>Bienvenue sur Muziki !</p>
  <p>Votre espace de gestion associative est prêt. Connectez-vous pour organiser vos membres, suivre les cotisations et piloter la trésorerie.</p>
  <p><strong>Modules disponibles :</strong><br />
  - <strong>Président</strong> : pilotage global, tableaux de bord et paramètres d'accès.<br />
  - <strong>Trésorerie</strong> : suivi des cotisations, encaissements, dépenses et reçus.<br />
  - <strong>Secrétariat</strong> : gestion des adhérents, réunions, comptes rendus et documents.</p>
  <p><strong>Tarif de référence : ${SUBSCRIPTION_PRICE_LABEL}</strong>, après 30 jours d'essai gratuit. La période de grâce couvre J+1 à J+7 ; au-delà, l'espace passe en lecture seule jusqu'à régularisation. <strong>${BANK_PARTNER_PACK_LABEL}</strong>. Le modèle autonome reste à <strong>0 €</strong>.</p>
  <p>
    Support : <a href="mailto:${supportMail}">${supportMail}</a><br />
    Relation client : <a href="mailto:${relationMail}">${relationMail}</a>
  </p>
  <p>L'équipe Muziki</p>
  <hr />
  <p style="font-size: 12px; color: #475569;">${legalSignatureHtml}</p>
</div>`.trim();

  const bodyText = [
    "Bienvenue sur Muziki !",
    "",
    "Votre espace de gestion associative est prêt.",
    "- Président : pilotage global, tableaux de bord et paramètres d'accès.",
    "- Trésorerie : suivi des cotisations, encaissements, dépenses et reçus.",
    "- Secrétariat : gestion des adhérents, réunions, comptes rendus et documents.",
    `Tarif de référence : ${SUBSCRIPTION_PRICE_LABEL}, après 30 jours d'essai gratuit. Période de grâce de J+1 à J+7 ; au-delà, lecture seule jusqu'à régularisation. ${BANK_PARTNER_PACK_LABEL}. Modèle autonome : 0 €.`,
    "",
    `Support : ${supportMail}`,
    `Relation client : ${relationMail}`,
    "",
    "L'équipe Muziki",
    "",
    legalSignatureText,
  ].join("\n");

  return {
    from,
    to,
    subject: "Bienvenue sur Muziki - lancez l'espace de votre association",
    text: bodyText,
    html: bodyHtml,
    attachments: [
      {
        filename: "notice-modules-muziki.txt",
        content: bodyText,
        contentType: "text/plain; charset=utf-8",
      },
      ...(noticeAttachment ? [noticeAttachment] : []),
    ],
  };
}

export function createRegistration({
  pool,
  hashPassword,
  verifyPassword,
  validSignupPassword,
  createAccessToken,
  setAuthCookie = () => {},
  getMailConfig = mailConfig,
}) {
  const router = express.Router();

  router.post("/signup", async (req, res) => {
    const email = typeof req.body?.email === "string" ? req.body.email.trim().toLowerCase() : "";
    const password = typeof req.body?.password === "string" ? req.body.password : "";
    const demo = req.body?.demo;
    if (!email || email.length > 120 || !emailPattern.test(email) ||
        password.length > 1024 || !validSignupPassword(password) ||
        (demo !== true && demo !== false)) {
      return res.status(400).json({ error: "Adresse e-mail ou mot de passe invalide." });
    }
    if (!process.env.JWT_SECRET) return res.status(503).json({ error: "Authentification non configurée." });
    let mail;
    try { mail = getMailConfig(); } catch (error) {
      console.error("Signup mail configuration:", error.message);
      if (!demo || (process.env.MUZIKI_MAIL_MODE || "smtp") !== "smtp") {
        return res.status(503).json({ code: "MAIL_NOT_CONFIGURED", error: "L'envoi des e-mails n'est pas configuré. L'inscription n'a pas été effectuée ; réessayez lorsque le service sera disponible." });
      }
    }
    if (mail?.preview) {
      const localAddress = ["127.0.0.1", "::1", "::ffff:127.0.0.1"].includes(req.socket.remoteAddress);
      const localHost = ["localhost", "127.0.0.1", "[::1]"].includes(req.hostname);
      if (!localAddress || !localHost || req.get("forwarded") || req.get("x-forwarded-for") ||
          req.get("x-forwarded-host") || req.get("x-forwarded-proto") || req.get("x-real-ip")) {
        return res.status(403).json({ error: "Le mode aperçu est réservé aux requêtes locales directes." });
      }
    }
    let client;
    let committed = false;
    let transactionOpen = false;
    let signupUserId = null;
    let fallbackEligible = false;
    const token = crypto.randomBytes(32).toString("base64url");
    try {
      const passwordHash = await hashPassword(password);
      client = await pool.connect();
      await client.query("BEGIN");
      transactionOpen = true;
      const existing = await client.query(
        "SELECT id, association_id, password_hash, email_verified_at, is_active, unverified_demo FROM users WHERE LOWER(login_id) = $1 FOR UPDATE", [email],
      );
      let userId;
      const newUser = !existing.rowCount;
      if (existing.rowCount) {
        const user = existing.rows[0];
        if (user.email_verified_at) {
          await client.query("ROLLBACK");
          return res.status(409).json({ error: "Cet identifiant est déjà utilisé." });
        }
        if (user.unverified_demo) {
          if (!(await verifyPassword(password, user.password_hash))) {
            await client.query("ROLLBACK");
            return res.status(409).json({ error: "Cet identifiant n'est pas une inscription valide et ne peut pas être utilisé." });
          }
          if (!mail) {
            await client.query("ROLLBACK");
            return res.status(503).json({ error: "L'envoi des e-mails est indisponible. Réessayez plus tard." });
          }
          await client.query(
            "UPDATE users SET password_hash = $1, is_active = FALSE, email_verified_at = NULL, unverified_demo = FALSE WHERE id = $2",
            [passwordHash, user.id],
          );
          userId = user.id;
        } else {
          userId = user.id;
          if (!mail && demo) {
            await client.query(
              "UPDATE users SET password_hash = $1, is_active = TRUE, email_verified_at = NULL, unverified_demo = TRUE WHERE id = $2",
              [passwordHash, userId],
            );
            const subscription = await client.query(
              "SELECT id FROM subscriptions WHERE association_id = $1 LIMIT 1",
              [user.association_id],
            );
            if (!subscription.rowCount) {
              await client.query(
                "INSERT INTO subscriptions (association_id, status) VALUES ($1, 'trialing')",
                [user.association_id],
              );
            }
            const fallbackUser = await client.query(
              "SELECT id, association_id, role, session_version, login_id, email FROM users WHERE id = $1",
              [userId],
            );
            await client.query("COMMIT");
            transactionOpen = false;
            committed = true;
            const session = createAccessToken(fallbackUser.rows[0]);
            setAuthCookie(res, session.accessToken);
            return res.status(201).json({
              message: "Compte de démonstration activé hors ligne.",
              unverifiedDemo: true,
              ...session,
            });
          }
          await client.query("UPDATE users SET password_hash = $1 WHERE id = $2", [passwordHash, userId]);
        }
      } else {
        const association = await client.query("INSERT INTO associations (name) VALUES ('') RETURNING id");
        if (!mail && demo) {
          const user = await client.query(
            `INSERT INTO users (association_id, email, login_id, password_hash, role, is_active, email_verified_at, unverified_demo)
             VALUES ($1, $2, $2, $3, 'president', TRUE, NULL, TRUE) RETURNING id, association_id, role, session_version`,
            [association.rows[0].id, email, passwordHash],
          );
          await client.query(
            "INSERT INTO subscriptions (association_id, status) VALUES ($1, 'trialing')",
            [association.rows[0].id],
          );
          await client.query("COMMIT");
          transactionOpen = false;
          committed = true;
          const session = createAccessToken(user.rows[0]);
          setAuthCookie(res, session.accessToken);
          return res.status(201).json({
            message: "Compte de démonstration activé hors ligne.",
            unverifiedDemo: true,
            ...session,
          });
        }
        const user = await client.query(
          `INSERT INTO users (association_id, email, login_id, password_hash, role, is_active, email_verified_at)
           VALUES ($1, $2, $2, $3, 'president', FALSE, NULL) RETURNING id`,
          [association.rows[0].id, email, passwordHash],
        );
        userId = user.rows[0].id;
        fallbackEligible = true;
      }
      if (!mail) {
        await client.query("ROLLBACK");
        return res.status(503).json({ error: "L'envoi des e-mails est indisponible. L'inscription n'a pas été créée." });
      }
      signupUserId = userId;
      await client.query(
        `INSERT INTO signup_verifications (user_id, token_hash, expires_at, demo)
         VALUES ($1, $2, NOW() + INTERVAL '24 hours', $3)
         ON CONFLICT (user_id) DO UPDATE SET token_hash = EXCLUDED.token_hash,
           expires_at = EXCLUDED.expires_at, demo = EXCLUDED.demo, created_at = NOW()`,
        [userId, hashToken(token), demo],
      );
      await client.query("COMMIT");
      transactionOpen = false;
      committed = true;
      if (mail.preview) {
        console.warn("Inscription en mode aperçu local : aucun e-mail n'a été envoyé.");
        return res.status(201).json({
          message: "Mode aperçu local : aucun e-mail n'a été envoyé.",
          preview: true,
          verificationUrl: `${mail.appUrl}/#verification=${token}`,
        });
      }
      try {
        const noticeAttachment = await createNoticePdfAttachment();
        await mail.transport.sendMail(verificationMessage(mail.from, email, mail.appUrl, token, noticeAttachment));
      } catch (error) {
        throw error;
      }
      return res.status(201).json({ message: "Vérifiez votre messagerie pour activer votre compte." });
    } catch (error) {
      if (client && transactionOpen) {
        try { await client.query("ROLLBACK"); } catch (rollbackError) { console.error("Signup rollback failed:", rollbackError.message); }
      }
      if (committed && demo && signupUserId && fallbackEligible) {
        try {
          await client.query("BEGIN");
          await client.query(
            "UPDATE users SET is_active = TRUE, email_verified_at = NULL, unverified_demo = TRUE WHERE id = $1",
            [signupUserId],
          );
          await client.query("DELETE FROM signup_verifications WHERE user_id = $1", [signupUserId]);
          const fallbackUser = await client.query(
            "SELECT id, association_id, role, session_version FROM users WHERE id = $1",
            [signupUserId],
          );
          const subscription = await client.query(
            "SELECT id FROM subscriptions WHERE association_id = $1 LIMIT 1",
            [fallbackUser.rows[0].association_id],
          );
          if (!subscription.rowCount) {
            await client.query(
              "INSERT INTO subscriptions (association_id, status) VALUES ($1, 'trialing')",
              [fallbackUser.rows[0].association_id],
            );
          }
          await client.query("COMMIT");
          const session = createAccessToken(fallbackUser.rows[0]);
          setAuthCookie(res, session.accessToken);
          return res.status(201).json({
            message: "Compte de démonstration activé hors ligne.",
            unverifiedDemo: true,
            ...session,
          });
        } catch (fallbackError) {
          console.error("Signup fallback failed:", fallbackError.message);
        }
      }
      if (error.code === "23505") return res.status(409).json({ error: "Cet identifiant est déjà utilisé. Réessayez pour recevoir un nouveau lien." });
      console.error("Signup failed:", error.message);
      return res.status(committed ? 502 : 500).json({
        error: committed
          ? "L'e-mail n'a pas pu être envoyé. Réessayez l'inscription pour recevoir un nouveau lien."
          : "Impossible de créer le compte.",
      });
    } finally { client?.release(); }
  });

  router.post("/verify-email", async (req, res) => {
    const token = req.body?.token;
    const password = req.body?.password;
    if (typeof token !== "string" || !/^[A-Za-z0-9_-]{43}$/.test(token) ||
        typeof password !== "string" || !password || password.length > 1024) {
      return res.status(400).json({ error: "Lien de validation invalide ou expiré." });
    }
    if (!process.env.JWT_SECRET) return res.status(503).json({ error: "Authentification non configurée." });
    let client;
    try {
      client = await pool.connect();
      await client.query("BEGIN");
      const verification = await client.query(
        `SELECT v.user_id, v.demo, u.association_id, u.password_hash, u.unverified_demo FROM signup_verifications v
         JOIN users u ON u.id = v.user_id
         WHERE v.token_hash = $1 AND v.expires_at > NOW() AND u.email_verified_at IS NULL
            AND u.is_active = FALSE AND u.unverified_demo = FALSE
         FOR UPDATE OF v, u`, [hashToken(token)],
      );
      if (!verification.rowCount) {
        await client.query("ROLLBACK");
        return res.status(400).json({ error: "Lien de validation invalide ou expiré. Réinscrivez-vous pour recevoir un nouveau lien." });
      }
      const record = verification.rows[0];
      if (!(await verifyPassword(password, record.password_hash))) {
        await client.query("ROLLBACK");
        return res.status(400).json({ error: "Mot de passe incorrect." });
      }
      const user = await client.query(
        `UPDATE users SET is_active = TRUE, email_verified_at = NOW(), unverified_demo = FALSE
         WHERE id = $1 RETURNING id, association_id, role, session_version`, [record.user_id],
      );
      await client.query("DELETE FROM signup_verifications WHERE user_id = $1", [record.user_id]);
      const subscription = await client.query(
        "SELECT id FROM subscriptions WHERE association_id = $1 LIMIT 1",
        [record.association_id],
      );
      if (!subscription.rowCount) {
        await client.query(
          "INSERT INTO subscriptions (association_id, status) VALUES ($1, 'trialing')",
          [record.association_id],
        );
      }
      await client.query("INSERT INTO welcome_mail_queue (user_id) VALUES ($1) ON CONFLICT (user_id) DO NOTHING", [record.user_id]);
      await client.query("COMMIT");
      const session = createAccessToken(user.rows[0]);
      setAuthCookie(res, session.accessToken);
      return res.json({ ...session, demo: record.demo });
    } catch (error) {
      if (client) {
        try { await client.query("ROLLBACK"); } catch (rollbackError) { console.error("Verification rollback failed:", rollbackError.message); }
      }
      console.error("Email verification failed:", error.message);
      return res.status(500).json({ error: "Validation impossible. Réessayez." });
    } finally { client?.release(); }
  });

  async function sendPendingWelcome() {
    let client;
    try {
      client = await pool.connect();
      await client.query("BEGIN");
      const job = await client.query(
        `SELECT q.user_id, u.email FROM welcome_mail_queue q JOIN users u ON u.id = q.user_id
         WHERE q.sent_at IS NULL AND q.next_attempt_at <= NOW()
         ORDER BY q.next_attempt_at FOR UPDATE OF q SKIP LOCKED LIMIT 1`,
      );
      if (job.rowCount) {
        const mail = getMailConfig();
        if (mail.preview) {
          await client.query("ROLLBACK");
          return;
        }
        try {
          const noticeAttachment = await createNoticePdfAttachment();
          await mail.transport.sendMail(welcomeMessage(mail.from, job.rows[0].email, noticeAttachment));
          await client.query("UPDATE welcome_mail_queue SET sent_at = NOW(), last_error = NULL WHERE user_id = $1", [job.rows[0].user_id]);
        } catch (error) {
          console.error("Welcome mail delivery failed:", error.message);
          await client.query(
            `UPDATE welcome_mail_queue SET attempts = attempts + 1, next_attempt_at = NOW() + INTERVAL '5 minutes',
             last_error = 'SMTP delivery failed' WHERE user_id = $1`, [job.rows[0].user_id],
          );
        }
      }
      await client.query("COMMIT");
    } catch (error) {
      if (client) {
        try { await client.query("ROLLBACK"); } catch (rollbackError) { console.error("Welcome queue rollback failed:", rollbackError.message); }
      }
      console.error("Welcome queue failed:", error.message);
    } finally { client?.release(); }
  }
  return { router, sendPendingWelcome };
}






