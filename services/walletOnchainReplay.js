const {
  XCANNES_MEMO_TYPE,
  XCANNES_MEMO_FORMAT,
  XCANNES_MEMO_FORMAT_ZLIB,
  validateXcannesMemoPayload,
} = require('../utils/xcannesMemoSchemas');
const { recordMemoMetric } = require('../utils/memoMetrics');
const { normalizeCurrencyCode, XRPL_ASSET_CODES } = require('../utils/currency');
const zlib = require('zlib');

function decodeHexToUtf8Detailed(hex) {
  const raw = String(hex || '').trim();
  if (!raw) return { ok: false, value: '', reason: 'empty' };
  if (!/^[0-9A-Fa-f]+$/.test(raw) || raw.length % 2 !== 0) {
    return { ok: false, value: '', reason: 'invalid_hex' };
  }
  try {
    return { ok: true, value: Buffer.from(raw, 'hex').toString('utf8'), reason: null };
  } catch {
    return { ok: false, value: '', reason: 'decode_error' };
  }
}

function decodeHexToUtf8(hex) {
  const result = decodeHexToUtf8Detailed(hex);
  return result.value;
}

function decodeMemoFieldHex(value) {
  const decoded = decodeHexToUtf8(value);
  return decoded ? decoded.trim() : '';
}

function isXcannesMemo(memo, { allowMissingType = true } = {}) {
  if (!memo?.MemoData) return false;
  const memoType = decodeMemoFieldHex(memo.MemoType);
  if (memoType) {
    if (memoType.toUpperCase() !== XCANNES_MEMO_TYPE) return false;
  } else if (!allowMissingType) {
    return false;
  }

  const memoFormat = decodeMemoFieldHex(memo.MemoFormat);
  if (memoFormat) {
    const fmt = memoFormat.toLowerCase();
    if (fmt !== XCANNES_MEMO_FORMAT && fmt !== XCANNES_MEMO_FORMAT_ZLIB) return false;
  }

  return true;
}

/**
 * Decode MemoData hex → JSON string.
 * Supports two formats:
 *   - application/json          → hex → UTF-8 → JSON string
 *   - application/x-xcannes-zlib → hex → inflate → UTF-8 → JSON string
 * Falls back to raw string if hex decode fails (legacy plain JSON).
 */
function decodeMemoData(memo) {
  const memoFormat = decodeMemoFieldHex(memo.MemoFormat).toLowerCase();
  const isZlib = memoFormat === XCANNES_MEMO_FORMAT_ZLIB;

  if (isZlib) {
    // Zlib-compressed binary: hex → Buffer → inflate → UTF-8
    const raw = String(memo.MemoData || '').trim();
    if (!raw) { recordMemoMetric('memo_decode_empty'); return null; }
    if (!/^[0-9A-Fa-f]+$/.test(raw) || raw.length % 2 !== 0) {
      recordMemoMetric('memo_decode_invalid_hex');
      return null;
    }
    try {
      const compressed = Buffer.from(raw, 'hex');
      const inflated = zlib.inflateSync(compressed);
      recordMemoMetric('memo_decode_zlib_ok');
      return inflated.toString('utf8');
    } catch {
      recordMemoMetric('memo_decode_zlib_error');
      return null;
    }
  }

  // Legacy: hex → UTF-8 (application/json or missing format)
  const decoded = decodeHexToUtf8Detailed(memo.MemoData);
  if (decoded.ok && decoded.value) {
    return decoded.value;
  }

  // Fallback: raw MemoData might be plain JSON (not hex-encoded)
  const raw = String(memo.MemoData || '').trim();
  if (raw.startsWith('{') && raw.endsWith('}')) {
    recordMemoMetric('memo_decode_plain');
    return raw;
  }

  if (decoded.reason === 'empty') {
    recordMemoMetric('memo_decode_empty');
  } else if (decoded.reason === 'decode_error') {
    recordMemoMetric('memo_decode_error');
  } else {
    recordMemoMetric('memo_decode_invalid_hex');
  }
  return null;
}

