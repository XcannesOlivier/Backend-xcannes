# Inventaire des fichiers du Wallet Xcannes

> **Statut** : note (inventaire). Point d’entrée : `../../INDEX.md`.
>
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
| **WalletActiveLabel.jsx** | Petit badge/label d’état (ex : “actif”) affiché dans l’UI du wallet. |
| **ActivityIconSvg.jsx** | Icône SVG utilisée pour l’activité / états (utilitaire UI). |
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
| **WalletDashboardSendChoiceModal.jsx** | Fenêtre “choix d’envoi” (ex : envoyer à une adresse / scanner / payer une demande). |
| **WalletDashboardCashChoiceModal.jsx** | Fenêtre “choix cash” (sélection provider + paramètres) avant d’ouvrir l’on/off-ramp. |
| **WalletDashboardCashModal.jsx** | Fenêtre rassemblant les parcours “cash” (on/off-ramp) : MoonPay et/ou Topper selon configuration. |
| **WalletDashboardUsdSwapModal.jsx** | Fenêtre de conversion “USD stable” ↔ RLUSD (UX dédiée), avec pré-remplissage et variantes. |
| **WalletDashboardStatementModals.jsx** | Fenêtre qui charge et affiche les relevés de compte (global ou par devise). |
| **WalletActivationModal.jsx** | Fenêtre proposant 3 façons d'activer un wallet : envoyer des XRP soi-même, demander à un tiers, ou acheter via MoonPay. |
| **WalletActivationRequestModal.jsx** | Fenêtre qui génère un lien de demande d'activation (1 XRP) à partager avec quelqu'un. |
| **WalletInfoModal.jsx** | Fenêtre explicative décrivant le fonctionnement du portefeuille Xcannes (sécurité, devises, RLUSD). |
| **MoonPayBuyModal.jsx** | Fenêtre intégrant le widget MoonPay pour acheter du XRP ou RLUSD par carte bancaire, avec suivi du statut. |
| **MoonPaySellModal.jsx** | Fenêtre intégrant le widget MoonPay pour vendre des cryptos contre de la monnaie traditionnelle. |
| **TopperBuyModal.jsx** | Fenêtre intégrant Topper (Uphold) pour acheter des actifs (si activé). |
| **TopperSellModal.jsx** | Fenêtre intégrant Topper (Uphold) pour vendre des actifs (si activé). |
| **TransactionProgressModal.jsx** | Fenêtre d'état d'une transaction : en attente (animation), succès (confettis 🎉), ou erreur (rouge). |
| **walletModalTokens.js** | Constantes UI partagées (tokens/variants/couleurs) utilisées par plusieurs modales. |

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
| **useActivityBanner** | Affiche et gère les messages “activité récente” (skeleton + fallback + refresh). |
| **useDesktopInlineFlags** | Détermine quel panneau latéral est visible sur la version bureau (envoi, réception, conversion, etc.). |
| **useFlashNotice** | Gestion de messages courts “flash” (info/alerte) côté UI. |
| **useIsDesktop** | Détecte si l'écran est assez large pour être un ordinateur (≥ 768 pixels). |
| **useModalDragToClose** | Gestion du “drag to close” pour certaines modales sur mobile. |
| **useMoonpayBase** | Helpers partagés MoonPay (state machine, garde-fous, tracking local). |
| **useMoonpayBuySettlement** | Suivi et finalisation du flux d’achat MoonPay côté wallet (settlement/replay). |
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
| **useTransactionProgress** | État et UI de progression d’une transaction (pending/success/error). |
| **useUsdTotalLabel** | Calcule et formate le solde total converti dans la devise préférée de l'utilisateur. |
| **useWalletActivation** | Toute la logique d'activation : trustline RLUSD, activation XRP, achat MoonPay, envoi depuis un autre wallet. |
| **useWalletCurrencyLines** | Récupère les lignes de devises depuis le serveur, avec un cache local de 2 minutes. |
| **useWalletIncomingToast** | Interroge le serveur toutes les 12 secondes pour détecter les paiements entrants et afficher une notification. |
| **useWalletLabel** | Gère le nom personnalisé du portefeuille affiché dans l'en-tête. |
| **useWalletMeta** | Fournit l'affichage du nom du portefeuille avec un éventuel badge visuel. |
| **useWalletModalProps** | Centralise les propriétés de toutes les fenêtres pop-up pour éviter la duplication entre bureau et mobile. |
| **useWalletNavigation** | Les boutons de navigation : ouvrir un relevé, copier l'adresse, rafraîchir le solde, changer de vue. |
| **useWalletRecentActivityBanner** | Contrôle la bannière “activité récente” (affichage + état) sur le dashboard. |
| **useWalletSendOrchestrator** | Orchestre tout le processus d'envoi : formulaire + adresses sauvegardées + scanner QR + soumission. |
| **useWalletSwapOrchestrator** | Orchestre la conversion de devises et les parcours cash (MoonPay/Topper selon config). |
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
| **XrpNetworkStatement.jsx** | Vue “réseau XRP” (activité XRPL) séparée du statement multi-devises. |
| **StatementMonthSelect.jsx** | Menu déroulant pour choisir le mois à afficher dans un relevé. |
| **CurrencyTransactionDetailModal.jsx** | Détails d’une transaction dans un relevé par devise. |
| **GlobalMovementDetailModal.jsx** | Détails d’un mouvement dans le relevé global. |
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
| **xrplDexQuote.js** | Logique de cotation indicative RLUSD↔XRP (simulation à partir des offers XRPL). |
| **xrplRlusdXrpBook.js** | Récupère le carnet `book_offers` RLUSD/XRP (cache court) depuis XRPL. |
| **xrplSwapExecution.js** | Construit la transaction XRPL (OfferCreate IOC) pour swap XRP↔RLUSD, avec slippage. |

