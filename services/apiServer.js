require('dotenv').config({ path: require('path').resolve(__dirname, '../.env') });

const express = require('express');
const cors = require('cors');
const { XummSdk } = require('xumm-sdk');
const crypto = require('crypto');
const { ObjectId } = require('mongodb');

const { xrplRequest, xrplRequestOnServer } = require('./xrplClient');
const { normalizeXrplCurrency } = require('./xrplPayments');
const { mongoClient } = require('../utils/mongoClient');
const { toAmount, toCurrency } = require('../utils/currency');
const { calculatePrice } = require('../utils/xrplHelpers');
const {
  buildDefaultAllowedOrigins,
  createOriginPolicy,
  isOriginAllowed: isOriginAllowedByPolicy,
  DEFAULT_LOCAL_DEV_ORIGINS,
} = require('../utils/originPolicy');
const settings = require('../config/settings.json');

const PORT = Number(process.env.API_PORT || 3001);
const FRONTEND_URL = process.env.FRONTEND_URL || process.env.NEXT_PUBLIC_RETURN_URL_WEB || 'https://xcannes.com';
const LOCAL_DEV_ORIGINS = DEFAULT_LOCAL_DEV_ORIGINS;
const DEFAULT_ALLOWED_ORIGINS = buildDefaultAllowedOrigins({
  frontendUrl: FRONTEND_URL,
  extraOrigins: [process.env.NEXT_PUBLIC_RETURN_URL_WEB],
  includeLocalDev: process.env.NODE_ENV !== 'production',
  localDevOrigins: LOCAL_DEV_ORIGINS,
});

const ORIGIN_POLICY = createOriginPolicy({
  envValue: process.env.ALLOWED_ORIGINS,
  fallbackOrigins: DEFAULT_ALLOWED_ORIGINS,
  allowAllByDefault: false,
});

const isOriginAllowed = (origin) => isOriginAllowedByPolicy(origin, ORIGIN_POLICY);
const RETURN_URL_ALLOWLIST = [
  'https://xcannes.com',
  'https://app.xcannes.com',
  'http://localhost:2500',
];

function normalizeReturnUrlOrigin(value) {
  if (!value) return null;
  try {
    const url = new URL(String(value).trim());
    if (url.protocol !== 'http:' && url.protocol !== 'https:') return null;
    return `${url.protocol}//${url.host}`;
  } catch {
    return null;
  }
}

function buildReturnUrlAllowlist(envValue, fallbackList) {
  const raw = String(envValue || '').trim();
  const tokens = raw
    .split(',')
    .map((entry) => entry.trim())
    .filter(Boolean);
  const sources = tokens.length > 0 ? tokens : fallbackList;
  let origins = new Set(sources.map(normalizeReturnUrlOrigin).filter(Boolean));
  if (origins.size === 0 && tokens.length > 0) {
    origins = new Set(fallbackList.map(normalizeReturnUrlOrigin).filter(Boolean));
  }
  return origins;
}

const RETURN_URL_ALLOWED_ORIGINS = buildReturnUrlAllowlist(
  process.env.XUMM_RETURN_URL_ALLOWLIST,
  RETURN_URL_ALLOWLIST
);

function ensureReturnUrlAllowed(value) {
  if (!value) return null;
  try {
    const url = new URL(String(value).trim());
    if (url.protocol !== 'http:' && url.protocol !== 'https:') return null;
    if (!RETURN_URL_ALLOWED_ORIGINS.has(url.origin)) return null;
    return url.toString();
  } catch {
    return null;
  }
}

function resolveReturnUrl(candidate) {
  const fallback = process.env.XUMM_RETURN_URL_WEB || FRONTEND_URL;
  const safeFallback =
    ensureReturnUrlAllowed(fallback) ||
    Array.from(RETURN_URL_ALLOWED_ORIGINS.values())[0];
  return ensureReturnUrlAllowed(candidate) || safeFallback;
}
const XRPL_NETWORK = process.env.XRPL_NETWORK || 'wss://xrplcluster.com';

const RLUSD_ISSUER = process.env.RLUSD_ISSUER || 'rMxCKbEDwqr76QuheSUMdEGf4B9xJ8m5De';
const DEFAULT_XCS_ISSUER =
  (settings.pairs || []).find((p) => p.base === 'XCS' && (p.issuer || p.baseIssuer))?.issuer ||
  (settings.pairs || []).find((p) => p.base === 'XCS' && (p.issuer || p.baseIssuer))?.baseIssuer ||
  null;
const XCS_ISSUER = process.env.XCS_ISSUER || DEFAULT_XCS_ISSUER;

let xummClient = null;

function getXummClient() {
  if (xummClient) return xummClient;
  if (!process.env.XUMM_API_KEY || !process.env.XUMM_API_SECRET) {
    return null;
  }
  xummClient = new XummSdk(process.env.XUMM_API_KEY, process.env.XUMM_API_SECRET);
  return xummClient;
}

