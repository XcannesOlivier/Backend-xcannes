require('dotenv').config({ path: require('path').resolve(__dirname, '../.env') });
const WebSocket = require('ws');
const { connectXRPL } = require('./xrplClient');
const { parseAmount, calculatePrice } = require('../utils/xrplHelpers');
const { mongoClient } = require('../utils/mongoClient');
const settings = require('../config/settings.json');

const WS_PORT = process.env.WS_PORT || 3002;
const ALLOWED_ORIGINS = process.env.ALLOWED_ORIGINS || '*';

// Serveur WebSocket
const wss = new WebSocket.Server({
  port: WS_PORT,
  verifyClient: (info) => {
    const origin = info.origin || info.req.headers.origin;
    if (ALLOWED_ORIGINS === '*') return true;
    return ALLOWED_ORIGINS.split(',').includes(origin);
  }
});

// Clients connectés avec leurs abonnements
const clients = new Map(); // Map<WebSocket, { subscriptions: Set<string>, ip: string }>

// Cache des données de marché
const marketCache = {
  tickers: new Map(),
  orderbooks: new Map(),
  lastUpdated: new Map()
};

// État du fallback MongoDB
let fallbackMode = false;
let fallbackCount = 0;
let lastFallbackReset = Date.now();

// Monitoring
let xrplRequestCount = 0;
let xrplErrorCount = 0;
let lastMonitoringReset = Date.now();

console.log(`🚀 WebSocket Server Enhanced lancé sur ws://0.0.0.0:${WS_PORT}`);

// Helpers
function formatPairKey(base, counter) {
  return `${base}_${counter}`;
}

function findPair(pairStr) {
  const [base, counter] = pairStr.split('_');
  return settings.pairs.find(p => p.base === base && p.counter === counter);
}

// Diffuser aux clients abonnés à un canal spécifique
function broadcastToChannel(channel, data) {
  const payload = JSON.stringify(data);
  let count = 0;
  clients.forEach((clientInfo, ws) => {
    if (clientInfo.subscriptions.has(channel) && ws.readyState === WebSocket.OPEN) {
      ws.send(payload);
      count++;
    }
  });
  if (count > 0) {
    console.log(`📡 Broadcast ${data.type} sur ${channel} → ${count} client(s)`);
  }
}

// Mettre à jour le ticker d'une paire
async function updateTicker(pairStr) {
  try {
    const pair = findPair(pairStr);
    if (!pair) return;

    // Cache intelligent : vérifier si les données sont encore fraîches (<5s)
    const cached = marketCache.tickers.get(pairStr);
    const lastUpdate = marketCache.lastUpdated.get(pairStr);
    if (cached && lastUpdate && Date.now() - lastUpdate < 5000) {
      console.log(`💾 Cache hit ticker ${pairStr}`);
      return; // Données encore fraîches, pas besoin de requête XRPL
    }

    const client = await connectXRPL();

    const toCurrency = (code, issuer) => {
      if (code === 'XRP') return { currency: 'XRP' };
      const hex = Buffer.from(code, 'ascii').toString('hex').toUpperCase();
      const paddedHex = hex.padEnd(40, '0');
      return { currency: paddedHex, issuer };
    };

    const takerGets = toCurrency(pair.base, pair.issuer);
    const takerPays = toCurrency(pair.counter, pair.counterIssuer);

    xrplRequestCount += 2; // 2 requêtes book_offers (ticker)

    const [askBook, bidBook] = await Promise.all([
      client.request({
        command: 'book_offers',
        taker_gets: takerGets,
        taker_pays: takerPays,
        limit: 1,
        ledger_index: 'validated'
      }),
      client.request({
        command: 'book_offers',
        taker_gets: takerPays,
        taker_pays: takerGets,
        limit: 1,
        ledger_index: 'validated'
      })
    ]);

    const bestAsk = askBook.result.offers?.[0];
    const bestBid = bidBook.result.offers?.[0];

    const askPrice = bestAsk ? calculatePrice(bestAsk) : 0;
    const bidPrice = bestBid ? 1 / calculatePrice(bestBid) : 0;
    const lastPrice = askPrice > 0 ? askPrice : bidPrice;

    const ticker = {
      symbol: pairStr,
      lastPrice: lastPrice.toFixed(8),
      bidPrice: bidPrice.toFixed(8),
      askPrice: askPrice.toFixed(8),
      timestamp: Date.now()
    };

    marketCache.tickers.set(pairStr, ticker);
    marketCache.lastUpdated.set(pairStr, Date.now());

    broadcastToChannel(`ticker:${pairStr}`, {
      type: 'ticker',
      channel: `ticker:${pairStr}`,
      data: ticker
    });

  } catch (error) {
    xrplErrorCount++;
    console.error(`❌ Erreur update ticker ${pairStr}:`, error.message);
    
    // Activer fallback si erreur XRPL rate-limiting
    if (error.message.includes('too much load') || error.message.includes('slowDown')) {
      fallbackMode = true;
      fallbackCount++;
      console.warn(`⚠️ Fallback MongoDB activé (ticker ${pairStr}) - Erreur: ${error.message}`);
    }
  }
}

