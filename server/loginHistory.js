function normalizeIp(raw) {
  if (!raw || typeof raw !== "string") return null;
  const first = raw.split(",")[0].trim();
  if (!first) return null;
  return first.startsWith("::ffff:") ? first.slice(7) : first;
}

export function extractClientIp(req) {
  const cfIp = normalizeIp(req.get("cf-connecting-ip"));
  if (cfIp) return cfIp;
  const realIp = normalizeIp(req.get("x-real-ip"));
  if (realIp) return realIp;
  const forwarded = normalizeIp(req.get("x-forwarded-for"));
  if (forwarded) return forwarded;
  return normalizeIp(req.ip || req.socket?.remoteAddress);
}

export function maskIp(ip) {
  if (!ip) return "IP indisponible";
  if (ip.includes(".")) {
    const parts = ip.split(".");
    if (parts.length === 4) return `${parts[0]}.${parts[1]}.x.x`;
  }
  if (ip.includes(":")) {
    const segs = ip.split(":").filter(Boolean);
    return `${segs.slice(0, 2).join(":")}::`;
  }
  return ip;
}

export function summarizeUserAgent(ua) {
  if (!ua || typeof ua !== "string") return "Client inconnu";
  const s = ua.toLowerCase();
  const os = s.includes("windows") ? "Windows"
    : s.includes("android") ? "Android"
    : s.includes("iphone") || s.includes("ipad") || s.includes("ios") ? "iOS"
    : s.includes("mac os") || s.includes("macintosh") ? "macOS"
    : s.includes("linux") ? "Linux"
    : "OS inconnu";
  const browser = s.includes("edg/") ? "Edge"
    : s.includes("opr/") || s.includes("opera") ? "Opera"
    : s.includes("firefox") ? "Firefox"
    : s.includes("chrome") && !s.includes("chromium") ? "Chrome"
    : s.includes("safari") && !s.includes("chrome") ? "Safari"
    : "Navigateur inconnu";
  const formFactor = s.includes("mobile") || s.includes("android") || s.includes("iphone") ? "Mobile" : "Bureau";
  return `${browser} · ${os} (${formFactor})`;
}

function isPrivateOrLocalIp(ip) {
  if (!ip) return true;
  if (ip === "127.0.0.1" || ip === "::1" || ip === "localhost") return true;
  if (ip.startsWith("10.") || ip.startsWith("192.168.") || ip.startsWith("169.254.")) return true;
  if (/^172\.(1[6-9]|2\d|3[0-1])\./.test(ip)) return true;
  if (/^(fc|fd|fe80):/i.test(ip)) return true;
  return false;
}

export async function resolveLocationLabel(req, ip) {
  const headerCity = req.get("x-geo-city") || req.get("cf-ipcity");
  const headerCountry = req.get("x-geo-country") || req.get("cf-ipcountry");
  if (headerCity && headerCountry) return `${String(headerCity).trim()}, ${String(headerCountry).trim()}`;
  if (headerCountry) return String(headerCountry).trim();
  if (isPrivateOrLocalIp(ip)) return "Réseau local / privé";

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 1200);
  try {
    const resp = await fetch(`https://ipapi.co/${encodeURIComponent(ip)}/json/`, {
      signal: controller.signal,
      headers: { "User-Agent": "Muziki-Security-Audit/1.0" },
    });
    if (!resp.ok) return "Lieu indisponible";
    const data = await resp.json();
    if (data?.error) return "Lieu indisponible";
    const parts = [data?.city, data?.region, data?.country_name].filter((v) => typeof v === "string" && v.trim());
    return parts.length > 0 ? parts.slice(0, 2).join(", ") : "Lieu indisponible";
  } catch {
    return "Lieu indisponible";
  } finally {
    clearTimeout(timer);
  }
}

