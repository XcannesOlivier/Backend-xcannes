# Guide de mise en place MoonPay - Sandbox

> **Status:** ACTIVE  
> **Last Reviewed:** 2026-01-01

## 🚀 Démarrage rapide (5 minutes)

### Étape 1 : Créer un compte MoonPay

1. Aller sur : https://www.moonpay.com/dashboard/getting-started
2. Créer un compte (gratuit)
3. Naviguer vers **API Keys** dans le dashboard

### Étape 2 : Obtenir les clés Sandbox

Dans le dashboard MoonPay :

```
Environment: Test (Sandbox)
┌─────────────────────────────────────────────┐
│ Publishable Key (Public)                    │
│ pk_test_XXXXXXXXXXXXXXXXXXXXXXXXXXXX        │
│ [Copy]                                      │
└─────────────────────────────────────────────┘

┌─────────────────────────────────────────────┐
│ Secret Key (Private)                        │
│ sk_test_XXXXXXXXXXXXXXXXXXXXXXXXXXXX        │
│ [Copy]                                      │
└─────────────────────────────────────────────┘
```

### Étape 3 : Configurer XCannes

Ajouter dans `/root/xcannes-dex/Xcannes-/.env.local` :

```bash
# MoonPay Sandbox
MOONPAY_API_KEY=pk_test_VOTRE_CLE_ICI
MOONPAY_SECRET_KEY=sk_test_VOTRE_CLE_ICI
MOONPAY_ENVIRONMENT=sandbox
```

### Étape 4 : Installer les dépendances

```bash
cd /root/xcannes-dex/Xcannes-
npm install  # Déjà fait normalement
```

### Étape 5 : Redémarrer l'application

```bash
pm2 restart all
```

### Étape 6 : Tester

1. Ouvrir : http://149.28.238.173:2500/wallet
2. Connecter votre wallet XUMM
3. Vous devriez voir le panel KYC :

```
┌────────────────────────────────────────────┐
│ 🔐 Vérifiez votre identité                 │
│ Pour acheter des cryptomonnaies avec       │
│ votre carte bancaire                       │
│                                            │
│ [Vérifier maintenant]                      │
└────────────────────────────────────────────┘
```

4. Cliquer sur **"Vérifier maintenant"**
5. Le modal KYC s'ouvre avec l'iframe MoonPay
6. Utiliser les **données de test** fournies par MoonPay

## 🧪 Données de test MoonPay (Sandbox)

### Carte bancaire test

```
Numéro : 5555 5555 5555 4444
CVV    : 123
Date   : 12/25
Nom    : Test User
```

### Documents KYC test

MoonPay accepte n'importe quel document en sandbox :
- Upload une image quelconque pour la pièce d'identité
- Upload une image quelconque pour le selfie
- Upload une image quelconque pour la preuve d'adresse

Le KYC sera **auto-approuvé** en quelques secondes en sandbox.

## 📊 Workflow complet

### 1. Première connexion

```
┌─────────────────────────────────────────┐
│  Wallet Dashboard                       │
├─────────────────────────────────────────┤
│  Balance: 12,345 XRP                    │
│                                         │
│  [Send] [Receive] [Convert] [Buy]       │
│                                         │
│  ⚠️ KYC Non vérifié                     │
│  Pour acheter avec carte bancaire       │
│  [Vérifier maintenant]                  │
│                                         │
│  XRP  12,345.67                         │
│  RLUSD  1,000.00                        │
└─────────────────────────────────────────┘
```

### 2. Processus KYC

```
┌─────────────────────────────────────────┐
│  🔐 Vérification d'identité       [✕]   │
│  Propulsé par MoonPay                   │
├─────────────────────────────────────────┤
│  ┌───────────────────────────────────┐  │
│  │                                   │  │
│  │  iframe MoonPay                   │  │
│  │  - Upload pièce d'identité        │  │
│  │  - Prendre un selfie              │  │
│  │  - Preuve d'adresse               │  │
│  │                                   │  │
│  └───────────────────────────────────┘  │
│                                         │
│  ℹ️ Vos données sont sécurisées         │
└─────────────────────────────────────────┘
```

### 3. KYC Approuvé

```
┌─────────────────────────────────────────┐
│  Wallet Dashboard                       │
├─────────────────────────────────────────┤
│  Balance: 12,345 XRP                    │
│                                         │
│  [Send] [Receive] [Convert] [Buy]       │
│                                         │
│  ✓ Identité vérifiée                    │
│  Vous pouvez acheter des cryptos        │
│                                         │
│  XRP  12,345.67                         │
│  RLUSD  1,000.00                        │
└─────────────────────────────────────────┘
```

