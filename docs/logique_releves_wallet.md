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

## Vision on-chain (memos) : legacy vs actuel
### Actuel (on-chain)
- Source de verite: XRPL (transactions + memos), sans DB locale.
- Le releve est reconstruit en rejouant l historique XRPL (tri par ledgerIndex), en appliquant les regles memo.
- Les soldes et lignes de compte sont derives du replay, pas d un stockage serveur.

### Legacy (DB, obsolete)
- Source de verite: collections internes (`wallet_movements`, `wallet_currency_lines`, `wallet_xrpl_payments`).
- Le releve etait construit depuis ces tables, puis affiche/exporte.
- Les memos XRPL servaient surtout a enrichir/qualifier les mouvements via un worker (supprime).

### Tableau Legacy vs Actuel (sources, calculs, risques)
| Axe | Legacy (DB) | Actuel (on-chain) | Risques / points d attention |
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
  -> filtrer paiements RLUSD (memos XCANNES + MoonPay buy par tag)
  -> extraire memos XCANNES
  -> trier par ledgerIndex (+ tx index)
  -> dedupliquer par txHash
  -> appliquer regles memo
       - wallet_label
       - currency_line activate/delete
       - conversion (gross/net)
       - payreq/manual/spread
       - allocation_adjust
       - moonpay (buy/sell)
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
- Periode du replay:
  - `/wallet/statement`: 13 derniers mois par defaut (pas de `since`/`until`), puis replay full si necessaire
    (replay partiel / anchors manquants / ligne demandee absente).
  - `/wallet/label`: 13 derniers mois, puis replay full si aucun memo `wallet_label`.
  - `/wallet/xrpl/payments`: `since`/`days` supportes (pas de `until`).
  - `/wallet/currency-lines`: 13 derniers mois par defaut, puis replay full si necessaire
    (replay partiel / historique vide).
  - Le fallback full peut etre desactive via `allowFullReplay=false` (statement/currency-lines/label).
- Les memos peuvent embarquer `allocatedRlusdAfter` (ancrage par ligne); si l ancrage manque dans la fenetre, l etat force un replay full.
- Clarifier les champs renvoyes: `amountRlusd` vs `displayAmount` (memo).

#### UI
- Relevé global: afficher le statut "on-chain replay" + date du dernier ledger rejoue.
- Relevé devise: distinguer montants RLUSD vs montants devise (si memo fournit `displayAmount`).
- Onglet XRPL: pourrait devenir la source principale (plus besoin de double affichage).
- Exports/hash: baser sur le replay complet ou indiquer "relevé partiel" si periode limitee.
- MoonPay: afficher "MoonPay buy/sell" dans l onglet XRPL, avec le montant signe.

### Plan de migration (par etapes)
1. **Spec memos unique**
   - Valider formats memos (schemas, champs obligatoires, version).
   - Etat actuel: schemas centralises dans `utils/xcannesMemoSchemas.js`, validation cote creation (front) + parsing (backend); legacy tolere au replay.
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
- `services/apiServer.js` (endpoints `/wallet/statement`, `/wallet/xrpl/payments`, allocations, conversions)
- `services/walletStatement.js` (calculs de delta et running balance)
- `utils/xcannesMemoSchemas.js` (schemas memos + validation)
- `Xcannes-/src/utils/xrplMemo.js` (builders memo cote front)
- `Xcannes-/src/components/wallet/modals/WalletDashboardStatementModals.jsx` (chargement UI)
- `Xcannes-/src/components/wallet/statements/GlobalStatement.jsx`
- `Xcannes-/src/components/wallet/statements/CurrencyStatement.jsx`
- `Xcannes-/src/utils/statementExport.js`

## Donnees principales (legacy DB)
### Collection `wallet_movements` (obsolete)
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

### Collection `wallet_currency_lines` (obsolete)
- `allocatedRlusd` par devise (allocation off-chain)
- `active` (ligne active ou non)

### Collection `wallet_xrpl_payments` (obsolete)
- Collection supprimee: l onglet ledger lit maintenant directement `account_tx` via `/wallet/xrpl/payments`.

