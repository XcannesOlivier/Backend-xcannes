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
const { xrplRequest, xrplRequestOnServer, XRPL_SERVERS } = require('../services/xrplClient');

const ORDERBOOK_MULTI_SOURCE_ENABLED = process.env.XRPL_ORDERBOOK_MULTI_SOURCE !== 'false';
const ORDERBOOK_MAX_SOURCES = parseInt(process.env.XRPL_ORDERBOOK_MAX_SOURCES || '2', 10);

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
  const takerGets = toCurrencyObject(pair.base, pair.issuer);
  const takerPays = toCurrencyObject(pair.counter, pair.counterIssuer);
  const pairLabel = `${pair.base}/${pair.counter}`;
  const isPositiveFinite = (value) => Number.isFinite(value) && value > 0;

  const sanitizeOrderbook = (askOffers, bidOffers, sourceTag) => {
    const safeSource = sourceTag || 'default';
    const asks = [];
    (askOffers || []).forEach((offer, index) => {
      const price = calculatePrice(offer);
      const amount = parseAmount(offer.TakerGets);
      const total = parseAmount(offer.TakerPays);

      if (!isPositiveFinite(price) || !isPositiveFinite(amount) || !isPositiveFinite(total)) {
        console.warn('[OrderbookFilter] Ask ignorée (valeurs invalides)', {
          pair: pairLabel,
          source: safeSource,
          index,
          price,
          amount,
          total
        });
        return;
      }

      asks.push({ price, amount, total });
    });

    const bids = [];
    (bidOffers || []).forEach((offer, index) => {
      const basePrice = calculatePrice(offer);
      const price = isPositiveFinite(basePrice) ? 1 / basePrice : 0;
      const amount = parseAmount(offer.TakerPays);
      const total = parseAmount(offer.TakerGets);

      if (!isPositiveFinite(price) || !isPositiveFinite(amount) || !isPositiveFinite(total)) {
        console.warn('[OrderbookFilter] Bid ignorée (valeurs invalides)', {
          pair: pairLabel,
          source: safeSource,
          index,
          basePrice,
          price,
          amount,
          total
        });
        return;
      }

      bids.push({ price, amount, total });
    });

    const sortedAsks = asks.sort((a, b) => a.price - b.price); // Asks croissants
    const sortedBids = bids.sort((a, b) => b.price - a.price); // Bids décroissants

    const sanitizedAsks = [...sortedAsks];
    const sanitizedBids = [...sortedBids];

    while (
      sanitizedBids.length > 0 &&
      sanitizedAsks.length > 0 &&
      sanitizedBids[0].price >= sanitizedAsks[0].price
    ) {
      const removed = sanitizedBids.shift();
      console.warn('[OrderbookFilter] Bid supprimée (carnet croisé)', {
        pair: pairLabel,
        source: safeSource,
        removedBid: removed,
        bestAsk: sanitizedAsks[0] || null
      });
    }

    return { asks: sanitizedAsks, bids: sanitizedBids };
  };

  const multiSourceEnabled = ORDERBOOK_MULTI_SOURCE_ENABLED && XRPL_SERVERS.length > 1;
  let selected = null;

  if (multiSourceEnabled) {
    const maxSources = Math.max(2, Math.min(ORDERBOOK_MAX_SOURCES, XRPL_SERVERS.length));
    const candidateUrls = XRPL_SERVERS.slice(0, maxSources);

    const settled = await Promise.allSettled(candidateUrls.map(async (url) => {
      const start = Date.now();
      try {
        const [askBook, bidBook] = await Promise.all([
          xrplRequestOnServer(url, {
            command: 'book_offers',
            taker_gets: takerGets,
            taker_pays: takerPays,
            limit,
            ledger_index: 'validated'
          }),
          xrplRequestOnServer(url, {
            command: 'book_offers',
            taker_gets: takerPays,
            taker_pays: takerGets,
            limit,
            ledger_index: 'validated'
          })
        ]);

        const sanitized = sanitizeOrderbook(askBook.result.offers, bidBook.result.offers, url);
        if ((sanitized.asks.length === 0) && (sanitized.bids.length === 0)) {
          throw new Error('Orderbook vide');
        }

        return {
          url,
          duration: Date.now() - start,
          asks: sanitized.asks,
          bids: sanitized.bids,
          timestamp: Date.now()
        };
      } catch (error) {
        console.warn('[OrderbookMultiSource] Source indisponible', {
          pair: pairLabel,
          url,
          error: error?.message || error
        });
        throw error;
      }
    }));

    const successes = settled
      .filter(result => result.status === 'fulfilled')
      .map(result => result.value);

    if (successes.length > 0) {
      selected = successes.reduce((best, current) => {
        if (!best) return current;
        return current.duration < best.duration ? current : best;
      }, null);

      console.info('[OrderbookMultiSource] Source sélectionnée', {
        pair: pairLabel,
        url: selected.url,
        durationMs: selected.duration,
        tested: candidateUrls.length,
        successful: successes.length
      });
    } else {
      console.warn('[OrderbookMultiSource] Aucune source valide, fallback mono-source', {
        pair: pairLabel,
        tested: candidateUrls.length
      });
    }
  }

  if (!selected) {
    try {
      const start = Date.now();
      const [askBook, bidBook] = await Promise.all([
        xrplRequest({
          command: 'book_offers',
          taker_gets: takerGets,
          taker_pays: takerPays,
          limit,
          ledger_index: 'validated'
        }),
        xrplRequest({
          command: 'book_offers',
          taker_gets: takerPays,
          taker_pays: takerGets,
          limit,
          ledger_index: 'validated'
        })
      ]);

      const sanitized = sanitizeOrderbook(askBook.result.offers, bidBook.result.offers, 'default');
      selected = {
        url: 'default',
        duration: Date.now() - start,
        asks: sanitized.asks,
        bids: sanitized.bids,
        timestamp: Date.now()
      };

      console.info('[OrderbookMultiSource] Source par défaut utilisée', {
        pair: pairLabel,
        durationMs: selected.duration
      });
    } catch (error) {
      console.error(`❌ XRPL fetchOrderbook failed ${pairLabel}:`, error?.message || error);
      throw error;
    }
  }

  return {
    asks: selected.asks,
    bids: selected.bids,
    timestamp: selected.timestamp,
    source: selected.url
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
