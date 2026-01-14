# Xaman / XUMM API (backend)

## Objectif
- Creer et verifier les payloads Xaman pour la connexion et la signature.
- Recuperer un solde XRPL pour affichage.

## Ou la trouver
- Service: services/apiServer.js
- Port: API_PORT (defaut 3001)

## Endpoints
- POST /xumm/connect { returnUrl? }
- GET /xumm/check?uuid=...
- POST /xumm/sign { txjson, userToken? }
- GET /xumm/balance?address=r...

## Parcours backend
1. L'API cree un payload Xaman.
2. L'utilisateur signe dans l'app.
3. L'API verifie le statut via /xumm/check.
4. L'API peut recuperer account_info + account_lines.

## Entrees et sorties
- Entrees: uuid, txjson, address.
- Sorties: statut (signed/expired), wallet, balances.

## Validation et securite
- Aucune cle privee ne transite.
- Toute action financiere requiert une signature Xaman.

## Resultat observable
- Payload valide avec UUID.
- Statut de signature verifiable.
- Solde XRPL lisible.

## Regles et contraintes
- Non-custodial strict.
- Pas d'action sans validation utilisateur.

## Erreurs et messages
- Payload expire -> demander un nouveau QR.
- Adresse invalide -> message clair.
