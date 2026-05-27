# État d'avancement du Wallet Xcannes

> Pour chaque fonctionnalité : est-ce que c'est fait ? est-ce que c'est testé ? qu'est-ce qui manque ?
> Basé sur l'analyse du code réel au 15 mars 2026.

---

## Légende

| Symbole | Signification |
|---------|---------------|
| ✅ | Terminé et fonctionnel |
| 🟡 | Partiellement fait — il manque quelque chose |
| ❌ | Pas implémenté |

---

## 1. Création et gestion du wallet

| # | Fonctionnalité | État | Testé ? | Ce qui manque / remarques |
|---|----------------|------|---------|---------------------------|
| 1.1 | Créer un wallet | ✅ | Non | Fonctionnel. Génère les clés, stocke dans le coffre-fort. Le mnemonic RFC1751 est généré mais une erreur silencieuse pourrait le rendre vide sans avertissement. |
| 1.2 | Importer un wallet | ✅ | Non | Complet avec 4 formats : Seed, BIP39 (12/24 mots), RFC1751, Secret Numbers (Xaman). |
| 1.3 | Sauvegarder les 12 mots | 🟡 | Non | **⚠️ L'écran de backup affiche le seed technique (format sXXX) au lieu des 12 mots mnémoniques lisibles.** Le mnémonique est généré par `walletService.js` mais n'est jamais transmis à l'écran de backup. L'utilisateur sauvegarde un code technique au lieu de mots faciles à noter. |
| 1.4 | Stockage sécurisé | ✅ | Non | Complet : Keychain iOS / Keystore Android, chiffrement matériel, biométrie obligatoire, non transférable. |
| 1.5 | Plusieurs wallets | ✅ | Non | Liste de wallets avec adresse, nom, type et date de création. Dédoublonnage par adresse. |
| 1.6 | Supprimer un wallet | 🟡 | Non | Le code de suppression existe (coffre-fort + liste), mais **l'interface de suppression dans l'app n'a pas été vérifiée** (pas d'écran dédié visible). |
| 1.7 | Nommer le wallet | ✅ | ✅ | Chaîne complète : construction du mémo → inscription blockchain → lecture → affichage. Testé. |

---

## 2. Sécurité et déverrouillage

| # | Fonctionnalité | État | Testé ? | Ce qui manque / remarques |
|---|----------------|------|---------|---------------------------|
| 2.1 | Face ID / Touch ID | ✅ | Non | Complet. Détection du type de biométrie, création de clé dans la puce sécurisée, pas de code PIN en remplacement. |
| 2.2 | Verrouillage automatique | 🟡 | Non | **⚠️ Le verrouillage auto (5 min) est dans l'écran Scanner uniquement, pas au niveau global de l'app.** Si l'utilisateur est sur un autre écran, le verrouillage ne se déclenche pas. |
| 2.3 | Aucun seed sur le serveur | ✅ | ✅ | Vérifié : le seed ne transite jamais par le réseau. Commentaires explicites dans le code. Testé par les tests du relay. |
| 2.4 | Vérification de signature | ✅ | ✅ | 3 points de vérification dans le relay : connexion, soumission de transaction, soumission directe. Double vérification nonce. |

---

## 3. Consultation du solde et historique

| # | Fonctionnalité | État | Testé ? | Ce qui manque / remarques |
|---|----------------|------|---------|---------------------------|
| 3.1 | Voir son solde | ✅ | Non | Complet : XRP total, XRP réservé, XRP disponible, tokens. Cache des réserves (5 min). Gestion du compte inexistant. |
| 3.2 | Alerte solde XRP bas | 🟡 | Non | **⚠️ Le serveur calcule `xrpLowAlert` correctement (seuil 0.2 XRP), le site web le reçoit, mais aucun composant n'affiche cette alerte à l'utilisateur.** Le drapeau existe mais n'est pas rendu visible. |
| 3.3 | Relevé de compte | ✅ | ✅ | Complet : relevé global + par devise, mouvements, soldes courants, catégories (envoi, réception, frais, conversion, MoonPay). |
| 3.4 | Historique MoonPay | 🟡 | Partiel | Les transactions MoonPay apparaissent dans le relevé standard (buy/sell), mais **il n'y a pas de vue dédiée MoonPay** pour filtrer uniquement les achats/ventes par carte. |

---

## 4. Lignes de devises (multi-devises)

