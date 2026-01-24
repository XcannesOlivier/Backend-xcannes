# XCANNES - Ce que propose le produit aux clients (sans jargon)

Ce document est ma comprehension apres lecture de la documentation et du code du projet. Il sert de base de travail pour correction ou amelioration.

## Resume simple
XCANNES est un compte multi-devises qui permet de voir, payer, recevoir, convertir et conserver de la valeur dans plusieurs monnaies, avec des operations rapides et un cout reduit. L utilisateur garde le controle de ses fonds et valide chaque action.

## Pour qui
- Particuliers qui veulent gerer plusieurs devises ou actifs au meme endroit.
- Entreprises et partenaires qui ont besoin de payer, recevoir ou suivre des montants dans plusieurs monnaies.

## Problemes resolus
- Regrouper ses soldes et leur valeur totale dans une seule interface.
- Envoyer ou recevoir de l argent rapidement, y compris a l international.
- Convertir facilement entre monnaies locales sans se perdre dans les taux.
- Eviter les allers-retours entre plusieurs applications ou comptes.

## Positionnement et messages du site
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

## Elements de confiance et contact (site)
- Mention: "Propulse par le XRP Ledger" et "Cree pour simplifier le Web3".
- Liens footer: Markets, Livre blanc, Informations legales.
- Contact: contact@xcannes.com.
- Mention societaire: XCANNES LLC (Delaware, Etats-Unis) et numero d enregistrement 10157026.

## Ce que le client peut faire
- Se connecter a un portefeuille existant (QR ou lien) et voir ses soldes.
- Activer des devises locales et choisir la devise d affichage principale.
- Envoyer et recevoir des paiements (adresse ou QR), y compris des demandes de paiement.
- Convertir une devise vers une autre avec taux et frais affiches avant validation.
- Acheter ou vendre via un partenaire de paiement carte ou banque, selon disponibilite.
- Suivre un historique detaille des operations (date, montant, devise, contrepartie) et des releves par devise ou globalement.
- Consulter des prix de marche et des graphiques pour les actifs pris en charge.
- Utiliser un mode demo pour decouvrir l experience sans connecter de portefeuille.

## Fonctionnement general (sans jargon)
- XCANNES ne garde pas l argent du client: le client reste proprietaire de ses fonds.
- L application se connecte a un portefeuille externe et demande une validation pour chaque action.
- Wallet non custodial sur XRPL + UX-ledger: actifs XRPL on-chain et lignes locales (allocations RLUSD).
- La valeur locale represente l allocation RLUSD; les montants locaux sont indicatifs et varient avec le taux de change.
- Les montants sont presentes dans la devise choisie, avec la valeur de reference en plus petit.
- Les conversions et paiements affichent les taux et les frais avant confirmation.
- Info "Gardez la valeur": reference USD (RLUSD) stable; conversion possible a tout moment; l affichage local varie, la reference reste RLUSD.
- Info "Pourquoi c est rapide": reseau XRP Ledger (XRP), validation via Xaman, confirmations rapides sans delais bancaires; engagement < 3 s en conditions normales, congestion rare possible.

## Securite et validation (site)
- S appuie sur Xaman pour valider les transactions, solution utilisee par des centaines de milliers d utilisateurs.
- Validation sur l appareil (empreinte/Face ID) et confirmation manuelle pour chaque transaction.
- Transactions XRPL natives: validation on-chain, sans intermediaire.
- Controle utilisateur: fonds sous votre controle, aucune action sans accord; ni XCANNES ni Xaman n accedent a vos fonds ou n agissent a votre place.
- Systeme non-custodial reconnu; l utilisateur conserve le controle, la plateforme n intervient pas dans la validation.
- Compatibilite reglementaire mise en avant (ex. MiCA en Europe, Etats-Unis): pas de conservation de fonds, pas de gestion des cles par la plateforme, validation explicite par l utilisateur; Xaman est un logiciel de validation, pas un intermediaire financier.
- Role de XCANNES: initier des paiements et conversions, afficher les soldes et operations, guider l utilisateur.
- Resume affiche: vous gardez le controle de vos fonds, chaque transaction est validee manuellement, Xaman est reconnu, XCANNES ne detient ni fonds ni cles.

