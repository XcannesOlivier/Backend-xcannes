const Parser = require('rss-parser');
const parser = new Parser();

// Plus de sources pour les Seychelles
const SEYCHELLES_FEEDS = [
  { name: 'Seychelles News Agency', url: 'http://www.seychellesnewsagency.com/rss/news', language: 'English' },
  { name: 'Nation Seychelles', url: 'http://www.nation.sc/rss.xml', language: 'English' },
  { name: 'Today in Seychelles', url: 'http://www.todayinsey.com/feed/', language: 'English' },
  { name: 'Seychelles Weekly', url: 'http://www.seychellesweekly.com/feed/', language: 'English' },
  { name: 'SNA (alternative)', url: 'http://www.seychellesnewsagency.com/feed', language: 'English' },
  { name: 'SNA RSS2', url: 'http://seychellesnewsagency.com/rss/news', language: 'English' },
  { name: 'Seychelles Broadcasting', url: 'http://www.sbc.sc/feed/', language: 'English' },
  // Sources régionales qui couvrent les Seychelles
  { name: 'Africa News - Seychelles', url: 'https://www.africanews.com/api/watchlist/rss/?s=seychelles', language: 'English' },
  { name: 'AllAfrica - Seychelles', url: 'https://allafrica.com/tools/headlines/rdf/seychelles/headlines.rdf', language: 'English' },
  { name: 'BBC Africa (Seychelles)', url: 'http://feeds.bbci.co.uk/news/world/africa/rss.xml', language: 'English' }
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
      error: error.message.substring(0, 60)
    };
  }
}

async function findSeychellesFeeds() {
  console.log('\n' + '='.repeat(80));
  console.log('🇸🇨 RECHERCHE INTENSIVE DE FLUX RSS POUR LES SEYCHELLES');
  console.log('='.repeat(80) + '\n');
  
  const working = [];
  
  for (const feed of SEYCHELLES_FEEDS) {
    process.stdout.write(`Testing ${feed.name.padEnd(35)} ... `);
    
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
      console.log(`   Articles: ${feed.count}`);
      console.log(`   Dernier: ${feed.latestTitle}...`);
      console.log('');
    });
  } else {
    console.log('\n❌ Aucun flux fonctionnel trouvé pour les Seychelles.\n');
  }
  
  console.log('='.repeat(80) + '\n');
}

findSeychellesFeeds();
