# 🎨 FRONTEND - Vue d'ensemble

**Architecture frontend complète du XCANNES DEX**

---

## 🎯 Architecture générale

Le frontend est une **application Next.js 14** (Pages Router) avec React 18, Tailwind CSS, et intégration XUMM SDK pour wallet XRPL.

```
┌──────────────────────────────────────────────────────────────┐
│                    USER BROWSER                              │
│                 http://149.28.238.173:2500                   │
└────────────────┬─────────────────────────────────────────────┘
                 │
                 │ HTTP + WebSocket
                 │
    ┌────────────┴──────────────────────────────────┐
    │                                                │
    ▼                                                ▼
┌─────────────────────┐                    ┌──────────────────────┐
│   Next.js App       │                    │   Backend APIs       │
│   (port: 2500)      │                    │                      │
│                     │                    │  • apiServer (3001)  │
│  Pages:             │◄───REST────────────│  • websocketEnhanced │
│  • / (landing)      │                    │    (3002)            │
│  • /dex (trading)   │◄───WebSocket───────│  • marketDataAPI     │
│  • /contact         │                    │    (3003)            │
│  • /disclaimer      │                    │                      │
│                     │                    └──────────────────────┘
│  Providers:         │
│  • XummProvider     │◄───XUMM SDK────────► XUMM App (mobile)
│  • XcannesWSProvider│
│  • i18next (20+)    │
│                     │
│  Components:        │
│  • TradingPanel     │
│  • XrplCandleChart  │
│  • XummConnect      │
│  • PriceTicker      │
└─────────────────────┘
```

---

## 📂 Structure du projet

### Localisation : `/root/xcannes-dex/Xcannes-/`

```
Xcannes-/
├── pages/              📄 Routes Next.js (9 pages + API routes)
├── components/         🧩 Composants React (20+ composants)
├── context/            🌐 Contextes React (XummContext, XcannesWSContext)
├── hooks/              🪝 Hooks personnalisés (useTrade, useCandles1m, useXcannesAPI)
├── lib/                📚 Clients API (xcannesApi, xcannesWebSocket, stripe)
├── public/             📦 Assets statiques + traductions (20+ langues)
├── styles/             🎨 Styles Tailwind CSS
├── middleware/         🛡️ Rate limiting
├── tests/              🧪 Tests intégration
└── config files        ⚙️ next.config.js, tailwind.config.js, i18next
```

---

## 🗺️ Pages et Routes

| Route | Fichier | Rôle | Doc |
|-------|---------|------|-----|
| `/` | `index.jsx` | Homepage (landing marketing) | [pages.md](frontend/pages.md) |
| `/dex` | `dex.jsx` | Page trading (DEX) | [pages.md](frontend/pages.md) |
| `/contact` | `contact.jsx` | Formulaire contact | [pages.md](frontend/pages.md) |
| `/disclaimer` | `disclaimer.jsx` | Terms + LLC info | [pages.md](frontend/pages.md) |
| `/whitepaper` | `whitepaper.jsx` | Whitepaper XCS | [pages.md](frontend/pages.md) |
| `/success` | `success.js` | Stripe success callback | [pages.md](frontend/pages.md) |
| `/cancel` | `cancel.js` | Stripe cancel callback | [pages.md](frontend/pages.md) |

**Pages spéciales :**
- `_app.jsx` : Root component (providers)
- `_document.js` : HTML document (RTL support)

**API Routes :**
- `/api/contact.js` : Contact form handler
- `/api/create-checkout-session.js` : Stripe checkout
- `/api/stripe/*` : Stripe webhooks
- `/api/xumm/*` : XUMM webhooks

---

## 🧩 Composants React

### Architecture par catégorie

