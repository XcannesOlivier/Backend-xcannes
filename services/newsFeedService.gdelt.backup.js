require('dotenv').config({ path: require('path').resolve(__dirname, '../.env') });

const { mongoClient } = require('../utils/mongoClient');

// Mapping des codes i18n vers les noms de langue GDELT (47 locales Xcannes)
const LANGUAGE_MAP = {
  "en": "English",
  "fr": "French",
  "es": "Spanish",
  "zh": "Chinese",
  "ko": "Korean",
  "ja": "Japanese",
  "pt": "Portuguese",
  "hi": "Hindi",
  "de": "German",
  "nl": "Dutch",
  "it": "Italian",
  "ar": "Arabic",
  "ar-AE": "Arabic",
  "ar-QA": "Arabic",
  "ar-KW": "Arabic",
  "ar-BH": "Arabic",
  "ar-OM": "Arabic",
  "ar-YE": "Arabic",
  "ar-EG": "Arabic",
  "ar-SD": "Arabic",
  "ar-LB": "Arabic",
  "ar-SY": "Arabic",
  "ar-MA": "Arabic",
  "ar-DZ": "Arabic",
  "ar-TN": "Arabic",
  "ar-LY": "Arabic",
  "ar-MR": "Arabic",
  "ar-JO": "Arabic",
  "ar-PS": "Arabic",
  "ar-IQ": "Arabic",
  "rm-CH": "Romansh",
  "lb": "Luxembourgish",
  "da-DK": "Danish",
  "sv-SE": "Swedish",
  "no-NO": "Norwegian",
  "fi-FI": "Finnish",
  "is-IS": "Icelandic",
  "pl-PL": "Polish",
  "ru-RU": "Russian",
  "el-GR": "Greek",
  "tr-TR": "Turkish",
  "th-TH": "Thai",
  "vi-VN": "Vietnamese",
  "bn-BD": "Bengali",
  "ur-PK": "Urdu",
  "wuu": "Chinese",
  "sw-KE": "Swahili"
};

const MAX_ARTICLES_PER_LANGUAGE = 100;
const COLLECTION_NAME = 'news_articles';

/**
 * Récupère les articles depuis GDELT
 */
async function fetchGDELTArticles(category = "finance") {
  try {
    const query = `${category} stock market economy`;
    const url = `https://api.gdeltproject.org/api/v2/doc/doc?query=${encodeURIComponent(query)}&mode=ArtList&maxrecords=250&format=json&sort=DateDesc`;
    
    const response = await fetch(url);
    if (!response.ok) {
      throw new Error(`GDELT API error: ${response.status}`);
    }
    
    const data = await response.json();
    
    if (!data.articles || !Array.isArray(data.articles)) {
      console.warn('[NewsFeed] No articles in GDELT response');
      return [];
    }
    
    // Filtrer : titre valide + URL (image optionnelle pour maximiser diversité)
    const filtered = data.articles.filter(article => {
      return article.title && 
             article.title.length > 10 &&
             article.url;
    });
    
    console.log(`[NewsFeed] GDELT returned ${data.articles.length} articles, ${filtered.length} valid`);
    
    return filtered.map(article => ({
      title: article.title,
      description: article.domain,
      image: article.socialimage || '',  // Image optionnelle
      url: article.url,
      publishedAt: new Date(
        article.seendate.replace(/(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})Z/, '$1-$2-$3T$4:$5:$6Z')
      ),
      source: article.domain,
      language: article.language || "English",
      country: article.sourcecountry || "US"
    }));
  } catch (error) {
    console.error('[NewsFeed] Error fetching GDELT:', error);
    return [];
  }
}

/**
 * Stocke les articles dans MongoDB avec déduplication
 */
async function storeArticles(articles) {
  if (!articles || articles.length === 0) {
    console.log('[NewsFeed] No articles to store');
    return 0;
  }

  try {
    // Connecter à MongoDB
    const db = await mongoClient.connect();
    if (!db) {
      console.warn('[NewsFeed] MongoDB not available, skipping storage');
      return 0;
    }
    
    const collection = db.collection(COLLECTION_NAME);

    // Créer un index unique sur l'URL si pas déjà créé
    await collection.createIndex({ url: 1 }, { unique: true, background: true });
    await collection.createIndex({ language: 1, publishedAt: -1 }, { background: true });
    
    // TTL index: supprimer automatiquement les articles après 90 jours
    await collection.createIndex(
      { createdAt: 1 }, 
      { expireAfterSeconds: 90 * 24 * 60 * 60, background: true }
    );

    let insertedCount = 0;
    let duplicateCount = 0;

    // Insérer les articles un par un (MongoDB gère la déduplication via l'index unique)
    for (const article of articles) {
      try {
        await collection.insertOne({
          ...article,
          createdAt: new Date(),
          lastSeen: new Date()
        });
        insertedCount++;
      } catch (err) {
        if (err.code === 11000) {
          // Duplicate key - mettre à jour lastSeen
          duplicateCount++;
          await collection.updateOne(
            { url: article.url },
            { $set: { lastSeen: new Date() } }
          );
        } else {
          console.error('[NewsFeed] Error inserting article:', err);
        }
      }
    }

    console.log(`[NewsFeed] Stored ${insertedCount} new articles, ${duplicateCount} duplicates skipped`);
    
    // Nettoyer les vieux articles (garde max 100 par langue)
    await cleanupOldArticles();
    
    return insertedCount;
  } catch (error) {
    console.error('[NewsFeed] Error storing articles:', error);
    throw error;
  }
}

