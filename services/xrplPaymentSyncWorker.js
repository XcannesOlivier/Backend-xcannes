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

const WALLET_XRPL_PAYMENTS_COLLECTION = 'wallet_xrpl_payments';
const WALLET_XRPL_SYNC_STATE_COLLECTION = 'wallet_xrpl_sync_state';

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
  const collectionNames = ['wallet_currency_lines', 'wallet_lines', 'wallet_movements'];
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
  await collection.updateOne(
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

      await upsertPayment(walletDb, {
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
      inserted += 1;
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

      await upsertPayment(walletDb, {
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

      inserted += 1;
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

