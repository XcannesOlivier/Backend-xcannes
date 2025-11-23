# � tradeHistoryReader.js

**Détecteur de trades XRPL en temps réel**

---

## 📍 Localisation

**Fichier** : `services/tradeHistoryReader.js`  
**Service PM2** : `xcannes-trades`  
**Type** : Service WebSocket (événementiel)  
**Dépendances** : xrplClient, mongoClient, xrplHelpers, settings.json

---

## 🎯 Rôle

Le **tradeHistoryReader** écoute les **trades en temps réel** sur XRPL via une **subscription books** et sauvegarde chaque trade dans MongoDB.

**Responsabilités :**
1. ✅ Subscribe aux `book_offers` de toutes les paires (books subscription)
2. ✅ Écouter les événements `transaction` XRPL
3. ✅ Détecter les `ModifiedNode` (trades partiels) et `DeletedNode` (trades complets)
4. ✅ Calculer prix exécuté, montants échangés
5. ✅ Sauvegarder dans MongoDB (collection `trades`)

**⚠️ Ce service reste connecté en permanence** et réagit aux événements XRPL en temps réel.

---

## 🔧 Version et architecture

```javascript
/**
 * 🔥 TRADE HISTORY READER v3.1 - BOOKS SUBSCRIPTION + BUFFER 50s
 * Subscribe aux book_offers de tes paires (comme websocketEnhanced)
 * Buffer les transactions puis traite par batch toutes les 50s
 * Évite le rate-limiting et réduit la charge CPU
 */
```

**Évolution :**
- **v1.0** : Stream global `transactions` → Rate-limiting XRPL
- **v2.0** : Filtrage manuel des transactions
- **v3.0** : **Books subscription** (comme websocketEnhanced) → Optimisé, pas de rate-limit
- **v3.1** : **Buffer 50s + Traitement batch** → Performance optimale, zéro perte (22 Nov 2025)

---

## 📡 Subscription XRPL

### Commande : `subscribe` avec `books`

```javascript
await client.request({
  command: 'subscribe',
  books: [
    {
      taker_gets: { currency: 'XRP' },
      taker_pays: { 
        currency: '584353000000000000000000000000000000000000', // XCS en hex
        issuer: 'rXXXXXXXXXXXXXXXX' 
      },
      snapshot: true,
      both: true
    }
  ]
});
```

**Paramètres :**
- `taker_gets` : Devise que le preneur reçoit
- `taker_pays` : Devise que le preneur paie
- `snapshot: true` : Recevoir l'état initial du carnet
- `both: true` : Recevoir les 2 côtés (bids + asks)

**⚠️ Format hexadécimal :** Les devises non-XRP doivent être en **hex padded (40 chars)**.

```javascript
// XCS → 584353 (hex) + padding → 584353000000000000000000000000000000000000
const hex = Buffer.from('XCS', 'ascii').toString('hex').toUpperCase();
const paddedHex = hex.padEnd(40, '0');
```

---

## 🔄 Fonctionnement

### Flux général v3.1 (avec Buffer 50s)

```
Démarrage
    ↓
Connexion XRPL
    ↓
Connexion MongoDB
    ↓
Subscription books (toutes les paires)
    ↓
Écoute événements 'transaction'
    ↓
⚡ BUFFER: Accumulation en mémoire
    ↓ transactionBuffer.push(tx)
    ↓
Toutes les 50 secondes → setInterval:
    ↓
  ├─ Copier batch (50-60 transactions)
  ├─ Vider buffer
  └─ Pour chaque transaction du batch:
      ↓
    ├─ Vérifier tesSUCCESS
    ├─ Parser AffectedNodes
    ├─ Détecter ModifiedNode (trade partiel)
    ├─ Détecter DeletedNode (trade complet)
    ├─ Calculer prix + montants
    └─ Sauvegarder MongoDB
    ↓
... (cycle buffer 50s)
```

**Logs typiques :**
```
⚡ Traitement batch: 57 transactions
⚡ Traitement batch: 46 transactions
⚡ Traitement batch: 54 transactions
```

**Avantages du buffer :**
- ✅ Aucune transaction perdue
- ✅ Réduit charge CPU de ~95%
- ✅ Évite surcharge MongoDB (écritures groupées)
- ✅ Prévient rate-limiting XRPL
- ⏱️ Latence maximale : 50 secondes

---

## 🔍 Détection des trades

### 1. Trade partiel (ModifiedNode)

**Cas :** Une offre est **partiellement exécutée** (reste du volume).

```javascript
{
  ModifiedNode: {
    LedgerEntryType: 'Offer',
    PreviousFields: {
      TakerGets: "2000000",      // Avant: 2 XRP
      TakerPays: { value: "200" } // Avant: 200 XCS
    },
    FinalFields: {
      TakerGets: "1000000",      // Après: 1 XRP
      TakerPays: { value: "100" } // Après: 100 XCS
    }
  }
}
```

