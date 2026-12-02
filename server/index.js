import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import express from "express";
import pg from "pg";
import Stripe from "stripe";

const { Pool } = pg;
const app = express();
const databaseUrl = process.env.DATABASE_URL;
const parsedDatabaseUrl = databaseUrl ? new URL(databaseUrl) : null;
const isNeonDatabase = parsedDatabaseUrl?.hostname.endsWith(".neon.tech") === true;
const databaseSslMode = parsedDatabaseUrl?.searchParams.get("sslmode")?.toLowerCase();
if (
  isNeonDatabase &&
  databaseSslMode &&
  !["require", "verify-ca", "verify-full"].includes(databaseSslMode)
) {
  throw new Error("Neon PostgreSQL connections must use SSL.");
}
const pool = new Pool({
  connectionString: databaseUrl,
  ...(isNeonDatabase && !databaseSslMode
    ? { ssl: { rejectUnauthorized: true } }
    : {}),
  max: 5,
  connectionTimeoutMillis: 5000,
  idleTimeoutMillis: 30000,
});
pool.on("error", (error) => {
  console.error("Unexpected PostgreSQL pool error:", error.message);
});
const stripe = process.env.STRIPE_SECRET_KEY
  ? new Stripe(process.env.STRIPE_SECRET_KEY)
  : null;
const stripeWebhookSecret = process.env.STRIPE_WEBHOOK_SECRET;
const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const allowedOrigins = String(
  process.env.CORS_ALLOWED_ORIGINS || "https://muzikigo.onrender.com",
)
  .split(",")
  .map((origin) => origin.trim())
  .filter(Boolean);

app.use((req, res, next) => {
  const origin = req.get("origin");
  if (origin && allowedOrigins.includes(origin)) {
    res.setHeader("Access-Control-Allow-Origin", origin);
    res.setHeader("Vary", "Origin");
    res.setHeader("Access-Control-Allow-Headers", "Authorization, Content-Type, Stripe-Signature, X-Association-ID");
    res.setHeader("Access-Control-Allow-Methods", "GET, POST, PUT, PATCH, DELETE, OPTIONS");
  }
  if (req.method === "OPTIONS") return res.sendStatus(origin && allowedOrigins.includes(origin) ? 204 : 403);
  return next();
});

function decodeBase64Url(value) {
  return Buffer.from(value.replace(/-/g, "+").replace(/_/g, "/"), "base64");
}

function verifyAccessToken(token) {
  if (!process.env.JWT_SECRET) throw new Error("JWT_SECRET is not configured");
  const [encodedHeader, encodedPayload, encodedSignature] = String(token || "").split(".");
  if (!encodedHeader || !encodedPayload || !encodedSignature) return null;

  let header;
  let claims;
  try {
    header = JSON.parse(decodeBase64Url(encodedHeader).toString("utf8"));
    claims = JSON.parse(decodeBase64Url(encodedPayload).toString("utf8"));
  } catch {
    return null;
  }
  if (header.alg !== "HS256" || !claims.sub || !Number.isFinite(claims.exp) || claims.exp <= Date.now() / 1000) {
    return null;
  }

  const expected = crypto
    .createHmac("sha256", process.env.JWT_SECRET)
    .update(`${encodedHeader}.${encodedPayload}`)
    .digest();
  const actual = decodeBase64Url(encodedSignature);
  if (actual.length !== expected.length || !crypto.timingSafeEqual(actual, expected)) return null;
  return claims;
}

function encodeBase64Url(value) {
  return Buffer.from(value).toString("base64url");
}

function createAccessToken(user) {
  const expiresAt = Math.floor(Date.now() / 1000) + 8 * 60 * 60;
  const encodedHeader = encodeBase64Url(JSON.stringify({ alg: "HS256", typ: "JWT" }));
  const encodedPayload = encodeBase64Url(
    JSON.stringify({
      sub: user.id,
      association_id: user.association_id,
      role: user.role,
      iat: Math.floor(Date.now() / 1000),
      exp: expiresAt,
    }),
  );
  const unsignedToken = `${encodedHeader}.${encodedPayload}`;
  const signature = crypto
    .createHmac("sha256", process.env.JWT_SECRET)
    .update(unsignedToken)
    .digest("base64url");
  return {
    accessToken: `${unsignedToken}.${signature}`,
    associationId: user.association_id,
    role: user.role,
    expiresAt: expiresAt * 1000,
  };
}