## Frais, taux et conversions (infos & frais, peut evoluer)
- Les couts sont affiches avant confirmation.
- Frais reseau XRPL sur chaque transaction on-chain (ex: Payment, TrustSet).
- XCANNES ne preleve pas de frais separes: le cout est un spread FX.
- Spread par paliers selon la devise (A/B/C), ex: 0.60 %, 1.00 %, 1.80 % total (bid/ask autour du prix median).
- Conversions FX: spread applique uniquement lors d une conversion (ex: EUR -> GBP, RLUSD -> EUR); preleve en RLUSD et envoye on-chain vers un wallet XCANNES.
- Activation d une nouvelle devise: paiement unique en XCS (exemple affiche: 0.20 XCS), paye on-chain (pas de verrouillage/escrow).
- Validation: conversion interne = 1 signature Xaman pour le spread; paiement entre deux wallets = 2 signatures (spread puis paiement).
- Sources de taux: Pyth quand disponible, sinon FX EOD (1x/jour); le weekend, les prix temps reel peuvent ne pas etre disponibles.
- XRPL est la source de verite des soldes; allocations totales <= RLUSD on-chain; montants locaux indicatifs, reference RLUSD.
- Objectif: envoyer ou recevoir un montant exact dans la devise du destinataire.
- Ce calcul des frais peut changer.

## Ce que XCANNES ne fait pas
- Ne detient pas les fonds des utilisateurs.
- Ne donne pas de conseils d investissement.
- Ne garantit pas de gains.

## Parcours et ecrans (UI)

### Wallet - connexion
- Bouton "Connecter le wallet" lance la connexion via Xumm/Xaman.
- Si Xumm n est pas detecte (desktop), une fenetre explique l installation et propose App Store/Google Play.
- Actions: "J ai deja Xumm" (poursuit la connexion), "Ouvrir le site Xumm", "Fermer".
- Fenetre QR de connexion: scan du QR avec Xumm, bouton "Open in XUMM App" / lien web, compteur d expiration.
- Etats possibles: preparation, attente, succes, expiration.

### Wallet - tableau de bord connecte
- Vue solde global en USD avec bouton "Voir le releve".
- Indication "Stablecoin USD reglemente (details)".
- Carte wallet avec adresse, actions rapides (Envoyer, Recevoir, Convertir, Acheter/Vendre).
- Edition du nom du wallet (champ + valider/annuler).
- Liste des soldes par devise avec acces "Gerer les lignes".
- Statut "XRPL connected", bouton "Infos & frais", mention "Securise via XUMM".
- Bouton "Deconnecter".

### Wallet - payer / envoyer
- Ces ecrans font partie des fonctions du wallet (demo possible).
- "Envoyer des actifs" en mode demo avec choix entre "Payer une demande" et "Envoi manuel".
- Envoi manuel: choix de l actif, montant, adresse de destination (XRPL), puis envoi.
- Payer une demande: scan d un code QR ou chargement d une image QR; champ pour coller un code de paiement (xcannes-payreq... / JSON), puis "Charger la demande".
- Messages associes: payer ou envoyer en quelques secondes, validation explicite avant chaque transaction, QR et demandes integrees pour aller plus vite.

### Wallet - recevoir / demander
- "Recevoir des actifs" en mode demo avec deux onglets: "Recevoir" et "Demande de paiement".
- Recevoir: partage d une adresse XRPL via QR code et bouton "Copier l adresse".
- Demande de paiement: creation d une demande avec montant, devise, memo optionnel.
- Envoi de la demande via "Code QR" ou "Lien", puis generation de la demande.
- QR et lien generes pour etre partages et scannes par le payeur.
- Messages associes: creer une demande en un clic, partage rapide via QR ou lien, suivi simple des paiements recus.

