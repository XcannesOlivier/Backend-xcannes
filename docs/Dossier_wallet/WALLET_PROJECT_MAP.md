# Carte du Projet Wallet Xcannes

> Vue d'ensemble : comment le wallet est organisé, quels morceaux existent, et comment ils se parlent.
> Lis le **Glossaire** (`WALLET_GLOSSARY.md`) si un mot te bloque.

Dernière vérification : **27 mai 2026**.

---

## Le wallet en une phrase

**Le wallet Xcannes, c'est 3 applications qui travaillent ensemble :** une app mobile (le coffre-fort), un site web (l'interface), et un serveur (le messager + la mémoire).

---

## Schéma général

```mermaid
graph TB
    subgraph EXTERNE["🌐 Systèmes externes"]
        XRPL["🔗 Blockchain XRPL<br/>(le réseau)"]
        FAWAZ_API["💱 API Fawaz<br/>(taux de change)"]
        MOONPAY_API["💳 API MoonPay<br/>(achat/vente carte)"]
        TOPPER_API["🟣 API Topper (Uphold)<br/>(on/off-ramp)"]
        SIMPLESWAP_API["🔁 API SimpleSwap<br/>(swap partenaire)"]
    end

    subgraph MOBILE["📱 App Mobile"]
        SCANNER["Scanner QR"]
        WALLET_SVC["Coffre-fort<br/>(seed chiffré)"]
        BIO["Face ID /<br/>Touch ID"]
        RELAY_SVC["Communication<br/>serveur"]
    end

    subgraph SITE["🖥️ Site Web"]
        DASHBOARD["Tableau de bord<br/>(solde, devises)"]
        QR_MODAL["QR Code<br/>(connexion)"]
        MODALS["Fenêtres<br/>(envoyer, recevoir,<br/>convertir, acheter)"]
        STATEMENTS["Relevés<br/>de compte"]
        NEXT_API["API Next.js<br/>/api/*"]
    end

    subgraph SERVEUR["⚙️ Serveur Backend"]
        API["API principale<br/>:3001"]
        WS["WebSocket<br/>:3002<br/>(temps réel)"]
        MARKET["Taux de change<br/>:3003"]
        MOONPAY_SVC["Service MoonPay<br/>:3010"]
        TOPPER_SVC["Service Topper<br/>:3020"]
    end

    subgraph STOCKAGE["💾 Stockage"]
        MONGO[("MongoDB")]
        REDIS[("Redis")]
    end

    SCANNER -->|"scanne QR"| RELAY_SVC
    RELAY_SVC -->|"HTTP"| API
    BIO -->|"déverrouille"| WALLET_SVC
    WALLET_SVC -->|"signe"| RELAY_SVC

    DASHBOARD -->|"HTTP"| API
    QR_MODAL -->|"crée challenge"| API
    MODALS -->|"HTTP"| API
    STATEMENTS -->|"HTTP"| API
    WS -->|"push temps réel"| DASHBOARD
    MODALS -->|"HTTP"| NEXT_API

    API -->|"Redis pub/sub"| WS
    API -->|"proxy"| MARKET
    API -->|"WebSocket"| XRPL
    WS -->|"streaming"| XRPL
    MOONPAY_SVC -->|"HTTPS"| MOONPAY_API
    TOPPER_SVC -->|"HTTPS"| TOPPER_API
    NEXT_API -->|"proxy"| TOPPER_SVC
    NEXT_API -->|"proxy"| SIMPLESWAP_API

    API --> MONGO
    API --> REDIS
    MARKET --> MONGO
    MOONPAY_SVC --> MONGO
```

---

## Les 3 grandes zones

### 📱 Zone 1 — L'app mobile (le coffre-fort)

**Dossier :** `xcannes-wallet-native/`

**Son rôle :** C'est le seul endroit où le seed (ta clé secrète) existe. L'app mobile :
- Crée et stocke les wallets dans le coffre-fort du téléphone (Keychain/Keystore)
- Exige Face ID ou Touch ID pour chaque action sensible
- Scanne les QR codes affichés sur le site web
- Signe les transactions et les envoie au serveur (sans jamais partager le seed)

