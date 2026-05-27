# Liste des fichiers — Wallet réel (Xcannes)

> **But** : avoir une liste *exhaustive* des fichiers qui composent le wallet “réel”, plus une annexe “demo wallet”.  
> **Statut** : note (liste brute).  
> **Dernière génération** : **27 mai 2026**.
>
> **Inclus** (dossiers) :
>
> - Site web (UI wallet) : `Xcannes-/src/components/wallet/`
> - Site web (demo wallet) : `Xcannes-/src/components/demo-wallet/`
> - PWA statique : `Xcannes-/public/wallet-app/`
> - Backend : `services/`, `utils/`, `moonpay-service/`, `topper-service/`
> - Mobile : `xcannes-wallet-native/`
>
> **Exclus** (partout) : `node_modules/`, `dist/`, `build/`, `coverage/`, `.next/`, `.git/`

---

## 🖥️ Site web — UI wallet (Next.js)

```text
Xcannes-/src/components/wallet/WalletConnectButton.jsx
Xcannes-/src/components/wallet/WalletConnectScreen.jsx
Xcannes-/src/components/wallet/WalletDashboard.jsx
Xcannes-/src/components/wallet/WalletRelayQRModal.jsx
Xcannes-/src/components/wallet/components/ActivityIconSvg.jsx
Xcannes-/src/components/wallet/components/PreferredCurrencySelector.jsx
Xcannes-/src/components/wallet/components/QRScanner.jsx
Xcannes-/src/components/wallet/components/ReconciliationBanner.jsx
Xcannes-/src/components/wallet/components/WalletActiveLabel.jsx
Xcannes-/src/components/wallet/components/WalletDashboardActionRow.jsx
Xcannes-/src/components/wallet/components/WalletDashboardFooter.jsx
Xcannes-/src/components/wallet/components/WalletDashboardHeader.jsx
Xcannes-/src/components/wallet/components/WalletDashboardSaveAddressPrompt.jsx
Xcannes-/src/components/wallet/components/WalletDashboardTokenList.jsx
Xcannes-/src/components/wallet/components/WalletDashboardTokenRow.jsx
Xcannes-/src/components/wallet/components/WalletPendingPayreqs.jsx
Xcannes-/src/components/wallet/components/WalletSettingsDropdown.jsx
Xcannes-/src/components/wallet/components/WalletSetupDropdown.jsx
Xcannes-/src/components/wallet/components/WalletToastOverlay.jsx
Xcannes-/src/components/wallet/desktop/WalletDesktopModals.jsx
Xcannes-/src/components/wallet/desktop/WalletDesktopSupportPages.jsx
Xcannes-/src/components/wallet/hooks/useActivityBanner.js
Xcannes-/src/components/wallet/hooks/useAugmentedCurrencyLines.js
Xcannes-/src/components/wallet/hooks/useCurrencyLinesActions.js
Xcannes-/src/components/wallet/hooks/useCurrencyLinesForm.js
Xcannes-/src/components/wallet/hooks/useDesktopInlineFlags.js
Xcannes-/src/components/wallet/hooks/useFlashNotice.js
Xcannes-/src/components/wallet/hooks/useIsDesktop.js
Xcannes-/src/components/wallet/hooks/useModalDragToClose.js
Xcannes-/src/components/wallet/hooks/useMoonpayBase.js
Xcannes-/src/components/wallet/hooks/useMoonpayBuySettlement.js
Xcannes-/src/components/wallet/hooks/usePaymentRequestScanner.js
Xcannes-/src/components/wallet/hooks/usePayreqStorage.js
Xcannes-/src/components/wallet/hooks/usePreferredCurrency.js
Xcannes-/src/components/wallet/hooks/useReconciliation.js
Xcannes-/src/components/wallet/hooks/useRlusdPerUnitRates.js
Xcannes-/src/components/wallet/hooks/useSavedAddresses.js
Xcannes-/src/components/wallet/hooks/useSendForm.js
Xcannes-/src/components/wallet/hooks/useSendTransaction.js
Xcannes-/src/components/wallet/hooks/useSwapConversion.js
Xcannes-/src/components/wallet/hooks/useTokenDisplayLabels.js
Xcannes-/src/components/wallet/hooks/useTransactionProgress.js
Xcannes-/src/components/wallet/hooks/useUsdTotalLabel.js
Xcannes-/src/components/wallet/hooks/useWalletActivation.js
Xcannes-/src/components/wallet/hooks/useWalletCurrencyLines.js
Xcannes-/src/components/wallet/hooks/useWalletIncomingToast.js
Xcannes-/src/components/wallet/hooks/useWalletLabel.js
Xcannes-/src/components/wallet/hooks/useWalletMeta.js
Xcannes-/src/components/wallet/hooks/useWalletModalProps.js
Xcannes-/src/components/wallet/hooks/useWalletNavigation.js
Xcannes-/src/components/wallet/hooks/useWalletRecentActivityBanner.js
Xcannes-/src/components/wallet/hooks/useWalletSendOrchestrator.js
Xcannes-/src/components/wallet/hooks/useWalletSwapOrchestrator.js
Xcannes-/src/components/wallet/hooks/useWalletToast.js
Xcannes-/src/components/wallet/hooks/useWalletTokens.js
Xcannes-/src/components/wallet/hooks/useXrplConnectionIndicator.js
Xcannes-/src/components/wallet/hooks/walletLabelCache.js
Xcannes-/src/components/wallet/mobile/WalletMobileModals.jsx
Xcannes-/src/components/wallet/modals/MoonPayBuyModal.jsx
Xcannes-/src/components/wallet/modals/MoonPaySellModal.jsx
Xcannes-/src/components/wallet/modals/TopperBuyModal.jsx
Xcannes-/src/components/wallet/modals/TopperSellModal.jsx
Xcannes-/src/components/wallet/modals/TransactionProgressModal.jsx
Xcannes-/src/components/wallet/modals/WalletActivationModal.jsx
Xcannes-/src/components/wallet/modals/WalletActivationRequestModal.jsx
Xcannes-/src/components/wallet/modals/WalletDashboardCashChoiceModal.jsx
Xcannes-/src/components/wallet/modals/WalletDashboardCashModal.jsx
Xcannes-/src/components/wallet/modals/WalletDashboardReceiveModal.jsx
Xcannes-/src/components/wallet/modals/WalletDashboardSendChoiceModal.jsx
Xcannes-/src/components/wallet/modals/WalletDashboardSendModal.jsx
Xcannes-/src/components/wallet/modals/WalletDashboardStatementModals.jsx
Xcannes-/src/components/wallet/modals/WalletDashboardSwapModal.jsx
Xcannes-/src/components/wallet/modals/WalletDashboardUsdSwapModal.jsx
Xcannes-/src/components/wallet/modals/WalletInfoModal.jsx
Xcannes-/src/components/wallet/modals/simpleSwapBanners.jsx
Xcannes-/src/components/wallet/modals/simpleSwapUtils.js
Xcannes-/src/components/wallet/modals/topperShared.js
Xcannes-/src/components/wallet/modals/walletModalShared.js
Xcannes-/src/components/wallet/modals/walletModalTokens.js
Xcannes-/src/components/wallet/moonpayClientUtils.js
Xcannes-/src/components/wallet/statements/CurrencyStatement.jsx
Xcannes-/src/components/wallet/statements/CurrencyTransactionDetailModal.jsx
Xcannes-/src/components/wallet/statements/GlobalMovementDetailModal.jsx
Xcannes-/src/components/wallet/statements/GlobalStatement.jsx
Xcannes-/src/components/wallet/statements/StatementMonthSelect.jsx
Xcannes-/src/components/wallet/statements/XrpNetworkStatement.jsx
Xcannes-/src/components/wallet/statements/statementShared.js
Xcannes-/src/components/wallet/statements/useCurrencyStatementData.js
Xcannes-/src/components/wallet/statements/useCurrencyStatementFormatters.js
Xcannes-/src/components/wallet/statements/useStatementDocHash.js
Xcannes-/src/components/wallet/statements/useStatementWalletLabel.js
Xcannes-/src/components/wallet/utils/movementUtils.js
Xcannes-/src/components/wallet/utils/movementUtils.test.js
Xcannes-/src/components/wallet/utils/normalizeCurrencyCode.js
Xcannes-/src/components/wallet/utils/xrplAddress.js
Xcannes-/src/components/wallet/walletDashboardConfig.js
Xcannes-/src/components/wallet/walletDashboardConfig.test.js
```

