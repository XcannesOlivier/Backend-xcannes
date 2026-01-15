# Pending allocations (backend)

## Objectif
- Activer les allocations en attente apres validation Xaman.

## Ou la trouver
- Endpoint: POST /wallet/pending-allocations/activate
- Service: services/apiServer.js

## Parcours backend
1. Une allocation est placee en attente.
2. L'utilisateur signe via Xaman.
3. L'endpoint active l'allocation.
4. Les lignes de devises sont mises a jour.

## Validation et securite
- Signature Xaman obligatoire.

## Resultat observable
- Allocation activee.
- Metriques d'allocation mises a jour.

## Regles et contraintes
- Non-custodial strict.
- Si la ligne n'existe pas encore: paiement d'activation 0.20 XCS vers le wallet XCANNES.

## Erreurs et messages
- Signature invalide -> echec activation.
