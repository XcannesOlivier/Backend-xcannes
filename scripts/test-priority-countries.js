const { findFeedsForCountry } = require('./find-and-validate-feeds');

// Flux à tester par pays prioritaire
const PRIORITY_COUNTRIES = {
  'United States': [
    { name: 'Reuters', url: 'https://www.reutersagency.com/feed/', lang: 'English' },
    { name: 'NPR News', url: 'https://feeds.npr.org/1001/rss.xml', lang: 'English' },
    { name: 'The Guardian US', url: 'https://www.theguardian.com/us-news/rss', lang: 'English' },
    { name: 'Politico', url: 'https://www.politico.com/rss/politics08.xml', lang: 'English' }
  ],
  
  'India': [
    { name: 'दैनिक भास्कर', url: 'https://www.bhaskar.com/rss-feed/1061/', lang: 'Hindi' },
    { name: 'Amar Ujala', url: 'https://www.amarujala.com/rss/national-news.xml', lang: 'Hindi' },
    { name: 'Hindustan Times', url: 'https://www.hindustantimes.com/feeds/rss/india-news/rssfeed.xml', lang: 'English' },
    { name: 'The Hindu', url: 'https://www.thehindu.com/news/national/feeder/default.rss', lang: 'English' }
  ],
  
  'Indonesia': [
    { name: 'Tempo', url: 'https://www.tempo.co/rss/terbaru', lang: 'Indonesian' },
    { name: 'Antara News', url: 'https://www.antaranews.com/rss/terkini.xml', lang: 'Indonesian' },
    { name: 'CNN Indonesia', url: 'https://www.cnnindonesia.com/nasional/rss', lang: 'Indonesian' }
  ],
  
  'Belgium': [
    { name: 'De Standaard', url: 'https://www.standaard.be/rss/section/1f2838d4-99ea-49f0-9102-138784c7ea7c', lang: 'Dutch' },
    { name: 'Le Soir', url: 'https://www.lesoir.be/rss/section/actualite', lang: 'French' },
    { name: 'VRT NWS', url: 'https://www.vrt.be/vrtnws/nl.rss.articles.xml', lang: 'Dutch' }
  ],
  
  'Switzerland': [
    { name: 'SRF', url: 'https://www.srf.ch/news/bnf/rss/1646', lang: 'German' },
    { name: 'RTS Info', url: 'https://www.rts.ch/info/rss.xml', lang: 'French' },
    { name: 'Blick', url: 'https://www.blick.ch/news/rss.xml', lang: 'German' }
  ],
  
  'Denmark': [
    { name: 'DR Nyheder', url: 'https://www.dr.dk/nyheder/service/feeds/allenyheder', lang: 'Danish' },
    { name: 'Berlingske', url: 'https://www.berlingske.dk/rss', lang: 'Danish' },
    { name: 'TV2 News', url: 'https://nyhederne.tv2.dk/rss', lang: 'Danish' }
  ],
  
  'Portugal': [
    { name: 'RTP Notícias', url: 'https://www.rtp.pt/noticias/rss', lang: 'Portuguese' },
    { name: 'Observador', url: 'https://observador.pt/feed/', lang: 'Portuguese' },
    { name: 'Expresso', url: 'https://expresso.pt/rss', lang: 'Portuguese' }
  ],
  
  'Ireland': [
    { name: 'RTÉ News', url: 'https://www.rte.ie/rss/news.xml', lang: 'English' },
    { name: 'The Irish Times', url: 'https://www.irishtimes.com/cmlink/the-irish-times-news-1.1319192', lang: 'English' },
    { name: 'TG4 Nuacht', url: 'https://www.tg4.ie/ga/nuacht/rss/', lang: 'Irish' }
  ]
};

async function testAllPriorityCountries() {
  console.log('🚀 TEST DES FLUX RSS POUR PAYS PRIORITAIRES');
  console.log('════════════════════════════════════════════════════════════════════════\n');
  
  const allResults = {};
  
  for (const [country, feeds] of Object.entries(PRIORITY_COUNTRIES)) {
    const results = await findFeedsForCountry(country, feeds);
    allResults[country] = results;
    
    // Pause entre pays
    await new Promise(resolve => setTimeout(resolve, 1000));
  }
  
  // Résumé final
  console.log('\n\n');
  console.log('═'.repeat(70));
  console.log('📊 RÉSUMÉ FINAL');
  console.log('═'.repeat(70));
  console.log('');
  
  for (const [country, results] of Object.entries(allResults)) {
    const validFeeds = results.filter(r => r.success);
    const officialFeeds = results.filter(r => r.success && r.isOfficialLang);
    
    console.log(`${country}:`);
    console.log(`  Total testé: ${PRIORITY_COUNTRIES[country].length}`);
    console.log(`  ✅ Valides: ${validFeeds.length}`);
    console.log(`  ✅ En langue officielle: ${officialFeeds.length}`);
    
    if (officialFeeds.length > 0) {
      console.log(`  💡 Meilleur choix: ${officialFeeds[0].name} (${officialFeeds[0].url})`);
    }
    console.log('');
  }
}

// Exécuter si appelé directement
if (require.main === module) {
  testAllPriorityCountries().catch(console.error);
}

module.exports = { testAllPriorityCountries };
