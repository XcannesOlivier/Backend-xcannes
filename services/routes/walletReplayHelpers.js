/**
 * walletReplayHelpers.js — XRPL transaction parsing, memo collection,
 * and on-chain replay payload builders.
 */

const { xrplRequest } = require('../xrplClient');
const {
  xrplDateToJsDate,
  parsePaymentForAddress,
  shouldTrackPayment,
} = require('../xrplPayments');
const { normalizeCurrencyCode, decodeXrplCurrencyHex } = require('../../utils/currency');
const {
  extractRlusdBalanceFromAccountLines,
  computeCurrencyLineSummary,
  computeReconciliation,
} = require('../walletCurrencyLines');
const { buildCurrencyStatement } = require('../walletStatement');
const {
  extractXcannesMemoEntries,
  replayWalletTransactions,
  replayWalletTransactionsDetailed,
} = require('../walletOnchainReplay');
const {
  MOONPAY_TAG_RLUSD,
  MOONPAY_STATEMENT_TAG_FALLBACK,
  SIMPLESWAP_TAG_RLUSD,
  SIMPLESWAP_STATEMENT_TAG_FALLBACK,
  RLUSD_ISSUER,
  WALLET_HISTORY_MONTHS,
  WALLET_REPLAY_FULL_MAX_PAGES,
  WALLET_REPLAY_FULL_MAX_LIMIT,
} = require('./walletConstants');
const cacheClient = require('../../utils/cacheClient');

const WALLET_LINES_CACHE_TTL = 300; // seconds — 5 min, évite un full replay XRPL sur navigation

// ─── XRPL transaction parsing helpers ────────────────────────────────────────

function parseXrplMarkerParam(value) {
  if (!value) return null;
  try {
    return JSON.parse(value);
  } catch {
    return String(value);
  }
}

function ensureMovementId(movement) {
  if (!movement || typeof movement !== 'object') return movement;
  if (movement.movementId) return movement;
  if (movement.id) return { ...movement, movementId: String(movement.id) };
  const txHash = String(movement.txHash || '').trim();
  if (txHash) return { ...movement, movementId: `XRPL:${txHash}` };
  const kind = String(movement.kind || '').trim() || 'UNKNOWN';
  const ledgerIndex = Number.isFinite(Number(movement.ledgerIndex))
    ? Number(movement.ledgerIndex)
    : '';
  const createdAt = String(movement.createdAt || '').trim();
  const from = normalizeCurrencyCode(movement.fromCurrencyCode) || '';
  const to = normalizeCurrencyCode(movement.toCurrencyCode) || '';
  const amount = Number.isFinite(Number(movement.amountRlusd)) ? Number(movement.amountRlusd) : '';
  const counterparty = String(movement.counterparty || '').trim();
  return {
    ...movement,
    movementId: `XRPL:SYNTH:${kind}:${ledgerIndex}:${createdAt}:${from}:${to}:${amount}:${counterparty}`,
  };
}

function computeDateMonthsAgo(months) {
  const date = new Date();
  const safeMonths = Number.isFinite(Number(months)) ? Number(months) : 0;
  if (safeMonths > 0) {
    date.setMonth(date.getMonth() - safeMonths);
  }
  return date;
}

function formatReplayDate(value) {
  if (!(value instanceof Date)) return null;
  const ts = value.getTime();
  return Number.isFinite(ts) ? value.toISOString() : null;
}

function buildMonthKeyUtc(date) {
  if (!(date instanceof Date)) return null;
  const year = date.getUTCFullYear();
  const month = date.getUTCMonth() + 1;
  if (!Number.isFinite(year) || !Number.isFinite(month)) return null;
  return `${year}-${String(month).padStart(2, '0')}`;
}

function buildStatementMonths({ sinceDate, untilDate }) {
  if (!(sinceDate instanceof Date) || !(untilDate instanceof Date)) return [];
  const start = new Date(Date.UTC(sinceDate.getUTCFullYear(), sinceDate.getUTCMonth(), 1));
  const end = new Date(Date.UTC(untilDate.getUTCFullYear(), untilDate.getUTCMonth(), 1));
  if (!Number.isFinite(start.getTime()) || !Number.isFinite(end.getTime())) return [];

  const months = [];
  const maxMonths = 240;
  let cursor = end;
  while (cursor >= start && months.length < maxMonths) {
    const key = buildMonthKeyUtc(cursor);
    if (key) months.push(key);
    cursor = new Date(Date.UTC(cursor.getUTCFullYear(), cursor.getUTCMonth() - 1, 1));
  }
  return months;
}

function parseBooleanParam(value, defaultValue = true) {
  if (value == null || value === '') return defaultValue;
  const normalized = String(value).trim().toLowerCase();
  if (['true', '1', 'yes', 'y', 'on'].includes(normalized)) return true;
  if (['false', '0', 'no', 'n', 'off'].includes(normalized)) return false;
  return defaultValue;
}

