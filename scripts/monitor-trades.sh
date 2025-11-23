#!/bin/bash

echo "🔍 Monitoring trades - Durée: 5 minutes"
echo "Démarrage: $(date)"
echo ""
echo "📊 État MongoDB au départ:"
mongosh xcannes_dex --quiet --eval "print('Trades actuels:', db.trades.countDocuments())"
echo ""

echo "📡 Surveillance des logs en temps réel..."
echo "──────────────────────────────────────────────────"
echo ""

# Surveiller les logs pendant 5 minutes
timeout 300 pm2 logs xcannes-trades --lines 0 --raw 2>&1 | grep --line-buffered -E "(⚡|✅ Trade|Trade sauvegardé)" &
PID=$!

# Vérifier MongoDB toutes les 30 secondes
for i in {1..10}; do
    sleep 30
    COUNT=$(mongosh xcannes_dex --quiet --eval "db.trades.countDocuments()" 2>/dev/null)
    echo ""
    echo "⏱️  Après ${i}x30s: $COUNT trades dans MongoDB"
done

# Arrêter le monitoring des logs
kill $PID 2>/dev/null

echo ""
echo "──────────────────────────────────────────────────"
echo "📊 État MongoDB final:"
mongosh xcannes_dex --quiet --eval "print('Trades totaux:', db.trades.countDocuments())"
echo ""
echo "📝 Derniers trades enregistrés:"
mongosh xcannes_dex --quiet --eval "db.trades.find().sort({timestamp: -1}).limit(3).forEach(t => print('  -', t.symbol, '- Prix:', t.price.toFixed(6), '- Montant:', t.amount.toFixed(2), '- Date:', t.timestamp))"
echo ""
echo "Fin: $(date)"
