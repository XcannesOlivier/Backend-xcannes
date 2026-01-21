function normalizeCurrencyCode(code) {
  return String(code || '').trim().toUpperCase();
}

function movementDeltaForCurrency(movement, currencyCode) {
  const currency = normalizeCurrencyCode(currencyCode);
  if (!currency) return 0;

  const from = normalizeCurrencyCode(movement?.fromCurrencyCode);
  const to = normalizeCurrencyCode(movement?.toCurrencyCode);
  const amount = Number.parseFloat(movement?.amountRlusd ?? 0);
  const safeAmount = Number.isFinite(amount) ? amount : 0;
  if (safeAmount === 0) return 0;

  if (from === currency && to === currency) return 0;
  if (to === currency) return safeAmount;
  if (from === currency) return -safeAmount;
  return 0;
}

function attachRunningBalances({ movements, currencyCode, currentBalanceRlusd }) {
  const currency = normalizeCurrencyCode(currencyCode);
  const safeMovements = Array.isArray(movements) ? movements : [];
  const current = Number.parseFloat(currentBalanceRlusd ?? 0);
  let balanceAfter = Number.isFinite(current) ? current : 0;

  return safeMovements.map((movement) => {
    const delta = movementDeltaForCurrency(movement, currency);
    const balanceBefore = balanceAfter - delta;
    const enriched = {
      ...movement,
      deltaRlusd: delta,
      balanceAfterRlusd: balanceAfter,
      balanceBeforeRlusd: balanceBefore,
    };
    balanceAfter = balanceBefore;
    return enriched;
  });
}

function movementToTransaction(movement) {
  const delta = Number.parseFloat(movement?.deltaRlusd ?? 0);
  const amount = Math.abs(delta);
  const type = delta < 0 ? 'debit' : 'credit';

  const kind = normalizeCurrencyCode(movement?.kind);
  const isInternalAllocation =
    kind === 'ALLOCATE' ||
    kind.startsWith('ALLOCATE_') ||
    kind === 'DEALLOCATE' ||
    kind.startsWith('DEALLOCATE_');
  if (isInternalAllocation) return null;
  const from = normalizeCurrencyCode(movement?.fromCurrencyCode);
  const to = normalizeCurrencyCode(movement?.toCurrencyCode);

  const createdAt = movement?.createdAt ? new Date(movement.createdAt) : new Date();
  const date = Number.isFinite(createdAt.getTime()) ? createdAt.toISOString().slice(0, 10) : '';

  let category = 'exchange';
  if (kind === 'PAYMENT_IN') category = 'receive';
  if (kind === 'PAYMENT_OUT') category = 'send';
  if (kind === 'ALLOCATE' || kind.startsWith('ALLOCATE_')) category = 'receive';
  if (kind === 'DEALLOCATE' || kind.startsWith('DEALLOCATE_')) category = 'send';

  const description =
    kind === 'PAYMENT_IN'
      ? `Payment received (RLUSD → ${to || ''})`.trim()
      : kind === 'PAYMENT_OUT'
      ? `Payment sent (${from || ''} → RLUSD)`.trim()
      : kind === 'ALLOCATE' || kind.startsWith('ALLOCATE_')
      ? `Allocate RLUSD → ${to || ''}`.trim()
      : kind === 'DEALLOCATE' || kind.startsWith('DEALLOCATE_')
      ? `Deallocate ${from || ''} → RLUSD`.trim()
      : `Convert ${from || ''} → ${to || ''}`.trim();

  return {
    date,
    description,
    category,
    type,
    amount,
    counterparty: 'XCANNES',
    runningBalance: Number.parseFloat(movement?.balanceAfterRlusd ?? 0) || 0,
  };
}

function buildCurrencyStatement({ currencyCode, currentBalanceRlusd, movements }) {
  const enriched = attachRunningBalances({
    movements,
    currencyCode,
    currentBalanceRlusd,
  });

  const transactions = enriched
    .filter((m) => Number.isFinite(Number.parseFloat(m?.deltaRlusd ?? 0)) && Number.parseFloat(m.deltaRlusd) !== 0)
    .map(movementToTransaction)
    .filter(Boolean);

  return {
    currencyCode: normalizeCurrencyCode(currencyCode),
    currentBalanceRlusd: Number.parseFloat(currentBalanceRlusd ?? 0) || 0,
    movements: enriched,
    transactions,
  };
}

module.exports = {
  normalizeCurrencyCode,
  movementDeltaForCurrency,
  attachRunningBalances,
  buildCurrencyStatement,
};
