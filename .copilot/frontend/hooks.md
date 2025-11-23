# 🪝 Custom Hooks

**Hooks React personnalisés pour logique réutilisable**

---

## 📍 Localisation

**Dossier** : `Xcannes-/hooks/`  
**Nombre** : 3 hooks principaux  
**Pattern** : Custom hooks avec état et effets

---

## 🎯 Liste des hooks

```
hooks/
├── useXcannesAPI.js     📡 Fetch API marketDataAPI (ticker, klines...)
├── useTrade.js          💰 Logique trading complète (buy/sell)
└── useCandles1m.js      📊 Maintien bougies 1m pour calcul % 24h
```

---

## 📡 useXcannesAPI.js

**Rôle** : Hooks pour fetch données depuis marketDataAPI (port 3003).

### Hook : `useTicker(pair, refreshInterval)`

**Usage :**
```jsx
import { useTicker } from '../hooks/useXcannesAPI';

const { ticker, loading, error, refresh } = useTicker('XCS/XRP', 5000);
```

**Paramètres :**
- `pair` (string) : Format `"XCS/XRP"`
- `refreshInterval` (number) : Intervalle polling en ms (0 = pas de polling)

**Retour :**
```jsx
{
  ticker: {
    symbol: "XCS_XRP",
    lastPrice: "0.00010000",
    bidPrice: "0.00009900",
    askPrice: "0.00010100",
    high24h: "0.00010500",
    low24h: "0.00009500",
    volume24h: "15000.0000",
    changePercent24h: "5.26",
    tradeCount24h: 42
  },
  loading: false,
  error: null,
  refresh: function  // Fonction pour refresh manuel
}
```

**Exemple complet :**
```jsx
function PriceDisplay() {
  const { ticker, loading, error, refresh } = useTicker('XCS/XRP', 5000);

  if (loading) return <div>Chargement...</div>;
  if (error) return <div>Erreur: {error}</div>;

  return (
    <div>
      <div>Prix: {ticker.lastPrice}</div>
      <div>Change 24h: {ticker.changePercent24h}%</div>
      <button onClick={refresh}>Refresh</button>
    </div>
  );
}
```

**Fonctionnalités :**
- ✅ Fetch initial au montage
- ✅ Polling automatique (optionnel)
- ✅ Cleanup interval au unmount
- ✅ Conversion format paire (`XCS/XRP` → `XCS_XRP`)
- ✅ Gestion loading/error

**Backend API :**
```
GET http://149.28.238.173:3003/api/v1/ticker?pair=XCS_XRP
```

---

## 💰 useTrade.js

**Rôle** : Logique complète de trading (buy/sell, market/limit, calculs, signature XUMM).

### Hook : `useTrade(pair, currentPrice)`

**Usage :**
```jsx
import useTrade from '../hooks/useTrade';

const trade = useTrade(pair, marketPrice);
```

**Paramètres :**
- `pair` (object) : `{ base: "XCS", counter: "XRP", baseIssuer: "rXXX..." }`
- `currentPrice` (number) : Prix marché actuel (mid-price)

**Retour :**
```jsx
{
  // États
  mode: "BUY",              // "BUY" ou "SELL"
  orderType: "market",      // "market" ou "limit"
  amount: "100",            // Montant saisi
  price: 0.00010000,        // Prix (market = currentPrice, limit = custom)
  total: "0.01",            // Total calculé (amount × price)
  isProcessing: false,      // Transaction en cours
  isConnected: true,        // Wallet connecté
  balance: 150.5,           // Balance disponible (XRP ou token)

  // Fonctions
  setPercent: function,     // setPercent(25) → 25% du balance
  placeOrder: function,     // Place l'ordre (signe avec XUMM)
  toggleMode: function,     // toggleMode("SELL")
  toggleOrderType: function,// toggleOrderType("limit")
  updatePrice: function,    // updatePrice(0.00012)
  updateAmount: function,   // updateAmount("200")
  reset: function,          // Reset tous les champs
}
```

