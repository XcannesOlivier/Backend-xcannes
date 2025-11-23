# 🌐 apiServer.js

**API REST HTTP pour le DEX**

---

## 📍 Localisation

**Fichier** : `services/apiServer.js`  
**Service PM2** : `xcannes-api`  
**Type** : Serveur HTTP REST  
**Port** : `3001` (configurable via `API_PORT`)  
**Dépendances** : xrplClient, settings.json

---

## 🎯 Rôle

Le **apiServer** expose une **API REST HTTP** pour accéder aux données du DEX depuis le frontend ou des applications tierces.

**Responsabilités :**
1. ✅ Exposer des endpoints REST (`/health`, `/pairs`, `/orderbook`)
2. ✅ Gérer les requêtes CORS (cross-origin)
3. ✅ Récupérer les données XRPL en temps réel
4. ✅ Formater les réponses en JSON
5. ✅ Gérer les erreurs HTTP (404, 500)

**⚠️ Ce serveur écoute en continu** sur le port 3001 et répond aux requêtes HTTP.

---

## 🔧 Configuration

### Variables d'environnement

```bash
# .env
API_PORT=3001
ALLOWED_ORIGINS=*    # ou https://xcannes.com pour restreindre
```

### Port d'écoute

```javascript
const PORT = process.env.API_PORT || 3001;
```

**Par défaut** : `3001`

### CORS

```javascript
const ALLOWED_ORIGINS = process.env.ALLOWED_ORIGINS || '*';
```

**⚠️ En production** : Restreindre à `https://xcannes.com` au lieu de `*`.

---

## 📡 Endpoints disponibles

### 1. **GET /health**

**Rôle** : Vérifier l'état de l'API.

**Requête :**
```bash
curl http://149.28.238.173:3001/health
```

**Réponse :**
```json
{
  "status": "ok",
  "timestamp": "2025-11-22T10:30:00.000Z",
  "services": {
    "xrpl": "connected",
    "pairs": 3
  }
}
```

**Code HTTP** : `200 OK`

---

### 2. **GET /pairs**

**Rôle** : Lister toutes les paires de trading disponibles.

**Requête :**
```bash
curl http://149.28.238.173:3001/pairs
```

**Réponse :**
```json
{
  "pairs": [
    {
      "base": "XCS",
      "counter": "XRP",
      "issuer": "rXXXXXXXXXXXXXXXX",
      "counterIssuer": null
    },
    {
      "base": "USD",
      "counter": "XRP",
      "issuer": "rvYAfWj5gh67oV6fW32ZzP3Aw4Eubs59B",
      "counterIssuer": null
    }
  ]
}
```

**Source** : `config/settings.json`

**Code HTTP** : `200 OK`

---

### 3. **GET /orderbook**

**Rôle** : Récupérer le carnet d'ordres d'une paire depuis XRPL.

**Requête :**
```bash
curl "http://149.28.238.173:3001/orderbook?base=XCS&counter=XRP"
```

**Paramètres (query) :**
- `base` (string) : Devise de base (défaut: `XCS`)
- `counter` (string) : Devise de cotation (défaut: `XRP`)

**Réponse :**
```json
{
  "pair": "XCS/XRP",
  "offers": [
    {
      "Account": "rXXXXXXXXX",
      "TakerGets": "1000000",
      "TakerPays": {
        "currency": "XCS",
        "issuer": "rXXXXXXXXXXXXXXXX",
        "value": "100"
      },
      "quality": "0.0001"
    }
  ],
  "timestamp": "2025-11-22T10:30:00.000Z"
}
```

**Code HTTP** :
- `200 OK` : Succès
- `404 Not Found` : Paire introuvable dans `settings.json`
- `500 Internal Server Error` : Erreur XRPL

**⚠️ Requête XRPL en temps réel** : Chaque appel fait une requête `book_offers` à XRPL.

---

## 🔄 Fonctionnement

### Flux d'une requête

```
Client (Frontend/App)
    ↓
  HTTP GET /orderbook?base=XCS&counter=XRP
    ↓
apiServer (Node.js)
    ↓
Parsing URL + params
    ↓
Vérifier CORS
    ↓
Router → handler /orderbook
    ↓
Valider paire (settings.json)
    ↓
Connexion XRPL (xrplClient)
    ↓
Requête book_offers
    ↓
Formater réponse JSON
    ↓
HTTP 200 + JSON
    ↓
Client reçoit les données
```

