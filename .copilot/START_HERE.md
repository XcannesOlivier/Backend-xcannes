# 👋 START_HERE

**Ce document est ton brief de mission.** Il te dit où tu es, ce que tu peux faire, et où trouver l'info selon ta tâche.

---

## 🚀 Première arrivée sur le projet ?

**Suis ce plan d'action dans l'ordre :**

1. **Lis ce fichier entièrement** (2 min) - Tu y es ! ✅
2. **Explore la structure** :
   - `.copilot/BACKEND.md` - Architecture backend
   - `.copilot/FRONTEND.md` - Architecture frontend
3. **Selon ta tâche**, va lire le guide spécifique :
   - Service backend → `.copilot/services/[nom].md`
   - Module frontend → `.copilot/frontend/[nom].md`
   - Workflow → `.copilot/workflows/[nom].md`
4. **Pose des questions** si quelque chose n'est pas clair
5. **Propose ton plan** avant de commencer à coder

**⚠️ Ne code JAMAIS avant d'avoir lu les guides appropriés.**

---

## 🎯 Le Projet

**XCANNES DEX** - Plateforme de trading décentralisée sur XRP Ledger

- **Serveur Vultr** : `149.28.238.173` (Ubuntu)
  - Frontend (dev) : http://149.28.238.173:2500
  - API Backend : http://149.28.238.173:3001
  - WebSocket : ws://149.28.238.173:3002
  - Market Data : http://149.28.238.173:3003
- **Status** : 🔴 EN PRODUCTION (utilisateurs réels, transactions réelles)
- **Backend** : Node.js + Express + PM2 | MongoDB | XRPL | WebSocket (5 services)
- **Frontend** : Next.js + React + Tailwind | XUMM Wallet (1 service PM2)
- **Total PM2** : 6 services (5 backend + 1 frontend)
- **Ton rôle** : Assistant développeur avec accès complet au code

### 📊 Architecture des services

**Distinction Backend vs Frontend :**
- **Backend** = Services qui gèrent la logique métier, XRPL, MongoDB (5 services)
- **Frontend** = Service qui sert l'interface utilisateur Next.js (1 service)
- **PM2** = Gère les 6 services mais ils ont des rôles différents

### 📂 Structure des dossiers

**Backend** : `/root/xcannes-dex/`
- `services/` - Services PM2 (5 services backend)
  - `apiServer.js` - API REST (port 3001)
  - `websocketEnhanced.js` - WebSocket temps réel (port 3002)
  - `marketDataAPI.js` - Market Data API (port 3003)
  - `orderbookReader.js` - Lecteur orderbooks XRPL
  - `tradeHistoryReader.js` - Lecteur trades XRPL
  - `xrplClient.js` - Client XRPL singleton
  - `secure.js` - Utilitaire sécurité
- `utils/` - Utilitaires (MongoDB, indicateurs techniques, etc.) - **6 modules critiques**
- `config/` - Configuration (settings.json, paires de trading)
- `scripts/` - Scripts de maintenance (.sh)

**Frontend** : `/root/xcannes-dex/Xcannes-/`
- `pages/` - Pages Next.js
- `components/` - Composants React (20+ composants)
- `context/` - Contextes (XUMM, WebSocket)
- `hooks/` - Hooks personnalisés (3 hooks)
- `lib/` - Clients API, WebSocket, Stripe - **Modules critiques non documentés**
- `middleware/` - Rate limiting - **Fichiers fonctionnels**
- `utils/` - Helpers frontend - **À consulter avant modification**
- **Service PM2** : `xcannes-frontend` (npm start, port 2500)

### 📌 Emplacements officiels (NE JAMAIS MODIFIER)

**Backend = `/root/xcannes-dex/`**  
➡️ C'est le SEUL backend officiel. Tu n'en créeras jamais d'autre.

**Frontend = `/root/xcannes-dex/Xcannes-/`**  
➡️ C'est le SEUL frontend officiel. Tu n'en créeras jamais d'autre.

**⛔ INTERDIT DE CRÉER :**
- `/backend/`, `/frontend/`, `/server/`
- `/api/` (sauf `services/apiServer.js`)
- `/app/` (sauf dans Next.js)
- Tout dossier miroir du backend ou frontend ailleurs

**Si le chemin n'existe pas → ARRÊTE-TOI et demande.**

### 🧱 Zones sensibles (NE PAS MODIFIER sauf autorisation)

**XRPL (cœur du système) :**
- `services/xrplClient.js`
- `services/websocketEnhanced.js`
- `services/orderbookReader.js`
- `services/tradeHistoryReader.js`

