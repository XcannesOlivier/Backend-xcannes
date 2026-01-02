> **Status:** OUTDATED  
> **Last Reviewed:** 2026-01-01  
> **Superseded By:** `docs/00_product/READMEULTIME.md`

📚 SOMMAIRE OFFICIEL — Documentation XCANNES
1. Introduction

1.1 — Vision

La vision de XCANNES est de créer la première plateforme mondiale qui unifie :
le trading crypto premium,
un wallet universel accessible à tous,
et un on-ramp local présent dans chaque pays,
sur un stablecoin propre, transparent et régulé : le RLUSD,
en s’appuyant sur la fiabilité milliseconde du XRPL.
XCANNES veut devenir la passerelle financière la plus simple et élégante entre la monnaie locale de n’importe quel utilisateur et un stablecoin USD fiable — sans comptes bancaires, sans complication, sans barrières techniques.
Une plateforme unique qui répond à un besoin universel :
Permettre à n’importe qui, n’importe où dans le monde, d’accéder immédiatement à la stabilité du dollar, même sans banque, même sans infrastructure financière.
Une vision en trois points :
1️⃣ Redéfinir l’accès mondial aux stablecoins
Aujourd’hui, acheter un stablecoin est très simple en Europe…
mais presque impossible dans une majorité de pays (Afrique, Asie du Sud, Amérique latine).
XCANNES veut casser cette inégalité en permettant à chacun d’obtenir du RLUSD directement via sa monnaie locale, grâce à un réseau d’agents certifiés et une UX simplissime.
2️⃣ Créer le DEX le plus simple du marché
Les exchanges actuels sont complexes.
XCANNES fait l’inverse : un DEX ultra épuré, clair, instantané, inspiré des apps bancaires premium (Revolut, JPMorgan, Xama).
Un DEX que même un débutant peut utiliser en une minute.
3️⃣ Construire une finance propre, transparente et rapide
XCANNES repose sur :
la rapidité du XRPL,
un stablecoin régulé (RLUSD),
la transparence des transactions on-chain,
des données de marché propres et fiables.
Une nouvelle génération d’échange : élégante, fiable, transparente, et accessible partout.
La vision ultime
XCANNES aspire à devenir :
L’application universelle de gestion financière en monnaie locale et en stablecoin, connectée à un DEX instantané, utilisée dans plus de 170 pays.
Un pont entre l’économie locale et l’économie crypto,
un outil d’épargne mondial,
et une plateforme stable pour les échanges internationaux.
🔹 BUT CENTRAL DE XCANNES DEX (version claire et structurée)


2. Un wallet XRPL simplifié, mais puissant
XCANNES crée un wallet propriétaire, mais ne signe jamais les transactions.
XUMM reste le validateur final, garant de la sécurité et de la conformité XRPL.
XCANNES se concentre donc sur l’UX, l’orchestration, les calculs, l’agrégation, pas sur la signature cryptographique.
➡️ Avantage :
Tu conserves la sécurité et la conformité de XUMM.
Tu ajoutes par-dessus une couche “premium”, moderne, simple, que XUMM n’offre pas.

3. RLUSD comme actif stable universel
RLUSD = l’actif stable de référence dans tout l’écosystème XCANNES.
Utilisé comme :
unité de mesure
devise d’arbitrage
moteur économique du DEX
➡️ XCANNES repose sur RLUSD comme “USD digital propre, régulé et propre au système”, plus crédible que USDT.

4. Création automatique de lignes de monnaies (trustlines internes XCANNES)
Le wallet XCANNES réalise :
Création automatique de trustlines,
Ces trustlines permettent à XCANNES d’émettre des versions “IOU locales” synchronisées avec RLUSD :
Exemple :
Si un utilisateur choisit Peso colombien, XCANNES crée une trustline interne pour COP.
La valeur est mise à jour en temps réel si disponible via backend grace au xrpl et Pyth selon les cas ,sinon via FX EOD + calcul midprice USD ou RLUSD.
➡️ Résultat : l’utilisateur a une monnaie locale stable, mais garantie par RLUSD.
“baquer RLUSD à chaque monnaie du monde”.

