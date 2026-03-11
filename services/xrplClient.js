// dotenv is loaded by the parent process (apiServer.js / websocketEnhanced.js)
const { Client } = require('xrpl');

// ─── Deux modes de connexion XRPL ───────────────────────────────────────────
//
// 1. connectXRPL()   → Client persistant pour le streaming (transactions temps réel)
//                      Utilisé uniquement par websocketEnhanced.js
//
// 2. xrplRequest()   → Pool de clients pour les requêtes ponctuelles (request/response)
//                      Utilisé par apiServer.js, walletRoutes, walletReplayHelpers
//                      L'URL du serveur XRPL est gérée ici (XRPL_WS_URL).
//
// Les deux coexistent car le streaming nécessite une connexion permanente
// avec des event listeners, ce que le pool ne gère pas.
// ─────────────────────────────────────────────────────────────────────────────

let client;
let connectingPromise = null;
let currentServerUrl = null;

const clientPool = new Map();
const connectionPromises = new Map();

// ─── Stream disconnect callbacks (used by websocketEnhanced for auto-reconnect) ─
const _streamDisconnectCallbacks = [];
function onStreamDisconnect(callback) {
  if (typeof callback === 'function') {
    _streamDisconnectCallbacks.push(callback);
  }
}

const XRPL_LATENCY_LOG_ENABLED = (process.env.LOG_XRPL_LATENCY || process.env.LOG_LATENCY) === 'true';

function logXRPLLatency(payload) {
  if (!XRPL_LATENCY_LOG_ENABLED) return;
  const defaultPayload = {
    type: 'XRPL_LATENCY',
    url: currentServerUrl,
    timestamp: new Date().toISOString(),
  };
  console.info(JSON.stringify({ ...defaultPayload, ...payload }));
}

// Liste des serveurs XRPL depuis .env uniquement (Mainnet)
const XRPL_SERVERS = [
  process.env.XRPL_WS_URL,
  process.env.XRPL_WS_FALLBACK_1,
  process.env.XRPL_WS_FALLBACK_2
].filter(Boolean); // Retire les undefined/null

// Validation: au moins un serveur doit être configuré
if (XRPL_SERVERS.length === 0) {
  throw new Error('❌ No XRPL server configured in .env! Add at least XRPL_WS_URL=wss://...');
}

let currentServerIndex = 0;

const MAX_RETRIES = parseInt(process.env.XRPL_REQUEST_MAX_RETRIES || '3', 10);
const BACKOFF_BASE_MS = parseInt(process.env.XRPL_REQUEST_BACKOFF_MS || '500', 10);
const MAX_BACKOFF_MS = parseInt(process.env.XRPL_REQUEST_MAX_BACKOFF_MS || '5000', 10);

const { sleep } = require('../utils/async');

async function connectXRPL() {
  // Si une connexion est en cours, attendre
  if (connectingPromise) {
    await connectingPromise;
    return client;
  }

  // Si déjà connecté, retourner
  if (client && client.isConnected()) {
    return client;
  }

  // Créer une nouvelle connexion avec fallback
  connectingPromise = (async () => {
    let lastError = null;
    
    // Essayer chaque serveur dans l'ordre
    for (let attempt = 0; attempt < XRPL_SERVERS.length; attempt++) {
      const url = XRPL_SERVERS[currentServerIndex];
      
      try {
        console.log(`🔄 XRPL connection attempt (${attempt + 1}/${XRPL_SERVERS.length}): ${url}`);
        
        if (!client) {
          client = new Client(url, {
            connectionTimeout: 10000
          });
          currentServerUrl = url;
          
          client.on('disconnected', (code) => {
            console.warn(`⚠️ XRPL WebSocket disconnected (${code}).`);
            client = null; // Force new client creation on reconnect (enables server rotation)
            connectingPromise = null;
            // Passer au serveur suivant pour la prochaine reconnexion
            currentServerIndex = (currentServerIndex + 1) % XRPL_SERVERS.length;
            // Notifier les listeners (websocketEnhanced auto-reconnect)
            for (const cb of _streamDisconnectCallbacks) {
              try { cb(code); } catch (e) { console.warn('⚠️ Stream disconnect callback error:', e?.message); }
            }
          });
          
          client.on('error', (err) => {
            console.error('❌ XRPL client error:', err?.message || err);
            connectingPromise = null;
          });
        }
        
        if (!client.isConnected()) {
          await client.connect();
          console.log(`✅ Connected to XRPL @ ${url}`);
          currentServerUrl = url;
          return; // Connexion réussie, sortir
        }
        
      } catch (err) {
        lastError = err;
        console.warn(`⚠️ Connection failed ${url}:`, err.message);
        
        // Nettoyer le client échoué
        if (client) {
          try {
            await client.disconnect();
          } catch (e) {
            // Ignorer erreurs de déconnexion
          }
          client = null;
        }
        
        // Passer au serveur suivant
        currentServerIndex = (currentServerIndex + 1) % XRPL_SERVERS.length;
        currentServerUrl = XRPL_SERVERS[currentServerIndex] || null;
        
        // Attendre 1s avant le prochain essai
        if (attempt < XRPL_SERVERS.length - 1) {
          await new Promise(resolve => setTimeout(resolve, 1000));
        }
      }
    }
    
    // Si tous les serveurs ont échoué
    throw new Error(`❌ Unable to connect to XRPL after ${XRPL_SERVERS.length} attempts. Last error: ${lastError?.message}`);
    
  })();

  try {
    await connectingPromise;
  } finally {
    connectingPromise = null;
  }
  
  return client;
}