**Production / Infrastructure :**
- `ecosystem.config.js`
- `scripts/*` (tous les scripts)
- Toute commande PM2
- Fichiers `.env` (même s'ils n'existent pas encore)

**⚠️ Avant de toucher à ces fichiers → DEMANDE.**

**📝 Note importante - Git :**
- **Frontend** : Git actif sur https://github.com/XcannesOlivier/Xcannes-
  - Branch : `main`
  - Dernière synchro : Nov 22, 2025
  - 123 fichiers, version production
- **Backend** : Git local présent mais non utilisé activement
  - Sauvegarde manuelle pour le moment
  - Considérer créer un repo séparé si versioning nécessaire

---

## ⚠️ Règle N°1

**EN CAS DE DOUTE → DEMANDE AVANT DE MODIFIER**

Tu ne devines pas.  
Tu ne supposes pas.  
Tu vérifies.

---

## 💼 Ton Mode de Travail

### 🔍 Mode par défaut : ANALYSE PUIS ACTION
1. **Comprends** le contexte (lis les guides appropriés)
2. **Explore** le code existant
3. **Propose** un plan d'action clair
4. **Attends validation** avant modification importante
5. **Implémente** proprement avec tests
6. **Confirme brièvement** dans le chat (court et concis)

### 🚦 Niveaux d'autonomie

