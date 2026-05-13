/**
 * Xcannes Wallet — Relay Router (Backend)
 * 
 * Express router that handles the relay protocol between
 * the desktop browser and the mobile wallet (PWA or React Native).
 * 
 * Mounted by apiServer.js:
 *   app.use('/wallet-relay', require('./walletRelay/walletRelayRouter'));
 * 
 * NO seed, NO private key ever passes through here.
 * Only: challenge payloads, public addresses, and signed tx_blobs.
 * 
 * Challenge lifecycle:
 *   1. Desktop POST /wallet-relay/challenge → creates challenge, returns { challengeId, qrData }
 *   2. Mobile GET /wallet-relay/challenge/:id → reads challenge payload
 *   3. Mobile POST /wallet-relay/connect → submits address proof (for connect)
 *   4. Mobile POST /wallet-relay/submit → submits signed tx_blob (for transactions)
 *   5. Desktop polls GET /wallet-relay/status/:id or receives WebSocket push
 */

const express = require('express');
const crypto = require('crypto');
const { verifySignature, isValidAddress, decode, convertHexToString } = require('xrpl');
const redis = require('../../utils/cacheClient');
const { createRateLimiter } = require('../routes/walletRateLimiters');
const router = express.Router();

// --- Challenge store: Redis primary, in-memory fallback ---
// Redis keys are prefixed with "relay:challenge:" and have a TTL managed by Redis.
// The in-memory Map is ONLY used when Redis is unavailable.

const REDIS_KEY_PREFIX = 'relay:challenge:';
const memoryFallback = new Map();
const CHALLENGE_TTL_MS = 5 * 60 * 1000;             // 5 minutes
const CHALLENGE_TTL_SECONDS = Math.ceil(CHALLENGE_TTL_MS / 1000); // For Redis EX
const POST_SUBMIT_TTL_SECONDS = 30;                   // Short TTL after submit (privacy)
const MEMORY_FALLBACK_MAX = 10_000;
const CLEANUP_INTERVAL_MS = 60 * 1000;

// Periodic cleanup of expired challenges (memory fallback only)
const challengeCleanupTimer = setInterval(() => {
  const now = Date.now();
  for (const [id, challenge] of memoryFallback) {
    if (now > challenge.expiresAt) {
      memoryFallback.delete(id);
    }
  }
}, CLEANUP_INTERVAL_MS);
if (typeof challengeCleanupTimer.unref === 'function') challengeCleanupTimer.unref();

// --- Challenge store helpers (Redis with memory fallback) ---

async function challengeSet(id, challenge, ttlSeconds = CHALLENGE_TTL_SECONDS) {
  // Align expiresAt with the requested TTL (important for memory fallback cleanup)
  challenge.expiresAt = Date.now() + ttlSeconds * 1000;

  const stored = await redis.setWithTTL(`${REDIS_KEY_PREFIX}${id}`, challenge, ttlSeconds);
  if (!stored) {
    // Redis unavailable — use memory fallback
    if (memoryFallback.size >= MEMORY_FALLBACK_MAX) return false;
    memoryFallback.set(id, challenge);
  }
  return true;
}

async function challengeGet(id) {
  const fromRedis = await redis.get(`${REDIS_KEY_PREFIX}${id}`);
  if (fromRedis) return fromRedis;
  // Fallback to memory
  return memoryFallback.get(id) || null;
}

async function challengeDel(id) {
  await redis.del(`${REDIS_KEY_PREFIX}${id}`);
  memoryFallback.delete(id);
}

// WebSocket notifier — set by the main server
let wsNotify = null;

/**
 * Set the WebSocket notification function.
 * Called from the main server setup.
 * @param {function} notifyFn - (challengeId, eventType, data) => void
 */
function setWebSocketNotifier(notifyFn) {
  wsNotify = notifyFn;
}

// --- XRPL submit function — injected by main server ---
let xrplSubmitFn = null;

/**
 * Set the function used to submit signed transactions to XRPL.
 * @param {function} submitFn - (tx_blob) => Promise<{ resultCode, ... }>
 */
