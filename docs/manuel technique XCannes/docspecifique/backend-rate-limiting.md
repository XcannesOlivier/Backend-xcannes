# Rate limiting (backend)

## Objectif
- Limiter le nombre de requetes par fenetre de temps.

## Ou la trouver
- Service: services/apiServer.js
- Variables: RATE_LIMIT_*_WINDOW_MS, RATE_LIMIT_*_MAX

## Comportement
- Limites en memoire par endpoint.
- Reponse 429 si depassement.

## Resultat observable
- Protection contre les abus.

## Regles et contraintes
- Valeurs configurables par environnement.

## Erreurs et messages
- 429 Too Many Requests.
