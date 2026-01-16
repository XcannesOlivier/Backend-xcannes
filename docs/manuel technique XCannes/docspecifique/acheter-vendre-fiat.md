# Passerelle fiat (Acheter / Vendre)      (fait le 15/01)

## Objectif
- Acheter ou vendre des cryptos via une passerelle fiat (MoonPay).

## Ou la trouver
- Bouton "Acheter/Vendre" dans le wallet et le mini-wallet DEX.

## Parcours utilisateur
1. L'utilisateur choisit "Acheter" ou "Vendre".
2. Il selectionne la crypto (RLUSD ou XRP).
3. Il choisit la devise fiat et le montant.
4. XCANNES affiche les conditions et lance le flux MoonPay.

## Champs et options
- Direction: Fiat -> Crypto ou Crypto -> Fiat.
- Crypto selectionnee.
- Devise fiat (liste officielle MoonPay, USD par defaut).
- Aucun bouton predefini du type "Buy with USD" / "Acheter RLUSD": la selection se fait via la liste officielle MoonPay.
- Montant.
- Portefeuille de destination.

## Validation et securite
- Validation explicite requise avant lancement du flux.
- En mode demo: aucune redirection, action simulee.
- KYC delegue a MoonPay lors de l'ouverture du widget (pas de blocage backend a la generation d'URL).
- Webhook MoonPay: signature verifiee via `MOONPAY_WEBHOOK_SECRET` (demarrage refuse si absente).
- Webhook public: signature obligatoire, requetes invalides refusees.
- Generation d'URL buy/sell et transactions utilisateur: authentification XUMM requise, `walletAddress` doit correspondre au wallet signe.
- Verification XUMM via `XUMM_CHECK_URL` (endpoint `/xumm/check` du backend).
- `xummUuid` requis pour `/buy/generate-url` et `/sell/generate-url` (header `xumm-uuid` ou body `xummUuid`).
- Endpoints admin (`/api/webhook/logs`, `/api/webhook/retry`): acces admin uniquement via `MOONPAY_ADMIN_TOKEN`, jamais via auth XUMM.
- Logs webhook: payload minimal sans headers HTTP complets, conservation d'un `externalTransactionId` pour correlation.
- Widget MoonPay: validation stricte de l'origine (https + domaine `*.moonpay.com`) pour eviter les faux evenements.

## Resultat observable
- Achat: URL widget MoonPay renvoyee (champ `url`) et widget charge.
- Achat: credits en crypto.
- Vente: conversion vers fiat initiee.

## Regles et contraintes
- Minimum produit: 5 USD (achat), minimum effectif selon MoonPay (devise, pays, moyen de paiement).
- Vente: minimum effectif selon MoonPay (devise, pays, moyen de paiement).
- Transparence des taux et frais.
- `baseCurrencyCode` et `quoteCurrencyCode` toujours transmis explicitement au backend (pas de fallback implicite).
- MoonPay est la source de verite pour devises supportees, minima effectifs et contraintes achat/vente.

## Modele BUY vs SELL (normalisation)
- BUY (fiat -> crypto): `baseCurrency` = fiat, `quoteCurrency` = crypto.
- BUY montants: `baseCurrencyAmount` = fiat sortante, `quoteCurrencyAmount` = crypto entrante.
- SELL (crypto -> fiat): `baseCurrency` = crypto, `quoteCurrency` = fiat.
- SELL montants: `baseCurrencyAmount` = crypto sortante, `quoteCurrencyAmount` = fiat entrante.
- BUY (montant crypto): `quoteCurrencyAmount` est transmis au backend pour pre-remplir le widget MoonPay.
- Les transactions sont normalisees via `normalizeBuyTransaction()` / `normalizeSellTransaction()` avec garde-fous anti-inversion.
- Tests unitaires MoonPay: normalisation BUY/SELL et garde-fous anti-inversion.

## Erreurs et messages
- Montant minimum non atteint.
- Devise fiat non supportee selon region.
