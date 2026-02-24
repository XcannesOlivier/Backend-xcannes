# Audit du Wallet Réel — XCANNES DEX

> Date : 23 février 2026

---

## Comment ça marche (simplement)

### Le principe de base

Le wallet ne stocke **rien** dans une base de données classique. Tout repose sur la **blockchain XRPL** (le réseau Ripple). Quand un utilisateur fait une action (convertir des devises, envoyer de l'argent…), une **transaction XRPL** est envoyée avec un petit mémo attaché qui décrit l'opération. Pour reconstituer l'état du wallet (soldes, devises actives, etc.), le système **rejoue** toutes les transactions passées — comme relire un journal comptable depuis le début.

### Les étapes pour un utilisateur

1. **Connexion** — L'utilisateur scanne un QR code avec l'app Xaman (ex-XUMM) sur son téléphone. Le serveur vérifie la signature.
2. **Activation** — Le wallet doit avoir au moins 1 XRP (réserve XRPL) + une "trustline" RLUSD (un accord pour recevoir du stablecoin RLUSD).
3. **Nommer son wallet + devise par défaut** — Lors de l'activation de la trustline RLUSD, un formulaire demande le nom du wallet et (optionnellement) une devise par défaut. Ces infos sont stockées dans un mémo `wallet_label` attaché directement à la transaction TrustSet. Le nommage est **gratuit** (plus de paiement RLUSD). Si la trustline a été activée en dehors de XCANNES, un fallback permet de nommer via un self-payment de 1 drop XRP.
4. **Activer des devises** — L'utilisateur sélectionne une devise (EUR, USD, GBP…) dans l'interface. Cette sélection est éphémère : rien n'est enregistré en blockchain. La devise ne devient une "ligne active" que si l'utilisateur effectue une conversion vers cette devise. Ce sont des lignes virtuelles : l'argent réel reste en RLUSD sur la blockchain.
5. **Convertir** — Ex. 100 EUR → USD. Le système prend le taux de change Forex en temps réel, applique 1% de frais fixe, et enregistre le mouvement dans un mémo XRPL (contenant la devise base et la devise quote). L'argent RLUSD des frais part vers le wallet XCANNES. C'est cette transaction qui fait apparaître la devise dans les lignes actives : au prochain replay, le mémo contient le code devise, le système alloue du RLUSD sur la ligne et l'active automatiquement.
6. **Envoyer / Recevoir** — Paiements RLUSD entre wallets, avec QR code ou adresse directe.
7. **Acheter / Vendre du fiat** — Via MoonPay (service externe). L'utilisateur achète du XRP ou RLUSD avec sa carte bancaire, ou vend pour récupérer des euros.
8. **Relevés** — Tout est recalculé à la volée depuis la blockchain. Export possible en CSV ou PDF avec hash de vérification.

### Architecture simplifiée

```
Téléphone (Xaman)  ←→  Frontend Next.js  ←→  API Express  ←→  Blockchain XRPL
                                              ↕
                                         MoonPay (achat/vente fiat)
```

---

## Ce qui fonctionne bien

| Fonctionnalité | Statut |
|---|---|
| Connexion / Déconnexion via Xaman | ✅ OK |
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

| # | Sujet | Détail |
|---|---|---|
| 1 | **Déconnexion incomplète** | Le frontend supprime la session locale mais **n'appelle pas** le backend `POST /wallet/session/disconnect`. La session backend reste ouverte jusqu'à expiration (1h). |
| 2 | **Validation d'adresse XRPL faible** | Vérifie juste « commence par 'r' et ≥ 25 caractères ». Pas de vérification checksum base58 → une adresse invalide peut passer. |
| 3 | **Erreurs de replay silencieuses** | `warmFullReplay()` avale les erreurs (`catch(() => {})`) en mode non-debug. Si le préchauffage échoue, l'utilisateur ne le sait pas. |
| 4 | **MoonPay en mode sandbox par défaut** | La config MoonPay est `sandbox` par défaut. Il faut vérifier que la production utilise bien `MOONPAY_ENVIRONMENT=production`. |

### Fonctionnalités manquantes documentées

| # | Sujet | Détail |
|---|---|---|
| 5 | **Notifications MoonPay temps réel** | Les webhooks MoonPay sont stockés en DB mais **pas poussés** à l'utilisateur via WebSocket. L'utilisateur doit rafraîchir. |
| 6 | **Blocage UI si wallet non activé** | La doc souhaite bloquer **tout** sauf achat/vente fiat tant que le wallet n'a pas de XRP + trustline + nom. C'est partiellement en place. |
| 7 | **Passage au WebSocket XUMM** | Actuellement le frontend fait du polling toutes les 2 secondes (150 fois = 5 min) pour vérifier si l'utilisateur a signé. Un passage au WebSocket XUMM supprimerait ce polling. |
| 8 | **CSP en mode bloquant** | La Content Security Policy est en `report-only`. Le passage en mode bloquant est prévu pour sécuriser contre les injections. |
| 9 | **Fermeture auto quand session expire** | Quand le backend expire la session (après 1h), le frontend ne le détecte pas et ne déconnecte pas proprement l'utilisateur. |
| 10 | **Blocage si nom manquant** | Buy/Sell devrait rester accessible même sans nom, mais les autres actions devraient être bloquées. Pas entièrement implémenté. |

### Tests manquants

| # | Sujet |
|---|---|
| 12 | **Routes API wallet** — aucun test d'intégration pour `/wallet/*` |
| 13 | **Client XRPL** — aucun test (reconnexion, retry, queue, rate-limit) |
| 14 | **walletCurrencyLines** — aucun test (extraction solde RLUSD, invariants) |
| 15 | **walletStatement** — 1 seul test, manque running balance, delta, pagination |
| 16 | **MoonPay** — aucun test (signature webhook, génération URL) |
| 17 | **Frontend wallet** — aucun test (hooks, contexte Xumm, composants) |

### Améliorations souhaitables

| # | Sujet | Détail |
|---|---|---|
| 18 | **Frais de conversion configurables** | Actuellement fixé à 1% en dur dans le code. Pas modifiable sans déployer. |
| 19 | **Limite de replay** | Plafond à 60 000 transactions / 300 pages. Peut être insuffisant pour des wallets très actifs à long terme. |
| 20 | **Fenêtre historique fixe (13 mois)** | Non configurable. |
| 21 | **Wallet XCANNES non configuré** | `"wallets": []` dans `config/settings.json` — les wallets d'entreprise doivent venir de `.env`. |

---

## Fichiers concernés (référence)

### Backend

| Fichier | Rôle |
|---|---|
| `services/apiServer.js` | Serveur Express, toutes les routes wallet + XUMM |
| `services/xrplClient.js` | Client XRPL WebSocket, rate-limit, queue, pool multi-serveur |
| `services/xrplPayments.js` | Parsing de transactions Payment XRPL, filtrage XRP/RLUSD |
| `services/walletCurrencyLines.js` | Extraction solde RLUSD, calcul invariants |
| `services/walletOnchainReplay.js` | Moteur de replay — reconstruit label, lines, allocations depuis memos |
| `services/walletStatement.js` | Running balances, delta, catégories |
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
| `Xcannes-/src/context/XummContext.js` | Provider React : connect, disconnect, signTransaction, polling, balance |
| `Xcannes-/src/components/wallet/WalletDashboard.jsx` | Dashboard principal du wallet réel |
| `Xcannes-/src/utils/xrplMemo.js` | Builders de memos côté front, encodage hex |
| `Xcannes-/src/utils/walletSpread.js` | Calcul frais de conversion (1% fixe) |
| `Xcannes-/src/utils/statementExport.js` | Export CSV/PDF, hash SHA-256 |
| `Xcannes-/src/lib/walletStatementCache.js` | Cache localStorage (TTL 60s, max 25 entrées) |

### Tests

| Fichier | Couverture |
|---|---|
| `tests/walletOnchainReplay.test.js` | Bonne (~20 tests) |
| `tests/walletStatement.test.js` | Faible (1 test) |
| `tests/xcannesMemoSchemas.test.js` | Tests des schémas |

---

## Résumé

Le cœur du wallet réel est **solide et bien architecturé** : tout est on-chain, la sécurité est correcte, les invariants sont vérifiés. Les points critiques restants sont :

- **La déconnexion incomplète** (#1)
- **Les notifications MoonPay absentes** (#6)
- **Le passage du polling au WebSocket XUMM** (#8)
- **Le manque important de tests** (#12-17)
