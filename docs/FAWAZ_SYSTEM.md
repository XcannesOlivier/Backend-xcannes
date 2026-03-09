# Système Fawaz — Parcours complet des taux de change

Comment les taux de change entre devises classiques (EUR, GBP, JPY…) sont récupérés, stockés et servis aux utilisateurs.

---

## Le parcours en un schéma

```
API Fawaz (internet)
       │
       │  HTTPS toutes les 12h
       ▼
fawazForexFeed.js          ← collecte les taux USD/XXX
       │
       │  upsert (1 doc par paire/jour)
       ▼
MongoDB (mongo_fawaz_prices_eod)
       │
       │  findOne (dernier taux)
       ▼
marketDataAPI.js (port 3003)   ← transforme et sert les données
       │
       │  proxy transparent
       ▼
apiServer.js (port 3001)       ← porte d'entrée unique du backend
       │
       │  HTTP GET
       ▼
xcannesApi.js (navigateur)     ← appelle le backend, met en cache 12h
       │
       │  getFxRate() / getFxCurrencies()
       ▼
Composants wallet              ← affichent les taux à l'utilisateur
```

---

## Étape 1 — Collecte (fawazForexFeed.js)

Au démarrage, le service récupère la liste des devises sur l'API gratuite de Fawaz Ahmed, puis filtre pour ne garder que les vraies monnaies de pays (~100+ paires USD/XXX).

Ensuite, une seule requête HTTP récupère tous les taux (1 USD = combien en EUR, GBP, JPY…). Chaque taux est enregistré dans MongoDB avec la date du jour. Si le taux existe déjà pour cette date, il est mis à jour (pas de doublon).

Le service recommence toutes les 12 heures.

**Fichiers impliqués :**
- `services/fawazForexFeed.js` — le collecteur
- `utils/fawazExcludedCurrencies.js` — liste des devises à ignorer (retirées ou crypto)

**Sécurité :**
- HTTPS (connexion chiffrée)
- URL de secours si le serveur principal ne répond pas
- Timeout de 5 secondes par requête

---

## Étape 2 — Stockage (MongoDB)

Les taux sont stockés dans la collection `mongo_fawaz_prices_eod` de la base `xcannes_dex`.

**Un document ressemble à :**
```json
{
  "symbol": "USD/EUR",
  "base": "USD",
  "quote": "EUR",
  "price": 0.92,
  "date": "2026-03-09",
  "source": "fawazahmed0/exchange-api"
}
```

**Règles de stockage :**
- Un seul document par paire et par jour (index unique sur `symbol + date`)
- Les documents de plus de 7 jours sont supprimés automatiquement (TTL)
- Seul le dernier taux est utilisé, le reste sert de marge de sécurité

**Connexion à MongoDB :** `utils/mongoClient.js` — un seul objet partagé par tous les services, avec reconnexion automatique (5 tentatives) et arrêt propre.

---

## Étape 3 — Service des données (marketDataAPI.js)

Ce fichier lit les taux en base et les expose via 2 routes HTTP :

### `/api/v1/fx/currencies`
Renvoie la liste des devises disponibles (EUR, GBP, JPY…). Résultat mis en cache 1h côté serveur.

### `/api/v1/fx/rate?base=EUR&quote=JPY`
Renvoie le dernier taux pour une paire. Trois cas :

| Demande | Calcul |
|---|---|
| USD/EUR | Taux direct depuis la base |
| EUR/USD | Inverse du taux USD/EUR (1 ÷ prix) |
| EUR/JPY | Calcul croisé : USD/JPY ÷ USD/EUR |

Seules les paires USD/XXX sont stockées, mais toute combinaison peut être calculée.

---

## Étape 4 — Proxy (apiServer.js)

Le frontend ne parle jamais directement à `marketDataAPI.js`. Tout passe par `apiServer.js` (port 3001) qui redirige les requêtes `/api/v1/*` vers le port 3003.

**Protections ajoutées :**
- Timeout de 8 secondes
- 1 retry automatique en cas d'erreur serveur
- Circuit breaker : si `marketDataAPI.js` échoue 5 fois de suite, les requêtes sont bloquées pendant 30 secondes pour le laisser récupérer
- Filtrage CORS (seul le frontend autorisé peut appeler)

---

## Étape 5 — Frontend (xcannesApi.js → composants wallet)

Le fichier `xcannesApi.js` est le seul point de contact entre le frontend et le backend. Il expose :

- `getFxRate(base, quote)` — récupère un taux, cache 12h dans le navigateur
- `getFxCurrencies()` — récupère la liste des devises, cache 1h

**Qui appelle ces fonctions :**

| Composant | Pourquoi |
|---|---|
| `useRlusdPerUnitRates.js` | Calculer la valeur USD de chaque devise du portefeuille |
| `useSwapConversion.js` | Convertir entre devises lors d'un swap |
| `WalletDashboardReceiveModal.jsx` | Afficher la contre-valeur lors d'une réception |
| `WalletCurrencySelector.jsx` | Afficher la liste des devises disponibles |
| `useDemoRates.js` | Mêmes taux pour le wallet de démonstration |

---

## Résumé des caches

| Couche | Quoi | Durée |
|---|---|---|
| Navigateur (LRU) | Taux par paire | 12h |
| Navigateur (LRU) | Liste des devises | 1h |
| Backend (mémoire) | Liste des devises | 1h |
| MongoDB (TTL) | Documents complets | 7 jours |

Le navigateur fait le gros du travail : un utilisateur ne génère qu'un seul appel serveur par paire toutes les 12h.

---

## Fichiers impliqués (résumé)

| Fichier | Rôle |
|---|---|
| `services/fawazForexFeed.js` | Collecte les taux depuis l'API Fawaz |
| `utils/fawazExcludedCurrencies.js` | Filtre des devises à ignorer |
| `utils/mongoClient.js` | Connexion partagée à MongoDB |
| `services/marketDataAPI.js` | Lit et sert les taux (port 3003) |
| `services/apiServer.js` | Proxy d'entrée unique (port 3001) |
| `Xcannes-/src/lib/xcannesApi.js` | Client API côté frontend |
