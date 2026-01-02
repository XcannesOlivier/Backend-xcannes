# XCANNES DEX — `xcannes-dex`

Backend/services XRPL (orderbooks, trades, candles, Market Data API, WebSocket), API REST, intégrations (XUMM, Stripe) et service MoonPay.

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
- Spec produit : `docs/00_product/READMEULTIME.md`
- Backend : `docs/20_backend/backend-overview.md`
- Architecture : `docs/10_architecture/NOTES_FONCTIONNEMENT.md`, `docs/10_architecture/PROJECT_STRUCTURE.md`
- Frontend : `docs/30_frontend/live-data-components.md`, `docs/30_frontend/xrpl-candle-chart-analysis.md`
- Wallet : `docs/30_frontend/wallet/WALLET_STRUCTURE_ANALYSIS.md`, `docs/30_frontend/wallet/WALLET_MOBILE_IMPROVEMENTS.md`, `docs/30_frontend/wallet/WALLET_STATEMENT_MOBILE_FIX.md`, `docs/30_frontend/wallet/WALLET_COMPLETE_CLARIFICATION.md`, `docs/30_frontend/wallet/BANK_STATEMENT_FEATURE.md`
- MoonPay : `docs/40_integrations/moonpay/MOONPAY_INTEGRATION.md`, `docs/40_integrations/moonpay/MOONPAY_SANDBOX_SETUP.md`, `docs/40_integrations/moonpay/MOONPAY_INSTALLATION_COMPLETE.md`, `docs/40_integrations/moonpay/QUICKSTART_MOONPAY.md`, `docs/40_integrations/moonpay/MOONPAY_FIAT_COVERAGE.md`, `moonpay-service/README.md`
- Operations : `docs/90_operations/EOD_SUMMARY_FORMAT.md`
- Business : `docs/00_product/businessmodel.md`

> Compat : les anciens chemins `.md` à la racine existent encore sous forme de stubs (redirigent vers `docs/…`) pour éviter de casser les liens historiques.

## Notes “candidats”
- `services/lightweightTickerService.js` : service optionnel/expérimental (non lancé par défaut dans `ecosystem.config.js`).
- `services/newsFeedService.js` : collecte RSS (recommandé en tâche de fond si `/news` doit rester alimenté).
