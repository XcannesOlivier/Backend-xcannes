require('dotenv').config({ path: require('path').resolve(__dirname, '../.env') });

const express = require('express');
const cors = require('cors');
const { XummSdk } = require('xumm-sdk');
const crypto = require('crypto');

const { xrplRequest, xrplRequestOnServer } = require('./xrplClient');
const {
  normalizeXrplCurrency,
  xrplDateToJsDate,
  parsePaymentForAddress,
  shouldTrackPayment,
} = require('./xrplPayments');
const {
  XCANNES_MEMO_TYPE,
  XCANNES_MEMO_FORMAT,
  XCANNES_MEMO_SCHEMAS,
} = require('../utils/xcannesMemoSchemas');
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
const MOONPAY_TAG_XRP_RAW = process.env.MOONPAY_TAG_XRP || process.env.MOONPAY_TAG;
const MOONPAY_TAG_RLUSD_RAW = process.env.MOONPAY_TAG_RLUSD;
const MOONPAY_TAG_XRP = Number.isFinite(Number.parseInt(MOONPAY_TAG_XRP_RAW, 10))
  ? Number.parseInt(MOONPAY_TAG_XRP_RAW, 10)
  : 589;
const MOONPAY_TAG_RLUSD = Number.isFinite(Number.parseInt(MOONPAY_TAG_RLUSD_RAW, 10))
  ? Number.parseInt(MOONPAY_TAG_RLUSD_RAW, 10)
  : 590;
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
const WALLET_ADDRESSES_COLLECTION = 'wallet_addresses';
const WALLET_ADDRESSES_INACTIVE_TTL_MS = resolveTtlEnv(
  'WALLET_ADDRESSES_INACTIVE_TTL_MS',
  48 * 60 * 60 * 1000
);
const WALLET_ADDRESSES_CLEANUP_INTERVAL_MS = resolveTtlEnv(
  'WALLET_ADDRESSES_CLEANUP_INTERVAL_MS',
  60 * 60 * 1000
);

function cleanupXummTickets(now = Date.now()) {
  if (xummTicketStore.size === 0) return;
  for (const [key, entry] of xummTicketStore.entries()) {
    if (!entry || now - entry.createdAt > XUMM_TICKET_TTL_MS) {
      xummTicketStore.delete(key);
    }
  }
}

