require('dotenv').config({ path: require('path').resolve(__dirname, '../.env') });

const express = require('express');
const cors = require('cors');

const path = require('path');
const { xrplRequestOnServer } = require('./xrplClient');
const walletRelay = require('./walletRelay/walletRelayRouter');
const { publish } = require('../utils/cacheClient');
const {
  buildServiceOriginChecker,
} = require('../utils/originPolicy');

// ─── Wallet route modules ────────────────────────────────────────────────────
const walletRoutes = require('./routes/walletRoutes');
const convertRoutes = require('./routes/convertRoutes');
const currencyLinesRoutes = require('./routes/currencyLinesRoutes');
const activationRoutes = require('./routes/activationRoutes');
const {
  cleanupInactiveWalletAddresses,
  WALLET_ADDRESSES_CLEANUP_INTERVAL_MS,
} = require('./routes/walletHelpers');

const PORT = Number(process.env.API_PORT || 3001);
const FRONTEND_URL = process.env.FRONTEND_URL || process.env.NEXT_PUBLIC_RETURN_URL_WEB || 'https://xcannes.com';

const isOriginAllowed = buildServiceOriginChecker({
  frontendUrl: FRONTEND_URL,
  extraOrigins: [process.env.NEXT_PUBLIC_RETURN_URL_WEB],
});
const { XRPL_NETWORK } = require('./routes/walletConstants');
const { resolveIntEnv } = require('./routes/walletConstants');
const { sleep } = require('../utils/async');

// FX Data API (Fawaz taux de change EOD) — port 3003
const FX_DATA_BASE_URL = process.env.MARKET_DATA_BASE_URL || process.env.FX_DATA_BASE_URL || 'http://127.0.0.1:3003';
const FX_DATA_TIMEOUT_MS = resolveIntEnv('MARKET_DATA_TIMEOUT_MS', 8000);
const FX_DATA_RETRIES = resolveIntEnv('MARKET_DATA_RETRIES', 1);
const FX_DATA_BACKOFF_MS = resolveIntEnv('MARKET_DATA_BACKOFF_MS', 300);
const FX_DATA_CIRCUIT_FAILURES = resolveIntEnv('MARKET_DATA_CIRCUIT_FAILURES', 5);
const FX_DATA_CIRCUIT_COOLDOWN_MS = resolveIntEnv('MARKET_DATA_CIRCUIT_COOLDOWN_MS', 30_000);
const FX_DATA_CIRCUIT_HALF_OPEN_CONCURRENCY = resolveIntEnv(
  'MARKET_DATA_CIRCUIT_HALF_OPEN_CONCURRENCY',
  1
);

