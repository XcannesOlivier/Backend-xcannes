/**
 * originPolicy.test.js — Tests for origin policy management.
 */

const test = require('node:test');
const assert = require('node:assert/strict');

const {
  createOriginPolicy,
  isOriginAllowed,
  buildServiceOriginChecker,
} = require('../utils/originPolicy');

// ═══════════════════════════════════════════════════════════════════════════════
// createOriginPolicy
// ═══════════════════════════════════════════════════════════════════════════════

test('createOriginPolicy with CSV env value creates set of origins', () => {
  const policy = createOriginPolicy({
    envValue: 'https://example.com, https://app.local:3000',
  });
  assert.equal(policy.allowAll, false);
  assert.ok(policy.origins.has('https://example.com'));
  assert.ok(policy.origins.has('https://app.local:3000'));
});

test('createOriginPolicy with wildcard enables allowAll', () => {
  const policy = createOriginPolicy({ envValue: '*' });
  assert.equal(policy.allowAll, true);
});

test('createOriginPolicy with wildcard among others enables allowAll', () => {
  const policy = createOriginPolicy({ envValue: 'https://a.com, *' });
  assert.equal(policy.allowAll, true);
});

test('createOriginPolicy with empty env uses fallback origins', () => {
  const policy = createOriginPolicy({
    envValue: '',
    fallbackOrigins: ['https://fallback.com'],
  });
  assert.equal(policy.allowAll, false);
  assert.ok(policy.origins.has('https://fallback.com'));
});

test('createOriginPolicy with empty env and allowAllByDefault enables allowAll', () => {
  const policy = createOriginPolicy({
    envValue: '',
    allowAllByDefault: true,
  });
  assert.equal(policy.allowAll, true);
});

// ═══════════════════════════════════════════════════════════════════════════════
// isOriginAllowed
// ═══════════════════════════════════════════════════════════════════════════════

test('isOriginAllowed allows matching origin', () => {
  const policy = createOriginPolicy({ envValue: 'https://xcannes.com' });
  assert.equal(isOriginAllowed('https://xcannes.com', policy), true);
});

test('isOriginAllowed rejects non-matching origin', () => {
  const policy = createOriginPolicy({ envValue: 'https://xcannes.com' });
  assert.equal(isOriginAllowed('https://evil.com', policy), false);
});

test('isOriginAllowed allows anything when allowAll', () => {
  const policy = createOriginPolicy({ envValue: '*' });
  assert.equal(isOriginAllowed('https://anything.com', policy), true);
});

test('isOriginAllowed rejects missing origin by default', () => {
  const policy = createOriginPolicy({ envValue: 'https://a.com' });
  assert.equal(isOriginAllowed(null, policy), false);
  assert.equal(isOriginAllowed('', policy), false);
});

test('isOriginAllowed allows missing origin when allowMissingOrigin=true', () => {
  const policy = createOriginPolicy({ envValue: 'https://a.com' });
  assert.equal(isOriginAllowed(null, policy, { allowMissingOrigin: true }), true);
});

test('isOriginAllowed normalizes origin with trailing slash', () => {
  const policy = createOriginPolicy({ envValue: 'https://xcannes.com' });
  // URL parsing normalizes, so https://xcannes.com/ → https://xcannes.com
  assert.equal(isOriginAllowed('https://xcannes.com/', policy), true);
});

// ═══════════════════════════════════════════════════════════════════════════════
// buildServiceOriginChecker
// ═══════════════════════════════════════════════════════════════════════════════

test('buildServiceOriginChecker returns a function', () => {
  const checker = buildServiceOriginChecker({ frontendUrl: 'https://xcannes.com' });
  assert.equal(typeof checker, 'function');
  assert.ok(checker.policy);
});
