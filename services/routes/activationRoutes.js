/**
 * activationRoutes.js — Express Router for wallet activation endpoint:
 *   POST /prepare-activation
 *
 * Handles 3 cases:
 *   1. No RLUSD trustline → returns TrustSet txjson + wallet_label memo
 *   2. Trustline exists but no label → returns self-payment txjson + wallet_label memo
 *   3. Already configured → returns current status
 *
 * Mounted at /wallet in apiServer.js
 */

const express = require('express');
const router = express.Router();

const {
  XCANNES_MEMO_TYPE,
  XCANNES_MEMO_FORMAT_ZLIB,
  buildWalletLabelMemo,
} = require('../../utils/xcannesMemoSchemas');
const zlib = require('zlib');

const { xrplRequest } = require('../xrplClient');
const {
  rateLimiters,
  RLUSD_ISSUER,
  WALLET_HISTORY_MONTHS,
  isValidXrplAddress,
  normalizeCurrencyCode,
  collectRlusdMemoTransactions,
  collectRlusdMemoTransactionsFull,
  replayWalletTransactions,
  computeDateMonthsAgo,
} = require('./walletHelpers');

const { decodeXrplCurrencyHex, encodeXrplCurrencyCode } = require('../../utils/currency');

// Minimum self-payment amount to inscribe the memo on-chain
const FINALIZE_RLUSD_AMOUNT = '0.001';

// ─── Helpers ─────────────────────────────────────────────────────────────────

/**
 * Encode a string to uppercase hex (XRPL memo field encoding).
 * @param {string} str
 * @returns {string}
 */
function stringToHex(str) {
  return Buffer.from(str, 'utf8').toString('hex').toUpperCase();
}

/**
 * Build the Memos array for a wallet_label memo.
 * Uses zlib deflate compression for on-chain privacy.
 * @param {{ label: string, defaultCurrency?: string }} data
 * @returns {Array|null} XRPL Memos array or null if build fails
 */
function buildWalletLabelMemos(data) {
  const payload = buildWalletLabelMemo(data);
  if (!payload) return null;

  const json = JSON.stringify(payload);
  const compressed = zlib.deflateSync(Buffer.from(json, 'utf8'));

  return [
    {
      Memo: {
        MemoType: stringToHex(XCANNES_MEMO_TYPE),
        MemoFormat: stringToHex(XCANNES_MEMO_FORMAT_ZLIB),
        MemoData: compressed.toString('hex').toUpperCase(),
      },
    },
  ];
}

/**
 * Check if RLUSD trustline exists in account_lines.
 * @param {Array} lines - account_lines result
 * @returns {{ exists: boolean, balance: number }}
 */
function checkRlusdTrustline(lines) {
  const entries = Array.isArray(lines) ? lines : [];
  for (const line of entries) {
    const issuer = String(line?.account || '').trim();
    if (issuer !== RLUSD_ISSUER) continue;
    const currency = decodeXrplCurrencyHex(line?.currency);
    if (currency !== 'RLUSD') continue;
    const balance = Number.parseFloat(line?.balance || '0');
    return {
      exists: true,
      balance: Number.isFinite(balance) ? balance : 0,
    };
  }
  return { exists: false, balance: 0 };
}

/**
 * Replay on-chain memos to check if wallet_label already exists.
 * @param {string} address
 * @returns {Promise<{ label: string|null, defaultCurrency: string|null }>}
 */
async function checkExistingLabel(address) {
  const sinceDate = computeDateMonthsAgo(WALLET_HISTORY_MONTHS);
  const { collected } = await collectRlusdMemoTransactions({
    address,
    sinceDate,
    fallbackLimit: 200,
    fallbackMaxPages: 5,
  });

  let state = replayWalletTransactions(collected);

  // If no label found in recent history, try full replay
  if (!state?.walletLabel) {
    const full = await collectRlusdMemoTransactionsFull({ address });
    state = replayWalletTransactions(full?.collected || []);
  }

  return {
    label: state?.walletLabel || null,
    defaultCurrency: state?.defaultCurrency || null,
  };
}

// ── POST /wallet/prepare-activation ──────────────────────────────────────────

