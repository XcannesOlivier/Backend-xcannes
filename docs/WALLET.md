# WALLET

## Meta
- Type: Document central
- Statut: Reference
- Derniere mise a jour: 2026-02-03

## Terminologie
- Xaman (XUMM): application de signature utilisee par le wallet.
- XRPL: XRP Ledger.
- RLUSD: stablecoin de reference et unite de valeur.

## Parcours pas a pas (resume)
- Format: court, sans jargon, une etape a la fois.
- Contexte: wallet deja cree et connecte a Xcannes.

1) Activer le wallet XRP si inactif (reserve requise).
2) Activer RLUSD si la trustline manque.
3) Nommer le wallet (memo wallet_label, 1 RLUSD).
   - Le premier nom est definitif sur Xcannes.
4) Activer une ligne locale (memo currency_line/activate, 1 RLUSD).
5) Utiliser envoyer / payer / recevoir (voir sections 6 a 9).
6) Consulter les releves et l onglet XRPL (voir section "Logique des releves").

Les details et variantes UX sont dans le parcours detaille ci-dessous.

## Parcours detaille
### 1. Connexion au wallet Xcannes

Depuis xcannes.com, l’utilisateur peut connecter son wallet via la page Wallet ou la page dex en cliquant sur « Connect wallet ». 
Depuis l'application (prochainement), en cliquant sur l'icone de bureau pour ouvrir le wallet xcannes.

Sur desktop, l utilisateur accede a la fenetre de connexion « Connect Wallet », ou il peut scanner un QR code ou via le bouton de connexion pour ouvrir l application Xaman (XUMM). Apres validation dans l application Xaman (XUMM) (authentification et acceptation), le wallet se connecte automatiquement et les informations s affichent dans les wallets du site.
En arriere-plan, le releve est reconstruit (full replay) et mis en cache dans le navigateur pour accelerer l affichage.

Sur smartphone, un pop-up natif iPhone propose d abord de se connecter a Xaman (XUMM).
En acceptant, l application Xaman (XUMM) s ouvre directement, l utilisateur valide la connexion, et le wallet s affiche sur Xcannes.
Le cache local du releve est conserve tant que l utilisateur ne le vide pas manuellement.
En cas de refus ou passe le delai de 3 secondes, l utilisateur accede a la fenetre de connexion « Connect Wallet » avec les memes options de connexion.

### 2. Première utilisation du wallet sur Xcannes

Une fois le wallet connecté à Xcannes, une étape est nécessaire lors de la première connexion pour pouvoir l’utiliser.

Lors de la premiere connexion au wallet XCANNES, l utilisateur doit:
- Activer le wallet avec la reserve XRP obligatoire.
- Disposer de RLUSD pour choisir un nom de wallet.

Cette étape n’apparaît qu’une seule fois, lors de la première connexion.

Si un nom a déjà été choisi auparavant, aucune action n’est demandée lors des connexions suivantes.

En haut de l’interface du wallet, une section affiche l’identifiant du wallet, avec une option « Renommer ».

L’utilisateur clique sur « Renommer ».

Il saisit un nom pour son wallet, compose d’un ou deux mots maximum, 7 lettres max par mot, lettres A-Z uniquement (sans accents, pas de chiffres ni de caracteres speciaux). Majuscules et minuscules acceptees.

Il valide le nom choisi.

Après validation, Xcannes génère automatiquement une transaction préremplie, d’un montant de 1 RLUSD (équivalent à 1 dollar).
L’utilisateur valide cette transaction.

Cette transaction est enregistrée sur la blockchain et contient, dans son memo, le nom du wallet choisi.
La transaction est envoyee vers le wallet de gestion XCANNES.
Cela permet d avoir une preuve on-chain du nom attribue au wallet et de la validation associee.
Cette transaction apparait dans le releve RLUSD comme une operation de nommage (debit 1 RLUSD).
Note: les schemas/version des memos XRPL sont centralises dans `utils/xcannesMemoSchemas.js`
(builders front dans `Xcannes-/src/utils/xrplMemo.js`) pour eviter les hardcodes.

#### Nom du wallet definitif

Le nom du wallet est definitif une fois valide.
Sur Xcannes, le premier memo wallet_label observe dans l historique XRPL fait foi pour toujours.
Les renommages ulterieurs sont ignores par le backend et l option "Renommer" est cachee.

### 3. Affichage des lignes de comptes

Lors de la connexion du wallet à Xcannes — que ce soit lors de la première connexion ou des connexions suivantes — certaines lignes de comptes doivent s’afficher automatiquement, même si elles sont vides.

L ordre d affichage est le suivant:
- XRP
- RLUSD
- XCS

Ces trois lignes de comptes sont visibles par défaut dans le wallet, indépendamment du solde disponible.

#### Messages associes aux lignes de comptes

Pour les trois lignes de comptes XRP, RLUSD et XCS, des messages spécifiques peuvent s’afficher selon l’état du wallet.

##### XRP

Si le wallet n’est pas encore activé (solde XRP à zéro), la ligne affiche le message :
« Pour activer votre wallet sur le réseau XRPL, une réserve minimale de 1 XRP est requise » + bouton « Activer le wallet » (message affiché dans la ligne XRP).

Si le wallet est déjà activé, aucun message n’est affiché.

##### Note UX (activation)
- Le bouton « Activer le wallet » ouvre la modale « Obtenir XRP » (3 choix).
- « Demander a un tiers » genere un QR Xaman + un code de transaction (lien Xaman) + bouton Partager.
- Option « 1.40 XRP » possible pour couvrir activation + activation RLUSD/XCS.

##### Obtenir XRP (details UX)
- Ouverture: depuis la ligne XRP, bouton « Activer le wallet ».
- Modale avec 3 choix: Envoyer, Demander a un tiers, Acheter via partenaire.
- Texte court: « il faut 1 XRP pour activer » (montant adapte si option 1.40).
- Sur mobile, « Demander a un tiers » est en premier.
- Le QR est un QR Xaman (scan direct dans Xaman).
- Le code de transaction est un lien Xaman cliquable.
- Le bouton « Partager » ouvre le partage natif.
- Pas de bloc « wallet non active » dans cette modale.

##### RLUSD

Si la trustline RLUSD n’est pas activée, la ligne affiche :
« Devise non activée. Autoriser RLUSD sur votre wallet. » + bouton « Activer » (message affiché dans la ligne RLUSD).
Sur mobile, le message est plus court : « Autoriser RLUSD sur votre wallet. »

##### XCS

Si la trustline XCS n’est pas activée, la ligne affiche :
« Devise non activée. Elle permet de détenir du XCS et de profiter d’avantages. » + bouton « Activer » (message affiché dans la ligne XCS).
Sur mobile, le message est plus court : « Profiter d’avantages. »

Ces messages guident l’utilisateur pour activer les éléments nécessaires à l’utilisation complète de son wallet.

#### Badges modales / releves
- Wallet non connecte: badge jaune.
- Wallet non active: badge jaune (sauf modale « Obtenir XRP »).
- RLUSD non active: badge jaune.

#### Notes releves
- Les transactions XRPL (avec ou sans memo) apparaissent dans le meme releve.
- Pour XRP/XCS, les paiements XRPL sont affiches meme si un memo XCANNES est present.
- Les doublons XRPL sont filtres: une transaction = une ligne.
- La transaction de nommage (wallet_label, 1 RLUSD) apparait dans le releve RLUSD.
- Les compteurs "Tous / Credits / Debits / Conversions" refletent la periode selectionnee.
- L onglet XRPL (ledger) est l entree unique pour l historique XRPL.
- Cache releves: TTL court (60s) + bouton "recharger" cote wallet.
- Aucune logique "pending": pas d attente, pas d etat pending.
- Le bloc "Activite recente" a ete retire du releve global.

