# Audit du Système Memo — Wallet Réel

**Date** : 12 mars 2026  
**Dernière mise à jour** : 12 mars 2026  
**Périmètre** : Schémas memo, encodage XRPL, replay on-chain, métriques, hooks frontend

---

## Architecture générale

Le système memo repose sur **3 couches** :

| Couche | Fichier(s) | Rôle |
|--------|-----------|------|
| **Schéma / validation** | `utils/xcannesMemoSchemas.js` (backend, CJS) + `Xcannes-/src/utils/xcannesMemoSchemas.js` (frontend, ESM) | Définition des 4 types memo, validation, builders, compactage v2 |
| **Encodage XRPL** | `Xcannes-/src/utils/xrplMemo.js` | Compression zlib (pako) + hex pour les champs XRPL `MemoData/MemoType/MemoFormat` |
| **Replay on-chain** | `services/walletOnchainReplay.js` | Décodage hex → zlib inflate → JSON, validation, application des memos sur l'état wallet |
| **Métriques** | `utils/memoMetrics.js` | Compteurs d'événements (parse, erreurs, etc.) avec log périodique |

---

## 4 types de memo supportés

| Type | Short code | Utilisation |
|------|-----------|-------------|
| `wallet_label` | `wl` | Inscription du label wallet + devise par défaut (activation / TrustSet) |
| `conversion` | `cv` | Swap EUR↔USD etc. avec spread, lineStates anchors |
| `payreq` | `pr` | Paiement sortant/entrant, avec origin (payreq/manual/spread), note, FX |
| `moonpay` | `mp` | On/off-ramp MoonPay (buy/sell) |

---

## Verdict global : Solide — 5/5 points corrigés + Compression zlib ✅

| Statut | Comptage |
|--------|----------|
| ✅ Corrigé | 5 (tests frontend v1 → v2, garde taille memo, sync copies, export métriques, bloat on-chain) |
| ✅ Ajouté | 1 (compression zlib des memos on-chain) |
| ⏳ Restant | 0 |

---

## Points forts confirmés

### 1. Validation stricte à la création ET au parsing

`validateXcannesMemoPayload` fonctionne en mode `create` (strict) et `parse` (tolérant sur `origin`). Tous les champs numériques sont validés via `parseRequiredNumber`/`parseOptionalNumber` avec bornes.

### 2. Format v2 compact efficace + compression zlib — ✅ réellement utilisé on-chain après fix

Les clés courtes (`xc`, `b`, `q`, `r`, `ls`) réduisent la taille on-chain. En plus du compactage v2, les memos sont désormais compressés avec **zlib (deflate)** avant l'encodage hex, ce qui rend le contenu illisible à l'œil nu sur la blockchain.

**Format on-chain** : `MemoFormat = application/x-xcannes-zlib`, `MemoData = hex(deflate(JSON.stringify(compact)))`

Le replay (backend) détecte automatiquement le format via `MemoFormat` et inflate si nécessaire, avec backward-compatibilité totale pour les memos legacy `application/json`.

**Gains combinés (compact v2 + zlib vs v1 expanded pur)** :

| Type | v1 expanded hex | v2 compact hex | v2 compact + zlib hex | Gain total |
|------|-----------------|----------------|----------------------|------------|
| wallet_label | 144 chars | 80 chars | ~60 chars | **-58%** |
| conversion | 268 chars | 194 chars | ~100 chars | **-63%** |
| payreq | 354 chars | 146 chars | ~90 chars | **-75%** |
| moonpay | 226 chars | 104 chars | ~70 chars | **-69%** |

### 3. Tous les tests passent

| Suite | Résultat | Vérifié le |
|-------|----------|------------|
| `tests/xcannesMemoSchemas.test.js` (backend, node:test) | **37/37 pass** | 12 mars 2026 |
| `tests/walletOnchainReplay.test.js` (backend, node:test) | **33/33 pass** | 12 mars 2026 |
| `tests/memoSchemaSync.test.js` (backend, node:test) | **15/15 pass** | 12 mars 2026 |
| `tests/memoMetrics.test.js` (backend, node:test) | **3/3 pass** | 12 mars 2026 |
| `tests/memoZlibEncoding.test.js` (backend, node:test) | **11/11 pass** | 12 mars 2026 |
| `Xcannes-/src/utils/xrplMemo.test.js` (frontend, vitest) | **8/8 pass** | 12 mars 2026 |
| **Total** | **107/107 pass** | |

### 4. Métriques de décodage

Chaque étape du parsing (hex, JSON, schema) incrémente un compteur spécifique. Bon pour le debug en production.

### 5. Anchors `lineStates` / `allocatedRlusdAfter`

Permettent la réconciliation déterministe de l'état wallet même après redémarrage du replay.

### 6. `isXcannesMemo` avec fallback + détection multi-format

Le replay accepte les memo non-hex (JSON brut) avec `allowMissingType`, et détecte automatiquement le format (`application/x-xcannes-zlib` ou `application/json`) pour choisir le bon décodeur. Ce qui rend le système résilient face aux formats anciens et futurs.

