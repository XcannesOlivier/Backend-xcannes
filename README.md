# XCANNES DEX - `xcannes-dex`

Backend/services XRPL (orderbooks, trades, candles, Market Data API, WebSocket), API REST, integration XUMM/Xaman, et service MoonPay.

## Demarrage rapide
- Config : copier `.env.example` -> `.env` puis completer les variables.
- Verifs : `npm run check:env` et `npm run validate:config`
- Lancer via PM2 : `npm run start` (ou `pm2 start ecosystem.config.js`)

## Structure et perimetre
- Configuration des process : `ecosystem.config.js` (PM2).
- Backend : `services/`, `utils/`, `scripts/`, `config/`.
- Frontend Next.js : `Xcannes-/` (repo separe, ignore par ce repo).
- MoonPay : `moonpay-service/` (service Express isole, son propre `package.json`).

## Documentation
- Index : `docs/README.md`
- Statuts : `docs/STATUS.md`
- Produit (etat actuel) : `docs/00_product/PRODUCT.md`
- Roadmap + TODO : `docs/00_product/ROADMAP.md`
- Backend : `docs/20_backend/BACKEND.md`
- APIs : `docs/20_backend/API.md`
- Frontend (repo separe) : `Xcannes-/README.md`

## Notes
- `services/newsFeedService.js` : collecte RSS (lance par defaut dans `ecosystem.config.js`; desactiver si `/news` n'est pas utilise).
