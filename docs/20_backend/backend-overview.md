# Backend — vue d’ensemble (index)

> **Status:** AS‑IS (source de vérité)  
> **Last Reviewed:** 2026-01-04

Ce fichier sert d’index. La doc backend a été découpée en pages courtes.

## À lire en priorité

- Système (services/ports) : `docs/10_architecture/SYSTEM_OVERVIEW.md`
- Services (rôle par process) : `docs/20_backend/SERVICES.md`
- Données (MongoDB + Redis) : `docs/20_backend/DATABASE.md`
- API REST (3001) : `docs/20_backend/API_PUBLIC.md`
- Market Data API (3003) : `docs/20_backend/MARKET_DATA_API.md`
- WebSocket (3002) : `docs/20_backend/WEBSOCKET.md`
- Scripts (env/config/backfills/monitoring) : `docs/20_backend/SCRIPTS.md`

## Notes d’exploitation

- Process manager : `ecosystem.config.js` (PM2)
- Vérifs env : `npm run check:env` (implémentation : `scripts/checkEnv.js`)
- Config paires : `config/settings.json` (+ modèle : `config/settings.example.json`)
- Flux Pyth : `config/pythFeeds.json` (IDs dans les env `PYTH_FEED_*`)

## Intégrations

- MoonPay : `docs/40_integrations/moonpay/MOONPAY_INTEGRATION.md` (+ service : `moonpay-service/server.js`)
