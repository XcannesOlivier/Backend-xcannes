#!/usr/bin/env node
const { Client } = require('xrpl');
const { parsePaymentForAddress } = require('../../../services/xrplPayments');
const { extractXcannesMemoEntries } = require('../../../services/walletOnchainReplay');

function parseArgs(argv) {
  const args = {};
  for (let i = 0; i < argv.length; i += 1) {
    const raw = argv[i];
    if (!raw.startsWith('-')) continue;
    const isLong = raw.startsWith('--');
    const keyRaw = isLong ? raw.slice(2) : raw.slice(1);
    const [key, inlineValue] = keyRaw.split('=');
    let value = inlineValue;
    if (value == null) {
      const next = argv[i + 1];
      if (next && !next.startsWith('-')) {
        value = next;
        i += 1;
      } else {
        value = true;
      }
    }
    args[key] = value;
  }
  return args;
}

function parseIntSafe(value, fallback) {
  const parsed = Number.parseInt(value, 10);
  return Number.isFinite(parsed) ? parsed : fallback;
}

function parseSinceDate(value) {
  if (!value) return null;
  if (/^\d+$/.test(value)) {
    const parsed = Number.parseInt(value, 10);
    const msValue = value.length <= 10 ? parsed * 1000 : parsed;
    const date = new Date(msValue);
    return Number.isFinite(date.getTime()) ? date : null;
  }
  const date = new Date(value);
  return Number.isFinite(date.getTime()) ? date : null;
}

function formatSummary(summary, { showMemos = false } = {}) {
  const lines = [];
  lines.push(`tx=${summary.txHash} ledger=${summary.ledgerIndex} dir=${summary.direction}`);
  lines.push(`  amount=${summary.value} ${summary.currencyCode} issuer=${summary.issuer || '-'}`);
  lines.push(`  createdAt=${summary.createdAt || 'null'} validated=${summary.validated}`);
  lines.push(`  memos=${summary.memoCount} xcannes=${summary.xcannesMemoCount} types=${summary.xcannesTypes.join(',') || '-'}`);
  lines.push(`  eligible=${summary.eligible} issuerOk=${summary.issuerOk} hasMemo=${summary.hasMemo} moonpayTag=${summary.hasMoonpayTag}`);
  if (showMemos && summary.xcannesEntries.length > 0) {
    summary.xcannesEntries.forEach((entry, idx) => {
      lines.push(`  memo[${idx}] type=${entry.type} payload=${JSON.stringify(entry.payload)}`);
    });
  }
  return lines.join('\n');
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const address = args.address || args.a;
  if (!address) {
    console.error('Usage: node scripts/manual/debug/inspectWalletReplay.js --address r... [--hash HASH] [--limit 200] [--max-pages 3] [--since 2026-02-01] [--show-memos] [--json]');
    process.exit(1);
  }

  const network =
    args.network ||
    process.env.XRPL_WS_URL ||
    process.env.XRPL_NETWORK ||
    'wss://xrplcluster.com';

  const issuer =
    args.issuer ||
    process.env.RLUSD_ISSUER ||
    'rMxCKbEDwqr76QuheSUMdEGf4B9xJ8m5De';

  const limit = parseIntSafe(args.limit, 200);
  const maxPages = parseIntSafe(args['max-pages'] || args.maxPages, 3);
  const hashFilter = args.hash ? String(args.hash).trim().toUpperCase() : null;
  const onlyRlusd = Boolean(args['only-rlusd'] || args.onlyRlusd);
  const showMemos = Boolean(args['show-memos'] || args.showMemos);
  const outputJson = Boolean(args.json);
  const sinceDate = parseSinceDate(args.since);
  if (args.since && !sinceDate) {
    console.error('Invalid --since value. Use ISO date, ms, or seconds.');
    process.exit(1);
  }

  const moonpayTagRaw = process.env.MOONPAY_TAG_RLUSD;
  const moonpayTag = Number.isFinite(Number.parseInt(moonpayTagRaw, 10))
    ? Number.parseInt(moonpayTagRaw, 10)
    : null;

  const client = new Client(network, { connectionTimeout: 10000 });
  await client.connect();

  let marker = args.marker || null;
  if (marker && marker.trim().startsWith('{')) {
    try {
      marker = JSON.parse(marker);
    } catch {
      // keep as string
    }
  }

  let pages = 0;
  let matched = 0;
  let stopEarly = false;

  while (pages < maxPages && !stopEarly) {
    const response = await client.request({
      command: 'account_tx',
      account: address,
      ledger_index_min: -1,
      ledger_index_max: -1,
      limit: Math.min(200, limit),
      marker: marker || undefined,
      binary: false,
      forward: false,
    });

    const entries = Array.isArray(response?.result?.transactions)
      ? response.result.transactions
      : [];
    if (entries.length === 0) break;

    for (const entry of entries) {
      const parsed = parsePaymentForAddress(entry, address);
      if (!parsed) continue;
      if (hashFilter && String(parsed.txHash || '').toUpperCase() !== hashFilter) continue;
      if (onlyRlusd && String(parsed.currencyCode || '').toUpperCase() !== 'RLUSD') continue;
      if (sinceDate && parsed.createdAt && parsed.createdAt < sinceDate) {
        stopEarly = true;
        break;
      }

      const memos = Array.isArray(parsed.memos) ? parsed.memos : [];
      const xcannesEntries = extractXcannesMemoEntries(memos, { allowLegacySchema: true });
      const hasMemo = memos.length > 0;
      const isRlusd = String(parsed.currencyCode || '').toUpperCase() === 'RLUSD';
      const issuerOk = issuer ? String(parsed.issuer || '') === issuer : true;
      const hasMoonpayTag = Number.isFinite(moonpayTag) && parsed.destinationTag === moonpayTag;
      const eligible = isRlusd && issuerOk && (hasMemo || hasMoonpayTag);

      const summary = {
        txHash: parsed.txHash,
        ledgerIndex: parsed.ledgerIndex,
        validated: parsed.validated,
        direction: parsed.direction,
        currencyCode: parsed.currencyCode,
        issuer: parsed.issuer,
        value: parsed.value,
        createdAt: parsed.createdAt ? parsed.createdAt.toISOString() : null,
        memoCount: memos.length,
        xcannesMemoCount: xcannesEntries.length,
        xcannesTypes: xcannesEntries.map((entry) => entry.type),
        xcannesEntries: xcannesEntries.map((entry) => ({
          type: entry.type,
          payload: entry.payload,
          schema: entry.schema,
          version: entry.version,
        })),
        eligible,
        issuerOk,
        hasMemo,
        hasMoonpayTag,
      };

      matched += 1;
      if (outputJson) {
        console.log(JSON.stringify(summary));
      } else {
        console.log(formatSummary(summary, { showMemos }));
      }
    }

    pages += 1;
    marker = response?.result?.marker || null;
    if (!marker) break;
  }

  if (!outputJson) {
    console.log(`\nDone. matched=${matched} pages=${pages} nextMarker=${marker ? 'yes' : 'no'}`);
  }

  await client.disconnect();
}

main().catch((err) => {
  console.error('inspectWalletReplay error:', err?.message || err);
  process.exit(1);
});
