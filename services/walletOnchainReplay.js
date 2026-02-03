const {
  XCANNES_MEMO_TYPE,
  XCANNES_MEMO_FORMAT,
  inferXcannesMemoType,
  validateXcannesMemoPayload,
} = require('../utils/xcannesMemoSchemas');
const { recordMemoMetric } = require('../utils/memoMetrics');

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

function resolveXcannesMemoType(payload) {
  return inferXcannesMemoType(payload);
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
    if (memoFormat.toLowerCase() !== XCANNES_MEMO_FORMAT) return false;
  }

  return true;
}

function extractXcannesMemoEntries(memos, options = {}) {
  const list = Array.isArray(memos) ? memos : [];
  const entries = [];

  for (const entry of list) {
    const memo = entry?.Memo || entry?.memo || null;
    if (!isXcannesMemo(memo, options)) continue;

    const decoded = decodeHexToUtf8Detailed(memo.MemoData);
    let text = '';
    if (decoded.ok && decoded.value) {
      text = decoded.value;
    } else {
      const raw = String(memo.MemoData || '').trim();
      if (raw.startsWith('{') && raw.endsWith('}')) {
        text = raw;
        recordMemoMetric('memo_decode_plain');
      } else {
        if (decoded.reason === 'empty') {
          recordMemoMetric('memo_decode_empty');
        } else if (decoded.reason === 'decode_error') {
          recordMemoMetric('memo_decode_error');
        } else {
          recordMemoMetric('memo_decode_invalid_hex');
        }
        continue;
      }
    }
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
      const validation = validateXcannesMemoPayload(payload, {
        mode: 'parse',
        allowLegacy: options.allowLegacySchema !== false,
      });
      if (!validation.ok) {
        recordMemoMetric('memo_schema_invalid');
        continue;
      }
      if (validation.legacy) {
        recordMemoMetric('memo_legacy_accepted');
      }
      recordMemoMetric('memo_parsed_ok');
      entries.push({
        type: validation.type,
        payload: validation.payload,
        schema: validation.schema,
        version: validation.version,
        legacy: validation.legacy,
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

function findXcannesMemoByType(memos, desiredType, options = {}) {
  if (!desiredType) return null;
  const entries = extractXcannesMemoEntries(memos, options);
  return entries.find((entry) => entry.type === desiredType) || null;
}

function normalizeCurrencyCode(code) {
  return String(code || '').trim().toUpperCase();
}

const XRPL_ASSET_CODES = new Set(['XRP', 'RLUSD', 'XCS']);
const CURRENCY_LINE_FEE_RLUSD = 1;

function parseNumber(value) {
  const num = Number.parseFloat(value);
  return Number.isFinite(num) ? num : null;
}

function extractDisplayMeta(payload, targetCurrencyCode, amountRlusd) {
  const displayAmount = parseNumber(
    payload?.displayAmount ??
      payload?.display_amount ??
      payload?.display ??
      payload?.amount ??
      null
  );
  const displayCurrencyRaw =
    payload?.displayCurrencyCode ??
    payload?.displayCurrency ??
    payload?.display_currency ??
    payload?.displayCurrency ??
    null;
  const displayCurrencyCode = normalizeCurrencyCode(displayCurrencyRaw || targetCurrencyCode);
  const fxRate = parseNumber(payload?.fxRate);
  const fxSource = payload?.fxSource || null;

  let computedDisplayAmount = displayAmount;
  if (
    !Number.isFinite(computedDisplayAmount) &&
    Number.isFinite(fxRate) &&
    fxRate > 0 &&
    Number.isFinite(amountRlusd)
  ) {
    computedDisplayAmount = amountRlusd / fxRate;
  }

  return {
    displayAmount: Number.isFinite(computedDisplayAmount) ? computedDisplayAmount : null,
    displayCurrencyCode,
    fxRate: Number.isFinite(fxRate) ? fxRate : null,
    fxSource,
  };
}

function createReplayState() {
  return {
    walletLabel: null,
    walletLabelLedgerIndex: null,
    walletLabelTxHash: null,
    walletLabelUpdatedAt: null,
    lines: new Map(),
    seenTx: new Set(),
    totalConversionFeesRlusd: 0,
    partial: false,
  };
}

function ensureLine(state, currencyCode) {
  const normalized = normalizeCurrencyCode(currencyCode);
  if (!normalized) return null;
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

function applyWalletLabelMemo(state, payload, meta = {}) {
  if (!state || !payload) return false;
  const label = String(payload?.label || '').trim();
  if (!label) return false;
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
  return true;
}

function applyCurrencyLineMemo(state, payload, meta = {}, options = {}) {
  if (!state || !payload) return false;
  const action = String(payload?.action || '').trim().toLowerCase();
  const currencyCode = normalizeCurrencyCode(payload?.currencyCode);
  if (!action || !currencyCode) return false;

  const line = ensureLine(state, currencyCode);
  if (!line) return false;

  if (action === 'activate') {
    line.active = true;
  } else if (action === 'delete') {
    line.active = false;
    line.allocatedRlusd = 0;
    line.anchorSeen = true;
  } else {
    return false;
  }

  line.lastLedgerIndex = Number.isFinite(meta?.ledgerIndex)
    ? meta.ledgerIndex
    : line.lastLedgerIndex;
  line.lastTxHash = meta?.txHash || line.lastTxHash;

  const direction = String(meta?.direction || '').trim().toLowerCase();
  const shouldEmitFee = !direction || direction === 'send';
  if (shouldEmitFee && typeof options.emitMovement === 'function') {
    const kind = action === 'activate' ? 'CURRENCY_LINE_ACTIVATE' : 'CURRENCY_LINE_DELETE';
    const movement = buildMovement({
      kind,
      fromCurrencyCode: 'RLUSD',
      toCurrencyCode: 'XCANNES',
      amountRlusd: CURRENCY_LINE_FEE_RLUSD,
      fxRate: null,
      fxSource: null,
      note: null,
      meta,
    });
    if (movement) {
      movement.targetCurrencyCode = currencyCode;
      options.emitMovement(movement);
    }
  }

  return true;
}

function adjustLineAllocation(state, currencyCode, delta, meta = {}, options = {}) {
  const normalized = normalizeCurrencyCode(currencyCode);
  const line = ensureLine(state, normalized);
  if (!line) return null;
  if (options.anchorMode) {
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
  line.allocatedRlusd = safeCurrent + delta;
  line.lastLedgerIndex = Number.isFinite(meta?.ledgerIndex)
    ? meta.ledgerIndex
    : line.lastLedgerIndex;
  line.lastTxHash = meta?.txHash || line.lastTxHash;
  return line;
}

function extractLineAnchors(entry) {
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
  } else if (entry.type === 'allocation_adjust') {
    const adjustments = Array.isArray(payload?.adjustments) ? payload.adjustments : null;
    if (adjustments && adjustments.length > 0) {
      for (const adjustment of adjustments) {
        addAnchor(adjustment?.currencyCode ?? adjustment?.currency, adjustment?.allocatedRlusdAfter);
      }
    } else {
      addAnchor(payload?.currencyCode ?? payload?.currency, payload?.allocatedRlusdAfter);
    }
  } else if (entry.type === 'payreq') {
    addAnchor(payload?.targetCurrencyCode ?? payload?.targetCurrency, payload?.allocatedRlusdAfter);
  } else if (entry.type === 'currency_line') {
    addAnchor(payload?.currencyCode ?? payload?.currency, payload?.allocatedRlusdAfter);
  }

  return anchors.size > 0 ? anchors : null;
}

function applyLineAnchors(state, anchors, meta = {}) {
  if (!state || !(anchors instanceof Map)) return;
  for (const [currencyCode, amount] of anchors.entries()) {
    const line = ensureLine(state, currencyCode);
    if (!line) continue;
    line.allocatedRlusd = amount;
    line.anchorSeen = true;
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

  const amountRlusd = parseNumber(payload?.amountRlusd);
  const amountRlusdGross = parseNumber(payload?.amountRlusdGross);
  const amountBase = parseNumber(payload?.amountBase);
  const fxRate = parseNumber(payload?.fxRate);

  let debitAmount = amountRlusdGross;
  if (!Number.isFinite(debitAmount)) {
    if (Number.isFinite(amountBase) && Number.isFinite(fxRate)) {
      debitAmount = amountBase * fxRate;
    } else if (XRPL_ASSET_CODES.has(base) && XRPL_ASSET_CODES.has(quote)) {
      debitAmount = amountRlusd;
    } else {
      return false;
    }
  }

  if (!Number.isFinite(debitAmount) || !Number.isFinite(amountRlusd)) return false;

  if (base !== 'RLUSD') {
    adjustLineAllocation(state, base, -debitAmount, meta, options);
  }
  if (quote !== 'RLUSD') {
    adjustLineAllocation(state, quote, amountRlusd, meta, options);
  }

  const spreadRlusd = parseNumber(payload?.spreadRlusd);
  if (Number.isFinite(spreadRlusd) && spreadRlusd > 0) {
    state.totalConversionFeesRlusd += spreadRlusd;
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
    if (movement) options.emitMovement(movement);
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
    const line = ensureLine(state, target);
    const isActive = Boolean(line?.active);
    const displayMeta = extractDisplayMeta(payload, target, amountRlusd);
    if (isActive) {
      adjustLineAllocation(state, target, amountRlusd, meta, options);
    }
    if (isActive && typeof options.emitMovement === 'function') {
      const movement = buildMovement({
        kind: 'PAYMENT_IN',
        fromCurrencyCode: 'RLUSD',
        toCurrencyCode: target,
        amountRlusd,
        fxRate: payload?.fxRate,
        fxSource: payload?.fxSource,
        note: payload?.note || null,
        meta,
      });
      if (movement) options.emitMovement(movement);
    }
    if (!isActive && typeof options.emitPending === 'function') {
      options.emitPending({
        currencyCode: target,
        amountRlusd,
        displayAmount: displayMeta.displayAmount,
        displayCurrencyCode: displayMeta.displayCurrencyCode,
        fxRate: displayMeta.fxRate,
        fxSource: displayMeta.fxSource,
        note: payload?.note || null,
        txHash: meta?.txHash || null,
        ledgerIndex: Number.isFinite(meta?.ledgerIndex) ? meta.ledgerIndex : null,
        createdAt: meta?.createdAt || null,
      });
    }
    if (!isActive && typeof options.emitMovement === 'function') {
      const pendingMovement = buildMovement({
        kind: 'PAYMENT_IN_PENDING',
        fromCurrencyCode: 'RLUSD',
        toCurrencyCode: 'RLUSD',
        amountRlusd,
        fxRate: payload?.fxRate,
        fxSource: payload?.fxSource,
        note: payload?.note || null,
        meta,
      });
      if (pendingMovement) {
        pendingMovement.allocationStatus = 'pending';
        pendingMovement.targetCurrencyCode = target;
        pendingMovement.displayAmount = displayMeta.displayAmount;
        pendingMovement.displayCurrencyCode = displayMeta.displayCurrencyCode;
        pendingMovement.origin = payload?.origin || null;
        pendingMovement.lineActiveAtTx = false;
        options.emitMovement(pendingMovement);
      }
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
  const amountRlusd = Number.isFinite(parseNumber(payload?.amountRlusd))
    ? parseNumber(payload?.amountRlusd)
    : parseNumber(meta?.amountRlusd);
  if (!Number.isFinite(amountRlusd) || amountRlusd <= 0) return false;

  if (typeof options.emitMovement === 'function') {
    const kind = side === 'buy' ? 'MOONPAY_BUY' : 'MOONPAY_SELL';
    const fromCurrencyCode =
      side === 'buy' ? 'FIAT' : payloadCurrency || 'RLUSD';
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
    if (movement && payloadCurrency) {
      const displayAmount = parseNumber(payload?.amount);
      if (Number.isFinite(displayAmount) && displayAmount > 0) {
        movement.displayAmount = displayAmount;
        movement.displayCurrencyCode = payloadCurrency;
      }
    }
    if (movement) options.emitMovement(movement);
  }

  return true;
}

function resolveAllocationActionSign(action) {
  const normalized = String(action || '').trim().toLowerCase();
  if (normalized === 'allocate') return 1;
  if (normalized === 'deallocate') return -1;
  return 0;
}

function applyAllocationAdjustMemo(state, payload, meta = {}, options = {}) {
  if (!state || !payload) return false;

  const defaultAction = String(payload?.action || '').trim().toLowerCase();
  const adjustments = Array.isArray(payload?.adjustments) ? payload.adjustments : [];

  const applyEntry = (currencyCode, amountValue, actionOverride, index) => {
    const code = normalizeCurrencyCode(currencyCode);
    const amount = parseNumber(amountValue);
    if (!code || !Number.isFinite(amount)) return false;

    const action = actionOverride ? String(actionOverride).trim().toLowerCase() : defaultAction;
    const sign = resolveAllocationActionSign(action);
    if (!sign) return false;

    adjustLineAllocation(state, code, sign * amount, meta, options);
    if (sign > 0 && typeof options.consumePending === 'function') {
      options.consumePending({
        currencyCode: code,
        amountRlusd: amount,
        meta,
        index,
      });
    }
    if (typeof options.emitMovement === 'function') {
      const kind = sign > 0 ? 'ALLOCATE_SET' : 'DEALLOCATE_SET';
      const fromCurrencyCode = sign > 0 ? 'RLUSD' : code;
      const toCurrencyCode = sign > 0 ? code : 'RLUSD';
      const movement = buildMovement({
        kind,
        fromCurrencyCode,
        toCurrencyCode,
        amountRlusd: amount,
        fxRate: null,
        fxSource: null,
        note: payload?.reason || null,
        meta,
        index,
      });
      if (movement) {
        movement.adjustment = true;
        movement.includeInTransactions = true;
        options.emitMovement(movement);
      }
    }
    return true;
  };

  if (adjustments.length > 0) {
    let applied = false;
    for (let idx = 0; idx < adjustments.length; idx += 1) {
      const entry = adjustments[idx];
      if (
        applyEntry(
          entry?.currencyCode || entry?.currency,
          entry?.amountRlusd ?? entry?.amount,
          entry?.action,
          idx
        )
      ) {
        applied = true;
      }
    }
    return applied;
  }

  return applyEntry(payload?.currencyCode, payload?.amountRlusd, payload?.action, 0);
}

function applyMemoEntry(state, entry, meta = {}, options = {}) {
  if (!state || !entry) return false;
  if (entry.type === 'wallet_label') return applyWalletLabelMemo(state, entry.payload, meta);
  if (entry.type === 'currency_line') return applyCurrencyLineMemo(state, entry.payload, meta, options);
  if (entry.type === 'conversion') return applyConversionMemo(state, entry.payload, meta, options);
  if (entry.type === 'payreq') return applyPayreqMemo(state, entry.payload, meta, options);
  if (entry.type === 'allocation_adjust') return applyAllocationAdjustMemo(state, entry.payload, meta, options);
  if (entry.type === 'moonpay') return applyMoonpayMemo(state, entry.payload, meta, options);
  return false;
}

function computeReplayInvariants(state, { rlusdOnChain } = {}) {
  const safeState = state || {};
  const lines = safeState.lines instanceof Map
    ? Array.from(safeState.lines.values())
    : [];
  const totalAllocatedRlusd = lines.reduce((sum, line) => {
    const value = Number.parseFloat(line?.allocatedRlusd ?? 0);
    return sum + (Number.isFinite(value) ? value : 0);
  }, 0);

  const feeTotal = Number(safeState.totalConversionFeesRlusd ?? 0);
  const totalFeesRlusd = Number.isFinite(feeTotal) && feeTotal > 0 ? feeTotal : 0;

  const rlusdValue = Number.isFinite(rlusdOnChain) ? rlusdOnChain : null;
  if (rlusdValue == null) {
    return {
      rlusdOnChain: null,
      totalAllocatedRlusd,
      poolRlusd: null,
      invariantOk: null,
      excessAllocatedRlusd: null,
      totalFeesRlusd,
    };
  }

  const excessAllocatedRlusd = Math.max(0, totalAllocatedRlusd - rlusdValue);
  const poolRlusd = Math.max(0, rlusdValue - totalAllocatedRlusd);

  return {
    rlusdOnChain: rlusdValue,
    totalAllocatedRlusd,
    poolRlusd,
    invariantOk: excessAllocatedRlusd === 0,
    excessAllocatedRlusd,
    totalFeesRlusd,
  };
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
      const lineAnchors = options.anchorMode ? extractLineAnchors(entry) : null;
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

  if (options.anchorMode) {
    for (const line of state.lines.values()) {
      const allocated = Number.parseFloat(line?.allocatedRlusd ?? 0);
      const hasAllocation = Number.isFinite(allocated) && Math.abs(allocated) > 1e-9;
      if (line.anchorSeen) continue;
      if (line.active || hasAllocation) {
        state.partial = true;
        break;
      }
    }
  }

  if (options?.includeInvariants || Number.isFinite(options?.rlusdOnChain)) {
    state.invariants = computeReplayInvariants(state, {
      rlusdOnChain: options?.rlusdOnChain,
    });
  }

  return state;
}

function replayWalletTransactionsDetailed(transactions, options = {}) {
  const state = createReplayState();
  const movements = [];
  const pendingByCurrency = new Map();
  const list = sortByLedgerIndex(transactions);
  const memoOptions = options.memoOptions || {};

  const addPending = (entry) => {
    if (!entry) return;
    const code = normalizeCurrencyCode(entry.currencyCode);
    if (!code) return;
    const amount = Number.parseFloat(entry.amountRlusd ?? 0);
    if (!Number.isFinite(amount) || amount <= 0) return;
    const bucket = pendingByCurrency.get(code) || [];
    bucket.push({
      ...entry,
      currencyCode: code,
      amountRlusd: amount,
    });
    pendingByCurrency.set(code, bucket);
  };

  const consumePending = ({ currencyCode, amountRlusd } = {}) => {
    const code = normalizeCurrencyCode(currencyCode);
    if (!code) return;
    const amount = Number.parseFloat(amountRlusd ?? 0);
    if (!Number.isFinite(amount) || amount <= 0) return;
    const bucket = pendingByCurrency.get(code);
    if (!bucket || bucket.length === 0) return;

    let remaining = amount;
    const epsilon = 1e-9;
    while (bucket.length > 0 && remaining > epsilon) {
      const entry = bucket[0];
      const entryAmount = Number.parseFloat(entry?.amountRlusd ?? 0);
      if (!Number.isFinite(entryAmount) || entryAmount <= 0) {
        bucket.shift();
        continue;
      }

      if (entryAmount <= remaining + epsilon) {
        remaining -= entryAmount;
        bucket.shift();
        continue;
      }

      const nextAmount = entryAmount - remaining;
      if (Number.isFinite(entry?.displayAmount)) {
        entry.displayAmount = entry.displayAmount * (nextAmount / entryAmount);
      }
      entry.amountRlusd = nextAmount;
      remaining = 0;
    }

    if (bucket.length === 0) {
      pendingByCurrency.delete(code);
    }
  };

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
      amountRlusd: Number.isFinite(Number.parseFloat(tx?.amountRlusd))
        ? Number.parseFloat(tx.amountRlusd)
        : null,
      moonpayTag: Boolean(tx?.moonpayTag),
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

    for (const entry of entries) {
      const lineAnchors = options.anchorMode ? extractLineAnchors(entry) : null;
      applyMemoEntry(state, entry, meta, {
        emitMovement: (movement) => {
          if (movement) movements.push(movement);
        },
        emitPending: (pendingEntry) => addPending(pendingEntry),
        consumePending,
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

  if (options.anchorMode) {
    for (const line of state.lines.values()) {
      const allocated = Number.parseFloat(line?.allocatedRlusd ?? 0);
      const hasAllocation = Number.isFinite(allocated) && Math.abs(allocated) > 1e-9;
      if (line.anchorSeen) continue;
      if (line.active || hasAllocation) {
        state.partial = true;
        break;
      }
    }
  }

  if (options?.includeInvariants || Number.isFinite(options?.rlusdOnChain)) {
    state.invariants = computeReplayInvariants(state, {
      rlusdOnChain: options?.rlusdOnChain,
    });
  }

  const pending = [];
  for (const bucket of pendingByCurrency.values()) {
    for (const entry of bucket) {
      pending.push(entry);
    }
  }

  return { state, movements, pending };
}

module.exports = {
  XCANNES_MEMO_TYPE,
  XCANNES_MEMO_FORMAT,
  decodeHexToUtf8,
  decodeMemoFieldHex,
  resolveXcannesMemoType,
  extractXcannesMemoEntries,
  findXcannesMemoByType,
  createReplayState,
  applyWalletLabelMemo,
  applyCurrencyLineMemo,
  applyConversionMemo,
  applyPayreqMemo,
  applyMoonpayMemo,
  applyAllocationAdjustMemo,
  applyMemoEntry,
  computeReplayInvariants,
  replayWalletTransactions,
  replayWalletTransactionsDetailed,
};
