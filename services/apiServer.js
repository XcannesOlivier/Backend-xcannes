require('dotenv').config({ path: require('path').resolve(__dirname, '../.env') });

const express = require('express');
const cors = require('cors');
const Stripe = require('stripe');
const { XummSdk } = require('xumm-sdk');
const { Client: XrplClient } = require('xrpl');

const { xrplRequest } = require('./xrplClient');
const { getJSON } = require('../utils/cacheClient');
const { mongoClient } = require('../utils/mongoClient');
const { fetchOrderbook } = require('../utils/xrplHelpers');
const { getArticles } = require('./newsFeedService');
const settings = require('../config/settings.json');

const PORT = Number(process.env.API_PORT || 3001);
const FRONTEND_URL = process.env.FRONTEND_URL || process.env.NEXT_PUBLIC_RETURN_URL_WEB || 'https://xcannes.com';
const LOCAL_DEV_ORIGINS = ['http://localhost:3000', 'http://127.0.0.1:3000'];
const DEFAULT_ALLOWED_ORIGINS = [FRONTEND_URL, process.env.NEXT_PUBLIC_RETURN_URL_WEB]
  .filter(Boolean)
  .map(o => o.trim().replace(/\/$/, ''));

if (process.env.NODE_ENV !== 'production') {
  DEFAULT_ALLOWED_ORIGINS.push(...LOCAL_DEV_ORIGINS);
}

function normalizeOrigin(origin) {
  if (!origin) return '';
  try {
    const { protocol, host } = new URL(origin);
    return `${protocol}//${host}`;
  } catch (err) {
    return origin.trim().replace(/\/$/, '');
  }
}

function buildAllowedOriginSet(envValue, fallbackList) {
  const explicit = (envValue || '')
    .split(',')
    .map(normalizeOrigin)
    .filter(o => o && o !== '*');

  const sources = explicit.length > 0 ? explicit : fallbackList;
  return new Set(sources.map(normalizeOrigin));
}

const RAW_ALLOWED_ORIGINS = process.env.ALLOWED_ORIGINS || '';
const ALLOW_ALL_ORIGINS = RAW_ALLOWED_ORIGINS.split(',')
  .map(o => o.trim())
  .includes('*');

const ALLOWED_ORIGINS = buildAllowedOriginSet(RAW_ALLOWED_ORIGINS, DEFAULT_ALLOWED_ORIGINS);

function isOriginAllowed(origin) {
  if (!origin) return false;
  if (ALLOW_ALL_ORIGINS) return true;
  const normalized = normalizeOrigin(origin);
  return ALLOWED_ORIGINS.has(normalized);
}
const XRPL_NETWORK = process.env.XRPL_NETWORK || 'wss://xrplcluster.com';

const RLUSD_ISSUER = 'rMxCKbEDwqr76QuheSUMdEGf4B9xJ8m5De';