### 4. Activation et suppression des lignes de comptes

Depuis le wallet Xcannes, l’utilisateur peut activer ou supprimer des lignes de comptes (devises).

#### Activation d une ligne de compte

L’utilisateur ouvre le modal de gestion des lignes de comptes.

Il sélectionne la devise souhaitée dans un menu déroulant.

Il clique sur « Activer la ligne de compte ».

Xcannes génère alors une transaction préremplie de 1 RLUSD.
Dans le mémo de la transaction, est indiqué le nom de la devise que l’utilisateur souhaite activer (par exemple EUR).

Après validation dans l’application Xaman:
La transaction est envoyée au wallet de gestion Xcannes.

La ligne de compte est considérée comme activée.

Elle apparaît automatiquement dans les lignes de comptes du wallet.

#### Suppression d une ligne de compte

L’utilisateur peut supprimer une ligne de compte depuis l’option « Supprimer la ligne de compte ».

La suppression est possible uniquement si le solde de la ligne est à zéro (aucun montant détenu sur cette devise).

L’utilisateur confirme la suppression.

Xcannes génère alors une transaction préremplie de 1 RLUSD, dont le mémo indique la ligne de compte supprimée.
Après validation, la ligne de compte est retirée du wallet.

#### Regle de validite

Comme pour le nom du wallet, la dernière transaction validée fait foi.
En cas d’activations et de suppressions successives, l’état final de la ligne de compte dépend de la transaction la plus récente, selon la date enregistrée sur la blockchain.

### 5. Conversion entre lignes de comptes

Une fois les lignes de comptes activées, l’utilisateur peut convertir des montants entre ses différentes devises.

L’utilisateur sélectionne une devise de base (par exemple AUD) et une devise de cotation (par exemple EUR).

Il saisit le montant à convertir dans la devise de base.

Le montant correspondant dans la devise de cotation s affiche automatiquement, selon les taux predefinis par Xcannes via les donnees Pyth, Fawaz ou XRPL.

#### Validation de la conversion

Pour valider la conversion, Xcannes génère une transaction en RLUSD pour régler les frais de conversion uniquement.
La conversion elle-même est faite en interne : on débite la ligne de base en RLUSD brut et on crédite la ligne cible en RLUSD net (après frais). Le RLUSD de la conversion ne quitte pas le wallet.
Frais de conversion fixes: 1 % quelle que soit la devise (hors frais reseau XRPL).
Si un memo conversion est emis, amountRlusdGross et amountBase/fxRate peuvent etre omis; hors XRPL, au moins l un des deux est requis.

Le memo de la transaction contient:
- La devise de base.
- La devise de cotation (destination).
- Le montant RLUSD brut.
- Le montant RLUSD net.
- Le montant des frais.
- Le taux applique.
- L indication de l echange effectue.

L’utilisateur valide la transaction via l’application Xaman.

Une fois validee:
- La transaction est envoyee vers le wallet de gestion Xcannes.
- La conversion est prise en compte.
- La transaction sert de preuve on-chain des frais et de la conversion.

### 6. Envoi manuel de fonds – Desktop

Depuis le wallet Xcannes sur desktop, l’utilisateur peut envoyer des fonds manuellement vers un autre wallet.

Il sélectionne d’abord la ligne de compte (devise) depuis laquelle il souhaite envoyer des fonds.

Il saisit le montant à envoyer.

Pour la destination, l utilisateur renseigne uniquement une adresse XRP (format r...):
- Par copier-coller de l adresse du destinataire.
- En collant le code ou le QR code de l adresse du wallet.

#### Validation de l envoi

Xcannes génère ensuite une transaction préremplie contenant :

- **Cas ligne de compte locale (devises XCANNES)** : paiement RLUSD on-chain vers l’adresse XRPL du destinataire, avec un mémo `payreq` (origin=manual) qui indique la devise cible, le montant affiché, le montant RLUSD, le taux, etc.  
- **Cas actif XRPL natif (XRP/XCS/actif trustline)** : transaction XRPL classique dans la devise sélectionnée.

Le mémo de la transaction (cas ligne locale) précise la devise cible pour l’envoi. Si le destinataire dispose de cette ligne de compte active, les fonds reçus sont automatiquement crédités sur celle-ci.  
Si une conversion est necessaire, une transaction de frais RLUSD (1 %) precede le paiement principal.

Apres validation via l application Xaman:
- La transaction est executee.
- Elle sert de preuve on-chain de l envoi effectue.

#### Envoi de fonds – Smartphone

Sur smartphone, l’envoi de fonds reprend les mêmes principes que sur desktop :
- **Cas ligne de compte locale (devises XCANNES)** : paiement RLUSD on-chain + mémo `payreq` (origin=manual), avec éventuelle transaction de frais (1 %) si conversion necessaire.
- **Cas actif XRPL natif (XRP/XCS/actif trustline)** : transaction XRPL classique dans la devise sélectionnée.

Avec une option supplémentaire :

Pour la destination, deux possibilités sont proposées :

Saisie manuelle de l’adresse XRP (copier-coller), comme sur desktop.

Scan de QR code via le bouton « Scan code », permettant d’envoyer des fonds directement à une personne à proximité.


### 7. Paiement d’une demande de paiement

La fonction « Payer une demande » permet à un utilisateur de régler une demande de paiement créée par un autre wallet.

Une demande de paiement contient:
- Le montant a payer.
- La devise (ligne de compte) dans laquelle le paiement est attendu.
- Un libelle/nom du beneficiaire (off-chain, pour l UX).

Note: le libellé/nom est porté par la demande (QR/code) et n’est pas envoyé on‑chain.

Ces informations sont intégrées dans un QR code ou un code de demande de paiement.

#### Sur desktop

Sur desktop, l’utilisateur ne scanne pas directement de QR code avec la caméra.

Deux options sont proposees:
- Saisir le code de demande de paiement.
- Importer une image de QR code.

Une fois le code ou l image chargee:
- Les informations de la demande s affichent (montant, devise, libelle du beneficiaire si fourni).
- L utilisateur peut verifier les details.
- Puis valider le paiement.

#### Validation du paiement

Le paiement on-chain est un paiement RLUSD; le mémo indique la devise demandée et les paramètres techniques.

La transaction RLUSD générée par Xcannes inclut les informations techniques de la demande dans le mémo (montant RLUSD, devise cible, taux, source, note, etc.), **sans** le nom du bénéficiaire.

#### Cas ou la ligne de compte demandee n est pas disponible

Si l utilisateur ne possede pas la ligne de compte demandee (ou solde insuffisant):
- Un message l informe qu il ne dispose pas de la devise requise.
- XCANNES peut proposer des options alternatives de paiement (payer dans une autre devise disponible, ou payer via le pool RLUSD).
- Le tout selon les regles de conversion definies par la plateforme.

L’utilisateur choisit alors s’il souhaite procéder au paiement avec une devise alternative ou non.
L’UI affiche automatiquement un **montant calculé** dans la devise payeur.

Si le paiement est effectué dans une devise différente de celle demandee, une conversion interne est appliquee et des frais de conversion fixes (1 %) s appliquent.
Quelle que soit la devise utilisee par le payeur, le beneficiaire recoit toujours le montant net dans la devise qu il a demandee.
Dans ce cas, il peut y avoir **2 transactions RLUSD** : une premiere pour regler les frais de conversion (1 %) vers le wallet XCANNES, puis une seconde pour l envoi de valeur au beneficiaire. Si aucune conversion n est necessaire, une seule transaction suffit.  
Le mémo de la transaction principale contient les informations de la demande (origin=payreq, devise cible, montant affiché, montant RLUSD, taux, source, etc.) pour garantir la traçabilité.

