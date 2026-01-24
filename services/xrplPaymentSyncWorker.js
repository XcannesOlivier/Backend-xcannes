require('dotenv').config({ path: require('path').resolve(__dirname, '../.env') });

const { mongoClient } = require('../utils/mongoClient');
const { xrplRequestOnServer } = require('./xrplClient');

const {
  parsePaymentForAddress,
  shouldTrackPayment,
} = require('./xrplPayments');
const { normalizeCurrencyCode, currencyCodeToHex40 } = require('./walletCurrencyLines');

const XRPL_NETWORK = process.env.XRPL_NETWORK || 'wss://xrplcluster.com';
const RLUSD_ISSUER = process.env.RLUSD_ISSUER || 'rMxCKbEDwqr76QuheSUMdEGf4B9xJ8m5De';
const XCS_ISSUER = (process.env.XCS_ISSUER || '').trim() || null;
const DEFAULT_XCANNES_ACTIVATION_WALLET_ADDRESS = 'rGt44i8APV6KMLCCkuaJpY19RVkj2JhnHC';
const XCANNES_ACTIVATION_WALLET_ADDRESS = (
  process.env.XCANNES_ACTIVATION_WALLET_ADDRESS ||
  process.env.NEXT_PUBLIC_XCANNES_ACTIVATION_WALLET_ADDRESS ||
  process.env.XCANNES_SPREAD_WALLET_ADDRESS ||
  process.env.NEXT_PUBLIC_XCANNES_SPREAD_WALLET_ADDRESS ||
  DEFAULT_XCANNES_ACTIVATION_WALLET_ADDRESS
).trim();

const SYNC_INTERVAL_MS = Number.parseInt(process.env.XRPL_PAYMENT_SYNC_INTERVAL_MS || '4000', 10);
const MAX_ADDRESSES_PER_RUN = Number.parseInt(process.env.XRPL_PAYMENT_SYNC_MAX_ADDRESSES || '50', 10);
const MAX_PAGES_PER_ADDRESS = Number.parseInt(process.env.XRPL_PAYMENT_SYNC_MAX_PAGES || '10', 10);
const PAGE_LIMIT = Number.parseInt(process.env.XRPL_PAYMENT_SYNC_PAGE_LIMIT || '200', 10);
const INITIAL_LIMIT = Number.parseInt(process.env.XRPL_PAYMENT_SYNC_INITIAL_LIMIT || '200', 10);
const WALLET_SESSION_TTL_MS = Number.parseInt(
  process.env.WALLET_SESSION_TTL_MS || String(60 * 60 * 1000),
  10
);

const WALLET_ADDRESSES_COLLECTION = 'wallet_addresses';
const WALLET_XRPL_PAYMENTS_COLLECTION = 'wallet_xrpl_payments';
const WALLET_XRPL_SYNC_STATE_COLLECTION = 'wallet_xrpl_sync_state';
const WALLET_CURRENCY_LINES_COLLECTION = 'wallet_currency_lines';
const WALLET_MOVEMENTS_COLLECTION = 'wallet_movements';
const WALLET_PENDING_ALLOCATIONS_COLLECTION = 'wallet_pending_allocations';
const WALLET_LABEL_EVENTS_COLLECTION = 'wallet_label_events';
const WALLET_CURRENCY_LINE_EVENTS_COLLECTION = 'wallet_currency_line_events';
const WALLET_CONVERSION_EVENTS_COLLECTION = 'wallet_conversion_events';
const WALLET_FEE_TOTALS_COLLECTION = 'wallet_fee_totals';

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function uniqStrings(values) {
  return Array.from(
    new Set(
      (values || [])
        .flat()
        .map((v) => String(v || '').trim())
        .filter(Boolean)
    )
  );
}

function resolveSessionCutoff(now = Date.now()) {
  if (!Number.isFinite(WALLET_SESSION_TTL_MS) || WALLET_SESSION_TTL_MS <= 0) {
    return null;
  }
  return new Date(now - WALLET_SESSION_TTL_MS);
}

async function expireStaleWalletSessions(walletDb, cutoffDate) {
  if (!walletDb || !cutoffDate) return 0;
  const result = await walletDb.collection(WALLET_ADDRESSES_COLLECTION).updateMany(
    {
      isActive: true,
      $and: [
        { $or: [{ lastSeenAt: { $lt: cutoffDate } }, { lastSeenAt: { $exists: false } }] },
        { $or: [{ lastConnectedAt: { $lt: cutoffDate } }, { lastConnectedAt: { $exists: false } }] },
      ],
    },
    {
      $set: { isActive: false, lastDisconnectedAt: new Date() },
      $unset: { sessionTokenHash: '', sessionTokenCreatedAt: '' },
    }
  );
  return result?.modifiedCount || 0;
}

async function listTrackedAddresses(walletDb) {
  const sessionCutoff = resolveSessionCutoff();
  if (sessionCutoff) {
    try {
      const expiredCount = await expireStaleWalletSessions(walletDb, sessionCutoff);
      if (expiredCount > 0) {
        console.info(`Wallet sessions expired: ${expiredCount}`);
      }
    } catch (error) {
      console.warn('Wallet session expiry failed', error?.message || error);
    }
  }

  const activeFilter = sessionCutoff
    ? {
        isActive: true,
        $or: [
          { lastSeenAt: { $gte: sessionCutoff } },
          { lastConnectedAt: { $gte: sessionCutoff } },
        ],
      }
    : { isActive: true };

  const active = await walletDb
    .collection(WALLET_ADDRESSES_COLLECTION)
    .find(activeFilter)
    .project({ address: 1 })
    .sort({ lastConnectedAt: -1, lastSeenAt: -1 })
    .limit(Math.max(1, MAX_ADDRESSES_PER_RUN))
    .toArray();

  const fromEnv = (process.env.XRPL_SYNC_ADDRESSES || '')
    .split(',')
    .map((a) => a.trim())
    .filter(Boolean);

  return uniqStrings([
    active.map((entry) => entry.address),
    fromEnv,
  ]).slice(0, Math.max(1, MAX_ADDRESSES_PER_RUN));
}

