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

  const kind = normalizeCurrencyCode(movement?.kind);
  if (kind === 'PAYMENT_IN_PENDING') {
    return currency === 'RLUSD' ? safeAmount : 0;
  }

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

  const kind = normalizeCurrencyCode(movement?.kind);
  const isAdjustment = Boolean(movement?.adjustment);
  const isInternalAllocation =
    kind === 'ALLOCATE' ||
    kind.startsWith('ALLOCATE_') ||
    kind === 'DEALLOCATE' ||
    kind.startsWith('DEALLOCATE_');
  if (isInternalAllocation && !isAdjustment) return null;
  const from = normalizeCurrencyCode(movement?.fromCurrencyCode);
  const to = normalizeCurrencyCode(movement?.toCurrencyCode);

  const createdAt = movement?.createdAt ? new Date(movement.createdAt) : new Date();
  const date = Number.isFinite(createdAt.getTime()) ? createdAt.toISOString().slice(0, 10) : '';

  let category = 'exchange';
  if (kind === 'PAYMENT_IN' || kind === 'PAYMENT_IN_PENDING') category = 'receive';
  if (kind === 'PAYMENT_OUT') category = 'send';
  if (kind === 'XRPL_PAYMENT_IN') category = 'receive';
  if (kind === 'XRPL_PAYMENT_OUT') category = 'send';
  if (kind === 'XRPL_TRUSTLINE_ADD' || kind === 'XRPL_TRUSTLINE_REMOVE') category = 'operation';
  if (kind === 'CURRENCY_LINE_ACTIVATE' || kind === 'CURRENCY_LINE_DELETE') category = 'operation';

  let description = '';
  if (isAdjustment) {
    const noteRaw = movement?.note;
    const note = noteRaw != null ? String(noteRaw).trim() : '';
    description = note || 'RLUSD adjustment (external to XCANNES)';
    category = 'operation';
  } else if (kind === 'PAYMENT_IN') {
    description = `Payment received (RLUSD → ${to || ''})`.trim();
  } else if (kind === 'PAYMENT_IN_PENDING') {
    const target = normalizeCurrencyCode(movement?.targetCurrencyCode);
    const displayAmount = Number.parseFloat(movement?.displayAmount ?? 0);
    const displayCurrency = normalizeCurrencyCode(movement?.displayCurrencyCode || target);
    const displayLabel =
      Number.isFinite(displayAmount) && displayAmount > 0 && displayCurrency
        ? ` (~${displayAmount} ${displayCurrency})`
        : '';
    description = `Payment received (line inactive${target ? `: ${target}` : ''})${displayLabel}`.trim();
  } else if (kind === 'PAYMENT_OUT') {
    description = `Payment sent (${from || ''} → RLUSD)`.trim();
  } else if (kind === 'XRPL_PAYMENT_IN') {
    description = `XRPL payment received`.trim();
  } else if (kind === 'XRPL_PAYMENT_OUT') {
    description = `XRPL payment sent`.trim();
  } else if (kind === 'XRPL_TRUSTLINE_ADD') {
    const trustlineCode = normalizeCurrencyCode(movement?.trustlineCurrencyCode);
    description = trustlineCode
      ? `Trustline activated (${trustlineCode})`.trim()
      : 'Trustline activated'.trim();
  } else if (kind === 'XRPL_TRUSTLINE_REMOVE') {
    const trustlineCode = normalizeCurrencyCode(movement?.trustlineCurrencyCode);
    description = trustlineCode
      ? `Trustline removed (${trustlineCode})`.trim()
      : 'Trustline removed'.trim();
  } else if (kind === 'CURRENCY_LINE_ACTIVATE') {
    const lineCode = normalizeCurrencyCode(movement?.targetCurrencyCode);
    description = lineCode
      ? `Currency line activated (${lineCode})`.trim()
      : 'Currency line activated'.trim();
  } else if (kind === 'CURRENCY_LINE_DELETE') {
    const lineCode = normalizeCurrencyCode(movement?.targetCurrencyCode);
    description = lineCode
      ? `Currency line removed (${lineCode})`.trim()
      : 'Currency line removed'.trim();
  } else if (kind === 'MOONPAY_BUY') {
    description = 'MoonPay buy'.trim();
    category = 'receive';
  } else if (kind === 'MOONPAY_SELL') {
    description = 'MoonPay sell'.trim();
    category = 'send';
  } else {
    description = `Convert ${from || ''} → ${to || ''}`.trim();
  }

  const displayCurrencyCode = normalizeCurrencyCode(movement?.displayCurrencyCode);

  return {
    date,
    description,
    category,
    type,
    amount,
    kind,
    displayAmount: Number.isFinite(displayAmount) ? displayAmount : null,
    displayCurrencyCode: displayCurrencyCode || null,
    counterparty: movement?.counterparty || 'XCANNES',
    runningBalance: Number.parseFloat(movement?.balanceAfterRlusd ?? 0) || 0,
    txHash: movement?.txHash || null,
    ledgerIndex: Number.isFinite(Number(movement?.ledgerIndex)) ? Number(movement.ledgerIndex) : null,
    createdAt: movement?.createdAt || null,
    adjustmentRequired: Boolean(movement?.adjustmentRequired),
    adjustmentDeficitRlusd: Number.isFinite(Number(movement?.adjustmentDeficitRlusd))
      ? Number(movement.adjustmentDeficitRlusd)
      : null,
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
      const kind = normalizeCurrencyCode(m?.kind);
      return kind === 'XRPL_TRUSTLINE_ADD' || kind === 'XRPL_TRUSTLINE_REMOVE';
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