function extractXcannesMemoEntries(memos, options = {}) {
  const list = Array.isArray(memos) ? memos : [];
  const entries = [];

  for (const entry of list) {
    const memo = entry?.Memo || entry?.memo || null;
    if (!isXcannesMemo(memo, options)) continue;

    const text = decodeMemoData(memo);
    if (!text) continue;

    const trimmed = text.trim();
    if (!trimmed.startsWith('{') || !trimmed.endsWith('}')) {
      recordMemoMetric('memo_json_invalid');
      continue;
    }

    try {
      const payload = JSON.parse(trimmed);
      if (!payload) {
        recordMemoMetric('memo_json_invalid');
        continue;
      }
      const validation = validateXcannesMemoPayload(payload, { mode: 'parse' });
      if (!validation.ok) {
        recordMemoMetric('memo_schema_invalid');
        continue;
      }
      recordMemoMetric('memo_parsed_ok');
      entries.push({
        type: validation.type,
        payload: validation.payload,
        memoType: decodeMemoFieldHex(memo.MemoType),
        memoFormat: decodeMemoFieldHex(memo.MemoFormat),
      });
    } catch {
      recordMemoMetric('memo_json_invalid');
      continue;
    }
  }

  return entries;
}

const RLUSD_ROUND_FACTOR = 1e6;

function roundRlusd(value) {
  const num = Number.parseFloat(value);
  if (!Number.isFinite(num)) return num;
  return Math.round(num * RLUSD_ROUND_FACTOR) / RLUSD_ROUND_FACTOR;
}

function parseNumber(value) {
  const num = Number.parseFloat(value);
  return Number.isFinite(num) ? num : null;
}

function createReplayState() {
  return {
    walletLabel: null,
    walletLabelLedgerIndex: null,
    walletLabelTxHash: null,
    walletLabelUpdatedAt: null,
    defaultCurrency: null,
    savedAddresses: new Map(),
    lines: new Map(),
    seenTx: new Set(),
    totalConversionFeesRlusd: 0,
    partial: false,
  };
}

// Currency lines are off-chain "allocations" displayed to the user.
// They explicitly exclude on-chain/system assets and the synthetic USD pool.
const NON_LINE_CURRENCIES = new Set(['XRP', 'RLUSD', 'USD']);

function ensureLine(state, currencyCode) {
  const normalized = normalizeCurrencyCode(currencyCode);
  if (!normalized) return null;
  if (NON_LINE_CURRENCIES.has(normalized)) return null;
  if (!state.lines.has(normalized)) {
    state.lines.set(normalized, {
      active: false,
      allocatedRlusd: 0,
      lastLedgerIndex: null,
      lastTxHash: null,
      anchorSeen: false,
    });
  }
  return state.lines.get(normalized);
}

function applyWalletLabelMemo(state, payload, meta = {}, options = {}) {
  if (!state || !payload) return false;
  const label = String(payload?.label || '').trim();
  if (!label) return false;
  const incomingLedgerIndex = Number.isFinite(meta?.ledgerIndex) ? meta.ledgerIndex : null;
  const currentLedgerIndex = Number.isFinite(state.walletLabelLedgerIndex)
    ? state.walletLabelLedgerIndex
    : null;
  const hadLabel = Boolean(state.walletLabel);
  if (
    hadLabel &&
    (incomingLedgerIndex == null ||
      (currentLedgerIndex != null && incomingLedgerIndex < currentLedgerIndex))
  ) {
    return false;
  }
  state.walletLabel = label;
  if (Number.isFinite(meta?.ledgerIndex)) {
    state.walletLabelLedgerIndex = meta.ledgerIndex;
  }
  if (meta?.txHash) {
    state.walletLabelTxHash = meta.txHash;
  }
  if (meta?.createdAt) {
    state.walletLabelUpdatedAt = meta.createdAt;
  }
  // Optional default currency (may come from TrustSet setup memo)
  const defaultCurrency = normalizeCurrencyCode(payload?.defaultCurrency);
  if (defaultCurrency) {
    state.defaultCurrency = defaultCurrency;
  }
  return true;
}