// Simple in-memory rate limiter
function resolveIntEnv(name, fallback) {
  const value = process.env[name];
  if (!value) return fallback;
  const parsed = parseInt(value, 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}

function resolveTtlEnv(name, fallback) {
  const value = process.env[name];
  if (value == null || value === '') return fallback;
  const parsed = Number.parseInt(value, 10);
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : fallback;
}

const XUMM_SIGNATURE_MAX_AGE_SEC = resolveIntEnv('XUMM_SIGNATURE_MAX_AGE_SEC', 300);
const XUMM_TICKET_TTL_MS = resolveIntEnv('XUMM_TICKET_TTL_MS', 10 * 60 * 1000);
const xummTicketStore = new Map();
const WALLET_SESSION_TTL_MS = resolveTtlEnv('WALLET_SESSION_TTL_MS', 60 * 60 * 1000);

function cleanupXummTickets(now = Date.now()) {
  if (xummTicketStore.size === 0) return;
  for (const [key, entry] of xummTicketStore.entries()) {
    if (!entry || now - entry.createdAt > XUMM_TICKET_TTL_MS) {
      xummTicketStore.delete(key);
    }
  }
}

function rememberXummTicket(ticket, uuid) {
  const safeTicket = String(ticket || '').trim();
  const safeUuid = String(uuid || '').trim();
  if (!safeTicket || !safeUuid) return;
  cleanupXummTickets();
  xummTicketStore.set(safeTicket, { uuid: safeUuid, createdAt: Date.now() });
}

function resolveXummTicket(ticket) {
  const safeTicket = String(ticket || '').trim();
  if (!safeTicket) return null;
  cleanupXummTickets();
  const entry = xummTicketStore.get(safeTicket);
  if (!entry) return null;
  if (Date.now() - entry.createdAt > XUMM_TICKET_TTL_MS) {
    xummTicketStore.delete(safeTicket);
    return null;
  }
  xummTicketStore.delete(safeTicket);
  return entry.uuid;
}

function resolveXummPayloadUuid(req) {
  const headerValue = req?.headers?.['xumm-uuid'] || req?.headers?.['xumm-payload-uuid'];
  const bodyValue = req?.body?.xummUuid || req?.body?.xummPayloadUuid;
  const queryValue = req?.query?.xummUuid || req?.query?.xummPayloadUuid;
  const value = headerValue || bodyValue || queryValue;
  const trimmed = String(value || '').trim();
  return trimmed ? trimmed : null;
}

function createSessionToken() {
  return crypto.randomBytes(32).toString('hex');
}

function hashSessionToken(token) {
  return crypto.createHash('sha256').update(String(token || '')).digest('hex');
}

function matchSessionToken(token, storedHash) {
  if (!token || !storedHash) return false;
  const computed = hashSessionToken(token);
  if (computed.length !== storedHash.length) return false;
  try {
    return crypto.timingSafeEqual(Buffer.from(computed), Buffer.from(storedHash));
  } catch {
    return false;
  }
}

function normalizeSessionTokenValue(value) {
  if (Array.isArray(value)) {
    return value.length > 0 ? value[0] : null;
  }
  return value;
}

function extractSessionTokenFromRequest(req) {
  const headerToken =
    normalizeSessionTokenValue(req?.headers?.['x-wallet-session']) ||
    normalizeSessionTokenValue(req?.headers?.['x-session-token']);
  const authHeader = normalizeSessionTokenValue(req?.headers?.authorization);
  if (authHeader) {
    const raw = String(authHeader).trim();
    if (raw.toLowerCase().startsWith('bearer ')) {
      const token = raw.slice(7).trim();
      if (token) return token;
    }
  }
  const queryToken = normalizeSessionTokenValue(req?.query?.sessionToken);
  const bodyToken = normalizeSessionTokenValue(req?.body?.sessionToken);
  const candidate = headerToken || queryToken || bodyToken;
  const trimmed = String(candidate || '').trim();
  return trimmed ? trimmed : null;
}

function extractXummAccount(payload) {
  const account = payload?.response?.account || payload?.response?.signer || payload?.response?.user;
  const trimmed = String(account || '').trim();
  return trimmed || null;
}

function parseXummPayloadTimestamp(payload) {
  const candidates = [
    payload?.meta?.resolved_at,
    payload?.meta?.signed_at,
    payload?.meta?.created_at,
  ];
  for (const candidate of candidates) {
    if (!candidate) continue;
    const parsed = Date.parse(candidate);
    if (Number.isFinite(parsed)) return parsed;
  }
  return null;
}

async function requireXummSignature({ req, res, address, expectedAction, maxAgeSec }) {
  const xumm = getXummClient();
  if (!xumm) {
    res.status(503).json({ error: 'XUMM not configured' });
    return null;
  }

  const uuid = resolveXummPayloadUuid(req);
  if (!uuid) {
    res.status(401).json({ error: 'Missing XUMM payload uuid' });
    return null;
  }

  let payload;
  try {
    payload = await xumm.payload.get(uuid);
  } catch (error) {
    console.error('❌ xumm payload lookup failed', error);
    res.status(502).json({ error: 'Failed to verify XUMM signature' });
    return null;
  }

  if (!payload?.meta?.signed) {
    res.status(401).json({ error: 'XUMM signature not confirmed' });
    return null;
  }

  if (payload?.meta?.expired) {
    res.status(401).json({ error: 'XUMM payload expired' });
    return null;
  }

  const signedAccount = extractXummAccount(payload);
  if (!signedAccount) {
    res.status(401).json({ error: 'XUMM payload missing account' });
    return null;
  }

  if (address && signedAccount !== address) {
    res.status(403).json({ error: 'XUMM signature does not match address' });
    return null;
  }

  const expectedActions = Array.isArray(expectedAction)
    ? expectedAction.map((value) => String(value || '').trim()).filter(Boolean)
    : expectedAction
    ? [String(expectedAction || '').trim()].filter(Boolean)
    : [];

  if (expectedActions.length > 0) {
    const payloadAction = String(payload?.custom_meta?.blob?.action || '').trim();
    if (!payloadAction) {
      res.status(403).json({ error: 'XUMM action missing' });
      return null;
    }
    if (!expectedActions.includes(payloadAction)) {
      res.status(403).json({ error: 'XUMM action mismatch' });
      return null;
    }
  }

  const maxAge = Number.isFinite(maxAgeSec) && maxAgeSec > 0 ? maxAgeSec : XUMM_SIGNATURE_MAX_AGE_SEC;
  if (maxAge > 0) {
    const signedAt = parseXummPayloadTimestamp(payload);
    if (!signedAt) {
      res.status(401).json({ error: 'XUMM signature timestamp missing' });
      return null;
    }
    if (Date.now() - signedAt > maxAge * 1000) {
      res.status(401).json({ error: 'XUMM signature is too old' });
      return null;
    }
  }

  return { uuid, account: signedAccount, payload };
}

const MARKET_DATA_BASE_URL = process.env.MARKET_DATA_BASE_URL || 'http://127.0.0.1:3003';
const MARKET_DATA_TIMEOUT_MS = resolveIntEnv('MARKET_DATA_TIMEOUT_MS', 8000);
const MARKET_DATA_RETRIES = resolveIntEnv('MARKET_DATA_RETRIES', 1);
const MARKET_DATA_BACKOFF_MS = resolveIntEnv('MARKET_DATA_BACKOFF_MS', 300);
const MARKET_DATA_CIRCUIT_FAILURES = resolveIntEnv('MARKET_DATA_CIRCUIT_FAILURES', 5);
const MARKET_DATA_CIRCUIT_COOLDOWN_MS = resolveIntEnv('MARKET_DATA_CIRCUIT_COOLDOWN_MS', 30_000);
const MARKET_DATA_CIRCUIT_HALF_OPEN_CONCURRENCY = resolveIntEnv(
  'MARKET_DATA_CIRCUIT_HALF_OPEN_CONCURRENCY',
  1
);

function createRateLimiter({ windowMs, max, envWindowVar, envMaxVar, label }) {
  const resolvedWindow = resolveIntEnv(envWindowVar, windowMs);
  const resolvedMax = resolveIntEnv(envMaxVar, max);
  const hits = new Map();
  let lastCleanup = Date.now();

  return (req, res, next) => {
    const ip = req.ip || req.socket?.remoteAddress || req.connection?.remoteAddress || 'unknown';
    const now = Date.now();
    const windowDuration = resolveIntEnv(envWindowVar, resolvedWindow);
    const maxHits = resolveIntEnv(envMaxVar, resolvedMax);
    const entry = hits.get(ip) || { count: 0, reset: now + windowDuration };

    if (now > entry.reset) {
      entry.count = 0;
      entry.reset = now + windowDuration;
    }

    entry.count += 1;
    hits.set(ip, entry);

    // Opportunistic cleanup to éviter accumulation mémoire
    if (hits.size > 1000 || now - lastCleanup > windowDuration) {
      for (const [key, value] of hits.entries()) {
        if (now > value.reset) {
          hits.delete(key);
        }
      }
      lastCleanup = now;
    }

    if (entry.count > maxHits) {
      console.warn(
        `[RateLimit] ${label || 'endpoint'} threshold exceeded`,
        {
          ip,
          limit: maxHits,
          windowMs: windowDuration,
          retryAfter: Math.ceil((entry.reset - now) / 1000),
        }
      );
      return res.status(429).json({ error: 'Too many requests', retryAfter: Math.ceil((entry.reset - now) / 1000) });
    }

    next();
  };
}

const rateLimiters = {
  xummConnect: createRateLimiter({
    windowMs: 60 * 60 * 1000,
    max: 10,
    envWindowVar: 'RATE_LIMIT_XUMM_CONNECT_WINDOW_MS',
    envMaxVar: 'RATE_LIMIT_XUMM_CONNECT_MAX',
    label: 'xumm_connect',
  }),
  xummSign: createRateLimiter({
    windowMs: 60 * 60 * 1000,
    max: 20,
    envWindowVar: 'RATE_LIMIT_XUMM_SIGN_WINDOW_MS',
    envMaxVar: 'RATE_LIMIT_XUMM_SIGN_MAX',
    label: 'xumm_sign',
  }),
  balance: createRateLimiter({
    windowMs: 60 * 1000,
    max: 30,
    envWindowVar: 'RATE_LIMIT_BALANCE_WINDOW_MS',
    envMaxVar: 'RATE_LIMIT_BALANCE_MAX',
    label: 'xumm_balance',
  }),
  walletLines: createRateLimiter({
    windowMs: 60 * 1000,
    max: 60,
    envWindowVar: 'RATE_LIMIT_WALLET_LINES_WINDOW_MS',
    envMaxVar: 'RATE_LIMIT_WALLET_LINES_MAX',
    label: 'wallet_lines',
  }),
  walletCurrencyLines: createRateLimiter({
    windowMs: 60 * 1000,
    max: 60,
    envWindowVar: 'RATE_LIMIT_WALLET_CURRENCY_LINES_WINDOW_MS',
    envMaxVar: 'RATE_LIMIT_WALLET_CURRENCY_LINES_MAX',
    label: 'wallet_currency_lines',
  }),
  dexPreview: createRateLimiter({
    windowMs: 60 * 1000,
    max: 40,
    envWindowVar: 'RATE_LIMIT_DEX_PREVIEW_WINDOW_MS',
    envMaxVar: 'RATE_LIMIT_DEX_PREVIEW_MAX',
    label: 'dex_preview',
  }),
  dexOrders: createRateLimiter({
    windowMs: 60 * 1000,
    max: 15,
    envWindowVar: 'RATE_LIMIT_DEX_ORDERS_WINDOW_MS',
    envMaxVar: 'RATE_LIMIT_DEX_ORDERS_MAX',
    label: 'dex_orders',
  }),
};

function sleep(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

async function fetchWithTimeoutAndRetry(url, baseOptions, config = {}) {
  const {
    timeoutMs = MARKET_DATA_TIMEOUT_MS,
    retries = MARKET_DATA_RETRIES,
    backoffBaseMs = MARKET_DATA_BACKOFF_MS,
    retryStatusCodes = [502, 503, 504],
  } = config;

  let lastError;
  for (let attempt = 0; attempt <= retries; attempt += 1) {
    const controller = new AbortController();
    const options = { ...baseOptions, signal: controller.signal };
    const timeoutId = setTimeout(() => controller.abort(), timeoutMs);

    try {
      const response = await fetch(url, options);
      clearTimeout(timeoutId);

      if (retryStatusCodes.includes(response.status) && attempt < retries) {
        lastError = new Error(`Upstream responded with status ${response.status}`);
      } else {
        return response;
      }
    } catch (error) {
      clearTimeout(timeoutId);
      lastError = error;
    }

    if (attempt < retries) {
      const delay = backoffBaseMs * Math.pow(2, attempt);
      await sleep(delay);
    }
  }

  throw lastError;
}

function createCircuitBreaker({ failureThreshold, cooldownMs, halfOpenMaxInFlight }) {
  let state = 'CLOSED';
  let failureCount = 0;
  let nextAttempt = 0;
  let halfOpenInFlight = 0;

  function retryAfterSeconds() {
    if (state !== 'OPEN') return 0;
    return Math.max(1, Math.ceil((nextAttempt - Date.now()) / 1000));
  }

  function beforeRequest() {
    const now = Date.now();

    if (state === 'OPEN') {
      if (now >= nextAttempt) {
        state = 'HALF_OPEN';
        failureCount = 0;
        halfOpenInFlight = 0;
      } else {
        const error = new Error('Market data service temporarily unavailable (circuit open)');
        error.code = 'CIRCUIT_OPEN';
        error.status = 503;
        error.retryAfter = retryAfterSeconds();
        throw error;
      }
    }

    if (state === 'HALF_OPEN' && halfOpenInFlight >= halfOpenMaxInFlight) {
      const error = new Error('Market data service recovering (circuit half-open)');
      error.code = 'CIRCUIT_HALF_OPEN';
      error.status = 503;
      error.retryAfter = retryAfterSeconds();
      throw error;
    }

    halfOpenInFlight += 1;
    return () => {
      halfOpenInFlight = Math.max(0, halfOpenInFlight - 1);
    };
  }

  function onSuccess() {
    state = 'CLOSED';
    failureCount = 0;
    nextAttempt = 0;
  }

  function onFailure() {
    failureCount += 1;

    if (state === 'HALF_OPEN' || failureCount >= failureThreshold) {
      state = 'OPEN';
      nextAttempt = Date.now() + cooldownMs;
    }
  }

  return {
    beforeRequest,
    onSuccess,
    onFailure,
    retryAfterSeconds,
    getState: () => state,
  };
}

const marketDataCircuitBreaker = createCircuitBreaker({
  failureThreshold: MARKET_DATA_CIRCUIT_FAILURES,
  cooldownMs: MARKET_DATA_CIRCUIT_COOLDOWN_MS,
  halfOpenMaxInFlight: MARKET_DATA_CIRCUIT_HALF_OPEN_CONCURRENCY,
});

const PROXIED_HEADER_BLACKLIST = new Set([
  'transfer-encoding',
  'access-control-allow-origin',
  'access-control-allow-methods',
  'access-control-allow-headers',
  'access-control-allow-credentials',
  'access-control-expose-headers',
  'access-control-max-age',
  'vary',
]);

const app = express();

function parseTrustProxy(value) {
  if (!value) return 'loopback';
  const normalized = String(value).trim().toLowerCase();
  if (normalized === 'true') return true;
  if (normalized === 'false') return false;
  if (/^\d+$/.test(normalized)) return Number.parseInt(normalized, 10);
  if (normalized.includes(',')) {
    return normalized
      .split(',')
      .map(entry => entry.trim())
      .filter(Boolean);
  }
  return value;
}

const TRUST_PROXY = parseTrustProxy(process.env.TRUST_PROXY);
app.set('trust proxy', TRUST_PROXY);

const corsOptions = {
  origin: (origin, callback) => {
    // Autoriser les appels serveur-à-serveur (pas d'en-tête Origin)
    if (!origin) return callback(null, true);
    if (isOriginAllowed(origin)) return callback(null, true);
    return callback(new Error('Not allowed by CORS'));
  },
  methods: ['GET', 'POST', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization'],
};
app.use(cors(corsOptions));

app.use(express.json({ limit: '1mb' }));
app.use(express.urlencoded({ extended: false }));

app.use((req, res, next) => {
  if (req.method === 'OPTIONS') {
    return res.sendStatus(204);
  }
  next();
});

app.use('/api/v1', async (req, res, next) => {
  try {
    const targetUrl = `${MARKET_DATA_BASE_URL}${req.originalUrl}`;

    const headers = {
      'Content-Type': 'application/json',
    };

    const options = {
      method: req.method,
      headers,
    };

    if (!['GET', 'HEAD'].includes(req.method)) {
      options.body = JSON.stringify(req.body ?? {});
    }

    let releaseCircuit;
    try {
      releaseCircuit = marketDataCircuitBreaker.beforeRequest();
    } catch (error) {
      const retryAfter = error.retryAfter || marketDataCircuitBreaker.retryAfterSeconds();
      return res
        .status(error.status || 503)
        .json({ error: 'Market data unavailable', message: error.message, retryAfter });
    }

    let circuitMarked = false;
    const markSuccess = () => {
      if (!circuitMarked) {
        marketDataCircuitBreaker.onSuccess();
        circuitMarked = true;
      }
    };
    const markFailure = () => {
      if (!circuitMarked) {
        marketDataCircuitBreaker.onFailure();
        circuitMarked = true;
      }
    };

    try {
      const response = await fetchWithTimeoutAndRetry(targetUrl, options);
      const text = await response.text();

      response.headers.forEach((value, key) => {
        const lowerKey = key.toLowerCase();
        if (!PROXIED_HEADER_BLACKLIST.has(lowerKey)) {
          res.setHeader(key, value);
        }
      });

      if (response.status >= 500) {
        markFailure();
      } else {
        markSuccess();
      }

      res.status(response.status).send(text);
    } catch (error) {
      markFailure();

      const retryAfter = marketDataCircuitBreaker.retryAfterSeconds() || undefined;
      if (error.name === 'AbortError') {
        return res.status(504).json({
          error: 'Market data timeout',
          message: 'Upstream market-data request timed out',
          retryAfter,
        });
      }

      console.error('❌ Proxy /api/v1 erreur', error);
      return res.status(502).json({
        error: 'Market data request failed',
        message: error.message,
        retryAfter,
      });
    } finally {
      if (releaseCircuit) {
        releaseCircuit();
      }
    }
  } catch (error) {
    console.error('❌ Proxy /api/v1 erreur', error);
    next(error);
  }
});

app.get('/health', async (_req, res) => {
  res.json({
    status: 'ok',
    timestamp: new Date().toISOString(),
    services: {
      xrpl: 'connected',
      pairs: settings.pairs.length,
    },
  });
});

app.get('/pairs', async (_req, res) => {
  res.json({
    pairs: settings.pairs.map(p => ({
      base: p.base,
      counter: p.counter,
      issuer: p.issuer,
      counterIssuer: p.counterIssuer,
    })),
  });
});

// ===================================================================
// ❌ ENDPOINTS /stable-swap/* SUPPRIMÉS (Code mort - 0 utilisation frontend)
// Aucun composant Swap dans le frontend
// ===================================================================

app.post('/xumm/connect', rateLimiters.xummConnect, async (req, res) => {
  const xumm = getXummClient();
  if (!xumm) {
    return res.status(500).json({ error: 'XUMM not configured' });
  }

  try {
    const { returnUrl, ticket, action } = req.body || {};
    const resolvedReturnUrl = resolveReturnUrl(returnUrl);
    const normalizedAction = typeof action === 'string' ? action.trim() : '';
    const metaBlob = {
      purpose: 'Connect wallet to XCANNES DEX',
      ...(normalizedAction ? { action: normalizedAction } : {}),
    };
    const payload = await xumm.payload.create({
      txjson: { TransactionType: 'SignIn' },
      options: {
        submit: false,
        return_url: {
          app: resolvedReturnUrl,
          web: resolvedReturnUrl,
        },
      },
      custom_meta: {
        identifier: `xcannes_connect_${Date.now()}`,
        blob: metaBlob,
      },
    });

    if (ticket) {
      rememberXummTicket(ticket, payload.uuid);
    }

    res.json({
      uuid: payload.uuid,
      qrUrl: payload.refs.qr_png,
      qrSvg: payload.refs.qr_svg,
      deepLink: payload.next.always,
      websocket: payload.refs.websocket_status,
      expiresIn: 300,
    });
  } catch (error) {
    console.error('❌ xumm/connect failed', error);
    res.status(500).json({ error: 'Failed to create XUMM connection', message: error.message });
  }
});

app.get('/xumm/check', async (req, res) => {
  const xumm = getXummClient();
  if (!xumm) {
    return res.status(500).json({ error: 'XUMM not configured' });
  }

  const { uuid } = req.query;
  if (!uuid) {
    return res.status(400).json({ error: 'Missing uuid parameter' });
  }

  try {
    const payload = await xumm.payload.get(uuid);
    const wallet = payload.meta.signed && payload.response ? payload.response.account : null;

    res.json({
      signed: payload.meta.signed,
      resolved: payload.meta.resolved,
      expired: payload.meta.expired,
      wallet,
      returnUrl: payload.response?.return_url,
    });
  } catch (error) {
    console.error('❌ xumm/check failed', error);
    res.status(500).json({ error: 'Failed to check XUMM status', message: error.message });
  }
});

app.get('/xumm/resolve', async (req, res) => {
  const { ticket } = req.query || {};
  if (!ticket) {
    return res.status(400).json({ error: 'Missing ticket parameter' });
  }

  const uuid = resolveXummTicket(ticket);
  if (!uuid) {
    return res.status(404).json({ error: 'Ticket not found' });
  }

  res.json({ uuid });
});

app.post('/xumm/sign', rateLimiters.xummSign, async (req, res) => {
  const xumm = getXummClient();
  if (!xumm) {
    return res.status(500).json({ error: 'XUMM not configured' });
  }

    const { txjson, userToken, returnUrl, action } = req.body || {};
    if (!txjson) {
      return res.status(400).json({ error: 'Missing txjson parameter' });
    }

    try {
      const isSignIn = txjson?.TransactionType === 'SignIn';
      const normalizedAction = typeof action === 'string' ? action.trim() : '';
      const resolvedReturnUrl = resolveReturnUrl(returnUrl);
      const metaBlob = {
        purpose: 'Sign transaction on XCANNES DEX',
        ...(normalizedAction ? { action: normalizedAction } : {}),
      };
    const payload = await xumm.payload.create({
      txjson,
      options: {
        submit: !isSignIn,
        return_url: {
          app: resolvedReturnUrl,
          web: resolvedReturnUrl,
        },
      },
      custom_meta: {
        identifier: `xcannes_tx_${Date.now()}`,
        blob: metaBlob,
      },
      ...(userToken && { user_token: userToken }),
    });

    res.json({
      uuid: payload.uuid,
      qrUrl: payload.refs.qr_png,
      qrSvg: payload.refs.qr_svg,
      deepLink: payload.next.always,
      websocket: payload.refs.websocket_status,
      expiresIn: 300,
    });
  } catch (error) {
    console.error('❌ xumm/sign failed', error);
    res.status(500).json({ error: 'Failed to create signature request', message: error.message });
  }
});

app.get('/xumm/balance', rateLimiters.balance, async (req, res) => {
  const { address } = req.query;
  if (!address) {
    return res.status(400).json({ error: 'Missing address parameter' });
  }
  if (!address.startsWith('r') || address.length < 25) {
    return res.status(400).json({ error: 'Invalid XRPL address format' });
  }

  try {
    const accountInfo = await xrplRequestOnServer(XRPL_NETWORK, {
      command: 'account_info',
      account: address,
      ledger_index: 'validated',
    });
    const xrpBalance = parseFloat(accountInfo.result.account_data.Balance) / 1_000_000;

    const accountLines = await xrplRequestOnServer(XRPL_NETWORK, {
      command: 'account_lines',
      account: address,
      ledger_index: 'validated',
    });
    const tokens = accountLines.result.lines.map(line => ({
      currency: line.currency,
      value: parseFloat(line.balance),
      issuer: line.account,
      limit: parseFloat(line.limit),
    }));

    try {
      const walletDb = await mongoClient.connectWallet();
      await touchWalletAddressIfAuthenticated(req, walletDb, address);
    } catch (error) {
      console.warn('⚠️ wallet_addresses touch failed', error?.message || error);
    }

    res.json({
      address,
      xrp: xrpBalance,
      tokens,
      timestamp: new Date().toISOString(),
    });
  } catch (error) {
    if (error.data?.error === 'actNotFound') {
      return res.status(404).json({ error: 'Account not found', message: 'This XRPL address is not activated' });
    }
    console.error('❌ xumm/balance failed', error);
    res.status(500).json({ error: 'Failed to fetch balance', message: error.message });
  }
});

// -------------------------------------------------------------------
// Wallet currency lines (allocation RLUSD par devise - UX truth)
// -------------------------------------------------------------------

const {
  currencyCodeToHex40,
  normalizeCurrencyCode,
  extractRlusdBalanceFromAccountLines,
  computeCurrencyLineSummary,
} = require('./walletCurrencyLines');

const WALLET_CURRENCY_LINES_COLLECTION = 'wallet_currency_lines';
const WALLET_MOVEMENTS_COLLECTION = 'wallet_movements';
const WALLET_XRPL_PAYMENTS_COLLECTION = 'wallet_xrpl_payments';
const WALLET_ADDRESSES_COLLECTION = 'wallet_addresses';
const WALLET_PENDING_ALLOCATIONS_COLLECTION = 'wallet_pending_allocations';
const WALLET_FEE_TOTALS_COLLECTION = 'wallet_fee_totals';

const { buildCurrencyStatement } = require('./walletStatement');

function createMovementId() {
  if (typeof crypto.randomUUID === 'function') return crypto.randomUUID();
  return crypto.randomBytes(16).toString('hex');
}

async function recordWalletMovement(walletDb, movement, { session } = {}) {
  if (!walletDb) return;
  try {
    const collection = walletDb.collection(WALLET_MOVEMENTS_COLLECTION);
    await collection.insertOne(movement, session ? { session } : undefined);
  } catch (error) {
    console.warn('⚠️ wallet_movements insert failed', error?.message || error);
  }
}

async function fetchTotalConversionFees(walletDb, address) {
  if (!walletDb || !address) return 0;
  try {
    const record = await walletDb.collection(WALLET_FEE_TOTALS_COLLECTION).findOne(
      { address },
      { projection: { totalConversionFeesRlusd: 1 } }
    );
    const total = Number(record?.totalConversionFeesRlusd ?? 0);
    return Number.isFinite(total) && total > 0 ? total : 0;
  } catch (error) {
    console.warn('⚠️ wallet_fee_totals lookup failed', error?.message || error);
    return 0;
  }
}

async function touchWalletAddress(walletDb, address) {
  if (!walletDb || !address) return;
  try {
    const now = new Date();
    await walletDb.collection(WALLET_ADDRESSES_COLLECTION).updateOne(
      { address },
      { $set: { address, lastSeenAt: now }, $setOnInsert: { createdAt: now } },
      { upsert: true }
    );
  } catch (error) {
    console.warn('⚠️ wallet_addresses up hookup failed', error?.message || error);
  }
}

async function isWalletSessionTokenValid(walletDb, address, sessionToken) {
  if (!walletDb || !address || !sessionToken) return false;
  const record = await walletDb.collection(WALLET_ADDRESSES_COLLECTION).findOne(
    { address },
    { projection: { sessionTokenHash: 1, sessionTokenCreatedAt: 1 } }
  );
  if (!record?.sessionTokenHash) return false;
  if (WALLET_SESSION_TTL_MS > 0 && record.sessionTokenCreatedAt) {
    const createdAt = new Date(record.sessionTokenCreatedAt).getTime();
    if (Number.isFinite(createdAt) && Date.now() - createdAt > WALLET_SESSION_TTL_MS) {
      return false;
    }
  }
  return matchSessionToken(sessionToken, record.sessionTokenHash);
}

function extractWalletAddressFromRequest(req) {
  const candidate =
    normalizeSessionTokenValue(req?.body?.address) ||
    normalizeSessionTokenValue(req?.query?.address) ||
    normalizeSessionTokenValue(req?.params?.address) ||
    normalizeSessionTokenValue(req?.body?.walletAddress) ||
    normalizeSessionTokenValue(req?.query?.walletAddress);
  const trimmed = String(candidate || '').trim();
  return trimmed ? trimmed : null;
}

async function requireWalletSession(req, res, next) {
  const address = extractWalletAddressFromRequest(req);
  if (!address) {
    return res.status(400).json({ error: 'Missing address parameter' });
  }
  if (!isValidXrplAddress(address)) {
    return res.status(400).json({ error: 'Invalid XRPL address format' });
  }

  const sessionToken = extractSessionTokenFromRequest(req);
  if (!sessionToken) {
    return res.status(401).json({ error: 'Missing session token' });
  }

  try {
    const walletDb = await mongoClient.connectWallet();
    if (!walletDb) {
      return res.status(503).json({ error: 'Database unavailable' });
    }

    const isValid = await isWalletSessionTokenValid(walletDb, address, sessionToken);
    if (!isValid) {
      return res.status(401).json({ error: 'Invalid session token' });
    }

    req.walletSession = { address, sessionToken };
    return next();
  } catch (error) {
    console.warn('⚠️ wallet session validation failed', error?.message || error);
    return res.status(500).json({ error: 'Failed to validate session token' });
  }
}

async function touchWalletAddressIfAuthenticated(req, walletDb, address) {
  if (req?.walletSession?.address === address) {
    await touchWalletAddress(walletDb, address);
    return true;
  }
  const sessionToken = extractSessionTokenFromRequest(req);
  if (!sessionToken) return false;
  try {
    const isValid = await isWalletSessionTokenValid(walletDb, address, sessionToken);
    if (!isValid) return false;
    await touchWalletAddress(walletDb, address);
    return true;
  } catch (error) {
    console.warn('⚠️ wallet_addresses touch skipped (session check failed)', error?.message || error);
    return false;
  }
}

async function setWalletActiveState(walletDb, address, isActive, options = {}) {
  if (!walletDb || !address) return;
  const now = new Date();
  const patch = {
    address,
    isActive: Boolean(isActive),
    lastSeenAt: now,
    ...(isActive ? { lastConnectedAt: now } : { lastDisconnectedAt: now }),
  };
  const update = { $set: patch, $setOnInsert: { createdAt: now } };
  if (options.sessionTokenHash) {
    update.$set.sessionTokenHash = options.sessionTokenHash;
    update.$set.sessionTokenCreatedAt = options.sessionTokenCreatedAt || now;
  }
  if (options.clearSessionToken) {
    update.$unset = { sessionTokenHash: '', sessionTokenCreatedAt: '' };
  }
  await walletDb.collection(WALLET_ADDRESSES_COLLECTION).updateOne({ address }, update, { upsert: true });
}

function resolveFloatEnv(name, fallback) {
  const raw = process.env[name];
  if (raw == null || raw === '') return fallback;
  const parsed = Number.parseFloat(raw);
  return Number.isFinite(parsed) ? parsed : fallback;
}

function extractXummTxjson(payload) {
  return payload?.payload?.txjson || payload?.txjson || payload?.request?.txjson || null;
}

function parseIssuedAmount(amount) {
  if (!amount || typeof amount !== 'object') return null;
  const currencyCode = normalizeXrplCurrency(amount.currency);
  const issuer = String(amount.issuer || '').trim();
  const value = Number.parseFloat(amount.value);
  if (!currencyCode || !issuer || !Number.isFinite(value)) return null;
  return { currencyCode, issuer, value };
}

function validateActivationFeePayment(payload, { address, destination, minAmount, issuer, currencyCode }) {
  const txjson = extractXummTxjson(payload);
  if (!txjson || String(txjson.TransactionType || '') !== 'Payment') {
    return { ok: false, error: 'Activation fee payment required' };
  }

  if (address && txjson.Account && String(txjson.Account).trim() !== address) {
    return { ok: false, error: 'Activation payment account mismatch' };
  }

  if (!destination) {
    return { ok: false, error: 'Activation wallet not configured' };
  }

  if (String(txjson.Destination || '').trim() !== destination) {
    return { ok: false, error: 'Activation fee must be paid to XCANNES wallet' };
  }

  const amount = parseIssuedAmount(txjson.Amount);
  if (!amount) {
    return { ok: false, error: `Activation fee must be paid in ${currencyCode || 'RLUSD'}` };
  }

  if (currencyCode && amount.currencyCode !== currencyCode) {
    return { ok: false, error: `Activation fee must be paid in ${currencyCode}` };
  }

  if (issuer && amount.issuer !== issuer) {
    return { ok: false, error: 'Activation fee issuer mismatch' };
  }

  const min = Number(minAmount);
  if (Number.isFinite(min) && min > 0) {
    const epsilon = 1e-9;
    if (amount.value + epsilon < min) {
      return { ok: false, error: `Activation fee must be at least ${min} XCS` };
    }
  }

  return { ok: true };
}

const DEFAULT_ACTIVATION_FEE_RLUSD = 1;
const ACTIVATION_FEE_RLUSD = resolveFloatEnv(
  'WALLET_ACTIVATION_FEE_RLUSD',
  DEFAULT_ACTIVATION_FEE_RLUSD
);
const DEFAULT_WALLET_LINE_MIN_LOCKED_XCS = resolveFloatEnv('WALLET_ACTIVATION_FEE_XCS', 0.2);
const WALLET_LINE_MIN_LOCKED_XCS = resolveFloatEnv(
  'WALLET_LINE_MIN_LOCKED_XCS',
  DEFAULT_WALLET_LINE_MIN_LOCKED_XCS
);
const WALLET_LINE_DEFAULT_LOCKED_XCS = resolveFloatEnv(
  'WALLET_LINE_DEFAULT_LOCKED_XCS',
  WALLET_LINE_MIN_LOCKED_XCS
);
const DEFAULT_XCANNES_ACTIVATION_WALLET_ADDRESS = 'rGt44i8APV6KMLCCkuaJpY19RVkj2JhnHC';
const XCANNES_ACTIVATION_WALLET_ADDRESS = (
  process.env.XCANNES_ACTIVATION_WALLET_ADDRESS ||
  process.env.NEXT_PUBLIC_XCANNES_ACTIVATION_WALLET_ADDRESS ||
  process.env.XCANNES_SPREAD_WALLET_ADDRESS ||
  process.env.NEXT_PUBLIC_XCANNES_SPREAD_WALLET_ADDRESS ||
  DEFAULT_XCANNES_ACTIVATION_WALLET_ADDRESS
)
  .trim();

const SPREAD_CONFIG = {
  tierABps: resolveIntEnv('WALLET_SPREAD_BPS_TIER_A', 60),
  tierBBps: resolveIntEnv('WALLET_SPREAD_BPS_TIER_B', 100),
  tierCBps: resolveIntEnv('WALLET_SPREAD_BPS_TIER_C', 180),
  minRlusd: resolveFloatEnv('WALLET_SPREAD_MIN_RLUSD', 0.1),
  maxRlusd: resolveFloatEnv('WALLET_SPREAD_MAX_RLUSD', 10),
};

const SPREAD_TIER_A_SET = new Set(
  (process.env.WALLET_SPREAD_TIER_A_CURRENCIES ||
    'EUR,USD,GBP,CHF,CAD,AUD,NZD,JPY,SGD,HKD')
    .split(',')
    .map((c) => String(c || '').trim().toUpperCase())
    .filter(Boolean)
);

const SPREAD_TIER_B_SET = new Set(
  (process.env.WALLET_SPREAD_TIER_B_CURRENCIES || 'CNY,INR,AED,SAR,BRL,MXN,ZAR,TRY,PLN,CZK,HUF,RON,SEK,NOK,DKK')
    .split(',')
    .map((c) => String(c || '').trim().toUpperCase())
    .filter(Boolean)
);

function currencyTier(code) {
  const c = String(code || '').trim().toUpperCase();
  if (!c || c === 'RLUSD' || c === 'XRP' || c === 'XCS') return 'A';
  if (SPREAD_TIER_A_SET.has(c)) return 'A';
  if (SPREAD_TIER_B_SET.has(c)) return 'B';
  return 'C';
}

function tierToBps(tier) {
  if (tier === 'A') return SPREAD_CONFIG.tierABps;
  if (tier === 'B') return SPREAD_CONFIG.tierBBps;
  return SPREAD_CONFIG.tierCBps;
}

function clamp(value, min, max) {
  const v = Number(value);
  if (!Number.isFinite(v)) return NaN;
  if (Number.isFinite(min) && v < min) return min;
  if (Number.isFinite(max) && v > max) return max;
  return v;
}

const DEX_ORDER_DEFAULT_SLIPPAGE_BPS = resolveIntEnv('DEX_ORDER_SLIPPAGE_BPS', 100);
const DEX_ORDER_MAX_SLIPPAGE_BPS = resolveIntEnv('DEX_ORDER_MAX_SLIPPAGE_BPS', 500);
const DEX_ORDERS_COLLECTION = 'wallet_dex_orders';

const TF_IMMEDIATE_OR_CANCEL = 0x00020000;
const TF_SELL = 0x00080000;

function normalizePairInput(pair) {
  const raw = String(pair || '').trim().toUpperCase();
  if (!raw) return '';
  const normalized = raw.includes('/') ? raw : raw.replace('_', '/');
  const [base, quote] = normalized.split('/');
  if (!base || !quote) return '';
  return `${base}/${quote}`;
}

function normalizeDexSide(side) {
  const normalized = String(side || '').trim().toLowerCase();
  return normalized === 'buy' || normalized === 'sell' ? normalized : '';
}

function resolveSlippageBps(value) {
  const parsed = Number.parseInt(value, 10);
  if (Number.isFinite(parsed) && parsed >= 0) {
    return Math.min(parsed, DEX_ORDER_MAX_SLIPPAGE_BPS);
  }
  return DEX_ORDER_DEFAULT_SLIPPAGE_BPS;
}

function resolveDexPair(pairInput) {
  const normalized = normalizePairInput(pairInput);
  if (!normalized) return null;
  const [base, counter] = normalized.split('/');
  const match = (settings.pairs || []).find((p) => p.base === base && p.counter === counter);
  if (!match) return null;

  const baseIssuer = base === 'XRP' ? null : (match.issuer || match.baseIssuer || (base === 'XCS' ? XCS_ISSUER : null));
  const counterIssuer = counter === 'XRP' ? null : (match.counterIssuer || (counter === 'RLUSD' ? RLUSD_ISSUER : null));
  if (base !== 'XRP' && !baseIssuer) return null;
  if (counter !== 'XRP' && !counterIssuer) return null;

  return {
    base,
    counter,
    issuer: baseIssuer,
    counterIssuer,
    description: match.description || '',
  };
}

function formatIouValue(value) {
  const num = Number(value);
  if (!Number.isFinite(num) || num <= 0) return null;
  return num.toFixed(8).replace(/\.?0+$/, '');
}

async function fetchDexBestPrices(pair) {
  const takerGets = toCurrency(pair.base, pair.issuer);
  const takerPays = toCurrency(pair.counter, pair.counterIssuer);

  const [askBook, bidBook] = await Promise.all([
    xrplRequest({
      command: 'book_offers',
      taker_gets: takerGets,
      taker_pays: takerPays,
      limit: 1,
      ledger_index: 'validated',
    }),
    xrplRequest({
      command: 'book_offers',
      taker_gets: takerPays,
      taker_pays: takerGets,
      limit: 1,
      ledger_index: 'validated',
    }),
  ]);

  const bestAsk = askBook?.result?.offers?.[0];
  const bestBid = bidBook?.result?.offers?.[0];
  const askPrice = bestAsk ? calculatePrice(bestAsk) : 0;
  const bidBasePrice = bestBid ? calculatePrice(bestBid) : 0;
  const bidPrice = bidBasePrice > 0 ? 1 / bidBasePrice : 0;

  return {
    askPrice,
    bidPrice,
    timestamp: Date.now(),
  };
}

async function buildDexPreview({
  pair,
  side,
  baseAmount,
  quoteAmount,
  slippageBps,
  amountType = 'base',
}) {
  const useQuote = amountType === 'quote';
  const { askPrice, bidPrice, timestamp } = await fetchDexBestPrices(pair);
  const referencePrice = side === 'buy' ? (askPrice || bidPrice) : (bidPrice || askPrice);
  const avgPrice =
    Number.isFinite(referencePrice) && referencePrice > 0 ? referencePrice : null;
  const slippage = slippageBps / 10000;
  const worstPrice = avgPrice;
  const priceLimit =
    worstPrice != null
      ? side === 'buy'
        ? worstPrice * (1 + slippage)
        : worstPrice * (1 - slippage)
      : null;

  if (useQuote) {
    const safeBudget = Number.isFinite(Number(quoteAmount)) ? Number(quoteAmount) : 0;
    const baseAmountAtLimit =
      priceLimit != null && safeBudget > 0 ? safeBudget / priceLimit : 0;

    return {
      amountType: 'quote',
      inputAmount: safeBudget,
      baseAmount: baseAmountAtLimit,
      filledBase: baseAmountAtLimit,
      unfilledBase: 0,
      quoteAmount: safeBudget,
      quoteBudget: safeBudget,
      unfilledQuote: 0,
      avgPrice,
      worstPrice,
      priceLimit,
      quoteLimit: safeBudget,
      liquidityOk: baseAmountAtLimit > 0,
      priceTimestamp: timestamp,
    };
  }

  const safeBase = Number.isFinite(Number(baseAmount)) ? Number(baseAmount) : 0;
  const quoteLimit =
    priceLimit != null ? priceLimit * safeBase : null;

  return {
    amountType: 'base',
    inputAmount: safeBase,
    baseAmount: safeBase,
    filledBase: safeBase,
    unfilledBase: 0,
    quoteAmount: avgPrice != null ? safeBase * avgPrice : 0,
    avgPrice,
    worstPrice,
    priceLimit,
    quoteLimit,
    liquidityOk: safeBase > 0 && avgPrice != null,
    priceTimestamp: timestamp,
  };
}

function buildOfferCreateTx({ address, pair, side, baseAmount, quoteLimit }) {
  const baseValue = pair.base === 'XRP' ? baseAmount : formatIouValue(baseAmount);
  const quoteValue = pair.counter === 'XRP' ? quoteLimit : formatIouValue(quoteLimit);
  if (!baseValue || !quoteValue) return null;

  const takerGets = side === 'buy'
    ? toAmount(pair.counter, pair.counterIssuer, quoteValue)
    : toAmount(pair.base, pair.issuer, baseValue);
  const takerPays = side === 'buy'
    ? toAmount(pair.base, pair.issuer, baseValue)
    : toAmount(pair.counter, pair.counterIssuer, quoteValue);

  const flags = side === 'sell'
    ? TF_IMMEDIATE_OR_CANCEL | TF_SELL
    : TF_IMMEDIATE_OR_CANCEL;

  return {
    TransactionType: 'OfferCreate',
    Account: address,
    TakerGets: takerGets,
    TakerPays: takerPays,
    Flags: flags,
  };
}

function createDexOrderId() {
  if (typeof crypto.randomUUID === 'function') return crypto.randomUUID();
  return `dex_${crypto.randomBytes(16).toString('hex')}`;
}

async function fetchTxOutcome(txHash) {
  if (!txHash) return null;
  try {
    const response = await xrplRequest({ command: 'tx', transaction: txHash });
    const result = response?.result || null;
    if (!result) return null;
    const validated = Boolean(result.validated);
    const outcome = result?.meta?.TransactionResult || null;
    const sequence = Number.isFinite(Number(result.Sequence)) ? Number(result.Sequence) : null;
    return { validated, outcome, sequence };
  } catch (error) {
    if (error?.data?.error === 'txnNotFound') return null;
    console.warn('⚠️ tx lookup failed', error?.message || error);
    return null;
  }
}

async function fetchXcsRlusdPrice() {
  const targetUrl = `${MARKET_DATA_BASE_URL}/api/v1/ticker?pair=XCS_RLUSD`;
  const response = await fetchWithTimeoutAndRetry(targetUrl, { method: 'GET', headers: { 'Content-Type': 'application/json' } });
  const data = await response.json();
  if (!response.ok) {
    throw new Error(data?.error || `Ticker error (${response.status})`);
  }
  const lastPrice = Number(data?.data?.lastPrice ?? data?.data?.last ?? data?.lastPrice ?? data?.last ?? 0);
  if (!Number.isFinite(lastPrice) || lastPrice <= 0) {
    throw new Error('Invalid XCS_RLUSD price');
  }
  return lastPrice; // RLUSD per 1 XCS
}

async function fetchRlusdOnChainBalance(address) {
  const accountLines = await xrplRequestOnServer(XRPL_NETWORK, {
    command: 'account_lines',
    account: address,
    ledger_index: 'validated',
  });

  const lines = accountLines?.result?.lines || [];
  return extractRlusdBalanceFromAccountLines(lines, {
    issuer: RLUSD_ISSUER,
    currencyCode: 'RLUSD',
  });
}

async function fetchAccountLinesStatus(address) {
  try {
    const accountLines = await xrplRequestOnServer(XRPL_NETWORK, {
      command: 'account_lines',
      account: address,
      ledger_index: 'validated',
    });
    return { activated: true, lines: accountLines?.result?.lines || [] };
  } catch (error) {
    if (error?.data?.error === 'actNotFound') {
      return { activated: false, lines: [] };
    }
    throw error;
  }
}

function hasTrustline(lines, { issuer, currencyCode }) {
  const issuerNormalized = String(issuer || '').trim().toLowerCase();
  const currencyNormalized = normalizeCurrencyCode(currencyCode);
  if (!currencyNormalized) return false;
  const entries = Array.isArray(lines) ? lines : [];
  for (const line of entries) {
    const lineIssuer = String(line?.account || '').trim().toLowerCase();
    if (issuerNormalized && lineIssuer !== issuerNormalized) continue;
    const lineCurrency = normalizeXrplCurrency(line?.currency);
    if (!lineCurrency || lineCurrency !== currencyNormalized) continue;
    return true;
  }
  return false;
}

function isValidXrplAddress(address) {
  return typeof address === 'string' && address.startsWith('r') && address.length >= 25;
}

app.post('/wallet/session/connect', rateLimiters.walletCurrencyLines, async (req, res) => {
  const { address } = req.body || {};
  if (!address) {
    return res.status(400).json({ error: 'Missing address parameter' });
  }
  if (!isValidXrplAddress(address)) {
    return res.status(400).json({ error: 'Invalid XRPL address format' });
  }

  const signature = await requireXummSignature({
    req,
    res,
    address,
    expectedAction: 'wallet:session:connect',
  });
  if (!signature) return;

  try {
    const walletDb = await mongoClient.connectWallet();
    if (!walletDb) {
      return res.status(503).json({ error: 'Database unavailable' });
    }

    const sessionToken = createSessionToken();
    const sessionTokenHash = hashSessionToken(sessionToken);
    await setWalletActiveState(walletDb, address, true, {
      sessionTokenHash,
      sessionTokenCreatedAt: new Date(),
    });
    res.json({
      address,
      active: true,
      sessionToken,
      sessionTtlMs: WALLET_SESSION_TTL_MS,
    });
  } catch (error) {
    console.error('❌ wallet/session/connect failed', error);
    res.status(500).json({ error: 'Failed to update wallet session' });
  }
});

app.post('/wallet/session/disconnect', rateLimiters.walletCurrencyLines, async (req, res) => {
  const { address, sessionToken } = req.body || {};
  if (!address) {
    return res.status(400).json({ error: 'Missing address parameter' });
  }
  if (!isValidXrplAddress(address)) {
    return res.status(400).json({ error: 'Invalid XRPL address format' });
  }
  if (!sessionToken) {
    return res.status(400).json({ error: 'Missing sessionToken' });
  }

  try {
    const walletDb = await mongoClient.connectWallet();
    if (!walletDb) {
      return res.status(503).json({ error: 'Database unavailable' });
    }

    const record = await walletDb.collection(WALLET_ADDRESSES_COLLECTION).findOne(
      { address },
      { projection: { sessionTokenHash: 1, sessionTokenCreatedAt: 1 } }
    );
    if (!record?.sessionTokenHash) {
      return res.status(401).json({ error: 'Invalid session token' });
    }
    if (WALLET_SESSION_TTL_MS > 0 && record.sessionTokenCreatedAt) {
      const createdAt = new Date(record.sessionTokenCreatedAt).getTime();
      if (Number.isFinite(createdAt) && Date.now() - createdAt > WALLET_SESSION_TTL_MS) {
        return res.status(401).json({ error: 'Session token expired' });
      }
    }
    if (!matchSessionToken(sessionToken, record.sessionTokenHash)) {
      return res.status(403).json({ error: 'Session token mismatch' });
    }

    await setWalletActiveState(walletDb, address, false, { clearSessionToken: true });
    res.json({ address, active: false });
  } catch (error) {
    console.error('❌ wallet/session/disconnect failed', error);
    res.status(500).json({ error: 'Failed to update wallet session' });
  }
});

app.get('/wallet/label', rateLimiters.walletCurrencyLines, requireWalletSession, async (req, res) => {
  const { address } = req.query;
  if (!address) {
    return res.status(400).json({ error: 'Missing address parameter' });
  }
  if (!isValidXrplAddress(address)) {
    return res.status(400).json({ error: 'Invalid XRPL address format' });
  }

  try {
    const walletDb = await mongoClient.connectWallet();
    if (!walletDb) {
      return res.status(503).json({ error: 'Database unavailable' });
    }

    const record = await walletDb.collection(WALLET_ADDRESSES_COLLECTION).findOne(
      { address },
      {
        projection: {
          label: 1,
          labelTxHash: 1,
          labelLedgerIndex: 1,
          labelUpdatedAt: 1,
        },
      }
    );

    res.json({
      address,
      label: record?.label || '',
      labelTxHash: record?.labelTxHash || null,
      labelLedgerIndex: Number.isFinite(Number(record?.labelLedgerIndex))
        ? Number(record.labelLedgerIndex)
        : null,
      labelUpdatedAt: record?.labelUpdatedAt || null,
    });
  } catch (error) {
    console.error('❌ wallet/label GET failed', error);
    res.status(500).json({ error: 'Failed to fetch wallet label' });
  }
});

app.get('/wallet/currency-lines', rateLimiters.walletCurrencyLines, requireWalletSession, async (req, res) => {
  const { address } = req.query;
  if (!address) {
    return res.status(400).json({ error: 'Missing address parameter' });
  }
  if (!isValidXrplAddress(address)) {
    return res.status(400).json({ error: 'Invalid XRPL address format' });
  }

  try {
    const walletDb = await mongoClient.connectWallet();
    if (!walletDb) {
      return res.status(503).json({ error: 'Database unavailable' });
    }
    await touchWalletAddressIfAuthenticated(req, walletDb, address);

    const includeInactive =
      String(req.query.includeInactive || '').trim().toLowerCase() === 'true';
    const filter = includeInactive ? { address } : { address, active: { $ne: false } };

    const collection = walletDb.collection(WALLET_CURRENCY_LINES_COLLECTION);
    const lines = await collection
      .find(filter)
      .sort({ currencyCode: 1 })
      .toArray();

    let rlusdOnChain = null;
    try {
      rlusdOnChain = await fetchRlusdOnChainBalance(address);
    } catch (error) {
      console.warn(
        '⚠️ wallet/currency-lines: failed to fetch on-chain RLUSD balance',
        error?.message || error
      );
    }

    const feeTotal = await fetchTotalConversionFees(walletDb, address);
    const summary = computeCurrencyLineSummary({
      rlusdOnChain,
      currencyLines: lines,
      feeRlusd: feeTotal,
    });
    res.json({
      address,
      ...summary,
      lines,
    });
  } catch (error) {
    console.error('❌ wallet/currency-lines GET failed', error);
    res.status(500).json({ error: 'Failed to fetch wallet currency lines' });
  }
});

app.post('/wallet/currency-lines', rateLimiters.walletCurrencyLines, requireWalletSession, async (req, res) => {
  const { address, currencyCode, allocatedRlusd, fxRate, fxSource } = req.body || {};

  if (!address || !currencyCode) {
    return res.status(400).json({ error: 'Missing address or currencyCode' });
  }
  if (!isValidXrplAddress(address)) {
    return res.status(400).json({ error: 'Invalid XRPL address format' });
  }

  const normalizedCurrency = normalizeCurrencyCode(currencyCode);
  if (!normalizedCurrency || normalizedCurrency.length < 2 || normalizedCurrency.length > 12) {
    return res.status(400).json({ error: 'Invalid currencyCode format' });
  }

  const allocated = Number.parseFloat(allocatedRlusd);
  if (!Number.isFinite(allocated) || allocated < 0) {
    return res.status(400).json({ error: 'Invalid allocatedRlusd value' });
  }

  const resolvedFxRate =
    fxRate == null || fxRate === ''
      ? null
      : Number.isFinite(Number.parseFloat(fxRate))
      ? Number.parseFloat(fxRate)
      : NaN;

  if (resolvedFxRate !== null && (!Number.isFinite(resolvedFxRate) || resolvedFxRate <= 0)) {
    return res.status(400).json({ error: 'Invalid fxRate value' });
  }

  const resolvedFxSource =
    fxSource == null || fxSource === '' ? null : normalizeCurrencyCode(fxSource);
  if (resolvedFxSource !== null && resolvedFxSource !== 'PYTH' && resolvedFxSource !== 'FAWAZ') {
    return res.status(400).json({ error: 'Invalid fxSource value (expected PYTH or FAWAZ)' });
  }

  const signature = await requireXummSignature({
    req,
    res,
    address,
    expectedAction: 'wallet:currency-lines:upsert',
  });
  if (!signature) return;

  try {
    const walletDb = await mongoClient.connectWallet();
    if (!walletDb) {
      return res.status(503).json({ error: 'Database unavailable' });
    }
    await touchWalletAddressIfAuthenticated(req, walletDb, address);

    const collection = walletDb.collection(WALLET_CURRENCY_LINES_COLLECTION);

    const existing = await collection.findOne({ address, currencyCode: normalizedCurrency });
    if (existing?.active === false) {
      return res.status(409).json({ error: 'Currency line not active' });
    }

    let accountLines = [];
    try {
      const status = await fetchAccountLinesStatus(address);
      if (!status.activated) {
        return res.status(404).json({ error: 'Wallet not activated' });
      }
      accountLines = status.lines;
    } catch (error) {
      console.error('❌ wallet/currency-lines: failed to fetch account lines', error);
      return res.status(503).json({ error: 'XRPL unavailable, cannot verify wallet prerequisites' });
    }

    if (!hasTrustline(accountLines, { issuer: RLUSD_ISSUER, currencyCode: 'RLUSD' })) {
      return res.status(409).json({ error: 'RLUSD not activated' });
    }
    if (!existing) {
      const validation = validateActivationFeePayment(signature.payload, {
        address,
        destination: XCANNES_ACTIVATION_WALLET_ADDRESS,
        minAmount: ACTIVATION_FEE_RLUSD,
        issuer: RLUSD_ISSUER,
        currencyCode: 'RLUSD',
      });
      if (!validation.ok) {
        return res.status(402).json({ error: validation.error });
      }
    }
    const existingAllocated = Number.parseFloat(existing?.allocatedRlusd ?? 0);
    const safeExistingAllocated = Number.isFinite(existingAllocated) ? existingAllocated : 0;

    const rlusdOnChain = extractRlusdBalanceFromAccountLines(accountLines, {
      issuer: RLUSD_ISSUER,
      currencyCode: 'RLUSD',
    });
    const feeTotal = await fetchTotalConversionFees(walletDb, address);

    const allLines = await collection.find({ address }).project({ allocatedRlusd: 1 }).toArray();
    const currentTotal = allLines.reduce((sum, line) => {
      const value = Number.parseFloat(line?.allocatedRlusd ?? 0);
      return sum + (Number.isFinite(value) ? value : 0);
    }, 0);

    const nextTotal = currentTotal - safeExistingAllocated + allocated;
    const epsilon = 1e-9;
    if (Number.isFinite(rlusdOnChain) && nextTotal > rlusdOnChain + epsilon) {
      return res.status(409).json({
        error: 'Allocation exceeds RLUSD on-chain balance',
        rlusdOnChain,
        totalAllocatedRlusd: currentTotal,
        attemptedTotalAllocatedRlusd: nextTotal,
        excessAllocatedRlusd: nextTotal - rlusdOnChain,
      });
    }

    const now = new Date();
    await collection.updateOne(
      { address, currencyCode: normalizedCurrency },
      {
        $set: {
          address,
          currencyCode: normalizedCurrency,
          allocatedRlusd: allocated,
          fxRate: resolvedFxRate,
          fxSource: resolvedFxSource,
          currencyHex40: currencyCodeToHex40(normalizedCurrency),
          active: true,
          updatedAt: now,
        },
        $setOnInsert: {
          createdAt: now,
        },
      },
      { upsert: true }
    );

    const delta = allocated - safeExistingAllocated;
    const epsilon2 = 1e-9;
    if (Math.abs(delta) > epsilon2) {
      const kind = delta > 0 ? 'ALLOCATE_SET' : 'DEALLOCATE_SET';
      const fromCurrencyCode = delta > 0 ? 'RLUSD' : normalizedCurrency;
      const toCurrencyCode = delta > 0 ? normalizedCurrency : 'RLUSD';
      await recordWalletMovement(walletDb, {
        movementId: createMovementId(),
        address,
        kind,
        fromCurrencyCode,
        toCurrencyCode,
        currencyCodes: Array.from(new Set([fromCurrencyCode, toCurrencyCode])),
        amountRlusd: Math.abs(delta),
        fxRate: resolvedFxRate,
        fxSource: resolvedFxSource,
        createdAt: now,
      });
    }

    const updatedLines = await collection
      .find({ address })
      .sort({ currencyCode: 1 })
      .toArray();

      const summary = computeCurrencyLineSummary({
        rlusdOnChain,
        currencyLines: updatedLines,
        feeRlusd: feeTotal,
      });
    res.json({
      success: true,
      address,
      currencyCode: normalizedCurrency,
      ...summary,
      lines: updatedLines,
    });
  } catch (error) {
    console.error('❌ wallet/currency-lines POST failed', error);
    res.status(500).json({ error: 'Failed to upsert wallet currency line' });
  }
});

app.post('/wallet/convert', rateLimiters.walletCurrencyLines, requireWalletSession, async (req, res) => {
  const {
    address,
    fromCurrencyCode,
    toCurrencyCode,
    amountRlusd,
    fromFxRate,
    fromFxSource,
    toFxRate,
    toFxSource,
  } = req.body || {};

  if (!address || !fromCurrencyCode || !toCurrencyCode) {
    return res.status(400).json({ error: 'Missing address, fromCurrencyCode or toCurrencyCode' });
  }
  if (!isValidXrplAddress(address)) {
    return res.status(400).json({ error: 'Invalid XRPL address format' });
  }

  const fromCurrency = normalizeCurrencyCode(fromCurrencyCode);
  const toCurrency = normalizeCurrencyCode(toCurrencyCode);
  if (!fromCurrency || !toCurrency || fromCurrency.length < 2 || toCurrency.length < 2) {
    return res.status(400).json({ error: 'Invalid currency codes' });
  }
  if (fromCurrency === toCurrency) {
    return res.status(400).json({ error: 'fromCurrencyCode and toCurrencyCode must be different' });
  }

  const amount = Number.parseFloat(amountRlusd);
  if (!Number.isFinite(amount) || amount <= 0) {
    return res.status(400).json({ error: 'Invalid amountRlusd value' });
  }

  const parseOptionalPositiveNumber = (value) => {
    if (value == null || value === '') return null;
    const parsed = Number.parseFloat(value);
    if (!Number.isFinite(parsed) || parsed <= 0) return NaN;
    return parsed;
  };

  const resolveFxRateFrom = parseOptionalPositiveNumber(fromFxRate);
  if (resolveFxRateFrom !== null && !Number.isFinite(resolveFxRateFrom)) {
    return res.status(400).json({ error: 'Invalid fromFxRate value' });
  }

  const resolveFxRateTo = parseOptionalPositiveNumber(toFxRate);
  if (resolveFxRateTo !== null && !Number.isFinite(resolveFxRateTo)) {
    return res.status(400).json({ error: 'Invalid toFxRate value' });
  }

  const normalizeOptionalFxSource = (value) => {
    if (value == null || value === '') return null;
    const normalized = normalizeCurrencyCode(value);
    if (normalized !== 'PYTH' && normalized !== 'FAWAZ') return NaN;
    return normalized;
  };

  const resolvedFromFxSource = normalizeOptionalFxSource(fromFxSource);
  if (resolvedFromFxSource !== null && resolvedFromFxSource !== 'PYTH' && resolvedFromFxSource !== 'FAWAZ') {
    return res.status(400).json({ error: 'Invalid fromFxSource value (expected PYTH or FAWAZ)' });
  }

  const resolvedToFxSource = normalizeOptionalFxSource(toFxSource);
  if (resolvedToFxSource !== null && resolvedToFxSource !== 'PYTH' && resolvedToFxSource !== 'FAWAZ') {
    return res.status(400).json({ error: 'Invalid toFxSource value (expected PYTH or FAWAZ)' });
  }

  const signature = await requireXummSignature({
    req,
    res,
    address,
    expectedAction: 'wallet:convert',
  });
  if (!signature) return;

  try {
    const walletDb = await mongoClient.connectWallet();
    if (!walletDb) {
      return res.status(503).json({ error: 'Database unavailable' });
    }
    await touchWalletAddressIfAuthenticated(req, walletDb, address);

    let rlusdOnChain;
    try {
      rlusdOnChain = await fetchRlusdOnChainBalance(address);
    } catch (error) {
      console.error('❌ wallet/convert: on-chain RLUSD balance unavailable', error);
      return res.status(503).json({ error: 'XRPL unavailable, cannot enforce allocation invariant' });
    }
    const feeTotal = await fetchTotalConversionFees(walletDb, address);

    if (!mongoClient.client) {
      return res.status(503).json({ error: 'Database session unavailable' });
    }

    const session = mongoClient.client.startSession();
    let responsePayload = null;

    // Transaction begins
    try {
      await session.withTransaction(
        async () => {
          const collection = walletDb.collection(WALLET_CURRENCY_LINES_COLLECTION);

          const epsilon = 1e-9;
          const allLines = await collection
            .find({ address }, { projection: { allocatedRlusd: 1, currencyCode: 1, active: 1 }, session })
            .toArray();
          const currentTotal = allLines.reduce((sum, line) => {
            const value = Number.parseFloat(line?.allocatedRlusd ?? 0);
            return sum + (Number.isFinite(value) ? value : 0);
          }, 0);

          const effectiveOnChain = Number.isFinite(rlusdOnChain) ? rlusdOnChain - feeTotal : rlusdOnChain;
          if (Number.isFinite(effectiveOnChain) && currentTotal > effectiveOnChain + epsilon) {
            const error = new Error('Allocation invariant violated (totalAllocatedRlusd > rlusdOnChain)');
            error.status = 409;
            error.payload = {
              error: 'Allocation invariant violated (totalAllocatedRlusd > rlusdOnChain)',
              ...computeCurrencyLineSummary({
                rlusdOnChain,
                currencyLines: allLines,
                feeRlusd: feeTotal,
              }),
            };
            throw error;
          }

          const now = new Date();

          const isFromPool = fromCurrency === 'RLUSD';
          const isToPool = toCurrency === 'RLUSD';
          const lineByCurrency = new Map(
            allLines.map((line) => [String(line?.currencyCode || '').toUpperCase(), line])
          );
          if (isFromPool && isToPool) {
            const error = new Error('Cannot convert RLUSD pool to itself');
            error.status = 400;
            error.payload = { error: 'Cannot convert RLUSD pool to itself' };
            throw error;
          }
          if (!isFromPool) {
            const line = lineByCurrency.get(fromCurrency);
            if (!line || line.active === false) {
              const error = new Error('Source currency line is not active');
              error.status = 409;
              error.payload = { error: 'Source currency line is not active' };
              throw error;
            }
          }
          if (!isToPool) {
            const line = lineByCurrency.get(toCurrency);
            if (!line || line.active === false) {
              const error = new Error('Target currency line is not active');
              error.status = 409;
              error.payload = { error: 'Target currency line is not active' };
              throw error;
            }
          }

          if (isFromPool) {
            const unallocated = Math.max(0, Number(rlusdOnChain) - Number(currentTotal) - feeTotal);
            if (amount > unallocated + epsilon) {
              const error = new Error('Insufficient unallocated RLUSD to allocate');
              error.status = 409;
              error.payload = {
                error: 'Insufficient unallocated RLUSD to allocate',
                rlusdOnChain,
                totalAllocatedRlusd: currentTotal,
                unallocatedRlusd: unallocated,
                totalFeesRlusd: feeTotal,
                requestedAmountRlusd: amount,
                excessRequestedRlusd: amount - unallocated,
              };
              throw error;
            }

            await collection.updateOne(
              { address, currencyCode: toCurrency },
              {
                $inc: { allocatedRlusd: amount },
                $set: {
                  address,
                  currencyCode: toCurrency,
                  currencyHex40: currencyCodeToHex40(toCurrency),
                  ...(resolveFxRateTo == null ? {} : { fxRate: resolveFxRateTo }),
                  ...(resolvedToFxSource == null ? {} : { fxSource: resolvedToFxSource }),
                  updatedAt: now,
                },
                $setOnInsert: { createdAt: now },
              },
              { upsert: true, session }
            );
          } else if (isToPool) {
            const fromLine = await collection.findOne(
              { address, currencyCode: fromCurrency },
              { projection: { allocatedRlusd: 1 }, session }
            );
            const fromAllocated = Number.parseFloat(fromLine?.allocatedRlusd ?? 0);
            const safeFromAllocated = Number.isFinite(fromAllocated) ? fromAllocated : 0;
            if (safeFromAllocated + epsilon < amount) {
              const error = new Error('Insufficient allocated RLUSD in fromCurrencyCode');
              error.status = 409;
              error.payload = {
                error: 'Insufficient allocated RLUSD in fromCurrencyCode',
                fromCurrencyCode: fromCurrency,
                availableAllocatedRlusd: safeFromAllocated,
                requestedAmountRlusd: amount,
              };
              throw error;
            }

            const fromUpdate = await collection.updateOne(
              { address, currencyCode: fromCurrency, allocatedRlusd: { $gte: amount } },
              {
                $inc: { allocatedRlusd: -amount },
                $set: {
                  address,
                  currencyCode: fromCurrency,
                  currencyHex40: currencyCodeToHex40(fromCurrency),
                  ...(resolveFxRateFrom == null ? {} : { fxRate: resolveFxRateFrom }),
                  ...(resolvedFromFxSource == null ? {} : { fxSource: resolvedFromFxSource }),
                  updatedAt: now,
                },
              },
              { session }
            );

            if (!fromUpdate?.matchedCount) {
              const error = new Error('Insufficient allocated RLUSD in fromCurrencyCode');
              error.status = 409;
              error.payload = {
                error: 'Insufficient allocated RLUSD in fromCurrencyCode',
                fromCurrencyCode: fromCurrency,
                requestedAmountRlusd: amount,
              };
              throw error;
            }
          } else {
            const fromLine = await collection.findOne(
              { address, currencyCode: fromCurrency },
              { projection: { allocatedRlusd: 1 }, session }
            );
            const fromAllocated = Number.parseFloat(fromLine?.allocatedRlusd ?? 0);
            const safeFromAllocated = Number.isFinite(fromAllocated) ? fromAllocated : 0;
            if (safeFromAllocated + epsilon < amount) {
              const error = new Error('Insufficient allocated RLUSD in fromCurrencyCode');
              error.status = 409;
              error.payload = {
                error: 'Insufficient allocated RLUSD in fromCurrencyCode',
                fromCurrencyCode: fromCurrency,
                availableAllocatedRlusd: safeFromAllocated,
                requestedAmountRlusd: amount,
              };
              throw error;
            }

            const fromUpdate = await collection.updateOne(
              { address, currencyCode: fromCurrency, allocatedRlusd: { $gte: amount } },
              {
                $inc: { allocatedRlusd: -amount },
                $set: {
                  address,
                  currencyCode: fromCurrency,
                  currencyHex40: currencyCodeToHex40(fromCurrency),
                  ...(resolveFxRateFrom == null ? {} : { fxRate: resolveFxRateFrom }),
                  ...(resolvedFromFxSource == null ? {} : { fxSource: resolvedFromFxSource }),
                  updatedAt: now,
                },
              },
              { session }
            );

            if (!fromUpdate?.matchedCount) {
              const error = new Error('Insufficient allocated RLUSD in fromCurrencyCode');
              error.status = 409;
              error.payload = {
                error: 'Insufficient allocated RLUSD in fromCurrencyCode',
                fromCurrencyCode: fromCurrency,
                requestedAmountRlusd: amount,
              };
              throw error;
            }

            await collection.updateOne(
              { address, currencyCode: toCurrency },
              {
                $inc: { allocatedRlusd: amount },
                $set: {
                  address,
                  currencyCode: toCurrency,
                  currencyHex40: currencyCodeToHex40(toCurrency),
                  ...(resolveFxRateTo == null ? {} : { fxRate: resolveFxRateTo }),
                  ...(resolvedToFxSource == null ? {} : { fxSource: resolvedToFxSource }),
                  updatedAt: now,
                },
                $setOnInsert: { createdAt: now },
              },
              { upsert: true, session }
            );
          }

          const updatedLines = await collection
            .find({ address }, { session })
            .sort({ currencyCode: 1 })
            .toArray();

          const kind = isFromPool ? 'ALLOCATE_CONVERT' : isToPool ? 'DEALLOCATE_CONVERT' : 'CONVERT';
          await recordWalletMovement(
            walletDb,
            {
              movementId: createMovementId(),
              address,
              kind,
              fromCurrencyCode: fromCurrency,
              toCurrencyCode: toCurrency,
              currencyCodes: Array.from(new Set([fromCurrency, toCurrency])),
              amountRlusd: amount,
              fromFxRate: resolveFxRateFrom,
              fromFxSource: resolvedFromFxSource,
              toFxRate: resolveFxRateTo,
              toFxSource: resolvedToFxSource,
              createdAt: now,
            },
            { session }
          );

          const summary = computeCurrencyLineSummary({
            rlusdOnChain,
            currencyLines: updatedLines,
            feeRlusd: feeTotal,
          });
          responsePayload = {
            success: true,
            address,
            fromCurrencyCode: fromCurrency,
            toCurrencyCode: toCurrency,
            amountRlusd: amount,
            ...summary,
            lines: updatedLines,
          };
        },
        {
          readConcern: { level: 'local' },
          writeConcern: { w: 'majority' },
          readPreference: 'primary',
        }
      );
      // Transaction committed
      if (responsePayload) {
        return res.json(responsePayload);
      }
      return res.status(500).json({ error: 'Failed to convert wallet allocations' });
    } catch (error) {
      // Transaction aborted
      if (error?.status && error?.payload) {
        return res.status(error.status).json(error.payload);
      }
      console.error('❌ wallet/convert POST failed', error);
      return res.status(500).json({ error: 'Failed to convert wallet allocations' });
    } finally {
      await session.endSession();
    }
  } catch (error) {
    console.error('❌ wallet/convert POST failed', error);
    res.status(500).json({ error: 'Failed to convert wallet allocations' });
  }
});

app.get('/wallet/convert/quote', rateLimiters.walletCurrencyLines, async (req, res) => {
  const { fromCurrencyCode, toCurrencyCode, amountRlusd } = req.query || {};

  if (!fromCurrencyCode || !toCurrencyCode) {
    return res.status(400).json({ error: 'Missing fromCurrencyCode or toCurrencyCode' });
  }

  const fromCurrency = normalizeCurrencyCode(fromCurrencyCode);
  const toCurrency = normalizeCurrencyCode(toCurrencyCode);
  if (!fromCurrency || !toCurrency || fromCurrency.length < 2 || toCurrency.length < 2) {
    return res.status(400).json({ error: 'Invalid currency codes' });
  }
  if (fromCurrency === toCurrency) {
    return res.status(400).json({ error: 'fromCurrencyCode and toCurrencyCode must be different' });
  }

  const amount = Number.parseFloat(amountRlusd);
  if (!Number.isFinite(amount) || amount <= 0) {
    return res.status(400).json({ error: 'Invalid amountRlusd value' });
  }

  const fromTier = currencyTier(fromCurrency);
  const toTier = currencyTier(toCurrency);
  const worstTier = fromTier === 'C' || toTier === 'C' ? 'C' : fromTier === 'B' || toTier === 'B' ? 'B' : 'A';
  const spreadBps = tierToBps(worstTier);

  const minRlusd = Number.isFinite(SPREAD_CONFIG.minRlusd) ? SPREAD_CONFIG.minRlusd : 0;
  const maxRlusd = Number.isFinite(SPREAD_CONFIG.maxRlusd) ? SPREAD_CONFIG.maxRlusd : Infinity;
  const rawFeeRlusd = (amount * spreadBps) / 10_000;
  const spreadFeeRlusd = clamp(rawFeeRlusd, minRlusd, maxRlusd);
  const effectiveSpreadBps = Math.max(0, (spreadFeeRlusd / amount) * 10_000);

  let xcsPriceRlusd = null;
  let spreadFeeXcs = null;
  try {
    xcsPriceRlusd = await fetchXcsRlusdPrice();
    spreadFeeXcs = spreadFeeRlusd / xcsPriceRlusd;
  } catch (error) {
    // Quote works even if price is unavailable; client can retry or show RLUSD-only.
    console.warn('⚠️ wallet/convert/quote: failed to fetch XCS price', error?.message || error);
  }

  res.json({
    fromCurrencyCode: fromCurrency,
    toCurrencyCode: toCurrency,
    amountRlusd: amount,
    spreadBps,
    effectiveSpreadBps,
    spreadFeeRlusd,
    minFeeRlusd: minRlusd,
    maxFeeRlusd: Number.isFinite(maxRlusd) ? maxRlusd : null,
    xcsPriceRlusd,
    spreadFeeXcs,
    note:
      'Spread varies with market conditions (liquidity/volatility) and is shown before confirmation.',
  });
});

app.get('/wallet/statement', rateLimiters.walletCurrencyLines, requireWalletSession, async (req, res) => {
  const { address, currencyCode, limit, cursor, balanceAfterRlusd } = req.query || {};

  if (!address) {
    return res.status(400).json({ error: 'Missing address parameter' });
  }
  if (!isValidXrplAddress(address)) {
    return res.status(400).json({ error: 'Invalid XRPL address format' });
  }

  const normalizedCurrency = currencyCode ? normalizeCurrencyCode(currencyCode) : null;
  if (currencyCode && (!normalizedCurrency || normalizedCurrency.length < 2 || normalizedCurrency.length > 12)) {
    return res.status(400).json({ error: 'Invalid currencyCode format' });
  }

  const parsedLimit = Number.parseInt(limit, 10);
  const safeLimit = Number.isFinite(parsedLimit) ? Math.min(Math.max(parsedLimit, 1), 500) : 100;

  try {
    const walletDb = await mongoClient.connectWallet();
    if (!walletDb) {
      return res.status(503).json({ error: 'Database unavailable' });
    }
    await touchWalletAddressIfAuthenticated(req, walletDb, address);

    const movementsCollection = walletDb.collection(WALLET_MOVEMENTS_COLLECTION);

    const filter = normalizedCurrency
      ? { address, currencyCodes: normalizedCurrency }
      : { address };

    let cursorId = null;
    if (cursor) {
      try {
        cursorId = new ObjectId(String(cursor));
        filter._id = { $lt: cursorId };
      } catch (error) {
        return res.status(400).json({ error: 'Invalid cursor format' });
      }
    }

    const rawMovements = await movementsCollection
      .find(filter)
      .sort({ _id: -1 })
      .limit(safeLimit + 1)
      .toArray();

    const hasMore = rawMovements.length > safeLimit;
    const movements = hasMore ? rawMovements.slice(0, safeLimit) : rawMovements;
    const nextCursor = hasMore && movements.length > 0 ? String(movements[movements.length - 1]._id) : null;

    if (!normalizedCurrency) {
      return res.json({
        address,
        movements,
        hasMore,
        cursorNext: nextCursor,
      });
    }

    const linesCollection = walletDb.collection(WALLET_CURRENCY_LINES_COLLECTION);
    const currencyLine = await linesCollection.findOne(
      { address, currencyCode: normalizedCurrency },
      { projection: { allocatedRlusd: 1 } }
    );

    const hasCurrencyLine = Boolean(currencyLine);
    const currentAllocatedRlusd = Number.parseFloat(currencyLine?.allocatedRlusd ?? 0);
    const safeCurrentAllocatedRlusd = Number.isFinite(currentAllocatedRlusd) ? currentAllocatedRlusd : 0;

    const requestedBalanceAfterRlusd =
      balanceAfterRlusd == null || balanceAfterRlusd === ''
        ? null
        : Number.parseFloat(balanceAfterRlusd);
    const safeBalanceAfterRlusd =
      requestedBalanceAfterRlusd != null && Number.isFinite(requestedBalanceAfterRlusd)
        ? requestedBalanceAfterRlusd
        : safeCurrentAllocatedRlusd;

    const statement = buildCurrencyStatement({
      currencyCode: normalizedCurrency,
      currentBalanceRlusd: safeBalanceAfterRlusd,
      movements,
    });

    const nextBalanceAfterRlusd =
      hasMore && statement.movements.length > 0
        ? Number.parseFloat(statement.movements[statement.movements.length - 1]?.balanceBeforeRlusd ?? 0) || 0
        : null;

    res.json({
      address,
      currencyCode: normalizedCurrency,
      hasCurrencyLine,
      currentAllocatedRlusd: safeCurrentAllocatedRlusd,
      movements: statement.movements,
      transactions: statement.transactions,
      hasMore,
      cursorNext: nextCursor,
      balanceAfterRlusdNext: nextBalanceAfterRlusd,
    });
  } catch (error) {
    console.error('❌ wallet/statement GET failed', error);
    res.status(500).json({ error: 'Failed to fetch wallet statement' });
  }
});

app.get('/wallet/xrpl/payments', rateLimiters.walletCurrencyLines, requireWalletSession, async (req, res) => {
  const { address, currencyCode, direction, limit, cursor, days, since } = req.query || {};

  if (!address) {
    return res.status(400).json({ error: 'Missing address parameter' });
  }
  if (!isValidXrplAddress(address)) {
    return res.status(400).json({ error: 'Invalid XRPL address format' });
  }

  const normalizedCurrency = currencyCode ? normalizeCurrencyCode(currencyCode) : null;
  if (currencyCode && (!normalizedCurrency || normalizedCurrency.length < 2 || normalizedCurrency.length > 12)) {
    return res.status(400).json({ error: 'Invalid currencyCode format' });
  }

  const normalizedDirection = direction ? String(direction).trim().toLowerCase() : null;
  if (normalizedDirection && normalizedDirection !== 'send' && normalizedDirection !== 'receive') {
    return res.status(400).json({ error: 'Invalid direction (expected send or receive)' });
  }

  const parsedLimit = Number.parseInt(limit, 10);
  const safeLimit = Number.isFinite(parsedLimit) ? Math.min(Math.max(parsedLimit, 1), 500) : 100;

  let sinceDate = null;
  const sinceRaw = since != null ? String(since).trim() : '';
  if (sinceRaw) {
    if (/^\d+$/.test(sinceRaw)) {
      const parsed = Number.parseInt(sinceRaw, 10);
      const msValue = sinceRaw.length <= 10 ? parsed * 1000 : parsed;
      const date = new Date(msValue);
      if (!Number.isFinite(date.getTime())) {
        return res.status(400).json({ error: 'Invalid since parameter' });
      }
      sinceDate = date;
    } else {
      const date = new Date(sinceRaw);
      if (!Number.isFinite(date.getTime())) {
        return res.status(400).json({ error: 'Invalid since parameter' });
      }
      sinceDate = date;
    }
  }

  if (!sinceDate) {
    const daysRaw = days != null ? String(days).trim() : '';
    if (daysRaw) {
      const parsedDays = Number.parseInt(daysRaw, 10);
      if (!Number.isFinite(parsedDays)) {
        return res.status(400).json({ error: 'Invalid days parameter' });
      }
      const safeDays = Math.min(Math.max(parsedDays, 1), 3650);
      sinceDate = new Date(Date.now() - safeDays * 24 * 3600 * 1000);
    }
  }

  try {
    const walletDb = await mongoClient.connectWallet();
    if (!walletDb) {
      return res.status(503).json({ error: 'Database unavailable' });
    }
    await touchWalletAddressIfAuthenticated(req, walletDb, address);

    const collection = walletDb.collection(WALLET_XRPL_PAYMENTS_COLLECTION);

    const filter = { address };
    if (normalizedCurrency) {
      filter.currencyCode = normalizedCurrency;
    }
    if (normalizedDirection) {
      filter.direction = normalizedDirection;
    }

    if (sinceDate) {
      filter.createdAt = { $gte: sinceDate };
    }

    if (cursor) {
      try {
        filter._id = { $lt: new ObjectId(String(cursor)) };
      } catch {
        return res.status(400).json({ error: 'Invalid cursor format' });
      }
    }

    const raw = await collection
      .find(filter)
      .sort({ _id: -1 })
      .limit(safeLimit + 1)
      .toArray();

    const hasMore = raw.length > safeLimit;
    const payments = hasMore ? raw.slice(0, safeLimit) : raw;
    const nextCursor = hasMore && payments.length > 0 ? String(payments[payments.length - 1]._id) : null;

    res.json({
      address,
      currencyCode: normalizedCurrency,
      direction: normalizedDirection,
      payments,
      hasMore,
      cursorNext: nextCursor,
    });
  } catch (error) {
    console.error('❌ wallet/xrpl/payments GET failed', error);
    res.status(500).json({ error: 'Failed to fetch XRPL payments' });
  }
});

app.delete('/wallet/currency-lines', rateLimiters.walletCurrencyLines, requireWalletSession, async (req, res) => {
  const { address, currencyCode } = req.body || {};

  if (!address || !currencyCode) {
    return res.status(400).json({ error: 'Missing address or currencyCode' });
  }
  if (!isValidXrplAddress(address)) {
    return res.status(400).json({ error: 'Invalid XRPL address format' });
  }

  const normalizedCurrency = normalizeCurrencyCode(currencyCode);
  if (!normalizedCurrency) {
    return res.status(400).json({ error: 'Invalid currencyCode format' });
  }

  const signature = await requireXummSignature({
    req,
    res,
    address,
    expectedAction: 'wallet:currency-lines:delete',
  });
  if (!signature) return;

  try {
    const walletDb = await mongoClient.connectWallet();
    if (!walletDb) {
      return res.status(503).json({ error: 'Database unavailable' });
    }
    await touchWalletAddressIfAuthenticated(req, walletDb, address);

    const collection = walletDb.collection(WALLET_CURRENCY_LINES_COLLECTION);
    const result = await collection.deleteOne({ address, currencyCode: normalizedCurrency });

    let rlusdOnChain = null;
    try {
      rlusdOnChain = await fetchRlusdOnChainBalance(address);
    } catch (error) {
      console.warn(
        '⚠️ wallet/currency-lines: failed to fetch on-chain RLUSD balance',
        error?.message || error
      );
    }

    const lines = await collection
      .find({ address })
      .sort({ currencyCode: 1 })
      .toArray();

    const feeTotal = await fetchTotalConversionFees(walletDb, address);
    const summary = computeCurrencyLineSummary({
      rlusdOnChain,
      currencyLines: lines,
      feeRlusd: feeTotal,
    });

    res.json({
      success: true,
      address,
      currencyCode: normalizedCurrency,
      deletedCount: result.deletedCount || 0,
      ...summary,
      lines,
    });
  } catch (error) {
    console.error('❌ wallet/currency-lines DELETE failed', error);
    res.status(500).json({ error: 'Failed to delete wallet currency line' });
  }
});

// -------------------------------------------------------------------
// Wallet pending allocations (payments received before activation)
// -------------------------------------------------------------------

app.get('/wallet/pending-allocations', rateLimiters.walletCurrencyLines, requireWalletSession, async (req, res) => {
  const { address } = req.query;
  if (!address) {
    return res.status(400).json({ error: 'Missing address parameter' });
  }
  if (!isValidXrplAddress(address)) {
    return res.status(400).json({ error: 'Invalid XRPL address format' });
  }

  try {
    const walletDb = await mongoClient.connectWallet();
    if (!walletDb) {
      return res.status(503).json({ error: 'Database unavailable' });
    }
    await touchWalletAddressIfAuthenticated(req, walletDb, address);

    const collection = walletDb.collection(WALLET_PENDING_ALLOCATIONS_COLLECTION);
    const raw = await collection.find({ address }).sort({ createdAt: -1 }).toArray();

    const grouped = new Map();
    let totalCount = 0;
    let totalAmountRlusd = 0;

    raw.forEach((entry) => {
      const code = normalizeCurrencyCode(entry?.currencyCode);
      if (!code) return;

      const amount = Number(entry?.amountRlusd ?? 0);
      if (!Number.isFinite(amount) || amount <= 0) return;

      totalCount += 1;
      totalAmountRlusd += amount;

      const existing = grouped.get(code) || {
        currencyCode: code,
        count: 0,
        totalAmountRlusd: 0,
        totalDisplayAmount: 0,
        displayAmountCount: 0,
        displayCurrencyCode: code,
        fxRate: null,
        fxSource: null,
        latestAt: null,
      };

      const displayAmount = Number(entry?.displayAmount);
      if (Number.isFinite(displayAmount)) {
        existing.totalDisplayAmount += displayAmount;
        existing.displayAmountCount += 1;
        if (entry?.displayCurrencyCode) {
          existing.displayCurrencyCode = normalizeCurrencyCode(entry.displayCurrencyCode) || existing.displayCurrencyCode;
        }
      }

      existing.totalAmountRlusd += amount;
      existing.count += 1;

      const createdAt = entry?.createdAt ? new Date(entry.createdAt) : null;
      if (!existing.latestAt || (createdAt && createdAt > existing.latestAt)) {
        existing.latestAt = createdAt;
        const fxRate = Number(entry?.fxRate);
        existing.fxRate = Number.isFinite(fxRate) && fxRate > 0 ? fxRate : existing.fxRate;
        existing.fxSource = entry?.fxSource || existing.fxSource;
        if (entry?.displayCurrencyCode) {
          existing.displayCurrencyCode = normalizeCurrencyCode(entry.displayCurrencyCode) || existing.displayCurrencyCode;
        }
      }

      grouped.set(code, existing);
    });

    const pending = Array.from(grouped.values())
      .map((entry) => ({
        currencyCode: entry.currencyCode,
        count: entry.count,
        totalAmountRlusd: entry.totalAmountRlusd,
        totalDisplayAmount: entry.displayAmountCount > 0 ? entry.totalDisplayAmount : null,
        displayCurrencyCode: entry.displayAmountCount > 0 ? entry.displayCurrencyCode : null,
        fxRate: entry.fxRate || null,
        fxSource: entry.fxSource || null,
        latestAt: entry.latestAt || null,
      }))
      .sort((a, b) => a.currencyCode.localeCompare(b.currencyCode));

    res.json({
      address,
      totalCount,
      totalAmountRlusd,
      pending,
    });
  } catch (error) {
    console.error('❌ wallet/pending-allocations GET failed', error);
    res.status(500).json({ error: 'Failed to fetch pending allocations' });
  }
});

app.post('/wallet/pending-allocations/activate', rateLimiters.walletCurrencyLines, requireWalletSession, async (req, res) => {
  const { address, currencyCode } = req.body || {};
  if (!address || !currencyCode) {
    return res.status(400).json({ error: 'Missing address or currencyCode' });
  }
  if (!isValidXrplAddress(address)) {
    return res.status(400).json({ error: 'Invalid XRPL address format' });
  }

  const normalizedCurrency = normalizeCurrencyCode(currencyCode);
  if (!normalizedCurrency || normalizedCurrency.length < 2 || normalizedCurrency.length > 12) {
    return res.status(400).json({ error: 'Invalid currencyCode format' });
  }

  const signature = await requireXummSignature({
    req,
    res,
    address,
    expectedAction: 'wallet:pending-allocations:activate',
  });
  if (!signature) return;

  try {
    const walletDb = await mongoClient.connectWallet();
    if (!walletDb) {
      return res.status(503).json({ error: 'Database unavailable' });
    }
    await touchWalletAddress(walletDb, address);

    const pendingCollection = walletDb.collection(WALLET_PENDING_ALLOCATIONS_COLLECTION);
    const pending = await pendingCollection
      .find({ address, currencyCode: normalizedCurrency })
      .sort({ createdAt: 1 })
      .toArray();

    if (!pending.length) {
      return res.json({
        success: true,
        address,
        currencyCode: normalizedCurrency,
        appliedCount: 0,
        totalAmountRlusd: 0,
      });
    }

    const linesCollection = walletDb.collection(WALLET_CURRENCY_LINES_COLLECTION);
    const existingLine = await linesCollection.findOne(
      { address, currencyCode: normalizedCurrency },
      { projection: { _id: 1, active: 1 } }
    );

    let accountLines = [];
    try {
      const status = await fetchAccountLinesStatus(address);
      if (!status.activated) {
        return res.status(404).json({ error: 'Wallet not activated' });
      }
      accountLines = status.lines;
    } catch (error) {
      console.error('❌ wallet/pending-allocations: failed to fetch account lines', error);
      return res.status(503).json({ error: 'XRPL unavailable, cannot verify wallet prerequisites' });
    }

    if (!hasTrustline(accountLines, { issuer: RLUSD_ISSUER, currencyCode: 'RLUSD' })) {
      return res.status(409).json({ error: 'RLUSD not activated' });
    }
    const lineIsActive = existingLine && existingLine.active !== false;
    if (!lineIsActive) {
      const validation = validateActivationFeePayment(signature.payload, {
        address,
        destination: XCANNES_ACTIVATION_WALLET_ADDRESS,
        minAmount: ACTIVATION_FEE_RLUSD,
        issuer: RLUSD_ISSUER,
        currencyCode: 'RLUSD',
      });
      if (!validation.ok) {
        return res.status(402).json({ error: validation.error });
      }
    }

    const totalAmountRlusd = pending.reduce((sum, entry) => {
      const value = Number(entry?.amountRlusd ?? 0);
      return sum + (Number.isFinite(value) ? value : 0);
    }, 0);

    const rlusdOnChain = extractRlusdBalanceFromAccountLines(accountLines, {
      issuer: RLUSD_ISSUER,
      currencyCode: 'RLUSD',
    });

    const allLines = await linesCollection
      .find({ address }, { projection: { allocatedRlusd: 1, currencyCode: 1 } })
      .toArray();
    const currentTotal = allLines.reduce((sum, line) => {
      const value = Number.parseFloat(line?.allocatedRlusd ?? 0);
      return sum + (Number.isFinite(value) ? value : 0);
    }, 0);

    const feeTotal = await fetchTotalConversionFees(walletDb, address);
    const epsilon = 1e-9;
    const effectiveOnChain = Number.isFinite(rlusdOnChain) ? rlusdOnChain - feeTotal : rlusdOnChain;
    if (Number.isFinite(effectiveOnChain) && currentTotal + totalAmountRlusd > effectiveOnChain + epsilon) {
      return res.status(409).json({
        error: 'Pending allocation exceeds RLUSD on-chain balance',
        rlusdOnChain,
        totalAllocatedRlusd: currentTotal,
        pendingAmountRlusd: totalAmountRlusd,
        excessPendingRlusd: currentTotal + totalAmountRlusd - effectiveOnChain,
      });
    }

    const latestPending = pending.reduce((latest, entry) => {
      if (!latest) return entry;
      const latestDate = latest?.createdAt ? new Date(latest.createdAt) : null;
      const entryDate = entry?.createdAt ? new Date(entry.createdAt) : null;
      if (entryDate && (!latestDate || entryDate > latestDate)) return entry;
      return latest;
    }, null);

    const now = new Date();
    const pendingIds = pending.map((entry) => entry?.pendingId).filter(Boolean);
    const movementDocs = pending.map((entry) => {
      const createdAt = entry?.createdAt ? new Date(entry.createdAt) : now;
      const safeCreatedAt = Number.isFinite(createdAt?.getTime?.()) ? createdAt : now;
      return {
        movementId: entry?.movementId || `XRPLPAY:${entry?.txHash}:${normalizedCurrency}`,
        address,
        kind: 'PAYMENT_IN',
        fromCurrencyCode: 'RLUSD',
        toCurrencyCode: normalizedCurrency,
        currencyCodes: Array.from(new Set(['RLUSD', normalizedCurrency])),
        amountRlusd: Number(entry?.amountRlusd ?? 0),
        fxRate: entry?.fxRate ?? null,
        fxSource: entry?.fxSource ?? null,
        note: entry?.note ?? null,
        txHash: entry?.txHash ?? null,
        createdAt: safeCreatedAt,
      };
    });

    const session = mongoClient.client ? mongoClient.client.startSession() : null;
    const apply = async (activeSession) => {
      await linesCollection.updateOne(
        { address, currencyCode: normalizedCurrency },
        {
          $inc: { allocatedRlusd: totalAmountRlusd },
          $set: {
            address,
            currencyCode: normalizedCurrency,
            currencyHex40: currencyCodeToHex40(normalizedCurrency),
            active: true,
            ...(latestPending?.fxRate != null ? { fxRate: latestPending.fxRate } : {}),
            ...(latestPending?.fxSource != null ? { fxSource: latestPending.fxSource } : {}),
            updatedAt: now,
          },
          $setOnInsert: { createdAt: now },
        },
        { upsert: true, session: activeSession || undefined }
      );

      const movementsCollection = walletDb.collection(WALLET_MOVEMENTS_COLLECTION);
      for (const doc of movementDocs) {
        const amount = Number(doc?.amountRlusd ?? 0);
        if (!Number.isFinite(amount) || amount <= 0) continue;
        try {
          await movementsCollection.insertOne(doc, { session: activeSession || undefined });
        } catch (error) {
          if (error?.code !== 11000) throw error;
        }
      }

      if (pendingIds.length > 0) {
        await pendingCollection.deleteMany(
          { pendingId: { $in: pendingIds } },
          { session: activeSession || undefined }
        );
      }
    };

    try {
      if (session) {
        await session.withTransaction(
          async () => {
            await apply(session);
          },
          {
            readConcern: { level: 'local' },
            writeConcern: { w: 'majority' },
            readPreference: 'primary',
          }
        );
      } else {
        await apply(null);
      }
    } finally {
      if (session) {
        await session.endSession();
      }
    }

    const updatedLines = await linesCollection
      .find({ address })
      .sort({ currencyCode: 1 })
      .toArray();
    const summary = computeCurrencyLineSummary({
      rlusdOnChain,
      currencyLines: updatedLines,
      feeRlusd: feeTotal,
    });

    res.json({
      success: true,
      address,
      currencyCode: normalizedCurrency,
      appliedCount: pending.length,
      totalAmountRlusd,
      ...summary,
      lines: updatedLines,
    });
  } catch (error) {
    console.error('❌ wallet/pending-allocations activate failed', error);
    res.status(500).json({ error: 'Failed to activate pending allocation' });
  }
});

// -------------------------------------------------------------------
// Wallet lines (composition interne des lignes de devises par wallet)
// -------------------------------------------------------------------

app.get('/wallet/lines', rateLimiters.walletLines, requireWalletSession, async (req, res) => {
  const { address } = req.query;
  if (!address) {
    return res.status(400).json({ error: 'Missing address parameter' });
  }
  if (!isValidXrplAddress(address)) {
    return res.status(400).json({ error: 'Invalid XRPL address format' });
  }

  try {
    const walletDb = await mongoClient.connectWallet();
    if (!walletDb) {
      return res.status(503).json({ error: 'Database unavailable' });
    }

    const collection = walletDb.collection('wallet_lines');
    const lines = await collection
      .find({ address })
      .sort({ currencyCode: 1 })
      .toArray();

    const totalLockedXcs = lines.reduce((sum, line) => {
      const v = Number.parseFloat(line.lockedXcs || 0);
      return sum + (Number.isFinite(v) ? v : 0);
    }, 0);

    res.json({
      address,
      totalLockedXcs,
      lines,
    });
  } catch (error) {
    console.error('❌ wallet/lines GET failed', error);
    res.status(500).json({ error: 'Failed to fetch wallet lines' });
  }
});

app.post('/wallet/lines', rateLimiters.walletLines, requireWalletSession, async (req, res) => {
  const { address, currencyCode, lockedXcs } = req.body || {};

  if (!address || !currencyCode) {
    return res.status(400).json({ error: 'Missing address or currencyCode' });
  }

  const normalizedCurrency = String(currencyCode).toUpperCase();
  const lockedAmount = Number.isFinite(Number.parseFloat(lockedXcs))
    ? Number.parseFloat(lockedXcs)
    : WALLET_LINE_DEFAULT_LOCKED_XCS;

  if (!Number.isFinite(lockedAmount) || lockedAmount < WALLET_LINE_MIN_LOCKED_XCS) {
    return res.status(400).json({ error: 'Invalid lockedXcs value' });
  }

  if (
    !(await requireXummSignature({
      req,
      res,
      address,
      expectedAction: 'wallet:lines:upsert',
    }))
  ) {
    return;
  }

  try {
    const walletDb = await mongoClient.connectWallet();
    if (!walletDb) {
      return res.status(503).json({ error: 'Database unavailable' });
    }

    const collection = walletDb.collection('wallet_lines');
    const now = new Date();

    const result = await collection.updateOne(
      { address, currencyCode: normalizedCurrency },
      {
        $set: {
          address,
          currencyCode: normalizedCurrency,
          lockedXcs: lockedAmount,
          updatedAt: now,
        },
        $setOnInsert: {
          createdAt: now,
        },
      },
      { upsert: true }
    );

    res.json({
      success: true,
      address,
      currencyCode: normalizedCurrency,
      lockedXcs: lockedAmount,
      upserted: !!result.upsertedId,
    });
  } catch (error) {
    console.error('❌ wallet/lines POST failed', error);
    res.status(500).json({ error: 'Failed to upsert wallet line' });
  }
});

app.delete('/wallet/lines', rateLimiters.walletLines, requireWalletSession, async (req, res) => {
  const { address, currencyCode } = req.body || {};

  if (!address || !currencyCode) {
    return res.status(400).json({ error: 'Missing address or currencyCode' });
  }

  const normalizedCurrency = String(currencyCode).toUpperCase();

  if (
    !(await requireXummSignature({
      req,
      res,
      address,
      expectedAction: 'wallet:lines:delete',
    }))
  ) {
    return;
  }

  try {
    const walletDb = await mongoClient.connectWallet();
    if (!walletDb) {
      return res.status(503).json({ error: 'Database unavailable' });
    }

    const collection = walletDb.collection('wallet_lines');
    const result = await collection.deleteOne({
      address,
      currencyCode: normalizedCurrency,
    });

    res.json({
      success: true,
      address,
      currencyCode: normalizedCurrency,
      deletedCount: result.deletedCount || 0,
    });
  } catch (error) {
    console.error('❌ wallet/lines DELETE failed', error);
    res.status(500).json({ error: 'Failed to delete wallet line' });
  }
});

// -------------------------------------------------------------------
// DEX orders (XRPL market / IOC)
// -------------------------------------------------------------------

app.post('/dex/orders/preview', rateLimiters.dexPreview, async (req, res) => {
  const { pair, side, baseAmount, quoteAmount, amountType, slippageBps } = req.body || {};
  const normalizedSide = normalizeDexSide(side);
  if (!normalizedSide) {
    return res.status(400).json({ error: 'Invalid side (expected buy or sell)' });
  }

  const normalizedAmountType = String(amountType || 'base').trim().toLowerCase() === 'quote' ? 'quote' : 'base';
  const parsedBaseAmount = Number.parseFloat(baseAmount);
  const parsedQuoteAmount = Number.parseFloat(quoteAmount);
  const parsedAmount = normalizedAmountType === 'quote' ? parsedQuoteAmount : parsedBaseAmount;
  if (!Number.isFinite(parsedAmount) || parsedAmount <= 0) {
    return res.status(400).json({ error: `Invalid ${normalizedAmountType}Amount value` });
  }

  const pairInfo = resolveDexPair(pair);
  if (!pairInfo) {
    return res.status(400).json({ error: 'Unsupported XRPL pair' });
  }

  const resolvedSlippageBps = resolveSlippageBps(slippageBps);

  try {
    const preview = await buildDexPreview({
      pair: pairInfo,
      side: normalizedSide,
      baseAmount: normalizedAmountType === 'base' ? parsedBaseAmount : null,
      quoteAmount: normalizedAmountType === 'quote' ? parsedQuoteAmount : null,
      amountType: normalizedAmountType,
      slippageBps: resolvedSlippageBps,
    });

    res.json({
      pair: normalizePairInput(pair),
      side: normalizedSide,
      base: pairInfo.base,
      quote: pairInfo.counter,
      slippageBps: resolvedSlippageBps,
      amountType: preview.amountType,
      inputAmount: preview.inputAmount,
      ...preview,
    });
  } catch (error) {
    console.error('❌ dex/orders/preview failed', error);
    res.status(500).json({ error: 'Failed to preview market order' });
  }
});

app.post('/dex/orders', rateLimiters.dexOrders, async (req, res) => {
  const {
    address,
    pair,
    side,
    baseAmount,
    quoteAmount,
    amountType,
    slippageBps,
    returnUrl,
  } = req.body || {};
  const normalizedSide = normalizeDexSide(side);
  if (!normalizedSide) {
    return res.status(400).json({ error: 'Invalid side (expected buy or sell)' });
  }

  if (!address || !isValidXrplAddress(address)) {
    return res.status(400).json({ error: 'Invalid XRPL address format' });
  }

  const normalizedAmountType = String(amountType || 'base').trim().toLowerCase() === 'quote' ? 'quote' : 'base';
  const parsedBaseAmount = Number.parseFloat(baseAmount);
  const parsedQuoteAmount = Number.parseFloat(quoteAmount);
  const parsedAmount = normalizedAmountType === 'quote' ? parsedQuoteAmount : parsedBaseAmount;
  if (!Number.isFinite(parsedAmount) || parsedAmount <= 0) {
    return res.status(400).json({ error: `Invalid ${normalizedAmountType}Amount value` });
  }

  const pairInfo = resolveDexPair(pair);
  if (!pairInfo) {
    return res.status(400).json({ error: 'Unsupported XRPL pair' });
  }

  const resolvedSlippageBps = resolveSlippageBps(slippageBps);
  const xumm = getXummClient();
  if (!xumm) {
    return res.status(500).json({ error: 'XUMM not configured' });
  }

  try {
    const preview = await buildDexPreview({
      pair: pairInfo,
      side: normalizedSide,
      baseAmount: normalizedAmountType === 'base' ? parsedBaseAmount : null,
      quoteAmount: normalizedAmountType === 'quote' ? parsedQuoteAmount : null,
      amountType: normalizedAmountType,
      slippageBps: resolvedSlippageBps,
    });

    if (!preview.liquidityOk || !Number.isFinite(preview.quoteLimit) || preview.quoteLimit <= 0) {
      return res.status(409).json({ error: 'Insufficient liquidity for market order' });
    }

    const txjson = buildOfferCreateTx({
      address,
      pair: pairInfo,
      side: normalizedSide,
      baseAmount: preview.baseAmount,
      quoteLimit: preview.quoteLimit,
    });
    if (!txjson) {
      return res.status(500).json({ error: 'Failed to build OfferCreate transaction' });
    }

    const resolvedReturnUrl = resolveReturnUrl(returnUrl);
    const payload = await xumm.payload.create({
      txjson,
      options: {
        submit: true,
        return_url: {
          app: resolvedReturnUrl,
          web: resolvedReturnUrl,
        },
      },
      custom_meta: {
        identifier: `xcannes_order_${Date.now()}`,
        blob: {
          purpose: 'XCANNES DEX market order',
          pair: normalizePairInput(pair),
          side: normalizedSide,
        },
      },
    });

    const walletDb = await mongoClient.connectWallet();
    if (!walletDb) {
      return res.status(503).json({ error: 'Database unavailable' });
    }

    const now = new Date();
    const orderId = createDexOrderId();
    await walletDb.collection(DEX_ORDERS_COLLECTION).insertOne({
      orderId,
      address,
      pair: normalizePairInput(pair),
      base: pairInfo.base,
      quote: pairInfo.counter,
      side: normalizedSide,
      type: 'market',
      amountType: preview.amountType || normalizedAmountType,
      inputAmount: preview.inputAmount ?? parsedAmount,
      baseAmount: preview.baseAmount,
      quoteLimit: preview.quoteLimit,
      priceLimit: preview.priceLimit,
      slippageBps: resolvedSlippageBps,
      expectedQuote: preview.quoteAmount,
      avgPrice: preview.avgPrice,
      worstPrice: preview.worstPrice,
      filledBaseEstimate: preview.filledBase,
      status: 'pending_signature',
      xummUuid: payload.uuid,
      createdAt: now,
      updatedAt: now,
    });

    res.json({
      orderId,
      uuid: payload.uuid,
      qrUrl: payload.refs.qr_png,
      qrSvg: payload.refs.qr_svg,
      deepLink: payload.next.always,
      websocket: payload.refs.websocket_status,
      expiresIn: 300,
      preview,
    });
  } catch (error) {
    console.error('❌ dex/orders create failed', error);
    res.status(500).json({ error: 'Failed to create market order' });
  }
});

app.post('/dex/orders/confirm', rateLimiters.dexOrders, async (req, res) => {
  const { orderId, uuid } = req.body || {};
  if (!orderId || !uuid) {
    return res.status(400).json({ error: 'Missing orderId or uuid' });
  }

  const xumm = getXummClient();
  if (!xumm) {
    return res.status(500).json({ error: 'XUMM not configured' });
  }

  try {
    const walletDb = await mongoClient.connectWallet();
    if (!walletDb) {
      return res.status(503).json({ error: 'Database unavailable' });
    }

    const collection = walletDb.collection(DEX_ORDERS_COLLECTION);
    const existing = await collection.findOne({ orderId });
    if (!existing) {
      return res.status(404).json({ error: 'Order not found' });
    }
    if (existing.xummUuid && existing.xummUuid !== uuid) {
      return res.status(409).json({ error: 'UUID mismatch for order' });
    }

    const payload = await xumm.payload.get(uuid);
    if (!payload?.meta?.signed) {
      return res.status(409).json({ error: 'Order not signed' });
    }

    const txHash = payload?.response?.txid || null;
    const now = new Date();
    const update = {
      status: 'submitted',
      signedAt: now,
      updatedAt: now,
      ...(txHash ? { txHash } : {}),
    };

    let outcome = null;
    if (txHash) {
      outcome = await fetchTxOutcome(txHash);
      if (outcome?.validated) {
        update.status = outcome.outcome === 'tesSUCCESS' ? 'filled' : 'failed';
        if (Number.isFinite(outcome.sequence)) {
          update.offerSequence = outcome.sequence;
        }
        update.validatedAt = now;
      }
    }

    await collection.updateOne({ orderId }, { $set: update });
    const updated = await collection.findOne({ orderId });

    res.json({
      success: true,
      order: updated,
      outcome: outcome || null,
    });
  } catch (error) {
    console.error('❌ dex/orders confirm failed', error);
    res.status(500).json({ error: 'Failed to confirm order' });
  }
});

app.post('/dex/orders/cancel', rateLimiters.dexOrders, async (req, res) => {
  const { orderId, address, offerSequence, returnUrl } = req.body || {};
  if (!orderId || !address) {
    return res.status(400).json({ error: 'Missing orderId or address' });
  }
  if (!isValidXrplAddress(address)) {
    return res.status(400).json({ error: 'Invalid XRPL address format' });
  }

  const xumm = getXummClient();
  if (!xumm) {
    return res.status(500).json({ error: 'XUMM not configured' });
  }

  try {
    const walletDb = await mongoClient.connectWallet();
    if (!walletDb) {
      return res.status(503).json({ error: 'Database unavailable' });
    }

    const collection = walletDb.collection(DEX_ORDERS_COLLECTION);
    const existing = await collection.findOne({ orderId, address });
    if (!existing) {
      return res.status(404).json({ error: 'Order not found' });
    }

    let resolvedOfferSequence = Number.isFinite(Number(offerSequence)) ? Number(offerSequence) : null;
    if (!resolvedOfferSequence && Number.isFinite(Number(existing.offerSequence))) {
      resolvedOfferSequence = Number(existing.offerSequence);
    }

    if (!resolvedOfferSequence && existing.txHash) {
      const outcome = await fetchTxOutcome(existing.txHash);
      if (Number.isFinite(outcome?.sequence)) {
        resolvedOfferSequence = outcome.sequence;
        await collection.updateOne(
          { orderId },
          { $set: { offerSequence: resolvedOfferSequence, updatedAt: new Date() } }
        );
      }
    }

    if (!resolvedOfferSequence) {
      return res.status(409).json({ error: 'Offer sequence unavailable for cancel' });
    }

    const txjson = {
      TransactionType: 'OfferCancel',
      Account: address,
      OfferSequence: resolvedOfferSequence,
    };

    const resolvedReturnUrl = resolveReturnUrl(returnUrl);
    const payload = await xumm.payload.create({
      txjson,
      options: {
        submit: true,
        return_url: {
          app: resolvedReturnUrl,
          web: resolvedReturnUrl,
        },
      },
      custom_meta: {
        identifier: `xcannes_order_cancel_${Date.now()}`,
        blob: {
          purpose: 'XCANNES DEX cancel order',
          orderId,
        },
      },
    });

    await collection.updateOne(
      { orderId },
      {
        $set: {
          status: 'cancel_pending',
          cancelUuid: payload.uuid,
          updatedAt: new Date(),
        },
      }
    );

    res.json({
      orderId,
      uuid: payload.uuid,
      qrUrl: payload.refs.qr_png,
      qrSvg: payload.refs.qr_svg,
      deepLink: payload.next.always,
      websocket: payload.refs.websocket_status,
      expiresIn: 300,
    });
  } catch (error) {
    console.error('❌ dex/orders cancel failed', error);
    res.status(500).json({ error: 'Failed to cancel order' });
  }
});

app.post('/dex/orders/cancel/confirm', rateLimiters.dexOrders, async (req, res) => {
  const { orderId, uuid } = req.body || {};
  if (!orderId || !uuid) {
    return res.status(400).json({ error: 'Missing orderId or uuid' });
  }

  const xumm = getXummClient();
  if (!xumm) {
    return res.status(500).json({ error: 'XUMM not configured' });
  }

  try {
    const walletDb = await mongoClient.connectWallet();
    if (!walletDb) {
      return res.status(503).json({ error: 'Database unavailable' });
    }

    const collection = walletDb.collection(DEX_ORDERS_COLLECTION);
    const existing = await collection.findOne({ orderId });
    if (!existing) {
      return res.status(404).json({ error: 'Order not found' });
    }
    if (existing.cancelUuid && existing.cancelUuid !== uuid) {
      return res.status(409).json({ error: 'UUID mismatch for cancel request' });
    }

    const payload = await xumm.payload.get(uuid);
    if (!payload?.meta?.signed) {
      return res.status(409).json({ error: 'Cancel not signed' });
    }

    const txHash = payload?.response?.txid || null;
    const now = new Date();
    const update = {
      status: 'cancel_submitted',
      cancelSignedAt: now,
      updatedAt: now,
      ...(txHash ? { cancelTxHash: txHash } : {}),
    };

    let outcome = null;
    if (txHash) {
      outcome = await fetchTxOutcome(txHash);
      if (outcome?.validated) {
        update.status = outcome.outcome === 'tesSUCCESS' ? 'cancelled' : 'cancel_failed';
        update.cancelValidatedAt = now;
      }
    }

    await collection.updateOne({ orderId }, { $set: update });
    const updated = await collection.findOne({ orderId });

    res.json({
      success: true,
      order: updated,
      outcome: outcome || null,
    });
  } catch (error) {
    console.error('❌ dex/orders cancel confirm failed', error);
    res.status(500).json({ error: 'Failed to confirm cancel' });
  }
});

app.get('/dex/orders', rateLimiters.dexOrders, async (req, res) => {
  const { address, pair, status, limit, cursor, refresh } = req.query || {};
  if (!address || !isValidXrplAddress(address)) {
    return res.status(400).json({ error: 'Invalid XRPL address format' });
  }

  const safeLimit = Number.isFinite(Number.parseInt(limit, 10))
    ? Math.min(Math.max(Number.parseInt(limit, 10), 1), 50)
    : 20;

  const filter = { address };
  if (pair) {
    filter.pair = normalizePairInput(pair);
  }
  if (status) {
    filter.status = String(status || '').trim();
  }

  if (cursor) {
    try {
      filter._id = { $lt: new ObjectId(String(cursor)) };
    } catch {
      return res.status(400).json({ error: 'Invalid cursor format' });
    }
  }

  try {
    const walletDb = await mongoClient.connectWallet();
    if (!walletDb) {
      return res.status(503).json({ error: 'Database unavailable' });
    }

    const collection = walletDb.collection(DEX_ORDERS_COLLECTION);
    const raw = await collection
      .find(filter)
      .sort({ _id: -1 })
      .limit(safeLimit + 1)
      .toArray();

    const hasMore = raw.length > safeLimit;
    const orders = hasMore ? raw.slice(0, safeLimit) : raw;
    const nextCursor = hasMore && orders.length > 0 ? String(orders[orders.length - 1]._id) : null;

    const shouldRefresh = String(refresh || '').trim() === '1';
    if (shouldRefresh) {
      for (const order of orders) {
        if (order.status === 'submitted' && order.txHash) {
          const outcome = await fetchTxOutcome(order.txHash);
          if (outcome?.validated) {
            await collection.updateOne(
              { orderId: order.orderId },
              {
                $set: {
                  status: outcome.outcome === 'tesSUCCESS' ? 'filled' : 'failed',
                  offerSequence: Number.isFinite(outcome.sequence) ? outcome.sequence : order.offerSequence || null,
                  validatedAt: new Date(),
                  updatedAt: new Date(),
                },
              }
            );
          }
        } else if (order.status === 'cancel_submitted' && order.cancelTxHash) {
          const outcome = await fetchTxOutcome(order.cancelTxHash);
          if (outcome?.validated) {
            await collection.updateOne(
              { orderId: order.orderId },
              {
                $set: {
                  status: outcome.outcome === 'tesSUCCESS' ? 'cancelled' : 'cancel_failed',
                  cancelValidatedAt: new Date(),
                  updatedAt: new Date(),
                },
              }
            );
          }
        }
      }
    }

    const refreshedOrders = shouldRefresh
      ? await collection
          .find(filter)
          .sort({ _id: -1 })
          .limit(safeLimit)
          .toArray()
      : orders;

    res.json({
      address,
      orders: refreshedOrders,
      hasMore,
      cursorNext: nextCursor,
    });
  } catch (error) {
    console.error('❌ dex/orders list failed', error);
    res.status(500).json({ error: 'Failed to fetch orders' });
  }
});

app.use((err, _req, res, _next) => {
  console.error('❌ API server error', err);
  res.status(500).json({ error: 'Internal server error' });
});

const server = app.listen(PORT, '0.0.0.0', () => {
  console.log(`✅ API Server lancé sur http://0.0.0.0:${PORT}`);
  console.log(`📡 Routes disponibles :`);
  console.log(`   GET /health`);
  console.log(`   GET /pairs`);
  console.log(`   POST /xumm/connect`);
  console.log(`   GET /xumm/check?uuid=...`);
  console.log(`   POST /xumm/sign`);
  console.log(`   GET /xumm/balance?address=rXXXX`);
});

process.on('SIGINT', () => {
  console.log('\n🛑 Arrêt du serveur API...');
  server.close(() => {
    console.log('✅ API Server arrêté');
    process.exit(0);
  });
});

// ===================================================================
// ❌ STABLE_SWAP_PAIRS et normalizeOrderbook SUPPRIMÉS
// Configuration pour /stable-swap/* qui n'est plus utilisé
// ===================================================================
