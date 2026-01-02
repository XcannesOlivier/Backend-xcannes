# XCAN — README (Document de Référence AMD)

> **Status:** ACTIVE  
> **Last Reviewed:** 2026-01-01

## ⚠️ À lire en priorité

Ce document est la **source de vérité unique** du projet **XCANNES**.
Il décrit **ce que fait le projet, pourquoi il existe, et comment il fonctionne**.

👉 Toute IA (AMD, Codex) ou développeur doit **lire ce document avant toute intervention**.

---

## 1. Résumé exécutif (TL;DR)

XCANNES est une plateforme basée sur le **XRPL** permettant à des utilisateurs du monde entier :

* d’utiliser **leur monnaie locale** (EUR, MXN, ARS, etc.),
* tout en bénéficiant de la **stabilité du RLUSD**,
* pour **payer, envoyer, recevoir, convertir** de l’argent instantanément.

L’utilisateur **voit sa monnaie locale**, mais **toute la valeur est réellement adossée au RLUSD**.
Le XRPL est utilisé comme **infrastructure de règlement rapide et fiable**.

Objectif principal :

> Permettre des paiements et échanges globaux **sans exposition aux dévaluations monétaires locales**.

---

## 2. Problème que XCANNES cherche à résoudre

Dans de nombreux pays :

* les monnaies locales sont instables,
* les dévaluations peuvent être violentes (10–30 % en quelques jours),
* l’accès à des devises stables est limité,
* les paiements internationaux sont lents et coûteux.

XCANNES apporte une solution en :

* **backant toutes les valeurs sur le RLUSD**,
* laissant l’utilisateur **continuer à penser et payer dans sa monnaie locale**,
* utilisant le XRPL pour des transactions **rapides, peu coûteuses et fiables**.

---

## 3. Principe fondamental (concept clé à comprendre)

### 3.1 Ce que voit l’utilisateur

* Des lignes de devises (EUR, MXN, PHP, etc.)
* Des montants exprimés dans sa monnaie
* Une expérience proche d’un wallet bancaire classique

### 3.2 Ce qui se passe réellement

* Toute valeur est **calculée et réglée en RLUSD**
* Les devises locales sont des **représentations logiques**
* Les conversions sont **transparentes pour l’utilisateur**

👉 Résultat :

* La monnaie locale peut fluctuer
* **La valeur réelle reste stable**

---

## 4. Sources de données de marché

### 4.1 PYTH (temps réel)

Utilisé pour :

* devises majeures
* price ticker
* graphiques live
* bougies 1 minute
* indicateurs temps réel

### 4.2 FAWAZ (journalier)

Utilisé pour :

* devises exotiques
* taux mis à jour 1 fois par jour
* graphiques journaliers uniquement

👉 Les timeframes courts (1m, 5m, 15m, Etc...) sont **désactivés** pour FAWAZ.

---

## 5. XRPL et marchés crypto

XCANNES récupère en temps réel depuis le XRPL :

* order books
* prix bid / ask
* trades exécutés
* variations

Paires principales :

* XRP / RLUSD
* XCS / RLUSD (token natif XCANNES)

Si un order book est disponible → il est affiché en priorité.
Sinon → affichage de **news locales** liées à la devise sélectionnée.

---

## 6. EOD Exchange Section (vue marché globale)

La **EOD Exchange Section** affiche :

* toutes les paires cotées en temps réel (PYTH, XRPL).
* les variations de prix
* une vue macro du marché

Pour les devises FAWAZ :

* sélecteur libre de paires
* devises comparables entre elles
* taux journalier affiché

👉 Cette section doit être **cohérente avec le wallet et les graphiques**.

---

## 7. Le Wallet XCANNES (cœur du système)

Le wallet est la **pièce maîtresse** du projet.

### 7.1 Affichage

* Plein écran : desktop & mobile
* Sidebar (desktop) : à droite du graphique
* Wallet résumé (mobile) + bouton plein écran

---

## 8. Structure interne du wallet

### 8.1 Lignes d’actifs XRPL

* XRP (réserve d’activation)
* RLUSD
* XCS (token natif)

### 8.2 Lignes de devises mondiales

* Une ligne par devise choisie par l’utilisateur
* Affichage :

  * montant dans la devise
  * équivalent RLUSD en plus petit

### 8.3 Balance globale

* Toujours affichée en **USD**
* Représente la valeur réelle totale du wallet

👉 Concept clé :

> Sur XCANNES, un seul RLUSD réel, mais **fragmenté logiquement** en plusieurs lignes de devises.

---

## 9. Relevés de compte (CRITIQUE)

### 9.1 Relevé global

Le wallet possède un relevé global qui :

* agrège toutes les devises
* inclut :

  * envois
  * réceptions
  * conversions
  * paiements
* affiche montants locaux + équivalent RLUSD

### 9.2 Relevé par ligne de devise