const stripeSecret = process.env.STRIPE_SECRET_KEY;
const stripeWebhookSecret = process.env.STRIPE_WEBHOOK_SECRET;
const stripe = stripeSecret ? new Stripe(stripeSecret) : null;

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
  checkout: createRateLimiter({
    windowMs: 60 * 60 * 1000,
    max: 5,
    envWindowVar: 'RATE_LIMIT_CHECKOUT_WINDOW_MS',
    envMaxVar: 'RATE_LIMIT_CHECKOUT_MAX',
    label: 'stripe_checkout',
  }),
  walletLines: createRateLimiter({
    windowMs: 60 * 1000,
    max: 60,
    envWindowVar: 'RATE_LIMIT_WALLET_LINES_WINDOW_MS',
    envMaxVar: 'RATE_LIMIT_WALLET_LINES_MAX',
    label: 'wallet_lines',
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
  allowedHeaders: ['Content-Type', 'Authorization', 'Stripe-Signature'],
};
app.use(cors(corsOptions));

app.use('/stripe/webhook', express.raw({ type: 'application/json' }));
app.use((req, res, next) => {
  if (req.originalUrl === '/stripe/webhook') {
    return next();
  }
  return express.json({ limit: '1mb' })(req, res, next);
});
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

// News feed endpoint
app.get('/news', async (req, res) => {
  try {
    // Accepter soit 'country' (nouveau) soit 'locale' (ancien) pour compatibilité
    const country = req.query.country || req.query.locale || 'United Kingdom';
    const limit = Math.min(parseInt(req.query.limit) || 20, 100);
    
    const articles = await getArticles(country, limit);
    
    res.json({
      country,
      count: articles.length,
      articles
    });
  } catch (error) {
    console.error('[API] Error fetching news:', error);
    res.status(500).json({ error: 'Failed to fetch news' });
  }
});

// ===================================================================
// ❌ ENDPOINT /orderbook SUPPRIMÉ (Code mort - 0 utilisation frontend)
// Frontend utilise WebSocket (port 3002) pour les orderbooks LIVE
// ===================================================================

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
    const { returnUrl } = req.body || {};
    const payload = await xumm.payload.create({
      txjson: { TransactionType: 'SignIn' },
      options: {
        submit: false,
        return_url: {
          web: returnUrl || FRONTEND_URL,
        },
      },
      custom_meta: {
        identifier: `xcannes_connect_${Date.now()}`,
        blob: { purpose: 'Connect wallet to XCANNES DEX' },
      },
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

app.post('/xumm/sign', rateLimiters.xummSign, async (req, res) => {
  const xumm = getXummClient();
  if (!xumm) {
    return res.status(500).json({ error: 'XUMM not configured' });
  }

  const { txjson, userToken } = req.body || {};
  if (!txjson) {
    return res.status(400).json({ error: 'Missing txjson parameter' });
  }

  try {
    const payload = await xumm.payload.create({
      txjson,
      options: {
        submit: true,
        return_url: {
          web: process.env.XUMM_RETURN_URL_WEB || FRONTEND_URL,
        },
      },
      custom_meta: {
        identifier: `xcannes_tx_${Date.now()}`,
        blob: { purpose: 'Sign transaction on XCANNES DEX' },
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

  const client = new XrplClient(XRPL_NETWORK);
  try {
    await client.connect();
    const accountInfo = await client.request({ command: 'account_info', account: address, ledger_index: 'validated' });
    const xrpBalance = parseFloat(accountInfo.result.account_data.Balance) / 1_000_000;

    const accountLines = await client.request({ command: 'account_lines', account: address, ledger_index: 'validated' });
    const tokens = accountLines.result.lines.map(line => ({
      currency: line.currency,
      value: parseFloat(line.balance),
      issuer: line.account,
      limit: parseFloat(line.limit),
    }));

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
  } finally {
    if (client.isConnected()) {
      await client.disconnect();
    }
  }
});

app.post('/stripe/checkout-session', rateLimiters.checkout, async (req, res) => {
  if (!stripe) {
    return res.status(500).json({ error: 'Stripe payment not configured' });
  }

  try {
    const { walletAddress, xcsAmount = 100, packageType = 'basic', email } = req.body || {};

    const pricePerXCS = parseFloat(process.env.XCS_PRICE_USD || '0.10');
    const totalAmount = Math.round(Number(xcsAmount) * pricePerXCS * 100);
    const origin = req.get('origin') || FRONTEND_URL;
    const imageUrl = `${origin.replace(/\/$/, '')}/assets/img/xcs-logo.png`;

    const session = await stripe.checkout.sessions.create({
      payment_method_types: ['card'],
      mode: 'payment',
      line_items: [
        {
          price_data: {
            currency: 'usd',
            product_data: {
              name: `XCS Token Pack - ${xcsAmount} XCS`,
              description: `Purchase of ${xcsAmount} XCS tokens on XCANNES DEX`,
              images: [imageUrl],
            },
            unit_amount: totalAmount,
          },
          quantity: 1,
        },
      ],
      metadata: {
        walletAddress: walletAddress || 'unknown',
        xcsAmount: String(xcsAmount),
        packageType,
        timestamp: new Date().toISOString(),
      },
      customer_email: email || undefined,
      success_url: `${origin.replace(/\/$/, '')}/success?session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${origin.replace(/\/$/, '')}/cancel`,
      expires_at: Math.floor(Date.now() / 1000) + 1800,
    });

    res.json({ id: session.id, url: session.url });
  } catch (error) {
    console.error('❌ stripe/checkout-session failed', error);
    res.status(500).json({ error: error.message });
  }
});

app.post('/stripe/webhook', async (req, res) => {
  if (!stripe || !stripeWebhookSecret) {
    return res.status(500).json({ error: 'Stripe webhook not configured' });
  }

  const signature = req.headers['stripe-signature'];
  let event;

  try {
    event = stripe.webhooks.constructEvent(req.body, signature, stripeWebhookSecret);
  } catch (err) {
    console.error('❌ stripe/webhook verify failed', err);
    return res.status(400).json({ error: `Webhook Error: ${err.message}` });
  }

  try {
    switch (event.type) {
      case 'customer.subscription.created':
        handleSubscriptionCreated(event.data.object);
        break;
      case 'customer.subscription.updated':
        handleSubscriptionUpdated(event.data.object);
        break;
      case 'customer.subscription.deleted':
        handleSubscriptionDeleted(event.data.object);
        break;
      case 'invoice.paid':
        handleInvoicePaid(event.data.object);
        break;
      case 'invoice.payment_failed':
        handleInvoicePaymentFailed(event.data.object);
        break;
      case 'checkout.session.completed':
        handleCheckoutCompleted(event.data.object);
        break;
      default:
        console.log('ℹ️ Stripe webhook event ignored:', event.type);
    }

    res.json({ received: true });
  } catch (error) {
    console.error('❌ stripe/webhook handler failed', error);
    res.status(500).json({ error: 'Webhook processing failed' });
  }
});

// -------------------------------------------------------------------
// Wallet lines (composition interne des lignes de devises par wallet)
// -------------------------------------------------------------------

app.get('/wallet/lines', rateLimiters.walletLines, async (req, res) => {
  const { address } = req.query;
  if (!address) {
    return res.status(400).json({ error: 'Missing address parameter' });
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

app.post('/wallet/lines', rateLimiters.walletLines, async (req, res) => {
  const { address, currencyCode, lockedXcs } = req.body || {};

  if (!address || !currencyCode) {
    return res.status(400).json({ error: 'Missing address or currencyCode' });
  }

  const normalizedCurrency = String(currencyCode).toUpperCase();
  const defaultLocked = Number.parseFloat(
    process.env.WALLET_LINE_DEFAULT_LOCKED_XCS || '100'
  );
  const lockedAmount = Number.isFinite(Number.parseFloat(lockedXcs))
    ? Number.parseFloat(lockedXcs)
    : defaultLocked;

  if (!Number.isFinite(lockedAmount) || lockedAmount <= 0) {
    return res.status(400).json({ error: 'Invalid lockedXcs value' });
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

app.delete('/wallet/lines', rateLimiters.walletLines, async (req, res) => {
  const { address, currencyCode } = req.body || {};

  if (!address || !currencyCode) {
    return res.status(400).json({ error: 'Missing address or currencyCode' });
  }

  const normalizedCurrency = String(currencyCode).toUpperCase();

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

function handleSubscriptionCreated(subscription) {
  console.log('📬 Subscription created', subscription.id, subscription.status);
}
function handleSubscriptionUpdated(subscription) {
  console.log('📬 Subscription updated', subscription.id, subscription.status);
}
function handleSubscriptionDeleted(subscription) {
  console.log('📬 Subscription deleted', subscription.id);
}
function handleInvoicePaid(invoice) {
  console.log('💰 Invoice paid', invoice.id, invoice.amount_paid);
}
function handleInvoicePaymentFailed(invoice) {
  console.warn('⚠️ Invoice payment failed', invoice.id, invoice.amount_due);
}
function handleCheckoutCompleted(session) {
  console.log('✅ Checkout completed', session.id, session.amount_total, session.currency);
}

app.use((err, _req, res, _next) => {
  console.error('❌ API server error', err);
  res.status(500).json({ error: 'Internal server error' });
});

const server = app.listen(PORT, '0.0.0.0', () => {
  console.log(`✅ API Server lancé sur http://0.0.0.0:${PORT}`);
  console.log(`📡 Routes disponibles :`);
  console.log(`   GET /health`);
  console.log(`   GET /pairs`);
  console.log(`   GET /orderbook?base=XCS&counter=XRP`);
  console.log(`   POST /xumm/connect`);
  console.log(`   GET /xumm/check?uuid=...`);
  console.log(`   POST /xumm/sign`);
  console.log(`   GET /xumm/balance?address=rXXXX`);
  console.log(`   POST /stripe/checkout-session`);
  console.log(`   POST /stripe/webhook`);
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
