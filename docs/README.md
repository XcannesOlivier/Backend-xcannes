# Documentation — XCANNES DEX

> **Statut** : note (index secondaire). Point d’entrée unique : `../INDEX.md`.

Ce dossier contient de la documentation technique. Tout n’a pas le même niveau de “stabilité” : certains fichiers sont des audits/notes datés.

## À lire en premier (référence “stable”)

- `../documentation.md` : référence “stable” backend (setup, env, run, ops)
- `docs/DEPLOYMENT_SYNC.md` : architecture de prod + synchro frontend (Vercel) / backend (VPS)
- `docs/RESTART_GUIDE.md` : redémarrages PM2 + dépannage rapide
- `docs/FAWAZ_SYSTEM.md` : circuit complet des taux de change (collecte → MongoDB → API → proxy)
- `docs/WALLET_FEATURES.md` : résumé des fonctionnalités (taxonomie)

## Audits / notes (datés, parfois prescriptifs)

- `docs/AUDIT_MOONPAY_SESSION_AUTH.md` : audit MoonPay (session auth) et recommandations
- [Checklist juridique](CHECKLIST_JURIDIQUE.md) — validations préalables à l’ouverture commerciale et maintenance des textes i18n

## Dossier_wallet (cartographie / specs internes)

`docs/Dossier_wallet/` regroupe des documents de travail (glossaire, mental model, inventaires, status). Ils sont utiles pour naviguer, mais peuvent contenir des sections obsolètes par rapport au code actuel. Point d’entrée : `docs/Dossier_wallet/README.md`.

## Autres docs dans le repo

- `screen_audit/` : audit UI/UX par écran (point d’entrée : `screen_audit/README.md`)
- `xcannes-wallet-native/README.md` : README app mobile (React Native)
- `xcannes-wallet-native/security/README.md` : certificate pinning (app native)
