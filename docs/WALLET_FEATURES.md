# Wallet Xcannes — Liste complète des fonctions

> Document de référence pour organiser et suivre les fonctionnalités du wallet.

---

## 1. Création et gestion du wallet

| #   | Fonction                              | Description simple                                                                                                                                      |
| --- | ------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1.1 | Créer un nouveau wallet               | Génère une nouvelle adresse et une clé secrète (seed) pour l'utilisateur                                                                                |
| 1.2 | Importer un wallet existant           | Permet de retrouver son wallet en entrant ses 12 mots de sauvegarde                                                                                     |
| 1.3 | Sauvegarder les 12 mots               | Affiche les 12 mots de sauvegarde et demande de les retaper pour vérifier qu'ils ont bien été notés                                                     |
| 1.4 | Stocker le seed de manière sécurisée  | Le seed est chiffré et rangé dans le coffre-fort du téléphone (Keychain iOS / Keystore Android), jamais envoyé au serveur                               |
| 1.5 | Gérer plusieurs wallets               | On peut ajouter, sélectionner et supprimer plusieurs wallets sur le même appareil                                                                       |
| 1.6 | Supprimer un wallet                   | Efface le seed du téléphone de façon irréversible                                                                                                       |
| 1.7 | Donner un nom au wallet               | Permet d'associer un label/nom personnalisé à son adresse wallet (stocké sur la blockchain via mémo)                                                    |

---

## 2. Sécurité et déverrouillage

| #   | Fonction                                  | Description simple                                                                                           |
| --- | ----------------------------------------- | ------------------------------------------------------------------------------------------------------------ |
| 2.1 | Déverrouillage par Face ID / Touch ID     | Le wallet ne s'ouvre que si le visage ou l'empreinte correspond                                              |
| 2.2 | Verrouillage automatique                  | Le wallet se verrouille tout seul après 5 minutes sans activité ou quand on quitte l'app                     |
| 2.3 | Aucune donnée sensible sur le serveur     | Le seed ne quitte jamais le téléphone ; le serveur ne voit que l'adresse publique                            |
| 2.4 | Vérification de signature                 | Chaque transaction signée est vérifiée côté serveur pour s'assurer qu'elle vient bien du bon wallet          |

---

## 3. Consultation du solde et historique

| #   | Fonction                            | Description simple                                                                                                                          |
| --- | ----------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------- |
| 3.1 | Voir son solde                      | Affiche le solde en XRP et en RLUSD (avec le détail de ce qui est réservé par le réseau et ce qui est disponible)                           |
| 3.2 | Alerte solde XRP bas                | Prévient si le solde XRP descend trop bas pour payer les frais réseau                                                                       |
| 3.3 | Relevé de compte (statement)        | Affiche l'historique des opérations comme un relevé bancaire : date, montant, type (envoi, réception, conversion, frais…) avec solde courant |
| 3.4 | Historique des transactions MoonPay | Permet de retrouver les achats et ventes faits par carte bancaire                                                                           |

---

## 4. Lignes de devises (multi-devises)

| #   | Fonction                          | Description simple                                                                                                            |
| --- | --------------------------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| 4.1 | Voir ses lignes de devises        | Le wallet montre combien on a dans chaque devise (EUR, USD, etc.) — tout est adossé au RLUSD en arrière-plan                 |
| 4.2 | Créer / modifier une ligne        | On peut activer une nouvelle devise et y allouer un montant                                                                   |
| 4.3 | Vérification de cohérence         | Le système vérifie en permanence que le total de toutes les devises ne dépasse pas le RLUSD réel détenu sur la blockchain     |
| 4.4 | Solde non alloué                  | Affiche combien de RLUSD n'est encore attribué à aucune devise                                                               |

---

## 5. Conversion entre devises

| #   | Fonction                          | Description simple                                                                                             |
| --- | --------------------------------- | -------------------------------------------------------------------------------------------------------------- |
| 5.1 | Convertir d'une devise à une autre | Par exemple, passer des EUR vers des USD — le montant en RLUSD est déplacé d'une ligne à l'autre              |
| 5.2 | Taux de change (Fawaz)            | Les taux de change sont fournis par un flux de données Forex (Fawaz)                                           |
| 5.3 | Vérifications avant conversion    | Le système vérifie que la devise source a assez de fonds et que la devise cible est bien activée               |

