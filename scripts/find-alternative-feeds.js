const Parser = require('rss-parser');
const parser = new Parser();

// Flux alternatifs à tester
const ALTERNATIVE_FEEDS = {
  'Brazil': [
    { name: 'Folha de S.Paulo', url: 'https://feeds.folha.uol.com.br/emcimadahora/rss091.xml', language: 'Portuguese' },
    { name: 'G1', url: 'https://g1.globo.com/rss/g1/', language: 'Portuguese' },
    { name: 'UOL Notícias', url: 'https://rss.uol.com.br/feed/noticias.xml', language: 'Portuguese' },
    { name: 'Estado de Minas', url: 'https://www.em.com.br/rss/', language: 'Portuguese' }
  ],
  'Egypt': [
    { name: 'Egypt Today', url: 'https://www.egypttoday.com/RSS/all', language: 'English' },
    { name: 'Al-Ahram English', url: 'http://english.ahram.org.eg/UI/Front/RssPage.aspx', language: 'English' },
    { name: 'Daily News Egypt', url: 'https://www.dailynewssegypt.com/feed/', language: 'English' },
    { name: 'Mada Masr', url: 'https://www.madamasr.com/en/feed/', language: 'English' }
  ],
  'Seychelles': [
    { name: 'Seychelles Nation', url: 'http://www.nation.sc/rss.xml', language: 'English' },
    { name: 'Today in Seychelles', url: 'http://www.todayinsey.com/feed/', language: 'English' }
  ],
  'Tuvalu': [
    { name: 'Pacific Islands News Association', url: 'https://pina.com.fj/feed/', language: 'English' },
    { name: 'RNZ Pacific', url: 'https://www.rnz.co.nz/rss/pacific.xml', language: 'English' }
  ]
};

async function testFeed(feed) {
  try {
    const startTime = Date.now();
    const result = await parser.parseURL(feed.url);
    const duration = Date.now() - startTime;
    
    return {
      success: true,
      count: result.items.length,
      duration,
      title: result.title,
      latestDate: result.items[0]?.pubDate || null
    };
  } catch (error) {
    return {
      success: false,
      error: error.message.substring(0, 80)
    };
  }
}

async function findAlternatives() {
  console.log('\n' + '='.repeat(80));
  console.log('🔍 RECHERCHE DE FLUX RSS ALTERNATIFS');
  console.log('='.repeat(80));
  
  const recommendations = [];
  
  for (const [country, feeds] of Object.entries(ALTERNATIVE_FEEDS)) {
    console.log(`\n📍 ${country}:\n`);
    
    for (const feed of feeds) {
      process.stdout.write(`   Testing ${feed.name}... `);
      
      const result = await testFeed(feed);
      
      if (result.success && result.count > 0) {
        console.log(`✅ ${result.count} articles (${result.duration}ms)`);
        recommendations.push({ country, ...feed, ...result });
      } else if (result.success && result.count === 0) {
        console.log(`⚠️  Vide`);
      } else {
        console.log(`❌ ${result.error}`);
      }
      
      await new Promise(resolve => setTimeout(resolve, 500));
    }
  }
  
  // Résumé des recommandations
  console.log('\n' + '='.repeat(80));
  console.log('✅ FLUX RECOMMANDÉS:');
  console.log('='.repeat(80) + '\n');
  
  if (recommendations.length > 0) {
    recommendations.forEach(rec => {
      console.log(`🌐 ${rec.country} - ${rec.name}`);
      console.log(`   URL: ${rec.url}`);
      console.log(`   Language: ${rec.language}`);
      console.log(`   Articles: ${rec.count}`);
      console.log(`   Title: ${rec.title}`);
      console.log('');
    });
    
    console.log('='.repeat(80));
    console.log(`\n✨ ${recommendations.length} flux alternatifs fonctionnels trouvés !\n`);
  } else {
    console.log('❌ Aucun flux alternatif fonctionnel trouvé.\n');
  }
}

findAlternatives();
