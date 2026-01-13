📘 XCANNES — Functional Reference Manual
SECTION G — Contraintes & interdictions (Hard rules)

Cette section définit ce que le système n’a pas le droit de faire,
même si cela semble plus simple, plus rapide ou “plus intelligent”.

G.1 — Interdictions liées à la custodie

Le système ne doit jamais :

détenir des fonds utilisateurs

déplacer des fonds sans signature

regrouper des fonds

agir comme intermédiaire de confiance

👉 Toute logique impliquant une custodie est strictement interdite.

G.2 — Interdictions UX / Produit

Le système ne doit jamais :

forcer une conversion

masquer un taux

masquer un frais

afficher un solde trompeur

mélanger valeur stable et valeur locale

👉 La clarté prévaut toujours sur la fluidité.

G.3 — Interdictions fonctionnelles

Le système ne doit jamais :

initier une transaction sans validation

automatiser une action financière par défaut

corriger une erreur financière seul

compenser une perte automatiquement

👉 L’utilisateur garde le contrôle total.

G.4 — Interdictions liées au DEX

Le DEX ne doit jamais :

être présenté comme un outil de trading

afficher des graphiques spéculatifs par défaut

inciter à la rotation d’actifs

pousser des conversions inutiles

👉 Le DEX est un service, pas un produit.

G.5 — Interdictions liées à la donnée

Le système ne doit jamais :

modifier un historique

supprimer une transaction

altérer un relevé

recalculer le passé

👉 L’historique est immuable.

G.6 — Interdictions liées à l’IA

Une IA ne doit jamais :

prendre une décision financière

choisir un taux à la place de l’utilisateur

exécuter une action sans confirmation

interpréter une intention floue

👉 L’IA est assistante, jamais actrice.

G.7 — Interdictions de design mental

Le système ne doit jamais :

gamifier l’argent

utiliser des codes visuels addictifs

créer un sentiment d’urgence artificiel

encourager la spéculation

👉 XCANNES est sobre et rationnel.

G.8 — Interdictions légales implicites

Le système ne doit jamais :

se présenter comme une banque

promettre un rendement

garantir un profit

masquer un risque technique

👉 La neutralité protège le produit.

G.9 — Interdictions d’évolution

Aucune nouvelle fonctionnalité ne peut :

violer A, B, C, F ou G

introduire une ambiguïté comptable

créer une dépendance cachée

👉 La cohérence prime sur l’expansion.

G.10 — Règle de refus final (pour IA)

Si une implémentation simplifie le code mais complexifie la compréhension utilisateur, elle est interdite.

✔️ État de la section

SECTION G — VALIDÉE (barrières de sécurité)
👉 Indispensable pour :

IA autonome

devs externes

gouvernance produit

audits
