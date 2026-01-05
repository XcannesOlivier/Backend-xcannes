# XCANNES — TODO (roadmap → actions)

> **Status:** ACTIVE  
> **Last Reviewed:** 2026-01-04

Objectif : transformer `docs/00_product/ROADMAP.md` en **actions concrètes** (priorisées), avec des “zones” code à toucher (frontend `Xcannes-/` + backend `xcannes-dex`).

Légende :
- **P0** = bloquant / priorité immédiate
- **P1** = important / prochain cycle
- **P2** = amélioration / backlog

---

## 1) Wallet “monnaies locales”

- **WALLET-P0-1 — Clarifier le modèle off-chain vs on-chain**
  - Livrable : wording + écrans/infos explicites sur “allocations off-chain” (actuel) vs trustlines/on-chain (non automatique).
  - Zones : `docs/00_product/PRODUCT_OVERVIEW.md`, `docs/00_product/FEATURES.md`, `Xcannes-/src/components/wallet/**`, `Xcannes-/src/pages/**`.

- **WALLET-P1-1 — Statements : catégories + cohérence UX**
  - Livrable : catégories (type de mouvement, contrepartie, notes), affichage cohérent global/devise.
  - Zones : `services/walletStatement.js`, `services/apiServer.js` (endpoint `/wallet/statement`), `Xcannes-/src/components/wallet/statements/**`, `Xcannes-/src/components/wallet/modals/WalletDashboardStatementModals.jsx`.

- **WALLET-P1-2 — Export statements (CSV)**
  - Livrable : export CSV côté UI (au minimum) + format stable (colonnes, timezone, tri).
  - Zones : `Xcannes-/src/components/wallet/statements/**` (UI), optionnel backend : `services/apiServer.js` (nouvel endpoint).

- **WALLET-P2-1 — Rapprochement “allocations” vs RLUSD on-chain**
  - Livrable : warning UX + détails quand l’invariant (allocations ≤ RLUSD) est proche/violé + pistes de résolution.
  - Zones : `services/walletCurrencyLines.js`, `services/apiServer.js` (`/wallet/currency-lines`, `/wallet/convert`), `Xcannes-/src/components/wallet/**`.

---

## 2) Paiements

- **PAY-P0-1 — Parcours “Pay” : demande de paiement (QR)**
  - Livrable : écran pour générer une demande (montant/devise/memo) et produire un QR/deeplink via XUMM.
  - Zones : `services/apiServer.js` (`/xumm/sign` ou endpoint dédié), `Xcannes-/src/components/xumm/**`, `Xcannes-/src/components/wallet/**`, `Xcannes-/src/pages/**`.

- **PAY-P1-1 — Historique paiements : UI + pagination**
  - Livrable : affichage et filtres basés sur l’existant backend.
  - Zones : backend existant : `services/apiServer.js` (`GET /wallet/xrpl/payments`), worker : `services/xrplPaymentSyncWorker.js`; UI : `Xcannes-/src/components/wallet/**`.

- **PAY-P1-2 — Audit sync XRPL payments (statuts/erreurs)**
  - Livrable : état de sync visible (dernier ledger/curseur, erreurs, retry), et logs exploitables.
  - Zones : `services/xrplPaymentSyncWorker.js`, `services/xrplPayments.js`, `utils/mongoClient.js`.

---

## 3) DEX / Trading

- **DEX-P0-1 — Règles “source de prix” (XRPL vs Pyth vs EOD)**
  - Livrable : règles écrites + badge source dans l’UI, et fallback explicite.
  - Zones : doc : `docs/00_product/PRODUCT_OVERVIEW.md`, `docs/20_backend/MARKET_DATA_API.md`, `docs/20_backend/WEBSOCKET.md`; UI : `Xcannes-/src/components/dex/**`, `Xcannes-/src/context/XcannesWSContext.js`.

- **DEX-P1-1 — UX low-liquidity/maintenance + staleness**
  - Livrable : états “stale/fallback” affichés quand données en cache/Mongo (au lieu du live), et UX quand carnet vide.
  - Zones : `services/websocketEnhanced.js`, `services/marketDataAPI.js`, `Xcannes-/src/components/dex/**`.

- **DEX-P2-1 — Observabilité (latence, cache hit rate)**
  - Livrable : métriques simples (timestamps, latence per route/channel) + endpoint health enrichi.
  - Zones : `services/apiServer.js` (`/health`), `services/websocketEnhanced.js`, `services/marketDataAPI.js`.

---

## 4) On-ramp / off-ramp

- **MOON-P0-1 — MoonPay : statut utilisateur bout-en-bout**
  - Livrable : statuts clairs côté UI (pending/paid/failed), basés sur webhooks + stockage.
  - Zones : `moonpay-service/server.js`, `moonpay-service/routes/**`, UI : `Xcannes-/src/components/wallet/modals/MoonPayBuyModal.jsx`, `Xcannes-/src/components/wallet/modals/MoonPaySellModal.jsx`.

- **MOON-P1-1 — Disponibilité par pays + UX de gating**
  - Livrable : message “disponible/non disponible” (et alternatives) selon pays/région + env sandbox/prod.
  - Zones : `moonpay-service/**`, `docs/40_integrations/moonpay/MOONPAY_INTEGRATION.md`, UI wallet MoonPay.

- **MOON-P2-1 — Autres rails (si prévu)**
  - Livrable : doc “vision” isolée + POC sans impacter la doc “AS‑IS”.
  - Zones : `docs/00_product/ROADMAP.md`, éventuellement `docs/40_integrations/**`.

