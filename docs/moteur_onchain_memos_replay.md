Moteur on-chain (memos = source de verite pour l etat wallet)
But
- Reconstituer l etat du wallet uniquement depuis XRPL (transactions + memos).
- Aucune table wallet interne pour l etat (label, lignes, allocations, releves).

Explication simple (sans jargon)
Ce document explique comment XCANNES reconstruit l etat d un wallet a partir des transactions XRPL.
Chaque action (nom du wallet, activation de devise, conversion, paiement) laisse une petite trace
dans un memo. En relisant ces traces dans l ordre, on retrouve l etat actuel des lignes de compte.
Quand un paiement arrive pour une devise inactive, le montant reste en RLUSD et l app propose
d activer la ligne. Si l utilisateur depense du RLUSD hors XCANNES, l app detecte le decalage et
demande un ajustement simple pour remettre les lignes a jour. L objectif est que la blockchain
reste la seule source fiable pour l etat wallet, sans dependance a une base de donnees.

Perimetre
- Concerne: wallet label, lignes de comptes (actives/inactives), allocations RLUSD, conversions, send, pay request.
- Hors perimetre: stockage server des soldes ou des historiques du wallet (pas de DB pour ca).

Ce qui est on-chain vs DB (etat actuel)
- On-chain (source de verite):
  - `/wallet/label`, `/wallet/currency-lines`, `/wallet/convert`
  - `/wallet/statement` (releve global + par devise)
  - `/wallet/xrpl/payments` (ledger)
  - trace RLUSD "PAYMENT_IN_PENDING" derivee du replay (pas d endpoint)
  - `totalConversionFeesRlusd` et invariants derives du replay + `account_lines`
- DB (hors etat wallet):
  - sessions + meta adresses (ex: `wallet_addresses` pour lastSeen/session)
  - autres features hors scope (ex: `wallet_dex_orders`, caches market data)

Sources XRPL requises (scope: replay wallet XCANNES)
- Transactions du wallet avec historique complet (account_tx full history ou indexer).
- account_lines pour le solde RLUSD on-chain (source de verite du pool RLUSD).
- Liste des wallets XCANNES (activation/spread) + issuers (RLUSD, XCS).

Hors replay (etat natif XRPL)
- account_info (activation wallet + reserve XRP).
- account_lines (etat des trustlines RLUSD/XCS et autres actifs XRPL).

Hors scope replay: donnees marche (charts/live/trades) qui restent sur le systeme actuel.

Donnees internes reconstruites (etat)
- walletLabel: string
- lines: Map<currencyCode, { active, allocatedRlusd, lastLedgerIndex, lastTxHash }>
- totalConversionFeesRlusd: number
- seenTx: Set<txHash> (dedup)

Format memo XRPL
- MemoType = "XCANNES" (hex)
- MemoFormat = "application/json" (hex)
- MemoData = JSON stringify encode en hex
- Source unique des schemas/versioning + validation: `utils/xcannesMemoSchemas.js`
  (front: builders dans `Xcannes-/src/utils/xrplMemo.js`).
- Note: legacy tolere au replay (memos sans MemoType/MemoFormat ou schema/v manquants) tant que le payload permet d identifier le type.
Exemple MemoData (JSON avant encodage hex):
{ xcannes: "conversion", schema: "xcannes-convert-v1", v: 1, base: "EUR", quote: "USD", amountBase: 100, amountQuote: 108.5, amountRlusd: 108.5, amountRlusdGross: 110, fxRate: 1.1, fxSource: "PYTH", spreadRlusd: 1.5, spreadTier: "A" }

Observabilite memo (encodage/decodage)
- Backend replay: logs agreges JSON avec compteurs (ex: hex invalide, JSON invalide, schema invalide, legacy accepte, parse OK).
- Frontend: logs agreges JSON sur erreurs d encodage/validation (schema invalide, JSON.stringify/hex encode).
- Activation/rythme:
  - `MEMO_METRICS_LOG_ENABLED` (backend, defaut true hors tests)
  - `MEMO_METRICS_LOG_INTERVAL_MS` (backend, defaut 60000)
  - `NEXT_PUBLIC_MEMO_METRICS_LOG_ENABLED` (frontend)
  - `NEXT_PUBLIC_MEMO_METRICS_LOG_INTERVAL_MS` (frontend)

Types de memos (payload JSON)
1) wallet_label
   - schema: "xcannes-wallet-label-v1"
   - champs: { label }
2) currency_line
   - schema: "xcannes-currency-line-v1"
   - champs: { action: "activate" | "delete", currencyCode }
   - optionnel: `allocatedRlusdAfter` (solde RLUSD de la ligne apres action)
