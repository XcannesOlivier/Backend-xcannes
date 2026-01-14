# Monitoring checks (backend)

## Objectif
- Surveiller la sante des services principaux.

## Ou la trouver
- scripts/monitoring/checkApiHealth.js
- scripts/monitoring/checkWebsocketStatus.js
- scripts/monitoring/checkDataFeeds.js
- scripts/monitoring/checkLedgerPairsRLUSDXCS.js

## Parcours backend
1. Lancer un script de monitoring.
2. Le script effectue des checks (API/WS/feeds).
3. Rapport simple en sortie.

## Resultat observable
- Etat OK/KO par service.

## Regles et contraintes
- Utilise pour l'exploitation et le debug rapide.

## Erreurs et messages
- Service KO -> log explicite.
