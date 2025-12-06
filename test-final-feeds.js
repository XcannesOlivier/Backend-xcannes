const Parser = require('rss-parser');
const parser = new Parser({
  timeout: 15000,
  headers: {
    'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'
  }
});

const finalFeeds = [
  { country: '🇧🇳 Brunei', name: 'The Scoop', url: 'https://thescoop.co/feed/' },
  { country: '🇧🇮 Burundi', name: 'Iwacu', url: 'https://www.iwacu-burundi.org/feed/' },
  { country: '🇨🇱 Chile', name: 'Meganoticias', url: 'https://www.meganoticias.cl/feed/' },
  { country: '🇩�� Dominica', name: 'Caribbean Weekly', url: 'https://caribbeannationalweekly.com/feed/' },
  { country: '🇩🇴 Dominican Republic', name: 'Diario Libre', url: 'https://www.diariolibre.com/rss/portada.xml' },
  { country: '🇸🇻 El Salvador', name: 'El Diario de Hoy', url: 'https://www.elsalvador.com/feed/' },
  { country: '🇬🇼 Guinea-Bissau', name: 'Nô Pintcha', url: 'https://nopintcha.com/feed/' },
  { country: '🇽🇰 Kosovo', name: 'Koha.net', url: 'https://www.koha.net/rss/' },
  { country: '🇰🇼 Kuwait', name: 'KUNA', url: 'https://www.kuna.net.kw/RSS/en.xml' },
  { country: '🇱🇮 Liechtenstein', name: '1FL.li', url: 'https://www.1fl.li/rss.xml' }
];

async function testFeed(feed) {
  try {
    console.log(`\n🔍 Test: ${feed.country} - ${feed.name}`);
    const result = await parser.parseURL(feed.url);
    if (result && result.items && result.items.length > 0) {
      console.log(`   ✅ OK - ${result.items.length} articles`);
      console.log(`   📰 "${result.items[0].title?.substring(0, 50)}..."`);
      return { ...feed, status: 'OK', articles: result.items.length };
    }
    console.log(`   ⚠️  EMPTY`);
    return { ...feed, status: 'EMPTY' };
  } catch (error) {
    console.log(`   ❌ ERROR - ${error.message.substring(0, 50)}`);
    return { ...feed, status: 'ERROR', error: error.message };
  }
}

async function testAll() {
  console.log('═══════════════════════════════════════════════════════════');
  console.log('   🧪 TEST FINAL DES FLUX RSS CORRIGÉS');
  console.log('═══════════════════════════════════════════════════════════');
  
  const results = [];
  for (const feed of finalFeeds) {
    const result = await testFeed(feed);
    results.push(result);
    await new Promise(resolve => setTimeout(resolve, 700));
  }
  
  const ok = results.filter(r => r.status === 'OK');
  const errors = results.filter(r => r.status === 'ERROR');
  
  console.log('\n═══════════════════════════════════════════════════════════');
  console.log('   📊 RÉSUMÉ FINAL');
  console.log('═══════════════════════════════════════════════════════════\n');
  console.log(`✅ Flux fonctionnels: ${ok.length}/${finalFeeds.length}`);
  console.log(`❌ Flux en erreur: ${errors.length}/${finalFeeds.length}`);
  
  if (errors.length > 0) {
    console.log('\n🔴 FLUX À CORRIGER:');
    errors.forEach(e => console.log(`   • ${e.country} - ${e.name}: ${e.error?.substring(0, 40)}`));
  }
  
  console.log('\n═══════════════════════════════════════════════════════════');
}

testAll().catch(console.error);