function derivePassword(password, salt, iterations) {
  return new Promise((resolve, reject) => {
    crypto.pbkdf2(password, salt, iterations, 32, "sha256", (error, derivedKey) => {
      if (error) reject(error);
      else resolve(derivedKey);
    });
  });
}

async function hashPassword(password) {
  const iterations = 310000;
  const salt = crypto.randomBytes(16);
  const hash = await derivePassword(password, salt, iterations);
  return `pbkdf2-sha256$${iterations}$${salt.toString("base64")}$${hash.toString("base64")}`;
}

async function verifyPassword(password, encodedHash) {
  const [algorithm, iterationsText, saltText, hashText] = String(encodedHash || "").split("$");
  const iterations = Number(iterationsText);
  if (
    algorithm !== "pbkdf2-sha256" ||
    !Number.isInteger(iterations) ||
    iterations < 100000 ||
    iterations > 600000 ||
    !saltText ||
    !hashText
  ) {
    return false;
  }
  const salt = Buffer.from(saltText, "base64");
  const expected = Buffer.from(hashText, "base64");
  if (salt.length < 16 || expected.length !== 32) return false;
  const actual = await derivePassword(password, salt, iterations);
  return crypto.timingSafeEqual(actual, expected);
}

function validSignupPassword(password) {
  return (
    password.length >= 7 &&
    /[A-Z]/.test(password) &&
    /\d/.test(password) &&
    /[^A-Za-z0-9]/.test(password)
  );
}
async function requireAssociation(req, res, next) {
  const authorization = req.get("authorization") || "";
  const token = authorization.startsWith("Bearer ") ? authorization.slice(7) : "";
  let claims;
  try {
    claims = verifyAccessToken(token);
  } catch {
    return res.status(503).json({ error: "Authentication is not configured." });
  }
  if (!claims) return res.status(401).json({ error: "Authentication required." });

  const associationId = req.get("x-association-id") || claims.association_id;
  if (!uuidPattern.test(String(associationId || ""))) {
    return res.status(400).json({ error: "A valid association_id is required." });
  }
  if (claims.association_id && claims.association_id !== associationId) {
    return res.status(403).json({ error: "Association access denied." });
  }

  try {
    const membership = await pool.query(
      `SELECT a.id AS association_id
       FROM users u
       JOIN associations a ON a.id = u.association_id
       WHERE u.id = $1 AND u.association_id = $2 AND u.is_active = TRUE`,
      [claims.sub, associationId],
    );
    if (!membership.rowCount) return res.status(403).json({ error: "Association access denied." });

    const subscriptionResult = await pool.query(
      `SELECT id, status, trial_ends_at, grace_ends_at, current_period_end
       FROM subscriptions
       WHERE association_id = $1
       ORDER BY updated_at DESC
       LIMIT 1`,
      [associationId],
    );
    req.auth = claims;
    req.associationId = associationId;
    req.subscription = subscriptionResult.rows[0] || null;

    if (
      req.subscription?.status === "trialing" &&
      req.subscription.trial_ends_at &&
      new Date(req.subscription.trial_ends_at).getTime() <= Date.now()
    ) {
      const updated = await pool.query(
        `UPDATE subscriptions
         SET status = CASE
               WHEN trial_ends_at + INTERVAL '7 days' > NOW() THEN 'grace_period'
               ELSE 'read_only'
             END,
             grace_ends_at = trial_ends_at + INTERVAL '7 days',
             updated_at = NOW()
         WHERE id = $1
         RETURNING id, status, trial_ends_at, grace_ends_at, current_period_end`,
        [req.subscription.id],
      );
      req.subscription = updated.rows[0];
    }

    if (
      req.subscription?.status === "grace_period" &&
      req.subscription.grace_ends_at &&
      new Date(req.subscription.grace_ends_at).getTime() <= Date.now()
    ) {
      const updated = await pool.query(
        `UPDATE subscriptions
         SET status = 'read_only', updated_at = NOW()
         WHERE id = $1
         RETURNING id, status, trial_ends_at, grace_ends_at, current_period_end`,
        [req.subscription.id],
      );
      req.subscription = updated.rows[0];
    }
    return next();
  } catch (error) {
    return next(error);
  }
}

