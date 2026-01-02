# 🎨 Amélioration UX: Boutons Buy & Sell Séparés

> **Status:** OUTDATED  
> **Last Reviewed:** 2026-01-01  
> **Superseded By:** `docs/00_product/READMEULTIME.md`

## ✅ Modifications apportées

### 🎯 Problème initial
Le bouton "Buy direct" n'était **pas assez explicite** pour les utilisateurs:
- ❌ Nom vague: "Buy direct" ne précise pas qu'on achète avec de l'argent fiat
- ❌ Fonctionnalité cachée: La vente de crypto n'était pas accessible

### 💡 Solution implémentée

**AVANT:**
```
┌──────┬──────┬──────┬────────────┬──────┐
│ Send │ Recv │ Swap │ Buy direct │Trust │
└──────┴──────┴──────┴────────────┴──────┘
```

**APRÈS:**
```
┌──────┬──────┬──────┬────────────┬────────────┐
│ Send │ Recv │ Swap │ Buy Crypto │ Sell Crypto│
└──────┴──────┴──────┴────────────┴────────────┘
```

---

## 📦 Composants créés/modifiés

### 1. Nouveau composant: `MoonPaySellModal.jsx`
**Localisation:** `/Xcannes-/components/componentsGlobal/MoonPaySellModal.jsx`

**Fonctionnalités:**
- ✅ Sélection de crypto à vendre (XRP, BTC, ETH)
- ✅ Montant en crypto
- ✅ Choix de devise fiat (USD, EUR, GBP)
- ✅ Iframe MoonPay pour vente
- ✅ Gestion des états (loading, success, error)
- ✅ Vérification KYC requise avant vente

**Interface:**
```
┌────────────────────────────────────────────┐
│ Sell Crypto for Fiat                   ✕  │
│ Powered by MoonPay • Instant bank transfer │
├────────────────────────────────────────────┤
│                                            │
│ Select cryptocurrency to sell ▼            │
│ [XRP (Ripple)                         ▼]   │
│                                            │
│ Amount to sell                             │
│ [100.00                           XRP]     │
│                                            │
│           ↓                                │
│                                            │
│ Receive in                                 │
│ [$USD]  [€EUR]  [£GBP]                     │
│                                            │
│ From wallet                                │
│ rN7n7otQDd6FczFgLdlqtyMVrn3eDe4jAW         │
│                                            │
│ 💰 Funds will be transferred to your      │
│    bank account.                           │
│                                            │
│ [Continue to Sell →]                       │
└────────────────────────────────────────────┘
```

### 2. Nouveau endpoint API: `generate-sell-url.js`
**Localisation:** `/Xcannes-/pages/api/moonpay/generate-sell-url.js`

**Proxy vers:** `http://localhost:3010/api/sell/generate-url`

**Paramètres:**
```json
{
  "walletAddress": "rN7n7otQDd6FczFgLdlqtyMVrn3eDe4jAW",
  "baseCurrencyCode": "XRP",        // Crypto à vendre
  "quoteCurrencyCode": "USD",       // Fiat à recevoir
  "baseCurrencyAmount": 100.5       // Montant en crypto
}
```

### 3. Boutons redessinés dans `WalletDashboard.jsx`

#### 🟢 Bouton "Buy Crypto"
```jsx
<button onClick={() => setActiveAction("buy")}>
  <span className="bg-gradient-to-br from-green-500 to-xcannes-green">
    💰 (icône crypto stack)
  </span>
  <span>Buy Crypto</span>
</button>
```
**Couleur:** Vert (from-green-500 to-xcannes-green)  
**Action:** Ouvre modal achat fiat → crypto

#### 🟠 Bouton "Sell Crypto"
```jsx
<button onClick={() => setActiveAction("sell")}>
  <span className="bg-gradient-to-br from-orange-500 to-amber-600">
    📤 (icône upload/sortie)
  </span>
  <span>Sell Crypto</span>
</button>
```
**Couleur:** Orange (from-orange-500 to-amber-600)  
**Action:** Ouvre modal vente crypto → fiat

### 4. Backend: Méthode `generateSellUrl()` mise à jour
**Fichier:** `/moonpay-service/services/moonpayClient.js`

**Modifications:**
```javascript
// AVANT
generateSellUrl(walletAddress, options)

// APRÈS
generateSellUrl({ 
  walletAddress, 
  baseCurrencyCode,    // Crypto à vendre
  quoteCurrencyCode,   // Fiat à recevoir
  baseCurrencyAmount,  // Montant en crypto
  refundWalletAddress 
})
```

### 5. Controller mis à jour
**Fichier:** `/moonpay-service/controllers/buyController.js`

**Amélioration:**
- ✅ Accepte `baseCurrencyCode` et `baseCurrencyAmount`
- ✅ Vérification KYC obligatoire avant vente
- ✅ Meilleur logging
- ✅ Réponse structurée avec détails

---

## 🎨 Design des boutons

### Gradient et icônes

| Bouton | Couleur | Gradient | Icône | Signification |
|--------|---------|----------|-------|---------------|
| **Buy Crypto** | 🟢 Vert | green-500 → xcannes-green | Stack de pièces | Entrant (argent → crypto) |
| **Sell Crypto** | 🟠 Orange | orange-500 → amber-600 | Flèche montante | Sortant (crypto → argent) |

