# Pyth feed temps reel (backend)

## Objectif
- Ingerer les prix Pyth Hermes en temps reel.
- Normaliser, mettre en cache et publier les updates.

## Ou la trouver
- Service: services/pythPriceFeed.js
- Config: services/pythFeeds.js + config/pythFeeds.json

## Parcours backend
1. Charger la liste des feeds depuis config/pythFeeds.json.
2. Activer les feeds via les env PYTH_FEED_*.
3. Poll Hermes (PYTH_HERMES_URL) par batch.
4. Normaliser (symbol, base, quote, midPrice, conf).
5. Ecrire en cache Redis + publier sur le channel.
6. Persister l'historique en MongoDB.

## Entrees et sorties
- Entrees: pythId, env PYTH_FEED_*, PYTH_HERMES_URL.
- Sorties: cache Redis, publication WS, historique Mongo.

## Donnees et dependances
- Redis: key pyth:price:<SYMBOL>, channel pyth:price:update.
- MongoDB: mongo_pyth_prices.
- Hermes: /api/latest_price_feeds.

## Validation et securite
- Lecture seule, pas d'action utilisateur.

## Resultat observable
- Prix Pyth disponibles pour la Market Data API et le WebSocket.

## Regles et contraintes
- Sans PYTH_FEED_* configure, le service refuse de demarrer.
- TTL court pour les prix (PYTH_PRICE_TTL).

## Erreurs et messages
- Hermes indisponible -> log d'erreur et retry.
- Feed inconnu -> ignore avec warning.
