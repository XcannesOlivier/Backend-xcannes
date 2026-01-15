# 📘 XCANNES — Guide Fonctionnel

> Ce document décrit les flux utilisateur, fonctionnalités existantes et roadmap.

---

## 📋 Table des Matières

1. [Page d'Accueil](#-page-daccueil)
2. [Fonctionnalités Existantes](#-fonctionnalités-existantes)
3. [Interface du Portefeuille](#-interface-du-portefeuille)
4. [Flux Utilisateur](#-flux-utilisateur-détaillés)
5. [Roadmap - Fonctionnalités Prévues](#-roadmap---fonctionnalités-prévues)
6. [Gestion des Erreurs](#-gestion-des-erreurs)

---

## 🏠 Page d'Accueil

### Navigation Principale

| Élément              | Action                         |
| -------------------- | ------------------------------ |
| **Logo XCANNES**     | Retour accueil                 |
| **Trading**          | Accès à l'interface de trading |
| **Portefeuille**     | Accès au wallet                |
| **Connexion**        | Authentification via Xaman     |
| **Sélecteur langue** | FR / EN / autres               |

### Hero Section

```
┌─────────────────────────────────────────────────────────────────┐
│                          XCANNES                                │
│                                                                 │
│              Montants locaux. Valeur stable.                    │
│                                                                 │
│     Payer, recevoir et consulter des montants                   │
│              dans la devise du pays                             │
│                                                                 │
│     [Ouvrir le portefeuille]    [Essayer la démo →]             │
└─────────────────────────────────────────────────────────────────┘
```

### Simulateur de Paiement (Page d'accueil)

Outil interactif permettant de comprendre le concept :

| Champ               | Exemple    |
| ------------------- | ---------- |
| Montant             | 120        |
| Devise              | EUR        |
| **Le client paie**  | 120,00 €   |
| **Référence (USD)** | 140,01 $US |

> _"L'utilisateur interagit en devise locale. La référence reste stable."_

### 4 Piliers Fonctionnels

| Fonctionnalité                 | Description                                 |
| ------------------------------ | ------------------------------------------- |
| 🔒 **Contrôle utilisateur**    | Validation explicite avant chaque action    |
| 📄 **Relevés & justificatifs** | Suivez et prouvez les mouvements par devise |
| 🔄 **Conversion**              | Taux affiché clairement avant validation    |
| 💳 **Acheter/Vendre**          | Accès fiat selon la disponibilité du pays   |

### Section Sécurité

**"Vous validez. Vous gardez le contrôle."**

- Validation via **Xaman** (anciennement XUMM)
- Chaque action est signée sur l'appareil de l'utilisateur

| Badge           | Signification                         |
| --------------- | ------------------------------------- |
| `non_custodial` | Pas de détention de fonds par XCANNES |
| `biometric`     | Authentification biométrique possible |
| `xrpl_native`   | Transactions natives sur XRPL         |

---

## 🖥️ Interface du Portefeuille

### Vue Principale — Wallet Réel Connecté

**URL :** `/fr/wallet`

```
┌─────────────────────────────────────────────────────────────────┐
│  XCANNES  │  Portefeuille USD global              [Déconnecter] │
├─────────────────────────────────────────────────────────────────┤
│                                                                 │
│                         1.00 USD                                │
│                                                                 │
│                      [Voir le relevé]                           │
│              Stablecoin USD réglementé (détails)                │
│                                                                 │
│  ┌─────────────────────────────────────────────────────────┐   │
│  │ 🟢 Olivier et Ross                    [✏️] [📋] [🔄]    │   │
│  │    rGbbcdVb2T...2Q8oAXYL                                │   │
│  └─────────────────────────────────────────────────────────┘   │
│                                                                 │
│  ┌──────────┐  ┌──────────┐  ┌──────────┐  ┌──────────────┐    │
│  │ Envoyer  │  │ Recevoir │  │Convertir │  │Acheter/Vendre│    │
│  └──────────┘  └──────────┘  └──────────┘  └──────────────┘    │
│                                                                 │
│  Soldes par devise                        [Gérer les lignes →]  │
│  ┌─────────────────────────────────────────────────────────┐   │
│  │ ✕  XRP     XRP - Native                    1   ≈ 1 RLUSD│   │
│  ├─────────────────────────────────────────────────────────┤   │
│  │ ✕  XCS     XCannes Token                   0   ≈ 0 RLUSD│   │
│  │ ⚠️ Trustline non activée                      [Activer] │   │
│  │    Elle permet de détenir du XCS et payer les frais.    │   │
│  ├─────────────────────────────────────────────────────────┤   │
│  │ 🔵 RLUSD   XRPL Stablecoin                 0   ≈ 0 RLUSD│   │
│  │ ⚠️ Trustline non activée                      [Activer] │   │
│  │    Autorise RLUSD sur votre wallet.                     │   │
│  ├─────────────────────────────────────────────────────────┤   │
│  │ 🇧🇧 BBD     Barbadian Dollar               0   ≈ 0 RLUSD│   │
│  │ 🇯🇲 JMD     Jamaican Dollar                0   ≈ 0 RLUSD│   │
│  └─────────────────────────────────────────────────────────┘   │
│                                                                 │
│  🟢 XRPL connected     [ℹ️ Infos & frais] [Sécurisé via XUMM]   │
└─────────────────────────────────────────────────────────────────┘
```

### Éléments du Profil Utilisateur

| Élément           | Description                           |
| ----------------- | ------------------------------------- |
| 🟢 **Indicateur** | Statut de connexion (vert = connecté) |
| **Nom**           | Nom personnalisable du wallet         |
| **Adresse**       | Adresse XRPL (tronquée)               |
| ✏️                | Modifier le nom                       |
| 📋                | Copier l'adresse                      |
| 🔄                | Actualiser les données                |

### Trustlines et Activation

Certaines devises nécessitent une **activation de trustline** avant utilisation :

| Devise    | Message                                                     | Action      |
| --------- | ----------------------------------------------------------- | ----------- |
| **XCS**   | "Elle permet de détenir du XCS et payer les frais XCANNES." | `[Activer]` |
| **RLUSD** | "Autorise RLUSD sur votre wallet."                          | `[Activer]` |

> ⚠️ L'activation d'une trustline est une action on-chain qui nécessite une signature via Xaman.

### Statut de Connexion

| Indicateur            | Signification                     |
| --------------------- | --------------------------------- |
| 🟢 **XRPL connected** | Wallet connecté au XRP Ledger     |
| **Sécurisé via XUMM** | Authentification via Xaman (XUMM) |

### Types de Devises Affichées

| Type           | Icône      | Description                         |
| -------------- | ---------- | ----------------------------------- |
| **Native**     | ✕          | XRP natif du ledger                 |
| **Token**      | ✕          | Token personnalisé (XCS)            |
| **Stablecoin** | 🔵         | RLUSD indexé USD                    |
| **Fiat**       | 🏳️ Drapeau | Devise locale avec allocation RLUSD |

---

### Vue Principale (Démo)

```
┌─────────────────────────────────────────────────────────────────┐
│  XCANNES  │  Portefeuille A                                     │
│                                                                 │
│                    2 240,27 $US                                 │
│                                                                 │
│                   [Voir le relevé]                              │
│                                                                 │
│  ┌──────────┐  ┌──────────┐  ┌──────────┐  ┌──────────────┐    │
│  │ Envoyer  │  │ Recevoir │  │Convertir │  │Acheter/Vendre│    │
│  └──────────┘  └──────────┘  └──────────┘  └──────────────┘    │
│                                                                 │
│  Soldes par devise                        [Gérer les lignes →]  │
│  ┌─────────────────────────────────────────────────────────┐   │
│  │ 🔵 RLUSD    Devise locale       1 000    ≈ 1 000,00 $US │   │
│  │ 🇪🇺 EUR      Devise locale         420    ≈   490,05 $US │   │
│  │ 🇲🇽 MXN      Devise locale       6 200    ≈   346,27 $US │   │
│  │ 🌍 XAF      Devise locale     180 000    ≈   319,93 $US │   │
│  └─────────────────────────────────────────────────────────┘   │
│                                                                 │
│  [Réinitialiser]              [Comparer Portefeuille A/B ▾]    │
└─────────────────────────────────────────────────────────────────┘
```

### Actions du Portefeuille

| Action             | Description                                | Validation         |
| ------------------ | ------------------------------------------ | ------------------ |
| **Envoyer**        | Envoi de fonds dans la devise affichée     | ✅ Signature Xaman |
| **Recevoir**       | Génération de demande de paiement (QR)     | Non                |
| **Convertir**      | Conversion entre devises avec taux affiché | ✅ Signature Xaman |
| **Acheter/Vendre** | Accès fiat (on-ramp/off-ramp)              | ✅ Signature Xaman |

### Soldes par Devise

Chaque ligne de devise affiche :

- **Drapeau/Icône** de la devise
- **Code** (EUR, MXN, XAF...)
- **Label** : "Devise locale"
- **Solde** en devise locale
- **Équivalent USD** (valeur stable de référence)

---

## 📈 Interface DEX Trading

> Accès via le menu **Trading** ou URL `/fr/dex`

### Vue d'Ensemble

L'interface de trading DEX offre une vue professionnelle pour les utilisateurs avancés souhaitant accéder directement aux marchés.

```
┌─────────────────────────────────────────────────────────────────────────────────────┐
│  XCANNES │ Plateforme d'échange d'actifs numériques    [Accueil] [Portefeuille] 🇫🇷 │
├─────────────────────────────────────────────────────────────────────────────────────┤
│  EUR/USD 1.16674 │ EUR/GBP 0.86600 │ EUR/JPY 185.36700 │ EUR/CHF 0.93144 │ ...     │
├───────────────────┬─────────────────────────────────────┬───────────────────────────┤
│  CARNET D'ORDRES  │         GRAPHIQUE (TradingView)     │      MINI WALLET          │
│  XRP/RLUSD Live   │                                     │                           │
│                   │    XRP/RLUSD  2.05832  -0.56%       │   [Connecter portefeuille]│
│  * ACHATS (vert)  │    ┌─────────────────────────────┐  │                           │
│    Prix │ Montant │    │     📈 Graphique chandeliers │  │      0.00 USD             │
│  2.056708 │ 19.45 │    │                             │  │   [Voir le relevé]        │
│  2.056000 │400.78 │    │  MACD │ BB │ SMA │ EMA │VWAP│  │                           │
│  2.055970 │4862.66│    │                             │  │  ┌────┬────┬────┬────┐   │
│                   │    └─────────────────────────────┘  │  │Send│Recv│Conv│Buy │   │
│  Spread: 0.001612 │                                     │  └────┴────┴────┴────┘   │
│                   │    Plus haut 24h: 2.07181           │                           │
│  * VENTES (rouge) │    Plus bas 24h:  2.05895           │  Soldes par devise:       │
│    Prix │ Montant │    Volume 24h: 38707.66             │  XRP │ XCS │ RLUSD │ EUR │
│  2.058320 │4861.49│                                     │  USD │ GBP │ CHF   │     │
│  2.058764 │ 17.56 │                                     │                           │
│                   │                                     │  [Gérer les lignes →]     │
├───────────────────┴─────────────────────────────────────┴───────────────────────────┤
│  TRANSACTIONS RÉCENTES                                                              │
│  Prix      │ Montant │ Heure                                                        │
│  2.059450  │ 999.78  │ 11:43                                                        │
│  2.058948  │  10.75  │ 11:43                                                        │
└─────────────────────────────────────────────────────────────────────────────────────┘
```

### Composants de l'Interface

#### 1. Bandeau de Taux en Direct

Taux FX en temps réel défilants :

| Paire   | Description               |
| ------- | ------------------------- |
| EUR/USD | Euro vs Dollar US         |
| EUR/GBP | Euro vs Livre Sterling    |
| EUR/JPY | Euro vs Yen Japonais      |
| EUR/CHF | Euro vs Franc Suisse      |
| EUR/AUD | Euro vs Dollar Australien |
| GBP/USD | Livre vs Dollar           |

#### 2. Carnet d'Ordres (Order Book)

| Section    | Couleur  | Description                                   |
| ---------- | -------- | --------------------------------------------- |
| **ACHATS** | 🟢 Vert  | Ordres d'achat en attente                     |
| **VENTES** | 🔴 Rouge | Ordres de vente en attente                    |
| **Spread** | —        | Écart entre meilleur achat et meilleure vente |

Colonnes : Prix | Montant | Total

#### 3. Graphique TradingView

| Élément          | Description               |
| ---------------- | ------------------------- |
| **Source**       | TradingView (intégration) |
| **Type**         | Chandeliers japonais      |
| **Intervalles**  | 5m, 15m, 1h, 4h, 1D...    |
| **Données OHLC** | Open, High, Low, Close    |

**Indicateurs techniques disponibles :**

- **MACD** — Moving Average Convergence Divergence
- **BB** — Bollinger Bands
- **SMA** — Simple Moving Average
- **EMA** — Exponential Moving Average
- **VWAP** — Volume Weighted Average Price

**Statistiques 24h :**

- Plus haut 24h
- Plus bas 24h
- Volume 24h

#### 4. Sélecteur de Paires

**Modes disponibles :**

| Mode          | Description                            |
| ------------- | -------------------------------------- |
| **En direct** | Paires avec données temps réel         |
| **Ajouter**   | Créer une nouvelle paire personnalisée |

**Catégories de paires :**

| Catégorie   | Contenu                            |
| ----------- | ---------------------------------- |
| 🔵 **XRPL** | Paires natives XRPL (XRP/RLUSD...) |
| **XRP**     | Paires basées sur XRP              |
| **XCS**     | Paires token XCANNES               |
| **Devises** | Toutes les devises fiat par région |

**Régions de devises :**

- Europe (Northern, Western, Southern, Eastern, Legacy pre-euro)
- Americas (Northern, Central, Caribbean, Southern)
- Asia-Pacific (Western, Central, Eastern, Oceania)

#### 5. Ajouter une Paire EOD Personnalisée

Permet de créer des paires de devises personnalisées avec taux End-Of-Day :

```
┌─────────────────────────────────────────────────────────────────┐
│  Ajouter une paire EOD personnalisée                            │
│  Sélectionnez les devises de base et de cotation pour ajouter   │
│  une paire uniquement EOD.                                      │
├─────────────────────────────────────────────────────────────────┤
│  ┌─────────────────┐    /    ┌─────────────────┐               │
│  │  🇪🇺 EUR      ▾  │         │  🇺🇸 USD      ▾  │   [Ajouter]  │
│  │     Euro        │         │   US Dollar     │               │
│  └─────────────────┘         └─────────────────┘               │
├─────────────────────────────────────────────────────────────────┤
│  BASE (FROM) - SELECT BASE CURRENCY                             │
│  ┌─────────────────────────────────────────────────────────┐   │
│  │ Rechercher un code ou un nom...                         │   │
│  └─────────────────────────────────────────────────────────┘   │
│                                                                 │
│  Americas - Northern .......................... 1               │
│  Americas - Central ........................... 7               │
│  Americas - Caribbean ......................... 11              │
│  Americas - Southern .......................... 9               │
│  Asia - Western ............................... 11              │
│  Asia - Central ............................... 8               │
│    • AMD  Armenian Dram                                         │
│    • AZN  Azerbaijan Manat                                      │
│    • GEL  Georgian Lari                                         │
│    • KGS  Kyrgyzstani Som                                       │
└─────────────────────────────────────────────────────────────────┘
```

**Nombre de devises par région :**

| Région                     | Nombre |
| -------------------------- | ------ |
| Europe - Northern          | 6      |
| Europe - Western           | 3      |
| Europe - Southern          | 4      |
| Europe - Eastern           | 9      |
| Europe - Legacy (pre-euro) | 12     |
| Americas - Northern        | 1      |
| Americas - Central         | 7      |
| Americas - Caribbean       | 11     |
| Americas - Southern        | 9      |
| Asia - Western             | 11     |
| Asia - Central             | 8+     |

**Favoris :** 55 devises les plus utilisées

#### 6. Mini Wallet (Panneau Droit)

Accès rapide au portefeuille depuis l'interface de trading :

- Solde en USD
- Actions rapides (Envoyer, Recevoir, Convertir, Acheter/Vendre)
- Liste des devises disponibles
- Lien vers les relevés

#### 7. Market News

Section d'actualités agrégées depuis des sources locales :

| Source                        | Langue | Exemple               |
| ----------------------------- | ------ | --------------------- |
| Le Monde                      | fr     | Actualités françaises |
| (autres sources selon région) |        |                       |

Les actualités sont datées et horodatées (ex: "13 janv. 09:51").

#### 5. Transactions Récentes

Historique en temps réel des trades exécutés sur la paire sélectionnée.

| Colonne | Description       |
| ------- | ----------------- |
| Prix    | Prix d'exécution  |
| Montant | Quantité échangée |
| Heure   | Horodatage        |

---

## 🌐 Marchés FX Mondiaux

> Accès via le menu **Trading** → section Marchés

### Vue d'Ensemble

**170+ devises** avec des paires entièrement personnalisables sur chaque devise ISO.

```
┌─────────────────────────────────────────────────────────────────────────────────────┐
│  Marchés FX mondiaux                                                                │
│  170+ devises avec des paires entièrement personnalisables sur chaque devise ISO    │
├─────────────────────────────────────────────────────────────────────────────────────┤
│  [Rechercher des paires de devises...]                         [Ajouter une paire]  │
├─────────────────────────────────────────────────────────────────────────────────────┤
│  MARCHÉ          │  VARIATION SUR 24H  │  Mini-graph  │  VENDRE   │  ACHETER       │
├─────────────────────────────────────────────────────────────────────────────────────┤
│  ✕ 🔵 XRP/RLUSD  │  -0.01151 (-0.56%)  │  📉          │  2.05673  │  2.05790       │
│  ✕ 🔵 XCS/RLUSD  │  +0.01024 (+0.69%)  │  📈          │  1.50596  │  0.00000       │
│  🇪🇺 🇺🇸 EUR/USD  │  -0.00014 (-0.01%)  │  📉          │  1.16293  │  1.17059       │
│  🇪🇺 🇬🇧 EUR/GBP  │  +0.00016 (+0.02%)  │  📈          │  0.86318  │  0.86886       │
│  🇪🇺 🇯🇵 EUR/JPY  │  -0.02100 (-0.01%)  │  📉          │  184.75933│  185.97667     │
│  🇪🇺 🇨🇭 EUR/CHF  │  +0.00015 (+0.02%)  │  📈          │  0.92842  │  0.93454       │
│  🇪🇺 🇦🇺 EUR/AUD  │  +0.00082 (+0.05%)  │  📈          │  1.73610  │  1.74754       │
└─────────────────────────────────────────────────────────────────────────────────────┘
```

### Paires Disponibles

#### Paires Crypto/Stable

| Paire         | Description                 |
| ------------- | --------------------------- |
| **XRP/RLUSD** | XRP contre stablecoin RLUSD |
| **XCS/RLUSD** | Token XCANNES contre RLUSD  |

#### Paires Forex Traditionnelles

| Paire           | Description              |
| --------------- | ------------------------ |
| **EUR/USD**     | Euro / Dollar US         |
| **EUR/GBP**     | Euro / Livre Sterling    |
| **EUR/JPY**     | Euro / Yen Japonais      |
| **EUR/CHF**     | Euro / Franc Suisse      |
| **EUR/AUD**     | Euro / Dollar Australien |
| **GBP/USD**     | Livre / Dollar           |
| **GBP/JPY**     | Livre / Yen              |
| + 170 autres... |                          |

### Colonnes du Tableau

| Colonne           | Description                       |
| ----------------- | --------------------------------- |
| **Marché**        | Paire de devises avec drapeaux    |
| **Variation 24H** | Changement absolu et pourcentage  |
| **Mini-graph**    | Sparkline de tendance             |
| **Vendre**        | Prix Bid (meilleur prix d'achat)  |
| **Acheter**       | Prix Ask (meilleur prix de vente) |

### Actions

| Action                    | Description                   |
| ------------------------- | ----------------------------- |
| **Rechercher**            | Filtrer les paires par nom    |
| **Ajouter une paire**     | Créer une paire personnalisée |
| **Cliquer sur une ligne** | Ouvrir le graphique détaillé  |

---

## 🌍 Internationalisation (i18n)

### Langues Disponibles

| Langue            | Code | Région    |
| ----------------- | ---- | --------- |
| 🇫🇷 **Français**   | FR   | France    |
| 🇪🇸 **Español**    | ES   | Espagne   |
| 🇩🇪 **Deutsch**    | DE   | Allemagne |
| 🇮🇹 **Italiano**   | IT   | Italie    |
| 🇵🇹 **Português**  | PT   | Portugal  |
| 🇳🇱 **Nederlands** | NL   | Pays-Bas  |
| 🇵🇱 **Polski**     | PL   | Pologne   |
| 🇷🇺 **Русский**    | RU   | Russie    |

### Sélecteur de Langue

Accessible via le drapeau dans la barre de navigation (coin supérieur droit).

Organisé par **régions** :

- Europe (principal marché)

---

## 🔐 Connexion Wallet

### Interface de Connexion

```
┌─────────────────────────────────────────────────────────────────┐
│                      Connect Wallet                         ✕  │
├─────────────────────────────────────────────────────────────────┤
│                                                                 │
│       Scannez ce code QR avec l'application XUMM/Xaman          │
│                                                                 │
│              ┌─────────────────────┐                            │
│              │  ▄▄▄▄▄▄▄   ▄▄▄▄▄▄▄  │                            │
│              │  █     █   █     █  │                            │
│              │  █  ✓  █   █     █  │                            │
│              │  █     █   █     █  │                            │
│              │  ▀▀▀▀▀▀▀   ▀▀▀▀▀▀▀  │                            │
│              └─────────────────────┘                            │
│                                                                 │
│  ┌─────────────────────────────────────────────────────────┐   │
│  │          Ouvrir dans l'application XUMM                 │   │
│  └─────────────────────────────────────────────────────────┘   │
│                                                                 │
│                    ⏱️ Expire dans 4:59                          │
│                                                                 │
├─────────────────────────────────────────────────────────────────┤
│  Vous n'avez pas XUMM ?                                         │
│  1. Téléchargez XUMM depuis l'App Store ou Google Play          │
│  2. Créer ou importer votre portefeuille XRPL                   │
│  3. Scannez ce code QR pour connect                             │
└─────────────────────────────────────────────────────────────────┘
```

### Processus de Connexion

| Étape | Action                                                 |
| ----- | ------------------------------------------------------ |
| 1     | Cliquer sur "Connexion" ou "Connecter le portefeuille" |
| 2     | Un QR code s'affiche avec un timer de 5 minutes        |
| 3     | Scanner le QR avec l'app Xaman (XUMM) sur mobile       |
| 4     | Valider la connexion dans l'application mobile         |
| 5     | Le wallet est connecté à XCANNES                       |

### Options de Connexion

| Méthode               | Description                                  |
| --------------------- | -------------------------------------------- |
| **Scanner QR**        | Utiliser la caméra du téléphone              |
| **Ouvrir dans l'app** | Deep link vers l'application (si sur mobile) |

### Prérequis

Pour utiliser XCANNES, vous devez :

1. Télécharger l'application **Xaman** (anciennement XUMM)
2. Créer ou importer un portefeuille XRPL
3. Scanner le QR de connexion

### Sécurité

- ⏱️ Le QR expire après **5 minutes**
- 🔐 Aucune clé privée n'est transmise
- ✅ La connexion est validée sur l'appareil de l'utilisateur
- 🔄 Chaque action critique nécessite une nouvelle signature

---

## ✅ Fonctionnalités Existantes

### Tableau Récapitulatif

| Fonctionnalité            | Description                      | Validation requise |
| ------------------------- | -------------------------------- | ------------------ |
| **Création wallet**       | Connexion via Xaman              | ✅ Oui             |
| **Activation devise**     | Ajouter EUR, USD, etc.           | ✅ Oui             |
| **Réception fonds**       | Recevoir un paiement             | Non                |
| **Envoi fonds**           | Envoyer un paiement              | ✅ Oui             |
| **Demande paiement**      | Créer une facture portable (QR)  | Non                |
| **Paiement via demande**  | Honorer une demande reçue        | ✅ Oui             |
| **Conversion devise**     | Changer EUR→USD, etc.            | ✅ Oui             |
| **Acheter/Vendre fiat**   | On-ramp/off-ramp via MoonPay     | ✅ Oui             |
| **Trading DEX**           | Interface de trading avancée     | ✅ Oui             |
| **Marchés FX**            | 170+ paires de devises           | Non                |
| **Paires personnalisées** | Créer des paires EOD custom      | Non                |
| **Market News**           | Actualités locales agrégées      | Non                |
| **Historique**            | Consulter les transactions       | Non                |
| **Relevés**               | Générer des documents comptables | Non                |

---

### Détail des Fonctionnalités

#### 1. Création et Accès au Wallet

```
[Utilisateur] → Initie connexion → [Xaman] → Valide → [XCANNES]
                                                         ↓
                                               Wallet accessible
                                               • Solde global visible
                                               • Aucune devise active
```

**Comportement :**

- Authentification via Xaman (signature externe)
- Identité XRPL liée au compte
- **Aucune clé privée** ne transite par XCANNES

---

#### 2. Activation d'une Devise

```
[Choisir devise] → [Vérification prérequis] → [Validation utilisateur] → [Signature]
                                                                              ↓
                                                                    CurrencyLine créée
                                                                    Solde initial: 0
```

**Résultat :** La devise apparaît dans la liste, prête à recevoir des fonds.

---

#### 3. Envoi de Fonds (Send assets)

**Interface d'envoi :**

```
┌─────────────────────────────────────────────────────────────────┐
│  Send assets                                    [Mode démo]     │
├─────────────────────────────────────────────────────────────────┤
│  Portefeuille A                                                 │
│  rDEMO_WALLET_A_xxxxxxxxxxxxxxxxxxxxxx                          │
├─────────────────────────────────────────────────────────────────┤
│  [Payer une demande]              [Envoi manuel] ←              │
├─────────────────────────────────────────────────────────────────┤
│  Actif                                                          │
│  ┌─────────────────────────────────────────────────────────┐   │
│  │ RLUSD                                              ▾    │   │
│  └─────────────────────────────────────────────────────────┘   │
│  Solde: 1,000 RLUSD                                             │
│                                                                 │
│  Montant                                                        │
│  ┌─────────────────────────────────────────────────────────┐   │
│  │ 0.0000                                    [MAX] RLUSD   │   │
│  └─────────────────────────────────────────────────────────┘   │
│                                                                 │
│  Destination (adresse XRPL)                                     │
│  ┌─────────────────────────────────────────────────────────┐   │
│  │ rDEMO_WALLET_B_xxxxxxxxxxxxxxxxxxxxxx                   │   │
│  └─────────────────────────────────────────────────────────┘   │
│                                                                 │
│  ┌─────────────────────────────────────────────────────────┐   │
│  │                        Send                             │   │
│  └─────────────────────────────────────────────────────────┘   │
└─────────────────────────────────────────────────────────────────┘
```

**2 modes d'envoi :**

| Mode                  | Description                                          |
| --------------------- | ---------------------------------------------------- |
| **Payer une demande** | Scanner un QR ou charger une demande existante       |
| **Envoi manuel**      | Saisir manuellement l'actif, montant et destinataire |

**Champs envoi manuel :**

| Champ       | Description                               |
| ----------- | ----------------------------------------- |
| Actif       | Sélection de la devise à envoyer          |
| Montant     | Montant à envoyer (bouton MAX disponible) |
| Destination | Adresse XRPL du destinataire              |

---

#### 4. Réception de Fonds (Receive assets)

**Interface de réception :**

```
┌─────────────────────────────────────────────────────────────────┐
│  Receive assets                                 [Mode démo]     │
├─────────────────────────────────────────────────────────────────┤
│  Portefeuille A                                                 │
│  rDEMO_WALLET_A_xxxxxxxxxxxxxxxxxxxxxx                          │
├─────────────────────────────────────────────────────────────────┤
│  [Recevoir] ←                    [Demande de paiement]          │
├─────────────────────────────────────────────────────────────────┤
│                                                                 │
│  Partagez cette adresse XRPL pour recevoir des fonds.           │
│                                                                 │
│              ┌─────────────────────┐                            │
│              │  ▄▄▄▄▄▄▄   ▄▄▄▄▄▄▄  │                            │
│              │  █     █   █     █  │                            │
│              │  █ QR  █   █     █  │                            │
│              │  █     █   █     █  │                            │
│              │  ▀▀▀▀▀▀▀   ▀▀▀▀▀▀▀  │                            │
│              └─────────────────────┘                            │
│                                                                 │
│  ┌─────────────────────────────────────────────────────────┐   │
│  │ rDEMO_WALLET_A_xxxxxxxxxxxxxxxxxxxxxx                   │   │
│  └─────────────────────────────────────────────────────────┘   │
│                                                                 │
│                    [Copier l'adresse]                           │
└─────────────────────────────────────────────────────────────────┘
```

**2 onglets :**

| Onglet                  | Description                                      |
| ----------------------- | ------------------------------------------------ |
| **Recevoir**            | Affiche QR code et adresse pour réception simple |
| **Demande de paiement** | Créer une demande avec montant spécifique        |

---

#### 5. Payer une Demande (Pay Request)

**Interface de paiement de demande :**

```
┌─────────────────────────────────────────────────────────────────┐
│  Pay Request                                    [Mode démo]     │
├─────────────────────────────────────────────────────────────────┤
│  [Payer une demande] ←                   [Envoi manuel]         │
├─────────────────────────────────────────────────────────────────┤
│                                                                 │
│  Scanner un code QR                                             │
│  ┌─────────────────────────────────────────────────────────┐   │
│  │ ⚠️ Camera is blocked on HTTP. Use HTTPS (or localhost)  │   │
│  │    or upload a QR image below.                          │   │
│  │                                                         │   │
│  │ Comment activer la caméra :                             │   │
│  │ • Chrome/Safari : icône 🔒 → Paramètres → Caméra        │   │
│  │ • Firefox : icône 🔒 → Autorisations → Caméra           │   │
│  └─────────────────────────────────────────────────────────┘   │
│                                                                 │
│  ─────────────────────── ou ───────────────────────            │
│                                                                 │
│  Indiquez votre code de paiement                                │
│  [+ Charger une image QR]                                       │
│  ┌─────────────────────────────────────────────────────────┐   │
│  │ xcannes-payreq:... / JSON                               │   │
│  └─────────────────────────────────────────────────────────┘   │
│                                                                 │
│                    [Charger la demande]                         │
└─────────────────────────────────────────────────────────────────┘
```

**3 méthodes pour charger une demande :**

| Méthode             | Description                                 |
| ------------------- | ------------------------------------------- |
| **Scanner QR**      | Utiliser la caméra (nécessite HTTPS)        |
| **Upload image**    | Charger une image QR depuis l'appareil      |
| **Saisie manuelle** | Coller le code `xcannes-payreq:...` ou JSON |

---

#### 6. Créer une Demande de Paiement (Request payment)

**Interface de création de demande :**

```
┌─────────────────────────────────────────────────────────────────┐
│  Request payment                                [Mode démo]     │
├─────────────────────────────────────────────────────────────────┤
│  Portefeuille A                                                 │
│  rDEMO_WALLET_A_xxxxxxxxxxxxxxxxxxxxxx                          │
├─────────────────────────────────────────────────────────────────┤
│  [Recevoir]                        [Demande de paiement] ←      │
├─────────────────────────────────────────────────────────────────┤
│                                                                 │
│  Créez une demande de paiement à envoyer à un autre wallet.     │
│                                                                 │
│  Montant                            Devise                      │
│  ┌─────────────────────┐           ┌─────────────────────┐     │
│  │ 0.00           [+-] │           │ RLUSD            ▾  │     │
│  └─────────────────────┘           └─────────────────────┘     │
│                                                                 │
│  Mémo (optionnel)                                               │
│  ┌─────────────────────────────────────────────────────────┐   │
│  │ Paiement pour...                                        │   │
│  └─────────────────────────────────────────────────────────┘   │
│                                                                 │
│  Envoyer la demande via :                                       │
│  ┌─────────────────────┐    ┌─────────────────────┐            │
│  │   📱 Code QR        │    │   🔗 Lien           │            │
│  └─────────────────────┘    └─────────────────────┘            │
│                                                                 │
│  ┌─────────────────────────────────────────────────────────┐   │
│  │                  Générer une demande                    │   │
│  └─────────────────────────────────────────────────────────┘   │
│                                                                 │
│  Generate a QR code that can be scanned to pay you.             │
└─────────────────────────────────────────────────────────────────┘
```

**Champs du formulaire :**

| Champ       | Description                          | Obligatoire |
| ----------- | ------------------------------------ | ----------- |
| **Montant** | Montant à demander                   | ✅ Oui      |
| **Devise**  | Devise de la demande (RLUSD, EUR...) | ✅ Oui      |
| **Mémo**    | Description/référence du paiement    | ❌ Non      |

**Modes de partage :**

| Mode           | Description                         |
| -------------- | ----------------------------------- |
| 📱 **Code QR** | QR scannable par l'application      |
| 🔗 **Lien**    | URL partageable (message, email...) |

**Format généré :** `xcannes-payreq:...` ou JSON

---

#### 7. Conversion de Devises (Convertir des actifs)

**Interface de conversion :**

```
┌─────────────────────────────────────────────────────────────────┐
│  Convertir des actifs                           [Mode démo]     │
├─────────────────────────────────────────────────────────────────┤
│  Portefeuille A                                                 │
│  rDEMO_WALLET_A_xxxxxxxxxxxxxxxxxxxxxx                          │
├─────────────────────────────────────────────────────────────────┤
│  [Convertir] ←                          [Lignes de devises]     │
├─────────────────────────────────────────────────────────────────┤
│                                                                 │
│  Base                                                           │
│  ┌─────────────────────────────────────────────────────────┐   │
│  │ EUR                                                     │   │
│  └─────────────────────────────────────────────────────────┘   │
│                                                                 │
│  Cotation                                                       │
│  ┌─────────────────────────────────────────────────────────┐   │
│  │ RLUSD                                                   │   │
│  └─────────────────────────────────────────────────────────┘   │
│                                                                 │
│  Montant                                                        │
│  ┌─────────────────────────────────────────────────────────┐   │
│  │ 0.0000                                            EUR   │   │
│  └─────────────────────────────────────────────────────────┘   │
│                                                                 │
│  ┌─────────────────────────────────────────────────────────┐   │
│  │              Convert (demo, no real tx)                 │   │
│  └─────────────────────────────────────────────────────────┘   │
└─────────────────────────────────────────────────────────────────┘
```

**Champs de conversion :**

| Champ        | Description                           |
| ------------ | ------------------------------------- |
| **Base**     | Devise source (celle que vous donnez) |
| **Cotation** | Devise cible (celle que vous recevez) |
| **Montant**  | Quantité à convertir                  |

> ⚠️ Le taux est **figé au moment de la confirmation**, jamais implicite.

---

#### 8. Gestion des Lignes de Devises

**Interface de gestion des lignes :**

```
┌─────────────────────────────────────────────────────────────────┐
│  Lignes de devises                              [Mode démo]     │
├─────────────────────────────────────────────────────────────────┤
│  Portefeuille A                                                 │
│  rDEMO_WALLET_A_xxxxxxxxxxxxxxxxxxxxxx                          │
├─────────────────────────────────────────────────────────────────┤
│  [Convertir]                            [Lignes de devises] ←   │
├─────────────────────────────────────────────────────────────────┤
│                                                                 │
│  Choisissez les devises que vous souhaitez activer.             │
│  Une ligne peut exister avec 0 RLUSD.                           │
│                                                                 │
│  Devises disponibles                                            │
│  ┌─────────────────────────────────────────────────────────┐   │
│  │ 🏳️ Sélectionnez une devise à activer...              ▾  │   │
│  └─────────────────────────────────────────────────────────┘   │
│                                                                 │
│              [Activer la ligne de devise]                       │
│                                                                 │
│  ⚠️ Activer une ligne implique un paiement de 0.20 XCS         │
│     (paiement on-chain).                                        │
├─────────────────────────────────────────────────────────────────┤
│  Lignes de devises (allocations RLUSD)              [Rafraîchir]│
│  ┌─────────────┬─────────────┬─────────────┐                   │
│  │  On-chain   │   Alloué    │ Non alloué  │                   │
│  │    1,000    │ 1,208.45    │      0      │                   │
│  └─────────────┴─────────────┴─────────────┘                   │
│                                                                 │
│  ┌─────────────────────────────────────────────────────────┐   │
│  │ EUR — 490.035 RLUSD                                  ▾  │   │
│  └─────────────────────────────────────────────────────────┘   │
│  ┌─────────────────────────────────────────────────────────┐   │
│  │ EUR                                       [Supprimer]   │   │
│  │ 490.035 RLUSD                                           │   │
│  └─────────────────────────────────────────────────────────┘   │
└─────────────────────────────────────────────────────────────────┘
```

**Métriques d'allocation :**

| Métrique       | Description                                 |
| -------------- | ------------------------------------------- |
| **On-chain**   | RLUSD réellement détenu sur le ledger       |
| **Alloué**     | RLUSD distribué aux lignes de devises       |
| **Non alloué** | RLUSD disponible pour nouvelles allocations |

**Coût d'activation :**

- ⚠️ **0.20 XCS** payés par ligne de devise activée (wallet XCANNES)

**Actions disponibles :**

| Action         | Description                              |
| -------------- | ---------------------------------------- |
| **Activer**    | Ajouter une nouvelle devise au wallet    |
| **Supprimer**  | Désactiver une ligne de devise existante |
| **Rafraîchir** | Mettre à jour les allocations            |

---

#### 9. Passerelle Fiat — Acheter/Vendre (Buy/Sell)

**Interface de la passerelle fiat :**

```
┌─────────────────────────────────────────────────────────────────┐
│  Passerelle fiat                                [Mode démo]     │
├─────────────────────────────────────────────────────────────────┤
│  Portefeuille A                                                 │
│  rDEMO_WALLET_A_xxxxxxxxxxxxxxxxxxxxxx                          │
├─────────────────────────────────────────────────────────────────┤
│  ┌─────────────────────────┐  ┌─────────────────────────┐      │
│  │  + Acheter des cryptos  │  │  → Vendre des cryptos   │      │
│  │     Fiat → Crypto       │  │     Crypto → Fiat       │      │
│  └─────────────────────────┘  └─────────────────────────┘      │
├─────────────────────────────────────────────────────────────────┤
│                                                                 │
│  Sélectionnez une cryptomonnaie                                 │
│  ┌─────────────────────────────────────────────────────────┐   │
│  │ RLUSD Stablecoin                                     ▾  │   │
│  └─────────────────────────────────────────────────────────┘   │
│                                                                 │
│  ┌─────────────────────┐    ┌─────────────────────┐            │
│  │  Acheter avec Fiat  │    │   Acheter RLUSD     │            │
│  └─────────────────────┘    └─────────────────────┘            │
│                                                                 │
│  Devise fiat                                                    │
│  ┌─────────────────────────────────────────────────────────┐   │
│  │ USD                                                  ▾  │   │
│  └─────────────────────────────────────────────────────────┘   │
│                                                                 │
│  Montant à payer                                                │
│  ┌─────────────────────────────────────────────────────────┐   │
│  │ 100                                              USD    │   │
│  └─────────────────────────────────────────────────────────┘   │
│  Minimum : $20 USD (ou équivalent)                                              │
│                                                                 │
│  Portefeuille de destination                                    │
│  ┌─────────────────────────────────────────────────────────┐   │
│  │ rDEMO_WALLET_A_xxxxxxxxxxxxxxxxxxxxxx                   │   │
│  └─────────────────────────────────────────────────────────┘   │
│                                                                 │
│  ⚠️ Demo mode: no MoonPay redirect. The buy is simulated.      │
│                                                                 │
│  ┌─────────────────────────────────────────────────────────┐   │
│  │                   Simuler l'achat                       │   │
│  └─────────────────────────────────────────────────────────┘   │
└─────────────────────────────────────────────────────────────────┘
```

**2 directions :**

| Direction   | Flux          | Description                                          |
| ----------- | ------------- | ---------------------------------------------------- |
| **Acheter** | Fiat → Crypto | Convertir fiat en RLUSD/XRP (toutes devises MoonPay) |
| **Vendre**  | Crypto → Fiat | Convertir RLUSD/XRP en fiat (toutes devises MoonPay) |

**Interface de vente :**

```
┌─────────────────────────────────────────────────────────────────┐
│  Passerelle fiat                                [Mode démo]     │
├─────────────────────────────────────────────────────────────────┤
│  ┌─────────────────────────┐  ┌─────────────────────────┐      │
│  │  + Acheter des cryptos  │  │  → Vendre des cryptos   │ ←    │
│  │     Fiat → Crypto       │  │     Crypto → Fiat  🟠   │      │
│  └─────────────────────────┘  └─────────────────────────┘      │
├─────────────────────────────────────────────────────────────────┤
│                                                                 │
│  Sélectionnez la cryptomonnaie à vendre                         │
│  ┌─────────────────────────────────────────────────────────┐   │
│  │ RLUSD Stablecoin                                     ▾  │   │
│  └─────────────────────────────────────────────────────────┘   │
│                                                                 │
│  Montant à vendre                                               │
│  ┌─────────────────────────────────────────────────────────┐   │
│  │ 0.00                                           RLUSD    │   │
│  └─────────────────────────────────────────────────────────┘   │
│  Minimum : 20 RLUSD                                             │
│                                                                 │
│                            ⬇️                                   │
│                                                                 │
│  Recevoir en (devise fiat)                                      │
│  ┌─────────────────────────────────────────────────────────┐   │
│  │ USD                                                  ▾  │   │
│  └─────────────────────────────────────────────────────────┘   │
│  (Toutes les devises MoonPay disponibles)                       │
│                                                                 │
│  Depuis le portefeuille                                         │
│  ┌─────────────────────────────────────────────────────────┐   │
│  │ rDEMO_WALLET_A_xxxxxxxxxxxxxxxxxxxxxx                   │   │
│  └─────────────────────────────────────────────────────────┘   │
│                                                                 │
│  🔶 Demo mode: the sell is simulated (no bank transfer).        │
│                                                                 │
│  ┌─────────────────────────────────────────────────────────┐   │
│  │                   Simuler la vente                      │   │
│  └─────────────────────────────────────────────────────────┘   │
└─────────────────────────────────────────────────────────────────┘
```

**Cryptomonnaies disponibles :**

- RLUSD Stablecoin
- XRP

**Devises fiat supportées (achat et vente) :**

> Toutes les devises fiat acceptées par **MoonPay** sont disponibles.
> Les principales incluent : USD, EUR, GBP, CAD, AUD, CHF, BRL, MXN, etc.
> La liste complète dépend de la région et du mode de paiement.

**Partenaire d'intégration :** **MoonPay**

**Limites :**

| Direction | Minimum                          |
| --------- | -------------------------------- |
| **Achat** | $5 USD (ou équivalent en fiat)   |
| **Vente** | Minimum effectif selon MoonPay   |

**Modes d'achat :**

| Mode                    | Description                                   |
| ----------------------- | --------------------------------------------- |
| **Acheter avec [Fiat]** | Payer dans la devise fiat choisie via MoonPay |
| **Acheter [Crypto]**    | Achat direct de la crypto sélectionnée        |

---

#### 10. Relevés par Devise (Statement)

**Interface du relevé par devise :**

```
┌─────────────────────────────────────────────────────────────────┐
│  🔵 RLUSD Relevé                                [Mode démo]     │
│     Ripple USD Stablecoin                                       │
├─────────────────────────────────────────────────────────────────┤
│  Titulaire du compte    │  Période du relevé   │  Solde         │
│  Wallet                 │  January 2026     ▾  │  1,000.00 RLUSD│
│  rDEMO_WALLET_A_xxx...  │                      │  ≈ 1,000.00USD │
├─────────────────────────────────────────────────────────────────┤
│  [Tous (0)]  [Crédits (0)]  [Débits (0)]  [Conversions (0)]     │
├─────────────────────────────────────────────────────────────────┤
│  Date       │  Description  │  Montant         │  Solde         │
│─────────────────────────────────────────────────────────────────│
│                    Aucune transaction trouvée                   │
├─────────────────────────────────────────────────────────────────┤
│              Généré le 1/13/2026, 11:42:22 AM                   │
│              ✅ Vérifié sur le XRP Ledger                       │
│              ID du document: [hash]                             │
├─────────────────────────────────────────────────────────────────┤
│  [📄 PDF]                               [🖨️ Imprimer]           │
└─────────────────────────────────────────────────────────────────┘
```

**Filtres de transactions :**

| Filtre          | Description                      |
| --------------- | -------------------------------- |
| **Tous**        | Toutes les transactions          |
| **Crédits**     | Réceptions uniquement            |
| **Débits**      | Envois uniquement                |
| **Conversions** | Conversions de/vers cette devise |

**Colonnes du tableau :**

| Colonne     | Description                       |
| ----------- | --------------------------------- |
| Date        | Horodatage de la transaction      |
| Description | Nature de l'opération             |
| Montant     | Montant crédité (+) ou débité (-) |
| Solde       | Solde après opération             |

**Vérification blockchain :**

- ✅ "Vérifié sur le XRP Ledger"
- ID du document unique (hash)

**Export :**

- 📄 PDF
- 🖨️ Imprimer

---

## 🔄 Flux Utilisateur Détaillés

### F1. Premier Accès (Onboarding)

```
┌─────────────────────────────────────────────────────────────────┐
│ ÉTAPE 1: Connexion                                              │
│ • Utilisateur ouvre XCANNES                                     │
│ • Clique "Se connecter"                                         │
│ • Xaman s'ouvre pour authentification                            │
│ • Utilisateur valide dans Xaman                                  │
└─────────────────────────────────────────────────────────────────┘
                              ↓
┌─────────────────────────────────────────────────────────────────┐
│ ÉTAPE 2: Wallet vierge                                          │
│ • Wallet accessible                                             │
│ • Solde global: 0                                               │
│ • Aucune devise active                                          │
│ → Proposition: "Activer votre première devise"                  │
└─────────────────────────────────────────────────────────────────┘
```

---

### F2. Paiement Standard

```
┌────────────────┐     ┌────────────────┐     ┌────────────────┐
│  Utilisateur   │     │    XCANNES     │     │      Xaman      │
│    (Payeur)    │     │  (Interface)   │     │  (Signature)   │
└───────┬────────┘     └───────┬────────┘     └───────┬────────┘
        │                      │                      │
        │  1. Saisir montant   │                      │
        │──────────────────────>                      │
        │                      │                      │
        │  2. Récapitulatif    │                      │
        │<──────────────────────                      │
        │                      │                      │
        │  3. Confirmer        │                      │
        │──────────────────────>                      │
        │                      │                      │
        │                      │  4. Demande signature│
        │                      │──────────────────────>
        │                      │                      │
        │                      │  5. Signature        │
        │                      │<──────────────────────
        │                      │                      │
        │  6. Confirmation     │                      │
        │<──────────────────────                      │
```

---

### F3. Paiement Sans Devise Locale

**Scénario :** L'utilisateur veut payer en USD mais n'a que des EUR.

```
┌─────────────────────────────────────────────────────────────────┐
│ DÉTECTION                                                       │
│ • Le système détecte l'absence de devise USD                    │
│ • Une conversion EUR → USD est PROPOSÉE (jamais forcée)         │
└─────────────────────────────────────────────────────────────────┘
                              ↓
┌─────────────────────────────────────────────────────────────────┐
│ AFFICHAGE TRANSPARENT                                           │
│ • Montant en USD demandé                                        │
│ • Équivalent en EUR (source)                                    │
│ • Taux de conversion                                            │
│ • Frais éventuels                                               │
└─────────────────────────────────────────────────────────────────┘
                              ↓
┌─────────────────────────────────────────────────────────────────┐
│ VALIDATION UTILISATEUR                                          │
│ • L'utilisateur valide OU annule                                │
│ • Si validation: signature Xaman                                 │
│ • Conversion + Paiement exécutés                                │
└─────────────────────────────────────────────────────────────────┘
```

> ⚠️ **Règle absolue :** Jamais de conversion implicite. Tout est affiché.

---

### F4. Erreur - Devise Non Activée

**Scénario :** Un paiement arrive dans une devise que l'utilisateur n'a pas activée.

```
┌─────────────────────────────────────────────────────────────────┐
│ 1. DÉTECTION                                                    │
│    Le système détecte que la devise n'est pas active            │
└─────────────────────────────────────────────────────────────────┘
                              ↓
┌─────────────────────────────────────────────────────────────────┐
│ 2. EXPLICATION CLAIRE                                           │
│    "Vous avez reçu un paiement en [DEVISE].                     │
│     Cette devise n'est pas encore activée sur votre compte."    │
└─────────────────────────────────────────────────────────────────┘
                              ↓
┌─────────────────────────────────────────────────────────────────┐
│ 3. ACTION PROPOSÉE                                              │
│    "Activer cette devise maintenant ?"                          │
│    [Activer] [Plus tard]                                        │
└─────────────────────────────────────────────────────────────────┘
                              ↓
┌─────────────────────────────────────────────────────────────────┐
│ 4. RÉSOLUTION                                                   │
│    • Si activation: devise créée, paiement traité               │
│    • Aucun fonds perdu dans tous les cas                        │
└─────────────────────────────────────────────────────────────────┘
```

---

## 🔜 Roadmap - Fonctionnalités Prévues

### Priorité Haute

| Fonctionnalité      | Description                                 | Impact          |
| ------------------- | ------------------------------------------- | --------------- |
| **Mode Commerçant** | Demandes de paiement pro, relevés distincts | 🛒 Commerce     |
| **Comptes Pro**     | Séparation perso/pro, libellés TVA          | 📊 Comptabilité |
| **Multi-signature** | Plusieurs signataires, règles configurables | 🔐 Sécurité     |

### Priorité Moyenne

| Fonctionnalité         | Description                          | Impact     |
| ---------------------- | ------------------------------------ | ---------- |
| **Mode Lecture Seule** | Accès audit/comptable sans signature | 📋 Audit   |
| **Notifications**      | Alertes réception, seuils, échecs    | 🔔 UX      |
| **Historique Enrichi** | Catégories, notes, recherche avancée | 📈 Analyse |

### Priorité Basse

| Fonctionnalité         | Description                            | Impact              |
| ---------------------- | -------------------------------------- | ------------------- |
| **Multi-réseaux**      | Abstraction blockchain (pas que XRPL)  | 🌐 Évolutivité      |
| **Paramétrage Avancé** | Modes simple/expert, devise par défaut | ⚙️ Personnalisation |
| **Gouvernance**        | Activation/désactivation features      | 🏛️ Évolution        |

---

### Détail des Fonctionnalités Prévues

#### Mode Commerçant

```
Commerçant                              Client
    │                                      │
    │  1. Créer demande de paiement pro    │
    │  ─────────────────────────────────>  │
    │                                      │
    │  • Montant fixe ou variable          │
    │  • Réutilisable                      │
    │  • Identification commerçant         │
    │                                      │
    │  2. Client scanne et paie            │
    │  <─────────────────────────────────  │
    │                                      │
    │  3. Relevé distinct commerçant       │
    │  (traçabilité complète)              │
```

#### Multi-Signature

```
Transaction critique
        │
        ├── Signataire 1 ✅
        │
        ├── Signataire 2 ✅
        │
        └── Règle: 2/3 requis → Transaction exécutée
```

---

## ⚠️ Gestion des Erreurs

### Principe Fondamental

> **Aucune erreur technique brute** ne doit être affichée à l'utilisateur.

### Table de Traduction

| Erreur Technique       | Message Utilisateur                                       |
| ---------------------- | --------------------------------------------------------- |
| `Trustline missing`    | "Cette devise n'est pas encore activée sur votre compte." |
| `Insufficient balance` | "Solde insuffisant pour effectuer cette opération."       |
| `Transaction failed`   | "L'opération n'a pas pu aboutir. Veuillez réessayer."     |
| `Network error`        | "Problème de connexion. Vérifiez votre internet."         |
| `Invalid address`      | "L'adresse du destinataire semble incorrecte."            |

### Structure d'une Erreur UX

```
┌─────────────────────────────────────────────────────────────────┐
│ ⚠️ [Titre clair]                                                │
├─────────────────────────────────────────────────────────────────┤
│ [Explication en langage simple]                                 │
├─────────────────────────────────────────────────────────────────┤
│ [Action corrective suggérée]                                    │
│                                                                 │
│                              [Bouton action] [Fermer]           │
└─────────────────────────────────────────────────────────────────┘
```

---

## ✅ Règle de Séquençage

> **Aucune action financière ne peut être compressée en une seule étape invisible.**

Chaque flux doit être :

1. Visible
2. Explicite
3. Validé par l'utilisateur
4. Traçable

---

_Documentation XCANNES — Section Guide Fonctionnel_