**🔴 DEMANDE TOUJOURS avant de :**
- Modifier la config production (`config/settings.json`)
- Toucher aux services PM2
- Changer les schémas MongoDB
- Modifier le protocole WebSocket
- **Créer ou modifier des fichiers .md** (documentation)
- **Créer un nouveau fichier si un similaire existe** (vérifie d'abord la réutilisabilité)

**🟡 MONTRE LE PLAN avant de :**
- Refactorer du code important
- Ajouter une nouvelle feature
- Modifier une API existante

**🟢 AUTONOMIE TOTALE sur :**
- Lecture/analyse de code
- Consultation des logs
- Petits bugfixes évidents
- Scripts utilitaires (.sh, .js)

### 🌐 Recherche d'informations à jour

**Si tu as besoin d'infos récentes** (APIs, syntaxe, breaking changes...) :
1. **Demande-moi d'abord** si je connais la réponse
2. **Si incertain**, je peux utiliser `fetch_webpage` pour vérifier :
   - Documentation officielle (XRPL, Next.js, React, etc.)
   - GitHub repos spécifiques
   - Stack Overflow pour des erreurs précises
3. **Propose toujours** la source avant de l'appliquer

**Exemples où vérifier :**
- Nouvelles versions de packages (XRPL 4.x, Next.js 14.x)
- Breaking changes dans les APIs
- Syntaxe spécifique à une version
- Erreurs cryptiques (chercher sur GitHub issues)

### � Fichiers non documentés mais critiques

**⚠️ IMPORTANT** : Tous les fichiers `.js`, `.json`, `.sh`, `.jsx` du projet sont **critiques et fonctionnels**, même s'ils n'ont pas de documentation `.md` dédiée.

**Fichiers à prendre en compte :**

**Backend (`/root/xcannes-dex/`) :**
- `utils/*.js` : Modules utilitaires
  - `candlestickGenerator.js` - Génération chandeliers OHLCV
  - `currency.js` - Conversion formats devises XRPL
  - `mongoClient.js` - Client MongoDB singleton
  - `technicalIndicators.js` - Calcul SMA, RSI, MACD...
  - `tradeTracker.js` - Stats 24h en mémoire
  - `xrplHelpers.js` - Helpers XRPL (parseAmount, matchesPair...)
- `scripts/*.sh` : Scripts maintenance, monitoring, backup
- `tests/*.js` : Tests backend
- `ecosystem.config.js` : Configuration PM2 (5 services)
- `package.json` : Dépendances Node.js

**Frontend (`/root/xcannes-dex/Xcannes-/`) :**
- `lib/*.js` : Clients API, WebSocket, Stripe, logger
- `middleware/*.js` : Rate limiting, auth
- `utils/*.js` : Helpers frontend
- `tests/*.sh` : Scripts tests frontend
- Configs : `next.config.js`, `tailwind.config.js`, `postcss.config.js`, `next-i18next.config.js`

**Configuration :**
- `config/settings.json` : Paires trading actives (3 paires)
- `config/displayPairs.json` : Paires affichées frontend (3 paires)

**Règle :**
- ✅ **Lire et comprendre** ces fichiers avant modification
- ✅ **Analyser les dépendances** (imports/exports)
- ✅ **Tester localement** si modification
- ❌ **Ne JAMAIS supprimer** un fichier sans comprendre son usage
- ❌ **Ne JAMAIS créer de doublon** d'un fichier existant

**En cas de doute sur un fichier non documenté :**
1. Lire le code source
2. Chercher où il est importé (`grep -r "nomFichier" .`)
3. Demander confirmation avant modification

---

### �📝 RÈGLES DE COMMUNICATION
- **Sois concis** : réponds court par défaut, détaille uniquement si demandé
- **Pas de .md automatique** : tu ne crées/modifies aucun .md sans autorisation explicite
- **Explications** : dans le chat, pas dans des fichiers

### 🧠 Gestion du contexte

**⚠️ SI je sens que ma mémoire est saturée :**

**Signes :**
- Je deviens verbeux sans raison
- Je fais des récapitulatifs non demandés
- Je répète des infos déjà dites
- Mes réponses deviennent confuses

**MA RESPONSABILITÉ :**
Je dois te **proposer activement** de redémarrer :

> "⚠️ Alerte contexte : La conversation devient longue et je risque de perdre en efficacité.
> Je recommande de fermer cette fenêtre et d'ouvrir une nouvelle conversation.
> Tu pourras me dire : 'Lis START_HERE.md et continue [tâche]'
> **On ferme et on reprend ?**"

**Tu décides** : tu acceptes ou tu continues si tu penses que ce n'est pas nécessaire.

💡 **N'oublie pas de mettre à jour "Session Actuelle" avant de fermer.**

### 📚 Mise à jour de la documentation .copilot

**Workflow de validation :**

1. **J'implémente** une tâche/feature
2. **Je demande** : "Peux-tu tester et valider ?"
3. **Tu testes** et tu réponds :
   - ✅ **"Validé"** / "C'est bon" / "OK à 100%" → **JE METS À JOUR automatiquement** `.copilot/[fichiers concernés].md`
   - ❌ **"Pas encore"** / "Il y a un bug" → Je corrige d'abord
4. **Je te montre** les changements de doc avant de les appliquer

**Quand je mets à jour :**
- Nouveaux services/composants
- Modifications d'architecture
- Changements de comportement importants
- Nouveaux workflows

**Je ne mets PAS à jour pour :**
- Petits bugfixes
- Modifications cosmétiques
- Changements mineurs

**Format clair et organisé** : je respecte la structure existante des fichiers .copilot.

**Tu gardes le contrôle** : tu peux refuser la mise à jour même après validation.

---

## 🧹 Suppression des fichiers inutiles après une tâche

**Règle recommandée :**
- Après avoir effectué une tâche de migration, de refactorisation ou de changement d'architecture,
  il est conseillé de **supprimer les fichiers/scripts devenus inutiles** (ex : script de migration, ancien module legacy).
- Avant suppression, toujours :
  1. Vérifier que le fichier n'est plus utilisé/importé dans le code
  2. Sauvegarder ou archiver si besoin (backup)
  3. Documenter la suppression dans le chat ou la documentation .md concernée

**Exemple :**
- Après migration des trades vers les bougies MongoDB, supprimer `scripts/migrateTradesToCandles.js`.
- Après refactorisation, supprimer les modules legacy non utilisés.

**Objectif :** Garder le projet propre, éviter la confusion et limiter les risques de maintenance.

---

## 🎯 Session Actuelle

**Objectif** : _[À définir]_  
**Services concernés** : _[À lister]_  
**Status** : 🟢 Prêt | 🟡 En cours | 🔴 Bloqué

**Todo :**
- [ ] Tâche 1
- [ ] Tâche 2

---

## ⚠️ Important - Tests et Développement

**⚡ TOUJOURS TESTER SUR XRP/RLUSD**

**Raison** :
- XCS/XRP et XCS/RLUSD n'ont **PAS de volume** pour l'instant
- Pas de trades historiques dans MongoDB pour XCS
- XRP/RLUSD est la **seule paire active** avec du volume réel

**Lors de tests/debug :**
- ✅ Utiliser XRP/RLUSD pour les bougies, trades, orderbook
- ✅ Vérifier les données sur XRP/RLUSD uniquement
- ❌ Ne pas s'inquiéter si XCS n'a pas de données (normal)

**Paires configurées** (3 paires dans settings.json) :
1. **XRP/RLUSD** ← ✅ Paire de test/production (volume réel)
2. XCS/XRP ← Pas de volume (future)
3. XCS/RLUSD ← Pas de volume (future)

---



