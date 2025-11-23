# ➕ Ajouter une nouvelle paire de trading

**Procédure complète pour ajouter une nouvelle paire XRPL sur XCANNES DEX**

---

## 📋 Prérequis

Avant d'ajouter une nouvelle paire, vous devez avoir :

1. ✅ **Currency code** du token (ex: `USD`, `BTC`, `XCS`)
2. ✅ **Issuer address** XRPL (ex: `rXXXXXXXXXXXXXXXXXXXX`)
3. ✅ **Vérifier liquidité** sur XRPL (orderbook existant)
4. ✅ **Trustline établie** (si token custom)
5. ✅ **Accès SSH** au serveur de production

---

## 🎯 Étapes

### 1. **Identifier les informations de la paire**

**Exemple : Ajouter `USD/XRP` (Bitstamp)**

```json
{
  "base": "USD",
  "counter": "XRP",
  "issuer": "rvYAfWj5gh67oV6fW32ZzP3Aw4Eubs59B"
}
```

**Format général :**
- **base** : Token principal (celui qui est échangé)
- **counter** : Token de cotation (XRP ou autre)
- **issuer** : Issuer du base token (obligatoire si ≠ XRP)
- **counterIssuer** : Issuer du counter token (obligatoire si ≠ XRP)

**Cas spéciaux :**
```json
// XRP est toujours natif (pas d'issuer)
{ "base": "XRP", "counter": "USD", "counterIssuer": "rXXX..." }

// Token vs Token (2 issuers)
{ 
  "base": "XCS", 
  "counter": "RLUSD",
  "issuer": "rBxQY3dc4mJtcDA5UgmLvtKsdc7vmCGgxx",
  "counterIssuer": "rMxCKbEDwqr76QuheSUMdEGf4B9xJ8m5De"
}
```

---

### 2. **Vérifier la paire sur XRPL**

**Tester avec `xrpl-cli` ou Bithomp :**

```bash
# Vérifier orderbook existe
curl -X POST https://xrplcluster.com/ \
  -H "Content-Type: application/json" \
  -d '{
    "method": "book_offers",
    "params": [{
      "taker_gets": {
        "currency": "USD",
        "issuer": "rvYAfWj5gh67oV6fW32ZzP3Aw4Eubs59B"
      },
      "taker_pays": { "currency": "XRP" },
      "limit": 5
    }]
  }'
```

**Vérifier sur Bithomp :**
```
https://bithomp.com/explorer/rvYAfWj5gh67oV6fW32ZzP3Aw4Eubs59B
```

**Indicateurs de liquidité :**
- ✅ Orderbook avec au moins 5 ordres
- ✅ Volume 24h > 100 XRP
- ✅ Trades récents (< 24h)

---

### 3. **Modifier `config/settings.json`**

**Fichier** : `/root/xcannes-dex/config/settings.json`

**Ajouter la paire dans l'array `pairs` :**

```json
{
  "wallets": [
    "sXXXXXXXXXXXXXXX",
    "sYYYYYYYYYYYYYYY"
  ],
  "pairs": [
    {
      "base": "XRP",
      "counter": "RLUSD",
      "counterIssuer": "rMxCKbEDwqr76QuheSUMdEGf4B9xJ8m5De"
    },
    {
      "base": "XCS",
      "counter": "XRP",
      "issuer": "rBxQY3dc4mJtcDA5UgmLvtKsdc7vmCGgxx"
    },
    {
      "base": "XCS",
      "counter": "RLUSD",
      "issuer": "rBxQY3dc4mJtcDA5UgmLvtKsdc7vmCGgxx",
      "counterIssuer": "rMxCKbEDwqr76QuheSUMdEGf4B9xJ8m5De"
    },
    {
      "base": "USD",
      "counter": "XRP",
      "issuer": "rvYAfWj5gh67oV6fW32ZzP3Aw4Eubs59B"
    }
  ],
  "botSettings": {
    "marketMaking": true,
    "maxSpread": 0.002,
    "minLiquidity": 0.05,
    "maxLiquidity": 0.2,
    "updateInterval": 180000,
    "minReserveXRP": 2,
    "skipOnError": true,
    "microPayments": true,
    "adaptToBalance": true
  }
}
```

**⚠️ Attention :**
- Respecter la syntaxe JSON (virgules, guillemets)
- Vérifier issuer address (40 caractères)
- Ne pas dupliquer paires existantes

---

### 4. **Modifier `config/displayPairs.json`** (Frontend)

**Fichier** : `/root/xcannes-dex/config/displayPairs.json`

**Ajouter la paire dans la catégorie appropriée :**

