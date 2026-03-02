/**
 * Normalise un code devise XRPL : trim + uppercase.
 * @param {string} code - Code devise brut
 * @returns {string} Code normalisé
 */
function normalizeCurrencyCode(code) {
  return String(code || '').trim().toUpperCase();
}

/**
 * Ensemble des codes d'actifs natifs XRPL supportés.
 */
const XRPL_ASSET_CODES = new Set(['XRP', 'RLUSD']);

function toCurrencyObject(code, issuer) {
  if (!code) throw new Error("currency code manquant");
  const c = String(code).toUpperCase().trim();

  if (c === "XRP") return { currency: "XRP" };

  if (!issuer || String(issuer).trim() === "") {
    throw new Error(`Issuer manquant pour la devise ${c}`);
  }

  if (/^[A-Z]{3}$/.test(c)) {
    return { currency: c, issuer };
  }

  const bytes = Buffer.from(c, "ascii");
  if (bytes.length === 0 || bytes.length > 20) {
    throw new Error(`Le code ${c} doit tenir en 1..20 octets ASCII (actuel: ${bytes.length})`);
  }
  for (const b of bytes) {
    if (b < 0x20 || b > 0x7e) throw new Error(`Le code ${c} contient des caractères non imprimables ASCII`);
  }
  const padded = Buffer.alloc(20);
  bytes.copy(padded, 0);
  const hex160 = padded.toString("hex").toUpperCase();
  return { currency: hex160, issuer };
}

// Version simplifiée pour book_offers (sans validation stricte)
function toCurrency(code, issuer) {
  if (code === 'XRP') return { currency: 'XRP' };
  
  // Encoder les currency codes > 3 chars en hex (standard XRPL)
  let currencyCode = code;
  if (code.length > 3) {
    // Convertir en hex et padder à 40 caractères (20 bytes)
    currencyCode = Buffer.from(code, 'utf8').toString('hex').toUpperCase().padEnd(40, '0');
  }
  
  return { currency: currencyCode, issuer };
}

function toAmount(code, issuer, value) {
  if (String(code).toUpperCase().trim() === "XRP") {
    const drops = Math.floor(Number(value) * 1_000_000);
    if (!Number.isFinite(drops) || drops < 0) throw new Error("Montant XRP invalide");
    return String(drops);
  }
  if (!issuer) throw new Error(`Issuer manquant pour Amount ${code}`);
  return { ...toCurrencyObject(code, issuer), value: String(value) };
}

module.exports = { normalizeCurrencyCode, XRPL_ASSET_CODES, toCurrency, toAmount };