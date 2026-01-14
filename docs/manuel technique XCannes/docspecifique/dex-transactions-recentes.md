# DEX - Transactions recentes

## Objectif
- Afficher les derniers trades executes sur la paire.

## Ou la trouver
- Page Trading DEX, section Transactions recentes.

## Comportement
- Colonnes: Prix, Montant, Heure.
- Mise a jour temps reel.

## Donnees et dependances
- WebSocket channel trades.
- Historique MongoDB.

## Resultat observable
- Liste des trades en continu.

## Regles et contraintes
- Pas de gamification.

## Erreurs et messages
- Aucun trade -> liste vide.
