# 🚀 Quick Start - MoonPay Integration

## Pour commencer maintenant (5 minutes)

### 1. Obtenir les clés MoonPay

```bash
# 1. Créer compte sur https://www.moonpay.com/dashboard
# 2. Copier les clés TEST (sandbox)
#    - Publishable Key: pk_test_...
#    - Secret Key: sk_test_...
```

### 2. Configurer

```bash
# Éditer le fichier .env
nano /root/xcannes-dex/.env

# Remplacer les lignes:
MOONPAY_API_KEY=pk_test_VOTRE_VRAIE_CLE_ICI
MOONPAY_SECRET_KEY=sk_test_VOTRE_VRAIE_CLE_ICI
```

### 3. Redémarrer

```bash
pm2 restart moonpay-service
pm2 restart xcannes-frontend
```

### 4. Tester

```bash
# Ouvrir votre navigateur:
http://149.28.238.173:2500/wallet

# 1. Connecter wallet XUMM
# 2. Vous devriez voir le panel KYC
# 3. Cliquer "Vérifier maintenant"
# 4. Le modal KYC devrait s'ouvrir
```

## Vérification rapide

```bash
# Service en ligne ?
curl http://localhost:3010/health

# Logs OK ?
pm2 logs moonpay-service --lines 20

# MongoDB connecté ?
mongo xcannes --eval "db.stats()"
```

## Troubleshooting rapide

### Service ne démarre pas
```bash
pm2 logs moonpay-service --err
# Vérifier que les clés MOONPAY_API_KEY et MOONPAY_SECRET_KEY sont définies
grep MOONPAY /root/xcannes-dex/.env
```

### Modal KYC ne s'ouvre pas
```bash
# Vérifier que le proxy fonctionne
curl -X POST http://localhost:2500/api/moonpay/kyc-status \
  -H "Content-Type: application/json" \
  -d '{"walletAddress": "rTest..."}'
```

### Webhooks ne fonctionnent pas
```bash
# Configurer l'URL dans MoonPay Dashboard:
http://149.28.238.173:2500/api/moonpay/webhook

# Vérifier les logs de webhooks:
curl http://localhost:3010/webhook/logs
```

## 📚 Documentation complète

- **Installation**: `/root/xcannes-dex/MOONPAY_INSTALLATION_COMPLETE.md`
- **Service**: `/root/xcannes-dex/moonpay-service/README.md`
- **Integration**: `/root/xcannes-dex/docs/MOONPAY_INTEGRATION.md`
- **Sandbox**: `/root/xcannes-dex/docs/MOONPAY_SANDBOX_SETUP.md`

## 🎯 Prochaines étapes

1. ✅ Configurer les vraies clés MoonPay (5 min)
2. ⏳ Tester le KYC en sandbox (10 min)
3. ⏳ Créer le modal Buy (Phase 2)
4. ⏳ Tester un achat en sandbox
5. ⏳ Configurer les webhooks
6. ⏳ Passer en production

---

**Besoin d'aide ?** Consultez `/root/xcannes-dex/MOONPAY_INSTALLATION_COMPLETE.md`
