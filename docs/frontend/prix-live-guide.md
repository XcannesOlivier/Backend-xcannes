# 🎨 Guide d'utilisation - Prix Live Pyth

Ce guide explique comment le système détecte et affiche les prix live pour les différentes catégories de paires.

## 🔍 Détection automatique de catégorie

Le composant `XrplCandleChartRaw` détecte automatiquement la catégorie de la paire affichée et applique le bon mécanisme de prix live.

### Exemples d'utilisation

```jsx
// Paire XRPL (système original inchangé)
<XrplCandleChartRaw 
  pair="XRP/RLUSD"    // ✅ Détecté comme 'xrpl'
  interval="1m"       // → WebSocket orderbook XRPL
/>

// Paire Forex (nouveau système Pyth)
<XrplCandleChartRaw 
  pair="EUR/USD"      // ✅ Détecté comme 'forex'
  interval="1h"       // → useExternalPrice (polling 5s)
/>

// Crypto Pyth
<XrplCandleChartRaw 
  pair="BTC/USD"      // ✅ Détecté comme 'crypto'
  interval="1d"       // → useExternalPrice (polling 5s)
/>

// Commodities
<XrplCandleChartRaw 
  pair="XAU/USD"      // ✅ Détecté comme 'commodity'
  interval="4h"       // → useExternalPrice (polling 5s)
/>

// Exotic (PAS de live)
<XrplCandleChartRaw 
  pair="USD/BRL"      // ⏸️ Détecté comme 'exotic'
  interval="1h"       // → Pas de prix live (MongoDB uniquement)
/>
```

## ⚙️ Fonctionnement interne

Le hook `useExternalPrice` est automatiquement activé/désactivé selon :
- `isExternal && !isExotic` → Actif (polling 5s)
- `isXRPL` → Désactivé (WebSocket XRPL utilisé à la place)
- `isExotic` → Désactivé (pas de live)

```javascript
// Code simplifié du composant
const pairCategory = useMemo(() => getPairCategory(pair), [pair]);
const isXRPL = pairCategory === 'xrpl';
const isExternal = ['crypto', 'forex', 'commodity'].includes(pairCategory);
const isExotic = pairCategory === 'exotic';

// Hook prix live Pyth (activé seulement si externe et non-exotic)
const { price: externalPrice } = useExternalPrice(
  isExternal && !isExotic ? pair : null,  // null = désactivé
  pairCategory
);
```

## 📊 Structure des marchés

### XRPL
- XRP/RLUSD
- XCS/XRP
- XCS/RLUSD
- **→ WebSocket XRPL (latence < 100ms)**

### Forex
- EUR/USD, EUR/GBP, EUR/JPY, etc.
- GBP/USD, GBP/JPY, etc.
- **→ Prix live Pyth (polling 5s)**

### Crypto
- BTC/USD
- ETH/USD
- XRP/USD
- **→ Prix live Pyth (polling 5s)**

### Commodities
- XAU/USD (Or)
- XAG/USD (Argent)
- XPT/USD (Platine)
- XPD/USD (Palladium)
- OIL/USD (Pétrole)
- **→ Prix live Pyth (polling 5s)**

### Exotic
- USD/BRL, USD/CLP, USD/INR, USD/TRY, etc.
- **→ PAS de prix live (MongoDB refresh uniquement)**

## 🔄 Flux de données

### XRPL (XRP/RLUSD, XCS/XRP, XCS/RLUSD)
```
XRPL Node → WebSocket → XcannesWSContext → orderbooks Map
                                                  ↓
                                        updateCurrentCandle()
                                                  ↓
                                         Chart (temps réel)

Performance: < 100ms latence
```

### PYTH (crypto, forex, commodity)
```
Hermes API → pythPriceFeed.js (10s) → Redis → MarketDataAPI
                                                      ↓
                                        useExternalPrice (5s poll)
                                                      ↓
                                            updateCurrentCandle()
                                                      ↓
                                              Chart (quasi temps réel)

Performance: 5-10s latence
```

### EXOTIC (pas de live)
```
Hermes API → pythPriceFeed.js (10s) → MongoDB → Chart (refresh manuel)

Performance: Pas de mise à jour automatique
```

## ⚠️ Notes importantes

1. **XRPL Protection** : Les effets WebSocket XRPL ont tous une garde `if (!isXRPL) return;` qui garantit qu'ils ne s'activent JAMAIS pour d'autres paires.

2. **Exotic Exclusion** : Les paires exotic n'activent PAS le hook useExternalPrice. Elles utilisent uniquement les données MongoDB.

3. **Performance** :
   - XRPL: < 100ms (WebSocket direct)
   - Pyth: 5-10s (polling API)
   - Cache API: 3s TTL

4. **Fallback** : Si le service Pyth est down, les paires externes afficheront les dernières données MongoDB disponibles (sans live).

## 🧪 Debugging

Dans la console du navigateur :

```javascript
// Pour paires XRPL:
[Chart] 🔌 Abonnement à: XCS_XRP
[Chart] 📊 % 24h calculé: { openPrice24h: 0.000123, currentPrice: 0.000125, percent: '+1.62%' }

// Pour paires Pyth:
[Chart] 📈 Prix live Pyth reçu pour EUR/USD: 1.15757
[useExternalPrice] Fetch EUR/USD: 1.15757 (age: 2s)

// Pour paires Exotic:
(Pas de logs de prix live - normal)
```

## 📚 Fichiers clés

- `/hooks/useExternalPrice.js` → Hook prix live Pyth
- `/components/XrplCandleChartRaw.jsx` → Composant chart principal
- `/lib/xcannesApi.js` → Client API
- `/services/pythPriceFeed.js` → Service backend Pyth (backend)
- `/services/marketDataAPI.js` → API REST backend (backend)

## 📖 Documentation complète

Voir `/docs/backend/pyth-live-implementation.md` pour le guide complet d'implémentation.
