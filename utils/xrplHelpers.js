/**
 * 🔧 XRPL HELPERS - Fonctions utilitaires centralisées
 * 
 * Centralise toutes les fonctions dupliquées pour manipuler les données XRPL
 * - Normalisation des montants
 * - Parsing XRP/IOU
 * - Calcul de prix
 * - Matching de paires
 * - Récupération orderbooks
 * 
 * @module utils/xrplHelpers
 */

const { toCurrencyObject } = require('./currency');
const { connectXRPL } = require('../services/xrplClient');

/**
 * Normalise un montant XRPL (string XRP ou objet IOU)
 * @param {string|object} amount - Montant XRPL
 * @returns {{ code: string, issuer: string|null }|null}
 */
function normalizeAmount(amount) {
  if (!amount) return null;
  if (typeof amount === 'string') return { code: 'XRP', issuer: null };
  return { 
    code: amount.currency || 'XRP', 
    issuer: amount.issuer || null 
  };
}

/**
 * Parse un montant XRPL (XRP drops ou IOU)
 * @param {string|object} amount - Montant XRPL
 * @returns {number} Montant en unités décimales
 */
function parseAmount(amount) {
  if (typeof amount === 'string') {
    // XRP en drops (1 XRP = 1,000,000 drops)
    return parseFloat(amount) / 1_000_000;
  }
  // IOU avec value
  return parseFloat(amount.value || 0);
}

/**
 * Calcule le prix depuis une offre XRPL (TakerPays / TakerGets)
 * @param {object} offer - Offre { TakerGets, TakerPays }
 * @returns {number} Prix (0 si division impossible)
 */
function calculatePrice(offer) {
  const gets = parseAmount(offer.TakerGets);
  const pays = parseAmount(offer.TakerPays);
  
  if (gets === 0 || !Number.isFinite(gets)) {
    return 0;
  }
  
  const price = pays / gets;
  return Number.isFinite(price) ? price : 0;
}

/**
 * 🎯 Calcule le prix ORIENTÉ selon la paire configurée
 * 
 * Pour XRP/RLUSD (base=XRP, counter=RLUSD):
 *   - Prix = combien de RLUSD pour 1 XRP
 * 
 * Si TakerGets=XRP, TakerPays=RLUSD → prix = TakerPays / TakerGets (normal)
 * Si TakerGets=RLUSD, TakerPays=XRP → prix = TakerGets / TakerPays (inversé)
 * 
 * @param {string|object} takerGets - Ce que le taker reçoit
 * @param {string|object} takerPays - Ce que le taker paie
 * @param {object} pair - Paire { base, counter, issuer, counterIssuer }
 * @returns {number} Prix dans le sens de la paire (counter/base)
 */
function calculatePairPrice(takerGets, takerPays, pair) {
  const getsAmount = parseAmount(takerGets);
  const paysAmount = parseAmount(takerPays);
  
  if (getsAmount === 0 || paysAmount === 0) return 0;
  if (!Number.isFinite(getsAmount) || !Number.isFinite(paysAmount)) return 0;

  // Normaliser pour identifier base vs counter
  const getsNorm = normalizeAmount(takerGets);
  const paysNorm = normalizeAmount(takerPays);
  
  const normalizeCurrency = (code) => {
    if (!code) return code;
    if (code.length === 40 && /^[0-9A-F]+$/i.test(code)) {
      try {
        const hex = code.replace(/00+$/, '');
        return Buffer.from(hex, 'hex').toString('utf8').replace(/\0/g, '');
      } catch (e) {
        return code;
      }
    }
    return code;
  };

  const getsCode = normalizeCurrency(getsNorm.code);
  const paysCode = normalizeCurrency(paysNorm.code);

  // Si TakerGets = base de la paire
  if (getsCode === pair.base) {
    // Prix = counter / base = TakerPays / TakerGets
    return paysAmount / getsAmount;
  }
  
  // Si TakerPays = base de la paire
  if (paysCode === pair.base) {
    // Prix = counter / base = TakerGets / TakerPays (inversé)
    return getsAmount / paysAmount;
  }

  // Fallback (ne devrait jamais arriver si matchesPair a validé)
  return paysAmount / getsAmount;
}

/**
 * Vérifie si une transaction XRPL matche une paire de trading
 * @param {string|object} txGets - TakerGets de la transaction
 * @param {string|object} txPays - TakerPays de la transaction
 * @param {object} pair - Paire { base, counter, issuer, counterIssuer }
 * @returns {boolean}
 */
function matchesPair(txGets, txPays, pair) {
  const A = normalizeAmount(txGets);
  const B = normalizeAmount(txPays);
  if (!A || !B) return false;

  const base = { 
    code: pair.base, 
    issuer: pair.base === 'XRP' ? null : pair.issuer 
  };
  const counter = { 
    code: pair.counter, 
    issuer: pair.counter === 'XRP' ? null : pair.counterIssuer 
  };

  // Fonction pour normaliser les currency codes (gérer HEX)
  const normalizeCurrency = (code) => {
    if (!code) return code;
    // Si c'est du HEX (40 caractères), décoder en ASCII
    if (code.length === 40 && /^[0-9A-F]+$/i.test(code)) {
      try {
        const hex = code.replace(/00+$/, ''); // Retirer padding
        return Buffer.from(hex, 'hex').toString('utf8').replace(/\0/g, '');
      } catch (e) {
        return code;
      }
    }
    return code;
  };

  const eq = (x, y) => {
    const xCode = normalizeCurrency(x.code);
    const yCode = normalizeCurrency(y.code);
    return xCode === yCode && String(x.issuer || '') === String(y.issuer || '');
  };

  return (eq(A, base) && eq(B, counter)) || 
         (eq(A, counter) && eq(B, base));
}

/**
 * Récupère le carnet d'ordres complet (asks + bids) pour une paire
 * @param {object} pair - Paire { base, counter, issuer, counterIssuer }
 * @param {number} limit - Nombre max d'offres par côté
 * @returns {Promise<{ asks: Array, bids: Array, timestamp: number }>}
 */
async function fetchOrderbook(pair, limit = 10) {
  const client = await connectXRPL();
  
  const takerGets = toCurrencyObject(pair.base, pair.issuer);
  const takerPays = toCurrencyObject(pair.counter, pair.counterIssuer);
  
  // Récupérer asks et bids en parallèle
  const [askBook, bidBook] = await Promise.all([
    client.request({
      command: 'book_offers',
      taker_gets: takerGets,
      taker_pays: takerPays,
      limit,
      ledger_index: 'validated'
    }),
    client.request({
      command: 'book_offers',
      taker_gets: takerPays,
      taker_pays: takerGets,
      limit,
      ledger_index: 'validated'
    })
  ]);
  
  const asks = (askBook.result.offers || []).map(offer => ({
    price: calculatePrice(offer),
    amount: parseAmount(offer.TakerGets),
    total: parseAmount(offer.TakerPays)
  }));
  
  const bids = (bidBook.result.offers || []).map(offer => ({
    price: 1 / calculatePrice(offer), // Inverser prix bids
    amount: parseAmount(offer.TakerPays),
    total: parseAmount(offer.TakerGets)
  }));
  
  return {
    asks: asks.sort((a, b) => a.price - b.price), // Asks croissants
    bids: bids.sort((a, b) => b.price - a.price), // Bids décroissants
    timestamp: Date.now()
  };
}

module.exports = {
  normalizeAmount,
  parseAmount,
  calculatePrice,
  calculatePairPrice,
  matchesPair,
  fetchOrderbook
};
