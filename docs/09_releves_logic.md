# Logique des releves (global + par ligne de compte)

## Perimetre
Ce document decrit la logique des releves du wallet XCANNES :
- releve global (toutes devises consolidees)
- releve par ligne de compte (par devise)
- relation avec les mouvements internes et les paiements XRPL

## Description simple (sans jargon)
- Le relevé global est la vue d ensemble: il liste ce qui entre et sort du wallet, toutes devises confondues.
- Le relevé par devise ne montre que ce qui concerne une devise précise (ex: EUR), avec le solde qui évolue.
- Chaque action (payer, recevoir, convertir, activer une ligne) crée une "ligne" dans l historique.
- Le système garde un journal interne et, quand c est possible, l associe aux transactions XRPL.
- Les exports (PDF/CSV) et le hash résument la version affichée au moment où l utilisateur exporte.

## Vision on-chain (memos) : actuel vs cible
### Actuel (DB)
- Source de verite: collections internes (`wallet_movements`, `wallet_currency_lines`, `wallet_xrpl_payments`).
- Le releve est construit depuis ces tables, puis affiche/exporte.
- Les memos XRPL servent surtout a enrichir/qualifier les mouvements via le worker.

### Cible (memos)
- Source de verite: XRPL (transactions + memos), sans DB locale.
- Le releve est reconstruit en rejouant l historique XRPL (tri par ledgerIndex), en appliquant les regles memo.
- Les soldes et lignes de compte sont derives du replay, pas d un stockage serveur.

### Tableau Actuel vs Cible (sources, calculs, risques)
| Axe | Actuel (DB) | Cible (memos) | Risques / points d attention |
| --- | --- | --- | --- |
| Sources | Collections internes + sync XRPL | XRPL (tx + memos) uniquement | Cible depend d un indexer full-history |
| Calculs | Solde par lecture DB + enrichissement local | Solde par replay deterministe | Erreurs si memos incomplets/incoherents |
| Ordre | Tri par _id Mongo | Tri par ledgerIndex | Backfill DB vs ordre XRPL |
| Disponibilite | Rapide, local | Plus lent sans cache | Besoin de cache/snapshot |
| Exports | Base sur pages chargees | Base sur replay complet | Risque de releve partiel si replay limite |
| Audit | Donnees modifiables cote server | Traçabilite on-chain | Gestion des cas sans memo |

### Schema de replay (memos)
```
XRPL (account_tx full history)
  -> filtrer paiements RLUSD
  -> extraire memos XCANNES
  -> trier par ledgerIndex (+ tx index)
  -> dedupliquer par txHash
  -> appliquer regles memo
       - wallet_label
       - currency_line activate/delete
       - conversion (gross/net)
       - payreq/manual/spread
       - allocation_adjust
  -> etat reconstruit
       - walletLabel
       - lignes (active, allocatedRlusd)
       - totalConversionFeesRlusd
  -> relevé (global + par devise)
```

### Impacts sur API / UI (vision memos)
#### API
- Remplacer la source `/wallet/statement` (DB) par un endpoint de replay XRPL (ou service interne).
- Ajouter un mode de pagination base sur `ledgerIndex`/`txHash` (au lieu du cursor Mongo).
- Exposer un parametre de periode (since/until) pour limiter le replay.
- Clarifier les champs renvoyes: `amountRlusd` vs `displayAmount` (memo).

#### UI
- Relevé global: afficher le statut "on-chain replay" + date du dernier ledger rejoue.
- Relevé devise: distinguer montants RLUSD vs montants devise (si memo fournit `displayAmount`).
- Onglet XRPL: pourrait devenir la source principale (plus besoin de double affichage).
- Exports/hash: baser sur le replay complet ou indiquer "relevé partiel" si periode limitee.

### Plan de migration (par etapes)
1. **Spec memos unique**
   - Valider formats memos (schemas, champs obligatoires, version).
   - Geler la logique de replay (regles deterministes).
2. **Replay minimal (read-only)**
   - Creer un service/endpoint de replay XRPL en parallele (sans remplacer l actuel).
   - Comparer les sorties avec la DB sur quelques wallets tests.