// Mettre à jour l'orderbook
async function updateOrderbook(pairStr, limit = 20) {
  try {
    const pair = findPair(pairStr);
    if (!pair) return;

    // Cache intelligent : vérifier si les données sont encore fraîches (<5s)
    const cached = marketCache.orderbooks.get(pairStr);
    const lastUpdate = marketCache.lastUpdated.get(pairStr);
    if (cached && lastUpdate && Date.now() - lastUpdate < 5000) {
      console.log(`💾 Cache hit orderbook ${pairStr}`);
      return; // Données encore fraîches, pas besoin de requête XRPL
    }

    const client = await connectXRPL();

    const toCurrency = (code, issuer) => {
      if (code === 'XRP') return { currency: 'XRP' };
      const hex = Buffer.from(code, 'ascii').toString('hex').toUpperCase();
      const paddedHex = hex.padEnd(40, '0');
      return { currency: paddedHex, issuer };
    };

    const takerGets = toCurrency(pair.base, pair.issuer);
    const takerPays = toCurrency(pair.counter, pair.counterIssuer);

    xrplRequestCount += 2; // 2 requêtes book_offers (orderbook)

    const [askBook, bidBook] = await Promise.all([
      client.request({
        command: 'book_offers',
        taker_gets: takerGets,
        taker_pays: takerPays,
        limit,
        ledger_index: 'validated'
      }),
      client.request({
        command: 'book_offers',
        taker_gets: takerPays,
        taker_pays: takerGets,
        limit,
        ledger_index: 'validated'
      })
    ]);

    const asks = (askBook.result.offers || []).map(offer => ({
      price: calculatePrice(offer).toFixed(8),
      amount: parseAmount(offer.TakerGets).toFixed(8)
    }));

    const bids = (bidBook.result.offers || []).map(offer => {
      const price = 1 / calculatePrice(offer);
      const amount = parseAmount(offer.TakerPays);
      return {
        price: price.toFixed(8),
        amount: amount.toFixed(8)
      };
    });

    const orderbook = { symbol: pairStr, bids, asks, timestamp: Date.now() };
    marketCache.orderbooks.set(pairStr, orderbook);

    broadcastToChannel(`orderbook:${pairStr}`, {
      type: 'orderbook',
      channel: `orderbook:${pairStr}`,
      data: orderbook
    });

  } catch (error) {
    xrplErrorCount++;
    console.error(`❌ Erreur update orderbook ${pairStr}:`, error.message);
    
    // Activer fallback si erreur XRPL rate-limiting
    if (error.message.includes('too much load') || error.message.includes('slowDown')) {
      fallbackMode = true;
      fallbackCount++;
      console.warn(`⚠️ Fallback MongoDB activé (orderbook ${pairStr}) - Erreur: ${error.message}`);
      
      // Tenter de lire depuis MongoDB
      try {
        const db = await mongoClient.connect();
        const orderbookFromDB = await db.collection('orderbooks')
          .findOne({ symbol: pairStr }, { sort: { timestamp: -1 } });
        
        if (orderbookFromDB) {
          console.log(`💾 Orderbook ${pairStr} récupéré depuis MongoDB (fallback)`);
          marketCache.orderbooks.set(pairStr, orderbookFromDB);
          marketCache.lastUpdated.set(pairStr, Date.now());
          
          broadcastToChannel(`orderbook:${pairStr}`, {
            type: 'orderbook',
            channel: `orderbook:${pairStr}`,
            data: { ...orderbookFromDB, fallback: true }
          });
        }
      } catch (dbError) {
        console.error(`❌ Erreur fallback MongoDB ${pairStr}:`, dbError.message);
      }
    }
  }
}

