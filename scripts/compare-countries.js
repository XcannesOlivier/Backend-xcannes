const { MongoClient } = require('mongodb');
const { RSS_FEEDS } = require('../services/newsFeedService.js');

const MONGO_URI = process.env.MONGO_URI || 'mongodb://localhost:27017';
const DB_NAME = 'xcannes_dex';

async function compareCountries() {
  const client = new MongoClient(MONGO_URI);
  
  try {
    await client.connect();
    const db = client.db(DB_NAME);
    
    // Pays configurés dans RSS_FEEDS
    const configuredCountries = [...new Set(RSS_FEEDS.map(f => f.country))].sort();
    
    // Pays dans MongoDB
    const mongoResult = await db.collection('news_articles')
      .aggregate([
        { $group: { _id: '$country', count: { $sum: 1 } } },
        { $sort: { _id: 1 } }
      ]).toArray();
    
    const mongoCountries = mongoResult.map(r => r._id).sort();
    const mongoCountriesMap = Object.fromEntries(mongoResult.map(r => [r._id, r.count]));
    
    console.log('\n🔍 COMPARAISON PAYS CONFIGURÉS vs MONGODB\n');
    console.log('='.repeat(80));
    
    console.log(`\n📋 Pays configurés: ${configuredCountries.length}`);
    console.log(`📊 Pays dans MongoDB: ${mongoCountries.length}`);
    
    // Pays configurés MAIS sans articles
    const missingInMongo = configuredCountries.filter(c => !mongoCountries.includes(c));
    
    if (missingInMongo.length > 0) {
      console.log(`\n⚠️  PAYS CONFIGURÉS SANS ARTICLES (${missingInMongo.length}):\n`);
      missingInMongo.forEach((country, i) => {
        const feeds = RSS_FEEDS.filter(f => f.country === country);
        console.log(`${(i+1).toString().padStart(3)}. ${country.padEnd(35)} (${feeds.length} flux configuré(s))`);
        feeds.forEach(feed => {
          console.log(`     └─ ${feed.name} [${feed.language}]`);
        });
      });
    } else {
      console.log('\n✅ Tous les pays configurés ont des articles en base !');
    }
    
    // Pays dans MongoDB MAIS non configurés (ne devrait pas arriver)
    const extraInMongo = mongoCountries.filter(c => !configuredCountries.includes(c));
    
    if (extraInMongo.length > 0) {
      console.log(`\n\n❌ PAYS DANS MONGODB NON CONFIGURÉS (${extraInMongo.length}):\n`);
      extraInMongo.forEach((country, i) => {
        console.log(`${(i+1).toString().padStart(3)}. ${country.padEnd(35)} → ${mongoCountriesMap[country]} articles`);
      });
    }
    
    // Top 20 pays avec le plus d'articles
    console.log('\n\n📈 TOP 20 PAYS PAR NOMBRE D\'ARTICLES:\n');
    const top20 = mongoResult.sort((a, b) => b.count - a.count).slice(0, 20);
    top20.forEach((item, i) => {
      console.log(`${(i+1).toString().padStart(3)}. ${item._id.padEnd(35)} → ${item.count.toString().padStart(4)} articles`);
    });
    
    console.log('\n' + '='.repeat(80) + '\n');
    
  } catch (error) {
    console.error('❌ Erreur:', error.message);
  } finally {
    await client.close();
  }
}

compareCountries();
