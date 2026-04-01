const { createPublicKey } = require('crypto');
const { promisify } = require('util');
const jsonwebtoken = require('jsonwebtoken');

const config = require('../config/topper.config');
const logger = require('../utils/logger');
const { ErrorHandler, asyncHandler } = require('../utils/errorHandler');

function normalizeEnvString(value) {
  if (value == null) return '';
  return String(value).trim();
}

function tryParseJson(value) {
  const raw = normalizeEnvString(value);
  if (!raw) return null;
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

function createWebhookVerifier(publicJwk) {
  const jwkObject = typeof publicJwk === 'string' ? tryParseJson(publicJwk) : publicJwk;
  if (!jwkObject) return null;
  const publicKey = createPublicKey({ format: 'jwk', key: jwkObject });
  const verifyJwt = promisify(jsonwebtoken.verify);
  const options = { algorithms: [jwkObject.alg] };

  return async (rawBody, detachedJws) => {
    const body = Buffer.isBuffer(rawBody) ? rawBody.toString('utf8') : String(rawBody || '');
    const jws = normalizeEnvString(detachedJws);
    if (!jws) return false;
    const parts = jws.split('.');
    if (parts.length !== 3) return false;
    const [header, _payload, signature] = parts;
    const payload = Buffer.isBuffer(rawBody) ? rawBody.toString('base64url') : Buffer.from(body).toString('base64url');
    const token = `${header}.${payload}.${signature}`;
    try {
      await verifyJwt(token, publicKey, options);
      return true;
    } catch (error) {
      if (error instanceof jsonwebtoken.JsonWebTokenError) return false;
      throw error;
    }
  };
}

let verifierCache = null;
function getVerifier() {
  if (verifierCache) return verifierCache;
  verifierCache = createWebhookVerifier(config.webhooks.publicJwk);
  return verifierCache;
}

// Best-effort in-memory idempotency (avoids double-processing on retries during a single process lifetime).
const seenEventIds = new Map();
const EVENT_ID_TTL_MS = 24 * 60 * 60 * 1000; // 24h
function markAndCheckDuplicate(eventId) {
  const id = normalizeEnvString(eventId);
  if (!id) return false;

  const now = Date.now();
  const cutoff = now - EVENT_ID_TTL_MS;
  for (const [key, ts] of seenEventIds.entries()) {
    if (!Number.isFinite(ts) || ts < cutoff) seenEventIds.delete(key);
  }

  if (seenEventIds.has(id)) return true;
  seenEventIds.set(id, now);
  return false;
}

exports.handleTopperWebhook = asyncHandler(async (req, res) => {
  if (!config.webhooks.enabled) {
    // Keep this explicit to avoid accidentally acknowledging events in production.
    throw new ErrorHandler(404, 'Webhook endpoint is disabled');
  }

  const rawBody = req.body;
  if (!Buffer.isBuffer(rawBody)) {
    throw new ErrorHandler(400, 'Expected raw request body');
  }

  const bodyText = rawBody.toString('utf8');
  const parsed = tryParseJson(bodyText);
  if (!parsed || typeof parsed !== 'object') {
    throw new ErrorHandler(400, 'Invalid JSON payload');
  }

  const signature = req.get('X-Topper-JWS-Signature') || req.get('x-topper-jws-signature') || '';
  const verifier = getVerifier();
  const isProduction = process.env.NODE_ENV === 'production';
  let verified = false;

  if (verifier) {
    verified = await verifier(rawBody, signature);
    if (!verified) throw new ErrorHandler(401, 'Invalid webhook signature');
  } else if (isProduction || !config.webhooks.allowUnverifiedInDev) {
    throw new ErrorHandler(503, 'Webhook verification is not configured');
  }

  const duplicate = markAndCheckDuplicate(parsed?.id);
  const name = normalizeEnvString(parsed?.name);
  const eventId = normalizeEnvString(parsed?.id);
  const bootstrapTokenId = normalizeEnvString(parsed?.bootstrapTokenId);

  logger.info('Topper webhook received', {
    verified,
    duplicate,
    name: name || null,
    id: eventId || null,
    bootstrapTokenId: bootstrapTokenId || null,
  });

  // For now, only acknowledge + log.
  // When Topper is fully onboarded, you can safely process events here
  // (store in DB, update order status, reconcile, etc.) using:
  // - `id` for idempotency
  // - `bootstrapTokenId` (= our bootstrap token `jti`) for correlation

  if (duplicate) {
    return res.status(200).json({ success: true, duplicate: true, verified });
  }

  return res.status(200).json({ success: true, verified });
});
