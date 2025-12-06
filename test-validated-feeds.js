const Parser = require('rss-parser');
const parser = new Parser({ timeout: 15000, headers: { 'User-Agent': 'Mozilla/5.0' } });

const validatedFeeds = [
  { country: '🇧🇳 Brunei', name: 'The Scoop', url: 'https://thescoop.co/feed/', lang: 'Malay/English' },
  { country: '🇧🇮 Burundi', name: 'Iwacu', url: 'https://www.iwacu-burundi.org/feed/', lang: 'French' },
  { country: '🇩🇲 Dominica', name: 'Caribbean Weekly', url: 'https://caribbeannationalweekly.com/feed/', lang: 'English' },
  { country: '🇩🇴 Dominican Rep.', name: 'Diario Libre', url: 'https://www.diariolibre.com/rss/portada.xml', lang: 'Spanish' },
  { country: '🇸🇻 El Salvador', name: 'El Diario de Hoy', url: 'https://www.elsalvador.com/feed/', lang: 'Spanish' },
  { country: '🇬🇼 Guinea-Bissau', name: 'PanAfrican Visions', url: 'https://panafricanvisions.com/feed/', lang: 'English/Portuguese' },
  { country: '🇽🇰 Kosovo', name: 'Koha.net', url: 'https://www.koha.net/rss/', lang: 'Albanian' }
];

async function finalTest() {
  console.log('═══════════════════════════════════════════════════════════');
  console.log('   ✅ FLUX RSS VALIDÉS ET FONCTIONNELS');
  console.log('═══════════════════════════════════════════════════════════\n');
  
  let success = 0;
  for (const feed of validatedFeeds) {
    try {
      const result = await parser.parseURL(feed.url);
      if (result?.items?.length > 0) {
        console.log(`✅ ${feed.country} - ${feed.name}`);
        console.log(`   Langue: ${feed.lang}`);
        console.log(`   Articles: ${result.items.length}`);
        console.log(`   Dernier: "${result.items[0].title?.substring(0, 45)}..."\n`);
        success++;
      }
    } catch (e) {
      console.log(`❌ ${feed.country} - ${feed.name}: ${e.message.substring(0, 30)}\n`);
    }
    await new Promise(r => setTimeout(r, 600));
  }
  
  console.log('═══════════════════════════════════════════════════════════');
  console.log(`   📊 RÉSULTAT: ${success}/${validatedFeeds.length} flux validés`);
  console.log('═══════════════════════════════════════════════════════════\n');
  
  console.log('⚠️  PAYS AVEC FLUX RSS LIMITÉS (à commenter):');
  console.log('   • 🇨🇱 Chile - Flux RSS nationaux indisponibles');
  console.log('   • 🇰🇼 Kuwait - Flux RSS nationaux indisponibles');  
  console.log('   • 🇱🇮 Liechtenstein - Flux RSS nationaux indisponibles');
  console.log('\n═══════════════════════════════════════════════════════════');
}

finalTest().catch(console.error);
