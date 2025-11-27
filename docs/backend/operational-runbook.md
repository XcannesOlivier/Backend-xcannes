# XCANNES DEX – Opérations & Améliorations (PDF Codex Session, 24 novembre 2025)

Ce document récapitule toutes les actions réalisées durant la session Codex afin de fiabiliser l’infrastructure XRPL et le front DEX. Les modifications couvrent la pile backend, l’observabilité et la protection des utilisateurs.

---

## 1. Nettoyage des carnets (Orderbook Integrity)

| Thème | Détails de l’action | Fichiers touchés |
|-------|---------------------|------------------|
| Filtrage XRPL | Suppression des offres dont prix/montant ne sont pas positifs/finis ; logs `[OrderbookFilter]` pour diagnostics. | `utils/xrplHelpers.js` |
| Carnets croisés | Suppression des bids ≥ best ask, log d’alerte | `utils/xrplHelpers.js` |
| Publication | Chaque snapshot en cache inclut `source`, `origin`, `stale`, `staleSince` | `services/orderbookReader.js`, `services/websocketEnhanced.js` |

**Résultat :** le front ne reçoit plus d’ordre incohérent et les anomalies sont visibles dans les logs.

---

## 2. Multi‑Source Orderbook XRPL

| Thème | Détails | Fichiers |
|-------|---------|---------|
| Pool XRPL | Connexions WebSocket par endpoint, réutilisées et surveillées | `services/xrplClient.js` |
| Requêtes parallèles | `fetchOrderbook` lance plusieurs `book_offers` en concurrence, retient la plus rapide | `utils/xrplHelpers.js` |
| Course à la latence | Logging `[OrderbookMultiSource]` : durée, source gagnante, fallback | `utils/xrplHelpers.js` |
| Paramétrage | `XRPL_ORDERBOOK_MULTI_SOURCE`, `XRPL_ORDERBOOK_MAX_SOURCES` | `.env`, docs |

**Résultat :** bascule automatique vers l’endpoint XRPL le plus rapide avec observation de la performance.

---

## 3. Gestion du Staleness (Absence de MAJ)

| Thème | Action | Détails |
|-------|--------|---------|
| Détection | `ORDERBOOK_STALE_THRESHOLD_MS` (défaut = 2× intervalle de lecture) | `.env`, `services/orderbookReader.js` |
| Marquage | Snapshot marqué `stale`, `staleSince`, `staleReason`, `lastFreshTimestamp` après dépassement de seuil | `services/orderbookReader.js` |
| Remise à zéro | log `[Orderbook] … fraîche de nouveau` lors de la première MAJ valide après un état stale | `services/orderbookReader.js` |
| Propagation | Champs `stale` fournis dans Redis, WebSocket et fallback Mongo | `services/orderbookReader.js`, `services/websocketEnhanced.js` |
| Observabilité | `/status` expose `staleCount`, `stalePairs[]` (âge, raison, source) | `services/websocketEnhanced.js` |

**Résultat :** monitoring et front-end peuvent identifier les carnets obsolètes et agir.

---

## 4. Observabilité & Résilience Runtime

| Fonctionnalité | Description | Fichiers |
|----------------|-------------|---------|
| Logs XRPL | `XRPL_LATENCY` inclut `url`, `command`, `durationMs`, `attempt` | `services/xrplClient.js` |
| Logs cache | `CACHE_LATENCY` pour Redis/mémoire lors de `getJSON`, `setJSON`, `publish` | `utils/cacheClient.js` (existant, réutilisé) |
| Statut WebSocket | `/status` renvoie clients, abonnements, reconnects Redis, XRPL, détail orderbooks | `services/websocketEnhanced.js` |
| Broadcast statut | Messages `stream_status` (connecté, déconnecté, erreur, reconnecté) envoyés à tous les sockets | `services/websocketEnhanced.js` |
| Heartbeat | Ping/pong + `isAlive` pour nettoyer les clients zombies | `services/websocketEnhanced.js` |
| Journaux WS | `WS_STATS` JSON minutely (clients, subscriptions, fallback, XRPL counts) | `services/websocketEnhanced.js` |

---

## 5. Cache & Fallback

