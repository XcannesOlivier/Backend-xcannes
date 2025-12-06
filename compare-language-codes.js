const frontendCodes = [
  'en', 'fr', 'es', 'de',  // Main languages
  'it', 'pt', 'nl', 'pl-PL', 'ru-RU', 'el-GR', 'tr-TR', 'da-DK', 'sv-SE', 'no-NO', 'fi-FI', 'is-IS', 'rm-CH', 'lb',  // Europe
  'zh', 'wuu', 'ja', 'ko', 'hi', 'th-TH', 'vi-VN', 'bn-BD', 'ur-PK',  // Asia
  'ar', 'ar-AE', 'ar-QA', 'ar-KW', 'ar-BH', 'ar-OM', 'ar-YE', 'ar-JO', 'ar-PS', 'ar-IQ', 'ar-LB', 'ar-SY',  // Middle East
  'ar-EG', 'ar-SD', 'ar-MA', 'ar-DZ', 'ar-TN', 'ar-LY', 'ar-MR', 'sw-KE'  // Africa
];

const LANGUAGE_MAP = {
  'en': 'English',      'fr': 'French',       'es': 'Spanish',      'ar': 'Arabic',       'ru': 'Russian',
  'de': 'German',       'it': 'Italian',      'pt': 'Portuguese',   'nl': 'Dutch',        'sv': 'Swedish',
  'pl': 'Polish',       'el': 'Greek',        'da': 'Danish',       'fi': 'Finnish',      'no': 'Norwegian',
  'hu': 'Hungarian',    'cs': 'Czech',        'sk': 'Slovak',       'ro': 'Romanian',     'bg': 'Bulgarian',
  'hr': 'Croatian',     'sr': 'Serbian',      'bs': 'Bosnian',      'sl': 'Slovenian',    'mk': 'Macedonian',
  'sq': 'Albanian',     'et': 'Estonian',     'lv': 'Latvian',      'lt': 'Lithuanian',   'is': 'Icelandic',
  'uk': 'Ukrainian',    'be': 'Belarusian',   'ca': 'Catalan',
  'zh': 'Chinese',      'ja': 'Japanese',     'ko': 'Korean',       'hi': 'Hindi',        'bn': 'Bengali',
  'vi': 'Vietnamese',   'th': 'Thai',         'id': 'Indonesian',   'ms': 'Malay',        'my': 'Burmese',
  'km': 'Khmer',        'lo': 'Lao',          'ne': 'Nepali',       'dv': 'Dhivehi',      'ka': 'Georgian',
  'hy': 'Armenian',     'az': 'Azerbaijani',  'mn': 'Mongolian',
  'fa': 'Persian',      'fa-af': 'Dari',      'prs': 'Dari',        'he': 'Hebrew',       'tr': 'Turkish',
  'cnr': 'Montenegrin', 'me': 'Montenegrin',
  'so': 'Somali',       'sw': 'Swati',
  'sr-latn': 'Serbian', 'sr-cyrl': 'Serbian', 'zh-cn': 'Chinese',   'zh-tw': 'Chinese',   'pt-br': 'Portuguese',
  'pt-pt': 'Portuguese','en-us': 'English',   'en-gb': 'English',   'es-es': 'Spanish',   'es-mx': 'Spanish',
  'fr-fr': 'French',    'fr-ca': 'French',    'ar-sa': 'Arabic',    'ar-eg': 'Arabic'
};

console.log('\n🔍 ANALYSE DES CODES FRONTEND vs BACKEND\n');
console.log('='.repeat(70));

const missing = [];

frontendCodes.forEach(code => {
  const baseCode = code.split('-')[0];
  if (!LANGUAGE_MAP[code] && !LANGUAGE_MAP[baseCode]) {
    missing.push(code);
  }
});

console.log('\n📊 CODES À AJOUTER AU LANGUAGE_MAP:\n');
const toAdd = {};

// Vérifier chaque code frontend
frontendCodes.forEach(code => {
  if (!LANGUAGE_MAP[code]) {
    const baseCode = code.split('-')[0];
    const baseLang = LANGUAGE_MAP[baseCode];
    
    if (baseLang) {
      toAdd[code] = baseLang;
    } else {
      // Codes spéciaux
      if (code === 'wuu') toAdd[code] = 'Wu Chinese';
      if (code === 'rm-CH') toAdd[code] = 'Romansh';
      if (code === 'lb') toAdd[code] = 'Luxembourgish';
      if (code === 'ur-PK' || code === 'ur') toAdd[code] = 'Urdu';
      if (code === 'sw-KE') toAdd[code] = 'Swahili';
    }
  }
});

Object.entries(toAdd).sort().forEach(([code, lang]) => {
  console.log(`  '${code}': '${lang}',`);
});

console.log('\n' + '='.repeat(70));
console.log(`\nTotal à ajouter: ${Object.keys(toAdd).length}`);
console.log('\n✅ Ces codes permettront la correspondance complète frontend ↔ backend\n');