3) conversion
   - schema: "xcannes-convert-v1"
   - champs cles:
     base, quote, amountRlusd (net), amountRlusdGross (gross), amountBase, amountQuote, fxRate, fxSource, spreadRlusd, spreadTier
   - optionnel: `lineStates` = [{ currencyCode, allocatedRlusdAfter }]
   - Note: si base/quote sont des actifs XRPL (XRP, RLUSD, XCS), il n y a pas de spread (hors frais XRPL)
     et le memo peut omettre amountRlusdGross et amountBase/fxRate; le debit utilise alors amountRlusd.
     Hors actifs XRPL, au moins amountRlusdGross OU (amountBase + fxRate) est requis.
4) payreq / manual / spread
   - schema: "xcannes-payreq-v1"
   - champs cles:
     origin: "payreq" | "manual" | "spread"
     targetCurrencyCode, displayAmount, displayCurrencyCode, amountRlusd, fxRate, fxSource
   - optionnel: `allocatedRlusdAfter` (solde RLUSD de la ligne cible apres tx)
   - Note: targetCurrencyCode = devise demandee/creditee (meme si le payeur choisit une devise alternative); la devise payeur reste off-chain.
5) allocation_adjust (reconciliation)
   - schema: "xcannes-allocation-v1"
   - champs cles:
     action: "allocate" | "deallocate"
     currencyCode, amountRlusd, reason (ex: "external_rlusd_spend" ou "ajustement rlusd pour operation exterieure a xcannes")
     optionnels: method, deficitBefore, feeRlusd, adjustments[]
     optionnel: `allocatedRlusdAfter` (ou par element de `adjustments[]`)

Tableau explicatif des termes (memos)
| Champ | Explication simple | Exemple / notes |
| --- | --- | --- |
| label | Nom du wallet choisi par l utilisateur | "MON WALLET" |
| action | Type d action (activation, suppression, allocation) | "activate", "delete", "deallocate" |
| currencyCode | Devise cible de la ligne | "EUR", "MXN", "CNY" |
| base | Devise source d une conversion | "EUR" |
| quote | Devise destination d une conversion | "USD" |
| amountBase | Montant saisi dans la devise source | 100 (EUR) |
| amountQuote | Montant calcule dans la devise cible | 108.5 (USD) |
| amountRlusd | Montant RLUSD net (credit) | 108.5 |
| amountRlusdGross | Montant RLUSD brut (debit avant frais) | 110 (obligatoire hors actifs XRPL) |
| spreadRlusd | Frais de conversion en RLUSD | 1.5 |
| spreadTier | Palier de frais applique | "A", "B", "C" |
| fxRate | Taux de change utilise | 1.085 |
| fxSource | Source du taux | "PYTH" |
| origin | Type de paiement RLUSD | "payreq", "manual", "spread" |
| targetCurrencyCode | Devise cible d un paiement RLUSD | "EUR" |
| displayAmount | Montant affiche a l utilisateur | 100 |
| displayCurrencyCode | Devise d affichage | "EUR" |
| allocatedRlusdAfter | Solde RLUSD de la ligne apres tx (ancrage) | 102.5 |
| reason | Raison d un ajustement | "external_rlusd_spend" / "ajustement rlusd pour operation exterieure a xcannes" |
| method | Methode de reconciliation | "auto", "manual", "prorata" |
| deficitBefore | Deficit avant ajustement | 10 |
| feeRlusd | Montant reserve au memo fee | 1 |
| adjustments | Liste des ajustements par ligne | [{ currencyCode, amountRlusd }] |

MoonPay (achat/vente) - tracabilite on-chain sans stockage local
- Objectif: identifier les flux MoonPay uniquement via XRPL (pas de localstorage, pas de DB).
- BUY (fiat -> crypto):
  - L utilisateur choisit l actif (XRP ou RLUSD).
  - A la creation de l URL MoonPay, passer un DestinationTag numerique (walletAddressTag).
  - Tags fixes:
    - XRP: 589
    - RLUSD: 590
  - Detection ledger (onglet XRPL): tx.direction == "receive" + DestinationTag == tag correspondant.
  - Replay releve on-chain: utilise les paiements RLUSD avec tag 590 pour classer "MoonPay BUY".
  - Le tag est numerique (pas de memo libre), donc il sert seulement d identifiant de provenance.