**Ce qui est dedans :**

| Dossier | Contenu | En clair |
|---------|---------|----------|
| `src/screens/` | 7 écrans | Accueil, créer wallet, sauvegarder, importer, déverrouiller, scanner, réglages |
| `src/services/` | 5 services | Biométrie, coffre-fort, communication serveur, réglages, gestion wallet |
| `src/navigation/` | 1 fichier | L'ordre dans lequel les écrans s'enchaînent |

---

### 🖥️ Zone 2 — Le site web (l'interface)

**Dossier :** `Xcannes-/src/components/wallet/`

> Note : dans ce dépôt, le dossier `Xcannes-/` est présent mais ignoré par le `.gitignore` du projet racine (il se comporte comme un dépôt séparé).  
> Les chemins ci-dessous décrivent bien la réalité du workspace, mais ne sont pas forcément “versionnés” avec le backend.

**Son rôle :** C'est ce que l'utilisateur voit sur son ordinateur (ou dans le navigateur mobile). Le site web :
- Affiche le tableau de bord (solde, devises, tokens)
- Propose les actions : envoyer, recevoir, convertir, acheter/vendre
- Affiche les relevés de compte
- Génère les QR codes pour connecter le mobile
- Ne contient JAMAIS le seed (côté desktop, tout passe par le relay)

**Ce qui est dedans :**

| Dossier | Contenu | En clair |
|---------|---------|----------|
| `.` (racine wallet) | 7 fichiers | L'écran principal (Dashboard), la connexion, le bouton connect, le QR modal, et la config (comptage au 27/05/2026) |
| `components/` | 15 composants | Les briques de l'écran : en-tête, liste de tokens, ligne de token, pied de page, bannière de réconciliation, etc. |
| `hooks/` | 36 hooks | Toute la logique métier : envoi, conversion, activation, relevé, devises, toast, etc. |
| `modals/` | 21 fenêtres pop-up | Envoyer, recevoir, convertir, acheter/vendre (MoonPay/Topper), relevés, activation, infos, etc. |
| `statements/` | 11 fichiers | Les relevés de compte (global et par devise) avec leur logique |
| `desktop/` | 1 fichier | Gestion des fenêtres en mode desktop |
| `mobile/` | 1 fichier | Gestion des fenêtres en mode mobile web |

---

### ⚙️ Zone 3 — Le serveur (le messager + la mémoire)

**Dossier :** `services/` + `utils/` + `moonpay-service/` + `topper-service/`

