# 🧩 Components React

**Guide des composants React du frontend Next.js**

---

## 📍 Localisation

**Dossier** : `Xcannes-/components/`  
**Nombre** : 20+ composants  
**Framework** : React 18 + Next.js 14  
**Style** : Tailwind CSS + Animations custom

---

## 🎯 Architecture des composants

```
components/
├── 📊 Trading (DEX)
│   ├── TradingPanel.jsx          ⭐ Panel complet buy/sell
│   ├── XrplCandleChartRaw.jsx    ⭐ Graphique chandeliers TradingView
│   ├── LivePriceTicker.jsx       ⭐ Prix temps réel WebSocket
│   └── PriceTicker.jsx           📈 Ticker horizontal multi-paires
│
├── 💼 Wallet (XUMM)
│   ├── XummConnectButton.jsx     🔐 Connexion XUMM
│   ├── WalletDashboard.jsx       👛 Dashboard wallet (balances, trustlines)
│   ├── XummQRModal.jsx           📱 Modal QR code XUMM
│   └── TrustlineBlock.jsx        🔗 Instructions trustline XCS
│
├── 🏠 Marketing/Landing
│   ├── Header.jsx                🎯 Header navigation
│   ├── FooterPro.jsx             📄 Footer avec liens
│   ├── BuyXCSSection.jsx         💰 Section achat XCS
│   ├── WhyXcannesSection.jsx     ✨ Pourquoi XCANNES
│   ├── TokenomicsSimplified.jsx  📊 Tokenomics visuels
│   ├── RoadmapDistributionSection.jsx 🗺️ Roadmap + distribution
│   ├── FAQSection.jsx            ❓ FAQ accordéon
│   └── XummSecuritySection.jsx   🔒 Sécurité XUMM
│
├── 🛠️ Utilitaires
│   ├── TokenAmountInput.jsx      🔢 Input montant avec balance
│   ├── SetupPanel.jsx            ⚙️ Panel setup initial
│   ├── SEOHead.jsx               🔍 Meta tags SEO
│   └── LanguageSwitcher.jsx      🌐 Sélecteur 20+ langues
```

---

## ⭐ Composants principaux (DEX)

### 1. **TradingPanel.jsx**

**Rôle** : Panel de trading complet (buy/sell, orderbook, history).

**Props :**
```jsx
<TradingPanel pair="XCS/XRP" />
```

**Fonctionnalités :**
- ✅ Affiche orderbook (bids/asks) depuis WebSocket
- ✅ Formulaire buy/sell avec validation
- ✅ Historique des trades
- ✅ Intégration XUMM pour signature transactions
- ✅ Prix marché en temps réel (mid-price)
- ✅ Balance wallet affichée

**Hooks utilisés :**
- `useXcannesWS()` : WebSocket temps réel
- `useTrade()` : Logique trading centralisée
- `useXumm()` : Connexion wallet XUMM

**Exemple d'état :**
```jsx
const [asks, setAsks] = useState([]);       // Offres vente
const [bids, setBids] = useState([]);       // Offres achat
const [history, setHistory] = useState([]); // Trades récents
const marketPrice = (asks[0] + bids[0]) / 2;
```

**Intégration WebSocket :**
```jsx
useEffect(() => {
  subscribe('orderbook', pair);
  return () => unsubscribe('orderbook', pair);
}, [pair]);
```

---

### 2. **XrplCandleChartRaw.jsx**

**Rôle** : Graphique chandeliers avec indicateurs techniques (TradingView Lightweight Charts).

**Props :**
```jsx
<XrplCandleChartRaw
  pair="XCS/XRP"
  interval="1h"
  onPairChange={handlePairChange}
  onIntervalChange={handleIntervalChange}
  availablePairs={['XCS/XRP', 'BTC/XRP']}
  availableIntervals={['1m', '5m', '15m', '1h', '4h', '1d']}
/>
```

