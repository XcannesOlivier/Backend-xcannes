const settings = require('../config/settings.json');

const _unknownPairsLogged = new Set();

function formatPairKey(base, counter) {
  return `${base}_${counter}`;
}

function findPair(pairStr) {
  const [base, counter] = pairStr.split('_');

  const tradingPair = settings.pairs.find((p) => p.base === base && p.counter === counter);
  if (tradingPair) {
    return {
      base: tradingPair.base,
      counter: tradingPair.counter,
      issuer: tradingPair.issuer || null,
      counterIssuer: tradingPair.counterIssuer || null,
      source: tradingPair.source || 'xrpl',
      displayOnly: false
    };
  }

  return null;
}

function resolveSymbol(rawPair) {
  if (!rawPair) return null;
  const upper = rawPair.toUpperCase();
  const pair = findPair(upper);
  if (pair) {
    return {
      type: 'xrpl',
      symbol: formatPairKey(pair.base, pair.counter),
      pair
    };
  }
  // Log une seule fois par paire inconnue pour éviter les logs de plusieurs Go
  if (!_unknownPairsLogged.has(upper)) {
    _unknownPairsLogged.add(upper);
    console.warn(`[marketDataHelpers] resolveSymbol: paire inconnue "${upper}" (log unique)`);
  }
  return null;
}

module.exports = {
  formatPairKey,
  findPair,
  resolveSymbol
};
