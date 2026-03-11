# AUDIT WALLET XCANNES — Production Readiness

> **Date** : 10 mars 2026 (mise à jour : 11 mars 2026)  
> **Dernière révision code** : 11 mars 2026  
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

### 1. ✅ Challenges relay en mémoire (CORRIGÉ — 11/03/2026)

**Le problème** : Les challenges étaient stockés en RAM (`new Map()`). Incompatible multi-instance, risque OOM.

**Correctifs appliqués** :
- Challenges migrés vers **Redis** (clés `relay:challenge:{id}` avec TTL natif via `EX`)
- Fallback automatique vers un `Map` en mémoire si Redis est indisponible (plafonné à 10 000 entrées)
- Ajout de `setWithTTL()`, `get()`, `del()` dans `utils/cacheClient.js`
- 3 helpers dans le relay : `challengeSet()`, `challengeGet()`, `challengeDel()`
- TTL standard : **5 min** pour les challenges en attente, **30 sec** après submit/connect (nettoyage rapide des données financières)
- `expiresAt` est synchronisé avec le TTL Redis pour que le fallback mémoire respecte aussi les TTL courts
- **Sécurité** : le `tx_blob` (transaction signée) n'est **plus stocké** dans le challenge après soumission XRPL — seuls `address`, `hash`, `txResult` sont conservés
- **Anti-doublon** : le status passe à `'submitting'` **avant** l'appel XRPL, empêchant deux `/submit` concurrents de passer
- **`/status/:id`** ne renvoie plus que les champs sûrs (pas de `tx_blob`, `publicKey` uniquement pour le flow `connect`)

**Fichiers modifiés** : `services/walletRelay/walletRelayRouter.js`, `utils/cacheClient.js`

---

### 2. ✅ Pas de rate limiting sur le relay (CORRIGÉ — 11/03/2026)

**Le problème** : Aucun rate limiting sur les endpoints relay. DoS potentiel.

**Correctif appliqué** : 6 rate limiters ajoutés via la factory `createRateLimiter` existante :

| Endpoint | Limite | Variable d'env |
|---|---|---|
| `POST /challenge` | 20/min/IP | `RATE_LIMIT_RELAY_CHALLENGE_MAX` |
| `POST /connect` | 20/min/IP | `RATE_LIMIT_RELAY_CONNECT_MAX` |
| `POST /submit` | 10/min/IP | `RATE_LIMIT_RELAY_SUBMIT_MAX` |
| `POST /submit-blob` | 10/min/IP | (même limiter que submit) |
| `POST /autofill` | 30/min/IP | `RATE_LIMIT_RELAY_AUTOFILL_MAX` |
| `GET /status/:id` | 60/min/IP | `RATE_LIMIT_RELAY_STATUS_MAX` |
| `GET /challenge/:id` | 60/min/IP | (même limiter que status) |

Toutes les limites sont configurables par variables d'environnement.

**Fichier modifié** : `services/walletRelay/walletRelayRouter.js`

---


## PHASE 2 — Fiabilité (pour éviter les pannes en prod)


### 3. Rate limiters en mémoire — pas partagés entre instances (DOCUMENTÉ)

**Le problème** : Les compteurs de rate limiting sont en RAM par instance. En multi-instance, un attaquant peut faire N × la limite.

