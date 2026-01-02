# Intégration MoonPay - XCannes (Non-Custodial)

> **Status:** ACTIVE  
> **Last Reviewed:** 2026-01-01

## 📋 Vue d'ensemble

XCannes intègre MoonPay pour permettre aux utilisateurs d'acheter des cryptomonnaies avec leur carte bancaire **directement dans leur wallet XUMM non-custodial**.

### Architecture

```
┌─────────────────────────────────────┐
│  Utilisateur connecte XUMM          │
│  → Adresse XRPL: rXXX...           │
└─────────────────────────────────────┘
           ↓
┌─────────────────────────────────────┐
│  WalletDashboard (UI XCannes)       │
│  → Panel KYC                        │
│  → Bouton "Buy direct"              │
└─────────────────────────────────────┘
           ↓
┌─────────────────────────────────────┐
│  Modal KYC (UI XCannes)             │
│  → iframe MoonPay (transparent)     │
│  → Vérification d'identité          │
└─────────────────────────────────────┘
           ↓
┌─────────────────────────────────────┐
│  Widget Buy MoonPay                 │
│  → Sélection montant & devise       │
│  → Paiement carte bancaire          │
│  → Envoi direct vers rXXX...        │
└─────────────────────────────────────┘
           ↓
┌─────────────────────────────────────┐
│  XRPL Ledger                        │
│  → XRP arrive dans wallet XUMM      │
│  → Aucun custody XCannes            │
└─────────────────────────────────────┘
```

## 🎨 Expérience utilisateur

### 1. **Statut KYC visible dans le Dashboard**

Dès que l'utilisateur connecte son wallet XUMM, un panel s'affiche :

**KYC Non vérifié** :
```
┌────────────────────────────────────┐
│ 🔐 Vérifiez votre identité         │
│ Pour acheter des cryptomonnaies    │
│ avec votre carte bancaire          │
│                                    │
│ [Vérifier maintenant]              │
└────────────────────────────────────┘
```

**KYC En cours** :
```
┌────────────────────────────────────┐
│ ⏳ Vérification en cours            │
│ Votre identité est en cours de     │
│ vérification                       │
└────────────────────────────────────┘
```

**KYC Approuvé** :
```
┌────────────────────────────────────┐
│ ✓ Identité vérifiée                │
│ Vous pouvez acheter des cryptos    │
└────────────────────────────────────┘
```

### 2. **Modal KYC intégré**

Lorsque l'utilisateur clique sur "Vérifier maintenant" :

- Modal XCannes s'ouvre (design XCannes)
- Header et footer XCannes
- iframe MoonPay au centre (transparent)
- L'utilisateur ne quitte jamais visuellement XCannes
- Processus : Upload ID + Selfie + Preuve d'adresse

### 3. **Achat de crypto**

Une fois KYC approuvé, le bouton "Buy direct" :

- Ouvre le widget MoonPay
- L'utilisateur choisit le montant (ex: 100 EUR)
- Sélectionne la crypto (XRP, RLUSD)
- Paie par carte bancaire
- **MoonPay envoie directement les XRP vers l'adresse XUMM de l'utilisateur**
- XCannes ne touche jamais les fonds

## 📁 Fichiers créés

### Frontend (Xcannes-/)

```
components/componentsGlobal/
├── MoonPayKYCModal.jsx          # Modal KYC avec iframe MoonPay
├── KYCStatusBadge.jsx           # Badge et panel de statut KYC
└── WalletDashboard.jsx          # Modifié pour inclure KYC panel

pages/api/moonpay/
├── kyc-status.js                # Vérifier le statut KYC utilisateur
├── generate-kyc-url.js          # Générer URL widget KYC
├── generate-url.js              # [À créer] Générer URL widget Buy
└── webhook.js                   # [À créer] Recevoir notifications MoonPay
```

## 🔧 Configuration

### Variables d'environnement (.env.local)

```bash
# MoonPay
MOONPAY_API_KEY=pk_test_XXXXXXXXXXXXXXXXXXXX
MOONPAY_SECRET_KEY=sk_test_XXXXXXXXXXXXXXXXXXXX
MOONPAY_ENVIRONMENT=sandbox  # sandbox | production
NEXT_PUBLIC_APP_URL=http://149.28.238.173:2500
```

### Obtenir les clés MoonPay

1. **Créer un compte** : https://www.moonpay.com/dashboard
2. **Mode Sandbox** (gratuit, pour tests) :
   - Clé API publique : `pk_test_...`
   - Clé secrète : `sk_test_...`
