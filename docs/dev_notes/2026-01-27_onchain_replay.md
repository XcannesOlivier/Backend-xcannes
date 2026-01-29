# Dev note - onchain replay (2026-01-27) - consolide

Contexte
- Objectif: basculer le wallet en source de verite on-chain (memos XRPL), sans dependance DB pour les relevés.
- Note scope:
  - `account_info` / `account_lines` = sources XRPL pour etat natif (activation, trustlines), hors replay memos.
  - Donnees marche (tickers/trades/candles) restent sur le systeme actuel (Mongo + workers).

Phase 1 - Moteur de replay

Etape 01 - reducer minimal
Changements
- Ajout d un reducer minimal dans `services/walletOnchainReplay.js` pour:
  - wallet_label (dernier memo gagne)
  - currency_line (activate/delete)
- Ajout de `replayWalletTransactions` pour rejouer des transactions triees par ledgerIndex et dedupees par txHash.
- Tests: wallet label dernier gagnant, currency_line activate/delete.

Nettoyage
- Aucun code mort supprime a ce stade.

Etape 02 - conversion + payreq
Changements
- Ajout du replay conversion + payreq dans `services/walletOnchainReplay.js`.
- Ajout du calcul `totalConversionFeesRlusd` (memo conversion).
- Tests de replay: payreq receive + conversion, et payreq receive avec ligne inactive.

Nettoyage
- Aucun code mort supprime a ce stade.

Etape 03 - invariants
Changements
- Ajout du calcul d invariants dans `services/walletOnchainReplay.js`:
  - totalAllocatedRlusd, poolRlusd, excessAllocatedRlusd, invariantOk.
- `replayWalletTransactions` peut remplir `state.invariants` si `rlusdOnChain` est fourni.
- Test unitaire pour verifier le calcul pool/invariant.

Nettoyage
- Aucun code mort supprime a ce stade.

Etape 04 - allocation_adjust
Changements
- Ajout de `allocation_adjust` au replay (schema `xcannes-allocation-v1`).
- Support des ajustements par devise (payload direct ou tableau `adjustments`).
- Tests de replay pour deallocation simple et tableau d ajustements.

Nettoyage
- Aucun code mort supprime a ce stade.

Phase 2 - Endpoints on-chain

Etape 05 - endpoint replay read-only
Changements
- Ajout d un endpoint read-only `GET /wallet/onchain/replay` pour tester le replay on-chain.
- L endpoint charge les transactions XRPL (account_tx), rejoue les memos XCANNES,
  et renvoie les lignes reconstruites + invariants.

Nettoyage
- Aucun code mort supprime a ce stade.

Etape 06 - /wallet/statement source=onchain
Changements
- Ajout du mode `source=onchain` sur `GET /wallet/statement` (read-only).
- Factorisation du replay on-chain dans `buildOnchainReplayPayload` partagee avec `/wallet/onchain/replay`.

Nettoyage
- Aucun code mort supprime a ce stade.

Etape 07 - reponse statement-like
Changements
- `source=onchain` dans `/wallet/statement` renvoie maintenant des reponses "statement-like":
  - `movements` (global)
  - `movements` + `transactions` + `balanceAfterRlusdNext` (par devise)
- Generation des mouvements on-chain (PAYMENT_IN/OUT, CONVERSION, ALLOCATE/DEALLOCATE) basee sur les memos.
- Pagination on-chain via `cursorNext` (marker XRPL stringifie).

Nettoyage
- Suppression de l import `replayWalletTransactions` devenu inutile dans `services/apiServer.js`.

Phase 3 - UI + suppression du mode DB

Etape 08 - UI sur /wallet/statement on-chain
Changements
- L UI appelle maintenant `/wallet/statement?source=onchain` pour les releves globaux et par devise.
- Le polling de paiement entrant utilise aussi `source=onchain`.

Nettoyage
- Aucun code mort supprime a ce stade.

Etape 09 - retrait du mode DB
Changements
- Suppression du mode DB dans `GET /wallet/statement` (on-chain uniquement).
- La route renvoie toujours `source=onchain` et utilise `buildOnchainReplayPayload`.

Nettoyage
- Suppression du code DB et de la pagination Mongo dans `/wallet/statement`.

Etape 10 - suppression wallet_movements
Changements
- Suppression des ecritures `wallet_movements` (API + worker XRPL).
- Suppression des indexes `wallet_movements` dans l initialisation Mongo.
- Nettoyage des mouvements DB lors des activations et conversions.

