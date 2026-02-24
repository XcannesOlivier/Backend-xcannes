# Xcannes Wallet — React Native

Non-custodial XRPL wallet with native biometric authentication.  
Uses iOS Keychain / Android Keystore for maximum seed security.

## Architecture

```
xcannes-wallet-native/
├── src/
│   ├── services/
│   │   ├── biometricService.js     # Face ID / Touch ID (react-native-biometrics)
│   │   ├── keychainService.js      # Seed storage (iOS Keychain / Android Keystore)
│   │   ├── walletService.js        # XRPL wallet ops (shared logic with PWA)
│   │   ├── relayService.js         # Communication with Xcannes relay (identical to PWA)
│   │   └── qrService.js            # QR code scanning (react-native-camera)
│   ├── screens/
│   │   ├── WelcomeScreen.js
│   │   ├── CreateWalletScreen.js
│   │   ├── BackupScreen.js
│   │   ├── ImportScreen.js
│   │   ├── UnlockScreen.js
│   │   └── ScannerScreen.js
│   ├── navigation/
│   │   └── AppNavigator.js
│   └── components/
│       ├── BiometricButton.js
│       └── TransactionDetails.js
├── App.js
├── package.json
└── README.md
```

## Security Model (stronger than PWA)

- Seed stored in **iOS Keychain** / **Android Keystore** (hardware-backed)
- Protected by **Face ID / Touch ID** at OS level
- Seed survives app reinstall (Keychain persistence)
- Not deletable via "clear browser data"
- Same relay protocol as PWA — server never sees seed

## Shared with PWA

- Relay protocol (same endpoints, same JSON format)
- XRPL wallet operations (same xrpl.js logic)
- Transaction signing flow

## Setup

```bash
cd xcannes-wallet-native
npm install
cd ios && pod install && cd ..
npx react-native run-ios    # or run-android
```
