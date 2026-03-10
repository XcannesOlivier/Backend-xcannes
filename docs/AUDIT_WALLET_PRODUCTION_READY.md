# AUDIT WALLET XCANNES — Production Readiness

> **Date** : 10 mars 2026  
> **Périmètre** : Tout le système wallet (backend, frontend, app mobile, relay, configs, tests)  
> **Objectif** : Identifier tout ce qu'il faut corriger pour un passage en production fiable et sécurisé

---

## Ce qui va BIEN (le positif d'abord)

Le socle est solide. Les choix d'architecture sont bons :

- **Non-custodial** : aucune clé privée ne passe par le serveur. La signature se fait côté client (mobile ou PWA). C'est le bon design.
- **XRPL bien intégré** : client avec pool de connexions, failover entre serveurs, retry automatique avec backoff.
- **Vérification cryptographique dans le relay** : la signature XRPL est vérifiée, le `tx_blob` est décodé pour confirmer que le `Account` correspond à l'adresse déclarée.
- **Rate limiting** sur les routes wallet principales (balance, activation, currency-lines).
- **MongoDB** avec mode dégradé intelligent (si la base tombe, le service continue en mémoire).
- **Certificate pinning** sur l'app mobile (Android + iOS).
- **Auto-lock du wallet** avec déconnexion sur changement d'onglet, navigation, et après 5 min d'inactivité.
- **Tests du replay on-chain** très complets (900+ lignes).
- **Express 5.1 + xrpl 4.4** : dépendances modernes et à jour.
- **Architecture modulaire** : les routes wallet sont découpées en 4 modules clairs (walletRoutes, convertRoutes, currencyLinesRoutes, activationRoutes).

---

## PHASE 1 — Sécurité (à faire EN PREMIER)

### 1. Challenges relay en mémoire (CRITIQUE)

**Le problème en simple** : Les "challenges" (les QR codes que le desktop montre et que le mobile scanne) sont stockés dans la mémoire RAM du serveur. Si tu lances plusieurs instances du serveur (PM2 cluster, ou load balancer), un challenge créé sur l'instance A sera invisible sur l'instance B. Résultat : le scan QR ne marchera pas la moitié du temps.

**Fichier** : `services/walletRelay/walletRelayRouter.js`  
**Ligne** : `const challenges = new Map();`

