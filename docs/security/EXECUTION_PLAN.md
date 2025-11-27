# 🔐 Plan d'exécution : Sécurisation complète du dépôt XCANNES DEX

Ce document résume toutes les étapes nécessaires pour sécuriser complètement votre dépôt Git et vos services PM2.

---

## ⚠️ IMPORTANT - À lire avant de commencer

- **Sauvegardez tout** avant de commencer (`.env`, base de données, code)
- **Prévoyez une fenêtre de maintenance** pour éviter les interruptions
- **Testez en environnement de dev** si possible
- **Informez l'équipe** que le dépôt sera réécrit

---

## 📋 Checklist complète

### Phase 1 : Sauvegarde et préparation (15 min)

- [ ] **Sauvegarder le dépôt complet**
  ```bash
  cd /root
  tar -czf xcannes-dex-backup-$(date +%Y%m%d-%H%M%S).tar.gz xcannes-dex/
  ls -lh xcannes-dex-backup-*.tar.gz
  ```

- [ ] **Sauvegarder les secrets actuels**
  ```bash
  cd /root/xcannes-dex
  cp .env .env.backup-$(date +%Y%m%d)
  
  # OU les sauvegarder dans Bitwarden (recommandé)
  # Suivre : docs/security/SECRETS_MANAGEMENT.md
  ```

- [ ] **Vérifier que tous les services fonctionnent**
  ```bash
  pm2 list
  pm2 logs --lines 20
  ```

- [ ] **Identifier toutes les clés exposées**
  ```bash
  # Rechercher dans l'historique Git
  git log --all --full-history --source --extra=all -S "sk_test_" -- '*.env'
  git log --all --full-history --source --extra=all -S "xumm" -- '*.env'
  git log --all --full-history --source --extra=all -S "rpshnaf" -- '*.env'
  ```

---

### Phase 2 : Nettoyage de l'historique Git (30 min)

**⚠️ CRITIQUE : Cette étape est irréversible**

- [ ] **Installer git-filter-repo**
  ```bash
  pip install git-filter-repo
  git filter-repo --version
  ```

- [ ] **Exécuter le nettoyage**
  ```bash
  cd /root/xcannes-dex
  
  # Option A : Supprimer des fichiers complets
  git filter-repo --path .env --path .env.local --invert-paths --force
  
  # Option B : Remplacer des valeurs spécifiques (plus sûr)
  cat > /tmp/secrets-to-remove.txt << 'EOF'
  sk_test_51==>STRIPE_KEY_REDACTED
  sk_live_51==>STRIPE_KEY_REDACTED
  whsec_==>WEBHOOK_SECRET_REDACTED
  rpshnaf39wBUDNEGHJKLM4PQRST7VWXYZ2bcdeCg65jkm8oFqi1tuvAxyz==>SEED_REDACTED
  EOF
  
  git filter-repo --replace-text /tmp/secrets-to-remove.txt --force
  ```

- [ ] **Vérifier le nettoyage**
  ```bash
  # Ces commandes ne doivent rien retourner
  git log --all --full-history -S "sk_test_51" -- '*.env'
  git log --all --full-history -S "whsec_" -- '*.env'
  ```

- [ ] **Réajouter l'origine et force-push**
  ```bash
  git remote add origin git@github.com:XcannesOlivier/Backend-xcannes.git
  git push origin main --force
  ```

  **Guide détaillé** : `docs/security/GIT_HISTORY_CLEANUP.md`

---

### Phase 3 : Révocation des anciennes clés (15 min)

**⚠️ OBLIGATOIRE même après nettoyage de l'historique**

- [ ] **Révoquer les clés XUMM**
  - Se connecter : https://apps.xumm.dev
  - Supprimer l'ancienne application OU régénérer les clés
  - Noter les nouvelles clés

- [ ] **Révoquer les clés Stripe**
  - Se connecter : https://dashboard.stripe.com/apikeys
  - Supprimer les anciennes clés (test ET live)
  - Créer de nouvelles clés
  - Noter les nouvelles clés

- [ ] **Révoquer autres clés exposées**
  - Identifier tous les services utilisés
  - Régénérer les clés d'accès

---

### Phase 4 : Configuration sécurisée (20 min)

- [ ] **Mettre à jour .env avec les nouvelles clés**
  ```bash
  cd /root/xcannes-dex
  nano .env
  
  # Remplacer :
  # - XUMM_API_KEY=...
  # - XUMM_API_SECRET=...
  # - STRIPE_SECRET_KEY=...
  # - STRIPE_WEBHOOK_SECRET=...
  ```

- [ ] **Vérifier que .env est bien ignoré**
  ```bash
  git status
  # .env ne doit PAS apparaître
  
  # Si .env apparaît :
  git rm --cached .env
  git commit -m "Remove .env from tracking"
  ```

- [ ] **Sauvegarder les nouveaux secrets**
  ```bash
  # Dans Bitwarden (recommandé)
  # Suivre : docs/security/SECRETS_MANAGEMENT.md
  
  # OU dans un autre gestionnaire de mots de passe
  ```

---

### Phase 5 : Redémarrage des services PM2 (10 min)

- [ ] **Arrêter tous les services**
  ```bash
  pm2 stop all
  ```

- [ ] **Redémarrer avec les nouvelles variables**
  ```bash
  cd /root/xcannes-dex
  ./scripts/pm2-secure-restart.sh --full-restart
  ```

- [ ] **Vérifier que tous les services sont en ligne**
  ```bash
  pm2 list
  pm2 logs --lines 50
  ```