function applyAddressBookMemo(state, payload, meta = {}, options = {}) {
  if (!state || !payload) return false;
  const address = String(payload?.address || '').trim();
  if (!address) return false;
  const label = String(payload?.label || '').trim();

  const incomingLedgerIndex = Number.isFinite(meta?.ledgerIndex) ? meta.ledgerIndex : null;
  const entry = state.savedAddresses?.get(address) || null;
  const currentLedgerIndex = Number.isFinite(entry?.ledgerIndex) ? entry.ledgerIndex : null;
  if (
    entry &&
    incomingLedgerIndex != null &&
    currentLedgerIndex != null &&
    incomingLedgerIndex < currentLedgerIndex
  ) {
    return false;
  }

  state.savedAddresses.set(address, {
    address,
    label: label || entry?.label || null,
    ledgerIndex: incomingLedgerIndex,
    txHash: meta?.txHash || entry?.txHash || null,
    savedAt: meta?.createdAt || entry?.savedAt || null,
  });
  return true;
}

function adjustLineAllocation(state, currencyCode, delta, meta = {}, options = {}) {
  const normalized = normalizeCurrencyCode(currencyCode);
  const line = ensureLine(state, normalized);
  if (!line) return null;
  const enforceAnchors = Boolean(options.anchorMode && options.anchorStrict);
  if (enforceAnchors) {
    const anchorMap = options.lineAnchors;
    const hasInlineAnchor = anchorMap instanceof Map && anchorMap.has(normalized);
    if (hasInlineAnchor) {
      return line;
    }
    if (!line.anchorSeen) {
      if (typeof options.onMissingAnchor === 'function') {
        options.onMissingAnchor(normalized, meta);
      }
      return line;
    }
  }
  const current = Number.parseFloat(line.allocatedRlusd ?? 0);
  const safeCurrent = Number.isFinite(current) ? current : 0;
  const next = roundRlusd(safeCurrent + delta);
  line.allocatedRlusd = Number.isFinite(next) ? Math.max(0, next) : safeCurrent;
  // Auto-activate line when RLUSD is allocated (free activation via conversion)
  if (line.allocatedRlusd > 0 && !line.active) {
    line.active = true;
  }
  line.lastLedgerIndex = Number.isFinite(meta?.ledgerIndex)
    ? meta.ledgerIndex
    : line.lastLedgerIndex;
  line.lastTxHash = meta?.txHash || line.lastTxHash;
  return line;
}

function extractLineAnchors(entry, meta = {}) {
  if (!entry) return null;
  const payload = entry.payload || {};
  const anchors = new Map();
  const addAnchor = (currencyCode, value) => {
    const code = normalizeCurrencyCode(currencyCode);
    if (!code) return;
    const amount = Number.parseFloat(value);
    if (!Number.isFinite(amount) || amount < 0) return;
    anchors.set(code, amount);
  };

  if (entry.type === 'conversion') {
    const lineStates = Array.isArray(payload?.lineStates) ? payload.lineStates : [];
    for (const state of lineStates) {
      addAnchor(state?.currencyCode ?? state?.currency, state?.allocatedRlusdAfter);
    }
  } else if (entry.type === 'payreq') {
    // payreq.allocatedRlusdAfter is only trustworthy for outgoing payments
    // (the sender knows its own post-send allocation). For incoming payments,
    // the counterparty cannot know the receiver's allocation, so ignore it.
    const direction = String(meta?.direction || '').trim().toLowerCase();
    if (direction === 'send') {
      addAnchor(payload?.targetCurrencyCode ?? payload?.targetCurrency, payload?.allocatedRlusdAfter);
    }
  }

  return anchors.size > 0 ? anchors : null;
}