```json
{
  "description": "Paires actives XRPL sur le DEX Xcannes",
  "categories": {
    "xcannes_pairs": [
      {
        "name": "XRP/RLUSD",
        "base": "XRP",
        "counter": "RLUSD",
        "counterIssuer": "rMxCKbEDwqr76QuheSUMdEGf4B9xJ8m5De",
        "source": "Ripple",
        "description": "XRP vs Ripple USD - Stablecoin officiel",
        "icon": "🏦",
        "recommended": true
      },
      {
        "name": "USD/XRP",
        "base": "USD",
        "counter": "XRP",
        "issuer": "rvYAfWj5gh67oV6fW32ZzP3Aw4Eubs59B",
        "source": "Bitstamp",
        "description": "USD vs XRP - Bitstamp",
        "icon": "💵",
        "recommended": false
      }
    ]
  },
  "quickAccess": [
    "XRP/RLUSD",
    "XCS/XRP",
    "XCS/RLUSD",
    "USD/XRP"
  ]
}
```

**Champs :**
- `name` : Nom affiché (format `BASE/COUNTER`)
- `icon` : Emoji (🏦💵💎🪙💰)
- `recommended` : Badge "Recommandé"
- `description` : Description courte

---

### 5. **Valider la syntaxe JSON**

**Avant de redémarrer les services :**

```bash
# Tester settings.json
node -e "console.log(require('./config/settings.json'))"

# Tester displayPairs.json
node -e "console.log(require('./config/displayPairs.json'))"
```

**Si erreur :**
```
SyntaxError: Unexpected token } in JSON
```
→ Vérifier virgules, guillemets, accolades

---

### 6. **Redémarrer les services backend**

**Services à redémarrer :**
- `xcannes-orderbook` (orderbookReader)
- `xcannes-trades` (tradeHistoryReader)
- `xcannes-websocket` (websocketEnhanced)
- `xcannes-market-data` (marketDataAPI)

**Commandes :**

```bash
cd /root/xcannes-dex

# Redémarrer services impactés
pm2 restart xcannes-orderbook
pm2 restart xcannes-trades
pm2 restart xcannes-websocket
pm2 restart xcannes-market-data

# Vérifier status
pm2 status

# Vérifier logs
pm2 logs xcannes-orderbook --lines 20
pm2 logs xcannes-trades --lines 20
```

**Logs attendus :**

```
📡 Subscription BOOKS activée pour 4 paires
🎯 Paires: XRP/RLUSD, XCS/XRP, XCS/RLUSD, USD/XRP
```

---

### 7. **Vérifier la détection**

**Vérifier orderbook :**
```bash
pm2 logs xcannes-orderbook | grep "USD/XRP"
```

**Sortie attendue :**
```
📖 Carnet USD/XRP : 15 offres
✅ Sauvegardé USD/XRP → MongoDB
```

**Vérifier trades :**
```bash
pm2 logs xcannes-trades | grep "USD/XRP"
```

**Sortie attendue :**
```
✅ Trade détecté USD/XRP : 0.5000 @ 100 XRP
```

---

### 8. **Tester l'API**

**Test marketDataAPI :**

```bash
# Liste des paires
curl http://149.28.238.173:3003/api/v1/markets

# Ticker de la nouvelle paire
curl http://149.28.238.173:3003/api/v1/ticker?pair=USD_XRP

# Orderbook
curl http://149.28.238.173:3003/api/v1/orderbook?pair=USD_XRP

# Trades récents
curl http://149.28.238.173:3003/api/v1/trades?pair=USD_XRP&limit=10
```

**Réponse attendue :**
```json
{
  "symbol": "USD_XRP",
  "lastPrice": "0.5000",
  "bidPrice": "0.4995",
  "askPrice": "0.5005",
  "volume24h": "15000.0000",
  "high24h": "0.5100",
  "low24h": "0.4900",
  "changePercent24h": "2.45"
}
```

---

### 9. **Tester le frontend**

**Recharger le frontend :**
```bash
cd /root/xcannes-dex/Xcannes-
npm run dev
```

**Vérifier dans le navigateur :**
```
http://149.28.238.173:2500/dex
```

**Points de vérification :**
1. ✅ Nouvelle paire visible dans dropdown
2. ✅ Chart affiche données
3. ✅ PriceTicker affiche prix
4. ✅ Orderbook se charge
5. ✅ Trading panel fonctionne

---

### 10. **Vérifier MongoDB**

**Connexion MongoDB :**
```bash
mongo xcannes_dex
```

**Vérifier trades :**
```javascript
db.trades.find({ pair: "USD/XRP" }).sort({ timestamp: -1 }).limit(5).pretty()
```

**Vérifier orderbooks :**
```javascript
db.orderbooks.find({ pair: "USD/XRP" }).sort({ timestamp: -1 }).limit(1).pretty()
```

**Vérifier candles :**
```javascript
db.candles_1h.find({ pair: "USD/XRP" }).sort({ time: -1 }).limit(5).pretty()
```

---

## 🔍 Troubleshooting

### ❌ Paire non détectée

**Symptôme :** Logs ne montrent pas la nouvelle paire

**Causes possibles :**
1. Erreur syntaxe JSON → Tester avec `node -e`
2. Service non redémarré → `pm2 restart`
3. Issuer incorrect → Vérifier sur Bithomp

