/*require('dotenv').config({ path: require('path').resolve(__dirname, '../.env') });
const { connectXRPL } = require('./xrplClient');
const { matchesPair, parseAmount, calculatePairPrice } = require('../utils/xrplHelpers');
const { mongoClient } = require('../utils/mongoClient');
const settings = require('../config/settings.json');
const tradingPairs = settings.pairs;

/**
 * 🔥 TRADE HISTORY READER v2.0
 * Capture les VRAIS trades exécutés depuis meta.AffectedNodes
 * (pas les OfferCreate qui sont juste des ordres placés)
 */

/**
 * Calcule le prix RÉEL d'un trade exécuté (orienté selon la paire)
 * @param {number} tradedGets - Montant réellement échangé (Gets)
 * @param {number} tradedPays - Montant réellement échangé (Pays)
 * @param {object} getsOriginal - TakerGets original (pour détecter la base)
 * @param {object} pair - Paire configurée
 * @returns {number} Prix du trade exécuté (counter/base)
 
function calculateExecutedPrice(tradedGets, tradedPays, getsOriginal, pair) {
  if (tradedGets === 0 || tradedPays === 0) return 0;

  // Fonction pour décoder HEX currency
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

  // Identifier la devise de Gets
  let getsCode;
  if (typeof getsOriginal === 'string') {
    getsCode = 'XRP';
  } else {
    getsCode = normalizeCurrency(getsOriginal.currency || '');
  }

  // Si Gets = base de la paire → prix = Pays/Gets (normal)
  // Si Pays = base de la paire → prix = Gets/Pays (inversé)
  if (getsCode === pair.base) {
    return tradedPays / tradedGets;  // counter / base
  } else {
    return tradedGets / tradedPays;  // counter / base (inversé)
  }
}

async function listenAllTrades() {
  const client = await connectXRPL();
  const db = await mongoClient.connect();
  
  if (!client.isConnected()) { 
    console.warn("🔌 Client XRPL déconnecté. Tentative de reconnexion..."); 
    await client.connect(); 
  }

  try {
    await client.request({ command: "subscribe", streams: ["transactions"] });
    console.log("📡 En écoute sur les transactions XRPL (VRAIS trades uniquement)...");
    console.log(`🎯 Filtrage actif pour : ${tradingPairs.map(p => `${p.base}/${p.counter}`).join(', ')}`);
  } catch (error) {
    console.error("❌ Erreur lors de la souscription :", error.message);
    return;
  }

  client.on('transaction', async (tx) => {
    if (!tx || tx.engine_result !== "tesSUCCESS") return;
    if (!tx.meta?.AffectedNodes) return;

    const t = tx.tx_json;
    if (!t) return;

    // On traite principalement les OfferCreate (qui peuvent exécuter des trades)
    // et aussi les Payments qui peuvent contenir des conversions
    const isOfferCreate = t.TransactionType === "OfferCreate";
    const isPayment = t.TransactionType === "Payment";
    if (!isOfferCreate && !isPayment) return;

    // Parcourir les AffectedNodes pour trouver les Offers modifiés/supprimés
    for (const node of tx.meta.AffectedNodes) {
      const modified = node.ModifiedNode;
      const deleted = node.DeletedNode;

      // =========================================
      // CAS 1: Offer MODIFIÉ (trade partiel)
      // =========================================
      if (modified?.LedgerEntryType === 'Offer') {
        const prevGets = modified.PreviousFields?.TakerGets;
        const prevPays = modified.PreviousFields?.TakerPays;
        const finalGets = modified.FinalFields?.TakerGets;
        const finalPays = modified.FinalFields?.TakerPays;

        if (!prevGets || !finalGets || !prevPays || !finalPays) continue;

        // Montants tradés = différence entre Previous et Final
        const tradedGets = parseAmount(prevGets) - parseAmount(finalGets);
        const tradedPays = parseAmount(prevPays) - parseAmount(finalPays);

        if (tradedGets <= 0 || tradedPays <= 0) continue;

        // Vérifier si ça matche nos paires
        for (const pair of tradingPairs) {
          if (matchesPair(prevGets, prevPays, pair)) {
            // Prix du trade RÉEL exécuté (pas le prix théorique de l'ordre)
            const executedPrice = calculateExecutedPrice(tradedGets, tradedPays, prevGets, pair);

            const trade = {
              symbol: `${pair.base}_${pair.counter}`,  // Format underscore pour cohérence MongoDB
              base: pair.base,
              counter: pair.counter,
              txHash: tx.hash,
              txType: t.TransactionType,
              account: t.Account,
              takerGets: prevGets,
              takerPays: prevPays,
              tradedGets: tradedGets,  // Montant réellement échangé
              tradedPays: tradedPays,
              amount: tradedGets,  // Pour compatibilité
              price: executedPrice,  // Prix RÉEL du trade exécuté
              timestamp: new Date(),
              ledger_index: tx.ledger_index,
              validated: tx.validated || false,
              tradeType: 'partial'  // Trade partiel
            };

            console.log(`🔥 TRADE ${pair.base}/${pair.counter} - Prix: ${trade.price.toFixed(8)} - Montant: ${trade.tradedGets.toFixed(4)} (PARTIEL)`);

            try {
              await db.collection('trades').insertOne(trade);
              console.log(`✅ Trade → MongoDB (${trade.txHash.substring(0, 8)}...)`);
            } catch (err) {
              if (err.code !== 11000) {
                console.error('❌ Erreur sauvegarde trade:', err.message);
              }
            }

            break;
          }
        }
      }

      // =========================================
      // CAS 2: Offer SUPPRIMÉ (trade complet)
      // =========================================
      if (deleted?.LedgerEntryType === 'Offer') {
        const finalGets = deleted.FinalFields?.TakerGets;
        const finalPays = deleted.FinalFields?.TakerPays;

        if (!finalGets || !finalPays) continue;

        // Un offer supprimé avec FinalFields à 0 = complètement rempli
        const finalGetsAmount = parseAmount(finalGets);
        const finalPaysAmount = parseAmount(finalPays);

        if (finalGetsAmount !== 0 && finalPaysAmount !== 0) continue;

        // Récupérer les montants originaux si disponibles
        // Sinon, on utilise les TakerGets/TakerPays de la transaction
        const originalGets = deleted.PreviousFields?.TakerGets || t.TakerGets;
        const originalPays = deleted.PreviousFields?.TakerPays || t.TakerPays;

        if (!originalGets || !originalPays) continue;

        // Vérifier si ça matche nos paires
        for (const pair of tradingPairs) {
          if (matchesPair(originalGets, originalPays, pair)) {
            const tradedGets = parseAmount(originalGets);
            const tradedPays = parseAmount(originalPays);

            // Prix du trade RÉEL exécuté
            const executedPrice = calculateExecutedPrice(tradedGets, tradedPays, originalGets, pair);

            const trade = {
              symbol: `${pair.base}_${pair.counter}`,  // Format underscore pour cohérence MongoDB
              base: pair.base,
              counter: pair.counter,
              txHash: tx.hash,
              txType: t.TransactionType,
              account: t.Account,
              takerGets: originalGets,
              takerPays: originalPays,
              tradedGets: tradedGets,
              tradedPays: tradedPays,
              amount: tradedGets,
              price: executedPrice,  // Prix RÉEL du trade exécuté
              timestamp: new Date(),
              ledger_index: tx.ledger_index,
              validated: tx.validated || false,
              tradeType: 'complete'  // Trade complet (100%)
            };

            console.log(`🔥 TRADE ${pair.base}/${pair.counter} - Prix: ${trade.price.toFixed(8)} - Montant: ${trade.tradedGets.toFixed(4)} (COMPLET)`);

            try {
              await db.collection('trades').insertOne(trade);
              console.log(`✅ Trade → MongoDB (${trade.txHash.substring(0, 8)}...)`);
            } catch (err) {
              if (err.code !== 11000) {
                console.error('❌ Erreur sauvegarde trade:', err.message);
              }
            }

            break;
          }
        }
      }
    }
  });

  client.on('disconnected', (code) => {
    console.warn('⚠️ WebSocket XRPL déconnecté:', code);
    console.log('🔄 Le service va se reconnecter automatiquement...');
  });
  
  console.log('✅ Service tradeHistoryReader v2.0 démarré - En attente de VRAIS trades...');
}

// Gestion des erreurs non catchées
process.on('unhandledRejection', (error) => {
  console.error('❌ Erreur non gérée:', error.message);
});

listenAllTrades();*/