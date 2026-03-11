# AUDIT MOONPAY — Système d'authentification session inutile

> **Date** : 10 mars 2026
> **Découvert lors de** : Investigation audit #23 (re-exports morts dans `walletHelpers.js`)
> **Verdict** : Système d'auth `requireWalletAuth` à supprimer — code mort, jamais fonctionnel, inutile pour le besoin

---

## Résumé

Le `moonpay-service` contient un système complet d'authentification par session (`requireWalletAuth`) qui :

1. **N'a jamais fonctionné** — le champ `sessionTokenHash` est lu depuis MongoDB mais **jamais écrit** par aucun code du projet
2. **Est inutile** — les routes qu'il protège (génération d'URL MoonPay) n'ont pas besoin d'authentification
3. **Bloque toutes les routes MoonPay** — retourne systématiquement `401 "No active wallet session"`
4. **Fait signer l'utilisateur pour rien** — le frontend demande une signature XRPL `SignIn` dont le résultat est envoyé puis rejeté

---

## Le flux actuel (cassé)

```
┌─────────────────────────────────────────────────────────────────────┐
│ 1. FRONTEND — L'utilisateur clique "Buy" ou "Sell"                 │
│                                                                     │
│    MoonPayBuyModal.jsx / MoonPaySellModal.jsx                      │
│    → requestWalletSignature()                                       │
│    → signTransaction({ TransactionType: "SignIn" })                │
│    → walletAuthToken = result.uuid || result.hash || "wallet-auth" │
│                                                                     │
│    L'utilisateur doit confirmer une signature (biométrie, QR, etc.)│
│    pour obtenir un token qui sera rejeté à l'étape 4.              │
├─────────────────────────────────────────────────────────────────────┤
│ 2. PROXY NEXT.JS — Le frontend envoie le token au proxy            │
│                                                                     │
│    /api/moonpay/generate-buy-url.js                                │
│    /api/moonpay/generate-sell-url.js                               │
│    → Forward walletAuthToken dans le body vers moonpay-service     │
├─────────────────────────────────────────────────────────────────────┤
│ 3. MOONPAY-SERVICE — Le middleware requireWalletAuth intercepte     │
│                                                                     │
│    buy.routes.js L49-98                                            │
│    → Extrait walletAuthToken du body/header/query                  │
│    → Lit sessionTokenHash depuis MongoDB wallet_addresses          │
│    → record.sessionTokenHash === undefined (jamais écrit)          │
│    → ❌ 401 "No active wallet session"                             │
│                                                                     │
│    La requête ne passe JAMAIS au contrôleur.                       │
├─────────────────────────────────────────────────────────────────────┤
│ 4. CONTRÔLEUR — Jamais atteint                                     │
│                                                                     │
│    buyController.generateBuyUrl()                                  │
│    → moonpayClient.generateBuyUrl()                                │
│    → Construit une URL https://buy.moonpay.com/?apiKey=...         │
│                                                                     │
│    Ce contrôleur ne fait que concaténer des paramètres dans une    │
│    URL. Aucune donnée sensible. MoonPay gère toute la sécurité     │
│    (KYC, paiement, identité) dans son propre widget.               │
└─────────────────────────────────────────────────────────────────────┘
```

---

## Le maillon manquant : personne n'écrit `sessionTokenHash`

### Preuve par grep

```bash
# Recherche exhaustive dans tout le projet
grep -rn "sessionTokenHash\|sessionTokenCreated" --include="*.js" --include="*.jsx" \
  | grep -v node_modules | grep -v .next/
```

**Résultat** : 5 occurrences, **toutes dans `buy.routes.js`**, et **toutes en lecture** :

| Ligne | Code | Type |
|-------|------|------|
| L67 | `projection: { sessionTokenHash: 1, sessionTokenCreatedAt: 1 }` | Lecture (findOne) |
| L70 | `if (!record?.sessionTokenHash)` | Lecture (vérification) |
| L77 | `record.sessionTokenCreatedAt` | Lecture (vérification TTL) |
| L78 | `new Date(record.sessionTokenCreatedAt).getTime()` | Lecture (parsing) |
| L87 | `matchSessionToken(token, record.sessionTokenHash)` | Lecture (comparaison) |

**Aucun `updateOne`, `insertOne`, `$set: { sessionTokenHash }` nulle part dans le code.**

### La fonction `touchWalletAddress` n'écrit pas le hash

La seule écriture dans la collection `wallet_addresses` est :

```js
// walletDbHelpers.js L64-69
await walletDb.collection(WALLET_ADDRESSES_COLLECTION).updateOne(
  { address },
  { $set: { address, lastSeenAt: now }, $setOnInsert: { createdAt: now } },
  { upsert: true }
);
```

Elle écrit uniquement `address`, `lastSeenAt`, `createdAt`. **Pas de `sessionTokenHash`.**

---

## Pourquoi c'est inutile (même si ça fonctionnait)

### Les routes protégées

