// ═══════════════════════════════════════════════════════════════════════════════
// Sync test: backend ↔ frontend xcannesMemoSchemas.js
//
// Ces tests lisent les SOURCES des deux copies et vérifient que toutes les
// constantes critiques restent identiques.  Si un dev ajoute un asset ou
// modifie une constante dans un seul fichier, ce test cassera immédiatement.
// ═══════════════════════════════════════════════════════════════════════════════

const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');

const BACKEND_PATH = path.join(__dirname, '..', 'utils', 'xcannesMemoSchemas.js');
const FRONTEND_PATH = path.join(__dirname, '..', 'Xcannes-', 'src', 'utils', 'xcannesMemoSchemas.js');

const backendSrc = fs.readFileSync(BACKEND_PATH, 'utf8');
const frontendSrc = fs.readFileSync(FRONTEND_PATH, 'utf8');

// Runtime import of backend module + currency source of truth
const { XRPL_ASSET_CODES } = require('../utils/currency');
const backend = require('../utils/xcannesMemoSchemas');

// ── helpers ──────────────────────────────────────────────────────────────────

/** Extract Set([...]) values from a `const NAME = new Set([...])` declaration */
function extractSetValues(src, constName) {
  const re = new RegExp(`const ${constName}\\s*=\\s*new Set\\(\\[([^\\]]+)\\]\\)`);
  const m = src.match(re);
  if (!m) return null;
  return m[1].match(/'([^']+)'/g).map(s => s.replace(/'/g, '')).sort();
}

/** Extract { key: 'value', ... } from a `const NAME = { ... }` declaration */
function extractObjectLiteral(src, constName) {
  const re = new RegExp(`const ${constName}\\s*=\\s*\\{([^}]+)\\}`);
  const m = src.match(re);
  if (!m) return null;
  const entries = {};
  for (const [, key, val] of m[1].matchAll(/(\w+)\s*:\s*'([^']+)'/g)) {
    entries[key] = val;
  }
  return entries;
}

/** Extract a numeric constant `const NAME = 123` */
function extractNumericConst(src, constName) {
  const re = new RegExp(`const ${constName}\\s*=\\s*(\\d+)`);
  const m = src.match(re);
  return m ? Number(m[1]) : null;
}

/** Extract a string constant `const NAME = 'value'` */
function extractStringConst(src, constName) {
  const re = new RegExp(`const ${constName}\\s*=\\s*'([^']+)'`);
  const m = src.match(re);
  return m ? m[1] : null;
}

// ── tests ────────────────────────────────────────────────────────────────────