```
components/
│
├── 📊 Trading & DEX (5 composants)
│   ├── TradingPanel.jsx          ⭐ Panel complet buy/sell
│   ├── XrplCandleChartRaw.jsx    ⭐ Graphique chandeliers
│   ├── LivePriceTicker.jsx       💹 Prix temps réel WebSocket
│   ├── PriceTicker.jsx           📈 Ticker horizontal multi-paires
│   └── SetupPanel.jsx            ⚙️ Setup trustline + fiat
│
├── 💼 Wallet & XUMM (4 composants)
│   ├── XummConnectButton.jsx     🔐 Connexion XUMM
│   ├── WalletDashboard.jsx       👛 Dashboard wallet
│   ├── XummQRModal.jsx           📱 Modal QR code
│   └── TrustlineBlock.jsx        🔗 Instructions trustline
│
├── 🏠 Marketing & Landing (8 composants)
│   ├── Header.jsx                🎯 Navigation header
│   ├── FooterPro.jsx             📄 Footer avec liens
│   ├── BuyXCSSection.jsx         💰 Section achat
│   ├── WhyXcannesSection.jsx     ✨ Pourquoi XCANNES
│   ├── TokenomicsSimplified.jsx  📊 Tokenomics
│   ├── RoadmapDistributionSection.jsx 🗺️ Roadmap
│   ├── FAQSection.jsx            ❓ FAQ accordéon
│   └── XummSecuritySection.jsx   🔒 Sécurité
│
└── 🛠️ Utilitaires (3 composants)
    ├── TokenAmountInput.jsx      🔢 Input montant
    ├── SEOHead.jsx               🔍 Meta tags SEO
    └── LanguageSwitcher.jsx      🌐 Sélecteur langues
```

**Documentation détaillée** : [components.md](frontend/components.md)

---

## 🌐 Contexts React

### 1. **XummContext** - Wallet XRPL

**Fichier** : `context/XummContext.js`

**État géré :**
```jsx
{
  wallet: "rXXXXXXXXXXXXXXXXXXXX",
  isConnected: true,
  balance: {
    xrp: 150.5,
    tokens: [
      { currency: "XCS", value: "1000.50", issuer: "rBxQ..." }
    ]
  },
  showQRModal: false,
  qrCodeData: { uuid: "...", qr_png: "..." }
}
```

**Fonctions :**
- `connectWallet()` : Initie connexion XUMM
- `disconnectWallet()` : Déconnexion
- `signTransaction(txjson)` : Signature transaction
- `refreshBalance()` : Refresh balances XRPL

**Usage :**
```jsx
import { useXumm } from '../context/XummContext';

function Component() {
  const { wallet, isConnected, connectWallet } = useXumm();
  
  return isConnected ? (
    <div>Wallet: {wallet}</div>
  ) : (
    <button onClick={connectWallet}>Connect</button>
  );
}
```

---

### 2. **XcannesWSContext** - WebSocket temps réel

**Fichier** : `context/XcannesWSContext.js`

**État géré :**
```jsx
{
  connected: true,
  tickers: Map {
    "XCS_XRP" => { lastPrice: 0.0001, volume24h: 15000, changePercent: 5.2 }
  },
  orderbooks: Map {
    "XCS_XRP" => { bids: [...], asks: [...], midPrice: 0.0001 }
  }
}
```

**Fonctions :**
- `subscribe(pair)` : Subscribe paire
- `unsubscribe(pair)` : Unsubscribe paire

**Usage :**
```jsx
import { useXcannesWS } from '../context/XcannesWSContext';

function Component() {
  const { tickers, orderbooks, subscribe } = useXcannesWS();
  
  useEffect(() => {
    subscribe('XCS_XRP');
  }, []);
  
  const ticker = tickers.get('XCS_XRP');
  return <div>Prix: {ticker?.lastPrice}</div>;
}
```

**Documentation détaillée** : [contexts.md](frontend/contexts.md)

---

## 🪝 Hooks personnalisés

### 1. **useTrade** - Logique trading

**Fichier** : `hooks/useTrade.js`

**Paramètres :**
```jsx
const trade = useTrade(pair, currentPrice);
```

**Retour :**
```jsx
{
  mode: "BUY",           // "BUY" ou "SELL"
  orderType: "market",   // "market" ou "limit"
  amount: "100",
  price: 0.00010000,
  total: "0.01",
  balance: 150.5,
  isProcessing: false,
  isConnected: true,
  
  setPercent: (25|50|100) => void,
  placeOrder: () => Promise,
  toggleMode: ("BUY"|"SELL") => void,
  toggleOrderType: ("market"|"limit") => void
}
```

