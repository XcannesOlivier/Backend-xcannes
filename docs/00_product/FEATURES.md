# XCANNES — Fonctions (checklist)

> **Status:** ACTIVE  
> **Last Reviewed:** 2026-01-04

Ce document liste les fonctionnalités par domaine, avec les points “implémenté” vs “à clarifier / roadmap”.

## 1) Wallet

- Connexion wallet XUMM/Xaman (QR + deep link) — **implémenté**
- Lecture du solde XRPL (XRP + tokens) — **implémenté**
- RLUSD (détection du solde on-chain, issuer connu) — **implémenté**
- Lignes de devises (allocations RLUSD par devise, off-chain) — **implémenté**
- Conversion interne entre devises (déplacement d’allocation) — **implémenté**
- “Statements” (relevé global + relevé par devise) basé sur mouvements off-chain — **implémenté**
- Paiements XRPL (historique/collecte) — **implémenté côté backend** (à documenter côté UI selon l’état)

## 2) DEX / Marché

- Liste marchés (`/api/v1/markets`, `/api/v1/markets/all`) — **implémenté**
- Ticker (prix + stats 24h) — **implémenté**
- Orderbook XRPL — **implémenté**
- Trades récents + historique — **implémenté**
- Bougies OHLCV (XRPL + Pyth + FX EOD) — **implémenté**
- Indicateurs techniques (SMA/EMA/RSI/MACD/BB/VWAP, etc.) — **implémenté**
- WebSocket (abonnements ticker/orderbook/trades/pyth + `eod-summary`) — **implémenté**

## 3) FX

- FX temps réel (Pyth) — **implémenté**
- FX EOD (Fawaz) — **implémenté**
- Fallbacks (si Pyth indispo → EOD / cache) — **à clarifier au cas par cas**

## 4) News

- Endpoint `/news` + collecte RSS en tâche de fond — **implémenté**

## 5) MoonPay

- Génération d’URL buy/sell + webhooks (service dédié) — **implémenté**

## 6) Infra / Ops

- PM2 `ecosystem.config.js` — **implémenté**
- Scripts de check env / smoke tests — **implémenté**

