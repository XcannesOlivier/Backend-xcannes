# MARKET

## Meta
- Type: Document central
- Statut: A confirmer
- Derniere mise a jour: 2026-01-31

## Audit marche et liaison backend/frontend

### Contexte audit
- Date: 2026-01-27
- Scope: audit statique du code (pas de tests ou d execution)

### Perimetre
- Backend marche: services/tickerReader.js, services/tradeHistoryReader.js, services/pythPriceFeed.js, services/fawazForexFeed.js, services/marketDataAPI.js
- API/WS: services/apiServer.js, services/websocketEnhanced.js
- Frontend: Xcannes-/src/lib/xcannesApi.js, Xcannes-/src/lib/runtimeConfig.js, Xcannes-/src/lib/xcannesWebSocket.js, Xcannes-/src/context/XcannesWSContext.js, Xcannes-/src/lib/marketMetadata.js
- Config: config/settings.json, config/pythFeeds.json, ecosystem.config.js, .env.example, Xcannes-/.env.local.example

### Cartographie des donnees de marche

#### XRPL (paires trading)
- Source prix: services/tickerReader.js interroge book_offers XRPL et publie:
  - Redis key: ticker:{PAIR} (TTL)
  - Redis pubsub: ticker:update:{PAIR}
- Source trades/candles: services/tradeHistoryReader.js ecoute le flux XRPL et ecrit:
  - Mongo: mongo_xrpl_trades
  - Mongo: mongo_xrpl_candles_{1m,5m,15m,1h,4h,1d}
  - Redis pubsub: trade:update:{PAIR}
- REST: services/marketDataAPI.js
  - /api/v1/ticker lit Redis puis calcule stats 24h via Mongo (fallback tradeTracker)
  - /api/v1/trades lit tradeTracker puis Mongo fallback
  - /api/v1/klines lit Mongo puis fallback XRPL si vide
- WS: services/websocketEnhanced.js
  - abonne aux channels Redis ticker/update et trade/update
  - broadcast ticker/trades vers clients
  - backup XRPL optionnel (WS_ENABLE_XRPL_BACKUP)

#### Pyth (forex/metaux temps reel)
- Source prix: services/pythPriceFeed.js (Hermes)
  - Redis key: pyth:price:{SYMBOL}
  - Redis pubsub: pyth:price:update
  - Mongo: mongo_pyth_prices + mongo_pyth_candles_{tf}
- REST: services/marketDataAPI.js
  - /api/v1/ticker: Redis -> Mongo fallback (getLatestExternalPriceFromMongo)
  - /api/v1/klines: Mongo candles (pyth)
  - /api/v1/markets/all: liste des feeds depuis config/pythFeeds.json
- WS: services/websocketEnhanced.js
  - abonne pyth:price:update (Redis)
  - broadcast channel "pyth" + "ticker" pour paires externes

#### Fawaz (forex EOD)
- Source EOD: services/fawazForexFeed.js
  - Mongo: mongo_fawaz_prices_eod (USD/XXX)
- REST: services/marketDataAPI.js
  - /api/v1/fx/eod: reconstruit BASE/QUOTE depuis USD/XXX
  - /api/v1/fx/currencies: distinct "quote" (cache en memoire)
- WS: pas de flux temps reel (EOD uniquement)

### Liaison backend <-> frontend

