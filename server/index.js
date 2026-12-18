import crypto from 'node:crypto';
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import express from "express";
import pg from "pg";
import Stripe from "stripe";
import { createAnnouncementRouter, createInboundMailRouter, createSuperAdminRouter } from "./superAdmin.js";
import { createRegistration, mailConfig } from "./registration.js";
import { createPasswordReset } from "./passwordReset.js";
import { evaluatePasswordRules } from "../src/auth/passwordRules.js";
import { recordLoginEvent } from './loginHistory.js';
import {
  SUBSCRIPTION_AMOUNT_CENTS,
  SUBSCRIPTION_CURRENCY,
  SUBSCRIPTION_INTERVAL,
  BANK_PARTNER_PACK_LABEL,
  generateNoticePdf,
  NOTICE_PDF_FILENAME,
} from "./utils/noticePdf.js";
import { normalizeAssociationCurrency } from "./currency.js";

const { Pool } = pg;
const app = express();
app.set("trust proxy", 1);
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
const validMoneyAmount = (value) => Number.isFinite(value)
  && value > 0
  && value <= 999999999999.99
  && Math.abs(value * 100 - Math.round(value * 100)) < 0.000001;
const validMoneyAdjustment = (value) => Number.isFinite(value)
  && value !== 0
  && Math.abs(value) <= 999999999999.99
  && Math.abs(value * 100 - Math.round(value * 100)) < 0.000001;
const validBankAmount = (value) => Number.isFinite(value)
  && value >= -9999999999.99
  && value <= 9999999999.99
  && Math.abs(value * 100 - Math.round(value * 100)) < 0.000001;
const validBankAccountCode = (value) =>
  ["compte_courant", "compte_epargne"].includes(String(value || "").trim());
function normalizeOrigin(value) {
  try {
    const url = new URL(String(value || "").trim());
    if (!["http:", "https:"].includes(url.protocol) || url.username || url.password ||
        url.pathname !== "/" || url.search || url.hash) {
      return "";
    }
    return url.origin;
  } catch {
    return "";
  }
}

const allowedOrigins = [...new Set([
  ...String(process.env.CORS_ALLOWED_ORIGINS || "")
    .split(",")
    .map(normalizeOrigin)
    .filter(Boolean),
  "https://app.muziki.fr",
  "https://muziki.fr",
  "https://www.muziki.fr",
  "https://muzikigo.onrender.com",
])];

const AUTH_COOKIE_NAME = "muziki_auth";
const AUTH_COOKIE_MAX_AGE = 7 * 24 * 60 * 60 * 1000;

function setAuthCookie(res, accessToken) {
  if (!accessToken) return;
  res.cookie(AUTH_COOKIE_NAME, accessToken, {
    httpOnly: true,
    secure: true,
    sameSite: "none",
    maxAge: AUTH_COOKIE_MAX_AGE,
    path: "/",
  });
}

function clearAuthCookie(res) {
  res.clearCookie(AUTH_COOKIE_NAME, {
    httpOnly: true,
    secure: true,
    sameSite: "none",
    path: "/",
  });
}

app.use((req, res, next) => {
  const origin = normalizeOrigin(req.get("origin"));
  if (origin && allowedOrigins.includes(origin)) {
    res.setHeader("Access-Control-Allow-Origin", origin);
    res.setHeader("Access-Control-Allow-Credentials", "true");
    res.setHeader("Vary", "Origin");
    res.setHeader("Access-Control-Allow-Headers", "Authorization, Content-Type, Stripe-Signature, X-Association-ID");
    res.setHeader("Access-Control-Allow-Methods", "GET, POST, PUT, PATCH, DELETE, OPTIONS");
  }
  if (req.method === "OPTIONS") return res.sendStatus(origin && allowedOrigins.includes(origin) ? 204 : 403);
  return next();
});

app.get("/", (_req, res) => {
  res.status(200).json({ ok: true, service: "muziki-api" });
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
  const expiresAt = Math.floor(Date.now() / 1000) + 7 * 24 * 60 * 60;
  const encodedHeader = encodeBase64Url(JSON.stringify({ alg: "HS256", typ: "JWT" }));
  const encodedPayload = encodeBase64Url(
    JSON.stringify({
      sub: user.id,
      association_id: user.association_id,
      role: user.role,
      login_id: user.login_id || user.email || null,
      session_version: user.session_version,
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
    associationName: user.association_name || user.associationName || null,
    role: user.role,
    userId: user.id,
    loginId: user.login_id || user.email || null,
    association_id: user.association_id,
    activeRole: user.role,
    user: {
      id: user.id,
      loginId: user.login_id || user.email || null,
      role: user.role,
      associationId: user.association_id,
    },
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
  return evaluatePasswordRules(password).isValid;
}
async function requireAssociation(req, res, next) {
  const authorization = req.get("authorization") || "";
  let token = authorization.startsWith("Bearer ") ? authorization.slice(7) : "";
  if (!token) {
    const cookieHeader = String(req.get("cookie") || "");
    const authCookie = cookieHeader
      .split(";")
      .map((item) => item.trim())
      .find((item) => item.startsWith(`${AUTH_COOKIE_NAME}=`));
    if (authCookie) {
      try {
        token = decodeURIComponent(authCookie.slice(authCookie.indexOf("=") + 1));
      } catch {
        token = "";
      }
    }
  }
  let claims;
  try {
    claims = verifyAccessToken(token);
  } catch {
    return res.status(503).json({ error: "Authentication is not configured." });
  }
  if (!claims) return res.status(401).json({ error: "Authentication required." });

  let associationId = req.get("x-association-id") || claims.association_id;
  if (claims.role === "super_admin" && claims.association_id) {
    associationId = claims.association_id;
  }
  if (!uuidPattern.test(String(associationId || ""))) {
    return res.status(400).json({ error: "A valid association_id is required." });
  }
  if (claims.association_id && claims.association_id !== associationId) {
    return res.status(403).json({ error: "Association access denied." });
  }

  try {
    const membership = await pool.query(
      `SELECT a.id AS association_id, u.role, u.session_version, u.login_id, u.email
       FROM users u
       JOIN associations a ON a.id = u.association_id
       WHERE u.id = $1 AND u.association_id = $2 AND u.is_active = TRUE
         AND (u.email_verified_at IS NOT NULL OR u.role = 'super_admin' OR u.unverified_demo = TRUE)`,
      [claims.sub, associationId],
    );
    if (!membership.rowCount) return res.status(403).json({ error: "Association access denied." });
    const tokenVersion = claims.session_version === undefined ? 0 : claims.session_version;
    if (!Number.isInteger(tokenVersion) || tokenVersion !== membership.rows[0].session_version) {
      return res.status(401).json({ error: "Session expirÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â©e. Reconnectez-vous." });
    }

    const subscriptionResult = await pool.query(
      `SELECT id, status, stripe_status, trial_ends_at, grace_ends_at, current_period_end
       FROM subscriptions
       WHERE association_id = $1
       ORDER BY updated_at DESC
       LIMIT 1`,
      [associationId],
    );
    req.auth = { ...claims, role: membership.rows[0].role };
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
         RETURNING id, status, stripe_status, trial_ends_at, grace_ends_at, current_period_end`,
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
         RETURNING id, status, stripe_status, trial_ends_at, grace_ends_at, current_period_end`,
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

app.get("/api/notice-pdf", async (_req, res) => {
  try {
    const pdfBuffer = await generateNoticePdf();
    res.setHeader("Content-Type", "application/pdf");
    res.setHeader("Content-Disposition", `attachment; filename="${NOTICE_PDF_FILENAME}"`);
    res.setHeader("Content-Length", pdfBuffer.length);
    res.setHeader("Cache-Control", "public, max-age=3600");
    return res.status(200).send(pdfBuffer);
  } catch (error) {
    console.error("Notice PDF download failed:", error.message);
    return res.status(500).json({ error: "Impossible de gÃƒÂ©nÃƒÂ©rer la notice PDF." });
  }
});

app.use(express.json({ limit: "1mb" }));
app.use("/api", createAnnouncementRouter(pool));
app.use("/api/super-admin", createInboundMailRouter(pool));

const registration = createRegistration({
  pool,
  hashPassword,
  verifyPassword,
  validSignupPassword,
  createAccessToken,
  setAuthCookie,
});
app.use("/api/auth", registration.router);
app.use("/api/auth", createPasswordReset({ pool, hashPassword, validSignupPassword }).router);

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
      `SELECT u.id, u.association_id, u.role, u.password_hash, u.session_version,
              u.unverified_demo, a.name AS association_name
       FROM users u
       JOIN associations a ON a.id = u.association_id
       WHERE LOWER(u.login_id) = LOWER($1) AND u.is_active = TRUE
         AND (u.email_verified_at IS NOT NULL OR u.role = 'super_admin' OR u.unverified_demo = TRUE)
       LIMIT 1`,
      [loginId],
    );
    const user = result.rows[0];
    if (!user) {
      await recordLoginEvent(pool, req, { loginIdentifier: loginId, success: false, failureReason: "UNKNOWN_OR_INACTIVE_USER" });
      return res.status(401).json({ error: "Identifiant ou mot de passe incorrect." });
    }
    if (!(await verifyPassword(password, user.password_hash))) {
      await recordLoginEvent(pool, req, { userId: user.id,
        associationId: user.association_id,
        loginIdentifier: loginId,
        role: user.role,
        success: false,
        failureReason: "INVALID_PASSWORD",
      });
      return res.status(401).json({ error: "Identifiant ou mot de passe incorrect." });
    }
    await recordLoginEvent(pool, req, { userId: user.id,
      associationId: user.association_id,
      loginIdentifier: loginId,
      role: user.role,
      success: true,
      failureReason: null,
    });
    if (false) {
      return res.status(401).json({ error: "Identifiant ou mot de passe incorrect." });
    }
    const session = createAccessToken(user);
    setAuthCookie(res, session.accessToken);
    return res.json(session);
  } catch (error) {
    console.error("Authentication login failed:", error.message);
    return res.status(500).json({ error: "Impossible dÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬ÃƒÂ¢Ã¢â‚¬Å¾Ã‚Â¢ouvrir la session." });
  }
});

app.get("/api/auth/me", requireAssociation, (req, res) => {
  const role = String(req.auth?.role || "").trim();
  const loginId = String(req.auth?.login_id || "").trim();
  const userId = String(req.auth?.sub || "").trim();
  setAuthCookie(res, req.get("authorization")?.startsWith("Bearer ")
    ? req.get("authorization").slice(7)
    : null);
  return res.json({
    accessToken: req.get("authorization")?.startsWith("Bearer ")
      ? req.get("authorization").slice(7)
      : undefined,
    associationId: req.associationId,
    association_id: req.associationId,
    role,
    activeRole: role,
    userId,
    loginId,
    user: {
      id: userId,
      loginId,
      role,
      associationId: req.associationId,
    },
  });
});

app.post("/api/auth/logout", (req, res) => {
  clearAuthCookie(res);
  return res.json({ ok: true });
});

app.use("/api/super-admin", requireAssociation, createSuperAdminRouter(pool, {  stripe , hashPassword: typeof hashPassword === 'function' ? hashPassword : undefined, validSignupPassword: typeof validSignupPassword === 'function' ? validSignupPassword : undefined }));
app.use("/api", requireAssociation, enforceSubscriptionWritePolicy);

function requirePresident(req, res, next) {
  if (req.auth.role !== "president") {
    return res.status(403).json({ error: "AccÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¨s rÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â©servÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â© au prÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â©sident." });
  }
  return next();
}

function requireTreasurer(req, res, next) {
  if (!["tresorier", "treasurer", "super_admin"].includes(String(req.auth.role || "").toLowerCase())) {
    return res.status(403).json({ error: "AccÃƒÂ¨s rÃƒÂ©servÃƒÂ© au TrÃƒÂ©sorier." });
  }
  return next();
}

function requirePresidentOrSuperAdmin(req, res, next) {
  const role = String(req.auth.role || "").toLowerCase();
  if (!["president", "super_admin", "superadmin"].includes(role)) {
    return res.status(403).json({ error: "AccÃƒÂ¨s rÃƒÂ©servÃƒÂ© au PrÃƒÂ©sident ou au Super-Admin." });
  }
  return next();
}

async function resolveMessageActor(req) {
  const fallbackId = uuidPattern.test(String(req.auth?.sub || ""))
    ? String(req.auth.sub)
    : null;
  const role = String(req.auth?.role || "member").toLowerCase();
  if (!fallbackId) return null;
  const user = await pool.query(
    "SELECT id, login_id, email, role FROM users WHERE id = $1 AND association_id = $2 AND is_active = TRUE",
    [fallbackId, req.associationId],
  );
  if (!user.rowCount) return null;
  const member = await pool.query(
    `SELECT m.id, m.first_name, m.last_name
     FROM members m
     JOIN users u ON u.id = $1
       AND u.association_id = m.association_id
     WHERE m.association_id = $2
       AND m.archived_at IS NULL
       AND (
         LOWER(COALESCE(m.email, '')) = LOWER(u.email)
         OR (m.member_login IS NOT NULL AND LOWER(m.member_login) = LOWER(u.login_id))
       )
     LIMIT 1`,
    [fallbackId, req.associationId],
  );
  if (member.rowCount) {
    return {
      id: member.rows[0].id,
      name: [member.rows[0].first_name, member.rows[0].last_name].filter(Boolean).join(" ") || "Membre",
      role: ["tresorier", "treasurer"].includes(user.rows[0].role)
        ? "tresorier"
        : user.rows[0].role === "secretaire"
          ? "secretaire"
          : user.rows[0].role === "president"
            ? "president"
            : "member",
    };
  }
  return {
    id: fallbackId,
    name: user.rows[0].login_id || "Utilisateur",
    role: user.rows[0].role,
  };
}

async function findMessageRecipient(associationId, recipientId) {
  const result = await pool.query(
    `SELECT identity_id, role, name, association_id
     FROM (
       SELECT m.id AS identity_id,
              COALESCE(
                (SELECT ora.role_code
                 FROM office_role_assignments ora
                 WHERE ora.association_id = m.association_id
                   AND ora.member_id = m.id
                   AND ora.is_active = TRUE
                 ORDER BY ora.assigned_at DESC
                 LIMIT 1),
                CASE
                  WHEN u.role = 'treasurer' THEN 'tresorier'
                  WHEN u.role IN ('president', 'tresorier', 'secretaire') THEN u.role
                  ELSE 'member'
                END
              ) AS role,
              TRIM(CONCAT_WS(' ', m.first_name, m.last_name)) AS name,
              m.association_id
       FROM members m
       LEFT JOIN users u
         ON u.association_id = m.association_id
        AND (
          LOWER(COALESCE(m.email, '')) = LOWER(u.email)
          OR (m.member_login IS NOT NULL AND LOWER(m.member_login) = LOWER(u.login_id))
        )
        AND u.is_active = TRUE
       WHERE m.archived_at IS NULL
       UNION ALL
       SELECT u.id AS identity_id,
              CASE WHEN u.role = 'treasurer' THEN 'tresorier' ELSE u.role END AS role,
              COALESCE(NULLIF(u.login_id, ''), u.email) AS name,
              u.association_id
       FROM users u
       WHERE u.is_active = TRUE
         AND u.role IN ('president', 'treasurer', 'tresorier', 'secretaire')
         AND NOT EXISTS (
           SELECT 1 FROM members m
           WHERE m.association_id = u.association_id
             AND m.archived_at IS NULL
             AND (
               LOWER(COALESCE(m.email, '')) = LOWER(u.email)
               OR (m.member_login IS NOT NULL AND LOWER(m.member_login) = LOWER(u.login_id))
             )
         )
     ) recipients
     WHERE association_id = $1 AND identity_id = $2
     LIMIT 1`,
    [associationId, recipientId],
  );
  return result.rows[0] || null;
}

app.get("/api/association/currency", async (req, res, next) => {
  try {
    const result = await pool.query(
      "SELECT settings FROM associations WHERE id = $1",
      [req.associationId],
    );
    const currency = normalizeAssociationCurrency(result.rows[0]?.settings?.currency, "EUR");
    return res.json({
      currency: /^[A-Z]{3}$/.test(currency) ? currency : "EUR",
      locked: Boolean(result.rows[0]?.settings?.currency),
    });
  } catch (error) {
    return next(error);
  }
});

app.get("/api/association/settings", requirePresidentOrSuperAdmin, async (req, res, next) => {
  try {
    const association = await pool.query(
      "SELECT name, settings FROM associations WHERE id = $1", [req.associationId],
    );
    const users = await pool.query(
      "SELECT role, email FROM users WHERE association_id = $1 AND is_active = TRUE AND role IN ('president', 'treasurer', 'secretaire')",
      [req.associationId],
    );
    const accounts = Object.fromEntries(users.rows.map((user) => [user.role, user.email]));
    return res.json({
      name: association.rows[0].name,
      ...association.rows[0].settings,
      accounts,
      subscription: req.subscription,
    });
  } catch (error) {
    return next(error);
  }
});

app.put("/api/association/settings", requirePresidentOrSuperAdmin, async (req, res, next) => {
  const body = req.body;
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return res.status(400).json({ error: "ParamÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¨tres invalides." });
  }
  const text = (value) => typeof value === "string" ? value.trim() : "";
  const name = text(body.name);
  let requestedCurrency = normalizeAssociationCurrency(text(body.currency), "EUR");
  const role = String(req.auth.role || "").toLowerCase();
  if (!["super_admin", "superadmin"].includes(role)) {
    try {
      const current = await pool.query(
        "SELECT settings FROM associations WHERE id = $1",
        [req.associationId],
      );
      const currentCurrency = normalizeAssociationCurrency(current.rows[0]?.settings?.currency, "");
      if (currentCurrency && requestedCurrency && currentCurrency !== requestedCurrency) {
        return res.status(409).json({ error: "La devise a dÃƒÂ©jÃƒÂ  ÃƒÂ©tÃƒÂ© choisie et ne peut ÃƒÂªtre modifiÃƒÂ©e que par le Super-Admin." });
      }
      if (currentCurrency) requestedCurrency = currentCurrency;
    } catch (error) {
      return next(error);
    }
  }
  const settings = {
    presidentName: text(body.presidentName),
    logo: text(body.logo),
    motto: text(body.motto),
    address: text(body.address),
    phone: text(body.phone),
    country: text(body.country),
    currency: requestedCurrency,
    contribution: Number(body.contribution),
  };
  const accounts = body.accounts;
  if (name.length < 2 || name.length > 200 || !settings.presidentName ||
      settings.presidentName.length > 200 || !settings.country || settings.country.length > 100 ||
      !/^[A-Z]{3}$/.test(settings.currency) ||
      !Number.isFinite(settings.contribution) || settings.contribution < 0 || settings.contribution > 100000000 ||
      settings.motto.length > 120 || settings.address.length > 500 || settings.phone.length > 100 || settings.logo.length > 500000 ||
      (settings.logo && !/^data:image\/(png|jpe?g|webp);base64,[A-Za-z0-9+/=\s]+$/i.test(settings.logo.slice(0, 2000000))) ||
      !accounts || typeof accounts !== "object") {
    return res.status(400).json({ error: "ParamÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¨tres invalides." });
  }
  const changes = [];
  for (const role of ["president", "treasurer", "secretaire"]) {
    const account = accounts[role];
    if (!account || typeof account !== "object") return res.status(400).json({ error: "AccÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¨s du bureau invalides." });
    const email = text(account.email).toLowerCase();
    const password = typeof account.password === "string" ? account.password : "";
    if ((role === "president" && !email) ||
        (email && (email.length > 120 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))) ||
        (password && (password.length > 1024 || !validSignupPassword(password))) ||
        (!email && password)) {
      return res.status(400).json({ error: "Adresse e-mail ou mot de passe invalide." });
    }
    changes.push({ role, email, password });
  }
  let client;
  try {
    client = await pool.connect();
    await client.query("BEGIN");
    await client.query("SELECT id FROM associations WHERE id = $1 FOR UPDATE", [req.associationId]);
    await client.query("UPDATE associations SET name = $1, settings = $2::jsonb, updated_at = NOW() WHERE id = $3",
      [name, JSON.stringify(settings), req.associationId]);
    for (const account of changes) {
      const current = await client.query(
        "SELECT id, is_active FROM users WHERE association_id = $1 AND role = $2 FOR UPDATE",
        [req.associationId, account.role],
      );
      if (current.rowCount > 1) throw new Error("Plusieurs comptes actifs pour un mÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Âªme rÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â´le.");
      if (!current.rowCount && !account.email) continue;
      if ((!current.rowCount || !current.rows[0].is_active) && !account.password && account.email) {
        await client.query("ROLLBACK");
        return res.status(400).json({ error: "Un mot de passe est nÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â©cessaire pour crÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â©er un accÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¨s." });
      }
      if (current.rowCount && !account.email) {
        await client.query("UPDATE users SET is_active = FALSE WHERE id = $1 AND association_id = $2", [current.rows[0].id, req.associationId]);
        continue;
      }
      const passwordHash = account.password ? await hashPassword(account.password) : null;
      if (current.rowCount) {
        await client.query(
          "UPDATE users SET email = $1, login_id = CASE WHEN LOWER(email) = $1 THEN login_id ELSE $1 END, password_hash = COALESCE($2, password_hash), session_version = session_version + CASE WHEN $2::text IS NULL THEN 0 ELSE 1 END, is_active = TRUE WHERE id = $3 AND association_id = $4",
          [account.email, passwordHash, current.rows[0].id, req.associationId],
        );
      } else {
        await client.query(
          "INSERT INTO users (association_id, email, login_id, password_hash, role) VALUES ($1, $2, $2, $3, $4)",
          [req.associationId, account.email, passwordHash, account.role],
        );
      }
    }
    const president = await client.query(
      "SELECT id, association_id, role, session_version FROM users WHERE id = $1 AND association_id = $2 AND is_active = TRUE",
      [req.auth.sub, req.associationId],
    );
    await client.query("COMMIT");
    return res.json({ ok: true, session: createAccessToken(president.rows[0]) });
  } catch (error) {
    if (client) {
      try { await client.query("ROLLBACK"); } catch (rollbackError) { console.error("Settings rollback failed:", rollbackError.message); }
    }
    if (error.code === "23505") return res.status(409).json({ error: "Cet e-mail est dÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â©jÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â  utilisÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â©." });
    return next(error);
  } finally {
    client?.release();
  }
});