**Usage :**
```jsx
import useTrade from '../hooks/useTrade';

function TradingForm({ pair, marketPrice }) {
  const trade = useTrade(pair, marketPrice);
  
  return (
    <div>
      <input value={trade.amount} onChange={(e) => trade.updateAmount(e.target.value)} />
      <button onClick={() => trade.setPercent(50)}>50%</button>
      <button onClick={trade.placeOrder} disabled={trade.isProcessing}>
        {trade.mode} {pair.base}
      </button>
    </div>
  );
}
```

---

### 2. **useCandles1m** - Chandeliers 1m (% change 24h)

**Fichier** : `hooks/useCandles1m.js`

**Usage :**
```jsx
import { useCandles1m, compute24hPercentChange } from '../hooks/useCandles1m';

const { candles1m, loading } = useCandles1m('XCS/XRP');
const change = compute24hPercentChange(candles1m, livePrice);
// { percent: 5.26, value: 0.000005, openPrice24h: 0.000095 }
```

---

### 3. **useXcannesAPI** - Client API

**Fichier** : `hooks/useXcannesAPI.js`

**Hook : `useTicker`**
```jsx
import { useTicker } from '../hooks/useXcannesAPI';

const { ticker, loading, error, refresh } = useTicker('XCS/XRP', 5000);
```

**Documentation détaillée** : [hooks.md](frontend/hooks.md)

---

## 📚 Bibliothèques (lib/)

### 1. **xcannesApi.js** - Client REST API

**Endpoints disponibles :**
```javascript
import xcannesApi from '../lib/xcannesApi';

// Market Data API (port 3003)
await xcannesApi.getMarkets();                      // Liste paires
await xcannesApi.getTicker('XCS_XRP');              // Ticker
await xcannesApi.getOrderbook('XCS_XRP');           // Orderbook
await xcannesApi.getTrades('XCS_XRP');              // Trades récents
await xcannesApi.getKlines('XCS_XRP', '1h', 100);   // Chandeliers
await xcannesApi.getIndicators('XCS_XRP', '1h');    // SMA, RSI...
```

---

### 2. **xcannesWebSocket.js** - Client WebSocket

**Usage :**
```javascript
import XcannesWebSocket from '../lib/xcannesWebSocket';

const ws = new XcannesWebSocket('ws://149.28.238.173:3002');

ws.on('ticker:XCS_XRP', (data) => {
  console.log('Ticker update:', data);
});

ws.on('orderbook:XCS_XRP', (data) => {
  console.log('Orderbook update:', data);
});

ws.subscribe('XCS_XRP');
```

---

### 3. **stripe.js** - Client Stripe

**Usage :**
```javascript
import { createCheckoutSession } from '../lib/stripe';

const sessionId = await createCheckoutSession({
  amount: 100,
  wallet: 'rXXXXXXXXXXX'
});

// Redirect to Stripe
const stripe = await loadStripe(process.env.NEXT_PUBLIC_STRIPE_KEY);
stripe.redirectToCheckout({ sessionId });
```

---

## 🌍 Internationalisation (i18next)

### Langues supportées : 20+

```
en (English), fr (Français), es (Español), de (Deutsch), 
it (Italiano), pt (Português), nl (Nederlands), ja (日本語), 
ko (한국어), zh (中文), ru (Русский), ar (العربية), 
vi (Tiếng Việt), th (ไทย), pl (Polski), da (Dansk), 
no (Norsk), fi (Suomi), is (Íslenska), sw (Kiswahili), 
bn (বাংলা), ur (اردو), wuu (吴语)
```

### Configuration

**Fichier** : `next-i18next.config.js`
```javascript
module.exports = {
  i18n: {
    defaultLocale: 'en',
    locales: ['en', 'fr', 'es', 'de', 'it', ...],
    localeDetection: true,
  },
};
```

### Support RTL (Right-to-Left)

**20 locales arabes + ourdou** :
```javascript
// _document.js
const rtlLocales = [
  "ar", "ar-AE", "ar-QA", "ar-KW", "ar-BH", "ar-OM", 
  "ar-YE", "ar-EG", "ar-SD", "ar-LB", "ar-SY", "ar-MA",
  "ar-DZ", "ar-TN", "ar-LY", "ar-MR", "ar-JO", "ar-PS", 
  "ar-IQ", "ur-PK",
];

const direction = rtlLocales.includes(locale) ? "rtl" : "ltr";
```