async function fetchWithTimeoutAndRetry(url, baseOptions, config = {}) {
  const {
    timeoutMs = FX_DATA_TIMEOUT_MS,
    retries = FX_DATA_RETRIES,
    backoffBaseMs = FX_DATA_BACKOFF_MS,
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
        const error = new Error('FX data service temporarily unavailable (circuit open)');
        error.code = 'CIRCUIT_OPEN';
        error.status = 503;
        error.retryAfter = retryAfterSeconds();
        throw error;
      }
    }

    if (state === 'HALF_OPEN' && halfOpenInFlight >= halfOpenMaxInFlight) {
      const error = new Error('FX data service recovering (circuit half-open)');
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

const fxDataCircuitBreaker = createCircuitBreaker({
  failureThreshold: FX_DATA_CIRCUIT_FAILURES,
  cooldownMs: FX_DATA_CIRCUIT_COOLDOWN_MS,
  halfOpenMaxInFlight: FX_DATA_CIRCUIT_HALF_OPEN_CONCURRENCY,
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

// ─── Xcannes Wallet Relay ────────────────────────────────────────────────────
// Mount the relay router (challenge / connect / sign / status)
app.use('/wallet-relay', walletRelay);

// Wire XRPL transaction submission into the relay
walletRelay.setXrplSubmitter(async (tx_blob) => {
  const result = await xrplRequestOnServer(XRPL_NETWORK, {
    command: 'submit',
    tx_blob,
  });
  return result;
});

// Wire XRPL autofill into the relay (Fee, Sequence, LastLedgerSequence)
walletRelay.setXrplAutofill(async (txjson) => {
  // 1. Get account_info → Sequence
  const accountInfo = await xrplRequestOnServer(XRPL_NETWORK, {
    command: 'account_info',
    account: txjson.Account,
    ledger_index: 'current',
  });
  const sequence = accountInfo?.result?.account_data?.Sequence;
  if (!Number.isFinite(sequence)) {
    throw new Error('Unable to read account Sequence');
  }

  // 2. Get current ledger + fee
  const serverInfo = await xrplRequestOnServer(XRPL_NETWORK, {
    command: 'server_info',
  });
  const ledgerIndex = serverInfo?.result?.info?.validated_ledger?.seq;
  const baseFee = serverInfo?.result?.info?.validated_ledger?.base_fee_xrp;
  // Default fee in drops (12 is the standard minimum)
  const feeDrops = baseFee ? String(Math.ceil(Number(baseFee) * 1_000_000)) : '12';

  return {
    ...txjson,
    Fee: txjson.Fee || feeDrops,
    Sequence: txjson.Sequence ?? sequence,
    LastLedgerSequence: txjson.LastLedgerSequence ?? (ledgerIndex ? ledgerIndex + 20 : undefined),
  };
});

// Wire WebSocket push notifications via Redis pub/sub
// websocketEnhanced.js subscribes to 'wallet-relay:event' channel
walletRelay.setWebSocketNotifier(async (challengeId, eventType, data) => {
  try {
    await publish('wallet-relay:event', {
      type: 'wallet-relay',
      challengeId,
      eventType,
      data,
      timestamp: Date.now(),
    });
  } catch (err) {
    console.warn('[wallet-relay] Redis publish failed:', err.message);
  }
});

// Serve PWA static files at /wallet-app
// Single source: Xcannes-/public/wallet-app/ (also deployed on Vercel)
const pwaRoot = path.resolve(__dirname, '../Xcannes-/public/wallet-app');

// SW file: no-cache so browsers always check for updates
app.get('/wallet-app/sw.js', (req, res) => {
  res.set('Cache-Control', 'no-cache, no-store, must-revalidate');
  res.set('Service-Worker-Allowed', '/wallet-app/');
  res.sendFile(path.join(pwaRoot, 'sw.js'));
});

// JS/CSS source files: short cache to allow rapid updates
app.use('/wallet-app/src', express.static(
  path.join(pwaRoot, 'src'),
  { maxAge: '0', setHeaders: (res) => res.set('Cache-Control', 'no-cache') }
));

// Static public assets (HTML, manifest, icons, libs): moderate cache
app.use('/wallet-app', express.static(
  pwaRoot,
  { maxAge: '10m', index: 'index.html' }
));

console.log('✅ Wallet Relay mounted on /wallet-relay');
console.log('✅ Wallet PWA servi sur /wallet-app');

app.use('/api/v1', async (req, res, next) => {
  try {
    const targetUrl = `${FX_DATA_BASE_URL}${req.originalUrl}`;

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
      releaseCircuit = fxDataCircuitBreaker.beforeRequest();
    } catch (error) {
      const retryAfter = error.retryAfter || fxDataCircuitBreaker.retryAfterSeconds();
      return res
        .status(error.status || 503)
        .json({ error: 'FX data unavailable', message: error.message, retryAfter });
    }

    let circuitMarked = false;
    const markSuccess = () => {
      if (!circuitMarked) {
        fxDataCircuitBreaker.onSuccess();
        circuitMarked = true;
      }
    };
    const markFailure = () => {
      if (!circuitMarked) {
        fxDataCircuitBreaker.onFailure();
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

      const retryAfter = fxDataCircuitBreaker.retryAfterSeconds() || undefined;
      if (error.name === 'AbortError') {
        return res.status(504).json({
          error: 'FX data timeout',
          message: 'Upstream FX data request timed out',
          retryAfter,
        });
      }

      console.error('❌ Proxy /api/v1 error', error);
      return res.status(502).json({
        error: 'FX data request failed',
        message: error.message,
        retryAfter,
      });
    } finally {
      if (releaseCircuit) {
        releaseCircuit();
      }
    }
  } catch (error) {
    console.error('❌ Proxy /api/v1 error', error);
    next(error);
  }
});

app.get('/health', async (_req, res) => {
  let xrplStatus = 'disconnected';
  try {
    const { getPoolStatus } = require('./xrplClient');
    const pool = getPoolStatus();
    xrplStatus = pool.readyCount > 0 ? 'connected' : 'degraded';
  } catch { xrplStatus = 'unknown'; }
  const status = xrplStatus === 'connected' ? 'ok' : 'degraded';
  const code = status === 'ok' ? 200 : 503;
  res.status(code).json({
    status,
    timestamp: new Date().toISOString(),
    services: {
      xrpl: xrplStatus,
    },
  });
});

// ===================================================================
// /wallet/* — Wallet-related endpoints (split into route modules)
// ===================================================================
app.use('/wallet', walletRoutes);
app.use('/wallet', convertRoutes);
app.use('/wallet', currencyLinesRoutes);
app.use('/wallet', activationRoutes);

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
  console.log(`✅ API Server started on http://0.0.0.0:${PORT}`);
  console.log(`📡 Available routes:`);
  console.log(`   GET /health`);
  console.log(`   GET /wallet/balance?address=rXXXX`);
  console.log(`   POST /wallet/prepare-activation`);
  console.log(`   POST /wallet-relay/challenge`);
  console.log(`   GET /wallet-relay/status/:id`);
  console.log(`   GET /wallet-app/ (PWA)`);
});

process.on('SIGINT', () => {
  console.log('\n🛑 Shutting down API Server...');
  server.close(() => {
    console.log('✅ API Server stopped');
    process.exit(0);
  });
});