## Generation des mouvements (resume)
1. **Replay memos currency_line / allocation_adjust**
   - `ALLOCATE_SET` / `DEALLOCATE_SET` derives du replay (pas de DB).
   - Si le memo est un `allocation_adjust`, le mouvement est marque `adjustment`
     et apparait dans les transactions du releve avec un libelle explicite.
2. **Replay memos conversion**
   - `CONVERT` quand un memo XRPL indique une conversion on-chain.
3. **Replay paiements RLUSD**
   - `PAYMENT_IN` pour paiement entrant attribue a une ligne active.
   - `PAYMENT_OUT` pour paiement sortant debite sur une ligne.
   - si la ligne cible est inactive: mouvement RLUSD `PAYMENT_IN_PENDING` (trace "ligne inactive").
4. **Replay MoonPay**
   - `MOONPAY_BUY`: paiement RLUSD entrant avec DestinationTag MoonPay (589 pour XRP, 590 pour RLUSD).
   - `MOONPAY_SELL`: paiement sortant avec memo moonpay (side="sell", currencyCode, amount, amountRlusd).

## Releve global
### API
`GET /wallet/statement` sans `currencyCode`
- params: `address` (requis), `limit` (defaut 100), `cursor`/`marker` (XRPL marker), `maxPages` (optionnel),
  `allowFullReplay` (optionnel, defaut true), `forceFullReplay` (optionnel, defaut false),
  `includeRaw` (optionnel, defaut false)
- source: replay on-chain (`account_tx` + memos)
- tri: `ledgerIndex` desc (plus recent -> plus ancien)
- response: `{ source: "onchain", movements, hasMore, cursorNext, replayMeta }`
- si `includeRaw=true`: `rawTransactions` (tx XRPL + meta + memos pour reconstruction)
- `replayMeta`:
  - `statePartial` + `partialReasons` (`missing_anchor`, `limit_reached`, `maxPages_reached`, `full_replay_skipped`)
  - `fullReplayUsed` (true si fallback full active)
  - `pagesUsed`, `maxPages`, `limit`, `sinceUsed`
- fenetre par defaut: 13 derniers mois (pas de `since`/`until`) + fallback full si replay partiel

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
- params: `address`, `currencyCode`, `limit`, `cursor`/`marker`, `maxPages`,
  `allowFullReplay` (optionnel), `forceFullReplay` (optionnel), `includeRaw` (optionnel)
- source: replay on-chain (`account_tx` + memos)
- tri: `ledgerIndex` desc
- `currentAllocatedRlusd` derive du replay (etat courant de la ligne)
- **XRPL externe**: pour `XRP`, `RLUSD`, `XCS`, inclusion des paiements sans memo XCANNES + TrustSet (activation/suppression trustline).
- **XRPL externe (complet)**: si `forceFullReplay=true` ou `includeRaw=true`, la collecte XRPL externe est elargie
  (plus de pages/limites) pour ne pas tronquer les paiements sans memo dans la fenetre.
- **RLUSD**: les paiements externes affichent un flag `adjustmentRequired` si `excessAllocatedRlusd > 0`.
- **XRP/XCS**: le running balance utilise le solde on-chain (`account_info` / `account_lines`) si disponible.
- response:
  - `currentAllocatedRlusd`, `hasCurrencyLine`
  - `movements` enrichis
  - `transactions` derives
  - `statementMonths`: liste des mois (format `YYYY-MM`) couvrant la fenetre du relevé, y compris mois vides
    (fenetre fixe 13 mois par defaut; pas besoin de `since`/`until` pour le groupement mensuel)
  - `rawTransactions` si `includeRaw=true`
  - `hasMore`, `cursorNext`, `balanceAfterRlusdNext`
  - `replayMeta` (meme structure que ci-dessus)
- fenetre par defaut: 13 derniers mois (pas de `since`/`until`) + fallback full si replay partiel ou ligne absente

### Calculs (`buildCurrencyStatement`)
- `deltaRlusd` pour une devise:
  - `+amountRlusd` si `toCurrencyCode == currency`
  - `-amountRlusd` si `fromCurrencyCode == currency`
  - `0` sinon
- running balance calcule en ordre **descendant** (dernier mouvement -> plus ancien)
  - `balanceAfterRlusd` (etat courant)
  - `balanceBeforeRlusd = balanceAfterRlusd - delta`
