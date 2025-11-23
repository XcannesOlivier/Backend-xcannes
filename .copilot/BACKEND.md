# 📡 BACKEND - Vue d'ensemble

**Architecture backend complète du XCANNES DEX**

---

## 🎯 Architecture générale

Le backend est une **architecture microservices** avec **5 services Node.js** orchestrés par PM2, communiquant avec XRPL et MongoDB.

**Note** : Le projet utilise aussi 1 service frontend (`xcannes-frontend`) géré par PM2, mais ce document concerne uniquement les **services backend**.

```
┌─────────────────────────────────────────────────────────────┐
│                        XRPL LEDGER                          │
│         (wss://xrplcluster.com, wss://s1.ripple.com)        │
└────────────────┬───────────────────────────────────────────┘
                 │
                 │ WebSocket Connections
                 │
    ┌────────────┴────────────────────────────────────┐
    │                                                  │
    ▼                                                  ▼
┌─────────────────────┐                    ┌──────────────────────┐
│  orderbookReader    │                    │  tradeHistoryReader  │
│  (port: -)          │                    │  (port: -)           │
│  PM2: xcannes-      │                    │  PM2: xcannes-       │
│      orderbook      │                    │      trades          │
│                     │                    │                      │
│  Lit orderbooks     │                    │  Détecte trades      │
│  toutes les 30s     │                    │  en temps réel       │
│  → MongoDB          │                    │  → MongoDB           │
└──────────┬──────────┘                    └──────────┬───────────┘
           │                                          │
           │                                          │
           ▼                                          ▼
    ┌──────────────────────────────────────────────────────────┐
    │                     MongoDB Local                        │
    │                   (xcannes_dex DB)                       │
    │                                                           │
    │  Collections:                                            │
    │  • trades          : Trades XRPL                         │
    │  • orderbooks      : Snapshots orderbooks                │
    │  • candles_1m/5m/15m/1h/4h/1d : Chandeliers             │
    │  • market_stats    : Stats agrégées                      │
    └────────────────┬─────────────────────────────────────────┘
                     │
                     │ Lecture données
                     │
    ┌────────────────┴──────────────────────────────────┐
    │                                                    │
    ▼                                                    ▼
┌─────────────────────┐  ┌──────────────────────┐  ┌──────────────────────┐
│   apiServer         │  │  websocketEnhanced   │  │  marketDataAPI       │
│   (port: 3001)      │  │  (port: 3002)        │  │  (port: 3003)        │
│   PM2: xcannes-api  │  │  PM2: xcannes-       │  │  PM2: xcannes-       │
│                     │  │      websocket       │  │      market-data     │
│                     │  │                      │  │                      │
│   REST API simple   │  │  WebSocket push      │  │  REST API avancée    │
│   /health           │  │  temps réel          │  │  + Indicateurs       │
│   /pairs            │  │  ticker/orderbook    │  │  + Cache             │
│   /orderbook        │  │  Broadcast clients   │  │  + MongoDB history   │
└──────────┬──────────┘  └──────────┬───────────┘  └──────────┬───────────┘
           │                        │                          │
           │                        │                          │
           └────────────────────────┴──────────────────────────┘
                                    │
                                    │ HTTP/WebSocket
                                    │
                             ┌──────▼──────┐
                             │   FRONTEND  │
                             │ (port: 2500)│
                             │  Next.js    │
                             └─────────────┘
```

---

## 🔧 Services PM2

| Service | Port | Rôle | Type | Doc |
|---------|------|------|------|-----|
| **xcannes-orderbook** | - | Lecture orderbooks XRPL | Loop (30s) | [orderbookReader.md](services/orderbookReader.md) |
| **xcannes-trades** | - | Détection trades temps réel | WebSocket XRPL | [tradeHistoryReader.md](services/tradeHistoryReader.md) |
| **xcannes-api** | 3001 | API REST simple | HTTP Server | [apiServer.md](services/apiServer.md) |
| **xcannes-websocket** | 3002 | WebSocket push clients | WebSocket Server | [websocketEnhanced.md](services/websocketEnhanced.md) |
| **xcannes-market-data** | 3003 | API REST avancée + cache | HTTP Server | [marketDataAPI.md](services/marketDataAPI.md) |

**Module commun :** [xrplClient.md](services/xrplClient.md) (utilisé par tous les services)

