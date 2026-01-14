# Flux utilisateur - Erreur devise non activee

## Objectif
- Decrire le flux quand un paiement arrive sur une devise non activee.

## Ou la trouver
- Guide fonctionnel: section F4 Erreur devise non activee.

## Parcours utilisateur
1. Le systeme detecte la devise inactive.
2. Message clair: "Cette devise n'est pas encore activee".
3. Action proposee: "Activer" ou "Plus tard".
4. Si activation: signature Xaman.
5. Paiement traite, aucun fonds perdu.

## Validation et securite
- Activation requiert signature Xaman.

## Resultat observable
- Devise activee.
- Paiement traite.

## Regles et contraintes
- Pas de perte de fonds.
- Trustline abstraite, jamais exposee telle quelle.

## Erreurs et messages
- Solde XCS insuffisant -> message clair.
