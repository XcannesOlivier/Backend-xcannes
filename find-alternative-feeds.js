const Parser = require('rss-parser');
const parser = new Parser({
  timeout: 15000,
  headers: {
    'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'
  }
});

const alternativeFeeds = {
  brunei: [
    { name: 'The Scoop', url: 'https://thescoop.co/feed/' },
    { name: 'Brunei Times (AllAfrica)', url: 'https://allafrica.com/tools/headlines/rdf/asia/headlines.rdf' }
  ],
  chile: [
    { name: 'BioBioChile', url: 'https://www.biobiochile.cl/lista/feed.rss' },
    { name: 'T13', url: 'https://www.t13.cl/rss' },
    { name: 'Cooperativa', url: 'https://www.cooperativa.cl/noticias/site/tax/port/all/rss.xml' }
  ],
  dominica: [
    { name: 'Dominica News Online (alt)', url: 'https://dominicanewsonline.com/feed' },
    { name: 'Caribbean News', url: 'https://caribbeannationalweekly.com/feed/' }
  ],
  dominican: [
    { name: 'Diario Libre', url: 'https://www.diariolibre.com/rss/portada.xml' },
    { name: 'El Nacional', url: 'https://elnacional.com.do/feed/' },
    { name: 'Listín Diario', url: 'https://listindiario.com/rss/' }
  ],
  salvador: [
    { name: 'El Diario de Hoy', url: 'https://www.elsalvador.com/feed/' },
    { name: 'El Salvador Times', url: 'https://www.elsalvadortimes.com/feed/' }
  ],
  guineabissau: [
    { name: 'AllAfrica Guinea-Bissau', url: 'https://allafrica.com/tools/headlines/rdf/guinea/bissau/headlines.rdf' },
    { name: 'Guinea-Bissau News', url: 'https://guinee-bissau.net/feed/' }
  ],
  kosovo: [
    { name: 'Koha', url: 'https://www.koha.net/rss/' },
    { name: 'Telegrafi', url: 'https://telegrafi.com/feed/' }
  ],
  kuwait: [
    { name: 'Kuwait Times', url: 'https://www.kuwaittimes.com/feed/' },
    { name: 'Arab Times', url: 'https://www.arabtimesonline.com/feed/' }
  ],
  liechtenstein: [
    { name: 'Vaterland (main)', url: 'https://www.vaterland.li/rss' },
    { name: 'Liechtensteiner Volksblatt', url: 'https://www.volksblatt.li/rss.aspx' }
  ]
};

async function testFeed(name, url) {
  try {
    const result = await parser.parseURL(url);
    if (result && result.items && result.items.length > 0) {
      return { name, url, status: 'OK', articles: result.items.length, title: result.items[0].title };
    }
    return { name, url, status: 'EMPTY' };
  } catch (error) {
    return { name, url, status: 'ERROR', error: error.message.substring(0, 50) };
  }
}

async function findBestFeeds() {
  console.log('🔍 RECHERCHE DE FLUX RSS ALTERNATIFS...\n');
  
  for (const [country, feeds] of Object.entries(alternativeFeeds)) {
    console.log(`\n📍 ${country.toUpperCase()}:`);
    for (const feed of feeds) {
      const result = await testFeed(feed.name, feed.url);
      if (result.status === 'OK') {
        console.log(`   ✅ ${result.name}`);
        console.log(`      URL: ${result.url}`);
        console.log(`      Articles: ${result.articles}`);
        console.log(`      Titre: "${result.title?.substring(0, 50)}..."`);
      } else {
        console.log(`   ❌ ${result.name} - ${result.status}: ${result.error || 'No content'}`);
      }
      await new Promise(resolve => setTimeout(resolve, 800));
    }
  }
}

findBestFeeds().catch(console.error);
