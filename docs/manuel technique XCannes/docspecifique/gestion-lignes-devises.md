# Gestion des lignes de devises

## Objectif
- Activer, desactiver et suivre les allocations RLUSD par devise.

## Ou la trouver
- Lien "Gerer les lignes" depuis le wallet.
- Onglet "Lignes de devises" dans l'ecran de conversion.

## Parcours utilisateur
1. L'utilisateur ouvre la gestion des lignes.
2. Il selectionne une devise a activer.
3. XCANNES demande une signature.
4. La ligne est ajoutee et visible.
5. L'utilisateur peut rafraichir ou supprimer une ligne.

## Champs et options
- Selecteur de devise.
- Bouton "Activer la ligne".
- Bouton "Supprimer".
- Bouton "Rafraichir".
- Metriques: on-chain, alloue, non alloue.

## Validation et securite
- Signature Xaman requise pour activer ou supprimer.

## Resultat observable
- La ligne apparait avec son allocation RLUSD.
- Les metriques d'allocation sont mises a jour.

## Regles et contraintes
- Activation = paiement 0.20 XCS au wallet XCANNES.
- Si la ligne existe deja, aucun frais n'est applique.
- Trustline jamais exposee en tant que telle.

## Erreurs et messages
- Solde XCS insuffisant.
- Devise deja activee.
