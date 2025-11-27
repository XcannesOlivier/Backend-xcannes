# 📊 Disponibilité Historique Pyth Benchmarks

> Résultats des tests de disponibilité de l'historique Pyth pour backfill MongoDB

---

## 🎯 Résumé

- ✅ **40/41 paires** ont de l'historique disponible
- ❌ **1 paire** indisponible : `OIL_USD` (WTI Crude Oil)
- 📊 Limite Pyth : **~6000-7000 bougies maximum** par requête

---

## 📈 Disponibilité par Timeframe (EUR/USD testé)

| Timeframe | Limite max testée | Bougies disponibles | Recommandation backfill |
|-----------|-------------------|---------------------|-------------------------|
| **1m**    | 3 jours           | ✅ 3882 bougies     | Backfill **3 jours** max |
| **5m**    | 30 jours          | ✅ 6332 bougies     | Backfill **30 jours** max |
| **15m**   | 90 jours          | ✅ 6164 bougies     | Backfill **90 jours** max |
| **1h**    | 365 jours         | ✅ 6320 bougies     | Backfill **1 an** complet |
| **4h**    | 365 jours         | ✅ 1628 bougies     | Backfill **1 an** complet |
| **1d**    | 365 jours         | ✅ 313 bougies      | Backfill **1 an** complet |

---

## 🎯 Stratégie de Backfill Optimale

### Pour répondre aux besoins du frontend :

```javascript
// Limites requises par XrplCandleChartRaw.jsx
const FRONTEND_NEEDS = {
  "1m": 500,    // ~8 heures
  "5m": 500,    // ~1.7 jours
  "15m": 500,   // ~5 jours
  "1h": 1000,   // ~42 jours (historique complet!)
  "4h": 500,    // ~2.7 mois
  "1d": 365     // ~1 an
};

// Capacités Pyth Benchmarks (testées)
const PYTH_CAPACITY = {
  "1m": 3882,   // 3 jours → ✅ 777% de couverture
  "5m": 6332,   // 30 jours → ✅ 1266% de couverture
  "15m": 6164,  // 90 jours → ✅ 1233% de couverture
  "1h": 6320,   // 365 jours → ✅ 632% de couverture
  "4h": 1628,   // 365 jours → ✅ 326% de couverture
  "1d": 313     // 365 jours → ❌ 86% de couverture (313/365)
};
```

### ✅ Conclusion :
**TOUS les timeframes ont SUFFISAMMENT de données** pour le frontend !

Le seul timeframe limite est **1d** avec 313 jours au lieu de 365, mais c'est largement acceptable (86% de couverture).

---

## 🔧 Configuration Recommandée pour le Backfill

```javascript
const BACKFILL_CONFIG = {
  // Quantités optimales à backfill
  "1m": {
    days: 2,        // 2 jours = ~2880 bougies
    reason: "Couvre 3.5× les besoins frontend (500 bougies)"
  },
  "5m": {
    days: 7,        // 7 jours = ~1440 bougies
    reason: "Couvre 2.9× les besoins frontend (500 bougies)"
  },
  "15m": {
    days: 14,       // 14 jours = ~1344 bougies
    reason: "Couvre 2.7× les besoins frontend (500 bougies)"
  },
  "1h": {
    days: 90,       // 90 jours = ~1560 bougies
    reason: "Couvre 1.5× les besoins frontend (1000 bougies)"
  },
  "4h": {
    days: 180,      // 180 jours = ~797 bougies
    reason: "Couvre 1.6× les besoins frontend (500 bougies)"
  },
  "1d": {
    days: 365,      // 365 jours = ~313 bougies
    reason: "Maximum disponible (313/365 jours)"
  }
};
```

---

## 📊 Mapping Symboles Pyth

### ✅ Symboles fonctionnels (40/41)

#### Crypto (3)
```javascript
'BTC_USD': 'Crypto.BTC/USD',
'ETH_USD': 'Crypto.ETH/USD',
'XRP_USD': 'Crypto.XRP/USD',
```

#### Forex (19)
```javascript
'EUR_USD': 'FX.EUR/USD',
'EUR_GBP': 'FX.EUR/GBP',
'EUR_JPY': 'FX.EUR/JPY',
'EUR_CHF': 'FX.EUR/CHF',
'EUR_AUD': 'FX.EUR/AUD',
'GBP_USD': 'FX.GBP/USD',
'GBP_JPY': 'FX.GBP/JPY',
'GBP_CHF': 'FX.GBP/CHF',
'GBP_AUD': 'FX.GBP/AUD',
'AUD_USD': 'FX.AUD/USD',
'AUD_JPY': 'FX.AUD/JPY',
'NZD_USD': 'FX.NZD/USD',
'USD_CAD': 'FX.USD/CAD',
'USD_CHF': 'FX.USD/CHF',
'USD_JPY': 'FX.USD/JPY',
'USD_HKD': 'FX.USD/HKD',
'USD_SGD': 'FX.USD/SGD',
'USD_MXN': 'FX.USD/MXN',
'CHF_JPY': 'FX.CHF/JPY',
```

#### Exotic (14)
```javascript
'USD_BRL': 'FX.USD/BRL',
'USD_INR': 'FX.USD/INR',
'USD_ZAR': 'FX.USD/ZAR',
'USD_TRY': 'FX.USD/TRY',
'USD_CLP': 'FX.USD/CLP',
'USD_COP': 'FX.USD/COP',
'USD_IDR': 'FX.USD/IDR',
'USD_PHP': 'FX.USD/PHP',
'USD_KRW': 'FX.USD/KRW',
'USD_TWD': 'FX.USD/TWD',
'USD_NOK': 'FX.USD/NOK',
'USD_SEK': 'FX.USD/SEK',
'USD_CNH': 'FX.USD/CNH',
'USD_PEN': 'FX.USD/PEN',
```

#### Commodities (4/5)
```javascript
'XAU_USD': 'Metal.XAU/USD',  // Or
'XAG_USD': 'Metal.XAG/USD',  // Argent
'XPT_USD': 'Metal.XPT/USD',  // Platine
'XPD_USD': 'Metal.XPD/USD',  // Palladium
```

### ❌ Symboles non disponibles (1/41)

```javascript
'OIL_USD': null,  // WTI Crude Oil - Pas d'historique sur Pyth Benchmarks
```

**Solution pour OIL_USD** : Continuer l'accumulation en temps réel (le prix live fonctionne).

---

## 🚀 Prochaines Étapes

1. ✅ **Tests complétés** : Disponibilité confirmée pour 40 paires
2. ⏭️ **Créer script backfill** : Récupérer l'historique depuis Pyth Benchmarks
3. ⏭️ **Nettoyer MongoDB** : Supprimer collection `candles` actuelle
4. ⏭️ **Lancer backfill** : Charger historique propre pour 40 paires
5. ⏭️ **Vérifier avec script 6** : Confirmer que tout fonctionne

---

**Date du test** : 26 novembre 2025  
**API testée** : `https://benchmarks.pyth.network/v1/shims/tradingview/history`