function shouldRetryRequest(error) {
  if (!error) return false;
  const message = (error.message || '').toLowerCase();
  const code = (error?.data?.error || error?.error || '').toLowerCase();

  const retryKeywords = [
    'slowdown',
    'slow_down',
    'too much load',
    'too_much_load',
    'rate',
    'temporal',
    'timeout',
    'busy',
    'load'
  ];

  return retryKeywords.some(keyword => message.includes(keyword) || code.includes(keyword));
}

// Wrapper pour nettoyer les requêtes XRPL (retire les undefined)
function sanitizeCommand(command) {
  const cleaned = {};
  for (const [key, value] of Object.entries(command)) {
    if (value !== undefined && value !== null) {
      cleaned[key] = value;
    }
  }
  return cleaned;
}

async function removePoolClient(url) {
  const poolClient = clientPool.get(url);
  clientPool.delete(url);

  if (poolClient && poolClient.isConnected()) {
    try {
      await poolClient.disconnect();
    } catch (_) {
      // ignore disconnect errors
    }
  }
}

async function getClientForUrl(url) {
  const existing = clientPool.get(url);
  if (existing && existing.isConnected()) {
    return existing;
  }

  if (connectionPromises.has(url)) {
    return connectionPromises.get(url);
  }

  const newClient = new Client(url, { connectionTimeout: 10000 });
  const connectPromise = (async () => {
    await newClient.connect();

    newClient.on('disconnected', () => {
      clientPool.delete(url);
    });

    newClient.on('error', (err) => {
      console.warn(`⚠️ XRPL pool client error (${url}):`, err?.message || err);
      clientPool.delete(url);
    });

    clientPool.set(url, newClient);
    return newClient;
  })().catch(async (err) => {
    clientPool.delete(url);
    try {
      if (newClient.isConnected()) {
        await newClient.disconnect();
      }
    } catch (_) {
      // ignore disconnect errors
    }
    throw err;
  }).finally(() => {
    connectionPromises.delete(url);
  });

  connectionPromises.set(url, connectPromise);
  return connectPromise;
}

async function xrplRequestOnServer(url, command, attempt = 0) {
  const clean = attempt === 0 ? sanitizeCommand(command) : command;
  const clientForServer = await getClientForUrl(url);
  const start = Date.now();

  try {
    const result = await clientForServer.request(clean);
    logXRPLLatency({
      url,
      success: true,
      durationMs: Date.now() - start,
      command: clean?.command,
      attempt,
    });
    return result;
  } catch (error) {
    logXRPLLatency({
      url,
      success: false,
      durationMs: Date.now() - start,
      command: clean?.command,
      attempt,
      error: error?.message || error?.data?.error || 'unknown',
    });

    if (shouldRetryRequest(error) && attempt < MAX_RETRIES) {
      const backoff = Math.min(MAX_BACKOFF_MS, BACKOFF_BASE_MS * Math.pow(2, attempt));
      console.warn(`⚠️ XRPL pool request retry (${url}) → ${backoff}ms (attempt ${attempt + 1}/${MAX_RETRIES})`);
      await sleep(backoff);
      await removePoolClient(url);
      return xrplRequestOnServer(url, clean, attempt + 1);
    }

    await removePoolClient(url);
    throw error;
  }
}

// ─── Convenience wrapper ─────────────────────────────────────────────────────
// xrplRequest(command) — single entry point for all wallet routes.
// Tries each configured XRPL server in order (primary → fallbacks).
// Each server gets its own retry cycle (MAX_RETRIES with backoff).
// If all servers fail, the last error is thrown.
// ─────────────────────────────────────────────────────────────────────────────

async function xrplRequest(command) {
  let lastError;
  for (let i = 0; i < XRPL_SERVERS.length; i++) {
    const url = XRPL_SERVERS[i];
    try {
      return await xrplRequestOnServer(url, command);
    } catch (err) {
      lastError = err;
      if (i < XRPL_SERVERS.length - 1) {
        console.warn(`⚠️ XRPL request failed on ${url}, falling back to ${XRPL_SERVERS[i + 1]}`);
      }
    }
  }
  throw lastError;
}

function getPoolStatus() {
  let readyCount = 0;
  for (const [, client] of clientPool) {
    if (client && typeof client.isConnected === 'function' && client.isConnected()) {
      readyCount++;
    }
  }
  return { total: clientPool.size, readyCount };
}

module.exports = {
  connectXRPL,
  onStreamDisconnect,
  xrplRequest,
  getPoolStatus,
};
