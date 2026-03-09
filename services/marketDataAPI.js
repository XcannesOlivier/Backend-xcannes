require('dotenv').config({ path: require('path').resolve(__dirname, '../.env') });
const http = require('http');
const url = require('url');
const { mongoClient } = require('../utils/mongoClient');
const { EXCLUDED_FAWAZ_CURRENCY_SET } = require('../utils/fawazExcludedCurrencies');
const { createOriginPolicy, isOriginAllowed: isOriginAllowedByPolicy } = require('../utils/originPolicy');

// Connexion MongoDB (optionnelle - n'affecte pas le reste si échec)
mongoClient.connect().catch(err => console.warn('⚠️  MongoDB non disponible:', err.message));

const resolvedPort = parseInt(process.env.MARKET_API_PORT || process.env.MARKET_DATA_PORT || '3003', 10);
const PORT = Number.isFinite(resolvedPort) ? resolvedPort : 3003;
const RAW_ALLOWED_ORIGINS = process.env.ALLOWED_ORIGINS || '*';

const FX_CURRENCIES_CACHE_TTL_MS = parseInt(
  process.env.FX_CURRENCIES_CACHE_TTL_MS || String(60 * 60 * 1000),
  10
);
const fxCurrenciesCache = {
  data: null,
  timestamp: 0
};

const FX_CODE_ALIASES = {
  SOL: 'PEN'
};

const FX_CODE_DISPLAY_OVERRIDES = {
  PEN: {
    code: 'SOL',
    name: 'Sol',
    symbol: 'USD/SOL'
  }
};

function normalizeFxCode(code) {
  const upper = String(code || '').toUpperCase();
  return FX_CODE_ALIASES[upper] || upper;
}

function applyFxDisplayOverride(code, name, symbol) {
  const override = FX_CODE_DISPLAY_OVERRIDES[code];
  if (!override) {
    return { code, name, symbol };
  }
  return {
    code: override.code || code,
    name: override.name || name,
    symbol: override.symbol || symbol
  };
}

const MARKET_ORIGIN_POLICY = createOriginPolicy({
  envValue: RAW_ALLOWED_ORIGINS,
  allowAllByDefault: true,
});

function isOriginAllowed(origin) {
  return isOriginAllowedByPolicy(origin, MARKET_ORIGIN_POLICY, { allowMissingOrigin: true });
}

function setCorsHeaders(req, res) {
  const origin = req.headers.origin;

  if (isOriginAllowed(origin)) {
    if (MARKET_ORIGIN_POLICY.allowAll) {
      res.setHeader('Access-Control-Allow-Origin', '*');
    } else if (origin) {
      res.setHeader('Access-Control-Allow-Origin', origin);
    }
    res.setHeader('Vary', 'Origin');
  }

  res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  res.setHeader('Content-Type', 'application/json');
}



/**
 * 📃 Liste des devises disponibles (EOD Fawaz)
 * Retourne un tableau [{ code, name, symbol }]
 */
async function listFawazCurrencies() {
  const now = Date.now();
  if (
    fxCurrenciesCache.data &&
    now - fxCurrenciesCache.timestamp < FX_CURRENCIES_CACHE_TTL_MS
  ) {
    return fxCurrenciesCache.data;
  }

  if (!mongoClient.isConnected) {
    const db = await mongoClient.connect();
    if (!db) {
      throw { status: 503, message: 'MongoDB requis pour les données EOD Fawaz' };
    }
  }

  const coll = mongoClient.db.collection('mongo_fawaz_prices_eod');
  const quotes = (await coll.distinct('quote'))
    .map((code) => String(code).toUpperCase())
    .filter((code) => !EXCLUDED_FAWAZ_CURRENCY_SET.has(code));

  const results = [];
  for (const code of quotes) {
    const doc = await coll.findOne({ quote: code }, { sort: { timestamp: -1 } });
    if (!doc) continue;
    const name =
      typeof doc.name === 'string'
        ? doc.name.split('/')[1]?.trim() || doc.name
        : code;
    const display = applyFxDisplayOverride(code, name, doc.symbol);
    results.push(display);
  }

  // Trier alphabétiquement par code
  results.sort((a, b) => a.code.localeCompare(b.code));
  fxCurrenciesCache.data = results;
  fxCurrenciesCache.timestamp = Date.now();
  return results;
}

