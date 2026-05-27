# Glossaire du Wallet Xcannes

> Tous les mots compliqués du projet, expliqués comme si tu les découvrais pour la première fois.
> Classés par thème. Ctrl+F pour chercher un mot.

---

## 💰 La blockchain et les cryptos

| Mot | C'est quoi ? | Analogie |
|-----|-------------|----------|
| **XRPL** | Le réseau blockchain utilisé par Xcannes (XRP Ledger). C'est le « terrain de jeu » où toutes les transactions sont enregistrées. | Comme le réseau SWIFT bancaire, mais public et sans intermédiaire. |
| **XRP** | La monnaie de base du réseau XRPL. Sert à payer les frais de chaque transaction. | Comme les timbres pour envoyer une lettre — il en faut un peu à chaque envoi. |
| **RLUSD** | Un « stablecoin » (crypto dont la valeur = 1 dollar US). C'est la devise pivot du wallet Xcannes : toutes les devises (EUR, USD…) sont en fait des montants de RLUSD étiquetés différemment. | Comme avoir des jetons de casino qui valent toujours 1 $, sur lesquels on colle des étiquettes EUR, GBP, etc. |
| **Seed / Mnemonic** | Le secret qui contrôle ton wallet. Selon le format, ça peut être une seed XRPL (`sXXX...`) ou une phrase de récupération (mnemonic). Si quelqu'un l'obtient → il contrôle tes fonds. | Comme le code d'un coffre-fort : à garder hors ligne et à ne jamais partager. |
| **Trustline** | Une autorisation que tu donnes sur la blockchain pour pouvoir détenir une devise autre que XRP (ex: RLUSD). Sans trustline pour RLUSD → impossible de recevoir du RLUSD. | Comme ouvrir un sous-compte dans une devise étrangère à ta banque. |
| **Ledger** | Un « bloc » validé sur la blockchain. Chaque ledger a un numéro (ledger index) et contient des transactions. | Comme une page numérotée d'un grand livre de comptes. |
| **Ledger Index** | Le numéro de page du ledger. Sert à ranger les transactions dans l'ordre chronologique. | — |
| **Transaction** | Une opération enregistrée sur la blockchain : envoi d'argent, création de trustline, changement de paramètre… | Un virement bancaire inscrit définitivement dans le registre. |
| **tx_blob** | La transaction mise en forme et prête à être envoyée au réseau, sous forme de code hexadécimal. | L'enveloppe cachetée et affranchie, prête à partir à la poste. |
| **txHash** | L'identifiant unique d'une transaction validée. Une empreinte digitale de la transaction. | Le numéro de suivi de ton colis. |
| **Réserve** | Un montant minimum de XRP que le réseau oblige à garder sur le compte (base reserve ~10 XRP, plus une réserve supplémentaire selon les objets du compte). Ce montant n'est pas dépensable tant que ces objets existent. | Comme un dépôt de garantie qui bloque une partie de ton solde. |
| **Account Lines** | La liste de toutes les trustlines (devises) d'un compte, avec les soldes de chaque devise. | Le relevé multi-devises de ton compte. |
| **Self-payment** | Paiement envoyé à sa propre adresse. Peut être utilisé comme “transaction porteuse” pour inscrire un mémo on-chain (ex : enregistrer un label). Certains cas peuvent être rejetés comme redondants (`temREDUNDANT`) si la transaction n'apporte rien. | S'envoyer une lettre à soi-même pour y glisser une note officielle datée. |
| **DEX** | « Decentralized Exchange » — une place de marché intégrée à XRPL pour échanger des devises sans intermédiaire. | Comme un bureau de change automatique intégré au réseau. |
| **OfferCreate (IOC)** | Type de transaction XRPL utilisé pour placer un ordre sur le DEX. En mode IOC (“Immediate-Or-Cancel”), l'ordre tente de se remplir tout de suite, sinon il est annulé. | Mettre une annonce “je vends maintenant, sinon j'annule” sur un tableau d'échange. |
| **Hex / Hexadécimal** | Un système de numérotation en base 16 (0-9 + A-F). XRPL stocke les données des mémos sous cette forme. Le code les « décode » pour les rendre lisibles. | Comme un texte écrit en morse qu'il faut traduire en français. |

---

## 📝 Les mémos Xcannes (données inscrites sur la blockchain)