function enforceSubscriptionWritePolicy(req, res, next) {
  const isWrite = ["POST", "PUT", "PATCH", "DELETE"].includes(req.method);
  const isExemptPath =
    req.path.startsWith("/exports") ||
    req.path.startsWith("/billing") ||
    req.path.startsWith("/stripe") ||
    req.path.startsWith("/webhooks/");
  if (
    isWrite &&
    !isExemptPath &&
    (!req.subscription || ["read_only", "canceled"].includes(req.subscription.status))
  ) {
    return res.status(423).json({
      error: "Subscription is read-only. Renew the subscription to restore write access.",
      subscriptionStatus: req.subscription?.status || "read_only",
    });
  }
  return next();
}

function stripeAssociationId(object) {
  const metadataId =
    object?.metadata?.association_id ||
    object?.subscription_details?.metadata?.association_id ||
    object?.parent?.subscription_details?.metadata?.association_id;
  return uuidPattern.test(String(metadataId || "")) ? metadataId : null;
}

function stripeCustomerId(object) {
  const customer = object?.customer;
  return typeof customer === "string" ? customer : customer?.id || null;
}

function stripeSubscriptionId(object) {
  const subscription =
    object?.subscription ||
    object?.parent?.subscription_details?.subscription;
  if (typeof subscription === "string") return subscription;
  if (subscription?.id) return subscription.id;
  return object?.object === "subscription" ? object.id : null;
}

async function findAssociationId(client, eventType, object) {
  const metadataId = stripeAssociationId(object);
  const customerId = stripeCustomerId(object);
  const subscriptionId = stripeSubscriptionId(object);

  if (metadataId) {
    const association = await client.query(
      "SELECT id FROM associations WHERE id = $1",
      [metadataId],
    );
    if (association.rowCount) return association.rows[0].id;
  }
  if (subscriptionId && eventType !== "checkout.session.completed") {
    const subscription = await client.query(
      "SELECT association_id FROM subscriptions WHERE stripe_subscription_id = $1",
      [subscriptionId],
    );
    if (subscription.rowCount) return subscription.rows[0].association_id;
  }
  if (customerId) {
    const association = await client.query(
      "SELECT id FROM associations WHERE stripe_customer_id = $1",
      [customerId],
    );
    if (association.rowCount) return association.rows[0].id;
  }
  return null;
}

