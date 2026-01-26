# Etat actuel

## Ce qui existe
- Backend Node avec services XRPL, market data, websocket, API.
- Feeds de prix Pyth + FX Fawaz; generateurs de chandeliers et stats.
- Frontend Next.js: wallet, dex/markets, composants UI.
- Service MoonPay separe (moonpay-service).
- Scripts manuels + smoke tests; monitoring basique.
- Docs metier: `COMPREHENSION_OFFRE_CLIENTS.md` et `parcourswallet.md`.
- Mapping technique: `BRIQUES_PROJET.md`.

## Ce qui manque ou reste flou
- Liste officielle des devises locales supportees.
- Conditions par pays pour achat/vente fiat (MoonPay).
- Perimetre exact mobile vs web.
- Regles KYC par pays/partenaire.
- Definition de Done claire pour le MVP wallet + marche.

## Risques / points d attention
- Donnees FX temps reel indisponibles le weekend (fallback EOD).
- Complexite des flux on-chain (trustlines, memos, signatures).
- Couverture de tests faible (surtout e2e).
