require('dotenv').config({ path: require('path').resolve(__dirname, '../.env') });
const http = require('http');
const WebSocket = require('ws');
const { connectXRPL } = require('./xrplClient');
const { isValidXrplAddress } = require('../utils/xrplHelpers');
const { createSubscriber } = require('../utils/cacheClient');
const {
  buildDefaultAllowedOrigins,
  createOriginPolicy,
  isOriginAllowed: isOriginAllowedByPolicy,
  DEFAULT_LOCAL_DEV_ORIGINS,
} = require('../utils/originPolicy');

const WS_PORT = process.env.WS_PORT || 3002;
const FRONTEND_URL = process.env.FRONTEND_URL || process.env.NEXT_PUBLIC_RETURN_URL_WEB || 'https://xcannes.com';
const WS_DEBUG = process.env.WS_DEBUG === 'true' || process.env.DEBUG_LOGS === 'true';
const wsDebugLog = (...args) => {
  if (WS_DEBUG) console.log(...args);
};
const wsDebugWarn = (...args) => {
  if (WS_DEBUG) console.warn(...args);
};
const LOCAL_DEV_ORIGINS = DEFAULT_LOCAL_DEV_ORIGINS.concat([
  'http://localhost:2500',
  'http://127.0.0.1:2500',
]);
const DEFAULT_ALLOWED_ORIGINS = buildDefaultAllowedOrigins({
  frontendUrl: FRONTEND_URL,
  extraOrigins: [process.env.NEXT_PUBLIC_RETURN_URL_WEB],
  includeLocalDev: process.env.NODE_ENV !== 'production',
  localDevOrigins: LOCAL_DEV_ORIGINS,
});

const ORIGIN_POLICY = createOriginPolicy({
  envValue: process.env.ALLOWED_ORIGINS,
  fallbackOrigins: DEFAULT_ALLOWED_ORIGINS,
  allowAllByDefault: false,
});
const isOriginAllowed = (origin) => isOriginAllowedByPolicy(origin, ORIGIN_POLICY);

// Serveur WebSocket
const wss = new WebSocket.Server({
  port: WS_PORT,
  verifyClient: (info) => {
    const origin = info.origin || info.req.headers.origin;

    if (!origin) {
      console.warn('❌ Connexion WS refusée - Origin absent');
      return false;
    }

    if (!isOriginAllowed(origin)) {
      console.warn(`❌ Connexion WS refusée - Origin invalide: ${origin || 'absent'}`);
      return false;
    }
    return true;
  }
});

// Clients connectés avec leurs abonnements
const clients = new Map(); // Map<WebSocket, { subscriptions: Set<string>, ip: string, connectedAt: number }>
const serverStartedAt = Date.now();
const redisSubscriberControllers = [];
const redisReconnectionCounters = {};
let statusServer = null;
let xrplStreamClient = null;
let walletStreamAttached = false;

const walletSubscriptions = new Map(); // Map<address, count>
const walletSubscribedAccounts = new Set(); // Set<address>

function xrplDateToIso(dateValue) {
  const XRPL_EPOCH_OFFSET_SECONDS = 946684800;
  const seconds = Number.parseInt(dateValue, 10);
  if (!Number.isFinite(seconds)) return null;
  const unixSeconds = seconds + XRPL_EPOCH_OFFSET_SECONDS;
  const date = new Date(unixSeconds * 1000);
  return Number.isFinite(date.getTime()) ? date.toISOString() : null;
}

function extractWalletAddressesFromTx(txData) {
  const addresses = new Set();
  const account = txData?.Account;
  const destination = txData?.Destination;
  if (isValidXrplAddress(account)) addresses.add(account);
  if (isValidXrplAddress(destination)) addresses.add(destination);
  return Array.from(addresses);
}

async function ensureWalletStreamClient() {
  const client = await connectXRPL();
  xrplStreamClient = client;
  if (!walletStreamAttached) {
    client.on('transaction', (tx) => {
      if (!tx || tx.engine_result !== 'tesSUCCESS') return;
      if (Object.prototype.hasOwnProperty.call(tx, 'validated') && !tx.validated) return;
      const txData = tx.transaction || tx.tx || tx;
      const meta = tx.meta || tx.metaData || tx.meta_data || null;
      const txHash = txData?.hash || tx.hash || null;
      const ledgerIndex = Number.parseInt(txData?.ledger_index ?? tx.ledger_index, 10);
      const createdAt = xrplDateToIso(txData?.date);
      const addresses = extractWalletAddressesFromTx(txData);
      if (addresses.length === 0) return;

      addresses.forEach((address) => {
        if (!walletSubscriptions.has(address)) return;
        broadcastToChannel(`wallet:${address}`, {
          type: 'wallet',
          channel: `wallet:${address}`,
          data: {
            address,
            txHash: txHash || null,
            ledgerIndex: Number.isFinite(ledgerIndex) ? ledgerIndex : null,
            createdAt,
            validated: Boolean(tx.validated),
            engineResult: tx.engine_result || null,
            transaction: txData,
            meta,
          },
        });
      });
    });
    walletStreamAttached = true;
  }
  return client;
}

