# ROADMAP

## Meta
- Type: Document central
- Statut: En cours
- Derniere mise a jour: 2026-01-31

## Backlog wallet
- [x] Definir et implementer l update de lastLedgerIndex/lastTxHash par ligne + tests de replay
- [x] Centraliser les schemas de memos (versionnes) et la validation cote creation + parsing
- [x] Tests de validation des schemas de memos
- [x] Ajouter des tests pour origin=manual|spread (spread = frais de conversion) et pour conversion sans amountRlusdGross
- [x] Securiser l encodage/decodage memo (hex + JSON) avec gestion d erreurs et metriques
- [ ] Implementer ou clarifier since/until, maxPages et une strategie cache/snapshot du replay
  - [ ] Spec API: formats accepts pour `since`/`until` (ISO + epoch sec/ms), priorite vs `days`, echo `sinceUsed`/`untilUsed`
  - [x] Harmoniser params sur `/wallet/statement`, `/wallet/label`, `/wallet/xrpl/payments`, `/wallet/currency-lines` (support `cursor`/`marker`)
  - [x] MaxPages/limit: caps + `statePartial`/`partialReasons`, `pagesUsed`, `maxPages`, `limit`, `sinceUsed`
  - [x] MaxPages/limit: eviter full replay implicite si `maxPages` bas (exiger un flag explicite)
- [x] Replay full: signal explicite quand le fallback full est declenche
  - [ ] Cache/snapshot: spec (LRU memoire ou snapshot ledgerIndex + anchors), TTL/invalidation, metriques replay
- [x] Parametre `forceFullReplay` pour forcer un replay complet
- [x] Parametre `includeRaw` pour renvoyer tx/meta/memos (reconstruction locale)
- [x] Rebuild complet a la connexion + warm-up `/wallet/statement`
- [x] Cache frontend persistant (localStorage) pour `/wallet/statement` + `/wallet/xrpl/payments`
- [x] Wallet live: WebSocket `wallet:<address>` + refresh cache + onglet XRPL
- [x] Ajouter un ancrage de solde par ligne (`allocatedRlusdAfter`) + replay full si ancrage manquant
- [x] Modale ajustement RLUSD auto + repartition par lignes + memo allocation_adjust (fee RLUSD)
- [x] Releve RLUSD: bouton "Ajuster maintenant" + auto ouverture si deficit
- [x] Releve devise: inclure les ajustements allocation_adjust dans les transactions
- [x] Releve devise: grouper les transactions par mois (API + UI) + inclure mois vides
- [ ] Aligner clairement amountRlusd vs displayAmount/displayCurrencyCode dans l API/UI et referencer le glossaire
- [x] Mouvement RLUSD `PAYMENT_IN_PENDING` + metadata pour ligne inactive
- [x] Tests: payreq recu apres suppression de la ligne => pending (pas d allocation)
- [x] Tests: `PAYMENT_IN_PENDING` dans le releve RLUSD uniquement
- [x] Fenetre 13 mois: `/wallet/statement` (par defaut + fallback full si besoin), `/wallet/label` (fallback full si absent), `/wallet/xrpl/payments` (since/days)
- [x] MoonPay: tag buy XRPL (589 XRP, 590 RLUSD) + memo sell (devise/montant) + detection replay (buy par tag, sell par memo)
- [x] UI: afficher "MoonPay buy/sell" dans l onglet XRPL + montant; releve devise utilise montant/solde avec solde calcule sur buy uniquement (stop sur sell)

## Journal d avancement (replay on-chain)
### Contexte
- Objectif: basculer le wallet en source de verite on-chain (memos XRPL), sans dependance DB pour les releves.
- Note scope:
  - `account_info` / `account_lines` = sources XRPL pour etat natif (activation, trustlines), hors replay memos.
  - Donnees marche (tickers/trades/candles) restent sur le systeme actuel (Mongo + workers).

### Phase 1 - Moteur de replay

#### Etape 01 - reducer minimal
##### Changements
- Ajout d un reducer minimal dans `services/walletOnchainReplay.js` pour:
  - wallet_label (dernier memo gagne)
  - currency_line (activate/delete)