| Mot | C'est quoi ? | Analogie |
|-----|-------------|----------|
| **Memo** | Un post-it qu'on attache à une transaction. Xcannes y écrit des informations en JSON (nom du wallet, conversions, etc.). Visible par n'importe qui sur la blockchain. | L'objet d'un virement bancaire (« loyer mars »), mais structuré. |
| **MemoType** | Indique la “famille” du mémo. Pour les mémos applicatifs Xcannes, la valeur est `XCANNES`. Certains flux techniques utilisent d'autres types (ex: `xcannes/challenge`). | L'en-tête « Expéditeur : Xcannes » du post-it. |
| **MemoFormat** | Indique comment lire le mémo : `application/json` (texte) ou `application/x-xcannes-zlib` (compressé). | Le format du post-it : écrit normalement ou en sténo compressée. |
| **MemoData** | Le contenu réel du mémo (les données JSON, encodées en hex). | Le corps du post-it. |
| **Zlib** | Un outil de compression. Quand le mémo est trop long (>900 octets), on le compresse avec zlib pour qu'il tienne dans la limite XRPL (~1 Ko). | Comme mettre un texte dans un fichier .zip pour qu'il prenne moins de place. |
| **v2 compact** | Le format court des mémos : clés abrégées (`xc`, `v`, `c`, `a`…) au lieu des noms complets. Pour gagner de la place. | Écrire « rdv 14h gare » au lieu de « rendez-vous à 14 heures à la gare ». |
| **Types de mémos** | Les 7 sortes de mémos que Xcannes écrit sur la blockchain : |
| | `wl` = **wallet_label** → donner un nom au wallet | « Mon wallet principal » |
| | `cv` = **conversion** → convertir des devises | « 100 EUR → 110 USD » |
| | `pr` = **payreq** → demande de paiement | « Envoie-moi 50 EUR » |
| | `mp` = **moonpay** → achat/vente par carte | « Achat 200€ par carte » |
| | `ss` = **simpleswap** → on/off-ramp partenaire (swap) | « Swap via SimpleSwap » |
| | `rc` = **reconcile** → correction de cohérence | « Remise à jour des comptes » |
| | `ab` = **address_book** → carnet d'adresses | « Ajouter Alice rXXXX… » |

---

## 🏗️ Le wallet Xcannes — concepts propres au projet

| Mot | C'est quoi ? | Analogie |
|-----|-------------|----------|
| **Currency Lines** (lignes de devises) | Le système interne qui découpe ton solde RLUSD en « tiroirs » par devise. Tu as 1000 RLUSD → tu peux en mettre 500 dans le tiroir EUR et 500 dans le tiroir USD. | Comme des enveloppes budgétaires : tu répartis ton argent par catégorie. |
| **Allocated / Unallocated** | Alloué = RLUSD déjà attribué à une devise. Non-alloué = RLUSD pas encore rangé dans un tiroir. | L'argent dans les enveloppes vs. l'argent qui reste dans le portefeuille. |
| **Onchain Replay** (rejoueur) | Le processus qui relit toutes les transactions de ton wallet depuis le début pour reconstruire l'état actuel (tes allocations, ton nom, tes conversions…). C'est comme « rembobiner la cassette ». | Ton comptable qui reprend le grand livre depuis la page 1 et refait tous les calculs pour vérifier le solde actuel. |
| **Replay State** | La « mémoire de travail » du rejoueur : pendant qu'il relit les transactions, il accumule les résultats ici (label, devises, frais, etc.). | Le brouillon du comptable pendant qu'il fait ses calculs. |
| **Reconciliation** | Quand tu dépenses des RLUSD via un autre wallet (Xumm, etc.), les tiroirs Xcannes ne sont plus à jour. Il y a un « trou » (deficit). La réconciliation corrige ça en envoyant un micro-paiement avec un mémo spécial. | Comme corriger ton livre de comptes après avoir retiré de l'argent au distributeur. |
| **Deficit** | La différence entre ce que tes tiroirs de devises disent que tu as, et ce que tu as vraiment sur la blockchain. Apparaît quand tu dépenses en dehors de Xcannes. | Tu as marqué 500€ dans tes enveloppes mais ton compte n'a plus que 400€. Le deficit = 100€. |
| **Spread wallet** | Un wallet Xcannes “technique” utilisé comme destination pour certaines transactions d'ancrage (frais/spread, réconciliation), afin de laisser une trace on-chain cohérente. | Comme un compte de frais séparé dans une comptabilité. |
| **Statement** (relevé) | L'historique de tes opérations présenté comme un relevé bancaire : date, type, montant, solde avant/après. | Le relevé de compte que tu reçois de ta banque chaque mois. |
| **Movement** (mouvement) | Une ligne dans le relevé : chaque opération (envoi, réception, conversion, frais…) génère un « mouvement » avec un montant (delta) et un solde courant. | Une ligne sur ton relevé bancaire. |
| **Running Balance** | Le solde recalculé après chaque mouvement. Permet de voir l'évolution du solde au fil du temps. | La colonne « solde » à droite de ton relevé bancaire. |
| **Debit / Credit** | Débit = sortie d'argent (signe négatif). Crédit = entrée d'argent (signe positif). | — |
| **Category** | Le type d'un mouvement : `send` (envoi), `receive` (réception), `fee` (frais), `exchange` (conversion), `reconcile` (correction). | L'étiquette sur chaque ligne du relevé. |
| **Payreq** | « Payment Request » — une demande de paiement que tu envoies à quelqu'un. | Comme envoyer une facture à quelqu'un. |
| **Wallet Label** | Le petit nom que tu donnes à ton wallet (max 2 mots de 7 lettres). Enregistré sur la blockchain via un mémo. | Le nom écrit sur l'étiquette de ton portefeuille. |
| **Conversion / Exchange** | Passer de l'argent d'un tiroir de devise à un autre (ex: EUR → USD). Le montant en RLUSD ne bouge pas, seuls les « étiquettes » changent. | Comme changer des euros en dollars au bureau de change. |
| **Fawaz (Forex Feed)** | Le service qui récupère les taux de change réels (EUR/USD, GBP/USD…) depuis une API publique gratuite. Mis à jour toutes les 12 heures. | L'écran des taux de change affiché dans les aéroports. |
| **ISO 4217** | Le standard international pour les codes de devises (EUR, USD, GBP…). | — |

