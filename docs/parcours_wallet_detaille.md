1.Connexion au wallet Xcannes

Depuis xcannes.com, l’utilisateur peut connecter son wallet via la page Wallet ou la page dex en cliquant sur « Connect wallet ». 
Depuis l'application (prochainement), en cliquant sur l'icone de bureau pour ouvrir le wallet xcannes.

Sur desktop, l’utilisateur accède à la fenêtre de connexion « Connect Wallet », où il peut scanner un QR code ou via le bouton de connection pour ouvrir l’application XUMM (xaman). Après validation dans l’application XUMM (xaman) (authentification et acceptation), le wallet se connecte automatiquement et les informations s’affichent dans les wallets du site.
En arriere-plan, le releve est reconstruit (full replay) et mis en cache dans le navigateur pour accelerer l affichage.

Sur smartphone, un pop-up natif iphone propose d’abord de se connecter à XUMM (xaman).
En acceptant, l’application XUMM (xaman) s’ouvre directement, l’utilisateur valide la connexion, et le wallet s’affiche sur Xcannes.
Le cache local du releve est conserve tant que l utilisateur ne le vide pas manuellement.
En cas de refus ou passer le delais de 3 secondes , l’utilisateur accède à la fenêtre de connexion « Connect Wallet » avec les mêmes options de connexion.

2.Première utilisation du wallet sur Xcannes

Une fois le wallet connecté à Xcannes, une étape est nécessaire lors de la première connexion pour pouvoir l’utiliser.

lors de la premiére connexion au wallet xcannes, l'utilisateur doit activer son wallet avec la reserve obligatoire en xrp.

lors de la premiére connexion au wallet xcannes, l'utilisateur doit s'assurer d'avoir le rlusd necessaire pour obligatoirement choisir un nom pour son wallet afin de pouvoir l’utiliser.

Cette étape n’apparaît qu’une seule fois, lors de la première connexion.

Si un nom a déjà été choisi auparavant, aucune action n’est demandée lors des connexions suivantes.

En haut de l’interface du wallet, une section affiche l’identifiant du wallet, avec une option « Renommer ».

L’utilisateur clique sur « Renommer ».

Il saisit un nom pour son wallet, composé d’un ou deux mots maximum, 6 lettres max par mot, lettres uniquement (pas de chiffres ni de caractères spéciaux).

Il valide le nom choisi.

Après validation, Xcannes génère automatiquement une transaction préremplie, d’un montant de 1 RLUSD (équivalent à 1 dollar).
L’utilisateur valide cette transaction.

Cette transaction est enregistrée sur la blockchain et contient, dans son mémo, le nom du wallet choisi.cette transaction est envoyé sur le wallet de gestions de xcannes
Cela permet d’avoir une preuve on-chain du nom attribué au wallet et de la validation associée.
Note: les schemas/version des memos XRPL sont centralises dans `utils/xcannesMemoSchemas.js`
(builders front dans `Xcannes-/src/utils/xrplMemo.js`) pour eviter les hardcodes.

Modification du nom du wallet

Le nom du wallet enregistré sur la blockchain peut être modifié à tout moment par l’utilisateur.

Depuis l’interface du wallet, l’utilisateur clique sur « Renommer » (ou « Modifier le nom du wallet »).

Il saisit un nouveau nom, composé d’un ou deux mots maximum, 6 lettres max par mot, lettres uniquement (pas de chiffres ni de caractères spéciaux).

Il valide le changement.

Comme lors de la première attribution, Xcannes génère une transaction préremplie de 1 RLUSD.
Une fois la transaction validée, le nouveau nom est inscrit dans le mémo de la transaction sur la blockchain.

En cas de renommages multiples, le dernier renommage validé fait foi :
le nom le plus récent, selon la date de la transaction, est celui considéré comme actif pour le wallet.

Le nom du wallet peut être modifié à tout moment, à condition que l’utilisateur dispose de suffisamment de RLUSD.

3.Affichage des lignes de comptes

Lors de la connexion du wallet à Xcannes — que ce soit lors de la première connexion ou des connexions suivantes — certaines lignes de comptes doivent s’afficher automatiquement, même si elles sont vides.

L’ordre d’affichage est le suivant :

XRP

RLUSD

XCS

Ces trois lignes de comptes sont visibles par défaut dans le wallet, indépendamment du solde disponible.

Messages associés aux lignes de comptes

