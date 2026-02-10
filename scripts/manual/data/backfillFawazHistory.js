require('dotenv').config({ path: require('path').resolve(__dirname, '../../../.env') });

const axios = require('axios');
const { mongoClient } = require('../../../utils/mongoClient');
const { EXCLUDED_FAWAZ_CURRENCY_SET_LOWER } = require('../../../utils/fawazExcludedCurrencies');

// Configuration
const PRIMARY_BASE_URL = 'https://cdn.jsdelivr.net/npm/@fawazahmed0/currency-api@latest/v1';
const FALLBACK_BASE_URL = 'https://latest.currency-api.pages.dev/v1';
const REQUEST_TIMEOUT_MS = 10000; // 10s timeout pour backfill
const BATCH_DELAY_MS = 500; // Délai entre chaque date pour éviter rate limiting

// Regex pour identifier les devises fiat
const FIAT_CURRENCY_PATTERN = /(?:dollar|euro|pound|peso|franc|rupee|yen|yuan|won|real|rand|lira|dinar|dirham|riyal|baht|ringgit|krona|krone|zloty|forint|koruna|hryvnia|ruble|som|manat|tenge|dram|lari|lek|denar|kuna|leu|lev|shekel|rial|afghani|ngultrum|kyat|riel|kip|pataca|rufiyaa|ouguiya|ariary|kwanza|nakfa|cedi|leone|dalasi|naira|shilling|birr|pula|lilangeni|maloti|metical|kwacha|dobra|escudo|guarani|quetzal|lempira|cordoba|colon|balboa|gourde|boliviano|sol|dong)/i;

console.log(`
╔══════════════════════════════════════════════════════════════════╗
║       📥 Fawaz Forex Historical Data Backfill Script            ║
╠══════════════════════════════════════════════════════════════════╣
║ Source: fawazahmed0/exchange-api                                ║
║ Target: mongo_fawaz_prices_eod collection                       ║
║ Format: Identical to live feed (upsert by symbol + date)        ║
╚══════════════════════════════════════════════════════════════════╝
`);

/**
 * Charge la liste des devises fiat disponibles
 */
async function loadFiatCurrencies() {
  try {
    console.log('🔍 Chargement de la liste des devises...');
    
    const response = await axios.get(`${PRIMARY_BASE_URL}/currencies.json`, {
      timeout: REQUEST_TIMEOUT_MS
    });
    
    const currencies = response.data;
    const fiatCurrencies = [];
    
    for (const [code, name] of Object.entries(currencies)) {
      if (
        code.length === 3 &&
        FIAT_CURRENCY_PATTERN.test(name) &&
        !EXCLUDED_FAWAZ_CURRENCY_SET_LOWER.has(code)
      ) {
        const lower = code.toLowerCase();
        const displayName = lower === 'pen' ? 'Sol' : name;
        fiatCurrencies.push({ code: lower, name: displayName });
      }
    }
    
    const pairs = fiatCurrencies
      .filter(curr => curr.code !== 'usd')
      .map(curr => ({
        base: 'usd',
        quote: curr.code,
        symbol: `USD/${curr.code.toUpperCase()}`,
        name: `US Dollar / ${curr.name}`
      }));
    
    console.log(`✅ ${pairs.length} paires USD/XXX fiat chargées\n`);
    return pairs;
    
  } catch (error) {
    console.error('❌ Erreur chargement devises:', error.message);
    throw error;
  }
}

/**
 * Récupère les taux pour une date spécifique
 */
async function fetchRatesForDate(date, useFallback = false) {
  const baseUrl = useFallback ? FALLBACK_BASE_URL : PRIMARY_BASE_URL;
  const url = baseUrl.replace('@latest', `@${date}`) + '/currencies/usd.json';
  
  try {
    const response = await axios.get(url, {
      timeout: REQUEST_TIMEOUT_MS
    });
    
    if (response.data && response.data.usd) {
      return response.data.usd;
    }
    return null;
    
  } catch (error) {
    // Si erreur avec primary, retry avec fallback
    if (!useFallback && error.code === 'ECONNABORTED') {
      console.warn(`  ⚠️  Timeout sur primary, retry fallback...`);
      return fetchRatesForDate(date, true);
    }
    return null;
  }
}

/**
 * Backfill pour une date donnée
 */