function setXrplSubmitter(submitFn) {
  xrplSubmitFn = submitFn;
}

// --- XRPL autofill function — injected by main server ---
let xrplAutofillFn = null;

/**
 * Set the function used to autofill transaction fields (Fee, Sequence, LastLedgerSequence).
 * @param {function} autofillFn - (txjson) => Promise<txjson>
 */
function setXrplAutofill(autofillFn) {
  xrplAutofillFn = autofillFn;
}

// ==========================================
// RATE LIMITERS — Relay endpoints
// ==========================================

const relayRateLimiters = {
  challenge: createRateLimiter({
    windowMs: 60 * 1000,
    max: 20,
    envWindowVar: 'RATE_LIMIT_RELAY_CHALLENGE_WINDOW_MS',
    envMaxVar: 'RATE_LIMIT_RELAY_CHALLENGE_MAX',
    label: 'relay_challenge',
  }),
  submit: createRateLimiter({
    windowMs: 60 * 1000,
    max: 10,
    envWindowVar: 'RATE_LIMIT_RELAY_SUBMIT_WINDOW_MS',
    envMaxVar: 'RATE_LIMIT_RELAY_SUBMIT_MAX',
    label: 'relay_submit',
  }),
  connect: createRateLimiter({
    windowMs: 60 * 1000,
    max: 20,
    envWindowVar: 'RATE_LIMIT_RELAY_CONNECT_WINDOW_MS',
    envMaxVar: 'RATE_LIMIT_RELAY_CONNECT_MAX',
    label: 'relay_connect',
  }),
  autofill: createRateLimiter({
    windowMs: 60 * 1000,
    max: 30,
    envWindowVar: 'RATE_LIMIT_RELAY_AUTOFILL_WINDOW_MS',
    envMaxVar: 'RATE_LIMIT_RELAY_AUTOFILL_MAX',
    label: 'relay_autofill',
  }),
  status: createRateLimiter({
    // 180/min = 3 req/s max par IP — suffisant pour le polling HTTP fallback
    // (poll toutes les 5s ≈ 12 req/min/session, laisse de la marge pour les IP partagées/proxies)
    windowMs: 60 * 1000,
    max: 180,
    envWindowVar: 'RATE_LIMIT_RELAY_STATUS_WINDOW_MS',
    envMaxVar: 'RATE_LIMIT_RELAY_STATUS_MAX',
    label: 'relay_status',
  }),
};

// ==========================================
// ROUTES
// ==========================================

/**
 * POST /wallet-relay/challenge
 * 
 * Create a new challenge for the desktop to display as QR.
 * 
 * Body: {
 *   type: "connect" | "sign",
 *   txjson?: object,        // Required if type === "sign"
 *   action?: string,        // Human-readable action label
 *   returnAddress?: string  // Expected wallet address (optional, for sign)
 * }
 * 
 * Returns: {
 *   challengeId: string,
 *   qrData: string,          // JSON string to encode in QR
 *   expiresAt: number
 * }
 */
