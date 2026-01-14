# Payer une demande (Pay Request)

## Objectif
- Payer une demande de paiement recue via QR, lien ou code.

## Ou la trouver
- Ecran d'envoi, onglet "Payer une demande".

## Parcours utilisateur
1. L'utilisateur ouvre l'onglet "Payer une demande".
2. Il scanne un QR, charge une image, ou colle un code.
3. XCANNES affiche montant, devise et beneficiaire.
4. L'utilisateur valide et signe via Xaman.

## Champs et options
- Scanner QR (necessite HTTPS ou localhost).
- Upload d'image QR.
- Saisie manuelle (xcannes-payreq:... ou JSON).

## Validation et securite
- Signature Xaman obligatoire.

## Resultat observable
- Transaction executee.
- Demande marquee comme utilisee.
- Soldes mis a jour.

## Regles et contraintes
- Si devise manquante, proposer conversion ou activation.
- Aucune conversion implicite.

## Erreurs et messages
- Camera bloquee sur HTTP.
- Code invalide ou expire.
