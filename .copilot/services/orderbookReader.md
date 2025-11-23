# 📖 orderbookReader.js

**Lecteur de carnets d'ordres XRPL**

---

## 📍 Localisation

**Fichier** : `services/orderbookReader.js`  
**Service PM2** : `xcannes-orderbook`  
**Type** : Service continu (loop)  
**Dépendances** : xrplClient, mongoClient, settings.json

---

## 🎯 Rôle

Le **orderbookReader** lit les **carnets d'ordres (orderbooks)** de toutes les paires configurées sur XRPL et les sauvegarde dans MongoDB.

**Responsabilités :**
1. ✅ Lire les orderbooks de toutes les paires (`config/settings.json`)
2. ✅ Récupérer les offres d'achat/vente (bids/asks)
3. ✅ Sauvegarder dans MongoDB (collection `orderbooks`)
4. ✅ Boucle continue toutes les 30 secondes

**⚠️ Ce service fonctionne en continu** et ne s'arrête jamais (sauf crash ou arrêt manuel).

---

## 🔧 Configuration

### Intervalle de mise à jour

```javascript
const UPDATE_INTERVAL = 30000; // 30 secondes
```

**Fréquence** : Les orderbooks sont lus toutes les 30 secondes.

### Paires de trading

**Source** : `config/settings.json`

```json
{
  "pairs": [
    {
      "base": "XCS",
      "counter": "XRP",
      "issuer": "rXXXXXXXXXXXXXXXX",
      "counterIssuer": null
    }
  ]
}
```

**⚠️ Important :**
- `issuer` obligatoire si `base` n'est pas XRP
- `counterIssuer` obligatoire si `counter` n'est pas XRP

---

## 🔄 Fonctionnement

### Boucle principale

```
Démarrage
    ↓
Lecture immédiate (tous les orderbooks)
    ↓
Attente 30 secondes
    ↓
Lecture (tous les orderbooks)
    ↓
Attente 30 secondes
    ↓
... (boucle infinie)
```

### Flux de lecture pour chaque paire

```
1. Récupérer config paire (base, counter, issuer)
    ↓
2. Validation issuers
    ↓
3. Appel XRPL : book_offers
    ↓
4. Parse les offres
    ↓
5. Sauvegarde MongoDB (collection: orderbooks)
    ↓
6. Passer à la paire suivante
```

---

## 📡 Requête XRPL

### Commande : `book_offers`

```javascript
const response = await client.request({
  command: 'book_offers',
  taker_gets: { currency: 'XRP' },
  taker_pays: {
    currency: 'XCS',
    issuer: 'rXXXXXXXXXXXXXXXX'
  },
  limit: 20,
  ledger_index: 'validated'
});
```

**Paramètres :**
- `taker_gets` : Ce que le preneur REÇOIT (acheteur)
- `taker_pays` : Ce que le preneur PAIE (vendeur)
- `limit` : Nombre max d'offres (20)
- `ledger_index` : `'validated'` (ledger validé)

**Réponse :**

```javascript
{
  result: {
    offers: [
      {
        Account: "rXXXXXXX",
        TakerGets: "1000000",      // Montant XRP (drops)
        TakerPays: {
          currency: "XCS",
          issuer: "rXXXXXXX",
          value: "100"
        },
        quality: "0.0001"           // Prix
      },
      // ... autres offres
    ],
    ledger_index: 85000000
  }
}
```

---

## 💾 Sauvegarde MongoDB

### Collection : `orderbooks`

```javascript
await db.collection('orderbooks').insertOne({
  pair: "XCS/XRP",                  // Nom de la paire
  base: "XCS",                      // Devise de base
  counter: "XRP",                   // Devise de cotation
  offers: [...],                    // Tableau des offres XRPL
  timestamp: new Date(),            // Date de capture
  ledger_index: 85000000            // Index du ledger
});
```

