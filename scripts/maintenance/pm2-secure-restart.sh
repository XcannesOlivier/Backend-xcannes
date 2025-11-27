#!/bin/bash

# ═══════════════════════════════════════════════════════════
# 🔐 Configuration sécurisée PM2 pour XCANNES DEX
# ═══════════════════════════════════════════════════════════
# 
# Ce script charge les variables d'environnement depuis .env
# et redémarre proprement tous les services PM2
#
# Usage:
#   ./scripts/pm2-secure-restart.sh [--full-restart|--reload|--env-update]
#
# Options:
#   --full-restart : Arrête et redémarre tous les services (par défaut)
#   --reload       : Reload sans downtime (pour l'API et le frontend)
#   --env-update   : Met à jour uniquement les variables d'environnement
# ═══════════════════════════════════════════════════════════

set -euo pipefail

# Couleurs pour les logs
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m' # No Color

# Répertoire du projet
PROJECT_DIR="/root/xcannes-dex"
ENV_FILE="$PROJECT_DIR/.env"
ECOSYSTEM_FILE="$PROJECT_DIR/ecosystem.config.js"

# Mode de redémarrage
MODE="${1:---full-restart}"

# ═══════════════════════════════════════════════════════════
# Fonctions utilitaires
# ═══════════════════════════════════════════════════════════

log_info() {
    echo -e "${BLUE}ℹ${NC} $1"
}

log_success() {
    echo -e "${GREEN}✓${NC} $1"
}

log_warning() {
    echo -e "${YELLOW}⚠${NC} $1"
}

log_error() {
    echo -e "${RED}✗${NC} $1"
}

check_file_exists() {
    if [[ ! -f "$1" ]]; then
        log_error "Fichier introuvable : $1"
        exit 1
    fi
}

check_pm2_installed() {
    if ! command -v pm2 &> /dev/null; then
        log_error "PM2 n'est pas installé. Installez-le avec : npm install -g pm2"
        exit 1
    fi
}

# ═══════════════════════════════════════════════════════════
# Vérifications préalables
# ═══════════════════════════════════════════════════════════

log_info "🔍 Vérification de l'environnement..."

check_pm2_installed
check_file_exists "$ENV_FILE"
check_file_exists "$ECOSYSTEM_FILE"

# Vérifier que .env contient des valeurs réelles (pas de placeholders)
if grep -q "your_xumm_api_key_here\|your-xumm-api-key-here\|sk_test_XXXX" "$ENV_FILE"; then
    log_warning ".env contient encore des placeholders. Assurez-vous d'avoir remplacé toutes les valeurs !"
    read -p "Continuer quand même ? (y/N) " -n 1 -r
    echo
    if [[ ! $REPLY =~ ^[Yy]$ ]]; then
        log_info "Annulé par l'utilisateur"
        exit 0
    fi
fi

log_success "Vérifications réussies"

# ═══════════════════════════════════════════════════════════
# Chargement des variables d'environnement
# ═══════════════════════════════════════════════════════════

log_info "📦 Chargement des variables d'environnement depuis .env..."

# Exporter les variables pour la session actuelle
set -a
source "$ENV_FILE"
set +a

log_success "Variables d'environnement chargées"

# Afficher les variables critiques (masquées)
log_info "🔑 Variables critiques détectées :"
echo "   - NODE_ENV: ${NODE_ENV:-non défini}"
echo "   - API_PORT: ${API_PORT:-3001}"
echo "   - WS_PORT: ${WS_PORT:-3002}"
echo "   - REDIS_URL: ${REDIS_URL:-non défini}"
echo "   - MONGODB_URI: ${MONGODB_URI:-non défini}"
echo "   - XUMM_API_KEY: ${XUMM_API_KEY:0:10}... (masqué)"
echo "   - STRIPE_SECRET_KEY: ${STRIPE_SECRET_KEY:0:10}... (masqué)"

