require('dotenv').config({ path: require('path').resolve(__dirname, '../.env') });
const { connectXRPL } = require('./xrplClient');
const { matchesPair, parseAmount } = require('../utils/xrplHelpers');
const { mongoClient } = require('../utils/mongoClient');
const settings = require('../config/settings.json');
const tradingPairs = settings.pairs;

/**
 * 🔥 TRADE HISTORY READER v4.0 - BOOKS SUBSCRIPTION + CANDLES
 * Subscribe aux book_offers de tes paires (comme websocketEnhanced)
 * Évite le rate-limiting du stream global transactions
 * + Écrit les bougies directement dans MongoDB (dual-write)
 */

const TIMEFRAMES = {
  '1m': 60,
  '5m': 300,
  '15m': 900,
  '1h': 3600,
  '4h': 14400,
  '1d': 86400
};

/**
 * Met à jour les bougies dans MongoDB après chaque trade
 * Utilise upsert avec $setOnInsert, $max, $min pour OHLCV
 */
async function updateCandles(trade, db) {
  try {
    const tradeTime = trade.timestamp instanceof Date 
      ? Math.floor(trade.timestamp.getTime() / 1000) 
      : Math.floor(Date.now() / 1000);

    for (const [tfName, tfSeconds] of Object.entries(TIMEFRAMES)) {
      const candleTime = Math.floor(tradeTime / tfSeconds) * tfSeconds;
      
      await db.collection(`candles_${tfName}`).updateOne(
        { 
          symbol: trade.symbol,
          time: candleTime
        },
        {
          $setOnInsert: { 
            open: trade.price,
            time: candleTime,
            symbol: trade.symbol
          },
          $max: { high: trade.price },
          $min: { low: trade.price },
          $set: { 
            close: trade.price,
            lastUpdate: new Date()
          },
          $inc: { volume: trade.amount || 0 }
        },
        { upsert: true }
      );
    }
  } catch (err) {
    console.error('❌ Erreur updateCandles:', err.message);
  }
}

function calculateExecutedPrice(tradedGets, tradedPays, getsOriginal, pair) {
  if (tradedGets === 0 || tradedPays === 0) return 0;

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

  let getsCode;
  if (typeof getsOriginal === 'string') {
    getsCode = 'XRP';
  } else {
    getsCode = normalizeCurrency(getsOriginal.currency || '');
  }

  if (getsCode === pair.base) {
    return tradedPays / tradedGets;
  } else {
    return tradedGets / tradedPays;
  }
}

