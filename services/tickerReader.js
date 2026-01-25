require('dotenv').config({ path: require('path').resolve(__dirname, '../.env') });

const settings = require('../config/settings.json');
const { xrplRequest } = require('./xrplClient');
const { toCurrency } = require('../utils/currency');
const { calculatePrice } = require('../utils/xrplHelpers');
const { setJSON, publish } = require('../utils/cacheClient');

const tradingPairs = Array.isArray(settings.pairs) ? settings.pairs : [];
const UPDATE_INTERVAL_MS = parseInt(process.env.TICKER_UPDATE_INTERVAL_MS || '30000', 10);
const DEFAULT_CACHE_TTL = Math.max(10, Math.ceil(UPDATE_INTERVAL_MS / 1000) * 2);
const TICKER_CACHE_TTL = parseInt(process.env.CACHE_TICKER_TTL || String(DEFAULT_CACHE_TTL), 10);

function resolveIssuer(pair, side) {
  if (!pair) return null;
  if (side === 'base') {
    return pair.baseIssuer || pair.issuer || null;
  }
  return pair.counterIssuer || pair.issuer || null;
}

async function fetchBestPrices(pair) {
  const baseIssuer = resolveIssuer(pair, 'base');
  const counterIssuer = resolveIssuer(pair, 'counter');
  const takerGets = toCurrency(pair.base, baseIssuer);
  const takerPays = toCurrency(pair.counter, counterIssuer);

  const [askBook, bidBook] = await Promise.all([
    xrplRequest({
      command: 'book_offers',
      taker_gets: takerGets,
      taker_pays: takerPays,
      limit: 1,
      ledger_index: 'validated',
    }),
    xrplRequest({
      command: 'book_offers',
      taker_gets: takerPays,
      taker_pays: takerGets,
      limit: 1,
      ledger_index: 'validated',
    }),
  ]);

  const bestAsk = askBook?.result?.offers?.[0];
  const bestBid = bidBook?.result?.offers?.[0];
  const askPrice = bestAsk ? calculatePrice(bestAsk) : 0;
  const bidBasePrice = bestBid ? calculatePrice(bestBid) : 0;
  const bidPrice = bidBasePrice > 0 ? 1 / bidBasePrice : 0;

  return { askPrice, bidPrice };
}

async function updateTickers() {
  if (updateTickers.isRunning) {
    return;
  }
  updateTickers.isRunning = true;
  const totals = { success: 0, failed: 0 };

  try {
    for (const pair of tradingPairs) {
      const pairKey = `${pair.base}_${pair.counter}`;

      try {
        const { askPrice, bidPrice } = await fetchBestPrices(pair);
        if (!askPrice && !bidPrice) {
          totals.failed += 1;
          continue;
        }

        const lastPrice = askPrice > 0 ? askPrice : bidPrice;
        const timestamp = Date.now();
        const payload = {
          symbol: pairKey,
          askPrice,
          bidPrice,
          lastPrice,
          timestamp,
          source: 'xrpl',
        };

        await setJSON(`ticker:${pairKey}`, payload, TICKER_CACHE_TTL);
        await publish(`ticker:update:${pairKey}`, payload);

        totals.success += 1;
      } catch (error) {
        totals.failed += 1;
        console.error(`Erreur ticker ${pairKey}:`, error?.message || error);
      }
    }
  } finally {
    updateTickers.isRunning = false;
  }

  console.log(`TickerReader : ${totals.success} paires mises a jour, ${totals.failed} en echec`);
}

async function startService() {
  console.log(`TickerReader demarre (intervalle: ${UPDATE_INTERVAL_MS / 1000}s)`);

  await updateTickers();

  setInterval(() => {
    updateTickers().catch((err) => {
      console.error('Erreur dans la boucle ticker:', err.message);
    });
  }, UPDATE_INTERVAL_MS);
}

startService();
