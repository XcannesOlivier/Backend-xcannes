# AUDIT — Valeurs hardcodées dans le projet XCannes

> **Date** : 11 mars 2026  
> **Périmètre** : Backend (`services/`, `utils/`, `moonpay-service/`), Frontend (`Xcannes-/src/`), Configs PM2 (`ecosystem*.js`)  
> **Objectif** : Identifier toutes les valeurs écrites en dur qui devraient être configurables via variables d'environnement  
> **Contexte** : Fait suite à la correction du point #8 de l'audit production (`.env.example` incomplet)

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

## CRITIQUE — À corriger

### H1. IP brute dans la whitelist CORS de moonpay-service

**Fichier** : `moonpay-service/config/moonpay.config.js` (L55-56)

```js
cors: {
  origin: [
    'http://localhost:2500',
    'http://149.28.238.173:2500',   // ← IP brute, pas un domaine
    process.env.NEXT_PUBLIC_APP_URL,
  ].filter(Boolean),
}
```

**Aussi dans** : `ecosystem.dev.config.js` (L25-26)
```js
NEXT_PUBLIC_SITE_URL: "http://149.28.238.173:2500",
NEXT_PUBLIC_RETURN_URL_WEB: "http://149.28.238.173:2500",
```

**Problème** : L'IP brute en HTTP ne marchera pas depuis un site HTTPS (mixed content). Si l'IP change, il faut modifier le code source au lieu d'une variable d'env.

**Correction** : Utiliser uniquement `process.env.NEXT_PUBLIC_APP_URL` et les URLs localhost pour le dev :
```js
cors: {
  origin: [
    'http://localhost:2500',
    process.env.NEXT_PUBLIC_APP_URL,
  ].filter(Boolean),
}
```

---

### H2. Config PM2 prod pointe vers HTTP + IP brute

**Fichier** : `ecosystem.config.js` (L104)

```js
"NEXT_PUBLIC_XCANNES_API_URL": "http://149.28.238.173:3001"
```

**Problème** : Le frontend de production tape sur l'API en HTTP via une IP. Les navigateurs bloquent le mixed content (HTTPS → HTTP). Le certificat SSL ne couvre pas une adresse IP.

**Correction** :
```js
"NEXT_PUBLIC_XCANNES_API_URL": "https://api.xcannes.com"
```

> ⚠️ Ce point est identique au **#18 de l'audit production**.

---

### H3. Domaine hardcodé dans le payment URI du wallet

**Fichier** : `Xcannes-/src/components/wallet/modals/WalletActivationRequestModal.jsx` (L25)

