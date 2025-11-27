#!/bin/bash

# ═══════════════════════════════════════════════════════════
# 📦 Script de sauvegarde automatique des secrets
# ═══════════════════════════════════════════════════════════
#
# Ce script sauvegarde automatiquement le fichier .env
# dans Bitwarden avec horodatage
#
# Prérequis :
#   - Bitwarden CLI installé : npm install -g @bitwarden/cli
#   - Session déverrouillée : export BW_SESSION=$(bw unlock --raw)
#
# Usage:
#   ./scripts/backup-secrets.sh
#
# Cron (tous les lundis à 2h du matin) :
#   0 2 * * 1 /root/xcannes-dex/scripts/backup-secrets.sh >> /root/xcannes-dex/logs/backup-secrets.log 2>&1
# ═══════════════════════════════════════════════════════════

set -euo pipefail

# Couleurs
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m'

log_info() { echo -e "${BLUE}ℹ${NC} $1"; }
log_success() { echo -e "${GREEN}✓${NC} $1"; }
log_warning() { echo -e "${YELLOW}⚠${NC} $1"; }
log_error() { echo -e "${RED}✗${NC} $1"; }

# Configuration
PROJECT_DIR="/root/xcannes-dex"
ENV_FILE="$PROJECT_DIR/.env"
FOLDER_NAME="XCANNES DEX Secrets"
BACKUP_NAME="XCANNES Backend .env Production - $(date +%Y-%m-%d_%H-%M)"

# ═══════════════════════════════════════════════════════════
# Vérifications
# ═══════════════════════════════════════════════════════════

log_info "🔍 Vérification de l'environnement..."

# Vérifier Bitwarden CLI
if ! command -v bw &> /dev/null; then
    log_error "Bitwarden CLI n'est pas installé"
    log_info "Installation : npm install -g @bitwarden/cli"
    exit 1
fi

# Vérifier que le fichier .env existe
if [[ ! -f "$ENV_FILE" ]]; then
    log_error "Fichier .env introuvable : $ENV_FILE"
    exit 1
fi

# Vérifier que Bitwarden est connecté et déverrouillé
BW_STATUS=$(bw status | jq -r '.status')
if [[ "$BW_STATUS" != "unlocked" ]]; then
    log_error "Bitwarden est $BW_STATUS. Déverrouillez avec :"
    echo "   export BW_SESSION=\$(bw unlock --raw)"
    exit 1
fi

log_success "Vérifications réussies"

# ═══════════════════════════════════════════════════════════
# Créer le dossier s'il n'existe pas
# ═══════════════════════════════════════════════════════════

log_info "📁 Vérification du dossier Bitwarden..."

FOLDER_ID=$(bw list folders | jq -r ".[] | select(.name==\"$FOLDER_NAME\") | .id")

if [[ -z "$FOLDER_ID" ]]; then
    log_info "Création du dossier '$FOLDER_NAME'..."
    FOLDER_ID=$(bw create folder "$FOLDER_NAME" | jq -r '.id')
    log_success "Dossier créé : $FOLDER_ID"
else
    log_success "Dossier existant : $FOLDER_ID"
fi

# ═══════════════════════════════════════════════════════════
# Sauvegarder le fichier .env
# ═══════════════════════════════════════════════════════════

log_info "💾 Sauvegarde de .env dans Bitwarden..."

# Créer un JSON pour l'item
ITEM_JSON=$(cat <<EOF
{
  "type": 2,
  "name": "$BACKUP_NAME",
  "notes": $(jq -Rs . < "$ENV_FILE"),
  "folderId": "$FOLDER_ID",
  "favorite": false
}
EOF
)

# Créer l'item
if echo "$ITEM_JSON" | bw encode | bw create item; then
    log_success "Sauvegarde créée : $BACKUP_NAME"
else
    log_error "Échec de la sauvegarde"
    exit 1
fi

# ═══════════════════════════════════════════════════════════
# Synchroniser avec le cloud
# ═══════════════════════════════════════════════════════════

log_info "☁️  Synchronisation avec le cloud Bitwarden..."

if bw sync; then
    log_success "Synchronisation réussie"
else
    log_warning "Échec de la synchronisation (la sauvegarde est locale)"
fi

# ═══════════════════════════════════════════════════════════
# Nettoyage des anciennes sauvegardes (garder les 30 dernières)
# ═══════════════════════════════════════════════════════════

log_info "🧹 Nettoyage des anciennes sauvegardes..."

OLD_BACKUPS=$(bw list items --folderid "$FOLDER_ID" | \
  jq -r '.[] | select(.name | startswith("XCANNES Backend .env Production -")) | .id' | \
  tail -n +31)

if [[ -n "$OLD_BACKUPS" ]]; then
    DELETED_COUNT=0
    while IFS= read -r ITEM_ID; do
        if bw delete item "$ITEM_ID"; then
            ((DELETED_COUNT++))
        fi
    done <<< "$OLD_BACKUPS"
    
    if [[ $DELETED_COUNT -gt 0 ]]; then
        log_success "Supprimé $DELETED_COUNT ancienne(s) sauvegarde(s)"
    fi
else
    log_info "Aucune ancienne sauvegarde à supprimer"
fi

# ═══════════════════════════════════════════════════════════
# Résumé
# ═══════════════════════════════════════════════════════════

echo ""
echo "════════════════════════════════════════════════════════"
log_success "✅ Sauvegarde terminée avec succès"
echo "════════════════════════════════════════════════════════"
echo ""
log_info "📦 Sauvegarde : $BACKUP_NAME"
log_info "📁 Dossier : $FOLDER_NAME"
log_info "🕐 Date : $(date '+%Y-%m-%d %H:%M:%S')"
echo ""
log_info "💡 Pour restaurer :"
echo "   bw list items --folderid \"$FOLDER_ID\" | jq -r '.[] | select(.name==\"$BACKUP_NAME\") | .notes' > .env"
echo ""