app.post(
  "/api/webhooks/stripe",
  express.raw({ type: "application/json" }),
  async (req, res) => {
    if (!stripe || !stripeWebhookSecret) {
      return res.status(503).json({ error: "Stripe webhook is not configured." });
    }

    let event;
    try {
      event = stripe.webhooks.constructEvent(
        req.body,
        req.get("stripe-signature"),
        stripeWebhookSecret,
      );
    } catch {
      return res.status(400).json({ error: "Invalid Stripe webhook signature." });
    }

    const object = event.data?.object || {};
    const supportedEvents = new Set([
      "checkout.session.completed",
      "invoice.paid",
      "invoice.payment_failed",
      "customer.subscription.deleted",
    ]);
    if (!supportedEvents.has(event.type)) return res.json({ received: true, ignored: true });

    let stripeSubscription = null;
    const subscriptionId = stripeSubscriptionId(object);
    if (event.type === "checkout.session.completed" && subscriptionId && stripe) {
      try {
        stripeSubscription = await stripe.subscriptions.retrieve(subscriptionId);
      } catch {
        return res.status(502).json({ error: "Could not retrieve the Stripe subscription." });
      }
    }

    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      const duplicate = await client.query(
        "SELECT event_id FROM stripe_events WHERE event_id = $1",
        [event.id],
      );
      if (duplicate.rowCount) {
        await client.query("COMMIT");
        return res.json({ received: true, duplicate: true });
      }

      const associationId = await findAssociationId(client, event.type, object);
      if (!associationId) {
        await client.query("ROLLBACK");
        return res.json({ received: true, ignored: true });
      }

      await client.query(
        `INSERT INTO stripe_events (event_id, association_id, event_type)
         VALUES ($1, $2, $3)`,
        [event.id, associationId, event.type],
      );

      if (event.type === "checkout.session.completed" && subscriptionId) {
        const status =
          stripeSubscription?.status === "trialing"
            ? "trialing"
            : object.payment_status === "paid"
              ? "active"
              : "read_only";
        const updatedSession = await client.query(
          `UPDATE subscriptions
           SET stripe_subscription_id = $1, stripe_customer_id = $2,
               status = $3, stripe_status = $4,
               current_period_end = to_timestamp($5::double precision),
               updated_at = NOW()
           WHERE association_id = $6 AND checkout_session_id = $7
           RETURNING id`,
          [
            subscriptionId,
            stripeCustomerId(object),
            status,
            stripeSubscription?.status || "unknown",
            stripeSubscription?.current_period_end || null,
            associationId,
            object.id,
          ],
        );
        if (!updatedSession.rowCount) {
          await client.query(
            `INSERT INTO subscriptions (
               association_id, checkout_session_id, stripe_subscription_id,
               stripe_customer_id, status, stripe_status, current_period_end, updated_at
             ) VALUES ($1, $2, $3, $4, $5, $6, to_timestamp($7::double precision), NOW())
             ON CONFLICT (stripe_subscription_id) DO UPDATE SET
               checkout_session_id = EXCLUDED.checkout_session_id,
               stripe_customer_id = EXCLUDED.stripe_customer_id,
               status = EXCLUDED.status,
               stripe_status = EXCLUDED.stripe_status,
               current_period_end = EXCLUDED.current_period_end,
               updated_at = NOW()`,
            [
              associationId,
              object.id,
              subscriptionId,
              stripeCustomerId(object),
              status,
              stripeSubscription?.status || "unknown",
              stripeSubscription?.current_period_end || null,
            ],
          );
        }
      } else if (event.type === "invoice.paid" && subscriptionId) {
        await client.query(
          `UPDATE subscriptions
           SET status = 'active', grace_ends_at = NULL,
               current_period_end = to_timestamp($2), updated_at = NOW()
           WHERE association_id = $1 AND stripe_subscription_id = $3`,
          [associationId, object.lines?.data?.[0]?.period?.end || null, subscriptionId],
        );
      } else if (event.type === "invoice.payment_failed" && subscriptionId) {
        await client.query(
          `UPDATE subscriptions
           SET status = 'grace_period', grace_ends_at = NOW() + INTERVAL '7 days',
               updated_at = NOW()
           WHERE association_id = $1 AND stripe_subscription_id = $2`,
          [associationId, subscriptionId],
        );
      } else if (event.type === "customer.subscription.deleted" && subscriptionId) {
        await client.query(
          `UPDATE subscriptions
           SET status = 'read_only', stripe_status = 'canceled',
               canceled_at = NOW(), grace_ends_at = NULL, updated_at = NOW()
           WHERE association_id = $1 AND stripe_subscription_id = $2`,
          [associationId, subscriptionId],
        );
      }

      await client.query("COMMIT");
      return res.json({ received: true });
    } catch (error) {
      await client.query("ROLLBACK");
      return res.status(500).json({ error: "Could not process Stripe event." });
    } finally {
      client.release();
    }
  },
);

app.get("/api/health", async (_req, res) => {
  try {
    await pool.query("SELECT 1");
    return res.json({ ok: true, database: "connected" });
  } catch (error) {
    console.error("Database health check failed:", error.message);
    return res.status(503).json({ ok: false, database: "unavailable" });
  }
});
app.use(express.json({ limit: "1mb" }));

