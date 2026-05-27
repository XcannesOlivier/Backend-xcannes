# Certificate Pinning — Xcannes Wallet Native

## Quoi

Le certificate pinning empêche un attaquant de faire un MITM (Man-in-the-Middle)
entre l'app et `api.xcannes.com`, même s'il a installé un certificat root malveillant
sur l'appareil (proxy Charles, mitmproxy, CA d'entreprise, etc.).

## Pins actuels

| Certificat | SHA-256 SPKI |
|-----------|-------------|
| api.xcannes.com (leaf) | `4tgGXpsuri9GgkxfdC0TjqaKfqp76NqBV+uwmYtBk1M=` |
| Let's Encrypt E8 (CA) | `iFvwVyJSxnQdyaUvUERIf+8qk7gRze3612JMwoO3zdU=` |

Certificat actuel : Let's Encrypt (renouvelé régulièrement).

Note : la date d’expiration et/ou la clé publique peuvent changer (renouvellement/rotation).  
Avant toute release, vérifier le certificat en prod et régénérer les pins si nécessaire (commande ci-dessous).

## Installation

### Android

1. Copier `android/network_security_config.xml` dans :
   ```
   android/app/src/main/res/xml/network_security_config.xml
   ```

2. Dans `android/app/src/main/AndroidManifest.xml`, ajouter l'attribut :
   ```xml
   <application
     android:networkSecurityConfig="@xml/network_security_config"
     ...>
   ```

### iOS

1. Ouvrir `ios/XcannesWallet/Info.plist` dans Xcode
2. Merger le contenu de `ios/CertPinning.plist` dans la section `NSAppTransportSecurity`

## Renouvellement

Let's Encrypt renouvelle les certificats tous les 90 jours.
Si la clé publique change (rotation de clé), il faut mettre à jour les pins :

```bash
# Extraire le nouveau pin
echo | openssl s_client -connect api.xcannes.com:443 -servername api.xcannes.com 2>/dev/null \
  | openssl x509 -pubkey -noout \
  | openssl pkey -pubin -outform DER \
  | openssl dgst -sha256 -binary \
  | openssl base64 -A
```

**Important** : Le pin Android a une `expiration="2026-12-01"`. Après cette date,
Android ignore les pins et utilise la validation classique (pas de bricking).
Penser à mettre à jour avant cette date.

## Pourquoi pas de pinning sur la PWA ?

La PWA tourne dans le navigateur. Le navigateur gère sa propre chaîne de certificats
et n'expose pas d'API pour le pinning (le header HPKP a été retiré en 2018).
La protection CSP `connect-src 'self' https://api.xcannes.com` est suffisante côté web.