| Route | Middleware | Ce qu'elle fait réellement | Auth nécessaire ? |
|-------|-----------|---------------------------|-------------------|
| `POST /buy/generate-url` | `requireWalletAuth` | Construit une URL `https://buy.moonpay.com/?apiKey=...&walletAddress=...` | **Non.** C'est un lien. MoonPay gère la sécurité. |
| `POST /sell/generate-url` | `requireWalletAuth` | Idem pour la vente | **Non.** |
| `GET /transactions/:walletAddress` | `requireWalletAuth` | Liste les transactions MoonPay depuis MongoDB | Voir analyse ci-dessous |
| `GET /transactions/details/:id` | `requireWalletAuth` + `ensureTransactionAccess` | Détail d'une transaction MoonPay | Voir analyse ci-dessous |
| `GET /transactions/stats/:walletAddress` | `requireWalletAuth` | Stats agrégées (totaux fiat, nombre d'achats) | Voir analyse ci-dessous |

### Analyse : les routes buy/sell URL

Le contrôleur `generateBuyUrl` :
1. Prend `walletAddress`, `currencyCode`, `baseCurrencyCode`, montants
2. Appelle `moonpayClient.generateBuyUrl()` qui construit une URL
3. Retourne `{ success: true, url: "https://buy.moonpay.com/..." }`

**C'est une concaténation de paramètres dans une URL.** L'adresse wallet est publique (visible sur le ledger XRPL). Le paramètre `apiKey` est une clé publique MoonPay. Il n'y a aucun risque à générer cette URL sans authentification.

MoonPay gère ensuite :
- Le KYC de l'utilisateur
- La vérification d'identité
- Le paiement par carte/virement
- La livraison du RLUSD à l'adresse wallet

### Analyse : les routes d'historique

Ces routes lisent la collection MongoDB `moonpay_transactions` qui contient des données **off-chain** :
- Montants fiat (EUR/USD payés)
- Statuts des transactions MoonPay
- Méthode de paiement
- Dates

**Ces données ne sont pas disponibles sur le ledger XRPL** — elles sont spécifiques à MoonPay.

**Cependant**, elles sont secondaires pour Xcannes : ce qui compte c'est le **solde RLUSD on-chain**, pas l'historique des achats fiat. Le solde RLUSD est lu directement depuis XRPL et ne dépend pas de ces routes.

**Décision** : Ces données ne justifient pas un système d'authentification complexe. Si un jour un historique fiat est souhaité, il suffit d'interroger l'API MoonPay directement côté frontend (MoonPay a son propre système d'auth utilisateur dans le widget).

---

## Inventaire complet du code à supprimer

### Backend — `moonpay-service/routes/buy.routes.js`

| Lignes | Code | Rôle |
|--------|------|------|
| L4 | `const crypto = require('crypto');` | Import pour hashSessionToken |
| L5 | `const mongoose = require('mongoose');` | Import pour accès MongoDB |
| L9 | `const WALLET_SESSION_TTL_MS = ...` | Config TTL session (1h par défaut) |
| L10 | `const WALLET_ADDRESSES_COLLECTION = 'wallet_addresses';` | Nom collection MongoDB |
| L11 | `const WALLET_DB_NAME = ...` | Nom BDD MongoDB |
| L13-15 | `function hashSessionToken(token)` | Hash SHA-256 du token |
| L17-26 | `function matchSessionToken(token, storedHash)` | Comparaison timing-safe |
| L28-35 | `function resolveWalletAuthToken(req)` | Extraction token du header/body/query |
| L37-44 | `function resolveWalletAddress(req)` | Extraction adresse (dupliquer dans controller) |
| L46-98 | `async function requireWalletAuth(req, res, next)` | Middleware auth complet |
| L100-129 | `async function ensureTransactionAccess(req, res, next)` | Vérif accès transaction |

**Routes à modifier** :

```js
// AVANT (bloqué — retourne toujours 401)
router.post('/buy/generate-url', requireWalletAuth, buyController.generateBuyUrl);
router.post('/sell/generate-url', requireWalletAuth, buyController.generateSellUrl);
router.get('/transactions/:walletAddress', requireWalletAuth, buyController.getTransactions);
router.get('/transactions/details/:transactionId', requireWalletAuth, ensureTransactionAccess, buyController.getTransactionDetails);
router.get('/transactions/stats/:walletAddress', requireWalletAuth, buyController.getTransactionStats);

// APRÈS (fonctionnel)
router.post('/buy/generate-url', buyController.generateBuyUrl);
router.post('/sell/generate-url', buyController.generateSellUrl);
router.get('/transactions/:walletAddress', buyController.getTransactions);
router.get('/transactions/details/:transactionId', buyController.getTransactionDetails);
router.get('/transactions/stats/:walletAddress', buyController.getTransactionStats);
```

### Frontend — `MoonPayBuyModal.jsx`

| Lignes | Code | Action |
|--------|------|--------|
| L69 | `const { signTransaction } = useWallet();` | Supprimer |
| L194-217 | `const requestWalletSignature = async () => { ... }` | Supprimer la fonction entière |
| L280 | `const walletAuthToken = await requestWalletSignature();` | Supprimer |
| L281 | `if (!walletAuthToken) return;` | Supprimer |
| L299 | `walletAuthToken,` dans le body du fetch | Supprimer |

