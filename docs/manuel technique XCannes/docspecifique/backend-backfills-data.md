# Backfills data (backend)

## Objectif
- Remplir l'historique des trades et des FX si necessaire.

## Ou la trouver
- scripts/data/backfillXrplTrades.js
- scripts/data/backfillPythHistory.js
- scripts/data/backfillFawazHistory.js

## Parcours backend
1. Lancer un script de backfill.
2. Recuperer l'historique depuis la source.
3. Inserer les donnees dans MongoDB.

## Resultat observable
- Historique complet disponible pour chart et API.

## Regles et contraintes
- Respecter les limites de rate et la fenetre historique.

## Erreurs et messages
- Source indisponible -> log d'erreur.