Chaque ligne de devise dispose de son **historique dédié** :

* accessible en cliquant sur la ligne
* affiche uniquement les mouvements liés à cette devise

Exemple :

* Ligne EUR → historique EUR uniquement
* Ligne MXN → historique MXN uniquement

### 9.3 Synchronisation (exigence absolue)

Chaque transaction doit :

* apparaître dans le relevé global
* apparaître dans le relevé de la devise concernée
* être cohérente avec :

  * XRPL
  * RLUSD
  * données marché

❗ Toute incohérence est considérée comme un **bug critique**.

---

## 10. Connexion wallet

* Connexion via XUMM
* Détection automatique
* Affichage de l’adresse
* Nom personnalisable du wallet

---

## 11. Fonctions principales

### SEND

* Envoi dans la devise choisie
* Backend convertit en RLUSD
* Sur XCANNES → arrive dans la bonne ligne de devise
* Sur wallet externe → simple ligne RLUSD

### PAY

* Scan QR code (mobile)
* QR contient : montant, devise, nom du wallet
* Validation via XUMM

### RECEIVE / ASK

* Génération de QR code
* Contient : devise demandée, nom du wallet demandeur, montant.

### CONVERT

* Conversion entre devises du wallet
* Sélecteur source / cible
* Conversion temps réel ou journalière selon la devise

---

## 12. Token XCS

### Rôles

* Activation du wallet XCANNES
* Création de lignes de devises
* Calcul du spread de conversion

### Blocage

* Blocage interne (type réserve XRP)
* Possibilité future : escrows XRPL
* Fermeture d’une ligne → libération du XCS

---

## 13. On-ramp / Off-ramp (MoonPay)

* Achat RLUSD / XRP
* Vente RLUSD vers compte bancaire
* MoonPay gère : KYC, paiement, fiat

---

## 14. Règle d’or du projet

> **L’utilisateur ne doit jamais subir une dévaluation locale.**

XCANNES existe pour :

* stabiliser la valeur
* simplifier les paiements
* rendre la finance globale accessible

---

## 15. Conclusion

XCANNES est un système :

* cohérent
* modulaire
* centré sur la stabilité
* conçu pour une adoption mondiale réelle

## 16. Scope actuel vs Vision cible

1. « Valeur réellement adossée au RLUSD »

Réponse :
👉 Non-custodial on-chain.

L’utilisateur détient réellement du RLUSD sur le XRPL.

XCANNES ne garde pas les fonds des utilisateurs.

Les “lignes de devises” sont une représentation logique / UX de la répartition du RLUSD détenu par l’utilisateur.

Sur un wallet externe (XUMM), l’utilisateur voit une seule ligne RLUSD globale.

Sur XCANNES, ce RLUSD est segmenté logiquement par devise.

➡️ XCANNES = wallet non-custodial + couche d’orchestration UX / FX
➡️ Pas de ledger bancaire interne type exchange.

2. « Lignes de devises mondiales »

Réponse :
👉 Ce sont des vues logiques (UI + backend), pas des actifs on-chain distincts.

Pas d’émission d’IOU par devise.

Pas de trustlines XRPL par devise fiat.

Une seule réalité on-chain : RLUSD (et autres actifs XRPL).

Les lignes de devises :

sont créées dans XCANNES uniquement,

correspondent à une allocation logique de RLUSD,

servent à :

affichage,

conversion,

relevés,

UX locale.

➡️ Important :
Sur XRPL = 1 RLUSD
Sur XCANNES = N lignes de devises logiques

3. « L’utilisateur ne doit jamais subir une dévaluation locale »

Clarification importante (oui, tu as raison de le préciser)

Réponse :
👉 Oui, cela signifie :

❌ pas de protection contre la variation FX USD (normal)

✅ protection contre la dévaluation brutale de la monnaie locale

Exemple :

Si une monnaie locale perd 20 % face à l’USD :

la ligne de devise reflète la nouvelle valeur,

la valeur réelle en RLUSD n’est pas perdue.

➡️ Il ne s’agit pas d’un taux garanti,
➡️ mais d’une neutralisation du risque inflation / dévaluation locale.

4. CONVERT : on-chain ou off-chain ?

Réponse (MVP réaliste et alignée avec ton discours précédent) :
👉 Interne (off-chain orchestration), settlement en RLUSD.

La conversion est :

calculée via Pyth / FAWAZ,

appliquée sur les allocations logiques de RLUSD.

Pas encore de swap FX synthétique on-chain dans le MVP.

L’on-chain XRPL intervient pour :

détention RLUSD,

envoi réel des fonds.

➡️ Mention claire dans la doc :

“CONVERT est interne dans le MVP. Une version on-chain XRPL DEX est envisagée ultérieurement.”

5. SEND / PAY : quand le taux est figé ?