function applyLineAnchors(state, anchors, meta = {}) {
  if (!state || !(anchors instanceof Map)) return;
  for (const [currencyCode, amount] of anchors.entries()) {
    const line = ensureLine(state, currencyCode);
    if (!line) continue;
    line.allocatedRlusd = roundRlusd(amount);
    line.anchorSeen = true;
    // Auto-activate line when anchor sets a positive allocation
    // (mirrors the auto-activation logic in adjustLineAllocation)
    if (line.allocatedRlusd > 0 && !line.active) {
      line.active = true;
    }
    line.lastLedgerIndex = Number.isFinite(meta?.ledgerIndex)
      ? meta.ledgerIndex
      : line.lastLedgerIndex;
    line.lastTxHash = meta?.txHash || line.lastTxHash;
  }
}

function buildMovementId(meta, kind, index = 0) {
  const parts = [];
  if (meta?.txHash) parts.push(meta.txHash);
  if (Number.isFinite(meta?.ledgerIndex)) parts.push(meta.ledgerIndex);
  if (kind) parts.push(kind);
  if (Number.isFinite(index) && index > 0) parts.push(index);
  if (parts.length === 0) return null;
  return `ONCHAIN:${parts.join(':')}`;
}

function buildMovement({
  kind,
  fromCurrencyCode,
  toCurrencyCode,
  amountRlusd,
  fxRate,
  fxSource,
  note,
  counterparty,
  meta,
  index,
}) {
  const from = normalizeCurrencyCode(fromCurrencyCode);
  const to = normalizeCurrencyCode(toCurrencyCode);
  const amount = Number.parseFloat(amountRlusd ?? 0);
  if (!kind || !from || !to || !Number.isFinite(amount) || amount <= 0) return null;

  const currencyCodes = Array.from(new Set([from, to]));
  return {
    movementId: buildMovementId(meta, kind, index),
    kind,
    fromCurrencyCode: from,
    toCurrencyCode: to,
    currencyCodes,
    amountRlusd: amount,
    fxRate: Number.isFinite(Number.parseFloat(fxRate)) ? Number.parseFloat(fxRate) : null,
    fxSource: fxSource || null,
    note: note || null,
    counterparty: counterparty ? String(counterparty).trim() : null,
    txHash: meta?.txHash || null,
    ledgerIndex: Number.isFinite(meta?.ledgerIndex) ? meta.ledgerIndex : null,
    createdAt: meta?.createdAt || null,
  };
}

function applyConversionMemo(state, payload, meta = {}, options = {}) {
  if (!state || !payload) return false;
  const base = normalizeCurrencyCode(payload?.base);
  const quote = normalizeCurrencyCode(payload?.quote);
  if (!base || !quote) return false;

  const amountRlusd = roundRlusd(parseNumber(payload?.amountRlusd));
  const amountRlusdGross = parseNumber(payload?.amountRlusdGross);
  const amountBase = parseNumber(payload?.amountBase);
  const fxRate = parseNumber(payload?.fxRate);

  let debitAmount = amountRlusdGross;
  if (!Number.isFinite(debitAmount)) {
    if (Number.isFinite(amountBase) && Number.isFinite(fxRate)) {
      debitAmount = roundRlusd(amountBase * fxRate);
    } else if (XRPL_ASSET_CODES.has(base) && XRPL_ASSET_CODES.has(quote)) {
      debitAmount = amountRlusd;
    } else {
      return false;
    }
  }

  debitAmount = roundRlusd(debitAmount);
  if (!Number.isFinite(debitAmount) || !Number.isFinite(amountRlusd)) return false;

  // Conversions should be anchor-strict in anchorMode: without lineStates anchors,
  // applying deltas can drift if history is incomplete.
  const strictOptions = { ...options, anchorStrict: true };
  adjustLineAllocation(state, base, -debitAmount, meta, strictOptions);
  adjustLineAllocation(state, quote, amountRlusd, meta, strictOptions);

  const spreadRlusd = parseNumber(payload?.spreadRlusd);
  if (Number.isFinite(spreadRlusd) && spreadRlusd > 0) {
    state.totalConversionFeesRlusd = roundRlusd(
      Number(state.totalConversionFeesRlusd ?? 0) + spreadRlusd
    );
  }

  if (typeof options.emitMovement === 'function') {
    const movement = buildMovement({
      kind: 'CONVERSION',
      fromCurrencyCode: base,
      toCurrencyCode: quote,
      amountRlusd,
      fxRate: payload?.fxRate,
      fxSource: payload?.fxSource,
      note: null,
      meta,
    });
    if (movement) {
      // Attach conversion fee details so the statement can display them.
      if (Number.isFinite(spreadRlusd) && spreadRlusd > 0) {
        movement.spreadRlusd = spreadRlusd;
      }
      if (Number.isFinite(debitAmount) && debitAmount > 0) {
        movement.amountRlusdGross = debitAmount;
      }
      options.emitMovement(movement);
    }
  }

  return true;
}

