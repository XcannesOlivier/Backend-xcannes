const settings = require('../config/settings.json');
const pythFeeds = require('../config/pythFeeds.json');

const externalFeeds = (pythFeeds.feeds || []).map((feed) => ({
  ...feed,
  symbol: feed.symbol.toUpperCase()
}));

const externalFeedMap = new Map(externalFeeds.map((feed) => [feed.symbol, feed]));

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

  // Vérifier dans les feeds Pyth (externes)
  const pythFeed = externalFeedMap.get(`${base}_${counter}`);
  if (pythFeed) {
    return {
      base: pythFeed.base,
      counter: pythFeed.quote,
      issuer: null,
      counterIssuer: null,
      source: 'pyth',
      category: pythFeed.category,
      displayOnly: true
    };
  }

  return null;
}

function resolveSymbol(rawPair) {
  if (!rawPair) return null;
  const upper = rawPair.toUpperCase();
  const pair = findPair(upper);
  if (pair) {
    if (pair.source === 'pyth') {
      const feed = externalFeedMap.get(upper);
      if (feed) {
        return {
          type: 'external',
          symbol: feed.symbol,
          feed
        };
      }
    }
    return {
      type: 'xrpl',
      symbol: formatPairKey(pair.base, pair.counter),
      pair
    };
  }
  const external = externalFeedMap.get(upper);
  if (external) {
    return {
      type: 'external',
      symbol: external.symbol,
      feed: external
    };
  }
  return null;
}

module.exports = {
  formatPairKey,
  findPair,
  resolveSymbol,
  externalFeedMap,
  externalFeeds
};
