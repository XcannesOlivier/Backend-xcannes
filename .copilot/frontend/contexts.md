# 🔄 Contexts React

**Gestion d'état global avec React Context API**

---

## 📍 Localisation

**Dossier** : `Xcannes-/context/`  
**Nombre** : 2 contextes principaux  
**Pattern** : Context API + Custom Hooks

---

## 🎯 Architecture des contextes

```
context/
├── XummContext.js           🔐 Connexion wallet XUMM (QR code, signature)
└── XcannesWSContext.js      📡 WebSocket temps réel (tickers, orderbooks)
```

---

## 🔐 XummContext.js

**Rôle** : Gestion complète de la connexion wallet XUMM (authentification, signature transactions).

### Provider

```jsx
import { XummProvider } from '../context/XummContext';

<XummProvider>
  <App />
</XummProvider>
```

### Hook : `useXumm()`

```jsx
import { useXumm } from '../context/XummContext';

const { 
  wallet,           // string : Adresse wallet (r...)
  isConnected,      // boolean : Connecté ?
  isConnecting,     // boolean : Connexion en cours ?
  balance,          // object : { xrp, tokens }
  qrModalData,      // object : { uuid, qrUrl, deepLink, type }
  connect,          // function : Initier connexion
  disconnect,       // function : Déconnexion
  refreshBalance,   // function : Rafraîchir solde
  signTransaction,  // function : Signer une transaction
  closeQrModal,     // function : Fermer modal QR
} = useXumm();
```

---

### Fonctionnalités

#### 1. **Connexion wallet**

```jsx
const handleConnect = async () => {
  await connect();
  // Modal QR s'affiche automatiquement via qrModalData
};
```

**Flux :**
```
1. User clique "Connect Wallet"
2. Frontend → POST /api/xumm/connect
3. Backend → Crée payload XUMM
4. Frontend reçoit { uuid, qrUrl, deepLink }
5. Affiche modal QR (XummQRModal)
6. Polling /api/xumm/check?uuid=...
7. XUMM app signe → Backend détecte
8. Frontend met à jour wallet + isConnected
```

**Modal QR data :**
```jsx
qrModalData = {
  uuid: "abc123...",
  qrUrl: "https://xumm.app/sign/...",
  deepLink: "xumm://xumm.app/sign/...",
  type: "connect"  // ou "sign"
}
```

---

#### 2. **Balance wallet**

```jsx
balance = {
  xrp: "150.5",           // Balance XRP
  tokens: [
    { 
      currency: "XCS",
      value: "1000",
      issuer: "rXXXXXXXXXXXXXXXX"
    }
  ]
}
```

**Fetch balance :**
```jsx
useEffect(() => {
  if (isConnected) {
    refreshBalance();
  }
}, [isConnected]);
```

**Backend API :**
```
GET /api/xumm/balance?address=rXXXXX...
```

---

#### 3. **Signature de transaction**

```jsx
const handleTrade = async () => {
  const txjson = {
    TransactionType: "OfferCreate",
    Account: wallet,
    TakerGets: { currency: "XRP" },
    TakerPays: { currency: "XCS", issuer: "...", value: "100" }
  };

  const result = await signTransaction(txjson);
  
  if (result?.signed) {
    console.log("✅ Transaction signée:", result.txHash);
  } else {
    console.error("❌ Signature annulée");
  }
};
```

**Flux :**
```
1. Frontend → signTransaction(txjson)
2. Backend → POST /api/xumm/sign
3. Backend → Crée payload XUMM avec txjson
4. Frontend affiche modal QR
5. User scanne → XUMM app propose signature
6. User approuve → Transaction soumise à XRPL
7. Backend détecte → Retourne txHash
8. Frontend reçoit { signed: true, txHash: "..." }
```

---

#### 4. **Déconnexion**

```jsx
const handleDisconnect = () => {
  disconnect();
  // wallet = ""
  // isConnected = false
  // balance = null
  // sessionStorage cleared
};
```

---

#### 5. **Persistence session**

```jsx
// À la connexion
sessionStorage.setItem("xumm_wallet", wallet);

// Au chargement
useEffect(() => {
  const savedWallet = sessionStorage.getItem("xumm_wallet");
  if (savedWallet) {
    updateWallet(savedWallet);
  }
}, []);
```

