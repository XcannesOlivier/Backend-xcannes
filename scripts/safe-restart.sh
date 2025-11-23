#!/bin/bash
# Script de redémarrage sécurisé

set -e  # Arrêter en cas d'erreur

echo "🔄 REDÉMARRAGE SÉCURISÉ"
echo "======================"
echo ""

# 1. Backup avant toute chose
echo "1️⃣ Création du backup..."
bash /root/xcannes-dex/scripts/backup.sh
echo ""

# 2. Arrêt propre des services
echo "2️⃣ Arrêt des services..."
if command -v pm2 &> /dev/null; then
    pm2 stop all 2>/dev/null || true
    pm2 delete all 2>/dev/null || true
else
    pkill -TERM -f "node.*xcannes" || true
    sleep 2
fi
echo "✅ Services arrêtés"
echo ""

# 3. Vérification de la config
echo "3️⃣ Vérification de la configuration..."
cd /root/xcannes-dex

if [ ! -f ".env" ]; then
    echo "❌ Fichier .env manquant !"
    exit 1
fi

if ! node scripts/checkAllWallets.js; then
    echo "❌ Problème avec les wallets !"
    exit 1
fi

if ! node scripts/validatePairs.js; then
    echo "❌ Problème avec les paires !"
    exit 1
fi

echo "✅ Configuration OK"
echo ""

# 4. Redémarrage
echo "4️⃣ Redémarrage des services..."

if command -v pm2 &> /dev/null; then
    # Avec PM2 (recommandé)
    pm2 start index.js --name "xcannes-dex-main"
    pm2 save
    pm2 logs --lines 20
else
    # Sans PM2
    echo "⚠️  PM2 non installé, démarrage en arrière-plan..."
    nohup node index.js > logs/main.log 2>&1 &
    echo $! > /tmp/xcannes-dex.pid
    echo "✅ PID: $(cat /tmp/xcannes-dex.pid)"
fi

echo ""
echo "======================"
echo "✅ Redémarrage terminé"
echo ""
echo "📊 Vérifier l'état avec :"
echo "   pm2 logs"
echo "   # ou"
echo "   tail -f logs/main.log"