describe('Sync: backend ↔ frontend xcannesMemoSchemas', () => {

  it('XRPL_ASSET_CODES (frontend hardcode) matches currency.js (source of truth)', () => {
    const frontendCodes = extractSetValues(frontendSrc, 'XRPL_ASSET_CODES');
    assert.ok(frontendCodes, 'Could not extract XRPL_ASSET_CODES from frontend source');
    const backendCodes = [...XRPL_ASSET_CODES].sort();
    assert.deepStrictEqual(
      frontendCodes,
      backendCodes,
      `XRPL_ASSET_CODES desync!\n  currency.js : ${backendCodes}\n  frontend    : ${frontendCodes}`
    );
  });

  it('MEMO_MAX_JSON_BYTES matches', () => {
    const fe = extractNumericConst(frontendSrc, 'MEMO_MAX_JSON_BYTES');
    assert.ok(fe != null, 'Could not extract MEMO_MAX_JSON_BYTES from frontend');
    assert.strictEqual(fe, backend.MEMO_MAX_JSON_BYTES);
  });

  it('MEMO_FORMAT_VERSION matches', () => {
    const be = extractNumericConst(backendSrc, 'MEMO_FORMAT_VERSION');
    const fe = extractNumericConst(frontendSrc, 'MEMO_FORMAT_VERSION');
    assert.ok(be != null && fe != null, 'Could not extract MEMO_FORMAT_VERSION');
    assert.strictEqual(fe, be);
  });

  it('XCANNES_MEMO_TYPE matches', () => {
    const be = extractStringConst(backendSrc, 'XCANNES_MEMO_TYPE');
    const fe = extractStringConst(frontendSrc, 'XCANNES_MEMO_TYPE');
    assert.ok(be && fe, 'Could not extract XCANNES_MEMO_TYPE');
    assert.strictEqual(fe, be);
  });

  it('XCANNES_MEMO_FORMAT matches', () => {
    const be = extractStringConst(backendSrc, 'XCANNES_MEMO_FORMAT');
    const fe = extractStringConst(frontendSrc, 'XCANNES_MEMO_FORMAT');
    assert.ok(be && fe, 'Could not extract XCANNES_MEMO_FORMAT');
    assert.strictEqual(fe, be);
  });

  it('XCANNES_MEMO_FORMAT_ZLIB matches', () => {
    const be = extractStringConst(backendSrc, 'XCANNES_MEMO_FORMAT_ZLIB');
    const fe = extractStringConst(frontendSrc, 'XCANNES_MEMO_FORMAT_ZLIB');
    assert.ok(be && fe, 'Could not extract XCANNES_MEMO_FORMAT_ZLIB');
    assert.strictEqual(fe, be);
  });

  it('VALID_MEMO_TYPES matches', () => {
    const be = extractSetValues(backendSrc, 'VALID_MEMO_TYPES');
    const fe = extractSetValues(frontendSrc, 'VALID_MEMO_TYPES');
    assert.ok(be && fe, 'Could not extract VALID_MEMO_TYPES');
    assert.deepStrictEqual(fe, be);
  });

  it('VALID_ORIGINS matches', () => {
    const be = extractSetValues(backendSrc, 'VALID_ORIGINS');
    const fe = extractSetValues(frontendSrc, 'VALID_ORIGINS');
    assert.ok(be && fe, 'Could not extract VALID_ORIGINS');
    assert.deepStrictEqual(fe, be);
  });

  it('VALID_MOONPAY_SIDES matches', () => {
    const be = extractSetValues(backendSrc, 'VALID_MOONPAY_SIDES');
    const fe = extractSetValues(frontendSrc, 'VALID_MOONPAY_SIDES');
    assert.ok(be && fe, 'Could not extract VALID_MOONPAY_SIDES');
    assert.deepStrictEqual(fe, be);
  });

  it('V2_TYPE_SHORT_TO_LONG map matches', () => {
    const be = extractObjectLiteral(backendSrc, 'V2_TYPE_SHORT_TO_LONG');
    const fe = extractObjectLiteral(frontendSrc, 'V2_TYPE_SHORT_TO_LONG');
    assert.ok(be && fe, 'Could not extract V2_TYPE_SHORT_TO_LONG');
    assert.deepStrictEqual(fe, be);
  });

  it('V2_TYPE_LONG_TO_SHORT map matches', () => {
    const be = extractObjectLiteral(backendSrc, 'V2_TYPE_LONG_TO_SHORT');
    const fe = extractObjectLiteral(frontendSrc, 'V2_TYPE_LONG_TO_SHORT');
    assert.ok(be && fe, 'Could not extract V2_TYPE_LONG_TO_SHORT');
    assert.deepStrictEqual(fe, be);
  });

  it('V2_ORIGIN_SHORT_TO_LONG map matches', () => {
    const be = extractObjectLiteral(backendSrc, 'V2_ORIGIN_SHORT_TO_LONG');
    const fe = extractObjectLiteral(frontendSrc, 'V2_ORIGIN_SHORT_TO_LONG');
    assert.ok(be && fe, 'Could not extract V2_ORIGIN_SHORT_TO_LONG');
    assert.deepStrictEqual(fe, be);
  });

  it('V2_ORIGIN_LONG_TO_SHORT map matches', () => {
    const be = extractObjectLiteral(backendSrc, 'V2_ORIGIN_LONG_TO_SHORT');
    const fe = extractObjectLiteral(frontendSrc, 'V2_ORIGIN_LONG_TO_SHORT');
    assert.ok(be && fe, 'Could not extract V2_ORIGIN_LONG_TO_SHORT');
    assert.deepStrictEqual(fe, be);
  });

  it('V2_SIDE_SHORT_TO_LONG map matches', () => {
    const be = extractObjectLiteral(backendSrc, 'V2_SIDE_SHORT_TO_LONG');
    const fe = extractObjectLiteral(frontendSrc, 'V2_SIDE_SHORT_TO_LONG');
    assert.ok(be && fe, 'Could not extract V2_SIDE_SHORT_TO_LONG');
    assert.deepStrictEqual(fe, be);
  });

  it('V2_SIDE_LONG_TO_SHORT map matches', () => {
    const be = extractObjectLiteral(backendSrc, 'V2_SIDE_LONG_TO_SHORT');
    const fe = extractObjectLiteral(frontendSrc, 'V2_SIDE_LONG_TO_SHORT');
    assert.ok(be && fe, 'Could not extract V2_SIDE_LONG_TO_SHORT');
    assert.deepStrictEqual(fe, be);
  });
});