Réponse recommandée (simple et robuste)
👉 Taux figé au moment de la confirmation XUMM.

Détail :

Scan QR / préparation SEND

Affichage d’un taux indicatif

À la validation XUMM :

le taux est verrouillé

la source utilisée est :

Pyth si temps réel

FAWAZ sinon

La transaction est exécutée avec ce taux figé

➡️ Évite :

les litiges,

les variations entre scan et signature,

les incohérences de relevé.

6. Statements / relevés : source de vérité

Réponse :
👉 Double niveau, clairement séparé.

Source de vérité ultime :

transactions XRPL on-chain

Source opérationnelle UX :

MongoDB enrichi

Mongo contient :

agrégation des transactions XRPL,

conversions FX,

répartition par ligne de devise,

métadonnées (labels, devise, contexte).

➡️ Règle clé :

XRPL = vérité financière

Mongo = vérité UX enrichie

Aucune divergence tolérée

---

## 17. Spécifications MVP (détails)

### 17.1 Où vit l’allocation RLUSD par devise ?

**AS-IS (code actuel)**  
`/wallet/lines` contient :
- `currencyCode`
- `lockedXcs`

Ces lignes sont des **configurations UX** : il n’y a ni allocation RLUSD, ni taux, ni historique par ligne.

**TARGET (MVP)**  
L’allocation vit en **MongoDB** (source de vérité UX), pas dans le frontend et pas dans `localStorage`.

Modèle attendu (spec) :
```js
walletCurrencyLine {
  walletAddress: string
  currencyCode: string
  allocatedRlusd: number
  fxRate: number
  fxSource: "PYTH" | "FAWAZ"
  updatedAt: timestamp
}
```

### 17.2 Invariant clé : Σ allocations_RLUSD <= RLUSD on-chain

Règle fondamentale :

`Σ allocatedRlusd (toutes les lignes) ≤ balance RLUSD on-chain`

- **Opérations via XCANNES (SEND / PAY / CONVERT)** : l’invariant est vérifié avant validation, sinon refus.
- **RLUSD envoyé depuis XUMM hors XCANNES** : accepté. Le backend détecte la variation on-chain, met à jour la balance RLUSD globale, mais **n’alloue rien automatiquement**.

Le surplus RLUSD reste **non alloué** (visible dans la balance globale) jusqu’à allocation manuelle.

### 17.3 SEND / PAY XCANNES → XCANNES : créditer la bonne ligne

Le receiver crédite la bonne ligne via un **Memo XRPL standardisé**.

Payload (spec MVP) :
```json
{
  "type": "XCANNES_PAYMENT",
  "currency": "EUR",
  "amount_local": 100.0,
  "amount_rlusd": 108.23,
  "fx_rate": 1.0823,
  "fx_source": "PYTH",
  "timestamp": 1700000000
}
```

Notes :
- Sur XRPL, les memos sont stockés en binaire/hex : XCANNES encodera ce JSON en `MemoData` (hex) et gardera XRPL compliant.
- Wallet externe : ignore le memo, voit seulement du RLUSD.

### 17.4 CONVERT : allocation-only ou trace on-chain ?

**MVP : allocation-only (off-chain)**  
CONVERT déplace des `allocatedRlusd` entre lignes, met à jour (taux/source/timestamps) et écrit une trace dans Mongo (movement/statement).  
Aucune transaction XRPL.

**Hors MVP** : memo-only tx ou FX synthétique on-chain.

### 17.5 Statements réels : pipeline et règle de vérité

Pipeline :
1) lecture transactions XRPL (raw)  
2) parsing + enrichissement (memo, contexte)  
3) reconstruction des allocations / mouvements  
4) écriture Mongo (UX truth)

Identifiant unique recommandé :
- `movementId = txHash` (hash XRPL unique), ou `txHash + ":" + txIndex` si besoin d’un index interne.

Règle de divergence :
- XRPL gagne toujours.
- Mongo est recalculable/jetable et ne doit jamais contredire la valeur réelle.

### 17.6 XCS “blocage” : état actuel vs cible

**AS-IS** : blocage XCS purement interne (Mongo), concept UX, pas de contrainte on-chain.  
**MVP** : toujours interne, avec éventuellement une règle “minimum XCS détecté on-chain” (sans escrow).  
**TARGET (plus tard)** : escrow XRPL pour blocage/déblocage automatique lié à la création/suppression de lignes.

### Implémenté aujourd’hui
- Wallet XRPL non-custodial
- Lecture balances RLUSD / XRP
- Pyth / FAWAZ (lecture)
- Relevés partiellement démo
- Convert : logique interne (MVP)

### En cours / Soon
- Statements 100 % réels
- Convert robuste
- Cohérence complète wallet ↔ relevés

### Vision long terme
- FX synthétique on-chain
- Escrows XCS
- DEX avancé


Ce README est la **base absolue** du projet.
