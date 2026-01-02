# XCANNES DEX – Notes backend (fichier par fichier)

> **Status:** ACTIVE  
> **Last Reviewed:** 2026-01-01

## Architecture rapide
- Process manager : `ecosystem.config.js` lance les services PM2 du backend (orderbook reader, trade reader, API REST, WebSocket, Market Data API, Pyth price feed, Fawaz forex feed, RSS `news-feed`) + `moonpay-service` + le frontend (repo séparé `Xcannes-/`).
- Config : `.env` (non versionné) + `config/settings.json` (paires XRPL actives, quickAccess), `config/pythFeeds.json` (mapping des flux Pyth). `settings.example.json` donne un modèle.
- Dépendances centrales : MongoDB (historique, bougies, news, wallet lines), Redis (cache + pub/sub), XRPL WebSocket(s), Pyth Hermes, API Stripe/XUMM, RSS publics.
- Note : un process `xcs-market-maker` peut exister en prod mais ne vient pas de ce repo (à documenter côté infra/déploiement).

## Check-list "Environnement prêt" (script `npm run check:env`)
- XRPL : `XRPL_WS_URL` défini (et éventuels fallbacks), paramètres de rate-limit (`XRPL_REQUEST_INTERVAL_MS`, retries/backoff) numériques et cohérents.
- Redis : `REDIS_URL` présent et valide, TTLs de cache (`CACHE_DEFAULT_TTL`, `CACHE_ORDERBOOK_TTL`, `CACHE_TICKER_TTL`) numériques ≥ 1.
- MongoDB : `MONGODB_URI` (URL valide) et `MONGODB_DB_NAME` définis, flags indexer (`MONGO_INDEXER_*`) booléens (`true` / `false`).
- Ports : `API_PORT` (3001), `WS_PORT` (3002) et au moins un des ports Market Data (`MARKET_API_PORT` ou `MARKET_DATA_PORT`) définis et dans la plage 1–65535.
- CORS / frontend : `FRONTEND_URL` et `ALLOWED_ORIGINS` définis (en prod, éviter `*`).
- Pyth : `PYTH_HERMES_URL` valide, paramètres polling/TTL (`PYTH_POLL_INTERVAL_MS`, `PYTH_PRICE_TTL`, `PYTH_REQUEST_TIMEOUT_MS`, `PYTH_BATCH_SIZE`) numériques, `PYTH_REDIS_CHANNEL` défini et au moins un `PYTH_FEED_*` actif correspondant à `config/pythFeeds.json`.
- Fawaz : paramètres d’intervalle et timeout (`FAWAZ_UPDATE_INTERVAL_HOURS`, `FAWAZ_REQUEST_TIMEOUT_MS`) numériques (sinon valeurs par défaut).
- XUMM : `XUMM_API_KEY`, `XUMM_API_SECRET`, `XUMM_RETURN_URL_WEB` (URL valide) présents pour les flux `/xumm/*`.
- Stripe : `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, `XCS_PRICE_USD` (numérique ≥ 0) configurés.
- Node : `NODE_ENV` dans `{production, development, test}`.
- Configs : `config/settings.json` parseable avec un tableau `pairs` non vide et `quickAccess` défini; `config/pythFeeds.json` parseable avec un tableau `feeds` (sinon warning).

## Services (`/services`)
- `apiServer.js` : Express HTTP (port `API_PORT`, 3001 par défaut). Proxy `/api/v1/*` vers Market Data API, endpoints XUMM (`/xumm/connect|check|sign|balance`), Stripe checkout/webhook, news `/news`, pairs `/pairs`, health, et endpoints wallet :
  - `/wallet/lines` : lignes UX existantes (locked XCS).
  - `/wallet/currency-lines` : allocations RLUSD par devise (source de vérité UX, invariant vs RLUSD on-chain).
  Rate limiting mémoire configurable via env.
- `marketDataAPI.js` : Serveur HTTP maison (port `MARKET_API_PORT`, 3003). Fournit `/api/v1/markets*`, `ticker`, `orderbook`, `trades`, `klines`, `depth`, `indicators`, historiques Mongo (`/klines/history`, `/trades/history`, `/stats/mongodb`), FX EOD (`/api/v1/fx/*`). Lit d’abord Redis/Mongo, fallback XRPL (candles via `CandlestickGenerator`). Gère aussi les marchés externes Pyth (sparkline Mongo).
- `orderbookReader.js` : Boucle 1s sur toutes les paires `settings.json`, lit les carnets XRPL (`fetchOrderbook` multi-source), stocke snapshots en Mongo (`orderbooks`) + Redis (`orderbook:*`, `ticker:*`) puis publie sur Redis pour le WS. Marque les carnets “stale” si non mis à jour.
- `tradeHistoryReader.js` : S’abonne aux books XRPL pour toutes les paires, détecte trades (Offer modify/delete), sauvegarde Mongo (`mongo_xrpl_trades`) et met à jour bougies `mongo_xrpl_candles_*` en temps réel, publie `trade:update:*` sur Redis. Queue interne avec backpressure, calcul prix exécuté/side.
- `websocketEnhanced.js` : Serveur WS (port `WS_PORT`, 3002). Diffuse tickers/orderbooks/trades depuis Redis; hydrate cache local depuis Redis/Mongo au démarrage. Abonnements résilients Redis, broadcast par channel. Peut basculer en fallback XRPL/Mongo si cache absent. Relaye prix Pyth via Redis.
- `pythPriceFeed.js` : Poll Hermes (`/api/latest_price_feeds`) toutes les `PYTH_POLL_INTERVAL_MS` (1s). Normalise prix Pyth actifs (IDs définis en env), met en cache Redis (`pyth:price:*`), publie sur Redis, écrit historique + bougies `mongo_pyth_candles_*` dans Mongo.
- `pythFeeds.js` : Charge/normalise la config Pyth (symbol, base/quote, envVar), expose `feeds`, maps par symbol/id, loggue les flux inactifs (env manquante).
- `fawazForexFeed.js` : Service EOD FX. Charge dynamiquement toutes les devises fiat USD/XXX depuis `@fawazahmed0/currency-api` (fallback CDN), upsert Mongo `fawaz_prices_eod` toutes les `FAWAZ_UPDATE_INTERVAL_HOURS` (24h). Pas de Redis.
- `newsFeedService.js` : Liste mondiale de flux RSS. Toutes les 30 min : fetch par batch, stocke articles récents en Mongo (`news_articles`) avec TTL 3 jours et index uniques URL. `getArticles(country, limit)` lit les 7 derniers jours (country exact). Exporté pour `/news`. Lancé en tâche de fond via PM2 sous le nom `news-feed`.
- `marketDataHelpers.js` : Helpers pour `marketDataAPI` (formatage symboles, résolution XRPL vs Pyth, accès aux feeds Pyth).
- `xrplClient.js` : Singleton XRPL avec pool multi-serveurs (URL depuis env). Gestion file d’attente, rate limit, retries/backoff, métriques de latence. Expose `xrplRequest` (queue), `xrplRequestOnServer` (pool multi-URL) et `connectXRPL`.
- `websocketEnhanced.js` (voir plus haut) dépend de `cacheClient`, `mongoClient`, `pythFeeds`.

## Utilitaires (`/utils`)
- `cacheClient.js` : Wrapper Redis (JSON, publish, subscribe) avec fallback mémoire + logs latence. `REDIS_URL` requis pour le vrai cache/pubsub.
- `mongoClient.js` : Singleton MongoDB, gère retries, crée tous les index (trades, candles par timeframe avec TTL, pyth, fawaz, wallet_lines). Helpers `getTrades`, `getCandles`, `getStats`, `insertTrade/Candle`.
- `xrplHelpers.js` : Fonctions XRPL communes (parse/normalize montants, calcul de prix, matching paire, orderbook multi-source).
- `candlestickGenerator.js` : Générateur legacy de bougies depuis trades XRPL. Utilisé uniquement en fallback quand Mongo n’a pas de candles.
- `tradeTracker.js` : Cache mémoire + stats 24h des trades en écoutant Redis `trade:update:*`, bootstrap depuis Mongo au démarrage.
- `currency.js`, `technicalIndicators.js`, `tradeTracker.js` (déjà listé), `cacheClient.js` etc. : conversions XRP/IOU, indicateurs techniques SMA/EMA/RSI/MACD/Bollinger/ATR/VWAP, calculs volumes colorés.
- `candlestickGenerator`, `tradeTracker` sont utilisés par `marketDataAPI` pour stats/candles fallback.

## Scripts (`/scripts`)
- `scripts/data/backfillXrplTrades.js` : Backfill historique XRPL via XRPScan (OfferCreate) vers Mongo, filtré par paire; options `--pair`, `--hours`, `--limit`, `--all`.
- `scripts/data/backfillPythHistory.js` / `backfillFawazHistory.js` : Import historiques Pyth ou FX EOD dans Mongo (candles/séries).
- `scripts/data/testBackfillXrpUsd.js` : Test de backfill USD via Fawaz.
- `scripts/validateConfig.js`, `scripts/checkEnv.js`, `scripts/smokeTests.js` (utilisés par npm scripts) : vérifs de config/env et tests légers.
- Répertoires `scripts/maintenance` et `scripts/monitoring` sont vides dans cette copie (les chemins ouverts dans l’IDE semblent venir d’une branche/état différent).

## Données & logs
- `logs/` : journaux PM2 ciblés par service.
- `logs/security-*.log.audit.json` : traces d’audit (exemple ouvert dans IDE).
- `archives/` : non utilisé par les services.

## Points d’entrée & ports
- API REST publique : `services/apiServer.js` → port 3001 (proxy Market Data, XUMM, Stripe, news, wallet lines).
- WebSocket marché : `services/websocketEnhanced.js` → port 3002.
- Market Data API (utilisée par frontend & proxy API) : `services/marketDataAPI.js` → port 3003.
- Feeds : `pythPriceFeed.js` (Hermes) et `fawazForexFeed.js` (FX EOD) en tâche de fond.
- Collecte XRPL : `orderbookReader.js` (orderbooks/tickers) + `tradeHistoryReader.js` (trades/candles).

## Flots de données (résumé)
- XRPL → `tradeHistoryReader` → Mongo (trades/candles) + Redis pub → `tradeTracker` + WebSocket.
- XRPL → `orderbookReader` → Mongo (snapshots) + Redis cache/pub → WebSocket/Market Data API.
- Pyth Hermes → `pythPriceFeed` → Redis + Mongo (prix + candles) → WebSocket/Market Data API.
- Fawaz FX → `fawazForexFeed` → Mongo `fawaz_prices_eod` → Market Data API `/api/v1/fx/*`.
- RSS → `newsFeedService` → Mongo `news_articles` → API `/news`.

## Comment lire les paires
- Configuration des paires XRPL : `config/settings.json` (base/counter + issuers).
- Symboles internes : `BASE_COUNTER` (ex. `XCS_XRP`). Market Data API et WS utilisent ce format.

## Où ajouter/modifier
- Nouvelle paire XRPL : ajouter dans `config/settings.json` (base/counter/issuers), redémarrer orderbookReader/tradeHistoryReader/marketDataAPI/WS.
- Nouveau marché externe Pyth : ajouter dans `config/pythFeeds.json` + variable d’env `PYTH_FEED_<NAME>=0x...`, redémarrer `pythPriceFeed` et `websocketEnhanced`.
- Prix fiat supplémentaires : automatiquement gérés par `fawazForexFeed` (toutes les fiat USD/XXX). TTL/intervalle via env `FAWAZ_*`.

## Schéma rapide des flux backend → frontend
```
 XRPL (orderbooks+trades)
    │
    ├─ orderbookReader ─┬─ Mongo snapshots (orderbooks)
    │                   └─ Redis cache+pub (orderbook:update, ticker:update)
    │
    └─ tradeHistoryReader ─┬─ Mongo (mongo_xrpl_trades, mongo_xrpl_candles_*)
                           └─ Redis pub (trade:update:*)

 Pyth Hermes ── pythPriceFeed ─┬─ Mongo (mongo_pyth_prices, mongo_pyth_candles_*)
                               └─ Redis (pyth:price:*)

 Fawaz FX API ── fawazForexFeed ── Mongo (fawaz_prices_eod)

 RSS ── newsFeedService ── Mongo (news_articles)

 Redis + Mongo
    │
    ├─ WebSocket 3002 (diffuse ticker/orderbook/trades/pyth)
    └─ Market Data API 3003 (HTTP)
           ↑
           Proxy API 3001 (Express /api/v1/* + XUMM/Stripe/News)

 Frontend Next.js consomme :
   - WebSocket 3002 (live)
   - API 3001 (proxy vers 3003 + endpoints XUMM/Stripe/News/wallet lines)
```
