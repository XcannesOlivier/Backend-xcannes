const { normalizeCurrencyCode, decodeXrplCurrencyHex } = require('../utils/currency');

function extractRlusdBalanceFromAccountLines(lines, { issuer, currencyCode = 'RLUSD' } = {}) {
  const issuerNormalized = String(issuer || '').trim().toLowerCase();
  const currencyNormalized = normalizeCurrencyCode(currencyCode);

  const entries = Array.isArray(lines) ? lines : [];
  for (const line of entries) {
    const lineIssuer = String(line?.account || '').trim().toLowerCase();
    if (!issuerNormalized || lineIssuer !== issuerNormalized) continue;

    const lineCurrency = decodeXrplCurrencyHex(line?.currency);
    if (!lineCurrency) continue;
    if (lineCurrency !== currencyNormalized) continue;

    const balance = Number.parseFloat(line?.balance || '0');
    return Number.isFinite(balance) ? balance : 0;
  }

  return 0;
}

function computeCurrencyLineSummary({ rlusdOnChain, currencyLines, feeRlusd = 0 } = {}) {
  const safeLines = Array.isArray(currencyLines) ? currencyLines : [];
  const totalAllocatedRlusd = safeLines.reduce((sum, line) => {
    const value = Number.parseFloat(line?.allocatedRlusd ?? 0);
    return sum + (Number.isFinite(value) ? value : 0);
  }, 0);
  const feeTotal = Number(feeRlusd);
  const safeFee = Number.isFinite(feeTotal) && feeTotal > 0 ? feeTotal : 0;

  if (!Number.isFinite(rlusdOnChain)) {
    return {
      rlusdOnChain: null,
      totalAllocatedRlusd,
      unallocatedRlusd: null,
      totalFeesRlusd: safeFee,
    };
  }

  const unallocatedRlusd = Math.max(0, rlusdOnChain - totalAllocatedRlusd);

  return {
    rlusdOnChain,
    totalAllocatedRlusd,
    unallocatedRlusd,
    totalFeesRlusd: safeFee,
  };
}

// ═══════════════════════════════════════════════════════════════════════════════
// RECONCILIATION — detect & compute rebalance when external spend occurred
// ═══════════════════════════════════════════════════════════════════════════════

const RECONCILE_DEFICIT_THRESHOLD = 0.001; // ignore sub-0.001 RLUSD rounding noise

/**
 * Detect a deficit between on-chain RLUSD and the sum of currency-line allocations.
 *
 * @param {number} rlusdOnChain   - Actual RLUSD balance on the XRPL ledger.
 * @param {Array}  currencyLines  - Array of { currencyCode, allocatedRlusd, active }.
 * @returns {{ needed: boolean, deficit: number }}
 */
function detectReconciliationDeficit(rlusdOnChain, currencyLines) {
  if (!Number.isFinite(rlusdOnChain)) return { needed: false, deficit: 0 };
  const safeLines = Array.isArray(currencyLines) ? currencyLines : [];
  const totalAllocated = safeLines.reduce((sum, l) => {
    const v = Number.parseFloat(l?.allocatedRlusd ?? 0);
    return sum + (Number.isFinite(v) ? v : 0);
  }, 0);
  const deficit = roundRlusd(totalAllocated - rlusdOnChain);
  if (deficit <= RECONCILE_DEFICIT_THRESHOLD) return { needed: false, deficit: 0 };
  return { needed: true, deficit };
}

/**
 * Compute the cascade deduction operations to reconcile a deficit.
 *
 * Cascade logic:
 *   1. Deduct from USD first
 *   2. Then from the line with the largest allocatedRlusd
 *   3. Repeat until deficit is fully covered
 *
 * Each operation: { currencyCode, deductedRlusd, allocatedRlusdAfter }
 *
 * @param {number} deficit        - Positive RLUSD deficit to cover.
 * @param {Array}  currencyLines  - Array of { currencyCode, allocatedRlusd, active }.
 * @returns {{ operations: Array, lineStates: Array }}
 */
function computeReconciliationOperations(deficit, currencyLines) {
  if (!Number.isFinite(deficit) || deficit <= 0)
    return { operations: [], lineStates: [] };

  const safeLines = Array.isArray(currencyLines) ? currencyLines : [];

  // Work on mutable copies
  const lineMap = new Map();
  for (const line of safeLines) {
    const code = normalizeCurrencyCode(line?.currencyCode);
    if (!code) continue;
    const allocated = Number.parseFloat(line?.allocatedRlusd ?? 0);
    lineMap.set(code, Number.isFinite(allocated) ? allocated : 0);
  }

  let remaining = deficit;
  const operations = [];

  // 1. USD first
  if (lineMap.has('USD') && remaining > 0) {
    const usdBalance = lineMap.get('USD');
    const deducted = roundRlusd(Math.min(usdBalance, remaining));
    if (deducted > 0) {
      lineMap.set('USD', roundRlusd(usdBalance - deducted));
      operations.push({ currencyCode: 'USD', deductedRlusd: deducted });
      remaining = roundRlusd(remaining - deducted);
    }
  }

  // 2. Cascade: largest allocation first (excluding lines already at 0)
  while (remaining > RECONCILE_DEFICIT_THRESHOLD) {
    // Find the line with the largest remaining balance (skip USD already handled, but
    // if USD still has a balance it can be re-used in the cascade)
    let bestCode = null;
    let bestBalance = 0;
    for (const [code, balance] of lineMap.entries()) {
      if (balance > bestBalance) {
        bestCode = code;
        bestBalance = balance;
      }
    }
    if (!bestCode || bestBalance <= 0) break;

    const deducted = roundRlusd(Math.min(bestBalance, remaining));
    if (deducted <= 0) break;
    lineMap.set(bestCode, roundRlusd(bestBalance - deducted));
    operations.push({ currencyCode: bestCode, deductedRlusd: deducted });
    remaining = roundRlusd(remaining - deducted);
  }

  // Build final line states (post-reconcile anchors)
  const lineStates = [];
  for (const [code, balance] of lineMap.entries()) {
    lineStates.push({ currencyCode: code, allocatedRlusdAfter: balance });
  }

  return { operations, lineStates };
}

/**
 * Full reconciliation computation: detect + compute operations.
 *
 * @param {number} rlusdOnChain   - On-chain RLUSD balance.
 * @param {Array}  currencyLines  - Array of { currencyCode, allocatedRlusd, active }.
 * @returns {object|null}  Reconciliation object or null if not needed.
 */
function computeReconciliation(rlusdOnChain, currencyLines) {
  const { needed, deficit } = detectReconciliationDeficit(rlusdOnChain, currencyLines);
  if (!needed) return null;

  const { operations, lineStates } = computeReconciliationOperations(deficit, currencyLines);
  if (operations.length === 0) return null;

  return {
    needed: true,
    deficit,
    operations,
    lineStates,
  };
}

const RLUSD_ROUND_FACTOR = 1e6;
function roundRlusd(value) {
  const num = Number.parseFloat(value);
  if (!Number.isFinite(num)) return num;
  return Math.round(num * RLUSD_ROUND_FACTOR) / RLUSD_ROUND_FACTOR;
}

module.exports = {
  extractRlusdBalanceFromAccountLines,
  computeCurrencyLineSummary,
  detectReconciliationDeficit,
  computeReconciliationOperations,
  computeReconciliation,
  RECONCILE_DEFICIT_THRESHOLD,
};
