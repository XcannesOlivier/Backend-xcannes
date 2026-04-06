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

function bestPriceFromOffer(offer, { direction }) {
  // direction:
  // - XRP_TO_RLUSD: taker pays XRP, gets RLUSD (RLUSD per 1 XRP)
  // - RLUSD_TO_XRP: taker pays RLUSD, gets XRP (RLUSD per 1 XRP)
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

function simulateRlusdXrpQuote({ offers, direction, amountRlusd }) {
  const normalizedDirection = String(direction || '').trim().toUpperCase();
  if (normalizedDirection !== 'XRP_TO_RLUSD' && normalizedDirection !== 'RLUSD_TO_XRP') {
    throw new Error('Invalid direction');
  }

  const requested = Number(amountRlusd);
  if (!Number.isFinite(requested) || requested <= 0) {
    throw new Error('Invalid amountRlusd');
  }

  const list = Array.isArray(offers) ? offers : [];
  let remainingRlusd = requested;
  let xrpTotal = 0;
  let offersUsed = 0;

  for (const offer of list) {
    if (!(remainingRlusd > 0)) break;

    const gets = offer?.taker_gets_funded ?? offer?.TakerGets;
    const pays = offer?.taker_pays_funded ?? offer?.TakerPays;

    if (normalizedDirection === 'XRP_TO_RLUSD') {
      const offerRlusd = parseIouAmount(gets, 'RLUSD');
      const offerXrp = parseXrpAmount(pays);
      if (!Number.isFinite(offerRlusd) || offerRlusd <= 0) continue;
      if (!Number.isFinite(offerXrp) || offerXrp <= 0) continue;

      const fillRlusd = Math.min(remainingRlusd, offerRlusd);
      const fillXrp = offerXrp * (fillRlusd / offerRlusd);
      if (!Number.isFinite(fillXrp) || fillXrp <= 0) continue;

      remainingRlusd -= fillRlusd;
      xrpTotal += fillXrp;
      offersUsed += 1;
      continue;
    }

    // RLUSD_TO_XRP
    const offerXrp = parseXrpAmount(gets);
    const offerRlusd = parseIouAmount(pays, 'RLUSD');
    if (!Number.isFinite(offerRlusd) || offerRlusd <= 0) continue;
    if (!Number.isFinite(offerXrp) || offerXrp <= 0) continue;

    const fillRlusd = Math.min(remainingRlusd, offerRlusd);
    const fillXrp = offerXrp * (fillRlusd / offerRlusd);
    if (!Number.isFinite(fillXrp) || fillXrp <= 0) continue;

    remainingRlusd -= fillRlusd;
    xrpTotal += fillXrp;
    offersUsed += 1;
  }

  const filledRlusd = requested - remainingRlusd;
  const epsilon = 1e-9;
  const liquidityOk = remainingRlusd <= epsilon;
  const best = list.length ? bestPriceFromOffer(list[0], { direction: normalizedDirection }) : null;

  const effectiveRlusdPerXrp =
    Number.isFinite(xrpTotal) && xrpTotal > 0 && Number.isFinite(filledRlusd) && filledRlusd > 0
      ? filledRlusd / xrpTotal
      : null;
  const effectiveXrpPerRlusd =
    Number.isFinite(xrpTotal) && xrpTotal > 0 && Number.isFinite(filledRlusd) && filledRlusd > 0
      ? xrpTotal / filledRlusd
      : null;

  return {
    direction: normalizedDirection,
    amountRlusdRequested: requested,
    amountRlusdFilled: filledRlusd,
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
  simulateRlusdXrpQuote,
};
