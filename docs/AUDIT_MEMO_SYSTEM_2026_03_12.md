# Audit — Système de Memos XCANNES (Wallet Réel)

**Date** : 12 mars 2026  
**Périmètre** : Création et récupération des memos dans le frontend (PWA + Native) et le backend  

---

## 1. Vue d'ensemble

Le wallet Xcannes utilise un système **100% on-chain** basé sur des memos XRPL. Chaque action utilisateur produit un payload JSON typé, encodé en hexadécimal et attaché à une transaction XRPL. L'état complet du wallet est reconstruit (replay) en rejouant chronologiquement toutes les transactions.

**5 types de memos** sont définis dans `XCANNES_MEMO_SCHEMAS`.

---

## 2. Liste complète des types de memos

| # | Type | Schema | Version | Description |
|---|------|--------|---------|-------------|
| 1 | `wallet_label` | `xcannes-wallet-label-v1` | 1 | Nommage du wallet (activation initiale ou renommage) |
| 2 | `currency_line` | `xcannes-currency-line-v1` | 1 | Activation d'une ligne de devise (legacy) |
| 3 | `conversion` | `xcannes-convert-v1` | 1 | Swap FX entre devises virtuelles |
| 4 | `payreq` | `xcannes-payreq-v1` | 1 | Envoi ou réception de paiement RLUSD |
| 5 | `moonpay` | `xcannes-moonpay-v1` | 1 | Achat / vente fiat via MoonPay |

> **Note** : Le type `allocation_adjust` (`xcannes-allocation-v1`) a été **supprimé le 12 mars 2026**. Le schema, le builder, le replay, les anchors, les tests et les relevés associés ont été intégralement retirés du code. Un nouveau système de réconciliation automatique est prévu pour le remplacer.

---

## 3. Détail par type de memo

### 3.1 `wallet_label` — Nommage du wallet

**Payload JSON** :
```json
{
  "xcannes": "wallet_label",
  "schema": "xcannes-wallet-label-v1",
  "v": 1,
  "label": "Mon Wallet",
  "defaultCurrency": "EUR"
}
```

| Champ | Requis | Validation |
|-------|--------|------------|
| `label` | ✅ | 1-2 mots, chaque mot max 7 chars, lettres uniquement (`/^[A-Za-z]+$/`) |
| `defaultCurrency` | ❌ | Code devise normalisé (2-12 chars) |

**Transaction XRPL** : Self-payment 1 drop XRP ou TrustSet RLUSD (activation initiale)

**Création frontend** :
- [Xcannes-/src/components/wallet/hooks/useWalletActivation.js](../Xcannes-/src/components/wallet/hooks/useWalletActivation.js) — lors du TrustSet RLUSD initial  

**Création backend** :
- [services/routes/activationRoutes.js](../services/routes/activationRoutes.js) — route `POST /wallet/prepare-activation`

**Replay backend** : `applyWalletLabelMemo()` → met à jour `state.walletLabel` (le memo le plus récent par `ledgerIndex` gagne)

---

### 3.2 `currency_line` — Activation de ligne de devise (LEGACY)

**Payload JSON** :
```json
{
  "xcannes": "currency_line",
  "schema": "xcannes-currency-line-v1",
  "v": 1,
  "action": "activate",
  "currencyCode": "EUR",
  "allocatedRlusdAfter": 0
}
```

| Champ | Requis | Validation |
|-------|--------|------------|
| `action` | ✅ | Valeurs autorisées : `activate` |
| `currencyCode` | ✅ | Code devise normalisé |
| `allocatedRlusdAfter` | ❌ | Nombre ≥ 0 (anchor) |

**Statut** : ⚠️ **LEGACY** — Les lignes sont désormais auto-activées lors de la première opération. Ce type reste supporté par le replay pour la rétrocompatibilité.

**Création frontend** : Aucun composant n'appelle `buildCurrencyLineMemo()` — le builder est exporté uniquement pour les tests.

**Création backend** : Aucune route ne crée ce type de memo.

**Replay backend** : `applyCurrencyLineMemo()` → marque `line.active = true`. L'action `'delete'` est ignorée silencieusement.

---

### 3.3 `conversion` — Swap FX entre devises