function applyPayreqMemo(state, payload, meta = {}, options = {}) {
  if (!state || !payload) return false;
  const target = normalizeCurrencyCode(
    payload?.targetCurrencyCode || payload?.targetCurrency || payload?.displayCurrencyCode
  );
  const amountRlusd = parseNumber(payload?.amountRlusd);
  if (!target || !Number.isFinite(amountRlusd)) return false;

  const direction = String(meta?.direction || payload?.direction || '')
    .trim()
    .toLowerCase();
  if (!direction) return false;

  if (direction === 'receive') {
    // Auto-activate: lines are created and activated on first receive.
    // adjustLineAllocation handles auto-activation when allocatedRlusd > 0.
    adjustLineAllocation(state, target, amountRlusd, meta, options);
    if (typeof options.emitMovement === 'function') {
      const movement = buildMovement({
        kind: 'PAYMENT_IN',
        fromCurrencyCode: 'RLUSD',
        toCurrencyCode: target,
        amountRlusd,
        fxRate: payload?.fxRate,
        fxSource: payload?.fxSource,
        note: payload?.note || null,
        counterparty: meta?.counterparty || null,
        meta,
      });
      if (movement) options.emitMovement(movement);
    }
    return true;
  }

  if (direction === 'send') {
    adjustLineAllocation(state, target, -amountRlusd, meta, options);
    if (typeof options.emitMovement === 'function') {
      const movement = buildMovement({
        kind: 'PAYMENT_OUT',
        fromCurrencyCode: target,
        toCurrencyCode: 'RLUSD',
        amountRlusd,
        fxRate: payload?.fxRate,
        fxSource: payload?.fxSource,
        note: payload?.note || null,
        counterparty: meta?.counterparty || null,
        meta,
      });
      if (movement) options.emitMovement(movement);
    }
    return true;
  }

  return false;
}

function applyMoonpayMemo(state, payload, meta = {}, options = {}) {
  if (!payload) return false;
  const side = String(payload?.side || '').trim().toLowerCase();
  if (side !== 'buy' && side !== 'sell') return false;

  const payloadCurrency = normalizeCurrencyCode(payload?.currencyCode || payload?.currency);
  const sourceCurrency = normalizeCurrencyCode(payload?.sourceCurrencyCode);
  const sourceAmount = parseNumber(payload?.sourceAmount);
  const amountRlusd = Number.isFinite(parseNumber(payload?.amountRlusd))
    ? parseNumber(payload?.amountRlusd)
    : parseNumber(meta?.amountRlusd);
  if (!Number.isFinite(amountRlusd) || amountRlusd <= 0) return false;

  const sellDebitCurrency = sourceCurrency || payloadCurrency || null;
  if (side === 'sell' && state && sellDebitCurrency) {
    adjustLineAllocation(state, sellDebitCurrency, -amountRlusd, meta, options);
  }

  if (typeof options.emitMovement === 'function') {
    const kind = side === 'buy' ? 'MOONPAY_BUY' : 'MOONPAY_SELL';
    const fromCurrencyCode =
      side === 'buy' ? 'FIAT' : sellDebitCurrency || 'RLUSD';
    const toCurrencyCode =
      side === 'buy' ? payloadCurrency || 'RLUSD' : 'FIAT';
    const movement = buildMovement({
      kind,
      fromCurrencyCode,
      toCurrencyCode,
      amountRlusd,
      fxRate: null,
      fxSource: null,
      note: payload?.provider || null,
      meta,
    });
    if (movement) {
      const displayCurrency = side === 'sell'
        ? sourceCurrency || payloadCurrency
        : payloadCurrency;
      const displayAmount = side === 'sell'
        ? (
          Number.isFinite(sourceAmount) && sourceAmount > 0
            ? sourceAmount
            : parseNumber(payload?.amount)
        )
        : parseNumber(payload?.amount);
      if (Number.isFinite(displayAmount) && displayAmount > 0) {
        movement.displayAmount = displayAmount;
        movement.displayCurrencyCode = displayCurrency || null;
      }
    }
    if (movement) options.emitMovement(movement);
  }

  return true;
}

