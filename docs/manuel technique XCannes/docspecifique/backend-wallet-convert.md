# Conversion wallet (backend)

## Objectif
- Fournir un devis de conversion et executer une conversion d'allocations.

## Ou la trouver
- Service: services/apiServer.js
- Port: API_PORT (defaut 3001)

## Endpoints
- GET /wallet/convert/quote?address=...&from=...&to=...&amount=...
- POST /wallet/convert

## Parcours backend
1. Calcul du taux et du recapitulatif.
2. Retour du devis (quote).
3. Signature Xaman et execution.
4. Mise a jour des allocations.

## Entrees et sorties
- Entrees: address, from, to, amount, xummUuid.
- Sorties: taux, frais, allocations mises a jour.

## Donnees et dependances
- MongoDB wallet_currency_lines.
- Services de taux (Market Data / FX).

## Validation et securite
- Conversion executee uniquement apres signature Xaman.

## Resultat observable
- Allocation source diminue, allocation cible augmente.
- Mouvement enregistre pour les releves.

## Regles et contraintes
- Taux toujours visible avant validation.
- Aucune conversion implicite.

## Erreurs et messages
- Solde insuffisant.
- Taux indisponible.
