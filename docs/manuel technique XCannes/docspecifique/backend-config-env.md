# Configuration et variables d'environnement (backend)

## Objectif
- Documenter la validation des variables et de la config.

## Ou la trouver
- scripts/checkEnv.js
- scripts/validateConfig.js
- config/settings.json
- config/pythFeeds.json

## Parcours backend
1. checkEnv valide les variables requises.
2. validateConfig verifie les paires XRPL.
3. Les services demarrent si tout est valide.

## Resultat observable
- Demarrage sans erreur de configuration.

## Regles et contraintes
- Toujours valider config avant production.

## Erreurs et messages
- Variable manquante -> erreur explicite.