app.post("/api/auth/signup", async (req, res) => {
  if (!process.env.JWT_SECRET) {
    return res.status(503).json({ error: "Authentication is not configured." });
  }

  const body = req.body || {};
  const loginId = String(body.loginId || "").trim().toLowerCase();
  const password = String(body.password || "");
  const email = String(body.email || "").trim().toLowerCase();
  const associationName = String(body.associationName || "").trim();
  if (
    !loginId ||
    loginId.length > 120 ||
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ||
    email.length > 254 ||
    associationName.length < 2 ||
    associationName.length > 200 ||
    !validSignupPassword(password)
  ) {
    return res.status(400).json({ error: "Les informations d’inscription sont invalides." });
  }

  let client;
  try {
    const passwordHash = await hashPassword(password);
    client = await pool.connect();
    await client.query("BEGIN");
    const associationResult = await client.query(
      "INSERT INTO associations (name) VALUES ($1) RETURNING id",
      [associationName],
    );
    const associationId = associationResult.rows[0].id;
    const userResult = await client.query(
      `INSERT INTO users (association_id, email, login_id, password_hash, role)
       VALUES ($1, $2, $3, $4, 'president')
       RETURNING id, association_id, role`,
      [associationId, email, loginId, passwordHash],
    );
    await client.query(
      "INSERT INTO subscriptions (association_id, status) VALUES ($1, 'trialing')",
      [associationId],
    );
    await client.query("COMMIT");
    return res.status(201).json(createAccessToken(userResult.rows[0]));
  } catch (error) {
    if (client) {
      try {
        await client.query("ROLLBACK");
      } catch (rollbackError) {
        console.error("Authentication signup rollback failed:", rollbackError.message);
      }
    }
    if (error.code === "23505") {
      return res.status(409).json({ error: "Cet identifiant est déjà utilisé." });
    }
    console.error("Authentication signup failed:", error.message);
    return res.status(500).json({ error: "Impossible de créer le compte." });
  } finally {
    client?.release();
  }
});

app.post("/api/auth/login", async (req, res) => {
  if (!process.env.JWT_SECRET) {
    return res.status(503).json({ error: "Authentication is not configured." });
  }
  const loginId = String(req.body?.loginId || "").trim();
  const password = String(req.body?.password || "");
  if (!loginId || !password || loginId.length > 120 || password.length > 1024) {
    return res.status(400).json({ error: "Identifiant ou mot de passe invalide." });
  }

  try {
    const result = await pool.query(
      `SELECT id, association_id, role, password_hash
       FROM users
       WHERE LOWER(login_id) = LOWER($1) AND is_active = TRUE
       LIMIT 1`,
      [loginId],
    );
    const user = result.rows[0];
    if (!user || !(await verifyPassword(password, user.password_hash))) {
      return res.status(401).json({ error: "Identifiant ou mot de passe incorrect." });
    }
    return res.json(createAccessToken(user));
  } catch (error) {
    console.error("Authentication login failed:", error.message);
    return res.status(500).json({ error: "Impossible d’ouvrir la session." });
  }
});

app.use("/api", requireAssociation, enforceSubscriptionWritePolicy);

function memberFromRow(row) {
  const details = row.details && typeof row.details === "object" ? row.details : {};
  return {
    id: row.id,
    nom: details.nom || row.full_name,
    prenom: details.prenom || "",
    telephone: row.phone || "",
    email: row.email || "",
    adresse: details.adresse || "",
    nom_conjoint: details.nom_conjoint || "",
    noms_enfants: details.noms_enfants || "",
    nom_pere: details.nom_pere || "",
    nom_mere: details.nom_mere || "",
    prenomPere: details.prenomPere || "",
    prenomMere: details.prenomMere || "",
    freresSoeurs: details.freresSoeurs || "",
    devise: details.devise || "EUR",
    statut: row.status,
    status: row.status,
    created_at: row.created_at,
  };
}

app.get("/api/members", async (req, res) => {
  try {
    const result = await pool.query(
      `SELECT id, full_name, email, phone, status, details, created_at
       FROM members
       WHERE association_id = $1
       ORDER BY created_at DESC`,
      [req.associationId],
    );
    return res.json(result.rows.map(memberFromRow));
  } catch (error) {
    console.error("Could not load association members:", error.message);
    return res.status(500).json({ error: "Could not load members." });
  }
});

