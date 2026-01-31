# Parcours wallet pas a pas (session en cours)

## Regles
- Reponses courtes
- Sans jargon
- Une etape a la fois

## Contexte
- Wallet deja cree et connecte a Xcannes.

## Etape 1 - Activer le wallet
Action utilisateur:
- Clique sur "Activer le wallet".

Ce qui se passe:
- Une demande de validation s ouvre dans l app XUMM (Xaman).
- L utilisateur valide un envoi de 1 XRP.
- Une fois valide, le wallet est active et le message d activation disparait.
- Le message d activation est affiche directement dans la ligne XRP.

## Notes
- Par defaut, cette etape suppose qu il y a deja 1 XRP dans le wallet.
- Si besoin, la modale "Obtenir 1 XRP" peut guider l utilisateur avant activation.

## Option UX - Obtenir 1 XRP (avant activation)
Statut : implemente.

Ouverture :
- Depuis la ligne XRP, bouton "Activer le wallet".

Modale "Obtenir 1 XRP" (3 choix) :
- Envoyer depuis un autre wallet (demande de paiement 1 XRP envoyee a XUMM pour signature).
- Demander a un tiers (ouvre une modale avec QR + code deja crees + bouton Partager).
- Acheter via partenaire (ouvre MoonPay en achat).

Details :
- Un seul ecran, 3 boutons clairs.
- Texte court : "il faut 1 XRP pour activer".
- Sur mobile, "QR + code" est en premier.
- Pas de bloc "wallet non active" dans cette modale.

## Lignes RLUSD / XCS (trustlines)
- Si la trustline RLUSD manque : message affiche au centre de la ligne RLUSD + bouton "Activer".
- Si la trustline XCS manque : message affiche au centre de la ligne XCS + bouton "Activer".
- Sur mobile, les messages sont plus courts.
- Le bloc "Trustlines requises" n est plus affiche dans les modales Convertir / Lignes de comptes.

## Badges modales / releves
- Wallet non connecte: badge jaune.
- Wallet non active: badge jaune (sauf modale "Obtenir 1 XRP").
- RLUSD non active: badge jaune.

## Prochaine etape
- A definir.

## Notes releves
- Les transactions XRPL (avec ou sans memo) apparaissent dans le meme relevé.
- L onglet "XRPL payments" est retire.
