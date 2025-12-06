const Parser = require('rss-parser');
const parser = new Parser({ timeout: 15000, headers: { 'User-Agent': 'Mozilla/5.0' } });

const lastChance = [
  { country: 'Chile', name: '24Horas Chile', url: 'https://www.24horas.cl/rss/24horas/' },
  { country: 'Chile', name: 'Pulso', url: 'https://www.df.cl/rss/df.xml' },
  { country: 'Kuwait', name: 'Kuwait Times', url: 'https://kuwaittimes.com/rss' },
  { country: 'Kuwait', name: 'Middle East Online', url: 'https://middle-east-online.com/en/feed' },
  { country: 'Liechtenstein', name: 'Swiss Info (DE)', url: 'https://www.swissinfo.ch/ger/rss' }
];

async function test() {
  for (const feed of lastChance) {
    try {
      const result = await parser.parseURL(feed.url);
      if (result?.items?.length > 0) {
        console.log(`✅ ${feed.country} - ${feed.name}`);
        console.log(`   ${feed.url} (${result.items.length} articles)\n`);
      }
    } catch (e) {
      console.log(`❌ ${feed.country} - ${feed.name}: ${e.message.substring(0, 35)}\n`);
    }
    await new Promise(r => setTimeout(r, 800));
  }
}

test().catch(console.error);
