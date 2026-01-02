# Notes de fonctionnement Xcannes DEX

> **Status:** OUTDATED  
> **Last Reviewed:** 2026-01-01  
> **Superseded By:** `docs/00_product/READMEULTIME.md`

*(On remplit ce fichier étape par étape pour comprendre le projet.)*

## Pyth Feeds (`config/pythFeeds.json`)

- Liste de paires Forex (EUR_USD, USD_JPY, etc.) avec leurs métadonnées.
- Chaque entrée lie un symbole local (`symbol`) à un flux Pyth (`pythSymbol`, `pythId`) et à une variable d’environnement (`envVar`).
- Utilisé par les services Pyth (backend) pour savoir quels flux charger et exposer au frontend (WS + EOD).

## Réglages XRPL (`config/settings.example.json`)

- Définit les paires de trading XRPL du DEX (`pairs`: XCS/XRP, XRP/RLUSD, etc.), avec issuers et description.
- Sert de modèle pour `settings.json` qui est utilisé par tous les services XRPL (orderbooks, trades, WS, API).
- `quickAccess` liste les symboles mis en avant (quick select / EOD / frontend).

## Réglages XRPL actifs (`config/settings.json`)

- Version “réelle” utilisée en production (mêmes champs que l’exemple, mais avec `baseIssuer` complété pour XCS).
- Pilotage central de toutes les paires XRPL pour `orderbookReader`, `tradeHistoryReader`, `websocketEnhanced`, `marketDataAPI`, etc.

## Backfill Forex Fawaz (`scripts/data/backfillFawazHistory.js`)

- Script CLI qui reconstruit l’historique EOD Forex (USD/XXX) dans Mongo (`mongo_fawaz_prices_eod`) à partir de l’API Fawaz.
- Parcourt une plage de dates (par défaut ~1 an en arrière), récupère les taux et fait des `upsert` par `symbol+date`.

## Backfill Pyth (`scripts/data/backfillPythHistory.js`)

- Script CLI qui remplit l’historique des bougies Pyth (forex, etc.) dans Mongo (`mongo_pyth_candles_*`) via l’API Pyth Benchmarks.
- Utilise `config/pythFeeds.json` pour savoir quelles paires Pyth charger, pour plusieurs timeframes (1m, 5m, 15m, 1h, 4h, 1d).

## Backfill Trades XRPL (`scripts/data/backfillXrplTrades.js`)

- Script CLI qui va chercher des transactions XRPL historiques via XRPScan (surtout pour XRP/RLUSD) et les insère dans `mongo_xrpl_trades`.
- Génère aussi des bougies locales 1m/5m/15m/1h à partir de ces trades et les upsert dans `mongo_xrpl_candles_*`.

## Test Backfill XRP/USD → XRP_RLUSD (`scripts/data/testBackfillXrpUsd.js`)

- Script de test qui récupère l’historique XRP/USD depuis Pyth et le mappe sur le symbole interne `XRP_RLUSD` dans les collections `mongo_xrpl_candles_*`.
- Permet de remplir/synchroniser les bougies XRPL avec des données de référence Pyth pour XRP_RLUSD (tous les timeframes, ou un seul avec `--tf`).

## Vérification environnement (`scripts/checkEnv.js`)

- Script de validation pré-déploiement des variables d’environnement critiques (XRPL, Redis, Mongo, API/WS, Pyth, Fawaz, XUMM, Stripe, etc.).
- Vérifie aussi la structure de `config/settings.json` et `config/pythFeeds.json`, puis affiche erreurs bloquantes et avertissements.

## Génération structure projet (`scripts/generateProjectStructure.js`)

- Script (non présent dans ce conteneur, mais référencé) qui scanne l’arborescence du repo et génère `PROJECT_STRUCTURE.md` / `project_structure.txt` avec la liste des fichiers et stats.

## Tests de fumée (`scripts/smokeTests.js`)

- Lancement rapide de checks runtime: API 3001, Market Data 3003, WebSocket 3002, XRPL, Pyth (EUR_USD) et Fawaz (FX EOD USD/EUR).
- Permet de vérifier que les services critiques tournent et répondent correctement après un déploiement ou un restart.

## Validation de config (`scripts/validateConfig.js`)

