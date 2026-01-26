# Regles du jeu

## Produit
- Non custodial: XCANNES ne detient pas les fonds ni les cles.
- Chaque action sensible exige une signature utilisateur (Xumm/Xaman).
- Les montants locaux sont indicatifs; la reference de valeur est RLUSD.
- Les frais sont affiches avant confirmation (spread FX).
- Le mode demo n emet pas de transactions reelles.

## Ledger / Wallet
- XRPL est la source de verite des soldes.
- Une trustline doit exister pour activer une devise.
- Nom du wallet et activations/suppressions de lignes sont traces on-chain via transactions 1 RLUSD; la derniere transaction fait foi.

## Data / Prix
- Pyth est la source principale; Fawaz est le fallback; EOD possible le weekend.
- Le temps reel passe par websocket; API REST expose les donnees.

## Tech
- Services Node pilotes par PM2.
- MongoDB pour l historique et les chandeliers; Redis pour le cache.
- Configuration via `config/*.json` + variables d env valides.

## Docs
- Les decisions figees vivent dans `docs/02_decisions.md`.
- L etat du projet vit dans `docs/03_state.md`.
- Les prochaines actions sont uniquement dans `docs/04_next.md`.
