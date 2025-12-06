const Parser = require('rss-parser');
const parser = new Parser({
  timeout: 10000,
  headers: {
    'User-Agent': 'Mozilla/5.0 (compatible; NewsBot/1.0)'
  }
});

const newFeeds = [
  { country: '🇧🇳 Brunei', name: 'Borneo Bulletin', url: 'https://borneobulletin.com.bn/feed/' },
  { country: '🇧🇮 Burundi', name: 'Iwacu', url: 'https://www.iwacu-burundi.org/feed/' },
  { country: '🇨🇱 Chile', name: 'Emol', url: 'https://www.emol.com/rss/rss.asp' },
  { country: '🇩🇲 Dominica', name: 'Dominica Vibes', url: 'https://dominicavibes.dm/feed/' },
  { country: '🇩🇴 Dominican Republic', name: 'Hoy Digital', url: 'https://hoy.com.do/feed/' },
  { country: '🇸🇻 El Salvador', name: 'La Prensa Gráfica', url: 'https://www.laprensagrafica.com/rss/' },
  { country: '🇬🇼 Guinea-Bissau', name: 'Ditadura do Consenso', url: 'https://ditaduradoconsenso.com/feed/' },
  { country: '🇽🇰 Kosovo', name: 'Gazeta Express', url: 'https://www.gazetaexpress.com/rss/' },
  { country: '🇰🇼 Kuwait', name: 'الراي (Al-Rai)', url: 'https://www.alraimedia.com/rss' },
  { country: '🇱🇮 Liechtenstein', name: 'Vaterland', url: 'https://www.vaterland.li/rss/news' }
];

async function testFeed(feed) {
  try {
    console.log(`\n🔍 Test: ${feed.country} - ${feed.name}`);
    console.log(`   URL: ${feed.url}`);
    
    const startTime = Date.now();
    const result = await parser.parseURL(feed.url);
    const duration = Date.now() - startTime;
    
    if (result && result.items && result.items.length > 0) {
      console.log(`   ✅ SUCCESS - ${result.items.length} articles trouvés (${duration}ms)`);
      console.log(`   📰 Dernier article: "${result.items[0].title?.substring(0, 60)}..."`);
      return { ...feed, status: 'OK', articles: result.items.length, duration };
    } else {
      console.log(`   ⚠️  WARNING - Flux vide`);
      return { ...feed, status: 'EMPTY', articles: 0, duration };
    }
  } catch (error) {
    console.log(`   ❌ ERROR - ${error.message}`);
    return { ...feed, status: 'ERROR', error: error.message };
  }
}

async function testAllFeeds() {
  console.log('═══════════════════════════════════════════════════════════');
  console.log('   🧪 TEST DES NOUVEAUX FLUX RSS');
  console.log('═══════════════════════════════════════════════════════════');
  
  const results = [];
  for (const feed of newFeeds) {
    const result = await testFeed(feed);
    results.push(result);
    await new Promise(resolve => setTimeout(resolve, 500)); // Petit délai entre les requêtes
  }
  
  console.log('\n═══════════════════════════════════════════════════════════');
  console.log('   📊 RÉSUMÉ DES TESTS');
  console.log('═══════════════════════════════════════════════════════════\n');
  
  const success = results.filter(r => r.status === 'OK');
  const warnings = results.filter(r => r.status === 'EMPTY');
  const errors = results.filter(r => r.status === 'ERROR');
  
  console.log(`✅ Flux fonctionnels: ${success.length}/${newFeeds.length}`);
  console.log(`⚠️  Flux vides: ${warnings.length}/${newFeeds.length}`);
  console.log(`❌ Flux en erreur: ${errors.length}/${newFeeds.length}`);
  
  if (errors.length > 0) {
    console.log('\n🔴 FLUX EN ERREUR:');
    errors.forEach(e => {
      console.log(`   • ${e.country} - ${e.name}`);
      console.log(`     ${e.url}`);
      console.log(`     Erreur: ${e.error}\n`);
    });
  }
  
  if (warnings.length > 0) {
    console.log('\n⚠️  FLUX VIDES:');
    warnings.forEach(w => {
      console.log(`   • ${w.country} - ${w.name}`);
      console.log(`     ${w.url}\n`);
    });
  }
  
  console.log('═══════════════════════════════════════════════════════════');
}

testAllFeeds().catch(console.error);