**Fonctionnalités :**
- ✅ Chandeliers OHLCV (Open, High, Low, Close, Volume)
- ✅ Indicateurs techniques :
  - SMA (20, 50, 200)
  - EMA (20, 50, 200)
  - RSI (14)
  - MACD (12, 26, 9)
  - Bandes de Bollinger
  - VWAP
  - Volume coloré
- ✅ Zoom/Pan
- ✅ Tooltips interactifs
- ✅ Responsive (mobile)
- ✅ Sélecteur de paires + intervalle
- ✅ Stats 24h (high, low, change%)

**Librairie :**
```jsx
import { createChart } from "lightweight-charts";
```

**Structure :**
```jsx
chartInstanceRef.current = createChart(chartRef.current, {
  layout: { background: { color: '#0a0a0a' }, textColor: '#d1d4dc' },
  grid: { vertLines: { color: '#1a1a1a' }, horzLines: { color: '#1a1a1a' } },
  // ...
});

candleSeriesRef.current = chartInstanceRef.current.addCandlestickSeries();
volumeSeriesRef.current = chartInstanceRef.current.addHistogramSeries();
```

**Fetch données :**
```jsx
// Klines depuis marketDataAPI
const response = await xcannesApi.getKlines(pair, interval, 200);
candleSeriesRef.current.setData(response.data.candles);

// Indicateurs
const indicators = await xcannesApi.getIndicators(pair, interval, 'sma20,rsi');
smaSeriesRef.current.sma20.setData(indicators.data.indicators.sma20);
```

---

### 3. **LivePriceTicker.jsx**

**Rôle** : Afficher prix en temps réel avec WebSocket.

**Props :**
```jsx
<LivePriceTicker pair="XCS/XRP" />
```

**Fonctionnalités :**
- ✅ Prix lastPrice, bidPrice, askPrice
- ✅ Change 24h (% et valeur absolue)
- ✅ Volume 24h
- ✅ Indicateur WebSocket (live/déconnecté)
- ✅ Couleur verte/rouge selon variation

**Hooks :**
```jsx
const { connected } = useXcannesWS();
const { ticker, loading, error } = useTicker(pair, 5000); // Polling 5s
```

**Affichage :**
```jsx
<div className="flex items-center gap-2">
  <div className={`w-2 h-2 rounded-full ${connected ? 'bg-green-500' : 'bg-red-500'} animate-pulse`}></div>
  <span className="text-xs text-white/40">{connected ? 'Live' : 'Déconnecté'}</span>
</div>

<div className="text-3xl font-bold text-white">{ticker.lastPrice}</div>
<div className={`text-sm ${isPositive ? 'text-green-500' : 'text-red-500'}`}>
  {isPositive ? '+' : ''}{ticker.changePercent24h}%
</div>
```

---

### 4. **PriceTicker.jsx**

**Rôle** : Ticker horizontal multi-paires (défilement automatique).

**Props :**
```jsx
<PriceTicker
  pairs={['XCS/XRP', 'BTC/XRP', 'ETH/XRP']}
  fixed={false}  // fixed=true → reste en haut de page
/>
```

**Fonctionnalités :**
- ✅ Défilement horizontal des prix
- ✅ Couleur selon variation 24h
- ✅ Cliquable pour changer de paire
- ✅ Mode fixed (sticky top)

---

## 💼 Composants Wallet (XUMM)

### 5. **XummConnectButton.jsx**

**Rôle** : Bouton connexion/déconnexion XUMM.

**Props :**
```jsx
<XummConnectButton small={false} />
```

**États :**
- **Non connecté** : Bouton "Connect Wallet" → Ouvre QR XUMM
- **Connecté** : Badge avec adresse tronquée + bouton "Déconnexion"

**Fonctionnalités :**
- ✅ Connexion XUMM via QR code
- ✅ Affiche adresse wallet (r...XXXX)
- ✅ Indicateur vert "connecté"
- ✅ Ouvre WalletDashboard au clic
- ✅ Bouton déconnexion