function buildReplayMeta({
  collectedCount,
  pagesUsed,
  nextMarker,
  safeLimit,
  safeMaxPages,
  anchorPartial,
  fallbackSkipped,
  fullReplayUsed,
  sinceUsed,
} = {}) {
  const markerExists = Boolean(nextMarker);
  const limitReached =
    Number.isFinite(safeLimit) && Number.isFinite(collectedCount)
      ? collectedCount >= safeLimit && markerExists
      : false;
  const maxPagesReached =
    Number.isFinite(safeMaxPages) && Number.isFinite(pagesUsed)
      ? pagesUsed >= safeMaxPages && markerExists
      : false;

  const partialReasons = [];
  if (anchorPartial) partialReasons.push('missing_anchor');
  if (limitReached) partialReasons.push('limit_reached');
  if (maxPagesReached) partialReasons.push('maxPages_reached');
  if (fallbackSkipped) partialReasons.push('full_replay_skipped');

  return {
    statePartial: partialReasons.length > 0,
    partialReasons,
    fullReplayUsed: Boolean(fullReplayUsed),
    pagesUsed: Number.isFinite(pagesUsed) ? pagesUsed : 0,
    maxPages: Number.isFinite(safeMaxPages) ? safeMaxPages : null,
    limit: Number.isFinite(safeLimit) ? safeLimit : null,
    sinceUsed: formatReplayDate(sinceUsed),
  };
}

// ─── Generic XRPL account_tx pagination ──────────────────────────────────────

/**
 * Generic paginator for XRPL `account_tx` results.
 * Centralises limit/maxPages clamping, marker handling, and the
 * while-loop skeleton shared by every collector function.
 *
 * @param {string} address  XRPL account address.
 * @param {object} opts
 * @param {function} opts.onEntries  (entries, { remaining }) =>
 *   { items: any[], stopEarly: boolean }
 * @returns {{ collected, pagesUsed, nextMarker, safeLimit, safeMaxPages }}
 */
async function paginateAccountTx(address, {
  limit,
  maxPages,
  marker,
  fallbackLimit = 200,
  fallbackMaxPages = 5,
  maxLimit = 1000,
  maxPageLimit = 10,
  onEntries,
} = {}) {
  const parsedLimit = Number.parseInt(limit, 10);
  const safeLimit = Number.isFinite(parsedLimit)
    ? Math.min(Math.max(parsedLimit, 1), maxLimit)
    : Math.min(Math.max(fallbackLimit, 1), maxLimit);

  const parsedPages = Number.parseInt(maxPages, 10);
  const safeMaxPages = Number.isFinite(parsedPages)
    ? Math.min(Math.max(parsedPages, 1), maxPageLimit)
    : Math.min(Math.max(fallbackMaxPages, 1), maxPageLimit);

  const collected = [];
  let nextMarker = parseXrplMarkerParam(marker);
  let pagesUsed = 0;
  let stopEarly = false;

  while (collected.length < safeLimit && pagesUsed < safeMaxPages) {
    const pageLimit = Math.min(400, safeLimit - collected.length);
    const response = await xrplRequest({
      command: 'account_tx',
      account: address,
      ledger_index_min: -1,
      ledger_index_max: -1,
      limit: pageLimit,
      marker: nextMarker || undefined,
      binary: false,
      forward: false,
    });

    const entries = Array.isArray(response?.result?.transactions)
      ? response.result.transactions
      : [];

    if (entries.length === 0) {
      nextMarker = null;
      break;
    }

    const result = onEntries(entries, { remaining: safeLimit - collected.length });

    if (Array.isArray(result.items)) {
      for (const item of result.items) {
        collected.push(item);
        if (collected.length >= safeLimit) break;
      }
    }

    if (result.stopEarly) stopEarly = true;

    pagesUsed += 1;
    nextMarker = response?.result?.marker || null;
    if (stopEarly || collected.length >= safeLimit || !nextMarker) break;
  }

  if (stopEarly) nextMarker = null;

  return { collected, pagesUsed, nextMarker, safeLimit, safeMaxPages };
}

// ─── Memo-transaction collection ─────────────────────────────────────────────

