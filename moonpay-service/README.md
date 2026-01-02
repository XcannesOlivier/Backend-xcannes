# 🌙 MoonPay Service - Infrastructure dédiée XCannes

> **Status:** ACTIVE  
> **Last Reviewed:** 2026-01-01

> Service backend isolé pour l'intégration complète MoonPay (KYC, Buy, Sell, Webhooks)

## 📐 Architecture

```
┌─────────────────────────────────────────────────────────┐
│  Frontend Next.js (Port 2500)                           │
│  → Xcannes-/pages/api/moonpay/*                        │
│     (Proxies légers)                                    │
└────────────────────┬────────────────────────────────────┘
                     │
                     ▼
┌─────────────────────────────────────────────────────────┐
│  MoonPay Service (Port 3010)                            │
│  ├── Routes KYC                                         │
│  ├── Routes Buy/Sell                                    │
│  ├── Routes Transactions                                │
│  └── Webhook Handler                                    │
└────────────────────┬────────────────────────────────────┘
                     │
        ┌────────────┴──────────────┐
        │                           │
        ▼                           ▼
┌──────────────────┐      ┌──────────────────┐
│  MoonPay API     │      │  MongoDB         │
│  (External)      │      │  (Local)         │
└──────────────────┘      └──────────────────┘
```

## 📁 Structure des fichiers

```
moonpay-service/
├── server.js                    # Point d'entrée du serveur Express
├── package.json                 # Dépendances Node.js
├── config/
│   └── moonpay.config.js       # Configuration centralisée
├── controllers/
│   ├── kycController.js        # Logique métier KYC
│   ├── buyController.js        # Logique métier Buy/Sell
│   └── webhookController.js    # Logique métier Webhooks
├── services/
│   └── moonpayClient.js        # Client API MoonPay (singleton)
├── models/
│   ├── moonpayTransaction.js   # Schema transactions
│   ├── kycStatus.js            # Schema statuts KYC
│   └── webhookLog.js           # Schema logs webhooks
├── routes/
│   ├── kyc.routes.js           # Routes /kyc/*
│   ├── buy.routes.js           # Routes /buy/*, /sell/*, /transactions/*
│   └── webhook.routes.js       # Routes /webhook/*
└── utils/
    ├── logger.js               # Winston logger dédié
    └── errorHandler.js         # Gestion d'erreurs centralisée
```

## 🚀 Installation

### 1. Installer les dépendances

```bash
cd /root/xcannes-dex/moonpay-service
npm install
```

### 2. Configurer les variables d'environnement

Les variables sont chargées depuis `/root/xcannes-dex/.env` via PM2.

Ajouter dans `.env` :

```bash
# MoonPay Service
MOONPAY_SERVICE_PORT=3010
MOONPAY_SERVICE_HOST=localhost

# MoonPay API
MOONPAY_API_KEY=pk_test_VOTRE_CLE_ICI
MOONPAY_SECRET_KEY=sk_test_VOTRE_CLE_ICI
MOONPAY_ENVIRONMENT=sandbox  # sandbox | production

# MongoDB
MONGODB_URI=mongodb://localhost:27017/xcannes

# App
NEXT_PUBLIC_APP_URL=http://149.28.238.173:2500
LOG_LEVEL=info
```

### 3. Démarrer le service

#### Avec PM2 (Production)

```bash
cd /root/xcannes-dex
pm2 restart moonpay-service
pm2 logs moonpay-service
```

#### En développement (local)

```bash
cd /root/xcannes-dex/moonpay-service
npm run dev
```

## 📡 API Endpoints

### Base URL
```
http://localhost:3010
```

### Health Check
```
GET /health
```

### KYC Routes

#### Vérifier le statut KYC
```
GET /kyc/status/:walletAddress
```

#### Générer l'URL du widget KYC
```
POST /kyc/generate-url
Body: { "walletAddress": "rXXX...", "options": {} }
```