---

### Fonctionnalités détaillées

#### 1. **Balance dynamique**

```jsx
const getBalance = useCallback(() => {
  if (!balance) return 0;

  // Mode BUY → Balance XRP
  if (mode === "BUY") {
    return balance.xrp || 0;
  }

  // Mode SELL → Balance du token (ex: XCS)
  if (pair && balance.tokens) {
    const token = balance.tokens.find(t => t.currency === pair.base);
    return token ? parseFloat(token.value) : 0;
  }

  return 0;
}, [balance, mode, pair]);
```

**Comportement :**
- **BUY** : Affiche balance XRP (ce que vous payez)
- **SELL** : Affiche balance du token (ex: XCS)
- Lecture depuis `useXumm()` context (vrai solde XRPL)

---

#### 2. **Prix synchronisé (market)**

```jsx
useEffect(() => {
  if (orderType === "market") {
    setPrice(currentPrice);
  }
}, [currentPrice, orderType]);
```

**Comportement :**
- **Market** : Prix suit automatiquement `currentPrice` (live)
- **Limit** : Prix manuel (fixe)

---

#### 3. **Calcul du total (memoized)**

```jsx
const total = useMemo(() => {
  const val = parseFloat(amount);
  if (!val || isNaN(val)) return "0.00";
  const currentPriceValue = orderType === "market" ? currentPrice : price;
  return (val * currentPriceValue).toFixed(6);
}, [amount, price, currentPrice, orderType]);
```

**Formule :**
```
Total = Amount × Price
```

**Optimisation :** `useMemo` évite recalcul inutile.

---

#### 4. **Pourcentages du balance**

```jsx
const setPercent = useCallback((percentage) => {
  const val = ((userBalance * percentage) / 100).toFixed(2);
  setAmount(val);
}, [userBalance]);
```

**Usage :**
```jsx
<button onClick={() => trade.setPercent(25)}>25%</button>
<button onClick={() => trade.setPercent(50)}>50%</button>
<button onClick={() => trade.setPercent(100)}>MAX</button>
```

---

#### 5. **Place ordre avec XUMM**

```jsx
const placeOrder = useCallback(async () => {
  // Validations
  if (!isConnected) {
    alert("Connectez votre wallet");
    return;
  }

  if (parseFloat(amount) > userBalance) {
    alert("Solde insuffisant");
    return;
  }

  setIsProcessing(true);

  try {
    // Créer transaction XRPL OfferCreate
    const txjson = {
      TransactionType: "OfferCreate",
      Account: wallet,
      TakerPays: mode === "BUY" ? {
        currency: pair.base,
        value: amount,
        issuer: pair.baseIssuer,
      } : (amount * price * 1000000).toString(), // XRP drops
      TakerGets: mode === "BUY" ? 
        (amount * price * 1000000).toString() :
        {
          currency: pair.base,
          value: amount,
          issuer: pair.baseIssuer,
        },
    };

    // Signer avec XUMM
    const result = await signTransaction(txjson);

    if (result?.signed) {
      alert("✅ Ordre placé!");
      setAmount("");
      refreshBalance();
    } else {
      alert("❌ Transaction annulée");
    }
  } catch (error) {
    alert("❌ Erreur: " + error.message);
  } finally {
    setIsProcessing(false);
  }
}, [/* deps */]);
```

**Flux :**
```
1. Validations (connecté, montant, balance)
2. Création txjson OfferCreate XRPL
3. Appel signTransaction() (contexte XUMM)
4. Modal QR XUMM s'affiche
5. User scanne → Signe
6. Backend détecte → Retourne txHash
7. Frontend affiche succès
8. Refresh balance
```

---

### Exemple d'utilisation complète

