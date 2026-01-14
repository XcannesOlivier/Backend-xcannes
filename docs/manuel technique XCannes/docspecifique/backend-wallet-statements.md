# Releves wallet (backend)

## Objectif
- Generer les releves globaux et par devise pour un wallet.

## Ou la trouver
- Service: services/apiServer.js
- Port: API_PORT (defaut 3001)

## Endpoint
- GET /wallet/statement?address=...&currency=...&period=...

## Parcours backend
1. Lecture des mouvements dans MongoDB.
2. Calcul des soldes et du running balance.
3. Construction du releve et des transactions.

## Entrees et sorties
- Entrees: address, currency, period.
- Sorties: liste de transactions, solde, metadata.

## Donnees et dependances
- MongoDB wallet_movements.
- Helpers: services/walletStatement.js.

## Validation et securite
- Lecture seule (pas de signature requise).

## Resultat observable
- Releve coherent avec les mouvements enregistres.

## Regles et contraintes
- Historique immuable.
- Valeur stable en RLUSD comme reference.

## Erreurs et messages
- Aucun mouvement -> releve vide.