#### Forcer le rafraîchissement du KYC
```
POST /kyc/refresh/:walletAddress
```

#### Historique KYC
```
GET /kyc/history/:walletAddress
```

### Buy/Sell Routes

#### Générer l'URL du widget Buy
```
POST /buy/generate-url
Body: {
  "walletAddress": "rXXX...",
  "currencyCode": "xrp",
  "baseCurrencyCode": "eur",
  "baseCurrencyAmount": "100"
}
```

#### Générer l'URL du widget Sell
```
POST /sell/generate-url
Body: {
  "walletAddress": "rXXX...",
  "currencyCode": "xrp",
  "quoteCurrencyCode": "eur"
}
```

### Transactions Routes

#### Historique des transactions
```
GET /transactions/:walletAddress?limit=50&status=completed&type=buy
```

#### Détails d'une transaction
```
GET /transactions/details/:transactionId
```

#### Statistiques
```
GET /transactions/stats/:walletAddress
```

### Webhook Routes

#### Endpoint webhook MoonPay
```
POST /webhook
Headers: { "moonpay-signature": "..." }
```

#### Logs des webhooks (admin)
```
GET /webhook/logs?limit=50&eventType=transaction_updated
```

#### Retraiter un webhook échoué
```
POST /webhook/retry/:logId
```

## 🗄️ Collections MongoDB

### moonpaytransactions
```javascript
{
  moonpayTransactionId: String,
  walletAddress: String,
  type: 'buy' | 'sell',
  status: 'pending' | 'completed' | 'failed',
  fiatCurrency: String,
  fiatAmount: Number,
  cryptoCurrency: String,
  cryptoAmount: Number,
  kycStatus: String,
  rawData: Object,
  createdAt: Date,
  completedAt: Date
}
```

### kycstatuses
```javascript
{
  walletAddress: String,
  moonpayCustomerId: String,
  status: 'not_started' | 'pending' | 'approved' | 'failed',
  moonpayStatus: String,
  rawData: Object,
  lastCheckedAt: Date,
  approvedAt: Date,
  createdAt: Date
}
```

### webhooklogs
```javascript
{
  eventId: String,
  eventType: String,
  payload: Object,
  signature: String,
  verified: Boolean,
  processed: Boolean,
  processedAt: Date,
  createdAt: Date
}
```

## 📊 Logs

### Fichiers de logs

```
/root/xcannes-dex/logs/
├── moonpay.log           # Tous les logs
├── moonpay-error.log     # Erreurs uniquement
├── moonpay-error.log     # PM2 stdout
└── moonpay-out.log       # PM2 stderr
```

### Consulter les logs

```bash
# Logs en temps réel
pm2 logs moonpay-service

# Logs dans fichiers
tail -f /root/xcannes-dex/logs/moonpay.log
tail -f /root/xcannes-dex/logs/moonpay-error.log
```

## 🔒 Sécurité

### Signatures
Toutes les communications avec MoonPay sont signées avec HMAC-SHA256.

### Rate Limiting
100 requêtes par IP par fenêtre de 15 minutes.

### Helmet
Headers de sécurité HTTP appliqués.

### CORS
Uniquement les origines autorisées peuvent accéder à l'API.

## 🧪 Tests

### Test manuel du service

```bash
# Health check
curl http://localhost:3010/health

# Test KYC status
curl -X GET http://localhost:3010/kyc/status/rXXXXXXXXXX

# Test génération URL KYC
curl -X POST http://localhost:3010/kyc/generate-url \
  -H "Content-Type: application/json" \
  -d '{"walletAddress": "rXXXXXXXXXX"}'
```

## 🔄 Workflow complet

### 1. KYC Flow

