import crypto from "node:crypto";
import express from "express";
import { mailConfig } from "./registration.js";
import cryptoNode from "node:crypto";
import { queryLoginHistory } from "./loginHistory.js";

const emailPattern = /^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-z0-9](?:[a-z0-9.-]*[a-z0-9])?$/i;
const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const statuses = new Set(["draft", "approved", "sent", "discarded"]);
const agentNames = new Set(["help_desk", "bugs", "mails", "finance", "security"]);

function address(value) {
  if (typeof value !== "string" || value.length > 320 || /[\r\n]/.test(value)) return null;
  const cleaned = value.trim();
  const match = cleaned.match(/^(?:[^<>]*<)?([^<>\s]+@[^<>\s]+)>?$/);
  const email = match?.[1]?.toLowerCase();
  return email && emailPattern.test(email) ? email : null;
}

function recipients(value) {
  if (Array.isArray(value)) return value.flatMap(recipients);
  if (typeof value !== "string") return [];
  return value.split(",").map(address).filter(Boolean);
}

function normalize(body) {
  if (!body || typeof body !== "object" || Array.isArray(body)) throw new Error("Payload invalide.");
  const support = address(process.env.MUZIKI_SUPPORT_ALIAS);
  const relation = address(process.env.MUZIKI_RELATION_ALIAS);
  if (!support || !relation || support === relation) throw new Error("Configuration des alias invalide.");
  const destinations = [...recipients(body.deliveredTo), ...recipients(body.to)];
  const matched = destinations.find((destination) => destination === support || destination === relation);
  if (!matched) throw new Error("Destinataire hors périmètre.");
  const sender = address(body.from);
  const subject = typeof body.subject === "string" ? body.subject.trim() : "";
  const rawText = [body.bodyText, body.text, body.html].find((value) => typeof value === "string" && value.trim());
  const messageId = body.messageId == null || body.messageId === "" ? null : body.messageId;
  if (!sender || !subject || subject.length > 500 || typeof rawText !== "string" || !rawText.trim() ||
      rawText.length > 100000 || (messageId !== null && (typeof messageId !== "string" || !messageId.trim() || messageId.length > 500))) {
    throw new Error("Champs du message invalides.");
  }
  const received = body.receivedAt == null || body.receivedAt === "" ? new Date() : new Date(body.receivedAt);
  if (Number.isNaN(received.getTime())) throw new Error("Date de réception invalide.");
  const text = rawText === body.html && ![body.bodyText, body.text].some((value) => typeof value === "string" && value.trim())
    ? rawText.replace(/<script\b[^>]*>[\s\S]*?<\/script\s*>/gi, " ").replace(/<style\b[^>]*>[\s\S]*?<\/style\s*>/gi, " ").replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim()
    : rawText.trim();
  if (!text) throw new Error("Message vide.");
  const alias = matched === support ? "support" : "relation";
  const signals = `${subject} ${text}`.toLowerCase();
  const agents = alias === "support" ? ["help_desk"] : ["mails"];
  if (alias === "support" && /\b(bug|erreur|panne|crash|bloqu|incident)\w*/i.test(signals)) agents.push("bugs");
  if (alias === "relation" && /\b(factur|paiement|abonnement|stripe|rembours|prélèvement|prelevement)\w*/i.test(signals)) agents.push("finance");
  if (/\b(sécurité|securite|pirat|fraude|phishing|hameçonnage|mot de passe|fuite)\w*/i.test(signals)) agents.push("security");
  return {
    alias, sender, subject, text, receivedAt: received.toISOString(), messageId: messageId?.trim() || null, agents,
    summary: `${subject} — ${text.replace(/\s+/g, " ").slice(0, 240)}`,
    draft: `Bonjour,\n\nMerci pour votre message concernant « ${subject} ». Nous avons bien pris connaissance de votre demande et allons l'examiner.\n\nNous reviendrons vers vous dès que possible.\n\nBien cordialement,\nL'équipe Muziki`,
  };
}