### Frontend — `MoonPaySellModal.jsx`

| Lignes | Code | Action |
|--------|------|--------|
| L54 | `const { signTransaction } = useWallet();` | Supprimer |
| L242-265 | `const requestWalletSignature = async () => { ... }` | Supprimer la fonction entière |
| L330 | `const walletAuthToken = await requestWalletSignature();` | Supprimer |
| L331 | `if (!walletAuthToken) return;` | Supprimer |
| L345 | `walletAuthToken,` dans le body du fetch | Supprimer |

### Proxy Next.js — `generate-buy-url.js` et `generate-sell-url.js`

Supprimer `walletAuthToken` de la destructuration du body et du `JSON.stringify()` envoyé au moonpay-service.

### Collection MongoDB — `wallet_addresses`

Les champs suivants ne sont jamais écrits et ne seront plus lus :
- `sessionTokenHash`
- `sessionTokenCreatedAt`

La collection continue d'exister pour son rôle de **registre de présence** (`touchWalletAddress` / `cleanupInactiveWalletAddresses`), mais les champs session sont à ignorer.

### Variable d'environnement

`WALLET_SESSION_TTL_MS` — Plus aucun consommateur après le nettoyage. À retirer de `.env`, `.env.example`, et `ecosystem.config.js`.

---

## Ce qui reste après le nettoyage

### Collection `wallet_addresses` — rôle simplifié

| Champ | Écrit par | Lu par | Rôle |
|-------|-----------|--------|------|
| `address` | `touchWalletAddress` (walletDbHelpers) | cleanup, findOne | Clé primaire |
| `lastSeenAt` | `touchWalletAddress` | cleanup (deleteMany < 48h) | Dernière activité |
| `createdAt` | `touchWalletAddress` ($setOnInsert) | — | Date de première visite |

### Routes MoonPay — sans auth

| Route | Protection | Rôle |
|-------|-----------|------|
| `POST /buy/generate-url` | Aucune (validation format adresse dans le controller) | Générer URL widget MoonPay |
| `POST /sell/generate-url` | Aucune | Idem pour la vente |
| `GET /fiat-currencies` | Aucune (déjà le cas) | Liste devises fiat MoonPay |
| `GET /transactions/:walletAddress` | Aucune | Historique MoonPay (off-chain, secondaire) |
| `POST /webhook` | Signature HMAC MoonPay (déjà en place) | Réception webhooks |

### Ce qui compte : le solde RLUSD

Le solde RLUSD est lu **directement depuis XRPL** via :
- `walletRoutes.js` → endpoint `/wallet/balance`
- `xrplClient.js` → requête `account_lines` au ledger

Ce solde est **on-chain, trustless, vérifiable**. Il ne dépend d'aucune donnée MongoDB ni d'aucune authentification MoonPay.

---

## Impact sur les autres points d'audit

| Item audit | Impact |
|------------|--------|
| **#23** — re-export mort `touchWalletAddress` dans `walletHelpers.js` | Inchangé — `touchWalletAddress` reste utilisée en interne pour le registre de présence |
| **#22** — exports morts dans `walletDbHelpers.js` | Inchangé — même constat |
| **#10** — `.env.example` | Retirer `WALLET_SESSION_TTL_MS` de la liste des variables à ajouter |
| **Nouveau** | Ajouter un item d'audit pour le code mort MoonPay auth |

---

## Effort estimé

| Tâche | Temps |
|-------|-------|
| Supprimer `requireWalletAuth` + fonctions crypto dans `buy.routes.js` | 10 min |
| Retirer `requireWalletAuth` des 5 routes | 5 min |
| Supprimer `requestWalletSignature` dans `MoonPayBuyModal.jsx` | 10 min |
| Supprimer `requestWalletSignature` dans `MoonPaySellModal.jsx` | 10 min |
| Nettoyer les 2 proxy Next.js (`walletAuthToken`) | 5 min |
| Retirer `WALLET_SESSION_TTL_MS` des configs | 5 min |
| Tester les routes buy/sell sans auth | 10 min |
| **Total** | **~55 min** |

---

## Conclusion

Le système `requireWalletAuth` est une **implémentation incomplète** qui n'a **jamais fonctionné** et qui n'est **pas nécessaire** :

- **Pas fonctionnel** : `sessionTokenHash` n'est jamais écrit → 401 systématique
- **Pas nécessaire pour buy/sell** : ces routes génèrent un lien URL, MoonPay gère la sécurité
- **Pas nécessaire pour l'historique** : les données fiat MoonPay sont secondaires — ce qui compte c'est le solde RLUSD on-chain
- **Coût UX inutile** : l'utilisateur signe une transaction `SignIn` (confirmation biométrique/QR) dont le résultat est rejeté

**Action** : Supprimer tout le système d'auth session MoonPay. Laisser les routes ouvertes. Le solde RLUSD vient du ledger XRPL, pas de MongoDB.
