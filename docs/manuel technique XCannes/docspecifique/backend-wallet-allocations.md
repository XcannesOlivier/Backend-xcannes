# Wallet allocations RLUSD (backend)

## Objectif
- Gerer les currency lines off-chain (allocations RLUSD) par devise.
- Conserver la coherence entre RLUSD on-chain et allocations locales.

## Ou la trouver
- Service: services/apiServer.js
- Port: API_PORT (defaut 3001)

## Endpoints
- GET /wallet/currency-lines?address=r...
- POST /wallet/currency-lines
- DELETE /wallet/currency-lines
- POST /wallet/pending-allocations/activate
- GET /wallet/lines?address=r... (legacy)
- POST /wallet/lines (legacy)
- DELETE /wallet/lines (legacy)

## Parcours backend
1. Lecture des allocations depuis MongoDB.
2. Verification de l'invariant RLUSD.
3. Mutation si signature Xaman validee.
4. Retour des allocations et metriques.

## Entrees et sorties
- Entrees: address, currencyCode, xummUuid.
- Sorties: lignes, rlusdOnChain, totalAllocated, unallocated.

## Donnees et dependances
- MongoDB: wallet_currency_lines, wallet_lines.
- XRPL pour verifier le solde RLUSD on-chain.

## Validation et securite
- Mutations exigeant une signature Xaman valide.

## Resultat observable
- Ligne creee ou supprimee.
- Metriques d'allocation mises a jour.

## Regles et contraintes
- Invariant: total allocated <= rlusd on-chain.
- Creation d'une nouvelle ligne: paiement 0.20 XCS vers le wallet XCANNES (signature Xaman de type Payment).
- Trustline abstraite, jamais exposee telle quelle.

## Erreurs et messages
- Solde insuffisant -> message simple.
- Ligne deja activee -> message clair.