#### Paiement d une demande de paiement – Smartphone

Sur smartphone, le fonctionnement du paiement d’une demande est identique à celui sur desktop, avec une option supplémentaire.

L’utilisateur peut scanner directement le QR code de la demande de paiement à l’aide de l’appareil photo.

Il dispose également d’un champ lui permettant de saisir manuellement le code de demande de paiement, en alternative.

Une fois le QR code scanne ou le code saisi:
- Les informations de la demande s affichent (montant, devise demandee, libelle du beneficiaire si fourni).
- L utilisateur peut verifier les details.
- Puis valider le paiement.

Les règles de conversion, de frais éventuels, de **montant calculé** et de réception dans la devise demandée restent identiques à celles du parcours desktop.

### 8. Recevoir des fonds

La fonctionnalité « Recevoir » est identique sur desktop et smartphone.

Un QR code est affiché, contenant l’adresse du wallet.

En dessous, l’adresse du wallet est également affichée en clair.

L’utilisateur peut copier l’adresse pour la transmettre manuellement.

Le QR code peut être présenté à une autre personne afin qu’elle le scanne et envoie des fonds directement.

#### Partage de l adresse

En complement, l utilisateur peut partager son adresse de wallet:
- Via email, SMS ou messagerie.
- Sous la forme d une page de presentation claire et lisible (carte de partage).
- En indiquant simplement qu il s agit de son adresse de wallet pour recevoir des fonds.

Cette option facilite la transmission de l’adresse à distance, sans avoir besoin de scanner un QR code en face à face.

### 9. Création d’une demande de paiement

La fonctionnalité « Créer une demande de paiement » permet à un utilisateur de demander un paiement à un tiers.

#### Dans le modal de creation
- Le demandeur selectionne la ligne de compte (devise) souhaitee parmi celles disponibles dans son wallet.
- Il saisit le montant demande.
- Il peut ajouter un memo optionnel, destine au payeur (message, precision, contexte, etc.).

#### Generation de la demande

Une fois les informations renseignées, l’utilisateur génère la demande de paiement.

La demande comprend automatiquement:
- Le montant.
- La devise demandee (ligne de compte).
- L adresse du wallet demandeur.
- La date de creation.

Ces informations sont integrees dans:
- Un QR code.
- Un code de demande de paiement.

Les deux sont générés simultanément et peuvent être utilisés indifféremment par le payeur.

#### Partage de la demande

La demande de paiement peut etre partagee facilement:
- Via SMS, email ou messagerie.
- En transmettant le QR code, le code de demande, ou une presentation claire de la demande.

Lors du paiement, le payeur retrouve automatiquement toutes les informations nécessaires (montant, devise, libellé du bénéficiaire), sans avoir à les saisir manuellement.
Note: ce libellé reste off‑chain et n’est pas écrit dans le mémo XRPL.

### 10. Utilisation des mémos pour les relevés de comptes

Les mémos associés à chaque transaction (envoi, réception, conversion, activation de ligne de compte, renommage, paiement de demande, etc.) servent de base pour générer les relevés de chaque ligne de compte.

Pour chaque ligne de compte:
- Toutes les transactions liees sont listees.
- Les informations du memo sont automatiquement reprises dans le releve.
- Cela permet d identifier clairement la nature de chaque operation (envoi, reception, conversion, frais, activation, suppression, etc.).

Les relevés offrent ainsi une lecture claire et structurée de l’historique du wallet, ligne de compte par ligne de compte, avec une traçabilité complète basée sur la blockchain.

#### Cas MoonPay (achat/vente)
- Buy: identification par DestinationTag (XRP=589, RLUSD=590), affiche "MoonPay buy" dans l onglet XRPL.
- Sell: identification par memo moonpay (side="sell" + devise/montant), affiche "MoonPay sell" dans l onglet XRPL.
- Releve individuel: les colonnes Montant/Solde reprennent le montant; le solde affiche se met a jour sur les buys uniquement et s arrete au moment du sell.

## Connexion, conversion, deconnexion
### Parcours connexion (simple)
1) Tu cliques sur "Connect wallet" (le bouton XummConnectButton).
2) Le bouton appelle `connect()` (dans XummContext).
3) `connect()` envoie une requete HTTP au serveur API sur `/xumm/connect`.
4) Le serveur API cree la demande XUMM et renvoie un QR code + un lien.
5) Le site affiche le QR code (desktop) ou ouvre Xaman (mobile).
6) Quand l utilisateur valide dans Xaman, le site verifie (via /xumm/check) et recupere l adresse du wallet.
7) Ensuite le site ouvre une session cote serveur (token de session) pour les actions suivantes.
7b) En arriere-plan, le site lance un rebuild complet du releve (full replay) et le met en cache localStorage pour accelerer les ecrans.
8) Si tu signes sur mobile, Xaman ouvre le lien de retour sur le telephone, donc le wallet peut se connecter aussi sur mobile (normal aujourd hui). Pour eviter ca plus tard: ne pas envoyer de return_url pour les connexions lancees depuis desktop, ou ignorer le ticket sur mobile.
9) Activation XRP (etat actuel): si le wallet n est pas active, un message d activation est affiche dans la ligne XRP ("reserve minimale de 1 XRP" + bouton Activer), et certaines actions sont bloquees (ex: lignes de devises). Souhait: bloquer tout sauf le modal achat/vente fiat tant que le wallet n est pas active.
10) Nom du wallet obligatoire: deja en place, si aucun nom n est trouve, le site force l edition du nom et bloque les actions. Regle: 2 mots max, 7 lettres max par mot, lettres A-Z uniquement (sans accents, pas de chiffres ni caracteres speciaux). A faire: bloquer absolument tout (sauf achat/vente fiat) tant que le nom n est pas defini. Exemple de memo envoye lors du nommage: { xcannes: "wallet_label", schema: "xcannes-wallet-label-v1", v: 1, label: "MON WALLET" }.
11) Activation ligne de compte (detail): l utilisateur ouvre "Currency lines", choisit une devise, puis clique "Activer". Le site verifie que le wallet est active et que la trustline RLUSD existe. Ensuite il prepare un paiement de 1 RLUSD vers le wallet XCANNES avec un memo "currency_line / activate". L utilisateur signe dans Xaman. Le serveur verifie la signature et la transaction, puis cree la ligne. Le site recharge et affiche la ligne active. (Le memo sert de preuve on-chain.) Exemple de memo: { xcannes: "currency_line", schema: "xcannes-currency-line-v1", v: 1, action: "activate", currencyCode: "EUR" }.
12) Suppression ligne de compte (detail): l utilisateur clique "Supprimer" sur une ligne. Si la ligne n est pas a zero, la suppression est refusee. Le site demande confirmation, puis prepare un paiement de 1 RLUSD vers le wallet XCANNES avec un memo "currency_line / delete". L utilisateur signe dans Xaman. Le serveur verifie la signature et la transaction, puis marque la ligne supprimee. Le site recharge et la ligne disparait. (Le memo sert de preuve on-chain.) Exemple de memo: { xcannes: "currency_line", schema: "xcannes-currency-line-v1", v: 1, action: "delete", currencyCode: "EUR" }.
Note: les schemas/version des memos sont centralises dans `utils/xcannesMemoSchemas.js`
(builders front dans `Xcannes-/src/utils/xrplMemo.js`) pour eviter les hardcodes.
13) Activation trustline XRPL (RLUSD, XCS, autres): si une trustline manque, l utilisateur clique "Activer". Le site demande confirmation puis prepare une transaction XRPL "TrustSet" (currency + issuer). L utilisateur signe dans Xaman. Apres signature, le site rafraichit le solde et la trustline apparait. (Si l issuer n est pas connu dans la config, on bloque.)
14) Mode sans DB (100% on-chain): voir la section "Moteur on-chain (replay)".