Pour les trois lignes de comptes XRP, RLUSD et XCS, des messages spécifiques peuvent s’afficher selon l’état du wallet.

XRP

Si le wallet n’est pas encore activé (solde XRP à zéro), la ligne affiche le message :
« Pour activer votre wallet sur le réseau XRPL, une réserve minimale de 1 XRP est requise » + bouton « Activer le wallet » (message affiché dans la ligne XRP).

Si le wallet est déjà activé, aucun message n’est affiché.

Note UX (activation) :
- Le bouton « Activer le wallet » ouvre la modale « Obtenir XRP » (3 choix).
- « Demander a un tiers » genere un QR XUMM + un code de transaction (lien XUMM) + bouton Partager.
- Option « 1.40 XRP » possible pour couvrir activation + activation RLUSD/XCS.

RLUSD

Si la trustline RLUSD n’est pas activée, la ligne affiche :
« Devise non activée. Autoriser RLUSD sur votre wallet. » + bouton « Activer » (message affiché dans la ligne RLUSD).
Sur mobile, le message est plus court : « Autoriser RLUSD sur votre wallet. »

XCS

Si la trustline XCS n’est pas activée, la ligne affiche :
« Devise non activée. Elle permet de détenir du XCS et de profiter d’avantages. » + bouton « Activer » (message affiché dans la ligne XCS).
Sur mobile, le message est plus court : « Profiter d’avantages. »

Ces messages guident l’utilisateur pour activer les éléments nécessaires à l’utilisation complète de son wallet.

4.Activation et suppression des lignes de comptes

Depuis le wallet Xcannes, l’utilisateur peut activer ou supprimer des lignes de comptes (devises).

Activation d’une ligne de compte

L’utilisateur ouvre le modal de gestion des lignes de comptes.

Il sélectionne la devise souhaitée dans un menu déroulant.

Il clique sur « Activer la ligne de compte ».

Xcannes génère alors une transaction préremplie de 1 RLUSD.
Dans le mémo de la transaction, est indiqué le nom de la devise que l’utilisateur souhaite activer (par exemple EUR).

Après validation dans l’application XUMM :

La transaction est envoyée au wallet de gestion Xcannes.

La ligne de compte est considérée comme activée.

Elle apparaît automatiquement dans les lignes de comptes du wallet.

Suppression d’une ligne de compte

L’utilisateur peut supprimer une ligne de compte depuis l’option « Supprimer la ligne de compte ».

La suppression est possible uniquement si le solde de la ligne est à zéro (aucun montant détenu sur cette devise).

L’utilisateur confirme la suppression.

Xcannes génère alors une transaction préremplie de 1 RLUSD, dont le mémo indique la ligne de compte supprimée.
Après validation, la ligne de compte est retirée du wallet.

Règle de validité

Comme pour le nom du wallet, la dernière transaction validée fait foi.
En cas d’activations et de suppressions successives, l’état final de la ligne de compte dépend de la transaction la plus récente, selon la date enregistrée sur la blockchain.

5.Conversion entre lignes de comptes

Une fois les lignes de comptes activées, l’utilisateur peut convertir des montants entre ses différentes devises.

L’utilisateur sélectionne une devise de base (par exemple AUD) et une devise de cotation (par exemple EUR).

Il saisit le montant à convertir dans la devise de base.

Le montant correspondant dans la devise de cotation s’affiche automatiquement, selon les taux prédéfinis par Xcannes via les données pyth, fawaz ou xrpl.

Validation de la conversion

Pour valider la conversion, Xcannes génère une transaction en RLUSD pour régler les frais de conversion uniquement.
La conversion elle-même est faite en interne : on débite la ligne de base en RLUSD brut et on crédite la ligne cible en RLUSD net (après frais). Le RLUSD de la conversion ne quitte pas le wallet.
Le taux de frais dépend de la catégorie de la devise de destination.
Exception XRPL: pour les conversions entre actifs XRPL (XRP, RLUSD, XCS), il n y a pas de spread (hors frais XRPL).
Si un memo conversion est emis, amountRlusdGross et amountBase/fxRate peuvent etre omis; hors XRPL, au moins l un des deux est requis.

Le mémo de la transaction contient :

la devise de base,

la devise de cotation (destination),

le montant RLUSD brut,

le montant RLUSD net,

le montant des frais,

le taux appliqué,

et l’indication de l’échange effectué.

