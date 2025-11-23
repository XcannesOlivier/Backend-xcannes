# �️ Structure complète du projet

Arborescence globale XCANNES DEX (Backend + Frontend)

---

## 📍 Vue d'ensemble

```
/root/xcannes-dex/                    # 🏠 Racine du projet
│
├── 📁 BACKEND (/root/xcannes-dex/)
│   ├── services/                      # Services PM2
│   ├── utils/                         # Utilitaires
│   ├── config/                        # Configuration
│   ├── scripts/                       # Scripts maintenance
│   ├── tests/                         # Tests backend
│   ├── public/                        # Assets publics
│   ├── ecosystem.config.js            # Config PM2
│   └── package.json                   # Dépendances backend
│
└── 📁 FRONTEND (/root/xcannes-dex/Xcannes-/)
    ├── pages/                         # Pages Next.js
    ├── components/                    # Composants React
    ├── context/                       # Contextes
    ├── hooks/                         # Hooks personnalisés
    ├── lib/                           # Bibliothèques
    ├── middleware/                    # Middlewares
    ├── public/                        # Assets publics frontend
    ├── styles/                        # Styles CSS
    ├── tests/                         # Tests frontend
    ├── utils/                         # Utilitaires frontend
    ├── next.config.js                 # Config Next.js
    └── package.json                   # Dépendances frontend
```

---

## 🌳 Arborescence complète

