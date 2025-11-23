# � Structure Backend

Arborescence détaillée du backend XCANNES DEX (`/root/xcannes-dex/`)

---

## 📍 Localisation

**Chemin** : `/root/xcannes-dex/`  
**Serveur** : VPS Vultr `149.28.238.173`  
**OS** : Ubuntu  
**Process Manager** : PM2

---

## 🌳 Arborescence complète

```
/root/xcannes-dex/
│
├── services/                          # 🔧 Services PM2 (5 processus)
│   │
│   ├── xrplClient.js                  # 🌐 Client XRPL
│   │   • Connexion au réseau XRPL
│   │   • Souscriptions aux paires
│   │   • Gestion reconnexion
│   │   • WebSocket XRPL
│   │
│   ├── orderbookReader.js             # 📊 Lecteur Orderbooks
│   │   • PM2: xcannes-orderbook
│   │   • Lit orderbooks temps réel
│   │   • Calcule spreads
│   │   • Écrit dans MongoDB
│   │
│   ├── tradeHistoryReader.js          # 📈 Lecteur Trades
│   │   • PM2: xcannes-trades
│   │   • Détecte trades XRPL
│   │   • Filtre paires configurées
│   │   • Écrit dans MongoDB
│   │
│   ├── apiServer.js                   # 🌐 API REST
│   │   • PM2: xcannes-api
│   │   • Port: 3001
│   │   • Endpoints: /api/v1/*
│   │   • CORS configuré
│   │
│   ├── websocketEnhanced.js           # 🔌 WebSocket Serveur
│   │   • PM2: xcannes-websocket
│   │   • Port: 3002
│   │   • Push temps réel
│   │   • Protocol custom
│   │
│   └── marketDataAPI.js               # 📊 Market Data API
│       • PM2: xcannes-market-data
│       • Port: 3003
│       • Cache en mémoire
│       • Optimisé performance
│
├── utils/                             # 🛠️ Utilitaires
│   │
│   ├── mongoClient.js                 # 💾 Client MongoDB
│   │   • Connexion MongoDB local
│   │   • Helpers CRUD
│   │   • Gestion collections
│   │   • Index automatiques
│   │
│   ├── candlestickGenerator.js        # 📊 Génération Chandeliers
│   │   • Agrège trades → candles
│   │   • Timeframes: 1m, 5m, 15m, 1h, 4h, 1d
│   │   • Upsert dans MongoDB
│   │   • Calcul OHLCV
│   │
│   ├── technicalIndicators.js         # 📈 Indicateurs Techniques
│   │   • SMA, EMA
│   │   • RSI, MACD
│   │   • Bollinger Bands
│   │   • Volume analysis
│   │
│   ├── tradeTracker.js                # 🎯 Tracking Trades
│   │   • Suivi transactions
│   │   • Déduplication (txHash)
│   │   • Stats temps réel
│   │
│   ├── currency.js                    # 💱 Gestion Devises
│   │   • Conversion montants
│   │   • Format XRPL
│   │   • Précision décimales
│   │
│   └── xrplHelpers.js                 # 🔧 Helpers XRPL
│       • Fonctions utilitaires XRPL
│       • Parsing transactions
│       • Validation addresses
│
├── config/                            # ⚙️ Configuration
│   │
│   ├── settings.json                  # 🔴 PRODUCTION
│   │   {
│   │     "xrpl": {
│   │       "server": "wss://...",
│   │       "network": "mainnet"
│   │     },
│   │     "mongodb": {
│   │       "uri": "mongodb://localhost:27017",
│   │       "database": "xcannes_dex"
│   │     },
│   │     "api": {
│   │       "port": 3001,
│   │       "cors": ["*"]
│   │     }
│   │   }
│   │
│   └── displayPairs.json              # 📊 Paires de Trading
│       [
│         {
│           "symbol": "XCS_XRP",
│           "base": "XCS",
│           "quote": "XRP",
│           "issuer": "rXXXXXXXXXXXXXXX"
│         }
│       ]
│
├── scripts/                           # 📜 Scripts Maintenance
│   │
│   ├── health-check.sh                # ✅ Santé système
│   │   • Vérifie PM2
│   │   • Vérifie MongoDB
│   │   • Vérifie ports
│   │   • Logs résumé
│   │
│   ├── monitor-trades.sh              # 📊 Monitoring Trades
│   │   • Suit trades temps réel
│   │   • Affiche statistiques
│   │   • Watch mode
│   │
│   ├── check-mongodb.sh               # 💾 Vérification MongoDB
│   │   • Connexion DB
│   │   • Compte documents
│   │   • Taille collections
│   │   • Dernières données
│   │
│   ├── safe-restart.sh                # 🔄 Restart Sécurisé
│   │   • Stop graceful
│   │   • Backup logs
│   │   • Restart services
│   │   • Validation post-restart
│   │
│   ├── backup.sh                      # 💾 Backup
│   │   • Backup MongoDB
│   │   • Backup configs
│   │   • Archive logs
│   │   • Rotation backups
│   │
│   ├── network-config.sh              # 🌐 Config Réseau
│   ├── verify-3-pairs.sh              # ✅ Vérif Paires
│   ├── check-import-status.sh         # 📊 Status Import
│   │
│   └── generateSyntheticHistory*.js   # 🔬 Génération Données
│       • generateSyntheticHistory.js
│       • generateSyntheticHistory4h.js
│       • generateSyntheticHistory4h-v2.js
│
├── tests/                             # 🧪 Tests Backend
│   └── [À compléter]
│
├── public/                            # 📦 Assets Publics Backend
│   └── [Fichiers statiques]
│
├── ecosystem.config.js                # 🚀 Configuration PM2
│   module.exports = {
│     apps: [
│       { name: "xcannes-orderbook", script: "services/orderbookReader.js" },
│       { name: "xcannes-trades", script: "services/tradeHistoryReader.js" },
│       { name: "xcannes-api", script: "services/apiServer.js" },
│       { name: "xcannes-websocket", script: "services/websocketEnhanced.js" },
│       { name: "xcannes-market-data", script: "services/marketDataAPI.js" }
│     ]
│   }
│
└── package.json                       # 📦 Dépendances
    {
      "dependencies": {
        "express": "^4.x",
        "mongodb": "^7.x",
        "xrpl": "^4.x",
        "ws": "^8.x",
        "cors": "^2.x",
        ...
      }
    }
```

