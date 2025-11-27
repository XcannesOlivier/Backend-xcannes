# 🔐 Guide de sauvegarde sécurisée des secrets

## 📋 Vue d'ensemble

Ce guide explique comment sauvegarder et gérer de manière sécurisée toutes les clés API, secrets et autres informations sensibles du projet XCANNES DEX.

---

## ⚠️ RÈGLES D'OR

1. **NE JAMAIS** stocker de secrets en clair dans Git
2. **TOUJOURS** utiliser un gestionnaire de mots de passe professionnel
3. **RÉVOQUER** immédiatement toute clé exposée publiquement
4. **UTILISER** des clés différentes pour dev/staging/production
5. **PARTAGER** les secrets uniquement via des canaux chiffrés

---

## 🔑 Liste des secrets à sauvegarder

### Secrets critiques (à changer immédiatement si exposés)

- ✅ **XUMM API Key** (`XUMM_API_KEY`)
- ✅ **XUMM API Secret** (`XUMM_API_SECRET`)
- ✅ **Stripe Secret Key** (`STRIPE_SECRET_KEY`)
- ✅ **Stripe Webhook Secret** (`STRIPE_WEBHOOK_SECRET`)
- ✅ **MongoDB URI** (si authentifié : `MONGODB_URI`)
- ✅ **Redis URL** (si authentifié : `REDIS_URL`)

### Secrets de moindre criticité

- ⚪ **XRP Wallet Seeds** (si utilisés pour des opérations automatiques)
- ⚪ **Clés d'API tierces** (analytics, monitoring, etc.)
- ⚪ **Tokens d'authentification** (GitHub, GitLab, etc.)

---

## 📦 Option 1 : Bitwarden (Recommandé - Open Source)

### Installation

```bash
# Installer le CLI Bitwarden
npm install -g @bitwarden/cli

# OU via snap
sudo snap install bw

# Se connecter
bw login

# Déverrouiller la session (valide 30 min)
export BW_SESSION=$(bw unlock --raw)
```

### Créer une entrée sécurisée

```bash
# Créer un dossier pour le projet
bw create folder "XCANNES DEX Secrets"

# Récupérer l'ID du dossier
FOLDER_ID=$(bw list folders | jq -r '.[] | select(.name=="XCANNES DEX Secrets") | .id')

# Créer une note sécurisée avec tous les secrets
bw create item \
  --folderId "$FOLDER_ID" \
  --name "XCANNES Backend .env Production" \
  --type 2 \
  --notes "$(cat /root/xcannes-dex/.env)"

# OU créer des entrées individuelles
bw create item \
  --folderId "$FOLDER_ID" \
  --name "XUMM API Production" \
  --username "XUMM_API_KEY" \
  --password "votre-xumm-api-key-ici" \
  --url "https://apps.xumm.dev"
```

### Récupérer un secret

```bash
# Lister les items
bw list items --folderid "$FOLDER_ID"

# Récupérer une note complète
bw get item "XCANNES Backend .env Production" | jq -r '.notes'

# Récupérer un champ spécifique
bw get password "XUMM API Production"
```

### Script d'export/import automatisé

```bash
# Export sécurisé vers Bitwarden
#!/bin/bash
BW_SESSION=$(bw unlock --raw)
FOLDER_ID=$(bw list folders | jq -r '.[] | select(.name=="XCANNES DEX Secrets") | .id')

# Créer une sauvegarde datée
bw get item "XCANNES Backend .env Production" &> /dev/null && \
  bw edit item "XCANNES Backend .env Production" --notes "$(cat .env)" || \
  bw create item --folderId "$FOLDER_ID" --name "XCANNES Backend .env Production" --type 2 --notes "$(cat .env)"

echo "✅ Secrets sauvegardés dans Bitwarden"
```

---

## 🔒 Option 2 : 1Password (Interface graphique + CLI)

### Installation

