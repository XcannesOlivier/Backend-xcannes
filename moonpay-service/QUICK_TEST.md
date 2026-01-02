# 🧪 Test Rapide de l'Intégration MoonPay

> **Status:** ACTIVE  
> **Last Reviewed:** 2026-01-01

## ✅ Ce qui a été fait

1. **✅ MoonPayBuyModal créé** - Modal complet pour acheter des cryptos
2. **✅ Intégré dans WalletDashboard** - Le bouton "Buy direct" ouvre maintenant la vraie modal
3. **✅ APIs proxies corrigés** - Routes vers le backend moonpay-service
4. **✅ Frontend rebuild et redémarré** - Prêt à tester

---

## 🔍 Comment tester l'intégration

### 1. Accéder au wallet
```
URL: http://149.28.238.173:2500/wallet
```

### 2. Connecter votre wallet XUMM
- Cliquez sur "Connect Wallet" dans le header
- Scannez le QR code avec l'app XUMM
- Approuvez la connexion

### 3. Vérifier le panel KYC
Une fois connecté, vous devriez voir un panel avec:
- **Status KYC:** Non vérifié (par défaut)
- **Bouton:** "Verify Identity" 
- **Description:** Informations KYC

### 4. Tester le bouton "Buy direct"
Dans le dashboard wallet:
- Cliquez sur **"Buy direct"** (icône maison)
- Une modal s'ouvre avec:
  - Sélecteur de crypto (XRP, BTC, ETH, USDC, USDT)
  - Toggle "Buy with USD" / "Buy [CRYPTO]"
  - Input montant
  - Affichage adresse wallet de destination
  - Bouton "Continue to MoonPay"

### 5. Tester le flow d'achat
1. Sélectionnez une crypto (ex: XRP)
2. Choisissez "Buy with USD"
3. Entrez un montant (ex: 100)
4. Cliquez "Continue to MoonPay"

**Résultat actuel:**
- ❌ **Erreur attendue** car les clés MoonPay ne sont pas encore configurées
- Vous verrez une erreur du type "Failed to generate buy URL"

---

## ⚠️ Pourquoi ça ne fonctionne pas encore?

### Les clés API MoonPay sont des placeholders

Dans `/root/xcannes-dex/.env`:
```env
MOONPAY_API_KEY=pk_test_your_publishable_key
MOONPAY_SECRET_KEY=sk_test_your_secret_key
```

Ces valeurs sont **factices**. MoonPay refuse les requêtes avec des clés invalides.

---

## 🔑 Comment obtenir les vraies clés

### Étape 1: Créer un compte MoonPay
1. Allez sur https://www.moonpay.com/dashboard
2. Créez un compte entreprise
3. Vérifiez votre email

### Étape 2: Activer le mode Sandbox
1. Dans le dashboard MoonPay
2. Allez dans **Settings** → **API Keys**
3. Activez le **Sandbox Mode** (pour tests)

### Étape 3: Récupérer les clés de test
Vous verrez:
```
Publishable Key (Test): pk_test_ABC123XYZ...
Secret Key (Test): sk_test_DEF456UVW...
```

### Étape 4: Mettre à jour .env
```bash
nano /root/xcannes-dex/.env
```

Remplacez:
```env
MOONPAY_API_KEY=pk_test_ABC123XYZ...
MOONPAY_SECRET_KEY=sk_test_DEF456UVW...
MOONPAY_BASE_URL=https://buy-sandbox.moonpay.com
```

### Étape 5: Redémarrer les services
```bash
pm2 restart moonpay-service xcannes-frontend
```

---

## ✅ Test après configuration des clés

### 1. Test du panel KYC
- Connectez XUMM
- Cliquez "Verify Identity"
- Une iframe MoonPay s'ouvre
- Complétez le KYC (upload ID, selfie, etc.)
- Le statut passe de "not_started" → "pending" → "approved"