app.get("/api/association/export.csv", requirePresident, async (req, res, next) => {
  try {
    const rows = [];
    const association = await pool.query("SELECT name, settings FROM associations WHERE id = $1", [req.associationId]);
    rows.push(["association", JSON.stringify(association.rows[0])]);
    const accounts = await pool.query("SELECT role, email, is_active, created_at FROM users WHERE association_id = $1", [req.associationId]);
    for (const account of accounts.rows) rows.push(["compte", JSON.stringify(account)]);
    for (const table of ["members", "contributions", "transactions", "minutes"]) {
      const result = await pool.query(`SELECT * FROM ${table} WHERE association_id = $1`, [req.associationId]);
      for (const row of result.rows) rows.push([table, JSON.stringify(row)]);
    }
    const escape = (value) => `"${String(value).replace(/"/g, '""')}"`;
    const csv = [["type", "donnees_json"], ...rows].map((row) => row.map(escape).join(",")).join("\r\n");
    res.setHeader("Content-Disposition", 'attachment; filename="muziki-export.csv"');
    return res.type("text/csv").send("\uFEFF" + csv);
  } catch (error) {
    return next(error);
  }
});

function memberFromRow(row) {
  const details = row.details && typeof row.details === "object" ? row.details : {};
  return {
    id: row.id,
    nom: details.nom || row.last_name || '',
    prenom: details.prenom || row.first_name || '',
    matricule: String(details.matricule || "").trim() || `M-${String(row.id || "").slice(0, 8).toUpperCase()}`,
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
    const includeArchived = req.query.includeArchived === "true";
    const whereClause = includeArchived
      ? "WHERE association_id = $1"
      : "WHERE association_id = $1 AND archived_at IS NULL";
    const result = await pool.query(
      `SELECT id, first_name, last_name, email, phone, status, details, created_at, archived_at
       FROM members
       ${whereClause}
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
  if (req.auth?.role !== "super_admin") return res.status(403).json({ error: "RÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â©servÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â© au super administrateur." });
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
        ? item.first_name || [item.prenom, item.nom].filter(Boolean).join(" ")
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
    const settings = await pool.query(
      "SELECT settings FROM associations WHERE id = $1",
      [req.associationId],
    );
    const currency = normalizeAssociationCurrency(settings.rows[0]?.settings?.currency, "EUR");
    const result = await pool.query(
      `INSERT INTO members (association_id, first_name, last_name, status, details)
       SELECT $1, n.name, 'retard', jsonb_build_object('nom', n.name, 'prenom', '', 'devise', $3)
       FROM unnest($2::text[]) AS n(name)
       WHERE NOT EXISTS (
         SELECT 1 FROM members m
         WHERE m.association_id = $1 AND LOWER(CONCAT_WS(' ', m.first_name, m.last_name)) = LOWER(n.name)
       )
       RETURNING id`,
      [req.associationId, names, /^[A-Z]{3}$/.test(currency) ? currency : "EUR"],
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

app.post(["/api/members", "/api/membres"], async (req, res) => {
  const body = req.body;
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return res.status(400).json({ error: "A member object is required." });
  }

  const text = (value) => typeof value === "string" ? value.trim() : "";
  const details = {
    nom: text(body.nom),
    prenom: text(body.prenom),
    matricule: text(body.matricule || body.matriculeMembre || body.registrationNumber),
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
    const settings = await pool.query(
      "SELECT settings FROM associations WHERE id = $1",
      [req.associationId],
    );
    const associationCurrency = normalizeAssociationCurrency(settings.rows[0]?.settings?.currency, "");
    if (associationCurrency) details.devise = associationCurrency;
    const result = await pool.query(
      `INSERT INTO members (association_id, first_name, last_name, email, phone, status, details
       ) VALUES ($1, $2, $3, NULLIF($4, ''), NULLIF($5, ''), 'retard', $6::jsonb)
       RETURNING id, first_name, last_name, email, phone, status, details, created_at`,
      [
        req.associationId,
        text(details.prenom),
        text(details.nom) || fullName,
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

app.put(["/api/members/:id", "/api/membres/:id"], async (req, res) => {
  const role = String(req.auth?.role || "").toLowerCase();
  if (!["president", "treasurer", "tresorier", "secretaire", "super_admin"].includes(role)) {
    return res.status(403).json({ error: "Modification rÃƒÂ©servÃƒÂ©e au bureau de lÃ¢â‚¬â„¢association." });
  }
  const memberId = String(req.params.id || "").trim();
  if (!uuidPattern.test(memberId)) return res.status(400).json({ error: "Identifiant membre invalide." });
  const body = req.body && typeof req.body === "object" ? req.body : {};
  const text = (value) => typeof value === "string" ? value.trim() : "";
  try {
    const current = await pool.query(
      "SELECT id, first_name, last_name, email, phone, status, details FROM members WHERE id = $1 AND association_id = $2",
      [memberId, req.associationId],
    );
    if (!current.rowCount) return res.status(404).json({ error: "Membre introuvable." });
    const oldDetails = current.rows[0].details && typeof current.rows[0].details === "object" ? current.rows[0].details : {};
    const nom = text(body.nom) || [oldDetails.prenom, oldDetails.nom].filter(Boolean).join(" ") || current.rows[0].last_name || "";
    const details = {
      ...oldDetails,
      nom: text(body.nom) || oldDetails.nom || "",
      prenom: oldDetails.prenom || "",
      matricule: text(body.matricule) || String(oldDetails.matricule || "").trim(),
      adresse: text(body.adresse),
      nom_conjoint: text(body.nom_conjoint),
      noms_enfants: text(body.noms_enfants),
      nom_pere: text(body.nom_pere),
      nom_mere: text(body.nom_mere),
    };
    const settings = await pool.query("SELECT settings FROM associations WHERE id = $1", [req.associationId]);
    const currency = normalizeAssociationCurrency(settings.rows[0]?.settings?.currency || oldDetails.devise, "EUR");
    if (/^[A-Z]{3}$/.test(currency)) details.devise = currency;
    const result = await pool.query(
      `UPDATE members
       SET first_name = $1, last_name = $2, email = NULLIF($3, ''),
           phone = NULLIF($4, ''), details = $5::jsonb
       WHERE id = $6 AND association_id = $7
       RETURNING id, first_name, last_name, email, phone, status, details, created_at`,
      [
        oldDetails.prenom || nom,
        nom,
        text(body.email),
        text(body.telephone),
        JSON.stringify(details),
        memberId,
        req.associationId,
      ],
    );
    if (!result.rowCount) return res.status(404).json({ error: "Membre introuvable." });
    return res.json(memberFromRow(result.rows[0]));
  } catch (error) {
    console.error("Could not update association member:", error.message);
    return res.status(500).json({ error: "Impossible de modifier le membre." });
  }
});
app.get("/api/stripe/pricing", (_req, res) => {
  res.json({
    amountCents: SUBSCRIPTION_AMOUNT_CENTS,
    currency: SUBSCRIPTION_CURRENCY,
    interval: SUBSCRIPTION_INTERVAL,
    bankPartnerPack: {
      subscriptionCount: 10,
      annualAmount: 2000,
      currency: "eur",
      label: BANK_PARTNER_PACK_LABEL,
    },
  });
});

app.post("/api/stripe/checkout-session", requirePresident, async (req, res) => {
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
          recurring: { interval: SUBSCRIPTION_INTERVAL },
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
    await client.query("BEGIN");
    await client.query(
      `ALTER TABLE IF EXISTS users ADD COLUMN IF NOT EXISTS login_id TEXT;
       ALTER TABLE IF EXISTS members ADD COLUMN IF NOT EXISTS details JSONB NOT NULL DEFAULT '{}'::jsonb;
       DO $members_composite_key$
       BEGIN
         IF to_regclass('public.members') IS NOT NULL
            AND EXISTS (
              SELECT 1
              FROM pg_attribute
              WHERE attrelid = 'public.members'::regclass
                AND attname IN ('id', 'association_id')
                AND NOT attisdropped
                AND attnum > 0
                HAVING COUNT(DISTINCT attname) = 2
            )
         THEN
           CREATE UNIQUE INDEX IF NOT EXISTS members_id_association_unique_idx
             ON public.members (id, association_id);
         END IF;
       END
       $members_composite_key$;`,
    );
    for (const file of files) {
      await client.query(fs.readFileSync(file, "utf8"));
    }
    await client.query("COMMIT");
    console.log("[DB] Migrations ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â  jour");
  } catch (error) {
    await client.query("ROLLBACK").catch(() => {});
    throw error;
  } finally {
    await client.query("SELECT pg_advisory_unlock(727274)").catch(() => {});
    client.release();
  }
}

export { app, pool, runMigrations };

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const port = Number(process.env.PORT) || 8000;
  try {
    await runMigrations();
  } catch (error) {
    console.error("[DB] ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã‚Â°chec des migrations:", error.message);
    process.exitCode = 1;
    await pool.end();
    throw error;
  }
  
// --- MUZIKI SOFT DELETE & RESTORE ---
// --- Retrait d'un membre avec motif ---
app.patch(["/api/members/:id/statut", "/api/membres/:id/statut"], async (req, res) => {
  const role = String(req.auth?.role || "").toLowerCase();
  if (!["president", "secretaire", "super_admin"].includes(role)) {
    return res.status(403).json({ error: "Retrait rÃ©servÃ© au bureau de l'association." });
  }
  const memberId = String(req.params.id || "").trim();
  if (!uuidPattern.test(memberId)) return res.status(400).json({ error: "Identifiant membre invalide." });
  const statut = String(req.body?.statut || "").trim().slice(0, 50);
  const motif = String(req.body?.motif || "").trim().slice(0, 500);
  if (!statut || !motif) return res.status(400).json({ error: "Statut et motif obligatoires." });
  try {
    const result = await pool.query(
      `UPDATE members
       SET archived_at = COALESCE(archived_at, NOW()),
           details = COALESCE(details, '{}'::jsonb) || $1::jsonb
       WHERE id = $2 AND association_id = $3
       RETURNING id, archived_at`,
      [JSON.stringify({ statut_retrait: statut, motif_retrait: motif }), memberId, req.associationId],
    );
    if (!result.rowCount) return res.status(404).json({ error: "Membre introuvable." });
    return res.json({ success: true, id: result.rows[0].id, archived_at: result.rows[0].archived_at });
  } catch (error) {
    console.error("Retrait membre impossible:", error.message);
    return res.status(500).json({ error: "Erreur serveur lors du retrait." });
  }
});

app.delete("/api/members/:id", async (req, res) => {
  const { id } = req.params;
  const hard = req.query.hard === "true";
  const assocId = req.associationId || req.headers["x-association-id"];

  if (!assocId) {
    return res.status(400).json({ error: "ID association manquant" });
  }

  try {
    if (hard) {
      const del = await pool.query(
        "DELETE FROM members WHERE id = $1 AND association_id = $2 RETURNING id",
        [id, assocId],
      );
      if (!del.rowCount) return res.status(404).json({ error: "Membre introuvable." });
      return res.json({ success: true, id: del.rows[0].id, message: "Membre supprimÃƒÂ© dÃƒÂ©finitivement." });
    }

    const upd = await pool.query(
      "UPDATE members SET archived_at = COALESCE(archived_at, NOW()) WHERE id = $1 AND association_id = $2 RETURNING id, archived_at",
      [id, assocId],
    );
    if (!upd.rowCount) return res.status(404).json({ error: "Membre introuvable." });
    return res.json({ success: true, id: upd.rows[0].id, archived_at: upd.rows[0].archived_at, message: "Membre archivÃƒÂ©." });
  } catch (err) {
    console.error("Erreur archivage/suppression membre:", err);
    return res.status(500).json({ error: "Erreur serveur lors de l'archivage." });
  }
});

app.post("/api/members/:id/restore", async (req, res) => {
  const { id } = req.params;
  const assocId = req.associationId || req.headers["x-association-id"];

  if (!assocId) {
    return res.status(400).json({ error: "ID association manquant" });
  }

  try {
    const upd = await pool.query(
      "UPDATE members SET archived_at = NULL WHERE id = $1 AND association_id = $2 RETURNING id",
      [id, assocId],
    );
    if (!upd.rowCount) return res.status(404).json({ error: "Membre introuvable." });
    return res.json({ success: true, id: upd.rows[0].id, message: "Membre restaurÃƒÂ©." });
  } catch (err) {
    console.error("Erreur restauration membre:", err);
    return res.status(500).json({ error: "Erreur restauration." });
  }
});
// --- MUZIKI MODULE MEMBRE V2 (AUTH, IDENTIFIANT ASSOC, PASSATION, EVENEMENTS & RAPPELS J-2) ---

function normalizeMemberLoginBase(nom, prenom) {
  const cleanNom = String(nom || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "");
  const cleanPrenom = String(prenom || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "");
  const initial = cleanPrenom ? cleanPrenom.slice(0, 1) : "";
  return `${cleanNom}${initial}` || "membre";
}

function hashMemberSecret(secret) {
  return crypto.createHash("sha256").update(String(secret || "")).digest("hex");
}

function verifyMemberSecret(secret, storedHash) {
  if (!secret || !storedHash) return false;
  if (storedHash.includes(":")) {
    const [salt, keyHex] = storedHash.split(":");
    if (!salt || !keyHex) return false;
    const derived = crypto.scryptSync(String(secret), salt, 64).toString("hex");
    return crypto.timingSafeEqual(Buffer.from(derived, "hex"), Buffer.from(keyHex, "hex"));
  }
  const sha = hashMemberSecret(secret);
  if (sha.length !== storedHash.length) return false;
  return crypto.timingSafeEqual(Buffer.from(sha), Buffer.from(storedHash));
}

function makeScryptPasswordHash(password) {
  const salt = crypto.randomBytes(16).toString("hex");
  const derived = crypto.scryptSync(String(password), salt, 64).toString("hex");
  return `${salt}:${derived}`;
}

async function generateUniqueMemberLogin(dbClient, associationId, nom, prenom, excludeMemberId = null) {
  const base = normalizeMemberLoginBase(nom, prenom);
  const existing = await dbClient.query(
    `SELECT LOWER(member_login) AS login_lower
     FROM public.members
     WHERE association_id = $1
       AND member_login IS NOT NULL
       AND ($2::uuid IS NULL OR id <> $2::uuid)`,
    [associationId, excludeMemberId],
  );
  const taken = new Set(existing.rows.map((r) => r.login_lower));
  if (!taken.has(base)) return base;
  let idx = 1;
  while (taken.has(`${base}${idx}`)) {
    idx += 1;
  }
  return `${base}${idx}`;
}

app.post("/api/member-portal/login", async (req, res) => {
  try {
    const assocId = req.associationId || req.header("X-Association-ID") || req.body?.association_id;
    const identifier = String(req.body?.identifier || req.body?.login || "").trim().toLowerCase();
    const password = String(req.body?.password || "");
    if (!assocId || !uuidPattern.test(String(assocId)) || !identifier || !password) {
      return res.status(400).json({ error: "Identifiant, mot de passe et association_id requis." });
    }

    const found = await pool.query(
      `SELECT id, association_id, first_name, last_name, email, phone, status, details,
              member_login, password_hash, must_change_password, archived_at
       FROM public.members
       WHERE association_id = $1
         AND archived_at IS NULL
         AND (LOWER(member_login) = $2 OR LOWER(COALESCE(email, '')) = $2)
       LIMIT 1`,
      [assocId, identifier],
    );
    if (!found.rowCount) {
      return res.status(401).json({ error: "Identifiant ou mot de passe invalide." });
    }

    const member = found.rows[0];
    const defaultPwd = String(process.env.MUZIKI_DEFAULT_MEMBER_PASSWORD || "Muziki@2026");
    const passwordOk = member.password_hash
      ? verifyMemberSecret(password, member.password_hash)
      : password === defaultPwd;

    if (!passwordOk) {
      return res.status(401).json({ error: "Identifiant ou mot de passe invalide." });
    }

    const rawSessionToken = crypto.randomBytes(32).toString("hex");
    const tokenHash = hashMemberSecret(rawSessionToken);
    const expiresAt = new Date(Date.now() + 7 * 24 * 3600 * 1000).toISOString();

    await pool.query(
      `INSERT INTO public.member_sessions
         (association_id, member_id, session_token_hash, device_label, user_agent, expires_at)
       VALUES ($1, $2, $3, $4, $5, $6)`,
      [
        assocId,
        member.id,
        tokenHash,
        String(req.body?.deviceLabel || req.header("X-Device-Label") || "Navigateur"),
        String(req.get("user-agent") || ""),
        expiresAt,
      ],
    );

    await pool.query(
      `UPDATE public.members SET last_login_at = NOW() WHERE id = $1 AND association_id = $2`,
      [member.id, assocId],
    );

    return res.json({
      memberSessionToken: rawSessionToken,
      expiresAt,
      mustChangePassword: Boolean(member.must_change_password),
      member: {
        id: member.id,
        association_id: member.association_id,
        first_name: member.first_name,
        last_name: member.last_name,
        member_login: member.member_login,
        email: member.email,
        phone: member.phone,
        status: member.status,
        details: member.details || {},
      },
    });
  } catch (err) {
    console.error("Erreur connexion Espace Membre:", err.message);
    return res.status(500).json({ error: "Erreur lors de la connexion membre." });
  }
});

app.post("/api/member-portal/change-password", async (req, res) => {
  try {
    const assocId = req.associationId || req.header("X-Association-ID");
    const rawToken = String(req.body?.memberSessionToken || req.header("X-Member-Session") || "").trim();
    const newPassword = String(req.body?.newPassword || "");
    if (!assocId || !uuidPattern.test(String(assocId)) || !rawToken || newPassword.length < 6) {
      return res.status(400).json({ error: "Session membre et nouveau mot de passe (min. 6 caracteres) requis." });
    }

    const tokenHash = hashMemberSecret(rawToken);
    const sess = await pool.query(
      `SELECT member_id
       FROM public.member_sessions
       WHERE association_id = $1
         AND session_token_hash = $2
         AND revoked_at IS NULL
         AND expires_at > NOW()
       LIMIT 1`,
      [assocId, tokenHash],
    );
    if (!sess.rowCount) {
      return res.status(401).json({ error: "Session membre expiree ou invalide." });
    }

    const memberId = sess.rows[0].member_id;
    const newHash = makeScryptPasswordHash(newPassword);

    await pool.query(
      `UPDATE public.members
       SET password_hash = $1,
           must_change_password = FALSE,
           password_updated_at = NOW()
       WHERE id = $2 AND association_id = $3`,
      [newHash, memberId, assocId],
    );

    return res.json({ ok: true, mustChangePassword: false });
  } catch (err) {
    console.error("Erreur changement mot de passe membre:", err.message);
    return res.status(500).json({ error: "Impossible de mettre a jour le mot de passe." });
  }
});

app.post("/api/office/handover", requirePresident, async (req, res) => {
  const client = await pool.connect();
  try {
    const roleCode = String(req.body?.roleCode || "").trim().toLowerCase();
    const newMemberId = String(req.body?.newMemberId || "").trim();
    const reason = String(req.body?.reason || "").trim() || null;

    if (!["president", "tresorier", "secretaire"].includes(roleCode) || !uuidPattern.test(newMemberId)) {
      return res.status(400).json({ error: "roleCode (president|tresorier|secretaire) et newMemberId valides requis." });
    }

    await client.query("BEGIN");

    const targetMember = await client.query(
      `SELECT id, first_name, last_name, email
       FROM public.members
       WHERE id = $1 AND association_id = $2 AND archived_at IS NULL`,
      [newMemberId, req.associationId],
    );
    if (!targetMember.rowCount) {
      await client.query("ROLLBACK");
      return res.status(404).json({ error: "Membre cible introuvable dans cette association." });
    }

    const currentAssign = await client.query(
      `SELECT id, member_id
       FROM public.office_role_assignments
       WHERE association_id = $1 AND role_code = $2 AND is_active = TRUE
       FOR UPDATE`,
      [req.associationId, roleCode],
    );
    const previousMemberId = currentAssign.rowCount ? currentAssign.rows[0].member_id : null;

    if (currentAssign.rowCount) {
      await client.query(
        `UPDATE public.office_role_assignments
         SET is_active = FALSE, ended_at = NOW()
         WHERE association_id = $1 AND role_code = $2 AND is_active = TRUE`,
        [req.associationId, roleCode],
      );
    }

    await client.query(
      `INSERT INTO public.office_role_assignments
         (association_id, member_id, role_code, is_active, assigned_by_user_id)
       VALUES ($1, $2, $3, TRUE, $4::uuid)`,
      [req.associationId, newMemberId, roleCode, uuidPattern.test(String(req.auth?.sub || "")) ? req.auth.sub : null],
    );

    const handoverRes = await client.query(
      `INSERT INTO public.office_handovers
         (association_id, role_code, previous_member_id, new_member_id, reason, performed_by_user_id)
       VALUES ($1, $2, $3, $4, $5, $6::uuid)
       RETURNING id, role_code, previous_member_id, new_member_id, reason, handed_over_at`,
      [
        req.associationId,
        roleCode,
        previousMemberId,
        newMemberId,
        reason,
        uuidPattern.test(String(req.auth?.sub || "")) ? req.auth.sub : null,
      ],
    );

    await client.query("COMMIT");
    return res.status(201).json({ handover: handoverRes.rows[0] });
  } catch (err) {
    await client.query("ROLLBACK").catch(() => {});
    console.error("Erreur passation de bureau:", err.message);
    return res.status(500).json({ error: "Erreur lors de la passation de role." });
  } finally {
    client.release();
  }
});

app.get("/api/office/handovers", async (req, res) => {
  try {
    const result = await pool.query(
      `SELECT h.id, h.role_code, h.previous_member_id, h.new_member_id, h.reason, h.handed_over_at,
              m_new.first_name AS new_first_name, m_new.last_name AS new_last_name,
              m_prev.first_name AS prev_first_name, m_prev.last_name AS prev_last_name
       FROM public.office_handovers h
       LEFT JOIN public.members m_new ON m_new.id = h.new_member_id AND m_new.association_id = h.association_id
       LEFT JOIN public.members m_prev ON m_prev.id = h.previous_member_id AND m_prev.association_id = h.association_id
       WHERE h.association_id = $1
       ORDER BY h.handed_over_at DESC
       LIMIT 100`,
      [req.associationId],
    );
    return res.json(result.rows);
  } catch (err) {
    console.error("Erreur lecture historique passations:", err.message);
    return res.status(500).json({ error: "Impossible de charger l'historique des passations." });
  }
});

app.get("/api/events", async (req, res) => {
  try {
    const result = await pool.query(
      `SELECT id, association_id, event_type, title, description, location, starts_at, created_at
       FROM public.association_events
       WHERE association_id = $1
       ORDER BY starts_at ASC`,
      [req.associationId],
    );
    return res.json(result.rows);
  } catch (err) {
    console.error("Erreur chargement evenements:", err.message);
    return res.status(500).json({ error: "Impossible de charger les evenements." });
  }
});

app.post("/api/events", async (req, res) => {
  const client = await pool.connect();
  try {
    const eventType = String(req.body?.event_type || req.body?.type || "reunion").trim().toLowerCase();
    const title = String(req.body?.title || "").trim();
    const description = String(req.body?.description || "").trim() || null;
    const location = String(req.body?.location || "").trim() || null;
    const startsAtRaw = req.body?.starts_at || req.body?.date;

    if (!["reunion", "assemblee", "fete", "mariage", "anniversaire"].includes(eventType) || !title || !startsAtRaw) {
      return res.status(400).json({ error: "event_type, title et starts_at sont requis." });
    }

    const startDate = new Date(startsAtRaw);
    if (Number.isNaN(startDate.getTime())) {
      return res.status(400).json({ error: "Date d'evenement invalide." });
    }

    await client.query("BEGIN");

    const evRes = await client.query(
      `INSERT INTO public.association_events
         (association_id, event_type, title, description, location, starts_at)
       VALUES ($1, $2, $3, $4, $5, $6)
       RETURNING id, association_id, event_type, title, description, location, starts_at, created_at`,
      [req.associationId, eventType, title, description, location, startDate.toISOString()],
    );
    const ev = evRes.rows[0];

    const j2Date = new Date(startDate.getTime() - 2 * 24 * 3600 * 1000).toISOString().slice(0, 10);
    const formattedDate = startDate.toLocaleString("fr-FR", { dateStyle: "full", timeStyle: "short" });
    const reminderText = `Rappel J-2 (${ev.event_type}) : ${ev.title} Ã¢â‚¬â€ ${formattedDate}${ev.location ? ` (${ev.location})` : ""}.`;

    await client.query(
      `INSERT INTO public.whatsapp_j2_reminders
         (association_id, event_id, reminder_date, message_text, status)
       VALUES ($1, $2, $3::date, $4, 'pending')
       ON CONFLICT (association_id, event_id, reminder_date) DO NOTHING`,
      [req.associationId, ev.id, j2Date, reminderText],
    );

    await client.query("COMMIT");
    return res.status(201).json(ev);
  } catch (err) {
    await client.query("ROLLBACK").catch(() => {});
    console.error("Erreur creation evenement:", err.message);
    return res.status(500).json({ error: "Impossible de creer l'evenement." });
  } finally {
    client.release();
  }
});

app.get("/api/reminders/j2", async (req, res) => {
  try {
    const result = await pool.query(
      `SELECT r.id, r.event_id, r.reminder_date, r.message_text, r.status, r.sent_at,
              e.event_type, e.title, e.location, e.starts_at
       FROM public.whatsapp_j2_reminders r
       JOIN public.association_events e ON e.id = r.event_id AND e.association_id = r.association_id
       WHERE r.association_id = $1
       ORDER BY r.reminder_date ASC, e.starts_at ASC`,
      [req.associationId],
    );
    return res.json(result.rows);
  } catch (err) {
    console.error("Erreur lecture rappels J-2:", err.message);
    return res.status(500).json({ error: "Impossible de charger les rappels J-2." });
  }
});
// --- FIN MUZIKI MODULE MEMBRE V2 ---


// === BUREAU-RESET-FLOW (dÃ©but) ===
const BUREAU_ROLES = ['tresorier', 'secretaire', 'president'];
const BUREAU_TOKEN_TTL_MIN = 60;
const BUREAU_PBKDF2_ITER = 310000;

function bureauDerive(password, salt, iterations) {
  return new Promise((resolve, reject) =>
    crypto.pbkdf2(password, salt, iterations, 32, 'sha256', (err, key) => (err ? reject(err) : resolve(key))));
}

async function bureauHashPassword(password) {
  const salt = crypto.randomBytes(16);
  const key = await bureauDerive(password, salt, BUREAU_PBKDF2_ITER);
  return `pbkdf2-sha256$${BUREAU_PBKDF2_ITER}$${salt.toString('base64')}$${key.toString('base64')}`;
}

function bureauPasswordError(pw) {
  if (typeof pw !== 'string') return 'Mot de passe requis.';
  if (pw.length < 10 || pw.length > 128) return 'Le mot de passe doit contenir entre 10 et 128 caractÃ¨res.';
  if (!/[a-z]/.test(pw) || !/[A-Z]/.test(pw) || !/[0-9]/.test(pw) || !/[^A-Za-z0-9]/.test(pw)) {
    return 'Le mot de passe doit contenir une majuscule, une minuscule, un chiffre et un caractÃ¨re spÃ©cial.';
  }
  return null;
}

async function sendEmailViaGAS({ to, subject, text, html }) {
  const url = process.env.GAS_MAIL_URL;
  const secret = process.env.GAS_MAIL_SECRET;
  if (!url || !secret) throw new Error('GAS_MAIL_URL / GAS_MAIL_SECRET manquants');
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'text/plain;charset=utf-8' },
    body: JSON.stringify({ secret, to, subject, text, html }),
    redirect: 'follow',
    signal: AbortSignal.timeout(20000),
  });
  let data = null;
  try { data = await res.json(); } catch (_) { /* rÃ©ponse non JSON */ }
  if (!res.ok || !data || data.ok !== true) {
    throw new Error('Envoi email GAS refusÃ© (HTTP ' + res.status + ')');
  }
  return true;
}

app.post('/api/auth/invite-bureau', (req, res, next) => { if (!req.auth) return res.status(401).json({ error: "Non authentifié." }); next(); }, async (req, res) => {
  const actor = req.user || req.auth || {};
  const actorId = actor.id || actor.userId || actor.sub;
  const associationId = actor.association_id || actor.associationId;
  if (!associationId || actor.role !== 'president') {
    return res.status(403).json({ error: 'AccÃ¨s refusÃ©.' });
  }

  const email = String((req.body && req.body.email) || '').trim().toLowerCase();
  const role = String((req.body && req.body.role) || '').trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return res.status(400).json({ error: 'Email invalide.' });
  if (!BUREAU_ROLES.includes(role)) return res.status(400).json({ error: 'RÃ´le invalide.' });

  const client = await pool.connect();
  let rawToken;
  try {
    await client.query('BEGIN');
    const existing = await client.query(
      'SELECT id, role FROM users WHERE association_id = $1 AND email = $2 FOR UPDATE',
      [associationId, email]
    );
    const found = existing.rows[0];
    if (found && actorId && String(found.id) === String(actorId) && found.role !== role) {
      await client.query('ROLLBACK');
      return res.status(400).json({ error: 'Vous ne pouvez pas modifier votre propre rÃ´le.' });
    }

    let userId;
    if (found) {
      const u = await client.query(
        'UPDATE users SET role = $1, is_active = TRUE, must_change_password = TRUE WHERE id = $2 RETURNING id',
        [role, found.id]
      );
      userId = u.rows[0].id;
    } else {
      const placeholder = await bureauHashPassword(crypto.randomBytes(32).toString('hex'));
      const u = await client.query(
        'INSERT INTO users (association_id, email, password_hash, role, is_active, must_change_password) VALUES ($1, $2, $3, $4, TRUE, TRUE) RETURNING id',
        [associationId, email, placeholder, role]
      );
      userId = u.rows[0].id;
    }

    rawToken = crypto.randomBytes(32).toString('hex');
    const tokenHash = crypto.createHash('sha256').update(rawToken).digest('hex');
    await client.query('DELETE FROM password_reset_tokens WHERE user_id = $1 AND used_at IS NULL', [userId]);
    await client.query(
      'INSERT INTO password_reset_tokens (user_id, token_hash, expires_at) VALUES ($1, $2, NOW() + make_interval(mins => $3::int))',
      [userId, tokenHash, BUREAU_TOKEN_TTL_MIN]
    );
    await client.query('COMMIT');
  } catch (err) {
    try { await client.query('ROLLBACK'); } catch (_) {}
    console.error('[invite-bureau] erreur:', err.message);
    return res.status(500).json({ error: 'Erreur serveur.' });
  } finally {
    client.release();
  }

  try {
    const base = String(process.env.FRONTEND_URL || '').replace(/\/+$/, '');
    const link = `${base}/?view=set-password&token=${rawToken}`;
    await sendEmailViaGAS({
      to: email,
      subject: 'Muziki : dÃ©finissez votre mot de passe',
      text: `Bonjour,\n\nPour activer votre compte (${role}) ou rÃ©initialiser votre mot de passe, ouvrez ce lien (valable ${BUREAU_TOKEN_TTL_MIN} minutes, usage unique) :\n${link}\n\nSi vous n'Ãªtes pas Ã  l'origine de cette demande, ignorez ce message.`,
      html: `<p>Bonjour,</p><p>Pour activer votre compte (<b>${role}</b>) ou rÃ©initialiser votre mot de passe, cliquez ici (valable ${BUREAU_TOKEN_TTL_MIN} minutes, usage unique) :</p><p><a href="${link}">DÃ©finir mon mot de passe</a></p><p>Si vous n'Ãªtes pas Ã  l'origine de cette demande, ignorez ce message.</p>`,
    });
  } catch (err) {
    console.error('[invite-bureau] envoi email Ã©chouÃ©:', err.message);
    return res.status(502).json({ error: "Compte prÃ©parÃ© mais l'email n'a pas pu Ãªtre envoyÃ©. RÃ©essayez." });
  }
  return res.json({ ok: true, email, role });
});

app.post('/api/auth/set-password-from-token', async (req, res) => {
  res.set('Cache-Control', 'no-store');
  const token = String((req.body && req.body.token) || '');
  const password = req.body && req.body.password;
  const pwErr = bureauPasswordError(password);
  if (pwErr) return res.status(400).json({ error: pwErr });
  if (!/^[0-9a-f]{64}$/.test(token)) return res.status(400).json({ error: 'Lien invalide ou expirÃ©.' });

  const tokenHash = crypto.createHash('sha256').update(token).digest('hex');
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const t = await client.query(
      `SELECT t.id, t.user_id
         FROM password_reset_tokens t
         JOIN users u ON u.id = t.user_id
        WHERE t.token_hash = $1 AND t.used_at IS NULL AND t.expires_at > NOW() AND u.is_active = TRUE
        FOR UPDATE OF t`,
      [tokenHash]
    );
    if (!t.rows[0]) {
      await client.query('ROLLBACK');
      return res.status(400).json({ error: 'Lien invalide ou expirÃ©.' });
    }
    const newHash = await bureauHashPassword(password);
    await client.query(
      `UPDATE users
          SET password_hash = $1, must_change_password = FALSE, password_changed_at = NOW(),
              session_version = session_version + 1
        WHERE id = $2`,
      [newHash, t.rows[0].user_id]
    );
    await client.query('UPDATE password_reset_tokens SET used_at = NOW() WHERE id = $1', [t.rows[0].id]);
    await client.query(
      'UPDATE password_reset_tokens SET used_at = NOW() WHERE user_id = $1 AND used_at IS NULL',
      [t.rows[0].user_id]
    );
    await client.query('COMMIT');
    return res.json({ ok: true });
  } catch (err) {
    try { await client.query('ROLLBACK'); } catch (_) {}
    console.error('[set-password-from-token] erreur:', err.message);
    return res.status(500).json({ error: 'Erreur serveur.' });
  } finally {
    client.release();
  }
});
// === BUREAU-RESET-FLOW (fin) ===
app.listen(port, () => {
    console.log(`Muziki API listening on port ${port}`);
    try { mailConfig(); } catch (error) { console.error("Configuration des e-mails :", error.message); }
    void registration.sendPendingWelcome();
    setInterval(() => { void registration.sendPendingWelcome(); }, 60000).unref();
  });
}


// --- Endpoints modulaires Muziki (dashboard, documents, depenses, prets, absences) ---
const __muzikiMemoryStore = globalThis.__muzikiMemoryStore || {
  documents: [],
  depenses: [],
  prets: [],
  absences: [],
};
globalThis.__muzikiMemoryStore = __muzikiMemoryStore;

/* MUZIKI_POST_TRANSACTIONS_START */
app.post("/api/transactions", async (req, res) => {
  try {
    const associationId =
      req.associationId ||
      req.auth?.association_id ||
      req.header("X-Association-ID") ||
      req.body?.association_id ||
      null;

    const {
      member_id = null,
      kind = "income",
      category = "cotisation",
      description = "",
      amount,
      currency = "EUR",
      occurred_at = null,
    } = req.body || {};

    const numericAmount = Number(amount);
    if (!associationId || !Number.isFinite(numericAmount) || numericAmount <= 0) {
      return res.status(400).json({ error: "association_id et montant positif requis." });
    }

    const cleanCurrency = String(currency || "EUR").trim().toUpperCase().slice(0, 3) || "EUR";
    const occurredAtValue = occurred_at ? new Date(occurred_at).toISOString() : new Date().toISOString();

    const result = await pool.query(
      `INSERT INTO public.transactions (
        association_id,
        member_id,
        kind,
        category,
        description,
        amount,
        currency,
        occurred_at,
        created_at
      )
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8, now())
      RETURNING *`,
      [
        associationId,
        member_id || null,
        String(kind || "income"),
        String(category || "cotisation"),
        String(description || ""),
        numericAmount,
        cleanCurrency,
        occurredAtValue,
      ]
    );

    return res.status(201).json({ transaction: result.rows[0] });
  } catch (err) {
    console.error("Erreur POST /api/transactions :", err);
    return res.status(500).json({ error: "Erreur lors de l'enregistrement de la transaction." });
  }
});
/* MUZIKI_POST_TRANSACTIONS_END */

app.get("/api/messages/recipients", async (req, res) => {
  try {
    const actor = await resolveMessageActor(req);
    if (!actor) return res.status(403).json({ error: "IdentitÃƒÂ© de messagerie introuvable." });
    const result = await pool.query(
      `SELECT identity_id AS id, role, name, member_kind
       FROM (
         SELECT m.id AS identity_id,
                COALESCE(
                  (SELECT ora.role_code
                   FROM office_role_assignments ora
                   WHERE ora.association_id = m.association_id
                     AND ora.member_id = m.id
                     AND ora.is_active = TRUE
                   ORDER BY ora.assigned_at DESC
                   LIMIT 1),
                  CASE
                    WHEN u.role = 'treasurer' THEN 'tresorier'
                    WHEN u.role IN ('president', 'tresorier', 'secretaire') THEN u.role
                    ELSE 'member'
                  END
                ) AS role,
                NULLIF(TRIM(CONCAT_WS(' ', m.first_name, m.last_name)), '') AS name,
                'member' AS member_kind
         FROM members m
         LEFT JOIN users u
           ON u.association_id = m.association_id
          AND u.is_active = TRUE
          AND (
            LOWER(COALESCE(m.email, '')) = LOWER(u.email)
            OR (m.member_login IS NOT NULL AND LOWER(m.member_login) = LOWER(u.login_id))
          )
         WHERE m.association_id = $1 AND m.archived_at IS NULL
         UNION ALL
         SELECT u.id,
                CASE WHEN u.role = 'treasurer' THEN 'tresorier' ELSE u.role END,
                COALESCE(NULLIF(u.login_id, ''), u.email),
                'office_account'
         FROM users u
         WHERE u.association_id = $1
           AND u.is_active = TRUE
           AND u.role IN ('president', 'treasurer', 'tresorier', 'secretaire')
           AND NOT EXISTS (
             SELECT 1 FROM members m
             WHERE m.association_id = u.association_id
               AND m.archived_at IS NULL
               AND (
                 LOWER(COALESCE(m.email, '')) = LOWER(u.email)
                 OR (m.member_login IS NOT NULL AND LOWER(m.member_login) = LOWER(u.login_id))
               )
           )
       ) recipients
       WHERE identity_id <> $2::uuid
       ORDER BY
         CASE role
           WHEN 'president' THEN 0
           WHEN 'tresorier' THEN 1
           WHEN 'secretaire' THEN 2
           ELSE 3
         END,
         name`,
      [req.associationId, actor.id],
    );
    return res.json(result.rows.map((row) => ({
      ...row,
      display_name: `${row.name || "Utilisateur"} Ã¢â‚¬â€ ${{
        president: "PrÃƒÂ©sident",
        tresorier: "TrÃƒÂ©sorier",
        secretaire: "SecrÃƒÂ©taire",
        member: "Membre",
      }[row.role] || "Membre"}`,
    })));
  } catch (error) {
    console.error("Could not load message recipients:", error.message);
    return res.status(500).json({ error: "Impossible de charger les destinataires." });
  }
});

app.get("/api/messages", async (req, res) => {
  try {
    const actor = await resolveMessageActor(req);
    if (!actor) return res.status(403).json({ error: "IdentitÃƒÂ© de messagerie introuvable." });
    const readerId = actor.id;
    const channel = ["inter_members", "inter_modules"].includes(String(req.query.channel || ""))
      ? String(req.query.channel)
      : "inter_modules";
    const peerId = uuidPattern.test(String(req.query.peerId || ""))
      ? String(req.query.peerId)
      : null;
    let query = `
      SELECT id, association_id, author_id, author_name, author_role,
             recipient_type, recipient_id, channel, body, created_at,
             CASE
               WHEN author_id = $2 AND recipient_id IS NOT NULL THEN EXISTS (
                 SELECT 1 FROM association_message_reads r
                 WHERE r.association_id = association_messages.association_id
                   AND r.message_id = association_messages.id
                   AND r.reader_id = recipient_id
               )
               ELSE EXISTS (
                 SELECT 1 FROM association_message_reads r
                 WHERE r.association_id = association_messages.association_id
                   AND r.message_id = association_messages.id
                   AND r.reader_id = $2
               )
             END AS is_read
      FROM association_messages
      WHERE association_id = $1
        AND channel = $3
        AND (
          (
            $3 = 'inter_members'
            AND recipient_type = 'member'
            AND (recipient_id = $2 OR author_id = $2)
          )
          OR (
            $3 = 'inter_modules'
            AND (
              recipient_id = $2
              OR author_id = $2
              OR (recipient_type = 'role' AND recipient_role = $4)
              OR (
                $4 NOT IN ('member', 'membre')
                AND recipient_type = 'common'
              )
            )
          )
        )
        AND (
          $5::uuid IS NULL
          OR (author_id = $2 AND recipient_id = $5)
          OR (author_id = $5 AND recipient_id = $2)
        )
      ORDER BY created_at DESC
      LIMIT 500`;
    const result = await pool.query(query, [
      req.associationId,
      readerId,
      channel,
      actor.role,
      peerId,
    ]);
    return res.json(result.rows.reverse().map((row) => ({
      ...row,
      actor_id: actor.id,
      is_mine: String(row.author_id) === String(actor.id),
    })));
  } catch (error) {
    console.error("Could not load association messages:", error.message);
    return res.status(500).json({ error: "Impossible de charger les messages." });
  }
});

app.post("/api/messages", async (req, res) => {
  const body = String(req.body?.body || "").trim().slice(0, 5000);
  if (!body) return res.status(400).json({ error: "Message vide." });
  const channel = ["inter_members", "inter_modules"].includes(String(req.body?.channel || ""))
    ? String(req.body.channel)
    : "inter_modules";
  const recipientType = String(req.body?.recipientType || "common").trim();
  const recipientId = recipientType === "member" ? String(req.body?.recipientId || "").trim() : null;
  const recipientRole = recipientType === "role"
    ? String(req.body?.recipientRole || "").trim().toLowerCase()
    : null;
  if (recipientId && !uuidPattern.test(recipientId)) {
    return res.status(400).json({ error: "Destinataire invalide." });
  }
  if (!["president", "tresorier", "secretaire", "member", "super_admin"].includes(recipientRole || "")) {
    if (recipientType === "role") return res.status(400).json({ error: "RÃƒÂ´le destinataire invalide." });
  }
  try {
    const actor = await resolveMessageActor(req);
    if (!actor) return res.status(403).json({ error: "IdentitÃƒÂ© de messagerie introuvable." });
    const authorId = actor.id;
    let privateRecipientRole = null;
    if (channel === "inter_members" && recipientType === "member") {
      const recipient = await findMessageRecipient(req.associationId, recipientId);
      if (!recipient) return res.status(403).json({ error: "Ce membre n'appartient pas ÃƒÂ  l'association active." });
      if (recipientId === actor.id) return res.status(400).json({ error: "Choisissez un autre membre." });
      privateRecipientRole = recipient.role;
    }
    if (channel === "inter_members" && recipientType !== "member") {
      return res.status(400).json({ error: "Le canal Inter-membres exige un destinataire membre." });
    }
    if (["member", "membre"].includes(actor.role) && channel === "inter_modules" && recipientRole !== "president") {
      return res.status(400).json({ error: "Le membre peut contacter uniquement le bureau / PrÃƒÂ©sident." });
    }
    const result = await pool.query(
      `INSERT INTO association_messages
       (association_id, author_id, author_name, author_role, recipient_type, recipient_id, recipient_role, channel, body)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
       RETURNING id, association_id, author_id, author_name, author_role,
                 recipient_type, recipient_id, recipient_role, channel, body, created_at`,
      [
        req.associationId,
        authorId,
        actor.name.slice(0, 120),
        actor.role.slice(0, 40),
        ["member", "role"].includes(recipientType) ? recipientType : "common",
        recipientId,
        recipientRole || privateRecipientRole,
        channel,
        body,
      ],
    );
    return res.status(201).json(result.rows[0]);
  } catch (error) {
    console.error("Could not save association message:", error.message);
    return res.status(500).json({ error: "Impossible d'envoyer le message." });
  }
});

app.post("/api/messages/reminder", async (req, res) => {
  const role = String(req.auth?.role || "").toLowerCase();
  if (!["president", "treasurer", "tresorier", "secretaire"].includes(role)) {
    return res.status(403).json({ error: "La relance est rÃƒÂ©servÃƒÂ©e aux rÃƒÂ´les autorisÃƒÂ©s du bureau." });
  }
  const recipientId = String(req.body?.recipientId || "").trim();
  if (!uuidPattern.test(recipientId)) {
    return res.status(400).json({ error: "Identifiant membre invalide." });
  }
  const reasonLabels = {
    cotisation_retard: "Cotisation en retard",
    rappel_echeance: "Rappel d'ÃƒÂ©chÃƒÂ©ance",
    absence_reunion: "Absence aux rÃƒÂ©unions",
    retard_seances: "Retard aux sÃƒÂ©ances",
    confirmation_presence: "Confirmation de prÃƒÂ©sence (rÃƒÂ©union / AG)",
    document_manquant: "Document manquant",
    engagement_attente: "Engagement / tÃƒÂ¢che en attente",
    reprise_contact: "Reprise de contact (membre inactif)",
  };
  const reasonCode = String(req.body?.reasonCode || "cotisation_retard").trim();
  if (!reasonLabels[reasonCode]) {
    return res.status(400).json({ error: "Motif de relance invalide." });
  }
  const amount = Number(req.body?.amount);
  let currency = normalizeAssociationCurrency(req.body?.currency, "EUR");
  if (!Number.isFinite(amount) || amount < 0 || amount > 999999999999.99) {
    return res.status(400).json({ error: "Montant de cotisation invalide." });
  }
  if (!/^[A-Z]{3}$/.test(currency)) currency = "EUR";
  let body = String(req.body?.body || "").trim().slice(0, 5000);
  try {
    const actor = await resolveMessageActor(req);
    if (!actor) return res.status(403).json({ error: "IdentitÃƒÂ© de messagerie introuvable." });
    const recipient = await findMessageRecipient(req.associationId, recipientId);
    if (!recipient || recipient.role !== "member") {
      return res.status(403).json({ error: "Ce membre n'appartient pas ÃƒÂ  l'association active." });
    }
    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      const memberResult = await client.query(
        `SELECT first_name, last_name
         FROM members
         WHERE id = $1 AND association_id = $2 AND archived_at IS NULL
         LIMIT 1`,
        [recipientId, req.associationId],
      );
      if (!memberResult.rowCount) {
        await client.query("ROLLBACK");
        return res.status(403).json({ error: "Ce membre n'appartient pas ÃƒÂ  l'association active." });
      }
      const associationResult = await client.query(
        "SELECT name, settings FROM associations WHERE id = $1",
        [req.associationId],
      );
      const memberName = [memberResult.rows[0].first_name, memberResult.rows[0].last_name]
        .filter(Boolean)
        .join(" ")
        .trim();
      const firstName = String(memberName || recipient.name || "cher membre").split(/\s+/)[0];
      const associationName = String(associationResult.rows[0]?.name || "votre association").trim();
      currency = normalizeAssociationCurrency(associationResult.rows[0]?.settings?.currency, currency);
      if (!body) {
        body = reasonCode === "cotisation_retard" && amount > 0
          ? `Bonjour ${firstName},\n\nConcernant Ã‚Â« Cotisation en retard Ã‚Â», le bureau de ${associationName} souhaite vous rappeler que votre cotisation mensuelle de ${amount.toFixed(2)} ${currency} n'est pas ÃƒÂ  jour. Merci de rÃƒÂ©gulariser cette situation dans les meilleurs dÃƒÂ©lais.\n\nBien cordialement,\nLe bureau de ${associationName}`
          : `Bonjour ${firstName},\n\nConcernant Ã‚Â« ${reasonLabels[reasonCode]} Ã‚Â», le bureau de ${associationName} souhaite prendre des nouvelles avec vous et vous inviter ÃƒÂ  intervenir dans les meilleurs dÃƒÂ©lais.\n\nBien cordialement,\nLe bureau de ${associationName}`;
      }
      if (body.length < 10) {
        await client.query("ROLLBACK");
        return res.status(400).json({ error: "Le message de relance est trop court." });
      }
      const recent = await client.query(
        `SELECT id
         FROM member_reminder_events
         WHERE association_id = $1
           AND recipient_id = $2
           AND author_id = $3
           AND reason_code = $4
           AND sent_at >= NOW() - INTERVAL '24 hours'
         LIMIT 1`,
        [req.associationId, recipientId, actor.id, reasonCode],
      );
      if (recent.rowCount) {
        await client.query("ROLLBACK");
        return res.status(409).json({
          duplicate: true,
          error: "Une relance avec ce motif existe dÃƒÂ©jÃƒÂ  pour ce membre dans les derniÃƒÂ¨res 24 heures.",
        });
      }
      const result = await client.query(
        `INSERT INTO association_messages
         (association_id, author_id, author_name, author_role, recipient_type, recipient_id, recipient_role, channel, body)
         VALUES ($1, $2, $3, $4, 'member', $5, 'member', 'inter_members', $6)
         RETURNING id, association_id, author_id, author_name, author_role,
                   recipient_type, recipient_id, recipient_role, channel, body, created_at`,
        [req.associationId, actor.id, actor.name.slice(0, 120), role === "treasurer" ? "tresorier" : role, recipientId, body],
      );
      const event = await client.query(
        `INSERT INTO member_reminder_events
         (association_id, recipient_id, author_id, reason_code, body)
         VALUES ($1, $2, $3, $4, $5)
         RETURNING id, association_id, recipient_id, author_id, reason_code, body, sent_at`,
        [req.associationId, recipientId, actor.id, reasonCode, body],
      );
      await client.query("COMMIT");
      return res.status(201).json({
        ...result.rows[0],
        reminder: { ...event.rows[0], reason_label: reasonLabels[reasonCode] },
      });
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    } finally {
      client.release();
    }
  } catch (error) {
    console.error("Could not send contribution reminder:", error.message);
    return res.status(500).json({ error: "Impossible d'envoyer la relance de cotisation." });
  }
});