```
xcannes-dex/
│
├── .copilot/                          # 📚 Documentation IA
│   ├── START_HERE.md                  # 👋 Point d'entrée
│   ├── BACKEND.md                     # Backend overview
│   ├── FRONTEND.md                    # Frontend overview
│   ├── architecture/
│   │   ├── project-structure.md       # ← Ce fichier
│   │   ├── backend-structure.md
│   │   └── frontend-structure.md
│   ├── services/
│   │   ├── xrplClient.md
│   │   ├── websocketEnhanced.md
│   │   ├── orderbookReader.md
│   │   ├── tradeHistoryReader.md
│   │   ├── apiServer.md
│   │   └── marketDataAPI.md
│   ├── frontend/
│   │   ├── components.md
│   │   ├── contexts.md
│   │   ├── hooks.md
│   │   └── pages.md
│   └── workflows/
│       ├── debugging.md
│       ├── deployment.md
│       ├── testing.md
│       └── adding-new-pair.md
│
├── services/                          # 🔧 Services backend PM2
│   ├── xrplClient.js                  # Connexion XRPL
│   ├── websocketEnhanced.js           # WebSocket serveur (port 3002)
│   ├── orderbookReader.js             # Lecture orderbooks XRPL
│   ├── tradeHistoryReader.js          # Lecture trades XRPL
│   ├── apiServer.js                   # API REST (port 3001)
│   └── marketDataAPI.js               # Market Data API (port 3003)
│
├── utils/                             # 🛠️ Utilitaires backend
│   ├── mongoClient.js                 # Client MongoDB
│   ├── candlestickGenerator.js        # Génération chandeliers
│   ├── technicalIndicators.js         # Indicateurs techniques
│   ├── tradeTracker.js                # Tracking trades
│   ├── currency.js                    # Gestion devises
│   └── xrplHelpers.js                 # Helpers XRPL
│
├── config/                            # ⚙️ Configuration
│   ├── settings.json                  # Settings globaux (PROD)
│   └── displayPairs.json              # Paires de trading
│
├── scripts/                           # 📜 Scripts maintenance
│   ├── health-check.sh                # Santé système
│   ├── monitor-trades.sh              # Monitoring trades
│   ├── check-mongodb.sh               # Vérification MongoDB
│   ├── safe-restart.sh                # Restart sécurisé
│   ├── backup.sh                      # Backup données
│   ├── network-config.sh              # Config réseau
│   ├── verify-3-pairs.sh              # Vérif 3 paires
│   ├── check-import-status.sh         # Status import
│   └── generateSyntheticHistory*.js   # Génération données synthétiques
│
├── tests/                             # 🧪 Tests backend
│
├── public/                            # 📦 Assets backend
│
├── ecosystem.config.js                # 🚀 Config PM2 (5 services)
├── package.json                       # 📦 Dépendances backend
│
└── Xcannes-/                          # 🎨 FRONTEND Next.js
    │
    ├── pages/                         # 📄 Pages Next.js
    │   ├── _app.jsx                   # App wrapper
    │   ├── _document.js               # Document HTML
    │   ├── index.jsx                  # Page d'accueil
    │   ├── dex.jsx                    # Page DEX (trading)
    │   ├── contact.jsx                # Contact
    │   ├── disclaimer.jsx             # Disclaimer
    │   ├── success.js                 # Success Stripe
    │   ├── cancel.js                  # Cancel Stripe
    │   └── api/                       # API Routes Next.js
    │       ├── create-checkout-session.js
    │       ├── webhook.js
    │       ├── contact.js
    │       ├── xumm/
    │       │   ├── connect.js
    │       │   └── sign.js
    │       └── send-test-email.js
    │
    ├── components/                    # 🧩 Composants React
    │   ├── Header.jsx
    │   ├── FooterPro.jsx
    │   ├── SEOHead.jsx
    │   ├── TradingPanel.jsx           # Panel de trading principal
    │   ├── XrplCandleChartRaw.jsx     # Graphique chandeliers
    │   ├── LivePriceTicker.jsx        # Prix en temps réel
    │   ├── XummConnectButton.jsx      # Bouton connexion XUMM
    │   ├── XummQRModal.jsx            # Modal QR XUMM
    │   ├── WalletDashboard.jsx        # Dashboard wallet
    │   ├── TokenAmountInput.jsx       # Input montant token
    │   ├── TrustlineBlock.jsx         # Block trustline
    │   ├── BuyXCSSection.jsx
    │   ├── WhyXcannesSection.jsx
    │   ├── TokenomicsSimplified.jsx
    │   ├── RoadmapDistributionSection.jsx
    │   ├── FAQSection.jsx
    │   ├── XummSecuritySection.jsx
    │   ├── LanguageSwitcher.jsx
    │   ├── PriceTicker.jsx
    │   └── SetupPanel.jsx
    │
    ├── context/                       # 🌐 Contextes React
    │   ├── XummContext.js             # Context XUMM Wallet
    │   └── XcannesWSContext.js        # Context WebSocket
    │
    ├── hooks/                         # 🪝 Hooks personnalisés
    │   ├── useCandles1m.js            # Hook chandeliers 1m
    │   ├── useTrade.js                # Hook trading
    │   └── useXcannesAPI.js           # Hook API Xcannes
    │
    ├── lib/                           # 📚 Bibliothèques
    │   ├── xcannesApi.js              # Client API Xcannes
    │   ├── xcannesWebSocket.js        # Client WebSocket
    │   ├── stripe.js                  # Client Stripe
    │   └── winstonLogger.js           # Logger Winston
    │
    ├── middleware/                    # 🛡️ Middlewares
    │   └── rateLimit.js               # Rate limiting
    │
    ├── public/                        # 📦 Assets publics
    │   ├── assets/                    # Images, icônes
    │   ├── images/                    # Images
    │   ├── symbols/                   # Symboles crypto
    │   ├── workers/                   # Web workers
    │   ├── locales/                   # Traductions i18n
    │   │   ├── en/
    │   │   ├── fr/
    │   │   ├── es/
    │   │   ├── de/
    │   │   └── ... (20+ langues)
    │   ├── favicon.ico
    │   └── robots.txt
    │
    ├── styles/                        # 🎨 Styles CSS
    │   └── globals.css
    │
    ├── tests/                         # 🧪 Tests frontend
    │   ├── test-stripe.sh
    │   └── test-integration.sh
    │
    ├── utils/                         # 🛠️ Utilitaires frontend
    │
    ├── next.config.js                 # ⚙️ Config Next.js
    ├── next-i18next.config.js         # Config i18n
    ├── tailwind.config.js             # Config Tailwind
    ├── postcss.config.js              # Config PostCSS
    └── package.json                   # 📦 Dépendances frontend
```

---

## 📊 Statistiques

### Backend
- **Services PM2** : 5
- **Utilitaires** : 6
- **Scripts** : 9+
- **Config** : 2 fichiers

### Frontend
- **Pages** : 10+
- **Composants** : 25+
- **Contextes** : 2
- **Hooks** : 3
- **Langues** : 20+

---

## 🔗 Liens rapides

- **Architecture Backend** → `.copilot/architecture/backend-structure.md`
- **Architecture Frontend** → `.copilot/architecture/frontend-structure.md`
- **Services Backend** → `.copilot/services/`
- **Modules Frontend** → `.copilot/frontend/`

---

_[Dernière mise à jour : À définir]_
