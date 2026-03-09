/**
 * 🔧 XRPL HELPERS - Fonctions utilitaires centralisées
 * 
 * @module utils/xrplHelpers
 */

const { isValidClassicAddress } = require('xrpl');

/**
 * Vérifie qu'une chaîne est une adresse XRPL classique valide (base58check).
 * @param {string} address
 * @returns {boolean}
 */
function isValidXrplAddress(address) {
  return typeof address === 'string' && isValidClassicAddress(address);
}

module.exports = {
  isValidXrplAddress,
};