L’utilisateur valide la transaction via l’application XUMM.

Une fois validée :

La transaction est envoyée vers le wallet de gestion Xcannes.

La conversion est prise en compte.

La transaction sert de preuve on-chain des frais et de la conversion.

6.Envoi manuel de fonds – Desktop

Depuis le wallet Xcannes sur desktop, l’utilisateur peut envoyer des fonds manuellement vers un autre wallet.

Il sélectionne d’abord la ligne de compte (devise) depuis laquelle il souhaite envoyer des fonds.

Il saisit le montant à envoyer.

Pour la destination, l’utilisateur renseigne uniquement une adresse XRP (format r...) :

par copier-coller de l’adresse du destinataire , en collant le code ou le qrcode de l'adresse du wallet ,

Validation de l’envoi

Xcannes génère ensuite une transaction préremplie contenant :

- **Cas ligne de compte locale (devises XCANNES)** : paiement RLUSD on-chain vers l’adresse XRPL du destinataire, avec un mémo `payreq` (origin=manual) qui indique la devise cible, le montant affiché, le montant RLUSD, le taux, etc.  
- **Cas actif XRPL natif (XRP/XCS/actif trustline)** : transaction XRPL classique dans la devise sélectionnée.

Le mémo de la transaction (cas ligne locale) précise la devise cible pour l’envoi. Si le destinataire dispose de cette ligne de compte active, les fonds reçus sont automatiquement crédités sur celle-ci.  
Si un spread s’applique, une transaction de frais RLUSD précède le paiement principal.

Après validation via l’application XUMM :

la transaction est exécutée,

et sert de preuve on-chain de l’envoi effectué.

Envoi de fonds – Smartphone

Sur smartphone, l’envoi de fonds reprend les mêmes principes que sur desktop :
- **Cas ligne de compte locale (devises XCANNES)** : paiement RLUSD on-chain + mémo `payreq` (origin=manual), avec éventuelle transaction de frais si spread.
- **Cas actif XRPL natif (XRP/XCS/actif trustline)** : transaction XRPL classique dans la devise sélectionnée.

Avec une option supplémentaire :

Pour la destination, deux possibilités sont proposées :

Saisie manuelle de l’adresse XRP (copier-coller), comme sur desktop.

Scan de QR code via le bouton « Scan code », permettant d’envoyer des fonds directement à une personne à proximité.


7.Paiement d’une demande de paiement

La fonction « Payer une demande » permet à un utilisateur de régler une demande de paiement créée par un autre wallet.

Une demande de paiement contient :

le montant à payer,

la devise (ligne de compte) dans laquelle le paiement est attendu,

un libellé/nom du bénéficiaire (off‑chain, pour l’UX).

Note: le libellé/nom est porté par la demande (QR/code) et n’est pas envoyé on‑chain.

Ces informations sont intégrées dans un QR code ou un code de demande de paiement.

Sur desktop

Sur desktop, l’utilisateur ne scanne pas directement de QR code avec la caméra.

Deux options sont proposées :

Saisir le code de demande de paiement,

Importer une image de QR code.

Une fois le code ou l’image chargée :

les informations de la demande s’affichent (montant, devise, libellé du bénéficiaire si fourni),

l’utilisateur peut vérifier les détails,

puis valider le paiement.

Validation du paiement

Le paiement on-chain est un paiement RLUSD; le mémo indique la devise demandée et les paramètres techniques.

La transaction RLUSD générée par Xcannes inclut les informations techniques de la demande dans le mémo (montant RLUSD, devise cible, taux, source, note, etc.), **sans** le nom du bénéficiaire.

Cas où la ligne de compte demandée n’est pas disponible

Si l’utilisateur ne possède pas la ligne de compte demandée :

un message l’informe qu’il ne dispose pas de la devise requise,

Xcannes peut proposer des options alternatives de paiement, par exemple :

payer dans une autre devise disponible (comme EUR ou USD),

payer via le pool RLUSD,

selon les règles de conversion définies par la plateforme.

L’utilisateur choisit alors s’il souhaite procéder au paiement avec une devise alternative ou non.
L’UI affiche automatiquement un **montant calculé** dans la devise payeur.