- [ ] **Tester l'API**
  ```bash
  # Tester l'API
  curl http://localhost:3001/api/health
  
  # Tester le WebSocket
  curl http://localhost:3002/health
  
  # Tester le frontend
  curl http://localhost:2500
  ```

---

### Phase 6 : Tests et validation (15 min)

- [ ] **Tester XUMM**
  - Se connecter au frontend
  - Tester la connexion XUMM
  - Vérifier qu'un QR code s'affiche

- [ ] **Tester Stripe**
  - Créer un paiement test
  - Vérifier les webhooks
  - Consulter les logs Stripe

- [ ] **Tester les flux principaux**
  - Affichage du DEX
  - Orderbook en temps réel
  - Historique des trades
  - Graphique de prix

---

### Phase 7 : Nettoyage final (10 min)

- [ ] **Supprimer les anciennes sauvegardes locales**
  ```bash
  # ⚠️ Faire SEULEMENT après validation complète
  rm /root/xcannes-dex/.env.backup-*
  rm /tmp/secrets-to-remove.txt
  ```

- [ ] **Vérifier .gitignore**
  ```bash
  cat /root/xcannes-dex/.gitignore
  # Doit contenir .env, .env.local, .env.*, etc.
  ```

- [ ] **Commit final**
  ```bash
  git add .gitignore
  git commit -m "security: Enhanced .gitignore for sensitive files"
  git push origin main
  ```

---

### Phase 8 : Mise à jour de l'équipe (5 min)

- [ ] **Informer l'équipe du nettoyage Git**
  ```
  ⚠️ L'historique Git a été réécrit
  
  Tous les développeurs doivent :
  1. Sauvegarder leurs modifications locales
  2. Re-cloner le dépôt
  
  git clone git@github.com:XcannesOlivier/Backend-xcannes.git
  
  OU :
  git fetch origin
  git reset --hard origin/main
  git clean -fdx
  ```

- [ ] **Partager les nouveaux secrets de manière sécurisée**
  - Via Bitwarden partagé
  - OU via un lien OneTimeSecret
  - **JAMAIS par email, Slack, Discord non chiffré**

---

## 📚 Documentation créée

Tous les guides détaillés sont disponibles dans :

1. **Nettoyage Git** : `docs/security/GIT_HISTORY_CLEANUP.md`
2. **Gestion des secrets** : `docs/security/SECRETS_MANAGEMENT.md`
3. **Script PM2** : `scripts/pm2-secure-restart.sh`
4. **Script backup** : `scripts/backup-secrets.sh`

---

## 🔄 Automatisation future

### Sauvegarde automatique hebdomadaire

```bash
# Ajouter à la crontab
crontab -e

# Ajouter cette ligne (tous les lundis à 2h du matin)
0 2 * * 1 /root/xcannes-dex/scripts/backup-secrets.sh >> /root/xcannes-dex/logs/backup-secrets.log 2>&1
```

### Rotation des clés trimestrielle

Créer un rappel pour changer les clés tous les 3 mois :

1. Régénérer les clés XUMM et Stripe
2. Mettre à jour `.env`
3. Sauvegarder dans Bitwarden
4. Redémarrer les services
5. Révoquer les anciennes clés 24h après (pour laisser le temps de rollback si besoin)

---

## 🆘 En cas de problème

### Restaurer depuis la sauvegarde

```bash
cd /root
tar -xzf xcannes-dex-backup-XXXXXXXXX.tar.gz -C xcannes-dex-restored
cd xcannes-dex-restored
pm2 start ecosystem.config.js
```

### Service qui ne démarre pas

```bash
# Vérifier les logs
pm2 logs xcannes-api --lines 100

# Vérifier les variables d'environnement
pm2 env 0

# Tester manuellement
cd /root/xcannes-dex
node services/apiServer.js
```

### Clé invalide

1. Vérifier que la clé est correcte dans `.env`
2. Vérifier qu'il n'y a pas d'espace ou de caractère invisible
3. Régénérer la clé sur le service
4. Redémarrer : `./scripts/pm2-secure-restart.sh --full-restart`

---

## ✅ Résultat attendu

Après avoir suivi toutes ces étapes :

✅ L'historique Git ne contient plus de secrets  
✅ Les anciennes clés exposées sont révoquées  
✅ Les nouveaux secrets sont dans un gestionnaire de mots de passe  
✅ PM2 fonctionne avec les variables d'environnement sécurisées  
✅ `.gitignore` empêche les futurs commits de secrets  
✅ L'équipe est informée et a accès aux nouveaux secrets  
✅ Les sauvegardes automatiques sont configurées  

---

## 🔗 Commandes rapides

```bash
# Vérifier l'état des services
pm2 list && pm2 logs --lines 20

# Redémarrer avec nouvelles variables
./scripts/pm2-secure-restart.sh --full-restart

# Sauvegarder les secrets
./scripts/backup-secrets.sh

# Vérifier que .env n'est pas tracké
git status | grep .env

# Rechercher des secrets dans l'historique
git log --all --full-history -S "mot_cle_secret"
```

---

## 📞 Contact et support

En cas de question ou de problème, consultez :

- **Documentation GitHub** : [Removing sensitive data](https://docs.github.com/en/authentication/keeping-your-account-and-data-secure/removing-sensitive-data-from-a-repository)
- **Support XUMM** : https://support.xumm.app
- **Support Stripe** : https://support.stripe.com

---

**Dernière mise à jour** : 2025-11-24  
**Version** : 1.0  
**Statut** : ✅ Prêt pour exécution
