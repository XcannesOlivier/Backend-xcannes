# 🌐 xrplClient.js

**Client XRPL - Connexion au réseau XRP Ledger**

---

## 📍 Localisation

**Fichier** : `services/xrplClient.js`  
**Type** : Module utilitaire (pas un service PM2)  
**Utilisé par** : Tous les services backend qui communiquent avec XRPL

---

## 🎯 Rôle

Le **xrplClient** est le **point d'entrée unique** pour toutes les communications avec le réseau XRPL.

**Responsabilités :**
1. ✅ Établir et maintenir la connexion WebSocket avec XRPL
2. ✅ Gérer les reconnexions automatiques
3. ✅ Fallback entre plusieurs serveurs XRPL
4. ✅ Wrapper pour les requêtes XRPL (nettoyage des paramètres)

**⚠️ Important :** Ce module est **partagé** par tous les services backend.

---

## � Configuration

### Variables d'environnement (.env)

```bash
# Serveur principal
XRPL_WS_URL=wss://xrplcluster.com

# Serveurs de secours (fallback)
XRPL_WS_FALLBACK_1=wss://s1.ripple.com
XRPL_WS_FALLBACK_2=wss://s2.ripple.com
```

**⚠️ Au moins un serveur doit être configuré, sinon erreur au démarrage.**

### Stratégie de fallback

```javascript
// Liste des serveurs
XRPL_SERVERS = [
  process.env.XRPL_WS_URL,           // Serveur principal
  process.env.XRPL_WS_FALLBACK_1,    // Fallback 1
  process.env.XRPL_WS_FALLBACK_2     // Fallback 2
].filter(Boolean);  // Retire les undefined

// Index du serveur actuel
currentServerIndex = 0;

// En cas d'échec → passe au suivant
currentServerIndex = (currentServerIndex + 1) % XRPL_SERVERS.length;
```

**Rotation circulaire** : Si tous échouent, recommence au début.

---

## �🔌 Connexion

### Méthode : `connectXRPL()`

```javascript
const { connectXRPL } = require('./services/xrplClient');

const client = await connectXRPL();
// client est maintenant connecté et prêt
```

### Comportement

**Si déjà connecté :**
```javascript
if (client && client.isConnected()) {
  return client;  // Retourne le client existant
}
```

**Si connexion en cours :**
```javascript
if (connectingPromise) {
  await connectingPromise;  // Attend la connexion en cours
  return client;
}
```

**Nouvelle connexion :**
1. Essaie chaque serveur dans `XRPL_SERVERS`
2. Timeout : 10 secondes par serveur
3. En cas d'échec : passe au suivant
4. Attente entre essais : 1 seconde
5. Si tous échouent : lance une erreur

### Gestion des événements

```javascript
client.on('disconnected', (code) => {
  console.warn(`⚠️ XRPL WebSocket déconnecté (${code}).`);
  connectingPromise = null;
  // Passe au serveur suivant pour la prochaine reconnexion
  currentServerIndex = (currentServerIndex + 1) % XRPL_SERVERS.length;
});

client.on('error', (err) => {
  console.error('❌ XRPL client error:', err?.message || err);
  connectingPromise = null;
});
```

**⚠️ Les services doivent gérer la reconnexion** en appelant à nouveau `connectXRPL()`.

---

## 📤 Requêtes XRPL

### Méthode : `xrplRequest(command)`

```javascript
const { xrplRequest } = require('./services/xrplClient');

// Récupérer un orderbook
const orderbook = await xrplRequest({
  command: 'book_offers',
  taker_gets: { currency: 'XRP' },
  taker_pays: {
    currency: 'XCS',
    issuer: 'rXXXXXXXXXXXXXXXX'
  },
  limit: 50
});
```

### Nettoyage automatique

Le wrapper **retire automatiquement** les valeurs `undefined` et `null` :

```javascript
// Avant nettoyage
{
  command: 'book_offers',
  limit: 50,
  marker: undefined  // ← Sera retiré
}

// Après nettoyage
{
  command: 'book_offers',
  limit: 50
  // marker absent
}
```

**Pourquoi ?** XRPL rejette les requêtes avec des paramètres `undefined`.

---

## 🔄 Déconnexion

### Méthode : `disconnectXRPL()`