3. **Cartes de test** fournies par MoonPay
4. **Pas besoin d'approbation** pour tester

### Pour passer en Production

1. Compléter le KYC de votre entreprise chez MoonPay
2. Obtenir les clés de production (`pk_live_...`, `sk_live_...`)
3. Changer `MOONPAY_ENVIRONMENT=production`
4. Activer les webhooks

## 🚀 Prochaines étapes

### Phase 1 - Sandbox KYC (✅ Fait)

- [x] Composant Modal KYC
- [x] API statut KYC
- [x] API génération URL KYC
- [x] Badge KYC dans Dashboard
- [x] Panel KYC dans Dashboard

### Phase 2 - Buy Widget (À faire)

- [ ] Créer `/api/moonpay/generate-url.js` (URL widget Buy)
- [ ] Créer composant `MoonPayBuyModal.jsx`
- [ ] Intégrer bouton "Buy direct" dans Dashboard
- [ ] Tester avec cartes sandbox

### Phase 3 - Webhooks & Notifications (À faire)

- [ ] Créer `/api/moonpay/webhook.js`
- [ ] Stocker transactions dans MongoDB
- [ ] Notifier utilisateur via WebSocket
- [ ] Afficher historique achats dans Dashboard

### Phase 4 - Production (À faire)

- [ ] KYC entreprise MoonPay
- [ ] Obtenir clés production
- [ ] Tester avec vrais paiements
- [ ] Monitoring & analytics

## 💡 Avantages de cette approche

### Pour XCannes

✅ **Aucune régulation bancaire** - Vous ne touchez jamais les fonds  
✅ **Pas de gestion KYC** - MoonPay s'en occupe (ils sont régulés)  
✅ **Pas de risque sécurité** - Pas de clés privées à gérer  
✅ **Simple à maintenir** - Juste générer des URLs signées  
✅ **UX seamless** - Tout visuellement intégré à XCannes  

### Pour l'utilisateur

✅ **Non-custodial** - Garde le contrôle de ses fonds  
✅ **Crypto directement dans XUMM** - Pas de transfert intermédiaire  
✅ **Interface familière** - Ne quitte jamais XCannes visuellement  
✅ **KYC une fois** - Réutilisé pour tous les achats futurs  

## 📊 Devises supportées

D'après votre analyse dans `docs/40_integrations/moonpay/MOONPAY_FIAT_COVERAGE.md` :

### ✅ 33 devises fiat supportées par MoonPay

Toutes présentes dans votre couverture Fawaz :

`AUD, BRL, CAD, CHF, COP, CZK, DKK, DOP, EGP, EUR, GBP, HKD, IDR, ILS, JOD, KES, KWD, LKR, MXN, NGN, NOK, NZD, OMR, PEN, PLN, RON, SEK, THB, TRY, TWD, USD, VND, ZAR`

### Crypto achetables via MoonPay

- **XRP** (direct)
- **RLUSD** (via bridge ou direct selon MoonPay)
- **Autres** : BTC, ETH, USDT, USDC (si configuré)

## 🔒 Sécurité

### Signatures

Toutes les URLs MoonPay sont **signées avec HMAC-SHA256** :

```javascript
const signature = crypto
  .createHmac("sha256", moonpaySecretKey)
  .update(params.toString())
  .digest("base64");
```

### Webhooks

Les webhooks MoonPay doivent être **vérifiés** :

```javascript
const isValid = verifyMoonpaySignature(req);
if (!isValid) return res.status(401).send('Invalid signature');
```

### Données utilisateur

- **Adresse wallet XUMM** = identifiant unique
- **Pas de stockage de données KYC** (géré par MoonPay)
- **Historique transactions** stocké localement (optionnel)

## 📞 Support

### Documentation MoonPay

- API Docs : https://docs.moonpay.com/
- Dashboard : https://www.moonpay.com/dashboard
- Support : support@moonpay.com

### Tests

```bash
# Cartes de test MoonPay (sandbox)
Card: 5555 5555 5555 4444
CVV: 123
Date: 12/25
Name: Test User
```

## 🎯 Conclusion

L'intégration MoonPay pour XCannes est **simple et rapide** car :

1. **Vous ne gérez pas les fonds** (non-custodial)
2. **Vous ne gérez pas le KYC** (MoonPay s'en charge)
3. **Vous générez juste des URLs signées** (backend minimal)
4. **L'UI reste 100% XCannes** (expérience seamless)

**Temps estimé** : 2-3 jours pour avoir un MVP fonctionnel en sandbox 🚀
