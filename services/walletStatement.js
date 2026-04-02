const { normalizeCurrencyCode } = require('../utils/currency');

/**
 * Normalize a kind/tag string to uppercase.
 * Unlike normalizeCurrencyCode, this does not attempt hex decoding.
 */
function normalizeKind(value) {
  if (!value || typeof value !== 'string') return '';
  return value.trim().toUpperCase();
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
  const displayAmount = Number.parseFloat(movement?.displayAmount ?? NaN);
  const amount = Number.isFinite(displayAmount) ? Math.abs(displayAmount) : Math.abs(delta);
  const type = delta < 0 ? 'debit' : 'credit';

  const kind = normalizeKind(movement?.kind);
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
  if (kind === 'XRPL_PAYMENT_IN') category = 'receive';
  if (kind === 'XRPL_PAYMENT_OUT') category = 'send';
  if (kind === 'XRPL_FEES_TOTAL') category = 'fee';
  if (kind === 'RECONCILE') category = 'reconcile';
  // Trustline operations are system-only, not shown to users.
  if (kind === 'XRPL_TRUSTLINE_ADD' || kind === 'XRPL_TRUSTLINE_REMOVE') return null;
  if (kind === 'WALLET_LABEL') return null;

  let description = '';
  if (kind === 'PAYMENT_IN') {
    description = `Payment received (RLUSD → ${to || ''})`.trim();
  } else if (kind === 'PAYMENT_OUT') {
    description = `Payment sent (${from || ''} → RLUSD)`.trim();
  } else if (kind === 'XRPL_PAYMENT_IN') {
    description = `XRPL payment received`.trim();
  } else if (kind === 'XRPL_PAYMENT_OUT') {
    description = `XRPL payment sent`.trim();
  } else if (kind === 'XRPL_FEES_TOTAL') {
    const count = Number(movement?.feesCount || 0);
    description = `XRPL network fees (${count} transaction${count !== 1 ? 's' : ''})`;
  } else if (kind === 'MOONPAY_BUY') {
    description = 'Purchase via bank payment'.trim();
    category = 'receive';
  } else if (kind === 'MOONPAY_SELL') {
    description = 'Sale to bank account'.trim();
    category = 'send';
  } else if (kind === 'SIMPLESWAP_SWAP_IN') {
    description = 'Swap via SimpleSwap'.trim();
    category = 'receive';
  } else if (kind === 'SIMPLESWAP_SWAP_OUT') {
    description = 'Swap via SimpleSwap'.trim();
  } else if (kind === 'RECONCILE') {
    description = 'External spend adjustment';
  } else {
    description = `Conversion ${from || ''} → ${to || ''}`.trim();
  }

  const displayCurrencyCode = normalizeCurrencyCode(movement?.displayCurrencyCode);

  return {
    date,
    description,
    category,
    type,
    amount,
    kind,
    feesCount: kind === 'XRPL_FEES_TOTAL' ? Number(movement?.feesCount || 0) : null,
    displayAmount: Number.isFinite(displayAmount) ? displayAmount : null,
    displayCurrencyCode: displayCurrencyCode || null,
    counterparty: movement?.counterparty || 'XCANNES',
    runningBalance: Number.parseFloat(movement?.balanceAfterRlusd ?? 0) || 0,
    txHash: movement?.txHash || null,
    ledgerIndex: Number.isFinite(Number(movement?.ledgerIndex)) ? Number(movement.ledgerIndex) : null,
    createdAt: movement?.createdAt || null,
    // Conversion fee details (RLUSD) — used by CurrencyStatement to display
    // fees in the quote currency on the same line as the conversion.
    spreadRlusd: Number.isFinite(Number(movement?.spreadRlusd)) && Number(movement.spreadRlusd) > 0
      ? Number(movement.spreadRlusd)
      : null,
    fxRate: Number.isFinite(Number(movement?.fxRate)) ? Number(movement.fxRate) : null,
  };
}

function buildCurrencyStatement({ currencyCode, currentBalanceRlusd, movements }) {
  const enriched = attachRunningBalances({
    movements,
    currencyCode,
    currentBalanceRlusd,
  });

  const transactions = enriched
    .filter((m) => {
      const delta = Number.parseFloat(m?.deltaRlusd ?? 0);
      if (Number.isFinite(delta) && delta !== 0) return true;
      if (m?.includeInTransactions) return true;
      return false;
    })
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
  buildCurrencyStatement,
};
