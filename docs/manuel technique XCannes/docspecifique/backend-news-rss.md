# News RSS (backend)

## Objectif
- Collecter et exposer des actualites locales agregees.

## Ou la trouver
- Service: services/newsFeedService.js
- Endpoint: GET /news

## Parcours backend
1. Poll periodic des flux RSS.
2. Dedoublonnage par URL.
3. Stockage en MongoDB avec TTL.
4. Exposition via /news.

## Entrees et sorties
- Entrees: parametres country, limit.
- Sorties: liste d'articles (titre, source, date).

## Donnees et dependances
- MongoDB: news_articles (TTL 3 jours).
- Sources RSS publiques.

## Validation et securite
- Lecture seule.

## Resultat observable
- Flux d'actualites disponible pour le front.

## Regles et contraintes
- Contenu informatif, pas de conseil financier.

## Erreurs et messages
- Flux indisponible -> message simple.