---

## 🧪 Site web — Demo wallet

### Correspondances avec le wallet réel

Règle utilisée : suppression de `Demo`/`demo` dans le nom de fichier (comparaison insensible à la casse).

| Wallet réel | Wallet demo |
|---|---|
| `Xcannes-/src/components/wallet/components/QRScanner.jsx` | `Xcannes-/src/components/demo-wallet/components/DemoQRScanner.jsx` |
| `Xcannes-/src/components/wallet/components/WalletSettingsDropdown.jsx` | `Xcannes-/src/components/demo-wallet/components/demoWalletsettingsDropdown.jsx` |
| `Xcannes-/src/components/wallet/hooks/useIsDesktop.js` | `Xcannes-/src/components/demo-wallet/hooks/useIsDesktop.js` |
| `Xcannes-/src/components/wallet/hooks/usePaymentRequestScanner.js` | `Xcannes-/src/components/demo-wallet/hooks/useDemoPaymentRequestScanner.js` |
| `Xcannes-/src/components/wallet/hooks/useSavedAddresses.js` | `Xcannes-/src/components/demo-wallet/hooks/useDemoSavedAddresses.js` |
| `Xcannes-/src/components/wallet/hooks/useSendForm.js` | `Xcannes-/src/components/demo-wallet/hooks/useDemoSendForm.js` |
| `Xcannes-/src/components/wallet/hooks/useWalletLabel.js` | `Xcannes-/src/components/demo-wallet/hooks/useDemoWalletLabel.js` |
| `Xcannes-/src/components/wallet/hooks/useWalletMeta.js` | `Xcannes-/src/components/demo-wallet/hooks/useDemoWalletMeta.js` |
| `Xcannes-/src/components/wallet/modals/MoonPayBuyModal.jsx` | `Xcannes-/src/components/demo-wallet/modals/DemoMoonPayBuyModal.jsx` |
| `Xcannes-/src/components/wallet/modals/MoonPaySellModal.jsx` | `Xcannes-/src/components/demo-wallet/modals/DemoMoonPaySellModal.jsx` |
| `Xcannes-/src/components/wallet/modals/WalletDashboardCashModal.jsx` | `Xcannes-/src/components/demo-wallet/modals/DemoWalletDashboardCashModal.jsx` |
| `Xcannes-/src/components/wallet/modals/WalletDashboardReceiveModal.jsx` | `Xcannes-/src/components/demo-wallet/modals/DemoWalletDashboardReceiveModal.jsx` |
| `Xcannes-/src/components/wallet/modals/WalletDashboardSendChoiceModal.jsx` | `Xcannes-/src/components/demo-wallet/modals/DemoWalletDashboardSendChoiceModal.jsx` |
| `Xcannes-/src/components/wallet/modals/WalletDashboardSendModal.jsx` | `Xcannes-/src/components/demo-wallet/modals/DemoWalletDashboardSendModal.jsx` |
| `Xcannes-/src/components/wallet/modals/WalletDashboardStatementModals.jsx` | `Xcannes-/src/components/demo-wallet/modals/DemoWalletDashboardStatementModals.jsx` |
| `Xcannes-/src/components/wallet/modals/WalletDashboardSwapModal.jsx` | `Xcannes-/src/components/demo-wallet/modals/DemoWalletDashboardSwapModal.jsx` |
| `Xcannes-/src/components/wallet/modals/WalletInfoModal.jsx` | `Xcannes-/src/components/demo-wallet/modals/DemoWalletInfoModal.jsx` |
| `Xcannes-/src/components/wallet/modals/walletModalTokens.js` | `Xcannes-/src/components/demo-wallet/modals/demoWalletModalTokens.js` |
| `Xcannes-/src/components/wallet/statements/CurrencyStatement.jsx` | `Xcannes-/src/components/demo-wallet/statements/DemoCurrencyStatement.jsx` |
| `Xcannes-/src/components/wallet/statements/GlobalStatement.jsx` | `Xcannes-/src/components/demo-wallet/statements/DemoGlobalStatement.jsx` |
| `Xcannes-/src/components/wallet/statements/StatementMonthSelect.jsx` | `Xcannes-/src/components/demo-wallet/statements/DemoStatementMonthSelect.jsx` |
| `Xcannes-/src/components/wallet/WalletDashboard.jsx` | `Xcannes-/src/components/demo-wallet/DemoWalletDashboard.jsx` |
| `Xcannes-/src/components/wallet/walletDashboardConfig.js` | `Xcannes-/src/components/demo-wallet/demoWalletDashboardConfig.js` |

