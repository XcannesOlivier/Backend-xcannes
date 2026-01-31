# Deploiement et synchronisation Frontend/Backend

Objectif: documenter comment le frontend et le backend XCANNES DEX sont relies, puis donner un plan clair pour synchroniser les deploiements (Vercel pour le frontend, serveur pour le backend).

## 1) Architecture actuelle (d apres le code)

Composants principaux et ports:
- Frontend Next.js: `Xcannes-` (port 2500 en prod PM2)
- API principale (Express): `services/apiServer.js` (port 3001)
- WebSocket temps reel: `services/websocketEnhanced.js` (port 3002)
- Market data API: `services/marketDataAPI.js` (port 3003)
- Moonpay service: `moonpay-service/server.js` (port 3010)

Orchestration serveur:
- PM2 via `ecosystem.config.js` lance tous les services backend + frontend.

Flux principal:
- Frontend -> API REST: `/api/v1/*` sur le backend (port 3001)
- Backend API -> Market Data API: proxy interne vers `MARKET_DATA_BASE_URL` (port 3003)
- Frontend -> WebSocket: direct sur le backend (port 3002)
- Frontend (Next.js API routes) -> Moonpay service (port 3010)

## 2) Comment le frontend trouve le backend

Fichiers clefs:
- `Xcannes-/src/lib/runtimeConfig.js`
- `Xcannes-/src/lib/xcannesApi.js`
- `Xcannes-/src/lib/xcannesWebSocket.js`

Regles:
- Si `NEXT_PUBLIC_XCANNES_API_URL` est defini, le frontend l utilise comme base API.
- Sinon, il construit automatiquement `http(s)://<host>:3001`.
- Pour le WebSocket, idem avec `NEXT_PUBLIC_XCANNES_WS_URL` sinon `ws(s)://<host>:3002`.

Important:
- En HTTPS (Vercel), le navigateur bloque `ws://` et `http://` (mixed content). Il faut donc:
  - API en `https://`
  - WebSocket en `wss://`

## 3) CORS et allowlists backend

API (`services/apiServer.js`):
- CORS controle par `ALLOWED_ORIGINS` + `FRONTEND_URL` + `NEXT_PUBLIC_RETURN_URL_WEB`.

WebSocket (`services/websocketEnhanced.js`):
- Verification stricte de l`Origin` avec `ALLOWED_ORIGINS`.

XUMM return URLs:
- `XUMM_RETURN_URL_ALLOWLIST` doit inclure les URLs front (prod + vercel preview si besoin).

Moonpay service (`moonpay-service/config/moonpay.config.js`):
- CORS utilise `NEXT_PUBLIC_APP_URL`.

Conclusion: si Vercel heberge le frontend, ajouter le domaine Vercel (ex: `https://app.xcannes.com`) dans `ALLOWED_ORIGINS`, `XUMM_RETURN_URL_ALLOWLIST`, et `NEXT_PUBLIC_APP_URL`.

## 4) Vercel: ce qui se passe aujourd`hui

- Vercel ne demarre pas le backend Node long-running (Express + WebSocket + PM2).
- Il build uniquement le frontend. Donc le backend ne sera jamais "branche" automatiquement.

Il faut un backend toujours en ligne ailleurs (VPS, PaaS, etc.).

## 5) Synchronisation recommendee

### Option A (recommandee): Frontend sur Vercel, Backend sur VPS

1) Sur Vercel:
   - Project root = `Xcannes-`
   - Build command: `npm run build`
   - Output: Next.js par defaut
   - Variables d environnement (Vercel):
     - `NEXT_PUBLIC_XCANNES_API_URL=https://api.xcannes.com` (ou IP publique)
     - `NEXT_PUBLIC_XCANNES_WS_URL=wss://ws.xcannes.com` (ou meme domaine)
     - `NEXT_PUBLIC_SITE_URL=https://app.xcannes.com`
     - `NEXT_PUBLIC_RETURN_URL_WEB=https://app.xcannes.com`
     - `MOONPAY_SERVICE_URL=https://moonpay.xcannes.com` (ou IP publique)
     - autres variables frontend (recaptcha, etc.)

2) Sur le VPS (backend):
   - `ALLOWED_ORIGINS` inclut `https://app.xcannes.com` (+ preview si besoin).
   - `XUMM_RETURN_URL_ALLOWLIST` inclut `https://app.xcannes.com`.
   - `FRONTEND_URL` mis a `https://app.xcannes.com`.
   - TLS obligatoire pour servir `https` + `wss` (reverse proxy Nginx ou Caddy).

3) Build/deploy backend (exemple simple):
   - `git pull`
   - `npm install` (racine)
   - `pm2 restart ecosystem.config.js`

### Option B: Reverse proxy unique (meme domaine)

- Utiliser un reverse proxy pour servir:
  - `https://app.xcannes.com` -> Vercel (frontend)
  - `https://api.xcannes.com` -> backend API 3001
  - `wss://ws.xcannes.com` -> backend WS 3002
  - `https://moonpay.xcannes.com` -> moonpay 3010

Cela evite les ports publics et simplifie CORS.

## 6) Points de synchronisation (build + env)

Build frontend (Vercel):
- Sur chaque push GitHub, Vercel rebuild et redeploie automatiquement.

Build backend (VPS):
- Rien ne se passe automatiquement. Il faut:
  - un webhook GitHub (ou Action) vers le serveur,
  - ou une CI/CD avec self-hosted runner,
  - ou une action manuelle (git pull + pm2 restart).

Variables d environnement a maintenir des deux cotes:
- Frontend (Vercel): `NEXT_PUBLIC_XCANNES_API_URL`, `NEXT_PUBLIC_XCANNES_WS_URL`, `MOONPAY_SERVICE_URL`, `NEXT_PUBLIC_SITE_URL`, `NEXT_PUBLIC_RETURN_URL_WEB`.
- Backend (VPS): `ALLOWED_ORIGINS`, `FRONTEND_URL`, `XUMM_RETURN_URL_ALLOWLIST`, `NEXT_PUBLIC_RETURN_URL_WEB`, `NEXT_PUBLIC_APP_URL` (moonpay).

## 7) Checklist rapide pour resoudre "backend pas branche"

- Vercel pointe bien sur `Xcannes-`.
- `NEXT_PUBLIC_XCANNES_API_URL` et `NEXT_PUBLIC_XCANNES_WS_URL` sont definis sur Vercel.
- Backend expose des URLs publiques en HTTPS/WSS.
- `ALLOWED_ORIGINS` et `XUMM_RETURN_URL_ALLOWLIST` contiennent le domaine Vercel.
- `MOONPAY_SERVICE_URL` est joignable publiquement par Vercel.

## 8) Fichiers de reference

- Backend services: `services/apiServer.js`, `services/websocketEnhanced.js`
- Market data: `services/marketDataAPI.js`
- Orchestration: `ecosystem.config.js`
- Backend env: `.env.example`
- Frontend env: `Xcannes-/.env.local.example`
- Frontend runtime config: `Xcannes-/src/lib/runtimeConfig.js`
- Frontend API client: `Xcannes-/src/lib/xcannesApi.js`
- Frontend WS client: `Xcannes-/src/lib/xcannesWebSocket.js`
- Moonpay proxy: `Xcannes-/src/pages/api/moonpay/*`
- Moonpay service config: `moonpay-service/config/moonpay.config.js`