export function createInboundMailRouter(pool) {
  const router = express.Router();
  router.post("/inbound-mail", async (req, res, next) => {
    const secret = process.env.MUZIKI_INBOUND_WEBHOOK_SECRET;
    const provided = req.get("x-muziki-webhook-secret") || "";
    if (!provided) return res.status(401).json({ error: "Authentification invalide." });
    if (!secret) return res.status(503).json({ error: "Webhook non configuré." });
    const hash = (value) => crypto.createHash("sha256").update(value).digest();
    if (!crypto.timingSafeEqual(hash(secret), hash(provided))) return res.status(401).json({ error: "Authentification invalide." });
    let mail;
    try { mail = normalize(req.body); } catch (error) {
      return res.status(error.message === "Configuration des alias invalide." ? 503 : 400).json({ error: error.message });
    }
    try {
      const users = await pool.query(
        "SELECT id, association_id FROM users WHERE LOWER(email) = $1 AND is_active = TRUE LIMIT 2", [mail.sender],
      );
      const match = users.rows.length === 1 ? users.rows[0] : null;
      const result = await pool.query(
        `WITH inserted AS (
           INSERT INTO inbound_mail_tickets (message_id, alias, sender, subject, body_text, received_at, association_id, user_id, agents, summary, draft)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)
           ON CONFLICT (message_id) DO NOTHING RETURNING id
         ), logged AS (
           INSERT INTO inbound_mail_events (ticket_id, event)
           SELECT id, 'received' FROM inserted
           UNION ALL SELECT id, 'security_signal' FROM inserted WHERE 'security' = ANY($9::text[])
           RETURNING ticket_id
         )
         SELECT id FROM inserted`,
        [mail.messageId, mail.alias, mail.sender, mail.subject, mail.text, mail.receivedAt,
          match?.association_id || null, match?.id || null, mail.agents, mail.summary, mail.draft],
      );
      return res.status(result.rowCount ? 201 : 200).json({ received: true, duplicate: !result.rowCount });
    } catch (error) { return next(error); }
  });
  return router;
}

export function createAnnouncementRouter(pool) {
  const router = express.Router();
  router.get("/announcement", async (_req, res) => {
    try {
      const result = await pool.query("SELECT message, active FROM site_announcement WHERE id = 1");
      const row = result.rows[0];
      return res.json({ active: Boolean(row?.active && row.message), message: row?.active ? row.message : "" });
    } catch { return res.json({ active: false, message: "" }); }
  });
  return router;
}

const stripeSubscriptionStatus = (status) => (status === "canceled" || status === "unpaid" || status === "incomplete_expired" ? "read_only" : status === "trialing" || status === "active" ? status : null);

