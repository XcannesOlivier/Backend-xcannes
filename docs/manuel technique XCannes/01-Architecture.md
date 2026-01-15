# 📘 XCANNES — Architecture & Entités

> Ce document définit toutes les entités du système et leurs relations.

---

## 🏗️ Vue d'Ensemble de l'Architecture

```
┌──────────────────────────────────────────────────────────────────────────┐
│                              UTILISATEUR                                  │
│                    (Pense en argent, devises, paiements)                 │
└────────────────────────────────┬─────────────────────────────────────────┘
                                 │
                                 ▼
┌──────────────────────────────────────────────────────────────────────────┐
│                           INTERFACE XCANNES                               │
│  ┌─────────────┐  ┌─────────────┐  ┌─────────────┐  ┌─────────────┐      │
│  │   Wallet    │  │   Payment   │  │    DEX      │  │  Statement  │      │
│  │   View      │  │   System    │  │   Engine    │  │   Generator │      │
│  └─────────────┘  └─────────────┘  └─────────────┘  └─────────────┘      │
└────────────────────────────────┬─────────────────────────────────────────┘
                                 │
                                 ▼
┌──────────────────────────────────────────────────────────────────────────┐
│                         COUCHE D'ABSTRACTION                              │
│              (Traduit concepts utilisateur ↔ concepts XRPL)              │
└────────────────────────────────┬─────────────────────────────────────────┘
                                 │
                                 ▼
┌──────────────────────────────────────────────────────────────────────────┐
│                              XRPL + Xaman                                  │
│                 (Blockchain, signatures, transactions)                    │
└──────────────────────────────────────────────────────────────────────────┘
```

---

## 📦 Entités Principales

### 1. Wallet (Portefeuille)

| Attribut       | Description                                                    |
| -------------- | -------------------------------------------------------------- |
| **Définition** | Espace personnel d'un utilisateur, son compte financier global |
| **Identité**   | Adresse XRPL unique                                            |
| **Contenu**    | Liste de CurrencyLines, historique, paramètres                 |
| **Principe**   | Non-custodial strict — aucune action sans signature            |

```
Wallet
├── Identité XRPL (adresse)
├── CurrencyLines[] (devises activées)
├── Transactions[] (historique)
└── Settings (paramètres utilisateur)
```

**Relations :**

- Contient plusieurs `CurrencyLine`
- Génère des `Statement`
- Utilise le `DEX Engine` pour conversions
- Interagit avec le `Payment System`

---

### 2. CurrencyLine (Ligne de Devise)

| Attribut       | Description                              |
| -------------- | ---------------------------------------- |
| **Définition** | Une devise locale activée dans un wallet |
| **Code**       | ISO (EUR, USD, MXN, XAF...)              |
| **Solde**      | Montant disponible dans cette devise     |
| **Historique** | Transactions spécifiques à cette devise  |
| **Allocation** | Montant RLUSD alloué à cette ligne       |

```
CurrencyLine
├── code: string (EUR, USD...)
├── balance: number
├── stableValue: number (équivalent RLUSD)
├── allocation: number (RLUSD alloué)
├── transactions: Transaction[]
└── trustline: Trustline (technique, invisible)
```

**Contraintes :**

- ⚠️ Doit être **explicitement activée** par l'utilisateur
- ⚠️ Nécessite une trustline sous-jacente (abstrait)
- ⚠️ Ne peut pas exister sans Wallet
- ⚠️ **Coût d'activation : 0.20 XCS** (paiement on-chain)

**Métriques d'allocation :**

| Métrique       | Description                                 |
| -------------- | ------------------------------------------- |
| **On-chain**   | RLUSD réellement détenu sur le ledger       |
| **Alloué**     | RLUSD distribué aux lignes de devises       |
| **Non alloué** | RLUSD disponible pour nouvelles allocations |

---

### 3. StableUnit (Unité Stable)

| Attribut       | Description                                          |
| -------------- | ---------------------------------------------------- |
| **Définition** | Unité de valeur de référence globale (USD via RLUSD) |
| **Rôle**       | Stabilité comptable, agrégation multi-devises        |
| **Visibilité** | **Invisible par défaut** pour l'utilisateur          |

**Utilisation :**

- Calcul du solde global
- Génération des relevés
- Comparaisons dans le temps
- Base de conversion DEX

> ⚠️ La StableUnit ne remplace **JAMAIS** la devise locale dans l'UX

---

### 4. Transaction

| Attribut       | Description                            |
| -------------- | -------------------------------------- |
| **Définition** | Opération financière validée et signée |
| **Types**      | Envoi, Réception, Conversion, Paiement |
| **Propriétés** | Montant, devise, timestamp, signature  |

```
Transaction
├── type: 'send' | 'receive' | 'convert' | 'payment'
├── amount: number
├── currency: string
├── timestamp: Date
├── signature: string
├── counterparty?: string
└── memo?: string
```

