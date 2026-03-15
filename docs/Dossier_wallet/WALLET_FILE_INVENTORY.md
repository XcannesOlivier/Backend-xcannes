# Inventaire des fichiers du Wallet Xcannes

> Chaque fichier du wallet expliqué en une phrase.
> Classé par zone (site web, serveur, mobile, MoonPay, tests).
> Si un mot te bloque → voir `WALLET_GLOSSARY.md`.

---

## 🖥️ Site Web — Écrans principaux

*Dossier : `Xcannes-/src/components/wallet/`*

| Fichier | Ce qu'il fait |
|---------|---------------|
| **WalletDashboard.jsx** | Page principale du portefeuille : affiche le solde total, la liste des devises et les boutons d'action (envoyer, recevoir, échanger, acheter). |
| **WalletConnectScreen.jsx** | Écran de connexion : sur ordinateur il affiche un QR code à scanner, sur mobile il intègre directement l'app de création de portefeuille. |
| **WalletConnectButton.jsx** | Bouton « Se connecter / Déconnecter » avec un point vert quand le portefeuille est connecté. |
| **WalletRelayQRModal.jsx** | Fenêtre qui affiche un QR code (ou un bouton sur mobile) pour connecter ou signer une transaction depuis n'importe quelle page du site. |
| **walletDashboardConfig.js** | Configuration : icônes, drapeaux, symboles monétaires et liste des cryptos acceptées dans le portefeuille. |
| **walletDashboardConfig.test.js** | Tests automatisés pour vérifier l'affichage des codes devises et le formatage des montants. |

---

## 🖥️ Site Web — Composants (briques de l'interface)

*Dossier : `Xcannes-/src/components/wallet/components/`*

| Fichier | Ce qu'il fait |
|---------|---------------|
| **WalletDashboardHeader.jsx** | En-tête : solde total, adresse copiable, nom du wallet, bouton rafraîchir, menus paramètres et configuration. |
| **WalletDashboardTokenList.jsx** | Liste déroulante de toutes les devises détenues dans le portefeuille. |
| **WalletDashboardTokenRow.jsx** | Une ligne de devise : icône/drapeau, code, solde et contre-valeur en dollars. |
| **WalletDashboardActionRow.jsx** | Barre de 4 boutons d'action rapide : Envoyer, Recevoir, Échanger, Acheter. |
| **WalletDashboardFooter.jsx** | Pied de page avec le logo « XCANNES » (version bureau uniquement). |
| **WalletDashboardSaveAddressPrompt.jsx** | Fenêtre qui propose d'enregistrer une adresse avec un nom après un envoi ou une réception. |
| **WalletPendingPayreqs.jsx** | Panneau repliable qui affiche les demandes de paiement en attente, avec possibilité de les reprendre ou supprimer. |
| **WalletSettingsDropdown.jsx** | Menu engrenage : afficher le QR du wallet, choisir sa devise préférée, voir les infos du portefeuille. |
| **WalletSetupDropdown.jsx** | Guide de configuration initiale en 2 étapes : activer le portefeuille (dépôt XRP minimum) puis choisir un nom et une devise. |
| **WalletToastOverlay.jsx** | Petites notifications temporaires (succès vert, erreur rouge, alerte orange, info bleu) qui apparaissent en bas de l'écran. |
| **ReconciliationBanner.jsx** | Bannière d'alerte quand les comptes Xcannes ne sont plus à jour suite à des dépenses via un autre wallet. |
| **PreferredCurrencySelector.jsx** | Menu déroulant pour choisir sa devise d'affichage, avec 5 devises populaires en accès rapide et un champ de recherche. |
| **QRScanner.jsx** | Scanner QR plein écran utilisant la caméra ou l'import d'image, pour lire des adresses ou des demandes de paiement. |

---

## 🖥️ Site Web — Fenêtres pop-up (modales)

*Dossier : `Xcannes-/src/components/wallet/modals/`*