app.get("/api/messages/reminders", async (req, res) => {
  const role = String(req.auth?.role || "").toLowerCase();
  if (!["president", "treasurer", "tresorier", "secretaire"].includes(role)) {
    return res.status(403).json({ error: "Lecture rÃƒÂ©servÃƒÂ©e aux rÃƒÂ´les autorisÃƒÂ©s du bureau." });
  }
  const recipientId = String(req.query.recipientId || "").trim();
  if (recipientId && !uuidPattern.test(recipientId)) {
    return res.status(400).json({ error: "Identifiant membre invalide." });
  }
  try {
    const result = await pool.query(
      recipientId
        ? `SELECT e.id, e.association_id, e.recipient_id, e.author_id,
                  e.reason_code, e.body, e.sent_at,
                  u.login_id AS author_name
           FROM member_reminder_events e
           LEFT JOIN users u ON u.id = e.author_id AND u.association_id = e.association_id
           WHERE e.association_id = $1 AND e.recipient_id = $2
           ORDER BY e.sent_at DESC
           LIMIT 100`
        : `SELECT e.id, e.association_id, e.recipient_id, e.author_id,
                  e.reason_code, e.body, e.sent_at,
                  u.login_id AS author_name
           FROM member_reminder_events e
           LEFT JOIN users u ON u.id = e.author_id AND u.association_id = e.association_id
           WHERE e.association_id = $1
           ORDER BY e.sent_at DESC
           LIMIT 500`,
      recipientId ? [req.associationId, recipientId] : [req.associationId],
    );
    return res.json(result.rows);
  } catch (error) {
    console.error("Could not load member reminders:", error.message);
    return res.status(500).json({ error: "Impossible de charger les relances." });
  }
});