// Connexions clients
wss.on('connection', (ws, req) => {
  const clientIp = req.socket.remoteAddress;
  console.log(`🟢 Client connecté depuis ${clientIp}`);

  clients.set(ws, {
    subscriptions: new Set(),
    ip: clientIp,
    connectedAt: Date.now()
  });

  ws.send(JSON.stringify({
    type: 'connected',
    message: 'WebSocket Enhanced XCANNES DEX',
    availableChannels: ['ticker', 'orderbook', 'trades'],
    totalPairs: settings.pairs.length,
    activePairs: settings.pairs.length,
    timestamp: Date.now()
  }));

  ws.on('message', async (message) => {
    try {
      const data = JSON.parse(message);
      const clientInfo = clients.get(ws);

      if (data.type === 'subscribe') {
        const { channel, pair } = data;

        if (!pair) {
          ws.send(JSON.stringify({ type: 'error', message: 'Paramètre pair requis' }));
          return;
        }

        const channelKey = `${channel}:${pair}`;
        clientInfo.subscriptions.add(channelKey);

        ws.send(JSON.stringify({
          type: 'subscribed',
          channel,
          pair,
          message: `Abonné à ${channel} pour ${pair}`
        }));

        console.log(`📊 ${clientIp} abonné à ${channelKey}`);

        if (channel === 'ticker') {
          const cached = marketCache.tickers.get(pair);
          if (cached && Date.now() - marketCache.lastUpdated.get(pair) < 5000) {
            ws.send(JSON.stringify({ type: 'ticker', channel: channelKey, data: cached }));
          } else {
            await updateTicker(pair);
          }
        } else if (channel === 'orderbook') {
          const cached = marketCache.orderbooks.get(pair);
          if (cached && Date.now() - marketCache.lastUpdated.get(pair) < 5000) {
            ws.send(JSON.stringify({ type: 'orderbook', channel: channelKey, data: cached }));
          } else {
            await updateOrderbook(pair);
          }
        }
      } else if (data.type === 'unsubscribe') {
        const { channel, pair } = data;
        const channelKey = `${channel}:${pair}`;
        clientInfo.subscriptions.delete(channelKey);
        ws.send(JSON.stringify({ type: 'unsubscribed', channel, pair }));
      } else if (data.type === 'ping') {
        ws.send(JSON.stringify({ type: 'pong', timestamp: Date.now() }));
      }

    } catch (err) {
      console.error('❌ Erreur message:', err.message);
      ws.send(JSON.stringify({ type: 'error', message: 'Format invalide' }));
    }
  });

  ws.on('close', () => {
    console.log(`👋 Client déconnecté: ${clientIp}`);
    clients.delete(ws);
  });

  ws.on('error', (error) => {
    console.error(`❌ Erreur client ${clientIp}:`, error.message);
  });
});

