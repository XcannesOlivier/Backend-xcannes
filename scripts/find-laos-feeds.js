const Parser = require('rss-parser');
const parser = new Parser();

// Flux alternatifs pour le Laos
const LAOS_FEEDS = [
  { name: 'Lao Post', url: 'http://www.laopost.org/feed/', language: 'English' },
  { name: 'Laotian Times', url: 'https://laotiantimes.com/feed/', language: 'English' },
  { name: 'Vientiane Times', url: 'https://www.vientianetimes.org.la/feed/', language: 'English' },
  { name: 'KPL Lao News Agency', url: 'http://www.kpl.gov.la/rss.aspx', language: 'English' },
  { name: 'RFA Lao', url: 'https://www.rfa.org/laotian/rss2.xml', language: 'Lao' },
  { name: 'BBC Lao', url: 'http://feeds.bbci.co.uk/lao/rss.xml', language: 'Lao' },
  { name: 'AllAfrica Laos', url: 'https://allafrica.com/tools/headlines/rdf/laos/headlines.rdf', language: 'English' },
  { name: 'Asia News Network', url: 'https://asianews.network/category/laos/feed/', language: 'English' }
];

async function testFeed(feed) {
  try {
    const result = await parser.parseURL(feed.url);
    return {
      success: true,
      count: result.items.length,
      title: result.title,
      latestTitle: result.items[0]?.title?.substring(0, 60) || null
    };
  } catch (error) {
    return {
      success: false,
      error: error.message.substring(0, 80)
    };
  }
}

async function findLaosFeeds() {
  console.log('\n' + '='.repeat(80));
  console.log('🇱🇦 RECHERCHE DE FLUX RSS POUR LE LAOS');
  console.log('='.repeat(80) + '\n');
  
  const working = [];
  
  for (const feed of LAOS_FEEDS) {
    process.stdout.write(`Testing ${feed.name.padEnd(30)} ... `);
    
    const result = await testFeed(feed);
    
    if (result.success && result.count > 0) {
      console.log(`✅ ${result.count} articles`);
      working.push({ ...feed, ...result });
    } else if (result.success && result.count === 0) {
      console.log(`⚠️  Vide`);
    } else {
      console.log(`❌ ${result.error}`);
    }
    
    await new Promise(resolve => setTimeout(resolve, 500));
  }
  
  console.log('\n' + '='.repeat(80));
  
  if (working.length > 0) {
    console.log(`\n✅ ${working.length} FLUX FONCTIONNEL(S) TROUVÉ(S) !\n`);
    working.forEach(feed => {
      console.log(`📰 ${feed.name}`);
      console.log(`   URL: ${feed.url}`);
      console.log(`   Language: ${feed.language}`);
      console.log(`   Articles: ${feed.count}`);
      console.log(`   Dernier: ${feed.latestTitle}...`);
      console.log('');
    });
  } else {
    console.log('\n❌ Aucun flux fonctionnel trouvé pour le Laos.\n');
  }
  
  console.log('='.repeat(80) + '\n');
}

findLaosFeeds();
