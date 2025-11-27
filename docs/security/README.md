# 🔐 README : Sécurisation du dépôt XCANNES DEX

## 📁 Fichiers créés

Ce dossier contient tous les guides et scripts nécessaires pour sécuriser complètement le dépôt et les services.

### 📚 Documentation

1. **`EXECUTION_PLAN.md`** ⭐ **COMMENCER ICI**
   - Plan complet étape par étape
   - Checklist de toutes les actions
   - Commandes à exécuter
   - Durée : ~2h

2. **`GIT_HISTORY_CLEANUP.md`**
   - Guide détaillé pour nettoyer l'historique Git
   - Utilisation de `git-filter-repo` et BFG
   - Exemples concrets de commandes
   - Vérifications post-nettoyage

3. **`SECRETS_MANAGEMENT.md`**
   - Guide complet de gestion des secrets
   - Bitwarden, 1Password, Vault
   - Scripts d'automatisation
   - Bonnes pratiques de sécurité

### 🛠️ Scripts

Tous les scripts sont dans `/root/xcannes-dex/scripts/` :

1. **`pm2-secure-restart.sh`** - Redémarrage sécurisé PM2
   ```bash
   # Redémarrage complet
   ./scripts/pm2-secure-restart.sh --full-restart
   
   # Reload sans downtime
   ./scripts/pm2-secure-restart.sh --reload
   
   # Mise à jour des variables uniquement
   ./scripts/pm2-secure-restart.sh --env-update
   ```

2. **`backup-secrets.sh`** - Sauvegarde automatique dans Bitwarden
   ```bash
   # Sauvegarde manuelle
   ./scripts/backup-secrets.sh
   
   # Automatiser (crontab)
   0 2 * * 1 /root/xcannes-dex/scripts/backup-secrets.sh >> /root/xcannes-dex/logs/backup-secrets.log 2>&1
   ```

### 📄 Templates

- **`/root/xcannes-dex/.env.example`** - Template du fichier .env (déjà existant, vérifié)
- **`/root/xcannes-dex/.gitignore`** - Renforcé pour bloquer tous les fichiers sensibles

---

## 🚀 Démarrage rapide

### Étape 1 : Lire le plan d'exécution

```bash
cat /root/xcannes-dex/docs/security/EXECUTION_PLAN.md
```

### Étape 2 : Sauvegarder tout

```bash
# Sauvegarde complète
cd /root
tar -czf xcannes-dex-backup-$(date +%Y%m%d-%H%M%S).tar.gz xcannes-dex/

# Sauvegarde du .env
cd /root/xcannes-dex
cp .env .env.backup-$(date +%Y%m%d)
```

### Étape 3 : Nettoyer l'historique Git

```bash
# Installer git-filter-repo
pip install git-filter-repo

# Nettoyer (voir EXECUTION_PLAN.md pour les détails)
cd /root/xcannes-dex
git filter-repo --path .env --invert-paths --force

# Force-push
git remote add origin git@github.com:XcannesOlivier/Backend-xcannes.git
git push origin main --force
```

### Étape 4 : Révoquer les anciennes clés

- XUMM : https://apps.xumm.dev
- Stripe : https://dashboard.stripe.com/apikeys

### Étape 5 : Mettre à jour .env avec les nouvelles clés

```bash
nano /root/xcannes-dex/.env
```

### Étape 6 : Redémarrer les services

```bash
cd /root/xcannes-dex
./scripts/pm2-secure-restart.sh --full-restart
```

### Étape 7 : Vérifier

```bash
pm2 list
pm2 logs --lines 50
curl http://localhost:3001/api/health
```

---

## ⚠️ Points critiques

### ❌ À NE JAMAIS FAIRE

- Commiter `.env` dans Git
- Partager des secrets par email/Slack non chiffré
- Utiliser les mêmes clés en dev/staging/production
- Oublier de révoquer les anciennes clés exposées

### ✅ À TOUJOURS FAIRE

- Utiliser un gestionnaire de mots de passe (Bitwarden, 1Password, Vault)
- Changer les clés tous les 3-6 mois
- Vérifier que `.env` est dans `.gitignore` avant chaque commit
- Sauvegarder les secrets de manière sécurisée
- Utiliser 2FA partout

---

## 📊 Chronologie recommandée

| Phase | Durée | Peut être reporté ? |
|-------|-------|---------------------|
| Sauvegarde | 15 min | ❌ Non |
| Nettoyage Git | 30 min | ⚠️ Urgent si clés exposées |
| Révocation clés | 15 min | ❌ Critique |
| Configuration | 20 min | ❌ Non |
| Redémarrage PM2 | 10 min | ❌ Non |
| Tests | 15 min | ❌ Non |
| Nettoyage | 10 min | ✅ Oui |
| Documentation équipe | 5 min | ⚠️ Important |

**Total : ~2h** (avec fenêtre de maintenance)

---

## 🔄 Maintenance continue

### Hebdomadaire

```bash
# Sauvegarde automatique (via cron)
0 2 * * 1 /root/xcannes-dex/scripts/backup-secrets.sh
```

### Mensuelle

- Vérifier les logs d'accès aux services
- Auditer les clés API actives
- Vérifier que `.env` n'est pas tracké

### Trimestrielle

- Rotation complète des clés API
- Revue de sécurité
- Mise à jour des dépendances

---

## 🆘 Aide et dépannage

### Service ne démarre pas

```bash
# Logs détaillés
pm2 logs xcannes-api --lines 200

# Variables d'environnement
pm2 env 0

# Test manuel
cd /root/xcannes-dex
node services/apiServer.js
```

### Clé invalide

1. Vérifier dans `.env` (pas d'espace, pas de guillemets)
2. Régénérer sur le service
3. Tester avec curl/Postman
4. Redémarrer PM2

### Git refuse le push

```bash
# Après git-filter-repo, l'origine est supprimée
git remote add origin git@github.com:XcannesOlivier/Backend-xcannes.git
git push origin main --force
```

---

## 📞 Ressources

- **GitHub Docs** : [Removing sensitive data](https://docs.github.com/en/authentication/keeping-your-account-and-data-secure/removing-sensitive-data-from-a-repository)
- **Bitwarden** : https://bitwarden.com/help/cli/
- **git-filter-repo** : https://github.com/newren/git-filter-repo
- **OWASP** : https://cheatsheetseries.owasp.org/cheatsheets/Secrets_Management_CheatSheet.html

---

## ✅ Statut de sécurité

Après avoir suivi ce guide :

- [x] Documentation créée
- [x] Scripts prêts
- [x] .gitignore renforcé
- [ ] Historique Git nettoyé (à exécuter)
- [ ] Anciennes clés révoquées (à exécuter)
- [ ] PM2 sécurisé (à exécuter)
- [ ] Secrets dans gestionnaire (à configurer)
- [ ] Équipe informée (à faire)

---

**Date de création** : 2025-11-24  
**Dernière mise à jour** : 2025-11-24  
**Auteur** : GitHub Copilot  
**Statut** : ✅ Prêt pour exécution
