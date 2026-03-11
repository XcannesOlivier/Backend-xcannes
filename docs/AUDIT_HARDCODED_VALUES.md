# AUDIT — Valeurs hardcodées dans le projet XCannes

> **Date** : 11 mars 2026  
> **Périmètre** : Backend (`services/`, `utils/`, `moonpay-service/`), Frontend (`Xcannes-/src/`), Configs PM2 (`ecosystem*.js`)  
> **Objectif** : Identifier toutes les valeurs écrites en dur qui devraient être configurables via variables d'environnement  
> **Contexte** : Fait suite à la correction du point #8 de l'audit production (`.env.example` incomplet)  
> **Statut** : ✅ **Tous les points corrigés** — H1 à H8 + cosmétiques

---

## Méthodologie

Scan exhaustif de :
- Adresses XRPL (issuer, wallets spread/activation)
- IP de production (`149.28.238.173`)
- URLs localhost et domaines `xcannes.com`
- Destination tags MoonPay (589, 590)
- Réserves XRP
- Sources FX
- Origines `postMessage`
- Emails

---

## CRITIQUE — Corrigé ✅

### H1. IP brute dans la whitelist CORS de moonpay-service ✅

**Corrections appliquées** :

| Fichier | Avant | Après |
|---------|-------|-------|
| `moonpay-service/config/moonpay.config.js` | IP `149.28.238.173:2500` dans tableau CORS | Supprimée — `NEXT_PUBLIC_APP_URL` suffit |
| `ecosystem.dev.config.js` (L25-26) | `http://149.28.238.173:2500` | `http://localhost:2500` |
| `.env.example` | IP dans `ALLOWED_ORIGINS` | Retirée |
| `.env` | IP dans `ALLOWED_ORIGINS` | Retirée |
| `Xcannes-/.env.local` (L21-22) | `http://149.28.238.173:2500` | `https://xcannes.com` |
| `Xcannes-/next.config.js` (L61) | Fallback IP `149.28.238.173:3001` | `http://localhost:3001` |

**Vérification** : Zéro occurrence de `149.28.238.173` dans le code source (hors `docs/` et `logs/`).

---

### H2. Config PM2 prod pointe vers HTTP + IP brute ✅

**Correction appliquée** : `ecosystem.config.js` (L104)

```js
// Avant
"NEXT_PUBLIC_XCANNES_API_URL": "http://149.28.238.173:3001"
// Après
"NEXT_PUBLIC_XCANNES_API_URL": "https://api.xcannes.com"
```

> Croisement : identique au **#18 de l'audit production**.

---

### H3. Domaine hardcodé dans le payment URI du wallet ✅

**Correction appliquée** : `Xcannes-/src/components/wallet/modals/WalletActivationRequestModal.jsx` (L25-26)

```jsx
const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || "https://xcannes.com";
return `${siteUrl}/wallet?pay=${walletAddress}&amount=${drops}`;
```

---

### H4. `postMessage(msg, "*")` — wildcard origin ✅

**Corrections appliquées** :

| Fichier | Après |
|---------|-------|
| `Xcannes-/src/context/PwaEmbeddedContext.js` (L50-56) | Constante `APP_ORIGIN` = `NEXT_PUBLIC_SITE_URL \|\| "https://xcannes.com"` → `postMessage(msg, APP_ORIGIN)` |
| `Xcannes-/src/components/wallet/hooks/usePaymentRequestScanner.js` (L54-55) | `postMessage({...}, appOrigin)` avec même variable |

**Vérification** : Zéro occurrence de `postMessage(*, "*")` dans `Xcannes-/src/`.

> Croisement : identique au **#2 de l'audit production**.

---

## IMPORTANT — Corrigé ✅

### H5. Réserves XRP hardcodées ✅

**Correction appliquée** : `services/routes/walletRoutes.js` (L29-51)

Ajout d'une fonction `getXrplReserves()` qui :
- Appelle `server_info` → `validated_ledger.reserve_base_xrp` / `reserve_inc_xrp`
- Cache le résultat pendant 5 minutes (`RESERVES_CACHE_TTL_MS`)
- En cas d'échec, utilise la dernière valeur connue ou les fallbacks (1 / 0.2)

Les anciennes constantes `XRP_BASE_RESERVE` et `XRP_OWNER_RESERVE` ont été **supprimées**.

> Croisement : identique au **#21 de l'audit production**.

---

### H6. Source FX `'FAWAZ'` hardcodée (4 occurrences) ✅

**Correction appliquée** :