export function createSuperAdminRouter(pool, { stripe = null, getMailConfig = mailConfig } = {}) {
  const router = express.Router();
  router.use((req, res, next) => req.auth.role === "super_admin" ? next() : res.status(403).json({ error: "Accès réservé au Super-Admin." }));

  router.get("/tickets", async (req, res, next) => {
    const { alias, agent, status } = req.query;
    if ((alias && !["support", "relation"].includes(alias)) || (agent && !agentNames.has(agent)) || (status && !statuses.has(status))) {
      return res.status(400).json({ error: "Filtre invalide." });
    }
    try {
      const result = await pool.query(
        `SELECT t.*, a.name AS association_name FROM inbound_mail_tickets t
         LEFT JOIN associations a ON a.id = t.association_id
         WHERE ($1::text IS NULL OR t.alias = $1)
           AND ($2::text IS NULL OR $2 = ANY(t.agents))
           AND ($3::text IS NULL OR t.status = $3)
         ORDER BY t.received_at DESC LIMIT 200`,
        [alias || null, agent || null, status || null],
      );
      return res.json(result.rows);
    } catch (error) { return next(error); }
  });

  router.patch("/tickets/:id", async (req, res, next) => {
    const { draft, status } = req.body || {};
    if (!uuidPattern.test(req.params.id) || (draft !== undefined && (typeof draft !== "string" || !draft.trim() || draft.length > 20000)) ||
        (status !== undefined && !statuses.has(status)) || (draft === undefined && status === undefined)) {
      return res.status(400).json({ error: "Modification invalide." });
    }
    try {
      const result = await pool.query(
        `WITH updated AS (
           UPDATE inbound_mail_tickets SET
             draft = COALESCE($2, draft),
             status = CASE WHEN $2 IS NOT NULL AND status = 'approved' THEN 'draft' ELSE COALESCE($3, status) END,
             updated_at = NOW()
           WHERE id = $1 AND status IN ('draft', 'approved')
             AND ($3 IS NULL OR ($2 IS NULL AND (($3 = 'approved' AND status = 'draft') OR ($3 = 'sent' AND status = 'approved') OR $3 = 'discarded')))
           RETURNING *
         ), logged AS (
           INSERT INTO inbound_mail_events (ticket_id, actor_id, event)
           SELECT id, $4, CASE WHEN $2 IS NOT NULL THEN 'edited' ELSE status END FROM updated
         )
         SELECT * FROM updated`,
        [req.params.id, draft === undefined ? null : draft.trim(), status || null, req.auth.sub],
      );
      if (!result.rowCount) return res.status(409).json({ error: "Ticket introuvable ou transition impossible." });
      return res.json(result.rows[0]);
    } catch (error) { return next(error); }
  });

  router.get("/overview", async (_req, res, next) => {
    try {
      const [counts, associations, events, users] = await Promise.all([
        pool.query("SELECT alias, status, COUNT(*)::int AS count FROM inbound_mail_tickets GROUP BY alias, status"),
        pool.query(`SELECT a.id, a.name, a.created_at, s.status, s.stripe_status, s.current_period_end
          FROM associations a LEFT JOIN LATERAL
          (SELECT status, stripe_status, current_period_end FROM subscriptions WHERE association_id = a.id ORDER BY updated_at DESC LIMIT 1) s ON TRUE
          ORDER BY a.name LIMIT 200`),
        pool.query(`SELECT e.event, e.created_at, t.subject, t.alias FROM inbound_mail_events e
          JOIN inbound_mail_tickets t ON t.id = e.ticket_id ORDER BY e.created_at DESC LIMIT 100`),
        pool.query(`SELECT id, association_id, email, login_id, role, is_active, email_verified_at, created_at
          FROM users ORDER BY (role = 'president') DESC, created_at LIMIT 2000`),
      ]);
      const accountsByAssociation = new Map();
      for (const user of users.rows) {
        if (!accountsByAssociation.has(user.association_id)) accountsByAssociation.set(user.association_id, []);
        accountsByAssociation.get(user.association_id).push(user);
      }
      const enriched = associations.rows.map((association) => {
        const accounts = accountsByAssociation.get(association.id) || [];
        return { ...association, accounts, contact: accounts.find((account) => account.role === "president") || accounts[0] || null };
      });
      return res.json({ counts: counts.rows, associations: enriched, events: events.rows });
    } catch (error) { return next(error); }
  });

  router.get("/health", async (_req, res) => {
    const started = Date.now();
    let database = { status: "error", detail: "Base injoignable." };
    try {
      await pool.query("SELECT 1");
      database = { status: "ok", latencyMs: Date.now() - started, detail: `SELECT 1 en ${Date.now() - started} ms` };
    } catch { /* détail générique : aucune information d'infrastructure exposée */ }
    let mail;
    try {
      const config = getMailConfig();
      mail = { status: "ok", detail: config.preview ? "Mode aperçu (aucun envoi réel)." : "Relais e-mail configuré." };
    } catch (error) { mail = { status: "warn", detail: error.message }; }
    const hasKey = Boolean(process.env.STRIPE_SECRET_KEY), hasWebhook = Boolean(process.env.STRIPE_WEBHOOK_SECRET);
    const stripeState = hasKey && hasWebhook
      ? { status: "ok", detail: "Clé et webhook Stripe configurés." }
      : { status: "warn", detail: `Non configuré : ${[!hasKey && "clé API", !hasWebhook && "webhook"].filter(Boolean).join(" et ")} manquant(e).` };
    return res.json({ api: { status: "ok", uptimeSeconds: Math.round(process.uptime()), detail: `Disponible depuis ${Math.round(process.uptime() / 60)} min` }, database, mail, stripe: stripeState });
  });

  router.post("/mail-test", async (req, res, next) => {
    let config;
    try { config = getMailConfig(); } catch (error) {
      return res.status(503).json({ code: "MAIL_NOT_CONFIGURED", error: error.message });
    }
    try {
      const user = await pool.query("SELECT email FROM users WHERE id = $1", [req.auth.sub]);
      const to = user.rows[0]?.email;
      if (!to) return res.status(400).json({ code: "NO_RECIPIENT", error: "Aucune adresse e-mail sur le compte Super-Admin." });
      if (config.preview) return res.json({ sent: false, preview: true, detail: "Mode aperçu : aucun e-mail réel envoyé." });
      await config.transport.sendMail({ from: config.from, to, subject: "Muziki — test du relais e-mail", text: "Ceci est un e-mail de test envoyé depuis la Console Super-Admin." });
      return res.json({ sent: true, to });
    } catch (error) {
      console.error("Super-Admin : test e-mail échoué :", error.message);
      return res.status(502).json({ code: "MAIL_SEND_FAILED", error: "Envoi du test impossible." });
    }
  });

  router.post("/stripe-sync", async (_req, res, next) => {
    if (!stripe || !process.env.STRIPE_SECRET_KEY) return res.status(503).json({ code: "STRIPE_NOT_CONFIGURED", error: "Stripe n'est pas configuré." });
    try {
      const rows = await pool.query("SELECT stripe_subscription_id FROM subscriptions WHERE stripe_subscription_id IS NOT NULL ORDER BY updated_at DESC LIMIT 50");
      let updated = 0, failed = 0;
      for (const row of rows.rows) {
        try {
          const sub = await stripe.subscriptions.retrieve(row.stripe_subscription_id);
          await pool.query(
            `UPDATE subscriptions SET stripe_status = $2, status = COALESCE($3, status),
               current_period_end = COALESCE(to_timestamp($4::double precision), current_period_end), updated_at = NOW()
             WHERE stripe_subscription_id = $1`,
            [row.stripe_subscription_id, sub.status, stripeSubscriptionStatus(sub.status), sub.current_period_end || null],
          );
          updated += 1;
        } catch { failed += 1; }
      }
      return res.json({ checked: rows.rows.length, updated, failed });
    } catch (error) { return next(error); }
  });

  router.get("/banner", async (_req, res, next) => {
    try {
      const result = await pool.query("SELECT message, active, updated_at FROM site_announcement WHERE id = 1");
      return res.json(result.rows[0] || { message: "", active: false, updated_at: null });
    } catch (error) { return next(error); }
  });

  router.put("/banner", async (req, res, next) => {
    const { message, active } = req.body || {};
    if (typeof active !== "boolean" || typeof message !== "string" || message.length > 500 || (active && !message.trim())) {
      return res.status(400).json({ error: "Annonce invalide (message requis, 500 caractères max)." });
    }
    try {
      const result = await pool.query(
        `INSERT INTO site_announcement (id, message, active, updated_by, updated_at) VALUES (1, $1, $2, $3, NOW())
         ON CONFLICT (id) DO UPDATE SET message = EXCLUDED.message, active = EXCLUDED.active, updated_by = EXCLUDED.updated_by, updated_at = NOW()
         RETURNING message, active, updated_at`,
        [message.trim(), active, req.auth.sub],
      );
      return res.json(result.rows[0]);
    } catch (error) { return next(error); }
  });
  router.get("/login-history", async (req, res, next) => {
    try {
      const result = await queryLoginHistory(pool, {
        q: req.query?.q || "",
        role: req.query?.role || "",
        associationId: req.query?.associationId || "",
        status: req.query?.status || "",
        limit: req.query?.limit || 100,
      });
      return res.json(result);
    } catch (error) {
      return next(error);
    }
  });

  router.post("/users/:userId/reset-password", async (req, res, next) => {
    const targetUserId = String(req.params?.userId || "").trim();
    if (!uuidPattern.test(targetUserId)) {
      return res.status(400).json({ error: "Identifiant utilisateur invalide." });
    }
    const mode = req.body?.mode === "link" ? "link" : "password";
    try {
      const userRes = await pool.query(
        "SELECT id, email, login_id, role, association_id, is_active FROM users WHERE id = $1 LIMIT 1",
        [targetUserId],
      );
      if (!userRes.rowCount) {
        return res.status(404).json({ error: "Compte utilisateur introuvable." });
      }
      const targetUser = userRes.rows[0];

      if (mode === "link") {
        let mail;
        try {
          mail = getMailConfig ? getMailConfig() : mailConfig();
        } catch (err) {
          return res.status(503).json({ code: "MAIL_NOT_CONFIGURED", error: err?.message || "Service e-mail non configuré." });
        }
        if (!targetUser.email) {
          return res.status(400).json({ error: "Ce compte n'a pas d'adresse e-mail enregistrée." });
        }
        const rawToken = cryptoNode.randomBytes(32).toString("base64url");
        const tokenHash = cryptoNode.createHash("sha256").update(rawToken).digest("hex");
        await pool.query(
          `INSERT INTO password_resets (user_id, token_hash, expires_at, created_at)
           VALUES ($1, $2, NOW() + INTERVAL '1 hour', NOW())
           ON CONFLICT (user_id) DO UPDATE SET token_hash = EXCLUDED.token_hash, expires_at = EXCLUDED.expires_at, created_at = NOW()`,
          [targetUser.id, tokenHash],
        );
        const resetUrl = `${mail.appUrl || ""}/#reset=${rawToken}`;
        if (!mail.preview && mail.transport) {
          await mail.transport.sendMail({
            from: mail.from,
            to: targetUser.email,
            subject: "Muziki — lien de réinitialisation de mot de passe",
            text: `Bonjour,\n\nUn administrateur a généré un lien de réinitialisation pour votre compte Muziki :\n${resetUrl}\n\nCe lien expire dans 1 heure.`,
          });
        }
        return res.json({
          mode: "link",
          userId: targetUser.id,
          preview: Boolean(mail.preview),
          resetUrl: mail.preview ? resetUrl : undefined,
          message: mail.preview
            ? "Lien de réinitialisation généré (mode aperçu local, aucun e-mail envoyé)."
            : `Lien de réinitialisation envoyé à ${targetUser.email}.`,
        });
      }

      const newPassword = typeof req.body?.newPassword === "string" ? req.body.newPassword : "";
      const policyOk = typeof validSignupPassword === "function"
        ? validSignupPassword(newPassword)
        : (newPassword.length >= 8 && /[A-Z]/.test(newPassword) && /[a-z]/.test(newPassword) && /\d/.test(newPassword));
      if (!policyOk || newPassword.length > 1024) {
        return res.status(400).json({
          error: "Mot de passe invalide : 8 caractères minimum avec au moins 1 majuscule, 1 minuscule et 1 chiffre.",
        });
      }

      let passwordHash;
      if (typeof hashPassword === "function") {
        passwordHash = await hashPassword(newPassword);
      } else {
        const iterations = 310000;
        const salt = cryptoNode.randomBytes(16);
        const derived = cryptoNode.pbkdf2Sync(newPassword, salt, iterations, 32, "sha256");
        passwordHash = `pbkdf2-sha256${iterations}${salt.toString("base64")}${derived.toString("base64")}`;
      }

      const updated = await pool.query(
        `UPDATE users
         SET password_hash = $1, session_version = COALESCE(session_version, 0) + 1
         WHERE id = $2
         RETURNING id, session_version`,
        [passwordHash, targetUser.id],
      );

      return res.json({
        mode: "password",
        userId: targetUser.id,
        sessionVersion: updated.rows[0]?.session_version ?? null,
        message: "Mot de passe réinitialisé et anciennes sessions révoquées.",
      });
    } catch (error) {
      return next(error);
    }
  });

  return router;
}