async function collectRlusdMemoTransactions({
  address,
  limit,
  marker,
  maxPages,
  sinceDate,
  fallbackLimit = 200,
  fallbackMaxPages = 5,
  maxLimit = 1000,
  maxPageLimit = 10,
  includeRaw = false,
} = {}) {
  return paginateAccountTx(address, {
    limit, maxPages, marker,
    fallbackLimit, fallbackMaxPages, maxLimit, maxPageLimit,
    onEntries(entries, { remaining }) {
      const items = [];
      let stopEarly = false;

      for (const entry of entries) {
        const tx = entry?.tx || entry?.tx_json || {};
        const meta = entry?.meta || null;

        // ── TrustSet with XCANNES memo (wallet_label at activation) ──────
        if (tx.TransactionType === 'TrustSet') {
          const memos = Array.isArray(tx.Memos) ? tx.Memos : [];
          const memoEntries = extractXcannesMemoEntries(memos);
          const hasWalletLabelMemo = memoEntries.some((m) => m?.type === 'wallet_label');
          if (hasWalletLabelMemo) {
            const result = String(meta?.TransactionResult || '').trim();
            if (!result || result === 'tesSUCCESS') {
              const txHash = String(tx.hash || '').trim();
              const ledgerIndex = Number.parseInt(tx.ledger_index, 10);
              const createdAt = xrplDateToJsDate(tx.date) || null;
              if (sinceDate && createdAt && createdAt < sinceDate) {
                stopEarly = true;
                break;
              }
          items.push({
            txHash,
            ledgerIndex: Number.isFinite(ledgerIndex) ? ledgerIndex : null,
            memos,
            direction: null,
            createdAt,
            amountRlusd: 0,
            destinationTag: null,
            moonpayTag: false,
            simpleSwapTag: false,
            ...(includeRaw ? { rawTx: tx, rawMeta: meta } : {}),
          });
              if (items.length >= remaining) break;
            }
          }
          continue;
        }

        // ── Payment transactions (existing logic) ────────────────────────
        const payment = parsePaymentForAddress(entry, address);
        if (!payment) continue;
        const createdAt = payment.createdAt instanceof Date
          ? payment.createdAt
          : payment.createdAt
          ? new Date(payment.createdAt)
          : null;
        if (sinceDate && createdAt && createdAt < sinceDate) {
          stopEarly = true;
          break;
        }
        const hasMemos = Array.isArray(payment.memos) && payment.memos.length > 0;
        const xcannesMemoEntries = hasMemos
          ? extractXcannesMemoEntries(payment.memos)
          : [];
        const hasXcannesMemo = xcannesMemoEntries.length > 0;
        const hasMoonpayTag =
          MOONPAY_STATEMENT_TAG_FALLBACK &&
          Number.isFinite(MOONPAY_TAG_RLUSD) &&
          Number.isFinite(payment.destinationTag) &&
          payment.destinationTag === MOONPAY_TAG_RLUSD;
        const hasSimpleSwapTag =
          SIMPLESWAP_STATEMENT_TAG_FALLBACK &&
          Number.isFinite(SIMPLESWAP_TAG_RLUSD) &&
          Number.isFinite(payment.destinationTag) &&
          payment.destinationTag === SIMPLESWAP_TAG_RLUSD;

        const isRlusdPayment =
          payment.currencyCode === 'RLUSD' &&
          (!RLUSD_ISSUER || payment.issuer === RLUSD_ISSUER);
        if (!isRlusdPayment && !hasXcannesMemo) continue;
        if (!hasMemos && !hasMoonpayTag && !hasSimpleSwapTag) continue;

        items.push({
          txHash: payment.txHash,
          ledgerIndex: payment.ledgerIndex,
          memos: payment.memos,
          direction: payment.direction,
          counterparty: payment.counterparty || null,
          createdAt: payment.createdAt || null,
          amountRlusd:
            isRlusdPayment && Number.isFinite(payment.value)
              ? payment.value
              : 0,
          destinationTag: payment.destinationTag ?? null,
          moonpayTag: hasMoonpayTag,
          simpleSwapTag: hasSimpleSwapTag,
          ...(includeRaw
            ? {
                rawTx: entry?.tx || null,
                rawMeta: entry?.meta || null,
              }
            : {}),
        });

        if (items.length >= remaining) break;
      }

      return { items, stopEarly };
    },
  });
}

async function collectRlusdMemoTransactionsFull({ address, limit, maxPages, includeRaw = false } = {}) {
  return collectRlusdMemoTransactions({
    address,
    limit: limit ?? WALLET_REPLAY_FULL_MAX_LIMIT,
    marker: null,
    maxPages: maxPages ?? WALLET_REPLAY_FULL_MAX_PAGES,
    sinceDate: null,
    fallbackLimit: WALLET_REPLAY_FULL_MAX_LIMIT,
    fallbackMaxPages: WALLET_REPLAY_FULL_MAX_PAGES,
    maxLimit: WALLET_REPLAY_FULL_MAX_LIMIT,
    maxPageLimit: WALLET_REPLAY_FULL_MAX_PAGES,
    includeRaw,
  });
}

function hasXcannesMemo(memos) {
  const entries = extractXcannesMemoEntries(memos);
  return Array.isArray(entries) && entries.length > 0;
}

