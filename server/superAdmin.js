import crypto from "node:crypto";
import express from "express";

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

export function createSuperAdminRouter(pool) {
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
      const [counts, associations, events] = await Promise.all([
        pool.query("SELECT alias, status, COUNT(*)::int AS count FROM inbound_mail_tickets GROUP BY alias, status"),
        pool.query(`SELECT a.id, a.name, s.status, s.stripe_status, s.current_period_end
          FROM associations a LEFT JOIN LATERAL
          (SELECT status, stripe_status, current_period_end FROM subscriptions WHERE association_id = a.id ORDER BY updated_at DESC LIMIT 1) s ON TRUE
          ORDER BY a.name LIMIT 200`),
        pool.query(`SELECT e.event, e.created_at, t.subject, t.alias FROM inbound_mail_events e
          JOIN inbound_mail_tickets t ON t.id = e.ticket_id ORDER BY e.created_at DESC LIMIT 100`),
      ]);
      return res.json({ counts: counts.rows, associations: associations.rows, events: events.rows });
    } catch (error) { return next(error); }
  });
  return router;
}
