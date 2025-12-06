const { RSS_FEEDS } = require('../services/newsFeedService.js');

// Générer un mapping locale → pays depuis RSS_FEEDS
const LOCALE_TO_COUNTRY = {};

RSS_FEEDS.forEach(feed => {
  feed.locales.forEach(locale => {
    // Si le pays n'est pas déjà assigné pour ce locale, l'ajouter
    if (!LOCALE_TO_COUNTRY[locale]) {
      LOCALE_TO_COUNTRY[locale] = [];
    }
    if (!LOCALE_TO_COUNTRY[locale].includes(feed.country)) {
      LOCALE_TO_COUNTRY[locale].push(feed.country);
    }
  });
});

console.log('\n📍 MAPPING LOCALE → PAYS\n');
console.log('='.repeat(80));

// Afficher le mapping
Object.keys(LOCALE_TO_COUNTRY).sort().forEach(locale => {
  const countries = LOCALE_TO_COUNTRY[locale];
  console.log(`${locale.padEnd(6)} → ${countries.join(', ')}`);
});

console.log('\n='.repeat(80));
console.log(`\n📊 Total: ${Object.keys(LOCALE_TO_COUNTRY).length} locales\n`);

// Identifier les locales avec plusieurs pays
const multiCountry = Object.entries(LOCALE_TO_COUNTRY).filter(([_, countries]) => countries.length > 1);
if (multiCountry.length > 0) {
  console.log(`⚠️  ${multiCountry.length} locales avec plusieurs pays:\n`);
  multiCountry.forEach(([locale, countries]) => {
    console.log(`   ${locale}: ${countries.join(', ')}`);
  });
  console.log('');
}