Note: aujourd hui, si le nom manque, les boutons Send/Receive/Convert/Buy-Sell sont bloques. A modifier: garder Buy-Sell (achat/vente fiat) accessible, et bloquer le reste.
Note: MoonPay buy ajoute un DestinationTag (589 pour XRP, 590 pour RLUSD); MoonPay sell ajoute un memo moonpay avec devise/montant.
Note: la CSP est ajoutee en mode report-only pour l instant. On l activera plus tard en mode bloquant.
Note: si on passe au WebSocket XUMM, la CSP doit autoriser les WebSocket (connect-src wss:/ws:).
Note: on prevoit de passer a WebSocket XUMM pour eviter le polling trop frequent sur /xumm/check.


### Parcours conversion (allocation RLUSD)
1) L utilisateur ouvre "Convert", choisit 2 devises et saisit un montant.
2) L app calcule le taux et les frais, puis affiche un resume.
3) L utilisateur signe une seule fois dans Xaman (paiement des frais en RLUSD).
4) Le backend applique la conversion interne: on retire sur la devise source, on ajoute sur la devise cible.
5) L ecran se rafraichit avec les nouveaux soldes.
Note: la conversion est interne; sur XRPL on ne voit que le paiement des frais, le memo sert de preuve.
Note: pour XRP/XCS <-> RLUSD, on passe par le DEX (`/dex/orders/preview` -> `/dex/orders` -> `/dex/orders/confirm`).
Note: pour les conversions entre actifs XRPL (XRP, RLUSD, XCS), des frais reseau XRPL peuvent s appliquer en plus.
Si un memo conversion est emis, amountRlusdGross et amountBase/fxRate peuvent etre omis; hors XRPL, au moins l un des deux est requis.
Exemple format memo XRPL (JSON avant encodage hex): { xcannes: "conversion", schema: "xcannes-convert-v1", v: 1, base: "EUR", quote: "USD", amountBase: 100, amountQuote: 110, amountRlusd: 108.9, amountRlusdGross: 110, fxRate: 1.1, fxSource: "PYTH", spreadRlusd: 1.1 }.

### Parcours deconnexion (simple)
1) L utilisateur clique sur "Deconnecter".
2) Le site appelle `disconnect()` (XummContext).
3) `disconnect()` envoie `POST /wallet/session/disconnect` avec l adresse + le token.
4) Le serveur ferme la session.
5) Le site efface le wallet et le token du navigateur.
Note: le cache localStorage des releves est conserve tant que l utilisateur ne le vide pas manuellement.
Note: un cache court terme est applique (TTL ~60s) pour eviter les chargements repetes.
Note: plus tard, on prevoit aussi une fermeture automatique cote UI quand la session backend expire.

## Moteur on-chain (replay)
### But
- Reconstituer l etat du wallet uniquement depuis XRPL (transactions + memos).
- Aucune table wallet interne pour l etat (label, lignes, allocations, releves).

### Explication simple (sans jargon)
Ce document explique comment XCANNES reconstruit l etat d un wallet a partir des transactions XRPL.
Chaque action (nom du wallet, activation de devise, conversion, paiement) laisse une petite trace
dans un memo. En relisant ces traces dans l ordre, on retrouve l etat actuel des lignes de compte.
Quand un paiement arrive pour une devise inactive, le montant reste en RLUSD (pool) et l app propose
d activer la ligne. Si l utilisateur depense du RLUSD hors XCANNES, l app detecte le decalage et
demande un ajustement simple pour remettre les lignes a jour. L objectif est que la blockchain
reste la seule source fiable pour l etat wallet, sans dependance a une base de donnees.

### Perimetre
- Concerne: wallet label, lignes de comptes (actives/inactives), allocations RLUSD, conversions, send, pay request.
- Hors perimetre: stockage server des soldes ou des historiques du wallet (pas de DB pour ca).

### Ce qui est on-chain vs DB (etat actuel)
- On-chain (source de verite):
  - `/wallet/label`, `/wallet/currency-lines`, `/wallet/convert`
  - `/wallet/statement` (releve global + par devise)
  - `/wallet/xrpl/payments` (ledger)
  - `totalConversionFeesRlusd` et invariants derives du replay + `account_lines`
- DB (hors etat wallet):
  - sessions + meta adresses (ex: `wallet_addresses` pour lastSeen/session)
  - autres features hors scope (ex: `wallet_dex_orders`, caches market data)

### Sources XRPL requises (scope: replay wallet XCANNES)
- Transactions du wallet avec historique complet (account_tx full history ou indexer).
- Compatibilite account_tx: parsing supporte `entry.tx` (rippled) et `entry.tx_json` (clio).
- account_lines pour le solde RLUSD on-chain (source de verite du pool RLUSD).
- Liste des wallets XCANNES (activation/frais de conversion) + issuers (RLUSD, XCS).

### Hors replay (etat natif XRPL)
- account_info (activation wallet + reserve XRP).
- account_lines (etat des trustlines RLUSD/XCS et autres actifs XRPL).

### Hors scope replay: donnees marche (charts/live/trades) qui restent sur le systeme actuel.

### Donnees internes reconstruites (etat)
- walletLabel: string
- lines: Map<currencyCode, { active, allocatedRlusd, lastLedgerIndex, lastTxHash }>
- totalConversionFeesRlusd: number
- seenTx: Set<txHash> (dedup)

### Format memo XRPL
- MemoType = "XCANNES" (hex)
- MemoFormat = "application/json" (hex)
- MemoData = JSON stringify encode en hex
- Source unique des schemas/versioning + validation: `utils/xcannesMemoSchemas.js`
  (front: builders dans `Xcannes-/src/utils/xrplMemo.js`).
- Note: memos sans MemoType/MemoFormat ou schema/v manquants peuvent etre toleres si le payload permet d identifier le type.
Exemple MemoData (JSON avant encodage hex):
{ xcannes: "conversion", schema: "xcannes-convert-v1", v: 1, base: "EUR", quote: "USD", amountBase: 100, amountQuote: 110, amountRlusd: 108.9, amountRlusdGross: 110, fxRate: 1.1, fxSource: "PYTH", spreadRlusd: 1.1 }

### Observabilite memo (encodage/decodage)
- Backend replay: logs agreges JSON avec compteurs (ex: hex invalide, JSON invalide, schema invalide, memo non standard accepte, parse OK).
- Frontend: logs agreges JSON sur erreurs d encodage/validation (schema invalide, JSON.stringify/hex encode).
- Activation/rythme:
  - `MEMO_METRICS_LOG_ENABLED` (backend, defaut true hors tests)
  - `MEMO_METRICS_LOG_INTERVAL_MS` (backend, defaut 60000)
  - `NEXT_PUBLIC_MEMO_METRICS_LOG_ENABLED` (frontend)
  - `NEXT_PUBLIC_MEMO_METRICS_LOG_INTERVAL_MS` (frontend)

### Types de memos (payload JSON)
1) wallet_label
   - schema: "xcannes-wallet-label-v1"
   - champs: { label }
2) currency_line
   - schema: "xcannes-currency-line-v1"
   - champs: { action: "activate" | "delete", currencyCode }
   - optionnel: `allocatedRlusdAfter` (solde RLUSD de la ligne apres action)