**Comportement :**
- Wallet persiste pendant la session (jusqu'à fermeture onglet)
- Pas de localStorage (sécurité)

---

### États internes

```jsx
const [wallet, setWallet] = useState("");               // Adresse r...
const [isConnected, setIsConnected] = useState(false);  // Connexion active
const [isConnecting, setIsConnecting] = useState(false);// En cours
const [balance, setBalance] = useState(null);           // Soldes
const [qrModalData, setQrModalData] = useState(null);   // Modal QR
```

---

### Polling XUMM

**Mécanisme :**
```jsx
const pollConnection = async (uuid) => {
  const maxAttempts = 150; // 5 minutes
  let attempts = 0;

  const interval = setInterval(async () => {
    attempts++;
    
    if (attempts >= maxAttempts) {
      clearInterval(interval);
      setIsConnecting(false);
      setQrModalData(null);
      return;
    }

    const res = await fetch(`/api/xumm/check?uuid=${uuid}`);
    const data = await res.json();

    if (data.signed && data.wallet) {
      clearInterval(interval);
      updateWallet(data.wallet);
      setIsConnecting(false);
      setQrModalData(null);
    }
  }, 2000); // Poll toutes les 2 secondes
};
```

**Timeout** : 5 minutes max (150 × 2s)

---

## 📡 XcannesWSContext.js

**Rôle** : Connexion WebSocket temps réel pour données de marché.

### Provider

```jsx
import { XcannesWSProvider } from '../context/XcannesWSContext';

<XcannesWSProvider>
  <App />
</XcannesWSProvider>
```

### Hook : `useXcannesWS()`

```jsx
import { useXcannesWS } from '../context/XcannesWSContext';

const { 
  connected,      // boolean : WebSocket connecté ?
  tickers,        // Map<pair, ticker> : Prix temps réel
  orderbooks,     // Map<pair, orderbook> : Orderbooks
  subscribe,      // function : S'abonner à un canal
  unsubscribe,    // function : Se désabonner
  ws,             // object : Instance wsClient
} = useXcannesWS();
```

---

### Fonctionnalités

#### 1. **Connexion WebSocket**

**Au montage du provider :**
```jsx
useEffect(() => {
  wsClient.connect()
    .then(() => setConnected(true))
    .catch(err => console.error(err));
}, []);
```

**Backend** : `ws://149.28.238.173:3002`

**Singleton** : `wsClient` partagé (1 seule connexion WebSocket pour toute l'app).

---

#### 2. **Subscription aux canaux**

**Subscribe :**
```jsx
useEffect(() => {
  subscribe('ticker', 'XCS_XRP');
  subscribe('orderbook', 'XCS_XRP');

  return () => {
    unsubscribe('ticker', 'XCS_XRP');
    unsubscribe('orderbook', 'XCS_XRP');
  };
}, []);
```

**Envoyé au serveur :**
```json
{
  "type": "subscribe",
  "channel": "ticker",
  "pair": "XCS_XRP"
}
```

**Canaux disponibles :**
- `ticker:PAIR` : Prix temps réel
- `orderbook:PAIR` : Carnet d'ordres

---

#### 3. **Écoute des tickers**

**Message reçu :**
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

**Stockage :**
```jsx
wsClient.on("ticker", (message) => {
  setTickers(prev => {
    const next = new Map(prev);
    next.set(message.data.symbol, message.data);
    return next;
  });
});
```

**Accès :**
```jsx
const ticker = tickers.get('XCS_XRP');
console.log('Last price:', ticker?.lastPrice);
```

---

#### 4. **Écoute des orderbooks**

**Message reçu :**
```json
{
  "type": "orderbook",
  "channel": "orderbook:XCS_XRP",
  "data": {
    "symbol": "XCS_XRP",
    "bids": [
      { "price": "0.00009900", "amount": "1000.00000000" }
    ],
    "asks": [
      { "price": "0.00010100", "amount": "500.00000000" }
    ],
    "timestamp": 1732276800000
  }
}
```

**Accès :**
```jsx
const orderbook = orderbooks.get('XCS_XRP');
console.log('Best bid:', orderbook?.bids[0]?.price);
console.log('Best ask:', orderbook?.asks[0]?.price);
```

---

#### 5. **Reconnexion automatique**

**Singleton wsClient** (dans `lib/xcannesWebSocket.js`) :
```jsx
class XcannesWebSocketClient {
  connect() {
    this.ws = new WebSocket('ws://149.28.238.173:3002');
    
    this.ws.onclose = () => {
      console.warn('⚠️ WebSocket closed, reconnecting...');
      setTimeout(() => this.connect(), 3000); // Reconnect après 3s
    };
  }
}
```

**Comportement :**
- Déconnexion → Tentative reconnexion automatique toutes les 3 secondes
- Subscriptions maintenues (re-subscribe après reconnexion)

---

### États internes

```jsx
const [connected, setConnected] = useState(false);
const [tickers, setTickers] = useState(new Map());
const [orderbooks, setOrderbooks] = useState(new Map());
```

**Map vs Object :**
- `Map` plus performant pour add/delete rapide
- Pas de pollution prototype
- Clés garanties uniques

---

## 🔗 Intégration dans l'app

### _app.jsx

```jsx
import { XummProvider } from '../context/XummContext';
import { XcannesWSProvider } from '../context/XcannesWSContext';

export default function App({ Component, pageProps }) {
  return (
    <XummProvider>
      <XcannesWSProvider>
        <Component {...pageProps} />
      </XcannesWSProvider>
    </XummProvider>
  );
}
```

**Ordre d'imbrication :**
1. `XummProvider` (externe) : Wallet
2. `XcannesWSProvider` (interne) : WebSocket

---

## 📊 Exemple d'utilisation combinée

```jsx
import { useXumm } from '../context/XummContext';
import { useXcannesWS } from '../context/XcannesWSContext';

export default function TradingComponent() {
  // Wallet XUMM
  const { wallet, isConnected, signTransaction } = useXumm();
  
  // WebSocket
  const { connected, tickers, orderbooks, subscribe } = useXcannesWS();
  
  useEffect(() => {
    subscribe('ticker', 'XCS_XRP');
    subscribe('orderbook', 'XCS_XRP');
  }, []);
  
  const ticker = tickers.get('XCS_XRP');
  const orderbook = orderbooks.get('XCS_XRP');
  
  const handleTrade = async () => {
    if (!isConnected) {
      alert('Connect wallet first');
      return;
    }
    
    const price = orderbook?.asks[0]?.price;
    
    const txjson = {
      TransactionType: "OfferCreate",
      Account: wallet,
      TakerGets: { currency: "XRP" },
      TakerPays: { 
        currency: "XCS", 
        issuer: "rXXXXXXXXXXXXXXXX",
        value: "100" 
      }
    };
    
    const result = await signTransaction(txjson);
    console.log(result);
  };
  
  return (
    <div>
      <div>WebSocket: {connected ? '🟢' : '🔴'}</div>
      <div>Wallet: {isConnected ? wallet : 'Not connected'}</div>
      <div>Price: {ticker?.lastPrice || 'N/A'}</div>
      <button onClick={handleTrade}>Trade</button>
    </div>
  );
}
```

---

## ⚠️ Points d'attention

### ✅ À FAIRE

**XummContext :**
- Toujours vérifier `isConnected` avant `signTransaction()`
- Afficher `qrModalData` dans un modal (XummQRModal)
- Gérer timeout polling (5 min)
- Refresh balance après transaction

**XcannesWSContext :**
- Toujours unsubscribe au unmount
- Vérifier `connected` avant afficher données
- Gérer cas `tickers.get()` → undefined
- Logger messages WebSocket pour debug

---

### ❌ À ÉVITER

- Créer plusieurs instances de contextes
- Oublier `unsubscribe` (memory leak)
- Faire fetch HTTP au lieu d'utiliser WebSocket
- Hardcoder adresses wallet
- Ignorer `isConnecting` (user spam connect)

---

### 💡 Améliorations possibles

1. **XummContext :**
   - Cache balance en localStorage (TTL)
   - Retry automatique si polling échoue
   - Support multi-wallet (switch accounts)
   - History transactions récentes

2. **XcannesWSContext :**
   - Heartbeat ping/pong (30s)
   - Metrics (latence, packet loss)
   - Compression WebSocket
   - Fallback HTTP polling si WS fail

---

## 📚 Dépendances

**XummContext :**
- Backend API : `/api/xumm/connect`, `/api/xumm/sign`, `/api/xumm/check`, `/api/xumm/balance`
- sessionStorage (persistence)

**XcannesWSContext :**
- `lib/xcannesWebSocket.js` (singleton client)
- Backend WebSocket : `ws://149.28.238.173:3002`
- `services/websocketEnhanced.js` (backend)

---

_[Dernière mise à jour : 22 novembre 2025]_
