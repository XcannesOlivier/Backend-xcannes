#!/usr/bin/env node

/**
 * 🧪 Script de test WebSocket - Vérification des prix Pyth en temps réel
 * Lance un client WebSocket et affiche les messages reçus
 */

const WebSocket = require('ws');

const WS_URL = process.env.WS_URL || 'ws://localhost:3002';
const TEST_DURATION = 15000; // 15 secondes

console.log('🔌 Connexion au WebSocket:', WS_URL);
console.log('⏱️  Durée du test:', TEST_DURATION / 1000, 'secondes\n');

const ws = new WebSocket(WS_URL);
const receivedMessages = {
  forex: new Set(),
  commodity: new Set(),
  crypto: new Set(),
  ticker: new Set(),
  orderbook: new Set(),
  trades: new Set(),
  other: new Set()
};

let totalMessages = 0;
let startTime = null;

ws.on('open', () => {
  console.log('✅ Connecté au WebSocket\n');
  startTime = Date.now();
  
  // Ne pas s'abonner - juste écouter les broadcasts globaux
  console.log('📡 Écoute des broadcasts (sans subscription)...\n');
});

ws.on('message', (data) => {
  try {
    const message = JSON.parse(data.toString());
    totalMessages++;
    
    const { type, channel, data: payload } = message;
    
    // Ignorer les messages système
    if (type === 'connected' || type === 'pong' || type === 'heartbeat') {
      return;
    }
    
    // Tracker par type
    const symbol = payload?.symbol || 'unknown';
    
    if (type === 'forex') {
      receivedMessages.forex.add(symbol);
      console.log(`📊 [FOREX] ${symbol}: ${payload?.midPrice?.toFixed(6) || 'N/A'}`);
    } else if (type === 'commodity') {
      receivedMessages.commodity.add(symbol);
      console.log(`🥇 [COMMODITY] ${symbol}: ${payload?.midPrice?.toFixed(6) || 'N/A'}`);
    } else if (type === 'crypto') {
      receivedMessages.crypto.add(symbol);
      console.log(`₿ [CRYPTO] ${symbol}: ${payload?.midPrice?.toFixed(6) || 'N/A'}`);
    } else if (type === 'ticker') {
      receivedMessages.ticker.add(symbol);
      console.log(`📈 [TICKER] ${symbol}: ${payload?.lastPrice || 'N/A'}`);
    } else if (type === 'orderbook') {
      receivedMessages.orderbook.add(symbol);
      console.log(`📖 [ORDERBOOK] ${symbol}: ${payload?.asks?.length || 0} asks, ${payload?.bids?.length || 0} bids`);
    } else if (type === 'trades' || type === 'trade') {
      receivedMessages.trades.add(symbol);
      console.log(`💰 [TRADE] ${symbol}: ${payload?.price || 'N/A'}`);
    } else {
      receivedMessages.other.add(type);
    }
  } catch (err) {
    console.error('❌ Erreur parsing message:', err.message);
  }
});

ws.on('error', (error) => {
  console.error('❌ Erreur WebSocket:', error.message);
});

ws.on('close', () => {
  console.log('\n👋 Déconnecté du WebSocket');
  printSummary();
  process.exit(0);
});

// Auto-fermeture après TEST_DURATION
setTimeout(() => {
  console.log('\n⏱️  Timeout atteint, fermeture...');
  ws.close();
}, TEST_DURATION);

// Summary à la fin
function printSummary() {
  const duration = ((Date.now() - startTime) / 1000).toFixed(1);
  
  console.log('\n' + '='.repeat(60));
  console.log('📊 RÉSUMÉ DU TEST');
  console.log('='.repeat(60));
  console.log(`Durée:              ${duration}s`);
  console.log(`Messages totaux:    ${totalMessages}`);
  console.log(`Messages/seconde:   ${(totalMessages / parseFloat(duration)).toFixed(2)}`);
  console.log('');
  console.log('📦 Messages par type:');
  console.log(`  📊 Forex:         ${receivedMessages.forex.size} symboles`);
  console.log(`  🥇 Commodities:   ${receivedMessages.commodity.size} symboles`);
  console.log(`  ₿ Crypto:         ${receivedMessages.crypto.size} symboles`);
  console.log(`  📈 Tickers:       ${receivedMessages.ticker.size} paires`);
  console.log(`  📖 Orderbooks:    ${receivedMessages.orderbook.size} paires`);
  console.log(`  💰 Trades:        ${receivedMessages.trades.size} paires`);
  console.log(`  ❓ Autres:        ${receivedMessages.other.size} types`);
  console.log('');
  
  if (receivedMessages.forex.size > 0) {
    console.log('💱 Forex reçus:', Array.from(receivedMessages.forex).slice(0, 10).join(', '));
  }
  
  if (receivedMessages.commodity.size > 0) {
    console.log('🥇 Commodities reçus:', Array.from(receivedMessages.commodity).join(', '));
  }
  
  console.log('');
  
  // Verdict
  const pythTotal = receivedMessages.forex.size + receivedMessages.commodity.size + receivedMessages.crypto.size;
  
  if (pythTotal === 0) {
    console.log('❌ ÉCHEC: Aucun prix Pyth reçu !');
    console.log('   → Le broadcast global ne fonctionne pas');
  } else if (pythTotal < 10) {
    console.log('⚠️  PARTIEL: Quelques prix Pyth reçus');
    console.log('   → Le broadcast fonctionne mais incomplet');
  } else {
    console.log('✅ SUCCÈS: Broadcast Pyth opérationnel !');
    console.log(`   → ${pythTotal} symboles externes reçus`);
  }
  
  console.log('='.repeat(60));
}

// Gérer Ctrl+C
process.on('SIGINT', () => {
  console.log('\n\n⚠️  Interruption manuelle (Ctrl+C)');
  ws.close();
});
