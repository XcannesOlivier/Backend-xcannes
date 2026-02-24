# Sécurité Wallet — PWA & Native

> État au 24/02/2026

## Architecture commune

- **Non-custodial** : le seed ne quitte jamais l'appareil mobile
- **Mobile-only signing** : aucune clé privée sur le desktop — le desktop affiche un QR code, le mobile scanne et signe
- **Signature locale** : xrpl.js intégré dans le mobile (pas de serveur)
- **Relay stateless** : le serveur ne voit que des `tx_blob` signés + adresses publiques
- **Zero knowledge** : aucun seed, clé privée ou secret ne transite vers Xcannes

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

## Signature des challenges (connect)

- Pseudo-transaction `Payment` non-broadcastable (Fee:0, Seq:0)
- Challenge du relay encodé en Memo (`xcannes/challenge`)
- Vérifiable côté serveur via `xrpl.verifySignature(tx_blob)`
- Identique PWA et Native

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

## Auto-lock

| | PWA | Native |
|---|-----|--------|
| Lock immédiat | `visibilitychange` → lock dès que l'onglet perd le focus | `AppState` → lock au passage en background |
| Inactivité | 5 min sans interaction (touch, mouse, key, scroll) | 5 min sans interaction |
| Au lock | `clearWalletFromMemory()` + retour à l'écran de déverrouillage | `clearWalletFromMemory()` + retour à UnlockScreen |
| Standard suivi | Identique Xaman, Trust Wallet, MetaMask | Identique Xaman, Trust Wallet, MetaMask |

## Console silencing (production)

- **PWA** : `console.log`, `console.error`, `console.warn` remplacés par des no-op quand `location.hostname !== 'localhost'`
- **Native** : idem quand `!__DEV__`
- Empêche tout leak d'info sensible via les outils de debug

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

## Nettoyage mémoire

- `clearWalletFromMemory()` appelé au lock (nullifie wallet, seed, mnemonic)
- Présent dans les deux wallets

## Ce qui n'est PAS implémenté (choix délibéré)

| Fonctionnalité | Raison |
|---------------|--------|
| Détection jailbreak/root | Optionnel — warning style Xaman, non bloquant |
| Double chiffrement Native | Keychain hardware-backed suffit — pas d'usine à gaz |
| Historique local des tx | À ajouter si demandé |
| Limite de dépense | Non pertinent pour un wallet non-custodial |
| HPKP (cert pinning PWA) | Retiré des navigateurs en 2018 — CSP `connect-src` suffit |