### Spécifiques au demo (pas d’équivalent direct dans la même convention de nommage)

- `Xcannes-/src/components/demo-wallet/DemoWalletModel.js`
- `Xcannes-/src/components/demo-wallet/components/DemoWalletActionBar.jsx`
- `Xcannes-/src/components/demo-wallet/components/DemoWalletFooter.jsx`
- `Xcannes-/src/components/demo-wallet/components/DemoWalletHeader.jsx`
- `Xcannes-/src/components/demo-wallet/components/DemoWalletModals.jsx`
- `Xcannes-/src/components/demo-wallet/components/DemoWalletTokenList.jsx`
- `Xcannes-/src/components/demo-wallet/hooks/useDemoActions.js`
- `Xcannes-/src/components/demo-wallet/hooks/useDemoConvertForm.js`
- `Xcannes-/src/components/demo-wallet/hooks/useDemoPaymentRequestForm.js`
- `Xcannes-/src/components/demo-wallet/hooks/useDemoRates.js`
- `Xcannes-/src/components/demo-wallet/hooks/useDemoStatementData.js`
- `Xcannes-/src/components/demo-wallet/hooks/useDemoTokens.js`
- `Xcannes-/src/components/demo-wallet/modals/DemoWalletDashboardPayreqModal.jsx`
- `Xcannes-/src/components/demo-wallet/utils/demoCurrencyDescriptions.js`
- `Xcannes-/src/components/demo-wallet/utils/demoMarketConstants.js`
- `Xcannes-/src/components/demo-wallet/utils/demoQrImage.js`
- `Xcannes-/src/components/demo-wallet/utils/demoStatementExport.js`
- `Xcannes-/src/components/demo-wallet/utils/demoWalletHelpers.js`
- `Xcannes-/src/components/demo-wallet/utils/demoWalletSpread.js`
- `Xcannes-/src/components/demo-wallet/utils/demoXrplMemo.js`

