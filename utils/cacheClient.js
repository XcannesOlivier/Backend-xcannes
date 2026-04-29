const { createClient } = require('redis');

const redisUrl = process.env.REDIS_URL || null;
const CACHE_LATENCY_LOG_ENABLED = (process.env.LOG_CACHE_LATENCY || process.env.LOG_LATENCY) === 'true';
const REDIS_FALLBACK_WARN_INTERVAL_MS = parseInt(process.env.REDIS_FALLBACK_WARN_INTERVAL_MS || '30000', 10);

let clientPromise = null;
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
        console.warn('⚠️ Redis disconnected, memory fallback');
        clientPromise = null; // permettra une reconnexion ultérieure
      });

      client.on('reconnecting', () => {
        console.warn('🔄 Redis reconnection attempt...');
      });

      try {
        await client.connect();
        console.log('✅ Redis cache connected');
        return client;
      } catch (err) {
        console.warn('⚠️ Unable to connect to Redis, memory fallback:', err.message);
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

  warnRedisFallback('⚠️ Redis unavailable, memory-cache publish impossible');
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
    warnRedisFallback('⚠️ Redis unavailable, subscription impossible');
    return null;
  }

  const subscriber = cli.duplicate();
  try {
    await subscriber.connect();
  } catch (err) {
    console.warn('⚠️ Subscriber Redis connection failed, memory fallback:', err.message);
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

// ─── Key-value CRUD (for challenge store, etc.) ────────────────────────────

/**
 * Set a key with a JSON-serializable value and a TTL in seconds.
 * Returns true if stored in Redis, false if Redis unavailable.
 */
async function setWithTTL(key, value, ttlSeconds) {
  const start = Date.now();
  const cli = await getClient();
  const payload = JSON.stringify(value);

  if (cli) {
    try {
      await cli.set(key, payload, { EX: ttlSeconds });
      logCacheLatency('set', { durationMs: Date.now() - start, backend: 'redis', key });
      return true;
    } catch (err) {
      // Redis can be connected but temporarily refusing writes (e.g. MISCONF stop-writes-on-bgsave-error).
      warnRedisFallback(`⚠️ Redis SET failed, memory fallback: ${err.message || err}`);
      logCacheLatency('set', {
        durationMs: Date.now() - start,
        backend: 'redis',
        key,
        degraded: true,
        error: String(err?.message || err),
      });
      return false;
    }
  }

  warnRedisFallback('⚠️ Redis unavailable for SET');
  logCacheLatency('set', { durationMs: Date.now() - start, backend: 'memory', key, degraded: true });
  return false;
}

/**
 * Get a key and JSON-parse the value. Returns null if not found or Redis unavailable.
 */
async function get(key) {
  const start = Date.now();
  const cli = await getClient();

  if (cli) {
    const raw = await cli.get(key);
    logCacheLatency('get', { durationMs: Date.now() - start, backend: 'redis', key });
    if (raw === null) return null;
    try { return JSON.parse(raw); } catch { return raw; }
  }

  warnRedisFallback('⚠️ Redis unavailable for GET');
  logCacheLatency('get', { durationMs: Date.now() - start, backend: 'memory', key, degraded: true });
  return null;
}

/**
 * Delete a key. Returns true if Redis available (regardless of whether key existed).
 */
async function del(key) {
  const start = Date.now();
  const cli = await getClient();

  if (cli) {
    await cli.del(key);
    logCacheLatency('del', { durationMs: Date.now() - start, backend: 'redis', key });
    return true;
  }

  warnRedisFallback('⚠️ Redis unavailable for DEL');
  logCacheLatency('del', { durationMs: Date.now() - start, backend: 'memory', key, degraded: true });
  return false;
}

module.exports = {
  publish,
  createSubscriber,
  setWithTTL,
  get,
  del,
};
