# Historique paiements XRPL (backend)

## Objectif
- Synchroniser et exposer l'historique de paiements XRPL d'un wallet.

## Ou la trouver
- Service: services/apiServer.js
- Worker: services/xrplPaymentSyncWorker.js

## Endpoint
- GET /wallet/xrpl/payments?address=r...&days=365

## Parcours backend
1. Le site marque le wallet "actif" à la connexion.
2. Le worker interroge XRPL (account_tx) pour les wallets actifs.
3. Filtrage des paiements pertinents (XRP, RLUSD, XCS).
4. Stockage dans MongoDB.
5. L'API expose la liste via l'endpoint.

## Entrees et sorties
- Entrees: address, currencyCode?, direction?, limit?, cursor?, days?, since?.
- Sorties: liste de paiements (direction, montant, devise, hash).

## Donnees et dependances
- MongoDB: wallet_xrpl_payments, wallet_xrpl_sync_state, wallet_addresses.
- XRPL via services/xrplClient.js.

## Validation et securite
- Lecture seule (pas de signature requise).

## Resultat observable
- Historique XRPL consultable par adresse.

## Regles et contraintes
- Ne pas modifier l'historique.
- Inclure uniquement les devises supportees.

## Erreurs et messages
- XRPL indisponible -> message simple.
