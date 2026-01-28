const MEMO_METRICS_LOG_INTERVAL_MS = parseInt(
  process.env.MEMO_METRICS_LOG_INTERVAL_MS || '60000',
  10
);
const MEMO_METRICS_LOG_ENABLED =
  process.env.MEMO_METRICS_LOG_ENABLED !== 'false' && process.env.NODE_ENV !== 'test';

const counters = new Map();
let lastLogAt = 0;
let dirty = false;

function incrementCounter(name) {
  if (!name) return;
  const current = counters.get(name) || 0;
  counters.set(name, current + 1);
  dirty = true;
}

function getMemoMetricsSnapshot() {
  const snapshot = {};
  for (const [name, count] of counters.entries()) {
    snapshot[name] = count;
  }
  return snapshot;
}

function maybeLogMemoMetrics({ force = false } = {}) {
  if (!MEMO_METRICS_LOG_ENABLED) return;
  if (!dirty) return;

  const now = Date.now();
  if (!force && now - lastLogAt < MEMO_METRICS_LOG_INTERVAL_MS) return;

  lastLogAt = now;
  dirty = false;
  console.info(
    JSON.stringify({
      type: 'MEMO_METRICS',
      counters: getMemoMetricsSnapshot(),
      timestamp: new Date().toISOString(),
    })
  );
}

function recordMemoMetric(name) {
  incrementCounter(name);
  maybeLogMemoMetrics();
}

module.exports = {
  recordMemoMetric,
  maybeLogMemoMetrics,
  getMemoMetricsSnapshot,
};
