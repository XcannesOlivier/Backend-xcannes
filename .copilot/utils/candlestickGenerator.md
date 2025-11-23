# 🕯️ candlestickGenerator.js

**Module LEGACY / FALLBACK pour la génération de bougies OHLCV**

---

## 📍 Localisation

- Fichier : `utils/candlestickGenerator.js`
- Utilisé par : `marketDataAPI.js` (fallback uniquement)

---

## 🎯 Rôle

Ce module était historiquement utilisé pour générer les bougies (candles) à partir des trades XRPL en temps réel. Depuis la migration du système, il n'est plus utilisé en production, sauf en mode fallback ou pour des paires spécifiques (XCS).

- **Avant (legacy)** : Calcul des bougies à la volée depuis MongoDB.trades
- **Maintenant** : Bougies pré-calculées et persistées dans MongoDB.candles_*
- **Fallback** : Utilisé uniquement si la collection candles_* est vide ou pour des cas exceptionnels

---

## ⚙️ Fonctions principales

- `buildCandlesFromTrades(trades, interval)`
  - Génère des bougies OHLCV à partir d'une liste de trades
  - Utilisé comme fallback dans `marketDataAPI.js`
- `generateCandlesFromOrderbook(orderbook, interval)`
  - Génère des bougies à partir des snapshots orderbook (option legacy)
- `formatForLightweightCharts(candles)`
  - Formate les bougies pour affichage TradingView/Lightweight Charts

---

## 🏗️ Architecture simplifiée

**Flux legacy (désactivé) :**
```
XRPL → tradeHistoryReader → MongoDB.trades → candlestickGenerator → marketDataAPI → Frontend
```

**Flux actuel :**
```
XRPL → tradeHistoryReader v4.0 → MongoDB.candles_* → marketDataAPI → Frontend
```

---

## 🛡️ Fallback / Robustesse

- Le fallback est activé uniquement si la collection candles_* est vide ou corrompue
- Permet de garantir l'affichage des graphiques même en cas de problème MongoDB
- Peut être utilisé pour les paires non migrées ou en test

---

## 📝 Commentaires et legacy

- Les fonctions legacy sont commentées dans le code source
- Les logs de debug ont été retirés (22 Nov 2025)
- Un header explicite indique le rôle fallback/legacy

---

## 🔗 Dépendances

- `mongoClient.js` : Pour lire les trades
- `currency.js` : Pour formater les devises

---

## ⚠️ Points d'attention

- Ne pas utiliser ce module pour les paires migrées (XCS/XRP, etc.)
- Vérifier que le fallback n'est activé qu'en cas d'absence de données
- Préférer la lecture directe des bougies depuis MongoDB

---

## 📚 Documentation liée

- [marketDataAPI.md](../services/marketDataAPI.md)
- [tradeHistoryReader.md](../services/tradeHistoryReader.md)

---

_Dernière mise à jour : 22 novembre 2025_