```jsx
import useTrade from '../hooks/useTrade';
import { useXcannesWS } from '../context/XcannesWSContext';

function TradingPanel({ pair }) {
  const { orderbooks } = useXcannesWS();
  const orderbook = orderbooks.get('XCS_XRP');
  
  // Calcul mid-price
  const marketPrice = orderbook 
    ? (orderbook.bids[0]?.price + orderbook.asks[0]?.price) / 2 
    : 0.00001;
  
  const trade = useTrade(pair, marketPrice);

  return (
    <div>
      {/* Mode switcher */}
      <div>
        <button onClick={() => trade.toggleMode('BUY')}>BUY</button>
        <button onClick={() => trade.toggleMode('SELL')}>SELL</button>
      </div>

      {/* Type switcher */}
      <div>
        <button onClick={() => trade.toggleOrderType('market')}>Market</button>
        <button onClick={() => trade.toggleOrderType('limit')}>Limit</button>
      </div>

      {/* Price (limit only) */}
      {trade.orderType === 'limit' && (
        <input
          type="number"
          value={trade.price}
          onChange={(e) => trade.updatePrice(e.target.value)}
        />
      )}

      {/* Amount */}
      <input
        type="number"
        value={trade.amount}
        onChange={(e) => trade.updateAmount(e.target.value)}
        placeholder="Amount"
      />

      {/* Percent buttons */}
      <div>
        <button onClick={() => trade.setPercent(25)}>25%</button>
        <button onClick={() => trade.setPercent(50)}>50%</button>
        <button onClick={() => trade.setPercent(100)}>MAX</button>
      </div>

      {/* Balance */}
      <div>Balance: {trade.balance.toFixed(2)}</div>

      {/* Total */}
      <div>Total: {trade.total}</div>

      {/* Submit */}
      <button 
        onClick={trade.placeOrder}
        disabled={!trade.isConnected || trade.isProcessing}
      >
        {trade.isProcessing ? 'Processing...' : `${trade.mode} ${pair.base}`}
      </button>
    </div>
  );
}
```

---

## 📊 useCandles1m.js

**Rôle** : Maintenir les 1440 dernières bougies 1m (24h) pour calcul % change indépendamment du timeframe affiché.

### Hook : `useCandles1m(pair)`

**Usage :**
```jsx
import { useCandles1m, compute24hPercentChange } from '../hooks/useCandles1m';

const { candles1m, loading, error } = useCandles1m('XCS/XRP');
const change = compute24hPercentChange(candles1m, livePrice);
```

**Paramètres :**
- `pair` (string) : Format `"XCS/XRP"`

**Retour :**
```jsx
{
  candles1m: [
    { time: 1732276800, open: 0.0001, high: 0.00011, low: 0.00009, close: 0.00010, volume: 1000 },
    // ... 1440 bougies
  ],
  loading: false,
  error: null
}
```

---

### Fonction : `compute24hPercentChange(candles1m, livePrice)`

**Rôle** : Calcule % change 24h à partir des bougies 1m.

**Paramètres :**
- `candles1m` (array) : Bougies 1m
- `livePrice` (number) : Prix live actuel (WebSocket)

**Retour :**
```jsx
{
  percent: 5.26,           // % change
  value: 0.000005,         // Valeur absolue change
  openPrice24h: 0.000095,  // Prix il y a 24h
  periodHours: 24.0        // Période réelle couverte
}
```

**Formule :**
```javascript
openPrice24h = candles1m[0].open  // Première bougie disponible
lastPrice = livePrice             // Prix WebSocket

value = lastPrice - openPrice24h
percent = (value / openPrice24h) × 100
```

