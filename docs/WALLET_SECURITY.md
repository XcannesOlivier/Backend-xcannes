# Sécurité Wallet — PWA & Native

> État au 24/02/2026
> Dernière mise à jour : 2 mars 2026 (croisement avec audit complet, voir `docs/AUDIT.md`)

## Architecture commune

- **Non-custodial** : le seed ne quitte jamais l'appareil mobile
- **Mobile-only signing** : aucune clé privée sur le desktop — le desktop affiche un QR code, le mobile scanne et signe
- **Signature locale** : xrpl.js intégré dans le mobile (pas de serveur)
- **Relay stateless** : le serveur ne voit que des `tx_blob` signés + adresses publiques
- **Zero knowledge** : aucun seed, clé privée ou secret ne transite vers Xcannes

> ⚠️ **Problème connu** : le wallet-relay (`/challenge`, `/connect`, `/submit`) n'a **pas de rate limiting** —
> un attaquant peut spammer les endpoints. À corriger en priorité (voir AUDIT.md §2.2).

## Flux de signature

```
Desktop (xcannes.com)          Mobile (PWA ou Native)
─────────────────────          ─────────────────────
Crée un challenge        →     
Affiche QR code          →     Scanne le QR
                               Biométrie (Face ID / Touch ID)
                               Signe localement avec xrpl.js
                         ←     Envoie tx_blob signé au relay
Reçoit le résultat via WS      
```

Le desktop n'a **jamais** accès au seed ni à la clé privée. Il ne fait que demander et recevoir.

> ⚠️ **Bug connu (Native)** : le flow sign déclenche **deux prompts biométriques consécutifs** —
> `promptBiometric()` puis `getSeedFromKeychain()` ouvrent chacun un Face ID.
> À corriger : supprimer le premier prompt ou fusionner les deux appels.

> ⚠️ **Problème connu** : dans `/connect`, la **signature du challenge n'est pas vérifiée** côté serveur.
> Le relay accepte l'adresse sans preuve cryptographique de propriété.

## Stockage du seed

| | PWA | Native |
|---|-----|--------|
| Où | IndexedDB (chiffré) | iOS Keychain / Android Keystore |
| Chiffrement | AES-256-GCM via WebAuthn PRF | Hardware-backed par l'OS |
| Dérivation clé | PBKDF2 310k itérations sur PRF output | Secure Enclave / StrongBox |
| Protection accès | Face ID / Touch ID (WebAuthn) | Face ID / Touch ID (Keychain ACL) |
| Survit "clear data" | Non | Oui (Keychain persiste) |

## Biométrie

| | PWA | Native |
|---|-----|--------|
| API | WebAuthn (navigator.credentials) | react-native-biometrics |
| Mécanisme | PRF extension → secret déterministe | createSignature → Secure Enclave |
| Fallback PIN | Non (biométrie only) | Non (biométrie only) |
| Requis pour | Déverrouillage + signature tx | Déverrouillage (Keychain gère le reste) |

> ⚠️ **Risque critique (Native)** : l'app utilise `BIOMETRY_CURRENT_SET` pour le Keychain.
> Si l'utilisateur **modifie** sa biométrie (ajouter/supprimer un empreinte ou Face ID),
> les clés Keychain sont **invalidées** et les wallets sont **perdus** sans avertissement.
> **Action** : ajouter un avertissement explicite à l'utilisateur et/ou proposer un mécanisme de backup
> permettant la récupération après changement de biométrie.

> ⚠️ **Pas de fallback PIN/password** : si la biométrie est indisponible (capteur cassé, masque…),
> l'app est inutilisable. Envisager `allowDeviceCredentials: true` en fallback.

## Signature des challenges (connect)

- Pseudo-transaction `Payment` non-broadcastable (Fee:0, Seq:0)
- Challenge du relay encodé en Memo (`xcannes/challenge`)
- Vérifiable côté serveur via `xrpl.verifySignature(tx_blob)`
- Identique PWA et Native

