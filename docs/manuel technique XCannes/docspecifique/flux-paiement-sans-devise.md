# Flux utilisateur - Paiement sans devise locale

## Objectif
- Decrire la proposition de conversion quand la devise n'est pas disponible.

## Ou la trouver
- Guide fonctionnel: section F3 Paiement sans devise locale.

## Parcours utilisateur
1. XCANNES detecte l'absence de devise.
2. Conversion proposee (jamais forcee).
3. Affichage transparent: montant, taux, frais.
4. L'utilisateur valide ou annule.
5. Si valide: signature Xaman + conversion + paiement.

## Validation et securite
- Signature Xaman obligatoire.

## Resultat observable
- Conversion explicite.
- Paiement reussi.

## Regles et contraintes
- Jamais de conversion implicite.
- Taux visible avant validation.

## Erreurs et messages
- Taux indisponible -> message clair.
- Solde insuffisant -> message clair.
