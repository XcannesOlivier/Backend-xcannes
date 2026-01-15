# Activation d'une devise (CurrencyLine)   (fait le 15/01)

## Objectif
- Ajouter une devise locale au wallet pour pouvoir recevoir et utiliser des fonds.

## Ou la trouver
- Liste des soldes du wallet (bouton "Activer").
- Ecran "Gerer les lignes".

## Parcours utilisateur
1. L'utilisateur choisit une devise a activer.
2. XCANNES verifie les prerequis techniques (wallet XRPL active, RLUSD/XCS actives on-chain).
3. Une validation explicite est demandee a l'utilisateur.
4. Signature Xaman (paiement XCS si creation d'une nouvelle ligne).
5. La ligne de devise apparait dans la liste.

## Champs et options
- Selection de devise.
- Bouton "Activer".
- Message de type "Devise non activee".

## Validation et securite
- Signature Xaman obligatoire.
- Signature liee a l'action d'activation, avec une fenetre de validite courte.

## Resultat observable
- Devise visible avec solde initial a 0.
- Devise prete a recevoir des fonds.

## Regles et contraintes
- Le terme "trustline" n'est pas expose a l'utilisateur.
- Cout d'activation: 0.20 XCS payes au wallet XCANNES (pas de sequestre).
- Si la ligne existe deja, aucun frais n'est applique.
- Aucune activation sans consentement explicite.

## Erreurs et messages
- "Wallet not activated" -> "Votre wallet XRPL doit etre active."
- "Devise non activee" -> "Cette devise n'est pas encore activee sur votre compte."
- "RLUSD not activated" / "XCS not activated" -> message clair.
- "Activation fee payment required" -> "Paiement XCS requis pour activer la devise."