app.get("/api/messages/unread", async (req, res) => {
  try {
    const actor = await resolveMessageActor(req);
    if (!actor) return res.json({ count: 0, messages: [] });
    const readerId = actor.id;
    const result = await pool.query(
      `SELECT m.id, m.author_name, m.author_role, m.channel, m.body, m.created_at
       FROM association_messages m
       WHERE m.association_id = $1
         AND m.author_id IS DISTINCT FROM $2
         AND (
           (m.channel = 'inter_members' AND m.recipient_type = 'member' AND m.recipient_id = $2)
           OR (
             m.channel = 'inter_modules'
             AND (
               m.recipient_id = $2
               OR (m.recipient_type = 'role' AND m.recipient_role = $3)
               OR (
                 $3 NOT IN ('member', 'membre')
                 AND m.recipient_type = 'common'
               )
             )
           )
         )
         AND NOT EXISTS (
           SELECT 1 FROM association_message_reads r
           WHERE r.association_id = m.association_id
             AND r.message_id = m.id
             AND r.reader_id = $2
         )
       ORDER BY m.created_at DESC
       LIMIT 100`,
      [req.associationId, readerId, actor.role],
    );
    return res.json({ count: result.rows.length, messages: result.rows });
  } catch (error) {
    console.error("Could not load unread messages:", error.message);
    return res.status(500).json({ error: "Impossible de charger les messages non lus." });
  }
});