**Exemple connecté :**
```jsx
<div className="flex items-center gap-3">
  <div className="w-2 h-2 rounded-full bg-xcannes-green animate-pulse" />
  <span>Wallet connecté</span>
  <span className="font-mono">rXXXXX...YYYY</span>
  <button onClick={disconnect}>❌</button>
</div>
```

---

### 6. **WalletDashboard.jsx**

**Rôle** : Dashboard complet du wallet XUMM (balances, trustlines, historique).

**Fonctionnalités :**
- ✅ Balance XRP
- ✅ Balances tokens (XCS, etc.)
- ✅ Liste des trustlines
- ✅ Bouton "Add Trustline"
- ✅ Historique transactions récentes
- ✅ Copier adresse wallet
- ✅ Bouton déconnexion

**Structure :**
```jsx
<div className="wallet-dashboard">
  {/* Header avec adresse */}
  <div className="flex justify-between">
    <span>{wallet}</span>
    <button onClick={copyAddress}>📋</button>
  </div>

  {/* Balances */}
  <div className="balances">
    <div>XRP: {xrpBalance}</div>
    <div>XCS: {xcsBalance}</div>
  </div>

  {/* Trustlines */}
  <div className="trustlines">
    {trustlines.map(tl => (
      <div key={tl.currency}>{tl.currency}: {tl.limit}</div>
    ))}
  </div>

  {/* Historique */}
  <div className="history">
    {transactions.map(tx => (
      <div key={tx.hash}>{tx.type} - {tx.amount}</div>
    ))}
  </div>
</div>
```

---

### 7. **XummQRModal.jsx**

**Rôle** : Modal affichant le QR code XUMM pour connexion/signature.

**Props :**
```jsx
<XummQRModal
  isOpen={showQR}
  onClose={() => setShowQR(false)}
  qrUrl="https://xumm.app/sign/..."
  deeplink="xumm://xumm.app/sign/..."
  title="Connexion XUMM"
/>
```

**Fonctionnalités :**
- ✅ QR code généré (librairie `qrcode.react`)
- ✅ Deeplink mobile XUMM
- ✅ Bouton "Ouvrir XUMM app"
- ✅ Fermeture au clic extérieur
- ✅ Animation d'ouverture

---

### 8. **TrustlineBlock.jsx**

**Rôle** : Instructions pour ajouter la trustline XCS.

**Fonctionnalités :**
- ✅ Explication trustline
- ✅ Issuer XCS affiché
- ✅ Bouton "Add Trustline" → Ouvre XUMM
- ✅ Warning si pas de trustline

**Exemple :**
```jsx
<div className="trustline-warning">
  ⚠️ Vous devez ajouter la trustline XCS avant de trader
  <button onClick={addTrustline}>Add Trustline</button>
</div>
```

---

## 🏠 Composants Marketing

### 9. **Header.jsx**

**Rôle** : Header navigation du site.

**Fonctionnalités :**
- ✅ Logo XCANNES
- ✅ Menu navigation (Home, DEX, About, FAQ)
- ✅ XummConnectButton intégré
- ✅ LanguageSwitcher
- ✅ Mobile responsive (burger menu)

---

### 10. **TokenomicsSimplified.jsx**

**Rôle** : Affichage visuel de la tokenomics XCS.

**Fonctionnalités :**
- ✅ Total supply : 1 milliard XCS
- ✅ Distribution (%) : Community, Team, Liquidity, etc.
- ✅ Graphique camembert ou barres
- ✅ Animations

---

### 11. **LanguageSwitcher.jsx**

**Rôle** : Sélecteur de langue (20+ langues).

**Fonctionnalités :**
- ✅ Dropdown avec flags
- ✅ Langues : FR, EN, ES, DE, IT, PT, ZH, JA, KO, AR, RU, etc.
- ✅ Sauvegarde dans localStorage
- ✅ Intégration next-i18next

**Exemple :**
```jsx
const { i18n } = useTranslation();

const changeLanguage = (lang) => {
  i18n.changeLanguage(lang);
  localStorage.setItem('language', lang);
};
```

---