---

## Compression zlib — Mise en place le 12 mars 2026

### Objectif

Rendre les memos illisibles à l'œil nu sur le ledger XRPL. Les explorateurs blockchain affichent le hex brut des `MemoData` — avec la compression zlib, le contenu apparaît comme du binaire compressé au lieu de JSON lisible.

### Implémentation

**Encodage (frontend — `xrplMemo.js`)** :
1. `JSON.stringify(compactPayload)` → UTF-8
2. `pako.deflate(json)` → `Uint8Array` (deflate brut, pas gzip)
3. `hex(compressed)` → `MemoData`
4. `MemoFormat = 'application/x-xcannes-zlib'`

**Encodage (serveur — `activationRoutes.js`)** :
1. `JSON.stringify(compactPayload)` → UTF-8
2. `zlib.deflateSync(json)` → `Buffer` (Node.js builtin)
3. `hex(compressed)` → `MemoData`
4. `MemoFormat = 'application/x-xcannes-zlib'`

**Décodage (backend — `walletOnchainReplay.js`)** :
1. `hex → Buffer`
2. Détection via `MemoFormat` :
   - `application/x-xcannes-zlib` → `zlib.inflateSync(buffer)` → UTF-8 → `JSON.parse`
   - `application/json` → UTF-8 → `JSON.parse` (legacy)
   - Fallback : tentative `JSON.parse` direct (résilience)

### Backward-compatibilité

- Les memos existants (`application/json`) sont toujours décodés correctement
- Le replay gère les formats mixtes (zlib + legacy) dans le même batch de transactions
- `isXcannesMemo` accepte les deux formats

### Dépendances ajoutées

| Package | Scope | Usage |
|---------|-------|-------|
| `pako` | Frontend (`Xcannes-/`) | `pako.deflate` — zlib compatible navigateur |
| `pako` | Backend (root) | Utilisé uniquement dans les tests, le serveur utilise `node:zlib` |

### Tests (`tests/memoZlibEncoding.test.js` — 11 tests)

- Round-trip complet (encode → hex → decode → expand) pour les 4 types memo
- Backward-compatibilité : les memos legacy JSON décodent toujours
- Replay mixte : zlib + legacy dans le même batch, état final correct
- Vérification que la compression réduit effectivement la taille hex
- Détection de format : `MemoFormat` correct pour chaque type d'encodage

---

## Points d'attention

### 1. ~~Tests frontend obsolètes (v1 fantôme)~~ — ✅ CORRIGÉ

Dans `Xcannes-/src/utils/xrplMemo.test.js`, 3 tests sur 8 vérifiaient des clés **v1 longues** (`payload.xcannes`, `payload.base`, `payload.origin`, `payload.schema`, `payload.v === 1`) alors que les builders retournent du **v2 compact** (`payload.xc`, `payload.b`, `payload.o`, `payload.v === 2`).

**Constat** : `npx vitest run` confirmait **3 tests en échec** (wallet_label, conversion, payreq).

**Correction appliquée** : Assertions mises à jour vers le format v2 compact. **8/8 tests passent.**

### 2. ~~Double copie du fichier `xcannesMemoSchemas.js` — risque de desync~~ — ✅ CORRIGÉ (test de sync)

**Corrigé le 12 mars 2026** — test de sync automatisé ajouté.

Le diff entre `utils/xcannesMemoSchemas.js` (backend) et `Xcannes-/src/utils/xcannesMemoSchemas.js` (frontend) montre des différences structurelles (CJS vs ESM, `Buffer` vs `parseInt` pour le décodage hex). Ces différences sont nécessaires pour la compatibilité navigateur.

Le risque principal — une desync des constantes — est désormais couvert par `tests/memoSchemaSync.test.js` (**14 tests**) qui vérifie automatiquement la parité de :

- `XRPL_ASSET_CODES` (frontend hardcode vs `currency.js` source de vérité)
- `MEMO_MAX_JSON_BYTES`, `MEMO_FORMAT_VERSION`
- `XCANNES_MEMO_TYPE`, `XCANNES_MEMO_FORMAT`
- `VALID_MEMO_TYPES`, `VALID_ORIGINS`, `VALID_MOONPAY_SIDES`
- Les 6 maps de conversion v2 (`V2_TYPE_SHORT_TO_LONG`, etc.)

Toute modification d'une constante dans un seul fichier cassera immédiatement le CI.

**Refactoring futur** : extraire un package `shared/` reste possible mais non prioritaire maintenant que le filet de sécurité est en place.

### 3. ~~`memoMetrics` backend — pas de `getMemoMetricsSnapshot` exporté~~ — ✅ CORRIGÉ

**Corrigé le 12 mars 2026** — `getMemoMetricsSnapshot` est désormais exporté.

```js
module.exports = {
  recordMemoMetric,
  getMemoMetricsSnapshot,
};
```

