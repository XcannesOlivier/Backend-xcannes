# Wallet XCANNES — Flux MoonPay / SimpleSwap + liquidité XRP↔RLUSD (XRPL)

> **Statut** : note (produit/intégrations). Point d’entrée : `../../INDEX.md`.

Ce document décrit **les flux produits** (on-ramp / off-ramp / SimpleSwap) et les
**règles de cohérence** pour que le wallet puisse être reconstruit **uniquement via le
replay XRPL** (sans stockage client serveur).

> Rappel philosophie :
> le solde “XCANNES” est **reconstruit on-chain**. Les partenaires (MoonPay/SimpleSwap)
> sont **UX only**.

---

## 0) Invariants (à respecter)

### 0.1 Source de vérité

- **Vérité comptable = XRPL replay** (transactions + memos).
- Les API MoonPay/SimpleSwap **ne définissent jamais le solde**.
  Elles servent à: quote UX, deposit request, statut.

### 0.2 Règle “partner-independent”

Même si MoonPay ou SimpleSwap deviennent indisponibles:

- le wallet doit pouvoir reconstruire un état **cohérent**,
- et proposer une sortie “safe” (**Abandonner → convertir XRP→RLUSD**) si le “Continuer” est impossible.

### 0.3 Règle “pas de garde volatile”

- XCANNES n’est pas un coffre de crypto volatile.
- Cible UX: l’utilisateur ne garde pas plus de ~`2 XRP` (réserve + fees + trustlines).
  Si > seuil: ouvrir un modal “Convertir XRP → RLUSD”.

---

## 1) Vérification (état réel du code aujourd’hui)

### 1.1 Existe déjà (confirmé dans le repo)

- **FX rates** (Fawaz): utilisé côté front via `Xcannes-/src/lib/xcannesApi.js` (`/api/v1/fx/rate`).
- **Quote indicatif RLUSD/XRP** via `book_offers`:
  - backend: `services/routes/xrplQuoteRoutes.js` + `services/xrplDexQuote.js` (`GET /wallet/rlusd-xrp-quote?amountRlusd=...&direction=...` ou `...amountXrp=...`)
  - front: `Xcannes-/src/lib/xcannesApi.js` + `Xcannes-/src/components/wallet/hooks/useRlusdXrpQuote.js`
- **Replay memos** (lignes + statements) sur des `Payment`:
  - parsing/replay: `services/routes/walletReplayHelpers.js`, `services/walletOnchainReplay.js`
  - schémas memo: `Xcannes-/src/utils/xcannesMemoSchemas.js`
- **MoonPay BUY RLUSD**: fallback statement via `DestinationTag` (flag `MOONPAY_STATEMENT_TAG_FALLBACK`) :
  - tagging: `services/routes/walletReplayHelpers.js` + `services/routes/walletConstants.js`
  - mouvement `MOONPAY_BUY` sans memo: `services/walletOnchainReplay.js`
- **Memos existants**:
  - `moonpay`: side buy/sell + (currencyCode, amount, amountRlusd, sourceCurrencyCode, sourceAmount)
  - `simpleswap`: side in/out + (amountRlusd, exchangeId, targetCurrencyCode)
  - `conversion`: permet l’allocation RLUSD→ligne via `lineStates` (anchors)

### 1.2 Points à vérifier / compléter (selon le code actuel)

- **Swap DEX XRP↔RLUSD (préparation tx)** :
  - existe via `POST /wallet/xrpl-swap/prepare` (IOC `OfferCreate`) + builder `services/xrplSwapExecution.js`.
  - à confirmer côté produit : UX “quote → signature → submit → suivi” et comportement en cas de slippage / partial fill.
- **Quote “by XRP”** :
  - supporté (l’API accepte `amountRlusd` *ou* `amountXrp` + `direction`).
- **Flow resume “stage/prepare/swapped”**:
  - les schémas memo actuels ne transportent pas de champ `stage` (les clés supplémentaires seraient ignorées par le normalizer).
- **Extension memo `simpleswap` pour débiter une ligne sur `side:'out'`**:
  - le schema actuel ne contient pas `sourceCurrencyCode/sourceAmount`, et `applySimpleSwapMemo` ne débite pas de ligne.

---

## 2) Modèle comptable XCANNES (rappel)

### 2.1 Lignes de devise

- Les lignes `USD/EUR/GBP/JPY...` = **allocations RLUSD** (off-chain affichées via replay).
- Les actifs on-chain `XRP` et `RLUSD` ne sont **pas** des “lignes” (ils servent à la liquidité / settlement).

### 2.2 Comment une ligne bouge (réplay-safe)