3. **Mode hybride**
   - UI: ajout d un toggle "releve on-chain" (beta) ou parametre env.
   - API: exposer `source=onchain|db`.
4. **Alignement UI/Exports**
   - Uniformiser champs (montants RLUSD vs montants affiches).
   - Hash/CSV basés sur replay quand `source=onchain`.
5. **Deprecation DB**
   - Arreter l ecriture `wallet_movements` (ou la mettre en fallback).
   - `wallet/statement` devient un proxy du replay.
6. **Nettoyage / Observabilite**
   - Metriques replay (temps, erreurs, couverture memos).
   - Documentation finale + suppression code DB obsolete.

## Sources code (audit)
- `services/apiServer.js` (endpoints `/wallet/statement`, `/wallet/xrpl/payments`, allocations, conversions, pending)
- `services/walletStatement.js` (calculs de delta et running balance)
- `services/xrplPaymentSyncWorker.js` (sync XRPL -> mouvements)
- `Xcannes-/src/components/wallet/modals/WalletDashboardStatementModals.jsx` (chargement UI)
- `Xcannes-/src/components/wallet/statements/GlobalStatement.jsx`
- `Xcannes-/src/components/wallet/statements/CurrencyStatement.jsx`
- `Xcannes-/src/utils/statementExport.js`

## Donnees principales
### Collection `wallet_movements`
Mouvement unifie (utilise par le releve global + filtre par devise).
Champs observees:
- `movementId` (unique)
- `address`
- `kind` (ex: `ALLOCATE_SET`, `DEALLOCATE_SET`, `CONVERT`, `ALLOCATE_CONVERT`, `DEALLOCATE_CONVERT`, `CONVERSION`, `PAYMENT_IN`, `PAYMENT_OUT`)
- `fromCurrencyCode`, `toCurrencyCode`
- `currencyCodes` (array des devises impliquees)
- `amountRlusd`
- `fxRate`, `fxSource` (optionnel)
- `note` (optionnel)
- `txHash` (optionnel)
- `createdAt`

### Collection `wallet_currency_lines`
- `allocatedRlusd` par devise (allocation off-chain)
- `active` (ligne active ou non)

### Collection `wallet_xrpl_payments`
- paiements XRPL indexes pour l onglet ledger du releve devise.

## Generation des mouvements (resume)
1. **Allocation manuelle** (`POST /wallet/currency-lines`)
   - delta allocation = `ALLOCATE_SET` (credit) ou `DEALLOCATE_SET` (debit)
   - movement enregistre dans `wallet_movements`

2. **Conversion interne** (`POST /wallet/convert`)
   - `kind = CONVERT` (conversion entre 2 lignes)
   - `kind = ALLOCATE_CONVERT` ou `DEALLOCATE_CONVERT` quand la conversion implique le pool RLUSD
   - movement enregistre dans `wallet_movements`

3. **Sync XRPL (worker)**
   - `PAYMENT_IN` quand un paiement RLUSD entrant est attribue a une ligne active
   - `PAYMENT_OUT` quand un paiement RLUSD sortant debite une ligne choisie
   - `CONVERSION` quand un memo XRPL indique une conversion on-chain
   - si la ligne cible est inactive: `wallet_pending_allocations` puis activation manuelle (voir point 4)

4. **Activation de pending allocations** (`POST /wallet/pending-allocations/activate`)
   - creation de mouvements `PAYMENT_IN` a partir des `pending` puis suppression des pending

## Releve global
### API
`GET /wallet/statement` sans `currencyCode`
- params: `address` (requis), `limit` (1..500, defaut 100), `cursor` (ObjectId)
- filtre: `{ address }`
- tri: `sort({ _id: -1 })`
- response: `{ movements, hasMore, cursorNext }`

### UI
- charge via `WalletDashboardStatementModals` (100 items/page)
- `GlobalStatement` affiche:
  - soldes (tokens)
  - activite recente (mouvements)
  - statut ledger (presence de `txHash` dans les mouvements)
  - hash document + export CSV/PDF

