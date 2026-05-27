# Carte du Projet Wallet Xcannes

> **But** : comprendre le wallet “en vue d’ensemble” (composants + flux).  
> **Statut** : canonique.  
> Si un mot te bloque : `WALLET_GLOSSARY.md`.
>
> Dernière vérification : **27 mai 2026**.

---

## Le wallet en une phrase

**Le wallet Xcannes, c’est 3 applications qui travaillent ensemble :** une app mobile (le coffre‑fort), un site web (l’interface), et un serveur (le messager + la mémoire).

---

## Schéma général

```mermaid
graph TB
    subgraph EXTERNE["🌐 Systèmes externes"]
        XRPL["🔗 Blockchain XRPL"]
        FAWAZ_API["💱 API Fawaz (FX)"]
        MOONPAY_API["💳 API MoonPay"]
        TOPPER_API["🟣 API Topper (Uphold)"]
        SIMPLESWAP_API["🔁 API SimpleSwap"]
    end

    subgraph MOBILE["📱 App Mobile"]
        SCANNER["Scanner QR"]
        VAULT["Coffre-fort (seed chiffré)"]
        BIO["Biométrie"]
        RELAY_MOBILE["Relay client"]
    end

    subgraph SITE["🖥️ Site Web (Next.js)"]
        UI["Dashboard + modales"]
        NEXT_API["API Next.js /api/*"]
    end

    subgraph SERVEUR["⚙️ Backend (Node)"]
        API["API :3001"]
        WS["WS :3002"]
        MARKET["FX API :3003"]
        MOONPAY_SVC["MoonPay svc :3010"]
        TOPPER_SVC["Topper svc :3020"]
    end

    subgraph STOCKAGE["💾 Stockage"]
        MONGO[("MongoDB")]
        REDIS[("Redis")]
    end

    BIO --> VAULT
    SCANNER --> RELAY_MOBILE
    VAULT -->|"signe"| RELAY_MOBILE

    UI -->|"HTTP"| API
    UI -->|"WS"| WS
    NEXT_API -->|"proxy"| TOPPER_SVC
    NEXT_API -->|"proxy"| SIMPLESWAP_API

    RELAY_MOBILE -->|"HTTP"| API
    API -->|"Redis pub/sub"| WS
    API -->|"proxy"| MARKET

    API -->|"WebSocket"| XRPL
    WS -->|"stream"| XRPL
    MARKET -->|"fetch"| FAWAZ_API
    MOONPAY_SVC -->|"HTTPS"| MOONPAY_API
    TOPPER_SVC -->|"HTTPS"| TOPPER_API

    API --> MONGO
    API --> REDIS
    MARKET --> MONGO
    MOONPAY_SVC --> MONGO
```

---

## Les 3 grandes zones

### 📱 Zone 1 — L’app mobile (le coffre-fort)

- Dossier : `xcannes-wallet-native/`
- Rôle : stocker le seed dans le Keychain/Keystore, exiger la biométrie, signer, communiquer avec le relay.

### 🖥️ Zone 2 — Le site web (l’interface)

- Dossier : `Xcannes-/` (repo séparé côté Git)
- Rôle : UI (solde, devises, actions, statements), QR de connexion, orchestration des flows.

### ⚙️ Zone 3 — Le backend (messager + mémoire)

- Dossiers : `services/`, `utils/`, `moonpay-service/`, `topper-service/`
- Rôle : parler à XRPL, rejouer/structurer l’historique, stocker/cache, pousser en temps réel, servir les APIs et intégrer MoonPay/Topper.

---

## Comment les zones communiquent (résumé)

| Flux | Mobile | Site web | Backend |
|---|---|---|---|
| Connexion desktop | scan QR → preuve | affiche QR / attend | challenge + vérif signature |
| Signature distante | signe tx_blob | déclenche signature | reçoit tx signée → submit XRPL |
| Données wallet | — | appelle `/wallet/*` | lit XRPL + cache/DB → répond |
| Temps réel | — | écoute WS | stream XRPL + pub/sub → push |

---

## Points d’entrée API (backend)

Les routes principales sont montées dans `services/apiServer.js` :

| Endpoint | Ce que ça fait |
|---|---|
| `GET /wallet/balance` | solde XRP/RLUSD + réserves |
| `GET /wallet/label` | label on-chain (mémo) |
| `GET /wallet/statement` | relevé (global / par devise) |
| `GET /wallet/currency-lines` | lignes de devises (allocations) |
| `POST /wallet/currency-lines` | modification lignes |
| `POST /wallet/convert` | conversion “fiat” (logique RLUSD) |
| `POST /wallet/prepare-activation` | activation (trustline + label) |
| `GET /wallet/rlusd-xrp-quote` | quote indicatif DEX |
| `POST /wallet/xrpl-swap/prepare` | prépare OfferCreate (IOC) RLUSD↔XRP |
| `POST /wallet-relay/challenge` | crée un challenge QR |
| `POST /wallet-relay/connect` | preuve de connexion |
| `POST /wallet-relay/submit` | tx signée (mobile) |
| `/api/v1/*` | proxy FX vers `marketDataAPI` |
| `/wallet-app/*` | sert la PWA statique |

---

## Stockage (où sont rangées les données)

| Système | Contenu |
|---|---|
| Keychain/Keystore (mobile) | seed |
| XRPL | transactions, mémos, soldes |
| MongoDB | FX (EOD) + données wallet serveur + collections MoonPay |
| Redis | cache + challenges relay + pub/sub |

---

## Fichiers de configuration (à connaître)

| Fichier | Rôle |
|---|---|
| `ecosystem.config.js` | déploiement PM2 (API/WS/FX/MoonPay/Topper + frontend) |
| `ecosystem.dev.config.js` | dev “frontend” (PM2) |
| `.env` (non versionné) | config runtime (Mongo/Redis/XRPL/keys) |
| `.env.example` | template de config |

---

## Pour aller plus loin

- Inventaire des fichiers : `WALLET_FILE_INVENTORY.md`
- Connexions “qui appelle quoi” : `WALLET_CONNECTIONS.md`
- Parcours utilisateur end‑to‑end : `WALLET_USER_JOURNEYS.md`
- Backend (setup/ops) : `../../documentation.md`
