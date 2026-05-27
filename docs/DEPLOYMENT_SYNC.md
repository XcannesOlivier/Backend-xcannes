# Deploiement et synchronisation Frontend/Backend

Objectif: documenter comment le frontend et le backend XCANNES DEX sont relies, puis donner un plan clair pour synchroniser les deploiements (Vercel pour le frontend, VPS pour le backend).

Etat actuel (prod):
- Frontend: https://www.xcannes.com (xcannes.com redirige vers www)
- Backend REST: https://api.xcannes.com -> VPS:3001
- Backend WS: wss://ws.xcannes.com -> VPS:3002
- Moonpay service: https://moonpay.xcannes.com -> VPS:3010
- DNS gere par Vercel
- Reverse proxy + TLS: Caddy (VPS)

## 1) Architecture actuelle (d apres le code)

Composants principaux et ports:
- Frontend Next.js: `Xcannes-` (port 2500 en prod PM2)
- API principale (Express): `services/apiServer.js` (port 3001)
- WebSocket temps reel: `services/websocketEnhanced.js` (port 3002)
- FX Data API (taux Fawaz): `services/marketDataAPI.js` (port 3003)
- Moonpay service: `moonpay-service/server.js` (port 3010)

Orchestration serveur:
- PM2 via `ecosystem.config.js` lance tous les services backend + frontend.

Flux principal:
- Frontend -> API REST (wallet): `/wallet/*` sur le backend (port 3001)
- Frontend -> API REST (relay): `/wallet-relay/*` sur le backend (port 3001)
- Frontend -> FX data (via proxy backend): `/api/v1/*` sur le backend (port 3001) → `marketDataAPI.js` (port 3003)
- Frontend -> WebSocket: direct sur le backend (port 3002)
- Frontend (Next.js API routes) -> Moonpay service (port 3010)
- Schémas de mémos XCANNES: synchronisés par code/tests (voir `utils/xcannesMemoSchemas.js` + `tests/memoSchemaSync.test.js`)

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

## 3) DNS + TLS (etat actuel)

DNS (Vercel):
- `xcannes.com` et `www.xcannes.com` pointent vers Vercel
- `api.xcannes.com` -> A vers `149.28.238.173`
- `ws.xcannes.com` -> A vers `149.28.238.173`
- `moonpay.xcannes.com` -> A vers `149.28.238.173`

TLS (VPS):
- Caddy installe et actif
- Caddyfile: `/etc/caddy/Caddyfile`
- Ports 80/443 ouverts (UFW)

Caddyfile (actuel):
```
api.xcannes.com {
  reverse_proxy localhost:3001
}

ws.xcannes.com {
  reverse_proxy localhost:3002
}

moonpay.xcannes.com {
  reverse_proxy localhost:3010
}
```

## 4) CORS et allowlists backend

API (`services/apiServer.js`):
- CORS controle par `ALLOWED_ORIGINS` + `FRONTEND_URL` + `NEXT_PUBLIC_RETURN_URL_WEB`.

WebSocket (`services/websocketEnhanced.js`):
- Verification stricte de l`Origin` avec `ALLOWED_ORIGINS`.

Wallet return URLs:
- `NEXT_PUBLIC_RETURN_URL_WEB` doit être configuré avec l'URL front (prod).

Moonpay service (`moonpay-service/config/moonpay.config.js`):
- CORS utilise `NEXT_PUBLIC_APP_URL`.

## 5) Configuration Vercel (frontend)

Project settings:
- Root directory = `Xcannes-`
- Build command = `npm run build`

Env (Preview + Prod):
- `NEXT_PUBLIC_XCANNES_API_URL=https://api.xcannes.com`
- `NEXT_PUBLIC_XCANNES_WS_URL=wss://ws.xcannes.com`
- `MOONPAY_SERVICE_URL=https://moonpay.xcannes.com`
- `NEXT_PUBLIC_SITE_URL=https://www.xcannes.com`
- `NEXT_PUBLIC_RETURN_URL_WEB=https://www.xcannes.com`

Note: Vercel ne demarre pas le backend Node long-running (Express/WS). Le backend doit rester sur le VPS.

## 6) Configuration backend (VPS)

Valeurs coherentes (exemple prod):
- `FRONTEND_URL=https://www.xcannes.com`
- `ALLOWED_ORIGINS=https://www.xcannes.com,https://xcannes.com,...`
- `NEXT_PUBLIC_RETURN_URL_WEB=https://www.xcannes.com`
- `NEXT_PUBLIC_APP_URL=https://www.xcannes.com`

## 7) Deploiement

Frontend (Vercel):
- Push GitHub -> Vercel rebuild + deploy
- Si env changes -> Redeploy manuel

Backend (VPS):
- `git pull`
- `npm install`
- `pm2 restart ecosystem.config.js`

## 8) Verifications finales

- `GET https://api.xcannes.com/health` -> status ok
- `GET https://api.xcannes.com/api/v1/fx/currencies`
- WSS OK: `wss://ws.xcannes.com`
- `GET https://api.xcannes.com/wallet/balance?address=rXXXX` (smoke test wallet)
- Pas d erreurs CORS dans la console

## 9) Fichiers de reference

- Backend services: `services/apiServer.js`, `services/websocketEnhanced.js`
- FX Data API: `services/marketDataAPI.js`
- Orchestration: `ecosystem.config.js`
- Backend env: `.env` / `.env.example`
- Frontend env: `Xcannes-/.env.local.example`
- Frontend runtime config: `Xcannes-/src/lib/runtimeConfig.js`
- Frontend API client: `Xcannes-/src/lib/xcannesApi.js`
- Frontend WS client: `Xcannes-/src/lib/xcannesWebSocket.js`
- Moonpay proxy: `Xcannes-/src/pages/api/moonpay/*`
- Moonpay service config: `moonpay-service/config/moonpay.config.js`
- Reverse proxy config: `/etc/caddy/Caddyfile`

## 10) Dev frontend sur le serveur (sans rebuild complet)

Objectif: utiliser `next dev` pour éviter les rebuilds complets.

Commande rapide (PM2):
- Arreter le frontend prod si besoin: `pm2 stop xcannes-frontend`
- Lancer le dev: `pm2 start ecosystem.dev.config.js`
- URL dev: `http://149.28.238.173:2500`
- Retour prod: `pm2 stop xcannes-frontend-dev && pm2 start ecosystem.config.js --only xcannes-frontend`

Note: si tu veux un autre port, modifie `ecosystem.dev.config.js` et ajoute le port dans `ALLOWED_ORIGINS`.
