#!/usr/bin/env node
/**
 * 🧪 Script de test complet pour vérifier tous les streams WebSocket
 * - Tickers (XRPL pairs)
 * - Orderbooks (XRPL pairs)
 * - Trades (XRPL pairs)
 * - Prix Pyth (forex, commodity, crypto)
 * 
 * Usage: node scripts/test-websocket-all.js
 */

const WebSocket = require('ws');

const WS_URL = process.env.WS_URL || 'ws://localhost:3002';
const TEST_DURATION_MS = 20000; // 20 secondes
const XRPL_PAIR = 'XCS_XRP'; // Paire XRPL à tester

console.log('🧪 Test complet WebSocket');
console.log(`📡 Connexion à ${WS_URL}...\n`);

const ws = new WebSocket(WS_URL);
const stats = {
  tickers: 0,
  orderbooks: 0,
  trades: 0,
  forex: 0,
  commodity: 0,
  crypto: 0,
  other: 0
};

ws.on('open', () => {
  console.log('✅ Connecté au WebSocket\n');
  
  // S'abonner à une paire XRPL
  console.log(`📊 Abonnement à ${XRPL_PAIR}...`);
  ws.send(JSON.stringify({ type: 'subscribe', channel: 'ticker', pair: XRPL_PAIR }));
  ws.send(JSON.stringify({ type: 'subscribe', channel: 'orderbook', pair: XRPL_PAIR }));
  ws.send(JSON.stringify({ type: 'subscribe', channel: 'trades', pair: XRPL_PAIR }));
  
  console.log('📊 En attente des messages...\n');
  console.log('─'.repeat(80));
});

ws.on('message', (data) => {
  try {
    const message = JSON.parse(data.toString());
    const { type, channel, data: payload } = message;

    switch (type) {
      case 'ticker':
        stats.tickers++;
        const tickerSymbol = payload?.symbol || 'UNKNOWN';
        const lastPrice = payload?.lastPrice || '0';
        console.log(`📈 [TICKER] ${tickerSymbol} = ${lastPrice} (${stats.tickers})`);
        break;

      case 'orderbook':
        stats.orderbooks++;
        const obSymbol = payload?.symbol || 'UNKNOWN';
        const asks = payload?.asks?.length || 0;
        const bids = payload?.bids?.length || 0;
        console.log(`📊 [ORDERBOOK] ${obSymbol} - ${asks} asks, ${bids} bids (${stats.orderbooks})`);
        break;

      case 'trade':
      case 'trades':
        stats.trades++;
        const tradeSymbol = payload?.symbol || 'UNKNOWN';
        const tradePrice = payload?.price || '0';
        const tradeAmount = payload?.amount || '0';
        console.log(`💰 [TRADE] ${tradeSymbol} - ${tradeAmount} @ ${tradePrice} (${stats.trades})`);
        break;

      case 'forex':
        stats.forex++;
        const forexSymbol = payload?.symbol || 'UNKNOWN';
        const forexPrice = payload?.midPrice || payload?.price || 0;
        console.log(`💱 [FOREX] ${forexSymbol} = ${forexPrice.toFixed(6)} (${stats.forex})`);
        break;

      case 'commodity':
        stats.commodity++;
        const commoditySymbol = payload?.symbol || 'UNKNOWN';
        const commodityPrice = payload?.midPrice || payload?.price || 0;
        console.log(`🥇 [COMMODITY] ${commoditySymbol} = ${commodityPrice.toFixed(6)} (${stats.commodity})`);
        break;

      case 'crypto':
        stats.crypto++;
        const cryptoSymbol = payload?.symbol || 'UNKNOWN';
        const cryptoPrice = payload?.midPrice || payload?.price || 0;
        console.log(`₿  [CRYPTO] ${cryptoSymbol} = ${cryptoPrice.toFixed(6)} (${stats.crypto})`);
        break;

      case 'subscribed':
      case 'pong':
      case 'connected':
        // Messages système, ne pas compter
        break;

      default:
        stats.other++;
        console.log(`❓ [${type?.toUpperCase() || 'UNKNOWN'}] Message inconnu`);
    }
  } catch (err) {
    console.error('❌ Erreur parsing message:', err.message);
  }
});

ws.on('error', (error) => {
  console.error('❌ Erreur WebSocket:', error.message);
});

ws.on('close', (code, reason) => {
  console.log(`\n👋 Déconnecté (code: ${code})`);
  displaySummary();
  process.exit(0);
});

// Arrêt automatique après TEST_DURATION_MS
setTimeout(() => {
  console.log(`\n⏱️  Test terminé après ${TEST_DURATION_MS / 1000}s`);
  ws.close();
}, TEST_DURATION_MS);

function displaySummary() {
  const total = stats.tickers + stats.orderbooks + stats.trades + stats.forex + stats.commodity + stats.crypto;
  
  console.log('\n' + '='.repeat(80));
  console.log('📊 RÉSUMÉ DU TEST');
  console.log('='.repeat(80));
  console.log(`Messages reçus: ${total}`);
  console.log('');
  console.log('Détails par type:');
  console.log(`  📈 Tickers (XRPL):    ${stats.tickers.toString().padStart(4)}`);
  console.log(`  📊 Orderbooks (XRPL): ${stats.orderbooks.toString().padStart(4)}`);
  console.log(`  💰 Trades (XRPL):     ${stats.trades.toString().padStart(4)}`);
  console.log(`  💱 Forex (Pyth):      ${stats.forex.toString().padStart(4)}`);
  console.log(`  🥇 Commodity (Pyth):  ${stats.commodity.toString().padStart(4)}`);
  console.log(`  ₿  Crypto (Pyth):     ${stats.crypto.toString().padStart(4)}`);
  
  console.log('\n' + '─'.repeat(80));
  
  // Diagnostic
  if (total === 0) {
    console.log('❌ ÉCHEC: Aucun message reçu');
    console.log('\nVérifications suggérées:');
    console.log('  1. Services démarrés: pm2 status');
    console.log('  2. Redis actif: redis-cli ping');
    console.log('  3. Logs WebSocket: pm2 logs xcannes-websocket --lines 30');
  } else {
    const pythTotal = stats.forex + stats.commodity + stats.crypto;
    const xrplTotal = stats.tickers + stats.orderbooks + stats.trades;
    
    console.log('✅ SUCCÈS: WebSocket fonctionne correctement');
    
    if (pythTotal > 0) {
      console.log(`   ✓ Prix Pyth streaming (${pythTotal} messages)`);
    } else {
      console.log('   ⚠️  Aucun prix Pyth reçu (service pyth démarré?)');
    }
    
    if (xrplTotal > 0) {
      console.log(`   ✓ Données XRPL streaming (${xrplTotal} messages)`);
    } else {
      console.log('   ⚠️  Aucune donnée XRPL reçue (services orderbook/trades démarrés?)');
    }
  }
  
  console.log('='.repeat(80));
}

// Gestion propre du Ctrl+C
process.on('SIGINT', () => {
  console.log('\n\n⚠️  Interruption manuelle (Ctrl+C)');
  ws.close();
});
