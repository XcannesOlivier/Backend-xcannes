const Parser = require('rss-parser');
const parser = new Parser();

const ALTERNATIVE_FEEDS = {
  'Afghanistan': [
    { name: 'Tolo News', url: 'https://tolonews.com/rss', language: 'English' },
    { name: 'Khaama Press', url: 'https://www.khaama.com/feed/', language: 'English' },
    { name: 'Pajhwok Afghan News', url: 'https://pajhwok.com/feed/', language: 'English' },
    { name: 'Ariana News (EN)', url: 'https://ariananews.af/feed/', language: 'English' }
  ],
  'Laos': [
    { name: 'Laotian Times', url: 'https://laotiantimes.com/feed/', language: 'English' },
    { name: 'Vientiane Times', url: 'http://www.vientianetimes.org.la/FreeContent/FreeConten_RSS.php', language: 'English' },
    { name: 'RFA Lao (EN)', url: 'https://www.rfa.org/english/news/laos/rss2.xml', language: 'English' }
  ],
  'Myanmar': [
    { name: 'The Irrawaddy', url: 'https://www.irrawaddy.com/feed/', language: 'English' },
    { name: 'Myanmar Times', url: 'https://www.mmtimes.com/feed/', language: 'English' },
    { name: 'Frontier Myanmar', url: 'https://www.frontiermyanmar.net/en/feed/', language: 'English' },
    { name: 'Eleven Myanmar', url: 'https://elevenmyanmar.com/feed/', language: 'English' }
  ],
  'Slovenia': [
    { name: 'STA English', url: 'https://english.sta.si/rss', language: 'English' },
    { name: 'Slovenia Times', url: 'https://sloveniatimes.com/feed/', language: 'English' },
    { name: 'Dnevnik', url: 'https://www.dnevnik.si/rss', language: 'Slovenian' },
    { name: 'RTV Slovenija', url: 'https://www.rtvslo.si/feeds/00.xml', language: 'Slovenian' }
  ]
};

async function testFeed(feed) {
  try {
    const result = await parser.parseURL(feed.url);
    return {
      success: true,
      count: result.items.length,
      title: result.title
    };
  } catch (error) {
    return {
      success: false,
      error: error.message.substring(0, 60)
    };
  }
}

async function findAlternatives() {
  console.log('\n' + '='.repeat(80));
  console.log('🔍 RECHERCHE D\'ALTERNATIVES POUR LES 4 FLUX CASSÉS');
  console.log('='.repeat(80));
  
  const recommendations = [];
  
  for (const [country, feeds] of Object.entries(ALTERNATIVE_FEEDS)) {
    console.log(`\n🌍 ${country}:\n`);
    
    for (const feed of feeds) {
      process.stdout.write(`   ${feed.name.padEnd(30)} ... `);
      
      const result = await testFeed(feed);
      
      if (result.success && result.count > 0) {
        console.log(`✅ ${result.count} articles`);
        recommendations.push({ country, ...feed, ...result });
      } else if (result.success && result.count === 0) {
        console.log(`⚠️  Vide`);
      } else {
        console.log(`❌ ${result.error}`);
      }
      
      await new Promise(resolve => setTimeout(resolve, 500));
    }
  }
  
  console.log('\n' + '='.repeat(80));
  console.log('✅ FLUX RECOMMANDÉS:\n');
  
  if (recommendations.length > 0) {
    recommendations.forEach(rec => {
      console.log(`📰 ${rec.country} - ${rec.name}`);
      console.log(`   URL: ${rec.url}`);
      console.log(`   Language: ${rec.language}`);
      console.log(`   Articles: ${rec.count}\n`);
    });
  }
  
  console.log('='.repeat(80) + '\n');
}

findAlternatives();
