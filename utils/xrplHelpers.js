/**
 * 🔧 XRPL HELPERS - Fonctions utilitaires centralisées
 * 
 * Centralise les fonctions pour manipuler les données XRPL
 * - Parsing XRP/IOU
 * - Calcul de prix
 * - Validation d'adresse
 * 
 * @module utils/xrplHelpers
 */


/**
 * Vérifie basiquement qu'une chaîne ressemble à une adresse XRPL.
 * @param {string} address
 * @returns {boolean}
 */
function isValidXrplAddress(address) {
  return typeof address === 'string' && address.startsWith('r') && address.length >= 25;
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

module.exports = {
  calculatePrice,
  isValidXrplAddress,
};
