require('dotenv').config({ path: require('path').resolve(__dirname, '../.env') });

const { Client: XrplClient } = require('xrpl');
const { mongoClient } = require('../utils/mongoClient');

const {
  parsePaymentForAddress,
  shouldTrackPayment,
} = require('./xrplPayments');

const XRPL_NETWORK = process.env.XRPL_NETWORK || 'wss://xrplcluster.com';
const RLUSD_ISSUER = process.env.RLUSD_ISSUER || 'rMxCKbEDwqr76QuheSUMdEGf4B9xJ8m5De';
const XCS_ISSUER = (process.env.XCS_ISSUER || '').trim() || null;

const SYNC_INTERVAL_MS = Number.parseInt(process.env.XRPL_PAYMENT_SYNC_INTERVAL_MS || '60000', 10);
const MAX_ADDRESSES_PER_RUN = Number.parseInt(process.env.XRPL_PAYMENT_SYNC_MAX_ADDRESSES || '50', 10);
const MAX_PAGES_PER_ADDRESS = Number.parseInt(process.env.XRPL_PAYMENT_SYNC_MAX_PAGES || '10', 10);
const PAGE_LIMIT = Number.parseInt(process.env.XRPL_PAYMENT_SYNC_PAGE_LIMIT || '200', 10);
const INITIAL_LIMIT = Number.parseInt(process.env.XRPL_PAYMENT_SYNC_INITIAL_LIMIT || '200', 10);

const WALLET_ADDRESSES_COLLECTION = 'wallet_addresses';
const WALLET_XRPL_PAYMENTS_COLLECTION = 'wallet_xrpl_payments';
const WALLET_XRPL_SYNC_STATE_COLLECTION = 'wallet_xrpl_sync_state';
const WALLET_CURRENCY_LINES_COLLECTION = 'wallet_currency_lines';
const WALLET_MOVEMENTS_COLLECTION = 'wallet_movements';
const WALLET_PENDING_ALLOCATIONS_COLLECTION = 'wallet_pending_allocations';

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

