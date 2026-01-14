# Wallet movements (backend)

## Objectif
- Enregistrer le ledger interne des mouvements pour les releves.

## Ou la trouver
- Collections Mongo: wallet_movements.
- Helpers: services/walletStatement.js.

## Parcours backend
1. Un mouvement est cree lors d'une operation (conversion, allocation, paiement).
2. Le mouvement est stocke avec devises source/cible et montants RLUSD.
3. Les releves utilisent ces mouvements pour calculer les soldes.

## Donnees et dependances
- MongoDB: wallet_movements.

## Validation et securite
- Historique immuable.

## Resultat observable
- Transactions visibles dans les releves.

## Regles et contraintes
- Pas de modification a posteriori.
- Cohrence avec les allocations RLUSD.

## Erreurs et messages
- Mouvement manquant -> releve incomplet.