function parseTrustlineEvent(entry, { currencyCode, issuer } = {}) {
  const tx = entry?.tx || entry?.tx_json || {};
  if (tx.TransactionType !== 'TrustSet') return null;
  const limit = tx.LimitAmount || null;
  if (!limit || typeof limit !== 'object') return null;
  const limitCurrency = decodeXrplCurrencyHex(limit.currency);
  if (!limitCurrency || limitCurrency !== currencyCode) return null;
  const limitIssuer = String(limit.issuer || '').trim();
  if (issuer && limitIssuer !== issuer) return null;
  const limitValue = Number.parseFloat(limit.value);
  const action = Number.isFinite(limitValue) && limitValue <= 0 ? 'remove' : 'add';
  const createdAt = xrplDateToJsDate(tx.date) || null;
  const ledgerIndex = Number.parseInt(tx.ledger_index, 10);
  const txHash = String(tx.hash || '').trim();
  if (txHash && entry?.validated === false) return null;
  return {
    kind: action === 'remove' ? 'XRPL_TRUSTLINE_REMOVE' : 'XRPL_TRUSTLINE_ADD',
    currencyCode: limitCurrency,
    issuer: limitIssuer || null,
    createdAt,
    ledgerIndex: Number.isFinite(ledgerIndex) ? ledgerIndex : null,
    txHash: txHash || null,
  };
}

// ─── External currency movements ─────────────────────────────────────────────

async function collectExternalCurrencyMovements({
  address,
  currencyCode,
  sinceDate,
  limit,
  maxPages,
  marker,
  fallbackLimit = 100,
  fallbackMaxPages = 5,
  maxLimit = 200,
  maxPageLimit = 10,
} = {}) {
  const normalizedCurrency = normalizeCurrencyCode(currencyCode);
  if (!normalizedCurrency) return [];

  let totalFeesDrops = 0;
  let feesFirstDate = null;
  let feesLastDate = null;
  let feesCount = 0;

  const { collected: movements } = await paginateAccountTx(address, {
    limit, maxPages, marker,
    fallbackLimit, fallbackMaxPages, maxLimit, maxPageLimit,
    onEntries(entries, { remaining }) {
      const items = [];
      let stopEarly = false;

      for (const entry of entries) {
        const tx = entry?.tx || entry?.tx_json || {};
        const txType = String(tx.TransactionType || '').trim();

        // Accumulate XRP fees for all validated outgoing transactions
        if (normalizedCurrency === 'XRP') {
          const account = String(tx.Account || '').trim();
          const meta = entry?.meta || null;
          const txResult = String(meta?.TransactionResult || '').trim();
          if (account === address && (!txResult || txResult === 'tesSUCCESS')) {
            const feeDrops = Number.parseInt(tx.Fee, 10);
            if (Number.isFinite(feeDrops) && feeDrops > 0) {
              totalFeesDrops += feeDrops;
              feesCount += 1;
              const feeDate = xrplDateToJsDate(tx.date) || null;
              if (feeDate) {
                if (!feesFirstDate || feeDate < feesFirstDate) feesFirstDate = feeDate;
                if (!feesLastDate || feeDate > feesLastDate) feesLastDate = feeDate;
              }
            }
          }
        }

        if (txType === 'Payment') {
          const parsed = parsePaymentForAddress(entry, address);
          if (!parsed || !parsed.validated || !parsed.txHash) continue;
          if (!shouldTrackPayment(parsed, { rlusdIssuer: RLUSD_ISSUER })) continue;
          if (parsed.currencyCode !== normalizedCurrency) continue;
          // Skip internal XCANNES-memo payments (conversion fee, payreq, etc.).
          // These are already represented by on-chain replay movements.
          if (hasXcannesMemo(parsed.memos) && normalizedCurrency !== 'XRP') {
            continue;
          }
          if (
            normalizedCurrency === 'RLUSD' &&
            MOONPAY_STATEMENT_TAG_FALLBACK &&
            Number.isFinite(MOONPAY_TAG_RLUSD) &&
            Number.isFinite(parsed.destinationTag) &&
            parsed.destinationTag === MOONPAY_TAG_RLUSD
          ) {
            continue;
          }
          if (
            normalizedCurrency === 'RLUSD' &&
            SIMPLESWAP_STATEMENT_TAG_FALLBACK &&
            Number.isFinite(SIMPLESWAP_TAG_RLUSD) &&
            Number.isFinite(parsed.destinationTag) &&
            parsed.destinationTag === SIMPLESWAP_TAG_RLUSD
          ) {
            continue;
          }

          const createdAt = parsed.createdAt ? new Date(parsed.createdAt) : null;
          if (sinceDate && createdAt && createdAt < sinceDate) {
            stopEarly = true;
            break;
          }

          const direction = parsed.direction === 'receive' ? 'receive' : 'send';
          items.push({
            movementId: parsed.txHash ? `XRPL:${parsed.txHash}` : null,
            kind: direction === 'receive' ? 'XRPL_PAYMENT_IN' : 'XRPL_PAYMENT_OUT',
            fromCurrencyCode: direction === 'receive' ? 'EXTERNAL' : normalizedCurrency,
            toCurrencyCode: direction === 'receive' ? normalizedCurrency : 'EXTERNAL',
            amountRlusd: Number.isFinite(parsed.value) ? parsed.value : null,
            createdAt,
            ledgerIndex: parsed.ledgerIndex,
            txHash: parsed.txHash,
            counterparty: parsed.counterparty || null,
            direction,
          });
          if (items.length >= remaining) break;
          continue;
        }

        if (txType === 'TrustSet') {
          if (normalizedCurrency !== 'XRP') continue;
          const trustlineTargets = [
            { currencyCode: 'RLUSD', issuer: RLUSD_ISSUER },
          ];

          for (const target of trustlineTargets) {
            const trustline = parseTrustlineEvent(entry, {
              currencyCode: target.currencyCode,
              issuer: target.issuer,
            });
            if (!trustline) continue;
            const createdAt = trustline.createdAt ? new Date(trustline.createdAt) : null;
            if (sinceDate && createdAt && createdAt < sinceDate) {
              stopEarly = true;
              break;
            }

            items.push({
              kind: trustline.kind,
              fromCurrencyCode: normalizedCurrency,
              toCurrencyCode: normalizedCurrency,
              trustlineCurrencyCode: trustline.currencyCode,
              amountRlusd: 0,
              createdAt,
              ledgerIndex: trustline.ledgerIndex,
              txHash: trustline.txHash,
              counterparty: null,
              includeInTransactions: true,
            });
            if (items.length >= remaining) break;
            break;
          }
          if (stopEarly || items.length >= remaining) break;
        }
      }

      return { items, stopEarly };
    },
  });

  // Append a single summary movement for accumulated XRP fees
  if (normalizedCurrency === 'XRP' && totalFeesDrops > 0) {
    movements.push({
      movementId: `XRPL:FEES_TOTAL:${feesLastDate ? feesLastDate.toISOString() : 'unknown'}`,
      kind: 'XRPL_FEES_TOTAL',
      fromCurrencyCode: 'XRP',
      toCurrencyCode: 'EXTERNAL',
      amountRlusd: totalFeesDrops / 1_000_000,
      createdAt: feesLastDate || new Date(),
      ledgerIndex: null,
      txHash: null,
      counterparty: 'XRPL Network',
      direction: 'send',
      feesCount,
      feesFirstDate,
      feesLastDate,
      includeInTransactions: true,
    });
  }

  return movements;
}

