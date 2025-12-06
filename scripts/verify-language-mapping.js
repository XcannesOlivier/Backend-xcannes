const { LANGUAGE_MAP } = require('../services/newsFeedService.js');

const frontendLocales = [
  'en', 'fr', 'es', 'de', 'it', 'pt', 'nl', 'pl-PL', 'ru-RU', 'el-GR', 'tr-TR', 
  'da-DK', 'sv-SE', 'no-NO', 'fi-FI', 'is-IS', 'rm-CH', 'lb', 'zh', 'wuu', 'ja', 
  'ko', 'hi', 'th-TH', 'vi-VN', 'bn-BD', 'ur-PK', 'ar', 'ar-AE', 'ar-QA', 'ar-KW', 
  'ar-BH', 'ar-OM', 'ar-YE', 'ar-JO', 'ar-PS', 'ar-IQ', 'ar-LB', 'ar-SY', 'ar-EG', 
  'ar-SD', 'ar-MA', 'ar-DZ', 'ar-TN', 'ar-LY', 'ar-MR', 'sw-KE'
];

const mongoLanguages = [
  'English', 'Spanish', 'French', 'Arabic', 'Russian', 'Portuguese', 'German',
  'Italian', 'Dutch', 'Greek', 'Indonesian', 'Persian', 'Albanian', 'Romanian',
  'Bengali', 'Croatian', 'Armenian', 'Serbian', 'Belarusian', 'Finnish',
  'Montenegrin', 'Turkish', 'Estonian', 'Hebrew', 'Swedish', 'Bosnian', 'Thai',
  'Norwegian', 'Hungarian', 'Latvian', 'Polish', 'Ukrainian', 'Bulgarian',
  'Vietnamese', 'Czech', 'Nepali', 'Azerbaijani', 'Danish', 'Macedonian',
  'Chinese', 'Icelandic', 'Mongolian', 'Catalan', 'Dari', 'Khmer', 'Georgian',
  'Malay', 'Korean', 'Japanese', 'Lithuanian', 'Slovak', 'Slovenian', 'Hindi',
  'Dhivehi', 'Burmese', 'Somali'
];

console.log('\n🔍 VÉRIFICATION DU MAPPING FRONTEND → MONGODB\n');
console.log('='.repeat(70));

let issues = [];
let successful = [];

// Vérifier chaque locale frontend
frontendLocales.forEach(locale => {
  const mappedLanguage = LANGUAGE_MAP[locale];
  
  if (!mappedLanguage) {
    issues.push({ locale, issue: '❌ Non mappé dans LANGUAGE_MAP' });
  } else if (!mongoLanguages.includes(mappedLanguage)) {
    issues.push({ locale, mappedLanguage, issue: '⚠️  Langue absente en MongoDB' });
  } else {
    successful.push({ locale, mappedLanguage });
  }
});

// Afficher les mappings réussis
console.log('\n✅ MAPPINGS CORRECTS:\n');
successful.forEach(s => {
  console.log(`  ${s.locale.padEnd(10)} → ${s.mappedLanguage}`);
});

// Afficher les problèmes
if (issues.length > 0) {
  console.log('\n\n❌ PROBLÈMES DÉTECTÉS:\n');
  issues.forEach(i => {
    if (i.mappedLanguage) {
      console.log(`  ${i.locale.padEnd(10)} → ${i.mappedLanguage.padEnd(20)} ${i.issue}`);
    } else {
      console.log(`  ${i.locale.padEnd(10)} ${i.issue}`);
    }
  });
} else {
  console.log('\n\n🎉 TOUS LES MAPPINGS SONT PARFAITS !');
}

// Statistiques
console.log('\n' + '='.repeat(70));
console.log(`📊 STATISTIQUES:`);
console.log(`  - Locales frontend: ${frontendLocales.length}`);
console.log(`  - Mappings valides: ${successful.length}`);
console.log(`  - Problèmes: ${issues.length}`);
console.log(`  - Taux de succès: ${((successful.length / frontendLocales.length) * 100).toFixed(1)}%`);
console.log('='.repeat(70) + '\n');