| Fichier | Ce qu'il fait |
|---------|---------------|
| **WalletDashboardSendModal.jsx** | Fenêtre d'envoi : choisir une devise, saisir un destinataire et un montant, scanner un QR, puis confirmer. |
| **WalletDashboardReceiveModal.jsx** | Fenêtre de réception : génère un QR code de demande de paiement avec ton adresse, un montant et une devise. |
| **WalletDashboardSwapModal.jsx** | Fenêtre de conversion entre deux devises du portefeuille, avec aperçu du taux et confirmation par glissement. |
| **WalletDashboardCashModal.jsx** | Fenêtre rassemblant les onglets Acheter et Vendre de la crypto contre monnaie traditionnelle (MoonPay). |
| **WalletDashboardPayreqModal.jsx** | Fenêtre de demande de paiement reçue : la payer, la garder pour plus tard, ou enregistrer l'adresse de l'expéditeur. |
| **WalletDashboardStatementModals.jsx** | Fenêtre qui charge et affiche les relevés de compte (global ou par devise). |
| **WalletActivationModal.jsx** | Fenêtre proposant 3 façons d'activer un wallet : envoyer des XRP soi-même, demander à un tiers, ou acheter via MoonPay. |
| **WalletActivationRequestModal.jsx** | Fenêtre qui génère un lien de demande d'activation (1 XRP) à partager avec quelqu'un. |
| **WalletInfoModal.jsx** | Fenêtre explicative décrivant le fonctionnement du portefeuille Xcannes (sécurité, devises, RLUSD). |
| **MoonPayBuyModal.jsx** | Fenêtre intégrant le widget MoonPay pour acheter du XRP ou RLUSD par carte bancaire, avec suivi du statut. |
| **MoonPaySellModal.jsx** | Fenêtre intégrant le widget MoonPay pour vendre des cryptos contre de la monnaie traditionnelle. |
| **TransactionProgressModal.jsx** | Fenêtre d'état d'une transaction : en attente (animation), succès (confettis 🎉), ou erreur (rouge). |
| **walletModalTokens.js** | Styles partagés : couleurs des boutons d'action et dimensions des fenêtres pop-up. |

*Dossier : `Xcannes-/src/components/wallet/desktop/` et `mobile/`*

| Fichier | Ce qu'il fait |
|---------|---------------|
| **WalletDesktopModals.jsx** | Conteneur qui affiche les fenêtres pop-up intégrées dans le panneau latéral sur ordinateur. |
| **WalletMobileModals.jsx** | Conteneur qui affiche les mêmes fenêtres en plein écran sur mobile, avec animations adaptées. |

---

## 🖥️ Site Web — Hooks (recettes de logique réutilisables)

*Dossier : `Xcannes-/src/components/wallet/hooks/`*

> Rappel : un « hook » c'est un bout de logique réutilisable. Son nom commence par `use` et décrit ce qu'il gère.

| Hook | Ce qu'il gère |
|------|---------------|
| **useAugmentedCurrencyLines** | Complète les lignes de devises du serveur avec des devises par défaut (USD, EUR, CHF…) et les trie par priorité. |
| **useCurrencyLinesActions** | Valide et envoie la création ou modification d'une ligne de devise au serveur. |
| **useCurrencyLinesForm** | L'état du formulaire de ligne de devise (quel code devise ? quel montant alloué ?). |
| **useDesktopInlineFlags** | Détermine quel panneau latéral est visible sur la version bureau (envoi, réception, conversion, etc.). |
| **useIsDesktop** | Détecte si l'écran est assez large pour être un ordinateur (≥ 768 pixels). |
| **usePaymentRequestScanner** | Gère le scanner QR et pré-remplit automatiquement une demande de paiement à partir des données scannées. |
| **usePayreqStorage** | Sauvegarde les demandes de paiement en attente dans le navigateur pour y revenir plus tard. |
| **usePreferredCurrency** | Gère le choix de la devise d'affichage préférée (choix local → valeur blockchain → USD par défaut). |
| **useReconciliation** | Détecte quand le solde réel est inférieur aux allocations et permet de confirmer la correction sur la blockchain. |
| **useRlusdPerUnitRates** | Récupère les taux de change entre le dollar et chaque devise affichée dans le portefeuille. |
| **useSavedAddresses** | Charge et enregistre la liste des adresses de destinataires favorites dans le navigateur. |
| **useSendForm** | L'état du formulaire d'envoi (onglet actif, devise, destinataire, montant) + remise à zéro. |
| **useSendTransaction** | Construit et signe la transaction d'envoi de fonds, avec gestion des mémos spéciaux (MoonPay, demande de paiement). |
| **useSwapConversion** | La logique de conversion entre deux devises : calcul du montant, aperçu, signature et soumission. |
| **useTokenDisplayLabels** | Calcule les noms, icônes et montants formatés pour chaque devise du portefeuille. |
| **useUsdTotalLabel** | Calcule et formate le solde total converti dans la devise préférée de l'utilisateur. |
| **useWalletActivation** | Toute la logique d'activation : trustline RLUSD, activation XRP, achat MoonPay, envoi depuis un autre wallet. |
| **useWalletCurrencyLines** | Récupère les lignes de devises depuis le serveur, avec un cache local de 2 minutes. |
| **useWalletIncomingToast** | Interroge le serveur toutes les 12 secondes pour détecter les paiements entrants et afficher une notification. |
| **useWalletLabel** | Gère le nom personnalisé du portefeuille affiché dans l'en-tête. |
| **useWalletMeta** | Fournit l'affichage du nom du portefeuille avec un éventuel badge visuel. |
| **useWalletModalProps** | Centralise les propriétés de toutes les fenêtres pop-up pour éviter la duplication entre bureau et mobile. |
| **useWalletNavigation** | Les boutons de navigation : ouvrir un relevé, copier l'adresse, rafraîchir le solde, changer de vue. |
| **useWalletSendOrchestrator** | Orchestre tout le processus d'envoi : formulaire + adresses sauvegardées + scanner QR + soumission. |
| **useWalletSwapOrchestrator** | Orchestre tout le processus de conversion de devises et d'achat/vente cash (MoonPay). |
| **useWalletToast** | Système de notifications (succès, erreur, alerte, info) et dialogues de confirmation du portefeuille. |
| **useWalletTokens** | Trie et enrichit la liste des jetons du portefeuille en ajoutant les allocations RLUSD par devise. |
| **useXrplConnectionIndicator** | Le petit point coloré qui indique l'état de connexion au réseau (vert = connecté, orange = en cours, rouge = déconnecté). |

