require('dotenv').config({ path: require('path').resolve(__dirname, '../.env') });
const { Client } = require('xrpl');

let client;
let connectingPromise = null;
let lastRequestTimestamp = 0;
let isProcessingQueue = false;
const requestQueue = [];
let throttledWarning = false;
let queueFullWarning = false;
let currentServerUrl = null;

const clientPool = new Map();
const connectionPromises = new Map();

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
  throw new Error('❌ Aucun serveur XRPL configuré dans .env ! Ajoutez au moins XRPL_WS_URL=wss://...');
}

let currentServerIndex = 0;

const MIN_REQUEST_INTERVAL_MS = parseInt(process.env.XRPL_REQUEST_INTERVAL_MS || '250', 10);
const MAX_RETRIES = parseInt(process.env.XRPL_REQUEST_MAX_RETRIES || '3', 10);
const BACKOFF_BASE_MS = parseInt(process.env.XRPL_REQUEST_BACKOFF_MS || '500', 10);
const MAX_BACKOFF_MS = parseInt(process.env.XRPL_REQUEST_MAX_BACKOFF_MS || '5000', 10);
const MAX_QUEUE_SIZE = parseInt(process.env.XRPL_REQUEST_QUEUE_MAX || '1000', 10);
const EFFECTIVE_MAX_QUEUE_SIZE = Number.isFinite(MAX_QUEUE_SIZE) && MAX_QUEUE_SIZE > 0 ? MAX_QUEUE_SIZE : 1000;

function sleep(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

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
        console.log(`🔄 Tentative connexion XRPL (${attempt + 1}/${XRPL_SERVERS.length}): ${url}`);
        
        if (!client) {
          client = new Client(url, {
            connectionTimeout: 10000
          });
          currentServerUrl = url;
          
          client.on('disconnected', (code) => {
            console.warn(`⚠️ XRPL WebSocket déconnecté (${code}).`);
            connectingPromise = null;
            // Passer au serveur suivant pour la prochaine reconnexion
            currentServerIndex = (currentServerIndex + 1) % XRPL_SERVERS.length;
          });
          
          client.on('error', (err) => {
            console.error('❌ XRPL client error:', err?.message || err);
            connectingPromise = null;
          });
        }
        
        if (!client.isConnected()) {
          await client.connect();
          console.log(`✅ Connecté à XRPL @ ${url}`);
          currentServerUrl = url;
          return; // Connexion réussie, sortir
        }
        
      } catch (err) {
        lastError = err;
        console.warn(`⚠️ Échec connexion ${url}:`, err.message);
        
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
    throw new Error(`❌ Impossible de se connecter à XRPL après ${XRPL_SERVERS.length} tentatives. Dernière erreur: ${lastError?.message}`);
    
  })();

  try {
    await connectingPromise;
  } finally {
    connectingPromise = null;
  }
  
  return client;
}

async function disconnectXRPL() {
  if (client && client.isConnected()) {
    await client.disconnect();
    console.log('🔌 Déconnecté de XRPL !');
  }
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

async function executeRequestWithRateLimit(command, attempt = 0) {
  const cli = await connectXRPL();

  const elapsed = Date.now() - lastRequestTimestamp;
  if (elapsed < MIN_REQUEST_INTERVAL_MS) {
    await sleep(MIN_REQUEST_INTERVAL_MS - elapsed);
  }

  const start = Date.now();

  try {
    const result = await cli.request(command);
    lastRequestTimestamp = Date.now();
    logXRPLLatency({
      success: true,
      durationMs: lastRequestTimestamp - start,
      command: command?.command,
      attempt,
    });
    return result;
  } catch (error) {
    lastRequestTimestamp = Date.now();
    logXRPLLatency({
      success: false,
      durationMs: lastRequestTimestamp - start,
      command: command?.command,
      attempt,
      error: error?.message || error?.data?.error || 'unknown',
    });

    if (shouldRetryRequest(error) && attempt < MAX_RETRIES) {
      const backoff = Math.min(MAX_BACKOFF_MS, BACKOFF_BASE_MS * Math.pow(2, attempt));
      const errorLabel = error?.data?.error || error?.error || error?.message || 'unknown';
      console.warn(`⚠️ XRPL throttle (${errorLabel}) → nouvelle tentative dans ${backoff}ms (essai ${attempt + 1}/${MAX_RETRIES})`);

      // Forcer une reconnexion si le socket est fermé
      if (error?.message?.toLowerCase().includes('not open') || error?.code === 'ECONNRESET') {
        try {
          if (client && client.isConnected()) {
            await client.disconnect();
          }
        } catch (_) {
          // ignore disconnect errors
        } finally {
          client = null;
        }
      }

      await sleep(backoff);
      return executeRequestWithRateLimit(command, attempt + 1);
    }

    throw error;
  }
}

async function drainQueue() {
  if (isProcessingQueue) return;
  isProcessingQueue = true;

  while (requestQueue.length > 0) {
    const item = requestQueue.shift();
    try {
      const result = await executeRequestWithRateLimit(item.command, item.attempt);
      item.resolve(result);
    } catch (error) {
      console.error(`❌ XRPL request failed at queue drain (cmd=${item.command?.command || 'unknown'})`, error?.message || error);
      item.reject(error);
    }
  }

  isProcessingQueue = false;
  if (requestQueue.length < EFFECTIVE_MAX_QUEUE_SIZE) {
    queueFullWarning = false;
  }
}

function enqueueRequest(command) {
  return new Promise((resolve, reject) => {
    if (requestQueue.length >= EFFECTIVE_MAX_QUEUE_SIZE) {
      if (!queueFullWarning) {
        queueFullWarning = true;
        console.warn(`⚠️ XRPL request queue full (${EFFECTIVE_MAX_QUEUE_SIZE})`);
      }
      const error = new Error('XRPL request queue is full');
      error.code = 'XRPL_QUEUE_FULL';
      error.status = 503;
      reject(error);
      return;
    }
    requestQueue.push({ command, resolve, reject, attempt: 0 });

    if (requestQueue.length > 25 && !throttledWarning) {
      throttledWarning = true;
      console.warn(`⚠️ XRPL request queue length ${requestQueue.length} (command=${command?.command || 'unknown'})`);
    }

    drainQueue().catch(err => {
      console.error('❌ XRPL queue processing error:', err?.message || err);
    });
  });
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

async function xrplRequest(command) {
  const sanitized = sanitizeCommand(command);
  return enqueueRequest(sanitized).finally(() => {
    if (requestQueue.length <= 5) {
      throttledWarning = false;
    }
  });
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
      console.warn(`⚠️ XRPL pool request retry (${url}) → ${backoff}ms (essai ${attempt + 1}/${MAX_RETRIES})`);
      await sleep(backoff);
      await removePoolClient(url);
      return xrplRequestOnServer(url, clean, attempt + 1);
    }

    await removePoolClient(url);
    throw error;
  }
}

module.exports = {
  connectXRPL,
  disconnectXRPL,
  xrplRequest,
  xrplRequestOnServer,
  XRPL_SERVERS
};
