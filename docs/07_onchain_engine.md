Moteur on-chain (memos = source de verite, sans DB)
But
- Reconstituer l etat du wallet uniquement depuis XRPL (transactions + memos).
- Aucune table wallet interne: la blockchain est la source de verite.

Perimetre
- Concerne: wallet label, lignes de comptes (actives/inactives), allocations RLUSD, pending, conversions, send, pay request.
- Hors perimetre: stockage server des soldes ou des historiques (pas de DB).

Sources XRPL requises
- Transactions du wallet avec historique complet (account_tx full history ou indexer).
- account_lines pour le solde RLUSD on-chain (source de verite du pool RLUSD).
- Liste des wallets XCANNES (activation/spread) + issuers (RLUSD, XCS).

Donnees internes reconstruites (etat)
- walletLabel: string
- lines: Map<currencyCode, { active, allocatedRlusd, lastLedgerIndex, lastTxHash }>
- pending: Map<currencyCode, { amountRlusd, lastLedgerIndex, lastTxHash }>
- totalConversionFeesRlusd: number
- seenTx: Set<txHash> (dedup)

Format memo XRPL
- MemoType = "XCANNES" (hex)
- MemoFormat = "application/json" (hex)
- MemoData = JSON stringify encode en hex
Exemple MemoData (JSON avant encodage hex):
{ xcannes: "conversion", schema: "xcannes-convert-v1", v: 1, base: "EUR", quote: "USD", amountBase: 100, amountQuote: 108.5, amountRlusd: 108.5, amountRlusdGross: 110, fxRate: 1.1, fxSource: "PYTH", spreadRlusd: 1.5, spreadTier: "A" }

Types de memos (payload JSON)
1) wallet_label
   - schema: "xcannes-wallet-label-v1"
   - champs: { label }
2) currency_line
   - schema: "xcannes-currency-line-v1"
   - champs: { action: "activate" | "delete", currencyCode }
3) conversion
   - schema: "xcannes-convert-v1"
   - champs cles:
     base, quote, amountRlusd (net), amountRlusdGross (gross), amountBase, amountQuote, fxRate, fxSource, spreadRlusd, spreadTier
4) payreq / manual / spread
   - schema: "xcannes-payreq-v1"
   - champs cles:
     origin: "payreq" | "manual" | "spread"
     targetCurrencyCode, displayAmount, displayCurrencyCode, amountRlusd, fxRate, fxSource

Algorithme de replay (deterministe)
1) Charger toutes les transactions XRPL du wallet (send + receive).
2) Garder uniquement:
   - paiements RLUSD avec memo XCANNES
   - paiements RLUSD sans memo (pour le pool RLUSD)
3) Trier par ledgerIndex croissant (puis tx index si dispo), dedupliquer par txHash.
4) Rejouer chaque transaction pour mettre a jour l etat:
   - label
   - currencyLines { active, allocatedRlusd }
   - pending (par devise)
   - totalConversionFeesRlusd (optionnel)

Regles d application (precises)
- wallet_label:
  - le dernier memo gagne (label = payload.label)

- currency_line activate/delete:
  - activate: line.active = true (ne change pas l allocation)
  - delete: line.active = false (allocation supposee a 0)
  - si pending existe pour la devise, alors: allocated += pending.amountRlusd, pending = 0

- conversion:
  - debit base: amountRlusdGross (ou amountBase * fxRate si gross absent)
  - credit quote: amountRlusd (net)
  - si base == RLUSD: diminuer pool RLUSD puis crediter la ligne quote
  - si quote == RLUSD: debiter la ligne base puis augmenter pool RLUSD
  - sinon: debiter base, crediter quote
  - totalConversionFeesRlusd += spreadRlusd (si present)

- payreq / manual (paiement RLUSD avec memo):
  - si la transaction est receive:
    - si ligne active: crediter amountRlusd sur targetCurrencyCode
    - sinon: placer amountRlusd en pending pour targetCurrencyCode
  - si la transaction est send:
    - debiter amountRlusd de la ligne targetCurrencyCode
    - si origin = "spread", considerer comme frais (pas de credit en face)

- paiement RLUSD sans memo:
  - n impacte pas les lignes internes, uniquement le pool RLUSD on-chain

Calculs de sortie
- totalAllocatedRlusd = somme des allocations par ligne active/inactive
- poolRlusd = rlusdOnChain - totalAllocatedRlusd
- pendingRlusd = somme des paiements en attente par devise
- invariant: totalAllocatedRlusd <= rlusdOnChain (sinon etat invalide)

Contraintes
- Necessite un noeud XRPL full-history ou un indexer.
- Sans cache, le replay complet est plus lent (a optimiser par snapshot local si besoin).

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
        // appliquer pending si existe
        if state.pending[memo.currencyCode] > 0:
          line.allocatedRlusd += state.pending[memo.currencyCode]
          state.pending[memo.currencyCode] = 0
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
          state.pending[target] += amount
      else if tx.direction == "send":
        line.allocatedRlusd -= amount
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
  -> etat lignes + pending + label
