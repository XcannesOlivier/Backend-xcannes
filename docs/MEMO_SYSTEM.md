# Système de Memos XCANNES — Reconstruction on-chain du Wallet

## Vue d'ensemble

Le wallet Xcannes repose sur un principe fondamental : **zéro base de données, 100% on-chain**. Toute l'activité du wallet (nommage, allocations, conversions, paiements) est encodée dans des **memos XRPL** attachés aux transactions. L'état du wallet est reconstruit à chaque ouverture en rejouant l'intégralité des transactions dans l'ordre chronologique.

---

## Les 6 types de memos

Chaque action utilisateur produit un payload JSON typé, préfixé par `xcannes` et versionné via un `schema`.

### 1. `wallet_label` — Nommage du wallet

Déclenché lors de l'activation initiale ou du renommage du wallet.

```json
{
  "xcannes": "wallet_label",
  "schema": "wallet_label_v1",
  "v": 1,
  "label": "Mon Wallet",
  "defaultCurrency": "EUR"
}
```

- **Transaction** : self-payment de 1 drop XRP (ou TrustSet RLUSD)
- **Coût** : quasi nul (frais réseau XRPL uniquement)
- **Sur TrustSet RLUSD** : lors de l'activation initiale via le `WalletSetupDropdown` (Step 2), le `wallet_label` est attaché directement au memo de la transaction TrustSet. Cela permet au système de détecter le nom du wallet dès l'activation de la trustline, sans transaction supplémentaire.
- **Fichiers** : `useWalletLabel.js`, `WalletDashboard.jsx`, `WalletSetupDropdown.jsx`

### 2. `currency_line` — Activation d'une devise (legacy)

Historiquement, activer une ligne de devise nécessitait un memo on-chain. Ce memo reste supporté par le replay pour la rétrocompatibilité, mais **les lignes sont désormais activées automatiquement et gratuitement** lors de la première opération (conversion, paiement reçu, etc.).

```json
{
  "xcannes": "currency_line",
  "schema": "currency_line_v1",
  "v": 1,
  "action": "activate",
  "currencyCode": "EUR"
}
```