### Wallet - convertir / lignes de devises
- "Convertir des actifs" en mode demo avec onglets "Convertir" et "Lignes de devises".
- Convertir: choix devise de base et devise de cotation, affichage des soldes, saisie du montant, estimation du montant recu, bouton "Convertir".
- Lignes de devises: liste des devises disponibles avec recherche, activation d une devise via "Activer la ligne de devise".
- Frais d activation indiques: paiement unique en RLUSD (exemple affiche: 1 RLUSD).
- Gestion des lignes actives: liste des devises actives avec action "Supprimer" et confirmation.

### Wallet - passerelle fiat
- "Passerelle fiat" en mode demo avec deux onglets: "Acheter des cryptos" (fiat -> crypto) et "Vendre des cryptos" (crypto -> fiat).
- Achat: choix d une crypto (ex. RLUSD stablecoin), selection de la devise fiat, montant en USD, wallet de destination, bouton "Simuler l achat".
- Vente: choix de la crypto a vendre, montant, devise fiat de reception, wallet source, bouton "Simuler la vente".
- Messages demo: pas de redirection MoonPay, achat/vente simules; minimums dependants de MoonPay (devise, pays, mode de paiement).

### Wallet - releves globaux
- "Releve global" en mode demo avec periode selectionnable (mois/annee).
- Affichage des actifs par devise avec type, solde, valeur USD, et action "Voir le releve".
- Tri disponible (par solde, par nom).
- Resume des actifs totaux (valeur USD et nombre de devises).
- Actions: Exporter en PDF, Export CSV, Imprimer.
- Mention preview: validation ledger indisponible en mode demo.

### Wallet - releve par actif
- Exemple "XRP Releve" en mode demo, avec periode selectionnable.
- Onglets de filtres: Tous, Credits, Debits, Conversions.
- Tableau des mouvements: date, description, montant, solde.
- Solde affiche avec equivalent USD et reserve XRPL.
- Actions: Exporter en PDF, Export CSV, Imprimer, bouton "Details".
- Mention preview: validation ledger indisponible en mode demo.

### Marche / DEX
- Page marche avec graphique de prix, carnet d ordres et transactions recentes.
- Paires affichees en haut (ex. EUR/USD, XRP/RLUSD) avec variation.
- Controles du graphique (periode, indicateurs) et donnees de marche en temps reel.
- Mode "En direct" avec bouton "Ajouter" pour gerer les paires suivies.
- Selection de paires par categories (XRPL: XRP, XCS; Devises par region: Europe, Americas, Asia-Pacific, Other).
- Ajout de devises via formulaire: choix base/contrepartie (ex. EUR/USD), recherche par code/nom, favoris, liste par regions (Europe, Asia, Oceania, Africa).
- Si le carnet d ordres est indisponible, affichage d infos locales/actualites liees au pays connecte.
- Page "Marches FX mondiaux": 170+ devises avec paires personnalisables par devise ISO, recherche de paires et bouton "Ajouter une paire".
- Tableau des marches: variation 24h, mini-graphes, prix vendeur/acheteur, paires crypto et fiat (ex. XRP/RLUSD, XCS/RLUSD, EUR/USD, EUR/JPY).
- Ajout de paire EOD personnalisee: choix devise de base et devise de cotation, recherche par code/nom, favoris, navigation par regions; bouton "Ajouter" et option "Fermer".
- Bloc wallet a droite: solde, actions rapides (Envoyer, Recevoir, Convertir, Acheter/Vendre).
- Liste des devises avec soldes et acces "Gerer les lignes".
- Bouton "Connecter le wallet" pour activer les actions.

## Statut et acces
- D apres la documentation, le produit est en developpement.
- Acces ouvert, couverture mondiale, support multi-langues.
- La verification d identite n est demandee que si un partenaire l exige.

## Points a confirmer ou a preciser
- Portee exacte du mobile par rapport au web.
- Liste des devises locales prises en charge aujourd hui.
- Conditions et frais par pays pour l achat ou la vente via partenaire.
