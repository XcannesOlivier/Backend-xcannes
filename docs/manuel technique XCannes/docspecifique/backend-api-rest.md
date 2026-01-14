# API REST publique (backend)

## Objectif
- Exposer les endpoints publics pour la sante, les paires et les news.
- Servir de facade HTTP et proxy vers la Market Data API.

## Ou la trouver
- Service: services/apiServer.js
- Port: API_PORT (defaut 3001)

## Endpoints principaux
- GET /health
- GET /pairs
- GET /news?country=...&limit=... (fallback locale)
- GET /api/v1/* (proxy vers Market Data API)

## Parcours backend
1. Requete HTTP entrante.
2. Validation basique + rate limit.
3. Lecture config/cache ou proxy vers Market Data API.
4. Reponse JSON.

## Entrees et sorties
- Entrees: query params (country, limit, locale).
- Sorties: JSON (status, data, errors).

## Donnees et dependances
- config/settings.json pour la liste de paires.
- Redis pour cache (selon endpoint).
- Market Data API pour /api/v1/*.

## Validation et securite
- Rate limiting en memoire via variables RATE_LIMIT_*.
- Endpoints publics en lecture seule (pas de signature requise).

## Resultat observable
- /health renvoie un etat OK.
- /pairs retourne la liste des paires XRPL.
- /news renvoie des articles (si dispo).
- /api/v1/* forwarde les reponses de la Market Data API.

## Regles et contraintes
- Ne pas exposer d'erreurs techniques brutes.
- Transparence des donnees (pas de conversion implicite).

## Erreurs et messages
- Proxy indisponible -> message simple.
- Rate limit depasse -> reponse 429.