async function loadSyncState(walletDb, address) {
  return walletDb.collection(WALLET_XRPL_SYNC_STATE_COLLECTION).findOne({ address });
}

async function saveSyncState(walletDb, address, patch) {
  const now = new Date();
  await walletDb.collection(WALLET_XRPL_SYNC_STATE_COLLECTION).updateOne(
    { address },
    { $set: { address, ...patch, updatedAt: now }, $setOnInsert: { createdAt: now } },
    { upsert: true }
  );
}

async function upsertPayment(walletDb, paymentRecord) {
  const now = new Date();
  const collection = walletDb.collection(WALLET_XRPL_PAYMENTS_COLLECTION);
  const result = await collection.updateOne(
    { address: paymentRecord.address, txHash: paymentRecord.txHash },
    {
      $setOnInsert: {
        ...paymentRecord,
        insertedAt: now,
      },
      $set: {
        updatedAt: now,
      },
    },
    { upsert: true }
  );
  return { inserted: Boolean(result?.upsertedId) };
}

function decodeMemoDataHex(hex) {
  const raw = String(hex || '').trim();
  if (!raw) return '';
  if (!/^[0-9A-Fa-f]+$/.test(raw) || raw.length % 2 !== 0) return '';
  try {
    return Buffer.from(raw, 'hex').toString('utf8');
  } catch {
    return '';
  }
}

function resolveXcannesMemoType(payload) {
  if (!payload || typeof payload !== 'object') return null;
  const markerRaw = payload?.xcannes ?? payload?.xc ?? payload?.kind ?? '';
  const marker = String(markerRaw || '').trim().toLowerCase();
  const schema = String(payload?.schema || '').trim().toLowerCase();

  if (marker === 'wallet_label' || schema.includes('wallet-label')) return 'wallet_label';
  if (marker === 'currency_line' || schema.includes('currency-line')) return 'currency_line';
  if (marker === 'conversion' || marker === 'convert' || schema.includes('convert')) return 'conversion';
  if (marker === 'payreq' || schema.includes('payreq')) return 'payreq';
  if (payload?.targetCurrency || payload?.targetCurrencyCode) return 'payreq';

  return null;
}

function extractXcannesMemoEntries(memos) {
  const list = Array.isArray(memos) ? memos : [];
  const entries = [];

  for (const entry of list) {
    const memo = entry?.Memo || entry?.memo || null;
    if (!memo?.MemoData) continue;
    const text = decodeMemoDataHex(memo.MemoData) || '';
    if (!text) continue;
    const trimmed = text.trim();
    if (!trimmed.startsWith('{') || !trimmed.endsWith('}')) continue;
    try {
      const parsed = JSON.parse(trimmed);
      if (!parsed) continue;
      const type = resolveXcannesMemoType(parsed);
      if (!type) continue;
      entries.push({ type, payload: parsed });
    } catch {
      continue;
    }
  }

  return entries;
}

function findXcannesMemoByType(memos, desiredType) {
  if (!desiredType) return null;
  const entries = extractXcannesMemoEntries(memos);
  return entries.find((entry) => entry.type === desiredType) || null;
}

function extractXcannesPaymentMeta(memos) {
  const entry = findXcannesMemoByType(memos, 'payreq');
  if (!entry) return null;

  const parsed = entry.payload || {};
  const targetCurrencyCode = normalizeCurrencyCode(
    parsed?.targetCurrencyCode || parsed?.targetCurrency || parsed?.currency || parsed?.t || ''
  );
  if (!targetCurrencyCode) return null;

  const displayAmountRaw =
    parsed?.displayAmount ?? parsed?.display_amount ?? parsed?.display ?? parsed?.amount ?? null;
  const displayAmount = displayAmountRaw != null ? Number(displayAmountRaw) : null;
  const displayCurrencyCode = normalizeCurrencyCode(
    parsed?.displayCurrencyCode || parsed?.displayCurrency || parsed?.display_currency || targetCurrencyCode || ''
  );

  return {
    targetCurrencyCode,
    fxRate: parsed?.fxRate != null ? Number(parsed.fxRate) : null,
    fxSource: parsed?.fxSource != null ? String(parsed.fxSource) : null,
    note: parsed?.note != null ? String(parsed.note) : null,
    displayAmount,
    displayCurrencyCode,
  };
}

function extractWalletLabelMeta(memos) {
  const entry = findXcannesMemoByType(memos, 'wallet_label');
  if (!entry) return null;
  const label = String(entry.payload?.label || '').trim();
  if (!label) return null;
  const words = label.split(/\s+/).filter(Boolean);
  if (words.length < 1 || words.length > 2) return null;
  return { label };
}