app.post("/api/members/bulk", async (req, res) => {
  const raw = Array.isArray(req.body) ? req.body : req.body?.members;
  if (!Array.isArray(raw) || raw.length === 0 || raw.length > 500) {
    return res.status(400).json({ error: "A list of 1 to 500 members is required." });
  }
  const seen = new Set();
  const names = [];
  for (const item of raw) {
    const value = typeof item === "string"
      ? item
      : item && typeof item === "object"
        ? item.full_name || [item.prenom, item.nom].filter(Boolean).join(" ")
        : "";
    const name = typeof value === "string" ? value.trim().replace(/\s+/g, " ") : "";
    if (!name || name.length > 255) {
      return res.status(400).json({ error: "Each member needs a valid name." });
    }
    if (!seen.has(name.toLowerCase())) {
      seen.add(name.toLowerCase());
      names.push(name);
    }
  }
  try {
    const result = await pool.query(
      `INSERT INTO members (association_id, full_name, status, details)
       SELECT $1, n.name, 'retard', jsonb_build_object('nom', n.name, 'prenom', '', 'devise', 'EUR')
       FROM unnest($2::text[]) AS n(name)
       WHERE NOT EXISTS (
         SELECT 1 FROM members m
         WHERE m.association_id = $1 AND LOWER(m.full_name) = LOWER(n.name)
       )
       RETURNING id`,
      [req.associationId, names],
    );
    return res.status(201).json({
      inserted: result.rowCount,
      skipped: names.length - result.rowCount,
    });
  } catch (error) {
    console.error("Could not bulk import members:", error.message);
    return res.status(500).json({ error: "Could not import members." });
  }
});

app.post("/api/members", async (req, res) => {
  const body = req.body;
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return res.status(400).json({ error: "A member object is required." });
  }

  const text = (value) => typeof value === "string" ? value.trim() : "";
  const details = {
    nom: text(body.nom),
    prenom: text(body.prenom),
    adresse: text(body.adresse),
    nom_conjoint: text(body.nom_conjoint),
    noms_enfants: text(body.noms_enfants),
    nom_pere: text(body.nom_pere),
    nom_mere: text(body.nom_mere),
    prenomPere: text(body.prenomPere),
    prenomMere: text(body.prenomMere),
    freresSoeurs: text(body.freresSoeurs),
    devise: (text(body.devise) || "EUR").toUpperCase(),
  };
  const fullName = [details.prenom, details.nom].filter(Boolean).join(" ");
  const email = text(body.email);
  const phone = text(body.telephone);
  if (!fullName || fullName.length > 255 || email.length > 320 || phone.length > 100) {
    return res.status(400).json({ error: "Member name, email, or phone is invalid." });
  }
  if (!/^[A-Z]{3}$/.test(details.devise)) {
    return res.status(400).json({ error: "A three-letter currency code is required." });
  }

  try {
    const result = await pool.query(
      `INSERT INTO members (
         association_id, full_name, email, phone, status, details
       ) VALUES ($1, $2, NULLIF($3, ''), NULLIF($4, ''), 'retard', $5::jsonb)
       RETURNING id, full_name, email, phone, status, details, created_at`,
      [
        req.associationId,
        fullName,
        email,
        phone,
        JSON.stringify(details),
      ],
    );
    return res.status(201).json(memberFromRow(result.rows[0]));
  } catch (error) {
    console.error("Could not create association member:", error.message);
    return res.status(500).json({ error: "Could not create member." });
  }
});
// Source de vérité du tarif : jamais lu depuis le client.
const SUBSCRIPTION_AMOUNT_CENTS = 599;
const SUBSCRIPTION_CURRENCY = "eur";

app.get("/api/stripe/pricing", (_req, res) => {
  res.json({ amountCents: SUBSCRIPTION_AMOUNT_CENTS, currency: SUBSCRIPTION_CURRENCY, interval: "month" });
});

