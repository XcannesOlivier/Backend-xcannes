# AUDIT — Affichage Wallet vs Memos On-Chain XCANNES

**Date** : 9 mars 2026  
**Scope** : Comparaison entre les données encodées dans les memos XRPL on-chain et leur restitution dans l'interface wallet (PWA + mobile).

---

## Résumé

L'architecture est **solide et cohérente** : 6 types de memos on-chain, un pipeline d'encodage/décodage bien validé, un replay déterministe, et un affichage frontend fidèle aux données reconstruites. Toutefois, plusieurs écarts et points d'attention méritent d'être relevés.

### Fichiers principaux audités

| Fichier | Rôle |
|---------|------|
| `utils/xcannesMemoSchemas.js` | Schemas, validation, builders (back-end) |
| `Xcannes-/src/utils/xcannesMemoSchemas.js` | Schemas, validation, builders (front-end) |
| `Xcannes-/src/utils/xrplMemo.js` | Encodage/décodage hex XRPL |
| `services/walletOnchainReplay.js` | Replay : reconstruction complète de l'état |
| `services/walletStatement.js` | Relevés par devise avec soldes courants |
| `Xcannes-/src/components/wallet/WalletDashboard.jsx` | Dashboard principal |
| `Xcannes-/src/components/wallet/components/WalletDashboardTokenRow.jsx` | Ligne de token |
| `Xcannes-/src/components/wallet/statements/CurrencyStatement.jsx` | Relevé par devise |
| `Xcannes-/src/components/wallet/statements/GlobalStatement.jsx` | Relevé global |
| `Xcannes-/src/components/wallet/statements/useCurrencyStatementFormatters.js` | Formatage des descriptions |
| `Xcannes-/src/components/wallet/hooks/useSwapConversion.js` | Construction memo conversion |
| `Xcannes-/src/components/wallet/hooks/useSendTransaction.js` | Construction memo payreq |
| `Xcannes-/src/components/wallet/hooks/useWalletLabel.js` | Récupération du label wallet |
| `Xcannes-/src/components/wallet/hooks/useTokenDisplayLabels.js` | Labels d'affichage tokens |
| `Xcannes-/src/components/wallet/walletDashboardConfig.js` | Config affichage, mappage RLUSD→USD |

---

## 1. `wallet_label` — Nommage du wallet

| Champ memo | Reconstruit (replay) | Affiché (UI) | Statut |
|---|---|---|---|
| `label` | `state.walletLabel` | Header via `useWalletLabel` → `WalletDashboardHeader` | ✅ OK |
| `defaultCurrency` | `state.defaultCurrency` | Récupéré par le hook mais **non exploité visuellement** | ⚠️ Non affiché |

### Constat

Le champ `defaultCurrency` est parsé on-chain, stocké dans le state replay, renvoyé par l'API `/wallet/label`, mais **n'est exploité nulle part dans l'UI**. L'utilisateur choisit une devise par défaut à l'activation (via `WalletSetupDropdown`) mais cette info n'affecte aucun pré-remplissage ni aucun affichage.

### Relevé

Correctement masqué — c'est une opération système sans impact financier (`WALLET_LABEL` → `return null` dans `walletStatement.js`).

---

## 2. `currency_line` — Activation de devise (legacy)

| Champ memo | Reconstruit | Affiché | Statut |
|---|---|---|---|
| `action: "activate"` | `state.lines[code].active = true` | Implicite (la ligne apparaît dans la token list) | ✅ OK |
| `currencyCode` | Normalisé, ligne créée | Token row avec drapeau/icône | ✅ OK |

### Relevé

Correctement masqué dans les relevés (`CURRENCY_LINE_ACTIVATE` → `return null`).

### Constat

Legacy, fonctionnel, pas de régression.

---

## 3. `conversion` — Swap entre devises

