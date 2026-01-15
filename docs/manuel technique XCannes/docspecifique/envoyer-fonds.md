# Envoi de fonds (Send assets)  (en cours le 15/01)

## Objectif
- Envoyer des fonds depuis une devise activee vers une adresse XRPL.
- Deux parcours distincts : Envoi manuel et Payer une demande.

## Ou la trouver
- Bouton "Envoyer" dans le wallet et le mini-wallet DEX.

## Parcours utilisateur (commun)
1. L'utilisateur ouvre l'ecran d'envoi.
2. Il choisit un mode : "Payer une demande" ou "Envoi manuel".
3. XCANNES affiche un recapitulatif clair.
4. L'utilisateur valide et signe via Xaman.

## Envoi manuel

### Parcours utilisateur
1. L'utilisateur choisit le mode "Envoi manuel".
2. Il renseigne l'actif, le montant et la destination.
3. Il peut scanner une adresse ou utiliser une adresse sauvegardee.
4. XCANNES affiche un recapitulatif clair.
5. L'utilisateur valide et signe via Xaman.

### Champs et options
- Actif (devise a envoyer).
- Montant (bouton MAX possible).
- Destination (adresse XRPL).
- QR d'adresse (mobile) pour pre-remplir la destination.
- Sauvegarde d'adresse (label optionnel).

### Validation et securite
- Signature Xaman obligatoire.
- Adresse XRPL valide et montant > 0.
- Trustline requise pour RLUSD/XCS et pour envoi FX (reglement RLUSD).

### Resultat observable
- Solde local diminue.
- Transaction visible dans l'historique.
- Paiement tracable on-chain.

### Regles et contraintes
- Pas de conversion implicite.
- Taux et frais visibles avant validation.
- Si devise FX (ligne interne), reglement on-chain en RLUSD, spread applique, 1 a 2 signatures selon le spread.

### Erreurs et messages
- Solde insuffisant.
- Adresse invalide.
- Allocation FX insuffisante.
- Erreur reseau.

## Payer une demande

### Parcours utilisateur
1. L'utilisateur choisit le mode "Payer une demande".
2. Il charge une demande (QR, image ou code).
3. La demande pre-remplit l'actif, le montant et la destination, puis bascule vers "Envoi manuel".
4. L'utilisateur verifie les informations.
5. XCANNES affiche un recapitulatif clair.
6. L'utilisateur valide et signe via Xaman.

### Chargement d'une demande
- Scanner QR (camera, HTTPS requis).
- Upload d'une image QR.
- Coller un code `xcannes-payreq:...` ou un JSON.

### Champs et options
- Actif (devise a envoyer) pre-rempli par la demande.
- Montant pre-rempli par la demande.
- Destination (adresse XRPL) pre-remplie par la demande.
- Les champs restent modifiables avant envoi.

### Validation et securite
- Signature Xaman obligatoire.
- Verification de coherence (devise/taux si FX).

### Resultat observable
- Solde local diminue.
- Transaction visible dans l'historique.
- Paiement tracable on-chain.

### Regles et contraintes
- Pas de conversion implicite.
- Taux et frais visibles avant validation.
- Une demande FX se regle on-chain en RLUSD et utilise un memo XCANNES.

### Erreurs et messages
- Demande invalide ou expiree.
- Solde insuffisant.
- Adresse invalide.
- Erreur reseau.
