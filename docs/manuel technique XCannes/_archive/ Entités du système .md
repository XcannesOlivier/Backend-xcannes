📘 XCANNES — Functional Reference Manual
SECTION C — Entités du système (Définitions formelles)

Cette section définit toutes les entités fondamentales du système XCANNES.
Chaque entité est décrite par :
rôle, responsabilité, contraintes, relations.

C.1 — Wallet
Définition

Un Wallet est l’espace personnel d’un utilisateur, représentant son compte financier global.

Rôle

Point d’entrée unique de l’utilisateur

Détention non-custodiale des actifs

Support de toutes les opérations (paiement, conversion, relevés)

Propriétés

Identité XRPL (adresse)

Liste de lignes de devises

Historique global

Paramètres utilisateur

Contraintes

Non-custodial strict

Aucune action sans signature utilisateur

Toujours relié à une identité réelle ou logique

Relations

Contient plusieurs CurrencyLine

Génère des Statements

Interagit avec le DEX Engine

Utilise le Payment System

C.2 — CurrencyLine (Ligne de devise)
Définition

Une CurrencyLine représente une devise locale activée dans un wallet.

Rôle

Espace d’usage d’une devise spécifique

Support des paiements et réceptions locales

Propriétés

Code devise (ISO ou équivalent)

Solde local

Historique par devise

Allocation en unité stable (RLUSD)

Contraintes

Une CurrencyLine doit être explicitement activée

Peut nécessiter une trustline sous-jacente

Ne peut pas exister sans Wallet

Relations

Appartient à un Wallet

Reliée à la StableUnit

Peut interagir avec le DEX Engine

C.3 — StableUnit (Unité stable)
Définition

La StableUnit est l’unité de valeur de référence globale du système.

Rôle

Garantir la stabilité comptable

Permettre l’agrégation multi-devises

Servir de base aux relevés et comparaisons

Propriétés

Indexée sur une devise stable (USD)

Implémentée via RLUSD (ou équivalent)

Invisible par défaut pour l’utilisateur

Contraintes

Ne doit jamais fluctuer volontairement

Ne remplace jamais la devise locale en UX

Toujours cohérente avec les soldes locaux

Relations

Reliée à chaque CurrencyLine

Utilisée par les Statements

Utilisée par le DEX Engine

C.4 — PaymentRequest (Demande de paiement)
Définition

Une PaymentRequest est une instruction de paiement portable et explicite.

Rôle

Permettre à un utilisateur de demander un paiement

Simplifier le paiement inter-wallet

Propriétés

Montant

Devise

Bénéficiaire

Mémo (optionnel)

Expiration

Contraintes

Ne déclenche aucune action sans validation

Peut être annulée

Peut expirer

Relations

Générée par un Wallet

Peut être consommée par un autre Wallet

Peut déclencher une Transaction

C.5 — Transaction
Définition

Une Transaction est une opération financière validée et signée.

Rôle

Mouvement réel de valeur

Source primaire de vérité

Propriétés

Type (envoi, réception, conversion, paiement)

Montant

Devise

Horodatage

Signature

Contraintes

Toujours validée par l’utilisateur

Toujours traçable

Toujours vérifiable

Relations

Appartient à un Wallet

Affecte une ou plusieurs CurrencyLine

Apparaît dans les Statements

C.6 — DEX Engine
Définition

Le DEX Engine est le moteur de conversion et d’exécution.

Rôle

Fournir des taux

Assurer la liquidité

Exécuter les conversions

Propriétés

Paires de devises

Sources de prix

Spreads

Profondeur

Contraintes

Jamais central dans l’UX

Toujours transparent

Toujours optionnel

Relations

Utilisé par le Wallet

Sert les CurrencyLine

Peut créer des FXPair

C.7 — FXPair (Paire de devises)
Définition

Une FXPair représente une relation de conversion entre deux devises.

Rôle

Définir un taux de conversion

Permettre une opération de change

Propriétés

Devise de base

Devise de cotation

Taux actuel

Historique

Contraintes

Toujours affichée clairement

Jamais implicite

Peut être personnalisée (EOD)

Relations

Utilisée par le DEX Engine

Référencée lors des Conversions

C.8 — Statement (Relevé)
Définition

Un Statement est un document de synthèse comptable.

Rôle

Présenter l’historique

Justifier les opérations

Support légal / fiscal

Propriétés

Période

Devise ou global

Liste de transactions

Valeur stable consolidée

Contraintes

Toujours cohérent avec le ledger

Toujours exportable

Jamais modifiable

Relations

Généré depuis un Wallet

Basé sur les Transactions

Utilise la StableUnit

C.9 — Trustline (Entité technique abstraite)
Définition

Une Trustline est une dépendance technique XRPL.

Rôle

Permettre l’existence d’une devise

Contraintes

Jamais exposée directement

Toujours expliquée en langage utilisateur

Toujours activée explicitement

Relations

Sous-jacente à une CurrencyLine

Gérée par le Wallet

C.10 — Règle de modélisation finale

Si une entité n’est pas compréhensible sans jargon crypto, elle doit être abstraite.

✔️ État de la section

SECTION C — VALIDÉE (modèle entité canonique)
👉 Suffisamment précise pour :

une IA de dev

un schéma backend

une API

une base documentaire durable