app.post("/api/messages/read", async (req, res) => {
  const actor = await resolveMessageActor(req);
  if (!actor) return res.status(403).json({ error: "Lecteur invalide." });
  const readerId = actor.id;
  const messageIds = Array.isArray(req.body?.messageIds) ? req.body.messageIds.filter((id) => uuidPattern.test(String(id))) : [];
  try {
    if (messageIds.length) {
      await pool.query(
        `INSERT INTO association_message_reads (association_id, message_id, reader_id)
         SELECT $1, id, $2 FROM association_messages
         WHERE association_id = $1
           AND id = ANY($3::uuid[])
           AND (
             (channel = 'inter_members' AND recipient_type = 'member' AND recipient_id = $2)
             OR (
               channel = 'inter_modules'
               AND (
                 recipient_id = $2
                 OR author_id = $2
                 OR (recipient_type = 'role' AND recipient_role = $4)
                 OR (
                   $4 NOT IN ('member', 'membre')
                   AND recipient_type = 'common'
                 )
               )
             )
           )
         ON CONFLICT DO NOTHING`,
        [req.associationId, readerId, messageIds, actor.role],
      );
    } else {
      await pool.query(
        `INSERT INTO association_message_reads (association_id, message_id, reader_id)
         SELECT $1, id, $2 FROM association_messages
         WHERE association_id = $1
           AND (
             (channel = 'inter_members' AND recipient_type = 'member' AND recipient_id = $2)
             OR (
               channel = 'inter_modules'
               AND (
                 recipient_id = $2
                 OR author_id = $2
                 OR (recipient_type = 'role' AND recipient_role = $3)
                 OR (
                   $3 NOT IN ('member', 'membre')
                   AND recipient_type = 'common'
                 )
               )
             )
           )
         ON CONFLICT DO NOTHING`,
        [req.associationId, readerId, actor.role],
      );
    }
    return res.json({ success: true });
  } catch (error) {
    console.error("Could not mark messages read:", error.message);
    return res.status(500).json({ error: "Impossible de mettre ÃƒÂ  jour le statut de lecture." });
  }
});

