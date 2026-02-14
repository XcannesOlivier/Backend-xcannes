# PRODUCT

## Meta
- Type: Document central
- Statut: Reference
- Derniere mise a jour: 2026-01-31

## Terminologie
- Xaman (XUMM): application de signature utilisee par le wallet.
- XRPL: XRP Ledger.
- RLUSD: stablecoin de reference et unite de valeur.

## Contexte et perimetre
XCANNES est un compte multi-devises non custodial base sur le XRP Ledger (XRPL).
Le produit permet de voir, payer, recevoir, convertir, acheter/vendre (via partenaire) et suivre les marches.
Le projet regroupe un backend XRPL/market data, un frontend web (Next.js), et un service MoonPay separe.

### Promesse / valeur
- Payez local. Gardez la valeur.
- Une interface unique pour soldes, paiements et conversions multi-devises.
- Taux et frais visibles avant validation.

### Pour qui
- Particuliers qui gerent plusieurs devises ou actifs.
- Pros/partenaires qui envoient, recoivent ou suivent des montants multi-devises.

### Usage principal
- Connecter un wallet XRPL et visualiser ses soldes.
- Activer le wallet XRPL (reserve XRP) via Xaman (XUMM), avec option 1.40 XRP pour couvrir l activation + RLUSD/XCS.
- Activer des lignes de compte locales avec solde dans la devise de cette ligne; la balance globale du wallet reste affichee en USD (RLUSD).
- Envoyer, recevoir et convertir avec validation utilisateur.
- Suivre les marches et l historique des operations.
- Creer des demandes de paiement sur la ligne de compte souhaitee (QR ou code de paiement (copier/coller)).
- Acheter/vendre via partenaire fiat (MoonPay) selon disponibilite.
- Mode demo pour decouvrir sans transactions reelles.

### Concepts cle
- Non custodial: l utilisateur garde le controle des fonds et signe chaque action.
- XRPL est la source de verite des soldes et des transactions on-chain.
- RLUSD est la reference de valeur; les devises locales sont des allocations RLUSD.
- XRP requiert une reserve d activation; option 1.40 XRP possible pour couvrir activation + trustlines RLUSD/XCS.
- Trustlines XRPL pour RLUSD/XCS et autres actifs on-chain.
- Nom du wallet et gestion des lignes (activation/suppression) traces on-chain via paiement RLUSD + memo.
- Conversions internes: debit/credit des allocations RLUSD + paiement des frais (1 %) avec memo (trace XRPL + organisation du wallet XCANNES).

### Objectif
- Donner une interface unique pour soldes multi-devises et activites.
- Rendre les conversions et paiements simples a verifier et a executer.

### Perimetre
- Web app Next.js (site public, Wallet, DEX, Markets, Pay).
- Backend Node: API REST, WebSocket temps reel, market data API, workers XRPL.
- Service MoonPay separe pour achat/vente fiat.

### Architecture
- Voir `docs/MARKET.md` pour la cartographie marche, et `docs/WALLET.md` pour le wallet.

### Parcours fonctionnels (wallet)
- Connexion via Xaman (XUMM) (QR/deeplink) + session wallet.
- Activation wallet (XRP): modale "Obtenir XRP" avec 3 choix
  - Envoyer depuis un autre wallet (Xaman).
  - Demander a un tiers (QR Xaman + code de transaction + partage).
  - Acheter via partenaire (MoonPay, XRP pre-rempli).
  - Option "1.40 XRP" pour couvrir activation + RLUSD/XCS.
- Lignes XRPL (trustlines) et lignes de compte locales (allocations RLUSD).
- Activation d une ligne de compte via transaction de frais; la ligne apparait apres validation.
- Conversion: signature Xaman, paiement des frais (1 %) en RLUSD, refresh lignes apres signature.
- Demande de paiement: selection d une devise/ligne cible, montant, note utilisateur optionnelle; libelle/nom du beneficiaire possible dans la demande (off-chain, QR/code, pour l UX); memo technique payreq ajoute lors des paiements RLUSD (sans le libelle); partage par QR ou code de paiement (copier/coller).
- Envoi manuel (ligne de compte locale): choix d une ligne active, devise et montant; paiement RLUSD on-chain + memo XCANNES (origin=manual) pour crediter la bonne ligne chez le receveur (si la ligne n existe pas, credit en RLUSD); si une conversion est necessaire, des frais de conversion fixes (1 %) s appliquent.
- Paiement d une demande (payreq): scan ou collage d un code; le wallet pre-remplit devise/montant; le libelle/nom du beneficiaire s affiche si fourni (off-chain). Si la devise demandee n est pas active (ou solde insuffisant), l app peut proposer une devise alternative ou le pool RLUSD; conversion interne avec frais fixes (1 %). Dans ce cas, 2 transactions RLUSD sont creees: frais de conversion vers le wallet XCANNES, puis paiement au beneficiaire. Le beneficiaire recoit la devise demandee.
- Recevoir: paiements XRPL; pour une demande payreq, le payeur passe par le code/QR dans le wallet (schema `xcannes-payreq-v1`); le memo technique ne contient pas le libelle.
- Releves globaux et par devise via endpoints `wallet/statement` + `wallet/xrpl/payments`.