// ─── On-chain replay payload builders ────────────────────────────────────────

const sortMovementsDesc = (list) => {
  const sorted = Array.isArray(list) ? list.slice() : [];
  sorted.sort((a, b) => {
    const left = Number.isFinite(a?.ledgerIndex) ? a.ledgerIndex : -Infinity;
    const right = Number.isFinite(b?.ledgerIndex) ? b.ledgerIndex : -Infinity;
    if (left !== right) return right - left;
    const leftDate = a?.createdAt ? new Date(a.createdAt).getTime() : 0;
    const rightDate = b?.createdAt ? new Date(b.createdAt).getTime() : 0;
    if (leftDate !== rightDate) return rightDate - leftDate;
    return String(b?.txHash || '').localeCompare(String(a?.txHash || ''));
  });
  return sorted;
};

const dedupeMovements = (list) => {
  const items = Array.isArray(list) ? list : [];
  const seen = new Set();
  const unique = [];
  for (const movement of items) {
    const explicitId = movement?.movementId || movement?.id;
    const key = explicitId
      ? `id:${explicitId}`
      : [
          normalizeCurrencyCode(movement?.kind),
          movement?.txHash || '',
          Number.isFinite(Number(movement?.ledgerIndex)) ? Number(movement.ledgerIndex) : '',
          normalizeCurrencyCode(movement?.fromCurrencyCode),
          normalizeCurrencyCode(movement?.toCurrencyCode),
          normalizeCurrencyCode(movement?.trustlineCurrencyCode),
          normalizeCurrencyCode(movement?.targetCurrencyCode),
          Number.isFinite(Number(movement?.amountRlusd)) ? Number(movement.amountRlusd) : '',
          Number.isFinite(Number(movement?.displayAmount)) ? Number(movement.displayAmount) : '',
          movement?.counterparty || '',
          movement?.direction || '',
        ].join('|');
    if (seen.has(key)) continue;
    seen.add(key);
    unique.push(movement);
  }
  return unique;
};

