# 🎉 Installation MoonPay Complétée

> **Status:** ARCHIVED  
> **Last Reviewed:** 2026-01-01  
> **Superseded By:** `docs/40_integrations/moonpay/MOONPAY_INSTALLATION_COMPLETE.md`

## ✅ Statut de l'installation

**Date:** 18 Décembre 2024  
**Service:** moonpay-service  
**Port:** 3010  
**Statut:** ✅ Online et opérationnel

---

## 📋 Ce qui a été créé

### 1. Infrastructure Backend (`/moonpay-service`)

#### Services
- `moonpayClient.js` - Client API MoonPay centralisé
  - Génération de signatures HMAC-SHA256
  - Méthodes: generateKycUrl, generateBuyUrl, getKycStatus
  - Vérification des webhooks

#### Controllers
- `kycController.js` - Gestion KYC
  - generateKycUrl: Génère URL d'iframe KYC
  - getKycStatus: Récupère statut KYC utilisateur
  - Stockage statut en MongoDB

- `buyController.js` - Gestion achats
  - generateBuyUrl: Génère URL widget MoonPay
  - getTransactions: Liste historique achats
  - Stockage transactions en MongoDB

- `webhookController.js` - Webhooks MoonPay
  - handleWebhook: Réception événements MoonPay
  - Vérification signature HMAC
  - Mise à jour statuts KYC/transactions

#### Models (MongoDB)
- `moonpayTransaction.js` - Transactions fiat→crypto
- `kycStatus.js` - Statuts KYC utilisateurs
- `webhookLog.js` - Logs événements webhooks

#### Routes
- `kyc.routes.js` - `/api/kyc/*`
- `buy.routes.js` - `/api/buy/*`
- `webhook.routes.js` - `/api/webhook`

#### Configuration
- `moonpay.config.js` - Configuration centralisée
- `.env` - Variables d'environnement:
  - `MOONPAY_API_KEY` (pk_test_...)
  - `MOONPAY_SECRET_KEY` (sk_test_...)
  - `MOONPAY_BASE_URL` (sandbox/production)

#### Sécurité
- Winston logger (moonpay.log, moonpay-error.log)
- Helmet (sécurité HTTP)
- CORS configuré
- Rate limiting: 100 req/15min
- Validation signatures HMAC

---

### 2. Frontend Next.js (`/Xcannes-`)

#### API Proxies (`/pages/api/moonpay/`)
- `kyc-status.js` - Proxy vers moonpay-service:3010
- `generate-kyc-url.js` - Génération URL KYC
- `generate-buy-url.js` - Génération URL achat
- `webhook.js` - Réception webhooks
- `transactions.js` - Historique transactions

#### Composants React
- `MoonPayKYCModal.jsx` - Modal KYC avec iframe MoonPay
  - États: not_started, pending, approved, failed
  - Écoute postMessage (MoonPay SDK)
  - Design XCannes UI

- `KYCStatusBadge.jsx` - Badge statut KYC
  - Affichage compact avec icône
  - Couleurs adaptées au statut

- `KYCStatusPanel.jsx` - Panel détaillé KYC
  - Affichage complet du statut
  - Bouton "Verify Identity"
  - Intégré dans WalletDashboard

#### Modifications
- `WalletDashboard.jsx` - Ajout panel KYC
  - loadKycStatus() au mount
  - Affichage conditionnel du panel
  - Intégration MoonPayKYCModal

---

## 🔧 Configuration PM2

### Fichier `ecosystem.config.js`
```javascript
{
  name: 'moonpay-service',
  script: 'moonpay-service/server.js',
  instances: 1,
  exec_mode: 'fork',
  env: {
    NODE_ENV: 'production',
    PORT: 3010
  }
}
```

### Commandes PM2
```bash
# Démarrer le service
pm2 start ecosystem.config.js --only moonpay-service

# Redémarrer
pm2 restart moonpay-service

# Logs
pm2 logs moonpay-service

# Statut
pm2 status
```

---

## 🔑 Variables d'environnement requises