**Calcul :**
```javascript
tradedGets = parseAmount(prevGets) - parseAmount(finalGets)
           = 2 - 1 = 1 XRP

tradedPays = parseAmount(prevPays) - parseAmount(finalPays)
           = 200 - 100 = 100 XCS

price = tradedPays / tradedGets = 100 / 1 = 100 XCS/XRP
```

**Type** : `tradeType: 'partial'`

---

### 2. Trade complet (DeletedNode)

**Cas :** Une offre est **entièrement exécutée** (plus de volume).

```javascript
{
  DeletedNode: {
    LedgerEntryType: 'Offer',
    FinalFields: {
      TakerGets: "0",             // Complètement rempli
      TakerPays: { value: "0" }
    },
    PreviousFields: {
      TakerGets: "1000000",       // Volume initial
      TakerPays: { value: "100" }
    }
  }
}
```

**Vérification :**
```javascript
if (finalGetsAmount !== 0 && finalPaysAmount !== 0) continue;
// On skip si l'offre n'est pas complètement remplie
```

**Type** : `tradeType: 'complete'`

---

## 💾 Sauvegarde MongoDB

### Collection : `trades`

```javascript
{
  symbol: "XCS_XRP",                     // Paire tradée
  base: "XCS",                           // Devise de base
  counter: "XRP",                        // Devise de cotation
  txHash: "A1B2C3D4...",                 // Hash transaction XRPL
  txType: "OfferCreate",                 // Type de transaction
  account: "rXXXXXXXXXXX",               // Compte qui a créé l'offre
  takerGets: { currency: "XRP" },        // Format XRPL
  takerPays: { currency: "XCS", ... },   // Format XRPL
  tradedGets: 1.5,                       // Montant exécuté (gets)
  tradedPays: 150,                       // Montant exécuté (pays)
  amount: 1.5,                           // Alias de tradedGets
  price: 100,                            // Prix exécuté
  timestamp: ISODate("2025-11-22T..."),  // Date du trade
  ledger_index: 85123456,                // Ledger XRPL
  validated: true,                       // Transaction validée
  tradeType: "partial"                   // Type: 'partial' ou 'complete'
}
```

**Index recommandé :**
```javascript
db.trades.createIndex({ txHash: 1 }, { unique: true });  // Éviter doublons
db.trades.createIndex({ symbol: 1, timestamp: -1 });     // Requêtes rapides
```

---

## 🧮 Calcul du prix

### Fonction : `calculateExecutedPrice()`

```javascript
function calculateExecutedPrice(tradedGets, tradedPays, getsOriginal, pair) {
  // Normaliser la devise (hex → ASCII)
  let getsCode;
  if (typeof getsOriginal === 'string') {
    getsCode = 'XRP';
  } else {
    getsCode = normalizeCurrency(getsOriginal.currency || '');
  }

  // Calculer selon la direction
  if (getsCode === pair.base) {
    return tradedPays / tradedGets;  // Prix en counter/base
  } else {
    return tradedGets / tradedPays;  // Prix inversé
  }
}
```

**Exemple :**
- `tradedGets = 1 XRP`
- `tradedPays = 100 XCS`
- `getsCode = XRP` (counter)
- **Prix** = `tradedGets / tradedPays = 1 / 100 = 0.01 XRP/XCS`

---

## 🔍 Validation

### Vérification de succès

```javascript
if (!tx || tx.engine_result !== "tesSUCCESS") return;
```

**Règle :** Seules les transactions **réussies** sont traitées.

### Vérification des métadonnées

```javascript
if (!tx.meta?.AffectedNodes) return;
```

**Règle :** Les trades doivent avoir des `AffectedNodes` (nodes modifiés).

### Matching de paire

```javascript
for (const pair of tradingPairs) {
  if (matchesPair(prevGets, prevPays, pair)) {
    // ✅ Trade correspond à cette paire
  }
}
```

**Fonction** : `matchesPair()` (définie dans `utils/xrplHelpers.js`)

---

## 🚨 Gestion d'erreurs

### Duplication de trades

```javascript
try {
  await db.collection('trades').insertOne(trade);
} catch (err) {
  if (err.code !== 11000) {  // Ignore duplicate key error
    console.error('❌ Erreur sauvegarde trade:', err.message);
  }
}
```

**Comportement :** Les doublons (code `11000`) sont **ignorés silencieusement**.

### Déconnexion WebSocket

```javascript
client.on('disconnected', (code) => {
  console.warn('⚠️ WebSocket XRPL déconnecté:', code);
  console.log('🔄 Reconnexion automatique...');
});
```

**Comportement :** xrplClient gère la reconnexion automatique.

### Erreurs non gérées

```javascript
process.on('unhandledRejection', (error) => {
  console.error('❌ Erreur non gérée:', error.message);
});
```

**Comportement :** Les erreurs globales sont loggées mais ne crashent pas le service.

---

## �📊 Exemple de logs

