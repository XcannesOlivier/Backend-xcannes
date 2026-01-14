# Trading DEX (interface)

## Objectif
- Fournir une interface avancee pour consulter les marches XRPL.

## Ou la trouver
- Menu "Trading" ou URL /fr/dex.

## Parcours utilisateur
1. L'utilisateur ouvre la page DEX.
2. Il consulte le bandeau de taux en direct.
3. Il choisit une paire et observe le carnet d'ordres, le graphique et les trades recents.
4. Il peut connecter son wallet et acceder aux actions rapides.

## Composants principaux
- Bandeau de taux en direct (FX temps reel).
- Carnet d'ordres (achats, ventes, spread).
- Graphique TradingView (candles + indicateurs).
- Selecteur de paires.
- Transactions recentes.
- Mini-wallet (solde, actions, lignes de devises).

## Validation et securite
- Consultation libre sans signature.
- Toute action financiere via le mini-wallet requiert Xaman.

## Resultat observable
- Donnees de marche visibles en temps reel.
- Actions wallet disponibles si connecte.

## Regles et contraintes
- Le DEX est un service, pas le coeur UX.
- Pas de gamification ni d'incitation au trading.
- Transparence des taux et frais.

## Erreurs et messages
- Donnees indisponibles -> message simple.
- Connexion WebSocket instable -> fallback ou retry.
