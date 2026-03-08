# Wallet Xcannes — Cartographie des fichiers frontend

> Chaque fichier du dossier `Xcannes-/src/components/wallet/` et ce qu'il fait réellement.

---

## Racine (`wallet/`)

| Fichier | Ce qu'il fait |
|---------|---------------|
| ~~WalletConnectButton.jsx~~ | ❌ **SUPPRIMÉ** — Code mort, n'était importé nulle part. |
| **WalletConnectScreen.jsx** | Page de connexion : sur desktop → QR code relay à scanner ; sur mobile → iframe vers l'app wallet pour création/import |
| **WalletDashboard.jsx** | Orchestrateur principal du tableau de bord : agrège tous les hooks, rend le header, les actions, les tokens, et délègue les modales selon desktop ou mobile |
| **WalletRelayQRModal.jsx** | Modale globale QR code pour les challenges relay (connexion ou signature transaction). Se masque sur `/wallet` |
| **walletDashboardConfig.js** | Constantes et utilitaires partagés : tokens acceptés, ordre des devises, icônes, drapeaux emoji, formatage des montants, validation de label |

---

## Composants (`wallet/components/`)

| Fichier | Ce qu'il fait |
|---------|---------------|
| **QRScanner.jsx** | Scanner caméra QR (via html5-qrcode) avec zoom auto, mode inline ou modal plein écran, et fallback par upload d'image |
| **WalletDashboardActionRow.jsx** | Rangée de 4 boutons : Send, Receive, Convert, Funds |
| **WalletDashboardFooter.jsx** | Pied de page « XCANNES » (mobile) ou « XCANNES \| Multi-currency wallet » (desktop) |
| **WalletDashboardHeader.jsx** | En-tête : solde total, nom du wallet, adresse tronquée, sélecteur de wallets, boutons copier/rafraîchir, menus setup et settings |
| **WalletDashboardSaveAddressPrompt.jsx** | Modal proposant de sauvegarder une adresse XRPL avec un label après un envoi |
| **WalletDashboardTokenList.jsx** | Conteneur scrollable qui itère sur les tokens et rend chaque ligne |
| **WalletDashboardTokenRow.jsx** | Ligne cliquable pour un token : icône (drapeau/crypto), description, solde formaté |
| **WalletPendingPayreqs.jsx** | Panneau repliable des demandes de paiement en attente, avec boutons Payer/Supprimer |
| **WalletSettingsDropdown.jsx** | Menu engrenage : Info & Fees, créer/importer un compte, lien vers rlusd.com |
| **WalletSetupDropdown.jsx** | Panneau de config initiale en 2 étapes : activer le wallet (1 XRP) puis nommer le wallet + choisir devise |
| **WalletToastOverlay.jsx** | Notifications toast (success/error/warning) et dialogue de confirmation |

---

## Desktop / Mobile

| Fichier | Ce qu'il fait |
|---------|---------------|
| **desktop/WalletDesktopModals.jsx** | Panneau latéral inline (`<aside>`) qui affiche les modales du wallet sur desktop |
| **mobile/WalletMobileModals.jsx** | Rendu des modales via `createPortal` dans `document.body` pour mobile (z-index) |

---

## Hooks (`wallet/hooks/`)