**⚠️ Attention :** Chaque lecture crée un **nouveau document** (pas d'upsert).  
**Conséquence :** La collection grandit rapidement.

**💡 Amélioration possible :**
```javascript
// Au lieu de insertOne, utiliser updateOne avec upsert
await db.collection('orderbooks').updateOne(
  { pair: "XCS/XRP" },
  { $set: { offers, timestamp, ledger_index } },
  { upsert: true }
);
```

---

## 🔍 Validation

### Vérification des issuers

```javascript
if (takerGets.currency !== 'XRP' && !takerGets.issuer) { 
  console.warn(`⚠️ Skip ${base}/${counter} : issuer BASE manquant`); 
  continue; 
}

if (takerPays.currency !== 'XRP' && !takerPays.issuer) { 
  console.warn(`⚠️ Skip ${base}/${counter} : issuer COUNTER manquant`); 
  continue; 
}
```

**Règle XRPL :** Si la devise n'est pas XRP, un `issuer` est obligatoire.

---

## 🚨 Gestion d'erreurs

### Reconnexion XRPL

```javascript
if (!client.isConnected()) { 
  console.warn('🔌 Reconnexion XRPL…'); 
  await client.connect(); 
}
```

**Comportement :** Tente une reconnexion avant chaque requête.

### Erreur de lecture

```javascript
try {
  // Lecture orderbook
} catch (err) {
  console.error(`❌ Erreur en lisant ${base}/${counter}:`, 
    err?.data?.error || err.message || err);
}
```

**Comportement :** L'erreur est loggée mais **ne bloque pas** la lecture des autres paires.

### Erreur dans la boucle

```javascript
setInterval(async () => {
  try {
    await readAllOrderbooks();
  } catch (err) {
    console.error('❌ Erreur dans la boucle:', err.message);
  }
}, UPDATE_INTERVAL);
```

**Comportement :** La boucle continue même en cas d'erreur globale.

---

## 📊 Exemple de logs

```
🚀 OrderbookReader démarré (intervalle: 30s)
📚 Lecture des carnets d'ordres sur toutes les paires...
📖 Carnet XCS/XRP : 15 offres
✅ Sauvegardé XCS/XRP → MongoDB
📖 Carnet USD/XRP : 12 offres
✅ Sauvegardé USD/XRP → MongoDB
📖 Carnet EUR/XRP : 0 offres
⚠️ Skip BTC/XRP : issuer BASE manquant
```

---

## 🔧 Commandes PM2

```bash
# Voir l'état
pm2 status xcannes-orderbook

# Voir les logs
pm2 logs xcannes-orderbook

# Redémarrer
pm2 restart xcannes-orderbook

# Arrêter
pm2 stop xcannes-orderbook
```

---

## 🧪 Tests manuels

### Tester la lecture d'un orderbook

```javascript
const { connectXRPL } = require('./services/xrplClient');

async function test() {
  const client = await connectXRPL();
  
  const response = await client.request({
    command: 'book_offers',
    taker_gets: { currency: 'XRP' },
    taker_pays: {
      currency: 'USD',
      issuer: 'rvYAfWj5gh67oV6fW32ZzP3Aw4Eubs59B'
    },
    limit: 10,
    ledger_index: 'validated'
  });
  
  console.log('Offres:', response.result.offers);
}

test();
```

### Vérifier MongoDB

```bash
# Se connecter à MongoDB
mongo xcannes_dex

# Voir les orderbooks
db.orderbooks.find().pretty()

# Compter les documents
db.orderbooks.count()

# Dernier orderbook pour XCS/XRP
db.orderbooks.find({ pair: "XCS/XRP" }).sort({ timestamp: -1 }).limit(1).pretty()
```

---

## 🔗 Dépendances

| Module | Utilisation |
|--------|-------------|
| **xrplClient** | Connexion XRPL |
| **mongoClient** | Sauvegarde orderbooks |
| **currency.js** | Conversion format XRPL |
| **settings.json** | Liste des paires |

---

## ⚠️ Points d'attention

### ✅ À FAIRE
- Surveiller la taille de la collection `orderbooks`
- Nettoyer les vieux orderbooks régulièrement
- Logger les erreurs XRPL
- Vérifier que toutes les paires ont des issuers

### ❌ À ÉVITER
- Modifier `UPDATE_INTERVAL` sans réfléchir (charge XRPL)
- Ignorer les warnings d'issuers manquants
- Oublier de vérifier les logs PM2

### 💡 Améliorations possibles
1. **Upsert au lieu de insertOne** (éviter duplication)
2. **Calcul du spread** (best_bid - best_ask)
3. **Profondeur de carnet** (volume total bids/asks)
4. **TTL sur MongoDB** (auto-suppression après X jours)
5. **Retry avec backoff** en cas d'erreur XRPL

---

## 🐛 Debugging

### Service ne démarre pas

```bash
# Vérifier les logs d'erreur
pm2 logs xcannes-orderbook --err

# Vérifier la config
cat config/settings.json

# Tester la connexion XRPL
node -e "require('./services/xrplClient').connectXRPL().then(c => console.log('OK'))"
```

### Orderbooks vides

**Causes possibles :**
- Paire inexistante sur XRPL
- Issuer incorrect
- Pas de liquidité sur cette paire

**Vérification :**
```bash
# Tester manuellement avec wscat
wscat -c wss://xrplcluster.com
> {"command":"book_offers","taker_gets":{"currency":"XRP"},"taker_pays":{"currency":"USD","issuer":"rvYAfWj5gh67oV6fW32ZzP3Aw4Eubs59B"}}
```

### Collection MongoDB trop grosse

```bash
# Voir la taille
mongo xcannes_dex --eval "db.orderbooks.stats(1024*1024)"

# Supprimer les vieux documents (> 7 jours)
mongo xcannes_dex --eval "db.orderbooks.deleteMany({ timestamp: { \$lt: new Date(Date.now() - 7*86400000) }})"
```

---

## 📚 Ressources

- **XRPL book_offers** : https://xrpl.org/book_offers.html
- **XRPL Orderbooks** : https://xrpl.org/decentralized-exchange.html

---

_[Dernière mise à jour : À définir]_
