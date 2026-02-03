const XRPL_EPOCH_OFFSET_SECONDS = 946684800; // 2000-01-01T00:00:00Z - Unix epoch

function normalizeCurrencyCode(code) {
  return String(code || '').trim().toUpperCase();
}

function normalizeXrplCurrency(currency) {
  const value = String(currency || '').trim().toUpperCase();
  if (!value) return '';
  if (value.length === 40 && /^[0-9A-F]{40}$/.test(value)) {
    try {
      const ascii = Buffer.from(value, 'hex')
        .toString('ascii')
        .replace(/\0+$/g, '')
        .trim();
      return normalizeCurrencyCode(ascii);
    } catch {
      return value;
    }
  }
  return value;
}

function xrplDateToJsDate(xrplDate) {
  if (xrplDate == null || xrplDate === '') return null;
  if (typeof xrplDate === 'string') {
    const trimmed = xrplDate.trim();
    if (!trimmed) return null;
    const iso = new Date(trimmed);
    if (Number.isFinite(iso.getTime())) return iso;
  }
  const seconds = Number.parseInt(xrplDate, 10);
  if (!Number.isFinite(seconds)) return null;
  const unixSeconds = seconds + XRPL_EPOCH_OFFSET_SECONDS;
  const date = new Date(unixSeconds * 1000);
  return Number.isFinite(date.getTime()) ? date : null;
}

function getDeliveredAmountFromMeta(meta, fallbackAmount) {
  if (!meta) return fallbackAmount ?? null;
  return meta.delivered_amount ?? meta.DeliveredAmount ?? fallbackAmount ?? null;
}

function parseXrplAmount(amount) {
  if (amount == null) return null;
  if (typeof amount === 'string') {
    const drops = Number.parseFloat(amount);
    if (!Number.isFinite(drops)) return null;
    return {
      currencyCode: 'XRP',
      issuer: null,
      value: drops / 1_000_000,
      raw: amount,
    };
  }
  if (typeof amount === 'object') {
    const currencyCode = normalizeXrplCurrency(amount.currency);
    const issuer = String(amount.issuer || '').trim() || null;
    const value = Number.parseFloat(amount.value);
    if (!currencyCode || !Number.isFinite(value)) return null;
    return {
      currencyCode,
      issuer,
      value,
      raw: amount,
    };
  }
  return null;
}

function parsePaymentForAddress(accountTxEntry, address) {
  const entry = accountTxEntry || {};
  const tx = entry.tx || entry.tx_json || {};
  const meta = entry.meta || null;

  if (tx.TransactionType !== 'Payment') return null;
  if (!tx.Account || !tx.Destination) return null;

  const account = String(tx.Account || '').trim();
  const destination = String(tx.Destination || '').trim();
  const target = String(address || '').trim();

  let direction = null;
  let counterparty = null;
  if (account === target) {
    direction = 'send';
    counterparty = destination;
  } else if (destination === target) {
    direction = 'receive';
    counterparty = account;
  } else {
    return null;
  }

  const result = String(meta?.TransactionResult || '').trim();
  if (result && result !== 'tesSUCCESS') {
    return null;
  }

  const deliveredRaw = getDeliveredAmountFromMeta(meta, tx.Amount);
  const amount = parseXrplAmount(deliveredRaw);
  if (!amount) return null;

  const txHash = String(tx.hash || entry?.hash || entry?.tx_hash || '').trim();
  const ledgerIndex = Number.parseInt(tx.ledger_index, 10);
  const destinationTagRaw = tx.DestinationTag != null ? Number(tx.DestinationTag) : null;
  const destinationTag = Number.isFinite(destinationTagRaw) ? destinationTagRaw : null;

  const createdAt = xrplDateToJsDate(tx.date) || null;

  const validated = entry?.validated === false ? false : true;

  return {
    txHash,
    ledgerIndex: Number.isFinite(ledgerIndex) ? ledgerIndex : null,
    validated,
    createdAt,
    direction,
    counterparty,
    account,
    destination,
    destinationTag,
    currencyCode: amount.currencyCode,
    issuer: amount.issuer,
    value: amount.value,
    deliveredAmountRaw: amount.raw,
    feeDrops: tx.Fee != null ? String(tx.Fee) : null,
    memos: Array.isArray(tx.Memos) ? tx.Memos : [],
  };
}

function shouldTrackPayment(payment, { rlusdIssuer, xcsIssuer } = {}) {
  const currencyCode = normalizeCurrencyCode(payment?.currencyCode);
  if (!currencyCode) return false;

  if (currencyCode === 'XRP') return true;

  if (currencyCode === 'RLUSD') {
    const issuer = String(payment?.issuer || '').trim();
    return Boolean(rlusdIssuer) ? issuer === rlusdIssuer : Boolean(issuer);
  }

  if (currencyCode === 'XCS') {
    const issuer = String(payment?.issuer || '').trim();
    return xcsIssuer ? issuer === xcsIssuer : Boolean(issuer);
  }

  return false;
}

module.exports = {
  normalizeXrplCurrency,
  xrplDateToJsDate,
  parsePaymentForAddress,
  shouldTrackPayment,
};
