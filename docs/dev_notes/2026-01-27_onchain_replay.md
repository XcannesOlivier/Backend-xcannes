# Dev note - onchain replay (2026-01-27) - consolide

Contexte
- Objectif: basculer le wallet en source de verite on-chain (memos XRPL), sans dependance DB pour les relevés.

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
- Nettoyage des mouvements DB lors des activations pending et conversions.

Nettoyage
- Retrait du code mort lie aux mouvements DB.

Etape 11 - nettoyage pending allocations
Changements
- Suppression du champ `movementId` dans `wallet_pending_allocations` (plus lie aux anciens releves DB).

Nettoyage
- Nettoyage des traces DB restantes associees aux anciens releves.

Phase 4 - ledger tab on-chain

Etape 12 - /wallet/xrpl/payments on-chain
Changements
- `/wallet/xrpl/payments` bascule en on-chain direct (account_tx), pagination via marker XRPL.
- Suppression de la collection `wallet_xrpl_payments` (code + indexes).
- Le worker XRPL ne persiste plus les paiements en DB, il ne fait que traiter les memos utiles.

Nettoyage
- Suppression des references DB aux anciens paiements ledger.

Phase 5 - pending allocations on-chain

Etape 13 - pending allocations derivees du replay
Changements
- Les "pending allocations" sont maintenant derivees on-chain (replay des memos payreq) au lieu d une collection Mongo.
- Le replay emet des pending pour payreq sur ligne inactive et les consomme quand une allocation_adjust alloue la ligne.
- `/wallet/pending-allocations` calcule le regroupement a partir du replay on-chain.
- L UI declenche une seule tx d activation avec 2 memos (currency_line + allocation_adjust) pour solder le pending.

Nettoyage
- Suppression de l endpoint POST `/wallet/pending-allocations/activate` et du stockage `wallet_pending_allocations`.
- Le worker XRPL n enregistre plus de pending en DB; indexes Mongo supprimes.
- Ajustement des tests replay pour couvrir le pending on-chain.

Etat final (resume)
- Source de verite: memos XRPL (on-chain).
- `/wallet/statement` et `/wallet/xrpl/payments` en on-chain direct.
- Suppression des collections DB historiques liees aux releves et pending.