```javascript
const { disconnectXRPL } = require('./services/xrplClient');

await disconnectXRPL();
// console.log('🔌 Déconnecté de XRPL !')
```

**Utilisation :**
- Arrêt propre d'un service
- Tests
- Maintenance

---

## 🔍 Exemple d'utilisation complète

```javascript
const { connectXRPL, xrplRequest, disconnectXRPL } = require('./xrplClient');

async function main() {
  try {
    // 1. Connexion
    const client = await connectXRPL();
    console.log('✅ Connecté à XRPL');
    
    // 2. Requête
    const ledger = await xrplRequest({
      command: 'ledger',
      ledger_index: 'validated'
    });
    console.log('📊 Ledger actuel:', ledger.result.ledger_index);
    
    // 3. Souscription (pas besoin de xrplRequest)
    await client.request({
      command: 'subscribe',
      books: [
        {
          taker_gets: { currency: 'XRP' },
          taker_pays: { currency: 'XCS', issuer: 'rXXXX...' }
        }
      ]
    });
    
    // 4. Écoute des événements
    client.on('transaction', (tx) => {
      console.log('🔔 Transaction:', tx);
    });
    
  } catch (error) {
    console.error('❌ Erreur:', error.message);
  }
}

// Arrêt propre
process.on('SIGINT', async () => {
  await disconnectXRPL();
  process.exit(0);
});
```

---

## 🚨 Gestion d'erreurs

### Erreur : Aucun serveur configuré

```
❌ Aucun serveur XRPL configuré dans .env !
   Ajoutez au moins XRPL_WS_URL=wss://...
```

**Solution :** Ajouter `XRPL_WS_URL` dans `.env`

### Erreur : Tous les serveurs échouent

```
❌ Impossible de se connecter à XRPL après 3 tentatives.
   Dernière erreur: Connection timeout
```

**Causes possibles :**
- Serveurs XRPL hors ligne
- Problème réseau
- Mauvaise URL

**Solution :**
1. Vérifier la connectivité réseau
2. Tester les URLs manuellement (wscat)
3. Utiliser d'autres serveurs publics

### Déconnexion inattendue

```
⚠️ XRPL WebSocket déconnecté (1006).
```

**Comportement :**
- `connectingPromise` remis à `null`
- Serveur suivant sélectionné
- Les services doivent rappeler `connectXRPL()`

---

## 🔗 Services utilisant xrplClient

| Service | Utilisation |
|---------|-------------|
| **orderbookReader** | Lit orderbooks via `xrplRequest()` |
| **tradeHistoryReader** | Lit transactions via `xrplRequest()` |
| **apiServer** | Requêtes ponctuelles (validation adresses, etc.) |
| **websocketEnhanced** | (Indirect) Récupère données des readers |
| **marketDataAPI** | (Indirect) Lit depuis MongoDB |

---

## ⚠️ Points d'attention

### ✅ À FAIRE
- Toujours utiliser `xrplRequest()` pour les requêtes
- Gérer les reconnexions dans les services
- Logger les déconnexions
- Tester les fallbacks

### ❌ À ÉVITER
- Créer plusieurs instances du client
- Oublier de nettoyer les `undefined` dans les requêtes manuelles
- Ignorer les événements `disconnected`
- Bloquer le thread principal

---

## 🐛 Debugging

### Vérifier la connexion

```javascript
const { connectXRPL } = require('./services/xrplClient');

const client = await connectXRPL();
console.log('Connecté ?', client.isConnected());
console.log('URL actuelle:', client.url);
```

### Tester manuellement

```bash
# Installer wscat
npm install -g wscat

# Tester la connexion
wscat -c wss://xrplcluster.com

# Envoyer une requête
> {"command":"server_info"}
```

### Logs utiles

```bash
# Logs du service utilisant xrplClient
pm2 logs xcannes-orderbook

# Chercher les connexions
pm2 logs | grep "Connecté à XRPL"

# Chercher les erreurs
pm2 logs | grep "❌"
```

---

## 📚 Ressources

- **Documentation XRPL** : https://xrpl.org/
- **xrpl.js SDK** : https://js.xrpl.org/
- **Serveurs publics** : https://xrpl.org/public-servers.html

---

_[Dernière mise à jour : À définir]_
