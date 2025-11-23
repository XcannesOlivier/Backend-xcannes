# 🔌 websocketEnhanced.js

**WebSocket temps réel pour données de marché**

---

## 📍 Localisation

**Fichier** : `services/websocketEnhanced.js`  
**Service PM2** : `xcannes-websocket`  
**Type** : Serveur WebSocket (événementiel)  
**Port** : `3002` (configurable via `WS_PORT`)  
**Dépendances** : ws, xrplClient, xrplHelpers, settings.json

---

## 🎯 Rôle

Le **websocketEnhanced** est un **serveur WebSocket bidirectionnel** qui push les données de marché en temps réel vers le frontend.

**Responsabilités :**
1. ✅ Accepter connexions WebSocket clients (frontend)
2. ✅ Gérer abonnements par canal (`ticker`, `orderbook`, `trades`)
3. ✅ Subscribe aux streams XRPL (books subscription)
4. ✅ Broadcaster les updates en temps réel vers clients abonnés
5. ✅ Cache intelligent des données (tickers, orderbooks) avec TTL 5s
6. ✅ Throttling adaptatif pour limiter les requêtes XRPL
7. ✅ Fallback MongoDB en cas de rate-limiting XRPL
8. ✅ Monitoring et alertes (requêtes/min, erreurs, fallbacks)
9. ✅ Heartbeat toutes les 30 secondes

**⚠️ Ce service reste connecté en permanence** et gère des connexions WebSocket bidirectionnelles.

---

## 🔧 Configuration

### Variables d'environnement

```bash
# .env
WS_PORT=3002
ALLOWED_ORIGINS=*    # ou https://xcannes.com pour restreindre
```

### Port d'écoute

```javascript
const WS_PORT = process.env.WS_PORT || 3002;
```

**Par défaut** : `3002`

### CORS WebSocket

```javascript
verifyClient: (info) => {
  const origin = info.origin || info.req.headers.origin;
  if (ALLOWED_ORIGINS === '*') return true;
  return ALLOWED_ORIGINS.split(',').includes(origin);
}
```

**⚠️ En production** : Restreindre à `https://xcannes.com`.

---

## 📡 Canaux disponibles

### 1. **ticker:PAIR**

**Rôle** : Prix en temps réel (best bid, best ask, last price).

**Subscription :**
```json
{
  "type": "subscribe",
  "channel": "ticker",
  "pair": "XCS_XRP"
}
```

**Données reçues :**
```json
{
  "type": "ticker",
  "channel": "ticker:XCS_XRP",
  "data": {
    "symbol": "XCS_XRP",
    "lastPrice": "0.00010000",
    "bidPrice": "0.00009900",
    "askPrice": "0.00010100",
    "timestamp": 1732276800000
  }
}
```

---

### 2. **orderbook:PAIR**

**Rôle** : Carnet d'ordres complet (bids + asks).

**Subscription :**
```json
{
  "type": "subscribe",
  "channel": "orderbook",
  "pair": "XCS_XRP"
}
```

**Données reçues :**
```json
{
  "type": "orderbook",
  "channel": "orderbook:XCS_XRP",
  "data": {
    "symbol": "XCS_XRP",
    "bids": [
      { "price": "0.00009900", "amount": "1000.00000000" },
      { "price": "0.00009800", "amount": "2000.00000000" }
    ],
    "asks": [
      { "price": "0.00010100", "amount": "500.00000000" },
      { "price": "0.00010200", "amount": "1500.00000000" }
    ],
    "timestamp": 1732276800000
  }
}
```

---

### 3. **trades:PAIR** (futur)

**Rôle** : Stream des trades exécutés.

**⚠️ Non implémenté actuellement.**

---

## 🔄 Fonctionnement

### Flux global