### DEX / marches
- DEX UI (chart + ticker) pour paires XRPL.
- Endpoints `/dex/orders` (preview/create/confirm) dans l API.
- Market pages globales avec paires FX + crypto et widgets en temps reel.

### Hors perimetre
- Conservation des fonds ou des cles privees.
- Conseils d investissement.
- Mobile natif (prevu mais pas prioritaire ici).

### Sources
- `docs/WALLET.md`
- `docs/INTEGRATIONS.md`
- Code: `services/`, `Xcannes-/`, `moonpay-service/`

## Offre client (sans jargon)
Ce document est ma comprehension apres lecture de la documentation et du code du projet. Il sert de base de travail pour correction ou amelioration.

### Resume simple
XCANNES est un compte multi-devises qui permet de voir, payer, recevoir, convertir et conserver de la valeur dans plusieurs monnaies, avec des operations rapides et un cout reduit. L utilisateur garde le controle de ses fonds et valide chaque action.

### Pour qui
- Particuliers qui veulent gerer plusieurs devises ou actifs au meme endroit.
- Entreprises et partenaires qui ont besoin de payer, recevoir ou suivre des montants dans plusieurs monnaies.

### Problemes resolus
- Regrouper ses soldes et leur valeur totale dans une seule interface.
- Envoyer ou recevoir de l argent rapidement, y compris a l international.
- Convertir facilement entre monnaies locales sans se perdre dans les taux.
- Eviter les allers-retours entre plusieurs applications ou comptes.

### Positionnement et messages du site
- Slogan principal: "Payez local. Gardez la valeur."
- Promesse: "Payez, recevez et convertissez dans 160+ devises — rapide, securise, economique."
- Appels a l action: "Ouvrir le wallet" et "Voir les marches".
- Focus valeur: "Un pouvoir d achat stable, dans n importe quel pays. Protegez ce que vous mettez de cote."
- Tagline secondaire: "Votre argent. Partout. Intact."
- Rapidite: paiement et conversion en <= 3 s.
- Securite: chaque transaction est validee sous le controle exclusif de l utilisateur.
- Economie: frais optimises, conversion affichee avant confirmation.
- Positionnement: "Une interface de compte multi-devises. Les essentiels, au quotidien."
- Demo: demo interactive sans transaction reelle, avec reinitialisation, comparaison Wallet A/B, donnees fictives.
- Parcours mis en avant: "Payer / Envoyer", "Recevoir / Demander", "Conversion", "Acheter / Vendre", "Lignes de devises", "Releves d operation", "Configuration".
- Acces fiat: achat et vente selon disponibilite du pays.
- Lignes de devises: activer et gerer des devises locales en quelques etapes.

### Elements de confiance et contact (site)
- Mention: "Propulse par le XRP Ledger" et "Cree pour simplifier le Web3".
- Liens footer: Markets, Livre blanc, Informations legales.
- Contact: contact@xcannes.com.
- Mention societaire: XCANNES LLC (Delaware, Etats-Unis) et numero d enregistrement 10157026.

### Ce que le client peut faire
- Se connecter a un portefeuille existant (QR ou lien) et voir ses soldes.
- Activer des devises locales.
- Envoyer et recevoir des paiements (adresse ou QR), y compris des demandes de paiement.
- Payer une demande meme si la devise demandee n est pas active, via une devise alternative ou le pool RLUSD, avec conversion automatique.
- Convertir une devise vers une autre avec taux et frais affiches avant validation.
- Acheter ou vendre via un partenaire de paiement carte ou banque, selon disponibilite.
- Suivre un historique detaille des operations (date, montant, devise, contrepartie) et des releves par devise ou globalement.
- Consulter des prix de marche et des graphiques pour les actifs pris en charge.
- Utiliser un mode demo pour decouvrir l experience sans connecter de portefeuille.