/**
 * Nettoie les vieux articles pour garder max 100 par langue
 */
async function cleanupOldArticles() {
  try {
    const db = await mongoClient.connect();
    if (!db) return;
    
    const collection = db.collection(COLLECTION_NAME);

    // Récupérer toutes les langues uniques
    const languages = await collection.distinct('language');

    for (const language of languages) {
      // Compter les articles pour cette langue
      const count = await collection.countDocuments({ language });
      
      if (count > MAX_ARTICLES_PER_LANGUAGE) {
        // Récupérer les articles à supprimer (les plus vieux)
        const toDelete = await collection
          .find({ language })
          .sort({ publishedAt: 1 })
          .limit(count - MAX_ARTICLES_PER_LANGUAGE)
          .toArray();
        
        if (toDelete.length > 0) {
          const idsToDelete = toDelete.map(doc => doc._id);
          const result = await collection.deleteMany({ _id: { $in: idsToDelete } });
          console.log(`[NewsFeed] Cleaned up ${result.deletedCount} old ${language} articles`);
        }
      }
    }
  } catch (error) {
    console.error('[NewsFeed] Error cleaning up articles:', error);
  }
}

/**
 * Récupère les articles depuis MongoDB avec filtrage par langue
 */
async function getArticles(language = "English", limit = 20) {
  try {
    const db = await mongoClient.connect();
    if (!db) {
      console.warn('[NewsFeed] MongoDB not available');
      return [];
    }
    
    const collection = db.collection(COLLECTION_NAME);

    // Filtre : articles des dernières 24 heures uniquement
    const last24h = new Date(Date.now() - 24 * 60 * 60 * 1000);

    // Récupérer les articles dans la langue demandée (24h max)
    let articles = await collection
      .find({ 
        language,
        publishedAt: { $gte: last24h }
      })
      .sort({ publishedAt: -1 })
      .limit(limit)
      .toArray();

    // Fallback sur English si pas assez d'articles dans la langue cible
    if (articles.length < 5 && language !== "English") {
      console.log(`[NewsFeed] Not enough ${language} articles (24h), falling back to English`);
      articles = await collection
        .find({ 
          language: "English",
          publishedAt: { $gte: last24h }
        })
        .sort({ publishedAt: -1 })
        .limit(limit)
        .toArray();
    }

    return articles.map(article => ({
      title: article.title,
      description: article.description,
      image: article.image,
      url: article.url,
      publishedAt: article.publishedAt,
      source: article.source,
      language: article.language,
      country: article.country
    }));
  } catch (error) {
    console.error('[NewsFeed] Error getting articles:', error);
    return [];
  }
}

/**
 * Mapping pays → médias majeurs identifiés via GDELT
 * Chaque pays a ses médias locaux les plus indexés
 */