router.post('/prepare-activation', rateLimiters.activation, async (req, res) => {
  const { address, label, defaultCurrency } = req.body || {};

  // ── Validate address ────────────────────────────────────────────────────
  if (!address) {
    return res.status(400).json({ error: 'Missing address parameter' });
  }
  if (!isValidXrplAddress(address)) {
    return res.status(400).json({ error: 'Invalid XRPL address format' });
  }

  // ── Validate label ──────────────────────────────────────────────────────
  if (!label || typeof label !== 'string') {
    return res.status(400).json({ error: 'Missing label parameter' });
  }
  const trimmedLabel = label.trim();
  if (!trimmedLabel) {
    return res.status(400).json({ error: 'Label cannot be empty' });
  }

  // ── Validate defaultCurrency (optional) ─────────────────────────────────
  const normalizedCurrency = defaultCurrency
    ? normalizeCurrencyCode(defaultCurrency)
    : null;
  if (defaultCurrency && !normalizedCurrency) {
    return res.status(400).json({ error: 'Invalid defaultCurrency format' });
  }

  // ── Build the memo payload (validate early) ─────────────────────────────
  const memoData = { label: trimmedLabel };
  if (normalizedCurrency) memoData.defaultCurrency = normalizedCurrency;

  const memos = buildWalletLabelMemos(memoData);
  if (!memos) {
    return res.status(400).json({
      error: 'Invalid label format',
      details: 'Label must be 1-2 words, letters only, max 7 characters per word',
    });
  }

  try {
    // ── 1. Check if account is activated on XRPL ───────────────────────
    let accountData;
    try {
      const accountInfo = await xrplRequest({
        command: 'account_info',
        account: address,
        ledger_index: 'validated',
      });
      accountData = accountInfo?.result?.account_data;
    } catch (error) {
      if (error?.data?.error === 'actNotFound') {
        return res.status(404).json({
          error: 'Account not found',
          message: 'This XRPL address is not activated. Fund it with at least 1 XRP first.',
        });
      }
      throw error;
    }

    // ── 2. Check RLUSD trustline ──────────────────────────────────────
    const accountLines = await xrplRequest({
      command: 'account_lines',
      account: address,
      ledger_index: 'validated',
    });
    const trustline = checkRlusdTrustline(accountLines?.result?.lines);

    // ── 3. Get current sequence for the transaction ───────────────────
    const sequence = accountData?.Sequence;
    if (!Number.isFinite(sequence)) {
      return res.status(500).json({ error: 'Unable to read account sequence' });
    }

    // ── CASE 1: No RLUSD trustline → TrustSet ────────────────────────
    if (!trustline.exists) {
      const txjson = {
        TransactionType: 'TrustSet',
        Account: address,
        LimitAmount: {
          currency: encodeXrplCurrencyCode('RLUSD'),
          issuer: RLUSD_ISSUER,
          value: '1000000000',
        },
        Memos: memos,
        Fee: '12',
        Sequence: sequence,
      };

      return res.json({
        status: 'action_required',
        action: 'trustset',
        message: 'RLUSD trustline not found. Sign this TrustSet transaction to activate your wallet.',
        txjson,
        label: trimmedLabel,
        defaultCurrency: normalizedCurrency || null,
        rlusdTrustline: false,
        rlusdBalance: 0,
      });
    }

    // ── CASE 2 & 3: Trustline exists — check label ───────────────────
    const existing = await checkExistingLabel(address);

    if (existing.label) {
      // ── CASE 3: Already configured ──────────────────────────────────
      return res.json({
        status: 'ready',
        action: null,
        message: 'Wallet is already configured with a label and preferred currency.',
        label: existing.label,
        defaultCurrency: existing.defaultCurrency || null,
        rlusdTrustline: true,
        rlusdBalance: trustline.balance,
      });
    }

    // ── CASE 2: Trustline exists but no label → self-payment ──────────
    //
    // The wallet was activated elsewhere (e.g., Xaman, XRPL explorer).
    // We inscribe the label via a micro self-payment of RLUSD.
    // The self-payment is net-neutral (same Account & Destination).
    //
    if (trustline.balance <= 0) {
      return res.status(409).json({
        status: 'action_required',
        action: 'fund_rlusd',
        error: 'Trustline exists but RLUSD balance is zero',
        message: 'You need RLUSD in your wallet to finalize the configuration. Buy or receive RLUSD first.',
        rlusdTrustline: true,
        rlusdBalance: 0,
      });
    }

    const txjson = {
      TransactionType: 'Payment',
      Account: address,
      Destination: address,
      Amount: {
        currency: encodeXrplCurrencyCode('RLUSD'),
        issuer: RLUSD_ISSUER,
        value: FINALIZE_RLUSD_AMOUNT,
      },
      Memos: memos,
      Fee: '12',
      Sequence: sequence,
    };

    return res.json({
      status: 'action_required',
      action: 'finalize',
      reason: 'missing_label',
      message: 'Trustline found but no Xcannes label detected. Sign this micro-transaction to register your wallet name and preferred currency.',
      txjson,
      label: trimmedLabel,
      defaultCurrency: normalizedCurrency || null,
      rlusdTrustline: true,
      rlusdBalance: trustline.balance,
    });
  } catch (error) {
    console.error('❌ wallet/prepare-activation failed', error);
    res.status(500).json({ error: 'Failed to prepare wallet activation' });
  }
});

module.exports = router;
