# XCANNES — ROADMAP / VISION (séparée de l’implémentation)

> **Status:** ACTIVE  
> **Last Reviewed:** 2026-01-04

Ce document décrit la **direction produit** et les idées à venir.  
La doc “AS‑IS” (ce qui marche aujourd’hui, aligné sur le code) est ici :
- `docs/00_product/PRODUCT_OVERVIEW.md`
- `docs/00_product/FEATURES.md`
La TODO-list actionnable (priorisée) est ici :
- `docs/00_product/TODO.md`

## Principes (à garder en tête)
- Non-custodial : XCANNES n’a pas de clés privées.
- UX “bancaire” : simplicité, clarté, preuves, états.
- Stabilité : RLUSD comme unité stable, FX pour l’affichage, transparence sur les sources.

## Axes roadmap (haut niveau)

### 1) Wallet “monnaies locales”
- Clarifier la différence entre :
  - **allocations off-chain** (implémenté aujourd’hui) vs
  - mécanismes “on-chain” potentiels (trustlines, etc.) si un jour adoptés.
- Renforcer les “statements” : catégories, rapprochement, export, cohérence UX.

### 2) Paiements
- Parcours “pay” (QR code, demandes de paiement, historique).
- Synchronisation et audit des paiements XRPL (source, statut, erreurs).

### 3) DEX / Trading
- Améliorer l’expérience orderbook/trades (latence, fallback, UX low-liquidity/maintenance).
- Clarifier les fees, sources de prix, et règles d’affichage (XRPL vs Pyth vs EOD).

### 4) On-ramp / off-ramp
- MoonPay : robustesse, disponibilité par pays, webhooks, UX de statuts.
- Ajouter/clarifier d’autres rails (si prévu) sans mélanger dans la doc “AS‑IS”.

## Annexes

Cette roadmap remplace les anciennes notes “vision” supprimées.