- Ajout de `replayWalletTransactions` pour rejouer des transactions triees par ledgerIndex et dedupees par txHash.
- Tests: wallet label dernier gagnant, currency_line activate/delete.

#### Etape 02 - conversion + payreq
##### Changements
- Ajout du replay conversion + payreq dans `services/walletOnchainReplay.js`.
- Ajout du calcul `totalConversionFeesRlusd` (memo conversion).
- Tests de replay: payreq receive + conversion, et payreq receive avec ligne inactive.

#### Etape 03 - invariants
##### Changements
- Ajout du calcul d invariants dans `services/walletOnchainReplay.js`:
  - totalAllocatedRlusd, poolRlusd, excessAllocatedRlusd, invariantOk.
- `replayWalletTransactions` peut remplir `state.invariants` si `rlusdOnChain` est fourni.
- Test unitaire pour verifier le calcul pool/invariant.

#### Etape 04 - allocation_adjust
##### Changements
- Ajout de `allocation_adjust` au replay (schema `xcannes-allocation-v1`).
- Support des ajustements par devise (payload direct ou tableau `adjustments`).
- Tests de replay pour deallocation simple et tableau d ajustements.

### Phase 2 - Endpoints on-chain

#### Etape 05 - endpoint replay read-only
##### Changements
- Ajout d un endpoint read-only `GET /wallet/onchain/replay` pour tester le replay on-chain.
- L endpoint charge les transactions XRPL (account_tx), rejoue les memos XCANNES,
  et renvoie les lignes reconstruites + invariants.

#### Etape 06 - /wallet/statement source=onchain
##### Changements
- Ajout du mode `source=onchain` sur `GET /wallet/statement` (read-only).
- Factorisation du replay on-chain dans `buildOnchainReplayPayload` partagee avec `/wallet/onchain/replay`.

#### Etape 07 - reponse statement-like
##### Changements
- `source=onchain` dans `/wallet/statement` renvoie des reponses "statement-like":
  - `movements` (global)
  - `movements` + `transactions` + `balanceAfterRlusdNext` (par devise)
- Generation des mouvements on-chain (PAYMENT_IN/OUT, CONVERSION, ALLOCATE/DEALLOCATE) basee sur les memos.
- Pagination on-chain via `cursorNext` (marker XRPL stringifie).

### Phase 3 - UI on-chain

#### Etape 08 - UI sur /wallet/statement on-chain
##### Changements
- L UI appelle `/wallet/statement?source=onchain` pour les releves globaux et par devise.
- Le polling de paiement entrant utilise aussi `source=onchain`.

#### Etape 09 - /wallet/statement en mode on-chain
##### Changements
- `/wallet/statement` renvoie toujours `source=onchain` et utilise `buildOnchainReplayPayload`.

### Phase 4 - ledger tab on-chain

#### Etape 12 - /wallet/xrpl/payments on-chain
##### Changements
- `/wallet/xrpl/payments` lit `account_tx` directement, pagination via marker XRPL.

### Phase 5 - trace RLUSD pending (sans endpoint)

#### Etape 13 - payment_in_pending via replay
##### Changements
- Le replay emet un mouvement RLUSD `PAYMENT_IN_PENDING` quand un payreq arrive sur ligne inactive.
- Le releve RLUSD expose la trace "ligne inactive" (targetCurrencyCode, displayAmount, displayCurrencyCode, origin).
- Test replay: payreq recu apres suppression de la ligne => pending (pas d allocation).

### Phase 6 - label on-chain

#### Etape 14 - /wallet/label via replay
##### Changements
- `/wallet/label` lit le dernier memo `wallet_label` via replay on-chain (account_tx + memos).
- La reponse expose `label`, `labelTxHash`, `labelLedgerIndex`, `labelUpdatedAt` issus du memo.

### Phase 7 - currency lines on-chain

#### Etape 15 - /wallet/currency-lines via replay
##### Changements
- `/wallet/currency-lines` (GET/POST/DELETE) lit les lignes via replay on-chain (account_tx + memos).
- Le resume (`totalAllocatedRlusd`, `unallocatedRlusd`, `invariantOk`, `excessAllocatedRlusd`) est calcule a partir du replay + `account_lines`.

