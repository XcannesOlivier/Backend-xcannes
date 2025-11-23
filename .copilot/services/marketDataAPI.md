# � marketDataAPI.js

**API REST avancée avec cache et indicateurs techniques**

---

## 📍 Localisation

**Fichier** : `services/marketDataAPI.js`  
**Service PM2** : `xcannes-market-data`  
**Type** : Serveur HTTP REST  
**Port** : `3003` (configurable via `MARKET_API_PORT`)  
**Dépendances** : xrplClient, mongoClient, candlestickGenerator, technicalIndicators, tradeTracker

---

## 🎯 Rôle

Le **marketDataAPI** est une **API REST avancée** qui expose les données de marché avec **cache**, **indicateurs techniques** et **historique MongoDB**.

**Responsabilités :**
1. ✅ Exposer endpoints REST complets (`/ticker`, `/orderbook`, `/klines`, `/indicators`)
2. ✅ Cache en mémoire (tickers: 5s, candles: 1min)
3. ✅ Génération de chandeliers (candlesticks) OHLCV
4. ✅ Calcul d'indicateurs techniques (SMA, EMA, RSI, MACD, Bollinger)
5. ✅ Accès historique MongoDB (candles + trades)
6. ✅ Stats 24h (volume, high, low, change%)
7. ✅ Support paires trading + paires display

**⚠️ Ce serveur écoute en continu** sur le port 3003.

---

## 🔧 Configuration

### Variables d'environnement

```bash
# .env
MARKET_API_PORT=3003
ALLOWED_ORIGINS=*    # ou https://xcannes.com
```

### Timeframes supportés

```javascript
const TIMEFRAMES = {
  '1m': 60,
  '5m': 300,
  '15m': 900,
  '1h': 3600,
  '4h': 14400,
  '1d': 86400
};
```

---

## 📡 Endpoints principaux

### 1. **GET /api/v1/markets** - Liste paires trading

**Réponse :**
```json
{
  "success": true,
  "data": [
    {
      "symbol": "XCS_XRP",
      "base": "XCS",
      "quote": "XRP",
      "marketMaking": true
    }
  ]
}
```

---

### 2. **GET /api/v1/ticker?pair=XCS_XRP** - Prix + stats 24h

**Cache** : 5 secondes

**Réponse :**
```json
{
  "success": true,
  "data": {
    "symbol": "XCS_XRP",
    "lastPrice": "0.00010000",
    "bidPrice": "0.00009900",
    "askPrice": "0.00010100",
    "high24h": "0.00010500",
    "low24h": "0.00009500",
    "volume24h": "15000.0000",
    "changePercent24h": "5.26",
    "tradeCount24h": 42
  }
}
```

---

### 3. **GET /api/v1/orderbook?pair=XCS_XRP** - Carnet d'ordres

**Réponse :**
```json
{
  "success": true,
  "data": {
    "symbol": "XCS_XRP",
    "bids": [
      { "price": "0.00009900", "amount": "1000.00000000", "total": "0.99" }
    ],
    "asks": [
      { "price": "0.00010100", "amount": "500.00000000", "total": "0.505" }
    ]
  }
}
```

---

### 4. **GET /api/v1/trades?pair=XCS_XRP** - Trades récents

**Réponse :**
```json
{
  "success": true,
  "data": {
    "symbol": "XCS_XRP",
    "trades": [
      {
        "id": "A1B2C3D4...",
        "timestamp": 1732276800000,
        "price": "0.00010000",
        "amount": "150.0000",
        "side": "buy"
      }
    ]
  }
}
```

---

### 5. **GET /api/v1/klines?pair=XCS_XRP&interval=1h** - Chandeliers

**Cache** : 1 minute

**Paramètres :**
- `interval` : `1m`, `5m`, `15m`, `1h`, `4h`, `1d`
- `limit` : Nombre de bougies (défaut: 100)

**Réponse :**
```json
{
  "success": true,
  "data": {
    "symbol": "XCS_XRP",
    "interval": "1h",
    "candles": [
      {
        "time": 1732276800,
        "open": "0.00010000",
        "high": "0.00010500",
        "low": "0.00009500",
        "close": "0.00010200",
        "volume": "1500.0000"
      }
    ]
  }
}
```

---

### 6. **GET /api/v1/indicators?pair=XCS_XRP&indicators=sma20,rsi**

**Indicateurs supportés :**
- `sma20`, `sma50`, `sma200` : Moyennes mobiles simples
- `ema12`, `ema26`, `ema50` : Moyennes mobiles exponentielles
- `rsi` : RSI (14 périodes)
- `bollinger` : Bandes de Bollinger
- `macd` : MACD
- `volume` : Volume coloré
- `atr` : Average True Range
- `vwap` : VWAP

**Réponse :**
```json
{
  "success": true,
  "data": {
    "symbol": "XCS_XRP",
    "interval": "1h",
    "indicators": {
      "sma20": [0.00010100, 0.00010150, ...],
      "rsi": [45.2, 52.8, 61.3, ...]
    }
  }
}
```

---

### 7. **GET /api/v1/klines/history** - Historique MongoDB

**Rôle** : Historique long terme (1000+ candles).

**Paramètres :**
- `pair`, `interval`, `limit`
- `startTime`, `endTime` (optionnels)

**⚠️ Nécessite MongoDB connecté.**

---

### 8. **GET /api/v1/trades/history** - Historique trades MongoDB

**Limite max** : 10000 trades.

---

## 💾 Cache en mémoire

```javascript
const cache = {
  tickers: new Map(),      // TTL: 5s
  candles: new Map()       // TTL: 1min
};
```

**Exemple :**
```javascript
const cached = cache.tickers.get(cacheKey);
if (cached && Date.now() - cached.timestamp < 5000) {
  return cached.data;  // Cache hit
}
```

---

## 🔗 Dépendances

| Module | Utilisation |
|--------|-------------|
| **xrplClient** | Connexion XRPL |
| **mongoClient** | Historique (candles, trades) |
| **candlestickGenerator** | Génération OHLCV |
| **technicalIndicators** | SMA, RSI, MACD... |
| **tradeTracker** | Stats 24h mémoire |
| **settings.json** | Paires trading |
| **displayPairs.json** | Paires display |

---

## ⚠️ Points d'attention

### ✅ À FAIRE
- Surveiller taille du cache
- Monitorer rate-limiting XRPL
- Vérifier MongoDB connecté avant `/history`
- Logger erreurs 500

### ❌ À ÉVITER
- `ALLOWED_ORIGINS=*` en production
- Cache trop long (données stale)
- Ignorer erreurs MongoDB

### 💡 Améliorations possibles
1. **Redis** pour cache distribué
2. **Compression gzip**
3. **Rate limiting** par IP
4. **WebSocket push** tickers
5. **Swagger/OpenAPI** docs
6. **Pagination** `/trades/history`

---

## 🔧 Commandes PM2

```bash
pm2 status xcannes-market-data
pm2 logs xcannes-market-data
pm2 restart xcannes-market-data
```

---

## 🧪 Tests

```bash
curl http://149.28.238.173:3003/health
curl "http://149.28.238.173:3003/api/v1/ticker?pair=XCS_XRP"
curl "http://149.28.238.173:3003/api/v1/klines?pair=XCS_XRP&interval=1h"
curl "http://149.28.238.173:3003/api/v1/indicators?pair=XCS_XRP&indicators=sma20,rsi"
```

---

## 📚 Ressources

- **XRPL book_offers** : https://xrpl.org/book_offers.html
- **TradingView Charts** : https://tradingview.github.io/lightweight-charts/

---

_[Dernière mise à jour : À définir]_
