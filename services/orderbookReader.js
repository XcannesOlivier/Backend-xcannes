require('dotenv').config({ path: require('path').resolve(__dirname, '../.env') });
const { connectXRPL } = require('./xrplClient');
const settings = require('../config/settings.json');
const { toCurrencyObject } = require('../utils/currency');
const { mongoClient } = require('../utils/mongoClient');

const tradingPairs = settings.pairs;
const UPDATE_INTERVAL = 30000; // 30 secondes

async function readAllOrderbooks() {
  const client = await connectXRPL();
  const db = await mongoClient.connect();
  
  console.log("📚 Lecture des carnets d'ordres sur toutes les paires...");

  for (const pair of tradingPairs) {
    const { base, counter, issuer, counterIssuer } = pair;
    const takerGets = toCurrencyObject(base, issuer);
    const takerPays = toCurrencyObject(counter, counterIssuer);

    if (takerGets.currency !== 'XRP' && !takerGets.issuer) { 
      console.warn(`⚠️ Skip ${base}/${counter} : issuer BASE manquant`); 
      continue; 
    }
    if (takerPays.currency !== 'XRP' && !takerPays.issuer) { 
      console.warn(`⚠️ Skip ${base}/${counter} : issuer COUNTER manquant`); 
      continue; 
    }

    try {
      if (!client.isConnected()) { 
        console.warn('🔌 Reconnexion XRPL…'); 
        await client.connect(); 
      }
      
      const response = await client.request({
        command: 'book_offers',
        taker_gets: takerGets,
        taker_pays: takerPays,
        limit: 20,
        ledger_index: 'validated'
      });
      
      const offers = Array.isArray(response?.result?.offers) ? response.result.offers : [];
      const count = offers.length;
      
      console.log(`📖 Carnet ${base}/${counter} : ${count} offres`);
      
      // Sauvegarder dans MongoDB
      if (count > 0) {
        await db.collection('orderbooks').insertOne({
          pair: `${base}/${counter}`,
          base,
          counter,
          offers,
          timestamp: new Date(),
          ledger_index: response.result.ledger_index
        });
        console.log(`✅ Sauvegardé ${base}/${counter} → MongoDB`);
      }
      
    } catch (err) {
      console.error(`❌ Erreur en lisant ${base}/${counter}:`, err?.data?.error || err.message || err);
    }
  }
}

// Service continu : boucle toutes les 30 secondes
async function startService() {
  console.log(`🚀 OrderbookReader démarré (intervalle: ${UPDATE_INTERVAL/1000}s)`);
  
  // Première lecture immédiate
  await readAllOrderbooks();
  
  // Puis répéter toutes les 30s
  setInterval(async () => {
    try {
      await readAllOrderbooks();
    } catch (err) {
      console.error('❌ Erreur dans la boucle:', err.message);
    }
  }, UPDATE_INTERVAL);
}

startService();
