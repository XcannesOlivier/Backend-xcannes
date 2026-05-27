# Plan de documentation du Wallet Xcannes

> Ce fichier liste les documents à créer pour avoir une vision claire
> du wallet, savoir où on en est, et pouvoir continuer sereinement.

> **Dernière mise à jour** : 27 mai 2026  
> **Statut** : la majorité des livrables listés ci-dessous existent désormais (voir tableau “État des livrables”).

---

## État des livrables (au 27 mai 2026)

| Thème | Statut | Document de référence |
|---|---|---|
| Glossaire | ✅ Fait | `docs/Dossier_wallet/WALLET_GLOSSARY.md` |
| Modèle mental | ✅ Fait | `docs/Dossier_wallet/WALLET_MENTAL_MODEL.md` |
| Carte du projet | ✅ Fait | `docs/Dossier_wallet/WALLET_PROJECT_MAP.md` |
| Inventaire des fichiers | ✅ Fait | `docs/Dossier_wallet/WALLET_FILE_INVENTORY.md` |
| Parcours utilisateur | ✅ Fait | `docs/Dossier_wallet/WALLET_USER_JOURNEYS.md` |
| État d’avancement | ✅ Fait | `docs/Dossier_wallet/WALLET_STATUS.md` |
| Carte des connexions | ✅ Fait | `docs/Dossier_wallet/WALLET_CONNECTIONS.md` |
| Audit code (nettoyage/duplications) | ✅ Fait | `docs/Dossier_wallet/WALLET_AUDIT.md` |
| Doc “produit” (inventaire features) | ✅ Fait | `docs/WALLET_FEATURES.md` |

Point d’entrée recommandé :
- `docs/README.md` (index documentation)
- `docs/Dossier_wallet/README.md` (index des documents “internes”)

## Documents à produire (dans l'ordre)

### 1. 🗺️ Carte du projet — « Qui fait quoi et où »
**But :** Avoir un seul schéma simple qui montre les 3 grandes zones du wallet
et comment elles communiquent entre elles.

Les 3 zones :
- **L'app mobile** (`xcannes-wallet-native/`) — le coffre-fort, là où le seed vit
- **Le site web** (`Xcannes-/src/components/wallet/`) — l'interface sur ordinateur
- **Le serveur** (`services/`) — le messager qui relaie entre les deux et parle à la blockchain

Livrable : un schéma visuel (type organigramme) + un tableau « dossier → rôle en une phrase ».

✅ Livrable existant : `docs/Dossier_wallet/WALLET_PROJECT_MAP.md`

---

### 2. 📂 Inventaire des fichiers — « Chaque fichier expliqué en une ligne »
**But :** Pouvoir ouvrir n'importe quel fichier et savoir immédiatement à quoi il sert.

Sections :
- **Site web — Écrans principaux** (WalletDashboard, WalletConnectScreen…)
- **Site web — Petits composants** (boutons, lignes de token, bannières…)
- **Site web — Fenêtres pop-up** (envoyer, recevoir, convertir, acheter…)
- **Site web — Hooks** (les 28 « useXxx » — chacun expliqué en langage courant)
- **Site web — Relevés de compte** (statements)
- **Serveur — Services** (relay, replay, paiements, relevés, devises…)
- **Serveur — Utilitaires** (cache, devises, mémos, vérifications…)
- **App mobile — Écrans** (accueil, création, import, scanner, réglages…)
- **App mobile — Services** (biométrie, coffre-fort, communication serveur…)

✅ Livrable existant : `docs/Dossier_wallet/WALLET_FILE_INVENTORY.md`

---

### 3. 🚶 Parcours utilisateur — « Que se passe-t-il quand je fais X ? »
**But :** Suivre le chemin complet d'une action, du clic de l'utilisateur
jusqu'à la blockchain, fichier par fichier.

