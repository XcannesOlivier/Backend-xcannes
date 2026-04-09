const { encodeXrplCurrencyCode } = require('../utils/currency');
const { normalizeDirection, normalizeQuoteRequest } = require('./xrplDexQuote');

const XRPL_SWAP_FLAG_IOC = 0x00020000;
const XRPL_SWAP_FLAG_SELL = 0x00080000;
const XRPL_DROPS_PER_XRP = 1_000_000;
const RLUSD_DECIMALS = 6;

function roundScaled(value, scale, mode) {
  const scaled = Number(value) * scale;
  if (!Number.isFinite(scaled) || scaled <= 0) return Number.NaN;
  if (mode === 'ceil') return Math.ceil(scaled);
  if (mode === 'floor') return Math.floor(scaled);
  return Math.round(scaled);
}

function formatIssuedValue(value, mode = 'round') {
  const scaled = roundScaled(value, 10 ** RLUSD_DECIMALS, mode);
  if (!Number.isFinite(scaled) || scaled <= 0) return null;
  const normalized = (scaled / 10 ** RLUSD_DECIMALS).toFixed(RLUSD_DECIMALS);
  return normalized.replace(/\.?0+$/, '') || '0';
}

function formatXrpDrops(value, mode = 'round') {
  const drops = roundScaled(value, XRPL_DROPS_PER_XRP, mode);
  if (!Number.isFinite(drops) || drops <= 0) return null;
  return String(drops);
}

function clampSlippageBps(value) {
  if (value == null || value === '') return 100;
  const parsed = Number.parseInt(value, 10);
  if (!Number.isFinite(parsed) || parsed < 0 || parsed > 10_000) {
    throw new Error('Invalid slippageBps');
  }
  return parsed;
}

function inferSwapMode(direction, requestAmountKind) {
  const soldAsset = direction === 'XRP_TO_RLUSD' ? 'XRP' : 'RLUSD';
  return requestAmountKind === soldAsset ? 'exact_input' : 'exact_output';
}

function requirePositiveInteger(value, fieldName) {
  if (value == null || value === '') return null;
  const parsed = Number.parseInt(value, 10);
  if (!Number.isFinite(parsed) || parsed <= 0) {
    throw new Error(`Invalid ${fieldName}`);
  }
  return parsed;
}

function buildIssuedAmount({ currency, issuer, value, mode = 'round' } = {}) {
  const normalizedValue = formatIssuedValue(value, mode);
  if (!normalizedValue) {
    throw new Error(`Invalid ${currency} value`);
  }
  return {
    currency: encodeXrplCurrencyCode(currency),
    issuer,
    value: normalizedValue,
  };
}

function buildRlusdXrpSwapTx({ account, direction, amountRlusd, amountXrp, slippageBps = 100, quote, sequence, fee = '12', lastLedgerSequence, rlusdIssuer } = {}) {
  const normalizedDirection = normalizeDirection(direction);
  const { requestAmountKind } = normalizeQuoteRequest({ amountRlusd, amountXrp });
  const mode = inferSwapMode(normalizedDirection, requestAmountKind);
  const safeSlippageBps = clampSlippageBps(slippageBps);
  const slippageMultiplierUp = 1 + safeSlippageBps / 10_000;
  const slippageMultiplierDown = Math.max(0, 1 - safeSlippageBps / 10_000);

  if (!account || typeof account !== 'string') {
    throw new Error('Invalid account');
  }
  if (!quote || !quote.liquidityOk) {
    throw new Error('Insufficient XRPL liquidity for swap');
  }
  if (!rlusdIssuer || typeof rlusdIssuer !== 'string') {
    throw new Error('Invalid RLUSD issuer');
  }

  let takerGets;
  let takerPays;
  let flags = XRPL_SWAP_FLAG_IOC;

  if (normalizedDirection === 'XRP_TO_RLUSD') {
    if (mode === 'exact_input') {
      takerGets = formatXrpDrops(amountXrp, 'round');
      takerPays = buildIssuedAmount({
        currency: 'RLUSD',
        issuer: rlusdIssuer,
        value: Number(quote.amountRlusdFilled) * slippageMultiplierDown,
        mode: 'floor',
      });
      flags |= XRPL_SWAP_FLAG_SELL;
    } else {
      takerGets = formatXrpDrops(Number(quote.xrpAmount) * slippageMultiplierUp, 'ceil');
      takerPays = buildIssuedAmount({
        currency: 'RLUSD',
        issuer: rlusdIssuer,
        value: amountRlusd,
        mode: 'round',
      });
    }
  } else if (mode === 'exact_input') {
    takerGets = buildIssuedAmount({
      currency: 'RLUSD',
      issuer: rlusdIssuer,
      value: amountRlusd,
      mode: 'round',
    });
    takerPays = formatXrpDrops(Number(quote.xrpAmount) * slippageMultiplierDown, 'floor');
    flags |= XRPL_SWAP_FLAG_SELL;
  } else {
    takerGets = buildIssuedAmount({
      currency: 'RLUSD',
      issuer: rlusdIssuer,
      value: Number(quote.amountRlusdFilled) * slippageMultiplierUp,
      mode: 'ceil',
    });
    takerPays = formatXrpDrops(amountXrp, 'round');
  }

  if (!takerGets || !takerPays) {
    throw new Error('Unable to build swap amounts');
  }

  const txjson = {
    TransactionType: 'OfferCreate',
    Account: account,
    TakerGets: takerGets,
    TakerPays: takerPays,
    Flags: flags,
    Fee: String(fee || '12'),
  };

  const safeSequence = requirePositiveInteger(sequence, 'sequence');
  if (safeSequence != null) txjson.Sequence = safeSequence;
  const safeLastLedgerSequence = requirePositiveInteger(lastLedgerSequence, 'lastLedgerSequence');
  if (safeLastLedgerSequence != null) txjson.LastLedgerSequence = safeLastLedgerSequence;

  return {
    direction: normalizedDirection,
    mode,
    slippageBps: safeSlippageBps,
    flags,
    txjson,
  };
}

module.exports = {
  XRPL_SWAP_FLAG_IOC,
  XRPL_SWAP_FLAG_SELL,
  inferSwapMode,
  buildRlusdXrpSwapTx,
};