## 🛠️ Composants Utilitaires

### 12. **TokenAmountInput.jsx**

**Rôle** : Input pour saisir un montant de token avec balance affichée.

**Props :**
```jsx
<TokenAmountInput
  label="Amount"
  value={amount}
  onChange={setAmount}
  tokenSymbol="XCS"
  balance={1000}
  maxDecimals={6}
/>
```

**Fonctionnalités :**
- ✅ Affiche balance disponible
- ✅ Bouton "MAX" pour utiliser tout le balance
- ✅ Validation montant (< balance)
- ✅ Format avec séparateurs (1,000.00)
- ✅ Limite décimales

---

### 13. **SEOHead.jsx**

**Rôle** : Composant pour meta tags SEO.

**Props :**
```jsx
<SEOHead
  title="XCANNES DEX - Trade on XRPL"
  description="Decentralized exchange on XRP Ledger"
  keywords="xrpl, dex, xcannes, xcs"
  ogImage="/og-image.png"
/>
```

**Génère :**
```html
<Head>
  <title>XCANNES DEX - Trade on XRPL</title>
  <meta name="description" content="..." />
  <meta property="og:title" content="..." />
  <meta property="og:image" content="..." />
  <meta name="twitter:card" content="summary_large_image" />
</Head>
```

---

## 🔗 Dépendances entre composants

```
TradingPanel
    ├─→ TokenAmountInput       (formulaire buy/sell)
    ├─→ useXcannesWS()         (orderbook WebSocket)
    ├─→ useTrade()             (logique trading)
    └─→ useXumm()              (signature transactions)

XrplCandleChartRaw
    ├─→ xcannesApi             (fetch klines/indicators)
    ├─→ useXcannesWS()         (prix temps réel)
    └─→ lightweight-charts     (lib TradingView)

XummConnectButton
    ├─→ useXumm()              (connexion)
    └─→ WalletDashboard        (modal)

Header
    ├─→ XummConnectButton
    └─→ LanguageSwitcher
```

---

## 🎨 Style et thème

### Tailwind classes communes

```jsx
// Backgrounds
"bg-black/40 backdrop-blur-sm"
"bg-gradient-to-br from-xcannes-green/10 to-transparent"

// Borders
"border border-white/10"
"border border-xcannes-green/30"

// Text
"text-white/60"
"font-orbitron font-bold"

// Buttons
"px-6 py-3 bg-xcannes-green hover:bg-xcannes-green/80 rounded-lg"
"transition-all duration-300"

// Animations
"animate-pulse"
"animate-spin"
```

### Couleurs custom (tailwind.config.js)

```js
colors: {
  'xcannes-green': '#00ff88',
  'xcannes-dark': '#0a0a0a',
}
```

---

## 📱 Responsive

Tous les composants sont **mobile-first** avec breakpoints Tailwind :

```jsx
<div className="
  flex flex-col           /* Mobile */
  md:flex-row            /* Tablet */
  lg:gap-6               /* Desktop */
  xl:max-w-7xl          /* Large screens */
">
```

---

## ⚠️ Points d'attention

### ✅ À FAIRE
- Utiliser `useXcannesWS()` pour données temps réel
- Valider inputs avant envoi à XUMM
- Gérer états loading/error
- Tester sur mobile
- Traduire tous les textes avec `useTranslation()`

### ❌ À ÉVITER
- Fetch direct dans composants (utiliser hooks)
- Hardcoder textes (utiliser i18n)
- Oublier cleanup WebSocket (`unsubscribe`)
- Ignorer erreurs XUMM

---

## 📚 Ressources

- **Context** : [XummContext.js](../context/XummContext.js), [XcannesWSContext.js](../context/XcannesWSContext.js)
- **Hooks** : [useXcannesAPI.js](../hooks/useXcannesAPI.js), [useTrade.js](../hooks/useTrade.js)
- **Utils** : [xrpl.js](../utils/xrpl.js)

---

_[Dernière mise à jour : 22 novembre 2025]_
