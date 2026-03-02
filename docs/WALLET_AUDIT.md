# Audit du Wallet Réel — XCANNES DEX

> Date initiale : 23 février 2026
> Dernière mise à jour : 2 mars 2026 (croisement avec audit complet, voir `docs/AUDIT.md`)

---

## Comment ça marche (simplement)

### Le principe de base

Le wallet ne stocke **rien** dans une base de données classique. Tout repose sur la **blockchain XRPL** (le réseau Ripple). Quand un utilisateur fait une action (convertir des devises, envoyer de l'argent…), une **transaction XRPL** est envoyée avec un petit mémo attaché qui décrit l'opération. Pour reconstituer l'état du wallet (soldes, devises actives, etc.), le système **rejoue** toutes les transactions passées — comme relire un journal comptable depuis le début.

### Les étapes pour un utilisateur

1. **Connexion** — L'utilisateur se connecte via le Xcannes Wallet (PWA embarqué ou app native). Le desktop affiche un QR code ; le mobile scanne, authentifie par biométrie et signe un challenge. Le serveur vérifie la signature XRPL.
2. **Activation** — Le wallet doit avoir au moins 1 XRP (réserve XRPL) + une "trustline" RLUSD (un accord pour recevoir du stablecoin RLUSD).
3. **Nommer son wallet + devise par défaut** — Lors de l'activation de la trustline RLUSD, un formulaire demande le nom du wallet et (optionnellement) une devise par défaut. Ces infos sont stockées dans un mémo `wallet_label` attaché directement à la transaction TrustSet. Le nommage est **gratuit** (plus de paiement RLUSD). Si la trustline a été activée en dehors de XCANNES, un fallback permet de nommer via un self-payment de 1 drop XRP.
4. **Activer des devises** — L'utilisateur sélectionne une devise (EUR, USD, GBP…) dans l'interface. Cette sélection est éphémère : rien n'est enregistré en blockchain. La devise ne devient une "ligne active" que si l'utilisateur effectue une conversion vers cette devise. Ce sont des lignes virtuelles : l'argent réel reste en RLUSD sur la blockchain.
5. **Convertir** — Ex. 100 EUR → USD. Le système prend le taux de change Forex en temps réel, applique 1% de frais fixe, et enregistre le mouvement dans un mémo XRPL (contenant la devise base et la devise quote). L'argent RLUSD des frais part vers le wallet XCANNES. C'est cette transaction qui fait apparaître la devise dans les lignes actives : au prochain replay, le mémo contient le code devise, le système alloue du RLUSD sur la ligne et l'active automatiquement.
6. **Envoyer / Recevoir** — Paiements RLUSD entre wallets, avec QR code ou adresse directe.
7. **Acheter / Vendre du fiat** — Via MoonPay (service externe). L'utilisateur achète du XRP ou RLUSD avec sa carte bancaire, ou vend pour récupérer des euros.
8. **Relevés** — Tout est recalculé à la volée depuis la blockchain. Export possible en CSV ou PDF avec hash de vérification.

### Architecture simplifiée

```
Mobile (PWA / Native)  ←→  QR Relay  ←→  Frontend Next.js  ←→  API Express  ←→  Blockchain XRPL
                                                                     ↕
                                                                MoonPay (achat/vente fiat)
```

> Note : la connexion et la signature passent par un **wallet-relay** (QR code + challenge/response).
> Le mobile signe localement (zero-knowledge). Le desktop ne voit jamais le seed.

---

## Ce qui fonctionne bien

| Fonctionnalité | Statut |
|---|---|
| Connexion / Déconnexion via QR relay (Xcannes Wallet) | ✅ OK |
| Activation wallet + trustline RLUSD | ✅ OK |
| Nommage du wallet (gratuit, via TrustSet ou fallback 1-drop) | ✅ OK |
| Ouvrir une ligne de devise (permanente) | ✅ OK |
| Conversion entre devises (EUR, USD…) | ✅ OK |
| Envoi / Réception de RLUSD | ✅ OK |
| Demande de paiement (QR avec montant) | ✅ OK |
| Achat fiat via MoonPay | ✅ OK |
| Vente fiat via MoonPay | ✅ OK |
| Relevé global + par devise | ✅ OK |
| Export CSV / PDF | ✅ OK |
| Réconciliation (si RLUSD dépensé ailleurs) | ✅ OK |
| Sécurité sessions (hash, timing-safe, TTL) | ✅ OK |
| Invariant on-chain (soldes alloués ≤ RLUSD réel) | ✅ OK |

---

## Ce qui reste à faire

### Bugs / Problèmes à corriger

| # | Sujet | Détail | Statut (mars 2026) |
|---|---|---|---|
| 1 | **Déconnexion incomplète** | Le frontend supprime la session locale mais **n'appelle pas** le backend `POST /wallet/session/disconnect`. La session backend reste ouverte jusqu'à expiration (1h). | ⚠️ **Toujours ouvert** — confirmé par l'audit du 2 mars |
| 2 | **Validation d'adresse XRPL faible** | Vérifie juste « commence par 'r' et ≥ 25 caractères ». Pas de vérification checksum base58 → une adresse invalide peut passer. | ⚠️ Ouvert — validation incohérente entre endpoints (`/balance` vs autres) |
| 3 | **Erreurs de replay silencieuses** | `warmFullReplay()` avale les erreurs (`catch(() => {})`) en mode non-debug. Si le préchauffage échoue, l'utilisateur ne le sait pas. | ⚠️ Ouvert |
| 4 | **MoonPay en mode sandbox par défaut** | La config MoonPay est `sandbox` par défaut. Il faut vérifier que la production utilise bien `MOONPAY_ENVIRONMENT=production`. | ⚠️ À vérifier |

### Nouvelles vulnérabilités (audit mars 2026)

| # | Sévérité | Sujet | Détail |
|---|---|---|---|
| 22 | **CRITIQUE** | **`requireWalletOwner` non sécurisé** | La fonction ne fait qu'une validation de format d'adresse — pas de vérification cryptographique de propriété. Tout utilisateur connaissant une adresse XRPL peut accéder aux endpoints wallet. |
| 23 | **CRITIQUE** | **IP de prod en dur dans le code** | `149.28.238.173` apparaît dans `ecosystem.config.js` et `moonpay-service/config/moonpay.config.js`. À remplacer par variables d'environnement. |
| 24 | **CRITIQUE** | **Seed affiché sans protection screenshot** | `BackupScreen.js` affiche le seed en clair avec `selectable` — pas de `FLAG_SECURE` (Android) ni protection iOS. |
| 25 | **CRITIQUE** | **WelcomeScreen ne redirige pas vers Unlock** | Si un wallet existe déjà, l'app mobile renvoie sur l'écran de premier lancement au lieu de l'écran de déverrouillage. |
| 26 | **CRITIQUE** | **Auto-lock timer ne se reset jamais** | `resetInactivityTimer` n'est connecté à aucun événement d'interaction. Lock après 5 min même si actif. |
| 27 | **HAUTE** | **Pas de `helmet` sur l'API principale** | `services/apiServer.js` n'utilise pas `helmet` (contrairement à moonpay-service). |
| 28 | **HAUTE** | **Pas de rate limiting wallet-relay** | `/challenge`, `/connect`, `/submit` sans rate limiter — DoS possible. |
| 29 | **HAUTE** | **CSP `unsafe-inline` + `unsafe-eval`** | `script-src` dans `next.config.js` contient `unsafe-inline` et `unsafe-eval`. |
| 30 | **HAUTE** | **Session token inutilisé** | Aucune route wallet (`/balance`, `/statement`, etc.) ne vérifie le `sessionToken`. |
| 31 | **HAUTE** | **Double Face ID au sign** | `promptBiometric()` puis `getSeedFromKeychain()` déclenchent chacun un Face ID consécutivement. |
| 32 | **HAUTE** | **Changement biométrie = wallets perdus** | `BIOMETRY_CURRENT_SET` invalide les clés si l'utilisateur modifie Face ID/Touch ID. Aucun avertissement. |
| 33 | **MOYENNE** | **Token admin MoonPay — timing attack** | Comparaison `===` au lieu de `crypto.timingSafeEqual` dans `webhook.routes.js`. |
| 34 | **MOYENNE** | **Challenges en mémoire uniquement** | Restart PM2 = perte de tous les challenges en cours. |
| 35 | **MOYENNE** | **`postMessage(msg, "*")`** | `PwaEmbeddedContext` envoie des messages sans `targetOrigin` explicite. |
| 36 | **MOYENNE** | **Pas de jailbreak/root detection** | L'app mobile ne détecte pas les appareils compromis. |

### Nouvelles fuites mémoire (audit mars 2026)

| # | Sévérité | Détail |
|---|---|---|
| 37 | **CRITIQUE** | `websocketEnhanced.js` : `eodSummaryInterval` (setInterval 1s) jamais clearé au shutdown |
| 38 | **CRITIQUE** | `tickerReader.js` : `setInterval` sans référence ni shutdown handler |
| 39 | **CRITIQUE** | `walletRelayRouter.js` : `setInterval` de cleanup sans `clearInterval` |
| 40 | **MAJEUR** | `marketDataHelpers.js` : Set `_unknownPairsLogged` sans limite — DoS mémoire possible |
| 41 | **MAJEUR** | `walletHelpers.js` : Maps de rate-limiting avec nettoyage lazy uniquement |

### Fonctionnalités manquantes documentées

| # | Sujet | Détail | Statut (mars 2026) |
|---|---|---|---|
| 5 | **Notifications MoonPay temps réel** | Les webhooks MoonPay sont stockés en DB mais **pas poussés** à l'utilisateur via WebSocket. L'utilisateur doit rafraîchir. | ⚠️ **Toujours absent** |
| 6 | **Blocage UI si wallet non activé** | La doc souhaite bloquer **tout** sauf achat/vente fiat tant que le wallet n'a pas de XRP + trustline + nom. C'est partiellement en place. | ⚠️ Partiel |
| 7 | **Optimisation auth temps réel** | Actuellement le frontend fait du polling toutes les 2 secondes (150 fois = 5 min) pour vérifier la session. Un passage au WebSocket supprimerait ce polling. | ⚠️ Ouvert |
| 8 | **CSP en mode bloquant** | La Content Security Policy est en `report-only`. Le passage en mode bloquant est prévu pour sécuriser contre les injections. | ⚠️ **Toujours en report-only** + `unsafe-inline`/`unsafe-eval` |
| 9 | **Fermeture auto quand session expire** | Quand le backend expire la session (après 1h), le frontend ne le détecte pas et ne déconnecte pas proprement l'utilisateur. | ⚠️ Ouvert |
| 10 | **Blocage si nom manquant** | Buy/Sell devrait rester accessible même sans nom, mais les autres actions devraient être bloquées. Pas entièrement implémenté. | ⚠️ Partiel |
| 42 | **Historique MoonPay invisible** | Les endpoints API `/transactions` existent côté backend, mais **aucun composant frontend ne les consomme**. L'utilisateur ne voit pas ses achats passés. | 🆕 Nouveau (mars 2026) |
| 43 | **Deep-link retour MoonPay** | `?buy=success` / `?sell=success` dans l'URL de retour ne déclenchent rien sur `/wallet`. | 🆕 Nouveau |
| 44 | **Signature challenge non vérifiée** | Dans `/connect`, la signature du challenge n'est pas vérifiée côté serveur. | 🆕 Nouveau |

### Tests manquants

| # | Sujet | Statut (mars 2026) |
|---|---|---|
| 12 | **Routes API wallet** — aucun test d'intégration pour `/wallet/*` | ⚠️ Toujours 0 |
| 13 | **Client XRPL** — aucun test (reconnexion, retry, queue, rate-limit) | ⚠️ Toujours 0 |
| 14 | **walletCurrencyLines** — aucun test (extraction solde RLUSD, invariants) | ⚠️ Toujours 0 |
| 15 | **walletStatement** — 1 seul test, manque running balance, delta, pagination | ⚠️ Toujours 1 |
| 16 | **MoonPay** — aucun test (signature webhook, génération URL) | ⚠️ Toujours 0 |
| 17 | **Frontend wallet** — aucun test (hooks, contexte Wallet, composants) | ⚠️ Toujours 0 |
| 45 | **App mobile** — Jest configuré mais 0 fichier test | 🆕 Nouveau |
| 46 | **Aucun pipeline CI/CD** détecté | 🆕 Nouveau |

### Améliorations souhaitables

| # | Sujet | Détail | Statut (mars 2026) |
|---|---|---|---|
| 18 | **Frais de conversion configurables** | Actuellement fixé à 1% en dur dans le code. Pas modifiable sans déployer. | ⚠️ Ouvert |
| 19 | **Limite de replay** | Plafond à 60 000 transactions / 300 pages. Peut être insuffisant pour des wallets très actifs à long terme. | ⚠️ Ouvert |
| 20 | **Fenêtre historique fixe (13 mois)** | Non configurable. | ⚠️ Ouvert |
| 21 | **Wallet XCANNES non configuré** | `"wallets": []` dans `config/settings.json` — les wallets d'entreprise doivent venir de `.env`. | ⚠️ Ouvert |
| 47 | **`alert()` natifs partout** | Erreurs de connexion, conversion, envoi, MoonPay — tout utilise `alert()` au lieu de composants toast. Brise l'UX et n'est pas localisable (i18n). | 🆕 Nouveau |
| 48 | **Pas de "Remember me"** | `sessionStorage` = perdu dès fermeture d'onglet. L'utilisateur doit rescanner le QR à chaque visite. | 🆕 Nouveau |
| 49 | **God Component `index.jsx`** | 1 289 lignes, 22 `useState`, 15 `useEffect`. À refactorer en sous-composants. | 🆕 Nouveau |
| 50 | **Duplication code frontend** | `NativeWalletContext` et `PwaEmbeddedContext` ont ~60% de code dupliqué. 4 modals hero identiques (~320 lignes). | 🆕 Nouveau |

---

## Fichiers concernés (référence)

### Backend

| Fichier | Rôle |
|---|---|
| `services/apiServer.js` | Serveur Express, toutes les routes wallet + session auth |
| `services/xrplClient.js` | Client XRPL WebSocket, rate-limit, queue, pool multi-serveur |
| `services/xrplPayments.js` | Parsing de transactions Payment XRPL, filtrage XRP/RLUSD |
| `services/walletCurrencyLines.js` | Extraction solde RLUSD, calcul invariants |
| `services/walletOnchainReplay.js` | Moteur de replay — reconstruit label, lines, allocations depuis memos |
| `services/walletStatement.js` | Running balances, delta, catégories |
| `services/walletRelay/walletRelayRouter.js` | Wallet-relay : challenge, connect, submit (QR signing) |
| `utils/xcannesMemoSchemas.js` | Schémas centralisés des memos (validation + inférence de type) |
| `utils/xrplHelpers.js` | `parseAmount`, `calculatePrice`, `matchesPair` |
| `utils/memoMetrics.js` | Compteurs agrégés pour le monitoring des memos |

### MoonPay Service

| Fichier | Rôle |
|---|---|
| `moonpay-service/server.js` | Serveur Express dédié (port 3010) |
| `moonpay-service/controllers/buyController.js` | Génération URL widget Buy + Sell MoonPay |
| `moonpay-service/controllers/webhookController.js` | Réception & persistance des webhooks MoonPay |
| `moonpay-service/services/moonpayClient.js` | Client API MoonPay (HMAC signature, URL gen) |
| `moonpay-service/config/moonpay.config.js` | Config sandbox/production, tags 589/590 |

### Frontend

| Fichier | Rôle |
|---|---|
| `Xcannes-/src/context/WalletContext.js` | Provider React : connect, disconnect, signTransaction, balance |
| `Xcannes-/src/context/NativeWalletContext.js` | Contexte wallet pour QR relay natif |
| `Xcannes-/src/context/PwaEmbeddedContext.js` | Contexte wallet pour PWA embarqué |
| `Xcannes-/src/components/wallet/WalletDashboard.jsx` | Dashboard principal du wallet réel |
| `Xcannes-/src/utils/xrplMemo.js` | Builders de memos côté front, encodage hex |
| `Xcannes-/src/utils/walletSpread.js` | Calcul frais de conversion (1% fixe) |
| `Xcannes-/src/utils/statementExport.js` | Export CSV/PDF, hash SHA-256 |
| `Xcannes-/src/lib/walletStatementCache.js` | Cache localStorage (TTL 60s, max 25 entrées) |

### App mobile

| Fichier | Rôle |
|---|---|
| `xcannes-wallet-native/src/services/walletService.js` | Gestion seed, import multi-format, signature XRPL |
| `xcannes-wallet-native/src/services/keychainService.js` | Stockage sécurisé Keychain/Keystore + biométrie |
| `xcannes-wallet-native/src/screens/ScannerScreen.js` | Scanner QR, flow connect + sign |
| `xcannes-wallet-native/src/screens/WelcomeScreen.js` | Écran d'accueil (bug routing vers Unlock) |
| `xcannes-wallet-native/src/screens/BackupScreen.js` | Backup seed (manque protection screenshot) |

### Tests

| Fichier | Couverture | Mars 2026 |
|---|---|---|
| `tests/walletOnchainReplay.test.js` | Bonne (~22 tests) | ✅ Inchangé |
| `tests/walletStatement.test.js` | Faible (1 test) | ⚠️ À compléter |
| `tests/xcannesMemoSchemas.test.js` | Correcte (14 tests) | ✅ Inchangé |

---

## Résumé

Le cœur du wallet réel est **solide et bien architecturé** : tout est on-chain, la sécurité est correcte, les invariants sont vérifiés. Les points critiques restants sont :

**Critiques (mars 2026) :**
- **`requireWalletOwner` non sécurisé** (#22) — aucune preuve cryptographique de propriété
- **IP de prod en dur** (#23) — à externaliser dans `.env`
- **Seed sans protection screenshot** (#24, app mobile)
- **WelcomeScreen ne redirige pas vers Unlock** (#25, app mobile)
- **Auto-lock timer cassé** (#26, app mobile)
- **Fuites mémoire setInterval** (#37-39, backend)

**Haute priorité :**
- **La déconnexion incomplète** (#1)
- **Session token inutilisé** (#30) — endpoints wallet accessibles sans auth
- **Pas de rate limiting wallet-relay** (#28)
- **Les notifications MoonPay absentes** (#5)
- **Historique MoonPay invisible** (#42)
- **Le manque important de tests** (#12-17, #45-46)
- **`alert()` natifs à remplacer** (#47)

> Pour le détail complet de l'audit technique et UX, voir **`docs/AUDIT.md`** (2 mars 2026).