### Fonctionnement general (sans jargon)
- XCANNES ne garde pas l argent du client: le client reste proprietaire de ses fonds.
- L application se connecte a un portefeuille externe et demande une validation pour chaque action.
- Wallet non custodial sur XRPL + UX-ledger: actifs XRPL on-chain et lignes locales (allocations RLUSD).
- La valeur locale represente l allocation RLUSD; les montants locaux sont indicatifs et varient avec le taux de change.
- Les montants sont presentes dans la devise choisie, avec la valeur de reference en plus petit.
- Les conversions et paiements affichent les taux et les frais avant confirmation.
- Info "Gardez la valeur": reference USD (RLUSD) stable; conversion possible a tout moment; l affichage local varie, la reference reste RLUSD.
- Info "Pourquoi c est rapide": reseau XRP Ledger (XRP), validation via Xaman, confirmations rapides sans delais bancaires; engagement < 3 s en conditions normales, congestion rare possible.

### Securite et validation (site)
- S appuie sur Xaman pour valider les transactions, solution utilisee par des centaines de milliers d utilisateurs.
- Validation sur l appareil (empreinte/Face ID) et confirmation manuelle pour chaque transaction.
- Transactions XRPL natives: validation on-chain, sans intermediaire.
- Controle utilisateur: fonds sous votre controle, aucune action sans accord; ni XCANNES ni Xaman n accedent a vos fonds ou n agissent a votre place.
- Systeme non-custodial reconnu; l utilisateur conserve le controle, la plateforme n intervient pas dans la validation.
- Compatibilite reglementaire mise en avant (ex. MiCA en Europe, Etats-Unis): pas de conservation de fonds, pas de gestion des cles par la plateforme, validation explicite par l utilisateur; Xaman est un logiciel de validation, pas un intermediaire financier.
- Role de XCANNES: initier des paiements et conversions, afficher les soldes et operations, guider l utilisateur.
- Resume affiche: vous gardez le controle de vos fonds, chaque transaction est validee manuellement, Xaman est reconnu, XCANNES ne detient ni fonds ni cles.

### Frais, taux et conversions (infos & frais, peut evoluer)
- Les couts sont affiches avant confirmation.
- Frais reseau XRPL sur chaque transaction on-chain (ex: Payment, TrustSet).
- XCANNES ne preleve pas de frais separes: le cout est un frais de conversion fixe.
- Frais de conversion: 1 % quelle que soit la devise.
- Conversions FX et paiements avec conversion: 1 % preleve en RLUSD et envoye on-chain vers un wallet XCANNES.
- Activation d une nouvelle devise: paiement unique en rlusd (1 rlusd), paye on-chain sur le wallet de l'entreprise xcannes.
- Validation: si une demande de paiement est reglee dans une devise non detenue (ou solde insuffisant), 2 signatures peuvent etre demandees (frais de conversion vers XCANNES puis paiement principal).
- Sources de taux: Pyth quand disponible, sinon FX EOD (1x/jour); le weekend, les prix temps reel peuvent ne pas etre disponibles.
- XRPL est la source de verite des soldes; allocations totales <= RLUSD on-chain; montants locaux indicatifs, reference RLUSD.
- Objectif: envoyer ou recevoir un montant exact dans la devise du destinataire.

### Ce que XCANNES ne fait pas
- Ne detient pas les fonds des utilisateurs.
- Ne donne pas de conseils d investissement.
- Ne garantit pas de gains.

### Parcours et ecrans (UI)

#### Wallet - connexion
- Bouton "Connecter le wallet" lance la connexion via Xaman (XUMM).
- Si Xaman n est pas detecte (desktop), une fenetre apparait avec un qrcode de connexion ou un bouton de connexion a Xaman.

#### Wallet - tableau de bord connecte
- Vue solde global en USD avec bouton "Voir le releve".
- Indication "Stablecoin USD reglemente (details)".
- Carte wallet avec adresse, actions rapides (Envoyer, Recevoir, Convertir, Acheter/Vendre).
- Edition du nom obligatoire du wallet (champ + valider/annuler).
- Liste des soldes par devise avec acces "Gerer les lignes".
- Statut "XRPL connected", bouton "Infos & frais", mention "Securise via Xaman (XUMM)".
- Bouton "Deconnecter".

#### Wallet - payer / envoyer
- Ces ecrans font partie des fonctions du wallet (demo possible).
- "Envoyer des actifs" en mode demo avec choix entre "Payer une demande" et "Envoi manuel".
- Envoi manuel: choix de l actif, montant, adresse de destination (XRPL), puis envoi.
- Payer une demande: scan d un code QR ou chargement d une image QR; champ pour coller un code de paiement (xcannes-payreq... / JSON), puis "Charger la demande".
- La demande peut afficher un libellé/nom du bénéficiaire (off-chain) pour l UX, sans l écrire dans le mémo on-chain.
- Si la devise demandee n est pas disponible, l app propose une devise alternative ou le pool RLUSD et affiche un "montant calculé" dans la devise payeur.
- Messages associes: payer ou envoyer en quelques secondes, validation explicite avant chaque transaction, QR et demandes integrees pour aller plus vite.