**Exemple :**
```jsx
function PriceWithChange({ pair }) {
  const { orderbooks } = useXcannesWS();
  const { candles1m, loading } = useCandles1m(pair);
  
  const orderbook = orderbooks.get('XCS_XRP');
  const livePrice = orderbook?.asks[0]?.price || 0;
  
  const change = compute24hPercentChange(candles1m, livePrice);

  if (loading) return <div>Loading...</div>;

  return (
    <div>
      <div>Prix: {livePrice}</div>
      <div className={change.percent >= 0 ? 'text-green' : 'text-red'}>
        {change.percent >= 0 ? '+' : ''}{change.percent.toFixed(2)}%
      </div>
      <div>Période: {change.periodHours}h</div>
    </div>
  );
}
```

---

### Fonctionnalités

#### 1. **Fetch continu**

```jsx
useEffect(() => {
  const fetchCandles1m = async () => {
    const data = await xcannesApi.getKlines(pair, '1m', 1440);
    setCandles1m(data);
  };

  fetchCandles1m();

  // Refresh toutes les minutes
  const interval = setInterval(fetchCandles1m, 60000);

  return () => clearInterval(interval);
}, [pair]);
```

**Comportement :**
- Fetch initial au montage
- Refresh toutes les 60 secondes (nouvelle bougie 1m)
- Cleanup interval au unmount

---

#### 2. **Throttling**

```jsx
const lastFetchRef = useRef(0);

const fetchCandles1m = async () => {
  const now = Date.now();
  
  // Min 30s entre chaque fetch
  if (now - lastFetchRef.current < 30000) {
    return;
  }
  
  lastFetchRef.current = now;
  
  // Fetch...
};
```

**Raison :** Éviter surcharge API si composant re-render fréquemment.

---

#### 3. **Filtrage bougies valides**

```jsx
const validCandles = data
  .filter(c => c.open !== 0 || c.high !== 0 || c.low !== 0 || c.close !== 0)
  .sort((a, b) => a.time - b.time);
```

**Comportement :** Retire bougies vides (no data) et trie par timestamp.

---

## 🔗 Dépendances

**useXcannesAPI :**
- `lib/xcannesApi.js` : Wrapper fetch API
- Backend : `marketDataAPI` (port 3003)

**useTrade :**
- `context/XummContext.js` : Wallet, balance, signature
- Pair object avec `{ base, counter, baseIssuer }`

**useCandles1m :**
- `lib/xcannesApi.js`
- `utils/xrpl.js` : `getBookIdFromPair()`

---

## ⚠️ Points d'attention

### ✅ À FAIRE

**useTicker :**
- Cleanup interval au unmount
- Gérer loading/error dans UI
- Utiliser refreshInterval=0 si WebSocket suffit

**useTrade :**
- Vérifier `isConnected` avant afficher formulaire
- Valider montant > 0 et <= balance
- Afficher `isProcessing` pendant signature
- Refresh balance après trade

**useCandles1m :**
- Toujours vérifier `loading` avant afficher
- Gérer cas `candles1m.length === 0`
- Ne pas fetch si WebSocket fournit déjà data

---

### ❌ À ÉVITER

- Plusieurs `useTicker()` sur même paire (utiliser WebSocket)
- Oublier cleanup intervals
- Ignorer erreurs fetch
- Hardcoder issuers dans useTrade
- Fetch candles 1m trop fréquemment (throttling)

---

### 💡 Améliorations possibles

1. **useTicker :**
   - Cache avec TTL (éviter refetch si < 5s)
   - Support multi-paires (array)
   - WebSocket fallback

2. **useTrade :**
   - Historique ordres récents
   - Gas estimation (fees XRPL)
   - Preview transaction avant signature
   - Support stop-loss/take-profit

3. **useCandles1m :**
   - Cache IndexedDB (bougies historiques)
   - Compression données
   - Delta updates au lieu de full fetch

---

## 📚 Ressources

- **API Backend** : [marketDataAPI.md](../.copilot/services/marketDataAPI.md)
- **Contexts** : [contexts.md](contexts.md)
- **XRPL Transactions** : https://xrpl.org/transaction-types.html

---

_[Dernière mise à jour : 22 novembre 2025]_
