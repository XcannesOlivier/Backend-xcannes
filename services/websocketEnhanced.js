require('dotenv').config({ path: require('path').resolve(__dirname, '../.env') });
const http = require('http');
const WebSocket = require('ws');
const { connectXRPL, onStreamDisconnect } = require('./xrplClient');
const { isValidXrplAddress } = require('../utils/xrplHelpers');
const { xrplDateToJsDate } = require('./xrplPayments');
const { createSubscriber } = require('../utils/cacheClient');
const { sleep } = require('../utils/async');
const {
  buildServiceOriginChecker,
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

const isOriginAllowed = buildServiceOriginChecker({
  frontendUrl: FRONTEND_URL,
  extraOrigins: [process.env.NEXT_PUBLIC_RETURN_URL_WEB],
  extraLocalDevOrigins: [
    'http://localhost:2500',
    'http://127.0.0.1:2500',
  ],
});

// Serveur WebSocket
const wss = new WebSocket.Server({
  port: WS_PORT,
  verifyClient: (info) => {
    const origin = info.origin || info.req.headers.origin;

    if (!origin) {
      console.warn('❌ WS connection refused - Origin missing');
      return false;
    }

    if (!isOriginAllowed(origin)) {
      console.warn(`❌ WS connection refused - Invalid origin: ${origin || 'missing'}`);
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
      const jsDate = xrplDateToJsDate(txData?.date);
      const createdAt = jsDate ? jsDate.toISOString() : null;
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
  startXrplHealthcheck();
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

// ─── XRPL Stream auto-reconnect + re-subscribe ──────────────────────────────
let xrplReconnecting = false;
const XRPL_HEALTHCHECK_INTERVAL_MS = 30_000;
let xrplHealthcheckTimer = null;

function startXrplHealthcheck() {
  if (xrplHealthcheckTimer) return;
  xrplHealthcheckTimer = setInterval(async () => {
    if (!xrplStreamClient || !xrplStreamClient.isConnected()) {
      wsDebugWarn('⚠️ XRPL healthcheck: stream not connected');
      return;
    }
    try {
      await xrplStreamClient.request({ command: 'ping' });
    } catch (err) {
      console.warn('⚠️ XRPL healthcheck ping failed:', err?.message);
      // The disconnect event from xrplClient will trigger auto-reconnect
    }
  }, XRPL_HEALTHCHECK_INTERVAL_MS);
}

onStreamDisconnect(async (code) => {
  if (xrplReconnecting) return;
  xrplReconnecting = true;
  console.warn(`🔄 XRPL stream lost (code ${code}), auto-reconnecting...`);

  // Reset stream state — new client needs fresh listeners
  walletStreamAttached = false;
  xrplStreamClient = null;

  // Clear healthcheck timer — it will restart via ensureWalletStreamClient()
  if (xrplHealthcheckTimer) {
    clearInterval(xrplHealthcheckTimer);
    xrplHealthcheckTimer = null;
  }

  // Snapshot accounts to re-subscribe (XRPL server lost our subscriptions)
  const accountsToResubscribe = Array.from(walletSubscribedAccounts);
  walletSubscribedAccounts.clear();

  let retryDelay = 2000;
  const MAX_RECONNECT_DELAY = 30_000;

  while (true) {
    try {
      await sleep(retryDelay);
      const newClient = await ensureWalletStreamClient();

      // Re-subscribe all wallet accounts
      for (const address of accountsToResubscribe) {
        try {
          await newClient.request({ command: 'subscribe', accounts: [address] });
          walletSubscribedAccounts.add(address);
          wsDebugLog(`📡 XRPL re-subscribed account ${address}`);
        } catch (err) {
          wsDebugWarn(`⚠️ XRPL re-subscribe failed: ${address}`, err?.message);
        }
      }

      console.log(`✅ XRPL stream reconnected, ${walletSubscribedAccounts.size}/${accountsToResubscribe.length} accounts re-subscribed`);
      xrplReconnecting = false;
      return;
    } catch (err) {
      console.warn(`⚠️ XRPL reconnect failed, retrying in ${retryDelay}ms...`, err?.message);
      retryDelay = Math.min(retryDelay * 2, MAX_RECONNECT_DELAY);
    }
  }
});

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
      console.warn(`[RedisSub] ${label} connection failed, retrying in ${retryDelay}ms`);
      setTimeout(connect, retryDelay);
      retryDelay = Math.min(retryDelay * 2, 60000);
      return;
    }

    retryDelay = 2000;
    subscriberInstance = subscriber;
    redisReconnectionCounters[label] = (redisReconnectionCounters[label] || 0) + 1;
    console.log(`[RedisSub] ${label} connected (reconnection #${redisReconnectionCounters[label]})`);

    function cleanup() {
      if (!subscriberInstance) return;
      subscriberInstance.removeListener('end', onEnd);
      subscriberInstance.removeListener('error', onError);
      subscriberInstance = null;
    }

    function onEnd() {
      if (stopped) return;
      console.warn(`[RedisSub] ${label} disconnected, reconnecting...`);
      cleanup();
      connect();
    }

    function onError(err) {
      console.warn(`[RedisSub] ${label} error: ${err.message}`);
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
          // Check if client is still connected before closing
          if (subscriberInstance.isOpen && subscriberInstance.isReady) {
            await subscriberInstance.disconnect();
          }
        } catch (err) {
          // Silently ignore close errors
          // Client is probably already closed
        } finally {
          subscriberInstance = null;
        }
      }
    }
  };
}

