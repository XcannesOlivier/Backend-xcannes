require('dotenv').config({ path: require('path').resolve(__dirname, '../.env') });
const { connectXRPL } = require('./xrplClient');
const { matchesPair, parseAmount } = require('../utils/xrplHelpers');
const { mongoClient } = require('../utils/mongoClient');
const settings = require('../config/settings.json');
const { publish } = require('../utils/cacheClient');
const tradingPairs = settings.pairs;
const TRADE_VERBOSE = process.env.TRADE_VERBOSE === 'true';
const tradeLog = (...args) => {
  if (TRADE_VERBOSE) console.log(...args);
};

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
      const candleDate = new Date(candleTime * 1000);
      
      await db.collection(`mongo_xrpl_candles_${tfName}`).updateOne(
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
            lastUpdate: new Date(),
            timeDate: candleDate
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

function isBaseCurrency(amount, pair) {
  if (typeof amount === 'string') {
    return pair.base === 'XRP';
  }

  let currency = amount?.currency;
  if (currency && currency.length === 40) {
    try {
      currency = Buffer.from(currency, 'hex').toString('utf8').replace(/\0/g, '');
    } catch (e) {
      // ignore decode errors
    }
  }

  return currency === pair.base;
}

async function processTransaction(tx, db) {
  if (!tx || tx.engine_result !== "tesSUCCESS") return;
  if (Object.prototype.hasOwnProperty.call(tx, 'validated') && !tx.validated) return;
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
          const side = isBaseCurrency(prevGets, pair) ? 'sell' : 'buy';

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
            tradeType: 'partial',
            side
          };

          tradeLog(
            `🔥 TRADE ${pair.base}/${pair.counter} - Prix: ${trade.price.toFixed(8)} - Montant: ${trade.tradedGets.toFixed(4)} (PARTIEL)`
          );

          try {
            await db.collection('mongo_xrpl_trades').insertOne(trade);
            tradeLog(`✅ Trade → MongoDB (${trade.txHash.substring(0, 8)}...)`);
            
            // ✨ NOUVEAU : Mise à jour des bougies en temps réel
            await updateCandles(trade, db);
            await publish(`trade:update:${trade.symbol}`, {
              ...trade,
              source: 'trade-history-reader'
            });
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
          const side = isBaseCurrency(originalGets, pair) ? 'sell' : 'buy';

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
            tradeType: 'complete',
            side
          };

          tradeLog(
            `🔥 TRADE ${pair.base}/${pair.counter} - Prix: ${trade.price.toFixed(8)} - Montant: ${trade.tradedGets.toFixed(4)} (COMPLET)`
          );

          try {
            await db.collection('mongo_xrpl_trades').insertOne(trade);
            tradeLog(`✅ Trade → MongoDB (${trade.txHash.substring(0, 8)}...)`);
            
            // ✨ NOUVEAU : Mise à jour des bougies en temps réel
            await updateCandles(trade, db);
            await publish(`trade:update:${trade.symbol}`, {
              ...trade,
              source: 'trade-history-reader'
            });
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
  const db = await mongoClient.connect();

  const toCurrency = (code, issuer) => {
    if (code === 'XRP') return { currency: 'XRP' };
    const hex = Buffer.from(code, 'ascii').toString('hex').toUpperCase();
    const paddedHex = hex.padEnd(40, '0');
    return { currency: paddedHex, issuer };
  };

  const books = tradingPairs.map(pair => ({
    taker_gets: toCurrency(pair.base, pair.issuer),
    taker_pays: toCurrency(pair.counter, pair.counterIssuer),
    snapshot: true,
    both: true
  }));

  const MAX_QUEUE_SIZE = parseInt(process.env.TRADE_QUEUE_MAX || '1500', 10);
  const PROCESS_BATCH_SIZE = parseInt(process.env.TRADE_QUEUE_BATCH_SIZE || '100', 10);
  const PROCESS_IDLE_DELAY_MS = parseInt(process.env.TRADE_QUEUE_DELAY_MS || '500', 10);

  const transactionQueue = [];
  let processingQueue = false;
  let droppedTransactions = 0;
  const LAG_WARN_THRESHOLD_MS = parseInt(process.env.TRADE_LAG_WARN_MS || '30000', 10);

  const XRPL_EPOCH_OFFSET = 946684800;
  const rippleToUnixMs = (value) => {
    if (typeof value !== 'number') return null;
    return (value + XRPL_EPOCH_OFFSET) * 1000;
  };
  const getLedgerTimestampMs = (tx) => {
    const rippleSeconds = tx?.tx_json?.date ?? tx?.close_time ?? tx?.meta?.Timestamp;
    return rippleToUnixMs(rippleSeconds);
  };

  function enqueueTransaction(tx) {
    if (transactionQueue.length >= MAX_QUEUE_SIZE) {
      transactionQueue.shift();
      droppedTransactions += 1;
      if (droppedTransactions % 100 === 0) {
        console.warn(`⚠️ Trade queue saturation: ${droppedTransactions} transactions évincées`);
      }
    }
    tx.__enqueuedAt = Date.now();
    transactionQueue.push(tx);
    processQueue();
  }

  async function processQueue() {
    if (processingQueue) return;
    processingQueue = true;

    while (transactionQueue.length > 0) {
      const batch = transactionQueue.splice(0, PROCESS_BATCH_SIZE);
      tradeLog(`⚡ Traitement batch: ${batch.length} transactions (queue=${transactionQueue.length})`);

      for (const tx of batch) {
        try {
          await processTransaction(tx, db);
        } catch (err) {
          console.error('❌ Erreur traitement transaction:', err.message);
          continue;
        }

        const ledgerTimestamp = getLedgerTimestampMs(tx);
        const ledgerLag = ledgerTimestamp != null ? Date.now() - ledgerTimestamp : null;
        const queueLag = tx.__enqueuedAt ? Date.now() - tx.__enqueuedAt : null;
        if (
          (ledgerLag != null && ledgerLag > LAG_WARN_THRESHOLD_MS) ||
          (queueLag != null && queueLag > LAG_WARN_THRESHOLD_MS)
        ) {
          console.warn('[TradeLag]', {
            ledger: tx.ledger_index,
            ledgerLagMs: ledgerLag,
            queueLagMs: queueLag
          });
        }
      }

      if (transactionQueue.length > 0) {
        await new Promise(resolve => setTimeout(resolve, PROCESS_IDLE_DELAY_MS));
      }
    }

    processingQueue = false;
  }

  const RECONNECT_BASE_DELAY_MS = parseInt(process.env.TRADE_RECONNECT_BASE_MS || '1000', 10);
  const RECONNECT_MAX_DELAY_MS = parseInt(process.env.TRADE_RECONNECT_MAX_MS || '30000', 10);
  const RECONNECT_JITTER_MS = parseInt(process.env.TRADE_RECONNECT_JITTER_MS || '250', 10);

  let activeClient = null;
  let reconnectTimer = null;
  let reconnectAttempts = 0;
  let isSubscribing = false;

  const handleTransaction = (tx) => {
    enqueueTransaction(tx);
  };

  function scheduleReconnect(reason) {
    if (reconnectTimer) return;
    reconnectAttempts += 1;
    const backoff = Math.min(
      RECONNECT_MAX_DELAY_MS,
      RECONNECT_BASE_DELAY_MS * Math.pow(2, reconnectAttempts - 1)
    );
    const jitter = Math.floor(Math.random() * RECONNECT_JITTER_MS);
    const delay = backoff + jitter;
    console.warn(`[tradeHistoryReader] reconnect scheduled in ${delay}ms (${reason || 'unknown'})`);
    reconnectTimer = setTimeout(() => {
      reconnectTimer = null;
      ensureSubscription('reconnect');
    }, delay);
  }

  function handleDisconnect(code) {
    console.warn(`[tradeHistoryReader] XRPL websocket disconnected: ${code}`);
    scheduleReconnect('disconnected');
  }

  function handleError(err) {
    console.error('[tradeHistoryReader] XRPL client error:', err?.message || err);
    scheduleReconnect('error');
  }

  function attachClient(nextClient) {
    if (activeClient && activeClient !== nextClient) {
      activeClient.off('transaction', handleTransaction);
      activeClient.off('disconnected', handleDisconnect);
      activeClient.off('error', handleError);
    }

    nextClient.off('transaction', handleTransaction);
    nextClient.off('disconnected', handleDisconnect);
    nextClient.off('error', handleError);
    nextClient.on('transaction', handleTransaction);
    nextClient.on('disconnected', handleDisconnect);
    nextClient.on('error', handleError);
    activeClient = nextClient;
  }

  async function ensureSubscription(reason) {
    if (isSubscribing) return;
    isSubscribing = true;

    try {
      const client = await connectXRPL();
      attachClient(client);

      await client.request({
        command: 'subscribe',
        books: books,
        streams: ['transactions']
      });

      reconnectAttempts = 0;
      if (reconnectTimer) {
        clearTimeout(reconnectTimer);
        reconnectTimer = null;
      }

      console.log(`📡 Subscription BOOKS + TRANSACTIONS activée pour ${tradingPairs.length} paires`);
      console.log(`🎯 Paires: ${tradingPairs.map(p => `${p.base}/${p.counter}`).join(', ')}`);
      if (reason) {
        console.log(`[tradeHistoryReader] subscription active (${reason})`);
      }
    } catch (error) {
      console.error('[tradeHistoryReader] subscription error:', error.message);
      scheduleReconnect('subscribe_error');
    } finally {
      isSubscribing = false;
    }
  }

  await ensureSubscription('startup');

  console.log('✅ Service tradeHistoryReader v4.0 (books sub + queue adaptative + candles) démarré');
}

process.on('unhandledRejection', (error) => {
  console.error('❌ Erreur non gérée:', error.message);
});

if (require.main === module) {
  subscribeToBookTrades();
}

module.exports = {
  processTransaction,
  calculateExecutedPrice,
  updateCandles,
  subscribeToBookTrades
};