- `walletConstants.js` : Ajout `FX_ACCEPTED_SOURCES` = `Set` depuis `process.env.FX_ACCEPTED_SOURCES || 'FAWAZ'`
- `walletHelpers.js` : Re-export de `FX_ACCEPTED_SOURCES`
- `convertRoutes.js` (×3) et `currencyLinesRoutes.js` (×1) : `!== 'FAWAZ'` → `!FX_ACCEPTED_SOURCES.has(...)`

**Env var** : `FX_ACCEPTED_SOURCES=FAWAZ` ajoutée à `.env.example`.

> Croisement : identique au **#16 de l'audit production**.

---

### H7. Tags MoonPay — types incohérents ✅

**Correction appliquée** : `moonpay-service/config/moonpay.config.js` (L40)

```js
// Avant (string)
walletAddressTag: process.env.MOONPAY_TAG_XRP || '589'
// Après (number, cohérent avec MOONPAY_TAG_RLUSD)
walletAddressTag: Number(process.env.MOONPAY_TAG_XRP || process.env.MOONPAY_TAG || 589)
```

La conversion en `String` pour l'API MoonPay se fait au bon moment dans `moonpayClient.js` (L127).

> Croisement : identique au **#23 de l'audit production**.

---

### H8. URLs localhost dans les whitelists CORS de production ✅

**Corrections appliquées** :

| Fichier | Après |
|---------|-------|
| `moonpay-service/config/moonpay.config.js` (L54) | `...(process.env.NODE_ENV !== 'production' ? ['http://localhost:2500'] : [])` |
| `services/websocketEnhanced.js` (L27-30) | Déjà correct — utilise `buildServiceOriginChecker` qui exclut localhost en prod via `originPolicy.js` |

---

## COSMÉTIQUE — Corrigé ✅

| Valeur | Fichier | Action |
|--------|---------|--------|
| `contact@xcannes.com` (×3) | `Xcannes-/src/pages/api/contact.js` | ✅ Extrait vers `process.env.CONTACT_EMAIL \|\| "contact@xcannes.com"` |
| `ssl0.ovh.net` / port 587 | `Xcannes-/src/pages/api/contact.js` | ✅ Extrait vers `SMTP_HOST` / `SMTP_PORT` env vars |
| `support@xcannes.com` | `Xcannes-/src/pages/disclaimer.jsx` | Laissé — contenu légal |
| `canonical="https://xcannes.com/..."` | Pages SEO | Laissé — standard SEO |
| `#8B5CF6` (couleur MoonPay) | `moonpay.config.js` | Laissé — cosmétique thème |

---

## OK — Fallbacks acceptables

Ces valeurs lisent `process.env` en priorité. Le hardcodé ne sert que de fallback sûr :

| Valeur | Fichier | Pattern | Verdict |
|--------|---------|---------|---------|
| `RLUSD_ISSUER` | `services/routes/walletConstants.js` (L23) | `process.env.RLUSD_ISSUER \|\| 'rMxCKbE...'` | ✅ OK |
| `RLUSD_ISSUER` frontend | `Xcannes-/src/utils/xrpl.js` (L3) | `process.env.NEXT_PUBLIC_RLUSD_ISSUER \|\| 'rMxCKbE...'` | ✅ OK |
| `MOONPAY_TAG_RLUSD` fallback 590 | `services/routes/walletConstants.js` (L17-21) | Lit `process.env` → parse → fallback Number | ✅ OK |
| `MOONPAY_TAG_XRP` fallback 589 | `moonpay-service/config/moonpay.config.js` (L40) | `Number(process.env \|\| 589)` | ✅ OK (H7 corrigé) |
| Wallet spread address | `Xcannes-/src/utils/walletSpread.js` (L8-9) | `process.env.NEXT_PUBLIC_XCANNES_SPREAD_WALLET_ADDRESS \|\| 'rGt44...'` | ✅ OK |
| Wallet activation address | `Xcannes-/src/utils/walletSpread.js` (L12-13) | `process.env.NEXT_PUBLIC_XCANNES_ACTIVATION_WALLET_ADDRESS \|\| spread` | ✅ OK |
| `FRONTEND_URL` | `services/apiServer.js` (L22) | Triple fallback : `FRONTEND_URL \|\| NEXT_PUBLIC_RETURN_URL_WEB \|\| 'https://xcannes.com'` | ✅ OK |
| `FRONTEND_URL` | `services/websocketEnhanced.js` (L14) | Même triple fallback | ✅ OK |
| `MOONPAY_SERVICE_URL` | `Xcannes-/src/pages/api/moonpay/*.js` (×4) | `process.env.MOONPAY_SERVICE_URL \|\| 'http://localhost:3010'` | ✅ OK |
| `NEXT_PUBLIC_SITE_URL` | `Xcannes-/src/components/layout/SEOHead.jsx` (L49) | `process.env.NEXT_PUBLIC_SITE_URL \|\| 'https://xcannes.com'` | ✅ OK |