async function subscribeWalletAccount(address) {
  if (!isValidXrplAddress(address)) return;
  if (walletSubscribedAccounts.has(address)) return;
  try {
    const client = await ensureWalletStreamClient();
    await client.request({ command: 'subscribe', accounts: [address] });
    walletSubscribedAccounts.add(address);
    wsDebugLog(`📡 XRPL subscribe account ${address}`);
  } catch (error) {
    wsDebugWarn(`⚠️ XRPL subscribe account failed: ${address}`, error?.message || error);
  }
}

async function unsubscribeWalletAccount(address) {
  if (!isValidXrplAddress(address)) return;
  if (!walletSubscribedAccounts.has(address)) return;
  try {
    const client = await ensureWalletStreamClient();
    await client.request({ command: 'unsubscribe', accounts: [address] });
    walletSubscribedAccounts.delete(address);
    wsDebugLog(`📡 XRPL unsubscribe account ${address}`);
  } catch (error) {
    wsDebugWarn(`⚠️ XRPL unsubscribe account failed: ${address}`, error?.message || error);
  }
}


// Monitoring
function createResilientSubscriber(channels, handler, options = {}) {
  const label = options.label || (Array.isArray(channels) ? channels.join(',') : channels);
  let retryDelay = 2000;
  let stopped = false;
  let subscriberInstance = null;

  const connect = async () => {
    if (stopped) return;
    const subscriber = await createSubscriber(channels, handler, options);
    if (!subscriber) {
      console.warn(`[RedisSub] ${label} connexion échouée, nouvelle tentative dans ${retryDelay}ms`);
      setTimeout(connect, retryDelay);
      retryDelay = Math.min(retryDelay * 2, 60000);
      return;
    }

    retryDelay = 2000;
    subscriberInstance = subscriber;
    redisReconnectionCounters[label] = (redisReconnectionCounters[label] || 0) + 1;
    console.log(`[RedisSub] ${label} connecté (reconnexion #${redisReconnectionCounters[label]})`);

    function cleanup() {
      if (!subscriberInstance) return;
      subscriberInstance.removeListener('end', onEnd);
      subscriberInstance.removeListener('error', onError);
      subscriberInstance = null;
    }

    function onEnd() {
      if (stopped) return;
      console.warn(`[RedisSub] ${label} déconnecté, reconnexion...`);
      cleanup();
      connect();
    }

    function onError(err) {
      console.warn(`[RedisSub] ${label} erreur: ${err.message}`);
    }

    subscriber.on('end', onEnd);
    subscriber.on('error', onError);
  };

  connect();

  return {
    async stop() {
      stopped = true;
      if (subscriberInstance) {
        try {
          // Vérifier si le client est encore connecté avant de fermer
          if (subscriberInstance.isOpen && subscriberInstance.isReady) {
            await subscriberInstance.disconnect();
          }
        } catch (err) {
          // Ignorer silencieusement les erreurs de fermeture
          // Le client est probablement déjà fermé
        } finally {
          subscriberInstance = null;
        }
      }
    }
  };
}

console.log(`🚀 WebSocket Server Enhanced lancé sur ws://0.0.0.0:${WS_PORT}`);

// ─── Wallet Relay events (from apiServer via Redis pub/sub) ───
// The relay router publishes signed/completed events, we broadcast
// them to the desktop client watching the challengeId channel.
redisSubscriberControllers.push(createResilientSubscriber('wallet-relay:event', (payload) => {
  if (!payload || payload.type !== 'wallet-relay') return;
  const { challengeId, eventType, data } = payload;
  if (!challengeId) return;
  const channel = `wallet-relay:${challengeId}`;
  broadcastToChannel(channel, {
    type: 'wallet-relay',
    event: eventType,
    challengeId,
    ...(data || {}),
  });
  wsDebugLog(`[WalletRelay] 📡 ${eventType} → ${channel}`);
}, { label: 'wallet-relay' }));
console.log('🔔 Wallet Relay subscriber Redis activé');