- Vérifie la cohérence des paires clés (XRP/RLUSD, XCS/XRP, XCS/RLUSD) entre `config/settings.json` et `config/settings.example.json` (issuers, quickAccess).
- Contrôle aussi que les ports dans `ecosystem.config.js` respectent la convention (API 3001, WS 3002, Market Data 3003) et que le frontend pointe bien vers le bon port API.

## API principale (`services/apiServer.js`)

- Serveur Express sur `API_PORT` (par défaut 3001) avec CORS, qui expose `/health`, `/pairs`, `/news`, endpoints XUMM (`/xumm/*`), Stripe (`/stripe/*`) et la ressource `wallet/lines` en Mongo.
- Proxy toutes les routes `/api/v1/*` vers le service `marketDataAPI` (port 3003) avec timeout, retries et circuit breaker pour les données de marché.

## Forex EOD Fawaz (`services/fawazForexFeed.js`)

- Service qui récupère une fois par jour (ou selon `FAWAZ_UPDATE_INTERVAL_HOURS`) tous les taux USD/XXX depuis l’API Fawaz et les upsert dans Mongo (`mongo_fawaz_prices_eod`).
- Charge dynamiquement la liste des devises fiat, groupe par devise de base, et stocke des données EOD (symbol, prix, date) pour être consommées par l’API Market Data.

## Tickers légers XRPL (`services/lightweightTickerService.js`)

- Service alternatif à `orderbookReader` qui met à jour les tickers XRPL à partir du dernier trade en base Mongo + meilleur bid/ask XRPL (book_offers limit=1).
- Publie périodiquement des tickers frais dans Redis (`ticker:*` + `ticker:update:*`) avec un impact XRPL réduit (peu de données par requête).
- Statut : optionnel/expérimental (non lancé par défaut dans `ecosystem.config.js`).

## API Market Data (`services/marketDataAPI.js`)

- Serveur HTTP (port `MARKET_API_PORT`, 3003) dédié aux données de marché: `/api/v1/ticker`, `/api/v1/orderbook`, `/api/v1/trades`, `/api/v1/klines`, `/api/v1/depth`, `/api/v1/indicators`, etc.
- Combine trois sources: cache Redis (tickers/orderbooks XRPL), MongoDB (bougies/trades XRPL + Pyth + Forex Fawaz) et XRPL direct (fallback), et expose aussi les marchés externes Pyth et les séries Forex EOD.

## Helpers Market Data (`services/marketDataHelpers.js`)

- Fonctions utilitaires pour résoudre un symbole (`XCS_XRP`, `EUR_USD`, etc.) soit vers une paire XRPL (`settings.json`), soit vers un feed Pyth (via `buildPythFeeds`).
- Centralise `formatPairKey`, `findPair` et `resolveSymbol`, utilisés par `marketDataAPI` pour distinguer les marchés XRPL vs externes.

## Flux d’actualités (`services/newsFeedService.js`)

- Service qui récupère régulièrement des articles RSS pour de nombreux pays/langues, les normalise et les stocke dans Mongo (`news_articles`) avec TTL (3 jours).
- L’API (`/news`) lit ensuite ces articles via `getArticles(country, limit)` pour afficher un fil d’actualité filtré par pays.
- Pour alimenter la collection en continu, lancer `services/newsFeedService.js` en tâche de fond (PM2 `news-feed` dans `ecosystem.config.js`).

## Lecteur d’orderbooks XRPL (`services/orderbookReader.js`)

- Parcourt périodiquement toutes les paires de `settings.json`, lit l’orderbook XRPL, et stocke un snapshot courant en cache Redis (`orderbook:*`) + un ticker simple (`ticker:*`) et des snapshots historiques dans Mongo (`orderbooks`).
- Marque une paire comme “stale” dans le cache si les mises à jour échouent trop longtemps, pour que le WebSocket/frontend puisse afficher un état dégradé propre.

## Gestion des feeds Pyth (`services/pythFeeds.js`)

- Wrappe `config/pythFeeds.json` pour normaliser chaque feed (symbol/base/quote/category) et injecter le `pythId` depuis l’`envVar` quand il est défini.
- Fournit `buildPythFeeds()` (maps par symbol/id) et `logInactiveFeeds()` pour savoir quels marchés Pyth sont réellement actifs.

