# XCANNES - Roadmap + TODO

> **Status:** ACTIVE  
> **Last Reviewed:** 2026-01-22

Ce document combine la vision produit et les actions concretes (TODO).
La doc produit "etat actuel" est ici : `docs/00_product/PRODUCT.md`.

## Principes
- Non-custodial : XCANNES ne detient pas de cles privees.
- UX bancaire : simplicite, clartes des etats, preuves.
- Stabilite : RLUSD comme unite stable, FX pour l'affichage.

## Axes roadmap (vision)

### 1) Wallet "monnaies locales"
- Clarifier allocations off-chain vs mecanismes on-chain potentiels.
- Renforcer les statements (categories, export, coherence UX).

### 2) Paiements
- Parcours "pay" (QR, demande de paiement, historique).
- Synchronisation et audit des paiements XRPL.

### 3) DEX / Trading
- UX low-liquidity/maintenance + staleness.
- Clarifier sources de prix (XRPL vs Pyth vs EOD).

### 4) On-ramp / off-ramp
- MoonPay : robustesse, statuts, disponibilite par pays.
- Autres rails : a isoler dans la doc vision si besoin.

## TODO (actions priorisees)

Legende : P0 = priorite immediate, P1 = prochain cycle, P2 = backlog.

### Wallet
- **WALLET-P0-1** Clarifier off-chain vs on-chain
  - Livrable : wording + ecrans explicites sur allocations off-chain.
  - Zones : `docs/00_product/PRODUCT.md`, `Xcannes-/src/components/wallet/**`, `Xcannes-/src/pages/**`.

- **WALLET-P1-1** Statements : categories + coherence UX
  - Livrable : categories (type, contrepartie, notes), affichage global/devise.
  - Zones : `services/walletStatement.js`, `services/apiServer.js`, `Xcannes-/src/components/wallet/statements/**`.

- **WALLET-P1-2** Export statements (CSV)
  - Livrable : export CSV cote UI + format stable.
  - Zones : `Xcannes-/src/components/wallet/statements/**` (optionnel backend).

- **WALLET-P2-1** Rapprochement allocations vs RLUSD on-chain
  - Livrable : warning UX quand invariant proche/violation.
  - Zones : `services/walletCurrencyLines.js`, `services/apiServer.js`, `Xcannes-/src/components/wallet/**`.

### Paiements
- **PAY-P0-1** Demande de paiement (QR)
  - Livrable : ecran pour generer une demande + QR/deeplink XUMM.
  - Zones : `services/apiServer.js`, `Xcannes-/src/components/xumm/**`, `Xcannes-/src/components/wallet/**`.

- **PAY-P1-1** Historique paiements : UI + pagination
  - Livrable : affichage/filtres base sur le backend existant.
  - Zones : `services/apiServer.js`, `services/xrplPaymentSyncWorker.js`, `Xcannes-/src/components/wallet/**`.

- **PAY-P1-2** Audit sync XRPL payments
  - Livrable : etat de sync visible, erreurs, retry.
  - Zones : `services/xrplPaymentSyncWorker.js`, `services/xrplPayments.js`, `utils/mongoClient.js`.

### DEX / Trading
- **DEX-P0-1** Regles "source de prix" (XRPL vs Pyth vs EOD)
  - Livrable : regles ecrites + badge source dans l'UI.
  - Zones : `docs/20_backend/API.md`, `docs/00_product/PRODUCT.md`, `Xcannes-/src/components/dex/**`.

- **DEX-P1-1** UX low-liquidity/maintenance + staleness
  - Livrable : etats "stale/fallback" affiches.
  - Zones : `services/websocketEnhanced.js`, `services/marketDataAPI.js`, `Xcannes-/src/components/dex/**`.

- **DEX-P2-1** Observabilite (latence, cache hit rate)
  - Livrable : metriques simples + health enrichi.
  - Zones : `services/apiServer.js`, `services/websocketEnhanced.js`, `services/marketDataAPI.js`.

### On-ramp / off-ramp
- **MOON-P0-1** MoonPay : statuts utilisateur bout-en-bout
  - Livrable : statuts clairs cote UI (pending/paid/failed).
  - Zones : `moonpay-service/**`, `Xcannes-/src/components/wallet/modals/**`.

- **MOON-P1-1** Disponibilite par pays + UX de gating
  - Livrable : message "disponible/non disponible" selon pays/region.
  - Zones : `moonpay-service/**`, `docs/40_integrations/moonpay/MOONPAY_INTEGRATION.md`, UI wallet MoonPay.

- **MOON-P2-1** Autres rails (si prevu)
  - Livrable : doc vision isolee + POC sans impacter la doc ACTIVE.
  - Zones : `docs/00_product/ROADMAP.md`, `docs/40_integrations/**`.