3) conversion
   - schema: "xcannes-convert-v1"
   - champs cles:
     base, quote, amountRlusd (net), amountRlusdGross (gross), amountBase, amountQuote, fxRate, fxSource, spreadRlusd (frais de conversion, libelle historique), spreadTier (optionnel, legacy)
   - optionnel: `lineStates` = [{ currencyCode, allocatedRlusdAfter }]
   - Note: si base/quote sont des actifs XRPL (XRP, RLUSD, XCS), des frais reseau XRPL peuvent s appliquer en plus.
     et le memo peut omettre amountRlusdGross et amountBase/fxRate; le debit utilise alors amountRlusd.
     Hors actifs XRPL, au moins amountRlusdGross OU (amountBase + fxRate) est requis.
4) payreq / manual / spread (spread = transaction de frais de conversion)
   - schema: "xcannes-payreq-v1"
   - champs cles:
     origin: "payreq" | "manual" | "spread" (spread = frais de conversion)
     targetCurrencyCode, displayAmount, displayCurrencyCode, amountRlusd, fxRate, fxSource
   - optionnel: `allocatedRlusdAfter` (solde RLUSD de la ligne cible apres tx)
   - Note: targetCurrencyCode = devise demandee/creditee (meme si le payeur choisit une devise alternative); la devise payeur reste off-chain.
5) allocation_adjust (reconciliation)
   - schema: "xcannes-allocation-v1"
   - champs cles:
     action: "allocate" | "deallocate"
     currencyCode, amountRlusd, reason (ex: "external_rlusd_spend" ou "ajustement rlusd pour operation exterieure a xcannes")
     optionnels: method, deficitBefore, feeRlusd, adjustments[]
     optionnel: `allocatedRlusdAfter` (ou par element de `adjustments[]`)

### Tableau explicatif des termes (memos)
| Champ | Explication simple | Exemple / notes |
| --- | --- | --- |
| label | Nom du wallet choisi par l utilisateur | "MON WALLET" |
| action | Type d action (activation, suppression, allocation) | "activate", "delete", "deallocate" |
| currencyCode | Devise cible de la ligne | "EUR", "MXN", "CNY" |
| base | Devise source d une conversion | "EUR" |
| quote | Devise destination d une conversion | "USD" |
| amountBase | Montant saisi dans la devise source | 100 (EUR) |
| amountQuote | Montant calcule dans la devise cible | 108.5 (USD) |
| amountRlusd | Montant RLUSD net (credit) | 108.5 |
| amountRlusdGross | Montant RLUSD brut (debit avant frais) | 110 (obligatoire hors actifs XRPL) |
| spreadRlusd | Frais de conversion en RLUSD (champ historique "spread") | 1.1 |
| spreadTier | Optionnel (legacy). Non utilise avec frais fixes 1 % | null |
| fxRate | Taux de change utilise | 1.085 |
| fxSource | Source du taux | "PYTH" |
| origin | Type de paiement RLUSD | "payreq", "manual", "spread" |
| targetCurrencyCode | Devise cible d un paiement RLUSD | "EUR" |
| displayAmount | Montant affiche a l utilisateur | 100 |
| displayCurrencyCode | Devise d affichage | "EUR" |
| allocatedRlusdAfter | Solde RLUSD de la ligne apres tx (ancrage) | 102.5 |
| reason | Raison d un ajustement | "external_rlusd_spend" / "ajustement rlusd pour operation exterieure a xcannes" |
| method | Methode de reconciliation | "auto", "manual", "prorata" |
| deficitBefore | Deficit avant ajustement | 10 |
| feeRlusd | Montant reserve au memo fee | 1 |
| adjustments | Liste des ajustements par ligne | [{ currencyCode, amountRlusd }] |

### MoonPay (achat/vente) - tracabilite on-chain sans stockage local
- Objectif: identifier les flux MoonPay uniquement via XRPL (pas de localstorage, pas de DB).
- BUY (fiat -> crypto):
  - L utilisateur choisit l actif (XRP ou RLUSD).
  - A la creation de l URL MoonPay, passer un DestinationTag numerique (walletAddressTag).
  - Tags fixes:
    - XRP: 589
    - RLUSD: 590
  - Detection ledger (onglet XRPL): tx.direction == "receive" + DestinationTag == tag correspondant.
  - Replay releve on-chain: utilise les paiements RLUSD avec tag 590 pour classer "MoonPay BUY".
  - Le tag est numerique (pas de memo libre), donc il sert seulement d identifiant de provenance.
- SELL (crypto -> fiat):
  - La transaction est signee par le wallet utilisateur vers un wallet MoonPay.
  - Ajouter un memo explicite dans la transaction sortante:
    { xcannes: "moonpay", schema: "xcannes-moonpay-v1", v: 1, side: "sell", provider: "moonpay",
      currencyCode, amount, amountRlusd }
  - Replay: tx.direction == "send" + memo moonpay -> classer "MoonPay SELL" (devise + montant).
  - Le memo sert a afficher le montant et la devise utilises pour la vente.
### Mini-exemple de replay (MoonPay)
- BUY:
  - tx receive RLUSD vers wallet user, DestinationTag = 590
  - classification: MoonPay BUY (credit RLUSD dans le pool ou ligne RLUSD)
- SELL:
  - tx send RLUSD depuis wallet user, memo moonpay (side="sell")
  - classification: MoonPay SELL (debit RLUSD + trace on-chain)

### Algorithme de replay (deterministe)
1) Charger toutes les transactions XRPL du wallet (send + receive).
2) Garder uniquement:
   - paiements RLUSD avec memo XCANNES
   - paiements RLUSD sans memo uniquement si tag MoonPay (buy)
3) Trier par ledgerIndex croissant (puis tx index si dispo), dedupliquer par txHash.
4) Rejouer chaque transaction pour mettre a jour l etat:
   - label
   - currencyLines { active, allocatedRlusd }
   - totalConversionFeesRlusd (optionnel)

### Regles d application (precises)
- wallet_label:
  - le dernier memo gagne (label = payload.label)
  - genere un mouvement RLUSD "WALLET_LABEL" (debit 1 RLUSD) visible dans le releve RLUSD

- lastLedgerIndex / lastTxHash (par ligne):
  - mis a jour uniquement quand la ligne change d etat:
    - currency_line activate/delete
    - allocation_adjust allocate/deallocate
    - conversion (base/quote touches)
    - payreq send/receive **uniquement si** allocation appliquee (ligne active)
  - **pas** de mise a jour lors d un payreq recu sur ligne inactive
    (pas d allocation, donc pas de changement d etat)

- currency_line activate/delete:
  - activate: line.active = true (ne change pas l allocation)
  - delete: line.active = false (allocation supposee a 0)

- conversion:
  - debit base: amountRlusdGross (ou amountBase * fxRate si gross absent)
  - exception XRPL (XRP/RLUSD/XCS): si gross et amountBase/fxRate absents, debit = amountRlusd (net)
  - hors XRPL: si gross ET amountBase/fxRate absents, la conversion est rejetee
  - credit quote: amountRlusd (net)
  - si base == RLUSD: diminuer pool RLUSD puis crediter la ligne quote
  - si quote == RLUSD: debiter la ligne base puis augmenter pool RLUSD
  - sinon: debiter base, crediter quote
  - totalConversionFeesRlusd += spreadRlusd (si present, frais de conversion)

- payreq / manual (paiement RLUSD avec memo):
  - si la transaction est receive:
    - si ligne active: crediter amountRlusd sur targetCurrencyCode
    - sinon: rester en RLUSD (pool), aucun mouvement "pending"
  - si la transaction est send:
    - debiter amountRlusd de la ligne targetCurrencyCode
    - si origin = "spread", considerer comme frais de conversion (pas de credit en face)

- paiement RLUSD sans memo:
  - n impacte pas les lignes internes, uniquement le pool RLUSD on-chain