---

## 🔗 Le relay (communication mobile ↔ site web)

| Mot | C'est quoi ? | Analogie |
|-----|-------------|----------|
| **Relay** | Le serveur messager entre ton téléphone et le site web Xcannes. Il transmet les transactions sans jamais voir tes clés secrètes. | Comme un facteur qui transporte des lettres cachetées sans pouvoir les lire. |
| **Challenge** | Un défi temporaire (valide 5 minutes) que le serveur crée quand tu veux connecter ton wallet. Le mobile doit prouver qu'il possède le bon wallet en signant ce défi. | Le serveur demande « prouve que c'est toi » et te tend un papier à signer. |
| **Proof (preuve)** | La réponse du mobile au challenge : ton adresse publique + une signature cryptographique. Le serveur vérifie sans jamais voir ton seed. | Le papier signé que tu renvoies au serveur. |
| **QR Code** | Le code-barres 2D affiché sur le site web, que l'app mobile scanne pour récupérer le challenge. | — |
| **WebSocket** | Un canal de communication en temps réel entre le navigateur et le serveur. Permet de recevoir des mises à jour instantanément (solde, statut de transaction…). | Comme un appel téléphonique ouvert en continu, au lieu d'envoyer des SMS un par un. |
| **Polling** | Quand le navigateur demande régulièrement « c'est bon ? c'est bon ? » au serveur pour vérifier si la transaction est validée. Utilisé quand le WebSocket n'est pas disponible. | Appeler la poste toutes les 5 minutes pour savoir si ton colis est arrivé. |

---

## 🔒 Sécurité (app mobile)

| Mot | C'est quoi ? | Analogie |
|-----|-------------|----------|
| **Keychain** (iOS) / **Keystore** (Android) | Le coffre-fort intégré au système du téléphone, protégé par le matériel. C'est là que le seed est stocké, chiffré. | Le coffre-fort physique dans le mur de ta maison. |
| **Secure Enclave** | Une puce spéciale dans les iPhones qui gère le chiffrement. Même Apple ne peut pas lire ce qui est dedans. | Le blindage du coffre-fort. |
| **Biometric / Face ID / Touch ID** | L'authentification par ton visage ou ton empreinte digitale. Obligatoire pour ouvrir le wallet ou signer une transaction. Pas de code PIN en remplacement (sécurité maximale). | La serrure à empreinte du coffre-fort. |
| **Signature** | L'acte de « signer » une transaction avec ta clé privée (seed). Prouve que c'est bien toi qui autorise l'opération. | Ta signature manuscrite sur un chèque. |

---

## 🖥️ Infrastructure technique (serveur)

