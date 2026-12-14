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

  const safeQuery = async (sql, params = []) => {
    try {
      return await pool.query(sql, params);
    } catch (error) {
      console.error("[Super-Admin] Requête d'inspection indisponible:", error.message);
      return { rows: [], rowCount: 0 };
    }
  };

  const isTestAssociation = (association, accounts = []) => {
    const values = [
      association?.name,
      ...accounts.flatMap((account) => [account.email, account.login_id]),
    ].map((value) => String(value || "").toLowerCase());
    return values.some((value) =>
      value.includes("muziki-test.fr")
      || value.includes("argn")
      || value.includes("isolation e2e")
      || value.includes("e2e-probe")
      || value.includes("test e2e")
    );
  };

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
      const [counts, associations, events, users, crisisTickets, correctionStats, handoverStats, contributionStats] = await Promise.all([
        pool.query("SELECT alias, status, COUNT(*)::int AS count FROM inbound_mail_tickets GROUP BY alias, status"),
        pool.query(`SELECT a.id, a.name, a.created_at,
          COALESCE(NULLIF(a.settings->>'currency', ''), 'EUR') AS currency,
          s.status, s.stripe_status, s.current_period_end, s.trial_ends_at, s.grace_ends_at,
          s.amount_cents, s.currency,
          (SELECT COUNT(*)::int FROM members m WHERE m.association_id = a.id AND m.archived_at IS NULL) AS active_member_count,
          (SELECT COUNT(*)::int FROM treasury_corrections tc WHERE tc.association_id = a.id) AS correction_count,
          (SELECT COALESCE(SUM(ABS(adjustment_amount)), 0) FROM treasury_corrections tc WHERE tc.association_id = a.id) AS correction_total
          FROM associations a LEFT JOIN LATERAL
          (SELECT status, stripe_status, current_period_end, trial_ends_at, grace_ends_at, amount_cents, currency
           FROM subscriptions WHERE association_id = a.id ORDER BY updated_at DESC LIMIT 1) s ON TRUE
          ORDER BY a.name LIMIT 200`),
        pool.query(`SELECT e.event, e.created_at, t.subject, t.alias FROM inbound_mail_events e
          JOIN inbound_mail_tickets t ON t.id = e.ticket_id ORDER BY e.created_at DESC LIMIT 100`),
        pool.query(`SELECT id, association_id, email, login_id, role, is_active, email_verified_at, created_at
          FROM users ORDER BY (role = 'president') DESC, created_at LIMIT 2000`),
        safeQuery(`SELECT association_id, sender, subject, body_text, received_at, status, agents
          FROM inbound_mail_tickets
          WHERE association_id IS NOT NULL
          ORDER BY received_at DESC LIMIT 500`),
        safeQuery(`SELECT association_id, COUNT(*)::int AS correction_count,
          COALESCE(SUM(ABS(adjustment_amount)), 0) AS correction_total
          FROM treasury_corrections
          GROUP BY association_id`),
        safeQuery(`SELECT association_id, COUNT(*)::int AS handover_count
          FROM office_handovers
          GROUP BY association_id`),
        safeQuery(`SELECT association_id,
          COUNT(DISTINCT member_id) FILTER (
            WHERE settlement_status <> 'rejected'
              AND EXTRACT(YEAR FROM encaissement_at) = EXTRACT(YEAR FROM NOW())
          )::int AS paid_member_count
          FROM contributions
          GROUP BY association_id`),
      ]);
      const accountsByAssociation = new Map();
      for (const user of users.rows) {
        if (!accountsByAssociation.has(user.association_id)) accountsByAssociation.set(user.association_id, []);
        accountsByAssociation.get(user.association_id).push(user);
      }
      const ticketsByAssociation = new Map();
      for (const ticket of crisisTickets.rows) {
        if (!ticketsByAssociation.has(ticket.association_id)) ticketsByAssociation.set(ticket.association_id, []);
        ticketsByAssociation.get(ticket.association_id).push(ticket);
      }
      const correctionsByAssociation = new Map(correctionStats.rows.map((row) => [row.association_id, row]));
      const handoversByAssociation = new Map(handoverStats.rows.map((row) => [row.association_id, row]));
      const contributionsByAssociation = new Map(contributionStats.rows.map((row) => [row.association_id, row]));
      const enriched = associations.rows.map((association) => {
        const accounts = accountsByAssociation.get(association.id) || [];
        const correction = correctionsByAssociation.get(association.id)
          || { correction_count: association.correction_count || 0, correction_total: association.correction_total || 0 };
        const handover = handoversByAssociation.get(association.id)
          || { handover_count: 0 };
        const contribution = contributionsByAssociation.get(association.id)
          || { paid_member_count: 0 };
        const ticketList = ticketsByAssociation.get(association.id) || [];
        const crisisFlags = [];
        const strikeText = ticketList.map((ticket) => `${ticket.subject || ""} ${ticket.body_text || ""}`).join(" ").toLowerCase();
        if (/\b(discorde|discord|tension|houleux|contest|menace)\w*/i.test(strikeText)) {
          crisisFlags.push("CONTESTATION_ASSOCIATIVE");
        }
        const demissionCount = ticketList.filter((ticket) =>
          /\b(demission|démission|demissions|démissions)\b/i.test(`${ticket.subject || ""} ${ticket.body_text || ""}`)
        ).length;
        if (demissionCount >= 2) {
          crisisFlags.push("DEMISSIONS_MULTIPLES");
        }
        if ((handover.handover_count || 0) >= 2) {
          crisisFlags.push("PASSATIONS_MULTIPLES");
        }
        if ((correction.correction_count || 0) > 0) {
          crisisFlags.push("RECTIFICATION_FINANCIERE");
        }
        if (Number(contribution.paid_member_count || 0) >= 0
            && Number(association.active_member_count || 0) - Number(contribution.paid_member_count || 0) >= 2) {
          crisisFlags.push("COTISATIONS_POTENTIELLEMENT_NON_DECLAREES");
        }
        if (ticketList.some((ticket) => (ticket.agents || []).includes("security"))) {
          crisisFlags.push("MAIL_HOULEUX_OU_SECURITE");
        }
        return {
          ...association,
          accounts,
          contact: accounts.find((account) => account.role === "president") || accounts[0] || null,
          is_test: isTestAssociation(association, accounts),
          crisis_flags: crisisFlags,
        };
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

  router.get("/associations/:associationId/history", async (req, res, next) => {
    const associationId = String(req.params.associationId || "");
    if (!uuidPattern.test(associationId)) {
      return res.status(400).json({ error: "Identifiant d'association invalide." });
    }
    try {
      const [associationResult, usersResult, subscriptionsResult, stripeResult, loginResult,
        handoverResult, assignmentResult, correctionResult, memberResult, ticketResult, currencyResult] =
        await Promise.all([
          safeQuery(`SELECT id, name, created_at, updated_at, settings
            FROM associations WHERE id = $1 LIMIT 1`, [associationId]),
          safeQuery(`SELECT id, email, login_id, role, is_active, email_verified_at, created_at
            FROM users WHERE association_id = $1 ORDER BY created_at DESC`, [associationId]),
          safeQuery(`SELECT id, status, stripe_status, stripe_subscription_id, checkout_session_id,
            amount_cents, currency, trial_ends_at, grace_ends_at, current_period_end,
            created_at, updated_at, canceled_at
            FROM subscriptions WHERE association_id = $1 ORDER BY updated_at DESC`, [associationId]),
          safeQuery(`SELECT event_id, event_type, processed_at AS created_at
            FROM stripe_events WHERE association_id = $1 ORDER BY processed_at DESC`, [associationId]),
          safeQuery(`SELECT id, user_id, login_identifier, role, success, failure_reason,
            ip_masked, location_label, device_summary, created_at
            FROM login_events WHERE association_id = $1 ORDER BY created_at DESC LIMIT 300`, [associationId]),
          safeQuery(`SELECT h.id, h.role_code, h.previous_member_id, h.new_member_id,
            h.reason, h.handed_over_at AS created_at,
            mp.first_name AS previous_first_name, mp.last_name AS previous_last_name,
            mn.first_name AS new_first_name, mn.last_name AS new_last_name
            FROM office_handovers h
            LEFT JOIN members mp ON mp.id = h.previous_member_id AND mp.association_id = h.association_id
            LEFT JOIN members mn ON mn.id = h.new_member_id AND mn.association_id = h.association_id
            WHERE h.association_id = $1 ORDER BY h.handed_over_at DESC`, [associationId]),
          safeQuery(`SELECT a.id, a.role_code, a.member_id, a.is_active, a.assigned_at, a.ended_at,
            m.first_name, m.last_name
            FROM office_role_assignments a
            LEFT JOIN members m ON m.id = a.member_id AND m.association_id = a.association_id
            WHERE a.association_id = $1 ORDER BY a.assigned_at DESC`, [associationId]),
          safeQuery(`SELECT id, member_id, contribution_id, target_type, member_name, category,
            currency, before_amount, adjustment_amount, after_amount, reason,
            corrected_by_name, corrected_by_role, created_at
            FROM treasury_corrections WHERE association_id = $1 ORDER BY created_at DESC LIMIT 500`, [associationId]),
          safeQuery(`SELECT id, first_name, last_name, email, phone, status, member_login,
            created_at, updated_at, last_login_at, archived_at
            FROM members WHERE association_id = $1 ORDER BY created_at DESC`, [associationId]),
          safeQuery(`SELECT t.id, t.subject, t.body_text, t.sender, t.status, t.agents,
            t.received_at AS created_at,
            (SELECT json_agg(json_build_object(
              'event', e.event, 'created_at', e.created_at
            ) ORDER BY e.created_at DESC)
             FROM inbound_mail_events e WHERE e.ticket_id = t.id) AS events
            FROM inbound_mail_tickets t
            WHERE t.association_id = $1 ORDER BY t.received_at DESC`, [associationId]),
          safeQuery(`SELECT id, action, actor_id, actor_name, actor_role, currency,
            reason, metadata, created_at
            FROM audit_logs
            WHERE association_id = $1 AND action = 'CHANGEMENT_DEVISE_ASSOCIATION'
            ORDER BY created_at DESC LIMIT 100`, [associationId]),
        ]);

      if (!associationResult.rows.length) {
        return res.status(404).json({ error: "Association introuvable." });
      }
      const association = associationResult.rows[0];
      const users = usersResult.rows;
      const subscriptions = subscriptionsResult.rows;
      const timeline = [];
      const add = (at, type, title, detail, severity = "INFO") => {
        if (!at) return;
        const date = new Date(at);
        if (Number.isNaN(date.getTime())) return;
        timeline.push({ at: date.toISOString(), type, title, detail: String(detail || ""), severity });
      };

      add(association.created_at, "Compte & Rôles", "Association créée", association.name || "Association");
      if (association.updated_at) add(association.updated_at, "Compte & Rôles", "Paramètres de l'association mis à jour", "Identité ou configuration modifiée");
      for (const user of users) {
        add(user.created_at, "Compte & Rôles", "Compte créé", `${user.email || user.login_id || "Compte"} · ${user.role || "rôle inconnu"} · ${user.is_active ? "actif" : "inactif"}`, user.is_active ? "OK" : "ALERTE");
        if (!user.email_verified_at) add(user.created_at, "Sécurité / API", "E-mail non validé", user.email || user.login_id || "Compte", "ALERTE");
      }
      for (const subscription of subscriptions) {
        add(subscription.created_at, "Abonnement & Stripe", "Abonnement enregistré", `${subscription.status || "statut inconnu"} · ${subscription.stripe_status || "Stripe non confirmé"}`, subscription.status === "active" ? "OK" : "ALERTE");
        add(subscription.updated_at, "Abonnement & Stripe", "Abonnement mis à jour", `${subscription.status || "statut inconnu"} · ${subscription.stripe_status || "Stripe non confirmé"}`, subscription.status === "active" ? "OK" : "ALERTE");
        if (subscription.canceled_at) add(subscription.canceled_at, "Abonnement & Stripe", "Abonnement annulé", "Lecture seule / annulation", "CRITIQUE");
      }
      for (const stripeEvent of stripeResult.rows) {
        add(stripeEvent.created_at, "Abonnement & Stripe", "Événement Stripe", `${stripeEvent.event_type} · ${stripeEvent.event_id}`, stripeEvent.event_type === "invoice.payment_failed" ? "CRITIQUE" : "INFO");
      }
      for (const login of loginResult.rows) {
        add(login.created_at, "Sécurité / API", login.success ? "Connexion réussie" : "Tentative de connexion échouée",
          `${login.login_identifier || "Identifiant inconnu"} · ${login.role || "rôle inconnu"} · ${login.ip_masked || "IP masquée"} · ${login.device_summary || "appareil inconnu"} · ${login.failure_reason || ""}`,
          login.success ? "OK" : "ALERTE");
      }
      for (const handover of handoverResult.rows) {
        add(handover.created_at, "Compte & Rôles", "Passation de rôle",
          `${handover.role_code} · ${[handover.previous_first_name, handover.previous_last_name].filter(Boolean).join(" ") || "ancien titulaire"} → ${[handover.new_first_name, handover.new_last_name].filter(Boolean).join(" ") || "nouveau titulaire"} · ${handover.reason || ""}`,
          "ALERTE");
      }
      for (const assignment of assignmentResult.rows) {
        add(assignment.assigned_at, "Compte & Rôles", "Rôle actif attribué",
          `${assignment.role_code} · ${[assignment.first_name, assignment.last_name].filter(Boolean).join(" ") || "Membre"} · ${assignment.is_active ? "actif" : "terminé"}`,
          assignment.is_active ? "OK" : "INFO");
      }
      for (const correction of correctionResult.rows) {
        add(correction.created_at, "Audit & Finances", "Rectification financière sensible",
          `${correction.member_name} · ${correction.before_amount} → ${correction.after_amount} ${correction.currency} · ${correction.reason} · ${correction.corrected_by_name || ""}`,
          "CRITIQUE");
      }
      for (const currencyChange of currencyResult.rows) {
        const metadata = currencyChange.metadata && typeof currencyChange.metadata === "object"
          ? currencyChange.metadata
          : {};
        const oldCurrency = String(metadata.old_currency || "").trim().toUpperCase();
        const newCurrency = String(metadata.new_currency || currencyChange.currency || "").trim().toUpperCase();
        const author = String(metadata.author?.name || currencyChange.actor_name || "Super-Admin").trim();
        add(currencyChange.created_at, "Compte & Rôles", "Devise de l'association modifiée",
          `${oldCurrency || "—"} → ${newCurrency || "—"} · Auteur : ${author} · ${currencyChange.actor_role || "super_admin"}`,
          "ALERTE");
      }
      for (const member of memberResult.rows) {
        add(member.created_at, "Compte & Rôles", "Membre ajouté",
          `${[member.first_name, member.last_name].filter(Boolean).join(" ") || "Membre"} · ${member.email || member.member_login || "sans identifiant"} · ${member.status || "actif"}`,
          "INFO");
        if (member.last_login_at) add(member.last_login_at, "Compte & Rôles", "Connexion membre", `${[member.first_name, member.last_name].filter(Boolean).join(" ") || "Membre"}`, "OK");
        if (member.archived_at) add(member.archived_at, "Compte & Rôles", "Membre archivé", `${[member.first_name, member.last_name].filter(Boolean).join(" ") || "Membre"}`, "ALERTE");
      }
      for (const ticket of ticketResult.rows) {
        add(ticket.created_at, "Sécurité / API", "Échange e-mail",
          `${ticket.subject} · ${ticket.sender} · ${ticket.status}`,
          (ticket.agents || []).includes("security") ? "CRITIQUE" : "ALERTE");
      }

      const anomalies = [];
      if (users.some((user) => !user.email_verified_at)) anomalies.push({ severity: "ALERTE", label: "E-mail non validé" });
      if (subscriptions.some((subscription) => !subscription.stripe_status)) anomalies.push({ severity: "ALERTE", label: "Stripe non confirmé" });
      if (correctionResult.rows.length) anomalies.push({ severity: "CRITIQUE", label: "Rectification financière sensible" });
      if (ticketResult.rows.some((ticket) => (ticket.agents || []).includes("security"))) anomalies.push({ severity: "CRITIQUE", label: "Échange e-mail sensible" });

      timeline.sort((a, b) => new Date(b.at).getTime() - new Date(a.at).getTime());
      return res.json({
        association: {
          id: association.id,
          name: association.name,
          created_at: association.created_at,
          updated_at: association.updated_at,
          currency: /^[A-Z]{3}$/.test(String(association.settings?.currency || "").trim().toUpperCase())
            ? String(association.settings.currency).trim().toUpperCase()
            : "EUR",
          is_test: isTestAssociation(association, users),
        },
        roles: users,
        subscriptions,
        members: memberResult.rows,
        anomalies,
        timeline,
      });
    } catch (error) {
      return next(error);
    }
  });

  router.patch("/associations/:associationId/currency", async (req, res, next) => {
    const associationId = String(req.params.associationId || "");
    const currency = String(req.body?.currency || "").trim().toUpperCase();
    if (!uuidPattern.test(associationId)) {
      return res.status(400).json({ error: "Identifiant d'association invalide." });
    }
    if (!["EUR", "XAF", "XOF", "USD", "CDF", "GBP"].includes(currency)) {
      return res.status(400).json({ error: "Devise invalide. Choisissez EUR, XAF, XOF, USD, CDF ou GBP." });
    }

    let client;
    try {
      client = await pool.connect();
      await client.query("BEGIN");
      const associationResult = await client.query(
        "SELECT id, name, settings FROM associations WHERE id = $1 FOR UPDATE",
        [associationId],
      );
      if (!associationResult.rowCount) {
        await client.query("ROLLBACK");
        return res.status(404).json({ error: "Association introuvable." });
      }

      const association = associationResult.rows[0];
      const oldCurrency = /^[A-Z]{3}$/.test(
        String(association.settings?.currency || "").trim().toUpperCase(),
      )
        ? String(association.settings.currency).trim().toUpperCase()
        : "EUR";

      if (oldCurrency === currency) {
        await client.query("COMMIT");
        return res.json({
          updated: false,
          association: { id: association.id, name: association.name, currency },
        });
      }

      const actorResult = await client.query(
        "SELECT id, email, login_id, role, association_id FROM users WHERE id = $1 LIMIT 1",
        [req.auth.sub],
      );
      const actor = actorResult.rows[0] || null;
      const actorId = actor?.association_id === associationId ? actor.id : null;
      const actorName = String(actor?.email || actor?.login_id || "Super-Admin").trim();
      const actorRole = "super_admin";

      const updated = await client.query(
        `UPDATE associations
         SET settings = COALESCE(settings, '{}'::jsonb) || jsonb_build_object('currency', $2::text),
             updated_at = NOW()
         WHERE id = $1
         RETURNING id, name, settings`,
        [associationId, currency],
      );
      await client.query(
        `UPDATE association_bank_accounts
         SET currency = $2, updated_at = NOW()
         WHERE association_id = $1`,
        [associationId, currency],
      );
      await client.query(
        `INSERT INTO audit_logs
           (association_id, action, entity_type, entity_id, actor_id, actor_name, actor_role,
            currency, reason, metadata)
         VALUES ($1, 'CHANGEMENT_DEVISE_ASSOCIATION', 'association', $1, $2, $3, $4,
                 $5, $6, $7::jsonb)
         RETURNING id, created_at`,
        [
          associationId,
          actorId,
          actorName,
          actorRole,
          currency,
          "Modification de la devise de l'association demandée par le Super-Admin.",
          JSON.stringify({
            old_currency: oldCurrency,
            new_currency: currency,
            author: { id: req.auth.sub || null, name: actorName, role: actorRole },
          }),
        ],
      );
      await client.query("COMMIT");
      const row = updated.rows[0];
      return res.json({
        updated: true,
        old_currency: oldCurrency,
        association: {
          id: row.id,
          name: row.name,
          currency,
        },
      });
    } catch (error) {
      if (client) await client.query("ROLLBACK").catch(() => {});
      return next(error);
    } finally {
      if (client) client.release();
    }
  });

  router.post("/associations/:associationId/test-observer", async (req, res, next) => {
    const associationId = String(req.params.associationId || "");
    if (!uuidPattern.test(associationId)) return res.status(400).json({ error: "Identifiant d'association invalide." });
    try {
      const [associationResult, usersResult, adminResult] = await Promise.all([
        safeQuery("SELECT id, name FROM associations WHERE id = $1 LIMIT 1", [associationId]),
        safeQuery("SELECT email, login_id, role FROM users WHERE association_id = $1", [associationId]),
        safeQuery("SELECT email, login_id FROM users WHERE id = $1 LIMIT 1", [req.auth.sub]),
      ]);
      if (!associationResult.rows.length) return res.status(404).json({ error: "Association introuvable." });
      if (!isTestAssociation(associationResult.rows[0], usersResult.rows)) {
        return res.status(403).json({ error: "Rattachement observateur réservé aux associations de test." });
      }
      const adminEmail = String(adminResult.rows[0]?.email || adminResult.rows[0]?.login_id || "").trim().toLowerCase();
      if (!adminEmail) return res.status(400).json({ error: "E-mail administrateur introuvable." });

      const existing = await pool.query(
        "SELECT id FROM members WHERE association_id = $1 AND LOWER(COALESCE(email, '')) = $2 LIMIT 1",
        [associationId, adminEmail],
      );
      let member;
      if (existing.rowCount) {
        member = await pool.query(
          `UPDATE members
           SET status = 'test_observer',
               details = COALESCE(details, '{}'::jsonb) || '{"observateur_super_admin":true}'::jsonb,
               archived_at = NULL,
               updated_at = NOW()
           WHERE id = $1 AND association_id = $2
           RETURNING id, first_name, last_name, email, member_login, status, details`,
          [existing.rows[0].id, associationId],
        );
      } else {
        member = await pool.query(
          `INSERT INTO members
            (association_id, first_name, last_name, email, member_login, status, details)
           VALUES ($1, 'Admin', 'Observateur', $2, $3, 'test_observer',
             '{"observateur_super_admin":true,"test_e2e":true}'::jsonb)
           RETURNING id, first_name, last_name, email, member_login, status, details`,
          [associationId, adminEmail, `admin-observateur-${associationId.slice(0, 8)}`],
        );
      }
      return res.status(201).json({
        member: member.rows[0],
        login: { identifier: adminEmail, defaultPassword: "Muziki@2026" },
        note: "Observateur ajouté sans privilèges de bureau.",
      });
    } catch (error) {
      return next(error);
    }
  });

  router.delete("/associations/:associationId/test-data", async (req, res, next) => {
    const associationId = String(req.params.associationId || "");
    if (!uuidPattern.test(associationId)) return res.status(400).json({ error: "Identifiant d'association invalide." });
    try {
      const [associationResult, usersResult] = await Promise.all([
        safeQuery("SELECT id, name FROM associations WHERE id = $1 LIMIT 1", [associationId]),
        safeQuery("SELECT email, login_id, role FROM users WHERE association_id = $1", [associationId]),
      ]);
      if (!associationResult.rows.length) return res.status(404).json({ error: "Association introuvable." });
      if (!isTestAssociation(associationResult.rows[0], usersResult.rows)) {
        return res.status(403).json({ error: "Suppression automatique réservée aux associations de test." });
      }
      const deleted = await pool.query(
        "DELETE FROM associations WHERE id = $1 RETURNING id, name",
        [associationId],
      );
      if (!deleted.rowCount) return res.status(404).json({ error: "Association introuvable." });
      return res.json({ deleted: true, association: deleted.rows[0] });
    } catch (error) {
      return next(error);
    }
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