- SELL (crypto -> fiat):
  - La transaction est signee par le wallet utilisateur vers un wallet MoonPay.
  - Ajouter un memo explicite dans la transaction sortante:
    { xcannes: "moonpay", schema: "xcannes-moonpay-v1", v: 1, side: "sell", provider: "moonpay",
      currencyCode, amount, amountRlusd }
  - Replay: tx.direction == "send" + memo moonpay -> classer "MoonPay SELL" (devise + montant).
  - Le memo sert a afficher le montant et la devise utilises pour la vente.
Mini-exemple de replay (MoonPay)
- BUY:
  - tx receive RLUSD vers wallet user, DestinationTag = 590
  - classification: MoonPay BUY (credit RLUSD dans le pool ou ligne RLUSD)
- SELL:
  - tx send RLUSD depuis wallet user, memo moonpay (side="sell")
  - classification: MoonPay SELL (debit RLUSD + trace on-chain)

Algorithme de replay (deterministe)
1) Charger toutes les transactions XRPL du wallet (send + receive).
2) Garder uniquement:
   - paiements RLUSD avec memo XCANNES
   - paiements RLUSD sans memo uniquement si tag MoonPay (buy)
3) Trier par ledgerIndex croissant (puis tx index si dispo), dedupliquer par txHash.
4) Rejouer chaque transaction pour mettre a jour l etat:
   - label
   - currencyLines { active, allocatedRlusd }
   - totalConversionFeesRlusd (optionnel)

Regles d application (precises)
- wallet_label:
  - le dernier memo gagne (label = payload.label)

- lastLedgerIndex / lastTxHash (par ligne):
  - mis a jour uniquement quand la ligne change d etat:
    - currency_line activate/delete
    - allocation_adjust allocate/deallocate
    - conversion (base/quote touches)
    - payreq send/receive **uniquement si** allocation appliquee (ligne active)
  - **pas** de mise a jour lors d un payreq recu sur ligne inactive
    (pas d allocation, donc pas de changement d etat)

- currency_line activate/delete:
  - activate: line.active = true (ne change pas l allocation)
  - delete: line.active = false (allocation supposee a 0)

- conversion:
  - debit base: amountRlusdGross (ou amountBase * fxRate si gross absent)
  - exception XRPL (XRP/RLUSD/XCS): si gross et amountBase/fxRate absents, debit = amountRlusd (net)
  - hors XRPL: si gross ET amountBase/fxRate absents, la conversion est rejetee
  - credit quote: amountRlusd (net)
  - si base == RLUSD: diminuer pool RLUSD puis crediter la ligne quote
  - si quote == RLUSD: debiter la ligne base puis augmenter pool RLUSD
  - sinon: debiter base, crediter quote
  - totalConversionFeesRlusd += spreadRlusd (si present)

- payreq / manual (paiement RLUSD avec memo):
  - si la transaction est receive:
    - si ligne active: crediter amountRlusd sur targetCurrencyCode
    - sinon: rester en RLUSD (pool)
      - generer un mouvement de relevé RLUSD "PAYMENT_IN_PENDING" (credit RLUSD)
        avec metadata: targetCurrencyCode, displayAmount, displayCurrencyCode, origin,
        lineActiveAtTx=false (trace "ligne inactive" pour l UI)
  - si la transaction est send:
    - debiter amountRlusd de la ligne targetCurrencyCode
    - si origin = "spread", considerer comme frais (pas de credit en face)

- paiement RLUSD sans memo:
  - n impacte pas les lignes internes, uniquement le pool RLUSD on-chain

Calculs de sortie
- totalAllocatedRlusd = somme des allocations par ligne active/inactive
- poolRlusd = rlusdOnChain - totalAllocatedRlusd
- invariant: totalAllocatedRlusd <= rlusdOnChain (sinon etat invalide)
- enforcement: les actions sensibles sont bloquees si l invariant est casse (deficit on-chain).

Reception sans ligne active (trace RLUSD pending, pas d endpoint)
- Si un paiement RLUSD avec memo XCANNES cible une devise dont la ligne n est pas active:
  - Le montant reste en RLUSD (pool), aucune allocation n est creee.
  - Relevé RLUSD: ajouter une ligne "credit RLUSD (ligne inactive)" basee sur le memo
    (targetCurrencyCode, displayAmount, displayCurrencyCode, origin).
  - Important: aucune re-allocation retroactive; le pending reste en RLUSD
    tant qu une allocation_adjust explicite n est pas rejouee.

Reconciliation (depense RLUSD hors XCANNES / sans memo)
- Principe: un paiement RLUSD sans memo reduit seulement rlusdOnChain (pool), sans toucher aux lignes.
- Si poolRlusd >= 0: aucun souci, l etat reste valide.
- Si poolRlusd < 0: il faut desallouer des lignes pour retablir l invariant.
- deficit = totalAllocatedRlusd - rlusdOnChain (valeur > 0)
- objectif: couvrir le deficit et prevoir le "memo fee" si on envoie une mini-tx RLUSD.