async function processTransaction(tx, db) {
  if (!tx || tx.engine_result !== "tesSUCCESS") return;
  if (!tx.meta?.AffectedNodes) return;

  const t = tx.tx_json;
  if (!t) return;

  const isOfferCreate = t.TransactionType === "OfferCreate";
  const isPayment = t.TransactionType === "Payment";
  if (!isOfferCreate && !isPayment) return;

  for (const node of tx.meta.AffectedNodes) {
    const modified = node.ModifiedNode;
    const deleted = node.DeletedNode;

    if (modified?.LedgerEntryType === 'Offer') {
      const prevGets = modified.PreviousFields?.TakerGets;
      const prevPays = modified.PreviousFields?.TakerPays;
      const finalGets = modified.FinalFields?.TakerGets;
      const finalPays = modified.FinalFields?.TakerPays;

      if (!prevGets || !finalGets || !prevPays || !finalPays) continue;

      const tradedGets = parseAmount(prevGets) - parseAmount(finalGets);
      const tradedPays = parseAmount(prevPays) - parseAmount(finalPays);

      if (tradedGets <= 0 || tradedPays <= 0) continue;

      for (const pair of tradingPairs) {
        if (matchesPair(prevGets, prevPays, pair)) {
          const executedPrice = calculateExecutedPrice(tradedGets, tradedPays, prevGets, pair);

          const trade = {
            symbol: `${pair.base}_${pair.counter}`,
            base: pair.base,
            counter: pair.counter,
            txHash: tx.hash,
            txType: t.TransactionType,
            account: t.Account,
            takerGets: prevGets,
            takerPays: prevPays,
            tradedGets: tradedGets,
            tradedPays: tradedPays,
            amount: tradedGets,
            price: executedPrice,
            timestamp: new Date(),
            ledger_index: tx.ledger_index,
            validated: tx.validated || false,
            tradeType: 'partial'
          };

          console.log(`🔥 TRADE ${pair.base}/${pair.counter} - Prix: ${trade.price.toFixed(8)} - Montant: ${trade.tradedGets.toFixed(4)} (PARTIEL)`);

          try {
            await db.collection('trades').insertOne(trade);
            console.log(`✅ Trade → MongoDB (${trade.txHash.substring(0, 8)}...)`);
            
            // ✨ NOUVEAU : Mise à jour des bougies en temps réel
            await updateCandles(trade, db);
          } catch (err) {
            if (err.code !== 11000) {
              console.error('❌ Erreur sauvegarde trade:', err.message);
            }
          }

          break;
        }
      }
    }

    if (deleted?.LedgerEntryType === 'Offer') {
      const finalGets = deleted.FinalFields?.TakerGets;
      const finalPays = deleted.FinalFields?.TakerPays;

      if (!finalGets || !finalPays) continue;

      const finalGetsAmount = parseAmount(finalGets);
      const finalPaysAmount = parseAmount(finalPays);

      if (finalGetsAmount !== 0 && finalPaysAmount !== 0) continue;

      const originalGets = deleted.PreviousFields?.TakerGets || t.TakerGets;
      const originalPays = deleted.PreviousFields?.TakerPays || t.TakerPays;

      if (!originalGets || !originalPays) continue;

      for (const pair of tradingPairs) {
        if (matchesPair(originalGets, originalPays, pair)) {
          const tradedGets = parseAmount(originalGets);
          const tradedPays = parseAmount(originalPays);

          const executedPrice = calculateExecutedPrice(tradedGets, tradedPays, originalGets, pair);

          const trade = {
            symbol: `${pair.base}_${pair.counter}`,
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
            price: executedPrice,
            timestamp: new Date(),
            ledger_index: tx.ledger_index,
            validated: tx.validated || false,
            tradeType: 'complete'
          };

          console.log(`🔥 TRADE ${pair.base}/${pair.counter} - Prix: ${trade.price.toFixed(8)} - Montant: ${trade.tradedGets.toFixed(4)} (COMPLET)`);

          try {
            await db.collection('trades').insertOne(trade);
            console.log(`✅ Trade → MongoDB (${trade.txHash.substring(0, 8)}...)`);
            
            // ✨ NOUVEAU : Mise à jour des bougies en temps réel
            await updateCandles(trade, db);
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
}

async function subscribeToBookTrades() {
  const client = await connectXRPL();
  const db = await mongoClient.connect();
  
  if (!client.isConnected()) { 
    console.warn("🔌 Client XRPL déconnecté. Reconnexion..."); 
    await client.connect(); 
  }

  const books = [];
  tradingPairs.forEach(pair => {
    const toCurrency = (code, issuer) => {
      if (code === 'XRP') return { currency: 'XRP' };
      const hex = Buffer.from(code, 'ascii').toString('hex').toUpperCase();
      const paddedHex = hex.padEnd(40, '0');
      return { currency: paddedHex, issuer };
    };

    books.push({
      taker_gets: toCurrency(pair.base, pair.issuer),
      taker_pays: toCurrency(pair.counter, pair.counterIssuer),
      snapshot: true,
      both: true
    });
  });

  try {
    await client.request({
      command: 'subscribe',
      books: books
    });
    console.log(`📡 Subscription BOOKS activée pour ${tradingPairs.length} paires`);
    console.log(`🎯 Paires: ${tradingPairs.map(p => `${p.base}/${p.counter}`).join(', ')}`);
  } catch (error) {
    console.error("❌ Erreur subscription books:", error.message);
    return;
  }

  // 🔥 BUFFER: Accumule les transactions, traite toutes les 50s
  const transactionBuffer = [];
  let isProcessing = false;

  client.on('transaction', (tx) => {
    transactionBuffer.push(tx);
  });

  // Traitement batch toutes les 50 secondes
  setInterval(async () => {
    if (transactionBuffer.length === 0 || isProcessing) return;

    isProcessing = true;
    const batch = [...transactionBuffer];
    transactionBuffer.length = 0;

    console.log(`⚡ Traitement batch: ${batch.length} transactions`);

    for (const tx of batch) {
      try {
        await processTransaction(tx, db);
      } catch (err) {
        console.error('❌ Erreur traitement transaction:', err.message);
      }
    }

    isProcessing = false;
  }, 50000); // 50 secondes

  client.on('disconnected', (code) => {
    console.warn('⚠️ WebSocket XRPL déconnecté:', code);
    console.log('🔄 Reconnexion automatique...');
  });
  
  console.log('✅ Service tradeHistoryReader v4.0 (BOOKS SUB + BUFFER 50s + CANDLES) démarré');
}

process.on('unhandledRejection', (error) => {
  console.error('❌ Erreur non gérée:', error.message);
});

subscribeToBookTrades();
