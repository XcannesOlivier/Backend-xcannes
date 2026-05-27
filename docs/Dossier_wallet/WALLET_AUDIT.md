# 🔍 Audit du code — Wallet Xcannes

> **Date** : 15 mars 2026  
> **Dernière vérification** : 27 mai 2026  
> **Périmètre** : tout le code wallet (serveur, site web, mobile, MoonPay)  
> **But** : identifier le code mort, dupliqué et incohérent pour assainir le projet.  
> **Analogie** : c'est le diagnostic du garagiste — on liste tout ce qui est cassé, rouillé ou en double avant de réparer.

⚠️ Note dépôt : le frontend `Xcannes-/` est traité comme un repo séparé (ignoré par le `.gitignore` racine).  
Certaines sections “Frontend” de cet audit ne sont vérifiables que si ce dossier est présent dans votre copie de travail.

---

## Table des matières

1. [Résumé exécutif](#1-résumé-exécutif)
2. [Code mort](#2-code-mort)
3. [Code dupliqué](#3-code-dupliqué)
4. [Incohérences](#4-incohérences)
5. [Plan d'action](#5-plan-daction)

---

## 1. Résumé exécutif

| Catégorie | Éléments trouvés | Risque principal |
|-----------|:----------------:|------------------|
| 🗑️ Code mort | **~50 éléments** | Code inutile qui encombre la lecture et la maintenance |
| 📋 Code dupliqué | **6 duplications** (dont 1 de ~700 lignes) | Divergences silencieuses entre copies → bugs subtils |
| ⚠️ Incohérences | **9 problèmes** (3 élevés, 3 moyens, 3 faibles) | Données corrompues ou déploiement cassé |

**Chiffre clé** : `walletService.js` (mobile) a **13 fonctions mortes sur 22** — 59% du fichier ne sert à rien.

---

## 2. Code mort

> **Code mort** = du code qui existe mais que personne n'utilise. C'est comme des meubles dans une pièce que personne n'ouvre : ça prend de la place et ça complique le ménage.

### 2.1 Mobile — 21 éléments morts

#### `walletService.js` — 13 fonctions exportées jamais utilisées (59% du fichier)

| Fonction morte | Ce qu'elle fait | Pourquoi elle est morte |
|----------------|----------------|------------------------|
| `walletFromEntropy` | Crée un wallet depuis de l'entropie brute | Jamais appelée — `generateWallet` est utilisé à la place |
| `validateSeed` | Vérifie si une seed est valide | Jamais appelée — `isValidSeed` est utilisé à la place |
| `isValidAddress` | Vérifie une adresse XRPL | Jamais importée dans aucun écran |
| `isValidClassicAddress` | Vérifie une adresse classique | idem |
| `isValidXAddress` | Vérifie une X-address | idem |
| `xAddressToClassic` | Convertit X-address → classique | idem |
| `verifyTransactionSignature` | Vérifie une signature | idem |
| `xrpToDrops` | Convertit XRP → drops | idem |
| `dropsToXrp` | Convertit drops → XRP | idem |
| `stringToHex` | Convertit texte → hexadécimal | idem |
| `hexToString` | Convertit hexadécimal → texte | idem |
| `formatAmount` | Formate un montant | idem |
| `parseMemos` | Parse les memos XRPL | idem |

> **Verdict** : ces 13 fonctions sont des wrappers autour du package `xrpl` exportés « au cas où » mais jamais branchés. On peut les retirer de l'export sans rien casser.

#### Autres fichiers mobiles

| Fichier | Élément mort | Explication |
|---------|-------------|-------------|
| `keychainService.js` | `hasSeedInKeychain` | Exportée, jamais importée dans aucun écran |
| `keychainService.js` | `saveWalletList` | Usage interne seulement — l'export est inutile |
| `biometricService.js` | `simpleBiometricPrompt` | Exportée, jamais importée — seule `promptBiometric` est utilisée |
| `relayService.js` | `getRelayUrl` | Exportée, jamais importée — seule `setRelayUrl` est utilisée |
| `settingsService.js` | `resetSettings` | Exportée, jamais importée |
| `CreateWalletScreen.js` | variable `publicKey` | Destructurée depuis `generateWallet()` mais jamais lue |
| `ScannerScreen.js` | state `processing` / `setProcessing` | State React redondant — `processingRef.current` est utilisé à la place |

---

### 2.2 Serveur — exports publics peu utiles en runtime

#### `xcannesMemoSchemas.js` (serveur) — exports non consommés par le runtime (hors tests)

| Export mort | Raison |
|-------------|--------|
| `MEMO_FORMAT_VERSION` | Usage interne uniquement |
| `VALID_MEMO_TYPES` | Usage interne uniquement |
| `toV2Compact` | Appelé en interne par `buildXcannesMemoPayload`, jamais importé |
| `expandV2Payload` | Appelé en interne par `validateXcannesMemoPayload`, jamais importé |
| `inferXcannesMemoType` | Appelé en interne, jamais importé |
| `buildConversionMemo` | Utilisé par les tests, pas par le runtime |
| `buildPayreqMemo` | Utilisé par les tests, pas par le runtime |
| `buildMoonpayMemo` | Utilisé par les tests, pas par le runtime |
| `buildReconcileMemo` | Utilisé par les tests, pas par le runtime |

> Les 4 builders (`buildConversionMemo`, etc.) existent côté serveur mais ne sont utilisés que côté frontend (qui a sa propre copie). Ce sont des « fantômes » laissés quand le code a été dupliqué.

#### Autres fichiers serveur (idem : exports surtout utiles aux tests)

| Fichier | Export mort | Raison |
|---------|-----------|--------|
| `memoMetrics.js` | `getMemoMetricsSnapshot` | Utilisé par les tests (snapshot), non consommé par le runtime |
| `walletCurrencyLines.js` | `detectReconciliationDeficit` | Utilisé par les tests, non consommé par le runtime |
| `walletCurrencyLines.js` | `computeReconciliationOperations` | Utilisé par les tests, non consommé par le runtime |
| `walletCurrencyLines.js` | `RECONCILE_DEFICIT_THRESHOLD` | Utilisé par les tests, non consommé par le runtime |
| `walletReplayHelpers.js` | `buildStatementMonths` | Appelé en interne par `buildOnchainReplayPayload` uniquement |
| `walletReplayHelpers.js` | `collectExternalCurrencyMovements` | idem |

---

### 2.3 Frontend — éléments morts (à revalider)

#### Imports/props (historique)

| Fichier | Élément mort | Type |
|---------|-------------|------|
| `WalletDesktopModals.jsx` | `WalletDashboardPayreqModal` | ✅ **Corrigé** (27 mai 2026) : le composant n'est plus importé/rendu |
| `WalletMobileModals.jsx` | `WalletDashboardPayreqModal` | ✅ **Corrigé** (27 mai 2026) : le composant n'est plus importé/rendu |

> **Mise à jour (27 mai 2026)** : la feature Payreq ne passe plus par une modale dédiée. Le flux est géré via le send flow (hooks/modales d'envoi).

#### Valeurs calculées jamais lues

| Fichier | Élément mort | Détail |
|---------|-------------|--------|
| `CurrencyStatement.jsx` | `ledgerLastIndex` | ✅ **Corrigé** (27 mai 2026) : l'identifiant n'existe plus dans ces composants |
| `GlobalStatement.jsx` | `ledgerLastIndex` | ✅ **Corrigé** (27 mai 2026) : l'identifiant n'existe plus dans ces composants |
| `xcannesMemoSchemas.js` (front) | `XCANNES_MEMO_FORMAT` | Exporté mais jamais importé — seul `XCANNES_MEMO_FORMAT_ZLIB` est utilisé |

#### Props destructurées jamais utilisées dans les modales

| Fichier | Props mortes |
|---------|-------------|
| `PreferredCurrencySelector.jsx` | `topCurrencies` |
| `useWalletModalProps.js` | `signTransaction` |
| `useWalletNavigation.js` | `activeAction` |
| `WalletDashboardCashModal.jsx` | `resetCashForm` |
| `WalletDashboardReceiveModal.jsx` | `resetReceiveForm` |
| `WalletDashboardSendModal.jsx` | `resetSendForm` |
| `WalletDashboardSwapModal.jsx` | `onActivateCurrencyLine`, `currencyLinesLoading`, `resetSwapForm` |

---

## 3. Code dupliqué

> **Code dupliqué** = le même code copié dans plusieurs endroits. Quand tu corriges un bug dans une copie, l'autre copie garde le bug. C'est comme avoir deux télécommandes qui contrôlent la même télé mais avec des boutons légèrement différents.

### 3.1 🔴 Duplication CRITIQUE

#### A. `xcannesMemoSchemas.js` — ~700 lignes dupliquées

| | Copie serveur | Copie frontend |
|---|---|---|
| **Fichier** | `utils/xcannesMemoSchemas.js` | `Xcannes-/src/utils/xcannesMemoSchemas.js` |
| **Lignes** | ~723 | ~730 |
| **Module** | CommonJS (`require` / `module.exports`) | ESM (`export`) |

**Ce qui est identique (~95%)** : toute la logique de validation et construction des memos (builders, validators, compact/expand).

**Ce qui diverge** :

| Aspect | Serveur | Frontend |
|--------|---------|---------|
| `XRPL_ASSET_CODES` | Importé depuis `currency.js` | Hardcodé `new Set(['XRP','RLUSD'])` avec commentaire `⚠️ SYNC` |
| `normalizeCurrencyCode` | Délègue à `currency.js`, **pas de validation de longueur** | Version inline, **rejette si < 2 ou > 12 chars** |
| `decodeXrplCurrencyHex` | Utilise `Buffer.from(hex,'hex')` | Boucle manuelle `parseInt` octet par octet |
| 5 exports supplémentaires | `toV2Compact`, `expandV2Payload`, `inferXcannesMemoType`, `MEMO_FORMAT_VERSION`, `VALID_MEMO_TYPES` | Absents |

> **Risque** : si on corrige un bug dans la validation des memos côté serveur, la copie frontend garde l'ancien comportement → les transactions XRPL pourraient être interprétées différemment des deux côtés.

#### B. `decodeXrplCurrencyHex` — 3 implémentations

| Copie | Fichier | Méthode |
|-------|---------|---------|
| 1 | `utils/currency.js` | `Buffer.from(hex,'hex')` + `.replace(/\0+$/g,'')` |
| 2 | `Xcannes-/src/utils/xrpl.js` | `Buffer.from(hex,'hex')` + `.replace(/\0+$/g,'')` |
| 3 | `Xcannes-/src/utils/xcannesMemoSchemas.js` | Boucle `parseInt(hex.substr(i,2), 16)` + `if (byte === 0) break` |

> **Risque concret** : la copie 3 s'arrête au **premier octet nul** (`break`), alors que les copies 1 et 2 suppriment les nuls **en fin seulement**. Un code devise avec un octet nul au milieu serait décodé différemment.

#### C. `normalizeCurrencyCode` — 2 implémentations divergentes

| | Serveur (`utils/currency.js`) | Frontend (`xcannesMemoSchemas.js`) |
|---|---|---|
| Validation longueur | ❌ Absente | ✅ Rejette si `< 2` ou `> 12` chars |

> **Risque** : un code devise de 1 caractère est accepté par le serveur mais rejeté par le frontend — données on-chain que le site ne peut pas afficher.

---

### 3.2 🟡 Duplication MOYENNE

#### D. `getCurrencyFlag()` — 2 versions divergentes

| | `walletDashboardConfig.js` | `statementShared.js` |
|---|---|---|
| Nombre d'overrides | 4 (EUR, XAF, XOF, XCD) | ~150 (couverture exhaustive) |
| Fallback si inconnu | `🏳️` | `💱` |
| Logique | Identique | Identique |

> **Solution** : supprimer la version minimale de `walletDashboardConfig.js` et importer la version complète depuis `statementShared.js`, ou extraire dans un fichier partagé `currencyFlags.js`.

#### E. `validateWalletLabel` / `isValidWalletLabel` — logique identique, noms différents

| | `walletDashboardConfig.js` | `utils/xcannesMemoSchemas.js` |
|---|---|---|
| Nom | `validateWalletLabel(value)` | `isValidWalletLabel(label)` |
| Logique | Split par whitespace, 1-2 mots, max 7 lettres A-Z chacun | Strictement identique |

> **Solution** : supprimer la copie de `walletDashboardConfig.js` et importer depuis `xcannesMemoSchemas`.

#### F. `XRPL_ASSET_CODES` — même constante dans 2 fichiers

| | `utils/currency.js` | `Xcannes-/src/utils/xcannesMemoSchemas.js` |
|---|---|---|
| Valeur | `new Set(['XRP', 'RLUSD'])` | `new Set(['XRP', 'RLUSD'])` |
| Commentaire | — | `⚠️ SYNC : doit rester identique à utils/currency.js` |

> **Risque** : si on ajoute un actif côté serveur sans mettre à jour le frontend, la validation des memos diverge. Le test `memoSchemaSync.test.js` atténue le risque mais ne protège qu'en CI.

---

### 3.3 ℹ️ Systèmes parallèles (pas du copier-coller, mais 2 solutions au même problème)

| Problème | Solution A | Solution B | Consolidable ? |
|----------|-----------|-----------|:--------------:|
| **Rate limiting** | Custom `Map` par IP dans `walletRateLimiters.js` | `express-rate-limit` (npm) dans `moonpay-service/server.js` | Oui — adopter l'un des deux |
| **Connexion MongoDB** | Driver natif `mongodb` dans `mongoClient.js` | `mongoose` dans `moonpay-service/server.js` | Choix architectural — documenter |
| **Validation adresse XRPL** | `xrplHelpers.js` (**classic seulement**) | `walletService.js` + `walletRelayRouter.js` (**classic + X-address**) | Oui — unifier dans `xrplHelpers.js` |

---

## 4. Incohérences

> **Incohérence** = quand deux parties du code se contredisent. C'est comme un panneau qui dit « tournez à gauche » et un autre qui dit « tournez à droite » au même carrefour.

### 4.1 🔴 Risque ÉLEVÉ

#### I-1. Trois décodages hex avec des comportements différents

| | `currency.js` + `xrpl.js` | `xcannesMemoSchemas.js` (front) |
|---|---|---|
| Méthode | `Buffer.from` → supprime nuls **en fin** | `parseInt` boucle → s'arrête au **premier nul** |
| Résultat sur `"4142004344..."` | `"AB\0CD"` → `"AB\0CD"` | `"AB"` (tronqué au nul) |

- **Risque** : un code devise avec un octet nul interne sera décodé différemment côté serveur et côté frontend.
- **Correction** : supprimer la version manuelle du frontend et utiliser `Buffer` (déjà importé dans `xrpl.js`).

#### I-2. Validation de longueur absente côté serveur

| | Backend `normalizeCurrencyCode` | Frontend `normalizeCurrencyCode` |
|---|---|---|
| Code de 1 char | ✅ Accepté | ❌ Rejeté (retourne `null`) |
| Code de 13+ chars | ✅ Accepté | ❌ Rejeté |

- **Risque** : le serveur écrit un memo on-chain avec un code devise que le frontend ne peut pas lire.
- **Correction** : ajouter `if (code.length < 2 || code.length > 12) return null` dans `utils/currency.js`.

#### I-3. Adresses d'émetteur RLUSD : 2 variables d'environnement séparées

| | Backend | Frontend |
|---|---|---|
| Variable | `RLUSD_ISSUER` | `NEXT_PUBLIC_RLUSD_ISSUER` |
| Défaut | `rMxCKbEDwqr76QuheSUMdEGf4B9xJ8m5De` | `rMxCKbEDwqr76QuheSUMdEGf4B9xJ8m5De` |

- **Risque** : si un opérateur met à jour `RLUSD_ISSUER` sans mettre à jour `NEXT_PUBLIC_RLUSD_ISSUER`, le frontend et le backend utiliseront des adresses d'émetteur différentes → trustlines et paiements incohérents.
- **Correction** : documenter clairement que les 2 variables **doivent** être identiques, ou exposer un endpoint `/wallet/config`.

---

### 4.2 🟡 Risque MOYEN

#### I-4. Variables d'environnement non documentées

12+ variables utilisées dans le code mais **absentes des fichiers `.env.example`** :

| Variable | Utilisée dans | Documentée ? |
|----------|--------------|:------------:|
| `DEBUG_LOGS` | serveur | ❌ |
| `FAWAZ_REQUEST_TIMEOUT_MS` | fawazForexFeed | ❌ |
| `FAWAZ_UPDATE_INTERVAL_HOURS` | fawazForexFeed | ❌ |
| `FX_CURRENCIES_CACHE_TTL_MS` | marketDataAPI | ❌ |
| `FX_DATA_BASE_URL` | apiServer (fallback) | ❌ |
| `MARKET_DATA_PORT` | marketDataAPI (fallback) | ❌ |
| `WS_STATUS_ENABLED` | websocketEnhanced | ❌ |
| `WS_STATUS_PORT` | websocketEnhanced | ❌ |
| `NEXT_PUBLIC_API_PORT` | runtimeConfig (frontend) | ❌ |
| `NEXT_PUBLIC_WS_PORT` | runtimeConfig (frontend) | ❌ |
| `NEXT_PUBLIC_DEBUG_LOGS` | frontend | ❌ |
| `NEXT_PUBLIC_MEMO_METRICS_LOG_ENABLED` | frontend | ❌ |

- **Risque** : un opérateur ne peut pas connaître les options de tuning sans lire le code source.
- **Correction** : ajouter ces variables dans les fichiers `.env.example`, même commentées.

#### I-5. Double canal de configuration URL API

| Config | Variable | Priorité |
|--------|----------|----------|
| URL complète | `NEXT_PUBLIC_XCANNES_API_URL` | Haute (utilisée en premier) |
| Port seul | `NEXT_PUBLIC_API_PORT` | Basse (ignorée si l'URL est définie) |

- **Risque** : si un opérateur définit les deux, le port est ignoré silencieusement.
- **Correction** : supprimer `NEXT_PUBLIC_API_PORT` / `NEXT_PUBLIC_WS_PORT` ou documenter la priorité clairement.

#### I-6. Port Market Data : triple nommage

| Nom de variable | Où |
|----------------|-----|
| `MARKET_API_PORT` | `.env.example`, `ecosystem.config.js` (**seul documenté**) |
| `MARKET_DATA_PORT` | `marketDataAPI.js` (fallback) |
| `FX_DATA_BASE_URL` / `MARKET_DATA_BASE_URL` | `apiServer.js` (fallback) |

- **Risque** : un opérateur utilisant `MARKET_DATA_PORT` ne le trouvera dans aucune doc.
- **Correction** : standardiser sur `MARKET_API_PORT` et supprimer les fallbacks obsolètes.

---

### 4.3 🟢 Risque FAIBLE

#### I-7. Format erreur API mixte

La route `GET /wallet/balance` retourne `{ error, message }` en cas d'erreur, alors que toutes les autres routes retournent `{ error }` seul.

- **Correction** : standardiser sur `{ error: string }` partout.

#### I-8. Validation d'adresse : classic seulement vs classic + X-address

| Fichier | Accepte X-address ? |
|---------|:-------------------:|
| `xrplHelpers.js` | ❌ Non (classic seulement) |
| `walletService.js` | ✅ Oui |
| `walletRelayRouter.js` | ✅ Oui |

- **Correction** : ajouter le support X-address dans `xrplHelpers.js`.

#### I-9. Convention snake_case / camelCase non documentée

Les types de memo on-chain sont en `snake_case` (`wallet_label`, `conversion`, `payreq`), tandis que l'API HTTP et le code interne utilisent `camelCase` (`walletLabel`, `currencyCode`). C'est un choix acceptable mais non documenté.

- **Correction** : ajouter une note dans le glossaire ou la doc développeur.

---

## 5. Plan d'action

### 5.1 Actions priorité 1 — Risque élevé, effort faible

| # | Action | Fichiers concernés | Effort estimé |
|---|--------|--------------------|:-------------:|
| 1 | **Unifier `decodeXrplCurrencyHex`** — supprimer la version manuelle du frontend, utiliser `Buffer` déjà importé | `Xcannes-/src/utils/xcannesMemoSchemas.js` → importer depuis `xrpl.js` | 30 min |
| 2 | **Aligner `normalizeCurrencyCode`** — ajouter la validation de longueur côté serveur | `utils/currency.js` : ajouter `if (code.length < 2 \|\| code.length > 12) return null` | 10 min |
| 3 | **Documenter la synchro `RLUSD_ISSUER`** | `.env.example` + `Xcannes-/.env.local.example` : ajouter un commentaire d'avertissement | 10 min |

### 5.2 Actions priorité 2 — Nettoyage code mort

| # | Action | Fichiers | Effort |
|---|--------|----------|:------:|
| 4 | **Retirer 13 exports morts** de `walletService.js` | `xcannes-wallet-native/src/services/walletService.js` | 15 min |
| 5 | **Supprimer import + props mortes** PayreqModal dans les 2 conteneurs | ✅ Déjà fait (27 mai 2026) | — |
| 6 | **Supprimer `ledgerLastIndex`** dans les 2 statements | ✅ Déjà fait (27 mai 2026) | — |
| 7 | **Retirer 9 exports inutiles** de `xcannesMemoSchemas.js` serveur | `utils/xcannesMemoSchemas.js` | 10 min |
| 8 | **Supprimer state `processing` redondant** | `ScannerScreen.js` | 5 min |
| 9 | **Nettoyer props mortes** dans les modales (reset*, onActivate*, etc.) | 5 fichiers modales | 15 min |

### 5.3 Actions priorité 3 — Consolidation des doublons

| # | Action | Effort |
|---|--------|:------:|
| 10 | **Fusionner `getCurrencyFlag`** — utiliser la version complète de `statementShared.js` partout | 20 min |
| 11 | **Fusionner `validateWalletLabel`** — importer depuis `xcannesMemoSchemas` | 10 min |
| 12 | **Documenter les 12 variables d'environnement manquantes** dans `.env.example` | 20 min |
| 13 | **Standardiser le format d'erreur API** (`{ error }` partout) | 10 min |
| 14 | **Ajouter support X-address** dans `xrplHelpers.js` | 10 min |

### 5.4 Actions priorité 4 — Effort important, bénéfice long terme

| # | Action | Effort |
|---|--------|:------:|
| 15 | **Créer un module isomorphe `xcannesMemoSchemas`** (ESM/CJS) pour éliminer ~700 lignes dupliquées | 2-3 heures |
| 16 | **Unifier le rate limiting** — adopter `express-rate-limit` partout ou garder le custom partout | 1-2 heures |
| 17 | **Exposer `/wallet/config`** pour que le frontend récupère `RLUSD_ISSUER`, `XRPL_ASSET_CODES` dynamiquement | 1 heure |
| 18 | **Standardiser les noms de variables d'environnement** (supprimer `MARKET_DATA_PORT`, `FX_DATA_BASE_URL`, `NEXT_PUBLIC_API_PORT`) | 30 min |

---

### Estimation totale

| Priorité | Nb actions | Temps estimé |
|----------|:----------:|:------------:|
| P1 — Risque élevé | 3 | ~50 min |
| P2 — Code mort | 6 | ~1h05 |
| P3 — Consolidation | 5 | ~1h10 |
| P4 — Long terme | 4 | ~5h |
| **Total** | **18** | **~8 heures** |