Modes de reconciliation (UX)
1) Automatique (recommande)
   - Methode "plus gros solde d abord" ou "pro-rata".
   - Objectif: reduire les lignes jusqu a couvrir le deficit.
   - Plus gros solde d abord (algorithme):
     1. Trier les lignes par allocatedRlusd desc.
     2. Pour chaque ligne: retirer min(allocatedRlusd, deficitRestant).
     3. Arreter quand deficitRestant == 0.
   - Pro-rata (algorithme):
     1. total = somme(allocatedRlusd des lignes eligibles).
     2. Pour chaque ligne: part = allocatedRlusd / total.
     3. debit_i = deficit * part, puis clamp a allocatedRlusd.
     4. Arrondir a la precision (ex: 0.000001). Redistribuer le reste
        (ordre par plus grande fraction) pour que la somme == deficit.
2) Manuel
   - L utilisateur choisit les montants a ajuster par ligne active (EUR, MXN, CNY, etc.).
   - UI: modale auto-ouverte quand un deficit est detecte, liste des lignes actives avec solde,
     champs d ajustement par devise (en units locales) + equivalence RLUSD.
   - "Montant total a ajuster" = deficit + fee memo (ex: 1 RLUSD).
   - "Restant a ajuster" = cible - sommeChoisie (doit etre ~= 0).
   - Le bouton "Valider l ajustement" se degrise uniquement quand restant ~ 0 (epsilon).
3) Annuler
   - Les actions sensibles (convert/send/ajout lignes) restent bloquees tant que le deficit n est pas resolu.

Memo on-chain via mini-tx RLUSD (recommande)
- Idee: une micro transaction RLUSD vers le wallet XCANNES de l entreprise porte le memo.
- Avantage: trace on-chain + aucune ambiguité sur l origine (tx signee par le wallet).
- Pour eviter un nouveau deficit, on reserve le "memo fee" RLUSD.
  - F = feeRlusd (actuel: 1 RLUSD)
  - cible = deficit + F
  - On ajuste "cible" sur les lignes (allocate/deallocate selon signe).
  - poolRlusd devient = F, puis on paye F a XCANNES -> pool revient a 0.
- Condition: rlusdOnChain >= F (sinon fallback: marker XRP ou top-up RLUSD).

Format memo (batch en 1 tx)
{
  "xcannes": "allocation_adjust",
  "schema": "xcannes-allocation-v1",
  "v": 1,
  "action": "deallocate",
  "method": "manual|auto|prorata",
  "reason": "ajustement rlusd pour operation exterieure a xcannes",
  "deficitBefore": 10,
  "feeRlusd": 1,
  "adjustments": [
    { "currencyCode": "EUR", "amountRlusd": 5, "allocatedRlusdAfter": 39.99 },
    { "currencyCode": "MXN", "amountRlusd": 3, "allocatedRlusdAfter": 27 },
    { "currencyCode": "CNY", "amountRlusd": 2.01, "allocatedRlusdAfter": 17.99 }
  ]
}

Exemple chiffre (reconciliation)
- Lignes: EUR=50, MXN=30, CNY=20 (totalAllocated=100)
- RLUSD on-chain = 90 -> deficit = 10
- Fee memo RLUSD F = 1 -> cible = 11
- Plus gros d abord:
  - EUR -= 11 => EUR=39, MXN=30, CNY=20
  - poolRlusd = 1 -> paiement memo RLUSD F -> pool = 0
- Pro-rata:
  - parts: EUR 50%, MXN 30%, CNY 20%
  - EUR -= 5.5, MXN -= 3.3, CNY -= 2.2
  - resultat: EUR=44.5, MXN=26.7, CNY=17.8
  - poolRlusd = 1 -> paiement memo RLUSD F -> pool = 0

Contraintes
- Necessite un noeud XRPL full-history ou un indexer.
- Sans cache, le replay complet est plus lent (a optimiser par snapshot local si besoin).
- Fenetre replay:
  - `/wallet/statement`: 13 derniers mois par defaut (pas de `since`/`until`), puis replay full si necessaire
    (replay partiel / anchors manquants / ligne demandee absente).
  - `/wallet/label`: 13 derniers mois, puis replay full si label introuvable.
  - `/wallet/xrpl/payments`: `since`/`days` supportes (pas de `until`).
  - `/wallet/currency-lines`: 13 derniers mois par defaut, puis replay full si necessaire
    (replay partiel / historique vide).