### 2. Test d'achat
- Cliquez "Buy direct"
- Sélectionnez XRP
- Montant: $100
- Cliquez "Continue to MoonPay"
- **✅ Une iframe MoonPay s'ouvre** avec:
  - Formulaire de paiement
  - Options: Carte bancaire, Apple Pay, Google Pay
  - Montant et crypto affichés
  - Adresse de destination (votre wallet XUMM)

### 3. Test du flow complet (Sandbox)
1. Entrez les infos de carte **TEST** (MoonPay fournit des cartes test)
2. Complétez le paiement
3. MoonPay achète la crypto
4. **Important:** En sandbox, la crypto n'est PAS réellement envoyée
5. Dans le dashboard MoonPay, vous verrez la transaction marquée "completed"

---

## 🎯 Cartes de test MoonPay

### Carte qui réussit
```
Numéro: 4242 4242 4242 4242
Expiration: N'importe quelle date future (ex: 12/25)
CVV: N'importe lequel (ex: 123)
Nom: Test User
```

### Carte qui échoue (pour tester les erreurs)
```
Numéro: 4000 0000 0000 0002
Expiration: Date future
CVV: 123
```

---

## 📊 Vérifications après test

### 1. Vérifier les logs backend
```bash
pm2 logs moonpay-service --lines 50
```

Vous devriez voir:
```
[INFO] POST /api/buy/generate-url
[INFO] MoonPay signature generated
[INFO] Buy URL created successfully
```

### 2. Vérifier MongoDB
```bash
mongosh
use xcannes-dex

# Voir les transactions
db.moonpaytransactions.find().pretty()

# Voir les statuts KYC
db.kycstatuses.find().pretty()

# Voir les webhooks
db.webhooklogs.find().pretty()
```

### 3. Vérifier les logs frontend
```bash
# Dans la console du navigateur (F12)
# Vous devriez voir:
[MoonPay] Generating buy URL for XRP
[MoonPay] Response: { success: true, url: "..." }
```

---

## 🐛 Dépannage

### Erreur: "Failed to generate buy URL"
**Cause:** Clés API invalides ou manquantes  
**Solution:** Vérifiez `.env`, redémarrez les services

### Modal s'ouvre mais reste vide
**Cause:** Erreur JavaScript dans le composant  
**Solution:** Vérifiez la console du navigateur (F12)

### KYC panel ne s'affiche pas
**Cause:** Wallet non connecté ou API ne répond pas  
**Solution:** 
1. Connectez XUMM
2. Vérifiez: `curl http://localhost:3010/health`
3. Logs: `pm2 logs moonpay-service`

### Iframe MoonPay ne charge pas
**Cause:** URL générée invalide ou bloquée par CORS  
**Solution:** Vérifiez les clés API, la sandbox URL doit être `https://buy-sandbox.moonpay.com`

---

## 📞 Support MoonPay

- **Documentation:** https://dev.moonpay.com
- **Dashboard:** https://www.moonpay.com/dashboard
- **Support:** support@moonpay.com
- **Status:** https://status.moonpay.com

---

## ✨ Prochaines étapes

### Phase 1: Configuration (MAINTENANT)
- [ ] Créer compte MoonPay
- [ ] Obtenir clés sandbox
- [ ] Tester KYC flow
- [ ] Tester buy flow

### Phase 2: Webhooks
- [ ] Configurer webhook URL dans MoonPay Dashboard
- [ ] Tester événements (transaction_created, kyc_approved, etc.)
- [ ] Vérifier logs webhook

### Phase 3: Production
- [ ] Obtenir clés production (pk_live_..., sk_live_...)
- [ ] Changer URL vers production
- [ ] Tests en conditions réelles
- [ ] Go live! 🚀

---

## 🎉 Résumé

**✅ Backend moonpay-service:** Opérationnel  
**✅ Frontend components:** Créés et intégrés  
**✅ APIs proxies:** Corrigées et fonctionnelles  
**✅ Modal Buy:** Complète avec sélecteur de crypto  
**✅ Panel KYC:** Affiché dans le wallet  
**⏳ Clés API:** En attente de votre configuration  

**Prochaine action:** Créer compte MoonPay et obtenir les clés de test.