console.log(`🚀 WebSocket Server Enhanced started on ws://0.0.0.0:${WS_PORT}`);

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
console.log('🔔 Wallet Relay Redis subscriber active');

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
  wsDebugLog(`🟢 Client connected from ${clientIp}`);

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

        if (channel === 'wallet') {
          if (!rawPair) {
            ws.send(JSON.stringify({ type: 'error', message: 'Parameter address required' }));
            return;
          }
          const address = rawPair;
          if (!isValidXrplAddress(address)) {
            ws.send(JSON.stringify({ type: 'error', message: 'Invalid XRPL address' }));
            return;
          }

          const channelKey = `wallet:${address}`;
          if (clientInfo.subscriptions.has(channelKey)) {
            ws.send(JSON.stringify({
              type: 'subscribed',
              channel: 'wallet',
              pair: address,
              message: 'Already subscribed to wallet stream'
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
            message: 'Subscribed to wallet stream'
          }));
          return;
        }

        // wallet-relay channel: subscribe to challenge status updates
        if (channel === 'wallet-relay') {
          if (!rawPair) {
            ws.send(JSON.stringify({ type: 'error', message: 'Parameter challengeId required' }));
            return;
          }
          const challengeId = rawPair;
          const channelKey = `wallet-relay:${challengeId}`;
          if (clientInfo.subscriptions.has(channelKey)) {
            ws.send(JSON.stringify({
              type: 'subscribed',
              channel: 'wallet-relay',
              pair: challengeId,
              message: 'Already subscribed to challenge'
            }));
            return;
          }
          clientInfo.subscriptions.add(channelKey);
          ws.send(JSON.stringify({
            type: 'subscribed',
            channel: 'wallet-relay',
            pair: challengeId,
            message: 'Subscribed to relay challenge'
          }));
          return;
        }

        ws.send(JSON.stringify({ type: 'error', message: `Unknown channel ${channel}` }));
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

        ws.send(JSON.stringify({ type: 'error', message: `Unknown channel ${channel}` }));
      } else if (data.type === 'ping') {
        ws.send(JSON.stringify({ type: 'pong', timestamp: Date.now() }));
      }

    } catch (err) {
      console.error('❌ Message error:', err.message);
      ws.send(JSON.stringify({ type: 'error', message: 'Invalid format' }));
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
    wsDebugLog(`👋 Client disconnected: ${clientIp}`);
    cleanupClientSubscriptions();
  });

  ws.on('error', (error) => {
    console.error(`❌ Client error ${clientIp}:`, error.message);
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
      console.warn('⚠️ Unresponsive WebSocket client, forcing close');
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
      console.warn(`⚠️ Ping client failed: ${err.message}`);
    }
  });
}, 30000);

// Stats (1 min) — conditionné à WS_DEBUG pour éviter le bruit en prod
setInterval(() => {
  if (!WS_DEBUG) return;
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
  console.log('\n🛑 Shutting down WebSocket Enhanced...');
  
  // Arrêter les subscribers Redis proprement
  const stopPromises = redisSubscriberControllers.map(controller => {
    return controller.stop().catch(err => {
      if (!err?.message?.toLowerCase().includes('closed')) {
        console.warn(`⚠️ Error stopping Redis subscriber: ${err?.message || err}`);
      }
    });
  });
  
  await Promise.all(stopPromises);
  console.log('✅ Redis subscribers stopped');
  
  if (statusServer) {
    try {
      statusServer.close();
    } catch (err) {
      console.warn(`⚠️ Error stopping status server: ${err.message}`);
    }
  }
  if (xrplHealthcheckTimer) {
    clearInterval(xrplHealthcheckTimer);
    xrplHealthcheckTimer = null;
  }
  if (xrplStreamClient && xrplStreamClient.isConnected()) {
    await xrplStreamClient.disconnect().catch((err) => {
      console.warn(`⚠️ Error disconnecting XRPL stream: ${err.message}`);
    });
  }
  wss.clients.forEach((ws) => ws.close(1000, 'Shutdown'));
  wss.close(() => {
    console.log('✅ WebSocket Enhanced stopped');
    process.exit(0);
  });
});