### Phase 8 - conversion on-chain

#### Etape 16 - /wallet/convert via replay
##### Changements
- `/wallet/convert` renvoie l etat derive du replay on-chain (account_tx + memos).
- La reponse renvoie `fromCurrencyCode`, `toCurrencyCode`, `amountRlusd` et le resume/lignes issus du replay.

### Phase 9 - trustlines internes

#### Etape 17 - /wallet/lines
##### Changements
- Le flux on-chain ne depend pas de `/wallet/lines`.
- La gestion des trustlines XRPL passe par les transactions `TrustSet` (UI).

### Phase 10 - enforcement invariants on-chain

#### Etape 19 - blocage des actions si invariant casse
##### Changements
- Ajout d un garde-fou pour verifier `totalAllocatedRlusd <= rlusdOnChain` avant
  les actions sensibles (`/wallet/currency-lines`, `/wallet/convert`).
- Retour 409 avec details du deficit si l invariant est casse.

### Phase 11 - hygiene sessions

#### Etape 20 - purge differée wallet_addresses (48h)
##### Changements
- Ajout d un nettoyage automatique des `wallet_addresses` inactifs apres 48h.
- Job planifie dans `services/apiServer.js` (intervalle horaire, config via env).

### Addendum 2026-01-28 - memos & payreq UX
##### Changements
- Centralisation des schemas memos + validation cote creation/parsing.
- Payreq: libelle/nom du beneficiaire porte par la demande off-chain (QR/code), jamais dans le memo on-chain.
- Payreq: paiement possible via devise alternative ou pool RLUSD avec conversion interne; frais fixes (1 %) => 2 transactions RLUSD quand la devise demandee n est pas detenue (ou solde insuffisant): frais puis paiement.
- UI: affichage du "montant calcule" quand une devise alternative est choisie.
- Validation nom wallet: 2 mots max, 7 lettres max par mot, lettres A-Z uniquement (sans accents, pas de chiffres ni caracteres speciaux).

### Addendum 2026-01-28 - securite memo (encodage/decodage)
##### Changements
- Encodage/decodage memo renforce avec gestion d erreurs (hex/JSON/schema) et compteurs agreges.
- Logs JSON periodiques pour suivre les rejets/acceptations de memos (backend + frontend).

### Addendum 2026-01-28 - MoonPay + fenetre 13 mois
##### Changements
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

### Addendum 2026-01-29 - replayMeta + harmonisation pagination
##### Changements
- Augmentation des plafonds full replay: `WALLET_REPLAY_FULL_MAX_PAGES=300`, `WALLET_REPLAY_FULL_MAX_LIMIT=60000`.
- `/wallet/statement`: ajout de `replayMeta` (`statePartial`, `partialReasons`, `pagesUsed`, `maxPages`, `limit`, `sinceUsed`).
- `/wallet/currency-lines`: fenetre 13 mois par defaut + fallback full si replay partiel/historique vide (alignement avec `/wallet/statement`).
- `/wallet/xrpl/payments`: support `marker` en alias de `cursor`, reponse avec `markerNext`.
- Ajout de `allowFullReplay=false` pour desactiver le fallback full (statement/currency-lines/label).
- Ajout de `fullReplayUsed` dans `replayMeta` pour signaler le fallback full.
- `/wallet/statement` (currency): ajout de `statementMonths` (liste des mois `YYYY-MM`) pour grouper les transactions par mois, y compris mois vides (mois selectionne + mode Archives).

### Addendum 2026-01-29 - cache frontend + wallet live
##### Changements
- `forceFullReplay` (optionnel) pour forcer un replay complet.
- `includeRaw` (optionnel) renvoie `rawTransactions` (tx XRPL + meta + memos).
- Warm-up a la connexion: appel `/wallet/statement` avec `forceFullReplay=true` pour reconstruire le cache.
- Cache frontend persistant (localStorage) pour `/wallet/statement` et `/wallet/xrpl/payments`.
- WebSocket wallet `wallet:<address>` pour rafraichir automatiquement le cache et l onglet XRPL.
- Collecte XRPL externe elargie pour le releve individuel (XRP/RLUSD/XCS) quand `forceFullReplay` / `includeRaw`.
