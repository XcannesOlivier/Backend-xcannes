# Deploiement et synchronisation Frontend/Backend

> Dernière mise à jour : 2 mars 2026 (croisement avec audit complet, voir `docs/AUDIT.md`)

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
- Market data API: `services/marketDataAPI.js` (port 3003)
- Moonpay service: `moonpay-service/server.js` (port 3010)
- **Wallet relay**: `services/walletRelay/walletRelayRouter.js` (monté sur l'API port 3001, routes `/wallet-relay/*`)

Orchestration serveur:
- PM2 via `ecosystem.config.js` lance tous les services backend + frontend.
- Config dev via `ecosystem.dev.config.js` (next dev, port 2500, sans rebuild).

> ⚠️ **Audit mars 2026** : `ecosystem.config.js` contient l'adresse IP du VPS **en dur** (`149.28.238.173`)
> dans les variables d'environnement. Idem dans `moonpay-service/config/moonpay.config.js`.
> **Action** : externaliser toutes les IPs dans `.env` et ne jamais les committer.

Flux principal:
- Frontend -> API REST: `/api/v1/*` sur le backend (port 3001)
- Backend API -> Market Data API: proxy interne vers `MARKET_DATA_BASE_URL` (port 3003)
- Frontend -> WebSocket: direct sur le backend (port 3002)
- Frontend (Next.js API routes) -> Moonpay service (port 3010)
- Frontend -> Memo schemas: `GET /wallet/memo-schemas`
- Frontend (wallet) -> Wallet relay: `POST /wallet-relay/challenge`, `GET /wallet-relay/challenge/:id`, `POST /wallet-relay/connect`, `POST /wallet-relay/submit`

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
- `api.xcannes.com` -> A vers VPS (⚠️ ne pas hardcoder l'IP dans le code)
- `ws.xcannes.com` -> A vers VPS
- `moonpay.xcannes.com` -> A vers VPS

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

> **Note** : le frontend peut être déployé soit sur **Vercel** (push GitHub → rebuild auto),
> soit directement sur le **VPS via PM2** (`ecosystem.config.js`, process `xcannes-frontend` port 2500).
> Le mode VPS/PM2 est utilisé pour le développement et potentiellement en production.
> Le mode Vercel est l'option recommandée pour la production (CDN, edge, auto-deploy).

Project settings (si Vercel):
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

Frontend (VPS / PM2):
- `cd Xcannes- && npm run build`
- `pm2 restart xcannes-frontend --update-env`

Backend (VPS):
- `git pull`
- `npm install`
- `pm2 restart ecosystem.config.js`

> ⚠️ **Audit mars 2026** : un restart PM2 perd tous les **challenges wallet-relay en cours**
> (stockés en mémoire uniquement). Les utilisateurs en train de se connecter ou signer
> devront recommencer. Envisager un store Redis pour les challenges si la continuité est critique.

## 8) Verifications finales

- `GET https://api.xcannes.com/health` -> status ok
- `GET https://api.xcannes.com/api/v1/markets`
- WSS OK: `wss://ws.xcannes.com`
- `GET https://api.xcannes.com/wallet/memo-schemas`
- Pas d erreurs CORS dans la console

## 9) Fichiers de reference

- Backend services: `services/apiServer.js`, `services/websocketEnhanced.js`
- Market data: `services/marketDataAPI.js`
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
- URL dev: `http://<VPS_IP>:2500` (⚠️ ne pas hardcoder l'IP dans les docs/code)
- Retour prod: `pm2 stop xcannes-frontend-dev && pm2 start ecosystem.config.js --only xcannes-frontend`

Note: si tu veux un autre port, modifie `ecosystem.dev.config.js` et ajoute le port dans `ALLOWED_ORIGINS`.

---

## 11) Points de sécurité liés au déploiement (audit mars 2026)

| Sévérité | Problème | Action |
|----------|---------|--------|
| **CRITIQUE** | IP VPS en dur dans `ecosystem.config.js` et `moonpay.config.js` | Externaliser dans `.env` |
| **HAUTE** | Pas de `helmet` sur l'API principale (port 3001) | Ajouter `helmet()` dans `apiServer.js` |
| **HAUTE** | Pas de rate limiting sur le wallet-relay | Ajouter rate limiter sur `/wallet-relay/*` |
| **HAUTE** | Fuites mémoire `setInterval` sans cleanup au shutdown | Ajouter `clearInterval` dans les handlers `SIGTERM`/`SIGINT` |
| **MOYENNE** | Challenges wallet-relay en mémoire (pertes au restart) | Envisager Redis |
| **MOYENNE** | Pas de pipeline CI/CD | Mettre en place lint + tests + build automatisés |

> Pour le détail complet, voir `docs/AUDIT.md`.
