📘 XCANNES — Functional Reference Manual
SECTION B — Modèle mental utilisateur (Authoritative)
B.1 — Principe fondamental

L’utilisateur ne pense jamais en blockchain.

Il pense en :

argent

devises

soldes

paiements

relevés

👉 La blockchain est un moteur invisible, jamais un concept utilisateur.

B.2 — Ce que l’utilisateur pense posséder

L’utilisateur pense posséder :

Un compte multi-devises personnel

Ce compte :

n’est pas une banque

n’est pas une application crypto

se comporte comme un compte financier universel

B.3 — Structure mentale du compte

Dans la tête de l’utilisateur :

Mon compte
├─ Mon solde global (valeur stable)
├─ Mes devises locales
│ ├─ EUR
│ ├─ USD
│ ├─ MXN
│ ├─ XAF
│ └─ ...
└─ Mon historique

Le solde global est une information de synthèse.

Les devises locales sont les espaces d’usage.

L’historique est la source de vérité.

B.4 — Solde global vs soldes locaux
Solde global

Exprimé dans une unité stable (USD/RLUSD)

Sert à :

comprendre la valeur totale

comparer dans le temps

produire des relevés globaux

Soldes locaux

Exprimés dans la devise de chaque pays

Servent à :

payer

recevoir

raisonner

communiquer un prix

👉 Le solde global n’est jamais utilisé pour payer directement.

B.5 — Ce qu’est une “devise” pour l’utilisateur

Pour l’utilisateur, une devise est :

Une ligne de compte locale

Elle possède :

un code (EUR, USD, MXN…)

un solde

un historique

une valeur de référence stable en arrière-plan

👉 Une devise n’est pas un token dans le modèle mental utilisateur.

B.6 — Conversion (modèle mental)

Pour l’utilisateur :

Convertir = changer la forme locale d’une valeur stable

Il ne “vend” pas.
Il ne “trade” pas.
Il adapte sa valeur à un contexte local.

Exemple mental :

“Je passe de l’EUR au USD parce que je vais payer en dollars.”

B.7 — Paiement (modèle mental)

Un paiement est perçu comme :

Un échange de valeur locale entre deux comptes

Le payeur :

voit sa devise

voit un montant clair

Le receveur :

reçoit dans sa devise

sans se soucier de l’origine

👉 La conversion éventuelle est invisible et secondaire.

B.8 — Demande de paiement

Une demande de paiement est perçue comme :

Une facture simple et portable

Elle peut être :

scannée

partagée

ouverte sur n’importe quel appareil

Elle contient :

un montant

une devise

un bénéficiaire

un contexte (mémo)

B.9 — Ce que l’utilisateur ne voit jamais

L’utilisateur ne doit pas voir par défaut :

XRPL

trustlines

pools

carnets d’ordres

liquidité

slippage

jargon crypto

👉 Ces notions peuvent exister en mode avancé, jamais imposées.

B.10 — DEX dans le modèle utilisateur

Dans la tête de l’utilisateur :

Le DEX est un “service de conversion”

Il n’est pas :

un outil de trading

un produit en soi

un espace principal

👉 Il est comparable à :

un taux de change

un bureau de change numérique

B.11 — Sécurité (perception utilisateur)

L’utilisateur comprend que :

rien ne part sans son accord

chaque action est validée

il garde le contrôle

Il n’a pas besoin de comprendre comment.

B.12 — Erreurs et limites (UX mental)

Si une opération échoue :

l’utilisateur reçoit une explication claire

jamais un message technique brut

jamais une ambiguïté

Exemple :
❌ “Trustline missing”
✅ “Cette devise n’est pas encore activée sur votre compte.”

B.13 — Règle de conception finale

Si une fonctionnalité oblige l’utilisateur à comprendre la crypto, elle est mal conçue.

✔️ État de la section

SECTION B — VALIDÉE (modèle mental canonique)
👉 Suffisamment précise pour guider n’importe quelle IA de développement.
