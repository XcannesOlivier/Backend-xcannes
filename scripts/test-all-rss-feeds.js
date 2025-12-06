const Parser = require('rss-parser');
const parser = new Parser({
  timeout: 10000,
  headers: {
    'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'
  }
});

// Import RSS_FEEDS from newsFeedService
const RSS_FEEDS = require('../services/newsFeedService').RSS_FEEDS || [];

async function testAllFeeds() {
  console.log('🔍 TEST DE TOUS LES FLUX RSS');
  console.log('════════════════════════════════════════════════════════\n');
  
  const results = {
    success: [],
    failed: [],
    total: RSS_FEEDS.length
  };

  let tested = 0;

  for (const feed of RSS_FEEDS) {
    tested++;
    process.stdout.write(`\r[${tested}/${RSS_FEEDS.length}] Test de ${feed.name} (${feed.country})...`);
    
    try {
      const result = await parser.parseURL(feed.url);
      const itemCount = result.items ? result.items.length : 0;
      
      results.success.push({
        name: feed.name,
        country: feed.country,
        language: feed.language,
        url: feed.url,
        articles: itemCount
      });
    } catch (error) {
      results.failed.push({
        name: feed.name,
        country: feed.country,
        language: feed.language,
        url: feed.url,
        error: error.message
      });
    }
  }

  console.log('\n\n📊 RÉSULTATS DU TEST');
  console.log('════════════════════════════════════════════════════════\n');
  
  console.log(`✅ Flux fonctionnels: ${results.success.length}/${results.total} (${(results.success.length/results.total*100).toFixed(1)}%)`);
  console.log(`❌ Flux en erreur: ${results.failed.length}/${results.total} (${(results.failed.length/results.total*100).toFixed(1)}%)\n`);

  // Pays avec articles
  const countriesWithFeeds = new Set(results.success.map(f => f.country));
  console.log(`🌍 Pays avec flux fonctionnels: ${countriesWithFeeds.size}/192\n`);

  // Langues présentes
  const languages = new Set(results.success.map(f => f.language));
  console.log(`🗣️  Langues disponibles: ${languages.size}`);
  console.log('   ' + Array.from(languages).sort().join(', ') + '\n');

  if (results.failed.length > 0) {
    console.log('\n❌ FLUX EN ERREUR:\n');
    
    // Grouper par type d'erreur
    const errorTypes = {};
    results.failed.forEach(f => {
      const errorType = f.error.includes('404') ? '404 Not Found' :
                        f.error.includes('timeout') ? 'Timeout' :
                        f.error.includes('ENOTFOUND') ? 'DNS Error' :
                        f.error.includes('ECONNREFUSED') ? 'Connection Refused' :
                        f.error.includes('403') ? '403 Forbidden' :
                        f.error.includes('Status code') ? f.error :
                        'Other';
      
      if (!errorTypes[errorType]) errorTypes[errorType] = [];
      errorTypes[errorType].push(f);
    });

    Object.keys(errorTypes).sort().forEach(errorType => {
      console.log(`\n  ${errorType} (${errorTypes[errorType].length}):`);
      errorTypes[errorType].forEach(f => {
        console.log(`    • ${f.country} - ${f.name}`);
        console.log(`      ${f.url}`);
      });
    });
  }

  // Pays sans aucun flux fonctionnel
  const allCountries = new Set(RSS_FEEDS.map(f => f.country));
  const countriesWithoutFeeds = Array.from(allCountries).filter(c => !countriesWithFeeds.has(c));
  
  if (countriesWithoutFeeds.length > 0) {
    console.log('\n\n⚠️  PAYS SANS AUCUN FLUX FONCTIONNEL (' + countriesWithoutFeeds.length + '):\n');
    countriesWithoutFeeds.sort().forEach(country => {
      console.log(`   • ${country}`);
    });
  }

  // Statistiques par langue
  console.log('\n\n📊 ARTICLES PAR LANGUE:\n');
  const langStats = {};
  results.success.forEach(f => {
    if (!langStats[f.language]) langStats[f.language] = { feeds: 0, articles: 0 };
    langStats[f.language].feeds++;
    langStats[f.language].articles += f.articles;
  });
  
  Object.entries(langStats)
    .sort((a, b) => b[1].articles - a[1].articles)
    .forEach(([lang, stats]) => {
      console.log(`   ${lang}: ${stats.articles} articles (${stats.feeds} flux)`);
    });

  console.log('\n════════════════════════════════════════════════════════');
  console.log('✅ Test terminé !');
}

// Exécuter le test
testAllFeeds().catch(console.error);
