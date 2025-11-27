#!/bin/bash
# Script de vérification de santé

echo "🔍 HEALTH CHECK XCANNES-DEX"
echo "============================"
echo ""

# 1. Vérifier que les process tournent
echo "📊 Processus Node.js :"
PROCESSES=$(ps aux | grep "node.*xcannes" | grep -v grep)
if [ -z "$PROCESSES" ]; then
    echo "❌ Aucun processus Node.js détecté !"
else
    echo "$PROCESSES"
fi
echo ""

# 2. Vérifier la connexion XRPL
echo "🌐 Connexion XRPL :"
if timeout 5 bash -c 'echo > /dev/tcp/xrplcluster.com/443' 2>/dev/null; then
    echo "✅ xrplcluster.com accessible"
else
    echo "❌ Impossible de joindre xrplcluster.com"
fi
echo ""

# 3. Vérifier les fichiers critiques
echo "📁 Fichiers critiques :"
FILES=(".env" "package.json" "ecosystem.config.js" "services/xrplClient.js")
for file in "${FILES[@]}"; do
    if [ -f "/root/xcannes-dex/$file" ]; then
        echo "✅ $file"
    else
        echo "❌ $file MANQUANT"
    fi
done
echo ""

# 4. Vérifier les logs récents
echo "📝 Dernières lignes de logs :"
if [ -d "/root/xcannes-dex/logs" ]; then
    find /root/xcannes-dex/logs -name "*.log" -type f -exec tail -n 3 {} + 2>/dev/null
else
    echo "⚠️  Aucun log trouvé"
fi
echo ""

# 5. Vérifier l'espace disque
echo "💾 Espace disque :"
df -h / | tail -n 1
echo ""

# 6. Vérifier la mémoire
echo "🧠 Mémoire :"
free -h | grep "Mem:"
echo ""

echo "============================"
echo "✅ Health check terminé"
