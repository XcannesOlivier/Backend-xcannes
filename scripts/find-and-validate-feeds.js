const Parser = require('rss-parser');
const parser = new Parser({ 
  timeout: 10000,
  headers: {
    'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'
  }
});

// Langues officielles par pays
const OFFICIAL_LANGUAGES = {
  'Afghanistan': ['Dari', 'Pashto'],
  'United States': ['English'],
  'India': ['Hindi', 'English'],
  'Indonesia': ['Indonesian'],
  'Belgium': ['Dutch', 'French', 'German'],
  'Switzerland': ['German', 'French', 'Italian', 'Romansh'],
  'Denmark': ['Danish'],
  'Ethiopia': ['Amharic'],
  'Georgia': ['Georgian'],
  'Haiti': ['French', 'Haitian Creole'],
  'Iraq': ['Arabic', 'Kurdish'],
  'Ireland': ['Irish', 'English'],
  'Kazakhstan': ['Kazakh', 'Russian'],
  'Kuwait': ['Arabic'],
  'Libya': ['Arabic'],
  'Luxembourg': ['Luxembourgish', 'French', 'German'],
  'Maldives': ['Dhivehi'],
  'Nepal': ['Nepali'],
  'Oman': ['Arabic'],
  'Portugal': ['Portuguese'],
  'Qatar': ['Arabic'],
  'Somalia': ['Somali', 'Arabic'],
  'United Arab Emirates': ['Arabic'],
  'Yemen': ['Arabic']
};

async function testFeed(url, expectedLang) {
  try {
    const feed = await parser.parseURL(url);
    const items = feed.items || [];
    
    return {
      success: true,
      title: feed.title || 'N/A',
      language: feed.language || 'Unknown',
      articles: items.length,
      firstTitle: items[0]?.title || 'N/A',
      firstDate: items[0]?.pubDate || 'N/A'
    };
  } catch (err) {
    return {
      success: false,
      error: err.message
    };
  }
}

async function findFeedsForCountry(country, feeds) {
  const officialLangs = OFFICIAL_LANGUAGES[country] || ['English'];
  
  console.log(`\n${'═'.repeat(70)}`);
  console.log(`🔍 ${country.toUpperCase()}`);
  console.log(`📚 Langues officielles: ${officialLangs.join(', ')}`);
  console.log(`${'═'.repeat(70)}\n`);
  
  const results = [];
  
  for (const feed of feeds) {
    process.stdout.write(`Test: ${feed.name} (${feed.lang})...`);
    
    const result = await testFeed(feed.url, feed.lang);
    
    if (result.success) {
      const isOfficialLang = officialLangs.some(lang => 
        feed.lang.toLowerCase().includes(lang.toLowerCase()) ||
        result.language.toLowerCase().includes(lang.toLowerCase())
      );
      
      console.log(` ✅ ${result.articles} articles`);
      console.log(`   Titre du feed: ${result.title}`);
      console.log(`   Langue détectée: ${result.language}`);
      console.log(`   ${isOfficialLang ? '✅' : '⚠️'} Langue ${isOfficialLang ? 'officielle' : 'non-officielle'}`);
      console.log(`   Premier article: ${result.firstTitle.substring(0, 80)}...`);
      console.log('');
      
      results.push({
        ...feed,
        ...result,
        isOfficialLang
      });
    } else {
      console.log(` ❌ ${result.error}`);
    }
  }
  
  // Résumé
  if (results.length > 0) {
    console.log('📊 FLUX VALIDES:\n');
    results.forEach((r, i) => {
      console.log(`${i + 1}. ${r.name} (${r.lang})`);
      console.log(`   URL: ${r.url}`);
      console.log(`   ${r.articles} articles | Langue: ${r.language} ${r.isOfficialLang ? '✅' : '⚠️'}`);
      console.log('');
    });
    
    const officialFeeds = results.filter(r => r.isOfficialLang);
    if (officialFeeds.length > 0) {
      console.log('✅ RECOMMANDATION: Utiliser un des flux en langue officielle ci-dessus\n');
    } else {
      console.log('⚠️  ATTENTION: Aucun flux trouvé en langue officielle\n');
    }
  } else {
    console.log('❌ Aucun flux valide trouvé pour ce pays\n');
  }
  
  return results;
}

// Export pour utilisation
module.exports = { testFeed, findFeedsForCountry, OFFICIAL_LANGUAGES };

// Si exécuté directement, afficher l'usage
if (require.main === module) {
  console.log('Usage: node find-and-validate-feeds.js');
  console.log('');
  console.log('Exemple dans un autre script:');
  console.log('');
  console.log('const { findFeedsForCountry } = require("./find-and-validate-feeds");');
  console.log('');
  console.log('const feeds = [');
  console.log('  { name: "Example News", url: "https://example.com/rss", lang: "English" }');
  console.log('];');
  console.log('');
  console.log('findFeedsForCountry("United States", feeds);');
}