```
Frontend
    ↓
Connexion WebSocket ws://IP:3002
    ↓
Serveur envoie message 'connected'
    ↓
Frontend → subscribe { channel: 'ticker', pair: 'XCS_XRP' }
    ↓
Serveur ajoute client à la Map des abonnements
    ↓
Serveur envoie données en cache (si < 5s) OU fetch XRPL
    ↓
--- Boucle événementielle ---
    ↓
XRPL → transaction event
    ↓
Serveur met à jour ticker + orderbook
    ↓
Serveur broadcast vers tous les clients abonnés à ce canal
    ↓
Frontend reçoit les données en temps réel
```

---

## 👥 Gestion des clients

### Structure de données

```javascript
const clients = new Map(); 
// Map<WebSocket, { subscriptions: Set<string>, ip: string, connectedAt: number }>
```

**Exemple :**
```javascript
clients.set(ws, {
  subscriptions: new Set(['ticker:XCS_XRP', 'orderbook:XCS_XRP']),
  ip: '192.168.1.100',
  connectedAt: 1732276800000
});
```

### Broadcast vers clients abonnés

```javascript
function broadcastToChannel(channel, data) {
  const payload = JSON.stringify(data);
  let count = 0;
  clients.forEach((clientInfo, ws) => {
    if (clientInfo.subscriptions.has(channel) && ws.readyState === WebSocket.OPEN) {
      ws.send(payload);
      count++;
    }
  });
}
```

**Comportement :** Seuls les clients **abonnés au canal** reçoivent le message.

---

## 💾 Cache avec TTL

### Structure du cache

```javascript
const marketCache = {
  tickers: new Map(),           // Map<pairStr, ticker>
  orderbooks: new Map(),        // Map<pairStr, orderbook>
  lastUpdated: new Map()        // Map<pairStr, timestamp>
};
```

### TTL : 5 secondes

**Cache intelligent** : Avant chaque requête XRPL, vérifie si les données sont encore fraîches (<5s).

```javascript
const cached = marketCache.tickers.get(pairStr);
const lastUpdate = marketCache.lastUpdated.get(pairStr);
if (cached && lastUpdate && Date.now() - lastUpdate < 5000) {
  console.log(`💾 Cache hit ticker ${pairStr}`);
  return; // Pas de requête XRPL
}
```

**Avantage :** Évite de surcharger XRPL avec des requêtes répétées et réduit drastiquement le risque de rate-limiting.

---

## 📡 Subscription XRPL

### Books subscription

```javascript
await client.request({
  command: 'subscribe',
  books: [
    {
      taker_gets: { currency: '584353...', issuer: 'rXXXX...' },
      taker_pays: { currency: 'XRP' },
      snapshot: true,
      both: true
    }
  ]
});
```

**Identique à tradeHistoryReader** : Subscribe aux book_offers de toutes les paires.

### Debouncing des updates

**Problème :** Les transactions XRPL arrivent très rapidement → Risque de rate-limiting.

**Solution : Throttling adaptatif**
```javascript
let txCount = 0;
let lastTxWindow = Date.now();

// Throttling adaptatif basé sur le volume de transactions/minute
function getThrottleDelay() {
  const now = Date.now();
  // Reset txCount toutes les minutes
  if (now - lastTxWindow > 60000) {
    txCount = 0;
    lastTxWindow = now;
  }
  if (txCount > 50) return 30000; // 30s si volume élevé
  if (txCount > 20) return 15000; // 15s si volume moyen
  return 5000; // 5s si volume faible
}

async function processUpdates() {
  if (isUpdating || updateQueue.size === 0) return;
  
  const now = Date.now();
  const throttleDelay = getThrottleDelay();
  const timeSinceLastUpdate = now - lastUpdate;
  if (timeSinceLastUpdate < throttleDelay) {
    setTimeout(processUpdates, throttleDelay - timeSinceLastUpdate);
    return;
  }
  
  // Process updates...
}
```

**Comportement :**
- Updates groupés dans une `Set` (évite doublons)
- Délai **adaptatif** entre chaque batch : 5s, 15s ou 30s selon le volume de transactions/minute
- **500ms de délai** entre chaque paire dans le batch
- **10s de délai** supplémentaire si le mode fallback est actif

---

## 🛡️ Fallback MongoDB

### Activation du fallback