async function ensureAssociationBankAccounts(db, associationId) {
  const association = await db.query(
    "SELECT settings FROM public.associations WHERE id = $1",
    [associationId],
  );
  if (!association.rowCount) return;
  const currency = normalizeAssociationCurrency(association.rows[0]?.settings?.currency, "EUR");
  await db.query(
    `INSERT INTO public.association_bank_accounts
       (association_id, account_code, label, currency)
     VALUES
       ($1, 'compte_courant', 'Compte courant / chÃƒÂ¨que', $2),
       ($1, 'compte_epargne', 'Compte ÃƒÂ©pargne', $2)
     ON CONFLICT (association_id, account_code) DO NOTHING`,
    [associationId, currency],
  );
  await db.query(
    `UPDATE public.association_bank_accounts
     SET currency = $2, updated_at = NOW()
     WHERE association_id = $1 AND currency <> $2`,
    [associationId, currency],
  );
}

async function loadBankAccountBalances(db, associationId) {
  await ensureAssociationBankAccounts(db, associationId);
  const result = await db.query(
    `WITH account_opening AS (
       SELECT account_code, label, currency, opening_balance
       FROM public.association_bank_accounts
       WHERE association_id = $1
     ), account_flows AS (
       SELECT
         o.account_code,
         o.label,
         o.currency,
         o.opening_balance,
         COALESCE((
           SELECT SUM(c.amount)
           FROM public.contributions c
           WHERE c.association_id = $1
             AND c.bank_account_code = o.account_code
             AND c.settlement_status <> 'rejected'
             AND (c.payment_location = 'bank' OR c.settlement_status = 'deposited')
         ), 0) AS contribution_flow,
         COALESCE((
           SELECT SUM(
             CASE WHEN t.kind IN ('expense', 'loan') THEN -t.amount ELSE t.amount END
           )
           FROM public.transactions t
           WHERE t.association_id = $1
             AND t.bank_account_code = o.account_code
         ), 0) AS transaction_flow,
         COALESCE((
           SELECT SUM(
             CASE
               WHEN ibt.to_account_code = o.account_code THEN ibt.amount
               WHEN ibt.from_account_code = o.account_code THEN -ibt.amount
               ELSE 0
             END
           )
           FROM public.internal_bank_transfers ibt
           WHERE ibt.association_id = $1
         ), 0) AS transfer_flow
       FROM account_opening o
     )
     SELECT *,
            opening_balance + contribution_flow + transaction_flow + transfer_flow +
              CASE WHEN account_code = 'compte_courant' THEN
                COALESCE((
                  SELECT SUM(tc.adjustment_amount)
                  FROM public.treasury_corrections tc
                  WHERE tc.association_id = $1
                ), 0)
              ELSE 0 END AS balance
     FROM account_flows
     ORDER BY account_code`,
    [associationId],
  );
  return result.rows.map((row) => ({
    accountCode: row.account_code,
    label: row.label,
    currency: row.currency,
    openingBalance: Number(row.opening_balance) || 0,
    contributions: Number(row.contribution_flow) || 0,
    transactions: Number(row.transaction_flow) || 0,
    transfers: Number(row.transfer_flow) || 0,
    balance: Number(row.balance) || 0,
  }));
}

async function notifyPresidentAboutBankOperation(client, req, actor, body) {
  await client.query(
    `INSERT INTO public.association_messages
       (association_id, author_id, author_name, author_role, recipient_type,
        recipient_id, recipient_role, channel, body)
     VALUES ($1, $2, $3, $4, 'role', NULL, 'president', 'inter_modules', $5)`,
    [
      req.associationId,
      uuidPattern.test(String(req.auth?.sub || "")) ? req.auth.sub : null,
      actor.login_id || "TrÃƒÂ©sorier",
      actor.role || "tresorier",
      body,
    ],
  );
}

app.get("/api/treasury/bank-accounts", async (req, res) => {
  try {
    return res.json({ accounts: await loadBankAccountBalances(pool, req.associationId) });
  } catch (error) {
    console.error("Could not load bank accounts:", error.message);
    return res.status(500).json({ error: "Impossible de charger les comptes bancaires." });
  }
});

app.put("/api/treasury/bank-accounts/:accountCode/opening-balance", requireTreasurer, async (req, res) => {
  const accountCode = String(req.params.accountCode || "").trim();
  const rawAmount = req.body?.amount ?? req.body?.newAmount;
  const amount = Number(rawAmount);
  const reason = String(req.body?.reason || "").trim();
  if (rawAmount === null || rawAmount === "" || rawAmount === undefined
      || !validBankAccountCode(accountCode) || !validBankAmount(amount)) {
    return res.status(400).json({ error: "Compte ou solde de reprise invalide." });
  }
  if (reason.length < 10 || reason.length > 500) {
    return res.status(400).json({ error: "Le motif du solde de reprise doit contenir au moins 10 caractÃƒÂ¨res." });
  }

  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    await ensureAssociationBankAccounts(client, req.associationId);
    const accountResult = await client.query(
      `SELECT account_code, label, opening_balance, currency
       FROM public.association_bank_accounts
       WHERE association_id = $1 AND account_code = $2
       FOR UPDATE`,
      [req.associationId, accountCode],
    );
    const account = accountResult.rows[0];
    if (!account) {
      await client.query("ROLLBACK");
      return res.status(404).json({ error: "Compte bancaire introuvable." });
    }
    const oldAmount = Number(account.opening_balance);
    if (oldAmount === amount) {
      await client.query("ROLLBACK");
      return res.status(409).json({ error: "Le solde de reprise nÃ¢â‚¬â„¢a pas changÃƒÂ©." });
    }
    const actorResult = await client.query(
      `SELECT login_id, role
       FROM public.users
       WHERE id = $1 AND association_id = $2 AND is_active = TRUE`,
      [req.auth?.sub, req.associationId],
    );
    const actor = actorResult.rows[0];
    if (!actor) {
      await client.query("ROLLBACK");
      return res.status(403).json({ error: "Auteur financier introuvable." });
    }
    await client.query(
      `UPDATE public.association_bank_accounts
       SET opening_balance = $3, updated_at = NOW()
       WHERE association_id = $1 AND account_code = $2`,
      [req.associationId, accountCode, amount],
    );
    const audit = await client.query(
      `INSERT INTO public.audit_logs
         (association_id, action, entity_type, entity_id, account_code, actor_id,
          actor_name, actor_role, before_amount, after_amount, currency, reason, metadata)
       VALUES ($1, 'SOLDE_INITIAL_REPRISE', 'bank_account', NULL, $2, $3, $4, $5,
               $6, $7, $8, $9, $10::jsonb)
       RETURNING *`,
      [
        req.associationId,
        accountCode,
        req.auth?.sub,
        actor.login_id || "TrÃƒÂ©sorier",
        actor.role || "tresorier",
        oldAmount,
        amount,
        account.currency,
        reason,
        JSON.stringify({ label: account.label }),
      ],
    );
    const notification = `${account.label} Ã¢â‚¬â€ Reprise solde bancaire : ${oldAmount.toFixed(2)} ${account.currency} Ã¢â€ â€™ ${amount.toFixed(2)} ${account.currency}. Auteur : ${actor.login_id || "TrÃƒÂ©sorier"} (${actor.role || "tresorier"}). Motif : ${reason}`;
    await notifyPresidentAboutBankOperation(client, req, actor, notification);
    await client.query("COMMIT");
    return res.json({
      accountCode,
      openingBalance: amount,
      balance: (await loadBankAccountBalances(pool, req.associationId)).find(
        (item) => item.accountCode === accountCode,
      )?.balance || 0,
      audit: {
        ...audit.rows[0],
        before_amount: Number(audit.rows[0].before_amount),
        after_amount: Number(audit.rows[0].after_amount),
      },
    });
  } catch (error) {
    await client.query("ROLLBACK").catch(() => {});
    console.error("Could not update opening bank balance:", error.message);
    return res.status(500).json({ error: "Impossible dÃ¢â‚¬â„¢enregistrer le solde de reprise." });
  } finally {
    client.release();
  }
});

app.post("/api/treasury/transfers", requireTreasurer, async (req, res) => {
  const fromAccount = String(req.body?.fromAccountCode || "").trim();
  const toAccount = String(req.body?.toAccountCode || "").trim();
  const rawAmount = req.body?.amount;
  const amount = Number(rawAmount);
  const reason = String(req.body?.reason || "").trim();
  if (!validBankAccountCode(fromAccount) || !validBankAccountCode(toAccount)
      || fromAccount === toAccount || rawAmount === null || rawAmount === "" || rawAmount === undefined
      || !validBankAmount(amount) || amount <= 0) {
    return res.status(400).json({ error: "Virement interne invalide." });
  }
  if (reason.length < 10 || reason.length > 500) {
    return res.status(400).json({ error: "Le motif du virement doit contenir au moins 10 caractÃƒÂ¨res." });
  }

  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    await ensureAssociationBankAccounts(client, req.associationId);
    const accounts = await client.query(
      `SELECT account_code, label, currency
       FROM public.association_bank_accounts
       WHERE association_id = $1
       ORDER BY account_code
       FOR UPDATE`,
      [req.associationId],
    );
    const from = accounts.rows.find((row) => row.account_code === fromAccount);
    const to = accounts.rows.find((row) => row.account_code === toAccount);
    const actorResult = await client.query(
      `SELECT login_id, role
       FROM public.users
       WHERE id = $1 AND association_id = $2 AND is_active = TRUE`,
      [req.auth?.sub, req.associationId],
    );
    const actor = actorResult.rows[0];
    if (!from || !to || !actor) {
      await client.query("ROLLBACK");
      return res.status(404).json({ error: "Compte ou auteur du virement introuvable." });
    }
    const balances = await loadBankAccountBalances(client, req.associationId);
    const sourceBalance = balances.find((item) => item.accountCode === fromAccount)?.balance || 0;
    if (sourceBalance < amount) {
      await client.query("ROLLBACK");
      return res.status(409).json({ error: "Le compte source ne dispose pas dÃ¢â‚¬â„¢un solde suffisant." });
    }
    const transfer = await client.query(
      `INSERT INTO public.internal_bank_transfers
         (association_id, from_account_code, to_account_code, amount, currency,
          reason, created_by, created_by_name, created_by_role)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
       RETURNING *`,
      [
        req.associationId,
        fromAccount,
        toAccount,
        amount,
        from.currency,
        reason,
        req.auth?.sub,
        actor.login_id || "TrÃƒÂ©sorier",
        actor.role || "tresorier",
      ],
    );
    const audit = await client.query(
      `INSERT INTO public.audit_logs
         (association_id, action, entity_type, entity_id, account_code, actor_id,
          actor_name, actor_role, before_amount, after_amount, currency, reason, metadata)
       VALUES ($1, 'VIREMENT_INTERNE', 'bank_transfer', $2, $3, $4, $5, $6,
               $7, $8, $9, $10, $11::jsonb)
       RETURNING *`,
      [
        req.associationId,
        transfer.rows[0].id,
        toAccount,
        req.auth?.sub,
        actor.login_id || "TrÃƒÂ©sorier",
        actor.role || "tresorier",
        sourceBalance,
        sourceBalance - amount,
        from.currency,
        reason,
        JSON.stringify({
          fromAccountCode: fromAccount,
          toAccountCode: toAccount,
          amount,
        }),
      ],
    );
    await notifyPresidentAboutBankOperation(
      client,
      req,
      actor,
      `Virement interne de ${amount.toFixed(2)} ${from.currency} Ã¢â‚¬â€ ${from.label} Ã¢â€ â€™ ${to.label}. Auteur : ${actor.login_id || "TrÃƒÂ©sorier"} (${actor.role || "tresorier"}). Motif : ${reason}`,
    );
    await client.query("COMMIT");
    return res.status(201).json({
      ...transfer.rows[0],
      amount: Number(transfer.rows[0].amount),
      audit: audit.rows[0],
    });
  } catch (error) {
    await client.query("ROLLBACK").catch(() => {});
    console.error("Could not save internal bank transfer:", error.message);
    return res.status(500).json({ error: "Impossible dÃ¢â‚¬â„¢enregistrer le virement interne." });
  } finally {
    client.release();
  }
});

app.get("/api/treasury/bank-audit", async (req, res) => {
  try {
    const result = await pool.query(
      `SELECT *
       FROM public.audit_logs
       WHERE association_id = $1
         AND action IN ('SOLDE_INITIAL_REPRISE', 'VIREMENT_INTERNE', 'RECTIFICATION_TRESORERIE')
       ORDER BY created_at DESC
       LIMIT 500`,
      [req.associationId],
    );
    return res.json(result.rows.map((row) => ({
      ...row,
      before_amount: row.before_amount === null ? null : Number(row.before_amount),
      after_amount: row.after_amount === null ? null : Number(row.after_amount),
    })));
  } catch (error) {
    console.error("Could not load bank audit log:", error.message);
    return res.status(500).json({ error: "Impossible de charger le journal dÃ¢â‚¬â„¢audit bancaire." });
  }
});