app.post("/api/stripe/checkout-session", async (req, res) => {
  const publicAppUrl = String(process.env.MUZIKI_PUBLIC_APP_URL || "").replace(/\/+$/, "");
  if (!stripe || !publicAppUrl) {
    return res.status(503).json({ error: "Stripe checkout is not configured." });
  }
  const email = typeof req.body?.email === "string" ? req.body.email.trim() : "";
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return res.status(400).json({ error: "Invalid email address." });
  }
  try {
    const session = await stripe.checkout.sessions.create({
      mode: "subscription",
      line_items: [{
        quantity: 1,
        price_data: {
          currency: SUBSCRIPTION_CURRENCY,
          unit_amount: SUBSCRIPTION_AMOUNT_CENTS,
          recurring: { interval: "month" },
          product_data: { name: "Abonnement Muziki" },
        },
      }],
      success_url: `${publicAppUrl}/?billing=success&session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${publicAppUrl}/?billing=cancelled`,
      customer_email: email || undefined,
      client_reference_id: req.associationId,
      metadata: { association_id: req.associationId },
      subscription_data: {
        metadata: { association_id: req.associationId },
      },
    });
    const latest = await pool.query(
      `SELECT id FROM subscriptions
       WHERE association_id = $1
       ORDER BY updated_at DESC
       LIMIT 1`,
      [req.associationId],
    );
    if (latest.rowCount) {
      await pool.query(
        `UPDATE subscriptions
         SET checkout_session_id = $1, amount_cents = $3, currency = $4, updated_at = NOW()
         WHERE id = $2`,
        [session.id, latest.rows[0].id, SUBSCRIPTION_AMOUNT_CENTS, SUBSCRIPTION_CURRENCY],
      );
    } else {
      await pool.query(
        `INSERT INTO subscriptions (association_id, checkout_session_id, status, amount_cents, currency)
         VALUES ($1, $2, 'trialing', $3, $4)`,
        [req.associationId, session.id, SUBSCRIPTION_AMOUNT_CENTS, SUBSCRIPTION_CURRENCY],
      );
    }
    return res.json({ sessionId: session.id, url: session.url });
  } catch (error) {
    console.error("Could not create Stripe checkout session:", error.message);
    return res.status(502).json({ error: "Could not create Stripe checkout session." });
  }
});

app.get("/api/stripe/payment-status/:sessionId", async (req, res) => {
  try {
    const result = await pool.query(
      `SELECT status, stripe_subscription_id, current_period_end
       FROM subscriptions
       WHERE association_id = $1 AND checkout_session_id = $2`,
      [req.associationId, req.params.sessionId],
    );
    if (!result.rowCount) return res.status(404).json({ error: "Payment session not found." });
    const subscription = result.rows[0];
    return res.json({
      paymentStatus: subscription.status === "active"
        ? "paid"
        : subscription.status === "read_only" || subscription.status === "canceled"
          ? "failed"
          : "pending",
      subscriptionStatus: subscription.status,
      currentPeriodEnd: subscription.current_period_end
        ? Math.floor(new Date(subscription.current_period_end).getTime() / 1000)
        : null,
      confirmedByWebhook: Boolean(subscription.stripe_subscription_id),
    });
  } catch (error) {
    console.error("Could not read Stripe payment status:", error.message);
    return res.status(500).json({ error: "Could not read payment status." });
  }
});

app.get("/api/subscription/status", (req, res) => {
  res.json({
    associationId: req.associationId,
    status: req.subscription?.status || "read_only",
    trialEndsAt: req.subscription?.trial_ends_at || null,
    graceEndsAt: req.subscription?.grace_ends_at || null,
    currentPeriodEnd: req.subscription?.current_period_end || null,
  });
});

app.use((error, _req, res, _next) => {
  console.error("API request failed:", error.message);
  res.status(500).json({ error: "Internal server error." });
});

async function runMigrations() {
  const dbDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "db");
  const migrationsDir = path.join(dbDir, "migrations");
  const files = [
    path.join(dbDir, "schema.sql"),
    ...fs.readdirSync(migrationsDir)
      .filter((name) => name.endsWith(".sql"))
      .sort()
      .map((name) => path.join(migrationsDir, name)),
  ];
  const client = await pool.connect();
  try {
    await client.query("SELECT pg_advisory_lock(727274)");
    await client.query(
      `ALTER TABLE IF EXISTS users ADD COLUMN IF NOT EXISTS login_id TEXT;
       ALTER TABLE IF EXISTS members ADD COLUMN IF NOT EXISTS details JSONB NOT NULL DEFAULT '{}'::jsonb;`,
    );
    for (const file of files) {
      await client.query(fs.readFileSync(file, "utf8"));
    }
    console.log("[DB] Migrations à jour");
  } finally {
    await client.query("SELECT pg_advisory_unlock(727274)").catch(() => {});
    client.release();
  }
}

const port = Number(process.env.PORT) || 8000;
try {
  await runMigrations();
} catch (error) {
  console.error("[DB] Échec des migrations:", error.message);
}
app.listen(port, () => {
  console.log(`Muziki API listening on port ${port}`);
});