### Calculs de sortie
- totalAllocatedRlusd = somme des allocations par ligne active/inactive
- poolRlusd = rlusdOnChain - totalAllocatedRlusd
- invariant: totalAllocatedRlusd <= rlusdOnChain (sinon etat invalide)
- enforcement: les actions sensibles sont bloquees si l invariant est casse (deficit on-chain).

### Reception sans ligne active (pas de trace pending)
- Si un paiement RLUSD avec memo XCANNES cible une devise dont la ligne n est pas active:
  - Le montant reste en RLUSD (pool), aucune allocation n est creee.
  - Aucun mouvement "pending" n est ajoute dans le releve.
  - Important: aucune re-allocation retroactive tant qu une allocation_adjust explicite n est pas rejouee.

### Reconciliation (depense RLUSD hors XCANNES / sans memo)
- Principe: un paiement RLUSD sans memo reduit seulement rlusdOnChain (pool), sans toucher aux lignes.
- Si poolRlusd >= 0: aucun souci, l etat reste valide.
- Si poolRlusd < 0: il faut desallouer des lignes pour retablir l invariant.
- deficit = totalAllocatedRlusd - rlusdOnChain (valeur > 0)
- objectif: couvrir le deficit et prevoir le "memo fee" si on envoie une mini-tx RLUSD.

### Modes de reconciliation (UX)
1) Automatique (recommande)
   - Methode "plus gros solde d abord" ou "pro-rata".
   - Objectif: reduire les lignes jusqu a couvrir le deficit.
   - Plus gros solde d abord (algorithme):
     1. Trier les lignes par allocatedRlusd desc.
     2. Pour chaque ligne: retirer min(allocatedRlusd, deficitRestant).
     3. Arreter quand deficitRestant == 0.
   - Pro-rata (algorithme):
     1. total = somme(allocatedRlusd des lignes eligibles).
     2. Pour chaque ligne: part = allocatedRlusd / total.
     3. debit_i = deficit * part, puis clamp a allocatedRlusd.
     4. Arrondir a la precision (ex: 0.000001). Redistribuer le reste
        (ordre par plus grande fraction) pour que la somme == deficit.
2) Manuel
   - L utilisateur choisit les montants a ajuster par ligne active (EUR, MXN, CNY, etc.).
   - UI: modale auto-ouverte quand un deficit est detecte, liste des lignes actives avec solde,
     champs d ajustement par devise (en units locales) + equivalence RLUSD.
   - "Montant total a ajuster" = deficit + fee memo (ex: 1 RLUSD).
   - "Restant a ajuster" = cible - sommeChoisie (doit etre ~= 0).
   - Le bouton "Valider l ajustement" se degrise uniquement quand restant ~ 0 (epsilon).
3) Annuler
   - Les actions sensibles (convert/send/ajout lignes) restent bloquees tant que le deficit n est pas resolu.

### Memo on-chain via mini-tx RLUSD (recommande)
- Idee: une micro transaction RLUSD vers le wallet XCANNES de l entreprise porte le memo.
- Avantage: trace on-chain + aucune ambiguité sur l origine (tx signee par le wallet).
- Pour eviter un nouveau deficit, on reserve le "memo fee" RLUSD.
  - F = feeRlusd (actuel: 1 RLUSD)
  - cible = deficit + F
  - On ajuste "cible" sur les lignes (allocate/deallocate selon signe).
  - poolRlusd devient = F, puis on paye F a XCANNES -> pool revient a 0.
- Condition: rlusdOnChain >= F (sinon fallback: marker XRP ou top-up RLUSD).

### Format memo (batch en 1 tx)
{
  "xcannes": "allocation_adjust",
  "schema": "xcannes-allocation-v1",
  "v": 1,
  "action": "deallocate",
  "method": "manual|auto|prorata",
  "reason": "ajustement rlusd pour operation exterieure a xcannes",
  "deficitBefore": 10,
  "feeRlusd": 1,
  "adjustments": [
    { "currencyCode": "EUR", "amountRlusd": 5, "allocatedRlusdAfter": 39.99 },
    { "currencyCode": "MXN", "amountRlusd": 3, "allocatedRlusdAfter": 27 },
    { "currencyCode": "CNY", "amountRlusd": 2.01, "allocatedRlusdAfter": 17.99 }
  ]
}

### Exemple chiffre (reconciliation)
- Lignes: EUR=50, MXN=30, CNY=20 (totalAllocated=100)
- RLUSD on-chain = 90 -> deficit = 10
- Fee memo RLUSD F = 1 -> cible = 11
- Plus gros d abord:
  - EUR -= 11 => EUR=39, MXN=30, CNY=20
  - poolRlusd = 1 -> paiement memo RLUSD F -> pool = 0
- Pro-rata:
  - parts: EUR 50%, MXN 30%, CNY 20%
  - EUR -= 5.5, MXN -= 3.3, CNY -= 2.2
  - resultat: EUR=44.5, MXN=26.7, CNY=17.8
  - poolRlusd = 1 -> paiement memo RLUSD F -> pool = 0

### Contraintes
- Necessite un noeud XRPL full-history ou un indexer.
- Sans cache, le replay complet est plus lent (a optimiser par snapshot local si besoin).
- Fenetre replay:
  - `/wallet/statement`: 13 derniers mois par defaut (pas de `since`/`until`), puis replay full si necessaire
    (replay partiel / anchors manquants / ligne demandee absente).
  - `/wallet/label`: 13 derniers mois, puis replay full si label introuvable.
  - `/wallet/xrpl/payments`: `since`/`days` supportes (pas de `until`).
  - `/wallet/currency-lines`: 13 derniers mois par defaut, puis replay full si necessaire
    (replay partiel / historique vide).
- Le replay full reste plafonne (`WALLET_REPLAY_FULL_MAX_LIMIT` / `WALLET_REPLAY_FULL_MAX_PAGES`).
- Si les ancrages `allocatedRlusdAfter` manquent dans la fenetre 13 mois, le backend force un replay full pour l etat.

### Replay meta (API `/wallet/statement`)
- `replayMeta.statePartial` + `partialReasons` pour signaler un replay incomplet
  (`missing_anchor`, `limit_reached`, `maxPages_reached`, `full_replay_skipped`)
- `pagesUsed`, `maxPages`, `limit`, `sinceUsed` pour diagnostiquer la fenetre rejouee
- `allowFullReplay=false` permet de desactiver le fallback full (utile si `maxPages` est bas)
- `fullReplayUsed=true` indique que le fallback full a ete declenche
- `forceFullReplay=true` force un replay complet (independant des conditions)
- `includeRaw=true` renvoie `rawTransactions` (tx XRPL + meta + memos) pour reconstruction locale

### Releve devise (mois)
- `statementMonths`: liste `YYYY-MM` de la fenetre (mois vides inclus).
- Fenetre fixe 13 mois par defaut; le groupement mensuel ne requiert pas `since`/`until`.
- UI: affiche le mois selectionne; "Archives" liste les mois plus anciens avec entetes.

### Cache + live
- Cache frontend persistant (localStorage) pour `/wallet/statement` et `/wallet/xrpl/payments`.
- Rebuild complet a la connexion (warm-up) via `forceFullReplay` + `includeRaw`.
- Mises a jour "live" du wallet via WebSocket `wallet:<address>` (refresh automatique).
- Pour le releve individuel XRPL (XRP/RLUSD/XCS), `forceFullReplay` / `includeRaw`
  elargissent la collecte des paiements sans memo (limites/pages plus hautes).

