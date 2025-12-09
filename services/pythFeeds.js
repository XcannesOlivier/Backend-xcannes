const rawConfig = require('../config/pythFeeds.json');

function normalizeCategory(category) {
  return 'pyth';
}

function normalizeFeed(feed) {
  return {
    ...feed,
    symbol: String(feed.symbol || '').toUpperCase(),
    base: String(feed.base || '').toUpperCase(),
    quote: String(feed.quote || '').toUpperCase(),
    category: 'pyth', // catégorie unique
    pythId: process.env[feed.envVar] || feed.pythId || null
  };
}

function buildPythFeeds({ includeInactive = true } = {}) {
  const normalized = (rawConfig.feeds || []).map(normalizeFeed);
  const feeds = includeInactive ? normalized : normalized.filter((feed) => feed.pythId);

  const feedBySymbol = new Map(feeds.map((feed) => [feed.symbol, feed]));
  const feedById = new Map(
    feeds
      .filter((feed) => feed.pythId)
      .map((feed) => [feed.pythId.toLowerCase().replace(/^0x/, ''), feed])
  );

  return { feeds, feedBySymbol, feedById };
}

function logInactiveFeeds(feeds) {
  feeds
    .filter((feed) => !feed.pythId)
    .forEach((feed) => {
      console.warn(
        `⚠️  Flux ${feed.symbol} ignoré: définir ${feed.envVar} dans l'environnement (.env) pour activer ce marché`
      );
    });
}

module.exports = {
  buildPythFeeds,
  logInactiveFeeds,
  normalizeCategory
};