**Payload JSON** :
```json
{
  "xcannes": "conversion",
  "schema": "xcannes-convert-v1",
  "v": 1,
  "base": "EUR",
  "quote": "GBP",
  "amountRlusd": 117.50,
  "amountRlusdGross": 118.69,
  "amountBase": 100,
  "amountQuote": null,
  "fxRate": 1.175,
  "fxSource": "FAWAZ",
  "spreadRlusd": 1.19,
  "spreadTier": null,
  "lineStates": [
    { "currencyCode": "EUR", "allocatedRlusdAfter": 350.00 },
    { "currencyCode": "GBP", "allocatedRlusdAfter": 317.50 }
  ]
}
```

| Champ | Requis | Validation |
|-------|--------|------------|
| `base` | ✅ | Code devise normalisé |
| `quote` | ✅ | Code devise normalisé |
| `amountRlusd` | ✅ | Nombre > 0 (montant net) |
| `amountRlusdGross` | ⚠️ | Requis pour les paires non-XRPL si `amountBase + fxRate` absents |
| `amountBase` | ❌ | Nombre ≥ 0 |
| `amountQuote` | ❌ | Nombre ≥ 0 |
| `fxRate` | ❌ | Nombre > 0 |
| `fxSource` | ❌ | String normalisé uppercase |
| `spreadRlusd` | ❌ | Nombre ≥ 0 (montant du spread 1%) |
| `spreadTier` | ❌ | String |
| `lineStates` | ❌ | Tableau d'anchors `[{ currencyCode, allocatedRlusdAfter }]` |

**Transaction XRPL** : Self-payment 1 drop XRP + paiement du spread en RLUSD vers `XCANNES_SPREAD_WALLET_ADDRESS`

**Création frontend** :
- [Xcannes-/src/components/wallet/hooks/useSwapConversion.js](../Xcannes-/src/components/wallet/hooks/useSwapConversion.js) — lors d'un swap

**Création backend** : Aucune (construit côté client uniquement)

**Replay backend** : `applyConversionMemo()` → débite `base`, crédite `quote`, accumule les frais dans `state.totalConversionFeesRlusd`. Mouvement : `CONVERSION`.

---

### 3.4 `payreq` — Paiement envoyé / reçu

**Payload JSON** :
```json
{
  "xcannes": "payreq",
  "schema": "xcannes-payreq-v1",
  "v": 1,
  "origin": "payreq",
  "targetCurrencyCode": "EUR",
  "amountRlusd": 100,
  "displayAmount": 92.59,
  "displayCurrencyCode": "EUR",
  "fxRate": 1.08,
  "fxSource": "FAWAZ",
  "allocatedRlusdAfter": 350.00,
  "note": "Loyer février"
}
```