## Flux de prix Pyth (`services/pythPriceFeed.js`)

- Service qui interroge en boucle l’API Hermes Pyth pour les IDs configurés, normalise les prix et les publie dans Redis (`pyth:price:*` + canal `PYTH_REDIS_CHANNEL`) et Mongo (`mongo_pyth_prices` + `mongo_pyth_candles_*`).
- C’est la source unique des prix Pyth temps réel pour `marketDataAPI` et `websocketEnhanced` (tickers, EOD summary, charts externes).

## Historique de trades XRPL (`services/tradeHistoryReader.js`)

- Service XRPL qui s’abonne aux `book_offers` + `transactions`, détecte les trades pour chaque paire de `settings.json`, calcule prix/side et les insère dans Mongo (`mongo_xrpl_trades`) et met à jour les bougies `mongo_xrpl_candles_*`.
- Publie aussi chaque trade en temps réel via Redis (`trade:update:<symbol>`), ce qui alimente le WebSocket et les stats 24h/klines.

## WebSocket marché (`services/websocketEnhanced.js`)

- Serveur WebSocket (port `WS_PORT`, 3002) qui diffuse tickers, orderbooks, trades, prix Pyth et un flux agrégé `eod-summary` à tous les clients abonnés, avec contrôle des origines et des subscriptions.
- Se synchronise sur Redis (pub/sub) et Mongo (pour hydratation initiale), maintient un cache en mémoire, et applique quelques protections (retries Redis, fallback Mongo pour orderbooks, throttling, rate‑limit de souscriptions).

## Client XRPL central (`services/xrplClient.js`)

- Gère une connexion XRPL WebSocket résiliente (avec liste de serveurs, fallback, reconnexion, rate‑limit et retries exponentiels) et une file de requêtes (`xrplRequest`).
- Fournit aussi `xrplRequestOnServer` avec un pool de clients par URL, utilisé par les services pour interroger XRPL sans recopier la logique de connexion.

## Cache Redis/mémoire (`utils/cacheClient.js`)

- Fournit une interface simple pour le cache: `setJSON`, `getJSON`, `publish`, `createSubscriber`, en utilisant Redis si disponible ou un fallback en mémoire sinon.
- Gère la reconnexion Redis, un TTL par clé et peut logguer la latence des opérations de cache pour le monitoring.

## Générateur de chandeliers (fallback) (`utils/candlestickGenerator.js`)

- Module legacy utilisé en secours par `marketDataAPI` pour reconstruire des bougies à partir des trades Mongo ou, si besoin, directement depuis XRPL.
- Aujourd’hui le flux principal passe par `tradeHistoryReader` → `mongo_xrpl_candles_*`, ce générateur sert seulement de plan B quand il n’y a pas de données ou que Mongo est indisponible.

## Helpers devises/amount XRPL (`utils/currency.js`)

- Fournit `toCurrencyObject` et `toCurrency` pour convertir un code devise + issuer en objet XRPL correct (XRP natif, 3 lettres, ou code long encodé en hex 160 bits).
- `toAmount` construit un `Amount` XRPL valide (drops pour XRP, ou objet `{currency, issuer, value}` pour les IOU), utilisé notamment par `marketDataAPI` pour les requêtes `book_offers`.

## Client MongoDB (`utils/mongoClient.js`)

- Singleton qui gère la connexion Mongo (retries, détection de déconnexion) et crée tous les index/TTL pour les collections clés: trades/candles XRPL, Pyth, Fawaz EOD, wallet_lines, etc.
- Expose des helpers comme `insertTrade`, `insertCandle`, `getTrades`, `getCandles` et `getStats`, utilisés par les services pour lire/écrire les données de marché sans dupliquer la logique Mongo.

## Indicateurs techniques (`utils/technicalIndicators.js`)

- Implémente tous les indicateurs techniques utilisés par le chart et l’API (`TechnicalIndicators`): SMA, EMA, RSI, Bollinger Bands, MACD, volume coloré, ATR, VWAP.
- Consommé par `marketDataAPI` (`/api/v1/indicators`) et par le frontend (XrplCandleChart) pour calculer les courbes d’analyse technique à partir des bougies.

## Tracker de trades en mémoire (`utils/tradeTracker.js`)

