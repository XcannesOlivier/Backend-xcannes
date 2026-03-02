require('dotenv').config({ path: require('path').resolve(__dirname, '../.env') });

const axios = require('axios');
const { mongoClient } = require('../utils/mongoClient');
const { EXCLUDED_FAWAZ_CURRENCY_SET_LOWER } = require('../utils/fawazExcludedCurrencies');

const isTestEnv = process.env.NODE_ENV === 'test';

// Configuration
const PRIMARY_BASE_URL = 'https://cdn.jsdelivr.net/npm/@fawazahmed0/currency-api@latest/v1';
const FALLBACK_BASE_URL = 'https://latest.currency-api.pages.dev/v1';
const UPDATE_INTERVAL_HOURS = parseInt(process.env.FAWAZ_UPDATE_INTERVAL_HOURS || '24', 10); // 24h par défaut
const POLL_INTERVAL_MS = UPDATE_INTERVAL_HOURS * 60 * 60 * 1000; // Convertir en ms
const REQUEST_TIMEOUT_MS = parseInt(process.env.FAWAZ_REQUEST_TIMEOUT_MS || '5000', 10);
const VERBOSE_LOGS = process.env.FAWAZ_VERBOSE === 'true';

// Liste complète des devises fiat ISO 4217 (sera chargée dynamiquement)
let FOREX_PAIRS = [];

// Regex pour identifier les devises fiat (noms typiques)
const FIAT_CURRENCY_PATTERN = /(?:dollar|euro|pound|peso|franc|rupee|yen|yuan|won|real|rand|lira|dinar|dirham|riyal|baht|ringgit|krona|krone|zloty|forint|koruna|hryvnia|ruble|som|manat|tenge|dram|lari|lek|denar|kuna|leu|lev|shekel|rial|afghani|ngultrum|kyat|riel|kip|pataca|rufiyaa|ouguiya|ariary|kwanza|nakfa|cedi|leone|dalasi|naira|shilling|birr|pula|lilangeni|maloti|metical|kwacha|dobra|escudo|guarani|quetzal|lempira|cordoba|colon|balboa|gourde|boliviano|sol|dong)/i;

// Connexion MongoDB
if (!isTestEnv) {
  mongoClient.connect().catch((err) => {
    console.warn('⚠️  MongoDB indisponible pour Fawaz Forex Feed:', err.message);
  });
}

/**
 * Charge dynamiquement toutes les paires USD/XXX fiat disponibles
 * @returns {Promise<Array>} Liste des paires EOD (Fawaz)
 */