function extractCurrencyLineMeta(memos) {
  const entry = findXcannesMemoByType(memos, 'currency_line');
  if (!entry) return null;
  const actionRaw = String(entry.payload?.action || '').trim().toLowerCase();
  const action = actionRaw === 'activate'
    ? 'activate'
    : actionRaw === 'delete' || actionRaw === 'remove' || actionRaw === 'deactivate'
    ? 'delete'
    : null;
  if (!action) return null;
  const currencyCode = normalizeCurrencyCode(
    entry.payload?.currencyCode || entry.payload?.currency || entry.payload?.code || ''
  );
  if (!currencyCode || currencyCode.length < 2 || currencyCode.length > 12) return null;
  return { action, currencyCode };
}

function extractConversionMeta(memos) {
  const entry = findXcannesMemoByType(memos, 'conversion');
  if (!entry) return null;
  const payload = entry.payload || {};
  const base = normalizeCurrencyCode(
    payload?.base || payload?.baseCurrency || payload?.from || payload?.fromCurrency || ''
  );
  const quote = normalizeCurrencyCode(
    payload?.quote || payload?.quoteCurrency || payload?.to || payload?.toCurrency || ''
  );
  if (!base || !quote || base === quote) return null;

  const parseNum = (value) => {
    if (value == null || value === '') return null;
    const num = Number(value);
    return Number.isFinite(num) ? num : null;
  };

  const fxSource = payload?.fxSource != null ? String(payload.fxSource).trim().toUpperCase() : null;
  const spreadTier = payload?.spreadTier != null ? String(payload.spreadTier).trim().toUpperCase() : null;

  return {
    base,
    quote,
    amountRlusd: parseNum(payload?.amountRlusd ?? payload?.rlusd ?? null),
    amountRlusdGross: parseNum(payload?.amountRlusdGross ?? payload?.grossRlusd ?? payload?.amountGross ?? null),
    amountBase: parseNum(payload?.amountBase ?? payload?.amount ?? null),
    amountQuote: parseNum(payload?.amountQuote ?? payload?.received ?? null),
    fxRate: parseNum(payload?.fxRate ?? payload?.rate ?? null),
    fxSource: fxSource || null,
    spreadRlusd: parseNum(payload?.spreadRlusd ?? payload?.spread ?? null),
    spreadTier: spreadTier || null,
  };
}

function isRlusdPaymentToActivationWallet(payment) {
  if (!payment) return false;
  if (payment.direction !== 'send') return false;
  if (normalizeCurrencyCode(payment.currencyCode) !== 'RLUSD') return false;
  if (RLUSD_ISSUER && String(payment.issuer || '').trim() !== RLUSD_ISSUER) return false;
  const destination = String(payment.destination || '').trim();
  if (!destination) return false;
  return destination === XCANNES_ACTIVATION_WALLET_ADDRESS;
}

function isActiveLine(line) {
  return Boolean(line) && line.active !== false;
}

function isNewerEvent({ currentLedgerIndex, currentAt }, { nextLedgerIndex, nextAt }) {
  const currentLedger = Number.isFinite(Number(currentLedgerIndex)) ? Number(currentLedgerIndex) : null;
  const nextLedger = Number.isFinite(Number(nextLedgerIndex)) ? Number(nextLedgerIndex) : null;
  if (nextLedger != null && currentLedger != null) {
    return nextLedger > currentLedger;
  }
  if (nextLedger != null && currentLedger == null) return true;
  if (nextLedger == null && currentLedger != null) return false;
  const currentTime = currentAt ? new Date(currentAt).getTime() : 0;
  const nextTime = nextAt ? new Date(nextAt).getTime() : 0;
  return nextTime > currentTime;
}

async function recordPendingAllocation({
  walletDb,
  payment,
  targetCurrencyCode,
  meta,
}) {
  if (!walletDb || !payment || !targetCurrencyCode) return;

  const value = Number(payment?.value ?? 0);
  if (!Number.isFinite(value) || value <= 0) return;

  const pendingId = `XRPLPAY_PENDING:${payment.txHash}:${targetCurrencyCode}`;
  const movementId = `XRPLPAY:${payment.txHash}:${targetCurrencyCode}`;
  const now = new Date();
  const createdAt = payment?.createdAt ? new Date(payment.createdAt) : now;
  const safeCreatedAt = Number.isFinite(createdAt?.getTime?.()) ? createdAt : now;

  const fxRate = Number(meta?.fxRate);
  const safeFxRate = Number.isFinite(fxRate) && fxRate > 0 ? fxRate : null;
  const displayAmountRaw = meta?.displayAmount != null ? Number(meta.displayAmount) : null;
  const computedDisplayAmount =
    displayAmountRaw != null && Number.isFinite(displayAmountRaw)
      ? displayAmountRaw
      : safeFxRate
      ? value / safeFxRate
      : null;
  const displayCurrencyCode = String(
    meta?.displayCurrencyCode || targetCurrencyCode || ''
  )
    .trim()
    .toUpperCase();

  try {
    await walletDb.collection(WALLET_PENDING_ALLOCATIONS_COLLECTION).updateOne(
      { pendingId },
      {
        $setOnInsert: {
          pendingId,
          movementId,
          address: payment.address,
          currencyCode: targetCurrencyCode,
          amountRlusd: value,
          displayAmount: Number.isFinite(computedDisplayAmount)
            ? computedDisplayAmount
            : null,
          displayCurrencyCode: displayCurrencyCode || targetCurrencyCode,
          fxRate: safeFxRate,
          fxSource: meta?.fxSource || null,
          note: meta?.note || null,
          txHash: payment.txHash,
          createdAt: safeCreatedAt,
        },
        $set: { updatedAt: now },
      },
      { upsert: true }
    );
  } catch (error) {
    if (error?.code === 11000) return;
    console.warn('⚠️ XRPL pending allocation insert failed', error?.message || error);
  }
}