async function listTrackedAddresses(walletDb) {
  const collectionNames = [
    'wallet_currency_lines',
    'wallet_lines',
    'wallet_movements',
    WALLET_ADDRESSES_COLLECTION,
  ];
  const distincts = await Promise.all(
    collectionNames.map(async (name) => {
      try {
        return await walletDb.collection(name).distinct('address');
      } catch {
        return [];
      }
    })
  );

  const fromEnv = (process.env.XRPL_SYNC_ADDRESSES || '')
    .split(',')
    .map((a) => a.trim())
    .filter(Boolean);

  return uniqStrings([...distincts, fromEnv]).slice(0, Math.max(1, MAX_ADDRESSES_PER_RUN));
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

function extractXcannesPaymentMeta(memos) {
  const list = Array.isArray(memos) ? memos : [];
  for (const entry of list) {
    const memo = entry?.Memo || entry?.memo || null;
    if (!memo) continue;
    const text = decodeMemoDataHex(memo.MemoData) || '';
    if (!text) continue;

    const trimmed = text.trim();
    if (!trimmed) continue;

    if (trimmed.startsWith('{') && trimmed.endsWith('}')) {
      try {
        const parsed = JSON.parse(trimmed);
        if (!parsed) continue;
        const markerRaw = parsed?.xcannes ?? parsed?.xc ?? parsed?.schema ?? parsed?.kind ?? '';
        const marker = String(markerRaw).toLowerCase();
        const isXcannesPayReq =
          marker.includes('xcannes') || marker.includes('payreq') || Boolean(parsed?.targetCurrency) || Boolean(parsed?.targetCurrencyCode);
        if (!isXcannesPayReq) continue;

        const targetCurrencyCode = String(
          parsed?.targetCurrencyCode ||
            parsed?.targetCurrency ||
            parsed?.currency ||
            parsed?.t ||
            ''
        )
          .trim()
          .toUpperCase();
        if (!targetCurrencyCode) continue;

        const fxRate = parsed?.fxRate != null ? Number(parsed.fxRate) : null;
        const fxSource = parsed?.fxSource != null ? String(parsed.fxSource) : null;
        const note = parsed?.note != null ? String(parsed.note) : null;
        const displayAmountRaw =
          parsed?.displayAmount ??
          parsed?.display_amount ??
          parsed?.display ??
          parsed?.amount ??
          null;
        const displayAmount = displayAmountRaw != null ? Number(displayAmountRaw) : null;
        const displayCurrencyCode = String(
          parsed?.displayCurrencyCode ||
            parsed?.displayCurrency ||
            parsed?.display_currency ||
            targetCurrencyCode ||
            ''
        )
          .trim()
          .toUpperCase();
        return {
          targetCurrencyCode,
          fxRate,
          fxSource,
          note,
          displayAmount,
          displayCurrencyCode,
        };
      } catch {
        continue;
      }
    }
  }
  return null;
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

async function applyIncomingRlusdAllocation({ walletDb, payment }) {
  if (!walletDb || !payment) return;
  if (payment.direction !== 'receive') return;
  if (String(payment.currencyCode || '').toUpperCase() !== 'RLUSD') return;

  const value = Number(payment?.value ?? 0);
  if (!Number.isFinite(value) || value <= 0) return;

  const meta = extractXcannesPaymentMeta(payment?.memos);
  const targetCurrencyCode = String(meta?.targetCurrencyCode || '').trim().toUpperCase();
  if (!targetCurrencyCode) return;
  if (targetCurrencyCode === 'RLUSD' || targetCurrencyCode === 'XRP' || targetCurrencyCode === 'XCS') return;

  const linesCollection = walletDb.collection(WALLET_CURRENCY_LINES_COLLECTION);
  const existingLine = await linesCollection.findOne(
    { address: payment.address, currencyCode: targetCurrencyCode },
    { projection: { allocatedRlusd: 1 } }
  );
  if (!existingLine) {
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
      { address: payment.address, currencyCode: targetCurrencyCode },
      { projection: { allocatedRlusd: 1, currencyCode: 1 } }
    );
    const allocated = Number.parseFloat(line?.allocatedRlusd ?? 0);
    if (line && Number.isFinite(allocated) && allocated > 0) {
      chosen = { currencyCode: targetCurrencyCode, allocatedRlusd: allocated };
    }
  }

  if (!chosen) {
    const largest = await linesCollection
      .find({ address: payment.address, allocatedRlusd: { $gt: 0 } })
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

async function syncAddressPayments({ client, walletDb, address }) {
  const state = await loadSyncState(walletDb, address);
  const lastLedgerIndex = Number.parseInt(state?.lastLedgerIndex, 10);

  let marker = undefined;
  let processed = 0;
  let inserted = 0;
  let newestLedgerIndex = Number.isFinite(lastLedgerIndex) ? lastLedgerIndex : null;

  const incremental = Number.isFinite(lastLedgerIndex) && lastLedgerIndex > 0;

  if (!incremental) {
    const response = await client.request({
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
          createdAt: parsed.createdAt || new Date(),
          direction: parsed.direction,
          currencyCode: parsed.currencyCode,
          issuer: parsed.issuer,
          value: parsed.value,
          memos: parsed.memos,
        };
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
    const response = await client.request({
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
          createdAt: parsed.createdAt || new Date(),
          direction: parsed.direction,
          currencyCode: parsed.currencyCode,
          issuer: parsed.issuer,
          value: parsed.value,
          memos: parsed.memos,
        };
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

  const client = new XrplClient(XRPL_NETWORK);
  await client.connect();
  try {
    for (const address of addresses) {
      try {
        const result = await syncAddressPayments({ client, walletDb, address });
        console.log(
          `✅ XRPL Payment Sync [${address.slice(0, 8)}...${address.slice(-6)}] mode=${result.mode} processed=${result.processed} inserted=${result.inserted} lastLedger=${result.lastLedgerIndex}`
        );
      } catch (error) {
        console.error(`❌ XRPL Payment Sync failed for ${address}`, error?.message || error);
      }
      await sleep(150);
    }
  } finally {
    if (client.isConnected()) {
      await client.disconnect();
    }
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