*Dossier : `services/walletRelay/`*

| Fichier | Ce qu'il fait |
|---------|---------------|
| **walletRelayRouter.js** | Le facteur : gère le protocole de communication entre le site web et le mobile (challenge QR → preuve → transaction signée), sans jamais toucher aux clés privées. |

---

## ⚙️ Serveur — Routes (les « portes d'entrée »)

*Dossier : `services/routes/`*

| Fichier | Ce qu'il fait |
|---------|---------------|
| **walletRoutes.js** | Endpoints wallet : solde (`/balance`), label (`/label`), adresses sauvegardées (`/saved-addresses`), relevé (`/statement`), statut tx (`/tx-status`). |
| **convertRoutes.js** | La route de conversion de devises (`/convert`). |
| **currencyLinesRoutes.js** | Les routes pour consulter et modifier les lignes de devises (`/currency-lines`). |
| **activationRoutes.js** | La route d'activation du wallet (`/prepare-activation`) qui gère 3 cas : créer la trustline, enregistrer le nom, ou signaler que c'est déjà fait. |
| **xrplQuoteRoutes.js** | Quote indicatif RLUSD/XRP (`/rlusd-xrp-quote`). |
| **xrplSwapRoutes.js** | Préparation d’un swap XRPL RLUSD↔XRP (`/xrpl-swap/prepare`). |
| **walletConstants.js** | Les constantes partagées par toutes les routes : adresse de l'émetteur RLUSD, tags MoonPay, etc. |
| **walletDbHelpers.js** | Vérifie que le format d'une adresse XRPL est valide. |
| **walletHelpers.js** | Un module « passe-plat » qui regroupe les imports de tous les autres modules utilitaires pour simplifier les imports. |
| **walletRateLimiters.js** | Le vigile : limite le nombre de requêtes par IP et par minute pour protéger le serveur contre les abus. |
| **walletReplayHelpers.js** | Les outils du rejoueur : lecture des transactions XRPL, extraction des mémos et construction des données de replay. |
| **walletTrustlines.js** | Helpers pour détecter la trustline RLUSD sur `account_lines`. |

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
| **rlusdMath.js** | Petites fonctions utilitaires de calcul/arrondi RLUSD (sécurité numérique). |
| **xcannesMemoSchemas.js** | Schémas + builders/validateurs des mémos XCANNES v2 (wallet_label, conversion, payreq, moonpay, simpleswap, reconcile, address_book). |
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

## 🟣 Service Topper (Uphold) (achat/vente)

*Dossier : `topper-service/`*

| Fichier | Ce qu'il fait |
|---------|---------------|
| **server.js** | Serveur principal du service Topper. Port 3020. |
| **config/topper.config.js** | Configuration : environnement, URLs, CORS, rate limiting, clés JWK, etc. |
| **controllers/rampController.js** | Génère les URLs d’on-ramp / off-ramp (buy/sell) côté Topper. |
| **controllers/webhookController.js** | Reçoit les webhooks Topper et vérifie les signatures (si activé). |
| **routes/ramp.routes.js** | Routes HTTP pour buy/sell (génération d’URL). |
| **routes/webhook.routes.js** | Route HTTP webhook (raw body + vérification). |
| **services/topperClient.js** | Client HTTP Topper (construction requêtes / helpers). |
| **scripts/generateSigningKeys.js** | Génère des clés de signature (ex : sandbox) pour les webhooks. |
| **utils/errorHandler.js** | Gestion centralisée des erreurs. |
| **utils/logger.js** | Journalisation structurée du service. |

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
| **moonpayTransactionNormalization.test.js** | La normalisation/validation des événements MoonPay. |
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
| **xrplDexQuote.test.js** | Les quotes RLUSD↔XRP (simulation offers + règles). |
| **xrplHelpers.test.js** | La validation des adresses XRPL. |
| **xrplPayments.test.js** | Le parsing des paiements (dates, montants, direction). |
| **xrplSwapExecution.test.js** | La construction du `txjson` OfferCreate IOC pour swap RLUSD↔XRP. |

---

## 📊 Résumé chiffré

| Zone | Fichiers | Détail |
|------|----------|--------|
| 🖥️ Site Web | **~97** | 15 composants + 17 modales + 36 hooks + 11 relevés (+ conteneurs desktop/mobile + utils/tests) |
| ⚙️ Serveur | **~25** | 12 services (`services/`) + 1 relay router + 12 modules/routes (`services/routes/`) |
| 🔧 Utilitaires | **10** | Outils partagés (`utils/`) |
| 📱 Mobile | **14** | 7 écrans + 5 services + 1 navigateur + 1 App.js |
| 💳 MoonPay | **12** | 1 serveur + 1 config + 2 contrôleurs + 2 routes + 2 models + 1 client + 3 utils |
| 🟣 Topper | **10** | 1 serveur + 1 config + 2 contrôleurs + 2 routes + 1 client + 1 script + 2 utils |
| 🧪 Tests | **23** | Tests automatisés (`tests/*.test.js`) |
| **Total** | **~191** | |

---

> 📌 **Document suivant :** Les parcours utilisateur (que se passe-t-il quand je fais X ?).