> ⚠️ **Note audit** : la vérification `verifySignature` est implémentée dans le relay mais
> le résultat n'est **pas exploité dans `/connect`** — l'adresse est acceptée sans preuve.
> Voir `requireWalletOwner` dans `walletHelpers.js` qui ne fait qu'une validation de format.

## Transport

| | PWA | Native |
|---|-----|--------|
| Appels relay | HTTPS + timeout 15s | HTTPS + timeout 15s |
| xrpl.js | Self-hosted (`lib/xrpl-4.4.3.min.js`) | npm package embarqué dans le binaire |
| CDN externe | Aucun | Aucun |
| Service Worker | Cache-first (fonctionne offline) | N/A (app native) |

## CSP (Content Security Policy) — PWA

```
default-src 'self';
script-src 'self';
style-src 'self' 'unsafe-inline';
img-src 'self' data: blob:;
connect-src 'self' https://api.xcannes.com;
media-src 'self' blob:;
object-src 'none';
frame-src 'none';
```

Injecté via `<meta http-equiv="Content-Security-Policy">` dans `index.html`.
Bloque tout script externe, XSS inline, iframes, et limite les connexions réseau à `api.xcannes.com`.

> ⚠️ **Audit mars 2026** : la CSP du frontend Next.js (fichier `next.config.js`) est en mode `report-only`
> et contient `unsafe-inline` + `unsafe-eval` dans `script-src`. Les injections XSS ne sont donc
> **pas bloquées**. Le passage en mode enforce et la suppression de `unsafe-eval` sont prioritaires.

## Auto-lock

| | PWA | Native |
|---|-----|--------|
| Lock immédiat | `visibilitychange` → lock dès que l'onglet perd le focus | `AppState` → lock au passage en background |
| Inactivité | 5 min sans interaction (touch, mouse, key, scroll) | ~~5 min sans interaction~~ **⚠️ BUG** |
| Au lock | `clearWalletFromMemory()` + retour à l'écran de déverrouillage | `clearWalletFromMemory()` + retour à UnlockScreen |
| Standard suivi | Identique Xaman, Trust Wallet, MetaMask | Identique Xaman, Trust Wallet, MetaMask |

> ⚠️ **Bug critique (Native)** : le timer d'inactivité de 5 min ne se reset **jamais**.
> `resetInactivityTimer` est défini mais n'est connecté à **aucun événement d'interaction**
> (touch, scroll, key). L'app se verrouille après 5 min même si l'utilisateur est actif.
> **Action** : connecter `resetInactivityTimer` aux événements `PanResponder` ou `onTouchStart` globaux.

> ⚠️ **Bug critique (Native)** : `WelcomeScreen` ne vérifie pas si un wallet existe au démarrage.
> Un utilisateur revenant se retrouve sur l'écran de premier lancement au lieu d'`UnlockScreen`.
> **Action** : vérifier la liste de wallets dans le Keychain au montage de `WelcomeScreen` et rediriger.

## Console silencing (production)

- **PWA** : `console.log`, `console.error`, `console.warn` remplacés par des no-op quand `location.hostname !== 'localhost'`
- **Native** : idem quand `!__DEV__`
- Empêche tout leak d'info sensible via les outils de debug

> ⚠️ **Note audit** : la suppression de `console.error` en production sur le Native rend les crashs
> complètement silencieux. Envisager Sentry/Crashlytics pour conserver la visibilité sur les erreurs.

## Certificate Pinning (Native — prêt pour les stores)

Configs prêtes dans `xcannes-wallet-native/security/` :
- `android/network_security_config.xml` — pins SPKI SHA-256 + expiration safety
- `ios/CertPinning.plist` — `NSPinnedDomains` pour Info.plist

