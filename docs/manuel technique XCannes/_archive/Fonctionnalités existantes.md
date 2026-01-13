📘 XCANNES — Functional Reference Manual
SECTION D — Fonctionnalités existantes (Comportement observable)

Cette section décrit les fonctionnalités actuellement disponibles ou considérées comme acquises dans XCANNES.
Toute fonctionnalité non listée ici est considérée comme inexistante.

D.1 — Création et accès au wallet
Description

L’utilisateur peut créer ou connecter un Wallet non-custodial via XUMM.

Comportement

L’utilisateur initie la connexion

L’identité XRPL est liée

Aucune clé privée n’est transmise à XCANNES

Résultat observable

Un Wallet est accessible

Le solde global est visible

Aucune devise n’est active par défaut

D.2 — Activation d’une devise (CurrencyLine)
Description

L’utilisateur peut activer une devise locale dans son Wallet.

Comportement

L’utilisateur choisit une devise

Le système vérifie les prérequis techniques

Une validation utilisateur est requise

Résultat observable

La devise apparaît dans la liste

Le solde initial est affiché à zéro

La devise est prête à recevoir des fonds

D.3 — Réception de fonds
Description

L’utilisateur peut recevoir des fonds dans une devise active.

Comportement

L’utilisateur partage son identifiant ou QR

Un tiers envoie un paiement

Le système détecte la transaction on-chain

Résultat observable

Le solde local augmente

La valeur stable globale est mise à jour

Une Transaction est créée

D.4 — Envoi de fonds
Description

L’utilisateur peut envoyer des fonds depuis une devise active.

Comportement

L’utilisateur saisit un montant et un destinataire

Le système affiche les détails

L’utilisateur valide via signature

Résultat observable

Le solde local diminue

La transaction est visible dans l’historique

Le paiement est traçable on-chain

D.5 — Demande de paiement (PaymentRequest)
Description

L’utilisateur peut créer une demande de paiement.

Comportement

L’utilisateur définit montant et devise

Une demande est générée

Elle peut être partagée (QR / lien)

Résultat observable

Un objet PaymentRequest existe

Aucun mouvement de fonds n’a lieu

La demande peut être honorée ou ignorée

D.6 — Paiement via demande
Description

Un utilisateur peut payer via une PaymentRequest reçue.

Comportement

La demande est ouverte

Le système affiche montant et devise

L’utilisateur valide le paiement

Résultat observable

Une transaction est exécutée

Les deux wallets sont mis à jour

La demande est marquée comme utilisée

D.7 — Conversion de devise
Description

L’utilisateur peut convertir une devise locale vers une autre.

Comportement

L’utilisateur sélectionne source et cible

Le système affiche le taux

L’utilisateur valide explicitement

Résultat observable

Le solde source diminue

Le solde cible augmente

Une transaction de conversion est enregistrée

D.8 — Consultation de l’historique
Description

L’utilisateur peut consulter l’historique de ses opérations.

Comportement

Par devise ou global

Filtrable par type ou période

Résultat observable

Liste chronologique des Transactions

Informations lisibles et cohérentes

Accès à la valeur stable de référence

D.9 — Relevés (Statements)
Description

L’utilisateur peut générer des relevés.

Comportement

Choix d’une période

Choix d’une devise ou global

Résultat observable

Document généré

Liste des transactions

Valeur consolidée stable

D.10 — Visualisation des taux
Description

L’utilisateur peut visualiser les taux de conversion.

Comportement

Avant toute conversion

Sans obligation de convertir

Résultat observable

Taux clair

Devise source / cible

Date et heure du taux

D.11 — Gestion des erreurs
Description

Le système gère les erreurs de manière compréhensible.

Comportement

Les erreurs techniques sont traduites

Aucune erreur brute n’est affichée

Résultat observable

Message clair

Action corrective suggérée

D.12 — Règle de vérité fonctionnelle

Si une fonctionnalité ne produit pas un résultat observable clair, elle n’existe pas.

✔️ État de la section

SECTION D — VALIDÉE (fonctionnalités existantes)
👉 Base fiable pour :

QA

roadmap

IA de dev

documentation produit