---

## 🔌 Ports utilisés

| Service | Port | Process PM2 | Description |
|---------|------|-------------|-------------|
| **API REST** | 3001 | xcannes-api | Endpoints REST |
| **WebSocket** | 3002 | xcannes-websocket | Push temps réel |
| **Market Data** | 3003 | xcannes-market-data | API marché |
| **MongoDB** | 27017 | mongod | Base de données |

---

## 📊 Services PM2

### Vue d'ensemble

```bash
pm2 status

┌─────────────────────┬────────┬─────────┐
│ Name                │ Status │ CPU/Mem │
├─────────────────────┼────────┼─────────┤
│ xcannes-orderbook   │ online │ 5% /250M│
│ xcannes-trades      │ online │ 8% /300M│
│ xcannes-api         │ online │ 3% /150M│
│ xcannes-websocket   │ online │ 4% /180M│
│ xcannes-market-data │ online │ 2% /120M│
└─────────────────────┴────────┴─────────┘
```

### Rôles

1. **xcannes-orderbook** : Lit orderbooks XRPL → MongoDB
2. **xcannes-trades** : Lit trades XRPL → MongoDB
3. **xcannes-api** : Expose REST API → Frontend
4. **xcannes-websocket** : Push temps réel → Frontend
5. **xcannes-market-data** : API marché optimisée

---

## 💾 MongoDB Collections

```
xcannes_dex/
├── trades              # Historique trades
├── candles_1m          # Chandeliers 1 minute
├── candles_5m          # Chandeliers 5 minutes
├── candles_15m         # Chandeliers 15 minutes
├── candles_1h          # Chandeliers 1 heure
├── candles_4h          # Chandeliers 4 heures
├── candles_1d          # Chandeliers 1 jour
└── market_stats        # Stats quotidiennes
```

---

## 🔗 Liens utiles

- **Documentation services** → `.copilot/services/`
- **Architecture complète** → `.copilot/architecture/project-structure.md`

---

_[Dernière mise à jour : À définir]_