async function backfillDate(date, pairs) {
  console.log(`\n[${date}] 🔄 Récupération des taux...`);
  
  try {
    const rates = await fetchRatesForDate(date);
    
    if (!rates) {
      console.log(`[${date}] ❌ Pas de données disponibles`);
      return { success: 0, errors: pairs.length, skipped: 0 };
    }
    
    let successCount = 0;
    let errorCount = 0;
    let skippedCount = 0;
    
    for (const pair of pairs) {
      const rate = rates[pair.quote];
      
      if (!rate || rate <= 0) {
        skippedCount++;
        continue;
      }
      
      try {
        // Format identique à fawazForexFeed.js
        const payload = {
          symbol: pair.symbol,
          name: pair.name,
          base: pair.base.toUpperCase(),
          quote: pair.quote.toUpperCase(),
          price: parseFloat(rate),
          timestamp: new Date(date + 'T12:00:00Z'), // Midi UTC pour la date
          date: date, // YYYY-MM-DD
          source: 'fawazahmed0/exchange-api',
          updateType: 'daily'
        };
        
        // Upsert (évite doublons)
        if (mongoClient.db) {
          await mongoClient.db.collection('mongo_fawaz_prices_eod').updateOne(
            { symbol: pair.symbol, date: date },
            { $set: payload },
            { upsert: true }
          );
        }
        
        successCount++;
        
      } catch (err) {
        errorCount++;
        console.error(`  ❌ ${pair.symbol}: ${err.message}`);
      }
    }
    
    console.log(`[${date}] ✅ ${successCount} succès, ${skippedCount} skipped, ${errorCount} erreurs`);
    return { success: successCount, errors: errorCount, skipped: skippedCount };
    
  } catch (error) {
    console.error(`[${date}] ❌ Erreur fatale:`, error.message);
    return { success: 0, errors: pairs.length, skipped: 0 };
  }
}

/**
 * Génère un tableau de dates (YYYY-MM-DD)
 */
function generateDateRange(startDate, endDate) {
  const dates = [];
  const current = new Date(startDate);
  const end = new Date(endDate);
  
  while (current <= end) {
    dates.push(current.toISOString().split('T')[0]);
    current.setDate(current.getDate() + 1);
  }
  
  return dates;
}

/**
 * Script principal
 */
async function main() {
  // Paramètres (modifiables via arguments)
  const args = process.argv.slice(2);
  const daysBack = parseInt(args[0] || '365', 10); // Par défaut: 1 an
  
  const endDate = new Date();
  endDate.setDate(endDate.getDate() - 1); // Hier (aujourd'hui déjà fait par le service)
  
  const startDate = new Date(endDate);
  startDate.setDate(startDate.getDate() - daysBack);
  
  console.log(`📅 Période de backfill:`);
  console.log(`   Du: ${startDate.toISOString().split('T')[0]}`);
  console.log(`   Au: ${endDate.toISOString().split('T')[0]}`);
  console.log(`   Total: ${daysBack} jours\n`);
  
  // Connexion MongoDB
  try {
    await mongoClient.connect();
    console.log('✅ Connecté à MongoDB\n');
  } catch (error) {
    console.error('❌ Impossible de se connecter à MongoDB:', error.message);
    process.exit(1);
  }
  
  // Charger les paires
  let pairs;
  try {
    pairs = await loadFiatCurrencies();
  } catch (error) {
    console.error('❌ Impossible de charger les devises');
    process.exit(1);
  }
  
  // Générer les dates à backfiller
  const dates = generateDateRange(
    startDate.toISOString().split('T')[0],
    endDate.toISOString().split('T')[0]
  );
  
  console.log(`🚀 Démarrage du backfill pour ${dates.length} dates × ${pairs.length} paires = ${dates.length * pairs.length} points de données\n`);
  console.log(`⏱️  Estimation: ~${Math.ceil(dates.length * BATCH_DELAY_MS / 1000 / 60)} minutes\n`);
  
  // Statistiques globales
  let totalSuccess = 0;
  let totalErrors = 0;
  let totalSkipped = 0;
  
  // Backfill date par date
  for (let i = 0; i < dates.length; i++) {
    const date = dates[i];
    const stats = await backfillDate(date, pairs);
    
    totalSuccess += stats.success;
    totalErrors += stats.errors;
    totalSkipped += stats.skipped;
    
    // Progression
    const progress = ((i + 1) / dates.length * 100).toFixed(1);
    console.log(`📊 Progression: ${progress}% (${i + 1}/${dates.length} dates)`);
    
    // Délai entre chaque date
    if (i < dates.length - 1) {
      await new Promise(resolve => setTimeout(resolve, BATCH_DELAY_MS));
    }
  }
  
  // Résumé final
  console.log(`
╔══════════════════════════════════════════════════════════════════╗
║                    📊 Résumé du Backfill                        ║
╠══════════════════════════════════════════════════════════════════╣
║ Dates traitées:  ${dates.length.toString().padStart(10)}                                      ║
║ Succès:          ${totalSuccess.toString().padStart(10)}                                      ║
║ Skipped:         ${totalSkipped.toString().padStart(10)}                                      ║
║ Erreurs:         ${totalErrors.toString().padStart(10)}                                      ║
║ Total docs:      ${(totalSuccess).toString().padStart(10)}                                      ║
╚══════════════════════════════════════════════════════════════════╝
  `);
  
  // Vérification finale
  const finalCount = await mongoClient.db.collection('mongo_fawaz_prices_eod').countDocuments();
  console.log(`✅ Collection mongo_fawaz_prices_eod: ${finalCount} documents totaux\n`);
  
  await mongoClient.disconnect();
  console.log('👋 Backfill terminé !');
  process.exit(0);
}

// Gestion des erreurs
process.on('unhandledRejection', (error) => {
  console.error('❌ Erreur non gérée:', error);
  process.exit(1);
});

// Lancement
if (require.main === module) {
  main().catch(err => {
    console.error('❌ Erreur fatale:', err);
    process.exit(1);
  });
}

module.exports = { backfillDate, loadFiatCurrencies };