---

## 🛡️ Gestion CORS

### Headers automatiques

```javascript
function setCorsHeaders(res, origin) {
  res.setHeader('Access-Control-Allow-Origin', ALLOWED_ORIGINS);
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
  res.setHeader('Content-Type', 'application/json');
}
```

**Méthodes autorisées** : `GET`, `POST`, `OPTIONS`

### Preflight OPTIONS

```javascript
if (req.method === 'OPTIONS') {
  res.writeHead(204);  // No Content
  res.end();
  return;
}
```

**Comportement :** Les requêtes `OPTIONS` (preflight CORS) sont acceptées automatiquement.

---

## 🚨 Gestion d'erreurs

### Route introuvable (404)

```javascript
if (!handler) {
  res.writeHead(404);
  res.end(JSON.stringify({ error: 'Route non trouvée' }));
  return;
}
```

**Exemple de réponse :**
```json
{
  "error": "Route non trouvée"
}
```

### Paire introuvable (404)

```javascript
if (!pair) {
  throw { status: 404, message: 'Paire non trouvée' };
}
```

**Exemple :**
```bash
curl "http://149.28.238.173:3001/orderbook?base=BTC&counter=XRP"
```
**Réponse :**
```json
{
  "error": "Paire non trouvée",
  "status": 404
}
```

### Erreur serveur (500)

```javascript
catch (err) {
  const status = err.status || 500;
  res.writeHead(status);
  res.end(JSON.stringify({ 
    error: err.message || 'Erreur serveur',
    status 
  }));
  console.error(`❌ Erreur API ${pathname}:`, err);
}
```

**Exemple de réponse :**
```json
{
  "error": "Connection timeout",
  "status": 500
}
```

---

## 📊 Cache (prévu mais non implémenté)

### Variables déclarées

```javascript
let orderbookCache = {};
let lastTradesCache = [];
let botsStatusCache = [];
```

**⚠️ Actuellement non utilisées.** Les données sont récupérées en temps réel à chaque requête.

**💡 Amélioration possible :**
```javascript
// Cache avec TTL 10 secondes
if (orderbookCache[pair] && Date.now() - orderbookCache[pair].timestamp < 10000) {
  return orderbookCache[pair].data;
}

const data = await fetchOrderbook(pair);
orderbookCache[pair] = { data, timestamp: Date.now() };
return data;
```

---

## 🔧 Commandes PM2

```bash
# Voir l'état
pm2 status xcannes-api

# Voir les logs
pm2 logs xcannes-api

# Redémarrer
pm2 restart xcannes-api

# Arrêter
pm2 stop xcannes-api
```

---

## 🧪 Tests manuels

### Tester avec curl

```bash
# Health check
curl http://149.28.238.173:3001/health

# Lister les paires
curl http://149.28.238.173:3001/pairs

# Orderbook XCS/XRP
curl "http://149.28.238.173:3001/orderbook?base=XCS&counter=XRP"

# Orderbook avec paire invalide (404)
curl "http://149.28.238.173:3001/orderbook?base=BTC&counter=XRP"

# Route inexistante (404)
curl http://149.28.238.173:3001/unknown
```

### Tester depuis le frontend

```javascript
// Fetch API
fetch('http://149.28.238.173:3001/orderbook?base=XCS&counter=XRP')
  .then(res => res.json())
  .then(data => console.log(data.offers));

// Axios
axios.get('http://149.28.238.173:3001/pairs')
  .then(res => console.log(res.data.pairs));
```

---

## 🔗 Dépendances

| Module | Utilisation |
|--------|-------------|
| **http** (Node.js) | Serveur HTTP natif |
| **url** (Node.js) | Parse URL et query params |
| **xrplClient** | Connexion XRPL |
| **settings.json** | Liste des paires |

**⚠️ Pas de framework** : Utilise `http` natif Node.js (pas Express).

---

## ⚠️ Points d'attention

