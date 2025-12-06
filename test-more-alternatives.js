const Parser = require('rss-parser');
const parser = new Parser({ timeout: 15000, headers: { 'User-Agent': 'Mozilla/5.0' } });

const alternativesToTest = [
  // Chile
  { country: 'Chile', name: 'La Tercera (ADN)', url: 'https://www.adnradio.cl/rss/' },
  { country: 'Chile', name: 'CNN Chile', url: 'https://www.cnnchile.com/feed/' },
  { country: 'Chile', name: 'El Mercurio', url: 'https://digital.elmercurio.com/2014/rss/rss.asp' },
  // Guinea-Bissau
  { country: 'Guinea-Bissau', name: 'AllAfrica GB', url: 'https://allafrica.com/guinea-bissau/rss.rdf' },
  { country: 'Guinea-Bissau', name: 'PanAfricanVisions', url: 'https://panafricanvisions.com/feed/' },
  //  Kuwait
  { country: 'Kuwait', name: 'KUNA AR', url: 'https://www.kuna.net.kw/RSS/ar.xml' },
  { country: 'Kuwait', name: 'Kuwait Local', url: 'https://news.kuwaittimes.com/feed/' },
  // Liechtenstein
  { country: 'Liechtenstein', name: 'L.INSIDE', url: 'https://www.l-inside.li/feed' },
  { country: 'Liechtenstein', name: 'Radio L', url: 'https://www.radiol.li/rss' }
];

async function test() {
  console.log('🔍 Recherche flux alternatifs finaux...\n');
  for (const feed of alternativesToTest) {
    try {
      const result = await parser.parseURL(feed.url);
      if (result?.items?.length > 0) {
        console.log(`✅ ${feed.country} - ${feed.name}`);
        console.log(`   URL: ${feed.url}`);
        console.log(`   Articles: ${result.items.length}`);
        console.log(`   Exemple: "${result.items[0].title?.substring(0, 50)}..."\n`);
      } else {
        console.log(`⚠️  ${feed.country} - ${feed.name}: Vide\n`);
      }
    } catch (e) {
      console.log(`❌ ${feed.country} - ${feed.name}: ${e.message.substring(0, 40)}\n`);
    }
    await new Promise(r => setTimeout(r, 800));
  }
}

test().catch(console.error);