| Champ memo | Reconstruit | Affiché dans le relevé | Statut |
|---|---|---|---|
| `base` / `quote` | ±allocation RLUSD | `"Conversion EUR → GBP"` | ✅ OK |
| `amountRlusd` (net) | Crédité sur quote | Montant affiché en devise locale via `rlusdToLocal()` | ✅ OK |
| `amountRlusdGross` | Débité sur base | Propagé dans le movement et la transaction | ✅ OK |
| `spreadRlusd` | Cumulé + propagé dans le movement | **Affiché en petit sur la ligne conversion, en devise quote** | ✅ OK |
| `fxRate` | Stocké dans movement, propagé dans la transaction | Disponible côté frontend (non encore affiché visuellement) | ⚠️ Propagated |
| `fxSource` | Idem | **Non affiché** | ⚠️ Non exploité |
| `lineStates[]` (anchors) | Utilisé pour la réconciliation en `anchorMode` | **Non visible** (normal, c'est interne) | ✅ OK |

### Constats

- Le **taux FX** (`fxRate`) et la **source** (`fxSource`) envoyés on-chain sont désormais propagés dans la transaction (disponibles pour affichage futur), mais ne sont pas encore restitués visuellement dans le relevé.
- Le **spread** (`spreadRlusd`) est désormais affiché **en devise quote** sur la même ligne que la conversion (ex: *"Frais : 1.50 GBP"*). Le crédit affiché est le montant net (après déduction des frais).
- Le montant brut (`amountRlusdGross`) est propagé dans la transaction pour usage futur.

---

## 4. `payreq` — Paiements envoyés/reçus

| Champ memo | Reconstruit | Affiché | Statut |
|---|---|---|---|
| `targetCurrencyCode` | Ligne cible pour ±allocation | Description : *"Envoyé à / Reçu de"* | ✅ OK |
| `amountRlusd` | Delta d'allocation | Montant en devise locale via FX rate | ✅ OK |
| `displayAmount` | Transmis dans le movement | Utilisé quand moonpay détecté dans `useCurrencyStatementData` | ⚠️ Partiel |
| `displayCurrencyCode` | Normalisé | Disponible mais pas toujours exploité dans le relevé | ⚠️ Partiel |
| `fxRate` | Stocké dans movement | **Non affiché dans le relevé** | ⚠️ Non exploité |
| `fxSource` | Idem | **Non affiché** | ⚠️ Non exploité |
| `note` | Stocké dans movement | **Non affiché dans le relevé** | ⚠️ Non affiché |
| `origin` (payreq/manual/spread) | Validé dans le schema | **Non affiché** | ✅ OK (interne) |
| `direction` | Détermine `PAYMENT_IN` / `PAYMENT_OUT` | Catégorie credit/debit correcte | ✅ OK |
| `allocatedRlusdAfter` (anchor) | Réconciliation | Non visible | ✅ OK (interne) |

### Constats

- Le **champ `note`** (ex: "Loyer février") est stocké on-chain et parsé, mais **n'est jamais affiché** dans les descriptions du relevé. C'est un manque important : l'utilisateur a écrit une note de paiement qui disparaît à l'affichage.
- Le `displayAmount` / `displayCurrencyCode` ne sont exploités que partiellement (MoonPay seulement dans `useCurrencyStatementData`). Pour les payreqs standard, l'affichage convertit toujours `amountRlusd` via le taux courant au lieu d'utiliser le montant originel.
- Le **counterparty** (adresse XRPL) est bien affiché dans les descriptions localisées (*"Envoyé à rXXX..."*, *"Reçu de rXXX..."*).

---

## 5. `allocation_adjust` — Ajustement d'allocation

| Champ memo | Reconstruit | Affiché | Statut |
|---|---|---|---|
| `action` (allocate/deallocate) | ±allocation RLUSD | Marqué `adjustment: true` → description *"RLUSD adjustment"* | ✅ OK |
| `currencyCode` | Ligne cible | Visible implicitement (sur quel relevé ça atterrit) | ✅ OK |
| `amountRlusd` | Delta | Montant affiché | ✅ OK |
| `reason` | Stocké dans `note` du movement | Affiché comme description si présent | ✅ OK |
| `method` | Normalisé | **Non affiché** | ⚠️ Non exploité |
| `adjustments[]` (batch) | Appliqué séquentiellement | Chaque entrée = 1 mouvement | ✅ OK |

### Constat

`reason` est correctement affiché dans le relevé (fallback : *"RLUSD adjustment (external to XCANNES)"*). Le champ `method` n'est jamais exploité dans l'affichage.

---

## 6. `moonpay` — MoonPay buy/sell

| Champ memo | Reconstruit | Affiché | Statut |
|---|---|---|---|
| `side` (buy/sell) | `MOONPAY_BUY` / `MOONPAY_SELL` | *"Purchase by bank payment"* / *"Sale to bank account"* | ✅ OK |
| `currencyCode` | `movement.displayCurrencyCode` | Utilisé dans `useCurrencyStatementData` pour `displayRunningBalance` | ✅ OK |
| `amount` (fiat display) | `movement.displayAmount` | Affiché quand disponible | ✅ OK |
| `amountRlusd` | Montant mouvement | Montant affiché | ✅ OK |
| `provider` | Stocké dans `note` | **Non affiché** | ⚠️ Non exploité |

### Constat

Le `provider` (toujours "moonpay" actuellement) n'est pas affiché mais c'est mineur tant qu'il n'y a qu'un seul provider.

---

## 7. Statut de XRP — Actif système (non coté)

XRP n'est **pas un actif coté** dans le wallet Xcannes. C'est un **actif système** utilisé uniquement pour :

| Fonction | Détail |
|---|---|
| Fees XRPL | Frais de transaction réseau (~12 drops par tx) |
| Activation wallet | Réserve de 1 XRP obligatoire pour le compte XRPL |
| Trustline RLUSD | Réserve de 0.2 XRP par trustline active |

**Conséquences sur l'affichage :**
- XRP n'a **aucun taux USD affiché** dans les relevés (pas de ligne "≈ USD")
- XRP est **exclu** du total USD consolidé (`useUsdTotalLabel` filtre `code === "XRP"`)
- XRP est **exclu** des taux Fawaz (`CRYPTO_CODES` dans `useRlusdPerUnitRates.js`)
- Le relevé XRP affiche uniquement le solde, les réserves et l'historique des mouvements système

Ce choix est **volontaire** : XRP ne représente pas une valeur marchande dans le contexte Xcannes.

---

## 8. Disponibilité des taux Fawaz dans les relevés

Les taux Fawaz sont **toujours disponibles** pour les devises fiat grâce à une chaîne de caches robuste :

```
fawazForexFeed.js (poll 12h) → MongoDB (TTL 7j)
  → marketDataAPI.js (port 3003)
    → apiServer.js (proxy, port 3001)
      → xcannesApi.getFxRate() (cache navigateur 12h)
        → useRlusdPerUnitRates() → useUsdTotalLabel() → usdRates
          → passé en prop à CurrencyStatement
```

| Couche | Cache | Durée |
|---|---|---|
| Navigateur (LRU) | Taux par paire | 12h |
| Navigateur (LRU) | Liste des devises | 1h |
| Backend (mémoire) | Liste des devises | 1h |
| MongoDB (TTL) | Documents complets | 7 jours |

Conséquence : pour EUR, GBP, JPY, etc. → `usdRates[code]` contient toujours un taux valide,
et le calcul `balance × rate = montant USD` fonctionne systématiquement.

Le seul scénario de taux absent pour une devise fiat serait une panne simultanée du cache navigateur + backend + MongoDB, ce qui est considéré comme négligeable.

---

## 9. Relevé Global (`GlobalStatement`)

| Donnée | Source | Affiché | Statut |
|---|---|---|---|
| Total USD consolidé | `useUsdTotalLabel` + `usdRates` | Solde total en header | ✅ OK |
| Lignes par devise | `augmentedTokens` avec valeurs FX | Liste triée par solde | ✅ OK |
| XRP | Solde on-chain natif | Toujours affiché en dernière position, **sans équivalent USD** | ✅ OK |
| RLUSD brut | Filtré (`!== "RLUSD"`) | Masqué dans la vue globale | ✅ OK |

---

## 10. Mappage RLUSD → USD

Le code `getDisplayCurrencyCode()` dans `walletDashboardConfig.js` fait `RLUSD → USD` partout dans l'affichage. Ceci est cohérent avec la doc : les transactions RLUSD natives sont remappées en USD.

---

## 11. Transactions masquées dans les relevés

Le backend (`walletStatement.js` → `movementToTransaction()`) filtre correctement :

| Type masqué | Raison | Statut |
|---|---|---|
| `WALLET_LABEL` | Opération système, aucun impact financier | ✅ OK |
| `CURRENCY_LINE_ACTIVATE` | Legacy, aucun impact financier | ✅ OK |
| `XRPL_TRUSTLINE_ADD` / `XRPL_TRUSTLINE_REMOVE` | Opération système | ✅ OK |
| `ALLOCATE_SET` / `DEALLOCATE_SET` (sans `adjustment: true`) | Mouvements internes non pertinents | ✅ OK |

---

## 12. Application Mobile (React Native)

L'app mobile (`xcannes-wallet-native/`) n'a **aucun écran de dashboard ou de transaction**. Elle ne contient que : Welcome, CreateWallet, Backup, Import, Unlock, Scanner, Settings. C'est uniquement un **signer** (signature de transactions via QR code relay). **Aucun affichage de memos/relevés n'est implémenté côté mobile natif.** L'intégralité de l'affichage passe par la PWA (`Xcannes-/`).

---

## Synthèse des écarts

| Priorité | Problème | Impact |
|---|---|---|
| **🔴 HAUTE** | `payreq.note` (note de paiement) stockée on-chain mais **jamais affichée** dans les relevés | L'utilisateur perd la visibilité sur les notes de paiement qu'il a écrites |
| **🟠 MOYENNE** | `conversion.fxRate` et `conversion.fxSource` non affichés visuellement | Pas de transparence sur le taux de conversion appliqué (propagés dans la transaction, affichage futur) |
| **✅ RÉSOLU** | `conversion.spreadRlusd` affiché par opération | Frais affichés en devise quote sur la même ligne, dans le relevé et l'export PDF |
| **🟡 BASSE** | `wallet_label.defaultCurrency` non exploité | Pas de pré-remplissage devise dans les formulaires |
| **🟡 BASSE** | `payreq.fxRate` / `fxSource` non affichés | Idem conversion |
| **🟡 BASSE** | `moonpay.provider` non affiché | Mineur tant qu'un seul provider existe |
| **🟡 BASSE** | `allocation_adjust.method` non affiché | Info de debug uniquement |
| **ℹ️ INFO** | App mobile native = signer uniquement, pas d'affichage | Design voulu |

---

## Recommandations

### R1 — Afficher `note` dans les paiements (priorité haute)

Le champ `note` est déjà dans le movement (`movement.note`). Actions :

1. Dans `walletStatement.js` → `movementToTransaction()` : propager `note` dans l'objet transaction retourné.
2. Dans `useCurrencyStatementFormatters.js` → `getLocalizedDescription()` : pour `PAYMENT_IN` et `PAYMENT_OUT`, afficher la note si présente (ex: *"Reçu de rXXX — Loyer février"*).

### R2 — Afficher le taux FX par opération (priorité moyenne)

Le `fxRate` est déjà dans le movement. Ajouter une colonne ou un tooltip dans `CurrencyStatement.jsx` montrant le taux appliqué (ex: *"1 EUR = 1.08 RLUSD"*).

### R3 — ~~Afficher le spread par conversion~~ ✅ IMPLÉMENTÉ

Le `spreadRlusd` est désormais :
1. Propagé dans `buildMovement()` (`walletOnchainReplay.js`) avec `amountRlusdGross`
2. Transmis dans la transaction (`walletStatement.js` → `movementToTransaction()`)
3. Affiché en petit texte en devise quote sur la même ligne que la conversion (`CurrencyStatement.jsx`)
4. Inclus dans l'export PDF/print

### R4 — Exploiter `defaultCurrency` (priorité basse)

Utiliser cette info pour pré-sélectionner la devise dans les modales Send, Swap, etc. Le hook `useWalletLabel` retourne déjà `defaultCurrency`.

---

## Bugs corrigés — Affichage du solde dans les relevés par devise

> **Fichier** : `Xcannes-/src/components/wallet/statements/CurrencyStatement.jsx`
> **Date** : 9 mars 2026

### B1 — `estimatedUsd` fallback retournait la valeur locale comme USD (CORRIGÉ)

**Avant** : Quand aucun taux FX n'est disponible pour une devise (Fawaz down, devise non supportée), le code faisait `return value` — retournant la valeur en devise locale (ex: 298 507 ¥ pour JPY) formatée comme des USD. Affichait "≈ $298,507.00" au lieu de ~$2,000.

**Après** : Retourne `null` quand aucun taux n'est disponible. La ligne "≈ USD" est masquée plutôt que d'afficher un montant trompeur.

### B2 — XRP : taux hardcodé à $0.50 (CORRIGÉ)

**Avant** : `return value * 0.5` — taux statique complètement faux.

**Après** : Retourne `null` pour XRP. La ligne "≈ USD" est masquée pour XRP.

**Justification** : XRP est un **actif système** (fees, activation, trustline RLUSD) et non un actif coté dans le wallet Xcannes. Il n'a donc volontairement aucun équivalent USD affiché.

### B3 — Doublon "Trustline RLUSD" dans le breakdown XRP reserve (CORRIGÉ)

**Avant** : La ligne "Trustline RLUSD (active)" apparaissait **deux fois** identiquement (deux clés i18n différentes `ui_trustline_rlusd_9c077313dc` et `ui_trustline_rlusd_91682deeea`, même contenu).

**Après** : Suppression du doublon, une seule ligne "Trustline RLUSD".

### B4 — Espace manquant entre montant et "XRP" dans la reserve (CORRIGÉ)

**Avant** : `{value.toFixed(2)}{t("XRP")}` → rendait "1.20XRP" sans espace.

**Après** : `{value.toFixed(2)}{" "}{t("XRP")}` → rend "1.20 XRP".

### B5 — Commentaire trompeur sur la nature de `balance` (CORRIGÉ)

**Avant** : Le commentaire disait "All internal amounts (balance, tx.amount, tx.runningBalance) are stored in RLUSD".

**Après** : Clarifié que `balance` (prop du header) est déjà en unités locales (converti dans `useTokenDisplayLabels`), seuls les montants de transactions (`tx.amount`, `tx.runningBalance`) nécessitent la conversion `rlusdToLocal`.

### B6 — Frais de conversion (`spreadRlusd`) non affichés dans le relevé (IMPLÉMENTÉ)

**Avant** : Le `spreadRlusd` de chaque conversion n'était pas propagé dans le movement ni dans la transaction. L'utilisateur ne voyait pas les frais déduits par opération.

**Après** : Chaîne complète implémentée :
1. `walletOnchainReplay.js` → `applyConversionMemo()` : `spreadRlusd` et `amountRlusdGross` attachés au movement émis
2. `walletStatement.js` → `movementToTransaction()` : `spreadRlusd` et `fxRate` propagés dans la transaction
3. `CurrencyStatement.jsx` → UI : les frais apparaissent en petit sous la description de la conversion, **en devise quote** (ex: *"Frais : 1.50 GBP"*), pas en RLUSD
4. Export PDF/print : les frais sont inclus dans la colonne description

Le montant crédité (colonne montant) reste le **net** (somme - frais). Les frais sont affichés à titre informatif sur la même ligne.

---

## §13 — Suppression du système d'invariant / ajustement

### Contexte

Le wallet Xcannes disposait d'un système de vérification d'invariant : `computeReplayInvariants()` calculait si la somme de toutes les allocations RLUSD dépassait le solde RLUSD on-chain (`totalAllocatedRlusd > rlusdOnChain`). En cas de dépassement, un "déficit" était signalé et une modale d'ajustement (`WalletDashboardAdjustModal`) s'ouvrait automatiquement pour proposer une correction.

### Décision

Ce système a été **entièrement supprimé** car :
1. Le wallet Xcannes aura son propre système interne
2. Le wallet ne sera pas importable sur d'autres wallets (Xumm, Sologenic, etc.)
3. Un système de récupération sera proposé plus tard pour les utilisations externes
4. Xcannes ne gèrera pas les wallets exportés

### Fichiers modifiés (20 fichiers, ~18 composants)

**Backend (7 fichiers) :**
- `services/walletOnchainReplay.js` — Suppression de `computeReplayInvariants()` et de ses 2 sites d'appel
- `services/walletCurrencyLines.js` — Suppression de `invariantOk` / `excessAllocatedRlusd` dans `computeCurrencyLineSummary()`
- `services/walletStatement.js` — Suppression de `adjustmentRequired` / `adjustmentDeficitRlusd` dans `movementToTransaction()`
- `services/routes/walletReplayHelpers.js` — Suppression de `enforceOnchainInvariant()`, du flagging de déficit sur les movements RLUSD, remplacement de `poolRlusd` par calcul inline `unallocatedRlusd`, suppression de `invariants` du payload de retour
- `services/routes/convertRoutes.js` — Suppression de l'appel `enforceOnchainInvariant()`
- `services/routes/currencyLinesRoutes.js` — Suppression de l'appel `enforceOnchainInvariant()`
- `services/routes/walletHelpers.js` — Suppression du re-export `enforceOnchainInvariant`

**Frontend (11 fichiers) :**
- `hooks/useWalletCurrencyLines.js` — Suppression de `invariantOk` / `excessAllocatedRlusd` du state
- `hooks/useAugmentedCurrencyLines.js` — Suppression de `adjustmentDeficitRlusd` / `hasAdjustmentDeficit`
- `hooks/useWalletNavigation.js` — Suppression des refs/useEffects d'auto-open du modal d'ajustement
- `hooks/useWalletModalProps.js` — Suppression de `adjustModalProps` useMemo et props associées
- `hooks/useDesktopInlineFlags.js` — Suppression de `showInlineAdjust` / `showAdjustmentModal`
- `WalletDashboard.jsx` — Suppression de `ADJUSTMENT_FEE_RLUSD`, `showAdjustmentModal` state, `adjustmentDeficitRlusd` destructuring
- `desktop/WalletDesktopModals.jsx` — Suppression de l'import/rendu de `WalletDashboardAdjustModal`
- `mobile/WalletMobileModals.jsx` — Suppression de l'import/rendu de `WalletDashboardAdjustModal`
- `statements/useCurrencyStatementData.js` — Suppression du useMemo `adjustmentInfo`
- `statements/CurrencyStatement.jsx` — Suppression du banner d'ajustement et de la destructuration `adjustmentInfo`
- `demo-wallet/statements/DemoCurrencyStatement.jsx` — Suppression du useMemo `adjustmentInfo` et du banner

**Tests (1 fichier) :**
- `tests/walletOnchainReplay.test.js` — Suppression du test `replayWalletTransactions computes invariants with rlusdOnChain`

### Ce qui est conservé

- Le type de memo `allocation_adjust` dans les schemas (les memos on-chain existants doivent toujours être parsés)
- La fonction `applyAllocationAdjustMemo()` dans le replay (traitement des transactions historiques)
- Le fichier `WalletDashboardAdjustModal.jsx` (code mort, non importé — peut être supprimé manuellement)

### Tests

62/62 tests passent après suppression.
