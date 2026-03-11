/**
 * Normalise un code devise XRPL : trim + uppercase.
 * Handles hex-encoded 40-char codes from the XRPL ledger.
 * @param {string} code - Code devise brut
 * @returns {string|null} Code normalisé, or null if invalid/empty
 */
function normalizeCurrencyCode(code) {
  if (!code || typeof code !== 'string') return null;
  const trimmed = code.trim();
  if (!trimmed) return null;
  // If hex-encoded (40-char hex from XRPL), decode it
  if (/^[A-Fa-f0-9]{40}$/.test(trimmed)) {
    return decodeXrplCurrencyHex(trimmed);
  }
  return trimmed.toUpperCase();
}

/**
 * Ensemble des codes d'actifs natifs XRPL supportés.
 * ⚠️  Source unique de vérité — toute modification doit aussi être
 *    répercutée dans Xcannes-/src/utils/xcannesMemoSchemas.js (frontend).
 */
const XRPL_ASSET_CODES = new Set(['XRP', 'RLUSD']);

/**
 * Sous-ensemble de XRPL_ASSET_CODES : tokens sur trust lines (hors XRP natif).
 * Utilisé par le endpoint /wallet/balance pour filtrer les lignes.
 */
const ACCEPTED_CURRENCIES = new Set([...XRPL_ASSET_CODES].filter(c => c !== 'XRP'));

/**
 * Decode an XRPL hex-encoded currency code (40-char hex → human-readable).
 * Handles uppercase, lowercase and mixed-case hex from the ledger.
 * Returns the raw hex (uppercased) if it cannot be decoded to printable ASCII.
 * For non-hex inputs (e.g. "XRP", "RLUSD"), returns trim().toUpperCase().
 *
 * @param {string} currency — Raw currency field from the XRPL ledger
 * @returns {string} Decoded and uppercased currency code
 */
function decodeXrplCurrencyHex(currency) {
  const raw = String(currency || '').trim();
  if (!raw) return '';
  if (!/^[0-9A-Fa-f]{40}$/.test(raw)) return raw.toUpperCase();
  try {
    const decoded = Buffer.from(raw, 'hex')
      .toString('utf8')
      .replace(/\0+$/g, '');
    if (!decoded) return raw.toUpperCase();
    // Only accept printable ASCII (0x20–0x7E); reject control chars / multi-byte artefacts
    if (!/^[\x20-\x7E]+$/.test(decoded)) return raw.toUpperCase();
    return decoded.trim().toUpperCase();
  } catch {
    return raw.toUpperCase();
  }
}

module.exports = { normalizeCurrencyCode, decodeXrplCurrencyHex, XRPL_ASSET_CODES, ACCEPTED_CURRENCIES };