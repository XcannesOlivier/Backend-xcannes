const XRP_DROPS_PER_XRP = 1_000_000;
const { normalizeCurrencyCode } = require('../utils/currency');

function parseXrpAmount(amount) {
  if (amount === null || amount === undefined) return Number.NaN;
  if (typeof amount === 'string' || typeof amount === 'number') {
    const drops = Number(amount);
    if (!Number.isFinite(drops)) return Number.NaN;
    return drops / XRP_DROPS_PER_XRP;
  }
  return Number.NaN;
}

function parseIouAmount(amount, expectedCurrency) {
  if (!amount || typeof amount !== 'object') return Number.NaN;
  const currency = normalizeCurrencyCode(String(amount.currency || ''));
  if (!currency) return Number.NaN;
  if (expectedCurrency && currency !== String(expectedCurrency).toUpperCase()) {
    return Number.NaN;
  }
  const value = Number(amount.value);
  if (!Number.isFinite(value)) return Number.NaN;
  return value;
}

function normalizeDirection(direction) {
  const normalizedDirection = String(direction || '').trim().toUpperCase();
  if (normalizedDirection !== 'XRP_TO_RLUSD' && normalizedDirection !== 'RLUSD_TO_XRP') {
    throw new Error('Invalid direction');
  }
  return normalizedDirection;
}

function normalizeQuoteRequest({ amountRlusd, amountXrp } = {}) {
  const requestedRlusd = Number(amountRlusd);
  const requestedXrp = Number(amountXrp);
  const hasRlusd = Number.isFinite(requestedRlusd) && requestedRlusd > 0;
  const hasXrp = Number.isFinite(requestedXrp) && requestedXrp > 0;

  if (hasRlusd === hasXrp) {
    throw new Error('Provide exactly one of amountRlusd or amountXrp');
  }

  return hasRlusd
    ? { requestAmountKind: 'RLUSD', requestAmount: requestedRlusd }
    : { requestAmountKind: 'XRP', requestAmount: requestedXrp };
}

function bestPriceFromOffer(offer, { direction }) {
  const gets = offer?.taker_gets_funded ?? offer?.TakerGets;
  const pays = offer?.taker_pays_funded ?? offer?.TakerPays;

  if (direction === 'XRP_TO_RLUSD') {
    const rlusdGets = parseIouAmount(gets, 'RLUSD');
    const xrpPays = parseXrpAmount(pays);
    if (!Number.isFinite(rlusdGets) || rlusdGets <= 0) return null;
    if (!Number.isFinite(xrpPays) || xrpPays <= 0) return null;
    return {
      rlusdPerXrp: rlusdGets / xrpPays,
      xrpPerRlusd: xrpPays / rlusdGets,
    };
  }

  if (direction === 'RLUSD_TO_XRP') {
    const xrpGets = parseXrpAmount(gets);
    const rlusdPays = parseIouAmount(pays, 'RLUSD');
    if (!Number.isFinite(rlusdPays) || rlusdPays <= 0) return null;
    if (!Number.isFinite(xrpGets) || xrpGets <= 0) return null;
    return {
      rlusdPerXrp: rlusdPays / xrpGets,
      xrpPerRlusd: xrpGets / rlusdPays,
    };
  }

  return null;
}

function simulateRlusdXrpQuote({ offers, direction, amountRlusd, amountXrp }) {
  const normalizedDirection = normalizeDirection(direction);
  const { requestAmountKind, requestAmount } = normalizeQuoteRequest({ amountRlusd, amountXrp });

  const list = Array.isArray(offers) ? offers : [];
  let remaining = requestAmount;
  let xrpTotal = 0;
  let rlusdTotal = 0;
  let offersUsed = 0;

  for (const offer of list) {
    if (!(remaining > 0)) break;

    const gets = offer?.taker_gets_funded ?? offer?.TakerGets;
    const pays = offer?.taker_pays_funded ?? offer?.TakerPays;

    if (normalizedDirection === 'XRP_TO_RLUSD') {
      const offerRlusd = parseIouAmount(gets, 'RLUSD');
      const offerXrp = parseXrpAmount(pays);
      if (!Number.isFinite(offerRlusd) || offerRlusd <= 0) continue;
      if (!Number.isFinite(offerXrp) || offerXrp <= 0) continue;

      if (requestAmountKind === 'RLUSD') {
        const fillRlusd = Math.min(remaining, offerRlusd);
        const fillXrp = offerXrp * (fillRlusd / offerRlusd);
        if (!Number.isFinite(fillXrp) || fillXrp <= 0) continue;

        remaining -= fillRlusd;
        rlusdTotal += fillRlusd;
        xrpTotal += fillXrp;
      } else {
        const fillXrp = Math.min(remaining, offerXrp);
        const fillRlusd = offerRlusd * (fillXrp / offerXrp);
        if (!Number.isFinite(fillRlusd) || fillRlusd <= 0) continue;

        remaining -= fillXrp;
        xrpTotal += fillXrp;
        rlusdTotal += fillRlusd;
      }

      offersUsed += 1;
      continue;
    }

    const offerXrp = parseXrpAmount(gets);
    const offerRlusd = parseIouAmount(pays, 'RLUSD');
    if (!Number.isFinite(offerRlusd) || offerRlusd <= 0) continue;
    if (!Number.isFinite(offerXrp) || offerXrp <= 0) continue;

    if (requestAmountKind === 'RLUSD') {
      const fillRlusd = Math.min(remaining, offerRlusd);
      const fillXrp = offerXrp * (fillRlusd / offerRlusd);
      if (!Number.isFinite(fillXrp) || fillXrp <= 0) continue;

      remaining -= fillRlusd;
      rlusdTotal += fillRlusd;
      xrpTotal += fillXrp;
    } else {
      const fillXrp = Math.min(remaining, offerXrp);
      const fillRlusd = offerRlusd * (fillXrp / offerXrp);
      if (!Number.isFinite(fillRlusd) || fillRlusd <= 0) continue;

      remaining -= fillXrp;
      xrpTotal += fillXrp;
      rlusdTotal += fillRlusd;
    }

    offersUsed += 1;
  }

  const epsilon = 1e-9;
  const liquidityOk = remaining <= epsilon;
  const best = list.length ? bestPriceFromOffer(list[0], { direction: normalizedDirection }) : null;

  const effectiveRlusdPerXrp =
    Number.isFinite(xrpTotal) && xrpTotal > 0 && Number.isFinite(rlusdTotal) && rlusdTotal > 0
      ? rlusdTotal / xrpTotal
      : null;
  const effectiveXrpPerRlusd =
    Number.isFinite(xrpTotal) && xrpTotal > 0 && Number.isFinite(rlusdTotal) && rlusdTotal > 0
      ? xrpTotal / rlusdTotal
      : null;

  return {
    direction: normalizedDirection,
    requestAmountKind,
    amountRlusdRequested: requestAmountKind === 'RLUSD' ? requestAmount : null,
    amountRlusdFilled: rlusdTotal,
    amountXrpRequested: requestAmountKind === 'XRP' ? requestAmount : null,
    amountXrpFilled: xrpTotal,
    xrpAmount: xrpTotal,
    liquidityOk,
    offersUsed,
    bestRlusdPerXrp: best?.rlusdPerXrp ?? null,
    bestXrpPerRlusd: best?.xrpPerRlusd ?? null,
    effectiveRlusdPerXrp,
    effectiveXrpPerRlusd,
  };
}

module.exports = {
  normalizeDirection,
  normalizeQuoteRequest,
  simulateRlusdXrpQuote,
};