Nettoyage
- Retrait du code mort lie aux mouvements DB.

Phase 4 - ledger tab on-chain

Etape 12 - /wallet/xrpl/payments on-chain
Changements
- `/wallet/xrpl/payments` bascule en on-chain direct (account_tx), pagination via marker XRPL.
- Suppression de la collection `wallet_xrpl_payments` (code + indexes).
- Les paiements ledger sont lus directement sur XRPL (plus de cache DB).

Nettoyage
- Suppression des references DB aux anciens paiements ledger.

Phase 5 - trace RLUSD pending (sans endpoint)

Etape 13 - payment_in_pending via replay
Changements
- Le replay emet un mouvement RLUSD `PAYMENT_IN_PENDING` quand un payreq arrive sur ligne inactive.
- Le relevé RLUSD expose la trace "ligne inactive" (targetCurrencyCode, displayAmount, displayCurrencyCode, origin).

Nettoyage
- Le worker XRPL n enregistre plus de pending en DB; indexes Mongo supprimes.
- Ajustement des tests replay pour couvrir le pending on-chain.
- Test replay: payreq recu apres suppression de la ligne => pending (pas d allocation).

Phase 6 - label on-chain

Etape 14 - /wallet/label via replay
Changements
- `/wallet/label` lit maintenant le dernier memo `wallet_label` via replay on-chain (account_tx + memos).
- La reponse expose `label`, `labelTxHash`, `labelLedgerIndex`, `labelUpdatedAt` issus du memo.

Nettoyage
- Aucun code DB supprime a ce stade.

Phase 7 - currency lines on-chain

Etape 15 - /wallet/currency-lines via replay
Changements
- `/wallet/currency-lines` (GET/POST/DELETE) lit maintenant les lignes via replay on-chain (account_tx + memos).
- Suppression des ecritures DB sur `wallet_currency_lines` dans ces endpoints (read-only on-chain).
- Le resume (`totalAllocatedRlusd`, `unallocatedRlusd`, `invariantOk`, `excessAllocatedRlusd`) est calcule a partir du replay + `account_lines`.

