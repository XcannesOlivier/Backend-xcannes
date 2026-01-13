📘 XCANNES — Functional Reference Manual
SECTION F — Flux fonctionnels (Scénarios complets)

Cette section décrit les scénarios fonctionnels de bout en bout.
Chaque flux est une séquence autoritative.
Aucune étape ne peut être supprimée ou réordonnée sans rompre la logique.

F.1 — Création et accès au wallet
Scénario

Un nouvel utilisateur accède à XCANNES.

Flux

L’utilisateur initie la connexion

Le système déclenche l’authentification via XUMM

L’utilisateur valide

L’identité XRPL est liée

Le Wallet est accessible

Résultat

Wallet actif

Aucun actif détenu

Aucune devise active

F.2 — Activation d’une devise
Scénario

Un utilisateur souhaite utiliser une nouvelle devise.

Flux

L’utilisateur sélectionne une devise

Le système vérifie la disponibilité

Le système vérifie les prérequis techniques

Une validation est demandée

L’utilisateur signe

La devise est activée

Résultat

CurrencyLine créée

Solde initial à zéro

Prête à recevoir

F.3 — Réception de fonds
Scénario

Un utilisateur reçoit un paiement.

Flux

Un tiers envoie un paiement

Le système détecte la transaction

Le système identifie la devise

Le système crédite la CurrencyLine

Le solde global est recalculé

Une Transaction est enregistrée

Résultat

Solde mis à jour

Historique enrichi

F.4 — Envoi de fonds
Scénario

Un utilisateur envoie des fonds.

Flux

L’utilisateur choisit une devise

L’utilisateur saisit montant et destinataire

Le système affiche le récapitulatif

L’utilisateur valide

La signature est demandée

La transaction est soumise

Le système confirme l’exécution

Résultat

Solde débité

Transaction visible

F.5 — Création d’une demande de paiement
Scénario

Un utilisateur demande un paiement.

Flux

L’utilisateur définit montant et devise

Le système génère la demande

La demande est partageable

Résultat

PaymentRequest active

Aucun mouvement de fonds

F.6 — Paiement via demande
Scénario

Un utilisateur paie une demande reçue.

Flux

L’utilisateur ouvre la demande

Le système affiche les détails

Le système vérifie la devise disponible

Si nécessaire, une conversion est proposée

L’utilisateur valide

La signature est demandée

La transaction est exécutée

Résultat

Paiement effectué

Demande clôturée

F.7 — Conversion de devise
Scénario

Un utilisateur convertit une devise.

Flux

L’utilisateur sélectionne devise source et cible

Le système affiche le taux

Le système affiche les frais

L’utilisateur valide

La signature est demandée

La conversion est exécutée

Résultat

Solde source diminué

Solde cible augmenté

Transaction enregistrée

F.8 — Paiement sans devise locale disponible
Scénario

Un utilisateur paie dans une devise qu’il ne possède pas.

Flux

Le système détecte l’absence de devise

Une conversion est proposée

Le taux est affiché

L’utilisateur valide

La signature est demandée

La conversion + paiement sont exécutés

Résultat

Paiement réussi

Conversion explicite

F.9 — Génération d’un relevé
Scénario

Un utilisateur génère un relevé.

Flux

L’utilisateur choisit période et devise

Le système agrège les données

Le relevé est généré

Le document est téléchargeable

Résultat

Statement exploitable

Données cohérentes

F.10 — Erreur : devise non activée
Scénario

Un paiement arrive dans une devise inactive.

Flux

Le système détecte l’erreur

Une explication est affichée

Une action est proposée

L’utilisateur valide

La devise est activée

Le paiement est traité

Résultat

Aucun fonds perdu

UX claire

F.11 — Règle de séquençage finale

Aucune action financière ne peut être compressée en une seule étape invisible.

✔️ État de la section

SECTION F — VALIDÉE (flux fonctionnels canoniques)
👉 Suffisamment précise pour :

implémentation

tests end-to-end

automatisation IA

QA produit
