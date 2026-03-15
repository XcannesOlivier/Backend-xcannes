# Parcours Utilisateur du Wallet Xcannes

> Que se passe-t-il quand tu fais X ? Le chemin complet, étape par étape, du clic jusqu'à la blockchain.
> Si un mot te bloque → voir `WALLET_GLOSSARY.md`.

---

## Parcours 1 — Créer un wallet (📱 app mobile)

> **Résumé :** Tu ouvres l'app → elle génère tes clés → les protège avec Face ID → te demande de prouver que tu les as notées → ton wallet est prêt.

```
Accueil → Création auto → Sauvegarde coffre-fort → Backup vérifié → Wallet prêt
```

| Étape | Ce que tu vois / fais | Ce qui se passe en coulisses |
|-------|----------------------|------------------------------|
| **1** | Écran d'accueil avec logo doré, 2 boutons : « Créer un wallet » et « Importer un wallet existant ». | Rien, l'écran est statique. **Fichier :** `WelcomeScreen.js` |
| **2** | Tu appuies sur **« Créer un wallet »**. | L'app navigue vers l'écran de création. |
| **3** | Spinner doré + « Initialisation... ». | L'app vérifie que Face ID / Touch ID est disponible sur ton téléphone. **Fichier :** `biometricService.js` → `checkBiometricAvailability()`. Si pas de biométrie → message d'erreur et retour à l'accueil. |
| **4** | Le texte passe à « Génération du wallet... ». | L'app génère une paire de clés cryptographiques dans le téléphone (adresse publique + seed secret). Rien n'est envoyé à internet. **Fichier :** `walletService.js` → `generateWallet()` |
| **5** | Le texte passe à « Configuration Face ID / Touch ID... ». Le téléphone peut te demander une vérification biométrique. | L'app crée une clé de sécurité dans la puce sécurisée du téléphone (Secure Enclave sur iPhone, Keystore sur Android). Cette clé protégera l'accès au seed. **Fichier :** `biometricService.js` → `createBiometricKey()` |
| **6** | Le texte passe à « Sauvegarde sécurisée... ». | Le seed est chiffré et stocké dans le coffre-fort du téléphone (Keychain). Il ne pourra être lu que par Face ID/Touch ID. L'adresse est ajoutée à ta liste de wallets. **Fichier :** `keychainService.js` → `saveSeedToKeychain()` + `addWalletToList()` |
| **7** | Écran « ⚠️ Sauvegardez votre seed ». Le seed est affiché en doré. Un avertissement orange dit : « Notez ce seed. Il ne sera plus jamais affiché. » | Le seed est passé en paramètre d'écran. Les 4 derniers caractères sont mémorisés pour vérification. **Fichier :** `BackupScreen.js` |
| **8** | Tu notes le seed, puis tu tapes les **4 derniers caractères** dans le champ de saisie et tu appuies sur « Confirmer la sauvegarde ». | L'app compare ta saisie avec les 4 derniers caractères réels. Si ça correspond → tu passes à l'écran de déverrouillage. Sinon → « Incorrect, réessayez ». |
| **9** | Écran de déverrouillage. **Ton wallet est prêt.** | Le seed est dans le coffre-fort, protégé par biométrie. L'adresse est dans la liste. Le seed ne sera plus jamais affiché. |

**Sécurité clé :** le seed ne quitte **jamais** le téléphone. Pas d'envoi réseau. Le retour arrière vers l'écran de création est bloqué.

---

## Parcours 2 — Connecter le wallet au site web (🖥️ desktop ↔ 📱 mobile)

> **Résumé :** Le site affiche un QR code → tu le scannes avec l'app → l'app prouve que c'est toi → le site te reconnaît. Le seed ne quitte jamais le téléphone.

```
Site: QR affiché ← -- scan -- → Mobile: preuve signée → Serveur: vérifié → Site: connecté ✓
```