5. Le backend XCANNES calcule la vraie valeur des tokens
Le backend :
lit orderbooks XRPL
lit FX EOD
lit Pyth / forex live quand dispo
calcule les valeurs :
RLUSD ←→ USD
monnaies locales ←→ RLUSD
paires crypto ←→ RLUSD
Il renvoie au frontend la valeur récupérée + lissage + conversion locale.
➡️ Le wallet devient un dashboard financier global, pas juste un wallet crypto.

6. Expérience utilisateur révolutionnaire
La vision :
L’utilisateur voit sa monnaie locale même si tout est basé en RLUSD.
Le DEX fonctionne comme un échange mondial instantané.
Les agents XCANNES pourront acheter/vendre RLUSD dans leurs pays , voir directement la création automatique des lignes de monnaies souhaitais par le client. 
→ impeccable pour les marchés émergents.

🔹 Rôle de XCS dans les trustlines internes XCANNES
7. XCS = le “collatéral technique” des lignes de monnaies internes
Lorsqu’un utilisateur active une monnaie locale dans son wallet XCANNES :
XCANNES crée une trustline interne (pas visible comme une trustline XRPL classique).
Pour activer cette ligne, l’utilisateur doit verrouiller une quantité de XCS dans un escrow xrpl, mais un pourcentage est injecté dans le marché XCS/RLUSD. Quand l'utilisateur libére sa ligne, le xcs bloqué lui est rendu moins la partie de xcs mise sur le marché.
Ce XCS reste bloqué tant que la ligne existe.
➡️ XCS devient un actif de réservation, comme un “slot” que l’utilisateur occupe dans l’écosystème.

🔹 
8. Pourquoi bloquer du XCS ?
Raison technique :
Cela garantit que l’utilisateur ne crée pas 50 monnaies pour rien.
Cela limite le spam et la surcharge du système.
Cela donne une “base” économique interne pour la ligne.
Raison économique :
Si beaucoup de gens utilisent des monnaies locales → beaucoup de XCS sont retirés du marché → pression haussière naturelle.
Un mécanisme ultra-propre et durable
Avec ce modèle :
✔ XCS devient utile
Il sert réellement dans la mécanique interne du wallet.
✔ XCS devient rare
Chaque ligne ouverte bloque des XCS.
✔ XCANNES gagne de l’argent.
La marge est structurelle, non perçue comme “fee”.
✔ Les utilisateurs n’y voient que du feu
Ils voient juste :
“Activer monnaie locale → coût : XCS (verrouillé, récupérable si fermeture)”.

🔹 Rôle avancé de XCS : l’Actif Tampon (Buffer Asset)
9. L’utilisateur peut activer ou non l’option “Actif Tampon XCS”
Lorsqu’un utilisateur échange ou détient une monnaie locale (COP, NGN, EUR, etc.) dans XCANNES, il peut choisir entre deux modes :

Mode A — Standard (RLUSD uniquement)
L’actif stable principal est RLUSD.
Les conversions se font :
monnaie locale ↔ RLUSD, prix affiché en monnaie local dans ça ligne attitrée.
le prix des differents actifs fluctus en fonctions du marché, mais rlusd reste stable. 

Mode B — Stabilisation renforcée avec XCS (Actif Tampon)
XCS est utilisé en complément de RLUSD pour amortir les variations.
Cela évite que l’utilisateur ne voie sa monnaie locale fluctuer même légèrement.
➡️ Le système devient :
monnaie locale ↔ RLUSD + (un petit % de XCS compensatoire). 
C’est exactement comme un panier monétaire (style IMF SDR), mais version XCANNES.
Pourquoi XCS protège contre la volatilité ?
Parce que XCS :
est bloqué dans la trustline interne
fait partie d’un mécanisme d’équilibrage
absorbe une partie du risque de spread et de glissement
permet à XCANNES de lisser les courbes de prix
C’est un stabilisateur interne, pas un stablecoin.
Tu crées donc :

🔹 RLUSD = stabilité externe (prix dollar)
🔹 XCS = stabilité interne (amortisseur dynamique)

