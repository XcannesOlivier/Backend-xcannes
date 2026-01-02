# 📊 Format du canal WebSocket `eod-summary`

> **Status:** ACTIVE  
> **Last Reviewed:** 2026-01-01

## Vue d'ensemble

Le canal `eod-summary` diffuse toutes les secondes un snapshot complet de toutes les paires de marché (XRPL, Forex Fawaz, Crypto Pyth) en un seul message agrégé.

**Avantages :**
- ✅ 1 seule subscription au lieu de 49
- ✅ Bande passante optimisée (~17KB/s)
- ✅ Cohérence des données (snapshot atomique)
- ✅ Throttle backend (1s)

---

## Structure du message WebSocket

```json
{
  "type": "eod-summary",
  "channel": "eod-summary",
  "data": {
    "pairs": [ /* Array<Pair> - voir ci-dessous */ ],
    "timestamp": 1734048123456,
    "count": 49
  }
}
```

### Champs racine

| Champ | Type | Description |
|-------|------|-------------|
| `type` | `string` | Toujours `"eod-summary"` |
| `channel` | `string` | Toujours `"eod-summary"` |
| `data` | `object` | Payload contenant les paires |

### Champs `data`

| Champ | Type | Description |
|-------|------|-------------|
| `pairs` | `Array<Pair>` | Tableau de toutes les paires (voir format ci-dessous) |
| `timestamp` | `number` | Timestamp du broadcast (ms depuis epoch) |
| `count` | `number` | Nombre de paires (doit égaler `pairs.length`) |

---

## Format d'une paire (`Pair`)

```typescript
interface Pair {
  symbol: string;           // Format: "BASE_QUOTE" (ex: "EUR_USD", "BTC_USD", "XCS_XRP")
  lastPrice: string;        // Prix actuel (8 décimales)
  bidPrice: string;         // Prix d'achat (8 décimales)
  askPrice: string;         // Prix de vente (8 décimales)
  change24h: string;        // Variation absolue 24h
  changePercent24h: string; // Variation en % 24h (ex: "0.12" = +0.12%)
  high24h: string;          // Plus haut 24h (8 décimales)
  low24h: string;           // Plus bas 24h (8 décimales)
  volume24h: string;        // Volume 24h (4 décimales)
  sparkline24h: number[];   // Mini-graphique 24h (jusqu'à 24 points)
  timestamp: number;        // Timestamp de mise à jour (ms)
  source: string;           // Source: "fawaz" | "pyth" | "xrpl" | "cache"
}
```

---

## Exemple complet de message

```json
{
  "type": "eod-summary",
  "channel": "eod-summary",
  "data": {
    "pairs": [
      {
        "symbol": "EUR_USD",
        "lastPrice": "1.05234567",
        "bidPrice": "1.05230000",
        "askPrice": "1.05240000",
        "change24h": "0.00123456",
        "changePercent24h": "0.12",
        "high24h": "1.05500000",
        "low24h": "1.04800000",
        "volume24h": "125000000.0000",
        "sparkline24h": [1.052, 1.053, 1.054, 1.053, 1.052, 1.051, 1.052],
        "timestamp": 1734048123000,
        "source": "fawaz"
      },
      {
        "symbol": "BTC_USD",
        "lastPrice": "42350.12345678",
        "bidPrice": "42350.12345678",
        "askPrice": "42350.12345678",
        "change24h": "0",
        "changePercent24h": "0.00",
        "high24h": "42350.12345678",
        "low24h": "42350.12345678",
        "volume24h": "0.0000",
        "sparkline24h": [],
        "timestamp": 1734048123456,
        "source": "pyth"
      },
      {
        "symbol": "XCS_XRP",
        "lastPrice": "0.00125000",
        "bidPrice": "0.00124500",
        "askPrice": "0.00125500",
        "change24h": "0.00001234",
        "changePercent24h": "0.99",
        "high24h": "0.00126000",
        "low24h": "0.00123000",
        "volume24h": "1234567.8900",
        "sparkline24h": [0.00124, 0.00125, 0.00125, 0.00124],
        "timestamp": 1734048123000,
        "source": "xrpl"
      }
    ],
    "timestamp": 1734048123456,
    "count": 3
  }
}
```

---

## Particularités par source

### 🏦 Fawaz (Forex EOD)

**Paires typiques :** `EUR_USD`, `GBP_USD`, `USD_JPY`, etc.

| Champ | Valeur |
|-------|--------|
| `source` | `"fawaz"` ou `"cache"` |
| `bidPrice` / `askPrice` | ✅ Valeurs réelles distinctes |
| `change24h` / `changePercent24h` | ✅ Calculés depuis données EOD |
| `high24h` / `low24h` | ✅ Valeurs réelles |
| `volume24h` | ✅ Volume réel |
| `sparkline24h` | ✅ Array avec ~24 points |

### 🌐 Pyth (Crypto/Matières)

**Paires typiques :** `BTC_USD`, `ETH_USD`, `XAU_USD`, etc.

