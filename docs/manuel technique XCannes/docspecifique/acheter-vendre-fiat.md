# Passerelle fiat (Acheter / Vendre)

## Objectif
- Acheter ou vendre des cryptos via une passerelle fiat (MoonPay).

## Ou la trouver
- Bouton "Acheter/Vendre" dans le wallet et le mini-wallet DEX.

## Parcours utilisateur
1. L'utilisateur choisit "Acheter" ou "Vendre".
2. Il selectionne la crypto (RLUSD ou XRP).
3. Il choisit la devise fiat et le montant.
4. XCANNES affiche les conditions et lance le flux MoonPay.

## Champs et options
- Direction: Fiat -> Crypto ou Crypto -> Fiat.
- Crypto selectionnee.
- Devise fiat.
- Montant.
- Portefeuille de destination.

## Validation et securite
- Validation explicite requise avant lancement du flux.
- En mode demo: aucune redirection, action simulee.

## Resultat observable
- Achat: credits en crypto.
- Vente: conversion vers fiat initiee.

## Regles et contraintes
- Minima: 20 USD (achat) / 20 RLUSD (vente).
- Transparence des taux et frais.

## Erreurs et messages
- Montant minimum non atteint.
- Devise fiat non supportee selon region.