const COUNTRY_MEDIA = {
  // Arabie Saoudite (ar-SA)
  'saudi-arabia': {
    language: 'Arabic',
    localeVariants: ['ar', 'ar-SA'],
    media: ['argaam.com', 'alwatan.com.sa', 'okaz.com.sa', 'sabq.org', 'alriyadh.com'],
    topics: ['economy', 'finance', 'business', 'riyadh', 'market']
  },
  
  // Émirats Arabes Unis (ar-AE)
  'uae': {
    language: 'Arabic',
    localeVariants: ['ar-AE'],
    media: ['emaratalyoum.com', 'albayan.ae', 'aletihad.ae', 'arabic.arabianbusiness.com'],
    topics: ['economy', 'dubai', 'business', 'finance', 'market']
  },
  
  // Égypte (ar-EG)
  'egypt': {
    language: 'Arabic',
    localeVariants: ['ar-EG'],
    media: ['dostor.org', 'almasryalyoum.com', 'vetogate.com', 'shorouknews.com', 'elwatannews.com'],
    topics: ['economy', 'cairo', 'finance', 'politics', 'business']
  },
  
  // Qatar (ar-QA)
  'qatar': {
    language: 'Arabic',
    localeVariants: ['ar-QA'],
    media: ['al-sharq.com', 'thepeninsulaqatar.com'],
    topics: ['economy', 'doha', 'finance', 'business']
  },
  
  // Koweït (ar-KW)
  'kuwait': {
    language: 'Arabic',
    localeVariants: ['ar-KW'],
    media: ['annaharkw.com'],
    topics: ['economy', 'kuwait', 'finance', 'business']
  },
  
  // À compléter pour les autres pays...
  // France (fr)
  'france': {
    language: 'French',
    localeVariants: ['fr'],
    media: ['lemonde.fr', 'lesechos.fr', 'lefigaro.fr'],
    topics: ['economie', 'finance', 'bourse', 'paris']
  },
  
  // Chine (zh)
  'china': {
    language: 'Chinese',
    localeVariants: ['zh'],
    media: ['163.com', 'sina.com.cn', 'caixin.com'],
    topics: ['economy', 'finance', 'shanghai', 'beijing']
  },
};

/**
 * Génère des requêtes GDELT ciblant les médias majeurs de chaque pays
 */
function generateMultilingualQueries() {
  const queries = [];
  
  // Requêtes générales crypto/finance (anglais)
  queries.push(
    'cryptocurrency bitcoin trading',
    'forex currency exchange',
    'stock market finance',
    'central bank interest rates',
    'commodities gold oil'
  );
  
  // Générer requêtes par pays → médias + topics
  for (const [country, config] of Object.entries(COUNTRY_MEDIA)) {
    // Pour chaque média majeur du pays
    config.media.forEach(domain => {
      // Utiliser les 2 premiers topics
      const topicStr = config.topics.slice(0, 2).join(' ');
      queries.push(`${domain} ${topicStr}`);
    });
  }
  
  return queries;
}

/**
 * Tâche cron pour récupérer et stocker les articles
 */
async function fetchAndStoreNews() {
  const timestamp = new Date().toISOString();
  console.log(`[NewsFeed] [${timestamp}] Starting news fetch cycle...`);
  
  try {
    // Générer toutes les requêtes multilingues (pays + mots-clés traduits)
    const allQueries = generateMultilingualQueries();
    
    console.log(`[NewsFeed] [${timestamp}] Fetching from ${allQueries.length} multilingual queries...`);
    
    let allArticles = [];
    let queryCount = 0;
    
    for (const query of allQueries) {
      const articles = await fetchGDELTArticles(query);
      allArticles = allArticles.concat(articles);
      console.log(`[NewsFeed] [${timestamp}] Query "${query}": ${articles.length} articles`);
    }
    
    // Dédupliquer par URL avant stockage
    const uniqueMap = new Map();
    allArticles.forEach(article => {
      if (!uniqueMap.has(article.url)) {
        uniqueMap.set(article.url, article);
      }
    });
    
    const uniqueArticles = Array.from(uniqueMap.values());
    console.log(`[NewsFeed] [${timestamp}] Total unique articles: ${uniqueArticles.length} (from ${allArticles.length})`);
    
    if (uniqueArticles.length > 0) {
      const stored = await storeArticles(uniqueArticles);
      console.log(`[NewsFeed] [${timestamp}] Cycle complete: ${stored} new articles stored`);
    } else {
      console.log(`[NewsFeed] [${timestamp}] No articles fetched from GDELT`);
    }
  } catch (error) {
    console.error(`[NewsFeed] [${timestamp}] Error in fetch cycle:`, error);
  }
}

/**
 * Démarre le service avec cron toutes les 15 minutes
 */
async function startNewsFeedService() {
  console.log('[NewsFeed] Starting news feed service...');
  console.log('[NewsFeed] Will fetch GDELT every 15 minutes');
  
  // Fetch immédiat au démarrage
  await fetchAndStoreNews();
  
  // Puis toutes les 15 minutes
  const intervalMs = 15 * 60 * 1000;
  setInterval(fetchAndStoreNews, intervalMs);
  
  console.log(`[NewsFeed] Service started successfully (interval: ${intervalMs}ms = 15 min)`);
}

module.exports = {
  startNewsFeedService,
  getArticles,
  fetchAndStoreNews,
  LANGUAGE_MAP
};

// Si exécuté directement
if (require.main === module) {
  startNewsFeedService().catch(err => {
    console.error('[NewsFeed] Fatal error:', err);
    process.exit(1);
  });
}