#### REST
- Frontend utilise Xcannes-/src/lib/xcannesApi.js
  - base URL via Xcannes-/src/lib/runtimeConfig.js
  - endpoints /api/v1/* (markets, ticker, trades, klines, fx)
- Backend API 3001 proxifie /api/v1/* vers Market Data 3003 (services/apiServer.js)
  - circuit breaker + timeout pour l amont Market Data

#### WebSocket
- Frontend utilise Xcannes-/src/lib/xcannesWebSocket.js
  - URL via runtimeConfig (port 3002 par defaut)
  - channels: ticker, trades, pyth, eod-summary
- Backend WS (services/websocketEnhanced.js)
  - verifie Origin (ALLOWED_ORIGINS)
  - subscription par paire

#### Formats de paires
- Backend: BASE_QUOTE (underscore)
- Frontend: BASE/QUOTE (slash)
- Conversion: Xcannes-/src/utils/xrpl.js::pairToBackendFormat
- Metadata: Xcannes-/src/lib/marketMetadata.js hydrate via /api/v1/markets/all

### Points d attention (risques)

1) Redis fallback non partage entre process
- cacheClient a un fallback memoire par process.
- Les services sont separes (ecosystem.config.js), donc:
  - tickerReader peut ecrire en memoire locale sans que marketDataAPI/WS ne le voient
  - tradeHistoryReader publie en Redis; sans Redis, WS et tradeTracker ne recoivent rien
Impact: donnees temps reel manquantes ou stale en mode degrade (Redis down).

2) WS Pyth sans fallback Mongo
- websocketEnhanced hydrate les prix Pyth uniquement via Redis (getJSON).
- Si Redis down mais Mongo ok, REST continue a fonctionner,
  mais WS ne peut plus livrer les prix Pyth.

3) Actif Pyth: mismatch envVar vs pythId
- buildPythFeeds utilise envVar OU pythId present dans config/pythFeeds.json.
- /api/v1/markets/all marque active=true uniquement si envVar est set.
Impact: feeds actifs (via pythId en config) peuvent etre caches cote UI.

4) Liste Pyth cote UI statique
- Xcannes-/src/utils/marketStructure.js contient une liste fixe de paires.
- Le backend peut evoluer (config/pythFeeds.json) sans que l UI se mette a jour.
Impact: nouvelles paires pas visibles ou mal classees.

5) Issuers XRPL en fallback frontend
- marketMetadata fallback vers NEXT_PUBLIC_RLUSD_ISSUER / NEXT_PUBLIC_XCS_ISSUER.
- Si ces env different de config/settings.json, les ids d orderbook peuvent etre faux
  lorsque l appel /markets/all echoue.

6) Contraintes Origin WS
- websocketEnhanced refuse les connexions sans Origin.
- Ok pour navigateur, mais bloque les clients server-side ou scripts sans header Origin.

### Recommandations prioritaires

1) Clarifier le mode degrade Redis
- Rendre Redis obligatoire pour les flux temps reel OU
- Ajouter des healthchecks qui exposent "redis degraded" et prevoir un mode
  de repli (pull REST) cote frontend quand WS/Redis down.

2) Ajouter fallback Mongo pour Pyth en WS
- Reutiliser la logique getLatestExternalPriceFromMongo (marketDataAPI)
  pour initialiser marketCache.external et repondre aux subscribe "pyth".

3) Aligner la notion de feed actif
- Dans /api/v1/markets/all, utiliser feed.pythId (resolve envVar + config)
  au lieu de verifier uniquement process.env[envVar].

4) Rendre la liste Pyth dynamique cote UI
- Construire la liste a partir de /api/v1/markets/all (pyth)
  et seulement utiliser MARKET_STRUCTURE pour l ordre / grouping par defaut.

5) Centraliser les issuers XRPL
- Exposer les issuers officiels dans /api/v1/markets/all
  et supprimer le fallback env cote frontend (ou verifier la coherence).

### Proposition: simplifier l architecture (moins de services)

Objectif: reduire le nombre de services runtime sans perdre les fonctions principales
(REST marche, WS marche, workers XRPL/Pyth/Fawaz). L idee est de fusionner
le proxy API (3001) et Market Data (3003) dans un seul service, et de
regrouper la logique REST/WS dans un "market-gateway" unique.

#### Ce que je ferais (sequence courte)

1) Fusion API 3001 + Market Data 3003
- Deplacer le proxy /api/v1 de services/apiServer.js dans services/marketDataAPI.js
  (ou l inverse) pour n avoir qu un serveur HTTP.
- Garder le circuit breaker, timeout, retry, mais l appliquer
  uniquement aux appels XRPL/Redis/Mongo internes (plus d appel HTTP amont).
- Resultat: plus de doublon de routes /api/v1, moins de config de ports.

2) Normaliser un seul point d entree
- Exposer:
  - /health
  - /api/v1/markets, /api/v1/ticker, /api/v1/trades, /api/v1/klines
  - /api/v1/fx/eod, /api/v1/fx/currencies
- Supprimer MARKET_DATA_BASE_URL et MARKET_API_PORT (plus utiles).

3) Repositionner websocketEnhanced
- Le garder en service separe si necessaire (WS garde un process dedie),
  mais le faire depend du "market-gateway" unique (meme config, meme cache).
- Option plus simple: exposer WS dans le meme process Node que REST
  (un seul port), si la charge est faible. Cela reduit 1 service.

4) Clarifier les workers
- Conserver tickerReader, tradeHistoryReader, pythPriceFeed, fawazForexFeed
  comme workers, mais documenter qu ils alimentent le meme gateway.
- Option future: fusion tickerReader + tradeHistoryReader en un "xrpl-worker"
  (un seul process) si la charge le permet.

#### Benefices attendus
- Moins de ports et moins de variables d environnement.
- Moins d erreurs de routing (proxy /api/v1).
- Moins de divergence de logique (une seule source REST).

#### Risques / contraintes
- Migration: attention aux dependances sur MARKET_DATA_BASE_URL.
- Si WS et REST sont fusionnes, il faut surveiller la charge event-loop.

### Proposition: simplifier les flux (moins de fallbacks)

Objectif: reduire les chemins alternatifs (Redis -> Mongo -> XRPL) pour
eviter les comportements differents selon l etat des services.

#### Ce que je ferais (choix de reference par type de donnees)

1) XRPL tickers
- Source de verite: Redis (tickerReader).
- Si Redis indisponible: renvoyer une erreur claire (503) plutot que
  recalculer a la vollee via XRPL.
- Justification: eviter la double logique (tickerReader + marketDataAPI).

2) XRPL trades / candles
- Source de verite: Mongo (tradeHistoryReader alimente candles).
- Si Mongo indisponible: pas de fallback XRPL direct (no candlestickGenerator).
- Justification: un seul format historique, pas de "candles synthetiques".

3) Pyth prices
- Source de verite: Redis (pythPriceFeed), Mongo uniquement pour historique.
- WS et REST lisent Redis; Mongo ne sert qu a /klines.
- Si Redis indisponible: renvoyer 503 (et un indicateur "degrade").

4) Fawaz EOD
- Source de verite: Mongo uniquement.
- Pas de fallback externe live.

#### Concretement (changements de code)
- services/marketDataAPI.js:
  - retirer le fallback XRPL pour /api/v1/klines
  - retirer le fallback Mongo->XRPL pour /api/v1/ticker
  - renvoyer des erreurs explicites si Redis/Mongo down
- services/websocketEnhanced.js:
  - si Redis down, renvoyer un status "degraded" et refuser les subscriptions
    qui dependaient de Redis (ticker/pyth/trades)
- utils/cacheClient.js:
  - option pour desactiver le fallback memoire en production (feature flag)

#### Benefices attendus
- Comportement stable et previsible.
- Moins de branches de code et de tests implicites.
- Debug plus simple (une source par type).

#### Risques / contraintes
- Moins de resilience en cas de panne Redis/Mongo.
- Il faudra exposer des healthchecks clairs (ex: /health + redis/mongo status)
  et adapter l UI pour afficher un etat degrade.

### Proposition: simplifier l UI (moins de mapping/format)

Objectif: supprimer les listes et conversions locales pour que l UI
consomme une seule source de verite (backend) avec un format stable.

#### Ce que je ferais

1) Liste de marches 100% dynamique
- Utiliser /api/v1/markets/all comme source unique.
- Supprimer la liste statique Xcannes-/src/utils/marketStructure.js
  ou la garder uniquement pour l ordre d affichage (pas pour l existence).

2) Normaliser le format de paire dans l UI
- Choisir un format unique cote frontend: "BASE/QUOTE".
- Convertir une seule fois a l entree (adapter XCANNES API) puis stocker.
- Eviter les conversions repetitives pairToBackendFormat dans chaque composant.

3) Centraliser les metadonnees (issuers, source, type)
- Toujours passer par Xcannes-/src/lib/marketMetadata.js hydratee
  a partir de /api/v1/markets/all.
- Supprimer les fallbacks env dans l UI pour RLUSD/XCS
  (ou les garder uniquement si /markets/all n est pas disponible).

4) Unifier le flux de prix
- Utiliser uniquement WS (ticker/pyth) pour le prix live.
- Utiliser REST uniquement pour l historique (klines/fx).
- Eviter de melanger WS + REST pour le meme champ (ex: %24h).

5) Nettoyer les affichages FX EOD
- Isoler le mode EOD dans un composant (hook dedie).
- Eviter de reutiliser le meme state que le mode live.

#### Changements concrets (fichiers)
- Xcannes-/src/pages/dex.jsx:
  - utiliser markets/all pour paires
  - supprimer le fallback manuel de paires
- Xcannes-/src/utils/marketStructure.js:
  - remplacer par un "marketOrder" optionnel (liste d ordre)
- Xcannes-/src/lib/marketMetadata.js:
  - rendre obligatoire la source backend (plus de fallback env)
- Xcannes-/src/components/dex/XrplCandleChart/hooks/useMarketData.js:
  - simplifier la logique pairCategory si la categorie vient du backend

#### Benefices attendus
- Moins de duplication de mapping (moins de bugs d incoherence).
- UI plus reactive aux changements de config backend.
- Moins de logique "special case" par composant.

### Annexes (points de reference)

- Backend marche REST: services/marketDataAPI.js
- Proxy REST: services/apiServer.js
- WS marche: services/websocketEnhanced.js
- XRPL ticker: services/tickerReader.js
- XRPL trades/candles: services/tradeHistoryReader.js
- Pyth feeds: services/pythPriceFeed.js + config/pythFeeds.json
- Fawaz EOD: services/fawazForexFeed.js
- Frontend REST: Xcannes-/src/lib/xcannesApi.js
- Frontend WS: Xcannes-/src/lib/xcannesWebSocket.js + Xcannes-/src/context/XcannesWSContext.js
- Pair/issuer mapping: Xcannes-/src/lib/marketMetadata.js + Xcannes-/src/utils/xrpl.js