async function loadAvailableCurrencies() {
  try {
    console.log('🔍 Chargement de la liste des devises disponibles...');
    
    const response = await axios.get(`${PRIMARY_BASE_URL}/currencies.json`, {
      timeout: REQUEST_TIMEOUT_MS
    });
    
    const currencies = response.data;
    const fiatCurrencies = [];
    
    // Filtrer uniquement les devises fiat (codes 3 lettres + noms typiques)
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
    
    // Créer les paires USD/XXX
    const pairs = fiatCurrencies
      .filter(curr => curr.code !== 'usd') // Exclure USD/USD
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
 * Récupère les taux de change pour une devise de base
 * @param {string} baseCurrency - Code devise de base (ex: 'usd', 'eur')
 * @param {boolean} useFallback - Utiliser l'URL de fallback
 * @returns {Promise<Object>} Objet avec les taux de change
 */
async function fetchCurrencyRates(baseCurrency, useFallback = false) {
  const baseUrl = useFallback ? FALLBACK_BASE_URL : PRIMARY_BASE_URL;
  const url = `${baseUrl}/currencies/${baseCurrency}.min.json`;

  try {
    const response = await axios.get(url, {
      timeout: REQUEST_TIMEOUT_MS,
      headers: {
        'Accept': 'application/json',
        'User-Agent': 'xcannes-dex/1.0'
      }
    });

    if (!response.data || !response.data[baseCurrency]) {
      throw new Error(`Format de réponse invalide pour ${baseCurrency}`);
    }

    return response.data[baseCurrency];
  } catch (error) {
    // En cas d'échec sur l'URL principale, essayer le fallback
    if (!useFallback && error.code !== 'ECONNABORTED') {
      if (!isTestEnv) {
        console.warn(`⚠️  URL principale échouée pour ${baseCurrency}, essai du fallback...`);
      }
      return fetchCurrencyRates(baseCurrency, true);
    }
    throw error;
  }
}

/**
 * Met à jour les prix de toutes les paires configurées
 */
async function updateAllPairs() {
  const timestamp = new Date().toISOString();
  console.log(`\n[${timestamp}] 🔄 Mise à jour des taux de change...`);

  // Grouper les paires par devise de base pour minimiser les requêtes
  const pairsByBase = FOREX_PAIRS.reduce((acc, pair) => {
    if (!acc[pair.base]) acc[pair.base] = [];
    acc[pair.base].push(pair);
    return acc;
  }, {});

  let successCount = 0;
  let errorCount = 0;

  for (const [baseCurrency, pairs] of Object.entries(pairsByBase)) {
    try {
      // Récupérer tous les taux pour cette devise de base
      const rates = await fetchCurrencyRates(baseCurrency);
      
      // Traiter chaque paire avec cette devise de base
      for (const pair of pairs) {
        try {
          const rate = rates[pair.quote];
          
          if (!rate || rate === null) {
            console.error(`❌ ${pair.symbol}: Taux non disponible`);
            errorCount++;
            continue;
          }

          const payload = {
            symbol: pair.symbol,
            name: pair.name,
            base: pair.base.toUpperCase(),
            quote: pair.quote.toUpperCase(),
            price: parseFloat(rate),
            timestamp: new Date(), // Date object pour TTL MongoDB
            date: new Date().toISOString().split('T')[0], // YYYY-MM-DD seulement
            source: 'fawazahmed0/exchange-api',
            updateType: 'daily' // EOD data
          };

          // Upsert dans MongoDB (évite les doublons par symbol + date)
          try {
            if (mongoClient.db) {
              await mongoClient.db.collection('mongo_fawaz_prices_eod').updateOne(
                { symbol: pair.symbol, date: payload.date }, // Filtre unique : symbol + date
                { $set: payload }, // Mise à jour complète
                { upsert: true } // Créer si n'existe pas
              );
            }
          } catch (mongoErr) {
            console.warn(`  ⚠️  MongoDB upsert failed for ${pair.symbol}:`, mongoErr.message);
          }

          if (VERBOSE_LOGS) {
            console.log(
              `  ✅ ${pair.symbol.padEnd(12)} = ${rate.toFixed(6).padStart(12)} ${pair.quote.toUpperCase()}`
            );
          }
          successCount++;

        } catch (err) {
          console.error(`❌ ${pair.symbol}: Erreur traitement -`, err.message);
          errorCount++;
        }
      }

    } catch (err) {
      console.error(`❌ Erreur récupération des taux ${baseCurrency.toUpperCase()}:`, err.message);
      pairs.forEach(() => errorCount++);
    }
  }

  console.log(`\n📊 Résultat: ${successCount} succès, ${errorCount} erreurs`);
}

/**
 * Boucle principale de polling
 */
async function startPolling() {
  console.log('🚀 Démarrage du service Fawaz Forex Feed...\n');

  // Charger la liste des devises disponibles
  try {
    FOREX_PAIRS = await loadAvailableCurrencies();
    
    console.log(`
╔═══════════════════════════════════════════════════════════════╗
║       🌍 Fawaz Forex Feed Service (All USD Pairs EOD)        ║
╠═══════════════════════════════════════════════════════════════╣
║ API Source: fawazahmed0/exchange-api                         ║
║ Update Frequency: Daily (EOD - End of Day)                   ║
║ Pairs: ${FOREX_PAIRS.length} USD/XXX fiat pairs                              ║
║ Update Interval: ${UPDATE_INTERVAL_HOURS}h (${POLL_INTERVAL_MS/1000}s)                        ║
║ Storage: MongoDB only (no Redis cache)                       ║
╚═══════════════════════════════════════════════════════════════╝
    `);
    
  } catch (error) {
    console.error('❌ Impossible de charger les devises. Arrêt du service.');
    process.exit(1);
  }

  // Première mise à jour immédiate
  await updateAllPairs().catch(err => {
    console.error('❌ Erreur lors de la première mise à jour:', err.message);
  });

  // Puis polling régulier
  setInterval(async () => {
    try {
      await updateAllPairs();
    } catch (err) {
      console.error('❌ Erreur dans le polling:', err.message);
    }
  }, POLL_INTERVAL_MS);

  console.log(`\n⏰ Polling actif toutes les ${POLL_INTERVAL_MS/1000}s`);
}

// Gestion de l'arrêt propre
process.on('SIGINT', async () => {
  console.log('\n\n⏹️  Arrêt du service Fawaz Forex Feed...');
  await mongoClient.disconnect();
  process.exit(0);
});

process.on('SIGTERM', async () => {
  console.log('\n\n⏹️  Arrêt du service Fawaz Forex Feed (SIGTERM)...');
  await mongoClient.disconnect();
  process.exit(0);
});

// Démarrage
if (require.main === module) {
  startPolling().catch(err => {
    console.error('❌ Erreur fatale:', err);
    process.exit(1);
  });
}

module.exports = {
  fetchCurrencyRates,
  updateAllPairs,
  startPolling,
  FOREX_PAIRS
};