function applySimpleSwapMemo(state, payload, meta = {}, options = {}) {
  if (!payload) return false;
  const sideRaw = String(payload?.side || '').trim().toLowerCase();
  if (sideRaw !== 'in' && sideRaw !== 'out') return false;

  const amountRlusd = Number.isFinite(parseNumber(payload?.amountRlusd))
    ? parseNumber(payload?.amountRlusd)
    : parseNumber(meta?.amountRlusd);
  if (!Number.isFinite(amountRlusd) || amountRlusd <= 0) return false;

  const target = normalizeCurrencyCode(payload?.targetCurrencyCode) || 'USD';
  const sourceCurrency = normalizeCurrencyCode(payload?.sourceCurrencyCode);
  const sourceAmount = parseNumber(payload?.sourceAmount);
  const note = payload?.provider || payload?.exchangeId || 'simpleswap';
  const debitCurrency = sourceCurrency || 'RLUSD';

  if (sideRaw === 'out' && state && debitCurrency) {
    adjustLineAllocation(state, debitCurrency, -amountRlusd, meta, options);
  }

  if (typeof options.emitMovement === 'function') {
    const movement = buildMovement({
      kind: sideRaw === 'in' ? 'SIMPLESWAP_SWAP_IN' : 'SIMPLESWAP_SWAP_OUT',
      fromCurrencyCode: sideRaw === 'in' ? 'EXTERNAL' : debitCurrency,
      toCurrencyCode: sideRaw === 'in' ? 'RLUSD' : target,
      amountRlusd,
      fxRate: null,
      fxSource: null,
      note,
      meta,
    });
    if (movement) {
      if (sideRaw === 'out' && Number.isFinite(sourceAmount) && sourceAmount > 0) {
        movement.displayAmount = sourceAmount;
        movement.displayCurrencyCode = sourceCurrency || null;
      }
      options.emitMovement(movement);
    }
  }

  return true;
}

