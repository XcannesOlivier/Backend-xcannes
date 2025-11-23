# 🛡️ secure.js - FICHIER DE SECOURS (NON UTILISÉ)

**⚠️ IMPORTANT : Ce fichier est une ancienne version de backup de `tradeHistoryReader.js` - NE PAS UTILISER**

---

## 🎯 Rôle

`secure.js` est une **copie de secours** de la version 2.0 de `tradeHistoryReader.js`. Il a été conservé pour référence historique mais **n'est pas actif en production**.

### 📌 Historique

- **Version contenue** : Trade History Reader v2.0
- **Méthode** : Utilise le stream global `transactions` de XRPL
- **Problème** : Rate-limiting sur le stream global
- **Remplacé par** : `tradeHistoryReader.js` v3.0 (utilise `book_offers` subscription)

---

## 🚫 Pourquoi ne pas l'utiliser ?

### Différences avec tradeHistoryReader.js actuel

| Aspect | secure.js (v2.0) | tradeHistoryReader.js (v3.0) |
|--------|------------------|------------------------------|
| **Stream** | `transactions` global | `book_offers` par paire |
| **Performance** | Rate-limiting possible | Optimisé, ciblé |
| **Filtrage** | Post-traitement | Pre-filtré par XRPL |
| **Status** | ❌ Obsolète | ✅ Actif en production |
| **PM2** | Non configuré | Service `xcannes-trades` |

### Problèmes connus (v2.0)

1. **Rate-limiting** : Le stream `transactions` global peut être limité
2. **Bande passante** : Reçoit TOUTES les transactions XRPL (inutiles)
3. **CPU** : Filtrage post-traitement coûteux
4. **Fiabilité** : Moins stable que la subscription ciblée

---

## 📁 Structure du code

```javascript
// secure.js contient :
- calculateExecutedPrice()    // Calcul prix trades exécutés
- listenAllTrades()            // Écoute stream global (OBSOLÈTE)
- Traitement AffectedNodes    // Détection trades réels
```

**Note** : Ces fonctions existent aussi dans `tradeHistoryReader.js` v3.0 mais avec une meilleure architecture.

---

## 🔧 Actions recommandées

### ❌ Ne JAMAIS faire :
- Démarrer `secure.js` en production
- L'ajouter à `ecosystem.config.js`
- L'utiliser comme référence pour modifications
- Le confondre avec le service actif

### ✅ À faire :
- Consulter **uniquement** `tradeHistoryReader.js` pour modifications
- Garder `secure.js` comme backup historique
- Documenter toute future modification dans `tradeHistoryReader.md`

---

## 📝 Si tu dois travailler sur les trades

**Fichier à utiliser** : `/root/xcannes-dex/services/tradeHistoryReader.js`

**Documentation** : `.copilot/services/tradeHistoryReader.md`

**Service PM2** : `xcannes-trades`

**Logs** : `./logs/trades-error.log` et `./logs/trades-out.log`

---

## 🗑️ Pourquoi le garder ?

1. **Référence historique** : Montre l'évolution de l'architecture
2. **Backup** : Si besoin de comparer l'ancienne logique
3. **Documentation** : Explique les choix de migration vers v3.0

**Mais en production → TOUJOURS utiliser `tradeHistoryReader.js`**

---

## ⚠️ Résumé

- **Status** : 🔴 **OBSOLÈTE - NE PAS UTILISER**
- **Remplacé par** : `tradeHistoryReader.js` (v3.0)
- **Raison** : Optimisation performances + éviter rate-limiting
- **Action** : Ignorer ce fichier sauf pour référence historique
