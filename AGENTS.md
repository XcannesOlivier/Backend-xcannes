# Landing page XCANNES et wallet de démonstration

- Le wallet réel est une référence visuelle accessible uniquement en lecture seule pour les travaux sur la landing page et sa démonstration.
- Ne jamais modifier la route `/wallet`, les composants du wallet réel ni les hooks, services, API, styles ou autres dépendances partagées dont une modification pourrait l’affecter.
- Ne jamais modifier les mécanismes d’authentification, de sécurité ou de transaction réelle dans le cadre de ces travaux.
- N’utiliser que des données fictives dans la démonstration, y compris pour les comptes, soldes, mouvements et taux. Ne jamais déclencher d’opération financière réelle depuis la démonstration.
- Limiter les adaptations aux composants propres à la landing page ou à la démonstration. Privilégier des états, événements et données isolés de ceux du wallet réel.
- En cas de doute sur un effet potentiel sur le wallet réel, suspendre l’intervention concernée et informer l’utilisateur avant de poursuivre.

## Internationalisation de l’interface web

- Ajouter d’abord toute nouvelle traduction dans le catalogue français de XCANNES. L’anglais reste la langue par défaut et de repli.
- Passer par i18n pour tout nouveau texte visible, y compris dans les formulaires, modales, notifications, erreurs et métadonnées.
- Documenter le contexte de toute nouvelle clé avec son composant ou parcours, le sens des paramètres et, si nécessaire, les valeurs ou branches qui construisent la clé. Tenir à jour `Xcannes-/scripts/i18n/usage.json` pour les usages dynamiques que l’analyse ne peut pas résoudre.
- Préserver les variables d’interpolation, les paramètres dynamiques et les catégories plurielles propres à chaque locale.
- Auditer les usages directs, dynamiques et externes avant toute suppression de clé obsolète. Conserver les cas dont l’obsolescence reste incertaine.
- Exécuter `npm run i18n:check` et consulter `npm run i18n:audit` depuis `Xcannes-/` après tout développement affectant les textes de l’interface. Mettre à jour les exceptions exactes résolues dans le même changement.
