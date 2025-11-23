#!/bin/bash
# Script de monitoring de l'import historique

echo "📊 Status de l'Import Historique"
echo "================================="
echo ""

# Vérifier si le processus tourne
if ps aux | grep -v grep | grep "importHistoricalData" > /dev/null; then
    echo "✅ Import en cours..."
    echo ""
    
    # Dernières lignes du log
    echo "📝 Derniers événements:"
    tail -20 /root/xcannes-dex/logs/historical-import.log | grep -E "(Import de|Progression|trades|candles|Terminé)"
    echo ""
    
    # Stats MongoDB
    echo "💾 Données dans MongoDB:"
    curl -s http://localhost:3003/api/v1/stats/mongodb 2>/dev/null | jq -r '.data.details | to_entries[] | "\(.key): \(.value)"' 2>/dev/null || echo "API non disponible"
    
else
    echo "✅ Import terminé ou arrêté"
    echo ""
    echo "📝 Fin du log:"
    tail -30 /root/xcannes-dex/logs/historical-import.log | grep -E "(Statistiques|Paires|Trades|Candles|Durée)"
fi

echo ""
echo "Pour voir le log complet: tail -f logs/historical-import.log"