---

## 🖥️ Site Web — Relevés de compte

*Dossier : `Xcannes-/src/components/wallet/statements/`*

| Fichier | Ce qu'il fait |
|---------|---------------|
| **GlobalStatement.jsx** | Relevé global consolidant toutes les devises, avec historique par mois et possibilité d'impression ou partage. |
| **CurrencyStatement.jsx** | Relevé pour une devise spécifique, avec historique des transactions, solde et export. |
| **StatementMonthSelect.jsx** | Menu déroulant pour choisir le mois à afficher dans un relevé. |
| **statementShared.js** | Petits utilitaires partagés entre les relevés (icône de partage, drapeaux, durée de surbrillance). |
| **useCurrencyStatementData.js** | Sélection du mois, filtrage des transactions et calcul des statistiques pour le relevé d'une devise. |
| **useCurrencyStatementFormatters.js** | Mise en forme des descriptions, montants et icônes dans le relevé par devise. |
| **useStatementDocHash.js** | Calcule une empreinte numérique du relevé pour en garantir l'intégrité (anti-falsification). |
| **useStatementWalletLabel.js** | Récupère le nom du portefeuille pour l'afficher en en-tête du relevé. |

---

## ⚙️ Serveur — Services principaux

*Dossier : `services/`*

| Fichier | Ce qu'il fait |
|---------|---------------|
| **apiServer.js** | Le cerveau du serveur : reçoit toutes les requêtes du site et du mobile, et les distribue aux bons modules. Port 3001. |
| **websocketEnhanced.js** | Le haut-parleur : pousse les infos en temps réel aux navigateurs connectés (nouveau paiement, statut transaction). Port 3002. |
| **marketDataAPI.js** | Le bureau de change : sert les taux de change EUR/USD/GBP… stockés en base de données. Port 3003. |
| **fawazForexFeed.js** | Le coursier : va chercher les taux de change frais toutes les 12 heures et les range dans MongoDB. |
| **xrplClient.js** | Le téléphone vers la blockchain : gère la connexion au réseau XRPL (mode streaming continu + mode requête ponctuelle). |
| **xrplPayments.js** | La boîte à outils des paiements : convertit les dates, extrait les montants, détermine le sens (envoi/réception). |
| **walletCurrencyLines.js** | Extrait le solde RLUSD depuis la blockchain et calcule le résumé des lignes de devises (alloué vs. non alloué). |
| **walletOnchainReplay.js** | Le rejoueur : relit toutes les transactions depuis la blockchain pour reconstruire l'historique complet du wallet. |
| **walletStatement.js** | Le comptable : construit le relevé de compte par devise avec le calcul des mouvements et des soldes courants. |

*Dossier : `services/walletRelay/`*

| Fichier | Ce qu'il fait |
|---------|---------------|
| **walletRelayRouter.js** | Le facteur : gère le protocole de communication entre le site web et le mobile (challenge QR → preuve → transaction signée), sans jamais toucher aux clés privées. |

---

## ⚙️ Serveur — Routes (les « portes d'entrée »)

*Dossier : `services/routes/`*