Un fichier de test dédié `tests/memoMetrics.test.js` (**3 tests**) valide :
- L'export et le type de retour (objet)
- L'incrémentation des compteurs visible dans le snapshot
- L'indépendance des copies retournées (pas de mutation partagée)

**Usage** : `getMemoMetricsSnapshot()` peut maintenant être consommé par un endpoint admin ou un collecteur Prometheus/Grafana.

### 4. ~~Pas de limite de taille sur le JSON memo~~ — ✅ CORRIGÉ

**Corrigé le 12 mars 2026** — garde de taille ajoutée.

Une constante `MEMO_MAX_JSON_BYTES = 900` est désormais définie dans les deux copies de `xcannesMemoSchemas.js`. La garde intervient à deux niveaux :

1. **`buildXcannesMemoPayload`** (backend + frontend) : après `toV2Compact`, vérifie `JSON.stringify(compact).length <= 900`. Retourne `{ ok: false, errors: ['memo_too_large'] }` si dépassé.
2. **`buildXrplJsonMemo`** (frontend) : seconde garde après `JSON.stringify`, log une métrique `memo_encode_too_large` et retourne `null`.

**Tests ajoutés** (4 nouveaux, 37/37 pass) :
- `MEMO_MAX_JSON_BYTES` est exporté et vaut 900
- `buildPayreqMemo` rejette une `note` de 1000 caractères
- `buildConversionMemo` rejette 100 `lineStates`
- Les memos de taille normale passent toujours

### 5. ~~`buildXrplJsonMemo` encode en expanded au lieu de compact — bloat on-chain~~ — ✅ CORRIGÉ

**Corrigé le 12 mars 2026** — le payload compact est désormais conservé.

**Problème** : `buildXrplJsonMemo` (dans `xrplMemo.js`) validait le payload compact via `validateXcannesMemoPayload` puis remplaçait `memoPayload = validation.payload`, ce qui expandait les clés courtes en clés longues. Le format on-chain était `{"xcannes":"conversion","base":"EUR",...}` au lieu de `{"xc":"cv","b":"EUR",...}`.

Ceci annulait complètement le bénéfice du format v2 compact et créait une incohérence : le serveur (`activationRoutes.js`) encodait en compact v2, le frontend en expanded.

**Corrections appliquées dans `xrplMemo.js`** :
1. Suppression de `memoPayload = validation.payload` — le payload original (compact) est conservé
2. Remplacement du magic number `900` par `MEMO_MAX_JSON_BYTES` importé depuis `xcannesMemoSchemas`
3. Ajout de `MEMO_MAX_JSON_BYTES` aux imports et exports du frontend

**Incohérences nettoyées** :
- Double validation (builders + `buildXrplJsonMemo`) : conservée comme filet de sécurité, documentée par commentaire
- Magic number `900` → constante partagée `MEMO_MAX_JSON_BYTES`
- Frontend et serveur encodent maintenant le même format compact v2

**Résultat** : **8/8 vitest pass**, **87/87 backend pass**, round-trip complet vérifié.

---

## Couverture d'utilisation (frontend → on-chain → replay)

| Hook frontend | Builder utilisé | Statut |
|---------------|----------------|--------|
| `useWalletActivation.js` | `buildWalletLabelMemo` → `buildXrplJsonMemo` | ✅ |
| `useSwapConversion.js` | `buildConversionMemo` → `buildXrplJsonMemo` | ✅ |
| `useSendTransaction.js` | `buildPayreqMemo` → `buildXrplJsonMemo` | ✅ |
| `useSendTransaction.js` | `buildMoonpayMemo` → `buildXrplJsonMemo` | ✅ |
| `activationRoutes.js` (serveur) | `buildWalletLabelMemo` + hex encode | ✅ |

Le wallet natif (`xcannes-wallet-native/`) n'utilise pas directement les memo schemas — il délègue la signature au PWA/serveur. Pas de risque de desync.

---

## Résumé des actions

| # | Priorité | Action | Statut |
|---|----------|--------|--------|
| 1 | ~~Haute~~ | ~~Corriger les assertions v1 dans `xrplMemo.test.js`~~ | ✅ FAIT (8/8 pass) |
| 2 | ~~Moyenne~~ | ~~Unifier les 2 copies de `xcannesMemoSchemas.js`~~ → test de sync automatisé (15 tests) | ✅ FAIT (memoSchemaSync.test.js) |
| 3 | ~~Basse~~ | ~~Exporter `getMemoMetricsSnapshot`~~ | ✅ FAIT (export + 3 tests) |
| 4 | ~~Moyenne~~ | ~~Garde de taille max sur le JSON memo avant encodage hex~~ | ✅ FAIT (MEMO_MAX_JSON_BYTES=900) |
| 5 | **Haute** | ~~`buildXrplJsonMemo` encode en expanded au lieu de compact~~ | ✅ FAIT (compact v2 conservé, -28% à -59% on-chain) |
| 6 | **Haute** | Compression zlib des memos on-chain (obfuscation) | ✅ FAIT (pako/zlib + backward-compat + 11 tests) |