function getSubscriptionStats() {
  let subscriptions = 0;
  clients.forEach((client) => {
    subscriptions += client.subscriptions.size;
  });
  return {
    clients: wss.clients.size,
    subscriptions,
  };
}

const statusServerEnabled = process.env.WS_STATUS_ENABLED !== 'false';
const statusPort = parseInt(process.env.WS_STATUS_PORT || String(Number(WS_PORT) + 100), 10);

if (statusServerEnabled) {
  statusServer = http.createServer((req, res) => {
    if (req.method === 'GET' && req.url === '/status') {
      const stats = getSubscriptionStats();
      const payload = {
        status: 'ok',
        ...stats,
        uptimeMs: Date.now() - serverStartedAt,
        redisReconnects: redisReconnectionCounters,
        timestamp: new Date().toISOString(),
      };
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify(payload));
      return;
    }

    res.writeHead(404, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ status: 'not_found' }));
  });

  statusServer.listen(statusPort, '0.0.0.0', () => {
    console.log(`📈 Endpoint statut WebSocket sur http://0.0.0.0:${statusPort}/status`);
  });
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
  wsDebugLog(
    `📡 Broadcast ${data.type} sur ${channel} → ${count} client(s) (total clients: ${clients.size})`
  );
}

// Connexions clients
wss.on('connection', (ws, req) => {
  const clientIp = req.socket.remoteAddress;
  console.log(`🟢 Client connecté depuis ${clientIp}`);

  ws.isAlive = true;
  clients.set(ws, {
    subscriptions: new Set(),
    ip: clientIp,
    connectedAt: Date.now()
  });

  ws.send(JSON.stringify({
    type: 'connected',
    message: 'WebSocket Enhanced XCANNES DEX',
    availableChannels: ['wallet', 'wallet-relay'],
    timestamp: Date.now()
  }));

  ws.on('message', async (message) => {
    try {
      const data = JSON.parse(message);
      const clientInfo = clients.get(ws);

      if (data.type === 'subscribe') {
        const channel = data.channel;
        const rawPair = typeof data.pair === 'string' ? data.pair.trim() : '';
        const requestedPair = rawPair ? rawPair.toUpperCase() : '';

        if (channel === 'wallet') {
          if (!rawPair) {
            ws.send(JSON.stringify({ type: 'error', message: 'Paramètre address requis' }));
            return;
          }
          const address = rawPair;
          if (!isValidXrplAddress(address)) {
            ws.send(JSON.stringify({ type: 'error', message: 'Adresse XRPL invalide' }));
            return;
          }

          const channelKey = `wallet:${address}`;
          if (clientInfo.subscriptions.has(channelKey)) {
            ws.send(JSON.stringify({
              type: 'subscribed',
              channel: 'wallet',
              pair: address,
              message: 'Déjà abonné au flux wallet'
            }));
            return;
          }

          clientInfo.subscriptions.add(channelKey);
          const count = walletSubscriptions.get(address) || 0;
          walletSubscriptions.set(address, count + 1);
          if (count === 0) {
            await subscribeWalletAccount(address);
          }

          ws.send(JSON.stringify({
            type: 'subscribed',
            channel: 'wallet',
            pair: address,
            message: 'Abonné au flux wallet'
          }));
          return;
        }

        // wallet-relay channel: subscribe to challenge status updates
        if (channel === 'wallet-relay') {
          if (!rawPair) {
            ws.send(JSON.stringify({ type: 'error', message: 'Paramètre challengeId requis' }));
            return;
          }
          const challengeId = rawPair;
          const channelKey = `wallet-relay:${challengeId}`;
          if (clientInfo.subscriptions.has(channelKey)) {
            ws.send(JSON.stringify({
              type: 'subscribed',
              channel: 'wallet-relay',
              pair: challengeId,
              message: 'Déjà abonné au challenge'
            }));
            return;
          }
          clientInfo.subscriptions.add(channelKey);
          ws.send(JSON.stringify({
            type: 'subscribed',
            channel: 'wallet-relay',
            pair: challengeId,
            message: 'Abonné au challenge relay'
          }));
          return;
        }

        ws.send(JSON.stringify({ type: 'error', message: `Canal ${channel} inconnu` }));
      } else if (data.type === 'unsubscribe') {
        const channel = data.channel;
        const rawPair = typeof data.pair === 'string' ? data.pair.trim() : '';
        if (channel === 'wallet') {
          const address = rawPair;
          const channelKey = `wallet:${address}`;
          const clientInfoSub = clients.get(ws);
          if (clientInfoSub?.subscriptions.has(channelKey)) {
            clientInfoSub.subscriptions.delete(channelKey);
            const count = walletSubscriptions.get(address) || 0;
            if (count <= 1) {
              walletSubscriptions.delete(address);
              await unsubscribeWalletAccount(address);
            } else {
              walletSubscriptions.set(address, count - 1);
            }
          }
          ws.send(JSON.stringify({ type: 'unsubscribed', channel: 'wallet', pair: address }));
          return;
        }

        if (channel === 'wallet-relay') {
          const channelKey = `wallet-relay:${rawPair}`;
          const clientInfoSub = clients.get(ws);
          if (clientInfoSub?.subscriptions.has(channelKey)) {
            clientInfoSub.subscriptions.delete(channelKey);
          }
          ws.send(JSON.stringify({ type: 'unsubscribed', channel: 'wallet-relay', pair: rawPair }));
          return;
        }

        ws.send(JSON.stringify({ type: 'error', message: `Canal ${channel} inconnu` }));
      } else if (data.type === 'ping') {
        ws.send(JSON.stringify({ type: 'pong', timestamp: Date.now() }));
      }

    } catch (err) {
      console.error('❌ Erreur message:', err.message);
      ws.send(JSON.stringify({ type: 'error', message: 'Format invalide' }));
    }
  });

  const cleanupClientSubscriptions = async () => {
    const clientInfo = clients.get(ws);
    if (clientInfo?.subscriptions) {
      for (const sub of clientInfo.subscriptions) {
        if (sub.startsWith('wallet:')) {
          const address = sub.slice('wallet:'.length);
          const count = walletSubscriptions.get(address) || 0;
          if (count <= 1) {
            walletSubscriptions.delete(address);
            await unsubscribeWalletAccount(address);
          } else {
            walletSubscriptions.set(address, count - 1);
          }
        }
      }
    }
    clients.delete(ws);
  };

  ws.on('close', () => {
    console.log(`👋 Client déconnecté: ${clientIp}`);
    cleanupClientSubscriptions();
  });

  ws.on('error', (error) => {
    console.error(`❌ Erreur client ${clientIp}:`, error.message);
    cleanupClientSubscriptions();
  });

  ws.on('pong', () => {
    ws.isAlive = true;
  });
});