### Fichier `/root/xcannes-dex/.env`
```env
# MoonPay Configuration (SANDBOX)
MOONPAY_API_KEY=pk_test_your_publishable_key
MOONPAY_SECRET_KEY=sk_test_your_secret_key
MOONPAY_BASE_URL=https://buy-sandbox.moonpay.com

# MongoDB (existant)
MONGODB_URI=mongodb://localhost:27017/xcannes-dex
```

⚠️ **IMPORTANT:** Les clés actuelles sont des placeholders. Vous devez:
1. Créer un compte sur https://www.moonpay.com/dashboard
2. Activer le mode Sandbox
3. Récupérer vos clés API de test (pk_test_... et sk_test_...)
4. Remplacer dans `.env`
5. Redémarrer: `pm2 restart moonpay-service xcannes-frontend`

---

## 🚀 Endpoints disponibles

### Service Backend (port 3010)

#### Health Check
```bash
GET http://localhost:3010/health
Response: { "success": true, "status": "healthy", "mongodb": "connected" }
```

#### KYC
```bash
# Générer URL KYC
POST http://localhost:3010/api/kyc/generate-url
Body: { "walletAddress": "rN7n7otQDd6FczFgLdlqtyMVrn3eDe4jAW" }

# Statut KYC
GET http://localhost:3010/api/kyc/status/:walletAddress
```

#### Buy
```bash
# Générer URL d'achat
POST http://localhost:3010/api/buy/generate-url
Body: {
  "walletAddress": "rN7n7otQDd6FczFgLdlqtyMVrn3eDe4jAW",
  "currencyCode": "XRP",
  "baseCurrencyAmount": "100"
}

# Historique transactions
GET http://localhost:3010/api/buy/transactions/:walletAddress
```

#### Webhooks
```bash
POST http://localhost:3010/api/webhook
Headers: { "moonpay-signature": "..." }
Body: { "type": "transaction_created", "data": {...} }
```

---

### Frontend API Proxies (port 2500)

Les mêmes endpoints sont disponibles via Next.js:
- `http://149.28.238.173:2500/api/moonpay/kyc-status/[address]`
- `http://149.28.238.173:2500/api/moonpay/generate-kyc-url`
- `http://149.28.238.173:2500/api/moonpay/generate-buy-url`
- `http://149.28.238.173:2500/api/moonpay/webhook`
- `http://149.28.238.173:2500/api/moonpay/transactions/[address]`

---

## 📊 Collections MongoDB

### 1. `moonpaytransactions`
```javascript
{
  transactionId: String,          // ID MoonPay
  walletAddress: String,          // Adresse XRPL client
  status: String,                 // pending, completed, failed
  currencyCode: String,           // XRP, BTC, ETH, etc.
  baseCurrencyAmount: Number,     // Montant fiat (USD, EUR)
  quoteCurrencyAmount: Number,    // Montant crypto
  feeAmount: Number,              // Frais MoonPay
  metadata: Object,               // Données brutes MoonPay
  createdAt: Date,
  updatedAt: Date
}
```

### 2. `kycstatuses`
```javascript
{
  walletAddress: String,          // Adresse XRPL (unique)
  status: String,                 // not_started, pending, approved, failed
  kycLevel: String,               // tier1, tier2, tier3
  verificationUrl: String,        // URL iframe KYC
  lastChecked: Date,
  metadata: Object,               // Infos supplémentaires
  createdAt: Date,
  updatedAt: Date
}
```

### 3. `webhooklogs`
```javascript
{
  eventType: String,              // transaction_created, kyc_approved, etc.
  payload: Object,                // Webhook complet
  signature: String,              // HMAC signature
  verified: Boolean,              // Signature valide?
  processed: Boolean,             // Événement traité?
  error: String,                  // Erreur éventuelle
  createdAt: Date
}
```

---

## 🔒 Sécurité

### 1. Signatures HMAC
Toutes les requêtes vers MoonPay sont signées:
```javascript
const signature = crypto
  .createHmac('sha256', secretKey)
  .update(queryString)
  .digest('base64');
```