| Mot | C'est quoi ? | Analogie |
|-----|-------------|----------|
| **Redis** | Une mémoire ultra-rapide utilisée par le serveur pour stocker des données temporaires (cache, challenges, messages entre services). | Un bloc-notes sur le bureau du serveur : rapide à utiliser, mais effacé régulièrement. |
| **Cache** | Une copie temporaire de données fréquemment demandées, stockée en mémoire pour aller plus vite. | Garder la calculatrice sur le bureau au lieu de la ranger dans le tiroir à chaque fois. |
| **TTL** (Time To Live) | La durée de vie d'une donnée en cache, en secondes. Quand le temps est écoulé → la donnée est supprimée automatiquement. | La date de péremption sur un yaourt. |
| **Pub/Sub** | Système de messages en temps réel via Redis. Un service « publie » un message, tous ceux qui « écoutent » le reçoivent instantanément. | Un haut-parleur dans un magasin : le gérant parle, tous les employés entendent. |
| **Fallback** | Le plan B automatique. Quand Redis est en panne, le système utilise la mémoire locale. Quand l'API Fawaz est en panne, il essaie une URL alternative. | Prendre la bougie quand l'électricité est coupée. |
| **Mode dégradé** | Quand un composant est en panne mais que le système continue de fonctionner avec des fonctionnalités réduites. | Le téléphone en mode économie d'énergie : ça marche, mais pas tout. |
| **Rate Limiter** | Un gardien qui limite le nombre de requêtes qu'un utilisateur peut faire par minute. Protège le serveur contre les abus. | Le vigile à l'entrée de la boîte de nuit : « pas plus de 60 personnes par heure ». |
| **MongoDB** | La base de données principale du serveur, utilisée pour stocker les données persistantes (taux de change, historiques…). | Le classeur d'archives dans l'armoire. |
| **Webhook** | Une notification automatique envoyée par un service externe (MoonPay) au serveur quand quelque chose se passe (achat terminé, paiement échoué…). | Comme quand la banque t'envoie un SMS après un paiement par carte. |
| **MoonPay** | Le service externe intégré pour acheter/vendre de la crypto par carte bancaire ou virement. | Comme un bureau de change en ligne partenaire. |
| **Topper (Uphold)** | Un autre partenaire on/off-ramp (achat/vente) intégré via un service dédié, activable par configuration. | Un second bureau de change partenaire. |
| **SimpleSwap** | Partenaire de swap (flux “in/out”) utilisé pour certaines conversions avec suivi par mémo (et/ou fallback tag). | Un intermédiaire d'échange externe, mais le “livre de comptes” reste XRPL. |
| **Destination Tag** | Un numéro ajouté à une adresse XRPL pour que le serveur sache à qui appartient le paiement. Chaque devise MoonPay a son propre tag. | Le numéro d'appartement sur une adresse postale. |

---

## 🎨 Interface (site web / app)

| Mot | C'est quoi ? | Analogie |
|-----|-------------|----------|
| **Component** (composant) | Un bloc réutilisable de l'interface : un bouton, un formulaire, une ligne de token, une fenêtre pop-up… | Une brique LEGO de l'écran. |
| **Hook** (`useXxx`) | Un bout de logique réutilisable qui gère un comportement précis. Chaque hook a un nom qui commence par `use`. Ex: `useSendForm` gère le formulaire d'envoi. | Une recette de cuisine : tu l'utilises chaque fois que tu as besoin de ce plat. |
| **Modal** | Une fenêtre pop-up qui s'ouvre par-dessus la page (pour envoyer, recevoir, convertir…). | La boîte de dialogue « Êtes-vous sûr ? » quand tu supprimes un fichier. |
| **Toast** | Un petit message temporaire qui apparaît en bas ou en haut de l'écran pendant quelques secondes (« Transaction envoyée ! »). | La notification push sur ton téléphone qui disparaît après 3 secondes. |
| **PWA** | « Progressive Web App » — une version du wallet qui tourne dans le navigateur, installable sur l'écran d'accueil. Dans ce projet, elle est servie par le backend sur `/wallet-app/` et peut être utilisée comme provider “pwa” dans le site. | Comme utiliser Gmail en mode “app” depuis le navigateur. |
| **Provider (wallet)** | Le mode de connexion choisi par le site pour signer : `native` (relay + biométrie) ou `pwa` (PWA embarquée/bridge). | Choisir entre “valider sur téléphone” ou “valider dans l'app web installée”. |
| **Dashboard** | L'écran principal du wallet qui affiche ton solde, tes devises, et les boutons d'action (envoyer, recevoir, acheter…). | L'écran d'accueil de ton app bancaire. |
| **Token Row** | Une ligne dans la liste des devises du dashboard. Chaque token/devise a sa propre ligne avec son nom, son montant, et sa contre-valeur. | Une ligne dans la liste des comptes de ton app bancaire. |
| **Confetti** | L'animation festive qui s'affiche quand une transaction est validée avec succès sur la blockchain. | 🎉 |

---

> 💡 **Astuce :** Ce glossaire est un document vivant. Ajoute les nouveaux mots que tu rencontres au fur et à mesure.
