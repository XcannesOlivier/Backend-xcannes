# Xcannes Wallet PWA

Non-custodial XRPL mobile wallet with biometric authentication (Face ID / Touch ID).

## Architecture

```
xcannes-wallet-pwa/
├── public/                  # Served as static PWA
│   ├── index.html           # Entry point
│   ├── manifest.json        # PWA manifest (Add to Home Screen)
│   ├── sw.js                # Service worker (offline + install)
│   └── icons/               # App icons
├── src/
│   ├── services/
│   │   ├── cryptoService.js       # Seed generation, AES encryption/decryption
│   │   ├── webauthnService.js     # Face ID / Touch ID via WebAuthn
│   │   ├── walletService.js       # XRPL wallet operations (sign, address)
│   │   ├── storageService.js      # IndexedDB storage for encrypted seed
│   │   ├── qrService.js           # QR code scanning
│   │   └── relayService.js        # Communication with Xcannes relay server
│   ├── components/
│   │   ├── App.js                 # Main app shell
│   │   ├── CreateWallet.js        # Wallet creation flow
│   │   ├── UnlockWallet.js        # Biometric unlock screen
│   │   ├── ScanScreen.js          # QR scanner for connect/sign
│   │   ├── BackupScreen.js        # Seed backup verification
│   │   └── ImportWallet.js        # Import existing seed
│   └── styles/
│       └── main.css               # Mobile-first styles
└── package.json
```

## Security Model

- Seed generated locally via xrpl.Wallet.generate()
- Seed encrypted with AES-256-GCM using key derived from WebAuthn
- Encrypted seed stored in IndexedDB (never sent to any server)
- Biometric unlock via WebAuthn (uses device Secure Enclave)
- Only signed transaction blobs leave the device
- Server NEVER sees seed, private key, or mnemonic

## Protocol (shared with React Native app)

1. Desktop shows QR code containing `challengeId`
2. Mobile scans QR → GET /wallet-relay/challenge/:id
3. Mobile presents Face ID / Touch ID
4. Mobile signs transaction locally with xrpl.js
5. Mobile POST /wallet-relay/submit → { challengeId, tx_blob }
6. Server submits tx_blob to XRPL, notifies desktop via WebSocket
