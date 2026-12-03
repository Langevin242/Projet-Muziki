import crypto from "node:crypto";
import path from "node:path";
import { fileURLToPath } from "node:url";
import express from "express";
import { renderMuzikiHeader } from "./muziki-header.js";
import { mailConfig } from "./registration.js";

const logoPath = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "public", "logo.png");
const hashToken = (token) => crypto.createHash("sha256").update(token).digest("hex");
const GENERIC_MESSAGE = "Si un compte correspond à cet identifiant, un e-mail contenant un lien de renouvellement vient d'être envoyé (valable 1 heure).";

function resetMessage(from, to, appUrl, token) {
  const url = `${appUrl}/#reset=${token}`;
  const htmlUrl = url.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  return {
    from, to, subject: "Muziki — renouvelez votre mot de passe",
    text: `Bonjour,\n\nPour choisir un nouveau mot de passe Muziki, ouvrez ce lien :\n${url}\n\nCe lien expire dans 1 heure et ne peut être utilisé qu'une fois.\nSi vous n'êtes pas à l'origine de cette demande, ignorez cet e-mail : votre mot de passe actuel reste valable.\n\nL'équipe Muziki`,
    html: `
${renderMuzikiHeader({ docType: "Muziki", subtitle: "Gestion et vie associative", docMeta: "Mot de passe" })}
<p>Bonjour,</p><p><a href="${htmlUrl}">Choisissez un nouveau mot de passe</a> pour votre compte Muziki.</p><p>Ce lien expire dans 1 heure et ne peut être utilisé qu'une fois. Si vous n'êtes pas à l'origine de cette demande, ignorez cet e-mail : votre mot de passe actuel reste valable.</p><p>L'équipe Muziki</p>`,
    attachments: [{ filename: "logo.png", path: logoPath, cid: "muziki-logo" }],
  };
}

export function createPasswordReset({ pool, hashPassword, validSignupPassword, getMailConfig = mailConfig }) {
  const router = express.Router();

  router.post("/forgot-password", async (req, res) => {
    const loginId = typeof req.body?.loginId === "string" ? req.body.loginId.trim().toLowerCase() : "";
    if (!loginId || loginId.length > 120) {
      return res.status(400).json({ error: "Saisissez votre identifiant ou votre adresse e-mail." });
    }
    let mail;
    try { mail = getMailConfig(); } catch (error) {
      console.error("Password reset mail configuration:", error.message);
      return res.status(503).json({ code: "MAIL_NOT_CONFIGURED", error: "L'envoi des e-mails n'est pas configuré : le renouvellement automatique est indisponible. Contactez le support." });
    }
    if (mail.preview) {
      const localAddress = ["127.0.0.1", "::1", "::ffff:127.0.0.1"].includes(req.socket.remoteAddress);
      const localHost = ["localhost", "127.0.0.1", "[::1]"].includes(req.hostname);
      if (!localAddress || !localHost || req.get("forwarded") || req.get("x-forwarded-for") ||
          req.get("x-forwarded-host") || req.get("x-forwarded-proto") || req.get("x-real-ip")) {
        return res.status(403).json({ error: "Le mode aperçu est réservé aux requêtes locales directes." });
      }
    }
    try {
      const token = crypto.randomBytes(32).toString("base64url");
      const user = await pool.query(
        `SELECT id, email FROM users
         WHERE (LOWER(login_id) = $1 OR LOWER(email) = $1) AND is_active = TRUE
           AND (email_verified_at IS NOT NULL OR unverified_demo = TRUE)
         ORDER BY email_verified_at DESC NULLS LAST LIMIT 1`, [loginId],
      );
      if (user.rowCount) {
        const saved = await pool.query(
          `INSERT INTO password_resets (user_id, token_hash, expires_at)
           VALUES ($1, $2, NOW() + INTERVAL '1 hour')
           ON CONFLICT (user_id) DO UPDATE SET token_hash = EXCLUDED.token_hash,
             expires_at = EXCLUDED.expires_at, created_at = NOW()
           WHERE password_resets.created_at < NOW() - INTERVAL '60 seconds'
           RETURNING user_id`, [user.rows[0].id, hashToken(token)],
        );
        if (saved.rowCount) {
          if (mail.preview) {
            console.warn("Renouvellement en mode aperçu local : aucun e-mail n'a été envoyé.");
            return res.status(202).json({ message: "Mode aperçu local : aucun e-mail n'a été envoyé.", preview: true, resetUrl: `${mail.appUrl}/#reset=${token}` });
          }
          try {
            await mail.transport.sendMail(resetMessage(mail.from, user.rows[0].email, mail.appUrl, token));
          } catch (error) {
            console.error("Password reset mail delivery failed:", error.message);
            await pool.query("DELETE FROM password_resets WHERE user_id = $1", [user.rows[0].id]);
          }
        }
      }
      return res.status(202).json({ message: GENERIC_MESSAGE });
    } catch (error) {
      console.error("Password reset request failed:", error.message);
      return res.status(500).json({ error: "Demande impossible. Réessayez plus tard." });
    }
  });

  router.post("/reset-password", async (req, res) => {
    const token = req.body?.token;
    const password = req.body?.password;
    if (typeof token !== "string" || !/^[A-Za-z0-9_-]{43}$/.test(token)) {
      return res.status(400).json({ error: "Lien de renouvellement invalide ou expiré." });
    }
    if (typeof password !== "string" || password.length > 1024 || !validSignupPassword(password)) {
      return res.status(400).json({ error: "Mot de passe invalide : 8 caractères minimum avec une majuscule, une minuscule et un chiffre." });
    }
    let client;
    try {
      const passwordHash = await hashPassword(password);
      client = await pool.connect();
      await client.query("BEGIN");
      const found = await client.query(
        `SELECT r.user_id FROM password_resets r JOIN users u ON u.id = r.user_id
         WHERE r.token_hash = $1 AND r.expires_at > NOW() AND u.is_active = TRUE
         FOR UPDATE OF r, u`, [hashToken(token)],
      );
      if (!found.rowCount) {
        await client.query("ROLLBACK");
        return res.status(400).json({ error: "Lien de renouvellement invalide ou expiré. Refaites une demande." });
      }
      await client.query(
        "UPDATE users SET password_hash = $1, session_version = session_version + 1 WHERE id = $2",
        [passwordHash, found.rows[0].user_id],
      );
      await client.query("DELETE FROM password_resets WHERE user_id = $1", [found.rows[0].user_id]);
      await client.query("COMMIT");
      return res.json({ message: "Mot de passe renouvelé. Vous pouvez vous connecter." });
    } catch (error) {
      if (client) {
        try { await client.query("ROLLBACK"); } catch (rollbackError) { console.error("Password reset rollback failed:", rollbackError.message); }
      }
      console.error("Password reset failed:", error.message);
      return res.status(500).json({ error: "Renouvellement impossible. Réessayez." });
    } finally { client?.release(); }
  });

  return { router };
}
