function maskIp(rawIp = '') {
  const ip = String(rawIp || '').replace(/^::ffff:/, '').trim();
  if (!ip) return null;
  if (ip.includes('.')) {
    const parts = ip.split('.');
    if (parts.length === 4) {
      return `${parts[0]}.${parts[1]}.${parts[2]}.xxx`;
    }
  }
  if (ip.includes(':')) {
    const chunks = ip.split(':').filter(Boolean);
    return `${chunks.slice(0, 3).join(':')}:xxxx`;
  }
  return ip;
}

function summarizeUserAgent(ua = '') {
  const s = String(ua || '');
  if (!s) return 'Appareil inconnu';
  const os = /Windows/i.test(s)
    ? 'Windows'
    : /Android/i.test(s)
      ? 'Android'
      : /iPhone|iPad|iOS/i.test(s)
        ? 'iOS'
        : /Mac OS X/i.test(s)
          ? 'macOS'
          : /Linux/i.test(s)
            ? 'Linux'
            : 'OS inconnu';
  const browser = /Edg\//i.test(s)
    ? 'Edge'
    : /OPR\/|Opera/i.test(s)
      ? 'Opera'
      : /Chrome\//i.test(s)
        ? 'Chrome'
        : /Firefox\//i.test(s)
          ? 'Firefox'
          : /Safari\//i.test(s)
            ? 'Safari'
            : 'Navigateur';
  return `${browser} · ${os}`;
}

function extractClientIp(req) {
  const xff = req?.headers?.['x-forwarded-for'];
  if (typeof xff === 'string' && xff.trim()) {
    return xff.split(',')[0].trim();
  }
  return req?.ip || req?.socket?.remoteAddress || null;
}

function extractLocationLabel(req) {
  const h = req?.headers || {};
  const city = h['cf-ipcity'] || h['x-vercel-ip-city'] || h['x-appengine-city'] || '';
  const country = h['cf-ipcountry'] || h['x-vercel-ip-country'] || h['x-appengine-country'] || '';
  const parts = [city, country].map((v) => String(v || '').trim()).filter(Boolean);
  return parts.length ? parts.join(', ') : null;
}

export async function recordLoginEvent(pool, reqOrPayload, maybePayload = {}) {
  const isReqPassed = Boolean(reqOrPayload && (reqOrPayload.headers || reqOrPayload.ip || reqOrPayload.socket));
  const req = isReqPassed ? reqOrPayload : (reqOrPayload?.req || null);
  const payload = isReqPassed
    ? (maybePayload || {})
    : (reqOrPayload && typeof reqOrPayload === 'object' ? reqOrPayload : {});

  const {
    loginIdentifier = null,
    userId = null,
    associationId = null,
    role = null,
    success = false,
    failureReason = null,
  } = payload;

  const resolvedAssocId = associationId ?? payload.association_id ?? null;
  const rawIp = extractClientIp(req);
  const ipMasked = maskIp(rawIp);
  const locationLabel = extractLocationLabel(req);
  const deviceSummary = summarizeUserAgent(req?.headers?.['user-agent']);

  try {
    await pool.query(
      `INSERT INTO public.login_events (
         user_id,
         association_id,
         login_identifier,
         role,
         success,
         failure_reason,
         ip_masked,
         location_label,
         device_summary,
         created_at
       )
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, NOW())`,
      [
        userId,
        resolvedAssocId,
        loginIdentifier,
        role,
        Boolean(success),
        success ? null : (failureReason || 'invalid_credentials'),
        ipMasked,
        locationLabel,
        deviceSummary,
      ]
    );
  } catch (err) {
    console.error('[loginHistory] Échec écriture login_events:', err.message);
  }
}

export async function queryLoginHistory(pool, options = {}) {
  const {
    limit = 50,
    offset = 0,
    loginIdentifier = null,
    success = null,
    userId = null,
    associationId = null,
  } = options || {};

  const safeLimit = Math.min(Math.max(Number(limit) || 50, 1), 200);
  const safeOffset = Math.max(Number(offset) || 0, 0);

  const conditions = [];
  const params = [];

  if (userId) {
    params.push(userId);
    conditions.push(`user_id = $${params.length}`);
  }
  if (associationId) {
    params.push(associationId);
    conditions.push(`association_id = $${params.length}`);
  }
  if (loginIdentifier) {
    params.push(`%${String(loginIdentifier).trim().toLowerCase()}%`);
    conditions.push(`LOWER(COALESCE(login_identifier, '')) LIKE $${params.length}`);
  }
  if (typeof success === 'boolean') {
    params.push(success);
    conditions.push(`success = $${params.length}`);
  }

  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
  params.push(safeLimit, safeOffset);

  const sql = `
    SELECT
      id,
      user_id,
      association_id,
      login_identifier,
      role,
      success,
      failure_reason,
      ip_masked,
      location_label,
      device_summary,
      created_at
    FROM public.login_events
    ${whereClause}
    ORDER BY created_at DESC
    LIMIT $${params.length - 1} OFFSET $${params.length}
  `;

  const { rows } = await pool.query(sql, params);
  return rows;
}