| Fichier | Ce qu'il fait |
|---------|---------------|
| **useAugmentedCurrencyLines.js** | Enrichit les lignes de devises : ajoute les devises par défaut manquantes (USD, EUR, CHF…), trie, calcule le déficit |
| **useCurrencyLinesActions.js** | Callback pour créer/mettre à jour une ligne de devise via l'API backend |
| **useCurrencyLinesForm.js** | État local du formulaire (devise sélectionnée + montant RLUSD) |
| **useDesktopInlineFlags.js** | Calcule les booléens de visibilité pour chaque panneau inline desktop |
| **useIsDesktop.js** | Retourne `true` si écran ≥ 768px (media query) |
| **usePaymentRequestScanner.js** | Interprète les QR scannés : payreq base64, URI XRPL, commandes nav, challenges relay |
| **usePayreqStorage.js** | Sauvegarde les demandes de paiement en attente dans localStorage (max 20, dédoublonnées) |
| **useRlusdPerUnitRates.js** | Récupère les taux de change fiat via l'API Fawaz (USD par unité de devise) |
| **useSavedAddresses.js** | Charge/sauvegarde les adresses XRPL favorites dans localStorage |
| **useSendForm.js** | État du formulaire d'envoi : onglet, devise, destination, montant, payreq |
| **useSendTransaction.js** | Flux complet d'envoi : validation, conversion FX, construction tx XRPL, signature, mémos, nettoyage |
| **useSwapConversion.js** | Logique de conversion entre devises : taux FX, spread, mode démo/réel, signature tx |
| **useTokenDisplayLabels.js** | Calcule les labels d'affichage, montants convertis, icônes pour chaque token |
| **useUsdTotalLabel.js** | Calcule et formate le total USD du portefeuille |
| **useWalletActivation.js** | Logique d'activation : TrustSet, label mémo, achat XRP MoonPay, auto-envoi XRP |
| **useWalletCurrencyLines.js** | Appelle `/wallet/currency-lines` et expose `upsertCurrencyLine` |
| **useWalletIncomingToast.js** | Polling toutes les 12s pour détecter les paiements entrants et notifier |
| **useWalletLabel.js** | Charge le label du wallet depuis `/wallet/label` |
| **useWalletMeta.js** | Rendu JSX du label + adresse avec badge stylisé |
| **useWalletModalProps.js** | Centralise les props de toutes les modales (évite la duplication desktop/mobile) |
| **useWalletNavigation.js** | Tous les handlers de navigation : ouvrir convert, relevés, info, ajustement… |
| **useWalletSendOrchestrator.js** | Orchestre envoi : formulaire + adresses sauvées + payreq + taux FX + scan QR |
| **useWalletSwapOrchestrator.js** | Orchestre conversion + module cash (MoonPay buy/sell) |
| **useWalletToast.js** | Système de toasts et confirmation modale (remplace alert/confirm natifs) |
| **useWalletTokens.js** | Fusionne tokens on-chain (XRP, RLUSD) + lignes de devises, trie, génère les listes swap |
| **useXrplConnectionIndicator.js** | Indicateur visuel de connexion XRPL (point coloré + label) |

---

## Modales (`wallet/modals/`)

| Fichier | Ce qu'il fait |
|---------|---------------|
| **MoonPayBuyModal.jsx** | Achat crypto via MoonPay : choix devise fiat, montant, signature, iframe MoonPay |
| **MoonPaySellModal.jsx** | Vente crypto via MoonPay : choix token, calcul RLUSD, devises fiat, iframe MoonPay |
| **WalletActivationModal.jsx** | 3 options pour obtenir 1 XRP : envoyer, demander à un tiers, acheter MoonPay |
| **WalletActivationRequestModal.jsx** | Affiche l'adresse + lien de paiement partageable pour demander 1 XRP |
| **WalletDashboardAdjustModal.jsx** | Ajustement manuel des allocations RLUSD entre devises (deltas + signature tx) |
| **WalletDashboardCashModal.jsx** | Onglets Buy/Sell qui embarquent les modales MoonPay |
| **WalletDashboardPayreqModal.jsx** | Paiement d'une demande reçue : détails, choix devise, swipe-to-confirm |
| **WalletDashboardReceiveModal.jsx** | Recevoir : saisie montant/devise → génère QR code avec payreq |
| **WalletDashboardSendModal.jsx** | Envoyer : adresse + montant + devise, scan QR, swipe-to-confirm |
| **WalletDashboardStatementModals.jsx** | Orchestrateur chargement paginé des relevés global et par devise |
| **WalletDashboardSwapModal.jsx** | Conversion entre devises avec aperçu taux de change + spread |
| **WalletInfoModal.jsx** | Page explicative « How it works » du wallet |

---

## Relevés (`wallet/statements/`)

| Fichier | Ce qu'il fait |
|---------|---------------|
| **CurrencyStatement.jsx** | Relevé bancaire par devise : transactions filtrées par mois, solde courant, hash SHA-256, export PDF |
| **GlobalStatement.jsx** | Relevé global consolidé : tous les tokens, valeur USD, mouvements récents, export PDF |
| **StatementMonthSelect.jsx** | Dropdown de sélection de mois |
| **statementShared.js** | Constantes, icône SVG, helpers (mois, drapeaux emoji) partagés entre relevés |
| **useCurrencyStatementData.js** | Filtrage, regroupement par mois, calcul solde courant pour le relevé par devise |
| **useCurrencyStatementFormatters.js** | Formatage des descriptions, badges, dates, montants pour le relevé |
| **useStatementDocHash.js** | Calcul du hash SHA-256 du document de relevé |
| **useStatementWalletLabel.js** | Récupère le label du wallet pour l'afficher dans les relevés |