### Commandes PM2

```bash
# Voir tous les services
pm2 status

# Logs de tous les services
pm2 logs

# Redémarrer tous les services backend
pm2 restart xcannes-orderbook xcannes-trades xcannes-api xcannes-websocket xcannes-market-data

# Arrêter tous
pm2 stop all

# Démarrer avec ecosystem.config.js
pm2 start ecosystem.config.js
```

---

## 📊 Flux de données

### 1. **Collecte de données XRPL**

```
XRPL Ledger
    ↓
    ├─→ orderbookReader (polling 30s)
    │   └─→ MongoDB (collection: orderbooks)
    │
    └─→ tradeHistoryReader (WebSocket subscription)
        └─→ MongoDB (collection: trades)
```

**orderbookReader** : Lit les carnets d'ordres toutes les 30 secondes via `book_offers`.

**tradeHistoryReader** : Subscribe aux books XRPL et détecte les trades en temps réel (ModifiedNode + DeletedNode).

---

### 2. **Exposition des données**

```
MongoDB / XRPL
    ↓
    ├─→ apiServer (port 3001)
    │   • /health : Health check
    │   • /pairs : Liste paires
    │   • /orderbook : Orderbook depuis XRPL
    │
    ├─→ websocketEnhanced (port 3002)
    │   • ticker:PAIR : Prix temps réel
    │   • orderbook:PAIR : Orderbook push
    │   • Broadcast vers clients abonnés
    │
    └─→ marketDataAPI (port 3003)
        • /api/v1/ticker : Prix + stats 24h
        • /api/v1/orderbook : Orderbook
        • /api/v1/trades : Trades récents
        • /api/v1/klines : Chandeliers OHLCV
        • /api/v1/indicators : SMA, RSI, MACD...
        • /api/v1/klines/history : Historique MongoDB
```

**apiServer** : API REST simple, fetch XRPL en temps réel.

**websocketEnhanced** : WebSocket bidirectionnel, push temps réel vers frontend.

**marketDataAPI** : API REST avancée avec cache (5s tickers, 1min candles), indicateurs techniques, historique MongoDB.

---

### 3. **Consommation frontend**

```
Frontend Next.js (port 2500)
    ↓
    ├─→ HTTP REST : marketDataAPI (port 3003)
    │   • Charger données initiales
    │   • Chandeliers pour graphiques
    │   • Indicateurs techniques
    │
    └─→ WebSocket : websocketEnhanced (port 3002)
        • Updates temps réel
        • Prix live
        • Orderbook live
```

---

## 🗄️ MongoDB

### Base de données : `xcannes_dex`

| Collection | Rôle | Écrit par | Lu par |
|------------|------|-----------|--------|
| **trades** | Trades exécutés | tradeHistoryReader | marketDataAPI |
| **orderbooks** | Snapshots orderbooks | orderbookReader | - |
| **candles_1m** | Chandeliers 1 minute | candlestickGenerator | marketDataAPI |
| **candles_5m** | Chandeliers 5 minutes | candlestickGenerator | marketDataAPI |
| **candles_15m** | Chandeliers 15 minutes | candlestickGenerator | marketDataAPI |
| **candles_1h** | Chandeliers 1 heure | candlestickGenerator | marketDataAPI |
| **candles_4h** | Chandeliers 4 heures | candlestickGenerator | marketDataAPI |
| **candles_1d** | Chandeliers 1 jour | candlestickGenerator | marketDataAPI |
| **market_stats** | Stats agrégées | - | marketDataAPI |

### Commandes MongoDB

```bash
# Se connecter
mongo xcannes_dex

# Voir les collections
show collections

# Compter trades
db.trades.count()

# Derniers trades
db.trades.find().sort({ timestamp: -1 }).limit(5).pretty()

# Stats candles
db.candles_1h.count()

# Supprimer vieux trades (> 30 jours)
db.trades.deleteMany({ timestamp: { $lt: new Date(Date.now() - 30*86400000) }})
```

---

## 🔗 Dépendances partagées

### Modules utils/

