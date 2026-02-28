/**
 * 🔧 MARKET HELPERS — Fonctions utilitaires pour les données de marché
 *
 * Centralise la normalisation des timestamps et la détection de données périmées.
 *
 * @module utils/marketHelpers
 */

/**
 * Normalise une valeur de timestamp vers des millisecondes Unix.
 * Accepte Date, nombre (secondes ou ms) ou chaîne parseable.
 * @param {Date|number|string} value
 * @returns {number|null} Timestamp en millisecondes ou null
 */
function normalizeTimestampMs(value) {
  if (!value && value !== 0) return null;
  if (value instanceof Date) return value.getTime();
  if (typeof value === 'number') {
    if (!Number.isFinite(value)) return null;
    return value > 1e12 ? value : value * 1000;
  }
  const parsed = Date.parse(value);
  return Number.isNaN(parsed) ? null : parsed;
}

/**
 * Calcule l'âge et le statut « stale » d'un timestamp.
 * @param {Date|number|string} timestampMs — timestamp source
 * @param {number} thresholdMs — seuil en millisecondes
 * @returns {{ ageMs: number|null, stale: boolean }}
 */
function buildStaleMeta(timestampMs, thresholdMs) {
  const ts = normalizeTimestampMs(timestampMs);
  if (!ts) {
    return { ageMs: null, stale: false };
  }
  const ageMs = Math.max(0, Date.now() - ts);
  return { ageMs, stale: ageMs > thresholdMs };
}

module.exports = { normalizeTimestampMs, buildStaleMeta };
