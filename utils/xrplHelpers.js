/**
 * 🔧 XRPL HELPERS - Fonctions utilitaires centralisées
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

module.exports = {
  isValidXrplAddress,
};
