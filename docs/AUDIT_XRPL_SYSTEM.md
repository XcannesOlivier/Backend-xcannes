# AUDIT COMPLET — Système XRPL Xcannes

**Date** : 9 mars 2026  
**Périmètre** : Backend (services/), Utils, Wallet Native, Relay, Memo System  
**Focus** : Activation wallet, TrustLine RLUSD, Nommage, Devise préférée

---

## Table des matières

1. [Architecture Globale](#1-architecture-globale)
2. [Flux d'Activation du Wallet](#2-flux-dactivation-du-wallet)
3. [TrustLine RLUSD](#3-trustline-rlusd)
4. [Système de Nommage (wallet_label)](#4-système-de-nommage-wallet_label)
5. [Devise Préférée (defaultCurrency)](#5-devise-préférée-defaultcurrency)
6. [Système Memo — Ce Qui Fonctionne](#6-système-memo--ce-qui-fonctionne)
7. [Ce Qui Ne Fonctionne Pas / Risques](#7-ce-qui-ne-fonctionne-pas--risques)
8. [Code Dupliqué](#8-code-dupliqué)
9. [Code Mort / Inutilisé](#9-code-mort--inutilisé)
10. [Alias Dépréciés Non Nettoyés](#10-alias-dépréciés-non-nettoyés)
11. [Incohérences Architecturales](#11-incohérences-architecturales)
12. [Plan d'Actions Concret](#12-plan-dactions-concret)

---

## 1. Architecture Globale

### Vue d'ensemble des services

```
┌─────────────────────────────────────────────────────────────────────┐
│                        apiServer.js (:3001)                         │
│  ├── /wallet/balance        → walletRoutes.js                       │
│  ├── /wallet/label          → walletRoutes.js                       │
│  ├── /wallet/statement      → walletRoutes.js                       │
│  ├── /wallet/convert        → convertRoutes.js                      │
│  ├── /wallet/currency-lines → currencyLinesRoutes.js                │
│  ├── /wallet-relay/*        → walletRelayRouter.js                  │
│  ├── /wallet-app/*          → PWA statique                          │
│  └── /api/v1/*              → Proxy vers marketDataAPI (:3003)      │
├─────────────────────────────────────────────────────────────────────┤
│               websocketEnhanced.js (:3002)                          │
│  ├── wallet:address → stream XRPL transactions temps réel           │
│  └── wallet-relay:event → Redis pub/sub                             │
├─────────────────────────────────────────────────────────────────────┤
│               fawazForexFeed.js (service autonome)                  │
│  └── Polling EOD taux de change → MongoDB                           │
├─────────────────────────────────────────────────────────────────────┤
│               marketDataAPI.js (:3003)                              │
│  └── API taux de change (lecture MongoDB)                           │
├─────────────────────────────────────────────────────────────────────┤
│               moonpay-service/ (:3004)                              │
│  └── Intégration MoonPay (buy/sell on-ramp)                         │
└─────────────────────────────────────────────────────────────────────┘
```

### Chaîne de dépendances des modules wallet

```
walletRoutes.js ─────────┐
convertRoutes.js ────────┤
currencyLinesRoutes.js ──┤
                         ▼
              walletHelpers.js (hub de ré-exports)
              ├── walletConstants.js
              ├── walletRateLimiters.js
              ├── walletDbHelpers.js
              └── walletReplayHelpers.js
                   ├── xrplClient.js (pool de connexion XRPL)
                   ├── xrplPayments.js (parsing tx Payment)
                   ├── walletOnchainReplay.js (state machine memo)
                   ├── walletCurrencyLines.js (balance RLUSD + summary)
                   └── walletStatement.js (relevé avec running balance)
```

### Verdict Architecture : ✅ Bien structuré

Le découpage modulaire est propre. Le hub `walletHelpers.js` centralise les ré-exports pour la rétrocompatibilité. Le système de replay on-chain est la pièce maîtresse — toute la comptabilité est recalculée à partir des memos XRPL.

---

## 2. Flux d'Activation du Wallet

### Parcours utilisateur attendu

```
1. Génération wallet (seed + adresse)  ← walletService.js (native/PWA)
2. Sauvegarde seed dans Keychain       ← keychainService.js
3. Backup (mnemonic RFC1751)           ← BackupScreen.js
4. Funding XRP (≥ 1 XRP reserve)       ← Externe (MoonPay ou transfer)
5. TrustSet RLUSD + wallet_label memo  ← TrustSet tx signée côté client
6. Wallet actif avec label + devise    ← Backend replay les memos
```

### Analyse étape par étape

| Étape | Client | Backend | Statut |
|-------|--------|---------|--------|
| 1. Génération | `generateWallet()` → seed + classicAddress | — | ✅ Fonctionne |
| 2. Keychain | `saveSeedToKeychain()` | — | ✅ Fonctionne |
| 3. Backup | `BackupScreen.js` affiche seed | — | ✅ Fonctionne |
| 4. Funding | MoonPay ou transfer externe | Détecté via `account_info` | ✅ Fonctionne |
| 5. TrustSet + Label | Signé localement, soumis via relay | Replay détecte le memo | ⚠️ Voir section 7 |
| 6. Label actif | GET `/wallet/label` | `replayWalletTransactions()` | ✅ Fonctionne |

### Problème identifié : Aucune route backend pour créer le TrustSet

**Le backend ne génère pas le `txjson` de TrustSet.** Le client (PWA/Native) doit construire lui-même la transaction `TrustSet` avec le memo `wallet_label`. Cela signifie :

- Le client doit connaître l'adresse `RLUSD_ISSUER`
- Le client doit construire le memo JSON correctement
- Il n'y a aucune validation backend avant la soumission

> **Risque** : Si le client encode mal le memo, le label ne sera jamais détecté par le replay backend.

---

## 3. TrustLine RLUSD

### Configuration

| Paramètre | Valeur | Source |
|-----------|--------|--------|
| `RLUSD_ISSUER` | `rMxCKbEDwqr76QuheSUMdEGf4B9xJ8m5De` | `walletConstants.js` + `.env` |
| `ACCEPTED_CURRENCIES` | `Set(['RLUSD'])` | `walletRoutes.js` (filtrage balance) |
| Collection de transactions | `collectRlusdMemoTransactions()` | `walletReplayHelpers.js` |

### Flux TrustSet détecté par le backend

```javascript
// Dans collectRlusdMemoTransactions() — walletReplayHelpers.js L245-275
if (tx.TransactionType === 'TrustSet') {
  const memoEntries = extractXcannesMemoEntries(memos);
  const hasWalletLabelMemo = memoEntries.some((m) => m?.type === 'wallet_label');
  if (hasWalletLabelMemo) {
    // → Collecte la tx dans le replay
  }
}
```

### Constat

✅ **Fonctionne** : Le backend sait parser un `TrustSet` avec un memo `wallet_label` attaché.  
✅ **Fonctionne** : Le `RLUSD_ISSUER` est configuré de manière cohérente (`.env`, `settings.json`, `walletConstants.js`).  
⚠️ **Problème** : Le backend **filtre uniquement les `TrustSet` qui contiennent un memo `wallet_label`**. Un `TrustSet` RLUSD sans memo sera ignoré par le collecteur — il n'y a pas de détection d'activation de trustline sans memo.

---

## 4. Système de Nommage (wallet_label)

### Schema

```json
{
  "xcannes": "wallet_label",
  "schema": "xcannes-wallet-label-v1",
  "v": 1,
  "label": "JOHN DOE",
  "defaultCurrency": "EUR"
}
```

### Validation du label

```javascript
// xcannesMemoSchemas.js
function isValidWalletLabel(label) {
  const parts = String(label).trim().split(/\s+/).filter(Boolean);
  if (parts.length < 1 || parts.length > 2) return false;        // 1 ou 2 mots
  return parts.every((part) => /^[A-Za-z]+$/.test(part) && part.length <= 7); // lettres seulement, max 7 par mot
}
```

### Règles

- **1 ou 2 mots** maximum
- **Lettres uniquement** (pas de chiffres, accents, tirets)
- **Max 7 caractères par mot** → "JEAN" ✅, "JEAN LUC" ✅, "MOHAMAD" ✅, "MOHAMMED" ❌ (8 chars)
- Case insensible en entrée, stocké tel quel

### Replay

Le `replayWalletTransactions()` applique `applyWalletLabelMemo()` qui :
- Garde le **dernier label** par `ledgerIndex` croissant
- Stocke `walletLabel`, `walletLabelLedgerIndex`, `walletLabelTxHash`, `walletLabelUpdatedAt`
- Extrait `defaultCurrency` (optionnel)

### Verdict : ✅ Système fonctionnel et testé

Les tests unitaires couvrent la création, validation, et le replay. Le label est immuable sur la chaîne mais le système supporte la mise à jour (nouveau TrustSet avec le memo le plus récent gagne).

---

## 5. Devise Préférée (defaultCurrency)

### Stockage

Le `defaultCurrency` est un champ **optionnel** dans le memo `wallet_label` :

```json
{ "label": "JOHN", "defaultCurrency": "EUR" }
```

### Flux de lecture

```
GET /wallet/label?address=rXXX
  → collectRlusdMemoTransactions()
  → replayWalletTransactions()
  → state.defaultCurrency = "EUR"
  → Response: { label: "JOHN", defaultCurrency: "EUR" }
```

### Problèmes identifiés

1. **Pas de route de mise à jour** : Pour changer la devise préférée, il faut envoyer un nouveau `TrustSet` avec un memo `wallet_label` complet (label + nouvelle devise). C'est lourd en gas (12 drops minimum) pour un simple changement de préférence.

2. **Couplage Label + Devise** : Le label et la devise sont dans le même memo. Changer la devise oblige à ré-émettre le label intégralement.

3. **Pas de validation backend de la devise** : Le `defaultCurrency` est normalisé (`eur → EUR`) mais pas validé contre une liste de devises supportées. Un utilisateur pourrait mettre `defaultCurrency: "XXYZ"`.

---

## 6. Système Memo — Ce Qui Fonctionne

### ✅ Points forts

| Composant | Statut | Détail |
|-----------|--------|--------|
| `xcannesMemoSchemas.js` | ✅ Excellent | 6 schemas versionnés, validation stricte en mode `create`, flexible en mode `parse` |
| `walletOnchainReplay.js` | ✅ Solide | State machine déterministe, tri par `ledgerIndex`, dedup par `txHash` |
| `extractXcannesMemoEntries()` | ✅ Robuste | Décode hex, parse JSON, valide schema, supporte le legacy |
| `memoMetrics.js` | ✅ Bon | Compteurs de parsing (ok, erreur, legacy) pour monitoring |
| Ancres (`lineStates`, `allocatedRlusdAfter`) | ✅ Ingénieux | Permet de recaler les allocations même en cas de replay partiel |
| Invariant RLUSD | ✅ Critique | `totalAllocatedRlusd ≤ rlusdOnChain` — vérifié après chaque replay |
| Tests unitaires | ✅ Couverts | `xcannesMemoSchemas.test.js`, `walletOnchainReplay.test.js`, `walletStatement.test.js` |

### ✅ Patterns bien implémentés

- **Signature côté client uniquement** : Le seed ne quitte jamais l'appareil
- **Relay sécurisé** : CRIT-02 (challenge with nonce), CRIT-03 (Account match on submit)
- **Pool XRPL avec retry + backoff** : `xrplClient.js` gère slowdown, timeout, failover
- **Rate limiting custom** : IP-based, configurable par env var
- **Circuit breaker** : Sur le proxy FX data
- **Pagination générique** : `paginateAccountTx()` centralise la boucle `account_tx`

---

## 7. Ce Qui Ne Fonctionne Pas / Risques

### 🔴 CRITIQUE

#### C1. Pas de route backend de préparation TrustSet

Le client est seul responsable de construire la tx `TrustSet` avec le bon `RLUSD_ISSUER`, le bon memo encodé en hex. **Aucune route `/wallet/activate`** n'existe pour fournir un `txjson` prêt à signer.

**Impact** : Si le PWA ou le Native encode différemment, incompatibilité silencieuse.  
**Action** : Créer `POST /wallet/prepare-activation` qui retourne le `txjson` TrustSet + memo.

#### C2. `requireWalletOwner()` ne vérifie PAS l'ownership

```javascript
// walletDbHelpers.js L27-33
async function validateWalletAddress({ req, res, address }) {
  if (!address || typeof address !== 'string' || !isValidXrplAddress(address)) {
    res.status(400).json({ error: 'Invalid wallet address' });
    return null;
  }
  return { account: address }; // ← Retourne TOUJOURS OK si format valide
}
```

Le commentaire dit "CRIT-01: intentionally format-only" et renvoie vers le tx_blob + signature pour l'ownership. **Mais `convertRoutes.js` et `currencyLinesRoutes.js` appellent `requireWalletOwner()` sur des routes qui ne soumettent pas de tx_blob.** Ces routes retournent l'état du wallet (balances, lignes) sans preuve d'ownership.

**Impact** : N'importe qui peut lire les allocations de n'importe quel wallet via l'adresse publique.  
**Nuance** : C'est peut-être intentionnel (données on-chain = publiques). Mais `POST /wallet/convert` et `POST /wallet/currency-lines` ne font que _lire_ le state et retourner `{ success: true }` — **ils ne soumettent pas de transaction**. Le nom `requireWalletOwner` est trompeur.

#### C3. Routes POST convert/currency-lines ne font rien de concret

```javascript
// convertRoutes.js — L'endpoint retourne success + state, mais ne crée pas de txjson
return res.json({
  success: true,
  address,
  fromCurrencyCode: fromCurrency,
  toCurrencyCode: toCurrency,
  amountRlusd: amount,
  ...payload,
});
```

Ces routes **valident les paramètres et vérifient l'invariant**, mais ne construisent pas de transaction XRPL à signer. Le client doit encore construire le txjson lui-même.

**Impact** : Duplication de logique entre client et serveur. Le "success: true" est trompeur — rien n'a été converti.

---

### 🟡 IMPORTANT

#### I1. Replay complet coûteux

Quand le replay partiel (13 mois) échoue (`state.partial = true`), le système fait un **full replay** (300 pages, 60 000 tx max). C'est un scan potentiellement massif du ledger XRPL.

**Impact** : Temps de réponse dégradé, surcharge du nœud XRPL.  
**Action** : Implémenter un cache MongoDB du state replay, invalidé par WebSocket.

#### I2. `ACCEPTED_CURRENCIES = new Set(['RLUSD'])` en dur

Seul RLUSD est retourné dans `/wallet/balance`. Toute nouvelle trustline (ex: USDT, EUR+) sera invisible.

**Impact** : Verrouillage sur RLUSD uniquement, pas d'extensibilité.  
**Action** : Configurer via `walletConstants.js` ou `.env`.

#### I3. Label limité à 7 chars par mot, lettres ASCII uniquement

Pas de support unicode (accents, arabes, CJK). `JOSÉ` ❌, `محمد` ❌, `LÉON` ❌.

**Impact** : Exclusion de nombreux noms internationaux sur une plateforme multilingue.  
**Action** : Étendre le regex ou utiliser un champ libre avec longueur max.

#### I4. Challenges relay en mémoire (Map)

```javascript
const challenges = new Map(); // In-memory
```

Commentaire dans le code : "In production, consider Redis for multi-instance support".  
**Impact** : Si le serveur redémarre, tous les challenges en cours sont perdus. Pas de scaling horizontal.

---

### 🟠 MINEUR

#### M1. `touchWalletAddressIfAuthenticated()` n'authentifie rien

Le nom implique une vérification d'authentification. En réalité, c'est juste un `updateOne($set: lastSeenAt)`.

#### M2. Pas de gestion des erreurs XRPL `tecPATH_DRY` pour le TrustSet

Si le wallet n'a pas assez de XRP pour la réserve owner (+0.2 XRP), le TrustSet échouera. Le client ne semble pas gérer ce cas.

---

## 8. Code Dupliqué

### D1. `computeReplayInvariants()` vs `computeCurrencyLineSummary()`

| Fichier | Fonction | Ce qu'elle fait |
|---------|----------|-----------------|
| `walletOnchainReplay.js` L568 | `computeReplayInvariants()` | Calcule `totalAllocatedRlusd`, `poolRlusd`, `invariantOk`, `excessAllocatedRlusd` |
| `walletCurrencyLines.js` L23 | `computeCurrencyLineSummary()` | Calcule `totalAllocatedRlusd`, `unallocatedRlusd`, `invariantOk`, `excessAllocatedRlusd` |

**Ce sont quasiment la même fonction** avec des noms de champs différents (`poolRlusd` vs `unallocatedRlusd`).  
**Action** : Unifier en une seule fonction dans `walletCurrencyLines.js`.

### D2. Wrappers 1-ligne dans `walletService.js` (Native)

```javascript
export function isValidSeed(seed) { return isValidSecret(seed); }
export function isValidAddress(address) { return xrplIsValidAddress(address); }
export function isValidClassicAddress(address) { return xrplIsValidClassicAddress(address); }
export function isValidXAddress(address) { return xrplIsValidXAddress(address); }
export function xAddressToClassic(xAddress) { return xAddressToClassicAddress(xAddress); }
export function verifyTransactionSignature(txBlob) { return verifySignature(txBlob); }
export function xrpToDrops(xrp) { return xrplXrpToDrops(String(xrp)); }
export function dropsToXrp(drops) { return xrplDropsToXrp(String(drops)); }
export function stringToHex(str) { return convertStringToHex(str); }
export function hexToString(hex) { return convertHexToString(hex); }
```

**10 fonctions wrapper** qui ne font qu'aliaser une fonction xrpl.js. Seuls `isValidSeed` et `xrpToDrops/dropsToXrp` sont utilisés dans le projet natif.  
**Action** : Supprimer les wrappers non utilisés, ré-exporter directement depuis xrpl.

### D3. `resolveIntEnv()` vs `resolveTtlEnv()`

```javascript
function resolveIntEnv(name, fallback) {    // parsed > 0 requis
function resolveTtlEnv(name, fallback) {    // parsed >= 0 requis (accepte 0)
```

Deux fonctions quasi-identiques, la seule différence est `> 0` vs `>= 0`.  
**Action** : Unifier en `resolveEnvInt(name, fallback, { allowZero: false })`.

### D4. `decodeXrplCurrencyHex()` dans `currency.js` vs `decodeHexToUtf8()` dans `walletOnchainReplay.js`

Les deux décodent du hex en string. `decodeXrplCurrencyHex` est spécialisé pour les codes devise 40-char, `decodeHexToUtf8` est générique pour les champs memo.

**Ce n'est pas un vrai doublon** (rôles différents), mais `decodeHexToUtf8` pourrait utiliser `Buffer.from(hex, 'hex').toString('utf8')` directement sans re-implementer la logique hex.

---

## 9. Code Mort / Inutilisé

### M1. `formatAmount()` et `parseMemos()` dans `walletService.js`

```javascript
export function formatAmount(amount) { ... }  // 0 usages dans le projet natif
export function parseMemos(memos) { ... }      // 0 usages dans le projet natif
```

**Action** : Supprimer ou déplacer dans un module utilitaire si nécessaire ultérieurement.

### M2. `deriveKeypair` et `deriveAddress` importés mais inutilisés directement

Dans `walletService.js`, `deriveKeypair` et `deriveAddress` sont importés mais utilisés uniquement dans `validateSeed()` — qui pourrait se simplifier.

### M3. `xAddressToClassic()`, `isValidXAddress()`, `isValidClassicAddress()` — Wrappers inutilisés

Importés dans `walletService.js`, exportés, mais **aucun fichier du projet ne les importe**.

### M4. `touchWalletAddress()` exporté depuis `walletDbHelpers.js`

Exporté mais seul `touchWalletAddressOnAccess` (alias → `touchWalletAddressIfAuthenticated`) est utilisé dans les routes. `touchWalletAddress()` direct n'est appelé que par son alias.

---

## 10. Alias Dépréciés Non Nettoyés

| Ancien nom | Nouveau nom | Fichier | Utilisé dans |
|-----------|-------------|---------|-------------|
| `requireWalletOwner` | `validateWalletAddress` | `walletDbHelpers.js` | `convertRoutes.js`, `currencyLinesRoutes.js` |
| `touchWalletAddressIfAuthenticated` | `touchWalletAddressOnAccess` | `walletDbHelpers.js` | `walletRoutes.js` |

**Les routes utilisent encore les anciens noms.** La migration vers les nouveaux noms n'a pas été terminée.

**Action** : Migrer `convertRoutes.js` et `currencyLinesRoutes.js` vers `validateWalletAddress`, puis supprimer les alias.

---

## 11. Incohérences Architecturales

### A1. Le hub `walletHelpers.js` masque l'origine des dépendances

`walletHelpers.js` ré-exporte ~25 symboles depuis 8 modules différents. Les consommateurs (`walletRoutes.js`, etc.) importent tout depuis un seul point.

**Problème** : On perd la traçabilité. Un `import { replayWalletTransactions } from './walletHelpers'` ne dit pas que ça vient de `walletReplayHelpers.js` qui vient de `walletOnchainReplay.js`.

**Action** : Les routes devraient importer directement depuis les modules thématiques, et `walletHelpers.js` devrait être supprimé progressivement.

### A2. La logique métier est dans les routes

`convertRoutes.js` et `currencyLinesRoutes.js` contiennent de la logique métier (vérification invariant, calcul d'allocations restantes). Cette logique devrait vivre dans un service dédié.

### A3. Deux modes de connexion XRPL non documentés dans les routes

`xrplClient.js` expose `connectXRPL()` (streaming persistant) et `xrplRequestOnServer()` (pool request/response). Seul `xrplRequestOnServer()` est utilisé dans les routes wallet. `connectXRPL()` est utilisé uniquement par `websocketEnhanced.js`. **C'est correct mais pas documenté dans les routes.**

### A4. PWA wallet-app servi par l'API server

Le PWA statique (`/wallet-app/*`) est servi par le même Express que l'API. En production, cela devrait être derrière un CDN/Nginx.

---

## 12. Plan d'Actions Concret

### Priorité 1 — Critique (Faire en premier)

| # | Action | Fichiers concernés | Effort |
|---|--------|-------------------|--------|
| P1.1 | Créer `POST /wallet/prepare-activation` — retourne le `txjson` TrustSet RLUSD + memo `wallet_label` prêt à signer | Nouveau fichier `activationRoutes.js` + `walletHelpers.js` | 2h |
| P1.2 | Créer `POST /wallet/prepare-convert` — retourne le `txjson` Payment RLUSD + memo `conversion` | `convertRoutes.js` | 2h |
| P1.3 | Créer `POST /wallet/prepare-currency-line` — retourne le `txjson` Payment + memo `currency_line` | `currencyLinesRoutes.js` | 1h |
| P1.4 | Renommer `requireWalletOwner` → `validateWalletAddress` dans tous les consumers | `convertRoutes.js`, `currencyLinesRoutes.js`, `walletHelpers.js` | 15min |

### Priorité 2 — Important (Cette semaine)

| # | Action | Fichiers concernés | Effort |
|---|--------|-------------------|--------|
| P2.1 | Unifier `computeReplayInvariants()` + `computeCurrencyLineSummary()` en une seule fonction | `walletOnchainReplay.js`, `walletCurrencyLines.js` | 1h |
| P2.2 | Cacher le state replay dans MongoDB (invalidé par WebSocket) | `walletReplayHelpers.js`, nouveau `replayCache.js` | 4h |
| P2.3 | Migrer les challenges relay vers Redis | `walletRelayRouter.js` | 2h |
| P2.4 | Unifier `resolveIntEnv` + `resolveTtlEnv` | `walletConstants.js` | 15min |
| P2.5 | Rendre `ACCEPTED_CURRENCIES` configurable | `walletRoutes.js`, `walletConstants.js` | 30min |

### Priorité 3 — Nettoyage (Prochaine itération)

| # | Action | Fichiers concernés | Effort |
|---|--------|-------------------|--------|
| P3.1 | Supprimer les wrappers 1-ligne inutilisés dans `walletService.js` natif | `walletService.js` | 15min |
| P3.2 | Supprimer `formatAmount()` et `parseMemos()` inutilisés | `walletService.js` | 5min |
| P3.3 | Supprimer les alias dépréciés une fois la migration P1.4 faite | `walletDbHelpers.js`, `walletHelpers.js` | 10min |
| P3.4 | Extraire la logique métier des routes vers des services | `convertRoutes.js`, `currencyLinesRoutes.js` | 3h |
| P3.5 | Élargir la validation du label (unicode, accents) | `xcannesMemoSchemas.js` | 1h |
| P3.6 | Découpler le changement de `defaultCurrency` du `wallet_label` | Schema v2 memo ou nouveau type `wallet_preference` | 2h |

---

## Annexe — Schéma du flux TrustSet + wallet_label (tel qu'il devrait fonctionner)

```
  ┌─────────────┐    1. POST /wallet/prepare-activation    ┌──────────────┐
  │  Client PWA  │────────────────────────────────────────▶│  apiServer   │
  │  ou Native   │    { address, label, defaultCurrency }   │  (:3001)     │
  │              │◀────────────────────────────────────────│              │
  │              │    { txjson: { TrustSet + Memo }}         │              │
  │              │                                          └──────────────┘
  │              │
  │  2. wallet.sign(txjson)  ← Signature locale (seed)
  │              │
  │              │    3. POST /wallet-relay/submit-blob
  │              │────────────────────────────────────────▶┌──────────────┐
  │              │    { tx_blob, hash, address }           │ walletRelay  │
  │              │◀────────────────────────────────────────│              │
  │              │    { success, txResult }                │──▶ XRPL      │
  └─────────────┘                                         └──────────────┘
                                                                 │
                                                                 ▼
                                                          ┌──────────────┐
                                                          │  WebSocket   │
                                                          │  (:3002)     │
                                                          │  Notifie le  │
                                                          │  client      │
                                                          └──────────────┘
```

---

## Annexe — Schéma Memo Encodé dans un TrustSet

```
TrustSet {
  Account: "rUserAddress",
  TransactionType: "TrustSet",
  LimitAmount: {
    currency: "RLUSD",
    issuer: "rMxCKbEDwqr76QuheSUMdEGf4B9xJ8m5De",
    value: "1000000"  // max trust
  },
  Fee: "12",
  Memos: [{
    Memo: {
      MemoType: hex("XCANNES"),            // 5843414E4E4553
      MemoFormat: hex("application/json"),  // 6170706C69636174696F6E2F6A736F6E
      MemoData: hex(JSON.stringify({
        xcannes: "wallet_label",
        schema: "xcannes-wallet-label-v1",
        v: 1,
        label: "JOHN",
        defaultCurrency: "EUR"
      }))
    }
  }]
}
```

---

## 13. DESIGN VALIDÉ — Activation Wallet & Garde-Fou Import

### Principe fondamental

> **C'est Xcannes qui prépare le TrustSet et le memo, jamais l'utilisateur.**
> Le backend construit le `txjson` complet. Le client ne fait que signer et soumettre.

### Cas 1 — Nouveau wallet (pas de trustline RLUSD)

```
          Client                          Backend (apiServer)                    XRPL
            │                                    │                                │
            │  POST /wallet/prepare-activation   │                                │
            │  { address, label, defaultCurrency }│                               │
            │──────────────────────────────────▶│                                │
            │                                    │  1. account_lines(address)     │
            │                                    │──────────────────────────────▶│
            │                                    │  ← lines: [] (pas de RLUSD)   │
            │                                    │◀──────────────────────────────│
            │                                    │                                │
            │                                    │  2. Construire txjson:         │
            │                                    │     TransactionType: TrustSet  │
            │                                    │     LimitAmount: RLUSD/issuer  │
            │                                    │     Memo: wallet_label         │
            │                                    │       { label, defaultCurrency }│
            │                                    │                                │
            │  ← { txjson, action: "trustset" }  │                                │
            │◀──────────────────────────────────│                                │
            │                                    │                                │
            │  wallet.sign(txjson)               │                                │
            │  POST /wallet-relay/submit-blob    │                                │
            │──────────────────────────────────▶│  submit(tx_blob)               │
            │                                    │──────────────────────────────▶│
            │  ← { success, txResult }           │  ← tesSUCCESS                 │
            │◀──────────────────────────────────│◀──────────────────────────────│
```

### Cas 2 — Wallet importé (trustline RLUSD déjà active, MAIS pas de memo Xcannes)

Garde-fou : le backend détecte que la trustline RLUSD existe mais qu'aucun `wallet_label` n'est trouvé dans les memos on-chain. Il impose une **micro-tx RLUSD self-payment** (le wallet s'envoie à lui-même) avec le memo `wallet_label`.

```
          Client                          Backend (apiServer)                    XRPL
            │                                    │                                │
            │  POST /wallet/prepare-activation   │                                │
            │  { address, label, defaultCurrency }│                               │
            │──────────────────────────────────▶│                                │
            │                                    │  1. account_lines(address)     │
            │                                    │──────────────────────────────▶│
            │                                    │  ← lines: [RLUSD ✅]          │
            │                                    │◀──────────────────────────────│
            │                                    │                                │
            │                                    │  2. Replay memos → walletLabel │
            │                                    │     → state.walletLabel = null │
            │                                    │     → Label manquant !         │
            │                                    │                                │
            │                                    │  3. Construire txjson:         │
            │                                    │     TransactionType: Payment   │
            │                                    │     Account: address           │
            │                                    │     Destination: address (self)│
            │                                    │     Amount: { RLUSD, 0.001 }   │
            │                                    │     Memo: wallet_label         │
            │                                    │       { label, defaultCurrency }│
            │                                    │                                │
            │  ← { txjson, action: "finalize",   │                                │
            │       reason: "missing_label" }     │                                │
            │◀──────────────────────────────────│                                │
            │                                    │                                │
            │  wallet.sign(txjson)               │                                │
            │  POST /wallet-relay/submit-blob    │                                │
            │──────────────────────────────────▶│  submit(tx_blob)               │
            │                                    │──────────────────────────────▶│
            │  ← { success, txResult }           │  ← tesSUCCESS                 │
            │◀──────────────────────────────────│◀──────────────────────────────│
```

### Cas 3 — Wallet déjà configuré (trustline + label OK)

Le backend retourne simplement le status actuel sans txjson.

```json
{
  "status": "ready",
  "action": null,
  "label": "JOHN",
  "defaultCurrency": "EUR",
  "rlusdTrustline": true,
  "rlusdBalance": 125.50
}
```

### Résumé de la logique backend

```
POST /wallet/prepare-activation { address, label, defaultCurrency }

  1. Vérifier format address
  2. account_lines → trustline RLUSD existe ?
  3. replay memos → walletLabel existe ?

  ┌────────────────────────────────────────────────────────────┐
  │ Trustline RLUSD ?  │  Label memo ?  │  Action backend      │
  │────────────────────│────────────────│──────────────────────│
  │ Non                │  —             │  txjson TrustSet      │
  │                    │                │  + memo wallet_label  │
  │                    │                │  action: "trustset"   │
  │────────────────────│────────────────│──────────────────────│
  │ Oui                │  Non           │  txjson Payment self  │
  │                    │                │  Amount: 0.001 RLUSD  │
  │                    │                │  + memo wallet_label  │
  │                    │                │  action: "finalize"   │
  │────────────────────│────────────────│──────────────────────│
  │ Oui                │  Oui           │  action: null         │
  │                    │                │  status: "ready"      │
  └────────────────────────────────────────────────────────────┘
```

### Points techniques

- **Micro-tx self-payment** : `0.001 RLUSD` envoyé à soi-même. Le solde net ne change pas (seulement 12 drops de fee XRP). C'est le coût minimum pour inscrire le memo on-chain.
- **Idempotence** : Si le label existe déjà, `status: "ready"` — pas de tx inutile.
- **Sécurité** : Le backend construit le txjson mais ne signe jamais. Le client signe localement. Le relay vérifie la signature + Account match avant soumission.
- **Le label est toujours le dernier en date** : Si l'utilisateur veut changer son label/devise, il peut ré-appeler la même route, qui génèrera un nouveau Payment self avec le nouveau label.

---

*Fin de l'audit — Document de référence pour les interventions à venir.*