| # | Fonctionnalité | État | Testé ? | Ce qui manque / remarques |
|---|----------------|------|---------|---------------------------|
| 4.1 | Voir ses lignes de devises | ✅ | ✅ | Route GET complète avec validation, cache, rate limiting. |
| 4.2 | Créer / modifier une ligne | ✅ | ✅ | Route POST complète avec validation (code devise, montant, taux, source). Invalidation du cache après modification. |
| 4.3 | Vérification de cohérence | ✅ | ✅ | Détection du déficit, calcul des opérations correctrices (cascade USD d'abord), seuil de bruit, bannière UI. 365 lignes de tests. |
| 4.4 | Solde non alloué | ✅ | ✅ | Calcul correct : non alloué = RLUSD on-chain − total alloué aux devises. |

---

## 5. Conversion entre devises

| # | Fonctionnalité | État | Testé ? | Ce qui manque / remarques |
|---|----------------|------|---------|---------------------------|
| 5.1 | Convertir d'une devise à l'autre | ✅ | ✅ | Hook frontend complet (480 lignes) + route backend + mémo blockchain. Preview du taux, calcul du spread (~1 %), confirmation par glissement. |
| 5.2 | Taux de change (Fawaz) | ✅ | ✅ | Feed opérationnel : polling toutes les 12h, stockage MongoDB, 2 URLs de secours en cas de panne. |
| 5.3 | Vérifications avant conversion | ✅ | ✅ | Backend : vérifie solde suffisant, ligne source active, ligne cible existante. Frontend : vérifie allocation. |

---

## 6. Envoi et réception de paiements

| # | Fonctionnalité | État | Testé ? | Ce qui manque / remarques |
|---|----------------|------|---------|---------------------------|
| 6.1 | Recevoir un paiement XRPL | ✅ | Non | WebSocket streaming opérationnel : écoute les transactions, filtre les succès, broadcast vers les clients connectés. Auto-reconnexion. |
| 6.2 | Envoyer un paiement XRPL | ✅ | Non | Hook complet (493 lignes) : validation, conversion FX, trustline payments, mémos, détection MoonPay sell. |
| 6.3 | Suivi des frais réseau | ✅ | ✅ | Les frais XRPL sont comptabilisés et affichés dans le relevé sous la catégorie « fee ». |

---

## 7. Achat et vente par carte bancaire (MoonPay)

| # | Fonctionnalité | État | Testé ? | Ce qui manque / remarques |
|---|----------------|------|---------|---------------------------|
| 7.1 | Acheter de la crypto | ✅ | Non | Modal complète (702 lignes) : widget iframe MoonPay, vérification d'origine, tags de destination, mode intégré. |
| 7.2 | Vendre de la crypto | ✅ | Non | Modal complète (774 lignes) : sélection token, taux RLUSD/unité, confirmation par glissement. |
| 7.3 | Devises fiat supportées | ✅ | Non | Route `GET /fiat-currencies` opérationnelle via le client MoonPay. |
| 7.4 | Suivi des transactions MoonPay | ✅ | Non | Normalisation et sauvegarde en base MongoDB via le webhook controller. |
| 7.5 | Webhooks MoonPay | ✅ | Non | Vérification de signature opérationnelle, nettoyage du payload, journalisation. |

⚠️ **Aucun test automatisé pour le service MoonPay** (controllers, routes, webhooks).

---

## 8. Connexion mobile ↔ desktop (relay QR)

| # | Fonctionnalité | État | Testé ? | Ce qui manque / remarques |
|---|----------------|------|---------|---------------------------|
| 8.1 | Scanner un QR code | ✅ | Non | Complet : 3 formats QR supportés (JSON, URL, UUID). Flux connect et sign. Auto-lock 5 min. |
| 8.2 | Connecter son wallet | ✅ | ✅ | Chaîne complète : challenge → scan → preuve → vérification → WebSocket push → session. |
| 8.3 | Signer à distance | ✅ | ✅ | Complet : vérification signature, décodage tx_blob, anti-double-submit, TTL court post-submit. |
| 8.4 | Envoi depuis le navigateur (PWA) | ✅ | Non | Implémentation présente dans `Xcannes-/public/wallet-app/`, servie via le backend sur `/wallet-app` (voir `services/apiServer.js`). |
| 8.5 | Configuration du serveur relay | ✅ | Non | Écran de réglages avec champ URL, bouton de test (ping), sauvegarde persistante. |

---

## 9. Données et mémos sur la blockchain

| # | Fonctionnalité | État | Testé ? | Ce qui manque / remarques |
|---|----------------|------|---------|---------------------------|
| 9.1 | Relire l'historique blockchain | ✅ | ✅ | Rejoueur complet (730 lignes) : reconstruit l'état wallet depuis les mémos on-chain, gère le mode ancré, détecte les achats MoonPay sans mémo. |
| 9.2 | Mémos Xcannes | ✅ | ✅ | Les 5 types sont implémentés : label, conversion, demande de paiement, MoonPay, réconciliation. Format v2 compact. Tests + sync frontend/backend. |
| 9.3 | Validation des mémos | ✅ | ✅ | Validation complète avec inférence du type, expansion v2 → format long, normalisation par type, rapport d'erreurs. |

---

## 10. Paramètres et maintenance

| # | Fonctionnalité | État | Testé ? | Ce qui manque / remarques |
|---|----------------|------|---------|---------------------------|
| 10.1 | URL du serveur relay | ✅ | Non | Voir 8.5. Modifiable + testable. |
| 10.2 | Nettoyage adresses inactives | 🟡 | Non | **⚠️ Le nettoyage des challenges relay expirés fonctionne (mémoire + Redis TTL), mais la purge des adresses inactives après 48h en base MongoDB n'est pas implémentée.** |
| 10.3 | Rate limiting | ✅ | ✅ | 4 limiteurs configurés : balance (30/min), currency-lines (60/min), activation (10/min), tx-status (20/min). Cleanup auto. |
| 10.4 | Devise par défaut | ✅ | Non | Complet : priorité override local → valeur blockchain → USD. Top 5 en accès rapide. |

---

## Tableau récapitulatif

| Section | Fonctionnalités | ✅ Terminé | 🟡 Partiel | ❌ Absent | Couverture tests |
|---------|----------------|-----------|-----------|----------|-----------------|
| 1. Création & gestion | 7 | 5 | 2 | 0 | 1/7 |
| 2. Sécurité | 4 | 3 | 1 | 0 | 2/4 |
| 3. Solde & historique | 4 | 2 | 2 | 0 | 1/4 |
| 4. Lignes de devises | 4 | 4 | 0 | 0 | 4/4 |
| 5. Conversion | 3 | 3 | 0 | 0 | 3/3 |
| 6. Envoi & réception | 3 | 3 | 0 | 0 | 1/3 |
| 7. MoonPay | 5 | 5 | 0 | 0 | 0/5 |
| 8. Relay QR | 5 | 4 | 0 | 1 | 2/5 |
| 9. Blockchain & mémos | 3 | 3 | 0 | 0 | 3/3 |
| 10. Paramètres | 4 | 3 | 1 | 0 | 1/4 |
| **TOTAL** | **42** | **35 (83%)** | **6 (14%)** | **1 (2%)** | **18/42 (43%)** |

---

## 🔴 Points critiques à corriger

| Priorité | Problème | Impact | Où corriger |
|----------|---------|--------|-------------|
| **HAUTE** | L'écran de backup affiche le seed technique au lieu des 12 mots | L'utilisateur sauvegarde un code incompréhensible. Risque de perte. | `BackupScreen.js` — transmettre le `mnemonic` depuis `CreateWalletScreen` |
| **HAUTE** | Le verrouillage auto ne marche que sur l'écran Scanner | Si l'utilisateur reste sur les Réglages, le wallet ne se verrouille pas après 5 min | Déplacer la logique AppState + timer dans `App.js` (niveau global) |
| **MOYENNE** | L'alerte XRP bas n'est pas affichée à l'utilisateur | Le serveur calcule le drapeau mais rien ne s'affiche | Ajouter un toast ou une bannière dans `WalletDashboard.jsx` quand `xrpLowAlert` est vrai |
| **MOYENNE** | Statut PWA à clarifier | La PWA existe, mais il faut confirmer le périmètre “produit” (features réellement supportées, maintenance, déploiement) | Mettre à jour la doc produit + vérifier le flow end-to-end |
| **BASSE** | Pas de purge des adresses inactives (48h) | Accumulation de données en base MongoDB | Ajouter un cron/worker de nettoyage |
| **BASSE** | Aucun test pour le service MoonPay | 5 fonctionnalités sans test | Écrire des tests pour buyController et webhookController |

---

## 🟡 Améliorations souhaitables

| Sujet | Description |
|-------|-------------|
| Tests hooks frontend | `useSendTransaction` et `useSwapConversion` (les 2 hooks les plus critiques) n'ont pas de tests unitaires |
| Vue MoonPay dédiée | Les transactions MoonPay sont noyées dans le relevé. Un filtre ou onglet dédié serait plus clair |
| UI suppression wallet | Vérifier que l'écran de réglages propose bien la suppression avec confirmation |
| Mnemonic silencieux | Le `catch` vide dans `generateWallet()` pourrait masquer un échec de génération du mnemonic |

---

## ✅ Points forts

| Sujet | Détails |
|-------|---------|
| **Sécurité seed** | Architecture vérifiée : le seed ne quitte jamais le téléphone. Aucune fuite détectée. |
| **Lignes de devises** | Section la mieux testée (4/4). Cohérence, réconciliation et allocations sont solides. |
| **Mémos blockchain** | Les 5 types de mémos sont complets, validés, testés, et synchronisés entre backend et frontend. |
| **Relay QR** | Le protocole challenge → preuve → vérification est robuste avec anti-replay, double vérification, TTL courts. |
| **Taux de change** | Feed Fawaz opérationnel avec 2 URLs de secours, polling 12h, cache MongoDB. |
| **Relevé de compte** | Complet et testé : rejoueur blockchain + construction relevé + soldes glissants + catégorisation. |

---

> 📌 **Document suivant :** La carte des connexions (quel fichier appelle quel autre fichier).
