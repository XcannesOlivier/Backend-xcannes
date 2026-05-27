# Wallet Xcannes — Modèle Mental (Source Of Truth)

> **Statut** : note (modèle mental). Point d’entrée : `../../INDEX.md`.

Objectif: se repérer vite dans la logique “allocations (lignes)” vs “on-chain (RLUSD/XRP)”.

## 1) Les 3 couches de vérité

- On-chain (XRPL):
  - `rlusdOnChain`: solde RLUSD réel (trustline RLUSD).
  - `xrpOnChain`: solde XRP (actif système: activation/frais).
- Off-chain (allocations internes):
  - `allocations[currency]`: répartition logique de RLUSD entre lignes pays (EUR/CHF/GBP/...).
  - Cette répartition existe parce qu’on écrit des memos XCANNES on-chain (JSON compact v2) qui décrivent la répartition.
- Affichage (FX):
  - les montants “en EUR/CHF/…” sont un rendu: `units = allocatedRlusd / rlusdPerUnitRate`.
  - les taux sont “Fawaz end-of-day”, et on affiche toujours le dernier EOD disponible.

## 2) Invariants (à garder en tête)

- Pool USD (non alloué) = `poolUSD = rlusdOnChain - sum(allocations)` (jamais stocké, toujours dérivé).
- Les lignes d’allocation excluent toujours `USD`, `RLUSD`, `XRP`.
- Le total header (si affiché en devise non-USD) est une conversion d’un total RLUSD logique, pas un solde on-chain.

## 3) Qui calcule quoi (backend)

- Replay memos → état allocations:
  - `services/walletOnchainReplay.js`:
    - décode memos XCANNES
    - applique `conversion`, `payreq`, `reconcile` → met à jour `allocations`
- Payload “currency lines” (dashboard):
  - `services/routes/walletReplayHelpers.js` (`buildOnchainCurrencyLinesPayload`)
    - lit `rlusdOnChain`
    - rejoue memos → `allocations`
    - calcule `poolUSD` via l’invariant
- Payload “statement” (relevés):
  - `services/routes/walletReplayHelpers.js` (`buildOnchainReplayPayload`)
    - statement ligne pays: mouvements issus des memos (conversion/payreq/reconcile)
    - statement USD: solde = `poolUSD` + mouvements RLUSD on-chain “externes” (XRPL) + MoonPay tag
    - anti-doublon: on évite d’afficher un paiement on-chain qui est déjà représenté par un memo XCANNES

## 4) Quels évènements changent l’état

- `conversion` memo: déplace de l’allocation RLUSD d’une ligne vers une autre + frais (`spreadRlusd`).
- `payreq` memo:
  - `receive`: crédite une ligne (allocation)
  - `send`: débite une ligne (allocation)
- `reconcile` memo: ajuste des lignes quand `sum(allocations) > rlusdOnChain` (dépense externe détectée).
- On-chain RLUSD “externes” (sans memo XCANNES): changent `rlusdOnChain` donc changent `poolUSD`.

## 5) Règle pratique de debug

- Si “les lignes” sont fausses: regarder `memos XCANNES` + `replay`.
- Si “USD (pool)” est faux: regarder `rlusdOnChain` + `sum(allocations)`.