export async function recordLoginEvent(pool, {
  req,
  userId = null,
  associationId = null,
  loginIdentifier = "",
  role = null,
  success,
  failureReason = null,
}) {
  try {
    const ip = extractClientIp(req);
    const ipMasked = maskIp(ip);
    const ua = String(req.get("user-agent") || "").slice(0, 500) || null;
    const deviceSummary = summarizeUserAgent(ua);
    const locationLabel = await resolveLocationLabel(req, ip);
    await pool.query(
      `INSERT INTO login_events
        (user_id, association_id, login_identifier, role, success, failure_reason, ip_address, ip_masked, user_agent, device_summary, location_label)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)`,
      [
        userId || null,
        associationId || null,
        String(loginIdentifier || "").slice(0, 160),
        role || null,
        Boolean(success),
        failureReason ? String(failureReason).slice(0, 120) : null,
        ip,
        ipMasked,
        ua,
        deviceSummary,
        locationLabel,
      ],
    );
  } catch (err) {
    if (err?.code !== "42P01") {
      console.warn("Login audit logging skipped:", err?.message || err);
    }
  }
}

export async function queryLoginHistory(pool, { q = "", role = "", associationId = "", status = "", limit = 100 } = {}) {
  const safeLimit = Math.min(Math.max(Number.parseInt(limit, 10) || 100, 1), 300);
  const clauses = [];
  const params = [];

  if (status === "success") {
    params.push(true);
    clauses.push(`le.success = $${params.length}`);
  } else if (status === "failed") {
    params.push(false);
    clauses.push(`le.success = $${params.length}`);
  }

  if (role && typeof role === "string" && role.trim()) {
    params.push(role.trim().toLowerCase());
    clauses.push(`LOWER(COALESCE(le.role, u.role, '')) = $${params.length}`);
  }

  if (associationId && typeof associationId === "string" && associationId.trim()) {
    params.push(associationId.trim());
    clauses.push(`COALESCE(le.association_id::text, u.association_id::text, '') = $${params.length}`);
  }

  if (q && typeof q === "string" && q.trim()) {
    params.push(`%${q.trim().toLowerCase()}%`);
    const p = `$${params.length}`;
    clauses.push(`(
      LOWER(COALESCE(le.login_identifier, '')) LIKE ${p}
      OR LOWER(COALESCE(u.email, '')) LIKE ${p}
      OR LOWER(COALESCE(u.login_id, '')) LIKE ${p}
      OR LOWER(COALESCE(a.name, '')) LIKE ${p}
      OR LOWER(COALESCE(le.ip_address, '')) LIKE ${p}
      OR LOWER(COALESCE(le.ip_masked, '')) LIKE ${p}
      OR LOWER(COALESCE(le.location_label, '')) LIKE ${p}
      OR LOWER(COALESCE(le.device_summary, '')) LIKE ${p}
    )`);
  }

  params.push(safeLimit);
  const whereSql = clauses.length > 0 ? `WHERE ${clauses.join(" AND ")}` : "";

  try {
    const res = await pool.query(
      `SELECT
         le.id,
         le.user_id,
         COALESCE(le.association_id, u.association_id) AS association_id,
         a.name AS association_name,
         le.login_identifier,
         u.email AS user_email,
         u.login_id AS user_login_id,
         COALESCE(le.role, u.role) AS role,
         le.success,
         le.failure_reason,
         le.ip_address,
         le.ip_masked,
         le.user_agent,
         le.device_summary,
         le.location_label,
         le.created_at
       FROM login_events le
       LEFT JOIN users u ON u.id = le.user_id
       LEFT JOIN associations a ON a.id = COALESCE(le.association_id, u.association_id)
       ${whereSql}
       ORDER BY le.created_at DESC
       LIMIT $${params.length}`,
      params,
    );
    return { events: res.rows, tableMissing: false };
  } catch (err) {
    if (err?.code === "42P01") {
      return { events: [], tableMissing: true };
    }
    throw err;
  }
}