**Contraintes :**

- ✅ Toujours validée par l'utilisateur
- ✅ Toujours traçable on-chain
- ✅ **Immuable** — jamais modifiable après création

---

### 5. PaymentRequest (Demande de Paiement)

| Attribut       | Description                                   |
| -------------- | --------------------------------------------- |
| **Définition** | Instruction de paiement portable et explicite |
| **Format**     | Partageable via QR code ou lien               |
| **État**       | Active → Utilisée ou Expirée                  |

```
PaymentRequest
├── amount: number
├── currency: string
├── beneficiary: string (adresse wallet)
├── memo?: string
├── expiresAt?: Date
└── status: 'active' | 'used' | 'expired'
```

**Contraintes :**

- Ne déclenche **aucune action** sans validation du payeur
- Peut être annulée ou expirer
- Aucun mouvement de fonds à la création

---

### 6. Statement (Relevé)

| Attribut       | Description                    |
| -------------- | ------------------------------ |
| **Définition** | Document de synthèse comptable |
| **Usage**      | Support légal, fiscal, audit   |
| **Format**     | Exportable (PDF, CSV...)       |

```
Statement
├── period: { start: Date, end: Date }
├── currency: string | 'global'
├── transactions: Transaction[]
├── openingBalance: number
├── closingBalance: number
└── stableValueTotal: number (en RLUSD)
```

**Contraintes :**

- ✅ Toujours cohérent avec le ledger
- ✅ Toujours exportable
- ❌ **Jamais modifiable**

---

## 🔧 Entités Techniques (Abstraites)

### DEX Engine

| Attribut       | Description                                                      |
| -------------- | ---------------------------------------------------------------- |
| **Rôle**       | Moteur de conversion et d'exécution                              |
| **Fonction**   | Fournir les taux, assurer la liquidité, exécuter les conversions |
| **Visibilité** | Service invisible — **jamais central dans l'UX**                 |

> Le DEX est un **service**, pas un **produit**. Pas de trading, pas de graphiques spéculatifs.

---

### FXPair (Paire de Devises)

| Attribut       | Description                                        |
| -------------- | -------------------------------------------------- |
| **Définition** | Relation de conversion entre deux devises          |
| **Contenu**    | Devise base, devise cotation, taux actuel          |
| **Contrainte** | Toujours affichée **clairement**, jamais implicite |

```
FXPair
├── baseCurrency: string
├── quoteCurrency: string
├── rate: number
├── spread: number
└── timestamp: Date
```

---

### Trustline (Technique XRPL)

| Attribut          | Description                                       |
| ----------------- | ------------------------------------------------- |
| **Définition**    | Dépendance technique XRPL pour activer une devise |
| **Visibilité**    | **Jamais exposée** directement à l'utilisateur    |
| **Traduction UX** | "Activer une devise" (pas "créer une trustline")  |

**Messages utilisateur :**

- ❌ `"Trustline missing"`
- ✅ `"Cette devise n'est pas encore activée sur votre compte."`

---

## 🏭 Infrastructure Technique

> Section optionnelle pour profils experts : règlement, unité stable, sources de prix.

### Configuration Système

| Paramètre           | Valeur                  | Description                                |
| ------------------- | ----------------------- | ------------------------------------------ |
| **Règlement**       | XRPL                    | XRP Ledger comme infrastructure blockchain |
| **Unité stable**    | RLUSD                   | Stablecoin de référence indexé USD         |
| **Sources de prix** | Pyth + FX EOD (secours) | Oracles de prix en temps réel              |
| **Marchés**         | DEX + WebSocket         | Données temps réel via WebSocket           |
| **Passerelle fiat** | MoonPay                 | On-ramp/off-ramp pour acheter/vendre       |

### Taux de Change (Exemple)

| Paire   | Taux    | Variation |
| ------- | ------- | --------- |
| EUR/USD | 1.16682 | -0.03%    |
| EUR/GBP | 0.86613 | +0%       |

### Passerelle Fiat (MoonPay)

| Paramètre              | Valeur                                        |
| ---------------------- | --------------------------------------------- |
| **Partenaire**         | MoonPay                                       |
| **Directions**         | Fiat → Crypto (achat) / Crypto → Fiat (vente) |
| **Minimum**            | $20 USD                                       |
| **Cryptos supportées** | RLUSD, XRP                                    |

---

## 🌍 Devises Supportées

### Types d'Actifs

| Type              | Badge           | Description                     | Exemples                          |
| ----------------- | --------------- | ------------------------------- | --------------------------------- |
| **Stablecoin**    | `Stablecoin`    | Devise stable indexée USD       | RLUSD                             |
| **Exchange Rate** | `Exchange Rate` | Devise fiat avec taux de change | EUR, MXN, XAF, PHP, GBP, NGN, ARS |
| **Platform**      | `Platform`      | Token natif de la plateforme    | XCS                               |
| **Crypto**        | —               | Cryptomonnaie native            | XRP                               |