async function buildOnchainReplayPayload({
  address,
  limit,
  marker,
  maxPages,
  currencyCode,
  sinceDate,
  includeReplayMeta = false,
  allowFullReplay = true,
  forceFullReplay = false,
  includeRaw = false,
} = {}) {
  const normalizedCurrency = currencyCode ? normalizeCurrencyCode(currencyCode) : null;
  const resolvedSinceDate = sinceDate || computeDateMonthsAgo(WALLET_HISTORY_MONTHS);

  // Fan-out : account_lines, account_info (XRP seulement) et collectRlusdMemoTransactions
  // sont indépendants — rlusdOnChain n'est consommé qu'après la collection.
  const [accountLines, accountInfoMaybe, memoResult] = await Promise.all([
    xrplRequest({ command: 'account_lines', account: address, ledger_index: 'validated' }),
    normalizedCurrency === 'XRP'
      ? xrplRequest({ command: 'account_info', account: address, ledger_index: 'validated' }).catch(() => null)
      : Promise.resolve(null),
    collectRlusdMemoTransactions({
      address,
      limit,
      marker,
      maxPages,
      sinceDate: resolvedSinceDate,
      fallbackLimit: 200,
      fallbackMaxPages: 5,
      includeRaw,
    }),
  ]);

  const rlusdOnChain = extractRlusdBalanceFromAccountLines(accountLines?.result?.lines, {
    issuer: RLUSD_ISSUER,
    currencyCode: 'RLUSD',
  });

  let xrpOnChain = null;
  if (normalizedCurrency === 'XRP' && accountInfoMaybe) {
    const drops = Number.parseFloat(accountInfoMaybe?.result?.account_data?.Balance);
    xrpOnChain = Number.isFinite(drops) ? drops / 1_000_000 : null;
  }

  const { collected, pagesUsed, nextMarker, safeLimit, safeMaxPages } = memoResult;

  const initialReplay = replayWalletTransactionsDetailed(collected, {
    rlusdOnChain,
    anchorMode: true,
  });
  let effectiveState = initialReplay.state;
  let movements = initialReplay.movements;
  let replayMeta = buildReplayMeta({
    collectedCount: collected.length,
    pagesUsed,
    nextMarker,
    safeLimit,
    safeMaxPages,
    anchorPartial: Boolean(effectiveState?.partial),
    fullReplayUsed: false,
    sinceUsed: resolvedSinceDate,
  });
  const missingRequestedLine =
    normalizedCurrency &&
    !['USD', 'RLUSD', 'XRP'].includes(normalizedCurrency) &&
    !effectiveState.lines.has(normalizedCurrency);
  const needsFullReplay =
    Boolean(forceFullReplay) ||
    effectiveState?.partial ||
    (resolvedSinceDate && collected.length === 0) ||
    missingRequestedLine;
  let rawTransactions = includeRaw ? collected : null;
  if (needsFullReplay && allowFullReplay) {
    const fullCollected = await collectRlusdMemoTransactionsFull({ address, includeRaw });
    const fullReplay = replayWalletTransactionsDetailed(fullCollected?.collected || [], {
      rlusdOnChain,
      anchorMode: true,
    });
    effectiveState = fullReplay.state;
    movements = fullReplay.movements;
    rawTransactions = includeRaw ? fullCollected?.collected || [] : null;
    replayMeta = buildReplayMeta({
      collectedCount: fullCollected?.collected?.length ?? 0,
      pagesUsed: fullCollected?.pagesUsed ?? 0,
      nextMarker: fullCollected?.nextMarker ?? null,
      safeLimit: fullCollected?.safeLimit ?? null,
      safeMaxPages: fullCollected?.safeMaxPages ?? null,
      anchorPartial: false,
      fullReplayUsed: true,
      sinceUsed: null,
    });
  } else if (needsFullReplay && !allowFullReplay) {
    replayMeta = buildReplayMeta({
      collectedCount: collected.length,
      pagesUsed,
      nextMarker,
      safeLimit,
      safeMaxPages,
      anchorPartial: Boolean(effectiveState?.partial),
      fallbackSkipped: true,
      fullReplayUsed: false,
      sinceUsed: resolvedSinceDate,
    });
  }

  // ── Global statement: merge external RLUSD payments ─────────────────────
  // The replay engine is memo-driven (XCANNES memos + tagged flows). Regular
  // RLUSD transfers without XCANNES memos are intentionally excluded from the
  // memo collector, but they must still appear in the global statement and the
  // "recent activity" banner.
  let globalMovements = movements || [];
  if (!normalizedCurrency) {
    try {
      const externalRlusdMovements = await collectExternalCurrencyMovements({
        address,
        currencyCode: 'RLUSD',
        sinceDate: resolvedSinceDate,
        // Reuse the same limit/maxPages clamped by the memo collector to keep
        // response size bounded by the caller's intent.
        limit: safeLimit,
        maxPages: safeMaxPages,
        marker,
        fallbackLimit: safeLimit,
        fallbackMaxPages: safeMaxPages,
        maxLimit: safeLimit,
        maxPageLimit: safeMaxPages,
      });
      globalMovements = dedupeMovements([
        ...(globalMovements || []),
        ...(externalRlusdMovements || []),
      ]);
    } catch {
      // best-effort only; fall back to replay-only movements
      globalMovements = globalMovements || [];
    }

    globalMovements = sortMovementsDesc((globalMovements || []).map(ensureMovementId));
    if (Number.isFinite(safeLimit) && safeLimit > 0) {
      globalMovements = globalMovements.slice(0, safeLimit);
    }
  }

  const lines = Array.from(effectiveState.lines.entries()).map(([code, line]) => ({
    currencyCode: code,
    active: Boolean(line?.active),
    allocatedRlusd: Number.parseFloat(line?.allocatedRlusd ?? 0) || 0,
    lastLedgerIndex: line?.lastLedgerIndex ?? null,
    lastTxHash: line?.lastTxHash ?? null,
  }));

  const totalAllocatedRlusd = lines.reduce((sum, l) => sum + (l.allocatedRlusd || 0), 0);
  const unallocatedRlusd = Number.isFinite(rlusdOnChain)
    ? Math.max(0, rlusdOnChain - totalAllocatedRlusd)
    : null;

  const markerValue = nextMarker || null;
  const cursorNext = markerValue
    ? typeof markerValue === 'string'
      ? markerValue
      : JSON.stringify(markerValue)
    : null;
  const hasMore = Boolean(cursorNext);

  let hasCurrencyLine = null;
  let currentAllocatedRlusd = null;
  let statementMovements = null;
  let statementTransactions = null;
  let balanceAfterRlusdNext = null;
  let statementMonths = null;
  if (normalizedCurrency) {
    if (normalizedCurrency === 'USD') {
      hasCurrencyLine = true;
      currentAllocatedRlusd = Number.isFinite(unallocatedRlusd) ? unallocatedRlusd : 0;
    } else if (normalizedCurrency === 'RLUSD') {
      hasCurrencyLine = true;
      currentAllocatedRlusd = Number.isFinite(rlusdOnChain) ? rlusdOnChain : 0;
    } else if (normalizedCurrency === 'XRP') {
      hasCurrencyLine = true;
      currentAllocatedRlusd = Number.isFinite(xrpOnChain) ? xrpOnChain : 0;
    } else {
      const line = effectiveState.lines.get(normalizedCurrency);
      hasCurrencyLine = Boolean(line);
      const value = Number.parseFloat(line?.allocatedRlusd ?? 0);
      currentAllocatedRlusd = Number.isFinite(value) ? value : 0;
    }

    const filteredMovements = (movements || []).filter((movement) => {
      const from = normalizeCurrencyCode(movement?.fromCurrencyCode);
      const to = normalizeCurrencyCode(movement?.toCurrencyCode);
      return from === normalizedCurrency || to === normalizedCurrency;
    });

    let externalMovements = [];
    if (normalizedCurrency === 'RLUSD' || normalizedCurrency === 'USD') {
      const useFullExternal = Boolean(includeRaw || forceFullReplay);
      externalMovements = await collectExternalCurrencyMovements({
        address,
        currencyCode: 'RLUSD',
        sinceDate: resolvedSinceDate,
        limit,
        maxPages,
        marker,
        fallbackLimit: useFullExternal ? 1000 : 100,
        fallbackMaxPages: useFullExternal ? 50 : 5,
        maxLimit: useFullExternal ? 1000 : 200,
        maxPageLimit: useFullExternal ? 50 : 10,
      });
      if (normalizedCurrency === 'USD') {
        externalMovements = externalMovements.map((movement) => {
          const from = normalizeCurrencyCode(movement?.fromCurrencyCode);
          const to = normalizeCurrencyCode(movement?.toCurrencyCode);
          return {
            ...movement,
            fromCurrencyCode: from === 'RLUSD' ? 'USD' : from,
            toCurrencyCode: to === 'RLUSD' ? 'USD' : to,
          };
        });
      }
    }

    const combinedMovements = sortMovementsDesc([
      ...(filteredMovements || []),
      ...(externalMovements || []),
    ]);
    const uniqueMovements = dedupeMovements(combinedMovements);

    let currentBalanceForStatement = currentAllocatedRlusd;
    if (normalizedCurrency === 'USD' && Number.isFinite(unallocatedRlusd)) {
      currentBalanceForStatement = unallocatedRlusd;
    } else if (normalizedCurrency === 'RLUSD' && Number.isFinite(rlusdOnChain)) {
      currentBalanceForStatement = rlusdOnChain;
    } else if (normalizedCurrency === 'XRP' && Number.isFinite(xrpOnChain)) {
      currentBalanceForStatement = xrpOnChain;
    }

    const statement = buildCurrencyStatement({
      currencyCode: normalizedCurrency,
      currentBalanceRlusd: currentBalanceForStatement,
      movements: uniqueMovements,
    });

    statementMovements = statement.movements || [];
    statementTransactions = statement.transactions || [];
    statementMonths = buildStatementMonths({
      sinceDate: resolvedSinceDate,
      untilDate: new Date(),
    });
    balanceAfterRlusdNext =
      hasMore && statementMovements.length > 0
        ? Number.parseFloat(statementMovements[statementMovements.length - 1]?.balanceBeforeRlusd ?? 0) || 0
        : null;
  }

  // ── Reconciliation detection ──────────────────────────────────────────
  const reconciliation = computeReconciliation(rlusdOnChain, lines);

  return {
    address,
    currencyCode: normalizedCurrency,
    hasCurrencyLine,
    currentAllocatedRlusd,
    rlusdOnChain,
    txCount: collected.length,
    pagesUsed,
    markerNext: cursorNext,
    hasMore,
    cursorNext,
    walletLabel: effectiveState.walletLabel,
    totalConversionFeesRlusd: effectiveState.totalConversionFeesRlusd || 0,
    lines,
    movements: normalizedCurrency ? statementMovements : globalMovements,
    transactions: normalizedCurrency ? statementTransactions : undefined,
    statementMonths: normalizedCurrency ? statementMonths : undefined,
    rawTransactions: includeRaw ? rawTransactions || [] : undefined,
    balanceAfterRlusdNext,
    replayMeta: includeReplayMeta ? replayMeta : undefined,
    reconciliation: reconciliation || undefined,
    // Helpful for clients even when currencyCode is provided.
    totalAllocatedRlusd,
    unallocatedRlusd,
  };
}