---

## 🌐 PWA statique — `wallet-app`

```text
Xcannes-/public/wallet-app/icons/icon-192.svg
Xcannes-/public/wallet-app/icons/icon-512.svg
Xcannes-/public/wallet-app/index.html
Xcannes-/public/wallet-app/lib/jsQR-1.4.0.js
Xcannes-/public/wallet-app/lib/xrpl-4.4.3.min.js
Xcannes-/public/wallet-app/manifest.json
Xcannes-/public/wallet-app/src/components/App.js
Xcannes-/public/wallet-app/src/registerSW.js
Xcannes-/public/wallet-app/src/services/bip39.js
Xcannes-/public/wallet-app/src/services/pinService.js
Xcannes-/public/wallet-app/src/services/qrService.js
Xcannes-/public/wallet-app/src/services/relayService.js
Xcannes-/public/wallet-app/src/services/storageService.js
Xcannes-/public/wallet-app/src/services/walletService.js
Xcannes-/public/wallet-app/src/services/webauthnService.js
Xcannes-/public/wallet-app/src/styles/main.css
Xcannes-/public/wallet-app/sw.js
```

---

## ⚙️ Backend — Node (API / WS / FX / on-off ramp)

```text
moonpay-service/.eslintrc.json
moonpay-service/.prettierrc
moonpay-service/config/moonpay.config.js
moonpay-service/controllers/buyController.js
moonpay-service/controllers/webhookController.js
moonpay-service/models/moonpayTransaction.js
moonpay-service/models/webhookLog.js
moonpay-service/package-lock.json
moonpay-service/package.json
moonpay-service/routes/buy.routes.js
moonpay-service/routes/webhook.routes.js
moonpay-service/server.js
moonpay-service/services/moonpayClient.js
moonpay-service/utils/errorHandler.js
moonpay-service/utils/logger.js
moonpay-service/utils/moonpayTransactionNormalization.js
services/apiServer.js
services/fawazForexFeed.js
services/marketDataAPI.js
services/routes/activationRoutes.js
services/routes/convertRoutes.js
services/routes/currencyLinesRoutes.js
services/routes/walletConstants.js
services/routes/walletDbHelpers.js
services/routes/walletHelpers.js
services/routes/walletRateLimiters.js
services/routes/walletReplayHelpers.js
services/routes/walletRoutes.js
services/routes/walletTrustlines.js
services/routes/xrplQuoteRoutes.js
services/routes/xrplSwapRoutes.js
services/walletCurrencyLines.js
services/walletOnchainReplay.js
services/walletRelay/walletRelayRouter.js
services/walletStatement.js
services/websocketEnhanced.js
services/xrplClient.js
services/xrplDexQuote.js
services/xrplPayments.js
services/xrplRlusdXrpBook.js
services/xrplSwapExecution.js
topper-service/.gitignore
topper-service/.topper-keys/sandbox-offramp-es256.private.jwk.json
topper-service/.topper-keys/sandbox-offramp-es256.public.jwk.json
topper-service/.topper-keys/sandbox-onramp-es256.private.jwk.json
topper-service/.topper-keys/sandbox-onramp-es256.public.jwk.json
topper-service/config/topper.config.js
topper-service/controllers/rampController.js
topper-service/controllers/webhookController.js
topper-service/package-lock.json
topper-service/package.json
topper-service/routes/ramp.routes.js
topper-service/routes/webhook.routes.js
topper-service/scripts/generateSigningKeys.js
topper-service/server.js
topper-service/services/topperClient.js
topper-service/utils/errorHandler.js
topper-service/utils/logger.js
utils/async.js
utils/cacheClient.js
utils/currency.js
utils/fawazExcludedCurrencies.js
utils/memoMetrics.js
utils/mongoClient.js
utils/originPolicy.js
utils/rlusdMath.js
utils/xcannesMemoSchemas.js
utils/xrplHelpers.js
```