**Ce qu'il faut faire** :
- Stocker les challenges dans Redis au lieu de la RAM
- Ça règle aussi le problème de la taille non bornée du Map (voir #9)
- Si le projet reste mono-instance pour l'instant, ajouter au minimum une limite de taille sur le Map (ex. : 10 000 max)

**Impact si on ne corrige pas** : Le wallet ne fonctionne pas en multi-instance. En mono-instance, risque de consommation mémoire illimitée.

---

### 2. `requireWalletOwner` ne vérifie pas la propriété (CRITIQUE)

**Le problème en simple** : La fonction `requireWalletOwner` a un nom trompeur — elle vérifie seulement que l'adresse est bien formatée (commence par `r`, longueur correcte, etc.). Elle ne vérifie PAS que la personne qui fait la requête est le propriétaire du wallet.

Concrètement : n'importe qui peut appeler `/wallet/convert` avec ton adresse XRPL et voir tes données d'allocation de devises. Il ne peut pas voler tes fonds (il faudrait signer la transaction), mais il peut espionner ton portefeuille.

**Fichier** : `services/routes/walletDbHelpers.js` (la fonction `validateWalletAddress`)  
**Fichier** : `services/routes/convertRoutes.js` (l'appel à `requireWalletOwner`)

**Ce qu'il faut faire** (au choix) :
- Option A : Exiger une preuve de propriété (signature d'un challenge) avant d'accéder aux données sensibles
- Option B : Accepter que les données d'allocation sont "publiques" (comme les données on-chain le sont déjà) et renommer la fonction en `validateWalletAddressFormat` pour éviter la confusion
- Option C : Ne pas renvoyer les détails d'allocation dans la réponse de `/wallet/convert` (ne renvoyer que le txjson à signer)

**Impact si on ne corrige pas** : Fuite d'informations sur les allocations de n'importe quelle adresse.

---

### 3. `postMessage(msg, "*")` — messages envoyés à tout le monde (IMPORTANT)

**Le problème en simple** : Quand le wallet PWA (intégré dans un iframe) parle avec la fenêtre parent, il utilise `postMessage(msg, "*")`. Le `"*"` veut dire "n'importe qui peut recevoir ce message". Si ton site est chargé dans un iframe pirate, l'attaquant peut lire les messages du wallet.

**Fichiers** :
- `Xcannes-/src/context/PwaEmbeddedContext.js`
- `Xcannes-/src/utils/relayChallenge.js`

**Ce qu'il faut faire** :
- Remplacer `"*"` par l'URL exacte de ton site : `"https://xcannes.com"` (ou lire depuis une variable d'environnement `NEXT_PUBLIC_APP_ORIGIN`)
- Côté réception, vérifier `event.origin` avant de traiter le message

**Impact si on ne corrige pas** : Un site malveillant qui intègre le wallet en iframe pourrait intercepter les données.

---

### 4. Pas de rate limiting sur le relay (IMPORTANT)

**Le problème en simple** : Les endpoints du relay (`/wallet-relay/challenge`, `/connect`, `/submit`, `/submit-blob`, `/autofill`) n'ont aucune limite de requêtes. Un attaquant peut spammer `/challenge` pour remplir la mémoire ou tenter des soumissions de masse.

**Fichier** : `services/walletRelay/walletRelayRouter.js`

**Ce qu'il faut faire** :
- Ajouter un rate limiter sur `/challenge` (ex. : 20 par minute par IP)
- Ajouter un rate limiter sur `/submit` et `/submit-blob` (ex. : 10 par minute par IP)
- Réutiliser la factory `createRateLimiter` de `walletRateLimiters.js`

**Impact si on ne corrige pas** : DoS potentiel sur le relay, remplissage de la mémoire.

---

### 5. Des erreurs internes sont renvoyées aux utilisateurs (IMPORTANT)

**Le problème en simple** : Quand le serveur plante, le message d'erreur brut est envoyé au client. Ce message peut contenir des URLs internes (adresses MongoDB, noms de serveurs XRPL), des chemins de fichiers, etc.

**Fichiers concernés** :
- `services/routes/walletRoutes.js` — ligne ~101 : `message: error.message` dans la réponse 500
- `services/apiServer.js` — lignes ~311 et ~361 : le proxy FX renvoie `error.message`
- `services/walletRelay/walletRelayRouter.js` — les endpoints `submit`, `submit-blob`, `autofill` renvoient `details: xrplErr.message`
- `moonpay-service/utils/errorHandler.js` — `details` envoyé même en production

**Ce qu'il faut faire** :
- En production (`NODE_ENV === 'production'`), ne renvoyer que des messages génériques : `"Internal server error"`, `"XRPL submission failed"`, etc.
- Logger le message complet côté serveur (console.error), mais ne jamais l'envoyer au client

**Impact si on ne corrige pas** : Fuite d'informations sur l'infrastructure interne.

---

### 6. Pas de `helmet` pour les headers de sécurité HTTP (IMPORTANT)

**Le problème en simple** : Le module `helmet` ajoute automatiquement des headers HTTP de sécurité (Content-Security-Policy, X-Frame-Options, X-Content-Type-Options, etc.). Le serveur n'en a aucun.

**Fichier** : `services/apiServer.js`

**Ce qu'il faut faire** :
```bash
npm install helmet
```
```js
const helmet = require('helmet');
app.use(helmet());
```

**Impact si on ne corrige pas** : Vulnérabilités web classiques (clickjacking, MIME sniffing, etc.).

---

## PHASE 2 — Fiabilité (pour éviter les pannes en prod)

### 7. MongoDB ne se reconnecte pas correctement (IMPORTANT)

**Le problème en simple** : Quand MongoDB se déconnecte, le serveur passe en mode "cache mémoire" (c'est bien). Mais après 5 déconnexions, le compteur de tentatives ne revient jamais à zéro. Même si MongoDB revient, le serveur reste définitivement en mode dégradé.

**Fichier** : `utils/mongoClient.js`

**Ce qu'il faut faire** :
- Remettre `connectionAttempts = 0` dans le handler de l'événement `close`
- Ou implémenter un reconnect automatique avec timer (ex. : réessayer toutes les 30 secondes)

**Impact si on ne corrige pas** : Après quelques incidents réseau, le wallet perd définitivement l'accès à MongoDB.

---

### 8. Rate limiters en mémoire — pas partagés entre instances (IMPORTANT)

**Le problème en simple** : Comme pour les challenges (#1), les compteurs de rate limiting sont dans la RAM de chaque instance. En multi-instance, un attaquant peut faire N × la limite en ciblant N instances.

**Fichier** : `services/routes/walletRateLimiters.js`

**Ce qu'il faut faire** :
- Si mono-instance : OK pour l'instant, mais documenter la limitation
- Si multi-instance : migrer les compteurs vers Redis (un simple `INCR` + `EXPIRE`)

**Impact si on ne corrige pas** : Rate limiting contournable en multi-instance.

---

### 9. Le Map des challenges n'a pas de taille max (IMPORTANT)

**Le problème en simple** : Rien n'empêche un attaquant de créer des centaines de milliers de challenges en 5 minutes. Chaque challenge consomme de la mémoire. Le serveur peut tomber en OOM (Out of Memory).

**Fichier** : `services/walletRelay/walletRelayRouter.js`

**Ce qu'il faut faire** :
- Ajouter un check avant `challenges.set()` :
  ```js
  if (challenges.size >= 10000) {
    return res.status(429).json({ error: 'Too many active challenges. Try again later.' });
  }
  ```
- Ceci est un palliatif en attendant la migration Redis (#1)

**Impact si on ne corrige pas** : Crash du serveur par saturation mémoire.

---

### 10. Variables d'environnement manquantes dans `.env.example` (IMPORTANT)

**Le problème en simple** : Un nouveau développeur qui clone le projet ne sait pas quelles variables sont nécessaires. Plusieurs sont absentes du fichier d'exemple.

**Fichier** : `.env.example`

**Variables manquantes à ajouter** :
```env
# ─── XRPL ─────────────────────────
XRPL_NETWORK=wss://xrplcluster.com

# ─── RLUSD ─────────────────────────
RLUSD_ISSUER=rMxCKbEDwqr76QuheSUMdEGf4B9xJ8m5De

# ─── Wallet ────────────────────────
MOONPAY_TAG_RLUSD=590
WALLET_SESSION_TTL_MS=300000

# ─── Frontend (Next.js) ───────────
NEXT_PUBLIC_XCANNES_API_URL=http://localhost:3200
NEXT_PUBLIC_XCANNES_WS_URL=ws://localhost:3201
NEXT_PUBLIC_RLUSD_ISSUER=rMxCKbEDwqr76QuheSUMdEGf4B9xJ8m5De
```

**Aussi** : les placeholders comme `MOONPAY_ADMIN_TOKEN=your_admin_token_here` sont syntaxiquement valides. Ajouter un commentaire du type `# CHANGE THIS!` ou utiliser un format qui plantera si copié tel quel (ex. : `MOONPAY_ADMIN_TOKEN=CHANGEME_xxx`).

---

## PHASE 3 — Qualité de code & tests

### 11. Code dupliqué dans les contextes wallet frontend (IMPORTANT)

**Le problème en simple** : `NativeWalletContext.js` (567 lignes) et `PwaEmbeddedContext.js` (495 lignes) font presque la même chose. Les fonctions `fetchBalance`, `warmFullReplay`, `refreshCachedStatements` sont copiées-collées. Si tu corriges un bug dans l'un, tu risques d'oublier l'autre.

**Fichiers** :
- `Xcannes-/src/context/NativeWalletContext.js`
- `Xcannes-/src/context/PwaEmbeddedContext.js`

**Ce qu'il faut faire** :
- Extraire la logique commune dans un hook `useWalletCore()` ou un fichier `walletSharedLogic.js`
- Chaque contexte ne garderait que ce qui est spécifique à son mode (relay QR vs postMessage)

**Impact si on ne corrige pas** : Bug corrigé à un endroit, oublié à l'autre. Divergence progressive des deux modes.

---

### 12. `rlusdIssuer` défini à 3 endroits différents (MINEUR)

**Le problème en simple** : L'adresse de l'issuer RLUSD est codée en dur dans :
1. `config/settings.json` → `"rlusdIssuer": "rMxCKbEDwqr76QuheSUMdEGf4B9xJ8m5De"`
2. `services/routes/walletConstants.js` → `RLUSD_ISSUER`
3. Le frontend `Xcannes-/src/utils/xrpl.js`

Si l'issuer change un jour, il faut penser à modifier les 3.

**Ce qu'il faut faire** :
- Centraliser dans une seule variable d'env `RLUSD_ISSUER` et la lire partout
- Supprimer la valeur codée en dur de `settings.json`

---

### 13. `walletStatement.test.js` — presque aucun test (IMPORTANT)

**Le problème en simple** : Le fichier `walletStatement.js` construit les relevés de compte — c'est ce que l'utilisateur voit. Pourtant il n'a qu'UN seul test. Un bug dans le calcul des soldes ou la catégorisation des transactions passerait inaperçu.

**Fichier** : `tests/walletStatement.test.js`

**Tests à ajouter** :
- Calcul des `runningBalance` (solde cumulé)
- Catégorisation correcte (send, receive, fee, exchange)
- Filtrage des mouvements internes (allocations, trustlines)
- Cas limites : mouvements à montant 0, dates invalides, devises inconnues
- Conversion des montants d'affichage (`displayAmount`)

---

### 14. Aucun test pour le relay (IMPORTANT)

**Le problème en simple** : Le relay est la pièce la plus critique pour la sécurité (c'est lui qui vérifie les signatures et soumet les transactions). Pourtant aucun test automatisé ne vérifie :
- Qu'un challenge expiré est bien rejeté
- Qu'une double soumission est bien bloquée
- Que la signature est bien vérifiée
- Que `Account` dans le `tx_blob` correspond bien à l'adresse déclarée

**Fichier à créer** : `tests/walletRelayRouter.test.js`

**Tests prioritaires** :
- POST `/challenge` → retourne un `challengeId` + `qrData` valide
- GET `/challenge/:id` → retourne le payload correct
- POST `/connect` avec signature invalide → rejeté
- POST `/submit` avec challenge expiré → rejeté
- POST `/submit` deux fois → la seconde est rejetée
- GET `/status/:id` → lifecycle pending → signed → submitted

---

### 15. Pas de lint ni de formatage automatique (MINEUR)

**Le problème en simple** : Pas de ESLint ni Prettier configuré. Le code peut progressivement devenir incohérent en style (tabulations vs espaces, guillemets simples vs doubles, etc.).

**Fichier** : `package.json`

**Ce qu'il faut faire** :
```bash
npm install -D eslint prettier eslint-config-prettier
```
- Ajouter un `.eslintrc.json` et `.prettierrc`
- Ajouter les scripts `"lint": "eslint ."` et `"format": "prettier --write ."`
- Optionnel : ajouter un hook pre-commit avec `husky` + `lint-staged`

---

## PHASE 4 — Améliorations futures (pas urgent)

### 16. Migrer challenges + rate limiters vers Redis
Nécessaire dès qu'on passe en multi-instance (PM2 cluster, Kubernetes, etc.). La migration est simple : `SET` avec `EX` (TTL) pour les challenges, `INCR` + `EXPIRE` pour les rate limiters.

### 17. Certificate pinning expire en décembre 2026
Les pins SHA-256 dans `xcannes-wallet-native/security/` expirent le 2026-12-01. Il reste ~9 mois. Configurer un rappel calendrier pour renouveler avant cette date (sinon l'app mobile refusera toutes les connexions).

### 18. Ajouter la couverture de tests (coverage)
Pas de mesure de couverture configurée. Ajouter :
```json
"scripts": {
  "test:coverage": "c8 node --test tests"
}
```
Objectif : >80% sur les fichiers critiques (`walletOnchainReplay.js`, `walletStatement.js`, `walletRelayRouter.js`).

### 19. Source FX hardcodée à FAWAZ
La seule source de taux de change acceptée est `'FAWAZ'`. Pas extensible, mais suffisant pour le moment. À refactorer quand une deuxième source est ajoutée.

### 20. `socketTimeoutMS: 45000` dans MongoDB
Une requête MongoDB bloquée pendant 45 secondes = l'utilisateur attend 45 secondes. Réduire à ~15000ms et gérer le timeout proprement.

---

## PHASE 5 — Code mort (nettoyage)

> Code qui est exporté/défini mais que **personne n'utilise**. Ça embrouille les développeurs et alourdit le projet.

### 21. `config/settings.json` — fichier jamais lu (MINEUR)

**Le problème en simple** : Le fichier `config/settings.json` contient `{ "wallets": [], "rlusdIssuer": "rMxCKb..." }`. Mais **aucun code JS ne le lit** (`require('config/settings')` n'existe nulle part). C'est un fichier fantôme.

**Ce qu'il faut faire** : Le supprimer (ainsi que `settings.example.json`), ou bien commencer à l'utiliser comme source unique de config.

---

### 22. Exports morts dans `walletDbHelpers.js` (MINEUR)

**Le problème en simple** : Ce fichier exporte des fonctions que personne n'importe :

| Fonction exportée | Réalité |
|---|---|
| `validateWalletAddress` | **Jamais importée**. Seul l'alias `requireWalletOwner` est utilisé. |
| `touchWalletAddressOnAccess` | **Jamais importée**. Seul l'alias `touchWalletAddressIfAuthenticated` est utilisé. |
| `touchWalletAddress` | Re-exportée dans `walletHelpers.js` mais **aucun fichier ne l'importe** (seul `touchWalletAddressOnAccess` l'appelle en interne). |

**Fichier** : `services/routes/walletDbHelpers.js`

**Ce qu'il faut faire** : Supprimer les exports inutiles, ou supprimer les alias dépréciés et migrer vers les noms canoniques (voir #27).

---

### 23. ~~8~~ 7 re-exports morts dans `walletHelpers.js` (MINEUR)

**Le problème en simple** : `walletHelpers.js` est un "hub" qui re-exporte tout. Mais ~~8~~ 7 de ses re-exports ne sont consommés par aucun fichier route :

- `MOONPAY_TAG_RLUSD`
- `WALLET_ADDRESSES_COLLECTION`
- `WALLET_ADDRESSES_INACTIVE_TTL_MS`
- `WALLET_REPLAY_FULL_MAX_PAGES`
- `WALLET_REPLAY_FULL_MAX_LIMIT`
- `touchWalletAddress`
- ~~`buildStatementMonths`~~ ✅ supprimé du hub le 10 mars 2026 — reste défini et utilisé en interne dans `walletReplayHelpers.js`
- `collectExternalCurrencyMovements`

Les deux derniers sont utilisés **en interne** dans `walletReplayHelpers.js`, mais ne sont importés par aucun fichier extérieur via `walletHelpers`.

**Fichier** : `services/routes/walletHelpers.js`

**Ce qu'il faut faire** : Retirer ces re-exports du hub. Les fonctions internes restent dans leur module d'origine.

---

### 24. Exports morts dans `xcannesMemoSchemas.js` (MINEUR)

| Fonction | Situation |
|---|---|
| `inferXcannesMemoType` | Exportée mais **jamais importée** en production (utilisée uniquement en interne par `validateXcannesMemoPayload`). |
| `buildCurrencyLineMemo` | Exportée mais **utilisée uniquement dans les tests**, jamais en code de production. |

**Fichier** : `utils/xcannesMemoSchemas.js` (et sa copie frontend `Xcannes-/src/utils/xcannesMemoSchemas.js`)

**Ce qu'il faut faire** : Garder `buildCurrencyLineMemo` pour les tests mais la marquer `@internal`. Retirer `inferXcannesMemoType` des exports publics.

---

## PHASE 6 — Incohérences (source de bugs silencieux)

> Des choses qui fonctionnent "par chance" mais qui peuvent casser dès qu'on touche à un fichier.

### 25. Ecosystem PM2 de production pointe vers HTTP + IP brute (CRITIQUE)

**Le problème en simple** : Le fichier `ecosystem.config.js` (config PM2 de production) contient :
```
NEXT_PUBLIC_XCANNES_API_URL: "http://149.28.238.173:3001"
```
C'est **HTTP** (pas HTTPS) et une **IP brute** (pas un domaine). En production, les navigateurs bloqueront les requêtes HTTP depuis un site HTTPS (mixed content). Le certificat SSL ne couvre pas une adresse IP.

De plus, le fichier **dev** `ecosystem.dev.config.js` pointe vers `https://api.xcannes.com` — le frontend dev tape donc sur l'API de production !

**Fichier** : `ecosystem.config.js` (L107), `ecosystem.dev.config.js`

**Ce qu'il faut faire** :
- Production : `NEXT_PUBLIC_XCANNES_API_URL: "https://api.xcannes.com"`
- Dev : `NEXT_PUBLIC_XCANNES_API_URL: "http://localhost:3001"`

---

### 26. MoonPay sandbox par défaut en production (CRITIQUE)

**Le problème en simple** : Dans `ecosystem.config.js` :
```js
MOONPAY_ENVIRONMENT: process.env.MOONPAY_ENVIRONMENT || "sandbox"
```
Si la variable d'environnement n'est pas définie au moment du `pm2 start`, MoonPay est en mode **sandbox** (test). Les achats/ventes réels de RLUSD seront impossibles en production sans erreur visible — les transactions sembleront fonctionner mais ne seront pas réelles.

**Fichier** : `ecosystem.config.js` (L91)

**Ce qu'il faut faire** : Mettre le fallback à `"production"` dans le config de production, ou mieux : supprimer le fallback et crasher au démarrage si la variable n'est pas définie.

---

### 27. Aliases dépréciés = seuls noms utilisés (IMPORTANT)

**Le problème en simple** : Le code a migré des noms de fonctions :
- `requireWalletOwner` → `validateWalletAddress` (nouveau nom)
- `touchWalletAddressIfAuthenticated` → `touchWalletAddressOnAccess` (nouveau nom)

Mais la migration n'a jamais été terminée. **100% du code utilise les ANCIENS noms**. Les nouveaux noms canoniques ne sont importés par personne. C'est confus : on ne sait pas lequel est le "vrai".

Pire : le nom `requireWalletOwner` implique une vérification de propriété qui **n'existe pas**. Et la variable qui reçoit le résultat s'appelle `signature` alors que ce n'est pas une signature :
```js
// convertRoutes.js L88
const signature = await requireWalletOwner({ req, res, address });
```

**Ce qu'il faut faire** :
- Choisir UN nom clair et l'utiliser partout
- Proposition : `validateWalletAddressFormat` (dit exactement ce que ça fait)
- Supprimer les alias et faire un find-replace global

---

### 28. Frontend `normalizeCurrencyCode` diverge du backend (IMPORTANT)

**Le problème en simple** : Le fichier `xcannesMemoSchemas.js` est copié-collé entre le backend et le frontend. Mais la fonction `normalizeCurrencyCode` est **différente** dans chaque version :

| | Backend (`utils/currency.js`) | Frontend (`xcannesMemoSchemas.js`) |
|---|---|---|
| Fonction | `normalizeCurrencyCode()` — gère les hex XRPL 40 chars, le décodage, les cas spéciaux | `normalizeUpper()` — un simple `toUpperCase()` |
| Résultat pour un code hex | Décodé correctement (ex. `524C555344...` → `RLUSD`) | Renvoyé tel quel en majuscules (le hex brut) |

**Risque** : Si un memo de conversion est créé côté frontend avec un code currency hex (rare mais possible), le backend ne le validera pas de la même manière.

**Fichiers** : `utils/xcannesMemoSchemas.js` vs `Xcannes-/src/utils/xcannesMemoSchemas.js`

**Ce qu'il faut faire** :
- Partager un seul fichier source (npm workspace, ou copie automatisée avec vérification de hash)
- Ou à défaut : porter la vraie `normalizeCurrencyCode` dans le frontend

---

### 29. Deux systèmes XRPL_NETWORK indépendants (IMPORTANT)

**Le problème en simple** : Les requêtes wallet utilisent deux configurations de serveur XRPL séparées et incohérentes :

| Système | Où c'est défini | Variable d'env | Fallback |
|---|---|---|---|
| `XRPL_NETWORK` | `walletConstants.js` | `XRPL_NETWORK` | `wss://xrplcluster.com` |
| `XRPL_SERVERS[]` | `xrplClient.js` | `XRPL_WS_URL` + fallbacks | Aucun (crash si non défini) |

Si `.env` a `XRPL_WS_URL=wss://s1.ripple.com` mais pas `XRPL_NETWORK`, les requêtes wallet iront à `wss://xrplcluster.com` (fallback walletConstants) tandis que le streaming WebSocket ira à `wss://s1.ripple.com`. Les deux serveurs pourraient avoir un état ledger légèrement différent.

**Ce qu'il faut faire** : Unifier en une seule source — `XRPL_WS_URL` — et la lire partout.

---

### 30. Format des réponses d'erreur : 3 formats différents (MINEUR)

**Le problème en simple** : Selon l'endpoint, les erreurs sont retournées dans des formats différents :

```json
// Format 1 — la majorité des routes wallet
{ "error": "Failed to fetch balance" }

// Format 2 — walletRoutes /balance, activationRoutes
{ "error": "Account not found", "message": "This XRPL address is not activated" }

// Format 3 — walletRelayRouter submit/autofill
{ "error": "XRPL submission failed", "details": "tecUNFUNDED" }
```

Un client API doit gérer les 3 formats. C'est source de bugs côté frontend.

**Ce qu'il faut faire** : Adopter un format unique, par exemple :
```json
{ "error": "CODE_ERREUR", "message": "Description humaine" }
```
Et migrer tous les endpoints progressivement.

---

### 31. XRP reserves hardcodées au lieu d'être lues du réseau (MINEUR)

**Le problème en simple** : Dans `walletRoutes.js` :
```js
const XRP_BASE_RESERVE = 1;      // Hardcodé
const XRP_OWNER_RESERVE = 0.2;   // Hardcodé
```

Ces valeurs ont déjà changé par le passé sur le réseau XRPL (de 20 XRP à 10 XRP, puis à 1 XRP). Si elles changent à nouveau, le wallet affichera de mauvaises réserves.

**Ce qu'il faut faire** : Lire les valeurs depuis le réseau via `server_info` → `validated_ledger.reserve_base_xrp` et `reserve_inc_xrp`. Cacher le résultat 5 minutes.

---

### 32. `ACCEPTED_CURRENCIES` dupliqué en 3 endroits (MINEUR)

La liste des tokens supportés est définie séparément dans :

| Fichier | Variable | Contenu |
|---|---|---|
| `services/routes/walletRoutes.js` | `ACCEPTED_CURRENCIES` | `['RLUSD']` |
| `utils/currency.js` | `XRPL_ASSET_CODES` | `['XRP', 'RLUSD']` |
| `Xcannes-/src/utils/xcannesMemoSchemas.js` | `XRPL_ASSET_CODES` | `['XRP', 'RLUSD']` |

Si un nouveau token est ajouté, il faut penser à modifier 3 fichiers.

**Ce qu'il faut faire** : Centraliser dans `walletConstants.js` et importer partout.

---

### 33. 42 `console.log` en production (MINEUR)

42 `console.log()` dans les fichiers `services/`. Les plus problématiques :

| Fichier | Problème |
|---|---|
| `websocketEnhanced.js` | Log de **chaque connexion client** avec l'IP — spam en logs sous charge |
| `fawazForexFeed.js` | Log de **chaque mise à jour de paire** FX — très bruyant |

**Ce qu'il faut faire** :
- Remplacer par `console.info` (messages informatifs de démarrage)
- Remplacer par `console.debug` (messages de détail) et les conditionner à `LOG_LEVEL=debug`
- Supprimer les logs de connexion client (ou conditionner à `WS_DEBUG=true`)

---

### 34. Tags MoonPay non documentés (MINEUR)

Deux destination tags existent sans documentation :

| Tag | Valeur | Fichier | Utilisation |
|---|---|---|---|
| `MOONPAY_TAG_RLUSD` | `590` (number) | `walletConstants.js` | Identifier les achats RLUSD via MoonPay |
| `walletAddressTag` (XRP) | `'589'` (string) | `moonpay-service/config/moonpay.config.js` | Tag XRP pour MoonPay |

Les types sont différents (number vs string), les noms de variables d'env sont différents (`MOONPAY_TAG_RLUSD` vs `MOONPAY_TAG_XRP`), et aucun commentaire n'explique pourquoi il y a deux tags différents.

**Ce qu'il faut faire** : Ajouter un commentaire expliquant que chaque devise a son propre destination tag, et homogénéiser les types (tout en number ou tout en string).

---

## Résumé visuel

```
┌─────────────────────────────────────────────────────────────┐
│                 PHASE 1 — SÉCURITÉ                         │
│                                                             │
│  🔴 #1  Challenges relay → Redis (ou limiter la Map)       │
│  🔴 #2  requireWalletOwner ne vérifie rien                 │
│  🟠 #3  postMessage("*") → restreindre au domaine          │
│  🟠 #4  Rate limiting sur /wallet-relay/*                  │
│  🟠 #5  Masquer les erreurs internes (error.message)       │
│  🟠 #6  Installer helmet                                   │
│                                                             │
├─────────────────────────────────────────────────────────────┤
│                 PHASE 2 — FIABILITÉ                        │
│                                                             │
│  🟠 #7  MongoDB reconnexion (compteur jamais reset)        │
│  🟠 #8  Rate limiters en mémoire (multi-instance)          │
│  🟠 #9  Taille max du Map challenges                       │
│  🟠 #10 .env.example incomplet                             │
│                                                             │
├─────────────────────────────────────────────────────────────┤
│                 PHASE 3 — QUALITÉ                          │
│                                                             │
│  🟠 #11 Dédupliquer NativeWalletContext/PwaEmbedded        │
│  🟡 #12 rlusdIssuer × 3 endroits                          │
│  🟠 #13 Tests walletStatement quasi vides                  │
│  🟠 #14 Tests relay inexistants                            │
│  🟡 #15 Pas de lint/prettier                               │
│                                                             │
├─────────────────────────────────────────────────────────────┤
│                 PHASE 4 — FUTUR                            │
│                                                             │
│  💡 #16 Redis pour challenges + rate limiters              │
│  💡 #17 Cert pinning expire dec 2026                       │
│  💡 #18 Couverture de tests (c8)                           │
│  💡 #19 Source FX extensible                               │
│  💡 #20 socketTimeoutMS trop élevé                         │
│                                                             │
├─────────────────────────────────────────────────────────────┤
│                 PHASE 5 — CODE MORT                        │
│                                                             │
│  🟡 #21 config/settings.json jamais lu                     │
│  🟡 #22 Exports morts dans walletDbHelpers                 │
│  🟡 #23 8 re-exports morts dans walletHelpers              │
│  🟡 #24 Exports morts dans xcannesMemoSchemas              │
│                                                             │
├─────────────────────────────────────────────────────────────┤
│                 PHASE 6 — INCOHÉRENCES                     │
│                                                             │
│  🔴 #25 Ecosystem prod → HTTP + IP brute                   │
│  🔴 #26 MoonPay sandbox par défaut en prod                 │
│  🟠 #27 Aliases dépréciés = seuls noms utilisés            │
│  🟠 #28 normalizeCurrencyCode frontend ≠ backend           │
│  🟠 #29 Deux systèmes XRPL_NETWORK indépendants           │
│  🟡 #30 3 formats d'erreur différents                      │
│  🟡 #31 XRP reserves hardcodées                            │
│  🟡 #32 ACCEPTED_CURRENCIES dupliqué × 3                   │
│  🟡 #33 42 console.log en production                       │
│  🟡 #34 Tags MoonPay non documentés                        │
│                                                             │
└─────────────────────────────────────────────────────────────┘
```

---

## Estimation du travail

| Phase | Items | Effort estimé | Priorité |
|-------|-------|---------------|----------|
| Phase 1 — Sécurité | #1 à #6 | 2-3 jours | **Obligatoire avant production** |
| Phase 2 — Fiabilité | #7 à #10 | 1-2 jours | **Obligatoire avant production** |
| Phase 3 — Qualité | #11 à #15 | 3-4 jours | Fortement recommandé |
| Phase 4 — Futur | #16 à #20 | 2-3 jours | Peut attendre |
| Phase 5 — Code mort | #21 à #24 | 0.5 jour | Nettoyage rapide |
| Phase 6 — Incohérences | #25 à #34 | 2-3 jours | **#25-#26 obligatoires**, reste recommandé |
| **Total** | **34 items** | **~11-16 jours** | |

> **Note** : Les items #25 (ecosystem HTTP) et #26 (MoonPay sandbox) sont des **bugs de config bloquants** — le wallet ne peut pas fonctionner en production tel quel. Ils doivent être corrigés en priorité absolue (30 minutes de travail).

---

## Plan d'action recommandé

```
Jour 1-2 :  Phase 1 (Sécurité) + #25 + #26 (configs critiques)
Jour 3-4 :  Phase 2 (Fiabilité) + Phase 6 incohérences importantes (#27-#29)
Jour 5 :    Phase 5 (Nettoyage code mort — rapide)
Jour 6-8 :  Phase 3 (Qualité — tests et factorisation)
Jour 9-10 : Phase 6 mineurs (#30-#34)
Semaine 3 : Phase 4 (Améliorations futures)
```

---

## Conclusion

Le wallet est **fonctionnellement quasi-complet**. L'architecture est bonne (non-custodial, relay sécurisé, vérification crypto).

Les 34 points se répartissent ainsi :
- **4 critiques** (#1, #2, #25, #26) — à corriger en priorité absolue
- **14 importants** — à corriger avant ou juste après la mise en production
- **12 mineurs** — nettoyage et améliorations
- **4 suggestions** — pour le futur

Les deux configs PM2 (#25 et #26) sont des **corrections de 5 minutes** qui empêchent le wallet de fonctionner en production. Le code mort (#21-24) est un **nettoyage de 2-3 heures** maximum. Les incohérences (#27-34) sont des refactorings ciblés qui réduisent le risque de bugs silencieux.

Rien ne nécessite de réécrire du code. Ce sont des corrections chirurgicales. En procédant phase par phase, on avance sans risquer de casser ce qui fonctionne.