### ✅ À FAIRE
- Restreindre `ALLOWED_ORIGINS` en production
- Ajouter un cache avec TTL pour éviter trop de requêtes XRPL
- Logger les requêtes entrantes (IP, route, temps de réponse)
- Ajouter rate-limiting par IP
- Implémenter des endpoints supplémentaires (`/trades`, `/candles`)

### ❌ À ÉVITER
- Laisser `ALLOWED_ORIGINS=*` en production (risque CSRF)
- Faire des requêtes XRPL synchrones (risque de blocage)
- Ignorer les erreurs dans les handlers
- Oublier de gérer les preflight OPTIONS

### 💡 Améliorations possibles
1. **Cache Redis** pour orderbooks (TTL 5-10s)
2. **Rate limiting** (ex: 100 req/min par IP)
3. **Logging avancé** (Morgan, Winston)
4. **Monitoring** (Prometheus metrics)
5. **Endpoints supplémentaires** :
   - `GET /trades?pair=XCS_XRP&limit=50`
   - `GET /candles?pair=XCS_XRP&interval=1h`
   - `GET /stats?pair=XCS_XRP` (volume, high, low)
6. **Authentication** pour endpoints privés
7. **Compression gzip** pour grandes réponses
8. **Migration vers Express** (routing + middleware)

---

## 🐛 Debugging

### API ne démarre pas

**Causes possibles :**
- Port 3001 déjà utilisé
- Erreur de syntaxe dans le code
- Module manquant

**Vérification :**
```bash
# Vérifier les logs PM2
pm2 logs xcannes-api --err

# Tester si port 3001 est libre
sudo netstat -tulpn | grep 3001

# Tester manuellement
node services/apiServer.js
```

### CORS errors dans le frontend

**Cause :** Frontend fait des requêtes depuis un domaine différent.

**Solution :**
```bash
# Dans .env
ALLOWED_ORIGINS=https://xcannes.com,http://localhost:2500
```

**Vérifier dans les logs navigateur :**
```
Access to fetch at 'http://...:3001/orderbook' from origin 'http://localhost:2500' 
has been blocked by CORS policy
```

### Erreur "Paire non trouvée"

**Cause :** La paire demandée n'existe pas dans `config/settings.json`.

**Vérification :**
```bash
cat config/settings.json
```

**Solution :** Ajouter la paire dans `settings.json` :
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

### Timeout XRPL

**Cause :** xrplClient déconnecté ou serveur XRPL lent.

**Vérification :**
```bash
# Tester la connexion XRPL
node -e "require('./services/xrplClient').connectXRPL().then(() => console.log('OK'))"
```

---

## 📊 Exemple de logs

```
✅ API Server lancé sur http://0.0.0.0:3001
📡 Routes disponibles :
   GET /health
   GET /pairs
   GET /orderbook?base=XCS&counter=XRP

GET /health → 200 OK
GET /pairs → 200 OK
GET /orderbook?base=XCS&counter=XRP → 200 OK (157ms)
GET /orderbook?base=BTC&counter=XRP → 404 Not Found
GET /unknown → 404 Not Found

🛑 Arrêt de l'API Server...
✅ API Server arrêté
```

---

## 🔐 Sécurité

### Recommandations production

1. **Restreindre CORS** :
   ```javascript
   const ALLOWED_ORIGINS = 'https://xcannes.com';
   ```

2. **Rate limiting** :
   ```javascript
   const rateLimit = require('express-rate-limit');
   const limiter = rateLimit({
     windowMs: 60 * 1000,  // 1 minute
     max: 100              // 100 requêtes max
   });
   ```

3. **HTTPS uniquement** :
   ```javascript
   if (req.headers['x-forwarded-proto'] !== 'https') {
     res.writeHead(301, { Location: 'https://' + req.headers.host + req.url });
     res.end();
   }
   ```

4. **Validation des inputs** :
   ```javascript
   if (!/^[A-Z]{3,4}$/.test(params.base)) {
     throw { status: 400, message: 'base invalide' };
   }
   ```

---

## 📚 Ressources

- **Node.js HTTP** : https://nodejs.org/api/http.html
- **CORS** : https://developer.mozilla.org/en-US/docs/Web/HTTP/CORS
- **XRPL book_offers** : https://xrpl.org/book_offers.html

---

_[Dernière mise à jour : À définir]_
