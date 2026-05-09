const { RLUSD_ISSUER } = require('./walletConstants');
const { decodeXrplCurrencyHex } = require('../../utils/currency');

function getRlusdTrustline(lines) {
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

function hasRlusdTrustline(lines) {
  return getRlusdTrustline(lines).exists;
}

module.exports = {
  getRlusdTrustline,
  hasRlusdTrustline,
};
