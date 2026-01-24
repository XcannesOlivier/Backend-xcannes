function normalizeCurrencyCode(code) {
  return String(code || '').trim().toUpperCase();
}

function currencyCodeToHex40(code) {
  const normalized = normalizeCurrencyCode(code);
  if (!normalized) return '';
  return Buffer.from(normalized, 'ascii')
    .toString('hex')
    .toUpperCase()
    .padEnd(40, '0');
}

function extractRlusdBalanceFromAccountLines(lines, { issuer, currencyCode = 'RLUSD' } = {}) {
  const issuerNormalized = String(issuer || '').trim().toLowerCase();
  const currencyNormalized = normalizeCurrencyCode(currencyCode);
  const currencyHex = currencyCodeToHex40(currencyNormalized);

  const entries = Array.isArray(lines) ? lines : [];
  for (const line of entries) {
    const lineIssuer = String(line?.account || '').trim().toLowerCase();
    if (!issuerNormalized || lineIssuer !== issuerNormalized) continue;

    const lineCurrency = String(line?.currency || '').trim().toUpperCase();
    if (!lineCurrency) continue;
    if (lineCurrency !== currencyNormalized && lineCurrency !== currencyHex) continue;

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
      invariantOk: null,
      excessAllocatedRlusd: null,
      totalFeesRlusd: safeFee,
    };
  }

  const excessAllocatedRlusd = Math.max(0, totalAllocatedRlusd - rlusdOnChain);
  const unallocatedRlusd = Math.max(0, rlusdOnChain - totalAllocatedRlusd);

  return {
    rlusdOnChain,
    totalAllocatedRlusd,
    unallocatedRlusd,
    invariantOk: excessAllocatedRlusd === 0,
    excessAllocatedRlusd,
    totalFeesRlusd: safeFee,
  };
}

module.exports = {
  normalizeCurrencyCode,
  currencyCodeToHex40,
  extractRlusdBalanceFromAccountLines,
  computeCurrencyLineSummary,
};
