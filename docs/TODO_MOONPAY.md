# TODO MoonPay — Plan de finalisation (Buy + Sell)

Date: 2026-03-25  
Objectif: Buy + Sell via widget MoonPay, sans casser le cœur “replay XRPL = source of truth”.

## Principes (non négociables)
- Solde wallet = XRPL (replay). MoonPay n’est pas la vérité du solde.
- Webhooks MoonPay = statut/support/ops (info), pas comptabilité.
- Changements petits, testables, rollback faciles (feature flags/env).

---

## Phase 0 — Sécurité de déploiement
- [ ] Définir les critères “OK prod” (acceptance):
  - [ ] L’iframe MoonPay s’affiche en prod (pas d’erreurs CSP).
  - [ ] Un BUY MoonPay apparaît dans le relevé (statement) via détection on-chain.
  - [ ] Un SELL MoonPay affiche un statut fiable (pending/completed/failed) côté UI.
  - [ ] Webhooks idempotents (doublons sans crash).
- [x] Ajouter un flag d’activation par bloc (env):
  - [x] `MOONPAY_UI_ENABLED=true|false`
  - [x] `MOONPAY_STATEMENT_TAG_FALLBACK=true|false`
  - [x] `MOONPAY_SELL_STATUS_ENABLED=true|false`
  - Implémentation:
    - Flags centralisés: `Xcannes-/src/utils/featureFlags.js`
    - UI gated (pas de “code mort” / chemins inaccessibles):
      - Bouton “Funds” désactivé + tooltip si off
      - Navigation `cash` bloquée (toast) si off
      - Activation “Buy via MoonPay” bloquée si off
      - Cash modal affiche un état “désactivé” si ouvert malgré tout
    - Exposition au bundle Next: `Xcannes-/next.config.js` (`env: { MOONPAY_* }`)
  - Config / exemples mis à jour:
    - `.env.example` (flags)
    - `Xcannes-/.env.local.example` (flags)
    - `ecosystem.config.js` + `ecosystem.dev.config.js` (flags front)
  - Vercel:
    - Ajouter `MOONPAY_UI_ENABLED=true` dans les env vars **du projet** (pas team shared), puis redeploy.

---

## Phase 1 — Débloquer l’UI (CSP)
- [x] Ajouter `frame-src` pour MoonPay dans la CSP Next.
  - Implémentation actuelle: header `Content-Security-Policy` via `Xcannes-/next.config.js` (pas via middleware).
  - Valeur: `frame-src 'self' https://moonpay.com https://*.moonpay.com`
  - Condition: appliqué quand `MOONPAY_UI_ENABLED=true`
  - Note: `xcannes.com` redirige vers `www.xcannes.com` → vérifier les headers sur `www`.
- [x] Vérifier en environnement prod-like:
  - [x] Ouverture widget BUY
  - [x] Ouverture widget SELL
  - [x] Aucun blocage CSP “Refused to frame …” dans la console
- [x] Fix endpoint fiat-currencies (blocage UI “Internal server error”):
  - `moonpay-service`:
    - Base URL API corrigée: `https://api.moonpay.com` (sandbox/prod via clés), override possible `MOONPAY_API_BASE_URL`
    - `GET /v3/currencies?type=fiat` appelé **sans** headers d’auth (endpoint public) pour éviter les 400
  - Validation:
    - `curl -sS https://moonpay.xcannes.com/api/fiat-currencies | head` → 200
    - `curl -sS https://www.xcannes.com/api/moonpay/fiat-currencies | head` → 200
  - Note RLUSD:
    - MoonPay utilise des codes “par réseau”. Pour livrer RLUSD sur XRPL, utiliser `currencyCode=rlusd_xrp` (et pas `rlusd` qui pointe vers Ethereum).

---