async function applyWalletLabelFromMemo({ walletDb, payment }) {
  if (!walletDb || !payment) return;
  if (!isRlusdPaymentToActivationWallet(payment)) return;

  const meta = extractWalletLabelMeta(payment?.memos);
  if (!meta?.label) return;

  const createdAt = payment?.createdAt ? new Date(payment.createdAt) : new Date();
  const safeCreatedAt = Number.isFinite(createdAt?.getTime?.()) ? createdAt : new Date();
  const ledgerIndex = Number.isFinite(Number(payment.ledgerIndex)) ? Number(payment.ledgerIndex) : null;
  const eventId = `WALLET_LABEL:${payment.txHash}`;
  const now = new Date();

  const eventsCollection = walletDb.collection(WALLET_LABEL_EVENTS_COLLECTION);
  await eventsCollection.updateOne(
    { eventId },
    {
      $setOnInsert: {
        eventId,
        address: payment.address,
        label: meta.label,
        txHash: payment.txHash,
        ledgerIndex,
        createdAt: safeCreatedAt,
        amountRlusd: payment.value,
      },
      $set: { updatedAt: now },
    },
    { upsert: true }
  );

  const addressesCollection = walletDb.collection(WALLET_ADDRESSES_COLLECTION);
  const current = await addressesCollection.findOne(
    { address: payment.address },
    { projection: { labelLedgerIndex: 1, labelUpdatedAt: 1 } }
  );

  const shouldUpdate = isNewerEvent(
    { currentLedgerIndex: current?.labelLedgerIndex, currentAt: current?.labelUpdatedAt },
    { nextLedgerIndex: ledgerIndex, nextAt: safeCreatedAt }
  );
  if (!shouldUpdate) return;

  await addressesCollection.updateOne(
    { address: payment.address },
    {
      $set: {
        address: payment.address,
        label: meta.label,
        labelTxHash: payment.txHash,
        labelLedgerIndex: ledgerIndex,
        labelUpdatedAt: safeCreatedAt,
        updatedAt: now,
      },
      $setOnInsert: { createdAt: now },
    },
    { upsert: true }
  );
}

async function applyCurrencyLineFromMemo({ walletDb, payment }) {
  if (!walletDb || !payment) return;
  if (!isRlusdPaymentToActivationWallet(payment)) return;

  const meta = extractCurrencyLineMeta(payment?.memos);
  if (!meta?.currencyCode || !meta?.action) return;

  const currencyCode = meta.currencyCode;
  if (currencyCode === 'RLUSD' || currencyCode === 'XRP' || currencyCode === 'XCS') return;

  const createdAt = payment?.createdAt ? new Date(payment.createdAt) : new Date();
  const safeCreatedAt = Number.isFinite(createdAt?.getTime?.()) ? createdAt : new Date();
  const ledgerIndex = Number.isFinite(Number(payment.ledgerIndex)) ? Number(payment.ledgerIndex) : null;
  const eventId = `CURRLINE:${payment.txHash}:${currencyCode}`;
  const now = new Date();

  const eventsCollection = walletDb.collection(WALLET_CURRENCY_LINE_EVENTS_COLLECTION);
  const existingEvent = await eventsCollection.findOne({ eventId });
  if (existingEvent?.applied) return;

  await eventsCollection.updateOne(
    { eventId },
    {
      $setOnInsert: {
        eventId,
        address: payment.address,
        currencyCode,
        action: meta.action,
        txHash: payment.txHash,
        ledgerIndex,
        createdAt: safeCreatedAt,
        amountRlusd: payment.value,
      },
      $set: { updatedAt: now },
    },
    { upsert: true }
  );

  const linesCollection = walletDb.collection(WALLET_CURRENCY_LINES_COLLECTION);
  const existingLine = await linesCollection.findOne(
    { address: payment.address, currencyCode },
    { projection: { allocatedRlusd: 1, active: 1, lastActionLedgerIndex: 1, lastActionAt: 1 } }
  );

  const shouldApply = isNewerEvent(
    { currentLedgerIndex: existingLine?.lastActionLedgerIndex, currentAt: existingLine?.lastActionAt },
    { nextLedgerIndex: ledgerIndex, nextAt: safeCreatedAt }
  );
  if (!shouldApply) {
    await eventsCollection.updateOne(
      { eventId },
      { $set: { applied: false, rejectedReason: 'stale', updatedAt: now } }
    );
    return;
  }

  if (meta.action === 'delete') {
    const currentAllocated = Number.parseFloat(existingLine?.allocatedRlusd ?? 0);
    if (Number.isFinite(currentAllocated) && currentAllocated > 0) {
      await eventsCollection.updateOne(
        { eventId },
        { $set: { applied: false, rejectedReason: 'non_zero_balance', updatedAt: now } }
      );
      return;
    }
  }

  const patch = {
    address: payment.address,
    currencyCode,
    active: meta.action === 'activate',
    lastAction: meta.action,
    lastActionTxHash: payment.txHash,
    lastActionLedgerIndex: ledgerIndex,
    lastActionAt: safeCreatedAt,
    updatedAt: now,
  };

  await linesCollection.updateOne(
    { address: payment.address, currencyCode },
    {
      $set: patch,
      $setOnInsert: {
        createdAt: now,
        allocatedRlusd: 0,
        currencyHex40: currencyCodeToHex40(currencyCode),
      },
    },
    { upsert: true }
  );

  await eventsCollection.updateOne(
    { eventId },
    { $set: { applied: true, updatedAt: now } }
  );
}

