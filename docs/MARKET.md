# MARKET

## Meta
- Type: Document central
- Statut: A confirmer
- Derniere mise a jour: 2026-02-17

## Audit marche et liaison backend/frontend

### Contexte audit
- Date: 2026-01-27
- Scope: audit statique du code (pas de tests ou d execution)
- Note (2026-02-17): le worker XRPL trades/candles (`tradeHistoryReader`) a ete retire avec le process PM2 `xcannes-trades`.

### Perimetre
- Backend marche: services/tickerReader.js, services/pythPriceFeed.js, services/fawazForexFeed.js, services/marketDataAPI.js
- API/WS: services/apiServer.js, services/websocketEnhanced.js
- Frontend: Xcannes-/src/lib/xcannesApi.js, Xcannes-/src/lib/runtimeConfig.js, Xcannes-/src/lib/xcannesWebSocket.js, Xcannes-/src/context/XcannesWSContext.js, Xcannes-/src/utils/xrpl.js
- Config: config/settings.json, config/pythFeeds.json, ecosystem.config.js, .env.example, Xcannes-/.env.local.example

### Cartographie des donnees de marche

#### XRPL (paires trading)
- Source prix: services/tickerReader.js interroge book_offers XRPL et publie:
  - Redis key: ticker:{PAIR} (TTL)
  - Redis pubsub: ticker:update:{PAIR}
- REST: services/marketDataAPI.js
  - /api/v1/ticker lit Redis (tickerReader)
- WS: services/websocketEnhanced.js
  - abonne aux channels Redis ticker/update
  - broadcast ticker vers clients
  - backup XRPL optionnel (WS_ENABLE_XRPL_BACKUP)

#### Pyth (forex/metaux temps reel)
- Source prix: services/pythPriceFeed.js (Hermes)
  - Redis key: pyth:price:{SYMBOL}
  - Redis pubsub: pyth:price:update
