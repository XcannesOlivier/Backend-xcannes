# AUDIT WALLET XCANNES — Production Readiness

> **Date** : 10 mars 2026 (mise à jour : 11 mars 2026)  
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

### 2. Pas de rate limiting sur le relay (IMPORTANT)

**Le problème en simple** : Les endpoints du relay (`/wallet-relay/challenge`, `/connect`, `/submit`, `/submit-blob`, `/autofill`) n'ont aucune limite de requêtes. Un attaquant peut spammer `/challenge` pour remplir la mémoire ou tenter des soumissions de masse.

**Fichier** : `services/walletRelay/walletRelayRouter.js`

**Ce qu'il faut faire** :
- Ajouter un rate limiter sur `/challenge` (ex. : 20 par minute par IP)
- Ajouter un rate limiter sur `/submit` et `/submit-blob` (ex. : 10 par minute par IP)
- Réutiliser la factory `createRateLimiter` de `walletRateLimiters.js`

**Impact si on ne corrige pas** : DoS potentiel sur le relay, remplissage de la mémoire.

---

### 3. Pas de `helmet` pour les headers de sécurité HTTP (IMPORTANT)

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

### 4. MongoDB ne se reconnecte pas correctement (IMPORTANT)

**Le problème en simple** : Quand MongoDB se déconnecte, le serveur passe en mode "cache mémoire" (c'est bien). Mais après 5 déconnexions, le compteur de tentatives ne revient jamais à zéro. Même si MongoDB revient, le serveur reste définitivement en mode dégradé.

**Fichier** : `utils/mongoClient.js`

**Ce qu'il faut faire** :
- Remettre `connectionAttempts = 0` dans le handler de l'événement `close`
- Ou implémenter un reconnect automatique avec timer (ex. : réessayer toutes les 30 secondes)

**Impact si on ne corrige pas** : Après quelques incidents réseau, le wallet perd définitivement l'accès à MongoDB.

---

### 5. Rate limiters en mémoire — pas partagés entre instances (IMPORTANT)

**Le problème en simple** : Comme pour les challenges (#1), les compteurs de rate limiting sont dans la RAM de chaque instance. En multi-instance, un attaquant peut faire N × la limite en ciblant N instances.

**Fichier** : `services/routes/walletRateLimiters.js`

**Ce qu'il faut faire** :
- Si mono-instance : OK pour l'instant, mais documenter la limitation
- Si multi-instance : migrer les compteurs vers Redis (un simple `INCR` + `EXPIRE`)

**Impact si on ne corrige pas** : Rate limiting contournable en multi-instance.

---

### 6. Le Map des challenges n'a pas de taille max (IMPORTANT)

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

## PHASE 3 — Qualité de code & tests

### 7. Code dupliqué dans les contextes wallet frontend (IMPORTANT)

**Le problème en simple** : `NativeWalletContext.js` (567 lignes) et `PwaEmbeddedContext.js` (495 lignes) font presque la même chose. Les fonctions `fetchBalance`, `warmFullReplay`, `refreshCachedStatements` sont copiées-collées. Si tu corriges un bug dans l'un, tu risques d'oublier l'autre.

**Fichiers** :
- `Xcannes-/src/context/NativeWalletContext.js`
- `Xcannes-/src/context/PwaEmbeddedContext.js`

**Ce qu'il faut faire** :
- Extraire la logique commune dans un hook `useWalletCore()` ou un fichier `walletSharedLogic.js`
- Chaque contexte ne garderait que ce qui est spécifique à son mode (relay QR vs postMessage)

**Impact si on ne corrige pas** : Bug corrigé à un endroit, oublié à l'autre. Divergence progressive des deux modes.

---

### 8. `walletStatement.test.js` — presque aucun test (IMPORTANT)

**Le problème en simple** : Le fichier `walletStatement.js` construit les relevés de compte — c'est ce que l'utilisateur voit. Pourtant il n'a qu'UN seul test. Un bug dans le calcul des soldes ou la catégorisation des transactions passerait inaperçu.

**Fichier** : `tests/walletStatement.test.js`

**Tests à ajouter** :
- Calcul des `runningBalance` (solde cumulé)
- Catégorisation correcte (send, receive, fee, exchange)
- Filtrage des mouvements internes (allocations, trustlines)
- Cas limites : mouvements à montant 0, dates invalides, devises inconnues
- Conversion des montants d'affichage (`displayAmount`)

---

### 9. Aucun test pour le relay (IMPORTANT)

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

### 10. Pas de lint ni de formatage automatique (MINEUR)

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

### 11. Migrer challenges + rate limiters vers Redis
Nécessaire dès qu'on passe en multi-instance (PM2 cluster, Kubernetes, etc.). La migration est simple : `SET` avec `EX` (TTL) pour les challenges, `INCR` + `EXPIRE` pour les rate limiters.

### 12. Certificate pinning expire en décembre 2026
Les pins SHA-256 dans `xcannes-wallet-native/security/` expirent le 2026-12-01. Il reste ~9 mois. Configurer un rappel calendrier pour renouveler avant cette date (sinon l'app mobile refusera toutes les connexions).

### 13. Ajouter la couverture de tests (coverage)
Pas de mesure de couverture configurée. Ajouter :
```json
"scripts": {
  "test:coverage": "c8 node --test tests"
}
```


## PHASE 5 — Incohérences (source de bugs silencieux)

> Des choses qui fonctionnent "par chance" mais qui peuvent casser dès qu'on touche à un fichier.


### 14. MoonPay sandbox par défaut en production (CRITIQUE)

**Le problème en simple** : Dans `ecosystem.config.js` :
```js
MOONPAY_ENVIRONMENT: process.env.MOONPAY_ENVIRONMENT || "sandbox"
```
Si la variable d'environnement n'est pas définie au moment du `pm2 start`, MoonPay est en mode **sandbox** (test). Les achats/ventes réels de RLUSD seront impossibles en production sans erreur visible — les transactions sembleront fonctionner mais ne seront pas réelles.

**Fichier** : `ecosystem.config.js` (L91)

**Ce qu'il faut faire** : Mettre le fallback à `"production"` dans le config de production, ou mieux : supprimer le fallback et crasher au démarrage si la variable n'est pas définie.

---

### 15. Frontend `normalizeCurrencyCode` diverge du backend (IMPORTANT)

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

### 16. 42 `console.log` en production (MINEUR)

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

## Résumé visuel

```
┌─────────────────────────────────────────────────────────────┐
│                 PHASE 1 — SÉCURITÉ                         │
│                                                             │
│  🔴 #1  Challenges relay → Redis (ou limiter la Map)       │             │
│  🟠 #2  Rate limiting sur /wallet-relay/*                  │
│  🟠 #3  Installer helmet                                   │
│                                                             │
├─────────────────────────────────────────────────────────────┤
│                 PHASE 2 — FIABILITÉ                        │
│                                                             │
│  🟠 #4  MongoDB reconnexion (compteur jamais reset)        │
│  🟠 #5  Rate limiters en mémoire (multi-instance)          │
│  🟠 #6  Taille max du Map challenges                       │                           │
│                                                             │
├─────────────────────────────────────────────────────────────┤
│                 PHASE 3 — QUALITÉ                          │
│                                                             │
│  🟠 #7 Dédupliquer NativeWalletContext/PwaEmbedded        │
│  🟠 #8 Tests walletStatement quasi vides                  │
│  🟠 #9 Tests relay inexistants                            │
│  🟡 #10 Pas de lint/prettier                               │
│                                                             │
├─────────────────────────────────────────────────────────────┤
│                 PHASE 4 — FUTUR                            │
│                                                             │
│  💡 #11 Redis pour challenges + rate limiters              │
│  💡 #12 Cert pinning expire dec 2026                       │
│  💡 #13 Couverture de tests (c8)                           │                                                             │
│                                                             │
├─────────────────────────────────────────────────────────────┤
│                 PHASE 5 — INCOHÉRENCES                     │
│                                                             │        │
│  🔴 #14 MoonPay sandbox par défaut en prod                 │
│  🟠 #15 normalizeCurrencyCode frontend ≠ backend           │                 │
│  🟡 #16 42 console.log en production                       │               │
│                                                             │
└─────────────────────────────────────────────────────────────┘
```

---

## Estimation du travail

| Phase | Items | Statut | Effort restant | Priorité |
|-------|-------|--------|----------------|----------|
| Phase 1 — Sécurité | #1 à #3 | 1-2 jours | **Obligatoire avant production** |
| Phase 2 — Fiabilité | #4 à #6 | 1 jour | **Obligatoire avant production** |
| Phase 3 — Qualité | #7 à #10 | — | 3-4 jours | Fortement recommandé |
| Phase 4 — Futur | #11 à #13  | 2 jours | Peut attendre |
| Phase 5 — Incohérences | #14 à #16 | 1 jour (#14 critique) | **#14 obligatoire**, reste recommandé |
| **Total** | **16 items** | **~8-10 jours** | |

> **Note** :  #14 (MoonPay sandbox) reste un **bug de config bloquant** à corriger en priorité.

---

## Plan d'action recommandé (mise à jour 11/03/2026)

```
✅ FAIT   :  IP brute éliminée, postMessage sécurisé, reCAPTCHA fixé
Prochain  :  #19 MoonPay sandbox → production (critique, 30 min)
Jour 1-2  :  Phase 1 restante (#1, #3, #4)
Jour 3    :  Phase 2 restante (#5, #6, #7)
Jour 4-6  :  Phase 3 (Qualité — tests et factorisation)
Jour 7-8  :  Phase 5 restante (#14, #15)
Semaine 3 :  Phase 4 (Améliorations futures)
```

---

## Conclusion

Le wallet est **fonctionnellement quasi-complet**. L'architecture est bonne (non-custodial, relay sécurisé, vérification crypto).

Les 16 points se répartissent ainsi :
- **2 critiques** (#1, #14) —
- **14 importants** — 9 restants
- **12 mineurs** — nettoyage et améliorations
- **4 suggestions** — pour le futur

---