async function applyConversionFromMemo({ walletDb, payment }) {
  if (!walletDb || !payment) return;
  if (!isRlusdPaymentToActivationWallet(payment)) return;

  const meta = extractConversionMeta(payment?.memos);
  if (!meta) return;

  const base = meta.base;
  const quote = meta.quote;
  if (!base || !quote || base === quote) return;
  if (base.length < 2 || base.length > 12 || quote.length < 2 || quote.length > 12) return;

  const creditRlusd = Number.isFinite(meta.amountRlusd) && meta.amountRlusd > 0
    ? meta.amountRlusd
    : Number(payment?.value ?? 0);
  if (!Number.isFinite(creditRlusd) || creditRlusd <= 0) return;

  let baseDebitRlusd = creditRlusd;
  if (
    Number.isFinite(meta.amountBase) &&
    meta.amountBase > 0 &&
    Number.isFinite(meta.fxRate) &&
    meta.fxRate > 0
  ) {
    baseDebitRlusd = meta.amountBase * meta.fxRate;
  } else if (Number.isFinite(meta.amountRlusdGross) && meta.amountRlusdGross > 0) {
    baseDebitRlusd = meta.amountRlusdGross;
  }

  if (!Number.isFinite(baseDebitRlusd) || baseDebitRlusd <= 0) return;

  const createdAt = payment?.createdAt ? new Date(payment.createdAt) : new Date();
  const safeCreatedAt = Number.isFinite(createdAt?.getTime?.()) ? createdAt : new Date();
  const ledgerIndex = Number.isFinite(Number(payment.ledgerIndex)) ? Number(payment.ledgerIndex) : null;
  const eventId = `CONVERT:${payment.txHash}:${base}:${quote}`;
  const now = new Date();
  const movementId = `CONVERT:${payment.txHash}:${base}:${quote}`;

  const eventsCollection = walletDb.collection(WALLET_CONVERSION_EVENTS_COLLECTION);
  const existingEvent = await eventsCollection.findOne({ eventId });
  if (existingEvent?.applied) return;

  const movementsCollection = walletDb.collection(WALLET_MOVEMENTS_COLLECTION);
  if (existingEvent && !existingEvent.applied) {
    const existingMovement = await movementsCollection.findOne({ movementId });
    if (existingMovement) {
      let feeApplied = false;
      const feeRlusd = Number(meta?.spreadRlusd ?? 0);
      if (Number.isFinite(feeRlusd) && feeRlusd > 0 && !existingEvent?.feeApplied) {
        await walletDb.collection(WALLET_FEE_TOTALS_COLLECTION).updateOne(
          { address: payment.address },
          {
            $inc: { totalConversionFeesRlusd: feeRlusd },
            $set: { updatedAt: now },
            $setOnInsert: { address: payment.address, createdAt: now },
          },
          { upsert: true }
        );
        feeApplied = true;
      }
      await eventsCollection.updateOne(
        { eventId },
        { $set: { applied: true, ...(feeApplied ? { feeApplied: true } : {}), updatedAt: now } }
      );
      return;
    }
  }

  await eventsCollection.updateOne(
    { eventId },
    {
      $setOnInsert: {
        eventId,
        address: payment.address,
        base,
        quote,
        amountRlusd: creditRlusd,
        amountRlusdGross: baseDebitRlusd,
        amountBase: meta.amountBase,
        amountQuote: meta.amountQuote,
        fxRate: meta.fxRate,
        fxSource: meta.fxSource,
        spreadRlusd: meta.spreadRlusd,
        spreadTier: meta.spreadTier,
        txHash: payment.txHash,
        ledgerIndex,
        createdAt: safeCreatedAt,
        feeApplied: false,
      },
      $set: { updatedAt: now },
    },
    { upsert: true }
  );

  const linesCollection = walletDb.collection(WALLET_CURRENCY_LINES_COLLECTION);
  const baseLine = base === 'RLUSD'
    ? null
    : await linesCollection.findOne(
        { address: payment.address, currencyCode: base },
        { projection: { allocatedRlusd: 1, active: 1 } }
      );
  const quoteLine = quote === 'RLUSD'
    ? null
    : await linesCollection.findOne(
        { address: payment.address, currencyCode: quote },
        { projection: { allocatedRlusd: 1, active: 1 } }
      );

  if (base !== 'RLUSD' && !isActiveLine(baseLine)) {
    await eventsCollection.updateOne(
      { eventId },
      { $set: { applied: false, rejectedReason: 'base_line_inactive', updatedAt: now } }
    );
    return;
  }
  if (quote !== 'RLUSD' && !isActiveLine(quoteLine)) {
    await eventsCollection.updateOne(
      { eventId },
      { $set: { applied: false, rejectedReason: 'quote_line_inactive', updatedAt: now } }
    );
    return;
  }

  if (base !== 'RLUSD') {
    const available = Number.parseFloat(baseLine?.allocatedRlusd ?? 0);
    if (!Number.isFinite(available) || available + 1e-9 < baseDebitRlusd) {
      await eventsCollection.updateOne(
        { eventId },
        { $set: { applied: false, rejectedReason: 'insufficient_allocation', updatedAt: now } }
      );
      return;
    }
  }

  if (base !== 'RLUSD') {
    const baseResult = await linesCollection.updateOne(
      {
        address: payment.address,
        currencyCode: base,
        allocatedRlusd: { $gte: baseDebitRlusd },
      },
      {
        $inc: { allocatedRlusd: -baseDebitRlusd },
        $set: { updatedAt: now },
      }
    );
    if (!baseResult?.matchedCount) {
      await eventsCollection.updateOne(
        { eventId },
        { $set: { applied: false, rejectedReason: 'base_update_failed', updatedAt: now } }
      );
      return;
    }
  }

  if (quote !== 'RLUSD') {
    await linesCollection.updateOne(
      { address: payment.address, currencyCode: quote },
      {
        $inc: { allocatedRlusd: creditRlusd },
        $set: {
          address: payment.address,
          currencyCode: quote,
          active: true,
          updatedAt: now,
        },
        $setOnInsert: {
          createdAt: now,
          currencyHex40: currencyCodeToHex40(quote),
        },
      },
      { upsert: true }
    );
  }

  try {
    await movementsCollection.insertOne({
      movementId,
      address: payment.address,
      kind: 'CONVERSION',
      fromCurrencyCode: base,
      toCurrencyCode: quote,
      currencyCodes: Array.from(new Set([base, quote])),
      amountRlusd: creditRlusd,
      fxRate: meta.fxRate,
      fxSource: meta.fxSource,
      note: null,
      txHash: payment.txHash,
      createdAt: safeCreatedAt,
    });
  } catch (error) {
    if (error?.code !== 11000) {
      console.warn('⚠️ XRPL conversion movement insert failed', error?.message || error);
    }
  }

  let feeApplied = false;
  const feeRlusd = Number(meta?.spreadRlusd ?? 0);
  if (Number.isFinite(feeRlusd) && feeRlusd > 0 && !existingEvent?.feeApplied) {
    await walletDb.collection(WALLET_FEE_TOTALS_COLLECTION).updateOne(
      { address: payment.address },
      {
        $inc: { totalConversionFeesRlusd: feeRlusd },
        $set: { updatedAt: now },
        $setOnInsert: { address: payment.address, createdAt: now },
      },
      { upsert: true }
    );
    feeApplied = true;
  }

  await eventsCollection.updateOne(
    { eventId },
    { $set: { applied: true, ...(feeApplied ? { feeApplied: true } : {}), updatedAt: now } }
  );
}

