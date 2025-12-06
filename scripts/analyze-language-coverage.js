const { MongoClient } = require('mongodb');
const { LANGUAGE_MAP, RSS_FEEDS } = require('../services/newsFeedService.js');

const MONGO_URI = process.env.MONGO_URI || 'mongodb://localhost:27017';
const DB_NAME = 'xcannes_dex';

async function analyzeLanguageCoverage() {
  const client = new MongoClient(MONGO_URI);
  
  try {
    await client.connect();
    const db = client.db(DB_NAME);
    
    console.log('\n🔍 ANALYSE COMPLÈTE DES LANGUES\n');
    console.log('='.repeat(80));
    
    // 1. Langues dans MongoDB (avec articles)
    const mongoLanguages = await db.collection('news_articles')
      .aggregate([
        { $group: { _id: '$language', count: { $sum: 1 } } },
        { $sort: { count: -1 } }
      ]).toArray();
    
    console.log('\n📦 1. LANGUES DANS MONGODB (avec articles):');
    console.log('-'.repeat(80));
    mongoLanguages.forEach((lang, i) => {
      console.log(`${(i+1).toString().padStart(3)}. ${lang._id.padEnd(20)} → ${lang.count.toString().padStart(5)} articles`);
    });
    console.log(`\nTotal: ${mongoLanguages.length} langues avec articles en base`);
    
    // 2. Langues dans RSS_FEEDS (sources configurées)
    const feedLanguages = {};
    RSS_FEEDS.forEach(feed => {
      const lang = feed.language;
      if (!feedLanguages[lang]) {
        feedLanguages[lang] = { feeds: 0, locales: new Set() };
      }
      feedLanguages[lang].feeds++;
      feed.locales.forEach(loc => feedLanguages[lang].locales.add(loc));
    });
    
    console.log('\n\n📡 2. LANGUES DANS RSS_FEEDS (sources configurées):');
    console.log('-'.repeat(80));
    Object.entries(feedLanguages)
      .sort((a, b) => b[1].feeds - a[1].feeds)
      .forEach(([lang, data], i) => {
        const locales = Array.from(data.locales).join(', ');
        console.log(`${(i+1).toString().padStart(3)}. ${lang.padEnd(20)} → ${data.feeds.toString().padStart(3)} feeds (locales: ${locales})`);
      });
    console.log(`\nTotal: ${Object.keys(feedLanguages).length} langues configurées dans RSS_FEEDS`);
    
    // 3. Langues dans LANGUAGE_MAP
    const languageMapValues = new Set(Object.values(LANGUAGE_MAP));
    console.log('\n\n🗺️  3. LANGUES DANS LANGUAGE_MAP:');
    console.log('-'.repeat(80));
    console.log(`Total: ${languageMapValues.size} langues uniques mappées`);
    console.log(`Codes: ${Object.keys(LANGUAGE_MAP).length} codes (avec variantes régionales)`);
    
    // 4. Langues dans LanguageSwitcher (frontend)
    const frontendLocales = [
      'en', 'fr', 'es', 'de', 'it', 'pt', 'nl', 'pl-PL', 'ru-RU', 'el-GR', 'tr-TR', 
      'da-DK', 'sv-SE', 'no-NO', 'fi-FI', 'is-IS', 'rm-CH', 'lb', 'zh', 'wuu', 'ja', 
      'ko', 'hi', 'th-TH', 'vi-VN', 'bn-BD', 'ur-PK', 'ar', 'ar-AE', 'ar-QA', 'ar-KW', 
      'ar-BH', 'ar-OM', 'ar-YE', 'ar-JO', 'ar-PS', 'ar-IQ', 'ar-LB', 'ar-SY', 'ar-EG', 
      'ar-SD', 'ar-MA', 'ar-DZ', 'ar-TN', 'ar-LY', 'ar-MR', 'sw-KE'
    ];
    
    console.log('\n\n🎨 4. LANGUES DANS LANGUAGESWITCHER (frontend):');
    console.log('-'.repeat(80));
    console.log(`Total: ${frontendLocales.length} locales disponibles pour l'utilisateur`);
    
    // 5. ANALYSE DES GAPS
    console.log('\n\n🚨 5. ANALYSE DES PROBLÈMES:\n');
    console.log('='.repeat(80));
    
    const mongoLangSet = new Set(mongoLanguages.map(l => l._id));
    const rssLangSet = new Set(Object.keys(feedLanguages));
    
    // Langues dans MongoDB SANS flux RSS configuré
    console.log('\n❌ Langues en MongoDB SANS flux RSS (données orphelines):');
    let orphans = 0;
    mongoLanguages.forEach(lang => {
      if (!rssLangSet.has(lang._id)) {
        console.log(`   - ${lang._id} (${lang.count} articles) ← AUCUN FLUX RSS`);
        orphans++;
      }
    });
    if (orphans === 0) console.log('   ✅ Aucun problème');
    
    // Flux RSS configurés SANS articles en base
    console.log('\n⚠️  Langues dans RSS_FEEDS SANS articles en MongoDB:');
    let noData = 0;
    Object.keys(feedLanguages).forEach(lang => {
      if (!mongoLangSet.has(lang)) {
        console.log(`   - ${lang} (${feedLanguages[lang].feeds} feeds configurés) ← PAS D'ARTICLES`);
        noData++;
      }
    });
    if (noData === 0) console.log('   ✅ Aucun problème');
    
    // Locales frontend SANS mapping
    console.log('\n🔴 Locales frontend SANS mapping backend:');
    let noMapping = 0;
    frontendLocales.forEach(locale => {
      if (!LANGUAGE_MAP[locale]) {
        console.log(`   - ${locale} ← NON MAPPÉ`);
        noMapping++;
      }
    });
    if (noMapping === 0) console.log('   ✅ Aucun problème');
    
    // Locales frontend AVEC mapping mais SANS données
    console.log('\n⚠️  Locales frontend mappées mais SANS articles:');
    let mappedNoData = 0;
    frontendLocales.forEach(locale => {
      const lang = LANGUAGE_MAP[locale];
      if (lang && !mongoLangSet.has(lang)) {
        console.log(`   - ${locale} → ${lang} ← PAS D'ARTICLES EN BASE`);
        mappedNoData++;
      }
    });
    if (mappedNoData === 0) console.log('   ✅ Aucun problème');
    
    // RECOMMANDATIONS
    console.log('\n\n💡 6. RECOMMANDATIONS:\n');
    console.log('='.repeat(80));
    
    if (noMapping > 0) {
      console.log(`\n🔧 URGENT - Ajouter ${noMapping} mapping(s) manquant(s) dans LANGUAGE_MAP`);
    }
    
    if (mappedNoData > 0) {
      console.log(`\n📰 Ajouter des flux RSS pour ${mappedNoData} langue(s) configurée(s) sans articles`);
      console.log('   OU retirer ces locales du LanguageSwitcher');
    }
    
    if (noData > 0) {
      console.log(`\n🔍 Vérifier pourquoi ${noData} flux RSS ne produisent pas d'articles`);
    }
    
    console.log('\n' + '='.repeat(80) + '\n');
    
  } catch (error) {
    console.error('❌ Erreur:', error.message);
  } finally {
    await client.close();
  }
}

analyzeLanguageCoverage();