| Fichier | Ce qu'il fait |
|---------|---------------|
| **walletRoutes.js** | Les 3 routes principales : consulter le solde (`/balance`), le nom du wallet (`/label`), et le relevé (`/statement`). |
| **convertRoutes.js** | La route de conversion de devises (`/convert`). |
| **currencyLinesRoutes.js** | Les routes pour consulter et modifier les lignes de devises (`/currency-lines`). |
| **activationRoutes.js** | La route d'activation du wallet (`/prepare-activation`) qui gère 3 cas : créer la trustline, enregistrer le nom, ou signaler que c'est déjà fait. |
| **walletConstants.js** | Les constantes partagées par toutes les routes : adresse de l'émetteur RLUSD, tags MoonPay, etc. |
| **walletDbHelpers.js** | Vérifie que le format d'une adresse XRPL est valide. |
| **walletHelpers.js** | Un module « passe-plat » qui regroupe les imports de tous les autres modules utilitaires pour simplifier les imports. |
| **walletRateLimiters.js** | Le vigile : limite le nombre de requêtes par IP et par minute pour protéger le serveur contre les abus. |
| **walletReplayHelpers.js** | Les outils du rejoueur : lecture des transactions XRPL, extraction des mémos et construction des données de replay. |

---

## ⚙️ Serveur — Utilitaires

*Dossier : `utils/`*

| Fichier | Ce qu'il fait |
|---------|---------------|
| **async.js** | Un seul outil : « attendre X millisecondes » (fonction `sleep`). |
| **cacheClient.js** | Le bloc-notes rapide du serveur : cache Redis avec plan B en mémoire locale si Redis est en panne, plus le système de messages entre services (pub/sub). |
| **currency.js** | Normalise les codes de devises XRPL (les met en majuscules, décode le format hexadécimal 40 caractères) et définit les actifs supportés. |
| **fawazExcludedCurrencies.js** | La liste des devises à ignorer dans les taux de change (devises retirées de la circulation, etc.). |
| **memoMetrics.js** | Compteurs internes pour suivre la qualité du décodage des mémos (combien réussis, combien échoués…). |
| **mongoClient.js** | La connexion à la base de données MongoDB (2 bases : market data + wallet), avec reconnexion automatique. |
| **originPolicy.js** | La liste des sites web autorisés à communiquer avec le serveur (politique CORS). |
| **xcannesMemoSchemas.js** | Le dictionnaire des mémos Xcannes : les 5 types de mémos (label, conversion, demande de paiement, MoonPay, réconciliation), leur format compact pour la blockchain, et les outils pour les construire/lire/valider. |
| **xrplHelpers.js** | Vérifie qu'une adresse XRPL est valide (commence par « r », bonne longueur, bons caractères). |

---

## 📱 App Mobile — Écrans

*Dossier : `xcannes-wallet-native/src/screens/`*

| Fichier | Ce qu'il fait |
|---------|---------------|
| **WelcomeScreen.js** | Écran d'accueil : « Créer un nouveau wallet » ou « Importer un wallet existant ». |
| **CreateWalletScreen.js** | Écran de création : génère les clés du wallet, vérifie la biométrie, et stocke le seed dans le coffre-fort du téléphone. |
| **BackupScreen.js** | Écran de sauvegarde : demande de confirmer les 4 derniers caractères du seed avant de continuer (pour s'assurer que tu l'as bien noté). |
| **ImportScreen.js** | Écran d'importation : supporte 4 formats de saisie pour restaurer un wallet existant. |
| **UnlockScreen.js** | Écran de déverrouillage : demande Face ID/Touch ID, avec sélecteur si tu as plusieurs wallets. |
| **ScannerScreen.js** | Écran de scan : utilise la caméra pour scanner les QR codes de connexion et de signature. |
| **SettingsScreen.js** | Écran de réglages : configurer l'URL du serveur, gérer les wallets (liste, suppression), infos de l'app. |

---

## 📱 App Mobile — Services (logique interne)

*Dossier : `xcannes-wallet-native/src/services/`*

| Fichier | Ce qu'il fait |
|---------|---------------|
| **biometricService.js** | Gère l'authentification par Face ID / Touch ID. Pas de code PIN en remplacement (sécurité maximale). |
| **keychainService.js** | Stocke et récupère le seed dans le coffre-fort matériel du téléphone (Keychain iOS / Keystore Android). |
| **relayService.js** | Communique avec le serveur relay : récupérer un challenge, soumettre une preuve de connexion, envoyer une transaction signée. |
| **settingsService.js** | Sauvegarde les préférences utilisateur (URL du serveur relay, etc.) de façon persistante. |
| **walletService.js** | Génère les clés du wallet et signe les transactions localement — le seed ne quitte jamais l'appareil. |

*Dossier : `xcannes-wallet-native/src/navigation/`*

