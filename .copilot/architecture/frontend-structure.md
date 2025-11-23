# 🎨 Structure Frontend

Arborescence détaillée du frontend XCANNES DEX (`/root/xcannes-dex/Xcannes-/`)

---

## � Localisation

**Chemin** : `/root/xcannes-dex/Xcannes-/`  
**Framework** : Next.js 14 + React 18  
**Port Dev** : `2500`  
**URL Dev** : `http://149.28.238.173:2500`

---

## 🌳 Arborescence complète

```
/root/xcannes-dex/Xcannes-/
│
├── pages/                             # 📄 Pages Next.js (Routes)
│   │
│   ├── _app.jsx                       # 🎯 Application Wrapper
│   │   • Providers (XUMM, WebSocket, i18n)
│   │   • Layout global
│   │   • Styles globaux
│   │
│   ├── _document.js                   # 📄 Document HTML
│   │   • <html>, <head>, <body>
│   │   • Fonts
│   │   • Meta tags
│   │
│   ├── index.jsx                      # 🏠 Page d'Accueil
│   │   • Landing page
│   │   • Présentation XCANNES
│   │   • Call-to-actions
│   │
│   ├── dex.jsx                        # 📊 Page DEX (Trading)
│   │   • Interface de trading
│   │   • TradingPanel
│   │   • Charts
│   │   • Orderbook
│   │
│   ├── contact.jsx                    # 📧 Page Contact
│   ├── disclaimer.jsx                 # ⚖️ Page Disclaimer
│   ├── success.js                     # ✅ Success Stripe
│   ├── cancel.js                      # ❌ Cancel Stripe
│   │
│   └── api/                           # 🔌 API Routes Next.js
│       │
│       ├── create-checkout-session.js # 💳 Stripe Checkout
│       ├── webhook.js                 # 🪝 Stripe Webhook
│       ├── contact.js                 # 📧 Contact Form
│       ├── send-test-email.js         # 📨 Test Email
│       │
│       └── xumm/                      # 👛 XUMM Wallet API
│           ├── connect.js             # Connexion wallet
│           └── sign.js                # Signature transaction
│
├── components/                        # 🧩 Composants React
│   │
│   ├── Layout & Navigation
│   │   ├── Header.jsx                 # En-tête site
│   │   ├── FooterPro.jsx              # Pied de page
│   │   ├── SEOHead.jsx                # SEO Meta tags
│   │   └── LanguageSwitcher.jsx       # Switch langue
│   │
│   ├── Trading & DEX
│   │   ├── TradingPanel.jsx           # 🎯 Panel trading principal
│   │   │   • Orderbook
│   │   │   • Liste trades
│   │   │   • Formulaires buy/sell
│   │   │
│   │   ├── XrplCandleChartRaw.jsx     # 📈 Graphique chandeliers
│   │   │   • Lightweight Charts
│   │   │   • Timeframes
│   │   │   • Indicateurs
│   │   │
│   │   └── LivePriceTicker.jsx        # 💹 Prix temps réel
│   │       • WebSocket updates
│   │       • Animation prix
│   │
│   ├── Wallet & XUMM
│   │   ├── XummConnectButton.jsx      # 🔗 Bouton connexion
│   │   ├── XummQRModal.jsx            # 📱 Modal QR code
│   │   ├── WalletDashboard.jsx        # 💼 Dashboard wallet
│   │   ├── TokenAmountInput.jsx       # 🔢 Input montant
│   │   └── TrustlineBlock.jsx         # ✅ Block trustline
│   │
│   └── Landing & Marketing
│       ├── BuyXCSSection.jsx          # Achat XCS
│       ├── WhyXcannesSection.jsx      # Pourquoi Xcannes
│       ├── TokenomicsSimplified.jsx   # Tokenomics
│       ├── RoadmapDistributionSection.jsx
│       ├── FAQSection.jsx             # FAQ
│       ├── XummSecuritySection.jsx    # Sécurité XUMM
│       ├── PriceTicker.jsx            # Ticker prix
│       └── SetupPanel.jsx             # Panel setup
│
├── context/                           # 🌐 Contextes React
│   │
│   ├── XummContext.js                 # 👛 Context XUMM Wallet
│   │   • Connexion wallet
│   │   • État utilisateur
│   │   • Signature transactions
│   │   • Gestion session
│   │
│   └── XcannesWSContext.js            # 🔌 Context WebSocket
│       • Connexion WS
│       • Souscriptions paires
│       • État trades/orderbook/prix
│       • Reconnexion auto
│
├── hooks/                             # 🪝 Hooks Personnalisés
│   │
│   ├── useCandles1m.js                # 📊 Hook Chandeliers
│   │   • Fetch candles API
│   │   • Cache local
│   │   • Auto-refresh
│   │
│   ├── useTrade.js                    # 💱 Hook Trading
│   │   • Logique trading
│   │   • Calculs prix/montants
│   │   • Validation
│   │
│   └── useXcannesAPI.js               # 🔌 Hook API
│       • Client API Xcannes
│       • Gestion cache
│       • Error handling
│
├── lib/                               # 📚 Bibliothèques
│   │
│   ├── xcannesApi.js                  # 🔌 Client API Xcannes
│   │   class XcannesAPI {
│   │     fetchMarkets()
│   │     fetchTicker(pair)
│   │     fetchOrderbook(pair)
│   │     fetchTrades(pair)
│   │     fetchCandles(pair, interval)
│   │   }
│   │
│   ├── xcannesWebSocket.js            # 🔌 Client WebSocket
│   │   class XcannesWebSocket {
│   │     connect()
│   │     subscribe(pair)
│   │     unsubscribe(pair)
│   │     onTrade(callback)
│   │     onOrderbook(callback)
│   │   }
│   │
│   ├── stripe.js                      # 💳 Client Stripe
│   │   • Stripe SDK
│   │   • Checkout sessions
│   │
│   └── winstonLogger.js               # 📝 Logger Winston
│       • Logs structurés
│       • Niveaux: info, warn, error
│
├── middleware/                        # 🛡️ Middlewares
│   │
│   └── rateLimit.js                   # 🚦 Rate Limiting
│       • Protection API
│       • Limite requêtes
│       • Redis backend
│
├── public/                            # 📦 Assets Publics
│   │
│   ├── assets/                        # 🖼️ Images, icônes
│   ├── images/                        # 📸 Images
│   ├── symbols/                       # 🪙 Symboles crypto
│   ├── workers/                       # ⚙️ Web Workers
│   │
│   ├── locales/                       # 🌍 Traductions i18n (20+ langues)
│   │   ├── en/common.json             # Anglais
│   │   ├── fr/common.json             # Français
│   │   ├── es/common.json             # Espagnol
│   │   ├── de/common.json             # Allemand
│   │   ├── it/common.json             # Italien
│   │   ├── pt/common.json             # Portugais
│   │   ├── nl/common.json             # Néerlandais
│   │   ├── ja/common.json             # Japonais
│   │   ├── ko/common.json             # Coréen
│   │   ├── zh/common.json             # Chinois
│   │   ├── ru-RU/common.json          # Russe
│   │   ├── ar-SA/common.json          # Arabe
│   │   ├── vi-VN/common.json          # Vietnamien
│   │   ├── th-TH/common.json          # Thaï
│   │   ├── pl-PL/common.json          # Polonais
│   │   ├── da-DK/common.json          # Danois
│   │   ├── no-NO/common.json          # Norvégien
│   │   ├── fi-FI/common.json          # Finlandais
│   │   ├── is-IS/common.json          # Islandais
│   │   ├── sw-KE/common.json          # Swahili
│   │   ├── bn-BD/common.json          # Bengali
│   │   ├── ur-PK/common.json          # Ourdou
│   │   └── wuu/common.json            # Wu
│   │
│   ├── favicon.ico                    # Favicon
│   └── robots.txt                     # SEO Robots
│
├── styles/                            # 🎨 Styles
│   │
│   └── globals.css                    # CSS Global
│       • Tailwind directives
│       • Custom CSS
│       • Variables CSS
│
├── tests/                             # 🧪 Tests Frontend
│   │
│   ├── test-stripe.sh                 # Test intégration Stripe
│   └── test-integration.sh            # Tests d'intégration
│
├── utils/                             # 🛠️ Utilitaires Frontend
│   └── [Helpers divers]
│
├── next.config.js                     # ⚙️ Configuration Next.js
│   {
│     i18n: { locales: [...], defaultLocale: 'en' },
│     images: { formats: ['avif', 'webp'] },
│     compress: true,
│     headers: [...]
│   }
│
├── next-i18next.config.js             # 🌍 Configuration i18n
│   {
│     i18n: {
│       defaultLocale: 'en',
│       locales: ['en', 'fr', 'es', 'de', ...]
│     }
│   }
│
├── tailwind.config.js                 # 🎨 Configuration Tailwind
│   {
│     content: ['./pages/**', './components/**'],
│     theme: { extend: { colors: {...} } }
│   }
│
├── postcss.config.js                  # 🔧 Configuration PostCSS
│   { plugins: { tailwindcss: {}, autoprefixer: {} } }
│
└── package.json                       # 📦 Dépendances
    {
      "dependencies": {
        "next": "^14.2.15",
        "react": "^18.3.1",
        "xrpl": "^4.4.3",
        "xumm-sdk": "^1.11.2",
        "lightweight-charts": "^4.2.3",
        "axios": "^1.13.2",
        "i18next": "^24.2.3",
        "next-i18next": "^15.4.2",
        "stripe": "^19.3.0",
        "tailwindcss": "^3.4.18",
        ...
      }
    }
```