---

## 📱 Mobile — React Native (coffre-fort)

```text
xcannes-wallet-native/App.js
xcannes-wallet-native/README.md
xcannes-wallet-native/babel.config.js
xcannes-wallet-native/package.json
xcannes-wallet-native/security/README.md
xcannes-wallet-native/security/android/network_security_config.xml
xcannes-wallet-native/security/ios/CertPinning.plist
xcannes-wallet-native/src/navigation/AppNavigator.js
xcannes-wallet-native/src/screens/BackupScreen.js
xcannes-wallet-native/src/screens/CreateWalletScreen.js
xcannes-wallet-native/src/screens/ImportScreen.js
xcannes-wallet-native/src/screens/ScannerScreen.js
xcannes-wallet-native/src/screens/SettingsScreen.js
xcannes-wallet-native/src/screens/UnlockScreen.js
xcannes-wallet-native/src/screens/WelcomeScreen.js
xcannes-wallet-native/src/services/biometricService.js
xcannes-wallet-native/src/services/keychainService.js
xcannes-wallet-native/src/services/relayService.js
xcannes-wallet-native/src/services/settingsService.js
xcannes-wallet-native/src/services/walletService.js
```

---

## Regénérer la liste

Commande (à lancer à la racine du repo) :

```bash
find Xcannes-/src/components/wallet Xcannes-/src/components/demo-wallet Xcannes-/public/wallet-app services utils moonpay-service topper-service xcannes-wallet-native \
  -type d \( -name node_modules -o -name dist -o -name build -o -name coverage -o -name .next -o -name .git \) -prune -false -o \
  -type f -print | sort
```
