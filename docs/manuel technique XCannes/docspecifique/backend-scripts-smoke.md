# Scripts smoke tests (backend)

## Objectif
- Verifier rapidement que les services principaux repondent.

## Ou la trouver
- Script: scripts/smokeTests.js
- Commande: npm run test:smoke

## Comportement
- Check API REST / health.
- Check WebSocket.
- Check flux Pyth/FX selon config.

## Resultat observable
- Rapport simple sur la disponibilite des services.

## Regles et contraintes
- Utilise pour l'exploitation et le debug rapide.

## Erreurs et messages
- Service KO -> log d'erreur explicite.