async function buildOnchainCurrencyLinesPayload({
  address,
  includeInactive = false,
  bustCache = false,
  limit,
  marker,
  maxPages,
  sinceDate,
  allowFullReplay = true,
} = {}) {
  // ── Serve from Redis cache when available ────────────────────────────
  const cacheKey = `wallet:lines:${address}`;
  if (bustCache) {
    try { await cacheClient.del(cacheKey); } catch { /* best-effort */ }
  }
  try {
    const cached = await cacheClient.get(cacheKey);
    if (cached) {
      // allLines is stored unfiltered; apply includeInactive on read
      if (!includeInactive && Array.isArray(cached.lines)) {
        cached.lines = cached.lines.filter((l) => l.active !== false);
      }
      return cached;
    }
  } catch { /* cache miss, proceed with XRPL */ }

  const accountLines = await xrplRequest({
    command: 'account_lines',
    account: address,
    ledger_index: 'validated',
  });

  const rlusdOnChain = extractRlusdBalanceFromAccountLines(accountLines?.result?.lines, {
    issuer: RLUSD_ISSUER,
    currencyCode: 'RLUSD',
  });

  const resolvedSinceDate = sinceDate || computeDateMonthsAgo(WALLET_HISTORY_MONTHS);
  const { collected } = await collectRlusdMemoTransactions({
    address,
    limit,
    marker,
    maxPages,
    sinceDate: resolvedSinceDate,
    fallbackLimit: 200,
    fallbackMaxPages: 5,
  });
  let effectiveState = replayWalletTransactions(collected, { rlusdOnChain, anchorMode: true });
  const needsFullReplay =
    (resolvedSinceDate && collected.length === 0) || effectiveState?.partial;
  if (needsFullReplay && allowFullReplay) {
    const fullCollected = await collectRlusdMemoTransactionsFull({ address, maxPages });
    effectiveState = replayWalletTransactions(fullCollected?.collected || [], { rlusdOnChain });
  }

  const allLines = Array.from(effectiveState.lines.entries()).map(([code, line]) => ({
    currencyCode: code,
    active: Boolean(line?.active),
    allocatedRlusd: Number.parseFloat(line?.allocatedRlusd ?? 0) || 0,
    lastLedgerIndex: line?.lastLedgerIndex ?? null,
    lastTxHash: line?.lastTxHash ?? null,
  })).sort((a, b) => a.currencyCode.localeCompare(b.currencyCode));

  const summary = computeCurrencyLineSummary({
    rlusdOnChain,
    currencyLines: allLines,
    feeRlusd: effectiveState.totalConversionFeesRlusd || 0,
  });

  // ── Reconciliation detection ──────────────────────────────────────────
  const reconciliation = computeReconciliation(rlusdOnChain, allLines);

  const result = {
    address,
    walletLabel: effectiveState.walletLabel || '',
    defaultCurrency: effectiveState.defaultCurrency || null,
    ...summary,
    lines: allLines,
    reconciliation: reconciliation || undefined,
  };

  // ── Write to Redis cache (allLines unfiltered) ────────────────────────
  try { cacheClient.setWithTTL(cacheKey, result, WALLET_LINES_CACHE_TTL); } catch { /* best-effort */ }

  // Apply includeInactive filter on the returned payload
  if (!includeInactive) {
    result.lines = result.lines.filter((l) => l.active !== false);
  }

  return result;
}

// ─── Exports ─────────────────────────────────────────────────────────────────

module.exports = {
  // Parsing helpers
  computeDateMonthsAgo,
  parseBooleanParam,
  buildStatementMonths,

  // Memo transaction collection
  collectRlusdMemoTransactions,
  collectRlusdMemoTransactionsFull,

  // External movements
  collectExternalCurrencyMovements,

  // Replay payload builders
  buildOnchainReplayPayload,
  buildOnchainCurrencyLinesPayload,

  // Re-exports for convenience
  replayWalletTransactions,
};