app.get("/api/dashboard", async (req, res) => {
  const assocId = req.associationId || req.auth?.association_id || null;
  if (!assocId) return res.status(400).json({ error: "association_id requis." });

  try {
    const bankAccounts = await loadBankAccountBalances(pool, assocId);
    const balances = await pool.query(
      `WITH transactions_balance AS (
         SELECT COALESCE(SUM(
           CASE WHEN kind IN ('expense', 'loan') THEN -amount ELSE amount END
         ), 0) AS amount
         FROM public.transactions
         WHERE association_id = $1
       ), contributions_balance AS (
         SELECT
           COALESCE(SUM(amount) FILTER (
             WHERE settlement_status <> 'rejected'
           ), 0) AS total,
           COALESCE(SUM(amount) FILTER (
             WHERE settlement_status <> 'rejected'
                   AND (payment_location = 'bank' OR settlement_status = 'deposited')
           ), 0) AS bank,
           COALESCE(SUM(amount) FILTER (
             WHERE payment_location = 'cash' AND settlement_status = 'available'
           ), 0) AS cash,
           COALESCE(SUM(amount) FILTER (
             WHERE payment_location = 'cheque' AND settlement_status = 'pending'
           ), 0) AS cheque_portfolio
         FROM public.contributions
         WHERE association_id = $1
       ), corrections_balance AS (
         SELECT COALESCE(SUM(adjustment_amount), 0) AS amount
         FROM public.treasury_corrections
         WHERE association_id = $1
       )
       SELECT
         transactions_balance.amount AS transactions,
         contributions_balance.total AS contributions,
         corrections_balance.amount AS corrections,
         contributions_balance.total AS contribution_total,
         contributions_balance.cash AS cash,
         contributions_balance.cheque_portfolio AS cheque_portfolio,
         transactions_balance.amount
           + contributions_balance.total
           + corrections_balance.amount AS solde
       FROM transactions_balance, contributions_balance, corrections_balance`,
      [assocId],
    );
    const row = balances.rows[0] || {};
    const compteCourant = bankAccounts.find((account) => account.accountCode === "compte_courant")?.balance || 0;
    const soldeEpargne = bankAccounts.find((account) => account.accountCode === "compte_epargne")?.balance || 0;
    const caisseEspeces = Number(row.cash) || 0;
    const chequesEnPortefeuille = Number(row.cheque_portfolio) || 0;
    const soldeDb = compteCourant + soldeEpargne + caisseEspeces + chequesEnPortefeuille;
    const bankOpening = bankAccounts.some((account) => account.openingBalance !== 0);
    return res.json({
      association_id: assocId,
      tresorerie: soldeDb,
      solde: soldeDb,
      compteCourant,
      soldeEpargne,
      caisseEspeces,
      chequesEnPortefeuille,
      caisseActivite: 0,
      tresorerieTotal: soldeDb,
      horsCaisseActivite: soldeDb,
      soldesRepriseDefinis: bankOpening,
      bankAccounts,
      sources: {
        transactions: Number(row.transactions) || 0,
        contributions: Number(row.contributions) || 0,
        corrections: Number(row.corrections) || 0,
      },
      pretsEnCours: 0,
      depensesTotal: 0,
      tauxRecouvrement: 0,
      membres: [],
      cotisations: [],
      historiqueCotisations: [],
      documents: getScopedMemoryBucket(req)?.bucket.documents || [],
      depenses: [],
      prets: [],
      absences: getScopedMemoryBucket(req)?.bucket.absences || [],
    });
  } catch (error) {
    console.error("Could not calculate treasury dashboard:", error.message);
    return res.status(500).json({ error: "Impossible de calculer la trÃƒÂ©sorerie." });
  }
});

function resolveScopedAssociationId(req) {
  return (
    req.associationId ||
    req.auth?.association_id ||
    req.header("X-Association-ID") ||
    req.headers["x-association-id"] ||
    null
  );
}

function getScopedMemoryBucket(req) {
  const assocId = resolveScopedAssociationId(req);
  if (!assocId) return null;
  if (!globalThis.__muzikiMemoryByAssoc) {
    globalThis.__muzikiMemoryByAssoc = new Map();
  }
  if (!globalThis.__muzikiMemoryByAssoc.has(assocId)) {
    globalThis.__muzikiMemoryByAssoc.set(assocId, {
      documents: [],
      depenses: [],
      prets: [],
      absences: [],
    });
  }
  return { assocId, bucket: globalThis.__muzikiMemoryByAssoc.get(assocId) };
}

app.get("/api/documents", async (req, res) => {
  const scoped = getScopedMemoryBucket(req);
  if (!scoped) return res.status(400).json({ error: "association_id requis." });
  return res.json(scoped.bucket.documents);
});

app.post("/api/documents", async (req, res) => {
  const scoped = getScopedMemoryBucket(req);
  if (!scoped) return res.status(400).json({ error: "association_id requis." });
  const { association_id: _ignoredAssoc, ...safeBody } = req.body || {};
  const item = { id: Date.now().toString(), association_id: scoped.assocId, created_at: new Date().toISOString(), ...safeBody };
  scoped.bucket.documents.unshift(item);
  return res.status(201).json(item);
});

app.get("/api/depenses", async (req, res) => {
  try {
    const result = await pool.query(
      `SELECT id, description AS motif, amount AS montant, currency AS devise,
              bank_account_code AS "bankAccountCode", occurred_at AS date, created_at
       FROM public.transactions
       WHERE association_id = $1 AND kind = 'expense'
       ORDER BY occurred_at DESC, created_at DESC`,
      [req.associationId],
    );
    return res.json(result.rows.map((row) => ({
      ...row,
      montant: Number(row.montant),
    })));
  } catch (error) {
    console.error("Could not load expenses:", error.message);
    return res.status(500).json({ error: "Impossible de charger les dÃƒÂ©penses." });
  }
});

app.post("/api/depenses", requireTreasurer, async (req, res) => {
  const motif = String(req.body?.motif || "").trim();
  const montant = Number(req.body?.montant ?? req.body?.amount);
  let devise = normalizeAssociationCurrency(req.body?.devise || req.body?.currency, "EUR");
  const bankAccountCode = String(req.body?.bankAccountCode || "compte_courant").trim();
  const date = req.body?.date ? new Date(req.body.date) : new Date();
  if (!motif || motif.length > 500 || !Number.isFinite(montant) || montant <= 0 ||
      !/^[A-Z]{3}$/.test(devise) || Number.isNaN(date.getTime())
      || !validBankAccountCode(bankAccountCode)) {
    return res.status(400).json({ error: "DÃƒÂ©pense invalide." });
  }
  try {
    const settings = await pool.query(
      "SELECT settings FROM associations WHERE id = $1",
      [req.associationId],
    );
    const associationCurrency = normalizeAssociationCurrency(settings.rows[0]?.settings?.currency, "");
    if (associationCurrency) devise = associationCurrency;
    const result = await pool.query(
      `INSERT INTO public.transactions
           (association_id, kind, category, description, amount, currency, occurred_at,
            bank_account_code)
         VALUES ($1, 'expense', 'depense', $2, $3, $4, $5, $6)
         RETURNING id, description AS motif, amount AS montant, currency AS devise,
                   bank_account_code AS "bankAccountCode",
                 occurred_at AS date, created_at`,
      [req.associationId, motif, montant, devise, date, bankAccountCode],
    );
    return res.status(201).json({
      ...result.rows[0],
      montant: Number(result.rows[0].montant),
    });
  } catch (error) {
    console.error("Could not save expense:", error.message);
    return res.status(500).json({ error: "Impossible d'enregistrer la dÃƒÂ©pense." });
  }
});

app.get("/api/association/contribution", async (req, res) => {
  try {
    const result = await pool.query(
      "SELECT settings FROM associations WHERE id = $1",
      [req.associationId],
    );
    const contribution = Number(result.rows[0]?.settings?.contribution);
    return res.json({
      contribution: Number.isFinite(contribution) && contribution >= 0 ? contribution : 0,
      currency: normalizeAssociationCurrency(result.rows[0]?.settings?.currency, "EUR"),
    });
  } catch (error) {
    console.error("Could not load contribution target:", error.message);
    return res.status(500).json({ error: "Impossible de charger le montant attendu." });
  }
});

app.get("/api/cotisations", async (req, res) => {
  try {
    const result = await pool.query(
      `SELECT c.id, c.member_id, c.amount, c.currency, c.paid_at,
              c.encaissement_at, c.payment_context, c.payment_context_detail,
              c.contribution_year, c.payment_method, c.reference, c.payment_location,
              c.settlement_status, c.cheque_number, c.bank_name,
              c.cheque_holder, c.cheque_date, c.receipt_reference,
              c.bank_account_code,
              c.deposited_at, c.rejected_at, c.rejection_reason,
              m.first_name, m.last_name, m.details
       FROM contributions c
       LEFT JOIN members m ON m.id = c.member_id AND m.association_id = c.association_id
       WHERE c.association_id = $1
       ORDER BY c.encaissement_at DESC
       LIMIT 5000`,
      [req.associationId],
    );
    const rows = result.rows.map((row) => {
      const marker = String(row.payment_method || "");
      const typeMatch = marker.match(/^type:([^;]+)(?:;|$)/);
      const modeMatch = marker.match(/(?:^|;)mode:([^;]+)(?:;|$)/);
      const details = row.details && typeof row.details === "object" ? row.details : {};
      return {
        id: row.id,
        membreId: row.member_id,
        membreNom: [row.first_name, row.last_name].filter(Boolean).join(" ") || details.nom || "Membre",
        montant: Number(row.amount) || 0,
        devise: row.currency,
        date: row.encaissement_at,
        encaissementAt: row.encaissement_at,
        annee: row.contribution_year,
        mode: modeMatch?.[1] || marker || "especes",
        type: typeMatch?.[1] || "mensuelle",
        reference: row.reference,
        paymentContext: row.payment_context,
        paymentContextDetail: row.payment_context_detail,
        paymentLocation: row.payment_location,
        settlementStatus: row.settlement_status,
        chequeNumber: row.cheque_number,
        bankName: row.bank_name,
        chequeHolder: row.cheque_holder,
        chequeDate: row.cheque_date,
        receiptReference: row.receipt_reference,
        bankAccountCode: row.bank_account_code,
        depositedAt: row.deposited_at,
        rejectedAt: row.rejected_at,
        rejectionReason: row.rejection_reason,
      };
    });
    return res.json(rows);
  } catch (error) {
    console.error("Could not load contributions:", error.message);
    return res.status(500).json({ error: "Impossible de charger les cotisations." });
  }
});

app.get("/api/treasury/corrections", async (req, res) => {
  try {
    const result = await pool.query(
      `SELECT id, association_id, member_id, contribution_id, target_type,
              member_name, category, currency, before_amount, adjustment_amount,
              after_amount, reason, corrected_by, corrected_by_name,
              corrected_by_role, created_at
       FROM treasury_corrections
       WHERE association_id = $1
       ORDER BY created_at DESC
       LIMIT 1000`,
      [req.associationId],
    );
    return res.json(result.rows.map((row) => ({
      ...row,
      before_amount: Number(row.before_amount),
      adjustment_amount: Number(row.adjustment_amount),
      after_amount: Number(row.after_amount),
    })));
  } catch (error) {
    console.error("Could not load treasury corrections:", error.message);
    return res.status(500).json({ error: "Impossible de charger l'historique des rectifications." });
  }
});

