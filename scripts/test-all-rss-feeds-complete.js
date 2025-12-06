const Parser = require('rss-parser');
const { RSS_FEEDS } = require('../services/newsFeedService.js');

const parser = new Parser();

async function testFeed(feed, index) {
  try {
    const startTime = Date.now();
    const result = await parser.parseURL(feed.url);
    const duration = Date.now() - startTime;
    
    return {
      index,
      name: feed.name,
      country: feed.country,
      url: feed.url,
      success: true,
      count: result.items.length,
      duration,
      title: result.title || 'N/A'
    };
  } catch (error) {
    return {
      index,
      name: feed.name,
      country: feed.country,
      url: feed.url,
      success: false,
      error: error.message.substring(0, 100)
    };
  }
}

async function testAllFeeds() {
  console.log('\n' + '='.repeat(80));
  console.log(`🧪 TEST DE TOUS LES FLUX RSS (${RSS_FEEDS.length} flux)`);
  console.log('='.repeat(80) + '\n');
  
  const results = [];
  const batchSize = 10; // Tester 10 flux en parallèle
  
  for (let i = 0; i < RSS_FEEDS.length; i += batchSize) {
    const batch = RSS_FEEDS.slice(i, i + batchSize);
    const batchNumber = Math.floor(i / batchSize) + 1;
    const totalBatches = Math.ceil(RSS_FEEDS.length / batchSize);
    
    console.log(`📦 Batch ${batchNumber}/${totalBatches} (flux ${i + 1}-${Math.min(i + batchSize, RSS_FEEDS.length)})...\n`);
    
    const batchResults = await Promise.all(
      batch.map((feed, idx) => testFeed(feed, i + idx + 1))
    );
    
    batchResults.forEach(result => {
      const status = result.success 
        ? (result.count > 0 ? '✅' : '⚠️ ')
        : '❌';
      
      const info = result.success
        ? `${result.count} articles (${result.duration}ms)`
        : result.error;
      
      console.log(`${status} ${result.index.toString().padStart(3)}. ${result.country.padEnd(30)} ${result.name.substring(0, 30).padEnd(30)} ${info}`);
      
      results.push(result);
    });
    
    console.log('');
    
    // Pause entre les batches pour ne pas surcharger
    if (i + batchSize < RSS_FEEDS.length) {
      await new Promise(resolve => setTimeout(resolve, 2000));
    }
  }
  
  // Résumé final
  console.log('='.repeat(80));
  console.log('📊 RÉSUMÉ FINAL:');
  console.log('='.repeat(80) + '\n');
  
  const working = results.filter(r => r.success && r.count > 0);
  const empty = results.filter(r => r.success && r.count === 0);
  const broken = results.filter(r => !r.success);
  
  console.log(`✅ ${working.length} flux fonctionnels (${((working.length / results.length) * 100).toFixed(1)}%)`);
  console.log(`⚠️  ${empty.length} flux vides (${((empty.length / results.length) * 100).toFixed(1)}%)`);
  console.log(`❌ ${broken.length} flux cassés (${((broken.length / results.length) * 100).toFixed(1)}%)`);
  
  if (empty.length > 0) {
    console.log('\n⚠️  FLUX VIDES:');
    empty.forEach(r => {
      console.log(`   - ${r.country} | ${r.name}`);
    });
  }
  
  if (broken.length > 0) {
    console.log('\n❌ FLUX CASSÉS:');
    broken.forEach(r => {
      console.log(`   - ${r.country.padEnd(30)} | ${r.name.padEnd(35)} | ${r.error}`);
    });
  }
  
  // Top 10 flux les plus lents
  const slowest = working.sort((a, b) => b.duration - a.duration).slice(0, 10);
  console.log('\n🐌 TOP 10 FLUX LES PLUS LENTS:');
  slowest.forEach((r, i) => {
    console.log(`   ${i + 1}. ${r.name.padEnd(35)} ${r.duration}ms`);
  });
  
  console.log('\n' + '='.repeat(80) + '\n');
  
  // Sauvegarder le rapport
  const report = {
    date: new Date().toISOString(),
    total: results.length,
    working: working.length,
    empty: empty.length,
    broken: broken.length,
    brokenFeeds: broken,
    emptyFeeds: empty
  };
  
  require('fs').writeFileSync(
    require('path').join(__dirname, '../logs/rss-feeds-test-report.json'),
    JSON.stringify(report, null, 2)
  );
  
  console.log('💾 Rapport sauvegardé: logs/rss-feeds-test-report.json\n');
}

testAllFeeds().catch(console.error);