Parcours à documenter :
- **Créer un wallet** (mobile) — du bouton « Créer » jusqu'au seed stocké
- **Se connecter au site** (scanner QR) — du QR affiché sur l'écran au wallet reconnu
- **Envoyer de l'argent** — de la saisie du montant à la transaction sur la blockchain
- **Convertir des devises** — ex: EUR → USD, comment ça bouge en interne
- **Acheter par carte** (MoonPay) — du clic « Acheter » au crédit sur le wallet
- **Consulter son relevé** — d'où viennent les données et comment elles sont affichées

✅ Livrable existant : `docs/Dossier_wallet/WALLET_USER_JOURNEYS.md`

---

### 4. ✅ État d'avancement — « Qu'est-ce qui marche, qu'est-ce qui manque »
**But :** Un tableau honnête fonctionnalité par fonctionnalité.

Colonnes :
| Fonctionnalité | Terminé ? | Testé ? | Remarques |
|---|---|---|---|
| Créer wallet | ✅ / 🚧 / ❌ | oui/non | … |

Basé sur la liste de WALLET_FEATURES.md (sections 1 à 10) mais avec l'état réel du code.

✅ Livrable existant : `docs/Dossier_wallet/WALLET_STATUS.md`

---

### 5. 📖 Glossaire — « Les mots compliqués traduits en français simple »
**But :** Ne plus être bloqué par le jargon technique.

Exemples de mots à définir :
- **Seed** → la « clé maître » de ton wallet, comme le code PIN ultime
- **Relay** → le messager entre ton téléphone et le site web
- **Hook (useXxx)** → un bout de logique réutilisable (comme une recette de cuisine)
- **Memo XRPL** → un post-it attaché à une transaction sur la blockchain
- **Trust line** → une autorisation donnée pour détenir une devise
- **QR challenge** → un défi temporaire pour prouver que c'est bien toi
- **Reconciliation** → la vérification que les comptes sont cohérents
- **Rate limiter** → un gardien qui empêche trop de requêtes en même temps
- **Redis** → une mémoire rapide du serveur (comme un bloc-notes temporaire)
- **Zlib** → un outil de compression (comme un zip pour les données)
- **tx_blob** → la transaction sous forme de code prêt à être envoyée
- **Webhook** → une notification automatique envoyée par un service externe

✅ Livrable existant : `docs/Dossier_wallet/WALLET_GLOSSARY.md`

---

### 6. 🔗 Carte des connexions — « Quel fichier appelle quel autre fichier »
**But :** Quand tu modifies un fichier, savoir quels autres fichiers seront impactés.

Livrable : pour chaque fichier important, la liste de :
- ce qu'il utilise (ses dépendances)
- qui l'utilise (qui en dépend)

✅ Livrable existant : `docs/Dossier_wallet/WALLET_CONNECTIONS.md`

---

## Ordre recommandé

| Étape | Document | Pourquoi d'abord |
|-------|----------|-------------------|
| 0 | `docs/README.md` + `docs/Dossier_wallet/README.md` | Pour choisir le bon document sans se perdre |
| 1 | Glossaire | Pour que tout le reste soit lisible |
| 2 | Modèle mental | Pour comprendre les concepts avant les fichiers |
| 3 | Carte du projet | Pour avoir la vue d'ensemble |
| 4 | Inventaire des fichiers | Pour savoir ce qui existe |
| 5 | Parcours utilisateur | Pour comprendre comment ça marche |
| 6 | État d'avancement | Pour savoir où tu en es |
| 7 | Carte des connexions | Pour modifier le code en confiance |

---

## Fichiers existants à garder en tête

- `docs/WALLET_FEATURES.md` — liste des fonctionnalités (déjà bien fait, sert de base)
- `docs/RESTART_GUIDE.md` — comment relancer les services
- `docs/FAWAZ_SYSTEM.md` — le système de taux de change
- `docs/AUDIT_MOONPAY_SESSION_AUTH.md` — sécurité MoonPay
- `docs/DEPLOYMENT_SYNC.md` — déploiement