## Phase 2 — BUY: affichage correct dans le relevé (replay XRPL)
Constat: fallback `destinationTag` MoonPay ne ressort pas dans le statement aujourd’hui (tx sans memo ignorées).
- [x] Corriger le replay pour émettre un mouvement MoonPay BUY même si la tx n’a pas de memo XCANNES, dès lors que:
  - [x] paiement RLUSD entrant
  - [x] `destinationTag === MOONPAY_TAG_RLUSD`
  - Implémentation (derrière flag `MOONPAY_STATEMENT_TAG_FALLBACK=true`):
    - `services/routes/walletReplayHelpers.js`: marque `moonpayTag` uniquement si flag ON.
    - `services/walletOnchainReplay.js`: émet `MOONPAY_BUY` même quand il n’y a aucun memo XCANNES.
- [x] Éviter le double-compte entre:
  - [x] mouvements “replay” (MoonPay BUY)
  - [x] mouvements “external RLUSD” (skip MoonPay tag uniquement si flag ON)
- [x] Tests:
  - [x] test unitaire: tx `moonpayTag` + pas de memos => mouvement `MOONPAY_BUY` visible (`tests/walletOnchainReplay.test.js`)
  - [x] test non-régression: tx sans tag + pas de memos => aucun mouvement MoonPay

---

## Phase 3 — moonpay-service “prod-grade” (infra + données)
- [ ] `trust proxy` dans `moonpay-service` (derrière Caddy) pour IP/rate-limit/logs corrects.
- [ ] MongoDB:
  - [ ] Forcer une DB explicite (URI avec `/xcannes...` ou option `dbName`) pour éviter d’écrire dans `test`.
- [ ] Webhooks:
  - [ ] Idempotence stricte (dédoublonnage `eventId` + upsert transaction).
  - [ ] Stocker seulement un payload “sanitisé” (pas de PII inutile).
  - [ ] Compléter `WebhookLog` avec `ipAddress` + headers minimalement utiles (sans secrets).
- [ ] Monitoring minimal:
  - [ ] `/health` OK
  - [ ] log error rate (pm2 + fichiers)

---

## Phase 4 — SELL via widget: statut UX fiable (sans impacter le solde)
But: le sell n’est pas “replay-only” (payout fiat off-chain), donc on affiche un statut “informationnel”.
- [ ] Définir une corrélation entre:
  - [ ] action utilisateur (sell lancé)
  - [ ] transaction MoonPay (id)
  - [ ] webhooks (created/updated)
- [ ] UI:
  - [ ] Afficher: “en cours” → “terminé/échoué”
  - [ ] Option: rafraîchir via endpoint `GET /api/moonpay/transactions/:walletAddress?type=sell&limit=...`
- [ ] Sécurité endpoint:
  - [ ] Décider: public (sanitisé) vs admin-only vs supprimé.
  - [ ] Si public: ne renvoyer que des champs non sensibles (pas de `rawData`).

---

## Phase 5 — Bascule sandbox → production
- [ ] Checklist env vars (VPS + Vercel):
  - [ ] `MOONPAY_ENVIRONMENT=production`
  - [ ] `MOONPAY_API_KEY` / `MOONPAY_SECRET_KEY`
  - [ ] `MOONPAY_WEBHOOK_SECRET`
  - [ ] `MOONPAY_ADMIN_TOKEN`
  - [ ] `NEXT_PUBLIC_APP_URL=https://www.xcannes.com`
  - [ ] `MOONPAY_SERVICE_URL=https://moonpay.xcannes.com`
  - [ ] `MOONPAY_TAG_RLUSD` / `MOONPAY_TAG_XRP` (cohérents front+back)
- [ ] Mettre à jour le CSP prod (domaines exacts MoonPay prod).
- [ ] Vérifier webhooks prod (signature + réception + statut).

---

## Questions à trancher (avant Phase 4)
- [ ] SELL: on veut un statut “minimum” (pending/completed/failed) ou un vrai historique détaillé ?
- [ ] Exposition `/transactions/*`: utilisateur (sanitisé) ou ops (admin-only) ?
- [ ] On accepte que l’historique principal affiché reste XRPL, et que MoonPay ne sert qu’au statut/support ?

---
## Commandes utiles (VPS)
- `pm2 restart moonpay-service --update-env`
- `curl -sS https://moonpay.xcannes.com/health`