Si le paiement est effectué dans une devise différente de celle demandée, une conversion interne est appliquée et des frais de conversion peuvent s’appliquer (selon la catégorie de la devise de destination).
Quelle que soit la devise utilisée par le payeur, le bénéficiaire reçoit toujours le montant net dans la devise qu’il a demandée.
Dans ce cas, il peut y avoir **2 transactions RLUSD** : une première pour régler les frais de conversion (si un spread s’applique), puis une seconde pour l’envoi de valeur au bénéficiaire. Si aucun spread ne s’applique, une seule transaction suffit.  
Le mémo de la transaction principale contient les informations de la demande (origin=payreq, devise cible, montant affiché, montant RLUSD, taux, source, etc.) pour garantir la traçabilité.

Paiement d’une demande de paiement – Smartphone

Sur smartphone, le fonctionnement du paiement d’une demande est identique à celui sur desktop, avec une option supplémentaire.

L’utilisateur peut scanner directement le QR code de la demande de paiement à l’aide de l’appareil photo.

Il dispose également d’un champ lui permettant de saisir manuellement le code de demande de paiement, en alternative.

Une fois le QR code scanné ou le code saisi :

les informations de la demande s’affichent (montant, devise demandée, libellé du bénéficiaire si fourni),

l’utilisateur peut vérifier les détails,

puis valider le paiement.

Les règles de conversion, de frais éventuels, de **montant calculé** et de réception dans la devise demandée restent identiques à celles du parcours desktop.

8.Recevoir des fonds

La fonctionnalité « Recevoir » est identique sur desktop et smartphone.

Un QR code est affiché, contenant l’adresse du wallet.

En dessous, l’adresse du wallet est également affichée en clair.

L’utilisateur peut copier l’adresse pour la transmettre manuellement.

Le QR code peut être présenté à une autre personne afin qu’elle le scanne et envoie des fonds directement.

Partage de l’adresse

En complément, l’utilisateur peut partager son adresse de wallet :

via email, SMS ou messagerie,

sous la forme d’une page de présentation claire et lisible (carte de partage),

indiquant simplement qu’il s’agit de son adresse de wallet pour recevoir des fonds.

Cette option facilite la transmission de l’adresse à distance, sans avoir besoin de scanner un QR code en face à face.

9.Création d’une demande de paiement

La fonctionnalité « Créer une demande de paiement » permet à un utilisateur de demander un paiement à un tiers.

Dans le modal de création :

Le demandeur sélectionne la ligne de compte (devise) souhaitée parmi celles disponibles dans son wallet.

Il saisit le montant demandé.

Il peut ajouter un mémo optionnel, destiné au payeur (message, précision, contexte, etc.).

Génération de la demande

Une fois les informations renseignées, l’utilisateur génère la demande de paiement.

La demande comprend automatiquement :

le montant,

la devise demandée (ligne de compte),

l’adresse du wallet demandeur.

la date de création.

Ces informations sont intégrées dans :

un QR code,

et un code de demande de paiement.

Les deux sont générés simultanément et peuvent être utilisés indifféremment par le payeur.

Partage de la demande

La demande de paiement peut être partagée facilement :

via SMS, email ou messagerie,

en transmettant le QR code, le code de demande, ou une présentation claire de la demande.

Lors du paiement, le payeur retrouve automatiquement toutes les informations nécessaires (montant, devise, libellé du bénéficiaire), sans avoir à les saisir manuellement.
Note: ce libellé reste off‑chain et n’est pas écrit dans le mémo XRPL.

10.Utilisation des mémos pour les relevés de comptes

Les mémos associés à chaque transaction (envoi, réception, conversion, activation de ligne de compte, renommage, paiement de demande, etc.) servent de base pour générer les relevés de chaque ligne de compte.

Pour chaque ligne de compte :

toutes les transactions liées sont listées,

les informations du mémo sont automatiquement reprises dans le relevé,

ce qui permet d’identifier clairement la nature de chaque opération (envoi, réception, conversion, frais, activation, suppression, etc.).

Les relevés offrent ainsi une lecture claire et structurée de l’historique du wallet, ligne de compte par ligne de compte, avec une traçabilité complète basée sur la blockchain.

Cas MoonPay (achat/vente)
- Buy: identification par DestinationTag (XRP=589, RLUSD=590), affiche "MoonPay buy" dans l onglet XRPL.
- Sell: identification par memo moonpay (side="sell" + devise/montant), affiche "MoonPay sell" dans l onglet XRPL.
- Releve individuel: les colonnes Montant/Solde reprennent le montant; le solde affiche se met a jour sur les buys uniquement et s arrete au moment du sell.