- `transactions` = mouvements avec `delta != 0` **hors** kinds `ALLOCATE*` / `DEALLOCATE*`
  - exception: les mouvements issus de `allocation_adjust` sont **inclus**
    (flag `adjustment`/`includeInTransactions`).
  - `category`: receive / send / exchange
  - `type`: credit / debit
  - `amount`: `abs(displayAmount)` si present, sinon `abs(deltaRlusd)`
  - `description`: pour les ajustements, reprend le `reason` du memo (sinon fallback "RLUSD adjustment")
  - `runningBalance`: `balanceAfterRlusd`
  - `counterparty`: toujours `XCANNES`

### UI
- `CurrencyStatement` affiche les `transactions` (onglet statement)
- filtrage local (all/credit/debit/conversion)
- export CSV/PDF base sur le **filtre actif**
- hash document base sur le **filtre actif**
- MoonPay: dans le releve devise, le solde affiche se met a jour sur les buys uniquement et s arrete au moment du sell.
- Transactions regroupees par mois:
  - vue "mois courant": affiche uniquement le mois selectionne (mois vide autorise).
  - vue "Archives": liste des mois plus anciens avec entetes.
- onglet XRPL (ledger) utilise `/wallet/xrpl/payments` pour `XRP|RLUSD|XCS`
- onglet XRPL "live": mise a jour via WebSocket wallet (refresh automatique)
- RLUSD: banniere "ajustement requis" + bouton "Ajuster maintenant", et
  ouverture auto de la modale d ajustement si `excessAllocatedRlusd > 0`.

## Releve XRPL (onglet ledger)
`GET /wallet/xrpl/payments`
- params: `address`, `currencyCode`, `direction` (send|receive), `limit`, `cursor`/`marker`, `since` (ISO) ou `days` (optionnel), `maxPages`
- `cursor` est un alias de `marker`
- source: `account_tx` (XRPL on-chain)
- tri: `ledgerIndex` desc, pagination via marker XRPL
- par defaut: since = 13 derniers mois si aucun `since`/`days`
- response: `{ payments, hasMore, cursorNext, markerNext }`
- UI ledger: "MoonPay buy" si DestinationTag correspond (589 XRP, 590 RLUSD), "MoonPay sell" si memo moonpay side="sell" (montant affiche si present).

## Exports et hash
- `sha256Hex` via `window.crypto.subtle` (fallback FNV)
- **Global statement hash**: wallet + periode + total + tokens + mouvements
- **Currency statement hash**: wallet + devise + periode + balance + **transactions filtrees**
- CSV global: champs `created_at`, `kind`, `from_currency`, `to_currency`, `amount_rlusd`, `fx_rate`, `fx_source`, `tx_hash`, `total_balance_usd`, `ledger_status`, `doc_hash`
- CSV devise: champs `date`, `type`, `category`, `description`, `amount`, `running_balance`, `statement_balance`, `counterparty`, `currency`, `ledger_status`, `ledger_index`, `doc_hash`

## Points d audit (ecarts / risques)
- **Ordre chronologique**: tri par `ledgerIndex` puis `txHash`; un replay limite aux pages chargees peut rester partiel.
- **Conversions filtrees**: `ALLOCATE_CONVERT` / `DEALLOCATE_CONVERT` sont exclus des transactions (filtre `ALLOCATE*`). Ces conversions ne s affichent pas dans le releve devise.
- **Unites affichees**: `displayAmount` est prioritaire quand present (payreq/moonpay), sinon l UI affiche `amountRlusd` dans la devise courante (risque de confusion si la ligne est denominee en units locales).
- **Balance UI**: `balance` provient de `selectedStatementToken.value` (units locales pour les lignes off-chain). Les stats (opening/net) peuvent diverger des allocations RLUSD.
- **Pagination et running balance**: la coherence depend de `balanceAfterRlusdNext` entre pages. Si l etat on-chain change entre deux replays, les running balances peuvent deriver.
- **Releve partiel**: export/hash ne couvrent que les pages chargees et le filtre courant. Un releve peut etre incomplet si l utilisateur ne charge pas toute l histoire.
