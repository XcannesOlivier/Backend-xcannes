# DEX - Mini wallet

## Objectif
- Donner un acces rapide au wallet depuis l'interface DEX.

## Ou la trouver
- Page Trading DEX, panneau droit.

## Comportement
- Solde en USD.
- Actions rapides: Envoyer, Recevoir, Convertir, Acheter/Vendre.
- Liste des devises et gestion des lignes.

## Donnees et dependances
- Connexion Xaman.
- Endpoints wallet (allocations, statements).

## Validation et securite
- Toute action financiere requiert signature Xaman.

## Resultat observable
- Actions disponibles quand le wallet est connecte.

## Regles et contraintes
- Non-custodial strict.
- Aucune action sans validation explicite.

## Erreurs et messages
- Wallet non connecte -> bouton "Connecter le portefeuille".
