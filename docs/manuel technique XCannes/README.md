# 📘 XCANNES — Manuel Technique

> **Plateforme d'échange d'actifs numériques — Montants locaux. Valeur stable.**

---

## 🎯 Vision du Projet

**XCANNES** est une interface d'abstraction entre des utilisateurs non-techniques et l'infrastructure blockchain XRPL. Elle permet de **payer, recevoir et consulter des montants dans la devise du pays** sans jamais exposer la complexité technique sous-jacente.

### Slogan : _"Montants locaux. Valeur stable."_

> L'utilisateur interagit en devise locale. La référence reste stable (USD).

### Ce que XCANNES est :

- ✅ Une plateforme d'**usage financier** (pas de spéculation)
- ✅ Un **compte multi-devises** personnel et universel
- ✅ Un système **non-custodial** (l'utilisateur garde le contrôle total)
- ✅ Une interface **locale** (l'utilisateur voit sa devise, pas de crypto)

### Ce que XCANNES n'est pas :

- ❌ Une banque
- ❌ Une plateforme de trading
- ❌ Une application crypto
- ❌ Un intermédiaire qui détient des fonds

---

## 📁 Structure de la Documentation

| Fichier                                                    | Description                                            |
| ---------------------------------------------------------- | ------------------------------------------------------ |
| [**01-Architecture.md**](./01-Architecture.md)             | Entités système, modèle de données, relations          |
| [**02-Guide-Fonctionnel.md**](./02-Guide-Fonctionnel.md)   | Flux utilisateur, fonctionnalités actuelles et prévues |
| [**03-Regles-Contraintes.md**](./03-Regles-Contraintes.md) | Principes, interdictions, instructions IA              |

---

## 🧠 Modèle Mental Utilisateur

L'utilisateur pense **toujours** en termes de :

- 💰 **Argent** (pas de tokens ou cryptomonnaies)
- 🌍 **Devises locales** (EUR, USD, MXN, XAF...)
- 📊 **Soldes** (local et global)
- 💸 **Paiements** (envoi, réception, demandes)
- 📄 **Relevés** (historique traçable)

> **Règle d'or** : Si une fonctionnalité oblige l'utilisateur à comprendre la crypto, elle est mal conçue.

### Structure mentale du compte :

```
Mon compte XCANNES
├── 💵 Solde global (valeur stable USD/RLUSD)
├── 🌍 Mes devises locales
│   ├── EUR → Pour payer en Europe
│   ├── USD → Pour payer aux USA
│   ├── MXN → Pour payer au Mexique
│   └── XAF → Pour payer en Afrique
└── 📜 Mon historique
```

---

## ⚡ Principes Fondamentaux (Non-négociables)

| #   | Principe                  | Description                                                |
| --- | ------------------------- | ---------------------------------------------------------- |
| 1   | **Non-custodial**         | XCANNES ne détient JAMAIS les fonds utilisateurs           |
| 2   | **Signature obligatoire** | Aucune action sans validation explicite de l'utilisateur   |
| 3   | **Transparence totale**   | Tous les taux et frais sont visibles avant validation      |
| 4   | **Devise locale first**   | L'utilisateur interagit dans SA devise, jamais en crypto   |
| 5   | **Stabilité comptable**   | Référence interne en USD/RLUSD (invisible à l'utilisateur) |
| 6   | **Traçabilité complète**  | Tout est auditable et exportable                           |

---

## 🔐 Sécurité en Bref

**"Vous validez. Vous gardez le contrôle."**

Validation via l'application **Xaman** (anciennement XUMM). Chaque action est signée sur votre appareil.

```
┌─────────────────────────────────────────────────────────────────┐
│  XCANNES                           │  UTILISATEUR              │
├─────────────────────────────────────────────────────────────────┤
│  • Interface                       │  • Clés privées           │
│  • Affichage des taux              │  • Signature (via Xaman)  │
│  • Calculs                         │  • Validation explicite   │
│  • Historique                      │  • Contrôle total         │
└─────────────────────────────────────────────────────────────────┘
                    ⬇️ Aucune clé privée ne transite par XCANNES
```

| Badge                | Signification                          |
| -------------------- | -------------------------------------- |
| 🔓 **non_custodial** | XCANNES ne détient jamais vos fonds    |
| 🔐 **biometric**     | Authentification biométrique via Xaman |
| ⛓️ **xrpl_native**   | Transactions natives sur XRP Ledger    |

---

## 🚀 Quick Start - Fonctionnalités Clés

### Existantes ✅

| Fonctionnalité              | Description                                                          |
| --------------------------- | -------------------------------------------------------------------- |
| **Envoyer**                 | Envoyez dans la devise affichée, la valeur reste stable en USD       |
| **Recevoir**                | Demande de paiement (QR) et réception en quelques secondes           |
| **Convertir**               | Convertissez entre devises avec le taux affiché avant validation     |
| **Acheter/Vendre**          | Accès fiat selon la disponibilité du pays                            |
| **Relevés & justificatifs** | Suivez, prouvez et exportez les mouvements par devise ou globalement |

### Devises Supportées 🌍

| Devise | Nom            | Type          | Région            |
| ------ | -------------- | ------------- | ----------------- |
| RLUSD  | Ripple USD     | Stablecoin    | Référence globale |
| EUR    | Euro           | Exchange Rate | Europe            |
| USD    | Dollar US      | Exchange Rate | États-Unis        |
| MXN    | Peso mexicain  | Exchange Rate | Mexique           |
| XAF    | Franc CFA      | Exchange Rate | Afrique centrale  |
| PHP    | Peso philippin | Exchange Rate | Philippines       |
| GBP    | Livre sterling | Exchange Rate | Royaume-Uni       |
| NGN    | Naira nigérian | Exchange Rate | Nigeria           |
| ARS    | Peso argentin  | Exchange Rate | Argentine         |
| XCS    | XCANNES Token  | Platform      | Token plateforme  |
| XRP    | XRP            | Crypto        | XRPL native       |

Et plein d'autres...

### Mode Démo 🧪

Une **démo interactive** est disponible sur la page d'accueil :

- Comparaison côte à côte de deux wallets fictifs (Wallet A / Wallet B)
- Même logique d'interface, aucune transaction réelle
- Permet de tester : Relevés, Demandes de paiement, Conversion
- Bouton "Réinitialiser" pour recommencer

### Prévues 🔜

- Mode commerçant
- Comptes professionnels
- Multi-signature
- Mode lecture seule (audit)
- Notifications intelligentes

---

## 📖 Références Rapides

| Terme             | Description                                               |
| ----------------- | --------------------------------------------------------- |
| **XRPL**          | XRP Ledger - blockchain sous-jacente                      |
| **Xaman**         | Application de signature (anciennement XUMM)              |
| **RLUSD**         | Stablecoin de référence (indexé USD)                      |
| **DEX**           | Moteur d'échange décentralisé (invisible à l'utilisateur) |
| **Trustline**     | Mécanisme technique d'activation de devise (abstrait)     |
| **Solde global**  | Valeur totale du portefeuille en USD (référence)          |
| **Devise locale** | Devise d'affichage et d'interaction de l'utilisateur      |
| **Pyth**          | Oracle de prix en temps réel                              |
| **FX EOD**        | Taux de change de fin de journée (secours)                |
| **XCS**           | Token natif de la plateforme XCANNES                      |

---

## 🏢 Informations Légales

| Information           | Valeur               |
| --------------------- | -------------------- |
| **Entité**            | XCANNES LLC          |
| **Siège**             | Delaware, États-Unis |
| **N° Enregistrement** | 10157026             |
| **Contact**           | contact@xcannes.com  |
| **Année**             | © 2024               |

**Liens :**

- 📄 Livre blanc
- ⚖️ Informations légales
- 🌐 Réseaux : X (Twitter), WSJ, CANNES

---

## ⚠️ Règles Critiques pour Développeurs/IA

1. **Jamais** de conversion implicite
2. **Jamais** de frais cachés
3. **Jamais** d'action sans validation utilisateur
4. **Jamais** de jargon crypto visible par défaut
5. **Jamais** de modification d'historique

> **En cas de doute** : Ne rien implémenter. Demander clarification.

---

_Documentation générée le 13 janvier 2026_