function applyReconcileMemo(state, payload, meta = {}, options = {}) {
  if (!state || !payload) return false;

  const deficit = parseNumber(payload?.deficit);
  if (!Number.isFinite(deficit) || deficit <= 0) return false;

  const operations = Array.isArray(payload?.operations) ? payload.operations : [];
  if (operations.length === 0) return false;

  // Apply each deduction from the reconcile memo
  for (const op of operations) {
    const code = normalizeCurrencyCode(op?.currencyCode);
    const amount = parseNumber(op?.deductedRlusd);
    if (!code || !Number.isFinite(amount) || amount <= 0) continue;
    adjustLineAllocation(state, code, -amount, meta, options);
  }

  // Apply line-state anchors if provided (definitive post-reconcile state)
  const lineStates = Array.isArray(payload?.lineStates) ? payload.lineStates : [];
  if (lineStates.length > 0) {
    for (const ls of lineStates) {
      const code = normalizeCurrencyCode(ls?.currencyCode);
      const amount = parseNumber(ls?.allocatedRlusdAfter);
      if (!code || !Number.isFinite(amount) || amount < 0) continue;
      const line = ensureLine(state, code);
      if (!line) continue;
      line.allocatedRlusd = roundRlusd(amount);
      line.anchorSeen = true;
      if (line.allocatedRlusd > 0 && !line.active) line.active = true;
      line.lastLedgerIndex = Number.isFinite(meta?.ledgerIndex) ? meta.ledgerIndex : line.lastLedgerIndex;
      line.lastTxHash = meta?.txHash || line.lastTxHash;
    }
  }

  // Emit one movement per debited currency so it appears in each
  // currency-line statement (movementDeltaForCurrency matches fromCurrencyCode).
  if (typeof options.emitMovement === 'function') {
    for (const op of operations) {
      const code = normalizeCurrencyCode(op?.currencyCode);
      const amount = parseNumber(op?.deductedRlusd);
      if (!code || !Number.isFinite(amount) || amount <= 0) continue;
      const movement = buildMovement({
        kind: 'RECONCILE',
        fromCurrencyCode: code,
        toCurrencyCode: 'EXTERNAL',
        amountRlusd: amount,
        fxRate: null,
        fxSource: null,
        note: `External spend reconciliation (${code})`,
        meta,
      });
      if (movement) {
        movement.reconcileOperations = operations;
        options.emitMovement(movement);
      }
    }
  }

  return true;
}

function applyMemoEntry(state, entry, meta = {}, options = {}) {
  if (!state || !entry) return false;
  if (entry.type === 'wallet_label') return applyWalletLabelMemo(state, entry.payload, meta, options);
  if (entry.type === 'address_book') return applyAddressBookMemo(state, entry.payload, meta, options);
  if (entry.type === 'conversion') return applyConversionMemo(state, entry.payload, meta, options);
  if (entry.type === 'payreq') return applyPayreqMemo(state, entry.payload, meta, options);
  if (entry.type === 'moonpay') return applyMoonpayMemo(state, entry.payload, meta, options);
  if (entry.type === 'simpleswap') return applySimpleSwapMemo(state, entry.payload, meta, options);
  if (entry.type === 'reconcile') return applyReconcileMemo(state, entry.payload, meta, options);
  return false;
}

function sortByLedgerIndex(transactions) {
  const list = Array.isArray(transactions) ? transactions.slice() : [];
  list.sort((a, b) => {
    const left = Number.isFinite(a?.ledgerIndex) ? a.ledgerIndex : Number.MAX_SAFE_INTEGER;
    const right = Number.isFinite(b?.ledgerIndex) ? b.ledgerIndex : Number.MAX_SAFE_INTEGER;
    if (left !== right) return left - right;
    const leftHash = String(a?.txHash || '');
    const rightHash = String(b?.txHash || '');
    if (!leftHash && rightHash) return -1;
    if (!rightHash && leftHash) return 1;
    return leftHash.localeCompare(rightHash);
  });
  return list;
}

function replayWalletTransactions(transactions, options = {}) {
  const state = createReplayState();
  const list = sortByLedgerIndex(transactions);
  const memoOptions = options.memoOptions || {};

  for (const tx of list) {
    const txHash = String(tx?.txHash || '').trim();
    if (txHash) {
      if (state.seenTx.has(txHash)) continue;
      state.seenTx.add(txHash);
    }

    const entries = extractXcannesMemoEntries(tx?.memos, memoOptions);
    if (!entries.length) continue;

    const meta = {
      ledgerIndex: Number.isFinite(tx?.ledgerIndex) ? tx.ledgerIndex : null,
      txHash: txHash || null,
      direction: tx?.direction ? String(tx.direction).trim().toLowerCase() : null,
      createdAt: tx?.createdAt || null,
    };

    for (const entry of entries) {
      const lineAnchors = options.anchorMode ? extractLineAnchors(entry, meta) : null;
      applyMemoEntry(state, entry, meta, {
        ...options,
        lineAnchors,
        onMissingAnchor: (currencyCode, info) => {
          state.partial = true;
          if (typeof options.onMissingAnchor === 'function') {
            options.onMissingAnchor(currencyCode, info);
          }
        },
      });
      if (options.anchorMode && lineAnchors) {
        applyLineAnchors(state, lineAnchors, meta);
      }
    }
  }

  return state;
}