### Shadow et hover
- ✨ Shadow colorée: `shadow-lg shadow-green-500/30` (Buy) et `shadow-orange-500/30` (Sell)
- 🎯 Effet visuel distinctif pour différencier les actions

---

## 🔐 Sécurité: Vérification KYC

### Buy Crypto
- ⚠️ KYC **recommandé** mais pas obligatoire
- Permet d'acheter sans KYC (limites MoonPay)

### Sell Crypto
- 🔒 KYC **OBLIGATOIRE**
- Erreur 403 si KYC non approuvé
- Message clair: "Please complete KYC verification before selling crypto"

**Logique backend:**
```javascript
const kycStatus = await KycStatus.findByWallet(walletAddress);

if (!kycStatus || kycStatus.status !== 'approved') {
  throw new ErrorHandler(403, 'KYC verification required');
}
```

---

## 🧪 Comment tester

### 1. Actualiser le navigateur
```
Ctrl+Shift+R (ou Cmd+Shift+R sur Mac)
```

### 2. Accéder au wallet
```
http://149.28.238.173:2500/wallet
```

### 3. Connecter XUMM
- Cliquez "Connect Wallet"
- Scannez le QR code
- Approuvez la connexion

### 4. Vérifier les nouveaux boutons
Vous devriez voir **5 boutons** au lieu de 4:
```
┌──────┬──────┬──────┬────────────┬────────────┐
│ Send │ Recv │ Swap │ Buy Crypto │ Sell Crypto│
└──────┴──────┴──────┴────────────┴────────────┘
```

### 5. Tester "Buy Crypto" (Achat)
1. Cliquez sur **"Buy Crypto"** (vert)
2. Modal s'ouvre:
   - Sélecteur de crypto
   - Toggle "Buy with USD" / "Buy [CRYPTO]"
   - Input montant
   - Bouton "Continue to MoonPay"

### 6. Tester "Sell Crypto" (Vente)
1. Cliquez sur **"Sell Crypto"** (orange)
2. Modal s'ouvre:
   - Sélecteur de crypto à vendre
   - Input montant en crypto
   - Sélecteur de devise fiat (USD/EUR/GBP)
   - Bouton "Continue to Sell"

**Note:** Les deux modals afficheront une erreur car les clés MoonPay ne sont pas configurées. C'est normal !

---

## 📊 État des endpoints

### Routes frontend (Next.js)
```
✅ POST /api/moonpay/kyc-status
✅ POST /api/moonpay/generate-kyc-url
✅ POST /api/moonpay/generate-buy-url
✅ POST /api/moonpay/generate-sell-url    ← NOUVEAU
✅ GET  /api/moonpay/transactions
✅ POST /api/moonpay/webhook
```

### Routes backend (moonpay-service)
```
✅ GET  /api/kyc/status/:address
✅ POST /api/kyc/generate-url
✅ POST /api/buy/generate-url
✅ POST /api/sell/generate-url             ← NOUVEAU
✅ GET  /api/buy/transactions/:address
✅ POST /api/webhook
```

---

## 🎯 Avantages de cette amélioration

### Pour les utilisateurs
✅ **Clarté:** Boutons explicites "Buy Crypto" et "Sell Crypto"  
✅ **Intention claire:** Acheter avec fiat VS vendre pour fiat  
✅ **Design distinctif:** Couleurs différentes (vert = achat, orange = vente)  
✅ **Accessibilité:** Deux actions séparées au lieu d'une seule cachée  

### Pour l'UX
✅ **Meilleure découvrabilité:** La vente est maintenant visible  
✅ **Moins de confusion:** Noms explicites vs "Buy direct" vague  
✅ **Cohérence:** Même niveau d'importance pour Buy et Sell  
✅ **Guidage visuel:** Gradients colorés attirent l'œil  

### Pour le business
✅ **Plus de conversions:** La vente est maintenant promue au même niveau  
✅ **Transparence:** Utilisateurs savent exactement ce qu'ils font  
✅ **Conformité:** Vérification KYC claire pour la vente  

---

## 📝 Fichiers modifiés

| Fichier | Type | Action |
|---------|------|--------|
| `WalletDashboard.jsx` | Frontend | Boutons redessinés + imports |
| `MoonPaySellModal.jsx` | Frontend | **NOUVEAU** composant |
| `generate-sell-url.js` | API | **NOUVEAU** endpoint |
| `moonpayClient.js` | Backend | Méthode `generateSellUrl()` mise à jour |
| `buyController.js` | Backend | Controller `generateSellUrl` amélioré |

---

## ✅ Résumé

**Avant:** 1 bouton "Buy direct" vague  
**Après:** 2 boutons clairs "Buy Crypto" (vert) + "Sell Crypto" (orange)

**Impact:** Meilleure UX, plus de clarté, fonctionnalité de vente mise en avant

**Services redémarrés:**
- ✅ moonpay-service (port 3010)
- ✅ xcannes-frontend (port 2500)

**Statut:** 🚀 **Prêt à tester !**

Actualisez votre navigateur pour voir les changements.
