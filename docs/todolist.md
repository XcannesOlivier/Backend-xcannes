# Todo - Synchronisation Frontend / Backend

## Point de config actuelle (d apres le repo)

- Monorepo `xcannes-dex` avec:
  - Frontend Next.js dans `Xcannes-`
  - Backend Node/Express + WebSocket dans la racine `services/`
- Orchestration backend par PM2: `ecosystem.config.js`
  - API REST: port **3001** (`services/apiServer.js`)
  - WebSocket: port **3002** (`services/websocketEnhanced.js`)
  - Market data API: port **3003** (`services/marketDataAPI.js`)
  - Moonpay service: port **3010** (`moonpay-service/server.js`)
- Frontend runtime:
  - API base via `NEXT_PUBLIC_XCANNES_API_URL` (fallback `http(s)://<host>:3001`)
  - WS base via `NEXT_PUBLIC_XCANNES_WS_URL` (fallback `ws(s)://<host>:3002`)
- CORS / allowlist backend:
  - `ALLOWED_ORIGINS` (REST + WS)
  - `FRONTEND_URL` + `NEXT_PUBLIC_RETURN_URL_WEB`
  - `XUMM_RETURN_URL_ALLOWLIST`
- Config prod PM2 frontend actuelle:
  - `NEXT_PUBLIC_XCANNES_API_URL=http://149.28.238.173:3001`
  - `PORT=2500`

Conclusion: Vercel build le frontend, mais ne lance pas le backend. Il faut donc un backend VPS toujours en ligne (HTTPS/WSS) et le frontend Vercel doit pointer dessus via env.

---

## Todo (a mettre en place)

### 1) Choisir les domaines publics
- [ ] Definir les DNS:
  - `app.xcannes.com` (frontend Vercel)
  - `api.xcannes.com` (backend REST 3001)
  - `ws.xcannes.com` (backend WS 3002)
  - `moonpay.xcannes.com` (moonpay service 3010)

### 2) Mettre un reverse proxy + TLS (VPS)
- [ ] Installer Nginx ou Caddy
- [ ] Certificats TLS valides pour `api.*`, `ws.*`, `moonpay.*`
- [ ] Proxy:
  - `https://api.xcannes.com` -> `http://localhost:3001`
  - `wss://ws.xcannes.com` -> `ws://localhost:3002`
  - `https://moonpay.xcannes.com` -> `http://localhost:3010`

### 3) Mettre a jour les variables backend (VPS)
- [ ] `FRONTEND_URL=https://app.xcannes.com`
- [ ] `ALLOWED_ORIGINS=https://app.xcannes.com` (+ preview si besoin)
- [ ] `XUMM_RETURN_URL_ALLOWLIST=https://app.xcannes.com` (+ preview si besoin)
- [ ] `NEXT_PUBLIC_RETURN_URL_WEB=https://app.xcannes.com`
- [ ] `NEXT_PUBLIC_APP_URL=https://app.xcannes.com` (moonpay)

### 4) Config Vercel (frontend)
- [ ] Root project = `Xcannes-`
- [ ] Env (Preview + Prod):
  - `NEXT_PUBLIC_XCANNES_API_URL=https://api.xcannes.com`
  - `NEXT_PUBLIC_XCANNES_WS_URL=wss://ws.xcannes.com`
  - `MOONPAY_SERVICE_URL=https://moonpay.xcannes.com`
  - `NEXT_PUBLIC_SITE_URL=https://app.xcannes.com`
  - `NEXT_PUBLIC_RETURN_URL_WEB=https://app.xcannes.com`

### 5) Deploiement backend automatise
- [ ] Choisir une methode:
  - Webhook GitHub -> VPS (pull + pm2 reload)
  - GitHub Actions + self-hosted runner
- [ ] Script deploy (exemple):
  - `git pull` / `npm ci` / `pm2 restart ecosystem.config.js`

### 6) Mode developpement rapide (local)
- [ ] `Xcannes-/.env.local`:
  - `NEXT_PUBLIC_XCANNES_API_URL=http://localhost:3001`
  - `NEXT_PUBLIC_XCANNES_WS_URL=ws://localhost:3002`
  - `MOONPAY_SERVICE_URL=http://localhost:3010`
- [ ] `npm run dev` dans `Xcannes-`
- [ ] Lancer backend local:
  - `node services/apiServer.js`
  - `node services/websocketEnhanced.js`
  - `node services/marketDataAPI.js`
  - `node moonpay-service/server.js`

### 7) Verifications finales
- [ ] `GET https://api.xcannes.com/health` -> `status=ok`
- [ ] `GET https://api.xcannes.com/api/v1/markets`
- [ ] Connexion WS depuis le frontend (wss://)
- [ ] Moonpay proxy OK via `/api/moonpay/*`
- [ ] Pas d erreurs CORS dans la console

---

Si tu veux, je peux: fournir un fichier Nginx/Caddy complet + un script deploy.
