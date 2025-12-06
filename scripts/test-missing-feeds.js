const Parser = require('rss-parser');
const parser = new Parser();

const FEEDS_TO_TEST = [
  {
    name: 'O Globo',
    url: 'https://oglobo.globo.com/rss.xml',
    country: 'Brazil'
  },
  {
    name: 'اليوم السابع',
    url: 'https://www.youm7.com/rss/SectionRss?SectionID=95',
    country: 'Egypt'
  },
  {
    name: 'Seychelles News Agency',
    url: 'http://www.seychellesnewsagency.com/rss/news',
    country: 'Seychelles'
  },
  {
    name: 'Pacific Islands Report',
    url: 'http://pidp.eastwestcenter.org/pireport/feed/',
    country: 'Tuvalu'
  }
];

async function testFeed(feed) {
  console.log(`\n🔍 Test: ${feed.name} (${feed.country})`);
  console.log(`   URL: ${feed.url}`);
  
  try {
    const startTime = Date.now();
    const result = await parser.parseURL(feed.url);
    const duration = Date.now() - startTime;
    
    console.log(`   ✅ Succès (${duration}ms)`);
    console.log(`   📰 Titre: ${result.title || 'N/A'}`);
    console.log(`   📊 Articles: ${result.items.length}`);
    
    if (result.items.length > 0) {
      const latest = result.items[0];
      console.log(`   📅 Dernier article: ${latest.title?.substring(0, 60)}...`);
      console.log(`   🕐 Publié: ${latest.pubDate || 'Date inconnue'}`);
    } else {
      console.log(`   ⚠️  Aucun article dans le flux`);
    }
    
    return { success: true, count: result.items.length };
    
  } catch (error) {
    console.log(`   ❌ Erreur: ${error.message}`);
    return { success: false, error: error.message };
  }
}

async function testAllFeeds() {
  console.log('\n' + '='.repeat(80));
  console.log('🧪 TEST DES 4 FLUX RSS SANS ARTICLES');
  console.log('='.repeat(80));
  
  const results = [];
  
  for (const feed of FEEDS_TO_TEST) {
    const result = await testFeed(feed);
    results.push({ ...feed, ...result });
    await new Promise(resolve => setTimeout(resolve, 1000)); // Pause 1s entre tests
  }
  
  console.log('\n' + '='.repeat(80));
  console.log('📊 RÉSUMÉ DES TESTS:');
  console.log('='.repeat(80) + '\n');
  
  const working = results.filter(r => r.success && r.count > 0);
  const empty = results.filter(r => r.success && r.count === 0);
  const broken = results.filter(r => !r.success);
  
  if (working.length > 0) {
    console.log(`✅ ${working.length} flux fonctionnels:`);
    working.forEach(r => {
      console.log(`   - ${r.name} (${r.count} articles)`);
    });
  }
  
  if (empty.length > 0) {
    console.log(`\n⚠️  ${empty.length} flux vides (0 articles):`);
    empty.forEach(r => {
      console.log(`   - ${r.name}`);
    });
  }
  
  if (broken.length > 0) {
    console.log(`\n❌ ${broken.length} flux cassés:`);
    broken.forEach(r => {
      console.log(`   - ${r.name}: ${r.error}`);
    });
  }
  
  console.log('\n' + '='.repeat(80) + '\n');
}

testAllFeeds();