```bash
# Télécharger 1Password CLI
# https://1password.com/downloads/command-line/

# Linux
curl -sS https://downloads.1password.com/linux/keys/1password.asc | sudo gpg --dearmor --output /usr/share/keyrings/1password-archive-keyring.gpg
echo "deb [arch=$(dpkg --print-architecture) signed-by=/usr/share/keyrings/1password-archive-keyring.gpg] https://downloads.1password.com/linux/debian/$(dpkg --print-architecture) stable main" | sudo tee /etc/apt/sources.list.d/1password.list
sudo apt update && sudo apt install 1password-cli

# Se connecter
op signin
```

### Créer un coffre sécurisé

```bash
# Créer un nouveau vault
op vault create "XCANNES Production"

# Ajouter un item avec les secrets
op item create \
  --vault="XCANNES Production" \
  --category="Secure Note" \
  --title="Backend .env Production" \
  "notesPlain=$(cat /root/xcannes-dex/.env)"

# Ajouter des champs individuels
op item create \
  --vault="XCANNES Production" \
  --category="API Credential" \
  --title="XUMM API Production" \
  --url="https://apps.xumm.dev" \
  username="XUMM_API_KEY" \
  "password[password]=$(grep XUMM_API_KEY .env | cut -d'=' -f2)"
```

### Récupérer un secret

```bash
# Lister les items
op item list --vault="XCANNES Production"

# Récupérer un secret spécifique
op item get "Backend .env Production" --fields notesPlain

# Récupérer un champ spécifique
op item get "XUMM API Production" --fields password
```

---

## 🏦 Option 3 : HashiCorp Vault (Entreprise)

### Installation (Docker)

```bash
# Démarrer Vault en mode dev (NE PAS utiliser en production)
docker run -d --name=vault -p 8200:8200 -e 'VAULT_DEV_ROOT_TOKEN_ID=mytoken' vault

# OU installation native
wget -O- https://apt.releases.hashicorp.com/gpg | sudo gpg --dearmor -o /usr/share/keyrings/hashicorp-archive-keyring.gpg
echo "deb [signed-by=/usr/share/keyrings/hashicorp-archive-keyring.gpg] https://apt.releases.hashicorp.com $(lsb_release -cs) main" | sudo tee /etc/apt/sources.list.d/hashicorp.list
sudo apt update && sudo apt install vault

# Configurer l'adresse
export VAULT_ADDR='http://127.0.0.1:8200'
export VAULT_TOKEN='mytoken'
```

### Stocker des secrets

```bash
# Activer le moteur KV v2
vault secrets enable -version=2 kv

# Stocker tous les secrets
vault kv put kv/xcannes/production \
  XUMM_API_KEY="$(grep XUMM_API_KEY .env | cut -d'=' -f2)" \
  XUMM_API_SECRET="$(grep XUMM_API_SECRET .env | cut -d'=' -f2)" \
  STRIPE_SECRET_KEY="$(grep STRIPE_SECRET_KEY .env | cut -d'=' -f2)" \
  STRIPE_WEBHOOK_SECRET="$(grep STRIPE_WEBHOOK_SECRET .env | cut -d'=' -f2)"
```

### Récupérer des secrets

```bash
# Récupérer tous les secrets
vault kv get kv/xcannes/production

# Récupérer un secret spécifique
vault kv get -field=XUMM_API_KEY kv/xcannes/production

# Générer un .env depuis Vault
vault kv get -format=json kv/xcannes/production | jq -r '.data.data | to_entries[] | "\(.key)=\(.value)"' > .env
```

---

## 📤 Option 4 : Partage sécurisé ponctuel

### Pour partager un secret temporairement

#### OneTimeSecret.com

```bash
# Via curl
curl -X POST https://onetimesecret.com/api/v1/share \
  -u "username:apikey" \
  -d "secret=$(cat .env)" \
  -d "ttl=3600"

# Récupérer le lien unique (expiration après consultation)
```

#### Bitwarden Send

