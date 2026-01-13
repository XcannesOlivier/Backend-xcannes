# XCANNES DEX — `xcannes-dex`

Backend/services XRPL (orderbooks, trades, candles, Market Data API, WebSocket), API REST, intégration XUMM et service MoonPay.

## Démarrage rapide
- Config : copier `.env.example` → `.env` puis compléter les variables.
- Vérifs : `npm run check:env` et `npm run validate:config`
- Lancer via PM2 : `npm run start` (ou `pm2 start ecosystem.config.js`)

## PM2 / “source de vérité”
- La configuration des process gérés ici est dans `ecosystem.config.js`.
- Le frontend Next.js est dans `Xcannes-/` (repo Git séparé, ignoré par ce repo).
- Un process `xcs-market-maker` peut exister dans l’environnement mais ne provient pas de ce repo : documenter son origine/déploiement côté infra.

## Documentation
- Index docs : `docs/README.md`
- Statuts docs : `docs/STATUS.md`
- Produit (état actuel) : `docs/00_product/PRODUCT_OVERVIEW.md`
- Fonctions (checklist) : `docs/00_product/FEATURES.md`
- Roadmap / vision : `docs/00_product/ROADMAP.md`
- Backend : `docs/20_backend/backend-overview.md`
- Architecture : `docs/10_architecture/NOTES_FONCTIONNEMENT.md`, `docs/10_architecture/PROJECT_STRUCTURE.md`
- Frontend (repo séparé) : `Xcannes-/docs/README.md`
- MoonPay (AS‑IS) : `docs/40_integrations/moonpay/MOONPAY_INTEGRATION.md` (+ service : `moonpay-service/README.md`)
- Operations : `docs/90_operations/EOD_SUMMARY_FORMAT.md`

> Note : la documentation est centralisée dans `docs/`.

## Notes “candidats”
- `services/lightweightTickerService.js` : service optionnel/expérimental (non lancé par défaut dans `ecosystem.config.js`).
- `services/newsFeedService.js` : collecte RSS (lancé par défaut dans `ecosystem.config.js`; désactiver si `/news` n’est pas utilisé).
