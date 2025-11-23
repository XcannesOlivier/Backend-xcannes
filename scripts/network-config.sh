#!/bin/bash
# Script pour obtenir l'IP publique du serveur

echo "🌐 Configuration Réseau pour Frontend/Backend"
echo "=============================================="
echo ""

# IP publique
PUBLIC_IP=$(curl -s ifconfig.me)
echo "📍 IP Publique du serveur : $PUBLIC_IP"
echo ""

# IP locale
LOCAL_IP=$(hostname -I | awk '{print $1}')
echo "🏠 IP Locale : $LOCAL_IP"
echo ""

# Port de l'API
API_PORT=3001
echo "🔌 Port API : $API_PORT"
echo ""

# Test si l'API répond
echo "🧪 Test de l'API..."
if curl -s http://localhost:$API_PORT/health > /dev/null 2>&1; then
    echo "✅ API accessible localement"
else
    echo "❌ API non accessible - Vérifier que PM2 tourne"
    echo "   → pm2 status"
    exit 1
fi
echo ""

# Vérifier le firewall
echo "🔥 Vérification Firewall..."
if command -v ufw &> /dev/null; then
    UFW_STATUS=$(sudo ufw status | grep "$API_PORT" | grep ALLOW)
    if [ -n "$UFW_STATUS" ]; then
        echo "✅ Port $API_PORT ouvert dans UFW"
    else
        echo "⚠️  Port $API_PORT NON ouvert dans UFW"
        echo "   → Exécuter : sudo ufw allow $API_PORT/tcp"
    fi
else
    echo "ℹ️  UFW non installé (normal sur certains serveurs)"
fi
echo ""

# Configuration frontend
echo "=============================================="
echo "📝 CONFIGURATION POUR TON FRONTEND"
echo "=============================================="
echo ""
echo "Dans ton code frontend, utilise :"
echo ""
echo "const API_URL = 'http://$PUBLIC_IP:$API_PORT';"
echo ""
echo "Ou si tu as un nom de domaine :"
echo "const API_URL = 'https://api.ton-domaine.com';"
echo ""
echo "=============================================="
echo "🧪 TESTER DEPUIS TON PC"
echo "=============================================="
echo ""
echo "Ouvre un terminal sur ton PC et exécute :"
echo ""
echo "curl http://$PUBLIC_IP:$API_PORT/health"
echo ""
echo "Tu devrais voir : {\"status\": \"ok\", ...}"
echo ""
echo "=============================================="
echo "📋 ROUTES API DISPONIBLES"
echo "=============================================="
echo ""
echo "GET http://$PUBLIC_IP:$API_PORT/health"
echo "GET http://$PUBLIC_IP:$API_PORT/pairs"
echo "GET http://$PUBLIC_IP:$API_PORT/orderbook?base=XCS&counter=XRP"
echo "GET http://$PUBLIC_IP:$API_PORT/bots"
echo "GET http://$PUBLIC_IP:$API_PORT/principal"
echo ""
echo "=============================================="