En cas d'erreur XRPL `"too much load"` ou `"slowDown"`, le service active automatiquement le **mode fallback**.

```javascript
catch (error) {
  if (error.message.includes('too much load') || error.message.includes('slowDown')) {
    fallbackMode = true;
    fallbackCount++;
    console.warn(`⚠️ Fallback MongoDB activé (orderbook ${pairStr})`);
    
    // Tenter de lire depuis MongoDB
    const db = await mongoClient.connect();
    const orderbookFromDB = await db.collection('orderbooks')
      .findOne({ symbol: pairStr }, { sort: { timestamp: -1 } });
    
    if (orderbookFromDB) {
      marketCache.orderbooks.set(pairStr, orderbookFromDB);
      broadcastToChannel(`orderbook:${pairStr}`, {
        type: 'orderbook',
        data: { ...orderbookFromDB, fallback: true }
      });
    }
  }
}
```

**Comportement :**
- Le service lit les données depuis MongoDB (collection `orderbooks`) au lieu de XRPL.
- Les données sont marquées `fallback: true` pour informer le frontend.
- Le mode fallback se désactive automatiquement après **1 minute sans nouvelle erreur**.
- Pendant le fallback, un délai de **10s** est ajouté entre chaque update pour protéger XRPL.

---

## 📊 Monitoring et alertes

### Compteurs

```javascript
let xrplRequestCount = 0;   // Nombre de requêtes XRPL
let xrplErrorCount = 0;     // Nombre d'erreurs XRPL
let fallbackCount = 0;      // Nombre de fallbacks activés
```

### Logs toutes les minutes

```javascript
setInterval(() => {
  const reqPerMin = Math.round(xrplRequestCount / elapsedMinutes);
  console.log(`📊 Monitoring XRPL: ${reqPerMin} req/min, ${xrplErrorCount} erreurs, ${fallbackCount} fallbacks`);
  
  // Alerte si fallback trop fréquent
  if (fallbackCount > 10) {
    console.warn(`🚨 ALERTE: Fallback MongoDB activé ${fallbackCount} fois en 1 minute - Problème XRPL critique`);
  }
}, 60000);
```

**Logs typiques :**
```
📊 Monitoring XRPL: 85 req/min, 3 erreurs, 2 fallbacks
🚨 ALERTE: Fallback MongoDB activé 12 fois en 1 minute - Problème XRPL critique
✅ Fallback MongoDB désactivé (retour normal XRPL)
```

**Utilité :**
- Visibilité sur la charge XRPL
- Détection rapide des problèmes de rate-limiting
- Validation de l'efficacité du throttling et du cache

---

## 🔍 Messages clients → serveur

### 1. **subscribe**

```json
{
  "type": "subscribe",
  "channel": "ticker",
  "pair": "XCS_XRP"
}
```

**Réponse :**
```json
{
  "type": "subscribed",
  "channel": "ticker",
  "pair": "XCS_XRP",
  "message": "Abonné à ticker pour XCS_XRP"
}
```

---

### 2. **unsubscribe**

```json
{
  "type": "unsubscribe",
  "channel": "orderbook",
  "pair": "XCS_XRP"
}
```

**Réponse :**
```json
{
  "type": "unsubscribed",
  "channel": "orderbook",
  "pair": "XCS_XRP"
}
```

---

### 3. **ping**

```json
{
  "type": "ping"
}
```

**Réponse :**
```json
{
  "type": "pong",
  "timestamp": 1732276800000
}
```

---

## 📊 Messages serveur → clients

### 1. **connected**

**Envoyé automatiquement** à la connexion.

```json
{
  "type": "connected",
  "message": "WebSocket Enhanced XCANNES DEX",
  "availableChannels": ["ticker", "orderbook", "trades"],
  "totalPairs": 3,
  "activePairs": 3,
  "timestamp": 1732276800000
}
```

---

### 2. **heartbeat**

**Envoyé toutes les 30 secondes** à tous les clients.

```json
{
  "type": "heartbeat",
  "clients": 5,
  "timestamp": 1732276800000
}
```

---

### 3. **error**