### 2. Vérification Webhooks
Les webhooks entrants sont vérifiés:
```javascript
const isValid = moonpayClient.verifyWebhookSignature(
  payload,
  signature
);
```

### 3. Rate Limiting
- 100 requêtes / 15 minutes par IP
- Protection contre les attaques DDoS

### 4. Variables secrètes
- Stockées dans `.env` (non commité en Git)
- Jamais exposées au frontend
- Proxies API Next.js sécurisés

---

## 🧪 Tests recommandés

### 1. Test Health Check
```bash
curl http://localhost:3010/health
```

### 2. Test génération URL KYC
```bash
curl -X POST http://localhost:3010/api/kyc/generate-url \
  -H "Content-Type: application/json" \
  -d '{"walletAddress":"rN7n7otQDd6FczFgLdlqtyMVrn3eDe4jAW"}'
```

### 3. Test frontend
1. Aller sur http://149.28.238.173:2500/wallet
2. Connecter XUMM
3. Vérifier l'affichage du panel KYC
4. Cliquer "Verify Identity" (nécessite clés MoonPay)

---

## 📝 Prochaines étapes

### Phase 1: Configuration MoonPay ✅ COMPLÉTÉ
- [x] Infrastructure backend
- [x] Models MongoDB
- [x] API routes & controllers
- [x] Frontend components
- [x] PM2 configuration
- [x] Service déployé

### Phase 2: Obtention clés API ⏳ EN ATTENTE
- [ ] Créer compte MoonPay Dashboard
- [ ] Activer mode Sandbox
- [ ] Récupérer pk_test_... et sk_test_...
- [ ] Mettre à jour `.env`
- [ ] Redémarrer services

### Phase 3: Tests fonctionnels ⏳ EN ATTENTE
- [ ] Tester flow KYC complet
- [ ] Vérifier iframe MoonPay
- [ ] Tester génération URL achat
- [ ] Configurer webhooks dans Dashboard MoonPay

### Phase 4: Modal Buy (Phase 2)
- [ ] Créer `MoonPayBuyModal.jsx`
- [ ] Intégrer dans WalletDashboard
- [ ] Tester achat sandbox
- [ ] Vérifier réception crypto sur XUMM

### Phase 5: Production
- [ ] Obtenir clés production (pk_live_..., sk_live_...)
- [ ] Changer MOONPAY_BASE_URL vers production
- [ ] Configurer webhook URL publique
- [ ] Tests en production
- [ ] Monitoring et logs

---

## 📞 Support

### Documentation MoonPay
- Dashboard: https://www.moonpay.com/dashboard
- API Docs: https://dev.moonpay.com
- Support: support@moonpay.com

### Logs
```bash
# Logs service MoonPay
pm2 logs moonpay-service

# Logs fichiers Winston
tail -f /root/xcannes-dex/moonpay-service/logs/moonpay.log
tail -f /root/xcannes-dex/moonpay-service/logs/moonpay-error.log

# Logs frontend
pm2 logs xcannes-frontend
```

---

## 🎯 Architecture Non-Custodial

**Important:** XCannes ne gère JAMAIS les fonds des clients.

1. **KYC:** Géré par MoonPay
2. **Paiement fiat:** Géré par MoonPay (carte bancaire, Apple Pay)
3. **Achat crypto:** MoonPay achète le crypto
4. **Envoi:** MoonPay envoie DIRECTEMENT sur le wallet XUMM de l'utilisateur
5. **Validation:** L'utilisateur valide la réception dans XUMM

➡️ **XCannes = Interface seulement**  
➡️ **MoonPay = KYC + Achat + Envoi crypto**  
➡️ **XUMM = Wallet non-custodial de l'utilisateur**

---

## ✅ Installation terminée avec succès!

Tous les services sont opérationnels:
- ✅ moonpay-service (port 3010)
- ✅ xcannes-frontend (port 2500)
- ✅ MongoDB connecté
- ✅ Health check passing

**Prochaine action:** Obtenir les clés API MoonPay pour activer la fonctionnalité.
