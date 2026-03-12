const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const { recordMemoMetric, getMemoMetricsSnapshot } = require('../utils/memoMetrics');

describe('memoMetrics', () => {

  it('getMemoMetricsSnapshot is exported and returns an object', () => {
    assert.strictEqual(typeof getMemoMetricsSnapshot, 'function');
    const snap = getMemoMetricsSnapshot();
    assert.strictEqual(typeof snap, 'object');
    assert.ok(!Array.isArray(snap));
  });

  it('recordMemoMetric increments counters visible in snapshot', () => {
    const before = getMemoMetricsSnapshot()['test_sync_metric'] || 0;
    recordMemoMetric('test_sync_metric');
    recordMemoMetric('test_sync_metric');
    const after = getMemoMetricsSnapshot()['test_sync_metric'];
    assert.strictEqual(after, before + 2);
  });

  it('getMemoMetricsSnapshot returns independent copies', () => {
    const a = getMemoMetricsSnapshot();
    const b = getMemoMetricsSnapshot();
    assert.deepStrictEqual(a, b);
    a.extra = true;
    assert.strictEqual(getMemoMetricsSnapshot().extra, undefined);
  });
});