| Champ | Requis | Validation |
|-------|--------|------------|
| `origin` | ✅ (create) | Valeurs autorisées : `payreq`, `manual`, `spread` |
| `targetCurrencyCode` | ✅ | Code devise normalisé |
| `amountRlusd` | ✅ | Nombre > 0 |
| `displayAmount` | ❌ | Nombre ≥ 0 |
| `displayCurrencyCode` | ❌ | Code devise (défaut = `targetCurrencyCode`) |
| `fxRate` | ❌ | Nombre > 0 |
| `fxSource` | ❌ | String uppercase |
| `allocatedRlusdAfter` | ❌ | Nombre ≥ 0 (anchor) |
| `note` | ❌ | String libre (message de l'utilisateur) |

**Origins** :
- `payreq` — paiement déclenché depuis une demande de paiement (PayreqModal)
- `manual` — paiement initié manuellement (SendModal)
- `spread` — transaction de frais de conversion FX (transaction sœur d'une conversion)

**Transaction XRPL** : Payment RLUSD vers le destinataire

**Création frontend** :
- [Xcannes-/src/components/wallet/hooks/useSendTransaction.js](../Xcannes-/src/components/wallet/hooks/useSendTransaction.js) — envoi avec conversion FX (lignes ~293-307) et envoi direct RLUSD (lignes ~419-439)

**Création backend** : Aucune (construit côté client uniquement)

**Replay backend** : `applyPayreqMemo()` — direction `send` → débite la ligne cible (`PAYMENT_OUT`), direction `receive` → crédite la ligne cible (`PAYMENT_IN`), auto-active la ligne si nécessaire.

---

### 3.5 `allocation_adjust` — **SUPPRIMÉ** _(12 mars 2026)_

> **Ce type de memo a été intégralement supprimé du code le 12 mars 2026.**
>
> L'ancien système `allocation_adjust` permettait de réconcilier manuellement les lignes de devises virtuelles après une dépense RLUSD externe (hors Xcannes). Il supportait les modes simple et batch (`adjustments[]`), avec les actions `allocate` et `deallocate`.
>
> **Raison de la suppression** : le système d'ajustement manuel n'a jamais été exposé côté UI (aucun composant frontend, aucune route backend). Le code était complet côté backend (schema, builder, replay, anchors, statements, tests) mais constituait du code mort. Il sera remplacé par un nouveau mécanisme de réconciliation automatique.
>
> **Éléments supprimés** :
> - Schema `xcannes-allocation-v1` et `VALID_ALLOC_ACTIONS` (backend + frontend)
> - `normalizeAllocationAdjustPayload()` (backend + frontend)
> - `buildAllocationAdjustMemo()` (backend + frontend + export `xrplMemo.js`)
> - `resolveAllocationActionSign()` et `applyAllocationAdjustMemo()` (`walletOnchainReplay.js`)
> - Support `allocation_adjust` dans `extractLineAnchors()` et `applyMemoEntry()`
> - Bypass `adjustment: true` dans `walletStatement.js` (les allocations internes sont désormais toujours filtrées)
> - 6 tests associés supprimés (2 schemas, 3 replay, 1 statement)
>
> **Infrastructure conservée** : `adjustLineAllocation()` reste en place (utilisé par `conversion` et `payreq`).

---

### 3.5 `moonpay` — Achat / vente fiat via MoonPay

**Payload JSON** :
```json
{
  "xcannes": "moonpay",
  "schema": "xcannes-moonpay-v1",
  "v": 1,
  "side": "buy",
  "provider": "moonpay",
  "currencyCode": "EUR",
  "amount": 185.19,
  "amountRlusd": 200
}
```

| Champ | Requis | Validation |
|-------|--------|------------|
| `side` | ✅ | Valeurs autorisées : `buy`, `sell` |
| `provider` | ✅ | String (défaut : `"moonpay"`) |
| `currencyCode` | ❌ | Code devise normalisé |
| `amount` | ❌ | Nombre > 0 (montant fiat) |
| `amountRlusd` | ❌ | Nombre > 0 |

**Transaction XRPL** : Payment RLUSD entrant (buy) ou sortant (sell)

**Création frontend** :
- [Xcannes-/src/components/wallet/hooks/useSendTransaction.js](../Xcannes-/src/components/wallet/hooks/useSendTransaction.js) — helper `buildMoonpaySellMemos()` (lignes ~24-40) — uniquement pour les ventes (`sell`) vers une destination MoonPay

**Création backend** : Aucune. Pour les achats (`buy`), le replay utilise une **heuristique legacy** : si une transaction porte un `moonpayTag` en direction `receive` mais aucun memo moonpay explicite, un mouvement `MOONPAY_BUY` synthétique est émis.

**Replay backend** : `applyMoonpayMemo()` — ⚠️ **Ne modifie pas les allocations de lignes** (pas d'appel à `adjustLineAllocation`). Émet uniquement un mouvement `MOONPAY_BUY` ou `MOONPAY_SELL`.

---

## 4. Matrice de création des memos

| Type de memo | Frontend PWA | Backend API | Wallet Native |
|---|---|---|---|
| `wallet_label` | ✅ `useWalletActivation.js` | ✅ `activationRoutes.js` | ❌ (signe seulement) |
| `currency_line` | ❌ (legacy, jamais appelé) | ❌ | ❌ |
| `conversion` | ✅ `useSwapConversion.js` | ❌ | ❌ |
| `payreq` | ✅ `useSendTransaction.js` | ❌ | ❌ |
| `moonpay` | ✅ `useSendTransaction.js` (sell) | ❌ | ❌ |

---

## 5. Pipeline d'encodage (front → XRPL)

```
Action utilisateur
    │
    ▼
build*Memo(data)                          // buildConversionMemo, buildPayreqMemo, etc.
    │  → createXcannesMemoPayload(type, data)
    │  → validateXcannesMemoPayload(mode: 'create')  ← validation stricte
    │
    ▼
buildXrplJsonMemo(payload)               // Xcannes-/src/utils/xrplMemo.js
    │  → JSON.stringify(payload)
    │  → Buffer.from(json).toString('hex')  ← encode hex
    │
    ▼
[{ Memo: { MemoData: hex, MemoType: "XCANNES"→hex, MemoFormat: "application/json"→hex } }]
    │
    ▼
Injecté dans tx.Memos → signé par Wallet (PWA/Native) → soumis au XRPL
```

---

## 6. Pipeline de replay (XRPL → état)

```
1. Fetch toutes les transactions XRPL
2. Tri par ledgerIndex (chronologique)
3. extractXcannesMemoEntries(tx.Memos)
   ├─ isXcannesMemo() → vérifie MemoType = "XCANNES"
   ├─ hex → UTF-8 → JSON.parse()
   └─ validateXcannesMemoPayload(mode: 'parse', allowLegacy: true)
4. applyMemoEntry(state, entry, meta)
   ├─ wallet_label   → state.walletLabel
   ├─ currency_line  → state.lines[code].active (legacy)
   ├─ conversion     → ±allocatedRlusd sur 2 lignes
   ├─ payreq         → ±allocatedRlusd sur 1 ligne
   └─ moonpay        → mouvement enregistré (pas d'alloc)
5. computeReplayInvariants() → Σ allocatedRlusd ≤ RLUSD on-chain
```

---

## 7. Constats et observations

### 7.1 Fonctionnalités non implémentées côté frontend

| Fonction | Statut |
|----------|--------|
| `buildCurrencyLineMemo` | Exporté pour tests uniquement. Legacy — les lignes sont auto-activées. |

### 7.2 Heuristique MoonPay Buy (legacy)

Le replay backend détecte les achats MoonPay **sans memo explicite** via un `moonpayTag` + direction `receive`. Ce cas legacy produit un mouvement `MOONPAY_BUY` synthétique. Ce n'est pas un 7ᵉ type de memo, mais une heuristique qui couvre les transactions antérieures à l'introduction du memo `moonpay`.

### 7.3 Moonpay et allocations

`applyMoonpayMemo()` **ne modifie pas les allocations de lignes**. Les achats/ventes MoonPay n'apparaissent que dans les mouvements (statements) mais ne modifient pas `allocatedRlusd`.

### 7.4 Système d'anchors

Les types `conversion`, `payreq` et `currency_line` supportent le champ `allocatedRlusdAfter` (ou `lineStates[]`), qui sert de point d'ancrage absolu pour recalibrer l'allocation lors du replay. Ce mécanisme protège contre la dérive cumulative.

### 7.5 Tolérance legacy (parsing vs. création)

| Mode | Marqueur `xcannes` | `schema` | `v` | `origin` (payreq) |
|------|---------------------|----------|-----|---------------------|
| `create` | ✅ Requis | ✅ Requis | ✅ Requis | ✅ Requis |
| `parse` | ❌ Optionnel (legacy) | ❌ Optionnel (legacy) | ❌ Optionnel (legacy) | ❌ Optionnel |

### 7.6 Cohérence front/back des schemas

Le fichier `xcannesMemoSchemas.js` existe en deux copies synchronisées manuellement :
- **Frontend** : `Xcannes-/src/utils/xcannesMemoSchemas.js`
- **Backend** : `utils/xcannesMemoSchemas.js`

Différences mineures :
- Le frontend utilise une implémentation locale de `normalizeCurrencyCode` (avec décodage hex XRPL browser-compatible)
- Le backend utilise `require('./currency')` pour `normalizeCurrencyCode` et `XRPL_ASSET_CODES`

Les 5 schemas, les builders et les règles de validation sont **identiques** entre les deux fichiers.

---

## 8. Fichiers clés audités

| Fichier | Rôle |
|---------|------|
| `Xcannes-/src/utils/xcannesMemoSchemas.js` | 5 schemas, validation, builders (front) |
| `Xcannes-/src/utils/xrplMemo.js` | Encodage hex XRPL, `buildXrplJsonMemo()` (front) |
| `Xcannes-/src/utils/walletSpread.js` | Calcul du spread 1%, construction tx spread |
| `Xcannes-/src/components/wallet/hooks/useWalletActivation.js` | Création memo `wallet_label` |
| `Xcannes-/src/components/wallet/hooks/useSwapConversion.js` | Création memo `conversion` |
| `Xcannes-/src/components/wallet/hooks/useSendTransaction.js` | Création memos `payreq` + `moonpay` (sell) |
| `utils/xcannesMemoSchemas.js` | 5 schemas, validation, builders (back) |
| `utils/memoMetrics.js` | Métriques de décodage/encodage des memos |
| `services/walletOnchainReplay.js` | Replay complet : extraction, validation, application |
| `services/walletStatement.js` | Relevés par devise avec soldes courants |
| `services/routes/activationRoutes.js` | Route `prepare-activation` (création `wallet_label` serveur) |
| `tests/xcannesMemoSchemas.test.js` | Tests des 5 schemas + builders |
| `tests/activationRoutes.test.js` | Tests d'activation avec round-trip hex |
| `tests/walletOnchainReplay.test.js` | Tests du replay complet |
