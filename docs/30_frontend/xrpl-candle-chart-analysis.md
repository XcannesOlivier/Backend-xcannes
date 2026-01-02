# Analyse XrplCandleChartRaw

> **Status:** ACTIVE  
> **Last Reviewed:** 2026-01-01

Portée : composant unique `Xcannes-/components/XrplCandleChart/XrplCandleChartRaw.jsx` (~2 800 lignes, React client-side, Next.js). Évalue la structure, les flux de données (XRPL/Pyth/FX), la logique de chart Lightweight-Charts et la toolbar d’indicateurs.

## État actuel / refacto réalisée
- Extraction dossier dédié `Xcannes-/components/XrplCandleChart/` avec sous-composants : `ChartHeader`, `IndicatorsToolbar`, `ChartFooter`, `FxPairSelector`, `ChartCanvas`, hook `hooks/useMarketData`, helpers `indicators.js`. Barrel `index.jsx` exporte tout.
- `ChartCanvas` isole la zone graphique (status bar, crosshair custom, overlays loading/no-data, watermark mobile).
- `useMarketData` centralise fetch historique + WebSocket + FX EOD + polling stats 24h (30s), expose `candles/currentPrice/priceChange/percent24h/stats24h`, flags XRPL/external/Fawaz, `currentCandleRef`, `intervalSecondsRef`, `updateCurrentCandle`.
- Fuite du reload 1m corrigée (interval cleané).
- Crosshair/status throttlé via `requestAnimationFrame` et refs, pour éviter un setState par pixel.
- Bougie courante créée uniquement à l’arrivée d’un prix live (plus de bougie figée sur dernier close).
- `ChartFooter`/`FxPairSelector` déplacés dans le dossier chart, reexports maintenus pour compatibilité.
- `ChartFooter` consomme les `stats24h` du hook quand elles sont fournies (pas de double fetch), fallback API/WS sinon.
- Flag `NEXT_PUBLIC_DEBUG_LOGS` pour muter les logs verbeux du chart.
- Accessibilité minimale : fermeture des menus sur Escape + focus trap dans le dropdown paires.
- Fallback SSR moins “flash” : skeleton de header/toolbar/chart quand `isClient` est false.
- Script de contrôle dédié `npm run check:chart` (vérifie présence fichiers et exports).

## Points forts
- Couverture fonctionnelle riche (XRPL/Pyth/FX EOD, indicateurs Bollinger/RSI/MACD/SMA/EMA/VWAP, volume, switch candle/line).
- WebSocket centralisé via `useXcannesWS` + routing marché (`MARKET_STRUCTURE`) et hook `useMarketData` partagé.
- Garde-fous prix (validation > 0, fallback last/ask/bid) et recalage du visible range.
- UI mobile-friendly (header compact, crosshair custom, back button), overlay no-data/chargement gérés par `ChartCanvas`.

## Problèmes et risques (restants)
### Bugs / robustesse
- (logs verbeux filtrables via `NEXT_PUBLIC_DEBUG_LOGS`, à documenter côté env)

### Performance / UX
- Comportements SSR : encore perfectible, mais skeleton affiché quand `isClient` est false pour limiter le flash.
- Dropdown/accessibilité encore partielle (focus trap paires + settings, aria sur toggles indicateurs/pair-mode; reste à couvrir les autres menus).

### Maintenabilité / testabilité
- Pas de typage TS sur les contrats (candles, orderbooks, Pyth payloads).
- Peu de tests auto (indicateurs, composants, flux Live/EOD).

## Pistes d’amélioration (priorisées)
### Court terme
- Documenter l’usage de `NEXT_PUBLIC_DEBUG_LOGS` pour la verbosité.

### Moyen terme
- Revoir SSR/loading (éviter flash `isClient`).
- Accessibilité des menus (Escape, focus trap, aria).
- Reducer ou context léger pour l’état d’UI (indicateurs/tooltips/chartType) afin de réduire la prolifération des `useState`.

### Long terme
- Typage TypeScript des flux (candles, orderbooks, Pyth, FX).
- Tests unitaires indicateurs ajoutés (`tests/indicators.test.mjs` via `npm test`), resterait des tests composants (RTL/Playwright) sur toggles/modes Live/EOD.
- Sélecteurs/mémos pour réduire la surface de rendu en streaming.

## Idées de validation
- Tests unitaires des indicateurs (`indicators.js`) avec jeux de données connus.
- Tests RTL sur toolbar (toggles, Live/EOD, filtres paires) et ChartHeader.
- Profiling mobile (React Profiler/Lighthouse) sur crosshair + toggles pour mesurer le gain après throttling.
