# Reception de fonds (Receive assets)

## Objectif
- Recevoir des fonds sur une devise activee.

## Ou la trouver
- Bouton "Recevoir" dans le wallet et le mini-wallet DEX.

## Parcours utilisateur
1. L'utilisateur ouvre l'ecran de reception.
2. Il partage l'adresse XRPL ou le QR code.
3. Un tiers envoie un paiement.
4. XCANNES detecte la transaction et met a jour le solde.

## Champs et options
- Adresse XRPL.
- QR code.
- Bouton "Copier l'adresse".

## Validation et securite
- Pas de signature requise pour recevoir.

## Resultat observable
- Solde local augmente.
- Valeur stable globale mise a jour.
- Transaction enregistree.

## Regles et contraintes
- Si la devise n'est pas activee, proposer l'activation.
- Aucun fonds perdu en cas de devise inactive.

## Erreurs et messages
- Devise non activee -> proposition d'activation.
- Erreur reseau.
