# Connexion au wallet (Xaman)

## Objectif
- Permettre a l'utilisateur de connecter son wallet XRPL via Xaman/XUMM.
- Afficher le portefeuille et activer les actions du wallet.

## Ou la trouver
- Bouton "Connexion" / "Connecter le portefeuille" sur l'accueil et le DEX.
- Modal "Connect Wallet" avec QR code.
- Pages: /fr/wallet et /fr/dex.

## Parcours utilisateur
1. L'utilisateur clique sur "Connexion".
2. XCANNES affiche un QR code et un bouton d'ouverture dans l'app Xaman.
3. L'utilisateur scanne le QR ou ouvre via deep link.
4. L'utilisateur valide dans Xaman.
5. Le wallet est connecte et visible dans l'interface.

## Champs et options
- QR code avec timer (expire en 5 minutes).
- Bouton "Ouvrir dans l'application XUMM".
- Instructions si l'application n'est pas installee.

## Validation et securite
- Validation obligatoire dans Xaman.
- Aucune cle privee ne transite par XCANNES.

## Resultat observable
- Wallet accessible, solde global visible.
- Nom/adresse affiches, indicateur de connexion actif.

## Regles et contraintes
- Non-custodial strict.
- Aucune action financiere sans validation utilisateur.

## Erreurs et messages
- QR expire: demander une nouvelle connexion.
- Erreurs techniques traduies en message simple.