## Releve par ligne de compte (devise)
### API
`GET /wallet/statement?currencyCode=XXX`
- params: `address`, `currencyCode`, `limit`, `cursor`, `balanceAfterRlusd`
- filtre: `{ address, currencyCodes: normalizedCurrency }`
- tri: `sort({ _id: -1 })`
- `currentBalanceRlusd` = `balanceAfterRlusd` (si fourni) sinon `wallet_currency_lines.allocatedRlusd`
- response:
  - `currentAllocatedRlusd`, `hasCurrencyLine`
  - `movements` enrichis
  - `transactions` derives
  - `hasMore`, `cursorNext`, `balanceAfterRlusdNext`

### Calculs (`buildCurrencyStatement`)
- `deltaRlusd` pour une devise:
  - `+amountRlusd` si `toCurrencyCode == currency`
  - `-amountRlusd` si `fromCurrencyCode == currency`
  - `0` sinon
- running balance calcule en ordre **descendant** (dernier mouvement -> plus ancien)
  - `balanceAfterRlusd` (etat courant)
  - `balanceBeforeRlusd = balanceAfterRlusd - delta`
- `transactions` = mouvements avec `delta != 0` **hors** kinds `ALLOCATE*` / `DEALLOCATE*`
  - `category`: receive / send / exchange
  - `type`: credit / debit
  - `amount`: `abs(deltaRlusd)`
  - `runningBalance`: `balanceAfterRlusd`
  - `counterparty`: toujours `XCANNES`

### UI
- `CurrencyStatement` affiche les `transactions` (onglet statement)
- filtrage local (all/credit/debit/conversion)
- export CSV/PDF base sur le **filtre actif**
- hash document base sur le **filtre actif**
- onglet XRPL (ledger) utilise `/wallet/xrpl/payments` pour `XRP|RLUSD|XCS`

## Releve XRPL (onglet ledger)
`GET /wallet/xrpl/payments`
- params: `address`, `currencyCode`, `direction` (send|receive), `limit`, `cursor`, `days` (defaut 365), `since`
- tri: `sort({ _id: -1 })`
- source: `wallet_xrpl_payments` (alimente par `xrplPaymentSyncWorker`)

## Exports et hash
- `sha256Hex` via `window.crypto.subtle` (fallback FNV)
- **Global statement hash**: wallet + periode + total + tokens + mouvements
- **Currency statement hash**: wallet + devise + periode + balance + **transactions filtrees**
- CSV global: champs `created_at`, `kind`, `from_currency`, `to_currency`, `amount_rlusd`, `fx_rate`, `fx_source`, `tx_hash`, `total_balance_usd`, `ledger_status`, `doc_hash`
- CSV devise: champs `date`, `type`, `category`, `description`, `amount`, `running_balance`, `statement_balance`, `counterparty`, `currency`, `ledger_status`, `ledger_index`, `doc_hash`

## Points d audit (ecarts / risques)
- **Ordre chronologique**: les listes sont triees par `_id` (ordre d insertion), pas par `createdAt`. Les evenements backfill (pending) peuvent apparaitre hors chronologie.
- **Conversions filtrees**: `ALLOCATE_CONVERT` / `DEALLOCATE_CONVERT` sont exclus des transactions (filtre `ALLOCATE*`). Ces conversions ne s affichent pas dans le releve devise.
- **Unites affichees**: les transactions utilisent `amountRlusd` mais l UI les affiche comme montant de la devise courante (risque de confusion si la ligne est denominee en units locales).
- **Balance UI**: `balance` provient de `selectedStatementToken.value` (units locales pour les lignes off-chain). Les stats (opening/net) peuvent diverger des allocations RLUSD.
- **Pagination et running balance**: la coherence depend du param `balanceAfterRlusd` renvoye au client. Si la ligne change entre deux pages, les running balances peuvent deriver.
- **Releve partiel**: export/hash ne couvrent que les pages chargees et le filtre courant. Un releve peut etre incomplet si l utilisateur ne charge pas toute l histoire.