| Module | Rôle | Utilisé par |
|--------|------|-------------|
| **xrplClient.js** | Connexion XRPL avec fallback | TOUS les services |
| **mongoClient.js** | Connexion MongoDB | orderbookReader, tradeHistoryReader, marketDataAPI |
| **xrplHelpers.js** | Helpers XRPL (parseAmount, matchesPair) | tradeHistoryReader, websocketEnhanced, marketDataAPI |
| **currency.js** | Conversion format devises | marketDataAPI |
| **candlestickGenerator.js** | Génération chandeliers OHLCV | marketDataAPI |
| **technicalIndicators.js** | Calcul SMA, RSI, MACD... | marketDataAPI |
| **tradeTracker.js** | Stats 24h en mémoire | marketDataAPI |

### Config

| Fichier | Rôle |
|---------|------|
| **settings.json** | 3 paires de trading actives (XCS/XRP...) |
| **displayPairs.json** | 50+ paires d'affichage (BTC/XRP, ETH/XRP...) |
| **.env** | Variables d'environnement (ports, XRPL URLs) |

---

## 🚀 Démarrage

### Ordre de démarrage recommandé

1. **MongoDB** (doit être running)
```bash
sudo systemctl start mongod
sudo systemctl status mongod
```

2. **Services backend** (PM2)
```bash
cd /root/xcannes-dex
pm2 start ecosystem.config.js
pm2 status
```

3. **Frontend** (port 2500)
```bash
cd /root/xcannes-dex/Xcannes-
npm run dev
```

### Vérification santé

```bash
# Health checks
curl http://149.28.238.173:3001/health
curl http://149.28.238.173:3003/health

# WebSocket test
wscat -c ws://149.28.238.173:3002

# Logs
pm2 logs --lines 50
```

---

## 🔧 Configuration ports

| Service | Port | Variable env |
|---------|------|--------------|
| apiServer | 3001 | `API_PORT` |
| websocketEnhanced | 3002 | `WS_PORT` |
| marketDataAPI | 3003 | `MARKET_API_PORT` |
| Frontend (dev) | 2500 | - |
| MongoDB | 27017 | - |

**CORS** : Configuré via `ALLOWED_ORIGINS` (défaut: `*`)

---

## ⚠️ Points d'attention

### ✅ À surveiller

1. **Rate-limiting XRPL** : ✅ **RÉSOLU** (Buffer 50s dans tradeHistoryReader - 22 Nov 2025)
2. **Taille MongoDB** : Collections trades/candles grandissent rapidement
3. **Cache memory** : marketDataAPI garde des caches en RAM
4. **WebSocket connections** : websocketEnhanced gère plusieurs clients
5. **PM2 memory** : Surveiller l'utilisation mémoire de chaque service

### 🐛 Problème Résolu : Rate-Limiting XRPL (22 Nov 2025)

**Symptômes :**
- Bougies ne se créaient pas en temps réel
- Logs : "⚠️ XRPL WebSocket déconnecté (1000)"
- Erreur XRPL : "slowDown" (code 10)

**Cause racine :**
Trop de requêtes XRPL combinées :
- websocketEnhanced : ~600 req/min (12 req × 50 tx/min)
- orderbookReader : 6 req/min
- marketDataAPI : Variable selon traffic
- **TOTAL : ~850 req/min >> Limite XRPL (~200 req/min)**

**Solution appliquée :**
Buffer 50s dans `tradeHistoryReader.js` :
- Accumule les transactions en mémoire
- Traite par batch toutes les 50 secondes
- Réduit la charge de traitement de 95%
- Aucune perte de données

**Résultat :**
- ✅ Bougies créées minute par minute
- ✅ Pas de déconnexion WebSocket
- ✅ Trades enregistrés sans perte
- ✅ Système 100% opérationnel

### 🔴 Zones sensibles

- **xrplClient.js** : Connexion critique, utilisée partout
- **tradeHistoryReader.js** : Détection trades = données critiques
- **ecosystem.config.js** : Configuration PM2 des 5 services
- **settings.json** : Paires actives (market making)

### 💡 Optimisations possibles

1. **Redis** : Remplacer cache mémoire (marketDataAPI)
2. **Load balancer** : Nginx devant les APIs
3. **Clustering** : PM2 cluster mode pour APIs
4. **MongoDB sharding** : Si volume très élevé
5. **XRPL node local** : Éviter dépendance clusters publics
6. **Monitoring** : Prometheus + Grafana
7. **Alertes** : Si service PM2 down ou MongoDB déconnecté