### Pseudo-code (replay)
```
state = initState()
txs = loadAccountTxFullHistory(address)
txs = filterRlusdPayments(txs)
txs = sortByLedgerIndex(txs)

for tx in txs:
  if tx.hash in state.seenTx: continue
  state.seenTx.add(tx.hash)

  memo = parseXcannesMemo(tx.memos)
  if memo is null:
    continue  // RLUSD sans memo = pool only (on-chain)

  switch memo.type:
    case "wallet_label":
      state.walletLabel = memo.label

    case "currency_line":
      line = getLine(state, memo.currencyCode)
      if memo.action == "activate":
        line.active = true
      if memo.action == "delete":
        line.active = false

    case "conversion":
      base = memo.base
      quote = memo.quote
      gross = memo.amountRlusdGross or (memo.amountBase * memo.fxRate)
      net = memo.amountRlusd

      if base == "RLUSD":
        // allocation depuis pool vers quote
        lineQuote = getLine(state, quote)
        lineQuote.allocatedRlusd += net
      else if quote == "RLUSD":
        // desallocation vers pool
        lineBase = getLine(state, base)
        lineBase.allocatedRlusd -= gross
      else:
        lineBase = getLine(state, base)
        lineQuote = getLine(state, quote)
        lineBase.allocatedRlusd -= gross
        lineQuote.allocatedRlusd += net

      state.totalConversionFeesRlusd += (memo.spreadRlusd or 0)

    case "payreq":
      target = memo.targetCurrencyCode
      amount = memo.amountRlusd
      line = getLine(state, target)
      if tx.direction == "receive":
        if line.active:
          line.allocatedRlusd += amount
        else:
          // ligne inactive -> laisser en RLUSD (pool)
      else if tx.direction == "send":
        line.allocatedRlusd -= amount

    case "allocation_adjust":
      line = getLine(state, memo.currencyCode)
      if memo.action == "allocate":
        line.allocatedRlusd += memo.amountRlusd
      if memo.action == "deallocate":
        line.allocatedRlusd -= memo.amountRlusd
```

### Exemple de replay (EUR -> USD puis USD -> MXN)
1) Conversion 100 EUR -> 108.5 USD (gross 110 RLUSD, net 108.5 RLUSD)
   - EUR -= 110 RLUSD (allocation EUR)
   - USD += 108.5 RLUSD
2) Conversion 40 USD -> MXN (gross X RLUSD, net Y RLUSD)
   - USD -= X RLUSD
   - MXN += Y RLUSD
Chaque conversion a son memo et son tx RLUSD (frais). Le replay applique chaque memo dans l ordre des ledgers.

### Mini schema replay
XRPL tx/memos
  -> filtrer (memos XCANNES)
  -> trier (ledgerIndex)
  -> dedupliquer (txHash)
  -> rejouer (apply rules)
  -> etat lignes + label

## Logique des releves
### Perimetre
Ce document decrit la logique des releves du wallet XCANNES :
- releve global (toutes devises consolidees)
- releve par ligne de compte (par devise)
- relation avec les mouvements internes et les paiements XRPL

### Description simple (sans jargon)
- Le relevé global donne la vue d ensemble des **soldes**: balance totale + toutes les devises affichées.
- Le relevé par devise sert à suivre les **opérations** d une devise (débits, crédits, conversions), avec le solde qui évolue.
- Chaque action (payer, recevoir, convertir, activer une ligne) crée une "ligne" dans l historique.
- Le système garde un journal interne et, quand c est possible, l associe aux transactions XRPL.
- Les exports (PDF/CSV) et le hash résument la version affichée au moment où l utilisateur exporte.

### Vision on-chain (memos)
- Source de verite: XRPL (transactions + memos), sans dependance a une base locale pour l etat du wallet.
- Le releve est reconstruit en rejouant l historique XRPL (tri par ledgerIndex), en appliquant les regles memo.
- Les soldes et lignes de compte sont derives du replay.

#### Schema de replay (memos)
```
XRPL (account_tx full history)
  -> filtrer paiements RLUSD (memos XCANNES + MoonPay buy par tag)
  -> extraire memos XCANNES
  -> trier par ledgerIndex (+ tx index)
  -> dedupliquer par txHash
  -> appliquer regles memo
       - wallet_label
       - currency_line activate/delete
       - conversion (gross/net)
       - payreq/manual/spread (spread = frais de conversion)
       - allocation_adjust
       - moonpay (buy/sell)
  -> etat reconstruit
       - walletLabel
       - lignes (active, allocatedRlusd)
       - totalConversionFeesRlusd
  -> relevé (global + par devise)
```

#### Impacts sur API / UI (vision memos)
##### API
- Source `/wallet/statement`: replay XRPL (ou service interne).
- Pagination basee sur `ledgerIndex`/`txHash` (marker XRPL).
- Periode du replay:
  - `/wallet/statement`: 13 derniers mois par defaut (pas de `since`/`until`), puis replay full si necessaire
    (replay partiel / anchors manquants / ligne demandee absente).
  - `/wallet/label`: 13 derniers mois, puis replay full si aucun memo `wallet_label`.
  - `/wallet/xrpl/payments`: `since`/`days` supportes (pas de `until`).
  - `/wallet/currency-lines`: 13 derniers mois par defaut, puis replay full si necessaire
    (replay partiel / historique vide).
  - Le fallback full peut etre desactive via `allowFullReplay=false` (statement/currency-lines/label).
- Les memos peuvent embarquer `allocatedRlusdAfter` (ancrage par ligne); si l ancrage manque dans la fenetre, l etat force un replay full.
- Clarifier les champs renvoyes: `amountRlusd` vs `displayAmount` (memo).

##### UI
- Relevé global: afficher le statut "on-chain replay" + date du dernier ledger rejoue.
- Relevé devise: distinguer montants RLUSD vs montants devise (si memo fournit `displayAmount`).
- Onglet XRPL: pourrait devenir la source principale (plus besoin de double affichage).
- Exports/hash: baser sur le replay complet ou indiquer "relevé partiel" si periode limitee.
- MoonPay: afficher "MoonPay buy/sell" dans l onglet XRPL, avec le montant signe.

### Sources code (audit)
- `services/apiServer.js` (endpoints `/wallet/statement`, `/wallet/xrpl/payments`, allocations, conversions)
- `services/walletStatement.js` (calculs de delta et running balance)
- `utils/xcannesMemoSchemas.js` (schemas memos + validation)
- `Xcannes-/src/utils/xrplMemo.js` (builders memo cote front)
- `Xcannes-/src/components/wallet/modals/WalletDashboardStatementModals.jsx` (chargement UI)
- `Xcannes-/src/components/wallet/statements/GlobalStatement.jsx`
- `Xcannes-/src/components/wallet/statements/CurrencyStatement.jsx`
- `Xcannes-/src/utils/statementExport.js`

### Generation des mouvements (resume)
1. **Replay memos currency_line / allocation_adjust**
   - `ALLOCATE_SET` / `DEALLOCATE_SET` derives du replay (pas de DB).
   - Si le memo est un `allocation_adjust`, le mouvement est marque `adjustment`
     et apparait dans les transactions du releve avec un libelle explicite.
2. **Replay memos conversion**
   - `CONVERT` quand un memo XRPL indique une conversion on-chain.
3. **Replay paiements RLUSD**
   - `PAYMENT_IN` pour paiement entrant attribue a une ligne active.
   - `PAYMENT_OUT` pour paiement sortant debite sur une ligne.
   - si la ligne cible est inactive: pas de mouvement, le montant reste en RLUSD (pool).
4. **Replay MoonPay**
   - `MOONPAY_BUY`: paiement RLUSD entrant avec DestinationTag MoonPay (589 pour XRP, 590 pour RLUSD).
   - `MOONPAY_SELL`: paiement sortant avec memo moonpay (side="sell", currencyCode, amount, amountRlusd).