| Étape | Ce que tu vois / fais | Ce qui se passe en coulisses |
|-------|----------------------|------------------------------|
| **1** | Tu ouvres la page `/wallet` sur ton ordinateur. | Le site demande au serveur de créer un « challenge » (un défi temporaire, valide 5 min). Le serveur génère un identifiant unique + un code aléatoire et les stocke dans Redis. **Fichier :** `walletRelayRouter.js` → `POST /wallet-relay/challenge` |
| **2** | Un **QR code** apparaît sur l'écran avec « En attente de confirmation… » et un point qui pulse. | Le QR contient : le type (`xcannes:connect`), l'identifiant du challenge, et l'URL du serveur relay. Le site s'abonne au WebSocket pour recevoir la réponse. **Fichier :** `WalletConnectScreen.jsx` |
| **3** | Tu ouvres l'app mobile et tu scannes le QR code. | La caméra détecte le QR, extrait l'identifiant du challenge et l'URL du serveur. **Fichier :** `ScannerScreen.js` → `handleQRDetected()` |
| **4** | L'app affiche « Récupération de la demande… ». | L'app contacte le serveur : `GET /wallet-relay/challenge/<id>` pour récupérer le code aléatoire. **Fichier :** `relayService.js` → `fetchChallenge()` |
| **5** | L'app affiche « Connexion en cours… ». | L'app sort le seed du coffre-fort (Face ID requis), signe le code aléatoire avec la clé privée, puis envoie la signature au serveur. **Le seed reste sur le téléphone** — seule la signature part. **Fichier :** `ScannerScreen.js` → `signChallenge()` puis `relayService.js` → `submitConnect()` |
| **6** | *(invisible — côté serveur)* | Le serveur vérifie que la signature est correcte et qu'elle correspond bien à l'adresse revendiquée. Il marque le challenge comme « signé » et prévient le site via WebSocket. **Fichier :** `walletRelayRouter.js` → `POST /wallet-relay/connect` |
| **7** | **Mobile :** alerte « Connecté ✓ ». **Desktop :** le QR est remplacé par une coche verte, puis le tableau de bord wallet s'affiche après ~2 secondes. | Le site reçoit l'adresse publique via WebSocket, la stocke en session, et affiche le Dashboard. **Fichiers :** `ScannerScreen.js` (mobile) + `WalletConnectScreen.jsx` (desktop) |

**Ce qui circule sur le réseau :** adresse publique, clé publique, signature. **Ce qui ne circule JAMAIS :** le seed, la clé privée.

### Schéma du flux

```
🖥️ Site Web                    ⚙️ Serveur Relay                📱 Mobile
     │                              │                              │
     │── crée un challenge ────────>│                              │
     │<── QR code (id + nonce) ─────│                              │
     │                              │                              │
     │   [affiche QR code]          │       [scan QR avec caméra]  │
     │                              │                              │
     │                              │<── récupère le challenge ────│
     │                              │── renvoie le nonce ─────────>│
     │                              │                              │
     │                              │    [signe le nonce avec      │
     │                              │     la clé privée locale]    │
     │                              │                              │
     │                              │<── envoie la signature ──────│
     │                              │                              │
     │                              │── [vérifie la signature] ──> │
     │                              │                              │
     │<── WebSocket: "connecté!" ───│── "succès" ─────────────────>│
     │                              │                              │
     │  ✓ Dashboard affiché         │   challenge supprimé          │  ✓ "Connecté ✓"
```

---

## Parcours 3 — Envoyer de l'argent (🖥️ site web)

> **Résumé :** Tu choisis une devise et un destinataire → le site construit la transaction → ton mobile la signe → le serveur l'envoie à la blockchain → confettis 🎉.

```
Formulaire → Vérifications → Construction TX → Signature mobile → Blockchain → Confettis
```