### Usage dans composants

```jsx
import { useTranslation } from 'next-i18next';

function Component() {
  const { t } = useTranslation('common');
  
  return (
    <div>
      <h1>{t('hero_title')}</h1>
      <p>{t('hero_description_line1')}</p>
    </div>
  );
}
```

### SSG avec traductions

```jsx
export async function getStaticProps({ locale }) {
  return {
    props: {
      ...(await serverSideTranslations(locale, ['common'])),
    },
  };
}
```

---

## 🔗 Connexions Backend

| Frontend | Backend | Port | Usage |
|----------|---------|------|-------|
| `xcannesApi.js` | marketDataAPI | 3003 | REST API (tickers, candles, indicators) |
| `xcannesWebSocket.js` | websocketEnhanced | 3002 | WebSocket temps réel |
| Pages `/api/*` | apiServer | 3001 | Fallback REST API simple |

### Variables d'environnement

```bash
# .env.local
NEXT_PUBLIC_API_URL=http://149.28.238.173:3001
NEXT_PUBLIC_WS_URL=ws://149.28.238.173:3002
NEXT_PUBLIC_MARKET_API_URL=http://149.28.238.173:3003
NEXT_PUBLIC_STRIPE_PUBLIC_KEY=pk_live_...
STRIPE_SECRET_KEY=sk_live_...
RECAPTCHA_SECRET_KEY=...
OVH_EMAIL_PASSWORD=...
```

---

## 🎨 Styling (Tailwind CSS)

### Configuration : `tailwind.config.js`

```javascript
module.exports = {
  content: [
    './pages/**/*.{js,jsx}',
    './components/**/*.{js,jsx}',
  ],
  theme: {
    extend: {
      colors: {
        'xcannes-green': '#34D399',
        'xcannes-background': '#0a0a0a',
      },
      fontFamily: {
        orbitron: ['Orbitron', 'sans-serif'],
        montserrat: ['Montserrat', 'sans-serif'],
      },
    },
  },
};
```

### Classes custom

```css
/* styles/globals.css */
@tailwind base;
@tailwind components;
@tailwind utilities;

@layer components {
  .btn-primary {
    @apply bg-xcannes-green text-black font-semibold px-6 py-3 rounded-lg 
           hover:bg-xcannes-green/90 transition-all duration-300;
  }
  
  .glass-card {
    @apply bg-black/40 backdrop-blur-xl border border-white/10 rounded-2xl;
  }
}
```

---

## 📱 Responsive Design

### Breakpoints Tailwind

```
sm: 640px   // Mobile landscape
md: 768px   // Tablet
lg: 1024px  // Desktop
xl: 1280px  // Large desktop
2xl: 1536px // Extra large
```

### Usage

```jsx
<div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
  {/* Responsive grid */}
</div>

<div className="text-2xl md:text-4xl lg:text-5xl">
  {/* Responsive text */}
</div>
```

---

## ⚡ Optimisations Next.js

### 1. **Static Site Generation (SSG)**

**Toutes les pages** utilisent SSG :
```jsx
export async function getStaticProps({ locale }) {
  return {
    props: {
      ...(await serverSideTranslations(locale, ['common'])),
    },
  };
}
```

**Avantages :**
- Build time rendering
- SEO optimisé
- CDN caching
- Performance maximale

---

### 2. **Dynamic Import (Chart)**

**Problem :** Chart libraries ne supportent pas SSR.

**Solution :**
```jsx
import dynamic from 'next/dynamic';

const XrplCandleChartRaw = dynamic(
  () => import('../components/XrplCandleChartRaw'),
  { 
    ssr: false,
    loading: () => <LoadingSpinner />
  }
);
```

---

### 3. **Image Optimization**

```jsx
import Image from 'next/image';

<Image
  src="/images/logo.png"
  alt="XCANNES"
  width={200}
  height={50}
  priority // LCP optimization
/>
```

---

### 4. **Font Optimization**

```jsx
// _document.js
<link rel="preconnect" href="https://fonts.googleapis.com" />
<link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin />
<link href="https://fonts.googleapis.com/css2?family=Orbitron:wght@400;700&display=swap" rel="stylesheet" />
```

---

## 🚀 Démarrage & Build

### Développement

