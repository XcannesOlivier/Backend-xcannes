const { xrplRequest } = require('./xrplClient');
const { encodeXrplCurrencyCode } = require('../utils/currency');
const { normalizeDirection } = require('./xrplDexQuote');

const BOOK_CACHE_TTL_MS = Number.parseInt(process.env.XRPL_BOOK_CACHE_TTL_MS || '3000', 10);
const BOOK_LIMIT = Number.parseInt(process.env.XRPL_BOOK_LIMIT || '40', 10);

const bookCache = new Map(); // key -> { ts, offers, ledgerIndex }

async function fetchRlusdXrpBookOffers({ direction, rlusdIssuer, requestFn = xrplRequest } = {}) {
  const normalizedDirection = normalizeDirection(direction);
  const issuer = String(rlusdIssuer || '').trim();
  if (!issuer) {
    throw new Error('Missing rlusdIssuer');
  }

  const key = `${normalizedDirection}:${issuer}`;
  const cached = bookCache.get(key);
  const now = Date.now();
  if (cached && now - cached.ts < BOOK_CACHE_TTL_MS) {
    return cached;
  }

  const rlusd = { currency: encodeXrplCurrencyCode('RLUSD'), issuer };
  const xrp = { currency: 'XRP' };

  const takerGets = normalizedDirection === 'XRP_TO_RLUSD' ? rlusd : xrp;
  const takerPays = normalizedDirection === 'XRP_TO_RLUSD' ? xrp : rlusd;

  const result = await requestFn({
    command: 'book_offers',
    taker_gets: takerGets,
    taker_pays: takerPays,
    ledger_index: 'validated',
    limit: BOOK_LIMIT,
  });

  const offers = result?.result?.offers || [];
  const ledgerIndex =
    Number(result?.result?.ledger_index ?? result?.result?.ledger_current_index) || null;

  const payload = { ts: now, offers, ledgerIndex };
  bookCache.set(key, payload);
  return payload;
}

module.exports = {
  fetchRlusdXrpBookOffers,
};
