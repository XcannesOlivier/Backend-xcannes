# Configuration des paires (backend)

## Objectif
- Definir les paires XRPL actives et leurs meta-donnees.

## Ou la trouver
- Fichier: config/settings.json
- Validation: scripts/validateConfig.js

## Comportement
- Utilise par orderbookReader et tradeHistoryReader.
- Definit les issuers, symbols et paires actives.

## Resultat observable
- Paires disponibles dans le DEX.

## Regles et contraintes
- Format valide requis (utiliser validateConfig).

## Erreurs et messages
- Config invalide -> erreur au demarrage.
