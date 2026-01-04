# XCANNES — Présentation produit (état actuel)

> **Status:** ACTIVE  
> **Last Reviewed:** 2026-01-04

## Objectif

XCANNES vise une UX “type app bancaire” au-dessus du XRPL, avec :
- une **connexion wallet via XUMM/Xaman** (non-custodial, aucune clé privée côté XCANNES),
- un **wallet** orienté “stable + multi-devise” (affichage & allocations),
- un **DEX** (lecture orderbooks/trades) et des **graphiques**,
- une **infrastructure data** (XRPL + Pyth + FX EOD) exposée en REST + WebSocket.

## Ce qui est implémenté aujourd’hui (concret)

### Wallet (frontend + backend)
- Connexion via XUMM :
  - le backend crée des payloads XUMM (`/xumm/connect`, `/xumm/sign`) et le frontend affiche le QR / deep link.
- Lecture des soldes on-chain XRPL :
  - via `account_info` et `account_lines` (endpoint `/xumm/balance`).
- “Currency lines” (allocations RLUSD par devise) :
  - ce sont des **allocations internes (off-chain)** stockées en Mongo (`wallet_currency_lines`),
  - le backend garde une **cohérence** vs le solde RLUSD on-chain (invariant: allocations ≤ RLUSD on-chain),
  - endpoints : `/wallet/currency-lines`, `/wallet/convert`, `/wallet/convert/quote`, `/wallet/statement`.

### DEX / marché (backend)
- Collecte XRPL :
  - `orderbookReader.js` : snapshots carnet + ticker.
  - `tradeHistoryReader.js` : trades + construction de bougies XRPL.
- Exposition data :
  - REST “Market Data API” (port 3003) : tickers, orderbooks, trades, klines, indicateurs, FX EOD.
  - WebSocket (port 3002) : ticker/orderbook/trades + flux externes + `eod-summary`.

### Sources FX / externes
- Pyth (temps réel via Hermes) : poll + stockage Mongo + diffusion Redis/WS.
- FX EOD (Fawaz) : mise à jour périodique + endpoint `/api/v1/fx/*`.

### Intégrations
- MoonPay : service dédié `moonpay-service/` (on-ramp/off-ramp), consommé par le frontend via ses endpoints.
- Stripe : **retiré** (non utilisé).

## Ce que le projet n’est pas (important)
- Pas de custody : XCANNES ne stocke pas de clés privées.
- Les “devises locales” du wallet ne sont pas (à date) des trustlines on-chain automatiques : l’UX de “currency lines” repose sur des **allocations internes** (off-chain) et des taux FX.

## Pour aller plus loin
- Fonctionnalités (liste détaillée) : `docs/00_product/FEATURES.md`
- Architecture technique (services/ports/flux) : `docs/10_architecture/SYSTEM_OVERVIEW.md`
- Backend (API REST + WS) : `docs/20_backend/API_PUBLIC.md`, `docs/20_backend/WEBSOCKET.md`
- Roadmap / vision : `docs/00_product/ROADMAP.md`