---

## Résumé

```
┌──────────────────────────────────────────────────────────────────┐
│ CRITIQUE (4)                                        ✅ CORRIGÉ   │
│                                                                  │
│  ✅ H1  IP brute éliminée (6 fichiers)                           │
│  ✅ H2  Ecosystem prod → https://api.xcannes.com                 │
│  ✅ H3  Payment URI → NEXT_PUBLIC_SITE_URL                       │
│  ✅ H4  postMessage → APP_ORIGIN (2 fichiers)                    │
│                                                                  │
├──────────────────────────────────────────────────────────────────┤
│ IMPORTANT (4)                                       ✅ CORRIGÉ   │
│                                                                  │
│  ✅ H5  Réserves XRP → server_info + cache 5 min                 │
│  ✅ H6  Source FX → FX_ACCEPTED_SOURCES (Set + env var)           │
│  ✅ H7  Tags MoonPay → Number() homogène                         │
│  ✅ H8  localhost CORS → conditionné NODE_ENV                     │
│                                                                  │
├──────────────────────────────────────────────────────────────────┤
│ COSMÉTIQUE (2/5)                                    ✅ CORRIGÉ   │
│                                                                  │
│  ✅ Emails SMTP → CONTACT_EMAIL + SMTP_HOST/PORT env vars         │
│  ─  Disclaimer, SEO, couleur widget → laissés (légitime)         │
│                                                                  │
├──────────────────────────────────────────────────────────────────┤
│ OK — Fallbacks (10)                                              │
│                                                                  │
│  ✅ process.env.XXX || 'valeur_par_défaut' — tous cohérents       │
│                                                                  │
└──────────────────────────────────────────────────────────────────┘
```

---

## Croisement avec l'audit production

| Point hardcodé | Point audit prod | Statut |
|----------------|-----------------|--------|
| H1 (IP CORS moonpay) | **Nouveau** | ✅ Corrigé |
| H2 (ecosystem HTTP+IP) | #18 | ✅ Corrigé |
| H3 (payment URI) | **Nouveau** | ✅ Corrigé |
| H4 (postMessage "*") | #2 | ✅ Corrigé |
| H5 (réserves XRP) | #21 | ✅ Corrigé |
| H6 (source FAWAZ) | #16 | ✅ Corrigé |
| H7 (tags types) | #23 | ✅ Corrigé |
| H8 (localhost CORS) | **Nouveau** | ✅ Corrigé |

---

## Variables d'environnement ajoutées

| Variable | Fichier `.env.example` | Valeur par défaut | Utilisée par |
|----------|----------------------|-------------------|--------------|
| `FX_ACCEPTED_SOURCES` | ✅ Ajoutée | `FAWAZ` | `walletConstants.js` → `convertRoutes.js`, `currencyLinesRoutes.js` |
| `CONTACT_EMAIL` | ✅ Ajoutée | `contact@xcannes.com` | `Xcannes-/src/pages/api/contact.js` |
| `SMTP_HOST` | ✅ Ajoutée | `ssl0.ovh.net` | `Xcannes-/src/pages/api/contact.js` |
| `SMTP_PORT` | ✅ Ajoutée | `587` | `Xcannes-/src/pages/api/contact.js` |

---

## Code mort supprimé

| Code supprimé | Fichier | Remplacé par |
|---------------|---------|--------------|
| `const XRP_BASE_RESERVE = 1` | `walletRoutes.js` | `getXrplReserves().base` |
| `const XRP_OWNER_RESERVE = 0.2` | `walletRoutes.js` | `getXrplReserves().inc` |
| `'http://149.28.238.173:2500'` (CORS) | `moonpay.config.js` | `process.env.NEXT_PUBLIC_APP_URL` |
| `"http://149.28.238.173:3001"` (PM2) | `ecosystem.config.js` | `"https://api.xcannes.com"` |
| `"http://149.28.238.173:2500"` (PM2 dev) | `ecosystem.dev.config.js` | `"http://localhost:2500"` |
| `|| '589'` (string tag) | `moonpay.config.js` | `Number(... \|\| 589)` |