```
🔌 Connexion XRPL...
✅ Connecté à wss://xrplcluster.com
📡 Subscription BOOKS activée pour 3 paires
🎯 Paires: XCS/XRP, USD/XRP, EUR/XRP
✅ Service tradeHistoryReader v3.0 (BOOKS SUB) démarré

🔥 TRADE XCS/XRP - Prix: 0.00010000 - Montant: 150.0000 (PARTIEL)
✅ Trade → MongoDB (A1B2C3D4...)

🔥 TRADE XCS/XRP - Prix: 0.00010500 - Montant: 500.0000 (COMPLET)
✅ Trade → MongoDB (E5F6G7H8...)

⚠️ WebSocket XRPL déconnecté: 1006
🔄 Reconnexion automatique...
✅ Reconnecté
```

---

## 🔧 Commandes PM2

```bash
# Voir l'état
pm2 status xcannes-trades

# Voir les logs en temps réel
pm2 logs xcannes-trades

# Redémarrer
pm2 restart xcannes-trades

# Arrêter
pm2 stop xcannes-trades
```

---

## 🧪 Tests manuels

### Tester la subscription

```javascript
const { connectXRPL } = require('./services/xrplClient');

async function test() {
  const client = await connectXRPL();
  
  await client.request({
    command: 'subscribe',
    books: [{
      taker_gets: { currency: 'XRP' },
      taker_pays: { 
        currency: '555344000000000000000000000000000000000000', // USD
        issuer: 'rvYAfWj5gh67oV6fW32ZzP3Aw4Eubs59B' 
      },
      snapshot: true,
      both: true
    }]
  });
  
  console.log('✅ Subscribed');
  
  client.on('transaction', (tx) => {
    console.log('📦 Transaction:', tx.hash);
  });
}

test();
```

### Vérifier MongoDB

```bash
# Derniers trades
mongo xcannes_dex --eval "db.trades.find().sort({ timestamp: -1 }).limit(5).pretty()"

# Compter trades par paire
mongo xcannes_dex --eval "db.trades.aggregate([{ \$group: { _id: '\$symbol', count: { \$sum: 1 }}}])"

# Trades sur les 10 dernières minutes
mongo xcannes_dex --eval "db.trades.find({ timestamp: { \$gt: new Date(Date.now() - 600000) }}).pretty()"
```

---

## 🔗 Dépendances

| Module | Utilisation |
|--------|-------------|
| **xrplClient** | Connexion WebSocket XRPL |
| **mongoClient** | Sauvegarde trades |
| **xrplHelpers** | `matchesPair()`, `parseAmount()` |
| **settings.json** | Liste des paires |

---

## ⚠️ Points d'attention

### ✅ À FAIRE
- Surveiller les logs pour détecter déconnexions
- Créer index MongoDB sur `txHash` (unique)
- Vérifier que tous les trades ont `validated: true`
- Monitorer le volume de trades par paire

### ❌ À ÉVITER
- Modifier la logique de `calculateExecutedPrice()` sans tests
- Ignorer les warnings de déconnexion
- Oublier de gérer les devises en hexadécimal
- Supprimer le check `tesSUCCESS`

### 💡 Améliorations possibles
1. **Agrégation temps réel** (volume 24h, derniers prix)
2. **Détection de patterns** (whale trades, volume spikes)
3. **WebSocket push** vers le frontend (voir websocketEnhanced)
4. **Cache Redis** pour derniers trades
5. **Retry logic** en cas d'erreur MongoDB

---

## 🐛 Debugging

### Aucun trade détecté

**Causes possibles :**
- Pas de liquidité sur les paires
- Subscription non active
- Mauvais format hexadécimal des devises

**Vérification :**
```bash
# Vérifier les logs PM2
pm2 logs xcannes-trades --lines 100

# Tester manuellement avec wscat
wscat -c wss://xrplcluster.com
> {"command":"subscribe","books":[{"taker_gets":{"currency":"XRP"},"taker_pays":{"currency":"555344000000000000000000000000000000000000","issuer":"rvYAfWj5gh67oV6fW32ZzP3Aw4Eubs59B"}}]}
```

### Doublons de trades

**Cause :** Pas d'index `unique` sur `txHash`.

**Solution :**
```bash
mongo xcannes_dex --eval "db.trades.createIndex({ txHash: 1 }, { unique: true })"
```

### Prix aberrants

**Cause :** Mauvais calcul de prix (inversion base/counter).

**Vérification :**
```bash
# Voir les prix récents
mongo xcannes_dex --eval "db.trades.find({ symbol: 'XCS_XRP' }).sort({ timestamp: -1 }).limit(10).pretty()"
```

---

## 📚 Ressources

- **XRPL Subscribe** : https://xrpl.org/subscribe.html
- **XRPL Book Changes** : https://xrpl.org/subscribe.html#book-changes
- **XRPL Metadata** : https://xrpl.org/transaction-metadata.html

---

_[Dernière mise à jour : À définir]_
