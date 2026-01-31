# XCANNES - Contexte

XCANNES est un compte multi-devises non custodial base sur le XRP Ledger (XRPL).
Le produit permet de voir, payer, recevoir, convertir, acheter/vendre (via partenaire) et suivre les marches.
Le projet regroupe un backend XRPL/market data, un frontend web (Next.js), et un service MoonPay separe.

## Promesse / valeur
- Payez local. Gardez la valeur.
- Une interface unique pour soldes, paiements et conversions multi-devises.
- Taux et frais visibles avant validation.

## Pour qui
- Particuliers qui gerent plusieurs devises ou actifs.
- Pros/partenaires qui envoient, recoivent ou suivent des montants multi-devises.

## Usage principal
- Connecter un wallet XRPL et visualiser ses soldes.
- Activer le wallet XRPL (reserve XRP) via XUMM, avec option 1.40 XRP pour couvrir l activation + RLUSD/XCS.
- Activer des lignes de compte locales avec solde dans la devise de cette ligne; la balance globale du wallet reste affichee en USD (RLUSD).
- Envoyer, recevoir et convertir avec validation utilisateur.
- Suivre les marches et l historique des operations.
- Creer des demandes de paiement sur la ligne de compte souhaitee (QR ou code de paiement (copier/coller)).
- Acheter/vendre via partenaire fiat (MoonPay) selon disponibilite.
- Mode demo pour decouvrir sans transactions reelles.

## Concepts cle
- Non custodial: l utilisateur garde le controle des fonds et signe chaque action.
- XRPL est la source de verite des soldes et des transactions on-chain.
- RLUSD est la reference de valeur; les devises locales sont des allocations RLUSD.
- XRP requiert une reserve d activation; option 1.40 XRP possible pour couvrir activation + trustlines RLUSD/XCS.
- Trustlines XRPL pour RLUSD/XCS et autres actifs on-chain.
- Nom du wallet et gestion des lignes (activation/suppression) traces on-chain via paiement RLUSD + memo.
- Conversions internes: debit/credit des allocations RLUSD + paiement du spread avec memo (trace XRPL + organisation du wallet XCANNES).

## Objectif
- Donner une interface unique pour soldes multi-devises et activites.
- Rendre les conversions et paiements simples a verifier et a executer.

## Perimetre
- Web app Next.js (site public, Wallet, DEX, Markets, Pay).
- Backend Node: API REST, WebSocket temps reel, market data API, workers XRPL.
- Service MoonPay separe pour achat/vente fiat.

## Architecture
- Voir `docs/06_architecture.md` pour services, donnees, dependances et ports.

## Parcours fonctionnels (wallet)
- Connexion via Xumm/Xaman (QR/deeplink) + session wallet.
- Activation wallet (XRP): modale "Obtenir XRP" avec 3 choix
  - Envoyer depuis un autre wallet (XUMM).
  - Demander a un tiers (QR XUMM + code de transaction + partage).
  - Acheter via partenaire (MoonPay, XRP pre-rempli).
  - Option "1.40 XRP" pour couvrir activation + RLUSD/XCS.
- Lignes XRPL (trustlines) et lignes de compte locales (allocations RLUSD).
- Activation d une ligne de compte via transaction de frais; la ligne apparait apres validation.
- Conversion: signature Xumm, paiement spread RLUSD, refresh lignes apres signature.
- Demande de paiement: selection d une devise/ligne cible, montant, note utilisateur optionnelle; libelle/nom du beneficiaire possible dans la demande (off-chain, QR/code, pour l UX); memo technique payreq ajoute lors des paiements RLUSD (sans le libelle); partage par QR ou code de paiement (copier/coller).
- Envoi manuel (ligne de compte locale): choix d une ligne active, devise et montant; paiement RLUSD on-chain + memo XCANNES (origin=manual) pour crediter la bonne ligne chez le receveur (si la ligne n existe pas, credit en RLUSD); si un spread FX s applique, 2 transactions RLUSD (frais puis paiement).
- Paiement d une demande (payreq): scan ou collage d un code; le wallet pre-remplit devise/montant; le libelle/nom du beneficiaire s affiche si fourni (off-chain). Si la devise demandee n est pas active, l app peut proposer une devise alternative ou le pool RLUSD; conversion interne; spread possible selon categorie; paiement RLUSD + memo (sans libelle). Le beneficiaire recoit la devise demandee; 2 transactions RLUSD si spread.
- Recevoir: paiements XRPL; pour une demande payreq, le payeur passe par le code/QR dans le wallet (schema `xcannes-payreq-v1`); le memo technique ne contient pas le libelle.
- Releves globaux et par devise via endpoints `wallet/statement` + `wallet/xrpl/payments`.

## DEX / marches
- DEX UI (chart + ticker) pour paires XRPL.
- Endpoints `/dex/orders` (preview/create/confirm) dans l API.
- Market pages globales avec paires FX + crypto et widgets en temps reel.

## Hors perimetre
- Conservation des fonds ou des cles privees.
- Conseils d investissement.
- Mobile natif (prevu mais pas prioritaire ici).

## Sources
- `BRIQUES_PROJET.md`
- `COMPREHENSION_OFFRE_CLIENTS.md`
- `parcourswallet.md`
- `docs/05_wallet_parcours_map.md`
- Code: `services/`, `Xcannes-/`, `moonpay-service/`