**Son rôle :** Le serveur ne voit jamais le seed. Il :
- Relaie les messages entre le mobile et le site web (protocole relay)
- Parle à la blockchain XRPL (lire les soldes, soumettre les transactions)
- Calcule les relevés de compte et les lignes de devises
- Gère les taux de change (via l'API Fawaz)
- Gère les achats/ventes par carte (via MoonPay)
- Pousse les mises à jour en temps réel via WebSocket

**Le backend wallet est composé de 6 programmes qui tournent en parallèle :**

| Programme | Port | Ce qu'il fait |
|-----------|------|---------------|
| **API principale** (`apiServer.js`) | 3001 | Le cerveau : reçoit toutes les requêtes du site et du mobile, parle à la blockchain |
| **WebSocket** (`websocketEnhanced.js`) | 3002 | Le haut-parleur : pousse les infos en temps réel au navigateur (nouveau paiement, statut transaction…) |
| **Taux de change** (`marketDataAPI.js`) | 3003 | Le bureau de change : sert les taux EUR/USD/GBP… stockés en base |
| **Worker Fawaz** (`fawazForexFeed.js`) | — | Le coursier : va chercher les taux de change frais toutes les 12h et les range dans la base |
| **Service MoonPay** (`moonpay-service/`) | 3010 | Le guichet carte bancaire : gère les achats/ventes de crypto par carte |
| **Service Topper** (`topper-service/`) | 3020 | Un guichet on/off-ramp alternatif (Uphold Topper) : génère les URLs widget et reçoit des webhooks (actuellement ack + log). |

---

## Comment les zones communiquent

### Flèches simplifiées

```
📱 Mobile ──── HTTP ────► ⚙️ API Serveur (:3001) ──── WebSocket ────► 🔗 Blockchain XRPL
                                  │
                                  │ Redis (messages internes)
                                  ▼
🖥️ Site Web ◄── WebSocket ──── ⚙️ WebSocket Serveur (:3002) ◄── streaming ──── 🔗 Blockchain XRPL
🖥️ Site Web ──── HTTP ────────► ⚙️ API Serveur (:3001)
```

### Tableau des communications

| Qui parle | À qui | Comment | Pourquoi |
|-----------|-------|---------|----------|
| **Site web** → API serveur | HTTP (port 3001) | `/wallet/*` | Demander le solde, les devises, le relevé, lancer un envoi/conversion |
| **Site web** → WebSocket | WS (port 3002) | canal `wallet:<adresse>` | Recevoir les mises à jour en temps réel (nouveau paiement, etc.) |
| **Mobile** → API serveur | HTTP (port 3001) | `/wallet-relay/*` | Envoyer la preuve de connexion, soumettre une transaction signée |
| **API serveur** → WebSocket | Redis pub/sub | canal `wallet-relay:event` | Prévenir le site web qu'une connexion ou transaction relay a eu lieu |
| **API serveur** → Blockchain | WebSocket (wss) | requêtes XRPL | Lire les soldes, soumettre les transactions, récupérer l'historique |
| **WebSocket serveur** → Blockchain | WebSocket (wss) | streaming XRPL | Recevoir les transactions en temps réel pour les wallets surveillés |
| **Worker Fawaz** → API Fawaz | HTTPS | toutes les 12h | Récupérer les taux de change à jour |
| **Service MoonPay** → API MoonPay | HTTPS | à la demande | Gérer les achats/ventes par carte bancaire |
| **Service Topper** → API Topper | HTTPS | à la demande | Générer/valider des flux on/off-ramp Topper |
| **Site web** → Service Topper | HTTP (Next API proxy) | `/api/topper/*` | Générer une URL widget Topper (buy/sell) côté serveur |
| **Site web** (Next API) → API SimpleSwap | HTTPS | `/api/simpleswap/*` | Proxy SimpleSwap (currencies, pairs, ranges, exchanges…) |
| **Tous les services** → MongoDB | TCP | en permanence | Stocker et lire les données durables |
| **API + WebSocket** → Redis | TCP | en permanence | Cache rapide + messages entre les programmes |

---

## Les points d'entrée de l'API (les « portes » du serveur)

L'API serveur (:3001) expose ces groupes de routes :

| Adresse | Module | Ce que ça fait |
|---------|--------|----------------|
| `GET /wallet/balance` | walletRoutes | Renvoie le solde (XRP + RLUSD + réserve) |
| `GET /wallet/label` | walletRoutes | Renvoie le nom du wallet |
| `GET /wallet/statement` | walletRoutes | Renvoie le relevé de compte |
| `POST /wallet/convert` | convertRoutes | Lance une conversion entre devises |
| `GET /wallet/currency-lines` | currencyLinesRoutes | Renvoie les lignes de devises (tiroirs) |
| `POST /wallet/currency-lines` | currencyLinesRoutes | Modifie les lignes de devises |
| `POST /wallet/prepare-activation` | activationRoutes | Prépare l'activation du wallet (trustline + label) |
| `GET /wallet/rlusd-xrp-quote` | xrplQuoteRoutes | Donne un prix indicatif RLUSD↔XRP (DEX XRPL), à partir d'un montant RLUSD ou XRP |
| `POST /wallet/xrpl-swap/prepare` | xrplSwapRoutes | Prépare une transaction XRPL `OfferCreate` (IOC) pour swap RLUSD↔XRP |
| `POST /wallet-relay/challenge` | walletRelayRouter | Crée un défi QR pour la connexion mobile |
| `GET /wallet-relay/challenge/:id` | walletRelayRouter | Le mobile récupère le défi |
| `POST /wallet-relay/connect` | walletRelayRouter | Le mobile soumet sa preuve de connexion |
| `POST /wallet-relay/submit` | walletRelayRouter | Le mobile soumet une transaction signée |
| `/api/v1/*` | proxy → marketData | Redirige vers le service taux de change (:3003) |
| `/wallet-app/*` | static (PWA) | Sert la PWA wallet (dossier `Xcannes-/public/wallet-app/`) |

---

## Le stockage (où sont rangées les données)

| Système | Ce qui y est stocké | Durée |
|---------|---------------------|-------|
| **Keychain/Keystore** (téléphone) | Le seed (clé secrète) | Permanent (jusqu'à suppression par l'utilisateur) |
| **Blockchain XRPL** | Toutes les transactions, mémos, soldes | Permanent (pour toujours) |
| **MongoDB** (base `xcannes_dex`) | Taux de change Fawaz | Permanent (mis à jour toutes les 12h) |
| **MongoDB** (base `xcannes_wallet`) | Données wallet serveur (statements, reconciliation) | Permanent |
| **MongoDB** (collections MoonPay) | Historique achats/ventes MoonPay (via `moonpay-service`, connecté au même URI Mongo) | Permanent |
| **Redis** | Challenges relay, cache, messages entre services | Temporaire (5 min pour les challenges, quelques secondes pour le cache) |
| **sessionStorage** (navigateur) | Adresse du wallet connecté | Le temps de la session |

---

## Les fichiers de configuration

| Fichier | Rôle |
|---------|------|
| `ecosystem.config.js` | Définit les 7 programmes à lancer en production (PM2), dont le frontend Next (`Xcannes-/`) |
| `ecosystem.dev.config.js` | Version développement (seulement le frontend) |
| `.env` (non versionné) | Toutes les clés secrètes et URLs de connexion |
| `config/` | Configuration partagée du serveur |
| `Xcannes-/next.config.js` | Configuration du site web Next.js |
| `moonpay-service/config/moonpay.config.js` | Configuration MoonPay |
| `topper-service/config/topper.config.js` | Configuration Topper (Uphold) |

---

## Inventaire complet des fichiers

### ⚙️ Services serveur (`services/`)

| Fichier | Description |
|---------|-------------|
| `apiServer.js` | Serveur Express principal (port 3001) qui monte toutes les routes wallet, le relay, et le proxy vers le service de taux de change. |
| `websocketEnhanced.js` | Serveur WebSocket (port 3002) qui pousse en temps réel les transactions XRPL et les événements relay vers les navigateurs connectés. |
| `marketDataAPI.js` | Micro-serveur HTTP (port 3003) qui sert les taux de change fiat stockés en MongoDB, avec cache en mémoire et filtrage des devises exclues. |
| `fawazForexFeed.js` | Worker qui récupère les taux de change fiat (USD/XXX) depuis l'API gratuite Fawaz toutes les 12 heures et les stocke dans MongoDB. |
| `xrplClient.js` | Gère les connexions au réseau XRPL : un client persistant pour le streaming et un pool de clients pour les requêtes ponctuelles. |
| `xrplPayments.js` | Fonctions utilitaires pour parser les montants et dates XRPL (drops → XRP, horodatages XRPL → JavaScript, extraction du montant livré). |
| `walletCurrencyLines.js` | Calcule les soldes RLUSD à partir des trust lines XRPL, les résumés par devise, et la réconciliation entre solde on-chain et allocations. |
| `walletOnchainReplay.js` | Décode les mémos Xcannes (hex, JSON, zlib) depuis les transactions XRPL et reconstitue l'historique complet des mouvements du wallet. |
| `walletStatement.js` | Construit les relevés de compte par devise avec soldes courants (running balances) à partir des mouvements du replay on-chain. |
| `walletRelay/walletRelayRouter.js` | Routeur Express qui gère le protocole relay (challenge QR, connexion mobile, soumission de transactions signées) sans jamais voir le seed. |
| `xrplDexQuote.js` | Calcul de quote indicatif RLUSD↔XRP sur le DEX XRPL (simulation à partir du carnet d'ordres). |
| `xrplRlusdXrpBook.js` | Récupération du carnet d'ordres RLUSD/XRP (offers) sur XRPL. |
| `xrplSwapExecution.js` | Construction d'une transaction `OfferCreate` (IOC) RLUSD↔XRP avec slippage et `LastLedgerSequence`. |

### 🛤️ Routes serveur (`services/routes/`)

| Fichier | Description |
|---------|-------------|
| `walletRoutes.js` | Routes Express pour les endpoints `/wallet/balance`, `/wallet/label` et `/wallet/statement`. |
| `convertRoutes.js` | Route Express pour le endpoint `POST /wallet/convert` qui prépare une conversion entre devises. |
| `currencyLinesRoutes.js` | Routes Express pour les endpoints `GET` et `POST /wallet/currency-lines` (lecture et modification des lignes de devises). |
| `activationRoutes.js` | Route Express pour `POST /wallet/prepare-activation` qui gère les 3 cas d'activation (TrustSet, label, déjà configuré). |
| `walletConstants.js` | Constantes partagées (issuer RLUSD, tag MoonPay, durée d'historique) et helper `resolveIntEnv` pour les variables d'environnement. |
| `walletDbHelpers.js` | Fonction de validation du format d'adresse XRPL côté serveur (format uniquement, pas de preuve de propriété). |
| `walletHelpers.js` | Module hub qui ré-exporte les fonctions de `walletConstants`, `walletRateLimiters`, `walletDbHelpers` et `walletReplayHelpers` pour rétro-compatibilité. |
| `walletRateLimiters.js` | Fabrique de middlewares de rate-limiting par IP pour les routes wallet, avec fenêtres et seuils configurables par variable d'environnement. |
| `walletReplayHelpers.js` | Fonctions de parsing des transactions XRPL, collecte des mémos RLUSD, et construction des payloads de replay on-chain et de relevé. |
| `xrplQuoteRoutes.js` | Route `GET /wallet/rlusd-xrp-quote` (quote indicatif RLUSD↔XRP). |
| `xrplSwapRoutes.js` | Route `POST /wallet/xrpl-swap/prepare` (prépare un swap RLUSD↔XRP via OfferCreate IOC). |
| `walletTrustlines.js` | Helpers de trustlines (ex: détecter la trustline RLUSD d'un compte) utilisés par `xrplSwapRoutes`. |

### 🔧 Utilitaires (`utils/`)

| Fichier | Description |
|---------|-------------|
| `async.js` | Exporte une fonction `sleep(ms)` qui met en pause l'exécution pendant la durée indiquée. |
| `cacheClient.js` | Client Redis partagé avec fallback en mémoire, pub/sub, et journalisation optionnelle de la latence. |
| `currency.js` | Normalise les codes devises XRPL (trim, uppercase, décodage hex 40 caractères) et définit les ensembles d'actifs acceptés (`XRPL_ASSET_CODES`, `ACCEPTED_CURRENCIES`). |
| `fawazExcludedCurrencies.js` | Liste des devises exclues du flux Fawaz (devises retirées comme HRK, cryptos comme SOL) sous forme de `Set`. |
| `memoMetrics.js` | Compteurs en mémoire pour les métriques des mémos Xcannes, avec journalisation périodique configurable. |
| `mongoClient.js` | Singleton MongoDB qui gère la connexion, le retry, et expose deux bases (`xcannes_dex` et `xcannes_wallet`). |
| `originPolicy.js` | Construit et vérifie les politiques d'origine CORS pour les services, avec support des origines locales en développement. |
| `xcannesMemoSchemas.js` | Définit le format compact v2 des mémos Xcannes on-chain (builders, parsers, validation) pour les types wallet_label, conversion, payreq, moonpay, simpleswap, reconcile, address_book. |
| `xrplHelpers.js` | Expose `isValidXrplAddress()` qui vérifie qu'une chaîne est une adresse XRPL classique valide (base58check). |

### 📱 Application mobile (`xcannes-wallet-native/`)

| Fichier | Description |
|---------|-------------|
| `App.js` | Point d'entrée React Native qui lance le navigateur principal et désactive les logs console en production. |
| `src/navigation/AppNavigator.js` | Stack navigator React Navigation qui définit l'enchaînement des 7 écrans du wallet (accueil → scanner → réglages). |
| `src/screens/WelcomeScreen.js` | Écran d'accueil qui propose de créer un nouveau wallet ou d'en importer un existant. |
| `src/screens/CreateWalletScreen.js` | Écran de création de wallet : génère un seed, le chiffre avec Face ID et le stocke dans le Keychain. |
| `src/screens/BackupScreen.js` | Écran de sauvegarde qui affiche le seed et demande la confirmation des 4 derniers caractères avant de continuer. |
| `src/screens/ImportScreen.js` | Écran d'importation de wallet supportant 4 formats : seed classique, BIP39, RFC1751, et Secret Numbers (Xaman). |
| `src/screens/UnlockScreen.js` | Écran de déverrouillage biométrique avec sélecteur multi-wallet et chargement de l'URL relay depuis les réglages. |
| `src/screens/ScannerScreen.js` | Écran de scan QR qui utilise la caméra pour lire les challenges relay, signer et soumettre les transactions. |
| `src/screens/SettingsScreen.js` | Écran de réglages pour configurer l'URL du serveur relay, gérer les wallets (supprimer) et tester la connexion. |
| `src/services/biometricService.js` | Service natif Face ID / Touch ID via `react-native-biometrics` pour vérifier la disponibilité, créer des clés et authentifier. |
| `src/services/keychainService.js` | Service de stockage sécurisé des seeds dans le Keychain iOS / Keystore Android, protégé par biométrie au niveau OS. |
| `src/services/relayService.js` | Client HTTP pour communiquer avec le serveur relay (récupérer un challenge, soumettre une connexion ou une transaction signée). |
| `src/services/settingsService.js` | Stockage persistant des réglages utilisateur (URL relay) dans le Keychain via `react-native-keychain`. |
| `src/services/walletService.js` | Gestion des wallets XRPL côté mobile : génération, import (seed/BIP39/RFC1751/SecretNumbers), signature de transactions — le seed ne quitte jamais l'appareil. |

### 🌙 Service MoonPay (`moonpay-service/`)

| Fichier | Description |
|---------|-------------|
| `server.js` | Serveur Express (port 3010) qui monte les routes MoonPay avec Helmet, CORS, rate limiting et connexion MongoDB. |
| `config/moonpay.config.js` | Configuration centralisée du service MoonPay (clés API, URLs sandbox/production, CORS, logging). |
| `controllers/buyController.js` | Contrôleur qui génère les URLs du widget MoonPay (achat/vente), liste les devises fiat et l'historique des transactions. |
| `controllers/webhookController.js` | Contrôleur qui reçoit et valide les webhooks MoonPay (signature HMAC), normalise les transactions et les enregistre en base. |
| `routes/buy.routes.js` | Définition des routes achat/vente MoonPay : génération d'URL widget, liste des devises fiat, historique par wallet. |
| `routes/webhook.routes.js` | Routes webhook MoonPay avec authentification admin par token (comparaison timing-safe) et vérification de signature. |
| `services/moonpayClient.js` | Client centralisé pour l'API MoonPay : signature des URLs, envoi des requêtes, vérification des webhooks. |
| `utils/errorHandler.js` | Classe d'erreur personnalisée et middleware Express de gestion centralisée des erreurs pour le service MoonPay. |
| `utils/logger.js` | Logger Winston configuré avec horodatage, rotation de fichiers et format JSON pour le service MoonPay. |
| `utils/moonpayTransactionNormalization.js` | Fonctions de normalisation des transactions MoonPay (achat et vente) avec validation des montants et codes devises. |

### 🟣 Service Topper (`topper-service/`)

| Fichier | Description |
|---------|-------------|
| `server.js` | Serveur Express (port 3020) qui expose des endpoints Topper (génération d'URL widget + webhook). Service essentiellement stateless (logs + vérification signature). |
| `config/topper.config.js` | Configuration centralisée Topper (clés, widgets on/off-ramp, CORS, environnement sandbox/production, webhooks). |
| `controllers/rampController.js` | Contrôleur de génération d'URL Topper (buy/sell) avec paramètres (continue URL, assets, widgets). |
| `controllers/webhookController.js` | Réception/validation des webhooks (JWS), idempotence best-effort en mémoire et acknowledgement. |
| `services/topperClient.js` | Client Topper : construit/signature JWT bootstrap token et génère l'URL widget. |
| `routes/ramp.routes.js` | Routes `/api/buy/generate-url` et `/api/sell/generate-url`. |
| `routes/webhook.routes.js` | Route webhook `/api/webhook`. |

### 🧪 Tests (`tests/`)

| Fichier | Description |
|---------|-------------|
| `activationRoutes.test.js` | Teste les 3 scénarios d'activation wallet (TrustSet, finalisation label, déjà configuré) et le parsing du mémo de self-payment. |
| `decodeXrplCurrencyHex.test.js` | Teste le décodage des codes devises XRPL encodés en hexadécimal 40 caractères vers des chaînes lisibles. |
| `fawazExcludedCurrencies.test.js` | Teste que les ensembles de devises exclues du flux Fawaz sont correctement définis et cohérents (majuscules/minuscules). |
| `memoMetrics.test.js` | Teste les compteurs de métriques des mémos (incrémentation, snapshot, export). |
| `memoSchemaSync.test.js` | Vérifie que les constantes des schémas de mémos sont identiques entre le backend et le frontend (synchronisation). |
| `memoZlibEncoding.test.js` | Teste l'encodage/décodage zlib des mémos Xcannes, la rétro-compatibilité JSON legacy, et le gain de compression. |
| `normalizeCurrencyCode.test.js` | Teste la normalisation des codes devises (trim, uppercase, décodage hex) et les ensembles `XRPL_ASSET_CODES` / `ACCEPTED_CURRENCIES`. |
| `originPolicy.test.js` | Teste la construction et la vérification des politiques d'origine CORS (création, allowlisting, origines locales). |
| `walletConstants.test.js` | Teste les constantes wallet (`RLUSD_ISSUER`, `WALLET_HISTORY_MONTHS`) et la fonction `resolveIntEnv`. |
| `walletCurrencyLines.test.js` | Teste l'extraction du solde RLUSD depuis les trust lines et le calcul des résumés par ligne de devise. |
| `walletDbHelpers.test.js` | Teste la validation du format d'adresse XRPL côté serveur (adresses valides, invalides, manquantes). |
| `walletOnchainReplay.test.js` | Teste le décodage des mémos Xcannes depuis les transactions XRPL et la reconstitution de l'historique wallet. |
| `walletRateLimiters.test.js` | Teste le middleware de rate-limiting par IP (fenêtre glissante, dépassement de seuil, reset). |
| `walletReconciliation.test.js` | Teste la détection de déficit, le calcul des opérations de réconciliation et la logique complète de réconciliation. |
| `walletRelayRouter.test.js` | Teste le cycle de vie complet du relay (challenge, connexion, soumission, polling, autofill, edge cases) via supertest. |
| `walletReplayHelpers.test.js` | Teste les fonctions utilitaires pures de replay (`computeDateMonthsAgo`, `parseBooleanParam`, `buildStatementMonths`). |
| `walletStatement.test.js` | Teste la construction des relevés de compte par devise avec running balances et exclusion des opérations système. |
| `moonpayTransactionNormalization.test.js` | Teste la normalisation des transactions MoonPay (achat/vente) et les validations associées. |
| `xcannesMemoSchemas.test.js` | Teste les builders et parsers de mémos v2 (incluant simpleswap et address_book) et la validation. |
| `xrplDexQuote.test.js` | Teste la simulation de quote RLUSD↔XRP à partir d'offers XRPL (cas simples + arrondis). |
| `xrplSwapExecution.test.js` | Teste la construction de la transaction `OfferCreate` (IOC) RLUSD↔XRP avec slippage et contraintes. |
| `xrplHelpers.test.js` | Teste la fonction `isValidXrplAddress` avec des adresses XRPL valides et invalides. |
| `xrplPayments.test.js` | Teste les fonctions de parsing des paiements XRPL (`xrplDateToJsDate`, `parsePaymentForAddress`, `shouldTrackPayment`). |