let walletAddressesCleanupRunning = false;
async function cleanupInactiveWalletAddresses(now = Date.now()) {
  if (WALLET_ADDRESSES_INACTIVE_TTL_MS <= 0) return;
  if (walletAddressesCleanupRunning) return;
  walletAddressesCleanupRunning = true;
  try {
    const walletDb = await mongoClient.connectWallet();
    if (!walletDb) return;
    const cutoff = new Date(now - WALLET_ADDRESSES_INACTIVE_TTL_MS);
    const result = await walletDb.collection(WALLET_ADDRESSES_COLLECTION).deleteMany({
      lastSeenAt: { $lt: cutoff },
      isActive: { $ne: true },
    });
    if (result?.deletedCount) {
      console.log(`🧹 wallet_addresses purgés: ${result.deletedCount}`);
    }
  } catch (error) {
    console.warn('⚠️ wallet_addresses cleanup failed', error?.message || error);
  } finally {
    walletAddressesCleanupRunning = false;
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

// WALLET_ADDRESSES_COLLECTION already defined above.

const { buildCurrencyStatement } = require('./walletStatement');
const {
  extractXcannesMemoEntries,
  replayWalletTransactions,
  replayWalletTransactionsDetailed,
} = require('./walletOnchainReplay');

function parseXrplMarkerParam(value) {
  if (!value) return null;
  try {
    return JSON.parse(value);
  } catch {
    return String(value);
  }
}

const WALLET_HISTORY_MONTHS = 13;
const WALLET_REPLAY_FULL_MAX_PAGES = 300;
const WALLET_REPLAY_FULL_MAX_LIMIT = 60000;

function computeDateMonthsAgo(months) {
  const date = new Date();
  const safeMonths = Number.isFinite(Number(months)) ? Number(months) : 0;
  if (safeMonths > 0) {
    date.setMonth(date.getMonth() - safeMonths);
  }
  return date;
}

function formatReplayDate(value) {
  if (!(value instanceof Date)) return null;
  const ts = value.getTime();
  return Number.isFinite(ts) ? value.toISOString() : null;
}

function buildMonthKeyUtc(date) {
  if (!(date instanceof Date)) return null;
  const year = date.getUTCFullYear();
  const month = date.getUTCMonth() + 1;
  if (!Number.isFinite(year) || !Number.isFinite(month)) return null;
  return `${year}-${String(month).padStart(2, '0')}`;
}

function buildStatementMonths({ sinceDate, untilDate }) {
  if (!(sinceDate instanceof Date) || !(untilDate instanceof Date)) return [];
  const start = new Date(Date.UTC(sinceDate.getUTCFullYear(), sinceDate.getUTCMonth(), 1));
  const end = new Date(Date.UTC(untilDate.getUTCFullYear(), untilDate.getUTCMonth(), 1));
  if (!Number.isFinite(start.getTime()) || !Number.isFinite(end.getTime())) return [];

  const months = [];
  const maxMonths = 240;
  let cursor = end;
  while (cursor >= start && months.length < maxMonths) {
    const key = buildMonthKeyUtc(cursor);
    if (key) months.push(key);
    cursor = new Date(Date.UTC(cursor.getUTCFullYear(), cursor.getUTCMonth() - 1, 1));
  }
  return months;
}

function parseBooleanParam(value, defaultValue = true) {
  if (value == null || value === '') return defaultValue;
  const normalized = String(value).trim().toLowerCase();
  if (['true', '1', 'yes', 'y', 'on'].includes(normalized)) return true;
  if (['false', '0', 'no', 'n', 'off'].includes(normalized)) return false;
  return defaultValue;
}

function buildReplayMeta({
  collectedCount,
  pagesUsed,
  nextMarker,
  safeLimit,
  safeMaxPages,
  anchorPartial,
  fallbackSkipped,
  fullReplayUsed,
  sinceUsed,
} = {}) {
  const markerExists = Boolean(nextMarker);
  const limitReached =
    Number.isFinite(safeLimit) && Number.isFinite(collectedCount)
      ? collectedCount >= safeLimit && markerExists
      : false;
  const maxPagesReached =
    Number.isFinite(safeMaxPages) && Number.isFinite(pagesUsed)
      ? pagesUsed >= safeMaxPages && markerExists
      : false;

  const partialReasons = [];
  if (anchorPartial) partialReasons.push('missing_anchor');
  if (limitReached) partialReasons.push('limit_reached');
  if (maxPagesReached) partialReasons.push('maxPages_reached');
  if (fallbackSkipped) partialReasons.push('full_replay_skipped');

  return {
    statePartial: partialReasons.length > 0,
    partialReasons,
    fullReplayUsed: Boolean(fullReplayUsed),
    pagesUsed: Number.isFinite(pagesUsed) ? pagesUsed : 0,
    maxPages: Number.isFinite(safeMaxPages) ? safeMaxPages : null,
    limit: Number.isFinite(safeLimit) ? safeLimit : null,
    sinceUsed: formatReplayDate(sinceUsed),
  };
}

async function collectRlusdMemoTransactions({
  address,
  limit,
  marker,
  maxPages,
  sinceDate,
  fallbackLimit = 200,
  fallbackMaxPages = 5,
  maxLimit = 1000,
  maxPageLimit = 10,
  includeRaw = false,
} = {}) {
  const parsedLimit = Number.parseInt(limit, 10);
  const safeLimit = Number.isFinite(parsedLimit)
    ? Math.min(Math.max(parsedLimit, 1), maxLimit)
    : Math.min(Math.max(fallbackLimit, 1), maxLimit);

  const parsedPages = Number.parseInt(maxPages, 10);
  const safeMaxPages = Number.isFinite(parsedPages)
    ? Math.min(Math.max(parsedPages, 1), maxPageLimit)
    : Math.min(Math.max(fallbackMaxPages, 1), maxPageLimit);

  const collected = [];
  let nextMarker = parseXrplMarkerParam(marker);
  let pagesUsed = 0;
  let stopEarly = false;

  while (collected.length < safeLimit && pagesUsed < safeMaxPages) {
    const pageLimit = Math.min(200, safeLimit - collected.length);
    const response = await xrplRequestOnServer(XRPL_NETWORK, {
      command: 'account_tx',
      account: address,
      ledger_index_min: -1,
      ledger_index_max: -1,
      limit: pageLimit,
      marker: nextMarker || undefined,
      binary: false,
      forward: false,
    });

    const txs = Array.isArray(response?.result?.transactions)
      ? response.result.transactions
      : [];

    for (const entry of txs) {
      const payment = parsePaymentForAddress(entry, address);
      if (!payment) continue;
      const createdAt = payment.createdAt instanceof Date
        ? payment.createdAt
        : payment.createdAt
        ? new Date(payment.createdAt)
        : null;
      if (sinceDate && createdAt && createdAt < sinceDate) {
        stopEarly = true;
        break;
      }
      if (payment.currencyCode !== 'RLUSD') continue;
      if (RLUSD_ISSUER && payment.issuer !== RLUSD_ISSUER) continue;
      const hasMemos = Array.isArray(payment.memos) && payment.memos.length > 0;
      const hasMoonpayTag =
        Number.isFinite(MOONPAY_TAG_RLUSD) &&
        Number.isFinite(payment.destinationTag) &&
        payment.destinationTag === MOONPAY_TAG_RLUSD;
      if (!hasMemos && !hasMoonpayTag) continue;

      collected.push({
        txHash: payment.txHash,
        ledgerIndex: payment.ledgerIndex,
        memos: payment.memos,
        direction: payment.direction,
        createdAt: payment.createdAt || null,
        amountRlusd: Number.isFinite(payment.value) ? payment.value : null,
        destinationTag: payment.destinationTag ?? null,
        moonpayTag: hasMoonpayTag,
        ...(includeRaw
          ? {
              rawTx: entry?.tx || null,
              rawMeta: entry?.meta || null,
            }
          : {}),
      });

      if (collected.length >= safeLimit) break;
    }

    pagesUsed += 1;
    nextMarker = response?.result?.marker || null;
    if (stopEarly || !nextMarker || txs.length === 0) break;
  }

  if (stopEarly) {
    nextMarker = null;
  }

  return {
    collected,
    pagesUsed,
    nextMarker,
    safeLimit,
    safeMaxPages,
  };
}

async function collectRlusdMemoTransactionsFull({ address, limit, maxPages, includeRaw = false } = {}) {
  return collectRlusdMemoTransactions({
    address,
    limit: limit ?? WALLET_REPLAY_FULL_MAX_LIMIT,
    marker: null,
    maxPages: maxPages ?? WALLET_REPLAY_FULL_MAX_PAGES,
    sinceDate: null,
    fallbackLimit: WALLET_REPLAY_FULL_MAX_LIMIT,
    fallbackMaxPages: WALLET_REPLAY_FULL_MAX_PAGES,
    maxLimit: WALLET_REPLAY_FULL_MAX_LIMIT,
    maxPageLimit: WALLET_REPLAY_FULL_MAX_PAGES,
    includeRaw,
  });
}

function hasXcannesMemo(memos) {
  const entries = extractXcannesMemoEntries(memos, { allowLegacySchema: true });
  return Array.isArray(entries) && entries.length > 0;
}

function parseTrustlineEvent(entry, { currencyCode, issuer } = {}) {
  const tx = entry?.tx || {};
  if (tx.TransactionType !== 'TrustSet') return null;
  const limit = tx.LimitAmount || null;
  if (!limit || typeof limit !== 'object') return null;
  const limitCurrency = normalizeXrplCurrency(limit.currency);
  if (!limitCurrency || limitCurrency !== currencyCode) return null;
  const limitIssuer = String(limit.issuer || '').trim();
  if (issuer && limitIssuer !== issuer) return null;
  const limitValue = Number.parseFloat(limit.value);
  const action = Number.isFinite(limitValue) && limitValue <= 0 ? 'remove' : 'add';
  const createdAt = xrplDateToJsDate(tx.date) || null;
  const ledgerIndex = Number.parseInt(tx.ledger_index, 10);
  const txHash = String(tx.hash || '').trim();
  if (txHash && entry?.validated === false) return null;
  return {
    kind: action === 'remove' ? 'XRPL_TRUSTLINE_REMOVE' : 'XRPL_TRUSTLINE_ADD',
    currencyCode: limitCurrency,
    issuer: limitIssuer || null,
    createdAt,
    ledgerIndex: Number.isFinite(ledgerIndex) ? ledgerIndex : null,
    txHash: txHash || null,
  };
}

async function collectExternalCurrencyMovements({
  address,
  currencyCode,
  sinceDate,
  limit,
  maxPages,
  marker,
  fallbackLimit = 100,
  fallbackMaxPages = 5,
  maxLimit = 200,
  maxPageLimit = 10,
} = {}) {
  const normalizedCurrency = normalizeCurrencyCode(currencyCode);
  if (!normalizedCurrency) return [];

  const parsedLimit = Number.parseInt(limit, 10);
  const safeLimit = Number.isFinite(parsedLimit)
    ? Math.min(Math.max(parsedLimit, 1), maxLimit)
    : Math.min(Math.max(fallbackLimit, 1), maxLimit);

  const parsedPages = Number.parseInt(maxPages, 10);
  const safeMaxPages = Number.isFinite(parsedPages)
    ? Math.min(Math.max(parsedPages, 1), maxPageLimit)
    : Math.min(Math.max(fallbackMaxPages, 1), maxPageLimit);

  const movements = [];
  let nextMarker = parseXrplMarkerParam(marker);
  let pagesUsed = 0;
  let stopEarly = false;

  while (movements.length < safeLimit && pagesUsed < safeMaxPages) {
    const pageLimit = Math.min(200, safeLimit - movements.length);
    const response = await xrplRequestOnServer(XRPL_NETWORK, {
      command: 'account_tx',
      account: address,
      ledger_index_min: -1,
      ledger_index_max: -1,
      limit: pageLimit,
      marker: nextMarker || undefined,
      binary: false,
      forward: false,
    });

    const entries = Array.isArray(response?.result?.transactions)
      ? response.result.transactions
      : [];
    const responseMarker = response?.result?.marker || null;

    if (entries.length === 0) {
      nextMarker = null;
      break;
    }

    for (const entry of entries) {
      const tx = entry?.tx || {};
      const txType = String(tx.TransactionType || '').trim();

      if (txType === 'Payment') {
        const parsed = parsePaymentForAddress(entry, address);
        if (!parsed || !parsed.validated || !parsed.txHash) continue;
        if (!shouldTrackPayment(parsed, { rlusdIssuer: RLUSD_ISSUER, xcsIssuer: XCS_ISSUER })) continue;
        if (parsed.currencyCode !== normalizedCurrency) continue;
        if (hasXcannesMemo(parsed.memos)) continue;
        if (
          normalizedCurrency === 'RLUSD' &&
          Number.isFinite(MOONPAY_TAG_RLUSD) &&
          Number.isFinite(parsed.destinationTag) &&
          parsed.destinationTag === MOONPAY_TAG_RLUSD
        ) {
          continue;
        }

        const createdAt = parsed.createdAt ? new Date(parsed.createdAt) : null;
        if (sinceDate && createdAt && createdAt < sinceDate) {
          stopEarly = true;
          break;
        }

        const direction = parsed.direction === 'receive' ? 'receive' : 'send';
        movements.push({
          kind: direction === 'receive' ? 'XRPL_PAYMENT_IN' : 'XRPL_PAYMENT_OUT',
          fromCurrencyCode: direction === 'receive' ? 'EXTERNAL' : normalizedCurrency,
          toCurrencyCode: direction === 'receive' ? normalizedCurrency : 'EXTERNAL',
          amountRlusd: Number.isFinite(parsed.value) ? parsed.value : null,
          createdAt,
          ledgerIndex: parsed.ledgerIndex,
          txHash: parsed.txHash,
          counterparty: parsed.counterparty || null,
          direction,
        });
        if (movements.length >= safeLimit) break;
        continue;
      }

      if (txType === 'TrustSet') {
        if (normalizedCurrency !== 'XRP') continue;
        const trustlineTargets = [
          { currencyCode: 'RLUSD', issuer: RLUSD_ISSUER },
          { currencyCode: 'XCS', issuer: XCS_ISSUER },
        ];

        for (const target of trustlineTargets) {
          const trustline = parseTrustlineEvent(entry, {
            currencyCode: target.currencyCode,
            issuer: target.issuer,
          });
          if (!trustline) continue;
          const createdAt = trustline.createdAt ? new Date(trustline.createdAt) : null;
          if (sinceDate && createdAt && createdAt < sinceDate) {
            stopEarly = true;
            break;
          }

          movements.push({
            kind: trustline.kind,
            fromCurrencyCode: normalizedCurrency,
            toCurrencyCode: normalizedCurrency,
            trustlineCurrencyCode: trustline.currencyCode,
            amountRlusd: 0,
            createdAt,
            ledgerIndex: trustline.ledgerIndex,
            txHash: trustline.txHash,
            counterparty: null,
            includeInTransactions: true,
          });
          if (movements.length >= safeLimit) break;
          break;
        }
        if (stopEarly || movements.length >= safeLimit) break;
      }
    }

    pagesUsed += 1;
    nextMarker = responseMarker;

    if (stopEarly || movements.length >= safeLimit || !nextMarker) {
      break;
    }
  }

  return movements;
}

async function buildOnchainReplayPayload({
  address,
  limit,
  marker,
  maxPages,
  currencyCode,
  sinceDate,
  includeReplayMeta = false,
  allowFullReplay = true,
  forceFullReplay = false,
  includeRaw = false,
} = {}) {
  const normalizedCurrency = currencyCode ? normalizeCurrencyCode(currencyCode) : null;
  const resolvedSinceDate = sinceDate || computeDateMonthsAgo(WALLET_HISTORY_MONTHS);

  const accountLines = await xrplRequestOnServer(XRPL_NETWORK, {
    command: 'account_lines',
    account: address,
    ledger_index: 'validated',
  });

  const rlusdOnChain = extractRlusdBalanceFromAccountLines(accountLines?.result?.lines, {
    issuer: RLUSD_ISSUER,
    currencyCode: 'RLUSD',
  });
  const xcsOnChain = extractRlusdBalanceFromAccountLines(accountLines?.result?.lines, {
    issuer: XCS_ISSUER,
    currencyCode: 'XCS',
  });
  let xrpOnChain = null;
  if (normalizedCurrency === 'XRP') {
    try {
      const accountInfo = await xrplRequestOnServer(XRPL_NETWORK, {
        command: 'account_info',
        account: address,
        ledger_index: 'validated',
      });
      const drops = Number.parseFloat(accountInfo?.result?.account_data?.Balance);
      xrpOnChain = Number.isFinite(drops) ? drops / 1_000_000 : null;
    } catch {
      xrpOnChain = null;
    }
  }

  const {
    collected,
    pagesUsed,
    nextMarker,
    safeLimit,
    safeMaxPages,
  } = await collectRlusdMemoTransactions({
    address,
    limit,
    marker,
    maxPages,
    sinceDate: resolvedSinceDate,
    fallbackLimit: 200,
    fallbackMaxPages: 5,
    includeRaw,
  });

  const { state, movements } = replayWalletTransactionsDetailed(collected, {
    rlusdOnChain,
    anchorMode: true,
  });
  let effectiveState = state;
  let replayMeta = buildReplayMeta({
    collectedCount: collected.length,
    pagesUsed,
    nextMarker,
    safeLimit,
    safeMaxPages,
    anchorPartial: Boolean(state?.partial),
    fullReplayUsed: false,
    sinceUsed: resolvedSinceDate,
  });
  const missingRequestedLine =
    normalizedCurrency && !state.lines.has(normalizedCurrency);
  const needsFullReplay =
    Boolean(forceFullReplay) ||
    state?.partial ||
    (resolvedSinceDate && collected.length === 0) ||
    missingRequestedLine;
  let rawTransactions = includeRaw ? collected : null;
  if (needsFullReplay && allowFullReplay) {
    const fullCollected = await collectRlusdMemoTransactionsFull({ address, includeRaw });
    effectiveState = replayWalletTransactions(fullCollected?.collected || [], { rlusdOnChain });
    rawTransactions = includeRaw ? fullCollected?.collected || [] : null;
    replayMeta = buildReplayMeta({
      collectedCount: fullCollected?.collected?.length ?? 0,
      pagesUsed: fullCollected?.pagesUsed ?? 0,
      nextMarker: fullCollected?.nextMarker ?? null,
      safeLimit: fullCollected?.safeLimit ?? null,
      safeMaxPages: fullCollected?.safeMaxPages ?? null,
      anchorPartial: false,
      fullReplayUsed: true,
      sinceUsed: null,
    });
  } else if (needsFullReplay && !allowFullReplay) {
    replayMeta = buildReplayMeta({
      collectedCount: collected.length,
      pagesUsed,
      nextMarker,
      safeLimit,
      safeMaxPages,
      anchorPartial: Boolean(state?.partial),
      fallbackSkipped: true,
      fullReplayUsed: false,
      sinceUsed: resolvedSinceDate,
    });
  }

  const sortMovementsDesc = (list) => {
    const sorted = Array.isArray(list) ? list.slice() : [];
    sorted.sort((a, b) => {
      const left = Number.isFinite(a?.ledgerIndex) ? a.ledgerIndex : -Infinity;
      const right = Number.isFinite(b?.ledgerIndex) ? b.ledgerIndex : -Infinity;
      if (left !== right) return right - left;
      const leftDate = a?.createdAt ? new Date(a.createdAt).getTime() : 0;
      const rightDate = b?.createdAt ? new Date(b.createdAt).getTime() : 0;
      if (leftDate !== rightDate) return rightDate - leftDate;
      return String(b?.txHash || '').localeCompare(String(a?.txHash || ''));
    });
    return sorted;
  };

  const lines = Array.from(effectiveState.lines.entries()).map(([code, line]) => ({
    currencyCode: code,
    active: Boolean(line?.active),
    allocatedRlusd: Number.parseFloat(line?.allocatedRlusd ?? 0) || 0,
    lastLedgerIndex: line?.lastLedgerIndex ?? null,
    lastTxHash: line?.lastTxHash ?? null,
  }));

  const markerValue = nextMarker || null;
  const cursorNext = markerValue
    ? typeof markerValue === 'string'
      ? markerValue
      : JSON.stringify(markerValue)
    : null;
  const hasMore = Boolean(cursorNext);

  let hasCurrencyLine = null;
  let currentAllocatedRlusd = null;
  let statementMovements = null;
  let statementTransactions = null;
  let balanceAfterRlusdNext = null;
  let statementMonths = null;
  if (normalizedCurrency) {
    const line = effectiveState.lines.get(normalizedCurrency);
    hasCurrencyLine = Boolean(line);
    const value = Number.parseFloat(line?.allocatedRlusd ?? 0);
    currentAllocatedRlusd = Number.isFinite(value) ? value : 0;

    const filteredMovements = (movements || []).filter((movement) => {
      const from = normalizeCurrencyCode(movement?.fromCurrencyCode);
      const to = normalizeCurrencyCode(movement?.toCurrencyCode);
      return from === normalizedCurrency || to === normalizedCurrency;
    });

    let externalMovements = [];
    if (normalizedCurrency === 'XRP' || normalizedCurrency === 'RLUSD' || normalizedCurrency === 'XCS') {
      const useFullExternal = Boolean(includeRaw || forceFullReplay);
      externalMovements = await collectExternalCurrencyMovements({
        address,
        currencyCode: normalizedCurrency,
        sinceDate: resolvedSinceDate,
        limit,
        maxPages,
        marker,
        fallbackLimit: useFullExternal ? 1000 : 100,
        fallbackMaxPages: useFullExternal ? 50 : 5,
        maxLimit: useFullExternal ? 1000 : 200,
        maxPageLimit: useFullExternal ? 50 : 10,
      });
      if (normalizedCurrency === 'RLUSD') {
        const deficit = Number(effectiveState?.invariants?.excessAllocatedRlusd ?? 0);
        const adjustmentRequired = Number.isFinite(deficit) && deficit > 1e-9;
        if (adjustmentRequired) {
          externalMovements = externalMovements.map((movement) => ({
            ...movement,
            adjustmentRequired: true,
            adjustmentDeficitRlusd: deficit,
          }));
        }
      }
    }

    const combinedMovements = sortMovementsDesc([
      ...(filteredMovements || []),
      ...(externalMovements || []),
    ]);

    const poolRlusd = Number(effectiveState?.invariants?.poolRlusd ?? NaN);
    let currentBalanceForStatement = currentAllocatedRlusd;
    if (normalizedCurrency === 'RLUSD' && Number.isFinite(poolRlusd)) {
      currentBalanceForStatement = poolRlusd;
    } else if (normalizedCurrency === 'XRP' && Number.isFinite(xrpOnChain)) {
      currentBalanceForStatement = xrpOnChain;
    } else if (normalizedCurrency === 'XCS' && Number.isFinite(xcsOnChain)) {
      currentBalanceForStatement = xcsOnChain;
    }

    const statement = buildCurrencyStatement({
      currencyCode: normalizedCurrency,
      currentBalanceRlusd: currentBalanceForStatement,
      movements: combinedMovements,
    });

    statementMovements = statement.movements || [];
    statementTransactions = statement.transactions || [];
    statementMonths = buildStatementMonths({
      sinceDate: resolvedSinceDate,
      untilDate: new Date(),
    });
    balanceAfterRlusdNext =
      hasMore && statementMovements.length > 0
        ? Number.parseFloat(statementMovements[statementMovements.length - 1]?.balanceBeforeRlusd ?? 0) || 0
        : null;
  }

  return {
    address,
    currencyCode: normalizedCurrency,
    hasCurrencyLine,
    currentAllocatedRlusd,
    rlusdOnChain,
    txCount: collected.length,
    pagesUsed,
    markerNext: cursorNext,
    hasMore,
    cursorNext,
    walletLabel: effectiveState.walletLabel,
    totalConversionFeesRlusd: effectiveState.totalConversionFeesRlusd || 0,
    invariants: effectiveState.invariants || null,
    lines,
    movements: normalizedCurrency ? statementMovements : sortMovementsDesc(movements || []),
    transactions: normalizedCurrency ? statementTransactions : undefined,
    statementMonths: normalizedCurrency ? statementMonths : undefined,
    rawTransactions: includeRaw ? rawTransactions || [] : undefined,
    balanceAfterRlusdNext,
    replayMeta: includeReplayMeta ? replayMeta : undefined,
  };
}

async function buildOnchainCurrencyLinesPayload({
  address,
  includeInactive = false,
  limit,
  marker,
  maxPages,
  sinceDate,
  allowFullReplay = true,
} = {}) {
  const accountLines = await xrplRequestOnServer(XRPL_NETWORK, {
    command: 'account_lines',
    account: address,
    ledger_index: 'validated',
  });

  const rlusdOnChain = extractRlusdBalanceFromAccountLines(accountLines?.result?.lines, {
    issuer: RLUSD_ISSUER,
    currencyCode: 'RLUSD',
  });

  const resolvedSinceDate = sinceDate || computeDateMonthsAgo(WALLET_HISTORY_MONTHS);
  const { collected } = await collectRlusdMemoTransactions({
    address,
    limit,
    marker,
    maxPages,
    sinceDate: resolvedSinceDate,
    fallbackLimit: 200,
    fallbackMaxPages: 5,
  });
  let effectiveState = replayWalletTransactions(collected, { rlusdOnChain, anchorMode: true });
  const needsFullReplay =
    (resolvedSinceDate && collected.length === 0) || effectiveState?.partial;
  if (needsFullReplay && allowFullReplay) {
    const fullCollected = await collectRlusdMemoTransactionsFull({ address, maxPages });
    effectiveState = replayWalletTransactions(fullCollected?.collected || [], { rlusdOnChain });
  }

  const allLines = Array.from(effectiveState.lines.entries()).map(([code, line]) => ({
    currencyCode: code,
    active: Boolean(line?.active),
    allocatedRlusd: Number.parseFloat(line?.allocatedRlusd ?? 0) || 0,
    lastLedgerIndex: line?.lastLedgerIndex ?? null,
    lastTxHash: line?.lastTxHash ?? null,
  }));

  const lines = (includeInactive ? allLines : allLines.filter((line) => line.active !== false))
    .sort((a, b) => a.currencyCode.localeCompare(b.currencyCode));

  const summary = computeCurrencyLineSummary({
    rlusdOnChain,
    currencyLines: lines,
    feeRlusd: effectiveState.totalConversionFeesRlusd || 0,
  });

  return {
    address,
    ...summary,
    lines,
  };
}

function enforceOnchainInvariant(payload, res, { action } = {}) {
  const rlusdOnChain = Number(payload?.rlusdOnChain);
  if (!Number.isFinite(rlusdOnChain)) {
    res.status(503).json({
      error: 'Unable to verify on-chain RLUSD balance',
      action: action || null,
    });
    return false;
  }

  const excessAllocated = Number(payload?.excessAllocatedRlusd ?? 0);
  if (Number.isFinite(excessAllocated) && excessAllocated > 1e-9) {
    res.status(409).json({
      error: 'On-chain invariant violated',
      message: 'totalAllocatedRlusd exceeds rlusdOnChain',
      action: action || null,
      rlusdOnChain: payload?.rlusdOnChain ?? null,
      totalAllocatedRlusd: Number(payload?.totalAllocatedRlusd ?? 0),
      excessAllocatedRlusd: excessAllocated,
    });
    return false;
  }

  return true;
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
const DEFAULT_XCANNES_ACTIVATION_WALLET_ADDRESS = 'rGt44i8APV6KMLCCkuaJpY19RVkj2JhnHC';
const XCANNES_ACTIVATION_WALLET_ADDRESS = (
  process.env.XCANNES_ACTIVATION_WALLET_ADDRESS ||
  process.env.NEXT_PUBLIC_XCANNES_ACTIVATION_WALLET_ADDRESS ||
  process.env.XCANNES_SPREAD_WALLET_ADDRESS ||
  process.env.NEXT_PUBLIC_XCANNES_SPREAD_WALLET_ADDRESS ||
  DEFAULT_XCANNES_ACTIVATION_WALLET_ADDRESS
)
  .trim();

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

app.get('/wallet/memo-schemas', rateLimiters.walletCurrencyLines, (_req, res) => {
  res.json({
    type: XCANNES_MEMO_TYPE,
    format: XCANNES_MEMO_FORMAT,
    schemas: XCANNES_MEMO_SCHEMAS,
    updatedAt: new Date().toISOString(),
  });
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
    const allowFullReplay = parseBooleanParam(req.query?.allowFullReplay, true);
    const sinceDate = computeDateMonthsAgo(WALLET_HISTORY_MONTHS);
    const { collected } = await collectRlusdMemoTransactions({
      address,
      limit: req.query?.limit,
      marker: req.query?.marker,
      maxPages: req.query?.maxPages,
      sinceDate,
      fallbackLimit: 200,
      fallbackMaxPages: 5,
    });

    let state = replayWalletTransactions(collected);
    if (!state?.walletLabel && allowFullReplay) {
      const fullCollected = await collectRlusdMemoTransactionsFull({ address });
      state = replayWalletTransactions(fullCollected?.collected || []);
    }
    const ledgerIndex = Number(state?.walletLabelLedgerIndex);

    res.json({
      address,
      label: state?.walletLabel || '',
      labelTxHash: state?.walletLabelTxHash || null,
      labelLedgerIndex: Number.isFinite(ledgerIndex) ? ledgerIndex : null,
      labelUpdatedAt: state?.walletLabelUpdatedAt || null,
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
    const includeInactive =
      String(req.query.includeInactive || '').trim().toLowerCase() === 'true';
    const allowFullReplay = parseBooleanParam(req.query?.allowFullReplay, true);
    const payload = await buildOnchainCurrencyLinesPayload({
      address,
      includeInactive,
      limit: req.query?.limit,
      marker: req.query?.marker,
      maxPages: req.query?.maxPages,
      allowFullReplay,
    });
    res.json(payload);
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
    const payload = await buildOnchainCurrencyLinesPayload({
      address,
      includeInactive: true,
      limit: req.query?.limit,
      marker: req.query?.marker,
      maxPages: req.query?.maxPages,
    });
    if (!enforceOnchainInvariant(payload, res, { action: 'wallet:currency-lines:upsert' })) {
      return;
    }

    res.json({
      success: true,
      address,
      currencyCode: normalizedCurrency,
      ...payload,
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
    const payload = await buildOnchainCurrencyLinesPayload({
      address,
      includeInactive: true,
      limit: req.query?.limit,
      marker: req.query?.marker,
      maxPages: req.query?.maxPages,
    });
    if (!enforceOnchainInvariant(payload, res, { action: 'wallet:convert' })) {
      return;
    }

    const epsilon = 1e-9;
    const linesByCurrency = new Map(
      (payload?.lines || []).map((line) => [String(line?.currencyCode || '').toUpperCase(), line])
    );

    if (fromCurrency === 'RLUSD') {
      const unallocated = Number(payload?.unallocatedRlusd);
      if (Number.isFinite(unallocated) && unallocated + epsilon < amount) {
        return res.status(409).json({
          error: 'Insufficient unallocated RLUSD to allocate',
          rlusdOnChain: payload?.rlusdOnChain ?? null,
          totalAllocatedRlusd: Number(payload?.totalAllocatedRlusd ?? 0),
          unallocatedRlusd: unallocated,
          totalFeesRlusd: payload?.totalFeesRlusd ?? null,
          requestedAmountRlusd: amount,
          excessRequestedRlusd: amount - unallocated,
        });
      }
    } else {
      const line = linesByCurrency.get(fromCurrency);
      if (!line || line.active === false) {
        return res.status(409).json({ error: 'Source currency line is not active' });
      }
      const available = Number(line?.allocatedRlusd ?? 0);
      if (Number.isFinite(available) && available + epsilon < amount) {
        return res.status(409).json({
          error: 'Insufficient allocated RLUSD in fromCurrencyCode',
          fromCurrencyCode: fromCurrency,
          availableAllocatedRlusd: available,
          requestedAmountRlusd: amount,
        });
      }
    }

    if (toCurrency !== 'RLUSD') {
      const line = linesByCurrency.get(toCurrency);
      if (!line || line.active === false) {
        return res.status(409).json({ error: 'Target currency line is not active' });
      }
    }

    return res.json({
      success: true,
      address,
      fromCurrencyCode: fromCurrency,
      toCurrencyCode: toCurrency,
      amountRlusd: amount,
      ...payload,
    });
  } catch (error) {
    console.error('❌ wallet/convert POST failed', error);
    res.status(500).json({ error: 'Failed to convert wallet allocations' });
  }
});

app.get('/wallet/statement', rateLimiters.walletCurrencyLines, requireWalletSession, async (req, res) => {
  const { address, currencyCode, limit, cursor } = req.query || {};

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

  try {
    const allowFullReplay = parseBooleanParam(req.query?.allowFullReplay, true);
    const forceFullReplay = parseBooleanParam(req.query?.forceFullReplay, false);
    const includeRaw = parseBooleanParam(req.query?.includeRaw, false);
    const sinceDate = computeDateMonthsAgo(WALLET_HISTORY_MONTHS);
    const payload = await buildOnchainReplayPayload({
      address,
      currencyCode: normalizedCurrency,
      limit,
      marker: req.query?.marker ?? cursor,
      maxPages: req.query?.maxPages,
      sinceDate,
      includeReplayMeta: true,
      allowFullReplay,
      forceFullReplay,
      includeRaw,
    });
    return res.json({ source: 'onchain', ...payload });
  } catch (error) {
    console.error('❌ wallet/statement GET failed', error);
    res.status(500).json({ error: 'Failed to fetch wallet statement' });
  }
});

app.get('/wallet/onchain/replay', rateLimiters.walletCurrencyLines, requireWalletSession, async (req, res) => {
  const { address, limit, marker, maxPages } = req.query || {};

  try {
    const allowFullReplay = parseBooleanParam(req.query?.allowFullReplay, true);
    const forceFullReplay = parseBooleanParam(req.query?.forceFullReplay, false);
    const includeRaw = parseBooleanParam(req.query?.includeRaw, false);
    const payload = await buildOnchainReplayPayload({
      address,
      limit,
      marker,
      maxPages,
      currencyCode: null,
      allowFullReplay,
      forceFullReplay,
      includeRaw,
    });
    res.json(payload);
  } catch (error) {
    console.error('❌ wallet/onchain/replay GET failed', error);
    res.status(500).json({ error: 'Failed to replay wallet on-chain history' });
  }
});

app.get('/wallet/xrpl/payments', rateLimiters.walletCurrencyLines, requireWalletSession, async (req, res) => {
  const { address, currencyCode, direction, limit, cursor, marker, days, since, maxPages } = req.query || {};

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
  const safeLimit = Number.isFinite(parsedLimit) ? Math.min(Math.max(parsedLimit, 1), 200) : 100;

  const parsedPages = Number.parseInt(maxPages, 10);
  const safeMaxPages = Number.isFinite(parsedPages) ? Math.min(Math.max(parsedPages, 1), 10) : 5;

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
  if (!sinceDate) {
    sinceDate = computeDateMonthsAgo(WALLET_HISTORY_MONTHS);
  }

  try {
    const payments = [];
    let nextMarker = parseXrplMarkerParam(marker ?? cursor);
    let pagesUsed = 0;
    let stopEarly = false;

    while (payments.length < safeLimit && pagesUsed < safeMaxPages) {
      const pageLimit = Math.min(200, safeLimit - payments.length);
      const response = await xrplRequestOnServer(XRPL_NETWORK, {
        command: 'account_tx',
        account: address,
        ledger_index_min: -1,
        ledger_index_max: -1,
        limit: pageLimit,
        marker: nextMarker || undefined,
        binary: false,
        forward: false,
      });

      const entries = Array.isArray(response?.result?.transactions)
        ? response.result.transactions
        : [];
      const responseMarker = response?.result?.marker || null;

      if (entries.length === 0) {
        nextMarker = null;
        break;
      }

      for (const entry of entries) {
        const parsed = parsePaymentForAddress(entry, address);
        if (!parsed) continue;
        if (!parsed.validated) continue;
        if (!parsed.txHash) continue;
        if (!shouldTrackPayment(parsed, { rlusdIssuer: RLUSD_ISSUER, xcsIssuer: XCS_ISSUER })) continue;

        if (normalizedCurrency && parsed.currencyCode !== normalizedCurrency) continue;
        if (normalizedDirection && parsed.direction !== normalizedDirection) continue;

        const createdAt = parsed.createdAt ? new Date(parsed.createdAt) : null;
        if (sinceDate && createdAt && createdAt < sinceDate) {
          stopEarly = true;
          break;
        }

        payments.push(parsed);
        if (payments.length >= safeLimit) break;
      }

      pagesUsed += 1;
      nextMarker = responseMarker;

      if (stopEarly || payments.length >= safeLimit || !nextMarker) {
        break;
      }
    }

    const cursorNext =
      !stopEarly && nextMarker
        ? typeof nextMarker === 'string'
          ? nextMarker
          : JSON.stringify(nextMarker)
        : null;
    const hasMore = Boolean(cursorNext);

    res.json({
      address,
      currencyCode: normalizedCurrency,
      direction: normalizedDirection,
      payments,
      hasMore,
      cursorNext,
      markerNext: cursorNext,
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
    const payload = await buildOnchainCurrencyLinesPayload({
      address,
      includeInactive: true,
      limit: req.query?.limit,
      marker: req.query?.marker,
      maxPages: req.query?.maxPages,
    });
    if (!enforceOnchainInvariant(payload, res, { action: 'wallet:currency-lines:delete' })) {
      return;
    }

    res.json({
      success: true,
      address,
      currencyCode: normalizedCurrency,
      deletedCount: 0,
      ...payload,
    });
  } catch (error) {
    console.error('❌ wallet/currency-lines DELETE failed', error);
    res.status(500).json({ error: 'Failed to delete wallet currency line' });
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

app.use((err, _req, res, _next) => {
  console.error('❌ API server error', err);
  res.status(500).json({ error: 'Internal server error' });
});

if (WALLET_ADDRESSES_CLEANUP_INTERVAL_MS > 0) {
  cleanupInactiveWalletAddresses();
  const cleanupTimer = setInterval(
    () => cleanupInactiveWalletAddresses(),
    WALLET_ADDRESSES_CLEANUP_INTERVAL_MS
  );
  if (typeof cleanupTimer.unref === 'function') cleanupTimer.unref();
}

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
