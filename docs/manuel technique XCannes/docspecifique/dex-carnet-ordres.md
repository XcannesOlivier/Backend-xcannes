# DEX - Carnet d'ordres

## Objectif
- Afficher les ordres d'achat/vente et le spread.

## Ou la trouver
- Page Trading DEX, colonne gauche.

## Comportement
- Section ACHATS (vert) / VENTES (rouge).
- Colonnes: Prix, Montant, Total.
- Spread visible.

## Donnees et dependances
- WebSocket channel orderbook.
- Cache Redis et XRPL orderbook.

## Resultat observable
- Carnet mis a jour en temps reel.

## Regles et contraintes
- Donnees visibles sans action utilisateur.

## Erreurs et messages
- Orderbook indisponible -> message simple.