- **Transaction** : self-payment 1 drop XRP + memo (legacy uniquement)
- **Effet replay** : marque la ligne active dans `state.lines` (redondant avec l'auto-activation)

### 3. `conversion` — Swap entre devises virtuelles

Conversion d'une allocation RLUSD d'une devise vers une autre (ex. EUR → GBP).

```json
{
  "xcannes": "conversion",
  "schema": "conversion_v1",
  "v": 1,
  "base": "EUR",
  "quote": "GBP",
  "amountBase": 100,
  "amountRlusd": 117.50,
  "amountRlusdGross": 118.69,
  "spreadRlusd": 1.19,
  "fxRate": 1.175,
  "fxSource": "fawaz",
  "lineStates": [
    { "currencyCode": "EUR", "allocatedRlusdAfter": 350.00 },
    { "currencyCode": "GBP", "allocatedRlusdAfter": 317.50 }
  ]
}
```

- **Transaction** : self-payment 1 drop XRP + paiement du spread en RLUSD vers `XCANNES_SPREAD_WALLET_ADDRESS`
- **Spread** : 1% fixe (`FIXED_FX_FEE_FRACTION = 0.01`)
- **Effet replay** : débite `base`, crédite `quote` via `adjustLineAllocation()`
- **Fichiers** : `useSwapConversion.js`

### 4. `payreq` — Envoi ou réception de paiement

Paiement RLUSD à/d'un autre utilisateur, taggé vers une devise cible.

```json
{
  "xcannes": "payreq",
  "schema": "payreq_v1",
  "v": 1,
  "targetCurrencyCode": "EUR",
  "amountRlusd": 100,
  "fxRate": 1.08,
  "fxSource": "fawaz",
  "direction": "send",
  "note": "Loyer février"
}
```

- **Transaction** : Payment RLUSD vers l'adresse destinataire + memo
- **Effet replay** :
  - `send` → débite la ligne cible (`-amountRlusd`)
  - `receive` → crédite la ligne cible (`+amountRlusd`), **auto-active la ligne** si elle n'existait pas
- **Fichiers** : `WalletDashboard.jsx`, `WalletDashboardSendModal.jsx`, `WalletDashboardPayreqModal.jsx`

#### Règles de paiement payreq

| Cas | Transactions | Spread | Comportement |
|-----|-------------|--------|---------------|
| Même devise (ex. EUR → EUR) | **1 tx** (RLUSD direct) | **0%** | Débit direct de la ligne cible |
| Devise différente (ex. EUR → GBP) | **2 tx** (conversion + paiement) | **1%** | Conversion FX puis envoi RLUSD |

- **Sélecteur de devise** : l'expéditeur peut choisir de payer depuis une devise différente de celle demandée (ex. payer en GBP une demande en EUR)
- **Notification** : un bandeau orange informe l'utilisateur quand la devise de paiement diffère de la devise demandée
- **Memo** : le `targetCurrencyCode` contient toujours la devise **demandée** par le destinataire, pas celle utilisée pour payer

### 5. `allocation_adjust` — Ajustement manuel d'allocation

Réallouer manuellement du RLUSD entre le pool libre et une ligne de devise.

```json
{
  "xcannes": "allocation_adjust",
  "schema": "allocation_adjust_v1",
  "v": 1,
  "action": "allocate",
  "currencyCode": "EUR",
  "amountRlusd": 50,
  "allocatedRlusdAfter": 400.00,
  "reason": "Rebalancing"
}
```

Supporte aussi les ajustements batch via le champ `adjustments[]`.

- **Transaction** : self-payment 1 drop XRP + memo
- **Actions** : `allocate` (pool → ligne) ou `deallocate` (ligne → pool)
- **Fichiers** : `WalletDashboardAdjustModal.jsx`

### 6. `moonpay` — Achat / vente fiat via MoonPay

Entrée ou sortie de fiat via MoonPay.

```json
{
  "xcannes": "moonpay",
  "schema": "moonpay_v1",
  "v": 1,
  "side": "buy",
  "currencyCode": "EUR",
  "amountRlusd": 200,
  "amount": 185.19,
  "provider": "moonpay"
}
```

- **Transaction** : Payment RLUSD entrant (buy) ou sortant (sell)
- **Effet replay** : enregistre un mouvement `MOONPAY_BUY` ou `MOONPAY_SELL`

---

## Pipeline d'encodage (front-end)

```
Action utilisateur
    │
    ▼
Builder spécifique                    Ex: buildConversionMemo({ base, quote, ... })
    │                                     → valide les champs obligatoires
    ▼                                     → normalise (uppercase, trim...)
createXcannesMemoPayload(type, data)      → injecte xcannes, schema, v
    │
    ▼
buildXrplJsonMemo(payload)
    │
    ├─ validateXcannesMemoPayload(mode: 'create')   ← validation stricte du schema
    ├─ JSON.stringify(payload)
    ├─ Buffer.from(json, 'utf8').toString('hex')    ← encode en hexadécimal
    │
    ▼
Objet XRPL Memo standard :
[{
  Memo: {
    MemoData:   "7B227863616E6E6573...",                        // payload JSON → hex
    MemoType:   "5843414E4E4553",                               // "XCANNES" → hex
    MemoFormat: "6170706C69636174696F6E2F6A736F6E"              // "application/json" → hex
  }
}]
    │
    ▼
Injecté dans tx.Memos → signé via Xcannes Wallet (PWA / Native) → soumis au XRPL
```

### Fichiers impliqués

| Fichier | Rôle |
|---------|------|
| `Xcannes-/src/utils/xcannesMemoSchemas.js` | 6 schemas, validation, builders (`buildConversionMemo`, etc.) |
| `Xcannes-/src/utils/xrplMemo.js` | Encodage hex, `buildXrplJsonMemo()`, décodage |
| `utils/xcannesMemoSchemas.js` | Version back-end (identique, partagée via copie) |

---

## Pipeline de reconstruction / replay (back-end)

Quand un utilisateur ouvre son wallet, le serveur :

```
1. Récupère TOUTES les transactions XRPL de l'adresse
       │
       ▼
2. sortByLedgerIndex()          ← tri chronologique par ledger index
       │
       ▼
3. Pour chaque tx (dédupliquée par txHash) :
       │
       ├─ extractXcannesMemoEntries(tx.Memos)
       │      ├─ isXcannesMemo()        ← vérifie MemoType = "XCANNES"
       │      ├─ decodeHexToUtf8()      ← hex → UTF-8
       │      ├─ JSON.parse()           ← string → objet
       │      └─ validateXcannesMemoPayload(mode: 'parse')  ← validation souple
       │
       ▼
4. applyMemoEntry(state, entry, meta)
       │
       ├─ wallet_label   → applyWalletLabelMemo()    → state.walletLabel
       ├─ currency_line  → applyCurrencyLineMemo()    → state.lines[code].active = true (legacy)
       ├─ conversion     → applyConversionMemo()      → ±allocatedRlusd sur 2 lignes (auto-active)
       ├─ payreq         → applyPayreqMemo()          → ±allocatedRlusd sur 1 ligne (auto-active)
       ├─ allocation_adj → applyAllocationAdjustMemo() → ±allocatedRlusd
       └─ moonpay        → applyMoonpayMemo()         → mouvement enregistré
       │
       ▼
5. État final reconstruit :
   {
     walletLabel: "Mon Wallet",
     lines: Map {
       "EUR" → { active: true, allocatedRlusd: 450.23 },
       "GBP" → { active: true, allocatedRlusd: 200.00 },
     },
     totalConversionFeesRlusd: 12.50,
     partial: false
   }
```

### Fichier : `services/walletOnchainReplay.js` (870 lignes)

Deux variantes :
- `replayWalletTransactions()` — reconstruction de l'état seul
- `replayWalletTransactionsDetailed()` — état + liste des mouvements (pour les relevés)

---

## Système d'anchors (réconciliation)

Les anchors sont le **mécanisme de sécurité** contre la dérive cumulative.

### Principe

Chaque memo `conversion`, `allocation_adjust` et `payreq` peut embarquer un champ `allocatedRlusdAfter` (ou `lineStates[]`) qui donne l'**état absolu** de la ligne après l'opération :

```json
"lineStates": [
  { "currencyCode": "EUR", "allocatedRlusdAfter": 450.23 },
  { "currencyCode": "GBP", "allocatedRlusdAfter": 200.00 }
]
```

### En mode `anchorMode: true`

Au lieu d'empiler les deltas (`+50`, `-30`, `+100`…), le replay utilise le **dernier anchor** comme valeur de référence absolue. Si un anchor est manquant pour une ligne active, `state.partial = true` alerte que l'état est potentiellement incomplet.

### Pourquoi c'est important

Sans anchors, une dérive ou un memo corrompu pourrait propager une erreur sur toutes les opérations suivantes. Avec les anchors, chaque transaction « resynchronise » l'allocation à la valeur réelle.

---

## Invariant fondamental

Après le replay, `computeReplayInvariants()` vérifie :

$$\sum_{\text{lignes}} \text{allocatedRlusd} \leq \text{RLUSD}_{\text{on-chain}}$$

| Champ | Signification |
|-------|---------------|
| `rlusdOnChain` | Balance RLUSD réelle sur le ledger |
| `totalAllocatedRlusd` | Somme des allocations de toutes les lignes |
| `poolRlusd` | RLUSD libre = `rlusdOnChain - totalAllocatedRlusd` |
| `invariantOk` | `true` si pas de surallocation |
| `excessAllocatedRlusd` | Surallocation si > 0 (erreur) |

---

## Relevés et visibilité des transactions

Le système de relevés (`walletStatement.js`) construit un historique par devise avec soldes courants. Certaines transactions on-chain sont filtrées ou remappées.

### Transactions visibles dans les relevés

| Type | Relevé | Description |
|------|--------|-------------|
| `PAYMENT_IN` / `PAYMENT_OUT` | Devise cible | Paiements RLUSD entre utilisateurs |
| `CONVERSION` | Base et quote | Swaps entre devises virtuelles |
| `XRPL_PAYMENT_IN` / `XRPL_PAYMENT_OUT` | USD | Paiements RLUSD natifs XRPL (remappés RLUSD → USD) |
| `MOONPAY_BUY` / `MOONPAY_SELL` | Devise cible | Achats/ventes fiat via MoonPay |

### Transactions masquées

| Type | Raison |
|------|--------|
| `WALLET_LABEL` | Opération système (nommage), aucun impact financier |
| `CURRENCY_LINE_ACTIVATE` | Legacy, aucun impact financier |
| `XRPL_TRUSTLINE_ADD` / `XRPL_TRUSTLINE_REMOVE` | Opération système, utilisé uniquement pour la validation interne de la trustline RLUSD |

### Règles de mappage XRP / RLUSD

- **XRP** : aucune transaction native n'apparaît dans les relevés. Seul le solde s'affiche dans la ligne XRP du relevé global.
- **USD** : les transactions RLUSD natives XRPL sont remappées `RLUSD → USD` et apparaissent dans le relevé USD.
- **RLUSD** : vue pool/non-alloué (usage interne).

---

## Résolution des taux de change

Lors de la création d'un memo `conversion` ou `payreq`, le taux FX est résolu en cascade :

```
1. Fawaz FX EOD       ← taux de clôture journalier (source unique)
```

Le taux et sa source sont enregistrés dans le memo (`fxRate`, `fxSource`) pour traçabilité.

> Note : La résolution "XRPL Ticker" (orderbook on-chain) n'est pas implémentée. Seul Fawaz EOD est utilisé.

---

## Résumé de l'architecture

```
┌─────────────────────────────────────────────────────────┐
│                     FRONT-END                           │
│                                                         │
│  Action utilisateur                                     │
│       │                                                 │
│       ▼                                                 │
│  buildXxxMemo()  →  buildXrplJsonMemo()  →  Memos hex  │
│       │                                                 │
│       ▼                                                 │
│  Xcannes Wallet (PWA/Native)  →  signe + soumet tx XRPL       │
└────────────────────────────┬────────────────────────────┘
                             │
                    ┌────────▼────────┐
                    │   XRP LEDGER    │
                    │  (immuable)     │
                    └────────┬────────┘
                             │
┌────────────────────────────▼────────────────────────────┐
│                     BACK-END                            │
│                                                         │
│  Fetch txs  →  decode hex  →  parse JSON  →  validate  │
│       │                                                 │
│       ▼                                                 │
│  replayWalletTransactions()                             │
│       │                                                 │
│       ▼                                                 │
│  État complet : label, lignes, allocations, mouvements  │
│       │                                                 │
│       ▼                                                 │
│  computeReplayInvariants()  →  vérification cohérence   │
└─────────────────────────────────────────────────────────┘
```

---

## Fichiers clés

| Fichier | Lignes | Rôle |
|---------|--------|------|
| `Xcannes-/src/utils/xcannesMemoSchemas.js` | ~566 | Schemas, validation, builders (front) |
| `Xcannes-/src/utils/xrplMemo.js` | ~215 | Encodage/décodage hex XRPL (front) |
| `utils/xcannesMemoSchemas.js` | ~566 | Schemas, validation (back — copie) |
| `services/walletOnchainReplay.js` | ~870 | Replay : reconstruction complète de l'état |
| `services/walletStatement.js` | — | Relevés par devise avec soldes courants |
| `Xcannes-/src/utils/walletSpread.js` | — | Calcul du spread, construction tx spread |

---

## Tests

| Fichier | Couverture |
|---------|------------|
| `tests/xcannesMemoSchemas.test.js` | Validation des 6 schemas, builders, edge cases |
| `tests/walletOnchainReplay.test.js` | Replay complet, anchors, invariants, déduplication |
| `tests/walletStatement.test.js` | Relevés, soldes courants |
