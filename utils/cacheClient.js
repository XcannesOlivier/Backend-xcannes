const { createClient } = require('redis');

const DEFAULT_TTL_SECONDS = parseInt(process.env.CACHE_DEFAULT_TTL || '10', 10);
const redisUrl = process.env.REDIS_URL || null;
const CACHE_LATENCY_LOG_ENABLED = (process.env.LOG_CACHE_LATENCY || process.env.LOG_LATENCY) === 'true';

const memoryStore = new Map();
const memoryExpiry = new Map();

let clientPromise = null;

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

function cleanupMemoryStore() {
  const now = Date.now();
  for (const [key, expiresAt] of memoryExpiry.entries()) {
    if (expiresAt <= now) {
      memoryExpiry.delete(key);
      memoryStore.delete(key);
    }
  }
}

function initRedisClient() {
  if (!redisUrl) {
    console.warn('⚠️ REDIS_URL manquant, cache mémoire uniquement');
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

  console.warn(`⚠️ Redis indisponible, utilisation cache mémoire pour ${key}`);
  cleanupMemoryStore();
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
    console.warn(`⚠️ Lecture cache mémoire pour ${key} (Redis indisponible)`);
    cleanupMemoryStore();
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

  console.warn(`⚠️ Impossible de publier ${channel}, Redis indisponible (cache mémoire)`);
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
    console.warn('⚠️ Redis indisponible, abonnement impossible');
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
