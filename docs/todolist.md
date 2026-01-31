# Todo - Synchronisation Frontend / Backend

## Etat actuel (mis a jour)

- Monorepo `xcannes-dex`:
  - Frontend Next.js dans `Xcannes-`
  - Backend Node/Express + WebSocket dans `services/`
- Domaines prod:
  - Frontend: `https://www.xcannes.com` (xcannes.com -> www)
  - API: `https://api.xcannes.com`
  - WS: `wss://ws.xcannes.com`
  - Moonpay: `https://moonpay.xcannes.com`
- DNS gere par Vercel:
  - `api`, `ws`, `moonpay` -> A vers `149.28.238.173`
- Reverse proxy + TLS:
  - Caddy installe + actif
  - Caddyfile: `/etc/caddy/Caddyfile`
  - UFW: 80/443 ouverts
- Backend env aligne sur www:
  - `FRONTEND_URL=https://www.xcannes.com`
  - `ALLOWED_ORIGINS` inclut `https://www.xcannes.com` et `https://xcannes.com`
  - `XUMM_RETURN_URL_ALLOWLIST` inclut `https://www.xcannes.com` et `https://xcannes.com`
  - `NEXT_PUBLIC_RETURN_URL_WEB=https://www.xcannes.com`
  - `NEXT_PUBLIC_APP_URL=https://www.xcannes.com`
- Endpoints OK:
  - `GET https://api.xcannes.com/health` OK
  - `wss://ws.xcannes.com` OK
  - `GET https://api.xcannes.com/wallet/memo-schemas` OK

---

## Todo restant

### 1) Frontend Vercel
- [ ] Pousser le fix build frontend (memo schemas local) puis redeploy
  - Ajout: `Xcannes-/src/utils/xcannesMemoSchemas.js`
  - Import ajuste: `Xcannes-/src/utils/xrplMemo.js`
- [ ] Verifier que le build Vercel passe

### 2) Deploiement backend automatise (optionnel)
- [ ] Choisir une methode (Webhook GitHub / Actions)
- [ ] Script deploy: `git pull` / `npm ci` / `pm2 restart ecosystem.config.js`

### 3) Mode developpement (optionnel)
- [ ] `Xcannes-/.env.local` (dev)
  - `NEXT_PUBLIC_XCANNES_API_URL=http://localhost:3001`
  - `NEXT_PUBLIC_XCANNES_WS_URL=ws://localhost:3002`
  - `MOONPAY_SERVICE_URL=http://localhost:3010`
- [ ] `npm run dev` dans `Xcannes-`

---

Notes:
- Les variables Vercel a utiliser sont dans `docs/DEPLOYMENT_SYNC.md`.
- Les services backend restent sur le VPS (Vercel ne lance pas PM2/WS).
