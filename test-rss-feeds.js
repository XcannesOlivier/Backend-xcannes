const Parser = require('rss-parser');
const parser = new Parser({
  timeout: 10000,
  headers: {
    'User-Agent': 'Mozilla/5.0 (compatible; NewsBot/1.0)'
  }
});

// Import des flux RSS
const { RSS_FEEDS } = require('./services/newsFeedService.js');

async function testFeed(feedConfig, index) {
  try {
    const feed = await parser.parseURL(feedConfig.url);
    const itemCount = feed.items ? feed.items.length : 0;
    console.log(`✅ [${index + 1}/${RSS_FEEDS.length}] ${feedConfig.name} (${feedConfig.country}) - ${itemCount} articles`);
    return { success: true, feedConfig };
  } catch (error) {
    console.error(`❌ [${index + 1}/${RSS_FEEDS.length}] ${feedConfig.name} (${feedConfig.country}) - ${error.message}`);
    return { success: false, feedConfig, error: error.message };
  }
}

async function testAllFeeds() {
  console.log(`Testing ${RSS_FEEDS.length} RSS feeds...\n`);
  
  const results = [];
  
  // Test tous les flux
  for (let i = 0; i < RSS_FEEDS.length; i++) {
    const result = await testFeed(RSS_FEEDS[i], i);
    results.push(result);
    // Petit délai pour éviter de surcharger les serveurs
    await new Promise(resolve => setTimeout(resolve, 500));
  }
  
  // Résumé
  const working = results.filter(r => r.success);
  const broken = results.filter(r => !r.success);
  
  console.log('\n=== RÉSUMÉ ===');
  console.log(`✅ Fonctionnels: ${working.length}/${RSS_FEEDS.length}`);
  console.log(`❌ Cassés: ${broken.length}/${RSS_FEEDS.length}`);
  
  if (broken.length > 0) {
    console.log('\n=== FLUX CASSÉS ===');
    broken.forEach(({ feedConfig, error }) => {
      console.log(`\n❌ ${feedConfig.name}`);
      console.log(`   Pays: ${feedConfig.country}`);
      console.log(`   URL: ${feedConfig.url}`);
      console.log(`   Erreur: ${error}`);
    });
  }
}

testAllFeeds().catch(console.error);
