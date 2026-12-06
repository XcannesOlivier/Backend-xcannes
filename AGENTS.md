# Landing page XCANNES et wallet de démonstration

- Le wallet réel est une référence visuelle accessible uniquement en lecture seule pour les travaux sur la landing page et sa démonstration.
- Ne jamais modifier la route `/wallet`, les composants du wallet réel ni les hooks, services, API, styles ou autres dépendances partagées dont une modification pourrait l’affecter.
- Ne jamais modifier les mécanismes d’authentification, de sécurité ou de transaction réelle dans le cadre de ces travaux.
- N’utiliser que des données fictives dans la démonstration, y compris pour les comptes, soldes, mouvements et taux. Ne jamais déclencher d’opération financière réelle depuis la démonstration.
- Limiter les adaptations aux composants propres à la landing page ou à la démonstration. Privilégier des états, événements et données isolés de ceux du wallet réel.
- En cas de doute sur un effet potentiel sur le wallet réel, suspendre l’intervention concernée et informer l’utilisateur avant de poursuivre.
