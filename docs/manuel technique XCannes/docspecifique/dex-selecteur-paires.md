# DEX - Selecteur de paires

## Objectif
- Choisir une paire de marche (XRPL ou FX).

## Ou la trouver
- Page Trading DEX, panneau du selecteur.

## Comportement
- Modes: En direct / Ajouter.
- Categories: XRPL, XRP, XCS, Devises par region.

## Donnees et dependances
- config/settings.json pour XRPL.
- Liste devises FX / Pyth.

## Resultat observable
- Paire active change, graphique et carnet mis a jour.

## Regles et contraintes
- Liste claire, pas de confusion entre devises et tokens.

## Erreurs et messages
- Paire inconnue -> message simple.