| Champ | Valeur |
|-------|--------|
| `source` | `"pyth"` |
| `bidPrice` / `askPrice` | ⚠️ Égaux à `lastPrice` (pas de spread) |
| `change24h` / `changePercent24h` | ⚠️ Toujours `"0"` / `"0.00"` |
| `high24h` / `low24h` | ⚠️ Égaux à `lastPrice` |
| `volume24h` | ⚠️ Toujours `"0.0000"` |
| `sparkline24h` | ⚠️ Array vide `[]` |

### 🔷 XRPL (Tokens natifs)

**Paires typiques :** `XCS_XRP`, `XCS_RLUSD`, etc.

| Champ | Valeur |
|-------|--------|
| `source` | `"xrpl"` ou `"cache"` |
| `bidPrice` / `askPrice` | ✅ Valeurs réelles du carnet d'ordres |
| `change24h` / `changePercent24h` | ✅ Calculés depuis historique |
| `high24h` / `low24h` | ✅ Valeurs réelles |
| `volume24h` | ✅ Volume réel |
| `sparkline24h` | ✅ Array avec ~24 points |

---

## Validation des données

### Règles de validation

1. **Structure :**
   - `type` DOIT être `"eod-summary"`
   - `channel` DOIT être `"eod-summary"`
   - `data.pairs` DOIT être un tableau non vide
   - `data.count` DOIT égaler `data.pairs.length`

2. **Paires :**
   - Tous les champs obligatoires présents
   - `symbol` au format `BASE_QUOTE` (avec underscore)
   - Prix sous forme de string avec 8 décimales max
   - `source` dans `["fawaz", "pyth", "xrpl", "cache"]`
   - `timestamp` récent (< 5 minutes)

3. **Cohérence :**
   - `lastPrice` > 0
   - `bidPrice` ≤ `lastPrice` ≤ `askPrice` (sauf Pyth)
   - `low24h` ≤ `lastPrice` ≤ `high24h`
   - `sparkline24h` contient uniquement des nombres

### Script de validation

Utilisez le script fourni pour valider automatiquement :

```bash
node scripts/monitoring/checkEodSummaryFormat.js
```

Ce script :
- ✅ Vérifie la structure du message
- ✅ Valide chaque paire
- ✅ Détecte les incohérences
- ✅ Génère un rapport détaillé

---

## Fréquence et performance

| Métrique | Valeur |
|----------|--------|
| **Fréquence broadcast** | 1 message/seconde |
| **Throttle backend** | 1000ms |
| **Taille message** | ~17 KB (49 paires) |
| **Nombre de paires** | ~49 (variable selon cache) |
| **Bande passante/client** | ~17 KB/s |

---

## Utilisation frontend

### Subscription

```javascript
import { useXcannesWS } from '@/context/XcannesWSContext';

function MyComponent() {
  const { tickers, tickersVersion, subscribe, unsubscribe } = useXcannesWS();
  
  useEffect(() => {
    subscribe("eod-summary", "all");
    
    return () => {
      unsubscribe("eod-summary", "all");
    };
  }, []);
  
  // tickers est une Map<symbol, Pair>
  const eurUsd = tickers.get("EUR_USD");
}
```

### Contexte `XcannesWSContext`

Le contexte écoute automatiquement `eod-summary` et met à jour :
- `tickers` : Map contenant toutes les paires
- `tickersVersion` : Compteur incrémenté à chaque update (pour forcer re-render)

---

## Notes techniques

### Backend (`websocketEnhanced.js`)

1. **Agrégation** (ligne 668-735) :
   - Collecte `marketCache.tickers` (XRPL + Fawaz)
   - Collecte `marketCache.external` (Pyth)
   - Merge en tableau `allPairs`
   - Broadcast throttlé à 1s

2. **Sources du cache** :
   - Redis `ticker:update:${pair}` → tickers
   - Redis `pyth:price:update` → external

3. **Déduplication** :
   - Pyth n'est ajouté QUE si absent des tickers

### Évolution future

- [ ] Ajouter stats 24h pour Pyth (via MongoDB)
- [ ] Compresser le message (gzip WebSocket)
- [ ] Pagination si > 100 paires
- [ ] Delta encoding (envoyer uniquement changements)

---

## Troubleshooting

### Aucun message reçu

1. Vérifier la connexion WebSocket
2. Vérifier la subscription : `subscribe("eod-summary", "all")`
3. Vérifier les logs serveur : `pm2 logs websocketEnhanced`

### Messages incomplets

1. Vérifier le cache Redis : `redis-cli KEYS ticker:*`
2. Vérifier les services : `pm2 ls`
3. Relancer : `pm2 restart fawazForexFeed pythPriceFeed`

### Données obsolètes

1. Vérifier le timestamp des paires
2. Vérifier les logs `[EOD Summary]`
3. Relancer le broadcast : `pm2 restart websocketEnhanced`

---

## Références

- **Service backend :** `/services/websocketEnhanced.js`
- **Contexte frontend :** `/Xcannes-/context/XcannesWSContext.js`
- **Composant utilisateur :** `/Xcannes-/components/dex/EodExchangeSection.jsx`
- **Script validation :** `/scripts/monitoring/checkEodSummaryFormat.js`
