/**
 * walletRateLimiters.js — Rate limiting middleware for wallet routes.
 */

const { resolveIntEnv } = require('./walletConstants');

// ─── Rate limiter factory ────────────────────────────────────────────────────

function createRateLimiter({ windowMs, max, envWindowVar, envMaxVar, label }) {
  const hits = new Map();
  let lastCleanup = Date.now();

  return (req, res, next) => {
    const ip = req.ip || req.socket?.remoteAddress || req.connection?.remoteAddress || 'unknown';
    const now = Date.now();
    const windowDuration = resolveIntEnv(envWindowVar, windowMs);
    const maxHits = resolveIntEnv(envMaxVar, max);
    const entry = hits.get(ip) || { count: 0, reset: now + windowDuration };

    if (now > entry.reset) {
      entry.count = 0;
      entry.reset = now + windowDuration;
    }

    entry.count += 1;
    hits.set(ip, entry);

    if (hits.size > 1000 || now - lastCleanup > windowDuration) {
      for (const [key, value] of hits.entries()) {
        if (now > value.reset) {
          hits.delete(key);
        }
      }
      lastCleanup = now;
    }

    if (entry.count > maxHits) {
      const retryAfter = Math.ceil((entry.reset - now) / 1000);
      console.warn(
        `[RateLimit] ${label || 'endpoint'} threshold exceeded`,
        {
          ip,
          limit: maxHits,
          windowMs: windowDuration,
          retryAfter,
        }
      );
      res.set('Retry-After', String(retryAfter));
      return res.status(429).json({ error: 'Too many requests', retryAfter });
    }

    next();
  };
}

// ─── Pre-configured rate limiters ────────────────────────────────────────────

const rateLimiters = {
  balance: createRateLimiter({
    windowMs: 60 * 1000,
    max: 30,
    envWindowVar: 'RATE_LIMIT_BALANCE_WINDOW_MS',
    envMaxVar: 'RATE_LIMIT_BALANCE_MAX',
    label: 'wallet_balance',
  }),
  xrplQuote: createRateLimiter({
    windowMs: 60 * 1000,
    max: 120,
    envWindowVar: 'RATE_LIMIT_XRPL_QUOTE_WINDOW_MS',
    envMaxVar: 'RATE_LIMIT_XRPL_QUOTE_MAX',
    label: 'wallet_xrpl_quote',
  }),
  walletCurrencyLines: createRateLimiter({
    windowMs: 60 * 1000,
    max: 60,
    envWindowVar: 'RATE_LIMIT_WALLET_CURRENCY_LINES_WINDOW_MS',
    envMaxVar: 'RATE_LIMIT_WALLET_CURRENCY_LINES_MAX',
    label: 'wallet_currency_lines',
  }),
  walletStatement: createRateLimiter({
    // Statements can legitimately fan out (pagination, background polling,
    // desktop panel + modals). Give it a dedicated, higher budget than
    // currency-lines to avoid cross-endpoint contention.
    windowMs: 60 * 1000,
    max: 180,
    envWindowVar: 'RATE_LIMIT_WALLET_STATEMENT_WINDOW_MS',
    envMaxVar: 'RATE_LIMIT_WALLET_STATEMENT_MAX',
    label: 'wallet_statement',
  }),
  activation: createRateLimiter({
    windowMs: 60 * 1000,
    max: 10,
    envWindowVar: 'RATE_LIMIT_ACTIVATION_WINDOW_MS',
    envMaxVar: 'RATE_LIMIT_ACTIVATION_MAX',
    label: 'wallet_activation',
  }),
  txStatus: createRateLimiter({
    windowMs: 60 * 1000,
    max: 20,
    envWindowVar: 'RATE_LIMIT_TX_STATUS_WINDOW_MS',
    envMaxVar: 'RATE_LIMIT_TX_STATUS_MAX',
    label: 'wallet_tx_status',
  }),
};

// ─── Exports ─────────────────────────────────────────────────────────────────

module.exports = {
  createRateLimiter,
  rateLimiters,
};