---

## 🎯 Composants Clés

### 1️⃣ TradingPanel.jsx
```
📊 Panel de Trading Principal
├── Orderbook (bids/asks)
├── Liste trades récents
├── Formulaire Buy
├── Formulaire Sell
└── Prix actuel
```

### 2️⃣ XrplCandleChartRaw.jsx
```
📈 Graphique Chandeliers
├── Lightweight Charts
├── Timeframes (1m, 5m, 15m, 1h, 4h, 1d)
├── Indicateurs techniques
└── WebSocket updates
```

### 3️⃣ XummConnectButton.jsx
```
👛 Connexion Wallet XUMM
├── Génère QR code
├── Deep link mobile
├── Gestion session
└── Affichage adresse
```

---

## 🔌 Connexions Backend

| Frontend | Backend | Description |
|----------|---------|-------------|
| `lib/xcannesApi.js` | `http://149.28.238.173:3001` | REST API |
| `lib/xcannesWebSocket.js` | `ws://149.28.238.173:3002` | WebSocket |
| `hooks/useCandles1m.js` | `http://149.28.238.173:3003` | Market Data |

---

## 🌍 Internationalisation (i18n)

**20+ langues supportées** via `next-i18next`

```javascript
// Utilisation
import { useTranslation } from 'next-i18next';

function Component() {
  const { t } = useTranslation('common');
  return <h1>{t('welcome')}</h1>;
}
```

---

## 🔗 Liens utiles

- **Documentation composants** → `.copilot/frontend/components.md`
- **Documentation contextes** → `.copilot/frontend/contexts.md`
- **Documentation hooks** → `.copilot/frontend/hooks.md`
- **Architecture complète** → `.copilot/architecture/project-structure.md`

---

_[Dernière mise à jour : À définir]_
