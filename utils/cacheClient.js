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
  publish,
  createSubscriber,
};
