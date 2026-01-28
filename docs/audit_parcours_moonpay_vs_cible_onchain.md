# Audit MoonPay - parcours actuel vs cible

Ce document resume le parcours MoonPay tel qu il est implemente dans le code, puis le parcours cible decrit par l approche on-chain. Il liste aussi les ecarts et decisions a trancher.

Explication simple (sans jargon)
Ce texte explique que, pour l instant, on suit les achats et ventes grace a MoonPay lui-meme (sa fenetre et ses notifications). Il dit aussi que l objectif est de pouvoir reconnaitre ces achats et ventes directement en regardant l historique des mouvements du wallet, sans garder une base de donnees a cote. Pour y arriver, il faut ajouter un signe distinctif sur les achats, un message clair sur les ventes, et decider si on continue a enregistrer les transactions MoonPay dans la base ou pas.

## Parcours MoonPay (implemente aujourd hui)
1) L utilisateur ouvre l action "cash" depuis le dashboard wallet.
2) La modal "Fiat Gateway" s ouvre avec les onglets Buy / Sell.
3) L UI charge la liste des devises fiat:
   - GET /api/moonpay/fiat-currencies (Next.js)
   - proxy vers moonpay-service /api/fiat-currencies
   - moonpay-service appelle l API MoonPay et renvoie les devises fiat.
4) Quand l utilisateur confirme:
   - L UI demande une signature XUMM (TransactionType: SignIn) pour obtenir un uuid.
     Note: si le wallet est deja active, il faudra prevoir comment gerer ce point
     (ex: reutiliser une session valide, ou demander la signature uniquement si necessaire).
   - L UI appelle POST /api/moonpay/generate-buy-url ou /api/moonpay/generate-sell-url avec xummUuid.
5) Le proxy Next.js appelle moonpay-service:
   - middleware requireXummAuth verifie la signature via XUMM_CHECK_URL.
   - moonpay-service genere une URL widget MoonPay signee.
6) L UI charge l iframe MoonPay et ecoute les events postMessage:
   - transaction_completed -> success
   - transaction_failed -> error
   - close -> fermeture.
7) Les webhooks MoonPay arrivent sur moonpay-service (phase actuelle):
   - verification de signature
   - normalisation
   - stockage en MongoDB (MoonPayTransaction + WebhookLog).
   Evolution cible: remplacer ce stockage par la lecture on-chain
   (memo pour la vente, DestinationTag pour l achat), donc plus de MongoDB.
8) Mode demo:
   - pas de redirection MoonPay, l UI simule un succes.

## Parcours MoonPay (cible on-chain)
Objectif: identifier les flux MoonPay uniquement via XRPL (pas de DB locale).

BUY (fiat -> crypto)
- A la creation de l URL MoonPay, passer walletAddressTag = MOONPAY_TAG (tag fixe).
- Replay on-chain: tx receive + currency RLUSD + DestinationTag == MOONPAY_TAG.
- Classification: "MoonPay BUY".

SELL (crypto -> fiat)
- La transaction sortante doit porter un memo explicite:
  { xcannes: "moonpay", schema: "xcannes-moonpay-v1", v: 1, side: "sell", provider: "moonpay" }
- Replay on-chain: tx send + memo moonpay.
- Classification: "MoonPay SELL".

## Ecarts / risques constates
1) Tracabilite on-chain non implemente:
   - pas de walletAddressTag lors du BUY
   - pas de memo moonpay lors du SELL.
2) Stockage:
   - la cible est "pas de DB": pas de stockage en MongoDB pour MoonPay.
3) Documentation MoonPay:
   - moonpay-service/README.md pointe vers docs/40_integrations/moonpay/MOONPAY_INTEGRATION.md
     qui n existe pas dans ce repo; a creer plus tard.
4) Dependances implicites:
   - XUMM_CHECK_URL est obligatoire pour generer les URLs (sinon 503).
5) Vente via lignes de devise locales:
   - pas besoin de convertir la ligne en RLUSD avant le widget: le montant RLUSD
     est deja connu car la devise de cette ligne est backee par RLUSD.
   - la transaction d envoi vers le wallet MoonPay doit inclure un memo
     avec la ligne de compte utilisee + le montant, pour une trace on-chain.

## Decisions a trancher
1) Source de verite:
   - decision prise: on-chain only (docs/moteur_onchain_memos_replay.md)
2) Tracabilite on-chain:
   - ajouter walletAddressTag (BUY)
   - ajouter memo moonpay (SELL)
   - definir ou injecter ces champs (front vs service).
3) Vente de devises locales:
   - aucune transaction de conversion n est obligatoire pour cette manipulation
     donc aucun frais de conversion.
   - la transaction finale vers MoonPay inclura un memo de mise a jour
     (suivi) pour la ligne de compte utilisee.
4) Vente de cryptos:
   - la vente aux cryptos XRPL standard (XRP, RLUSD).

## Fichiers consultes (principaux)
- docs/00_context.md
- docs/06_architecture.md
- docs/moteur_onchain_memos_replay.md
- docs/COMPREHENSION_OFFRE_CLIENTS.md
- moonpay-service/*
- Xcannes-/src/components/wallet/modals/*
- Xcannes-/src/pages/api/moonpay/*