Une ligne ne doit bouger que via un **Payment XRPL** portant un **memo XCANNES** replayable:

- `conversion`: réallocation RLUSD ↔ ligne (avec anchors `lineStates`)
- `moonpay sell`: débit d’une ligne au moment d’un off-ramp (déjà géré par `applyMoonpayMemo`)
- `simpleswap in/out`: statement + (éventuel) débit/crédit selon évolution schema

> Important: un swap DEX (ex: `OfferCreate`) n’est pas forcément collecté par le replay actuel.
> D’où le besoin de micro-`Payment` “memo-only” si le swap n’est pas replayable.

---

## 3) Flux On-ramp: “Ajouter de l’argent” via MoonPay (achat XRP → swap → allocation)

### 3.1 But

L’utilisateur choisit:

- une **ligne** à créditer (`creditCurrencyCode`)
- un **montant** en “unités de devise” (`creditAmountUnits`)

Puis:

1) achat **XRP via MoonPay**
2) swap **XRP → RLUSD** (confirmation user)
3) allocation RLUSD → ligne (memo `conversion`)

### 3.2 Paramètre de paiement MoonPay (validé)

- `paymentFiatCurrencyCode` = devise préférée du wallet (memo `wallet_label.defaultCurrency`)
- si non supportée MoonPay → fallback `USD`
- `creditCurrencyCode` (ligne) peut être différent (ex: créditer `JPY`, payer en `EUR` ou `USD`)

### 3.3 Règle de cohérence replay

L’UX MoonPay peut être down, mais la cohérence doit tenir:

- tant que le swap XRP→RLUSD + allocation n’a pas été signé (Payment + memos), **aucune ligne n’est créditée**,
- si l’utilisateur reçoit des XRP et ne peut pas finaliser → proposer **Abandonner** (convertir XRP→RLUSD) + laisser RLUSD “unallocated” ou allouer plus tard.

---

## 4) Flux Off-ramp: “Envoyer vers la banque” via MoonPay (ligne → swap → deposit → payout)

### 4.1 But

L’utilisateur choisit:

- une **ligne** à débiter (`debitCurrencyCode`)
- un montant (`debitAmountUnits`)

Puis:

1) swap **RLUSD → XRP** (confirmation user)
2) MoonPay Sell (payout banque)
3) Payment XRP vers deposit MoonPay (avec memo)

### 4.2 Comptabilité (replay-safe, partner-independent)

Le débit de la ligne doit être ancré **sur un Payment + memo**.

Dans le code actuel, le débit “MoonPay sell” est appliqué via memo `moonpay` (type `moonpay`, side `sell`) lorsque:

- `amountRlusd` est présent
- `sourceCurrencyCode` est présent

Donc, pour un off-ramp:

- le **Payment XRP** vers l’adresse de dépôt MoonPay doit porter:
  - memo `moonpay` avec `side:'sell'`, `amountRlusd`, `sourceCurrencyCode`, `sourceAmount` (et éventuellement `amount` en XRP)

### 4.3 Crash / reprise

Si crash après swap RLUSD→XRP mais avant dépôt MoonPay:

- l’utilisateur se retrouve avec du XRP.
- si MoonPay est dispo: modal “Continuer via MoonPay” (ouvrir widget → deposit request → envoyer XRP + memo)
- sinon: modal “Abandonner” → swap XRP→RLUSD + allocation (conversion) ou fallback RLUSD unallocated.

---

## 5) Flux SimpleSwap IN: “Recevoir des stablecoins” (stablecoin externe → XRP → swap → allocation)

### 5.1 But

L’utilisateur choisit:

- le stablecoin et réseau à envoyer (USDT/USDC…)
- le montant stablecoin
- la ligne XCANNES à créditer (`creditCurrencyCode`)

Puis:

1) SimpleSwap crée un exchange stablecoin→XRP (deposit stablecoin)
2) l’utilisateur reçoit des XRP sur son wallet XRPL
3) swap XRP→RLUSD + allocation vers la ligne (Payment + memos)

### 5.2 Comptabilité (replay-safe)

Recommandation (déjà compatible replay):

- après swap XRP→RLUSD, envoyer une **micro-tx Payment RLUSD** vers
  `XCANNES_RECONCILE_DESTINATION` (ex: `0.000001 RLUSD`)
  avec 2 memos:
  - memo `simpleswap` (`side:'in'`, `exchangeId`, `amountRlusd`, `targetCurrencyCode` informatif)
  - memo `conversion` (`base:'RLUSD'`, `quote:creditCurrencyCode`, `amountRlusd`, `lineStates`)

Si SimpleSwap tombe:

- tant que ces Payments n’existent pas, la ligne n’est pas créditée.
- l’utilisateur peut toujours “Abandonner” → convertir XRP→RLUSD (fallback RLUSD unallocated).

---

## 6) Flux SimpleSwap OUT: “Envoyer vers un wallet” (ligne → swap → deposit SimpleSwap → stablecoin externe)

### 6.1 But

L’utilisateur choisit:

- la ligne à débiter (`debitCurrencyCode`) + montant (`debitAmountUnits`)
- le stablecoin + réseau de destination
- l’adresse de réception externe

Puis:

1) swap RLUSD→XRP (confirmation user)
2) SimpleSwap crée un exchange XRP→stablecoin (deposit address XRPL)
3) Payment XRP vers deposit SimpleSwap (avec memo)

### 6.2 Comptabilité (à clarifier côté code)

Aujourd’hui:

- memo `simpleswap` n’a pas de `sourceCurrencyCode/sourceAmount`
- `applySimpleSwapMemo` ne débite pas de ligne

Donc, pour que ce flux soit replay-safe (sans dépendre de SimpleSwap), il faut choisir une option:

Option A (recommandée): **étendre le schema memo `simpleswap`**

- ajouter `sourceCurrencyCode`, `sourceAmount` (et conserver `amountRlusd`)
- côté replay: si `side:'out'` → débiter la ligne `sourceCurrencyCode` de `amountRlusd`

Option B (sans changer schema `simpleswap`): ajouter un memo `conversion` “debit-only”

- envoyer une micro-tx Payment RLUSD memo-only (débit) au moment du swap ou au moment du Payment XRP
- moins lisible en statement, mais faisable.

---

## 7) “Swap engine” XRP↔RLUSD (à implémenter)

Ce projet a **le quote** RLUSD/XRP, mais pas encore l’exécution du swap.

Deux approches XRPL possibles:

- `OfferCreate` avec `ImmediateOrCancel` (IOC), avec un prix limite basé sur le quote (+ slippage)
- `Payment` “path” (si retenu), mais à valider

Contrainte replay:

- si le swap est `OfferCreate`, le replay actuel (collecteur) ne semble pas collecter ces tx.
- Donc, pour la cohérence, prévoir un **Payment + memo** séparé (micro-tx) pour:
  - journaliser l’intention (resume)
  - et appliquer la comptabilité (débit/crédit ligne) via `conversion` / `moonpay` / `simpleswap`

---

## 8) Crash / reprise: modal “Continuer / Abandonner” (principe)

But produit:

- Après crash/quit/reopen: détecter un état “XRP présent + flow non finalisé” et afficher:
  - **Continuer** (si partenaire dispo)
  - **Abandonner** (toujours possible, partner-independent)

Décision privacy (validée):

- ne pas mettre `depositAddress` ni `xrpToSend` on-chain.
- au resume, récupérer ces infos:
  - MoonPay: réouvrir widget (deposit request)
  - SimpleSwap: appeler l’API SimpleSwap via `exchangeId`

Pour que le resume ne dépende pas d’un cache navigateur, il faut une trace on-chain minimale:

- soit un nouveau memo type “flow” (à créer),
- soit une extension des memos existants (`moonpay` / `simpleswap`) pour porter un identifiant (`flowId`/`exchangeId`) et un `stage` **non ignoré** par le schema.

---

## 9) API contracts (proposés — à implémenter)

### 9.1 MoonPay on-ramp intent (acheter XRP)

- `POST /wallet/funds/moonpay-buy-xrp-intent`
- `POST /wallet/funds/moonpay-buy-xrp-url`

### 9.2 MoonPay off-ramp intent (vendre XRP)

- `POST /wallet/funds/moonpay-sell-xrp-intent`
- `POST /wallet/funds/moonpay-sell-xrp-url`

### 9.3 SimpleSwap

- `POST /api/simpleswap/create-stablecoin-to-xrp-exchange` (swap-in)
- `POST /api/simpleswap/create-xrp-to-stablecoin-exchange` (swap-out)

---

## 10) Liste des changements nécessaires (checklist)

### Backend

- (Optionnel) endpoint quote “by XRP” pour coter à partir d’un montant XRP réel.
- endpoints “intent” (MoonPay buy/sell xrp) si on veut centraliser les calculs.

### Front

- modal “Swap XRP↔RLUSD” + helpers de construction txjson + slippage.
- orchestration “resume / continue / abandon”.

### Replay / memos

- décider comment stocker `stage` (nouveau memo type ou extension schema existant).
- décider comment rendre `simpleswap out` comptable (extension schema + replay).