| Certificat | SHA-256 SPKI |
|-----------|-------------|
| Leaf (api.xcannes.com) | `4tgGXpsuri9GgkxfdC0TjqaKfqp76NqBV+uwmYtBk1M=` |
| CA (Let's Encrypt E8) | `iFvwVyJSxnQdyaUvUERIf+8qk7gRze3612JMwoO3zdU=` |

SSL géré par **Caddy** (auto-renew ACME, réutilise la même clé privée).
Les pins n'ont **pas besoin d'être mis à jour** sauf rotation de clé Caddy ou changement d'intermédiaire Let's Encrypt.

> Voir `xcannes-wallet-native/security/README.md` pour les instructions d'installation et de renouvellement.

## Import multi-format (Native)

| Format | Stockage | Unlock |
|--------|----------|--------|
| Seed (sXXX) | seed → Keychain | `walletFromSeed()` |
| BIP39 (12/24 mots) | mnemonic → Keychain | `walletFromMnemonic()` |
| RFC1751 (Xcannes backup) | seed dérivé → Keychain | `walletFromSeed()` |
| Secret Numbers (Xaman) | numbers → Keychain | `walletFromSecretNumbers()` |

Le type est stocké dans la wallet list pour appeler la bonne fonction au déverrouillage.

> ⚠️ **Note audit** : les mnémoniques ne sont **pas masqués** lors de l'import (sauf seed classique).
> Le seed est affiché en clair sur `BackupScreen` sans protection capture d'écran (`FLAG_SECURE`).

## Nettoyage mémoire

- `clearWalletFromMemory()` appelé au lock (nullifie wallet, seed, mnemonic)
- Présent dans les deux wallets

> ⚠️ **Limite JS** : `clearWalletFromMemory()` nullifie les références mais ne fait pas de **zero-fill**
> des strings en mémoire (impossible en JavaScript). Les secrets peuvent persister dans le heap du moteur JS
> jusqu'au garbage collection. C'est une limitation connue, à documenter pour les équipes de sécurité.

## Ce qui n'est PAS implémenté (choix délibéré)

| Fonctionnalité | Raison | Note audit mars 2026 |
|---------------|--------|---------------------|
| Détection jailbreak/root | Optionnel — warning style Xaman, non bloquant | ⚠️ Recommandé au minimum comme avertissement |
| Double chiffrement Native | Keychain hardware-backed suffit — pas d'usine à gaz | ✅ OK |
| Historique local des tx | À ajouter si demandé | ✅ OK |
| Limite de dépense | Non pertinent pour un wallet non-custodial | ✅ OK |
| HPKP (cert pinning PWA) | Retiré des navigateurs en 2018 — CSP `connect-src` suffit | ✅ OK |

---

## Problèmes de sécurité ouverts (synthèse mars 2026)

| # | Sévérité | Problème | Source |
|---|----------|---------|--------|
| 1 | **CRITIQUE** | `requireWalletOwner` ne vérifie pas la propriété cryptographique | AUDIT.md §2.2 |
| 2 | **CRITIQUE** | IP de prod en dur dans le code (`149.28.238.173`) | AUDIT.md §2.2 |
| 3 | **CRITIQUE** | Seed affiché sans protection screenshot (BackupScreen) | AUDIT.md §6.2 |
| 4 | **CRITIQUE** | WelcomeScreen ne redirige pas vers Unlock | AUDIT.md §14 |
| 5 | **CRITIQUE** | Auto-lock timer ne se reset jamais | AUDIT.md §14 |
| 6 | **HAUTE** | Pas de `helmet` sur l'API principale | AUDIT.md §2.2 |
| 7 | **HAUTE** | Pas de rate limiting wallet-relay | AUDIT.md §2.2 |
| 8 | **HAUTE** | CSP `unsafe-inline` + `unsafe-eval` en report-only | AUDIT.md §5.2 |
| 9 | **HAUTE** | Session token inutilisé (endpoints wallet ouverts) | AUDIT.md §11 |
| 10 | **HAUTE** | Double Face ID au sign (Native) | AUDIT.md §14 |
| 11 | **HAUTE** | Changement biométrie = wallets perdus | AUDIT.md §14 |
| 12 | **MOYENNE** | Token admin MoonPay — timing attack (`===`) | AUDIT.md §4.1 |
| 13 | **MOYENNE** | Challenges en mémoire (perte au restart PM2) | AUDIT.md §2.2 |
| 14 | **MOYENNE** | `postMessage(msg, "*")` sans targetOrigin | AUDIT.md §5.2 |
| 15 | **MOYENNE** | Pas de jailbreak/root detection | AUDIT.md §6.2 |