```bash
# Créer un envoi temporaire (expire après X jours)
bw send create \
  --text "$(cat .env)" \
  --name "XCANNES .env" \
  --deleteInDays 1 \
  --maxAccessCount 1

# Récupérer le lien d'accès unique
```

---

## 🔄 Script de sauvegarde automatique

Créer un script pour sauvegarder automatiquement dans Bitwarden :

```bash
#!/bin/bash
# /root/xcannes-dex/scripts/backup-secrets.sh

set -euo pipefail

PROJECT_DIR="/root/xcannes-dex"
ENV_FILE="$PROJECT_DIR/.env"

# Vérifier que Bitwarden est déverrouillé
if ! bw status | grep -q "unlocked"; then
    echo "❌ Bitwarden est verrouillé. Déverrouillez avec : export BW_SESSION=\$(bw unlock --raw)"
    exit 1
fi

# Créer une sauvegarde datée
BACKUP_NAME="XCANNES Backend .env Production - $(date +%Y-%m-%d)"

bw create item \
  --name "$BACKUP_NAME" \
  --type 2 \
  --notes "$(cat $ENV_FILE)" \
  --folderId "$(bw list folders | jq -r '.[] | select(.name=="XCANNES DEX Secrets") | .id')"

echo "✅ Secrets sauvegardés : $BACKUP_NAME"

# Synchroniser avec le cloud
bw sync

echo "✅ Sauvegarde synchronisée avec le cloud Bitwarden"
```

---

## 📋 Checklist de migration sécurisée

- [ ] Installer un gestionnaire de mots de passe (Bitwarden/1Password/Vault)
- [ ] Créer un coffre/vault dédié au projet XCANNES
- [ ] Sauvegarder le fichier `.env` actuel
- [ ] Sauvegarder chaque secret individuellement avec son contexte
- [ ] Vérifier que la récupération fonctionne
- [ ] Supprimer les anciennes traces (historique Git, sauvegardes locales)
- [ ] Révoquer les anciennes clés exposées
- [ ] Générer de nouvelles clés et les stocker dans le gestionnaire
- [ ] Mettre à jour `.env` avec les nouvelles clés
- [ ] Tester le redémarrage des services avec les nouvelles clés
- [ ] Configurer une sauvegarde automatique hebdomadaire
- [ ] Documenter la procédure de récupération d'urgence
- [ ] Former l'équipe sur l'utilisation du gestionnaire

---

## 🆘 Procédure d'urgence (clé exposée)

Si une clé a été exposée publiquement :

1. **Immédiatement** :
   ```bash
   # Révoquer la clé sur le service concerné
   # XUMM : https://apps.xumm.dev
   # Stripe : https://dashboard.stripe.com/apikeys
   ```

2. **Générer une nouvelle clé** sur la plateforme

3. **Mettre à jour** `.env` et le gestionnaire de mots de passe

4. **Redémarrer** les services :
   ```bash
   ./scripts/pm2-secure-restart.sh --full-restart
   ```

5. **Vérifier** que tout fonctionne

6. **Nettoyer l'historique Git** (voir `docs/security/GIT_HISTORY_CLEANUP.md`)

---

## 📚 Ressources

- [Bitwarden CLI Documentation](https://bitwarden.com/help/cli/)
- [1Password CLI Documentation](https://developer.1password.com/docs/cli)
- [HashiCorp Vault Documentation](https://www.vaultproject.io/docs)
- [OWASP Secret Management](https://cheatsheetseries.owasp.org/cheatsheets/Secrets_Management_CheatSheet.html)

---

## 🔐 Bonnes pratiques

1. **Rotation régulière** : Changez les clés tous les 3-6 mois
2. **Principe du moindre privilège** : Donnez accès uniquement aux secrets nécessaires
3. **Audit régulier** : Vérifiez qui a accès à quoi
4. **Sauvegarde chiffrée** : Même les sauvegardes doivent être chiffrées
5. **2FA partout** : Activez l'authentification à deux facteurs sur tous les services
6. **Surveillance** : Configurez des alertes en cas d'utilisation suspecte