| Cas | Comportement | Fichiers |
|-----|--------------|----------|
| Redis down | Fallback mémoire avec TTL, logs dégradés | `utils/cacheClient.js` |
| XRPL rate-limit | Fallback Mongo (`fallback:true`, `stale:true`, `staleReason`) | `services/websocketEnhanced.js` |
| OrderbookReader | TTL alignés (`ORDERBOOK_STALE_TTL`), publie `emittedAt`, `origin` | `services/orderbookReader.js` |

---

## 6. Changements d’Environnement & Config

- Nouvelles variables d’environnement documentées :
  - `XRPL_ORDERBOOK_MULTI_SOURCE`, `XRPL_ORDERBOOK_MAX_SOURCES`
  - `ORDERBOOK_STALE_THRESHOLD_MS`, `ORDERBOOK_UPDATE_INTERVAL_MS`
  - Paramètres XRPL request (interval/backoff) déjà présents mais rappelés.
- `ecosystem.config.js` / `.env.example` : mise à jour pour refléter les dépendances (Redis, Stripe, XUMM, FRONTEND_URL).
- `package.json`: ajout Stripe & xumm-sdk (nécessaires à l’API server déjà existante).

---

## 7. Rappels Tests & TODO Front

1. Vérifier en staging / production :
   - `/status` → `orderbooks.staleCount` reste à 0 en conditions nominales.
   - Journaux `[OrderbookMultiSource]`, `XRPL_LATENCY`, `WS_STATS`.
2. Adapter le front
   - Bloquer l’affichage ou banner “données périmées” quand `stale: true`.
   - Montrer `staleReason` (ex : `fetch_failed`, `xrpl_fallback`).
3. Ajuster seuils selon charge réelle :
   - `ORDERBOOK_STALE_THRESHOLD_MS`
   - `ORDERBOOK_UPDATE_INTERVAL_MS` (si changement du cycle de lecture).

---

## 8. Cartographie des Fichiers Modifiés

- `services/orderbookReader.js`
- `utils/xrplHelpers.js`
- `services/xrplClient.js`
- `services/websocketEnhanced.js`
- `.env.example`, `ecosystem.config.js`, `config/settings.json`
- `package.json`

(D’autres fichiers peuvent afficher des modifications héritées de la base de code initiale ; seuls ceux listés sont impactés par cette session.)

---

## 9. Conduite à Tenir – Production

1. **Déployer** les services API & WebSocket (tailwind/PM2) après build (`npm run build`, si script ajouté).
2. **Vérifier** les journaux `OrderbookMultiSource` et `WS_STATS` dans les 15 minutes post déploiement.
3. **Mettre à jour** le front pour respecter le champ `stale`.
4. **Ajouter** une surveillance (Elastic/Kibana, Grafana) sur l’endpoint `/status` ou les logs JSON.

---

## 10. Changements Non Traités

- Pas de mise en place automatique d’un collecteur (Filebeat/Loki) – dépend de votre stack.
- Pas de tests automatisés ajoutés (dépôt sans harness). Des tests manuels recommandés.
- Observabilité front laissée au backlog (affichage des états stale/réactivation).

---

## 11. Annexes

- **Variables ENV clés**
  ```ini
  XRPL_ORDERBOOK_MULTI_SOURCE=true
  XRPL_ORDERBOOK_MAX_SOURCES=2
  ORDERBOOK_STALE_THRESHOLD_MS=60000
  XRPL_REQUEST_INTERVAL_MS=250
  XRPL_REQUEST_MAX_RETRIES=3
  XRPL_REQUEST_BACKOFF_MS=500
  XRPL_REQUEST_MAX_BACKOFF_MS=5000
  ```

- **Log types à surveiller**
  - `[OrderbookFilter]` (données invalides, carnet croisé)
  - `[OrderbookMultiSource]` (sélection ou fallback)
  - `[Orderbook] … marqué stale` / `fraîche de nouveau`
  - `XRPL_LATENCY` (latence par endpoint)
  - `CACHE_LATENCY` (performance Redis/mémoire)
  - `WS_STATS` (métriques WebSocket) |
    `stream_status` (XRPL connect/disconnect)

---

**Résumé:** la plateforme XCANNES DEX dispose désormais d’un fetch multi‑source résilient, d’une synchronisation orderbook fiable, et d’une télémétrie complète pour détecter tout problème de latence ou de rafraîchissement. Le tout est prêt pour une exploitation en production, sous réserve d’activer les tableaux de bord et d’adapter le front à la signalisation `stale`.