```bash
cd /root/xcannes-dex/Xcannes-
npm run dev
# → http://149.28.238.173:2500
```

### Build Production

```bash
npm run build
npm run start
# → http://149.28.238.173:3000 (default)
```

### Export Static

```bash
npm run export
# → out/ directory
```

---

## 🔍 SEO

### Component SEOHead

**Fichier** : `components/SEOHead.jsx`

**Usage :**
```jsx
import SEOHead from '../components/SEOHead';

<SEOHead
  title="XCANNES DEX - Trade XCS on XRPL"
  description="Decentralized exchange for XCS tokens. Fast, secure, transparent."
  canonical="https://xcannes.com/dex"
/>
```

**Génère :**
```html
<head>
  <title>XCANNES DEX - Trade XCS on XRPL</title>
  <meta name="description" content="..." />
  <meta property="og:title" content="..." />
  <meta property="og:description" content="..." />
  <meta property="og:image" content="..." />
  <meta name="twitter:card" content="summary_large_image" />
  <link rel="canonical" href="https://xcannes.com/dex" />
</head>
```

---

## 🐛 Debugging

### React DevTools

**Installation :**
```bash
# Chrome Extension
https://chrome.google.com/webstore/detail/react-developer-tools
```

**Usage :**
- Inspecter components tree
- Vérifier props/state
- Profiler performance

---

### Console Logs

**Winston Logger** : `lib/winstonLogger.js`

```javascript
import logger from '../lib/winstonLogger';

logger.info('User connected', { wallet: 'rXXX...' });
logger.warn('API slow response', { duration: 3000 });
logger.error('Transaction failed', { error: err.message });
```

---

### Network Tab

**Vérifier requêtes :**
1. Ouvrir DevTools → Network
2. Filter : `Fetch/XHR` ou `WS` (WebSocket)
3. Vérifier status codes (200, 404, 500...)
4. Inspecter payload (Request/Response)

---

### Common Errors

| Erreur | Cause | Solution |
|--------|-------|----------|
| `Hydration failed` | Mismatch SSR/Client | Vérifier code SSR-safe |
| `Cannot read property of undefined` | État non initialisé | Ajouter checks null |
| `WebSocket connection failed` | Backend down | Vérifier PM2 services |
| `XUMM QR not showing` | SDK non chargé | Vérifier script CDN `_document.js` |

---

## ⚠️ Points d'attention

### ✅ À faire

1. **SEO** : Utiliser `<SEOHead>` sur chaque page
2. **i18next** : Vérifier clés traduction existent
3. **Responsive** : Tester mobile/tablet/desktop
4. **Performance** : Lighthouse score > 90
5. **Accessibility** : ARIA labels, keyboard navigation
6. **Error Boundaries** : Catch React errors

---

### ❌ À éviter

1. Hardcoder textes (utiliser i18next)
2. Oublier `getStaticProps` (SSR fail)
3. Chart avec SSR (crash build)
4. API keys frontend (utiliser `.env.local`)
5. Large images non optimisées
6. Inline styles (utiliser Tailwind)

---

## 💡 Améliorations possibles

1. **PWA** : Service Worker + manifest.json
2. **ISR** : Incremental Static Regeneration
3. **App Router** : Migrer vers App Directory (Next.js 14+)
4. **Edge Functions** : Vercel Edge pour API routes
5. **Suspense** : React 18 Suspense boundaries
6. **Error Pages** : Custom 404, 500
7. **A/B Testing** : Feature flags
8. **Analytics** : Google Analytics, Plausible

---

## 📚 Documentation détaillée

- **Components** : [components.md](frontend/components.md)
- **Contexts** : [contexts.md](frontend/contexts.md)
- **Hooks** : [hooks.md](frontend/hooks.md)
- **Pages** : [pages.md](frontend/pages.md)
- **Architecture** : [frontend-structure.md](architecture/frontend-structure.md)

---

## 🔗 Ressources externes

- **Next.js** : https://nextjs.org/docs
- **React** : https://react.dev/
- **Tailwind** : https://tailwindcss.com/docs
- **XUMM SDK** : https://xumm.readme.io/
- **i18next** : https://react.i18next.com/
- **Stripe** : https://stripe.com/docs

---

_[Dernière mise à jour : 22 novembre 2025]_