// Heartbeat (30s)
setInterval(() => {
  wss.clients.forEach((ws) => {
    if (ws.readyState !== WebSocket.OPEN) {
      return;
    }

    if (ws.isAlive === false) {
      console.warn('⚠️ WebSocket client non réactif, fermeture forcée');
      return ws.terminate();
    }

    ws.isAlive = false;
    ws.send(JSON.stringify({
      type: 'heartbeat',
      clients: wss.clients.size,
      timestamp: Date.now()
    }));
    try {
      ws.ping();
    } catch (err) {
      console.warn(`⚠️ Échec ping client: ${err.message}`);
    }
  });
}, 30000);

// Stats (1 min)
setInterval(() => {
  const { clients: clientCount, subscriptions } = getSubscriptionStats();
  console.log(JSON.stringify({
    type: 'WS_STATS',
    timestamp: new Date().toISOString(),
    clients: clientCount,
    subscriptions,
    redisReconnects: redisReconnectionCounters,
  }));
}, 60000);

// Graceful shutdown
process.on('SIGINT', async () => {
  console.log('\n🛑 Arrêt WebSocket Enhanced...');
  
  // Arrêter les subscribers Redis proprement
  const stopPromises = redisSubscriberControllers.map(controller => {
    return controller.stop().catch(err => {
      if (!err?.message?.toLowerCase().includes('closed')) {
        console.warn(`⚠️ Erreur arrêt subscriber Redis: ${err?.message || err}`);
      }
    });
  });
  
  await Promise.all(stopPromises);
  console.log('✅ Redis subscribers arrêtés');
  
  if (statusServer) {
    try {
      statusServer.close();
    } catch (err) {
      console.warn(`⚠️ Erreur arrêt serveur statut: ${err.message}`);
    }
  }
  if (xrplStreamClient && xrplStreamClient.isConnected()) {
    await xrplStreamClient.disconnect().catch((err) => {
      console.warn(`⚠️ Erreur déconnexion XRPL stream: ${err.message}`);
    });
  }
  wss.clients.forEach((ws) => ws.close(1000, 'Shutdown'));
  wss.close(() => {
    console.log('✅ WebSocket Enhanced arrêté');
    process.exit(0);
  });
});