### Liste Complète des Devises

| Code      | Nom            | Type          | Région/Usage              |
| --------- | -------------- | ------------- | ------------------------- |
| **RLUSD** | Ripple USD     | Stablecoin    | Référence globale         |
| **EUR**   | Euro           | Exchange Rate | Europe                    |
| **USD**   | Dollar US      | Exchange Rate | États-Unis                |
| **MXN**   | Peso mexicain  | Exchange Rate | Mexique                   |
| **XAF**   | Franc CFA      | Exchange Rate | Afrique centrale          |
| **PHP**   | Peso philippin | Exchange Rate | Philippines               |
| **GBP**   | Livre sterling | Exchange Rate | Royaume-Uni               |
| **NGN**   | Naira nigérian | Exchange Rate | Nigeria                   |
| **ARS**   | Peso argentin  | Exchange Rate | Argentine                 |
| **XCS**   | XCANNES Token  | Platform      | Token plateforme          |
| **XRP**   | XRP            | Crypto        | Cryptomonnaie native XRPL |

---

## 📊 Relevé Global (Statement)

### Structure d'un Relevé

```
┌─────────────────────────────────────────────────────────────────────────┐
│  🌍 Relevé global                                    [Mode démo]        │
├─────────────────────────────────────────────────────────────────────────┤
│  Titulaire du compte    │  Période du relevé    │  Actifs totaux       │
│  Wallet                 │  January 2026      ▾  │  ≈ 2,240.24 USD      │
│  rDEMO_WALLET_A_xxx...  │                       │  7 Devises           │
├─────────────────────────────────────────────────────────────────────────┤
│  [Trier par solde]  [Trier par nom]                                     │
├─────────────────────────────────────────────────────────────────────────┤
│  Actif  │  Type           │  Solde      │  ≈ Valeur USD  │  Action     │
│  XAF    │  Exchange Rate  │  180,000.00 │  $319.93       │  [Relevé]   │
│  MXN    │  Exchange Rate  │  6,200.00   │  $346.27       │  [Relevé]   │
│  PHP    │  Exchange Rate  │  3,100.00   │  $52.21        │  [Relevé]   │
│  RLUSD  │  Stablecoin     │  1,000.00   │  $1,000.00     │  [Relevé]   │
│  EUR    │  Exchange Rate  │  420.00     │  $490.03       │  [Relevé]   │
│  XCS    │  Platform       │  250.00     │  $25.00        │  [Relevé]   │
├─────────────────────────────────────────────────────────────────────────┤
│                        Généré le 1/13/2026, 11:41:18 AM                 │
├─────────────────────────────────────────────────────────────────────────┤
│  [📄 Exporter en PDF]    [🖨️ Imprimer]                                  │
└─────────────────────────────────────────────────────────────────────────┘
```

### Fonctionnalités du Relevé

| Action              | Description                                   |
| ------------------- | --------------------------------------------- |
| **Trier par solde** | Afficher les devises par montant décroissant  |
| **Trier par nom**   | Afficher les devises par ordre alphabétique   |
| **Voir le relevé**  | Accéder au détail des transactions par devise |
| **Exporter en PDF** | Télécharger le relevé au format PDF           |
| **Imprimer**        | Impression directe du relevé                  |

---

## 🔗 Diagramme de Relations

```
                    ┌─────────────────┐
                    │     WALLET      │
                    │  (Utilisateur)  │
                    └────────┬────────┘
                             │
           ┌─────────────────┼─────────────────┐
           │                 │                 │
           ▼                 ▼                 ▼
    ┌──────────────┐  ┌──────────────┐  ┌──────────────┐
    │ CurrencyLine │  │ CurrencyLine │  │ CurrencyLine │
    │     EUR      │  │     USD      │  │     MXN      │
    └──────┬───────┘  └──────┬───────┘  └──────┬───────┘
           │                 │                 │
           └─────────────────┼─────────────────┘
                             │
                             ▼
                    ┌─────────────────┐
                    │   StableUnit    │
                    │   (RLUSD/USD)   │
                    └─────────────────┘
                             │
              ┌──────────────┴──────────────┐
              ▼                              ▼
       ┌─────────────┐                ┌─────────────┐
       │ DEX Engine  │                │  Statement  │
       │ (Conversion)│                │  (Relevés)  │
       └─────────────┘                └─────────────┘
```

---

## ✅ Règle de Modélisation

> **Si une entité n'est pas compréhensible sans jargon crypto, elle doit être abstraite.**

---

_Documentation XCANNES — Section Architecture_
