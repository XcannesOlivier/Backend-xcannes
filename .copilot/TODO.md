# 📋 TODO List - XCANNES DEX

Dernière mise à jour : 22 Novembre 2025

---

## 🟢 Améliorations - Long terme

### 1. Monitoring et alertes

**À implémenter :**

```javascript
// health-check.js (nouveau service)
setInterval(async () => {
  // 1. Vérifier dernier trade < 5 minutes
  const lastTrade = await db.trades.findOne({}, { sort: { timestamp: -1 } });
  if (Date.now() - lastTrade.timestamp > 300000) {
    sendAlert('Aucun trade depuis 5 minutes');
  }
  
  // 2. Vérifier services PM2
  const services = await pm2.list();
  const offline = services.filter(s => s.status !== 'online');
  if (offline.length > 0) {
    sendAlert(`Services offline: ${offline.map(s => s.name).join(', ')}`);
  }
  
  // 3. Vérifier MongoDB
  const canConnect = await mongoClient.ping();
  if (!canConnect) {
    sendAlert('MongoDB déconnecté');
  }
}, 60000); // Toutes les minutes
```

**Priorité :** 🟢 AMÉLIORATION (monitoring)

---

### 2. Documentation frontend

**Fichiers à documenter :**
- `Xcannes-/components/XrplCandleChartRaw.jsx`
- `Xcannes-/hooks/useCandles1m.js`
- `Xcannes-/lib/xcannesApi.js`
- `Xcannes-/context/XcannesWSContext.js`

**Priorité :** 🟢 AMÉLIORATION (documentation)

---

### 3. Tests automatisés

**À créer :**

```javascript
// tests/tradeHistoryReader.test.js
describe('Buffer System', () => {
  it('should accumulate transactions', () => {
    // Test buffer accumulation
  });
  
  it('should process batch every 50s', () => {
    // Test batch processing
  });
  
  it('should not lose transactions', () => {
    // Test data integrity
  });
});

// tests/candlestickGenerator.test.js
describe('Candle Generation', () => {
  it('should build 1m candles correctly', () => {
    // Test OHLCV calculation
  });
});
```

**Priorité :** 🟢 AMÉLIORATION (qualité code)

---

## 📊 État Actuel

### ✅ Fonctionnel (Production - 22 Nov 2025)
- [x] Buffer 50s dans tradeHistoryReader
- [x] Bougies générées minute par minute
- [x] Rate-limiting XRPL résolu
- [x] Tous les services online
- [x] Logs de debug retirés
- [x] Architecture bougies simplifiée
- [x] Persistance bougies MongoDB (16,552 bougies, performance x9.4)
- [x] Optimisation websocketEnhanced (throttling adaptatif, cache intelligent, fallback MongoDB, monitoring)
- [x] Documentation mise à jour

### ⚠️ En attente
- [ ] Service health-check global (monitoring automatisé)
- [ ] Documentation frontend
- [ ] Tests unitaires

---

## 🎯 Prochaine session

**Focus recommandé :**
1. Service health-check global (monitoring PM2, MongoDB, XRPL)
2. Documentation frontend (composants, hooks, contextes)
3. Tests unitaires (tradeHistoryReader, candlestickGenerator)

**Objectif :** Monitoring complet + Documentation exhaustive