#### Wallet - recevoir / demander
- "Recevoir des actifs" en mode demo avec deux onglets: "Recevoir" et "Demande de paiement".
- Recevoir: partage d une adresse XRPL via QR code et bouton "Copier l adresse".
- Demande de paiement: creation d une demande avec montant, devise, memo optionnel (sauf la partie memo creer par xcannes en interne obligatoire).
- Optionnel: libellé/nom du bénéficiaire inclus dans la demande (QR/code), uniquement pour l UX, pas pour le mémo on-chain.
- Envoi de la demande "Code QR" ou "code de demande" possible via mail, message, sms...
- QR et code de paiement generes pour etre partages et scannes par le payeur.
- Messages associes: creer une demande en un clic, partage rapide via QR ou code de paiement.

#### Wallet - convertir / lignes de devises
- "Convertir des actifs" en mode demo avec onglets "Convertir" et "Lignes de devises".
- Convertir: choix devise de base et devise de cotation, affichage des soldes, saisie du montant, estimation du montant recu, bouton "Convertir".
- Lignes de devises: liste des devises disponibles avec recherche, activation d une devise via "Activer la ligne de devise".
- Frais d activation indiques: paiement unique en RLUSD (exemple affiche: 1 RLUSD).
- Gestion des lignes actives: liste des devises actives avec action "Supprimer" et confirmation.

#### Wallet - passerelle fiat
- "Passerelle fiat" en mode demo avec deux onglets: "+ Acheter" (fiat -> crypto) et " -- Vendre " (crypto -> fiat).
- Achat: choix d une crypto (ex. RLUSD stablecoin), selection de la devise fiat de paiement en fonction des devises fiat disponibles sur la liste officiel de moonpay.
- Vente: choix de la crypto a vendre, ligne de compte inclus (eur, peso, yuan...), montant, devise fiat de reception en fonction de la liste de devises officielle disponible de moonpay, wallet source, bouton "Simuler la vente".
- Messages demo: pas de redirection MoonPay, achat/vente simules; minimums dependants de MoonPay (devise, pays, mode de paiement).

#### Wallet - releves globaux
- "Releve global" en mode demo et mode production avec periode selectionnable (mois/annee).
- Affichage des actifs par devise avec type, solde, valeur USD, et action "Voir le releve".
- Tri disponible (par solde, par nom).
- Resume des actifs totaux (valeur USD et nombre de devises).
- Actions: Exporter en PDF, Export CSV, et Imprimer(imprimer seulement sur desktop).
- Mention preview: validation ledger indisponible en mode demo.

#### Wallet - releve par actif
- Exemple "XRP Releve" en mode demo et mode production, avec periode selectionnable.
- Onglets de filtres: Tous, Credits, Debits, Conversions.
- Tableau des mouvements: date, description, montant, solde.
- Solde affiche avec equivalent USD et reserve XRPL.
- Actions: Exporter en PDF, Export CSV, Imprimer, bouton "Details".
- Mention preview: validation ledger indisponible en mode demo.

#### Marche / DEX
- Page marché avec graphique de prix.
- Paires affichees en haut (ex. EUR/USD, XRP/RLUSD) avec variation.
- Controles du graphique (periode) et donnees de marche en temps reel.
- Mode "En direct" avec bouton "Ajouter" pour gerer les paires suivies.
- Selection de paires par categories (XRPL: XRP, XCS; Devises par region: Europe, Americas, Asia-Pacific, Other).
- Ajout de devises via formulaire: choix base/contrepartie (ex. EUR/USD), recherche par code/nom, favoris, liste par regions (Europe, Asia, Oceania, Africa).
- Bloc wallet a droite: solde, actions rapides (Envoyer, Recevoir, Convertir, Acheter/Vendre).
- Liste des devises avec soldes et acces "Gerer les lignes".
- Bouton "Connecter le wallet" pour activer les actions.

### Statut et acces
- D apres la documentation, le produit est en developpement.
- Acces ouvert, couverture mondiale, support multi-langues.
- La verification d identite n est demandee que si un partenaire l exige.

### Points a confirmer ou a preciser
- Portee exacte du mobile par rapport au web.
- Liste des devises locales prises en charge aujourd hui.
- Conditions et frais par pays pour l achat ou la vente via partenaire.
