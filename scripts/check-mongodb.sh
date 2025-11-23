#!/bin/bash

# Script de vérification rapide MongoDB pour Xcannes DEX
# Usage: ./check-mongodb.sh

echo "🔍 VÉRIFICATION MONGODB - XCANNES DEX"
echo "======================================"
echo ""

# Vérifier si MongoDB est accessible
if ! mongosh --quiet --eval "db.version()" > /dev/null 2>&1; then
    echo "❌ MongoDB n'est pas accessible"
    exit 1
fi

echo "✅ MongoDB connecté"
echo ""

# Collections et compteurs
echo "📊 STATISTIQUES DES COLLECTIONS"
echo "--------------------------------"

mongosh xcannes_dex --quiet --eval "
var orderbooks = db.orderbooks.countDocuments();
var trades = db.trades.countDocuments();
var candles_1h = db.candles_1h.countDocuments();
var candles_1m = db.candles_1m.countDocuments();

print('Orderbooks:     ' + orderbooks.toLocaleString().padStart(10) + ' documents');
print('Trades:         ' + trades.toLocaleString().padStart(10) + ' documents');
print('Candles 1h:     ' + candles_1h.toLocaleString().padStart(10) + ' documents');
print('Candles 1m:     ' + candles_1m.toLocaleString().padStart(10) + ' documents');
print('');
print('Total:          ' + (orderbooks + trades).toLocaleString().padStart(10) + ' documents');
"

echo ""
echo "📈 RÉPARTITION PAR PAIRE"
echo "------------------------"

mongosh xcannes_dex --quiet --eval "
print('ORDERBOOKS:');
db.orderbooks.aggregate([
  {\$group: {_id: '\$pair', count: {\$sum: 1}}},
  {\$sort: {count: -1}}
]).forEach(doc => {
  print('  ' + doc._id.padEnd(15) + doc.count.toLocaleString().padStart(8));
});

print('');
print('TRADES:');
var tradeCount = db.trades.countDocuments();
if (tradeCount > 0) {
  db.trades.aggregate([
    {\$group: {_id: '\$symbol', count: {\$sum: 1}}},
    {\$sort: {count: -1}}
  ]).forEach(doc => {
    print('  ' + doc._id.padEnd(15) + doc.count.toLocaleString().padStart(8));
  });
} else {
  print('  Aucun trade enregistré');
}
"

echo ""
echo "🕐 PÉRIODE DES DONNÉES"
echo "---------------------"

mongosh xcannes_dex --quiet --eval "
var oldest_ob = db.orderbooks.find().sort({timestamp: 1}).limit(1).toArray()[0];
var newest_ob = db.orderbooks.find().sort({timestamp: -1}).limit(1).toArray()[0];

if (oldest_ob && newest_ob) {
  print('Orderbooks:');
  print('  Premier: ' + oldest_ob.timestamp.toISOString());
  print('  Dernier: ' + newest_ob.timestamp.toISOString());
  var duration_ob = (newest_ob.timestamp - oldest_ob.timestamp) / 3600000;
  print('  Durée:   ' + duration_ob.toFixed(1) + ' heures');
}

print('');

var oldest_tr = db.trades.find().sort({timestamp: 1}).limit(1).toArray()[0];
var newest_tr = db.trades.find().sort({timestamp: -1}).limit(1).toArray()[0];

if (oldest_tr && newest_tr) {
  print('Trades:');
  print('  Premier: ' + oldest_tr.timestamp.toISOString());
  print('  Dernier: ' + newest_tr.timestamp.toISOString());
  var duration_tr = (newest_tr.timestamp - oldest_tr.timestamp) / 3600000;
  print('  Durée:   ' + duration_tr.toFixed(1) + ' heures');
} else {
  print('Trades: Aucune donnée');
}
"

echo ""
echo "⚡ PERFORMANCE DES REQUÊTES"
echo "---------------------------"

mongosh xcannes_dex --quiet --eval "
// Test query orderbooks
var start = new Date();
db.orderbooks.find({pair: 'XCS/XRP'}).sort({timestamp: -1}).limit(50).toArray();
var duration_ob = new Date() - start;
print('50 derniers orderbooks (XCS/XRP): ' + duration_ob + ' ms');

// Test query trades
var start2 = new Date();
db.trades.find({symbol: 'XRP/RLUSD'}).sort({timestamp: -1}).limit(100).toArray();
var duration_tr = new Date() - start2;
print('100 derniers trades (XRP/RLUSD):  ' + duration_tr + ' ms');

print('');
if (duration_ob < 300 && duration_tr < 200) {
  print('✅ Performance: EXCELLENTE');
} else if (duration_ob < 1000 && duration_tr < 500) {
  print('✅ Performance: BONNE');
} else {
  print('⚠️  Performance: PEUT ÊTRE AMÉLIORÉE (vérifier les index)');
}
"

echo ""
echo "🔧 INDEX EXISTANTS"
echo "-----------------"

mongosh xcannes_dex --quiet --eval "
print('Orderbooks:');
db.orderbooks.getIndexes().forEach(idx => {
  print('  ' + JSON.stringify(idx.key));
});

print('');
print('Trades:');
db.trades.getIndexes().forEach(idx => {
  print('  ' + JSON.stringify(idx.key));
});
"

echo ""
echo "💾 ESPACE DISQUE"
echo "----------------"

mongosh xcannes_dex --quiet --eval "
var stats = db.stats();
var sizeMB = (stats.dataSize / 1024 / 1024).toFixed(2);
var storageMB = (stats.storageSize / 1024 / 1024).toFixed(2);
print('Données:  ' + sizeMB + ' MB');
print('Stockage: ' + storageMB + ' MB');
print('Index:    ' + (stats.indexSize / 1024 / 1024).toFixed(2) + ' MB');
"

echo ""
echo "✅ VÉRIFICATION TERMINÉE"
echo ""