- REST: services/marketDataAPI.js
  - /api/v1/ticker: Redis (pas de fallback Mongo)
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
  - endpoints /api/v1/* (markets, ticker, fx)
- Backend API 3001 proxifie /api/v1/* vers Market Data 3003 (services/apiServer.js)
  - circuit breaker + timeout pour l amont Market Data

#### WebSocket
- Frontend utilise Xcannes-/src/lib/xcannesWebSocket.js
  - URL via runtimeConfig (port 3002 par defaut)
  - channels: ticker, pyth, eod-summary, wallet
- Backend WS (services/websocketEnhanced.js)
  - verifie Origin (ALLOWED_ORIGINS)
  - subscription par paire

#### Formats de paires
- Backend: BASE_QUOTE (underscore)
- Frontend: BASE/QUOTE (slash)
- Conversion: Xcannes-/src/utils/xrpl.js::pairToBackendFormat
- Mapping issuer RLUSD: Xcannes-/src/utils/xrpl.js (NEXT_PUBLIC_RLUSD_ISSUER)

### Points d attention (risques)

1) Redis fallback non partage entre process
- cacheClient a un fallback memoire par process.
- Les services sont separes (ecosystem.config.js), donc:
  - tickerReader peut ecrire en memoire locale sans que marketDataAPI/WS ne le voient
  - sans Redis, WS ne recoit plus les updates ticker/pyth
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
Ce point etait valide quand l UI avait une liste statique. Aujourd hui l UI consomme /api/v1/markets/all via Xcannes-/src/lib/xcannesApi.js.

5) Issuers XRPL en fallback frontend
- L UI derive l issuer RLUSD via NEXT_PUBLIC_RLUSD_ISSUER (Xcannes-/src/utils/xrpl.js).
- Si cette env differe de config/settings.json, les ids d orderbook peuvent etre faux
  lorsque l appel /markets/all echoue.

6) Contraintes Origin WS
- websocketEnhanced refuse les connexions sans Origin.
- Ok pour navigateur, mais bloque les clients server-side ou scripts sans header Origin.

### Recommandations prioritaires

1) Clarifier le mode degrade Redis
- Rendre Redis obligatoire pour les flux temps reel OU
- Ajouter des healthchecks qui exposent "redis degraded" et prevoir un mode
  de repli (pull REST) cote frontend quand WS/Redis down.

2) Clarifier la dependance Redis pour Pyth en WS
- En mode "wallet-only", le WS Pyth depend de Redis (pas de fallback Mongo).
- Si Redis down, exposer un etat "degraded" et laisser le frontend basculer en REST/polling.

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
  - /api/v1/markets, /api/v1/ticker
  - /api/v1/fx/eod, /api/v1/fx/currencies
- Supprimer MARKET_DATA_BASE_URL et MARKET_API_PORT (plus utiles).

3) Repositionner websocketEnhanced
- Le garder en service separe si necessaire (WS garde un process dedie),
  mais le faire depend du "market-gateway" unique (meme config, meme cache).
- Option plus simple: exposer WS dans le meme process Node que REST
  (un seul port), si la charge est faible. Cela reduit 1 service.

4) Clarifier les workers
- Conserver tickerReader, pythPriceFeed, fawazForexFeed comme workers,
  et documenter qu ils alimentent le meme gateway.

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
- En mode "wallet-only": pas d endpoints trades/klines.

3) Pyth prices
- Source de verite: Redis (pythPriceFeed), Mongo uniquement pour historique.
- WS et REST lisent Redis; Mongo sert uniquement de fallback/persistance si activé.
- Si Redis indisponible: renvoyer 503 (et un indicateur "degrade").

4) Fawaz EOD
- Source de verite: Mongo uniquement.
- Pas de fallback externe live.

#### Concretement (changements de code)
- services/marketDataAPI.js:
  - (fait) suppression des endpoints /api/v1/trades et /api/v1/klines
  - retirer le fallback Mongo->XRPL pour /api/v1/ticker
  - renvoyer des erreurs explicites si Redis/Mongo down
- services/websocketEnhanced.js:
  - si Redis down, renvoyer un status "degraded" et refuser les subscriptions
    qui dependaient de Redis (ticker/pyth)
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
- (fait) Suppression de la liste statique cote UI.

2) Normaliser le format de paire dans l UI
- Choisir un format unique cote frontend: "BASE/QUOTE".
- Convertir une seule fois a l entree (adapter XCANNES API) puis stocker.
- Eviter les conversions repetitives pairToBackendFormat dans chaque composant.

3) Centraliser les metadonnees (issuers, source, type)
- Utiliser /api/v1/markets/all comme source de verite quand disponible.
- Garder NEXT_PUBLIC_RLUSD_ISSUER comme fallback minimal (Xcannes-/src/utils/xrpl.js).

4) Unifier le flux de prix
- Utiliser uniquement WS (ticker/pyth) pour le prix live.
- Utiliser REST uniquement pour l historique (klines/fx).
- Eviter de melanger WS + REST pour le meme champ (ex: prix live).

5) Nettoyer les affichages FX EOD
- Isoler le mode EOD dans un composant (hook dedie).
- Eviter de reutiliser le meme state que le mode live.

#### Changements concrets (fichiers)
- (fait) Suppression de la liste statique cote UI (marketStructure).
- (fait) Suppression du module marketMetadata; l UI s appuie sur /api/v1/markets/all et un fallback minimal NEXT_PUBLIC_RLUSD_ISSUER (Xcannes-/src/utils/xrpl.js).
- Note:
  - la page `Xcannes-/src/pages/dex.jsx` et les composants `Xcannes-/src/components/dex/*` ont ete retires.

#### Benefices attendus
- Moins de duplication de mapping (moins de bugs d incoherence).
- UI plus reactive aux changements de config backend.
- Moins de logique "special case" par composant.

### Annexes (points de reference)

- Backend marche REST: services/marketDataAPI.js
- Proxy REST: services/apiServer.js
- WS marche: services/websocketEnhanced.js
- XRPL ticker: services/tickerReader.js
- Pyth feeds: services/pythPriceFeed.js + config/pythFeeds.json
- Fawaz EOD: services/fawazForexFeed.js
- Frontend REST: Xcannes-/src/lib/xcannesApi.js
- Frontend WS: Xcannes-/src/lib/xcannesWebSocket.js + Xcannes-/src/context/XcannesWSContext.js
- Pair/issuer mapping: Xcannes-/src/utils/xrpl.js