### 4. Achat (Phase 2 - à venir)

```
┌─────────────────────────────────────────┐
│  Acheter des cryptomonnaies       [✕]   │
├─────────────────────────────────────────┤
│  Montant : [100] EUR                    │
│  Crypto  : [XRP ▼]                      │
│                                         │
│  Vous recevez : ~245 XRP                │
│  Frais        : 3.99 EUR                │
│  Total        : 103.99 EUR              │
│                                         │
│  Adresse de réception :                 │
│  rXXXXXXXXXX... (votre wallet XUMM)    │
│                                         │
│  [Continuer avec MoonPay]               │
└─────────────────────────────────────────┘
```

## 🔍 Vérification de l'intégration

### Vérifier que les fichiers existent

```bash
ls -la /root/xcannes-dex/Xcannes-/components/componentsGlobal/MoonPayKYCModal.jsx
ls -la /root/xcannes-dex/Xcannes-/components/componentsGlobal/KYCStatusBadge.jsx
ls -la /root/xcannes-dex/Xcannes-/pages/api/moonpay/kyc-status.js
ls -la /root/xcannes-dex/Xcannes-/pages/api/moonpay/generate-kyc-url.js
```

### Vérifier les variables d'environnement

```bash
cd /root/xcannes-dex/Xcannes-
grep MOONPAY .env.local
```

Devrait afficher :
```
MOONPAY_API_KEY=pk_test_...
MOONPAY_SECRET_KEY=sk_test_...
MOONPAY_ENVIRONMENT=sandbox
```

### Tester l'API

```bash
# Test API KYC status (devrait retourner "not_started")
curl -X POST http://localhost:2500/api/moonpay/kyc-status \
  -H "Content-Type: application/json" \
  -d '{"walletAddress": "rXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXX"}'
```

## 🐛 Troubleshooting

### Erreur : "MOONPAY_API_KEY is not defined"

**Solution** : Vérifier que `.env.local` contient bien les clés et redémarrer :
```bash
pm2 restart all
```

### Modal KYC ne s'ouvre pas

**Solution** : Ouvrir la console développeur (F12) et vérifier les erreurs

### iframe MoonPay bloqué

**Solution** : Vérifier que l'URL est bien signée (vérifier les logs serveur)

### KYC reste "pending" indéfiniment

En sandbox, le KYC devrait être approuvé instantanément. Si ce n'est pas le cas :
- Vérifier que vous utilisez bien les clés **sandbox** (`pk_test_...`)
- Vérifier que `MOONPAY_ENVIRONMENT=sandbox`

## 📈 Prochaines étapes

### Phase actuelle : KYC ✅

- [x] Interface KYC intégrée visuellement à XCannes
- [x] Vérification du statut KYC
- [x] Modal KYC avec iframe MoonPay
- [x] Badge de statut dans le dashboard

### Phase 2 : Buy Widget (À faire)

Pour permettre les achats réels, créer :

1. `/api/moonpay/generate-url.js` - Générer URL widget Buy
2. `MoonPayBuyModal.jsx` - Modal d'achat
3. Intégrer dans le bouton "Buy direct"

### Phase 3 : Webhooks (À faire)

Pour recevoir les notifications de transaction :

1. `/api/moonpay/webhook.js` - Endpoint webhook
2. Configurer l'URL webhook dans MoonPay dashboard
3. Notifier l'utilisateur en temps réel

## 💰 Coûts

### Sandbox (Test)
- **Gratuit** ✅
- Transactions illimitées
- Aucune vraie transaction

### Production
- **Frais MoonPay** : ~3.5% + 0.99 EUR par transaction
- **Pas de frais XCannes** (vous ne gérez pas les fonds)
- MoonPay reverse une petite commission au partenaire (négociable)

## ✅ Checklist avant production

- [ ] Compte MoonPay vérifié (KYC entreprise)
- [ ] Clés production obtenues
- [ ] Webhooks configurés
- [ ] Tests avec vraies transactions (petits montants)
- [ ] Monitoring en place
- [ ] CGU/CGV mis à jour
- [ ] Mentions légales MoonPay ajoutées
- [ ] Support client préparé

## 📞 Support

**MoonPay** :
- Docs : https://docs.moonpay.com/
- Support : support@moonpay.com
- Dashboard : https://www.moonpay.com/dashboard

**XCannes** :
- Integration docs : `docs/40_integrations/moonpay/MOONPAY_INTEGRATION.md`
- Troubleshooting : Ce fichier

---

**Temps estimé pour mise en place complète** : 2-3 jours 🚀