// Routes
const routes = {
  // GET /health - Health check
  '/health': async () => {
    return {
      status: 'ok',
      timestamp: new Date().toISOString(),
      services: {
        mongodb: mongoClient.isConnected ? 'connected' : 'disconnected',
      }
    };
  },

  // GET /api/v1/fx/currencies - Liste des devises Fawaz disponibles
  '/api/v1/fx/currencies': async () => {
    const currencies = await listFawazCurrencies();
    return {
      success: true,
      data: currencies
    };
  },

  // GET /api/v1/fx/rate - Dernier taux de change EOD Fawaz (simple)
  '/api/v1/fx/rate': async (params) => {
    const inputBase = String(params.base || params.from || 'USD').toUpperCase();
    const inputQuote = String(params.quote || params.to || 'EUR').toUpperCase();

    const BASE = normalizeFxCode(inputBase);
    const QUOTE = normalizeFxCode(inputQuote);

    if (!BASE || !QUOTE) {
      throw { status: 400, message: 'Paramètres base et quote requis' };
    }
    if (EXCLUDED_FAWAZ_CURRENCY_SET.has(BASE) || EXCLUDED_FAWAZ_CURRENCY_SET.has(QUOTE)) {
      throw { status: 404, message: 'Devise retirée' };
    }
    if (BASE === QUOTE) {
      return { success: true, data: { base: BASE, quote: QUOTE, rate: 1, date: new Date().toISOString().slice(0, 10), source: 'identity' } };
    }

    if (!mongoClient.isConnected) {
      const db = await mongoClient.connect();
      if (!db) throw { status: 503, message: 'MongoDB requis pour les taux FX' };
    }

    const coll = mongoClient.db.collection('mongo_fawaz_prices_eod');

    async function latestPrice(symbol) {
      return coll.findOne({ symbol }, { sort: { date: -1 } });
    }

    let rate = null;
    let date = null;
    let source = 'fawaz';

    if (BASE === 'USD') {
      const doc = await latestPrice(`USD/${QUOTE}`);
      if (doc) { rate = Number(doc.price) || 0; date = doc.date; }
    } else if (QUOTE === 'USD') {
      const doc = await latestPrice(`USD/${BASE}`);
      if (doc) { const p = Number(doc.price) || 0; rate = p > 0 ? 1 / p : 0; date = doc.date; }
    } else {
      const [bDoc, qDoc] = await Promise.all([latestPrice(`USD/${BASE}`), latestPrice(`USD/${QUOTE}`)]);
      if (bDoc && qDoc) {
        const pb = Number(bDoc.price) || 0;
        const pq = Number(qDoc.price) || 0;
        rate = (pb > 0 && pq > 0) ? pq / pb : 0;
        date = qDoc.date;
      }
    }

    if (rate === null) {
      throw { status: 404, message: `Taux ${BASE}/${QUOTE} non disponible` };
    }

    const displayBase = applyFxDisplayOverride(BASE, BASE, `${BASE}/${QUOTE}`);
    const displayQuote = applyFxDisplayOverride(QUOTE, QUOTE, `${BASE}/${QUOTE}`);

    return {
      success: true,
      data: {
        base: displayBase.code,
        quote: displayQuote.code,
        rate,
        date: date || new Date().toISOString().slice(0, 10),
        source
      }
    };
  },

};

// Serveur HTTP
async function requestHandler(req, res) {
  const parsedUrl = url.parse(req.url, true);
  const pathname = parsedUrl.pathname;
  const params = parsedUrl.query;

  setCorsHeaders(req, res);

  if (req.method === 'OPTIONS') {
    res.writeHead(204);
    res.end();
    return;
  }

  try {
    // Extraire le path de base et le paramètre
    let route = pathname;
    const parts = pathname.split('/');
    
    // Routes exactes prioritaires
    if (pathname === '/api/v1/fx/currencies') {
      route = '/api/v1/fx/currencies';
    }
    else if (pathname === '/api/v1/fx/rate') {
      route = '/api/v1/fx/rate';
    }


    const handler = routes[route];
    
    if (!handler) {
      res.writeHead(404);
      res.end(JSON.stringify({ success: false, error: 'Route non trouvée' }));
      return;
    }

    const data = await handler(params);
    res.writeHead(200);
    res.end(JSON.stringify(data, null, 2));
    
  } catch (err) {
    const status = err.status || 500;
    res.writeHead(status);
    res.end(JSON.stringify({ 
      success: false,
      error: err.message || 'Erreur serveur'
    }));
    console.error(`❌ Erreur API ${pathname}:`, err);
  }
}

function createMarketDataServer() {
  return http.createServer(requestHandler);
}

const server = createMarketDataServer();

if (require.main === module) {
  server.listen(PORT, '0.0.0.0', () => {
    console.log(`✅ Market Data API (FX Fawaz) lancée sur http://0.0.0.0:${PORT}`);
    console.log(`📡 Endpoints disponibles :`);
    console.log(`   GET /api/v1/fx/currencies`);
    console.log(`   GET /api/v1/fx/rate?base=EUR&quote=USD`);
  });

  process.on('SIGINT', () => {
    console.log('\n🛑 Arrêt de FX Data API...');
    server.close(() => {
      console.log('✅ FX Data API arrêtée');
      process.exit(0);
    });
  });
}

module.exports = {
  routes,
  requestHandler,
  createMarketDataServer
};
