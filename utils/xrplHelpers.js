/**
 * 🔧 XRPL HELPERS - Fonctions utilitaires centralisées
 * 
 * Centralise toutes les fonctions dupliquées pour manipuler les données XRPL
 * - Normalisation des montants
 * - Parsing XRP/IOU
 * - Calcul de prix
 * - Matching de paires
 * 
 * @module utils/xrplHelpers
 */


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

module.exports = {
  parseAmount,
  calculatePrice,
  matchesPair
};