```jsx
return `https://xcannes.com/wallet?pay=${walletAddress}&amount=${drops}`;
```

**Problème** : Si le domaine change, ou en environnement de dev/staging, l'URI générée pointe toujours vers la production.

**Correction** :
```jsx
const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || "https://xcannes.com";
return `${siteUrl}/wallet?pay=${walletAddress}&amount=${drops}`;
```

---

### H4. `postMessage(msg, "*")` — wildcard origin

**Fichiers** :
- `Xcannes-/src/context/PwaEmbeddedContext.js` (L54)
- `Xcannes-/src/components/wallet/hooks/usePaymentRequestScanner.js` (L54)

```js
window.parent.postMessage(msg, "*");
```

**Problème** : Le `"*"` permet à n'importe quel site iframe-parent de recevoir les messages du wallet. Un site malveillant qui intègre le wallet en iframe pourrait intercepter les données.

**Correction** :
```js
const APP_ORIGIN = process.env.NEXT_PUBLIC_SITE_URL || "https://xcannes.com";
window.parent.postMessage(msg, APP_ORIGIN);
```

> ⚠️ Ce point est identique au **#2 de l'audit production**.

---

## IMPORTANT — Fonctionnel mais fragile

### H5. Réserves XRP hardcodées

**Fichier** : `services/routes/walletRoutes.js` (L68-69)

```js
const XRP_BASE_RESERVE = 1;      // Hardcodé
const XRP_OWNER_RESERVE = 0.2;   // Hardcodé
```

**Problème** : Les réserves XRPL ont déjà changé 3 fois dans l'histoire du réseau (20 → 10 → 1 XRP). Si elles changent à nouveau, le wallet affichera de mauvaises réserves.

**Correction recommandée** : Lire depuis `server_info` → `validated_ledger.reserve_base_xrp` / `reserve_inc_xrp` avec cache de 5 minutes.

> ⚠️ Identique au **#21 de l'audit production**.

---

### H6. Source FX `'FAWAZ'` hardcodée (4 occurrences)

**Fichiers** :
- `services/routes/convertRoutes.js` (L74, L79, L84)
- `services/routes/currencyLinesRoutes.js` (L85)

```js
if (normalized !== 'FAWAZ') return NaN;
```

**Problème** : Pas extensible. Si une deuxième source FX est ajoutée, il faut modifier du code au lieu d'une config.

**Correction** : Extraire dans une constante ou un enum, configurable via env var `FX_ACCEPTED_SOURCES=FAWAZ`.

> ⚠️ Identique au **#16 de l'audit production**.

---

### H7. Tags MoonPay — types incohérents

**Fichiers** :
- `moonpay-service/config/moonpay.config.js` (L40) : `walletAddressTag: process.env.MOONPAY_TAG_XRP || '589'` → **string**
- `services/routes/walletConstants.js` (L19-21) : `MOONPAY_TAG_RLUSD` → **number** (590)

**Problème** : Le tag XRP est un `string` ('589'), le tag RLUSD est un `number` (590). Lors d'une comparaison stricte (`===`), `589 !== '589'`.

**Correction** : Homogénéiser en `Number` partout :
```js
walletAddressTag: Number(process.env.MOONPAY_TAG_XRP || 589),
```

> ⚠️ Identique au **#23 de l'audit production**.

---

### H8. URLs localhost dans les whitelists CORS de production

**Fichiers** :
- `services/websocketEnhanced.js` (L27) : `'http://localhost:2500'`
- `moonpay-service/config/moonpay.config.js` (L55) : `'http://localhost:2500'`

**Problème** : Les URLs localhost sont mélangées avec les URLs de production dans le même tableau CORS. En production, ces origines ne devraient pas être autorisées.

**Correction** : Conditionner au `NODE_ENV` :
```js
...(process.env.NODE_ENV !== 'production' ? ['http://localhost:2500'] : []),
```

---

## OK — Fallbacks acceptables

Ces valeurs lisent `process.env` en priorité. Le hardcodé ne sert que de fallback sûr :

| Valeur | Fichier | Pattern | Verdict |
|--------|---------|---------|---------|
| `RLUSD_ISSUER` | `services/routes/walletConstants.js` (L23) | `process.env.RLUSD_ISSUER \|\| 'rMxCKbE...'` | ✅ OK |
| `RLUSD_ISSUER` frontend | `Xcannes-/src/utils/xrpl.js` (L3) | `process.env.NEXT_PUBLIC_RLUSD_ISSUER \|\| 'rMxCKbE...'` | ✅ OK |
| `MOONPAY_TAG_RLUSD` fallback 590 | `services/routes/walletConstants.js` (L17-21) | Lit `process.env` → parse → fallback | ✅ OK |
| `MOONPAY_TAG_XRP` fallback '589' | `moonpay-service/config/moonpay.config.js` (L40) | `process.env \|\| '589'` | ⚠️ Type string (voir H7) |
| Wallet spread address | `Xcannes-/src/utils/walletSpread.js` (L8-9) | `process.env.NEXT_PUBLIC_XCANNES_SPREAD_WALLET_ADDRESS \|\| 'rGt44...'` | ✅ OK |
| Wallet activation address | `Xcannes-/src/utils/walletSpread.js` (L12-13) | `process.env.NEXT_PUBLIC_XCANNES_ACTIVATION_WALLET_ADDRESS \|\| spread` | ✅ OK |
| `FRONTEND_URL` | `services/apiServer.js` (L22) | Triple fallback : `FRONTEND_URL \|\| NEXT_PUBLIC_RETURN_URL_WEB \|\| 'https://xcannes.com'` | ✅ OK |
| `FRONTEND_URL` | `services/websocketEnhanced.js` (L14) | Même triple fallback | ✅ OK |
| `MOONPAY_SERVICE_URL` | `Xcannes-/src/pages/api/moonpay/*.js` (×4) | `process.env.MOONPAY_SERVICE_URL \|\| 'http://localhost:3010'` | ✅ OK |
| `NEXT_PUBLIC_SITE_URL` | `Xcannes-/src/components/layout/SEOHead.jsx` (L49) | `process.env.NEXT_PUBLIC_SITE_URL \|\| 'https://xcannes.com'` | ✅ OK |

---

## COSMÉTIQUE — Pas urgent

| Valeur | Fichier | Note |
|--------|---------|------|
| `contact@xcannes.com` (×3) | `Xcannes-/src/pages/api/contact.js` (L45, L52, L53) | Email SMTP sender/dest. Pourrait être `CONTACT_EMAIL` en env var. Pas critique |
| `support@xcannes.com` | `Xcannes-/src/pages/disclaimer.jsx` (L441) | Contenu légal, lien mailto. OK hardcodé |
| `canonical="https://xcannes.com/..."` | `Xcannes-/src/pages/success.js` (L22), `contact.jsx` (L56) | URLs SEO canoniques — standard d'être hardcodées |
| `xcannes.com` dans disclaimer | `Xcannes-/src/pages/disclaimer.jsx` (×5) | Contenu juridique, normal |
| `#8B5CF6` (couleur MoonPay) | `moonpay-service/config/moonpay.config.js` (L33) | Thème widget, cosmétique |

---

## Résumé

```
┌──────────────────────────────────────────────────────────────────┐
│ CRITIQUE (4)                                                     │
│                                                                  │
│  🔴 H1  IP brute dans CORS moonpay-service + ecosystem dev      │
│  🔴 H2  Ecosystem prod → HTTP + IP (= audit #18)                │
│  🔴 H3  URL xcannes.com hardcodée dans payment URI              │
│  🔴 H4  postMessage("*") wildcard (= audit #2)                  │
│                                                                  │
├──────────────────────────────────────────────────────────────────┤
│ IMPORTANT (4)                                                    │
│                                                                  │
│  🟠 H5  Réserves XRP hardcodées 1 / 0.2 (= audit #21)          │
│  🟠 H6  Source FX 'FAWAZ' hardcodée ×4 (= audit #16)            │
│  🟠 H7  Tags MoonPay types incohérents (= audit #23)            │
│  🟠 H8  localhost dans whitelist CORS prod                       │
│                                                                  │
├──────────────────────────────────────────────────────────────────┤
│ OK — Fallbacks (10)                                              │
│                                                                  │
│  ✅ process.env.XXX || 'valeur_par_défaut' — correct             │
│                                                                  │
├──────────────────────────────────────────────────────────────────┤
│ COSMÉTIQUE (5)                                                   │
│                                                                  │
│  🟡 Emails, URLs SEO, contenu légal, couleur widget             │
│                                                                  │
└──────────────────────────────────────────────────────────────────┘
```

---

## Croisement avec l'audit production

| Point hardcodé | Point audit prod | Statut |
|----------------|-----------------|--------|
| H1 (IP CORS moonpay) | **Nouveau** | À corriger |
| H2 (ecosystem HTTP+IP) | #18 | À corriger |
| H3 (payment URI) | **Nouveau** | À corriger |
| H4 (postMessage "*") | #2 | À corriger |
| H5 (réserves XRP) | #21 | Planifié |
| H6 (source FAWAZ) | #16 | Planifié |
| H7 (tags types) | #23 | Planifié |
| H8 (localhost CORS) | **Nouveau** | À corriger |

**3 nouveaux problèmes** identifiés par cet audit (H1, H3, H8) qui n'étaient pas dans l'audit production initial.

---

## Estimation

| Priorité | Items | Effort |
|----------|-------|--------|
| Critique (H1-H4) | 4 | ~1h |
| Important (H5-H8) | 4 | ~2-3h |
| **Total** | **8** | **~3-4h** |