---

## 🐛 Debugging

### Bougies ne se créent pas en temps réel

**Diagnostic rapide :**
```bash
# 1. Vérifier les trades dans MongoDB
mongosh xcannes_dex --quiet --eval 'db.trades.find({symbol: "XRP_RLUSD"}).sort({timestamp: -1}).limit(1).toArray()'
# Si dernier trade > 2 minutes → Problème tradeHistoryReader

# 2. Vérifier le buffer tradeHistoryReader
pm2 logs xcannes-trades --lines 50 --nostream | grep "Traitement batch"
# Doit afficher : ⚡ Traitement batch: X transactions toutes les 50s

# 3. Vérifier l'API bougies
curl -s "http://localhost:3003/api/v1/klines?pair=XRP_RLUSD&interval=1m&limit=2"
# Dernière bougie doit être < 2 minutes

# 4. Solution : Redémarrer le service
pm2 restart xcannes-trades
```

### Tous les services down

```bash
# Vérifier PM2
pm2 list
pm2 logs --err

# Redémarrer
pm2 restart all

# Si échec, kill et restart
pm2 kill
pm2 start ecosystem.config.js
```

### Service spécifique crashe

```bash
# Identifier le service
pm2 status

# Logs détaillés
pm2 logs xcannes-trades --lines 200

# Restart individuel
pm2 restart xcannes-trades
```

### MongoDB déconnecté

```bash
# Vérifier MongoDB
sudo systemctl status mongod

# Redémarrer MongoDB
sudo systemctl restart mongod

# Tester connexion
mongo xcannes_dex --eval "db.stats()"

# Restart services qui utilisent MongoDB
pm2 restart xcannes-orderbook xcannes-trades xcannes-market-data
```

### XRPL déconnecté

```bash
# Tester connexion XRPL
node -e "require('./services/xrplClient').connectXRPL().then(() => console.log('OK'))"

# Si timeout, vérifier fallback
# xrplClient essaie automatiquement plusieurs endpoints
```

### Ports occupés

```bash
# Vérifier ports utilisés
sudo netstat -tulpn | grep :3001
sudo netstat -tulpn | grep :3002
sudo netstat -tulpn | grep :3003

# Tuer processus sur un port
sudo fuser -k 3001/tcp
```

---

## 📚 Documentation détaillée

- **Services** : Voir `/root/xcannes-dex/.copilot/services/`
  - [xrplClient.md](services/xrplClient.md)
  - [orderbookReader.md](services/orderbookReader.md)
  - [tradeHistoryReader.md](services/tradeHistoryReader.md)
  - [apiServer.md](services/apiServer.md)
  - [websocketEnhanced.md](services/websocketEnhanced.md)
  - [marketDataAPI.md](services/marketDataAPI.md)

- **Architecture** : Voir `/root/xcannes-dex/.copilot/architecture/`
  - [backend-structure.md](architecture/backend-structure.md)
  - [project-structure.md](architecture/project-structure.md)

---

## 🔄 Workflow typique

### Ajout d'une nouvelle paire

1. Ajouter dans `config/settings.json`
2. Redémarrer services PM2 :
   ```bash
   pm2 restart xcannes-orderbook xcannes-trades
   ```
3. Vérifier logs :
   ```bash
   pm2 logs xcannes-orderbook | grep "nouvelle_paire"
   ```

### Ajout d'un endpoint API

1. Éditer `services/marketDataAPI.js`
2. Ajouter route dans `routes` object
3. Restart service :
   ```bash
   pm2 restart xcannes-market-data
   ```
4. Tester :
   ```bash
   curl http://149.28.238.173:3003/api/v1/nouvelle-route
   ```

### Maintenance MongoDB

```bash
# Backup
mongodump --db xcannes_dex --out /backup/xcannes-$(date +%Y%m%d)

# Nettoyer vieux trades (> 90 jours)
mongo xcannes_dex --eval "db.trades.deleteMany({ timestamp: { \$lt: new Date(Date.now() - 90*86400000) }})"

# Rebuild index
mongo xcannes_dex --eval "db.trades.reIndex()"

# Stats espace disque
mongo xcannes_dex --eval "db.stats(1024*1024)"
```

---

_[Dernière mise à jour : 22 novembre 2025]_