- Écoute les messages Redis `trade:update:<pair>` pour reconstruire en RAM les derniers trades par paire et des stats 24h (high/low, volume, tradeCount, change, changePercent).
- Au démarrage, se “bootstrape” depuis Mongo (`mongo_xrpl_trades`), puis sert de fallback rapide pour `marketDataAPI` quand les stats 24h XRPL ne sont pas disponibles via les bougies.

## Helpers XRPL génériques (`utils/xrplHelpers.js`)

- Centralise les fonctions communes liées au XRPL: normalisation/parsing des montants, calcul de prix d’offre, matching d’une transaction avec une paire, calcul de prix orienté par paire.
- Fournit aussi `fetchOrderbook(pair, limit)` avec une stratégie multi-source (plusieurs serveurs XRPL, sélection du plus rapide) et filtrage/cleanup des carnets d’ordres avant mise en cache.
====================================================================================
====================================================================================
Collections MongoDB
Voici la liste complète des collections dans vos bases de données MongoDB :

Base de données: xcannes_dex (2.2 GB)
orderbooks
mongo_xrpl_candles_1m
mongo_xrpl_candles_5m
mongo_xrpl_candles_15m
mongo_xrpl_candles_1h
mongo_xrpl_candles_4h
mongo_xrpl_candles_1d
mongo_xrpl_trades
mongo_pyth_prices
mongo_pyth_candles_1m
mongo_pyth_candles_5m
mongo_pyth_candles_15m
mongo_pyth_candles_1h
mongo_pyth_candles_4h
mongo_pyth_candles_1d
mongo_fawaz_prices_eod
news_articles
wallet_lines
Base de données: xrpl_dex (4.8 MB)
pyth_candles_1m
pyth_candles_5m
pyth_candles_15m
pyth_candles_1h
pyth_candles_4h
pyth_candles_1d
Total : 18 collections.
=========================================================================================
Voici le format de la collection orderbooks dans Mongo:

Structure d'un document