router.post('/challenge', relayRateLimiters.challenge, async (req, res) => {
  try {
    const { type, txjson, action, returnAddress } = req.body;

    if (!type || !['connect', 'sign'].includes(type)) {
      return res.status(400).json({ error: 'Invalid type. Must be "connect" or "sign".' });
    }

    if (type === 'sign' && !txjson) {
      return res.status(400).json({ error: 'txjson is required for type "sign".' });
    }

    const challengeId = crypto.randomUUID();
    const challengeNonce = crypto.randomBytes(32).toString('hex');
    const expiresAt = Date.now() + CHALLENGE_TTL_MS;

    const challenge = {
      id: challengeId,
      type,
      nonce: challengeNonce,
      txjson: type === 'sign' ? txjson : null,
      action: action || null,
      returnAddress: returnAddress || null,
      status: 'pending', // pending → signed → submitted | expired
      result: null,
      createdAt: Date.now(),
      expiresAt,
    };

    const stored = await challengeSet(challengeId, challenge);
    if (!stored) {
      return res.status(429).json({ error: 'Too many active challenges. Try again later.' });
    }

    // QR data that the mobile app will scan
    const qrData = JSON.stringify({
      type: `xcannes:${type}`,
      challengeId,
      relay: getRelayOrigin(req),
    });

    res.json({ challengeId, qrData, expiresAt });
  } catch (err) {
    console.error('[wallet-relay] Error creating challenge:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

/**
 * GET /wallet-relay/challenge/:id
 * 
 * Mobile fetches the challenge payload after scanning QR.
 * 
 * Returns: {
 *   type: "connect" | "sign",
 *   challengeId: string,
 *   nonce: string,
 *   txjson?: object,
 *   action?: string,
 *   expiresAt: number
 * }
 */
router.get('/challenge/:id', relayRateLimiters.status, async (req, res) => {
  const challenge = await challengeGet(req.params.id);

  if (!challenge) {
    return res.status(404).json({ error: 'Challenge not found or expired' });
  }

  if (Date.now() > challenge.expiresAt) {
    await challengeDel(req.params.id);
    return res.status(410).json({ error: 'Challenge expired' });
  }

  if (challenge.status !== 'pending') {
    return res.status(409).json({ error: 'Challenge already processed' });
  }

  res.json({
    type: challenge.type,
    challengeId: challenge.id,
    nonce: challenge.nonce,
    txjson: challenge.txjson,
    action: challenge.action,
    expiresAt: challenge.expiresAt,
  });
});

/**
 * POST /wallet-relay/connect
 * 
 * Mobile submits a signed proof of wallet ownership (connect flow).
 * No on-chain transaction — just proves the user controls the address.
 * 
 * Body: {
 *   challengeId: string,
 *   address: string,
 *   publicKey: string
 * }
 */
router.post('/connect', relayRateLimiters.connect, async (req, res) => {
  try {
    const { challengeId, address, publicKey, signature, addresses } = req.body;

    if (!challengeId || !address || !publicKey || !signature) {
      return res.status(400).json({ error: 'Missing required fields (challengeId, address, publicKey, signature)' });
    }

    // Validate XRPL address format
    if (!isValidAddress(address)) {
      return res.status(400).json({ error: 'Invalid XRPL address format' });
    }

    const challenge = await challengeGet(challengeId);
    if (!challenge) {
      return res.status(404).json({ error: 'Challenge not found or expired' });
    }

    if (challenge.type !== 'connect') {
      return res.status(400).json({ error: 'Challenge type mismatch — expected connect' });
    }

    if (Date.now() > challenge.expiresAt) {
      await challengeDel(challengeId);
      return res.status(410).json({ error: 'Challenge expired' });
    }

    if (challenge.status !== 'pending') {
      return res.status(409).json({ error: 'Challenge already processed' });
    }

    // ====== CRIT-02 FIX: Cryptographic proof of wallet ownership ======
    // The mobile app signs a pseudo-tx with the challenge nonce in a Memo.
    // We verify: 1) valid signature, 2) Account === address, 3) Memo contains nonce.
    try {
      const isSignatureValid = verifySignature(signature);
      if (!isSignatureValid) {
        return res.status(403).json({ error: 'Invalid ownership proof — signature verification failed' });
      }
    } catch (verifyErr) {
      console.error('[wallet-relay] Connect signature verification error:', verifyErr);
      return res.status(400).json({ error: 'Malformed ownership proof' });
    }

    try {
      const decoded = decode(signature);
      if (decoded.Account !== address) {
        return res.status(403).json({ error: 'Ownership proof Account does not match claimed address' });
      }

      // Verify the challenge nonce is embedded in the Memo
      const memos = decoded.Memos || [];
      const nonceFound = memos.some(m => {
        try {
          const memoData = m?.Memo?.MemoData;
          if (!memoData) return false;
          const decoded_data = convertHexToString(memoData);
          // The nonce may be the challengeId or the full challenge nonce
          return decoded_data === challenge.nonce || decoded_data === challenge.id;
        } catch { return false; }
      });
      if (!nonceFound) {
        return res.status(403).json({ error: 'Ownership proof does not contain the expected challenge nonce' });
      }
    } catch (decodeErr) {
      console.error('[wallet-relay] Connect decode error:', decodeErr);
      return res.status(400).json({ error: 'Cannot decode ownership proof' });
    }
    // ====== END CRIT-02 FIX ======

    // Sanitize addresses list (multi-wallet support)
    const sanitizedAddresses = Array.isArray(addresses)
      ? addresses
          .filter(a => a && typeof a.address === 'string' && isValidAddress(a.address))
          .map(a => ({ address: a.address, label: a.label || null }))
      : [];

    // Mark challenge as signed
    challenge.status = 'signed';
    challenge.result = {
      address,
      publicKey,
      addresses: sanitizedAddresses,
      signedAt: Date.now(),
    };

    // Persist updated challenge (short TTL — connection is done)
    await challengeSet(challengeId, challenge, POST_SUBMIT_TTL_SECONDS);

    // Notify desktop via WebSocket
    if (wsNotify) {
      wsNotify(challengeId, 'connected', {
        address,
        publicKey,
        addresses: sanitizedAddresses,
      });
    }

    res.json({ success: true });
  } catch (err) {
    console.error('[wallet-relay] Connect error:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

/**
 * POST /wallet-relay/submit
 * 
 * Mobile submits a signed transaction blob for XRPL submission.
 * 
 * Body: {
 *   challengeId: string,
 *   tx_blob: string,
 *   hash: string,
 *   address: string
 * }
 */
router.post('/submit', relayRateLimiters.submit, async (req, res) => {
  try {
    const { challengeId, tx_blob, hash, address } = req.body;

    if (!challengeId || !tx_blob || !address) {
      return res.status(400).json({ error: 'Missing required fields (challengeId, tx_blob, address)' });
    }

    // Validate XRPL address format
    if (!isValidAddress(address)) {
      return res.status(400).json({ error: 'Invalid XRPL address format' });
    }

    // Verify the transaction signature cryptographically
    // This ensures the tx_blob was signed by the claimed address
    try {
      const isSignatureValid = verifySignature(tx_blob);
      if (!isSignatureValid) {
        return res.status(403).json({ error: 'Invalid transaction signature' });
      }
    } catch (verifyErr) {
      console.error('[wallet-relay] Signature verification error:', verifyErr);
      return res.status(400).json({ error: 'Malformed transaction blob' });
    }

    // Decode tx_blob to verify the Account matches the claimed address
    // CRIT-03 FIX: This is now BLOCKING — reject if decode fails
    try {
      const decoded = decode(tx_blob);
      if (decoded.Account !== address) {
        return res.status(403).json({ error: 'Transaction Account does not match claimed address' });
      }
    } catch (decodeErr) {
      console.error('[wallet-relay] Decode error:', decodeErr);
      return res.status(400).json({ error: 'Cannot decode transaction blob — submission rejected' });
    }

    const challenge = await challengeGet(challengeId);
    if (!challenge) {
      return res.status(404).json({ error: 'Challenge not found or expired' });
    }

    if (challenge.type !== 'sign') {
      return res.status(400).json({ error: 'Challenge type mismatch — expected sign' });
    }

    if (Date.now() > challenge.expiresAt) {
      await challengeDel(challengeId);
      return res.status(410).json({ error: 'Challenge expired' });
    }

    if (challenge.status !== 'pending') {
      return res.status(409).json({ error: 'Challenge already processed' });
    }

    // Verify the address matches (if returnAddress was specified)
    if (challenge.returnAddress && challenge.returnAddress !== address) {
      return res.status(403).json({ error: 'Transaction address does not match expected address' });
    }

    // Mark as submitting BEFORE the XRPL call to prevent duplicate submissions
    // If a second request arrives during the await, it will see 'submitting' and be rejected (409)
    challenge.status = 'submitting';
    await challengeSet(challengeId, challenge);

    // Submit to XRPL
    let txResult = null;
    if (xrplSubmitFn) {
      try {
        txResult = await xrplSubmitFn(tx_blob);
      } catch (xrplErr) {
        console.error('[wallet-relay] XRPL submit error:', xrplErr);
        return res.status(502).json({
          error: 'XRPL submission failed',
          ...(process.env.NODE_ENV !== 'production' && { details: xrplErr.message }),
        });
      }
    } else {
      console.warn('[wallet-relay] No XRPL submit function configured — tx_blob NOT submitted');
    }

    // ── Check engine_result for immediate failures (tem*, tef*, tel*) ──
    // These are rejected by the XRPL node and will NEVER appear on-chain.
    // We surface them as errors rather than silently marking as "signed".
    const engineResult = txResult?.result?.engine_result || txResult?.engine_result || '';
    const isRejected = /^(tem|tef|tel)/.test(engineResult);

    if (isRejected) {
      const engineMsg = txResult?.result?.engine_result_message
        || txResult?.engine_result_message
        || engineResult;
      console.error(`[wallet-relay] XRPL rejected tx: ${engineResult} — ${engineMsg}`);

      // Still mark as submitted (with failure) so desktop gets notified
      challenge.status = 'rejected';
      challenge.result = {
        address,
        hash,
        txResult,
        engineResult,
        engineMessage: engineMsg,
        submittedAt: Date.now(),
      };
      await challengeSet(challengeId, challenge, POST_SUBMIT_TTL_SECONDS);

      // Notify desktop with rejection info
      if (wsNotify) {
        wsNotify(challengeId, 'rejected', {
          address,
          hash,
          txResult,
          engineResult,
          engineMessage: engineMsg,
        });
      }

      return res.status(422).json({
        success: false,
        error: 'Transaction rejected by XRPL',
        engineResult,
        engineMessage: engineMsg,
        hash,
      });
    }

    // Mark challenge as submitted
    // SECURITY: tx_blob is NOT stored — no need to keep signed transaction data after submission
    challenge.status = 'submitted';
    challenge.result = {
      address,
      hash,
      txResult,
      submittedAt: Date.now(),
    };

    // Persist with short TTL — desktop just needs to read the result once
    await challengeSet(challengeId, challenge, POST_SUBMIT_TTL_SECONDS);

    // Notify desktop via WebSocket
    if (wsNotify) {
      wsNotify(challengeId, 'signed', {
        address,
        hash,
        txResult,
      });
    }

    res.json({
      success: true,
      hash,
      txResult,
    });
  } catch (err) {
    console.error('[wallet-relay] Submit error:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

/**
 * POST /wallet-relay/submit-blob
 *
 * Direct tx_blob submission for PWA-embedded mode.
 * The PWA signs the transaction locally and sends the blob directly
 * (no challenge required — the PWA already authenticated the user).
 *
 * Body: { tx_blob: string, hash: string, address: string }
 * Returns: { success: boolean, txResult?: object }
 */
router.post('/submit-blob', relayRateLimiters.submit, async (req, res) => {
  const { tx_blob, hash, address } = req.body || {};

  if (!tx_blob || !address) {
    return res.status(400).json({ error: 'Missing required fields: tx_blob, address' });
  }

  if (!isValidAddress(address)) {
    return res.status(400).json({ error: 'Invalid XRPL address format' });
  }

  // Verify the transaction signature
  try {
    const isSignatureValid = verifySignature(tx_blob);
    if (!isSignatureValid) {
      return res.status(403).json({ error: 'Invalid transaction signature' });
    }
  } catch (verifyErr) {
    console.error('[wallet-relay] submit-blob signature verification error:', verifyErr);
    return res.status(400).json({ error: 'Malformed transaction blob' });
  }

  // Verify Account matches
  try {
    const decoded = decode(tx_blob);
    if (decoded.Account !== address) {
      return res.status(403).json({ error: 'Transaction Account does not match claimed address' });
    }
  } catch (decodeErr) {
    console.error('[wallet-relay] submit-blob decode error:', decodeErr);
    return res.status(400).json({ error: 'Cannot decode transaction blob — submission rejected' });
  }

  // Submit to XRPL
  if (!xrplSubmitFn) {
    console.error('[wallet-relay] XRPL submit function not configured');
    return res.status(503).json({ error: 'Service temporarily unavailable' });
  }

  try {
    const txResult = await xrplSubmitFn(tx_blob);

    // Notify via WebSocket (for real-time UI updates)
    if (wsNotify) {
      wsNotify(`blob_${Date.now()}`, 'signed', { address, hash, txResult });
    }

    return res.json({ success: true, hash, txResult });
  } catch (xrplErr) {
    console.error('[wallet-relay] submit-blob XRPL error:', xrplErr);
    return res.status(502).json({
      error: 'XRPL submission failed',
      ...(process.env.NODE_ENV !== 'production' && { details: xrplErr.message }),
    });
  }
});

/**
 * POST /wallet-relay/autofill
 *
 * Fills in Fee, Sequence and LastLedgerSequence for an unsigned transaction.
 * The client calls this BEFORE signing so the tx_blob includes all required fields.
 *
 * Body: { txjson: object, address: string }
 * Returns: { txjson: object } — the enriched transaction ready to sign
 */
router.post('/autofill', relayRateLimiters.autofill, async (req, res) => {
  const { txjson, address } = req.body || {};

  if (!txjson || typeof txjson !== 'object') {
    return res.status(400).json({ error: 'Missing or invalid txjson' });
  }
  if (!address || !isValidAddress(address)) {
    return res.status(400).json({ error: 'Invalid XRPL address format' });
  }

  if (!xrplAutofillFn) {
    console.error('[wallet-relay] XRPL autofill function not configured');
    return res.status(503).json({ error: 'Service temporarily unavailable' });
  }

  try {
    const filled = await xrplAutofillFn({ ...txjson, Account: address });
    return res.json({ txjson: filled });
  } catch (err) {
    console.error('[wallet-relay] autofill error:', err);
    return res.status(502).json({
      error: 'Autofill failed',
      ...(process.env.NODE_ENV !== 'production' && { details: err.message }),
    });
  }
});

/**
 * GET /wallet-relay/status/:id
 * 
 * Desktop polls this to check if the mobile has responded.
 * Alternative to WebSocket push.
 * 
 * Returns: {
 *   status: "pending" | "signed" | "submitted" | "expired",
 *   result?: { address, publicKey, hash, txResult, ... }
 * }
 */
router.get('/status/:id', relayRateLimiters.status, async (req, res) => {
  const challenge = await challengeGet(req.params.id);

  if (!challenge) {
    return res.status(404).json({ error: 'Challenge not found or expired' });
  }

  if (Date.now() > challenge.expiresAt && challenge.status === 'pending') {
    await challengeDel(req.params.id);
    return res.json({ status: 'expired' });
  }

  // SECURITY: Only return safe fields — never expose tx_blob or full publicKey
  const safeResult = challenge.result ? {
    address: challenge.result.address,
    hash: challenge.result.hash,
    txResult: challenge.result.txResult,
    signedAt: challenge.result.signedAt,
    submittedAt: challenge.result.submittedAt,
    // For connect flow: include publicKey and addresses (needed by desktop)
    ...(challenge.type === 'connect' && {
      publicKey: challenge.result.publicKey,
      addresses: challenge.result.addresses,
    }),
    // For rejected challenges: expose XRPL error codes for HTTP polling fallback
    // (not sensitive — these are standard XRPL engine result strings e.g. "temBAD_AMOUNT")
    ...(challenge.status === 'rejected' && {
      engineResult: challenge.result.engineResult,
      engineMessage: challenge.result.engineMessage,
    }),
  } : null;

  res.json({
    status: challenge.status,
    result: safeResult,
  });
});

/**
 * GET /wallet-relay/ping
 * Mobile uses this to check relay connectivity.
 */
router.get('/ping', (_req, res) => {
  res.json({ ok: true, timestamp: Date.now() });
});

// --- Helpers ---

function getRelayOrigin(req) {
  const proto = req.get('x-forwarded-proto') || req.protocol;
  const host = req.get('x-forwarded-host') || req.get('host');
  return `${proto}://${host}`;
}

// --- Exports ---
module.exports = router;
module.exports.setWebSocketNotifier = setWebSocketNotifier;
module.exports.setXrplSubmitter = setXrplSubmitter;
module.exports.setXrplAutofill = setXrplAutofill;