**Solution :**
```bash
# Vérifier config
cat config/settings.json | grep "USD"

# Redémarrer tous les services
pm2 restart all

# Vérifier logs d'erreur
pm2 logs --err
```

---

### ❌ Pas de trades détectés

**Symptôme :** Orderbook OK mais pas de trades

**Causes possibles :**
1. Paire peu liquide (pas de trades récents)
2. Subscription XRPL pas active

**Solution :**
```bash
# Vérifier subscription active
pm2 logs xcannes-trades | grep "Subscription BOOKS"

# Forcer un restart
pm2 restart xcannes-trades

# Vérifier XRPL connection
pm2 logs xcannes-trades | grep "connected"
```

---

### ❌ Erreur "issuer manquant"

**Symptôme :**
```
⚠️ Skip USD/XRP : issuer BASE manquant
```

**Cause :** Token custom sans issuer

**Solution :**
```json
// Ajouter l'issuer
{
  "base": "USD",
  "counter": "XRP",
  "issuer": "rvYAfWj5gh67oV6fW32ZzP3Aw4Eubs59B"  // ← Ajouter cette ligne
}
```

---

### ❌ Frontend ne charge pas la paire

**Symptôme :** Paire non visible dans dropdown

**Causes possibles :**
1. `displayPairs.json` pas mis à jour
2. Frontend cache

**Solution :**
```bash
# Vérifier displayPairs.json
cat config/displayPairs.json | grep "USD/XRP"

# Redémarrer frontend
cd Xcannes-
npm run dev

# Hard refresh navigateur : Ctrl + Shift + R
```

---

## 🧪 Checklist de validation

Avant de considérer l'ajout terminé, vérifier :

- [ ] ✅ Paire ajoutée dans `settings.json`
- [ ] ✅ Paire ajoutée dans `displayPairs.json`
- [ ] ✅ JSON valide (pas d'erreur syntaxe)
- [ ] ✅ Services PM2 redémarrés
- [ ] ✅ Logs montrent la nouvelle paire
- [ ] ✅ Orderbook détecté (logs `orderbookReader`)
- [ ] ✅ Trades détectés (logs `tradeHistoryReader`)
- [ ] ✅ API `/ticker` retourne données
- [ ] ✅ API `/orderbook` retourne données
- [ ] ✅ Frontend affiche paire dans dropdown
- [ ] ✅ Chart affiche données
- [ ] ✅ MongoDB contient trades/candles
- [ ] ✅ WebSocket push temps réel

---

## 📝 Exemple complet

### Ajouter `BTC/XRP` (Bitstamp)

**1. Informations :**
```
Currency: BTC
Issuer: rvYAfWj5gh67oV6fW32ZzP3Aw4Eubs59B
Counter: XRP (natif)
```

**2. settings.json :**
```json
{
  "pairs": [
    // ... paires existantes
    {
      "base": "BTC",
      "counter": "XRP",
      "issuer": "rvYAfWj5gh67oV6fW32ZzP3Aw4Eubs59B"
    }
  ]
}
```

**3. displayPairs.json :**
```json
{
  "name": "BTC/XRP",
  "base": "BTC",
  "counter": "XRP",
  "issuer": "rvYAfWj5gh67oV6fW32ZzP3Aw4Eubs59B",
  "source": "Bitstamp",
  "description": "Bitcoin vs XRP - Bitstamp",
  "icon": "₿",
  "recommended": false
}
```

**4. Redémarrer :**
```bash
pm2 restart xcannes-orderbook xcannes-trades xcannes-websocket xcannes-market-data
```

**5. Vérifier :**
```bash
curl http://149.28.238.173:3003/api/v1/ticker?pair=BTC_XRP
```

---

## ⚠️ Points d'attention

### ✅ À faire

1. **Vérifier liquidité XRPL** avant d'ajouter
2. **Tester JSON syntax** avant restart
3. **Backup configs** avant modification
4. **Monitorer logs** après restart
5. **Tester API** avant annoncer

### ❌ À éviter

1. Ajouter paires sans liquidité (orderbook vide)
2. Oublier `issuer` pour tokens custom
3. Dupliquer paires existantes
4. Redémarrer sans vérifier logs
5. Modifier configs en production sans backup

---

## 📚 Ressources

- **XRPL Explorers** :
  - Bithomp : https://bithomp.com/
  - XRPScan : https://xrpscan.com/
  - XRPL.org : https://livenet.xrpl.org/

- **Documentation** :
  - [settings.json structure](../services/orderbookReader.md)
  - [Backend overview](../BACKEND.md)
  - [API endpoints](../services/marketDataAPI.md)

- **Commandes utiles** :
  - PM2 : `pm2 list`, `pm2 logs`, `pm2 restart`
  - MongoDB : `mongo xcannes_dex`
  - API test : `curl http://149.28.238.173:3003/api/v1/...`

---

_[Dernière mise à jour : 22 novembre 2025]_
