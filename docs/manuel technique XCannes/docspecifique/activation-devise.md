# Activation d'une devise (CurrencyLine)

## Objectif
- Ajouter une devise locale au wallet pour pouvoir recevoir et utiliser des fonds.

## Ou la trouver
- Liste des soldes du wallet (bouton "Activer").
- Ecran "Gerer les lignes".

## Parcours utilisateur
1. L'utilisateur choisit une devise a activer.
2. XCANNES verifie les prerequis techniques.
3. Une validation est demandee a l'utilisateur.
4. Signature Xaman.
5. La ligne de devise apparait dans la liste.

## Champs et options
- Selection de devise.
- Bouton "Activer".
- Message de type "Trustline non activee".

## Validation et securite
- Signature Xaman obligatoire.

## Resultat observable
- Devise visible avec solde initial a 0.
- Devise prete a recevoir des fonds.

## Regles et contraintes
- La trustline est un concept technique non expose a l'utilisateur.
- Cout d'activation: 0.20 XCS sequestres.
- Aucune activation sans consentement explicite.

## Erreurs et messages
- "Trustline missing" -> "Cette devise n'est pas encore activee sur votre compte."
- Solde XCS insuffisant -> message clair.