| Fichier | Ce qu'il fait |
|---------|---------------|
| **AppNavigator.js** | Définit l'enchaînement des écrans : Accueil → Créer → Sauvegarder → Scanner → Réglages. |

*Fichier racine :*

| Fichier | Ce qu'il fait |
|---------|---------------|
| **App.js** | Point d'entrée de l'app mobile. Monte le navigateur et désactive les logs en production. |

---

## 💳 Service MoonPay (achat/vente par carte)

*Dossier : `moonpay-service/`*

| Fichier | Ce qu'il fait |
|---------|---------------|
| **server.js** | Serveur principal du service MoonPay. Port 3010. |
| **config/moonpay.config.js** | Configuration : clés API, URLs, environnement (test ou production), sites autorisés. |
| **controllers/buyController.js** | Génère les liens du widget MoonPay pour acheter ou vendre de la crypto. |
| **controllers/webhookController.js** | Reçoit les notifications automatiques de MoonPay (achat terminé, échoué, etc.) et les enregistre. |
| **routes/buy.routes.js** | Les routes HTTP pour générer les liens d'achat/vente et lister les devises acceptées. |
| **routes/webhook.routes.js** | La route HTTP qui reçoit les notifications MoonPay, avec vérification d'authenticité. |
| **services/moonpayClient.js** | L'intermédiaire qui parle à l'API MoonPay (signer les URLs, vérifier les webhooks). |
| **utils/errorHandler.js** | Gère les erreurs du service MoonPay de manière centralisée. |
| **utils/logger.js** | Journalisation du service MoonPay (horodatage + format structuré). |
| **utils/moonpayTransactionNormalization.js** | Nettoie et valide les données de transactions MoonPay reçues. |

---

## 🧪 Tests

*Dossier : `tests/`*

| Fichier | Ce qu'il teste |
|---------|----------------|
| **activationRoutes.test.js** | Les 3 scénarios d'activation du wallet (trustline, label, déjà configuré). |
| **decodeXrplCurrencyHex.test.js** | Le décodage des codes devises en hexadécimal. |
| **fawazExcludedCurrencies.test.js** | La cohérence de la liste des devises exclues. |
| **memoMetrics.test.js** | L'enregistrement des compteurs de mémos. |
| **memoSchemaSync.test.js** | Que les formats de mémos sont identiques entre le serveur et le site web. |
| **memoZlibEncoding.test.js** | La compression/décompression des mémos (aller-retour zlib). |
| **normalizeCurrencyCode.test.js** | La mise en forme des codes devises (majuscules, trim, hex). |
| **originPolicy.test.js** | La politique de sites autorisés (CORS). |
| **walletConstants.test.js** | Les constantes du wallet et la lecture des variables d'environnement. |
| **walletCurrencyLines.test.js** | L'extraction du solde RLUSD et le calcul des lignes de devises. |
| **walletDbHelpers.test.js** | La validation du format des adresses wallet. |
| **walletOnchainReplay.test.js** | Le décodage des mémos depuis les transactions de la blockchain. |
| **walletRateLimiters.test.js** | Le limiteur de requêtes (rate limiter). |
| **walletReconciliation.test.js** | La détection du décalage entre solde réel et allocations. |
| **walletRelayRouter.test.js** | Le cycle de vie complet du relay (challenge → connexion → soumission). |
| **walletReplayHelpers.test.js** | Les fonctions utilitaires du rejoueur (sans appel réseau). |
| **walletStatement.test.js** | La construction du relevé de compte par devise. |
| **xcannesMemoSchemas.test.js** | La validation et construction des mémos Xcannes v2. |
| **xrplHelpers.test.js** | La validation des adresses XRPL. |
| **xrplPayments.test.js** | Le parsing des paiements (dates, montants, direction). |

---

## 📊 Résumé chiffré

| Zone | Fichiers | Détail |
|------|----------|--------|
| 🖥️ Site Web | **69** | 6 écrans + 13 composants + 15 modales + 28 hooks + 8 relevés |
| ⚙️ Serveur | **19** | 10 services + 9 routes |
| 🔧 Utilitaires | **9** | Outils partagés |
| 📱 Mobile | **14** | 7 écrans + 5 services + 1 navigateur + 1 App.js |
| 💳 MoonPay | **10** | 1 serveur + 1 config + 2 contrôleurs + 2 routes + 1 client + 3 utils |
| 🧪 Tests | **20** | Tests automatisés |
| **Total** | **~141** | |

---

> 📌 **Document suivant :** Les parcours utilisateur (que se passe-t-il quand je fais X ?).