function replayWalletTransactionsDetailed(transactions, options = {}) {
  const state = createReplayState();
  const movements = [];
  const list = sortByLedgerIndex(transactions);
  const memoOptions = options.memoOptions || {};

  for (const tx of list) {
    const txHash = String(tx?.txHash || '').trim();
    if (txHash) {
      if (state.seenTx.has(txHash)) continue;
      state.seenTx.add(txHash);
    }

    const entries = extractXcannesMemoEntries(tx?.memos, memoOptions);
    const meta = {
      ledgerIndex: Number.isFinite(tx?.ledgerIndex) ? tx.ledgerIndex : null,
      txHash: txHash || null,
      direction: tx?.direction ? String(tx.direction).trim().toLowerCase() : null,
      createdAt: tx?.createdAt || null,
      counterparty: tx?.counterparty ? String(tx.counterparty).trim() : null,
      amountRlusd: Number.isFinite(Number.parseFloat(tx?.amountRlusd))
        ? Number.parseFloat(tx.amountRlusd)
        : null,
      moonpayTag: Boolean(tx?.moonpayTag),
      simpleSwapTag: Boolean(tx?.simpleSwapTag),
    };

    const hasMoonpayMemo = entries.some((entry) => entry.type === 'moonpay');
    if (
      meta.moonpayTag &&
      meta.direction === 'receive' &&
      !hasMoonpayMemo &&
      typeof options.emitMovement === 'function'
    ) {
      const amountRlusd = parseNumber(meta?.amountRlusd);
      if (Number.isFinite(amountRlusd) && amountRlusd > 0) {
        const movement = buildMovement({
          kind: 'MOONPAY_BUY',
          fromCurrencyCode: 'FIAT',
          toCurrencyCode: 'RLUSD',
          amountRlusd,
          fxRate: null,
          fxSource: null,
          note: 'moonpay',
          meta,
        });
        if (movement) options.emitMovement(movement);
      }
    }

    const hasSimpleSwapMemo = entries.some((entry) => entry.type === 'simpleswap');
    if (
      meta.simpleSwapTag &&
      meta.direction === 'receive' &&
      !hasSimpleSwapMemo &&
      typeof options.emitMovement === 'function'
    ) {
      const amountRlusd = parseNumber(meta?.amountRlusd);
      if (Number.isFinite(amountRlusd) && amountRlusd > 0) {
        const movement = buildMovement({
          kind: 'SIMPLESWAP_SWAP_IN',
          fromCurrencyCode: 'EXTERNAL',
          toCurrencyCode: 'RLUSD',
          amountRlusd,
          fxRate: null,
          fxSource: null,
          note: 'simpleswap',
          meta,
        });
        if (movement) options.emitMovement(movement);
      }
    }

    if (!entries.length) continue;

    for (const entry of entries) {
      const lineAnchors = options.anchorMode ? extractLineAnchors(entry, meta) : null;
      applyMemoEntry(state, entry, meta, {
        emitMovement: (movement) => {
          if (movement) movements.push(movement);
        },
        ...options,
        lineAnchors,
        onMissingAnchor: (currencyCode, info) => {
          state.partial = true;
          if (typeof options.onMissingAnchor === 'function') {
            options.onMissingAnchor(currencyCode, info);
          }
        },
      });
      if (options.anchorMode && lineAnchors) {
        applyLineAnchors(state, lineAnchors, meta);
      }
    }
  }

  return { state, movements };
}

module.exports = {
  extractXcannesMemoEntries,
  replayWalletTransactions,
  replayWalletTransactionsDetailed,
};