| Étape | Ce que tu vois / fais | Ce qui se passe en coulisses |
|-------|----------------------|------------------------------|
| **1** | Tu cliques sur **« Envoyer »** sur le Dashboard. Une fenêtre s'ouvre avec un champ destinataire, un sélecteur de devise et un champ montant. | La modale d'envoi s'affiche. Tu peux aussi scanner un QR code ou choisir une adresse sauvegardée. **Fichier :** `WalletDashboardSendModal.jsx` |
| **2** | Tu choisis ta devise (EUR, USD, XRP…), tu tapes ou scannes l'adresse du destinataire, et tu saisis le montant. | Le formulaire valide l'adresse (format `r…`), vérifie le solde disponible, et affiche le taux de change si nécessaire. **Fichiers :** `useSendForm.js` + `useSendTransaction.js` |
| **3** | Tu **glisses le bouton** « Swipe to Send » pour confirmer. | Le site vérifie tout : wallet connecté, devise sélectionnée, montant valide, adresse correcte, solde suffisant. Si c'est une devise étrangère (EUR, GBP…), il convertit le montant en RLUSD via le taux de change et vérifie l'allocation. **Fichier :** `useSendTransaction.js` → `handleSendSubmit()` |
| **4** | Une fenêtre de **progression** apparaît avec des points qui clignotent : « Transaction en cours… ». | Le site construit la transaction XRPL (destinataire, montant RLUSD, mémos d'information), puis la soumet pour signature via le relay. Ton mobile reçoit la demande, te demande Face ID, signe et renvoie. **Fichiers :** `useSendTransaction.js` + relay + `TransactionProgressModal.jsx` |
| **5** | **Succès :** confettis 🎉 + « Validé ». **Erreur :** message rouge pendant 3 secondes. | La transaction est soumise à la blockchain XRPL. Le site interroge le réseau pour confirmer la validation. Le formulaire se remet à zéro et le solde se rafraîchit. **Fichier :** `TransactionProgressModal.jsx` |

**Cas particulier — envoi en devise (EUR, GBP…) :**
Le site convertit le montant en RLUSD grâce au taux de change, vérifie que le tiroir de cette devise a assez de fonds (allocation), et envoie un seul paiement RLUSD. Le mémo de la transaction contient la devise d'origine et le montant initial.

---

## Parcours 4 — Convertir des devises (🖥️ site web)

> **Résumé :** Tu choisis EUR → USD → le système calcule le taux + les frais → tu confirmes → ton RLUSD « change de tiroir ».

```
Choix devises → Calcul taux + frais → Confirmation → Transaction blockchain → Tiroirs mis à jour
```

| Étape | Ce que tu vois / fais | Ce qui se passe en coulisses |
|-------|----------------------|------------------------------|
| **1** | Tu cliques sur **« Échanger »** sur le Dashboard. Une fenêtre s'ouvre avec deux sélecteurs de devises et un champ montant. | La modale de conversion s'affiche. RLUSD et XRP sont cachés de la liste (c'est de l'infrastructure). Si tu sélectionnes l'un d'eux par erreur, le système le remplace automatiquement par USD. **Fichier :** `WalletDashboardSwapModal.jsx` |
| **2** | Tu choisis la devise source (ex : USD) et la devise cible (ex : EUR), puis tu saisis le montant. | Le système vérifie que la devise cible est déjà activée (ligne de devise existante). Si non, il te propose de la créer. **Fichier :** `useWalletSwapOrchestrator.js` |
| **3** | Tu glisses le bouton pour confirmer. | Le système récupère les taux de change pour les deux devises, calcule : montant brut en RLUSD, frais de conversion (~1 %), montant net, et unités de la devise cible. **Fichier :** `useSwapConversion.js` → `getRlusdPerUnit()` + `computeSpreadQuote()` |
| **4** | Un aperçu s'affiche : « 100 USD ≈ 92.50 EUR, frais 1.00 % (≈ 1.00 RLUSD) ». | Une transaction RLUSD vers le wallet Xcannes (spread wallet) est construite, avec un mémo de conversion contenant : devise source, devise cible, montant, frais. La signature est demandée via le relay / Face ID. **Fichier :** `useSwapConversion.js` |
| **5** | Succès : le montant change d'un tiroir à l'autre. | Le serveur met à jour les lignes de devises : le montant RLUSD est retiré du tiroir source et ajouté au tiroir cible (moins les frais). La transaction est inscrite sur la blockchain via un mémo. **Fichier :** côté serveur → `walletCurrencyLines.js` |

**Ce qui se passe en réalité :** le montant en RLUSD ne « bouge » pas (c'est le même solde blockchain). Ce sont les étiquettes (allocations) qui changent. La conversion est inscrite sur la blockchain via un mémo pour être vérifiable.

---

## Parcours 5 — Acheter de la crypto par carte bancaire (🖥️ site web + 💳 MoonPay)

> **Résumé :** Tu choisis un montant → MoonPay t'encaisse par carte → MoonPay envoie la crypto à ton wallet.

```
Formulaire → URL signée → Widget MoonPay (carte) → Webhook serveur → Crypto livrée sur ton wallet
```

| Étape | Ce que tu vois / fais | Ce qui se passe en coulisses |
|-------|----------------------|------------------------------|
| **1** | Tu cliques sur **« Acheter »** sur le Dashboard. Deux onglets : « Acheter » et « Vendre ». | La modale Cash s'affiche avec l'onglet Acheter actif. **Fichier :** `WalletDashboardCashModal.jsx` |
| **2** | Tu choisis la crypto (RLUSD par défaut), le montant, et ta devise de paiement (EUR, USD…). | La liste des devises de paiement acceptées est chargée depuis le serveur MoonPay. **Fichiers :** `MoonPayBuyModal.jsx` + `buyController.js` → `getFiatCurrencies()` |
| **3** | Tu confirmes. Le widget MoonPay s'ouvre dans une fenêtre intégrée (iframe). | Le serveur génère une URL MoonPay signée avec tes paramètres + l'adresse de ton wallet. Le tag de destination (590 pour RLUSD, 589 pour XRP) est ajouté pour identifier le paiement. **Fichier :** `buyController.js` → `generateBuyUrl()` |
| **4** | Tu suis le processus MoonPay : vérification identité (KYC), saisie carte bancaire, confirmation. | C'est le flux standard MoonPay. Xcannes ne voit pas ta carte. Tout se passe dans l'iframe MoonPay sécurisée. |
| **5** | *(invisible — côté serveur)* | MoonPay valide le paiement et envoie un webhook au serveur Xcannes. Le serveur vérifie la signature du webhook (anti-fraude) et enregistre la transaction dans MongoDB. **Fichier :** `webhookController.js` → `handleWebhook()` |
| **6** | Ton solde augmente ! | MoonPay envoie la crypto (RLUSD ou XRP) directement à ton adresse XRPL. Le WebSocket détecte la transaction et met à jour ton solde en temps réel. |

---

## Parcours 6 — Consulter le relevé de compte (🖥️ site web)

> **Résumé :** Tu cliques sur « Relevé » → le serveur relit toutes tes transactions depuis la blockchain → il les organise comme un relevé bancaire → tu vois l'historique mois par mois.

```
Clic Relevé → Serveur relit la blockchain → Reconstruit l'historique → Affiche le relevé
```

| Étape | Ce que tu vois / fais | Ce qui se passe en coulisses |
|-------|----------------------|------------------------------|
| **1** | Tu cliques sur **« Relevé »** sur le Dashboard. | Le site appelle `GET /wallet/statement?address=rXXX&source=onchain`. Un cache local est consulté d'abord pour éviter des appels inutiles. **Fichier :** `WalletDashboardStatementModals.jsx` |
| **2** | *(chargement)* | **Le serveur relit la blockchain :** il récupère toutes les transactions de ton adresse, décode les mémos Xcannes (hex → JSON), et reconstruit l'historique complet : allocations, conversions, paiements, nom du wallet, frais. C'est le « rejoueur ». **Fichiers :** `walletReplayHelpers.js` → `walletOnchainReplay.js` |
| **3** | *(chargement)* | **Le serveur construit le relevé :** il transforme chaque opération en un « mouvement » avec une date, une description, un type (envoi, réception, conversion, frais…), un montant et un solde courant (avant/après). Les opérations techniques (trustlines, allocations internes) sont cachées. **Fichier :** `walletStatement.js` → `buildCurrencyStatement()` |
| **4** | Le **relevé global** s'affiche : tableau de toutes les devises avec soldes, sélecteur de mois, bouton d'impression. | Le composant affiche les données reçues du serveur. Chaque devise est cliquable. **Fichier :** `GlobalStatement.jsx` |
| **5** | Tu cliques sur une devise (ex : EUR). Le **relevé par devise** s'affiche : chaque transaction détaillée (date, description, débit/crédit, solde courant). | Les transactions sont filtrées par devise et par mois. Tu peux naviguer entre les mois, charger plus de transactions, ou exporter/imprimer. **Fichier :** `CurrencyStatement.jsx` |

### Ce que contient le relevé

| Colonne | Signification |
|---------|---------------|
| Date | Quand l'opération a eu lieu |
| Description | Ce qui s'est passé (« Envoi à rXXX… », « Conversion EUR → USD », « Achat MoonPay »…) |
| Type | Envoi, réception, conversion, frais réseau, achat MoonPay, réconciliation |
| Débit/Crédit | Sortie (rouge) ou entrée (vert) d'argent |
| Solde | Le solde après cette opération |

---

## Résumé des 6 parcours

| Parcours | Où ça se passe | Fichiers principaux impliqués |
|----------|----------------|-------------------------------|
| **Créer wallet** | 📱 Mobile | `WelcomeScreen` → `CreateWalletScreen` → `BackupScreen` + `walletService` + `keychainService` + `biometricService` |
| **Connecter au site** | 🖥️+📱 via relay | `WalletConnectScreen` (site) + `ScannerScreen` (mobile) + `walletRelayRouter` (serveur) + `relayService` (mobile) |
| **Envoyer** | 🖥️ Site | `WalletDashboardSendModal` + `useSendForm` + `useSendTransaction` + `useWalletSendOrchestrator` + `TransactionProgressModal` |
| **Convertir** | 🖥️ Site | `WalletDashboardSwapModal` + `useSwapConversion` + `useWalletSwapOrchestrator` + `walletCurrencyLines` (serveur) |
| **Acheter par carte** | 🖥️ Site + 💳 MoonPay | `WalletDashboardCashModal` + `MoonPayBuyModal` + `buyController` + `webhookController` (serveur MoonPay) |
| **Consulter relevé** | 🖥️ Site | `WalletDashboardStatementModals` + `GlobalStatement` + `CurrencyStatement` + `walletOnchainReplay` + `walletStatement` (serveur) |

---

> 📌 **Document suivant :** L'état d'avancement (qu'est-ce qui marche, qu'est-ce qui manque).