---

## 6. Envoi et réception de paiements

| #   | Fonction                       | Description simple                                                                                   |
| --- | ------------------------------ | ---------------------------------------------------------------------------------------------------- |
| 6.1 | Recevoir un paiement XRPL     | Quand quelqu'un envoie des XRP ou RLUSD à votre adresse, c'est détecté et enregistré                |
| 6.2 | Envoyer un paiement XRPL      | Signer et envoyer une transaction depuis le wallet mobile                                            |
| 6.3 | Suivi des frais réseau         | Les frais XRPL payés sont comptabilisés et affichés dans l'historique                                |

---

## 7. Achat et vente par carte bancaire (MoonPay)

| #   | Fonction                             | Description simple                                                                                      |
| --- | ------------------------------------ | ------------------------------------------------------------------------------------------------------- |
| 7.1 | Acheter de la crypto par carte       | Ouvre un widget MoonPay pour acheter du XRP/RLUSD avec une carte bancaire ou virement                   |
| 7.2 | Vendre de la crypto vers son compte  | Permet de vendre sa crypto et recevoir des euros/dollars sur son compte bancaire                         |
| 7.3 | Voir les devises fiat supportées     | Liste les monnaies traditionnelles (EUR, USD…) acceptées par MoonPay                                    |
| 7.4 | Suivi des transactions MoonPay       | Chaque achat/vente est enregistré avec son statut (en cours, terminé, échoué…)                          |
| 7.5 | Webhooks MoonPay                     | Le serveur reçoit des notifications automatiques quand le statut d'un achat/vente change                |

---

## 8. Connexion mobile ↔ desktop (relay QR)

| #   | Fonction                                  | Description simple                                                                                                     |
| --- | ----------------------------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| 8.1 | Scanner un QR code                        | L'app mobile scanne un QR affiché sur le site web Xcannes                                                              |
| 8.2 | Connecter son wallet au site              | Le scan prouve que vous êtes le propriétaire du wallet, sans jamais envoyer le seed                                    |
| 8.3 | Signer une transaction à distance         | Le site web prépare une transaction → le mobile la signe via Face ID → le serveur l'envoie sur la blockchain           |
| 8.4 | Envoi direct depuis le navigateur (PWA)   | Le wallet web embarqué peut aussi signer et envoyer directement sans passer par le mobile                              |
| 8.5 | Vérification du serveur relay             | Paramètre pour configurer et tester la connexion au serveur intermédiaire                                              |

---

## 9. Données et mémos sur la blockchain

| #   | Fonction                                      | Description simple                                                                                                                                       |
| --- | --------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 9.1 | Relire l'historique depuis la blockchain       | Toutes les opérations (conversions, noms, allocations) sont rejouées à partir des transactions réelles inscrites sur la blockchain                        |
| 9.2 | Mémos Xcannes                                 | Les opérations internes (conversions, labels…) sont inscrites dans des mémos attachés aux transactions XRPL, ce qui les rend vérifiables par n'importe qui |
| 9.3 | Validation des mémos                          | Chaque mémo est vérifié selon un schéma strict pour éviter les données corrompues                                                                        |

---

## 10. Paramètres et maintenance

| #    | Fonction                                          | Description simple                                                                                                          |
| ---- | ------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------- |
| 10.1 | Configurer l'URL du serveur relay                 | Permet de changer le serveur de communication si nécessaire                                                                 |
| 10.2 | Nettoyage automatique des adresses inactives      | Le serveur supprime de sa base les adresses qui n'ont pas été vues depuis 48h (pas les wallets, juste le suivi d'activité)  |
| 10.3 | Protection contre les abus (rate limiting)        | Chaque point d'accès du serveur est limité en nombre de requêtes pour éviter les abus                                       |
| 10.4 | Devise par défaut                                 | On peut choisir sa devise d'affichage par défaut                                                                            |