async function applyIncomingRlusdAllocation({ walletDb, payment }) {
  if (!walletDb || !payment) return;
  if (payment.direction !== 'receive') return;
  if (String(payment.currencyCode || '').toUpperCase() !== 'RLUSD') return;

  const value = Number(payment?.value ?? 0);
  if (!Number.isFinite(value) || value <= 0) return;

  const meta = extractXcannesPaymentMeta(payment?.memos);
  const targetCurrencyCode = normalizeCurrencyCode(meta?.targetCurrencyCode || '');
  if (!targetCurrencyCode) return;
  if (targetCurrencyCode === 'RLUSD' || targetCurrencyCode === 'XRP' || targetCurrencyCode === 'XCS') return;

  const linesCollection = walletDb.collection(WALLET_CURRENCY_LINES_COLLECTION);
  const existingLine = await linesCollection.findOne(
    { address: payment.address, currencyCode: targetCurrencyCode },
    { projection: { allocatedRlusd: 1, active: 1 } }
  );
  if (!isActiveLine(existingLine)) {
    await recordPendingAllocation({
      walletDb,
      payment,
      targetCurrencyCode,
      meta,
    });
    return;
  }

  const movementId = `XRPLPAY:${payment.txHash}:${targetCurrencyCode}`;
  const now = new Date();
  const createdAt = payment?.createdAt ? new Date(payment.createdAt) : now;

  // Idempotence: movementId is unique (see mongo indexes).
  try {
    await walletDb.collection(WALLET_MOVEMENTS_COLLECTION).insertOne({
      movementId,
      address: payment.address,
      kind: 'PAYMENT_IN',
      fromCurrencyCode: 'RLUSD',
      toCurrencyCode: targetCurrencyCode,
      currencyCodes: Array.from(new Set(['RLUSD', targetCurrencyCode])),
      amountRlusd: value,
      fxRate: Number.isFinite(meta?.fxRate) ? meta.fxRate : null,
      fxSource: meta?.fxSource || null,
      note: meta?.note || null,
      txHash: payment.txHash,
      createdAt: Number.isFinite(createdAt.getTime()) ? createdAt : now,
    });
  } catch (error) {
    if (error?.code === 11000) return; // already applied
    console.warn('⚠️ XRPL allocation movement insert failed', error?.message || error);
    return;
  }

  const existing = existingLine;
  const current = Number.parseFloat(existing?.allocatedRlusd ?? 0);
  const safeCurrent = Number.isFinite(current) ? current : 0;
  const nextAllocated = safeCurrent + value;

  await linesCollection.updateOne(
    { address: payment.address, currencyCode: targetCurrencyCode },
    {
      $set: {
        address: payment.address,
        currencyCode: targetCurrencyCode,
        allocatedRlusd: nextAllocated,
        fxRate: Number.isFinite(meta?.fxRate) ? meta.fxRate : null,
        fxSource: meta?.fxSource || null,
        updatedAt: now,
      },
      $setOnInsert: { createdAt: now },
    },
    { upsert: true }
  );
}

