# Client XRPL (backend)

## Objectif
- Centraliser la connexion et les appels XRPL.

## Ou la trouver
- Service: services/xrplClient.js

## Parcours backend
1. Choisir un endpoint XRPL disponible.
2. Etablir une connexion WS.
3. Reutiliser le client pour les services (orderbook, payments, balance).

## Donnees et dependances
- XRPL endpoints (config/env).

## Resultat observable
- Requetes XRPL stables pour les services.

## Regles et contraintes
- Reconnexion en cas d'erreur.

## Erreurs et messages
- Endpoint indisponible -> fallback.