```
1. User connecte XUMM
   ↓
2. Frontend → /api/moonpay/kyc-status
   ↓
3. Proxy → moonpay-service:3010/kyc/status/:wallet
   ↓
4. Service → MoonPay API (vérifier customer)
   ↓
5. Response: status = "not_started"
   ↓
6. Frontend affiche panel KYC
   ↓
7. User clique "Vérifier"
   ↓
8. Frontend → /api/moonpay/generate-kyc-url
   ↓
9. Service génère URL signée
   ↓
10. Modal KYC s'ouvre avec iframe
    ↓
11. User complète KYC sur MoonPay
    ↓
12. MoonPay → Webhook → moonpay-service:3010/webhook
    ↓
13. Service met à jour MongoDB (status = "approved")
    ↓
14. Frontend rafraîchit le statut
```

### 2. Buy Flow

```
1. User vérifié (KYC approved)
   ↓
2. User clique "Buy"
   ↓
3. Frontend → /api/moonpay/generate-buy-url
   ↓
4. Service vérifie KYC status
   ↓
5. Service génère URL signée
   ↓
6. Widget Buy s'ouvre
   ↓
7. User paie avec carte
   ↓
8. MoonPay → Webhook (transaction_created)
   ↓
9. Service enregistre transaction
   ↓
10. MoonPay envoie XRP → wallet XUMM
    ↓
11. MoonPay → Webhook (transaction_updated: completed)
    ↓
12. Service met à jour transaction
    ↓
13. User notifié (optionnel via WebSocket)
```

## 🐛 Troubleshooting

### Service ne démarre pas

```bash
# Vérifier les logs
pm2 logs moonpay-service --lines 100

# Vérifier les erreurs
cat /root/xcannes-dex/logs/moonpay-error.log

# Vérifier la config
pm2 show moonpay-service
```

### MongoDB connection error

```bash
# Vérifier que MongoDB est lancé
systemctl status mongod

# Ou
ps aux | grep mongo

# Tester la connexion
mongo --eval "db.adminCommand('ping')"
```

### MoonPay API errors

```bash
# Vérifier les clés dans .env
grep MOONPAY /root/xcannes-dex/.env

# Tester manuellement
curl -X GET "https://api.sandbox.moonpay.com/v3/currencies" \
  -H "X-Api-Key: VOTRE_CLE"
```

### Webhooks ne sont pas reçus

1. Vérifier que le service est accessible depuis internet
2. Configurer l'URL webhook dans MoonPay Dashboard
3. Vérifier les logs de webhooks: `GET /webhook/logs`

## 📈 Monitoring

### PM2 Monitoring

```bash
# Status de tous les services
pm2 status

# Monitoring en temps réel
pm2 monit

# Redémarrer
pm2 restart moonpay-service

# Recharger (zero-downtime)
pm2 reload moonpay-service
```

### Métriques MongoDB

```bash
# Nombre de transactions
mongo xcannes --eval "db.moonpaytransactions.count()"

# Transactions récentes
mongo xcannes --eval "db.moonpaytransactions.find().sort({createdAt:-1}).limit(5).pretty()"

# Statuts KYC
mongo xcannes --eval "db.kycstatuses.aggregate([{$group:{_id:'$status',count:{$sum:1}}}])"
```

## 🔄 Mises à jour

### Mettre à jour le service

```bash
cd /root/xcannes-dex/moonpay-service
npm install  # Si nouvelles dépendances
pm2 reload moonpay-service
```

### Passer en production

1. Obtenir les clés production MoonPay
2. Mettre à jour `.env`:
   ```bash
   MOONPAY_API_KEY=pk_live_...
   MOONPAY_SECRET_KEY=sk_live_...
   MOONPAY_ENVIRONMENT=production
   ```
3. Redémarrer:
   ```bash
   pm2 restart moonpay-service
   ```

## 📞 Support

- **Logs**: `/root/xcannes-dex/logs/moonpay*.log`
- **MoonPay Docs**: https://docs.moonpay.com/
- **MoonPay Support**: support@moonpay.com
- **Dashboard**: https://www.moonpay.com/dashboard

---

**Version**: 1.0.0  
**Dernière mise à jour**: Décembre 2025
