📘 XCANNES — Functional Reference Manual
SECTION A — Principes fondamentaux (Non-négociables)
A.1 — Nature du système

XCANNES est une plateforme d’usage financier, pas un produit spéculatif.

XCANNES n’est pas une banque et ne remplace pas une banque.

XCANNES est une interface d’abstraction entre :

des utilisateurs non techniques

et des infrastructures blockchain (XRPL).

👉 Toute fonctionnalité doit servir l’usage réel, pas l’exposition technique.

A.2 — Non-custodial strict

XCANNES ne détient jamais les fonds des utilisateurs.

XCANNES ne peut pas déplacer de fonds sans signature explicite.

Toute transaction critique est :

initiée par l’utilisateur

validée via XUMM / XRPL

signée sur l’appareil de l’utilisateur.

❌ Aucune clé privée n’est stockée, générée ou manipulée par XCANNES.

A.3 — Unité de valeur de référence

L’unité de référence globale du système est une valeur stable.

Par défaut : USD via RLUSD.

Toutes les valeurs agrégées, relevés et comparaisons utilisent cette référence.

Les devises locales sont des vues, jamais des unités comptables primaires.

👉 La stabilité est une propriété structurelle, pas une option UX.

A.4 — Devise locale = expérience utilisateur

L’utilisateur interagit toujours dans sa devise locale.

Les montants affichés :

lors d’un paiement

lors d’une réception

dans les relevés
sont affichés en devise locale.

La valeur de référence (USD/RLUSD) peut être :

affichée en secondaire

jamais imposée comme valeur principale.

👉 La crypto ne doit jamais être visible par défaut.

A.5 — Transparence absolue

Tous les taux sont :

visibles avant validation

figés au moment de la confirmation

Aucune conversion implicite n’est autorisée.

Aucun frais n’est masqué.

Les spreads sont affichables.

👉 Si l’utilisateur ne peut pas expliquer une opération, elle est invalide.

A.6 — Validation utilisateur systématique

Toute action ayant un impact financier nécessite :

une action volontaire

une validation explicite

Aucune automatisation silencieuse n’est autorisée.

Exemples d’actions nécessitant validation :

Envoi

Conversion

Paiement

Activation de trustline

Ajout de devise

Vente / achat

A.7 — Séparation stricte des rôles

Le wallet est un espace de détention.

Le DEX est un moteur de conversion.

Le système de paiement est un protocole d’échange.

Aucun module ne doit dépendre d’un autre pour exister.

👉 Chaque brique doit pouvoir être isolée conceptuellement.

A.8 — Le DEX n’est jamais central

Le DEX :

n’est pas le cœur UX

n’est pas mis en avant comme outil de trading

Le DEX sert uniquement :

la conversion

la liquidité

l’exécution

👉 XCANNES n’incite pas au trading.

A.9 — Relevés, audit et traçabilité

Toute opération doit être traçable.

Chaque devise possède :

son relevé dédié

son historique

Les relevés doivent être :

consultables

exportables

vérifiables on-chain

👉 XCANNES doit pouvoir être utilisé en contexte fiscal ou professionnel.

A.10 — Neutralité et sobriété

L’interface doit rester :

neutre

lisible

non agressive

Aucun dark pattern.

Aucun gamification financière.

👉 XCANNES inspire confiance, pas excitation.

A.11 — Ce que XCANNES ne fera jamais

Custodier des fonds

Forcer une conversion

Masquer un taux ou un frais

Bloquer un retrait sans raison technique explicite

Prendre une décision financière à la place de l’utilisateur

Transformer l’interface en plateforme de spéculation

A.12 — Règle finale (pour l’IA)

Si une fonctionnalité rend l’argent plus opaque, plus instable ou moins contrôlable par l’utilisateur, elle est invalide.

✔️ État de la section

SECTION A — VALIDÉE (proposition)
👉 À ajuster, mais suffisamment solide pour servir de base canonique.
