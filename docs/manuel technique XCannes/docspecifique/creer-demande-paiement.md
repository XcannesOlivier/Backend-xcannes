# Creer une demande de paiement (Request payment)

## Objectif
- Generer une demande de paiement partageable (QR ou lien).

## Ou la trouver
- Ecran "Recevoir", onglet "Demande de paiement".

## Parcours utilisateur
1. L'utilisateur saisit le montant et la devise.
2. Il ajoute un memo optionnel.
3. Il choisit le mode de partage (QR ou lien).
4. XCANNES genere la demande.

## Champs et options
- Montant.
- Devise.
- Memo (optionnel).
- Choix QR / lien.

## Validation et securite
- Pas de signature requise (aucun mouvement de fonds).

## Resultat observable
- Un objet PaymentRequest est genere.
- Format partageable: xcannes-payreq:... ou JSON.

## Regles et contraintes
- La demande n'execute aucun paiement par elle-meme.
- Elle peut etre ignoree ou expirer.

## Erreurs et messages
- Montant invalide.
- Devise non supportee.