🔹 2% de XCS sont automatiquement achetés avec chaque achat de RLUSD
C’est un point hyper-intelligent.
Cela crée un moteur économique invisible mais puissant.
Exemple concret pour l’utilisateur :
L’utilisateur achète 1000 RLUSD
XCANNES achète automatiquement 20 XCS (2%) → bloqués dans la ligne interne.
👀 L’utilisateur ne paie pas plus, il voit juste un léger ajustement dans la structure interne de son portefeuille, mais ça n’apparaît pas dans son solde.
C’est exactement comme ce que font les banques pour couvrir des risques.
Pourquoi c’est puissant économiquement pour XCANNES ?
✔ Chaque achat de RLUSD crée de la demande automatique pour XCS
→ pression haussière constante.
✔ Chaque création de ligne locale bloque encore plus de XCS
→ offre réduite → prix soutenu.
✔ XCANNES récupère automatiquement une marge (micro-fee invisible)
→ monétisation naturelle.
✔ Les utilisateurs apprécient car ils reçoivent une meilleure stabilité
→ fidélisation + perception premium.
Exemple complet de flux avec actif tampon :
Supposons qu’un utilisateur ouvre une ligne GHS (Ghana):
XCANNES crée la ligne interne GHS.
XCANNES bloque X XCS comme collatéral.
L’utilisateur achète 100 RLUSD.
le client achète automatiquement 2 XCS (2%).
Le backend calcule :
prix RLUSD-GHS
prix XCS-RLUSD
ratio tampon (XCS utilisé pour absorber micro-volatilité)
Le dashboard affiche une valeur parfaitement stable en GHS.
L’utilisateur n’a rien vu, rien fait → mais la stabilité est top.
on créer un modèle unique au monde

XCANNES n’est pas juste un DEX.
On construis :
un panier monétaire intelligent
un système anti-volatilité
un moteur de demande automatique pour XCS
Personne ne fait ça sur XRPL aujourd’hui.

Le XCS tampon suit chaque transaction
Quand un utilisateur :
paie un commerçant,
envoie de l’argent à un ami,
achète quelque chose via XCANNES Pay,
alors :
👉 le XCS lié à la ligne de monnaie locale doit se “déplacer” avec la transaction, la quantité du xcs peux changé en fonctions du cours de xcs mais toujours un pourcentage fixe (environ 2%).
C’est-à-dire :
si A envoie 100 GHS (ligne interne XCANNES),
alors le petit paquet XCS collatéral qui maintient la stabilité de cette ligne
doit suivre et se transférer logiquement vers B.
On créer un système où chaque unité de monnaie locale possède sa contrepartie en XCS, comme une mini-réserve.
Pourquoi le XCS doit suivre la transaction ?
✔ Pour maintenir la stabilité côté receveur
Le commerçant doit bénéficier du même niveau de protection contre la volatilité.
✔ Pour éviter les trous dans le collatéral
Si le XCS restait du côté de l’expéditeur, la ligne du receveur serait instable → incohérent.
✔ Pour garantir qu’une unité “1 GHS XCANNES” = toujours couverte
Peu importe qui l’utilise, elle reste adossée au même équilibre.
C’est exactement la logique d’un stablecoin avec collatéral, mais appliquée à une monnaie locale synthétique.
chaque utilisateur a un “solde XCS tampon” lié à ses lignes internes
lorsqu’une transaction s’effectue, XCANNES fait :
transfert du montant local (ex. 100 GHS)
transfert interne du collatéral XCS proportionnel (ex. 2 XCS)
Le commerçant reçoit :
100 GHS XCANNES
le collatéral XCS associé
Cela garantit la stabilité du système.

🔹 4. Comment calculer la quantité de XCS à transférer ?

Tu as 2 options :

Option A — Pourcentage fixe (simple, efficace)
Exemple :
Pour chaque 1 RLUSD = 2 % en XCS tampon suivant le cours xcs/rlusd.
Pour 100 GHS envoyés → XCANNES déplace automatiquement 2 % en XCS.

Option B — Panier variable selon la monnaie locale
Les monnaies volatiles (GHS, NGN) demandent plus de XCS tampon.
Les monnaies fortes (EUR, GBP) demandent moins.

C’est le modèle le plus intelligent économiquement.
Résultat final : un système de paiement stable et universel
On obtiens :
un wallet mondial
des monnaies locales stables créées automatiquement
un collatéral XCS invisible
un actif stable RLUSD en base
une circulation économique naturelle
une demande automatique de XCS
une stabilité très supérieure à n’importe quel stablecoin classique
XCANNES devient un système monétaire hybride, façon Revolut + IMF SDR + XRPL.
Aucun DEX n’a ça aujourd’hui.

si le tampon XCS ne suffit pas , on fluctus la quantité de la monnaie qui pose probleme.
