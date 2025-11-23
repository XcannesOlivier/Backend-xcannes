require('dotenv').config({ path: require('path').resolve(__dirname, '../.env') });
const http = require('http');
const url = require('url');
const { connectXRPL } = require('./xrplClient');
const settings = require('../config/settings.json');

const PORT = process.env.API_PORT || 3001;
const ALLOWED_ORIGINS = process.env.ALLOWED_ORIGINS || '*'; // À configurer dans .env

// Cache pour les données
let orderbookCache = {};
let lastTradesCache = [];
let botsStatusCache = [];

// Headers CORS
function setCorsHeaders(res, origin) {
  res.setHeader('Access-Control-Allow-Origin', ALLOWED_ORIGINS);
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
  res.setHeader('Content-Type', 'application/json');
}

// Routes
const routes = {
  // Health check
  '/health': async () => {
    return {
      status: 'ok',
      timestamp: new Date().toISOString(),
      services: {
        xrpl: 'connected',
        pairs: settings.pairs.length
      }
    };
  },

  // Liste des paires de trading
  '/pairs': async () => {
    return {
      pairs: settings.pairs.map(p => ({
        base: p.base,
        counter: p.counter,
        issuer: p.issuer,
        counterIssuer: p.counterIssuer
      }))
    };
  },

  // Orderbook pour une paire
  '/orderbook': async (params) => {
    const base = params.base || 'XCS';
    const counter = params.counter || 'XRP';
    
    const pair = settings.pairs.find(p => 
      p.base === base && p.counter === counter
    );
    
    if (!pair) {
      throw { status: 404, message: 'Paire non trouvée' };
    }

    const client = await connectXRPL();
    
    const toCurrency = (code, issuer) => {
      if (code === 'XRP') return { currency: 'XRP' };
      return { currency: code, issuer };
    };

    const takerGets = toCurrency(pair.base, pair.issuer);
    const takerPays = toCurrency(pair.counter, pair.counterIssuer);

    const response = await client.request({
      command: 'book_offers',
      taker_gets: takerGets,
      taker_pays: takerPays,
      limit: 20,
      ledger_index: 'validated'
    });

    return {
      pair: `${base}/${counter}`,
      offers: response.result.offers || [],
      timestamp: new Date().toISOString()
    };
  }
};

// Serveur HTTP
const server = http.createServer(async (req, res) => {
  const parsedUrl = url.parse(req.url, true);
  const pathname = parsedUrl.pathname;
  const params = parsedUrl.query;

  setCorsHeaders(res);

  // Handle OPTIONS preflight
  if (req.method === 'OPTIONS') {
    res.writeHead(204);
    res.end();
    return;
  }

  try {
    // Route matching
    const handler = routes[pathname];
    
    if (!handler) {
      res.writeHead(404);
      res.end(JSON.stringify({ error: 'Route non trouvée' }));
      return;
    }

    const data = await handler(params);
    res.writeHead(200);
    res.end(JSON.stringify(data, null, 2));
    
  } catch (err) {
    const status = err.status || 500;
    res.writeHead(status);
    res.end(JSON.stringify({ 
      error: err.message || 'Erreur serveur',
      status 
    }));
    console.error(`❌ Erreur API ${pathname}:`, err);
  }
});

server.listen(PORT, '0.0.0.0', () => {
  console.log(`✅ API Server lancé sur http://0.0.0.0:${PORT}`);
  console.log(`📡 Routes disponibles :`);
  console.log(`   GET /health`);
  console.log(`   GET /pairs`);
  console.log(`   GET /orderbook?base=XCS&counter=XRP`);
});

// Graceful shutdown
process.on('SIGINT', () => {
  console.log('\n🛑 Arrêt de l\'API Server...');
  server.close(() => {
    console.log('✅ API Server arrêté');
    process.exit(0);
  });
});
