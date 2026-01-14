const { createClient } = require('redis');

const DEFAULT_TTL_SECONDS = parseInt(process.env.CACHE_DEFAULT_TTL || '10', 10);
const redisUrl = process.env.REDIS_URL || null;
const CACHE_LATENCY_LOG_ENABLED = (process.env.LOG_CACHE_LATENCY || process.env.LOG_LATENCY) === 'true';
const MEMORY_CACHE_MAX_ENTRIES = parseInt(process.env.CACHE_MEMORY_MAX_ENTRIES || '5000', 10);
const MEMORY_CACHE_CLEANUP_INTERVAL_MS = parseInt(process.env.CACHE_MEMORY_CLEANUP_INTERVAL_MS || '10000', 10);
const REDIS_FALLBACK_WARN_INTERVAL_MS = parseInt(process.env.REDIS_FALLBACK_WARN_INTERVAL_MS || '30000', 10);

const memoryStore = new Map();
const memoryExpiry = new Map();

let clientPromise = null;
let lastMemoryCleanup = 0;
let lastRedisFallbackWarn = 0;

function logCacheLatency(operation, { durationMs, backend, key, degraded, error }) {
  if (!CACHE_LATENCY_LOG_ENABLED) return;
  const payload = {
    type: 'CACHE_LATENCY',
    operation,
    backend,
    key,
    durationMs,
    degraded: !!degraded,
    timestamp: new Date().toISOString(),
  };
  if (error) {
    payload.error = error;
  }
  console.info(JSON.stringify(payload));
}

function cleanupMemoryStore(now = Date.now()) {
  for (const [key, expiresAt] of memoryExpiry.entries()) {
    if (expiresAt <= now) {
      memoryExpiry.delete(key);
      memoryStore.delete(key);
    }
  }
}

function maybeCleanupMemoryStore() {
  const now = Date.now();
  if (now - lastMemoryCleanup < MEMORY_CACHE_CLEANUP_INTERVAL_MS && memoryStore.size <= MEMORY_CACHE_MAX_ENTRIES) {
    return;
  }
  lastMemoryCleanup = now;
  cleanupMemoryStore(now);

  if (MEMORY_CACHE_MAX_ENTRIES > 0 && memoryStore.size > MEMORY_CACHE_MAX_ENTRIES) {
    const overflow = memoryStore.size - MEMORY_CACHE_MAX_ENTRIES;
    const keys = memoryStore.keys();
    for (let i = 0; i < overflow; i += 1) {
      const key = keys.next().value;
      if (key == null) break;
      memoryStore.delete(key);
      memoryExpiry.delete(key);
    }
  }
}

function warnRedisFallback(message) {
  const now = Date.now();
  if (now - lastRedisFallbackWarn < REDIS_FALLBACK_WARN_INTERVAL_MS) return;
  lastRedisFallbackWarn = now;
  console.warn(message);
}

function initRedisClient() {
  if (!redisUrl) {
    warnRedisFallback('⚠️ REDIS_URL manquant, cache mémoire uniquement');
    return null;
  }

  if (!clientPromise) {
    clientPromise = (async () => {
      const client = createClient({ url: redisUrl });

      client.on('error', (err) => {
        console.error('❌ Redis error:', err.message);
      });

      client.on('end', () => {
        console.warn('⚠️ Redis déconnecté, fallback mémoire');
        clientPromise = null; // permettra une reconnexion ultérieure
      });

      client.on('reconnecting', () => {
        console.warn('🔄 Redis tentative de reconnexion...');
      });

      try {
        await client.connect();
        console.log('✅ Redis cache connecté');
        return client;
      } catch (err) {
        console.warn('⚠️ Impossible de se connecter à Redis, fallback mémoire:', err.message);
        clientPromise = null;
        return null;
      }
    })();
  }

  return clientPromise;
}

async function getClient() {
  const promise = initRedisClient();
  if (!promise) return null;

  const client = await promise;
  if (!client || !client.isOpen) {
    return null;
  }

  return client;
}

async function setJSON(key, value, ttlSeconds = DEFAULT_TTL_SECONDS) {
  const start = Date.now();
  const cli = await getClient();
  const payload = JSON.stringify(value);

  if (cli) {
    if (ttlSeconds) {
      await cli.setEx(key, ttlSeconds, payload);
    } else {
      await cli.set(key, payload);
    }
    logCacheLatency('setJSON', {
      durationMs: Date.now() - start,
      backend: 'redis',
      key,
    });
    return true;
  }

  warnRedisFallback(`⚠️ Redis indisponible, utilisation cache mémoire`);
  maybeCleanupMemoryStore();
  memoryStore.set(key, payload);
  if (ttlSeconds) {
    memoryExpiry.set(key, Date.now() + ttlSeconds * 1000);
  }
  logCacheLatency('setJSON', {
    durationMs: Date.now() - start,
    backend: 'memory',
    key,
    degraded: true,
  });
  return true;
}

async function getJSON(key) {
  const start = Date.now();
  const cli = await getClient();
  let raw = null;

  if (cli) {
    raw = await cli.get(key);
    logCacheLatency('getJSON', {
      durationMs: Date.now() - start,
      backend: 'redis',
      key,
    });
  } else {
    warnRedisFallback('⚠️ Lecture cache mémoire (Redis indisponible)');
    maybeCleanupMemoryStore();
    raw = memoryStore.get(key);
    logCacheLatency('getJSON', {
      durationMs: Date.now() - start,
      backend: 'memory',
      key,
      degraded: true,
    });
  }

  if (!raw) {
    return null;
  }

  try {
    return JSON.parse(raw);
  } catch (err) {
    console.warn(`⚠️ Impossible de parser la valeur cache pour ${key}:`, err.message);
    logCacheLatency('getJSON', {
      durationMs: Date.now() - start,
      backend: cli ? 'redis' : 'memory',
      key,
      degraded: !cli,
      error: err.message,
    });
    return null;
  }
}

async function publish(channel, message) {
  const start = Date.now();
  const cli = await getClient();
  const payload = typeof message === 'string' ? message : JSON.stringify(message);

  if (cli) {
    await cli.publish(channel, payload);
    logCacheLatency('publish', {
      durationMs: Date.now() - start,
      backend: 'redis',
      key: channel,
    });
    return true;
  }

  warnRedisFallback('⚠️ Redis indisponible, publication cache mémoire impossible');
  logCacheLatency('publish', {
    durationMs: Date.now() - start,
    backend: 'memory',
    key: channel,
    degraded: true,
  });
  return false;
}

async function createSubscriber(channels, handler, { pattern = false } = {}) {
  const cli = await getClient();
  if (!cli) {
    warnRedisFallback('⚠️ Redis indisponible, abonnement impossible');
    return null;
  }

  const subscriber = cli.duplicate();
  try {
    await subscriber.connect();
  } catch (err) {
    console.warn('⚠️ Échec connexion subscriber Redis, fallback mémoire:', err.message);
    return null;
  }

  const subscribeHandler = (message, channel) => {
    let payload = message;
    if (typeof message === 'string') {
      try {
        payload = JSON.parse(message);
      } catch (_) {
        payload = message;
      }
    }
    handler(payload, channel);
  };

  const channelList = Array.isArray(channels) ? channels : [channels];
  for (const channel of channelList) {
    if (pattern) {
      await subscriber.pSubscribe(channel, subscribeHandler);
    } else {
      await subscriber.subscribe(channel, subscribeHandler);
    }
  }

  return subscriber;
}

module.exports = {
  getClient,
  setJSON,
  getJSON,
  publish,
  createSubscriber,
};
