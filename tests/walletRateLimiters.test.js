/**
 * walletRateLimiters.test.js — Tests for the rate limiter factory and middleware.
 */

const test = require('node:test');
const assert = require('node:assert/strict');

const { createRateLimiter } = require('../services/routes/walletRateLimiters');

// ─── Mock Express req/res/next ───────────────────────────────────────────────

function mockReq(ip = '127.0.0.1') {
  return { ip, socket: { remoteAddress: ip }, connection: { remoteAddress: ip } };
}

function mockRes() {
  const res = {
    statusCode: null,
    headers: {},
    body: null,
    status(code) { res.statusCode = code; return res; },
    set(key, value) { res.headers[key] = value; return res; },
    json(data) { res.body = data; return res; },
  };
  return res;
}

// ═══════════════════════════════════════════════════════════════════════════════
// createRateLimiter
// ═══════════════════════════════════════════════════════════════════════════════

test('createRateLimiter allows requests under the limit', () => {
  const limiter = createRateLimiter({ windowMs: 60000, max: 5, label: 'test' });
  const req = mockReq('10.0.0.1');
  const res = mockRes();
  let nextCalled = false;

  limiter(req, res, () => { nextCalled = true; });
  assert.equal(nextCalled, true);
  assert.equal(res.statusCode, null); // no 429
});

test('createRateLimiter blocks after max is exceeded', () => {
  const limiter = createRateLimiter({ windowMs: 60000, max: 3, label: 'test_block' });
  const ip = '10.0.0.2';
  let blocked = false;

  for (let i = 0; i < 4; i++) {
    const req = mockReq(ip);
    const res = mockRes();
    let nextCalled = false;
    limiter(req, res, () => { nextCalled = true; });
    if (res.statusCode === 429) blocked = true;
  }

  assert.equal(blocked, true);
});

test('createRateLimiter returns 429 with Retry-After header', () => {
  const limiter = createRateLimiter({ windowMs: 60000, max: 1, label: 'test_retry' });
  const ip = '10.0.0.3';

  // First request — OK
  const req1 = mockReq(ip);
  const res1 = mockRes();
  limiter(req1, res1, () => {});

  // Second — blocked
  const req2 = mockReq(ip);
  const res2 = mockRes();
  limiter(req2, res2, () => {});

  assert.equal(res2.statusCode, 429);
  assert.ok(res2.headers['Retry-After']);
  assert.ok(res2.body.error.includes('Too many requests'));
  assert.ok(res2.body.retryAfter > 0);
});

test('createRateLimiter tracks different IPs independently', () => {
  const limiter = createRateLimiter({ windowMs: 60000, max: 2, label: 'test_ip' });

  // IP A: 2 requests
  for (let i = 0; i < 2; i++) limiter(mockReq('1.1.1.1'), mockRes(), () => {});

  // IP B: 1 request — should be allowed
  const req = mockReq('2.2.2.2');
  const res = mockRes();
  let nextCalled = false;
  limiter(req, res, () => { nextCalled = true; });
  assert.equal(nextCalled, true);
  assert.equal(res.statusCode, null);
});

test('createRateLimiter resets after window expires', async () => {
  const limiter = createRateLimiter({ windowMs: 50, max: 1, label: 'test_reset' }); // 50ms window
  const ip = '10.0.0.4';

  // Hit 1 — OK
  limiter(mockReq(ip), mockRes(), () => {});
  // Hit 2 — blocked
  const res2 = mockRes();
  limiter(mockReq(ip), res2, () => {});
  assert.equal(res2.statusCode, 429);

  // Wait for window to expire
  await new Promise((r) => setTimeout(r, 100));

  // Hit 3 — should be allowed again
  const res3 = mockRes();
  let nextCalled = false;
  limiter(mockReq(ip), res3, () => { nextCalled = true; });
  assert.equal(nextCalled, true);
  assert.equal(res3.statusCode, null);
});