# ═══════════════════════════════════════════════════════════
# Redémarrage des services PM2
# ═══════════════════════════════════════════════════════════

case $MODE in
    --full-restart)
        log_info "🔄 Redémarrage complet de tous les services PM2..."
        
        # Arrêter tous les services
        log_info "⏸️  Arrêt des services..."
        pm2 stop ecosystem.config.js || true
        
        # Supprimer les anciens processus
        log_info "🗑️  Suppression des anciens processus..."
        pm2 delete all || true
        
        # Démarrer avec les nouvelles variables d'environnement
        log_info "🚀 Démarrage des services avec les nouvelles variables..."
        pm2 start "$ECOSYSTEM_FILE" --env production --update-env
        
        log_success "Services redémarrés avec succès"
        ;;
        
    --reload)
        log_info "🔄 Rechargement sans downtime (reload)..."
        
        # Reload pour les services qui le supportent (API, frontend)
        pm2 reload xcannes-api xcannes-frontend --update-env || \
            pm2 restart xcannes-api xcannes-frontend --update-env
        
        # Restart pour les autres (WebSocket, orderbook, trades)
        pm2 restart xcannes-websocket xcannes-orderbook xcannes-trades xcannes-market-data --update-env
        
        log_success "Services rechargés avec succès"
        ;;
        
    --env-update)
        log_info "🔄 Mise à jour des variables d'environnement uniquement..."
        
        # Mettre à jour les variables sans redémarrer
        pm2 restart all --update-env
        
        log_success "Variables d'environnement mises à jour"
        ;;
        
    *)
        log_error "Mode inconnu : $MODE"
        echo "Usage: $0 [--full-restart|--reload|--env-update]"
        exit 1
        ;;
esac

# ═══════════════════════════════════════════════════════════
# Vérification post-démarrage
# ═══════════════════════════════════════════════════════════

log_info "🔍 Vérification de l'état des services..."
sleep 2

pm2 list

echo ""
log_info "📊 Statut détaillé :"
pm2 jlist | jq -r '.[] | "\(.name): \(.pm2_env.status) (PID: \(.pid // "N/A"), Memory: \(.monit.memory // 0 / 1024 / 1024 | floor)MB)"'

# Vérifier que tous les services sont en ligne
STOPPED_SERVICES=$(pm2 jlist | jq -r '.[] | select(.pm2_env.status != "online") | .name')

if [[ -z "$STOPPED_SERVICES" ]]; then
    log_success "✅ Tous les services sont en ligne"
else
    log_warning "⚠️  Services arrêtés : $STOPPED_SERVICES"
    log_info "Consultez les logs : pm2 logs"
fi

# ═══════════════════════════════════════════════════════════
# Sauvegarder la configuration PM2
# ═══════════════════════════════════════════════════════════

log_info "💾 Sauvegarde de la configuration PM2..."
pm2 save

log_success "Configuration PM2 sauvegardée"

# ═══════════════════════════════════════════════════════════
# Afficher les commandes utiles
# ═══════════════════════════════════════════════════════════

echo ""
echo "════════════════════════════════════════════════════════"
log_success "✅ Configuration PM2 terminée avec succès !"
echo "════════════════════════════════════════════════════════"
echo ""
echo "📚 Commandes utiles :"
echo "   pm2 list                    - Liste des services"
echo "   pm2 logs                    - Tous les logs en temps réel"
echo "   pm2 logs xcannes-api        - Logs d'un service spécifique"
echo "   pm2 monit                   - Monitoring interactif"
echo "   pm2 restart xcannes-api     - Redémarrer un service"
echo "   pm2 env 0                   - Afficher les variables d'un processus"
echo ""
echo "🔐 Sécurité :"
echo "   - Les secrets sont chargés depuis .env (non versionné)"
echo "   - Utilisez un gestionnaire de mots de passe pour sauvegarder .env"
echo "   - Ne partagez jamais le fichier .env publiquement"
echo ""