{
  _id: ObjectId,                    // Identifiant unique MongoDB
  pair: String,                     // Paire de trading (ex: "XRP/RLUSD")
  base: String,                     // Devise de base (ex: "XRP")
  counter: String,                  // Devise de cotation (ex: "RLUSD")
  
  asks: [                           // Ordres de vente (ask/sell)
    {
      price: Number,                // Prix de l'ordre
      amount: Number,               // Quantité disponible
      total: Number                 // Valeur totale (price × amount)
    },
    // ... plus d'ordres triés par prix croissant
  ],
  
  bids: [                           // Ordres d'achat (bid/buy)
    {
      price: Number,                // Prix de l'ordre
      amount: Number,               // Quantité demandée
      total: Number                 // Valeur totale (price × amount)
    },
    // ... plus d'ordres triés par prix décroissant
  ],
  
  timestamp: ISODate,               // Horodatage des données du carnet d'ordres
  createdAt: ISODate                // Date de création du document
}
Exemple de données actuelles :
Paire : XRP/RLUSD
Meilleur ask (plus bas prix de vente) : ~2.0994 RLUSD
Meilleur bid (plus haut prix d'achat) : ~2.0979 RLUSD
Spread : ~0.0015 RLUSD
Nombre d'ordres : 20 asks et 20 bids affichés
Les ordres sont organisés par profondeur de marché avec les meilleurs prix en premier.
======================================================================================
Structure commune à toutes les collections de bougies XRPL
{
  _id: ObjectId,              // Identifiant unique MongoDB
  symbol: String,             // Symbole de la paire (ex: "XRP_RLUSD", "XCS_XRP")
  time: Number,               // Timestamp Unix (secondes) du début de la bougie
  open: Number,               // Prix d'ouverture
  high: Number,               // Prix le plus haut
  low: Number,                // Prix le plus bas
  close: Number,              // Prix de fermeture
  volume: Number,             // Volume total échangé durant la période
  lastUpdate: ISODate         // Date de dernière mise à jour du document
}
=====================================================================================
Structure commune à toutes les collections de bougies Pyth
{
  _id: ObjectId,              // Identifiant unique MongoDB
  symbol: String,             // Symbole Pyth (ex: "EUR_USD", "EUR_GBP", "GBP_USD", etc.)
  time: Number,               // Timestamp Unix (secondes) du début de la bougie
  open: Number,               // Prix d'ouverture
  high: Number,               // Prix le plus haut
  low: Number,                // Prix le plus bas
  close: Number,              // Prix de fermeture
  volume: Number,             // Volume (généralement 0 pour les feeds Pyth)
  lastUpdate: ISODate         // Date de dernière mise à jour du document
}
Exemples de symboles Pyth stockés :
EUR_USD
EUR_GBP
EUR_JPY
GBP_USD
USD_JPY
=====================================================================================
Voici le format de la collection mongo_xrpl_trades :

Structure d'un document
{
  _id: ObjectId,                    // Identifiant unique MongoDB
  symbol: String,                   // Symbole normalisé (ex: "XRP_RLUSD", "XCS_XRP")
  base: String,                     // Devise de base (ex: "XRP", "XCS")
  counter: String,                  // Devise de cotation (ex: "RLUSD", "XRP")
  
  txHash: String,                   // Hash de la transaction XRPL (identifiant unique)
  txType: String,                   // Type de transaction (généralement "OfferCreate")
  account: String,                  // Adresse du compte qui a créé l'ordre
  
  takerGets: Object|String,         // Ce que le taker reçoit
    // Pour un IOU token:
    {
      currency: String,             // Code devise en hexadécimal
      issuer: String,               // Adresse de l'émetteur du token
      value: String                 // Montant en string
    }
    // Pour XRP natif: String (montant en drops)
  
  takerPays: Object|String,         // Ce que le taker paie (même format que takerGets)
  
  tradedGets: Number,               // Montant réellement échangé (reçu), normalisé
  tradedPays: Number,               // Montant réellement échangé (payé), normalisé
  amount: Number,                   // Quantité tradée (base currency)
  price: Number,                    // Prix d'exécution (counter/base)
  
  timestamp: ISODate,               // Date et heure du trade
  ledger_index: Number,             // Numéro du ledger XRPL
  validated: Boolean,               // Si la transaction est validée (toujours true)
  
  tradeType: String,                // Type de trade: "partial" ou "full"
  side: String                      // Direction du trade: "buy" ou "sell"
}
========================================================================================
Voici le format de la collection mongo_pyth_prices :

Structure d'un document 
{
  _id: ObjectId,                    // Identifiant unique MongoDB
  symbol: String,                   // Symbole normalisé (ex: "EUR_USD", "GBP_USD")
  displayName: String,              // Nom complet lisible (ex: "Euro / US Dollar")
  category: String,                 // Catégorie (toujours "pyth")
  base: String,                     // Devise de base (ex: "EUR", "GBP")
  quote: String,                    // Devise de cotation (ex: "USD", "JPY")
  
  midPrice: Number,                 // Prix normalisé (calculé à partir de rawPrice et expo)
  conf: Number,                     // Intervalle de confiance (confidence interval)
  expo: Number,                     // Exposant pour normaliser le prix (ex: -5 = diviser par 10^5)
  rawPrice: Number,                 // Prix brut depuis Pyth (avant application de l'exposant)
  
  publishTime: ISODate,             // Timestamp de publication du prix par Pyth
  receivedAt: ISODate,              // Timestamp de réception du prix par le backend
  createdAt: ISODate,               // Timestamp d'insertion dans MongoDB
  
  source: String,                   // Source des données (toujours "pyth")
  provider: String                  // Provider spécifique (toujours "pyth-hermes")
}
======================================================================================
Voici le format de la collection mongo_fawaz_prices_eod :

Structure d'un document
{
  _id: ObjectId,                    // Identifiant unique MongoDB
  symbol: String,                   // Symbole de la paire (ex: "USD/AED", "USD/EUR")
  date: String,                     // Date du prix EOD (format: "YYYY-MM-DD")
  base: String,                     // Devise de base (généralement "USD")
  quote: String,                    // Devise de cotation (ex: "AED", "EUR", "JPY")
  name: String,                     // Nom complet lisible (ex: "US Dollar / Emirati Dirham")
  price: Number,                    // Taux de change (combien de quote pour 1 base)
  
  source: String,                   // Source de l'API (toujours "fawazahmed0/exchange-api")
  timestamp: ISODate,               // Timestamp d'insertion/mise à jour dans MongoDB
  updateType: String                // Type de mise à jour (toujours "daily")
}
Exemples de données
Différentes paires USD
USD/AED : 1 USD = 3.6725 AED (Dirham des Émirats)
USD/AFN : 1 USD = 65.48 AFN (Afghani Afghan)
USD/ALL : 1 USD = 82.92 ALL (Lek Albanais)
USD/AMD : 1 USD = 381.30 AMD (Dram Arménien)
USD/AOA : 1 USD = 921.71 AOA (Kwanza Angolais)
=====================================================================================
Voici le format de la collection news_articles dans Mongo:

Structure d'un document
{
  _id: ObjectId,                    // Identifiant unique MongoDB
  title: String,                    // Titre de l'article
  description: String,              // Description/résumé de l'article
  url: String,                      // URL complète de l'article source
  image: String,                    // URL de l'image d'illustration (peut être vide)
  
  publishedAt: ISODate,             // Date de publication de l'article
  source: String,                   // Nom de la source (ex: "Balkanweb", "Le Monde", "BBC")
  
  language: String,                 // Code langue ISO (ex: "sq", "fr", "en")
  country: String,                  // Nom du pays (ex: "Albania", "France", "USA")
  
  categories: Array,                // Tableau des catégories de l'article
    // Exemples: ["Kryesore", "Shqipëria", "Të Gjitha"]
  
  createdAt: ISODate                // Date d'insertion dans MongoDB
}
=====================================================================================
Voici le format de la collection wallet_lines dans Mongo:

Structure d'un document
{
  _id: ObjectId,                    // Identifiant unique MongoDB
  address: String,                  // Adresse du wallet XRPL (ex: "rGt44i8APV6KMLCCkuaJpY19RVkj2JhnHC")
  currencyCode: String,             // Code de la devise (ex: "EUR", "USD", "GBP")
  lockedXcs: Number,                // Montant de XCS verrouillé pour cette trustline
  
  createdAt: ISODate,               // Date de création de la ligne
  updatedAt: ISODate                // Date de dernière mise à jour
}
=======================================================================================
=======================================================================================
Voici les formats dans Redis :

📊 Structure des données Redis (52 clés totales)
1️⃣ pyth:price:{SYMBOL} (47 clés) - Prix Forex en temps réel

{
  "symbol": "USD_JPY",
  "displayName": "US Dollar / Japanese Yen",
  "category": "pyth",
  "base": "USD",
  "quote": "JPY",
  "midPrice": 155.83,           // Prix formaté
  "conf": 0.015,                // Confidence interval
  "expo": -3,                   // Exposant (prix = rawPrice * 10^expo)
  "rawPrice": 155830,           // Prix brut
  "publishTime": 1765576804000, // Timestamp publication Pyth
  "receivedAt": 1765657963321,  // Timestamp réception
  "source": "pyth",
  "provider": "pyth-hermes"
}

TTL: 120 secondes
Symboles: 47 paires forex (USD_JPY, EUR_USD, GBP_USD, etc.)

2️⃣ orderbook:{PAIR} (3 clés) - Carnets d'ordres XRPL
{
  "symbol": "XCS_XRP",
  "asks": [],                    // Ordres de vente [{price, amount}]
  "bids": [],                    // Ordres d'achat [{price, amount}]
  "timestamp": 1765657970207,
  "source": "xrpl",
  "origin": "default",
  "stale": false,                // Indicateur de fraîcheur
  "staleSince": null,
  "emittedAt": 1765657970207
}

TTL: 120 secondes
Paires: XCS_XRP, XCS_RLUSD, XRP_RLUSD
3️⃣ ticker:{PAIR} (2 clés) - Prix ticker XRPL
{
  "symbol": "XRP_RLUSD",
  "askPrice": 2.02271,           // Meilleure offre de vente
  "bidPrice": 2.0211932449987673,// Meilleure offre d'achat
  "lastPrice": 2.02271,          // Dernier prix
  "timestamp": 1765657977250,
  "source": "xrpl"
}

TTL: 120 secondes
Paires: XRP_RLUSD, XCS_RLUSD
🎯 Résumé
Cache court (2 min) : Toutes les clés expirent après 120 secondes
47 paires forex Pyth Network en temps réel
3 orderbooks + 2 tickers pour les paires XRPL (XCS, XRP, RLUSD)
Format JSON pour toutes les données