app.post("/api/treasury/corrections", requireTreasurer, async (req, res) => {
  const memberId = String(req.body?.memberId || "").trim();
  const contributionId = String(req.body?.contributionId || "").trim();
  const targetType = String(req.body?.targetType || "").trim();
  const requestedAdjustment = Number(req.body?.adjustment);
  const requestedAmount = Number(req.body?.newAmount);
  const operation = String(req.body?.operation || "").trim().toLowerCase();
  const operationAmount = Number(req.body?.amount);
  const reason = String(req.body?.reason || "").trim();
  let currency = normalizeAssociationCurrency(req.body?.currency, "EUR");
  const hasRequestedAmount = req.body?.newAmount !== undefined
    && Number.isFinite(requestedAmount)
    && requestedAmount >= 0
    && requestedAmount <= 999999999999.99
    && Math.abs(requestedAmount * 100 - Math.round(requestedAmount * 100)) < 0.000001;
  const hasOperation = ["add", "remove"].includes(operation)
    && validMoneyAmount(operationAmount);
  const hasRequestedAdjustment = validMoneyAdjustment(requestedAdjustment);
  if (
    !uuidPattern.test(memberId) ||
    (targetType !== "member_balance" && targetType !== "financial_entry") ||
    (targetType === "financial_entry" && !uuidPattern.test(contributionId)) ||
    (!hasOperation && !hasRequestedAmount && !hasRequestedAdjustment) ||
    (req.body?.operation !== undefined && !hasOperation) ||
    (req.body?.newAmount !== undefined && !hasRequestedAmount) ||
    reason.length < 10 ||
    reason.length > 500 ||
    !/^[A-Z]{3}$/.test(currency)
  ) {
    return res.status(400).json({ error: "Rectification invalide : membre, valeur et motif dÃ¢â‚¬â„¢au moins 10 caractÃƒÂ¨res requis." });
  }

  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const member = await client.query(
      `SELECT id, first_name, last_name
       FROM members
       WHERE id = $1 AND association_id = $2
       FOR UPDATE`,
      [memberId, req.associationId],
    );
    if (!member.rowCount) {
      await client.query("ROLLBACK");
      return res.status(404).json({ error: "Membre introuvable dans cette association." });
    }

    const associationSettings = await client.query(
      "SELECT settings FROM associations WHERE id = $1",
      [req.associationId],
    );
    currency = normalizeAssociationCurrency(associationSettings.rows[0]?.settings?.currency, currency);

    let beforeAmount;
    let category = "mensuelle";
    if (targetType === "financial_entry") {
      const contribution = await client.query(
        `SELECT c.amount, c.payment_method, c.settlement_status,
                (SELECT COALESCE(SUM(tc.adjustment_amount), 0)
                 FROM treasury_corrections tc
                 WHERE tc.association_id = c.association_id
                   AND tc.contribution_id = c.id) AS corrected_amount
         FROM contributions c
         WHERE c.id = $1 AND c.member_id = $2 AND c.association_id = $3
         FOR UPDATE`,
        [contributionId, memberId, req.associationId],
      );
      if (!contribution.rowCount) {
        await client.query("ROLLBACK");
        return res.status(404).json({ error: "EntrÃƒÂ©e financiÃƒÂ¨re introuvable dans cette association." });
      }
      if (contribution.rows[0].settlement_status === "rejected") {
        await client.query("ROLLBACK");
        return res.status(409).json({ error: "Une entrÃƒÂ©e rejetÃƒÂ©e ou impayÃƒÂ©e ne peut pas ÃƒÂªtre rectifiÃƒÂ©e." });
      }
      const typeMatch = String(contribution.rows[0].payment_method || "").match(/^type:([^;]+)/);
      category = typeMatch?.[1] || "mensuelle";
      beforeAmount = Number(contribution.rows[0].amount) + Number(contribution.rows[0].corrected_amount || 0);
    } else {
      const balance = await client.query(
        `SELECT
           (SELECT COALESCE(SUM(amount), 0) FROM contributions
            WHERE association_id = $1 AND member_id = $2
              AND settlement_status <> 'rejected')
           +
           (SELECT COALESCE(SUM(adjustment_amount), 0) FROM treasury_corrections
            WHERE association_id = $1 AND member_id = $2) AS amount`,
        [req.associationId, memberId],
      );
      beforeAmount = Number(balance.rows[0]?.amount || 0);
    }

    const requestedDelta = hasOperation
      ? (operation === "add" ? operationAmount : -operationAmount)
      : null;
    const afterAmount = requestedDelta !== null
      ? beforeAmount + requestedDelta
      : hasRequestedAmount
        ? requestedAmount
        : beforeAmount + requestedAdjustment;
    const adjustment = afterAmount - beforeAmount;
    if (!Number.isFinite(adjustment) || adjustment === 0) {
      await client.query("ROLLBACK");
      return res.status(400).json({ error: "La nouvelle valeur doit ÃƒÂªtre diffÃƒÂ©rente de la valeur actuelle." });
    }
    if (Math.abs(adjustment) > 999999999999.99) {
      await client.query("ROLLBACK");
      return res.status(400).json({ error: "Le montant de la rectification est trop ÃƒÂ©levÃƒÂ©." });
    }
    if (afterAmount < 0) {
      await client.query("ROLLBACK");
      return res.status(400).json({ error: "La rectification rendrait le solde nÃƒÂ©gatif." });
    }

    const memberName = [member.rows[0].first_name, member.rows[0].last_name].filter(Boolean).join(" ") || "Membre";
    const corrector = await client.query(
      `SELECT login_id, role
       FROM users
       WHERE id = $1 AND association_id = $2`,
      [req.auth?.sub, req.associationId],
    );
    const correctorRow = corrector.rows[0];
    if (!correctorRow) {
      await client.query("ROLLBACK");
      return res.status(403).json({ error: "Auteur de la rectification introuvable." });
    }
    const correctedByName = String(correctorRow.login_id || "TrÃƒÂ©sorier").trim();
    const correction = await client.query(
      `INSERT INTO treasury_corrections
         (association_id, member_id, contribution_id, target_type, member_name,
          category, currency, before_amount, adjustment_amount, after_amount,
          reason, corrected_by, corrected_by_name, corrected_by_role)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14)
       RETURNING *`,
      [
        req.associationId,
        memberId,
        targetType === "financial_entry" ? contributionId : null,
        targetType,
        memberName,
        category,
        currency,
        beforeAmount,
        adjustment,
        afterAmount,
        reason,
        uuidPattern.test(String(req.auth?.sub || "")) ? req.auth.sub : null,
        correctedByName,
        correctorRow.role || "tresorier",
      ],
    );

    const signedAdjustment = `${adjustment >= 0 ? "+" : ""}${adjustment.toFixed(2)} ${currency}`;
    const operationLabel = targetType === "financial_entry"
      ? "Rectification d'une entrÃƒÂ©e financiÃƒÂ¨re"
      : "Rectification du solde membre";
    await client.query(
      `INSERT INTO association_messages
         (association_id, author_id, author_name, author_role, recipient_type,
          recipient_id, recipient_role, channel, body)
       VALUES ($1, $2, $3, $4, 'role', NULL, 'president', 'inter_modules', $5)`,
      [
        req.associationId,
        uuidPattern.test(String(req.auth?.sub || "")) ? req.auth.sub : null,
        correctedByName,
        correctorRow.role || "tresorier",
        `${operationLabel} Ã¢â‚¬â€ ${memberName}. Avant : ${beforeAmount.toFixed(2)} ${currency}; ajustement : ${signedAdjustment}; aprÃƒÂ¨s : ${afterAmount.toFixed(2)} ${currency}. Motif : ${reason}`,
      ],
    );
    await client.query(
      `INSERT INTO public.audit_logs
         (association_id, action, entity_type, entity_id, actor_id, actor_name,
          actor_role, before_amount, after_amount, currency, reason, metadata)
       VALUES ($1, 'RECTIFICATION_TRESORERIE', $2, $3, $4, $5, $6, $7, $8, $9, $10, $11::jsonb)`,
      [
        req.associationId,
        targetType,
        correction.rows[0].id,
        req.auth?.sub,
        correctedByName,
        correctorRow.role || "tresorier",
        beforeAmount,
        afterAmount,
        currency,
        reason,
        JSON.stringify({
          memberId,
          contributionId: targetType === "financial_entry" ? contributionId : null,
          category,
          memberName,
        }),
      ],
    );
    await client.query("COMMIT");
    return res.status(201).json({
      ...correction.rows[0],
      before_amount: Number(correction.rows[0].before_amount),
      adjustment_amount: Number(correction.rows[0].adjustment_amount),
      after_amount: Number(correction.rows[0].after_amount),
    });
  } catch (error) {
    await client.query("ROLLBACK").catch(() => {});
    console.error("Could not save treasury correction:", error.message);
    return res.status(500).json({ error: "Impossible d'enregistrer la rectification." });
  } finally {
    client.release();
  }
});

app.post("/api/cotisations", requireTreasurer, async (req, res) => {
  const memberId = String(req.body?.membreId || req.body?.memberId || "").trim();
  const amount = Number(req.body?.montant ?? req.body?.amount);
  let currency = normalizeAssociationCurrency(req.body?.devise || req.body?.currency, "EUR");
  const mode = String(req.body?.mode || "especes").trim().toLowerCase();
  const type = String(req.body?.type || "mensuelle").trim().toLowerCase();
  const reference = String(req.body?.reference || "").trim().slice(0, 255);
  const paymentContext = String(req.body?.paymentContext || "Cotisation mensuelle").trim();
  const paymentContextDetail = String(req.body?.paymentContextDetail || "").trim().slice(0, 255);
  const requestedContributionYear = Number(req.body?.annee ?? req.body?.year);
  const chequeNumber = String(req.body?.chequeNumber || "").trim().slice(0, 100);
  const bankName = String(req.body?.bankName || "").trim().slice(0, 160);
  const chequeHolder = String(req.body?.chequeHolder || "").trim().slice(0, 160);
  const chequeDateValue = String(req.body?.chequeDate || "").trim();
  const chequeDate = chequeDateValue ? new Date(`${chequeDateValue}T00:00:00Z`) : null;
  const chequeDateIsValid = Boolean(
    chequeDate
      && /^\d{4}-\d{2}-\d{2}$/.test(chequeDateValue)
      && !Number.isNaN(chequeDate.getTime())
      && chequeDate.toISOString().slice(0, 10) === chequeDateValue
  );
  const paidAt = req.body?.date ? new Date(req.body.date) : new Date();
  const encaissementAtValue = String(req.body?.encaissement_at || req.body?.encaissementAt || "").trim();
  const encaissementAt = encaissementAtValue ? new Date(encaissementAtValue) : paidAt;
  const contributionYear = Number.isFinite(requestedContributionYear)
    ? requestedContributionYear
    : encaissementAt.getFullYear();
  const paymentLocation = mode === "cheque" ? "cheque" : mode === "especes" || mode === "cash" ? "cash" : "bank";
  const settlementStatus = mode === "cheque" ? "pending" : "available";
  const bankAccountCode = String(req.body?.bankAccountCode || "compte_courant").trim();
  const acceptedModes = ["especes", "cash", "cheque", "virement", "carte", "mobile", "autre"];
  const acceptedContexts = [
    "Cotisation mensuelle",
    "Cotisation exceptionnelle",
    "Caisse d'activitÃƒÂ© / Ãƒâ€°vÃƒÂ©nement",
    "Remboursement prÃƒÂªt / dette",
    "AdhÃƒÂ©sion / Droit d'entrÃƒÂ©e",
    "Autre (prÃƒÂ©ciser)",
  ];
  if (
    !uuidPattern.test(memberId) ||
    !validMoneyAmount(amount) ||
    !/^[A-Z]{3}$/.test(currency) ||
    !acceptedModes.includes(mode) ||
    !acceptedContexts.includes(paymentContext) ||
    (paymentContext === "Autre (prÃƒÂ©ciser)" && !paymentContextDetail) ||
    !Number.isInteger(contributionYear) ||
    contributionYear < 2000 ||
    contributionYear > 2100 ||
    Number.isNaN(paidAt.getTime()) ||
    Number.isNaN(encaissementAt.getTime()) ||
    !validBankAccountCode(bankAccountCode) ||
    (mode === "cheque" && (
      !chequeNumber ||
      !bankName ||
      !chequeHolder ||
      !chequeDateIsValid
    ))
  ) {
    return res.status(400).json({ error: "Cotisation invalide." });
  }
  try {
    const settings = await pool.query(
      "SELECT settings FROM associations WHERE id = $1",
      [req.associationId],
    );
    const associationCurrency = normalizeAssociationCurrency(settings.rows[0]?.settings?.currency, "");
    if (associationCurrency) currency = associationCurrency;
    const receiptReference = `REC-${encaissementAt.toISOString().slice(0, 10).replaceAll("-", "")}-${crypto.randomUUID().slice(0, 8).toUpperCase()}`;
    const result = await pool.query(
      `INSERT INTO contributions
         (association_id, member_id, amount, currency, paid_at, encaissement_at,
          contribution_year, payment_context, payment_context_detail, payment_method, reference,
          payment_location, settlement_status, cheque_number, bank_name, cheque_holder,
          cheque_date, receipt_reference, bank_account_code)
       VALUES ($1, $2, $3, $4, $5, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18)
       RETURNING *`,
      [
        req.associationId,
        memberId,
        amount,
        currency,
        encaissementAt,
        contributionYear,
        paymentContext,
        paymentContextDetail || null,
        `type:${type};mode:${mode}`,
        reference || null,
        paymentLocation,
        settlementStatus,
        chequeNumber || null,
        bankName || null,
        chequeHolder || null,
        chequeDate || null,
        receiptReference,
        bankAccountCode,
      ],
    );
    const row = result.rows[0];
    return res.status(201).json({
      id: row.id,
      membreId: row.member_id,
      montant: Number(row.amount),
      devise: row.currency,
      date: row.encaissement_at,
      encaissementAt: row.encaissement_at,
      annee: row.contribution_year,
      mode,
      type,
      reference: row.reference,
      paymentContext: row.payment_context,
      paymentContextDetail: row.payment_context_detail,
      paymentLocation: row.payment_location,
      settlementStatus: row.settlement_status,
      chequeNumber: row.cheque_number,
      bankName: row.bank_name,
      chequeHolder: row.cheque_holder,
      chequeDate: row.cheque_date,
      receiptReference: row.receipt_reference,
      bankAccountCode: row.bank_account_code,
    });
  } catch (error) {
    if (error.code === "23503") return res.status(404).json({ error: "Membre introuvable." });
    console.error("Could not save contribution:", error.message);
    return res.status(500).json({ error: "Impossible d'enregistrer la cotisation." });
  }
});

app.post("/api/cotisations/:id/deposit", requireTreasurer, async (req, res) => {
  const contributionId = String(req.params.id || "").trim();
  const depositedAt = req.body?.date ? new Date(req.body.date) : new Date();
  const reference = String(req.body?.reference || "").trim().slice(0, 255);
  if (!uuidPattern.test(contributionId) || Number.isNaN(depositedAt.getTime())) {
    return res.status(400).json({ error: "Remise en banque invalide." });
  }
  try {
    const result = await pool.query(
      `UPDATE contributions
       SET settlement_status = 'deposited',
           deposited_at = $3,
           reference = CASE WHEN $4::text = '' THEN reference ELSE $4 END,
           rejected_at = NULL,
           rejection_reason = NULL
       WHERE id = $1 AND association_id = $2
         AND settlement_status IN ('available', 'pending')
         AND payment_location IN ('cash', 'cheque')
       RETURNING *`,
      [contributionId, req.associationId, depositedAt, reference],
    );
    if (!result.rowCount) {
      return res.status(409).json({ error: "Ce rÃƒÂ¨glement nÃ¢â‚¬â„¢est pas en attente de remise dans cette association." });
    }
    return res.json({
      id: result.rows[0].id,
      settlementStatus: result.rows[0].settlement_status,
      depositedAt: result.rows[0].deposited_at,
      reference: result.rows[0].reference,
    });
  } catch (error) {
    console.error("Could not deposit contribution:", error.message);
    return res.status(500).json({ error: "Impossible d'enregistrer la remise en banque." });
  }
});

app.post("/api/cotisations/:id/reject", requireTreasurer, async (req, res) => {
  const contributionId = String(req.params.id || "").trim();
  const reason = String(req.body?.reason || "").trim();
  if (!uuidPattern.test(contributionId) || reason.length < 3 || reason.length > 500) {
    return res.status(400).json({ error: "Motif de rejet invalide." });
  }
  try {
    const result = await pool.query(
      `UPDATE contributions
       SET settlement_status = 'rejected',
           rejected_at = NOW(),
           rejection_reason = $3
       WHERE id = $1 AND association_id = $2
         AND payment_location = 'cheque'
         AND settlement_status = 'pending'
       RETURNING id, settlement_status, rejected_at, rejection_reason`,
      [contributionId, req.associationId, reason],
    );
    if (!result.rowCount) {
      return res.status(409).json({ error: "Seul un chÃƒÂ¨que en portefeuille peut ÃƒÂªtre dÃƒÂ©clarÃƒÂ© impayÃƒÂ©." });
    }
    return res.json({
      id: result.rows[0].id,
      settlementStatus: result.rows[0].settlement_status,
      rejectedAt: result.rows[0].rejected_at,
      rejectionReason: result.rows[0].rejection_reason,
    });
  } catch (error) {
    console.error("Could not reject cheque:", error.message);
    return res.status(500).json({ error: "Impossible de signaler le chÃƒÂ¨que impayÃƒÂ©." });
  }
});

app.get("/api/prets", async (req, res) => {
  const scoped = getScopedMemoryBucket(req);
  if (!scoped) return res.status(400).json({ error: "association_id requis." });
  return res.json(scoped.bucket.prets);
});

app.post("/api/prets", async (req, res) => {
  const scoped = getScopedMemoryBucket(req);
  if (!scoped) return res.status(400).json({ error: "association_id requis." });
  const { association_id: _ignoredAssoc, ...safeBody } = req.body || {};
  try {
    const settings = await pool.query(
      "SELECT settings FROM associations WHERE id = $1",
      [req.associationId],
    );
    const currency = normalizeAssociationCurrency(settings.rows[0]?.settings?.currency, "EUR");
    const item = {
      id: Date.now().toString(),
      association_id: scoped.assocId,
      created_at: new Date().toISOString(),
      ...safeBody,
      devise: normalizeAssociationCurrency(currency, "EUR"),
      currency: normalizeAssociationCurrency(currency, "EUR"),
    };
    scoped.bucket.prets.unshift(item);
    return res.status(201).json(item);
  } catch (error) {
    console.error("Could not save loan:", error.message);
    return res.status(500).json({ error: "Impossible d'enregistrer le prÃƒÂªt ou la dette." });
  }
});

app.get("/api/absences", async (req, res) => {
  const scoped = getScopedMemoryBucket(req);
  if (!scoped) return res.status(400).json({ error: "association_id requis." });
  return res.json(scoped.bucket.absences);
});

app.post("/api/absences", async (req, res) => {
  const scoped = getScopedMemoryBucket(req);
  if (!scoped) return res.status(400).json({ error: "association_id requis." });
  const { association_id: _ignoredAssoc, ...safeBody } = req.body || {};
  const item = { id: Date.now().toString(), association_id: scoped.assocId, created_at: new Date().toISOString(), ...safeBody };
  scoped.bucket.absences.unshift(item);
  return res.status(201).json(item);
});