**Statut** : Les rate limiters du relay (#2) et des routes wallet utilisent la factory `createRateLimiter` de `walletRateLimiters.js` avec des compteurs en mémoire. **C'est suffisant en mono-instance** (configuration actuelle : `instances: 1` dans `ecosystem.config.js`).

**⚠️ Limitation documentée** : Si on passe en multi-instance (`instances > 1`), il faudra migrer les compteurs vers Redis (`INCR` + `EXPIRE`). Les challenges sont déjà dans Redis (#1), seuls les rate limiters restent à migrer.

**Fichier** : `services/routes/walletRateLimiters.js`

---

### 4. ✅ Le Map des challenges n'a pas de taille max (CORRIGÉ — 11/03/2026)

**Le problème** : Rien n'empêchait un attaquant de créer des centaines de milliers de challenges, provoquant un OOM.

**Correctif appliqué** : Ajout d'un garde `if (challenges.size >= 10_000)` avant `challenges.set()` dans `services/walletRelay/walletRelayRouter.js` (ligne 118). Retourne HTTP 429 si la Map est saturée. Palliatif en attendant la migration Redis (#1/#9).

---

## PHASE 3 — Qualité de code & tests

### 5. Code dupliqué dans les contextes wallet frontend (IMPORTANT)

**Le problème en simple** : `NativeWalletContext.js` (567 lignes) et `PwaEmbeddedContext.js` (495 lignes) font presque la même chose. Les fonctions `fetchBalance`, `warmFullReplay`, `refreshCachedStatements` sont copiées-collées. Si tu corriges un bug dans l'un, tu risques d'oublier l'autre.

**Fichiers** :
- `Xcannes-/src/context/NativeWalletContext.js`
- `Xcannes-/src/context/PwaEmbeddedContext.js`

**Ce qu'il faut faire** :
- Extraire la logique commune dans un hook `useWalletCore()` ou un fichier `walletSharedLogic.js`
- Chaque contexte ne garderait que ce qui est spécifique à son mode (relay QR vs postMessage)

**Impact si on ne corrige pas** : Bug corrigé à un endroit, oublié à l'autre. Divergence progressive des deux modes.

---

### 6. `walletStatement.test.js` — presque aucun test (IMPORTANT)

**Le problème en simple** : Le fichier `walletStatement.js` construit les relevés de compte — c'est ce que l'utilisateur voit. Pourtant il n'a qu'UN seul test. Un bug dans le calcul des soldes ou la catégorisation des transactions passerait inaperçu.

**Fichier** : `tests/walletStatement.test.js`

**Tests à ajouter** :
- Calcul des `runningBalance` (solde cumulé)
- Catégorisation correcte (send, receive, fee, exchange)
- Filtrage des mouvements internes (allocations, trustlines)
- Cas limites : mouvements à montant 0, dates invalides, devises inconnues
- Conversion des montants d'affichage (`displayAmount`)

---

### 7. Aucun test pour le relay (IMPORTANT)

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

## PHASE 4 — Améliorations futures (pas urgent)

### 8. ✅ Challenges migrés vers Redis (FAIT — 11/03/2026) / Rate limiters restent en mémoire
Les challenges sont dans Redis depuis le correctif #1. Les rate limiters restent en mémoire (suffisant en mono-instance). Si passage en multi-instance : migrer les compteurs rate-limit vers Redis (`INCR` + `EXPIRE`).

### 9. Certificate pinning expire en décembre 2026
Les pins SHA-256 dans `xcannes-wallet-native/security/` expirent le 2026-12-01. Il reste ~9 mois. Configurer un rappel calendrier pour renouveler avant cette date (sinon l'app mobile refusera toutes les connexions).

### 10. Ajouter la couverture de tests (coverage)
Pas de mesure de couverture configurée. Ajouter :
```json
"scripts": {
  "test:coverage": "c8 node --test tests"
}
```


## PHASE 5 — Incohérences (source de bugs silencieux)

> Des choses qui fonctionnent "par chance" mais qui peuvent casser dès qu'on touche à un fichier.


### 11. MoonPay sandbox par défaut en production (CRITIQUE)

**Le problème en simple** : Dans `ecosystem.config.js` :
```js
MOONPAY_ENVIRONMENT: process.env.MOONPAY_ENVIRONMENT || "sandbox"
```
Si la variable d'environnement n'est pas définie au moment du `pm2 start`, MoonPay est en mode **sandbox** (test). Les achats/ventes réels de RLUSD seront impossibles en production sans erreur visible — les transactions sembleront fonctionner mais ne seront pas réelles.

**Fichier** : `ecosystem.config.js` (L91)

**Ce qu'il faut faire** : Mettre le fallback à `"production"` dans le config de production, ou mieux : supprimer le fallback et crasher au démarrage si la variable n'est pas définie.

---

### 12. Frontend `normalizeCurrencyCode` diverge du backend (IMPORTANT)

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

### 13. 42 `console.log` en production (MINEUR)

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
│  ✅ #1  Challenges relay → Redis + fallback mémoire        │
│  ✅ #2  Rate limiting sur /wallet-relay/*                  │
│                                                             │
├─────────────────────────────────────────────────────────────┤
│                 PHASE 2 — FIABILITÉ                        │
│                                                             │
│  📝 #3  Rate limiters: OK mono-instance, documenté         │
│  ✅ #4  Map plafonnée à 10k (fallback)                     │
│                                                             │
├─────────────────────────────────────────────────────────────┤
│                 PHASE 3 — QUALITÉ                          │
│                                                             │
│  🟠 #5 Dédupliquer NativeWalletContext/PwaEmbedded        │
│  🟠 #6 Tests walletStatement quasi vides                  │
│  🟠 #7 Tests relay inexistants                            │
│                                                             │
├─────────────────────────────────────────────────────────────┤
│                 PHASE 4 — FUTUR                            │
│                                                             │
│  ✅ #8 Redis challenges (fait), rate limiters (à faire)   │
│  💡 #9 Cert pinning expire dec 2026                       │
│  💡 #10 Couverture de tests (c8)                           │
│                                                             │
├─────────────────────────────────────────────────────────────┤
│                 PHASE 5 — INCOHÉRENCES                     │
│                                                             │
│  🔴 #11 MoonPay sandbox par défaut en prod                 │
│  🟠 #12 normalizeCurrencyCode frontend ≠ backend           │
│  🟡 #13 42 console.log en production                       │
│                                                             │
└─────────────────────────────────────────────────────────────┘
```

---

## Estimation du travail

| Phase | Items | Statut | Effort restant | Priorité |
|-------|-------|--------|----------------|----------|
| Phase 1 — Sécurité | #1, #2 | ✅ **FAIT** | 0 | — |
| Phase 2 — Fiabilité | #3, #4 | ✅ #4 fait, #3 documenté | 0 (sauf multi-instance) | — |
| Phase 3 — Qualité | #5, #6, #7 | À faire | 2.5-3.5 jours | Fortement recommandé |
| Phase 4 — Futur | #8, #9, #10 | #8 partiellement fait | 1-1.5 jours | Peut attendre |
| Phase 5 — Incohérences | #11, #12, #13 | À faire | 1 jour | **#11 obligatoire** |
| **Total** | **13 items** | **5 corrigés, 8 restants** | **~5-6 jours** | |

> **Note** :  #11 (MoonPay sandbox) reste un **bug de config bloquant** à corriger en priorité.

---

## Plan d'action recommandé (mise à jour 11/03/2026)

```
✅ FAIT  :  #1 Redis challenges + tx_blob filtré + anti-doublon
✅ FAIT  :  #2 Rate limiting relay (6 endpoints)
✅ FAIT  :  #4 Map plafonnée (fallback mémoire)
Prochain :  #12 normalizeCurrencyCode frontend ≠ backend (~10 min)
Ensuite  :  #11 MoonPay sandbox → crasher si non défini (~5 min)
Jour 1   :  Phase 3 (#5 dédup contextes, #6 tests statement)
Jour 2   :  Phase 3 (#7 tests relay)
Jour 3   :  Phase 5 restante (#13 console.log)
Semaine 2:  Phase 4 (#9 cert pinning, #10 coverage)
```

---

## Conclusion

Le wallet est **fonctionnellement quasi-complet**. L'architecture est bonne (non-custodial, relay sécurisé, vérification crypto).

**Depuis le 11/03/2026**, les correctifs de sécurité prioritaires sont en place :
- ✅ Challenges dans Redis (multi-instance ready)
- ✅ `tx_blob` jamais stocké après soumission (confidentialité)
- ✅ `/status/:id` ne renvoie que les champs sûrs
- ✅ Protection anti-doublon submit (`status = 'submitting'` avant appel XRPL)
- ✅ Rate limiting sur tous les endpoints relay
- ✅ TTL court (30s) après submit/connect

Il reste **8 points** :
- **1 critique** (#11 MoonPay sandbox)
- **4 importants** (#5, #6, #7, #12)
- **2 mineurs** (#13 console.log, #3 rate limiters multi-instance)
- **2 suggestions** (#9 cert pinning, #10 coverage)

---