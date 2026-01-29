const { buildAllocationAdjustMemo } = require('../utils/xcannesMemoSchemas');

function normalizeCurrencyCode(code) {
  return String(code || '').trim().toUpperCase();
}

function resolveAllocationActionSign(action) {
  const normalized = String(action || '').trim().toLowerCase();
  if (normalized === 'allocate') return 1;
  if (normalized === 'deallocate') return -1;
  return 0;
}

function toBalanceMap(lineBalances) {
  if (!lineBalances) return new Map();
  if (lineBalances instanceof Map) return new Map(lineBalances);
  if (typeof lineBalances === 'object') {
    return new Map(
      Object.entries(lineBalances).map(([key, value]) => [normalizeCurrencyCode(key), Number(value)])
    );
  }
  return new Map();
}

function computeAllocatedAfter(balanceMap, currencyCode, sign, amount) {
  const code = normalizeCurrencyCode(currencyCode);
  if (!code) return null;
  const currentRaw = balanceMap.get(code);
  const current = Number.isFinite(currentRaw) ? currentRaw : null;
  if (current == null || !Number.isFinite(amount)) return null;
  const next = Math.max(0, current + sign * amount);
  balanceMap.set(code, next);
  return next;
}

function buildAllocationAdjustMemoWithAnchors({
  action,
  currencyCode,
  amountRlusd,
  adjustments,
  reason,
  method,
  lineBalances,
} = {}) {
  const balanceMap = toBalanceMap(lineBalances);
  const payload = {
    action,
    currencyCode,
    amountRlusd,
    adjustments,
    reason,
    method,
  };

  if (Array.isArray(adjustments) && adjustments.length > 0) {
    const normalizedAdjustments = [];
    adjustments.forEach((entry) => {
      const entryAction = entry?.action || action;
      const sign = resolveAllocationActionSign(entryAction);
      const amount = Number(entry?.amountRlusd ?? entry?.amount);
      const code = normalizeCurrencyCode(entry?.currencyCode ?? entry?.currency);
      const next = sign ? computeAllocatedAfter(balanceMap, code, sign, amount) : null;
      normalizedAdjustments.push({
        ...entry,
        currencyCode: code || entry?.currencyCode || entry?.currency,
        amountRlusd: entry?.amountRlusd ?? entry?.amount,
        ...(Number.isFinite(next) ? { allocatedRlusdAfter: next } : null),
      });
    });
    payload.adjustments = normalizedAdjustments;
  } else {
    const sign = resolveAllocationActionSign(action);
    const amount = Number(amountRlusd);
    const code = normalizeCurrencyCode(currencyCode);
    const next = sign ? computeAllocatedAfter(balanceMap, code, sign, amount) : null;
    if (Number.isFinite(next)) {
      payload.allocatedRlusdAfter = next;
    }
  }

  return buildAllocationAdjustMemo(payload);
}

module.exports = {
  buildAllocationAdjustMemoWithAnchors,
};