- Le replay full reste plafonne (`WALLET_REPLAY_FULL_MAX_LIMIT` / `WALLET_REPLAY_FULL_MAX_PAGES`).
- Si les ancrages `allocatedRlusdAfter` manquent dans la fenetre 13 mois, le backend force un replay full pour l etat.

Replay meta (API `/wallet/statement`)
- `replayMeta.statePartial` + `partialReasons` pour signaler un replay incomplet
  (`missing_anchor`, `limit_reached`, `maxPages_reached`, `full_replay_skipped`)
- `pagesUsed`, `maxPages`, `limit`, `sinceUsed` pour diagnostiquer la fenetre rejouee
- `allowFullReplay=false` permet de desactiver le fallback full (utile si `maxPages` est bas)
- `fullReplayUsed=true` indique que le fallback full a ete declenche
- `forceFullReplay=true` force un replay complet (independant des conditions)
- `includeRaw=true` renvoie `rawTransactions` (tx XRPL + meta + memos) pour reconstruction locale

Releve devise (mois)
- `statementMonths`: liste `YYYY-MM` de la fenetre (mois vides inclus).
- Fenetre fixe 13 mois par defaut; le groupement mensuel ne requiert pas `since`/`until`.
- UI: affiche le mois selectionne; "Archives" liste les mois plus anciens avec entetes.

Cache + live
- Cache frontend persistant (localStorage) pour `/wallet/statement` et `/wallet/xrpl/payments`.
- Rebuild complet a la connexion (warm-up) via `forceFullReplay` + `includeRaw`.
- Mises a jour "live" du wallet via WebSocket `wallet:<address>` (refresh automatique).
- Pour le releve individuel XRPL (XRP/RLUSD/XCS), `forceFullReplay` / `includeRaw`
  elargissent la collecte des paiements sans memo (limites/pages plus hautes).

Pseudo-code (replay)
```
state = initState()
txs = loadAccountTxFullHistory(address)
txs = filterRlusdPayments(txs)
txs = sortByLedgerIndex(txs)

for tx in txs:
  if tx.hash in state.seenTx: continue
  state.seenTx.add(tx.hash)

  memo = parseXcannesMemo(tx.memos)
  if memo is null:
    continue  // RLUSD sans memo = pool only (on-chain)

  switch memo.type:
    case "wallet_label":
      state.walletLabel = memo.label

    case "currency_line":
      line = getLine(state, memo.currencyCode)
      if memo.action == "activate":
        line.active = true
      if memo.action == "delete":
        line.active = false

    case "conversion":
      base = memo.base
      quote = memo.quote
      gross = memo.amountRlusdGross or (memo.amountBase * memo.fxRate)
      net = memo.amountRlusd

      if base == "RLUSD":
        // allocation depuis pool vers quote
        lineQuote = getLine(state, quote)
        lineQuote.allocatedRlusd += net
      else if quote == "RLUSD":
        // desallocation vers pool
        lineBase = getLine(state, base)
        lineBase.allocatedRlusd -= gross
      else:
        lineBase = getLine(state, base)
        lineQuote = getLine(state, quote)
        lineBase.allocatedRlusd -= gross
        lineQuote.allocatedRlusd += net

      state.totalConversionFeesRlusd += (memo.spreadRlusd or 0)

    case "payreq":
      target = memo.targetCurrencyCode
      amount = memo.amountRlusd
      line = getLine(state, target)
      if tx.direction == "receive":
        if line.active:
          line.allocatedRlusd += amount
        else:
          // ligne inactive -> laisser en RLUSD (pool)
      else if tx.direction == "send":
        line.allocatedRlusd -= amount

    case "allocation_adjust":
      line = getLine(state, memo.currencyCode)
      if memo.action == "allocate":
        line.allocatedRlusd += memo.amountRlusd
      if memo.action == "deallocate":
        line.allocatedRlusd -= memo.amountRlusd
```

Exemple de replay (EUR -> USD puis USD -> MXN)
1) Conversion 100 EUR -> 108.5 USD (gross 110 RLUSD, net 108.5 RLUSD)
   - EUR -= 110 RLUSD (allocation EUR)
   - USD += 108.5 RLUSD
2) Conversion 40 USD -> MXN (gross X RLUSD, net Y RLUSD)
   - USD -= X RLUSD
   - MXN += Y RLUSD
Chaque conversion a son memo et son tx RLUSD (frais). Le replay applique chaque memo dans l ordre des ledgers.

Mini schema replay
XRPL tx/memos
  -> filtrer (memos XCANNES)
  -> trier (ledgerIndex)
  -> dedupliquer (txHash)
  -> rejouer (apply rules)
  -> etat lignes + label
