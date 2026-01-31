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
- L utilisateur valide un envoi de 1 XRP (ou 1.40 XRP si option activee).
- Une fois valide, le wallet est active et le message d activation disparait.
- Le message d activation est affiche directement dans la ligne XRP.

## Notes
- Par defaut, cette etape suppose qu il y a deja 1 XRP dans le wallet.
- Si besoin, la modale "Obtenir XRP" peut guider l utilisateur avant activation.

## Option UX - Obtenir XRP (avant activation)
Statut : implemente.

Ouverture :
- Depuis la ligne XRP, bouton "Activer le wallet".

Modale "Obtenir XRP" (3 choix) :
- Envoyer depuis un autre wallet (ouvre XUMM et envoi de 1 XRP / 1.40 XRP).
- Demander a un tiers (ouvre une modale avec QR XUMM + code de transaction + bouton Partager).
- Acheter via partenaire (ouvre MoonPay en achat, montant XRP pre-rempli).

Details :
- Un seul ecran, 3 boutons clairs.
- Texte court : "il faut 1 XRP pour activer" (montant adapte si option 1.40).
- Sur mobile, "Demander a un tiers" est en premier.
- Dans la modale "Demander a un tiers", on garde uniquement le bouton "Partager".
- Le QR est un QR XUMM (scan direct dans XUMM).
- Le code de transaction est un lien XUMM cliquable.
- Le bouton "Partager" ouvre le parcours de partage natif (l utilisateur choisit le canal).
- Pas de bloc "wallet non active" dans cette modale.
- Option "1.40 XRP" : si activee, toutes les demandes passent a 1.40 XRP (envoyer / demander / acheter).

## Etape 2 - Activer RLUSD (si besoin)
Action utilisateur:
- Dans la ligne RLUSD, clique "Activer".

Ce qui se passe:
- Une demande de validation s ouvre dans l app XUMM (Xaman).
- L utilisateur valide l autorisation RLUSD (TrustSet).
- La ligne RLUSD devient active.

Notes:
- Sans RLUSD, impossible de nommer le wallet ou activer une ligne locale.
- Si RLUSD est deja active, cette etape ne s affiche pas.

## Etape 3 - Nommer le wallet (obligatoire)
Action utilisateur:
- Clique sur "Renommer" (ou "Choisir un nom").
- Saisit 1 ou 2 mots, 6 lettres max par mot, lettres uniquement.
- Valide.

Ce qui se passe:
- Une demande de validation s ouvre dans l app XUMM (Xaman).
- L utilisateur valide un envoi de 1 RLUSD.
- Le nom est enregistre on-chain (memo) et s affiche dans l interface.
- Les actions principales sont debloquees.

Notes:
- Cette etape apparait seulement si aucun nom n est defini.
- Il faut 1 RLUSD disponible.

## Etape 4 - Activer une ligne de compte locale (ex: EUR)
Action utilisateur:
- Ouvre "Gerer les lignes".
- Choisit une devise.
- Clique "Activer la ligne de compte".

Ce qui se passe:
- Une demande de validation s ouvre dans l app XUMM (Xaman).
- L utilisateur valide un envoi de 1 RLUSD.
- La ligne apparait dans la liste des soldes.

Notes:
- La ligne peut etre supprimee seulement si le solde est a zero.

## Lignes RLUSD / XCS (trustlines)
- Si la trustline RLUSD manque : message affiche au centre de la ligne RLUSD + bouton "Activer".
- Si la trustline XCS manque : message affiche au centre de la ligne XCS + bouton "Activer".
- Sur mobile, les messages sont plus courts.
- Le bloc "Trustlines requises" n est plus affiche dans les modales Convertir / Lignes de comptes.

## Badges modales / releves
- Wallet non connecte: badge jaune.
- Wallet non active: badge jaune (sauf modale "Obtenir XRP").
- RLUSD non active: badge jaune.

## Notes releves
- Les transactions XRPL (avec ou sans memo) apparaissent dans le meme relevé.
- L onglet "XRPL payments" est retire.
