#!/bin/bash
# Script de backup automatique

BACKUP_DIR="/root/backups"
PROJECT_DIR="/root/xcannes-dex"
TIMESTAMP=$(date +%Y%m%d-%H%M%S)
BACKUP_NAME="xcannes-dex-${TIMESTAMP}.tar.gz"

# Créer le dossier de backup
mkdir -p "$BACKUP_DIR"

# Backup du projet (sans node_modules pour gagner de l'espace)
echo "🔄 Création du backup..."
cd /root
tar -czf "${BACKUP_DIR}/${BACKUP_NAME}" \
    --exclude='node_modules' \
    --exclude='logs/*.log' \
    --exclude='.git' \
    xcannes-dex/

if [ $? -eq 0 ]; then
    echo "✅ Backup créé : ${BACKUP_DIR}/${BACKUP_NAME}"
    ls -lh "${BACKUP_DIR}/${BACKUP_NAME}"
    
    # Garder seulement les 10 derniers backups
    cd "$BACKUP_DIR"
    ls -t xcannes-dex-*.tar.gz | tail -n +11 | xargs -r rm
    echo "🗑️  Anciens backups nettoyés (conservés : 10 derniers)"
else
    echo "❌ Erreur lors du backup"
    exit 1
fi
