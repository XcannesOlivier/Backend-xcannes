# 🔐 Guide de nettoyage de l'historique Git

## ⚠️ IMPORTANT : À exécuter AVANT tout commit futur

Ce guide vous permet de supprimer définitivement les valeurs sensibles (clés API, secrets, seeds) de l'historique Git.

---

## 📋 Prérequis

### Installation de git-filter-repo

```bash
# Vérifier si Git est installé
git --version

# Installer git-filter-repo
pip install git-filter-repo

# OU avec pip3
pip3 install git-filter-repo

# Vérifier l'installation
git filter-repo --version
```

---

## 🧹 Étape 1 : Sauvegarder avant nettoyage

```bash
# Créer une sauvegarde complète du dépôt
cd /root/xcannes-dex
tar -czf ~/xcannes-dex-backup-$(date +%Y%m%d-%H%M%S).tar.gz .

# Vérifier la sauvegarde
ls -lh ~/xcannes-dex-backup-*.tar.gz
```

---

## 🗑️ Étape 2 : Supprimer les fichiers sensibles de l'historique

### Option A : Supprimer des fichiers spécifiques

```bash
cd /root/xcannes-dex

# Supprimer .env et .env.local de tout l'historique
git filter-repo --path .env --path .env.local --invert-paths --force

# Supprimer également config/settings.json s'il contenait des secrets
git filter-repo --path config/settings.json --invert-paths --force

# Supprimer d'autres fichiers sensibles si nécessaire
# git filter-repo --path archives/generate_xrpl_wallets.js --invert-paths --force
```

### Option B : Supprimer des valeurs sensibles spécifiques (par regex)

```bash
# Remplacer toutes les occurrences d'une clé API par "REDACTED"
git filter-repo --replace-text <(echo "xumm_api_key_12345==>"XUMM_API_KEY_REDACTED"") --force

# Créer un fichier de remplacement pour plusieurs secrets
cat > /tmp/secrets-to-remove.txt << 'EOF'
rpshnaf39wBUDNEGHJKLM4PQRST7VWXYZ2bcdeCg65jkm8oFqi1tuvAxyz==>SEED_REDACTED
sk_test_51==>STRIPE_KEY_REDACTED
sk_live_51==>STRIPE_KEY_REDACTED
whsec_==>WEBHOOK_SECRET_REDACTED
EOF

git filter-repo --replace-text /tmp/secrets-to-remove.txt --force
```

---

## 🔄 Étape 3 : Force-push sur le dépôt distant

```bash
# Ajouter à nouveau l'origine (git filter-repo la supprime)
git remote add origin git@github.com:XcannesOlivier/Backend-xcannes.git

# Force-push sur la branche main
git push origin main --force

# Si vous avez d'autres branches, les nettoyer aussi
git branch -r | grep -v '\->' | while read remote; do
  branch=${remote#origin/}
  git push origin --delete $branch 2>/dev/null || true
done

# Puis recréer les branches nécessaires
git push origin main --force
```

---

## ✅ Étape 4 : Vérification

```bash
# Vérifier que les secrets ne sont plus dans l'historique
git log --all --full-history --source --extra=all -S "xumm_api_key" -- '*.env'
git log --all --full-history --source --extra=all -S "sk_test_" -- '*.env'
git log --all --full-history --source --extra=all -S "whsec_" -- '*.env'

# Si aucun résultat n'apparaît, c'est bon ✅
```

---

## 🧑‍💻 Étape 5 : Mettre à jour les autres développeurs

```bash
# Les autres développeurs doivent cloner à nouveau le dépôt
# ou faire :
git fetch origin
git reset --hard origin/main
git clean -fdx

# ⚠️ Cela supprimera TOUTES les modifications locales non commitées
```

---

## 📚 Alternative : BFG Repo-Cleaner (plus rapide)

Si vous préférez BFG (plus simple pour les gros dépôts) :

```bash
# Installation
wget https://repo1.maven.org/maven2/com/madgag/bfg/1.14.0/bfg-1.14.0.jar
alias bfg='java -jar /root/bfg-1.14.0.jar'

# Supprimer tous les fichiers .env de l'historique
cd /root/xcannes-dex
bfg --delete-files .env

# Supprimer toutes les occurrences de secrets (créer un fichier passwords.txt)
cat > /tmp/passwords.txt << 'EOF'
rpshnaf39wBUDNEGHJKLM4PQRST7VWXYZ2bcdeCg65jkm8oFqi1tuvAxyz
sk_test_51XXXXXXXXXX
sk_live_51XXXXXXXXXX
whsec_XXXXXXXXXX
EOF

bfg --replace-text /tmp/passwords.txt

# Nettoyer et compresser
git reflog expire --expire=now --all
git gc --prune=now --aggressive

# Force-push
git push origin main --force
```

---

## 🔒 Étape 6 : Invalidation des anciennes clés

**CRITIQUE** : Après le nettoyage de l'historique, vous DEVEZ :

1. **Révoquer toutes les anciennes clés API** :
   - XUMM : Régénérer API Key et Secret sur https://apps.xumm.dev
   - Stripe : Révoquer et créer de nouvelles clés sur https://dashboard.stripe.com/apikeys
   - Autres services utilisés

2. **Mettre à jour votre fichier `.env` local** avec les nouvelles clés

3. **NE JAMAIS recommiter les nouvelles clés** dans Git

---

## 📝 Notes importantes

- ⚠️ **Cette opération est IRRÉVERSIBLE** sur le dépôt distant après le force-push
- 🔄 Tous les collaborateurs doivent re-cloner le dépôt
- 🔐 Les anciennes clés exposées doivent être révoquées même après nettoyage
- 📦 Les sauvegardes locales peuvent toujours contenir les anciennes clés
- 🔍 GitHub/GitLab peuvent avoir des caches : contactez le support si nécessaire

---

## 🆘 En cas de problème

Si quelque chose se passe mal :

```bash
# Restaurer depuis la sauvegarde
cd /root
tar -xzf xcannes-dex-backup-XXXXXXXXX.tar.gz -C xcannes-dex-restored
cd xcannes-dex-restored
```

---

## 🔗 Ressources

- [git-filter-repo Documentation](https://github.com/newren/git-filter-repo)
- [BFG Repo-Cleaner](https://rtyley.github.io/bfg-repo-cleaner/)
- [GitHub: Removing sensitive data](https://docs.github.com/en/authentication/keeping-your-account-and-data-secure/removing-sensitive-data-from-a-repository)