Nettoyage
- Aucun code DB supprime a ce stade (collections conservées pour d'autres endpoints).

Phase 8 - conversion on-chain

Etape 16 - /wallet/convert via replay
Changements
- `/wallet/convert` ne modifie plus les allocations en DB; l'etat est derive via replay on-chain (account_tx + memos).
- La reponse renvoie `fromCurrencyCode`, `toCurrencyCode`, `amountRlusd` et le resume/lignes issus du replay.

Nettoyage
- Aucun code DB supprime a ce stade (les collections restent pour d'autres usages).

Phase 9 - retrait /wallet/lines

Etape 17 - suppression /wallet/lines + UI trustlines internes
Changements
- Suppression de l'endpoint `/wallet/lines` (feature retiree).
- Suppression de l'UI de gestion des trustlines internes.
- Suppression des indexes Mongo associes a `wallet_lines`.

Nettoyage
- Aucune migration DB automatique (collection obsolete si encore presente).

Phase 10 - retrait worker XRPL

Etape 18 - suppression xrplPaymentSyncWorker
Changements
- Suppression de `services/xrplPaymentSyncWorker.js` (plus de sync DB).
- Retrait du process `xrpl-payment-sync` dans `ecosystem.config.js`.
- Suppression des indexes Mongo `wallet_xrpl_sync_state`, `wallet_currency_line_events`,
  `wallet_conversion_events`, `wallet_fee_totals`.

Nettoyage
- Retrait des references DB obsoletes liees aux events/fees.

Phase 11 - enforcement invariants on-chain

Etape 19 - blocage des actions si invariant casse
Changements
- Ajout d un garde-fou pour verifier `totalAllocatedRlusd <= rlusdOnChain` avant
  les actions sensibles (`/wallet/currency-lines`, `/wallet/convert`).
- Retour 409 avec details du deficit si l invariant est casse.

Nettoyage
- Aucun code DB ajoute; verification basee sur `account_lines` + replay.

Phase 12 - hygiene sessions

Etape 20 - purge differée wallet_addresses (48h)
Changements
- Ajout d un nettoyage automatique des `wallet_addresses` inactifs apres 48h.
- Job planifie dans `services/apiServer.js` (intervalle horaire, config via env).

Addendum 2026-01-28 - memos & payreq UX
Changements
- Centralisation des schemas memos + validation cote creation/parsing (legacy tolere au replay).
- Ajout de tests de validation des schemas de memos.
- Payreq: libelle/nom du beneficiaire porte par la demande off-chain (QR/code), jamais dans le memo on-chain.
- Payreq: paiement possible via devise alternative ou pool RLUSD avec conversion interne; spread possible => 2 transactions RLUSD (frais puis paiement).
- UI: affichage du "montant calculé" quand une devise alternative est choisie.
- Validation nom wallet: 2 mots max, 6 lettres max par mot, lettres uniquement (pas de chiffres ni caracteres speciaux).

Nettoyage
- Aucun impact sur l etat wallet (replay on-chain inchangé).

Addendum 2026-01-28 - securite memo (encodage/decodage)
Changements
- Encodage/decodage memo renforce avec gestion d erreurs (hex/JSON/schema) et compteurs agreges.
- Logs JSON periodiques pour suivre les rejets/acceptations de memos (backend + frontend).

Nettoyage
- Aucun changement du format memo on-chain.

Addendum 2026-01-28 - MoonPay + fenetre 13 mois
Changements
- MoonPay buy: ajout des tags XRPL (589 pour XRP, 590 pour RLUSD) lors de la generation d URL MoonPay.
- MoonPay sell: memo explicite avec devise/montant (currencyCode, amount, amountRlusd).
- Replay: detection buy par tag (RLUSD) et sell par memo moonpay.
- UI: onglet XRPL affiche "MoonPay buy/sell" avec montant; releve devise utilise montant/solde et stoppe le calcul au moment du sell.
- Historique API:
  - `/wallet/statement`: 13 mois par defaut (pas de `since`/`until`), puis replay full si necessaire
    (replay partiel / anchors manquants / ligne demandee absente).
  - `/wallet/label`: 13 mois, puis replay full si label introuvable.
  - `/wallet/xrpl/payments`: `since`/`days` supportes (pas de `until`).
  - `/wallet/currency-lines`: 13 mois par defaut, puis replay full si necessaire
    (replay partiel / historique vide).

Nettoyage
- Aucun code mort supprime a ce stade.

Addendum 2026-01-29 - replayMeta + harmonisation pagination
Changements
- Augmentation des plafonds full replay: `WALLET_REPLAY_FULL_MAX_PAGES=300`, `WALLET_REPLAY_FULL_MAX_LIMIT=60000`.
- `/wallet/statement`: ajout de `replayMeta` (`statePartial`, `partialReasons`, `pagesUsed`, `maxPages`, `limit`, `sinceUsed`).
- `/wallet/currency-lines`: fenetre 13 mois par defaut + fallback full si replay partiel/historique vide (alignement avec `/wallet/statement`).
- `/wallet/xrpl/payments`: support `marker` en alias de `cursor`, reponse avec `markerNext`.
- Ajout de `allowFullReplay=false` pour desactiver le fallback full (statement/currency-lines/label).
- Ajout de `fullReplayUsed` dans `replayMeta` pour signaler le fallback full.
- `/wallet/statement` (currency): ajout de `statementMonths` (liste des mois `YYYY-MM`) pour grouper les transactions par mois, y compris mois vides (mois selectionne + mode Archives).

Nettoyage
- Aucun code mort supprime a ce stade.

Addendum 2026-01-29 - cache frontend + wallet live
Changements
- `forceFullReplay` (optionnel) pour forcer un replay complet.
- `includeRaw` (optionnel) renvoie `rawTransactions` (tx XRPL + meta + memos).
- Warm-up a la connexion: appel `/wallet/statement` avec `forceFullReplay=true` pour reconstruire le cache.
- Cache frontend persistant (localStorage) pour `/wallet/statement` et `/wallet/xrpl/payments`.
- WebSocket wallet `wallet:<address>` pour rafraichir automatiquement le cache et l onglet XRPL.
- Collecte XRPL externe elargie pour le releve individuel (XRP/RLUSD/XCS) quand `forceFullReplay` / `includeRaw`.

Nettoyage
- Aucun code mort supprime a ce stade.

Etat final (resume)
- Source de verite: memos XRPL (on-chain).
- `/wallet/statement` et `/wallet/xrpl/payments` en on-chain direct.
- Suppression des collections DB historiques liees aux releves.
- Suppression du worker XRPL et des collections d events/fees associees.
- Les actions sensibles sont bloquees si l invariant on-chain est casse.