### Releve global
#### API
`GET /wallet/statement` sans `currencyCode`
- params: `address` (requis), `limit` (defaut 100), `cursor`/`marker` (XRPL marker), `maxPages` (optionnel),
  `allowFullReplay` (optionnel, defaut true), `forceFullReplay` (optionnel, defaut false),
  `includeRaw` (optionnel, defaut false)
- source: replay on-chain (`account_tx` + memos)
- tri: `ledgerIndex` desc (plus recent -> plus ancien)
- response: `{ source: "onchain", movements, hasMore, cursorNext, replayMeta }`
- si `includeRaw=true`: `rawTransactions` (tx XRPL + meta + memos pour reconstruction)
- `replayMeta`:
  - `statePartial` + `partialReasons` (`missing_anchor`, `limit_reached`, `maxPages_reached`, `full_replay_skipped`)
  - `fullReplayUsed` (true si fallback full active)
  - `pagesUsed`, `maxPages`, `limit`, `sinceUsed`
- fenetre par defaut: 13 derniers mois (pas de `since`/`until`) + fallback full si replay partiel

#### UI
- charge via `WalletDashboardStatementModals` (100 items/page)
- `GlobalStatement` affiche:
  - soldes (tokens)
  - activite recente (mouvements)
  - statut ledger (presence de `txHash` dans les mouvements)
  - hash document + export CSV/PDF

### Releve par ligne de compte (devise)
#### API
`GET /wallet/statement?currencyCode=XXX`
- params: `address`, `currencyCode`, `limit`, `cursor`/`marker`, `maxPages`,
  `allowFullReplay` (optionnel), `forceFullReplay` (optionnel), `includeRaw` (optionnel)
- source: replay on-chain (`account_tx` + memos)
- tri: `ledgerIndex` desc
- `currentAllocatedRlusd` derive du replay (etat courant de la ligne)
- **XRPL externe**:
  - `XRP`/`XCS`: inclusion des paiements avec ou sans memo XCANNES + TrustSet (activation/suppression trustline).
  - `RLUSD`: inclusion des paiements sans memo XCANNES (les memos XCANNES passent par le replay).
- **XRPL externe (complet)**: si `forceFullReplay=true` ou `includeRaw=true`, la collecte XRPL externe est elargie
  (plus de pages/limites) pour ne pas tronquer les paiements sans memo dans la fenetre.
- **RLUSD**: les paiements externes affichent un flag `adjustmentRequired` si `excessAllocatedRlusd > 0`.
- **XRP/XCS**: le running balance utilise le solde on-chain (`account_info` / `account_lines`) si disponible.
- response:
  - `currentAllocatedRlusd`, `hasCurrencyLine`
  - `movements` enrichis
  - `transactions` derives
  - `statementMonths`: liste des mois (format `YYYY-MM`) couvrant la fenetre du relevé, y compris mois vides
    (fenetre fixe 13 mois par defaut; pas besoin de `since`/`until` pour le groupement mensuel)
  - `rawTransactions` si `includeRaw=true`
  - `hasMore`, `cursorNext`, `balanceAfterRlusdNext`
  - `replayMeta` (meme structure que ci-dessus)
- fenetre par defaut: 13 derniers mois (pas de `since`/`until`) + fallback full si replay partiel ou ligne absente

#### Calculs (`buildCurrencyStatement`)
- `deltaRlusd` pour une devise:
  - `+amountRlusd` si `toCurrencyCode == currency`
  - `-amountRlusd` si `fromCurrencyCode == currency`
  - `0` sinon
- running balance calcule en ordre **descendant** (dernier mouvement -> plus ancien)
  - `balanceAfterRlusd` (etat courant)
  - `balanceBeforeRlusd = balanceAfterRlusd - delta`
- `transactions` = mouvements avec `delta != 0` **hors** kinds `ALLOCATE*` / `DEALLOCATE*`
  - exception: les mouvements issus de `allocation_adjust` sont **inclus**
    (flag `adjustment`/`includeInTransactions`).
  - `category`: receive / send / exchange
  - `type`: credit / debit
  - `amount`: `abs(displayAmount)` si present, sinon `abs(deltaRlusd)`
  - `description`: pour les ajustements, reprend le `reason` du memo (sinon fallback "RLUSD adjustment")
  - `runningBalance`: `balanceAfterRlusd`
  - `counterparty`: toujours `XCANNES`

#### UI
- `CurrencyStatement` affiche les `transactions` (onglet statement)
- filtrage local (all/credit/debit/conversion)
- export CSV/PDF base sur le **filtre actif**
- hash document base sur le **filtre actif**
- MoonPay: dans le releve devise, le solde affiche se met a jour sur les buys uniquement et s arrete au moment du sell.
- Transactions regroupees par mois:
  - vue "mois courant": affiche uniquement le mois selectionne (mois vide autorise).
  - vue "Archives": liste des mois plus anciens avec entetes.
- onglet XRPL (ledger) utilise `/wallet/xrpl/payments` pour `XRP|RLUSD|XCS`
- onglet XRPL "live": mise a jour via WebSocket wallet (refresh automatique)
- RLUSD: banniere "ajustement requis" + bouton "Ajuster maintenant", et
  ouverture auto de la modale d ajustement si `excessAllocatedRlusd > 0`.

### Releve XRPL (onglet ledger)
`GET /wallet/xrpl/payments`
- params: `address`, `currencyCode`, `direction` (send|receive), `limit`, `cursor`/`marker`, `since` (ISO) ou `days` (optionnel), `maxPages`
- `cursor` est un alias de `marker`
- source: `account_tx` (XRPL on-chain)
- tri: `ledgerIndex` desc, pagination via marker XRPL
- par defaut: since = 13 derniers mois si aucun `since`/`days`
- response: `{ payments, hasMore, cursorNext, markerNext }`
- UI ledger: "MoonPay buy" si DestinationTag correspond (589 XRP, 590 RLUSD), "MoonPay sell" si memo moonpay side="sell" (montant affiche si present).

### Exports et hash
- `sha256Hex` via `window.crypto.subtle` (fallback FNV)
- **Global statement hash**: wallet + periode + total + tokens + mouvements
- **Currency statement hash**: wallet + devise + periode + balance + **transactions filtrees**
- CSV global: champs `created_at`, `kind`, `from_currency`, `to_currency`, `amount_rlusd`, `fx_rate`, `fx_source`, `tx_hash`, `total_balance_usd`, `ledger_status`, `doc_hash`
- CSV devise: champs `date`, `type`, `category`, `description`, `amount`, `running_balance`, `statement_balance`, `counterparty`, `currency`, `ledger_status`, `ledger_index`, `doc_hash`

### Points d audit (ecarts / risques)
- **Ordre chronologique**: tri par `ledgerIndex` puis `txHash`; un replay limite aux pages chargees peut rester partiel.
- **Conversions filtrees**: `ALLOCATE_CONVERT` / `DEALLOCATE_CONVERT` sont exclus des transactions (filtre `ALLOCATE*`). Ces conversions ne s affichent pas dans le releve devise.
- **Unites affichees**: `displayAmount` est prioritaire quand present (payreq/moonpay), sinon l UI affiche `amountRlusd` dans la devise courante (risque de confusion si la ligne est denominee en units locales).
- **Balance UI**: `balance` provient de `selectedStatementToken.value` (units locales pour les lignes off-chain). Les stats (opening/net) peuvent diverger des allocations RLUSD.
- **Pagination et running balance**: la coherence depend de `balanceAfterRlusdNext` entre pages. Si l etat on-chain change entre deux replays, les running balances peuvent deriver.
- **Releve partiel**: export/hash ne couvrent que les pages chargees et le filtre courant. Un releve peut etre incomplet si l utilisateur ne charge pas toute l histoire.