**Envoyé en cas d'erreur** (format invalide, paramètre manquant).

```json
{
  "type": "error",
  "message": "Paramètre pair requis"
}
```

---

## 🚨 Gestion d'erreurs

### Format JSON invalide

```javascript
try {
  const data = JSON.parse(message);
} catch (err) {
  ws.send(JSON.stringify({ type: 'error', message: 'Format invalide' }));
}
```

### Paramètre manquant

```javascript
if (!pair) {
  ws.send(JSON.stringify({ type: 'error', message: 'Paramètre pair requis' }));
  return;
}
```

### Erreur update XRPL

```javascript
catch (error) {
  if (!error.message.includes('too much load')) {
    console.error(`❌ Update ${pairStr}:`, error.message);
  }
}
```

**Comportement :** Les erreurs `too much load` (rate-limiting XRPL) sont **ignorées silencieusement**.

---

## 🔧 Commandes PM2

```bash
# Voir l'état
pm2 status xcannes-websocket

# Voir les logs
pm2 logs xcannes-websocket

# Redémarrer
pm2 restart xcannes-websocket

# Arrêter
pm2 stop xcannes-websocket
```

---

## 🧪 Tests manuels

### Tester avec wscat

```bash
# Installer wscat
npm install -g wscat

# Se connecter
wscat -c ws://149.28.238.173:3002

# Envoyer subscribe ticker
> {"type":"subscribe","channel":"ticker","pair":"XCS_XRP"}

# Envoyer subscribe orderbook
> {"type":"subscribe","channel":"orderbook","pair":"XCS_XRP"}

# Ping
> {"type":"ping"}

# Unsubscribe
> {"type":"unsubscribe","channel":"ticker","pair":"XCS_XRP"}
```

### Tester depuis le frontend

```javascript
const ws = new WebSocket('ws://149.28.238.173:3002');

ws.onopen = () => {
  console.log('✅ Connecté');
  ws.send(JSON.stringify({
    type: 'subscribe',
    channel: 'ticker',
    pair: 'XCS_XRP'
  }));
};

ws.onmessage = (event) => {
  const data = JSON.parse(event.data);
  console.log('📦', data);
};

ws.onerror = (error) => {
  console.error('❌', error);
};

ws.onclose = () => {
  console.log('👋 Déconnecté');
};
```

---

## 🔗 Dépendances

| Module | Utilisation |
|--------|-------------|
| **ws** | Serveur WebSocket |
| **xrplClient** | Connexion XRPL |
| **xrplHelpers** | `parseAmount()`, `calculatePrice()` |
| **settings.json** | Liste des paires |

---

## ⚠️ Points d'attention

### ✅ À FAIRE
- Restreindre `ALLOWED_ORIGINS` en production
- Surveiller le nombre de clients connectés
- Surveiller les logs de monitoring (req/min, erreurs, fallbacks)
- Vérifier que le cache hit rate est élevé (>80%)
- Valider que le mode fallback se désactive après 1 min
- Ajouter un canal `trades` pour les trades exécutés

### ❌ À ÉVITER
- Laisser `ALLOWED_ORIGINS=*` en production
- Désactiver le throttling adaptatif (risque rate-limiting)
- Ignorer les alertes `🚨 ALERTE: Fallback MongoDB activé`
- Supprimer le cache intelligent (surcharge XRPL garantie)
- Oublier de gérer les déconnexions clients

### 💡 Améliorations possibles
1. **Canal trades** : Broadcast trades depuis MongoDB
2. **Authentification** : JWT pour clients privés
3. **Compression** : Activer `permessage-deflate`
4. **Stats avancées** : Latence, throughput, cache hit rate
5. **Redis pub/sub** : Pour architecture multi-instances
6. **Reconnexion auto** côté frontend (avec backoff)
7. **Throttling par client** : Max 10 messages/seconde
8. **Room management** : Grouper clients par paire
9. **Fallback ticker MongoDB** : Lire tickers depuis MongoDB (comme orderbooks)

---

## 🐛 Debugging

### WebSocket ne démarre pas