async function applyOutgoingRlusdDebit({ walletDb, payment }) {
  if (!walletDb || !payment) return;
  if (payment.direction !== 'send') return;
  if (String(payment.currencyCode || '').toUpperCase() !== 'RLUSD') return;
  if (findXcannesMemoByType(payment?.memos, 'conversion')) return;

  const value = Number(payment?.value ?? 0);
  if (!Number.isFinite(value) || value <= 0) return;

  const movementId = `XRPLPAY_OUT:${payment.txHash}`;
  const movementsCollection = walletDb.collection(WALLET_MOVEMENTS_COLLECTION);

  const existingMovement = await movementsCollection.findOne({ movementId });
  if (existingMovement) return; // idempotent

  const meta = extractXcannesPaymentMeta(payment?.memos);
  const targetCurrencyCode = String(meta?.targetCurrencyCode || '').trim().toUpperCase();

  const linesCollection = walletDb.collection(WALLET_CURRENCY_LINES_COLLECTION);

  let chosen = null;
  if (targetCurrencyCode) {
    const line = await linesCollection.findOne(
      { address: payment.address, currencyCode: targetCurrencyCode, active: { $ne: false } },
      { projection: { allocatedRlusd: 1, currencyCode: 1, active: 1 } }
    );
    const allocated = Number.parseFloat(line?.allocatedRlusd ?? 0);
    if (isActiveLine(line) && Number.isFinite(allocated) && allocated > 0) {
      chosen = { currencyCode: targetCurrencyCode, allocatedRlusd: allocated };
    }
  }

  if (!chosen) {
    const largest = await linesCollection
      .find({ address: payment.address, allocatedRlusd: { $gt: 0 }, active: { $ne: false } })
      .project({ currencyCode: 1, allocatedRlusd: 1 })
      .sort({ allocatedRlusd: -1, currencyCode: 1 })
      .limit(1)
      .next();
    if (largest) {
      const allocated = Number.parseFloat(largest?.allocatedRlusd ?? 0);
      if (Number.isFinite(allocated) && allocated > 0) {
        chosen = { currencyCode: largest.currencyCode, allocatedRlusd: allocated };
      }
    }
  }

  if (!chosen) return;

  const portion = Math.min(value, chosen.allocatedRlusd);
  if (!Number.isFinite(portion) || portion <= 0) return;

  const now = new Date();
  const createdAt = payment?.createdAt ? new Date(payment.createdAt) : now;
  const safeCreatedAt = Number.isFinite(createdAt?.getTime?.()) ? createdAt : now;

  const updateResult = await linesCollection.updateOne(
    {
      address: payment.address,
      currencyCode: chosen.currencyCode,
      allocatedRlusd: { $gte: portion },
    },
    {
      $inc: { allocatedRlusd: -portion },
      $set: { updatedAt: now },
    }
  );

  if (!updateResult?.matchedCount) return;

  try {
    await movementsCollection.insertOne({
      movementId,
      address: payment.address,
      kind: 'PAYMENT_OUT',
      fromCurrencyCode: chosen.currencyCode,
      toCurrencyCode: 'RLUSD',
      currencyCodes: Array.from(new Set([chosen.currencyCode, 'RLUSD'])),
      amountRlusd: portion,
      txHash: payment.txHash,
      createdAt: safeCreatedAt,
    });
  } catch (error) {
    if (error?.code !== 11000) {
      console.warn('⚠️ XRPL allocation movement insert failed (outgoing)', error?.message || error);
    }
  }
}