// Souscription XRPL en temps réel
async function subscribeToXRPLStream() {
  try {
    const client = await connectXRPL();

    const books = [];
    settings.pairs.forEach(pair => {
      const toCurrency = (code, issuer) => {
        if (code === 'XRP') return { currency: 'XRP' };
        const hex = Buffer.from(code, 'ascii').toString('hex').toUpperCase();
        const paddedHex = hex.padEnd(40, '0');
        return { currency: paddedHex, issuer };
      };

      books.push({
        taker_gets: toCurrency(pair.base, pair.issuer),
        taker_pays: toCurrency(pair.counter, pair.counterIssuer),
        snapshot: true,
        both: true
      });
    });

    await client.request({
      command: 'subscribe',
      books: books
    });

    console.log(`📡 Souscription XRPL temps réel activée pour ${settings.pairs.length} paires`);

    let updateQueue = new Set();
    let isUpdating = false;
    let lastUpdate = 0;
    let txCount = 0;
    let lastTxWindow = Date.now();

    // Throttling adaptatif
    function getThrottleDelay() {
      const now = Date.now();
      // Reset txCount toutes les minutes
      if (now - lastTxWindow > 60000) {
        txCount = 0;
        lastTxWindow = now;
      }
      if (txCount > 50) return 30000; // 30s
      if (txCount > 20) return 15000; // 15s
      return 5000; // 5s
    }

    async function processUpdates() {
      if (isUpdating || updateQueue.size === 0) return;

      const now = Date.now();
      const throttleDelay = getThrottleDelay();
      const timeSinceLastUpdate = now - lastUpdate;
      if (timeSinceLastUpdate < throttleDelay) {
        setTimeout(processUpdates, throttleDelay - timeSinceLastUpdate);
        return;
      }

      isUpdating = true;
      lastUpdate = Date.now();

      const pairsToUpdate = Array.from(updateQueue);
      updateQueue.clear();

      for (const pairStr of pairsToUpdate) {
        try {
          // Si fallback actif, augmenter le délai
          if (fallbackMode) {
            await new Promise(resolve => setTimeout(resolve, 10000)); // 10s entre chaque update
          }
          
          await updateTicker(pairStr);
          await updateOrderbook(pairStr);
          await new Promise(resolve => setTimeout(resolve, 500));
        } catch (error) {
          if (!error.message.includes('too much load')) {
            console.error(`❌ Update ${pairStr}:`, error.message);
          }
        }
      }

      isUpdating = false;
      if (updateQueue.size > 0) {
        setTimeout(processUpdates, 500);
      }
    }

    client.on('transaction', async (tx) => {
      if (tx.engine_result !== 'tesSUCCESS') return;
      txCount++;
      settings.pairs.forEach(p => {
        updateQueue.add(formatPairKey(p.base, p.counter));
      });
      processUpdates();
    });

  } catch (error) {
    console.error('❌ Erreur souscription XRPL:', error.message);
  }
}

subscribeToXRPLStream();

// Heartbeat (30s)
setInterval(() => {
  wss.clients.forEach((ws) => {
    if (ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify({
        type: 'heartbeat',
        clients: wss.clients.size,
        timestamp: Date.now()
      }));
    }
  });
}, 30000);

// Stats (1 min)
setInterval(() => {
  const totalSubs = Array.from(clients.values())
    .reduce((sum, client) => sum + client.subscriptions.size, 0);
  console.log(`📊 ${wss.clients.size} clients, ${totalSubs} abonnements actifs`);
  
  // Monitoring XRPL
  const now = Date.now();
  const elapsedMinutes = (now - lastMonitoringReset) / 60000;
  if (elapsedMinutes >= 1) {
    const reqPerMin = Math.round(xrplRequestCount / elapsedMinutes);
    console.log(`📊 Monitoring XRPL: ${reqPerMin} req/min, ${xrplErrorCount} erreurs, ${fallbackCount} fallbacks`);
    
    // Alerte si fallback trop fréquent
    if (fallbackCount > 10) {
      console.warn(`🚨 ALERTE: Fallback MongoDB activé ${fallbackCount} fois en 1 minute - Problème XRPL critique`);
    }
    
    xrplRequestCount = 0;
    xrplErrorCount = 0;
    lastMonitoringReset = now;
  }
  
  // Reset fallback mode toutes les minutes si aucune nouvelle erreur
  if (fallbackMode && now - lastFallbackReset > 60000) {
    if (fallbackCount === 0) {
      fallbackMode = false;
      console.log(`✅ Fallback MongoDB désactivé (retour normal XRPL)`);
    }
    fallbackCount = 0;
    lastFallbackReset = now;
  }
}, 60000);

// Graceful shutdown
process.on('SIGINT', () => {
  console.log('\n🛑 Arrêt WebSocket Enhanced...');
  wss.clients.forEach((ws) => ws.close(1000, 'Shutdown'));
  wss.close(() => {
    console.log('✅ WebSocket Enhanced arrêté');
    process.exit(0);
  });
});