**Causes possibles :**
- Port 3002 déjà utilisé
- Module `ws` manquant

**Vérification :**
```bash
# Vérifier les logs PM2
pm2 logs xcannes-websocket --err

# Tester si port 3002 est libre
sudo netstat -tulpn | grep 3002

# Installer ws
npm install ws
```

### Clients ne reçoivent pas d'updates

**Causes possibles :**
- Client non abonné au bon canal
- WebSocket fermé côté client
- Rate-limiting XRPL (trop d'updates)

**Vérification :**
```bash
# Voir les logs de broadcast
pm2 logs xcannes-websocket | grep "Broadcast"

# Compter les clients actifs
pm2 logs xcannes-websocket | grep "clients"
```

### Erreur "too much load"

**Cause :** Trop de requêtes XRPL en peu de temps.

**Solution :** Le système dispose maintenant de 3 protections :
1. **Cache intelligent (5s)** : Évite les requêtes inutiles
2. **Throttling adaptatif** : Délai de 5s, 15s ou 30s selon le volume
3. **Fallback MongoDB** : Lit depuis MongoDB en cas d'erreur

Si l'erreur persiste malgré ces protections :
- Vérifier les logs de monitoring : `📊 Monitoring XRPL: X req/min`
- Si req/min > 200, augmenter le délai du throttling :
```javascript
if (txCount > 50) return 60000; // 60s au lieu de 30s
if (txCount > 20) return 30000; // 30s au lieu de 15s
return 10000; // 10s au lieu de 5s
```
- Vérifier que le fallback MongoDB fonctionne : `💾 Orderbook récupéré depuis MongoDB`

---

## 📊 Exemple de logs

```
🚀 WebSocket Server Enhanced lancé sur ws://0.0.0.0:3002
📡 Souscription XRPL temps réel activée pour 3 paires

🟢 Client connecté depuis ::ffff:192.168.1.100
📊 ::ffff:192.168.1.100 abonné à ticker:XCS_XRP
� Cache hit ticker XCS_XRP
�📡 Broadcast ticker sur ticker:XCS_XRP → 1 client(s)
📊 ::ffff:192.168.1.100 abonné à orderbook:XCS_XRP
📡 Broadcast orderbook sur orderbook:XCS_XRP → 1 client(s)

📊 Monitoring XRPL: 85 req/min, 0 erreurs, 0 fallbacks
📊 5 clients, 12 abonnements actifs

⚠️ Fallback MongoDB activé (orderbook XRP_RLUSD) - Erreur: too much load
💾 Orderbook XRP_RLUSD récupéré depuis MongoDB (fallback)
📊 Monitoring XRPL: 120 req/min, 5 erreurs, 3 fallbacks

✅ Fallback MongoDB désactivé (retour normal XRPL)

👋 Client déconnecté: ::ffff:192.168.1.100

🛑 Arrêt WebSocket Enhanced...
✅ WebSocket Enhanced arrêté
```

---

## 🔐 Sécurité

### Recommandations production

1. **Restreindre origines** :
   ```javascript
   const ALLOWED_ORIGINS = 'https://xcannes.com';
   ```

2. **Rate limiting par IP** :
   ```javascript
   const msgCount = new Map();
   if (msgCount.get(ip) > 10) {
     ws.close(1008, 'Rate limit exceeded');
   }
   ```

3. **Authentification** :
   ```javascript
   ws.on('message', (msg) => {
     if (!validateToken(data.token)) {
       ws.close(1008, 'Unauthorized');
     }
   });
   ```

4. **Payload size limit** :
   ```javascript
   ws.on('message', (msg) => {
     if (msg.length > 1024) {
       ws.close(1009, 'Payload too large');
     }
   });
   ```

---

## 📚 Ressources

- **ws (npm)** : https://github.com/websockets/ws
- **WebSocket API** : https://developer.mozilla.org/en-US/docs/Web/API/WebSocket
- **XRPL Subscribe** : https://xrpl.org/subscribe.html

---

_[Dernière mise à jour : 22 novembre 2025]_