async function syncAddressPayments({ walletDb, address }) {
  const state = await loadSyncState(walletDb, address);
  const lastLedgerIndex = Number.parseInt(state?.lastLedgerIndex, 10);

  let marker = undefined;
  let processed = 0;
  let inserted = 0;
  let newestLedgerIndex = Number.isFinite(lastLedgerIndex) ? lastLedgerIndex : null;

  const incremental = Number.isFinite(lastLedgerIndex) && lastLedgerIndex > 0;

  if (!incremental) {
    const response = await xrplRequestOnServer(XRPL_NETWORK, {
      command: 'account_tx',
      account: address,
      ledger_index_min: -1,
      ledger_index_max: -1,
      limit: Math.min(Math.max(INITIAL_LIMIT, 1), 400),
      binary: false,
      forward: false,
    });

    const entries = response?.result?.transactions || [];
    for (const entry of entries) {
      const parsed = parsePaymentForAddress(entry, address);
      if (!parsed) continue;
      if (!parsed.validated) continue;
      if (!parsed.txHash) continue;
      if (!shouldTrackPayment(parsed, { rlusdIssuer: RLUSD_ISSUER, xcsIssuer: XCS_ISSUER })) continue;

      const upserted = await upsertPayment(walletDb, {
        address,
        txHash: parsed.txHash,
        ledgerIndex: parsed.ledgerIndex,
        createdAt: parsed.createdAt || new Date(),
        direction: parsed.direction,
        counterparty: parsed.counterparty,
        currencyCode: parsed.currencyCode,
        issuer: parsed.issuer,
        value: parsed.value,
        feeDrops: parsed.feeDrops,
        memos: parsed.memos,
        raw: {
          account: parsed.account,
          destination: parsed.destination,
          deliveredAmount: parsed.deliveredAmountRaw,
        },
      });

      if (upserted?.inserted) {
        inserted += 1;
        const paymentRecord = {
          address,
          txHash: parsed.txHash,
          ledgerIndex: parsed.ledgerIndex,
          createdAt: parsed.createdAt || new Date(),
          direction: parsed.direction,
          account: parsed.account,
          destination: parsed.destination,
          currencyCode: parsed.currencyCode,
          issuer: parsed.issuer,
          value: parsed.value,
          memos: parsed.memos,
        };
        await applyWalletLabelFromMemo({ walletDb, payment: paymentRecord });
        await applyCurrencyLineFromMemo({ walletDb, payment: paymentRecord });
        await applyConversionFromMemo({ walletDb, payment: paymentRecord });
        await applyIncomingRlusdAllocation({ walletDb, payment: paymentRecord });
        await applyOutgoingRlusdDebit({ walletDb, payment: paymentRecord });
      }
      processed += 1;
      if (Number.isFinite(parsed.ledgerIndex)) {
        newestLedgerIndex = Math.max(newestLedgerIndex || 0, parsed.ledgerIndex);
      }
    }

    if (Number.isFinite(newestLedgerIndex) && newestLedgerIndex > 0) {
      await saveSyncState(walletDb, address, { lastLedgerIndex: newestLedgerIndex });
    }

    return { mode: 'initial', processed, inserted, lastLedgerIndex: newestLedgerIndex };
  }

  let page = 0;
  while (page < MAX_PAGES_PER_ADDRESS) {
    const response = await xrplRequestOnServer(XRPL_NETWORK, {
      command: 'account_tx',
      account: address,
      ledger_index_min: lastLedgerIndex + 1,
      ledger_index_max: -1,
      limit: Math.min(Math.max(PAGE_LIMIT, 1), 400),
      marker,
      binary: false,
      forward: true,
    });

    const entries = response?.result?.transactions || [];
    marker = response?.result?.marker;

    if (entries.length === 0) break;

    for (const entry of entries) {
      const parsed = parsePaymentForAddress(entry, address);
      if (!parsed) continue;
      if (!parsed.validated) continue;
      if (!parsed.txHash) continue;
      if (!shouldTrackPayment(parsed, { rlusdIssuer: RLUSD_ISSUER, xcsIssuer: XCS_ISSUER })) continue;

      const upserted = await upsertPayment(walletDb, {
        address,
        txHash: parsed.txHash,
        ledgerIndex: parsed.ledgerIndex,
        createdAt: parsed.createdAt || new Date(),
        direction: parsed.direction,
        counterparty: parsed.counterparty,
        currencyCode: parsed.currencyCode,
        issuer: parsed.issuer,
        value: parsed.value,
        feeDrops: parsed.feeDrops,
        memos: parsed.memos,
        raw: {
          account: parsed.account,
          destination: parsed.destination,
          deliveredAmount: parsed.deliveredAmountRaw,
        },
      });
      if (upserted?.inserted) {
        inserted += 1;
        const paymentRecord = {
          address,
          txHash: parsed.txHash,
          ledgerIndex: parsed.ledgerIndex,
          createdAt: parsed.createdAt || new Date(),
          direction: parsed.direction,
          account: parsed.account,
          destination: parsed.destination,
          currencyCode: parsed.currencyCode,
          issuer: parsed.issuer,
          value: parsed.value,
          memos: parsed.memos,
        };
        await applyWalletLabelFromMemo({ walletDb, payment: paymentRecord });
        await applyCurrencyLineFromMemo({ walletDb, payment: paymentRecord });
        await applyConversionFromMemo({ walletDb, payment: paymentRecord });
        await applyIncomingRlusdAllocation({ walletDb, payment: paymentRecord });
        await applyOutgoingRlusdDebit({ walletDb, payment: paymentRecord });
      }
      processed += 1;
      if (Number.isFinite(parsed.ledgerIndex)) {
        newestLedgerIndex = Math.max(newestLedgerIndex || 0, parsed.ledgerIndex);
      }
    }

    page += 1;
    if (!marker) break;
  }

  if (Number.isFinite(newestLedgerIndex) && newestLedgerIndex > lastLedgerIndex) {
    await saveSyncState(walletDb, address, { lastLedgerIndex: newestLedgerIndex });
  }

  return { mode: 'incremental', processed, inserted, lastLedgerIndex: newestLedgerIndex };
}

async function runOnce() {
  const walletDb = await mongoClient.connectWallet();
  if (!walletDb) {
    console.warn('⚠️ XRPL Payment Sync: wallet DB unavailable');
    return;
  }

  const addresses = await listTrackedAddresses(walletDb);
  if (addresses.length === 0) {
    console.log('ℹ️ XRPL Payment Sync: no tracked addresses yet');
    return;
  }

  for (const address of addresses) {
    try {
      const result = await syncAddressPayments({ walletDb, address });
      console.log(
        `✅ XRPL Payment Sync [${address.slice(0, 8)}...${address.slice(-6)}] mode=${result.mode} processed=${result.processed} inserted=${result.inserted} lastLedger=${result.lastLedgerIndex}`
      );
    } catch (error) {
      console.error(`❌ XRPL Payment Sync failed for ${address}`, error?.message || error);
    }
    await sleep(150);
  }
}

async function main() {
  const interval = Number.isFinite(SYNC_INTERVAL_MS) && SYNC_INTERVAL_MS > 1000 ? SYNC_INTERVAL_MS : 60000;

  console.log('🚀 XRPL Payment Sync Worker starting');
  console.log(`- XRPL_NETWORK=${XRPL_NETWORK}`);
  console.log(`- intervalMs=${interval}`);
  console.log(`- maxAddressesPerRun=${MAX_ADDRESSES_PER_RUN}`);

  // Run immediately, then on interval.
  // eslint-disable-next-line no-constant-condition
  while (true) {
    const startedAt = Date.now();
    try {
      await runOnce();
    } catch (error) {
      console.error('❌ XRPL Payment Sync run failed', error?.message || error);
    }
    const elapsed = Date.now() - startedAt;
    const wait = Math.max(1000, interval - elapsed);
    await sleep(wait);
  }
}

process.on('SIGINT', () => process.exit(0));
process.on('SIGTERM', () => process.exit(0));

main().catch((error) => {
  console.error('❌ XRPL Payment Sync fatal error', error);
  process.exit(1);
});
