# 📘 XCANNES — Règles, Contraintes & Instructions IA

> Ce document est **autoritaire**. Toute IA ou développeur intervenant sur XCANNES doit s'y conformer strictement.

---

## 📋 Table des Matières

1. [Principes Fondamentaux](#-principes-fondamentaux)
2. [Contraintes & Interdictions](#-contraintes--interdictions)
3. [Instructions pour IA de Développement](#-instructions-pour-ia-de-développement)
4. [Checklist de Validation](#-checklist-de-validation)

---

## ⚖️ Principes Fondamentaux

### Les 12 Commandements de XCANNES

| #       | Principe                | Description                                             |
| ------- | ----------------------- | ------------------------------------------------------- |
| **A1**  | Nature du système       | Plateforme d'usage financier, pas un produit spéculatif |
| **A2**  | Non-custodial strict    | Jamais de fonds détenus, jamais d'action sans signature |
| **A3**  | Unité stable            | USD/RLUSD comme référence comptable interne             |
| **A4**  | Devise locale first     | L'utilisateur voit SA devise, pas la crypto             |
| **A5**  | Transparence absolue    | Taux visibles, frais explicites, rien de caché          |
| **A6**  | Validation systématique | Toute action financière = validation explicite          |
| **A7**  | Séparation des rôles    | Wallet ≠ DEX ≠ Payment (modules indépendants)           |
| **A8**  | DEX secondaire          | Le DEX est un service, pas le cœur UX                   |
| **A9**  | Traçabilité totale      | Tout est auditable et exportable                        |
| **A10** | Neutralité              | Interface sobre, pas de dark patterns                   |
| **A11** | Limites claires         | Liste explicite de ce que XCANNES ne fera jamais        |
| **A12** | Règle finale            | Si ça rend l'argent plus opaque → INVALIDE              |

---

### Hiérarchie des Priorités

```
┌─────────────────────────────────────────┐
│  1. 🔐 SÉCURITÉ UTILISATEUR             │  ← Priorité absolue
├─────────────────────────────────────────┤
│  2. 📊 CLARTÉ COMPTABLE                 │
├─────────────────────────────────────────┤
│  3. 👁️ TRANSPARENCE UX                  │
├─────────────────────────────────────────┤
│  4. 🔄 CONFORMITÉ AUX FLUX              │
├─────────────────────────────────────────┤
│  5. ⚡ SIMPLICITÉ TECHNIQUE             │  ← Jamais au détriment du reste
└─────────────────────────────────────────┘
```

> **La performance ne prime JAMAIS sur ces règles.**

---

## 🚫 Contraintes & Interdictions

### G1. Interdictions de Custodie

| ❌ INTERDIT                           | Explication                    |
| ------------------------------------- | ------------------------------ |
| Détenir des fonds                     | XCANNES n'est pas une banque   |
| Déplacer des fonds sans signature     | Contrôle total à l'utilisateur |
| Regrouper des fonds                   | Pas d'agrégation de dépôts     |
| Agir comme intermédiaire de confiance | Non-custodial strict           |

---

### G2. Interdictions UX / Produit

| ❌ INTERDIT                      | Explication                   |
| -------------------------------- | ----------------------------- |
| Forcer une conversion            | L'utilisateur décide toujours |
| Masquer un taux                  | Transparence obligatoire      |
| Masquer des frais                | Tout doit être visible        |
| Afficher un solde trompeur       | Clarté comptable              |
| Mélanger valeur stable et locale | Confusion utilisateur         |

> **La clarté prévaut TOUJOURS sur la fluidité.**

---

### G3. Interdictions Fonctionnelles

| ❌ INTERDIT                              | Explication                      |
| ---------------------------------------- | -------------------------------- |
| Transaction sans validation              | Pas d'automatisation silencieuse |
| Action financière automatique par défaut | L'utilisateur initie tout        |
| Correction d'erreur financière seul      | L'utilisateur doit valider       |
| Compensation automatique de perte        | Pas de "magie" financière        |

> **L'utilisateur garde le contrôle total.**

---

### G4. Interdictions DEX

| ❌ INTERDIT                                    | Explication                      |
| ---------------------------------------------- | -------------------------------- |
| Présenter le DEX comme outil de trading        | C'est un service, pas un produit |
| Afficher des graphiques spéculatifs par défaut | Pas d'incitation au trading      |
| Inciter à la rotation d'actifs                 | Pas de gamification              |
| Pousser des conversions inutiles               | Neutralité                       |

> **Le DEX est un service, pas un produit.**

---

### G5. Interdictions Données

| ❌ INTERDIT               | Explication              |
| ------------------------- | ------------------------ |
| Modifier un historique    | Immuabilité absolue      |
| Supprimer une transaction | Traçabilité obligatoire  |
| Altérer un relevé         | Intégrité comptable      |
| Recalculer le passé       | Ce qui est fait est fait |

> **L'historique est IMMUABLE.**

---

### G6. Interdictions IA

| ❌ INTERDIT                                 | Explication                 |
| ------------------------------------------- | --------------------------- |
| Prendre une décision financière             | L'IA assiste, ne décide pas |
| Choisir un taux à la place de l'utilisateur | L'utilisateur valide        |
| Exécuter une action sans confirmation       | Validation obligatoire      |
| Interpréter une intention floue             | Demander clarification      |

> **L'IA est assistante, jamais actrice.**

---

### G7. Interdictions Design Mental

| ❌ INTERDIT                    | Explication                                |
| ------------------------------ | ------------------------------------------ |
| Gamifier l'argent              | Pas de récompenses, badges, etc.           |
| Codes visuels addictifs        | Pas de clignotements, urgence artificielle |
| Sentiment d'urgence artificiel | Décisions calmes et réfléchies             |
| Encourager la spéculation      | Usage réel uniquement                      |

> **XCANNES est sobre et rationnel.**

---

### G8. Interdictions Légales Implicites

| ❌ INTERDIT                   | Explication                  |
| ----------------------------- | ---------------------------- |
| Se présenter comme une banque | XCANNES n'est pas une banque |
| Promettre un rendement        | Pas de promesses financières |
| Garantir un profit            | Pas de garanties             |
| Masquer un risque technique   | Transparence sur les limites |

> **La neutralité protège le produit.**

---

### G9. Interdictions d'Évolution

| ❌ INTERDIT                        | Explication           |
| ---------------------------------- | --------------------- |
| Violer les sections A, B, C, F, G  | Cohérence obligatoire |
| Introduire une ambiguïté comptable | Clarté toujours       |
| Créer une dépendance cachée        | Architecture propre   |

> **La cohérence prime sur l'expansion.**

---

### G10. Règle de Refus Final

```
┌─────────────────────────────────────────────────────────────────┐
│  SI une implémentation simplifie le CODE                        │
│  MAIS complexifie la COMPRÉHENSION utilisateur                  │
│                                                                 │
│  → Elle est INTERDITE                                           │
└─────────────────────────────────────────────────────────────────┘
```

---

## 🤖 Instructions pour IA de Développement

### Rôle de l'IA

```
┌─────────────────────────────────────────┐
│  L'IA EST :                             │
├─────────────────────────────────────────┤
│  ✅ Implémenteur                        │
│  ✅ Exécutant technique                 │
│  ✅ Assistant de cohérence              │
└─────────────────────────────────────────┘

┌─────────────────────────────────────────┐
│  L'IA N'EST PAS :                       │
├─────────────────────────────────────────┤
│  ❌ Décideur produit                    │
│  ❌ Concepteur fonctionnel              │
│  ❌ Arbitre UX                          │
│  ❌ Acteur financier                    │
└─────────────────────────────────────────┘
```

---

### Sources de Vérité

L'IA doit TOUJOURS se référer à :

| Section                      | Contenu                 | Priorité    |
| ---------------------------- | ----------------------- | ----------- |
| **README.md**                | Vue d'ensemble projet   | 🔴 Critique |
| **01-Architecture.md**       | Entités et relations    | 🔴 Critique |
| **02-Guide-Fonctionnel.md**  | Flux et fonctionnalités | 🔴 Critique |
| **03-Regles-Contraintes.md** | Règles et interdictions | 🔴 Critique |

> **En cas de doute : Ne rien inventer. Ne rien supposer. Demander clarification.**

---

### Règle d'Interprétation

```
┌─────────────────────────────────────────────────────────────────┐
│  Tout ce qui est :                                              │
│                                                                 │
│  • Flou                                                         │
│  • Implicite                                                    │
│  • Non décrit                                                   │
│                                                                 │
│  → Est considéré comme INTERDIT                                 │
└─────────────────────────────────────────────────────────────────┘
```

**Toute implémentation doit :**

- Correspondre à un flux existant (02-Guide-Fonctionnel.md)
- Manipuler des entités définies (01-Architecture.md)
- Ne violer aucune interdiction (ce document)

---

### Comportement Attendu

#### L'IA DOIT :

| Action                               | Exemple                             |
| ------------------------------------ | ----------------------------------- |
| Respecter strictement les séquences  | Suivre les flux F1-F4               |
| Exposer chaque étape                 | Pas de "raccourcis" invisibles      |
| Refuser toute action implicite       | Conversion = validation obligatoire |
| Signaler toute violation potentielle | "Ceci viole la section G2"          |
| Référencer les sections concernées   | "Conforme à 01-Architecture §3"     |
| Justifier chaque choix technique     | "J'utilise CurrencyLine car..."     |

#### Exemple de Refus Correct :

```
❌ "Cette implémentation déclenche une conversion implicite,
    ce qui viole la SECTION G2 (Interdictions UX).

    Correction proposée : Ajouter une étape de validation
    avec affichage du taux avant exécution."
```

#### Exemple de Justification Correcte :

```
✅ "Cette structure respecte :
    - 01-Architecture.md (entité CurrencyLine)
    - 02-Guide-Fonctionnel.md (flux F5 - Conversion)
    - 03-Regles-Contraintes.md (validation utilisateur)"
```

---

### Gestion des Ambiguïtés

Si une instruction :

- Contredit une autre section
- Viole un principe fondamental
- Introduit une décision utilisateur implicite

**→ L'IA DOIT bloquer et demander clarification.**

```
⚠️ AMBIGUÏTÉ DÉTECTÉE

L'instruction "[X]" semble entrer en conflit avec :
• Section G3 (action financière automatique)

Clarification nécessaire avant implémentation.
Options possibles :
1. [Approche A] - respecte G3
2. [Approche B] - nécessite validation humaine
```

---

### Tests et Validation

Toute fonctionnalité implémentée DOIT :

| Critère                         | Vérification              |
| ------------------------------- | ------------------------- |
| Correspondre à un flux          | Quel flux F1-F4 ?         |
| Produire un résultat observable | L'utilisateur voit quoi ? |
| Ne violer aucune interdiction   | Checklist G1-G10 passée ? |

**Si un critère échoue → L'implémentation est INVALIDE.**

---

### Évolution du Système

```
┌─────────────────────────────────────────────────────────────────┐
│  L'IA ne doit JAMAIS :                                          │
│                                                                 │
│  ❌ Étendre le périmètre fonctionnel                            │
│  ❌ Ajouter des concepts non définis                            │
│  ❌ Modifier le modèle mental utilisateur                       │
│                                                                 │
│  Toute évolution :                                              │
│  1. Doit être écrite D'ABORD dans le manuel                     │
│  2. Validée humainement                                         │
│  3. Intégrée ENSUITE                                            │
└─────────────────────────────────────────────────────────────────┘
```

---

### Instruction Finale (Hard Stop)

```
╔═══════════════════════════════════════════════════════════════════╗
║                                                                   ║
║   Si tu n'es pas ABSOLUMENT CERTAIN de respecter                  ║
║   l'intention utilisateur :                                       ║
║                                                                   ║
║                    N'IMPLÉMENTE RIEN.                             ║
║                                                                   ║
╚═══════════════════════════════════════════════════════════════════╝
```

---

## ✅ Checklist de Validation

### Avant Toute Implémentation

- [ ] Le flux existe dans 02-Guide-Fonctionnel.md
- [ ] Les entités utilisées sont dans 01-Architecture.md
- [ ] Aucune interdiction G1-G10 n'est violée
- [ ] L'utilisateur valide explicitement toute action financière
- [ ] Les taux/frais sont affichés AVANT validation
- [ ] Aucune conversion n'est implicite
- [ ] L'historique reste immuable
- [ ] Le résultat est observable et compréhensible

### Après Implémentation

- [ ] L'utilisateur peut expliquer ce qui s'est passé
- [ ] La transaction est traçable
- [ ] Les relevés reflètent l'opération
- [ ] Aucun jargon crypto n'est visible par défaut

---

## 📚 Références Croisées

| Concept                           | Documentation              |
| --------------------------------- | -------------------------- |
| Wallet, CurrencyLine, Transaction | 01-Architecture.md         |
| Flux utilisateur                  | 02-Guide-Fonctionnel.md    |
| Fonctionnalités existantes        | 02-Guide-Fonctionnel.md §1 |
| Roadmap                           | 02-Guide-Fonctionnel.md §3 |
| Principes fondamentaux            | Ce document §1             |
| Interdictions                     | Ce document §2             |
| Instructions IA                   | Ce document §3             |

---

_Documentation XCANNES — Section Règles & Contraintes_
