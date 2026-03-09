# Wallet Xcannes — Architecture Backend

> Comment le serveur gère le wallet, sans jargon.

---

## Principe fondamental

Le backend est un **lecteur de blockchain** et un **relais de signature**. Il ne décide de rien, il ne stocke rien de critique. Toute la vérité est on-chain (sur la blockchain XRPL).

- Le seed (clé secrète) **ne quitte jamais le téléphone**
- Le serveur ne voit que l'adresse publique
- Chaque requête relit la blockchain pour reconstituer l'état du wallet

---

## Ce qui est stocké où

| Donnée | Où c'est stocké |
|--------|-----------------|
| Seed / clé privée | **Jamais sur le serveur** — uniquement sur le téléphone |
| Nom du wallet | Blockchain (mémo `wallet_label`) |
| Lignes de devises (EUR, USD…) | Blockchain (mémo `currency_line`) |
| Conversions entre devises | Blockchain (mémo `conversion`) |
| Paiements envoyés/reçus | Blockchain (transactions XRPL) |
| Adresses actives + date d'activité | MongoDB (purgé après 48h d'inactivité) |

---

## Les routes (ce que le frontend appelle)

### Routes wallet principales

| Méthode | Endpoint | Ce que ça fait |
|---------|----------|----------------|
| GET | `/wallet/balance` | Retourne le solde XRP + RLUSD, la réserve réseau, le disponible, et une alerte si le XRP est bas |
| GET | `/wallet/label` | Retourne le nom du wallet (lu depuis les mémos de la blockchain) |
| GET | `/wallet/statement` | Retourne le relevé de compte, paginé et filtrable par devise |
| GET | `/wallet/currency-lines` | Retourne la liste des lignes de devises avec les montants RLUSD alloués |
| POST | `/wallet/currency-lines` | Crée ou met à jour une ligne de devise |
| POST | `/wallet/convert` | Convertit d'une devise vers une autre (vérifie les conditions avant) |

### Routes relay (connexion desktop ↔ mobile)

| Méthode | Endpoint | Ce que ça fait |
|---------|----------|----------------|
| POST | `/wallet-relay/challenge` | Le desktop crée un challenge → affiché en QR code |
| GET | `/wallet-relay/challenge/:id` | Le mobile récupère le contenu du challenge scanné |
| POST | `/wallet-relay/connect` | Le mobile prouve qu'il est propriétaire du wallet (signature) |
| POST | `/wallet-relay/submit` | Le mobile envoie une transaction déjà signée (via challenge) |
| POST | `/wallet-relay/submit-blob` | Soumission directe d'une transaction signée (mode PWA, sans challenge) |
| GET | `/wallet-relay/status/:id` | Le desktop vérifie l'état du challenge (en attente, signé, expiré) |
| GET | `/wallet-relay/ping` | Test de connectivité |

---

## Comment ça marche — flux par flux

### 1. Connexion desktop ↔ mobile (relay QR)

```
Desktop                    Serveur                     Mobile
   │                          │                           │
   ├─ POST /challenge ───────►│                           │
   │◄── QR code (challenge) ──┤                           │
   │                          │                           │
   │     (affiche le QR)      │    (scanne le QR)         │
   │                          │◄── GET /challenge/:id ────┤
   │                          ├── données du challenge ──►│
   │                          │                           │
   │                          │◄── POST /connect ─────────┤
   │                          │    (adresse + signature)   │
   │                          │                           │
   ├─ GET /status/:id ───────►│                           │
   │◄── status: "signed" ─────┤                           │
   │                          │                           │
   │  (wallet connecté !)     │                           │
```

**Aucune clé privée ne transite.** Le mobile signe le challenge localement et n'envoie que la signature.

### 2. Consultation du solde

```
Frontend ──► GET /wallet/balance?address=rXXX
                    │
                    ▼
            Interroge XRPL :
            - account_info (solde XRP)
            - account_lines (solde RLUSD)
                    │
                    ▼
            Calcule : réserve, disponible, alerte
                    │
                    ▼
            Retourne au frontend
```

### 3. Lignes de devises (multi-devises)

```
Frontend ──► GET /wallet/currency-lines?address=rXXX
                    │
                    ▼
            Collecte les transactions XRPL avec mémos XCANNES
                    │
                    ▼
            Rejoue chronologiquement :
            - mémo "currency_line" → crée la ligne EUR
            - mémo "currency_line" → crée la ligne USD
            - mémo "conversion"   → déplace du RLUSD d'une ligne à l'autre
            - etc.
                    │
                    ▼
            Vérifie l'invariant : total alloué ≤ solde RLUSD réel
                    │
                    ▼
            Retourne la liste des lignes avec leurs soldes
```

### 4. Envoi d'un paiement

```
Frontend (prépare la tx) ──► Mobile (signe avec Face ID)
                                      │
                                      ▼
                              POST /wallet-relay/submit
                              (tx_blob signé)
                                      │
                                      ▼
                              Serveur soumet au XRPL
                                      │
                                      ▼
                              Transaction confirmée sur la blockchain
```

Le serveur ne fait que **transmettre** la transaction déjà signée. Il ne peut pas la modifier.

### 5. Conversion entre devises

```
Frontend ──► POST /wallet/convert
             { address, from: "EUR", to: "USD", amountRlusd: 50 }
                    │
                    ▼
            Vérifie :
            - adresse valide
            - devise source a assez de fonds
            - devise cible existe
                    │
                    ▼
            Valide → le frontend inscrit la conversion
            sur la blockchain via un mémo "conversion"
```

### 6. Relevé de compte (statement)

```
Frontend ──► GET /wallet/statement?address=rXXX&currencyCode=EUR
                    │
                    ▼
            Collecte l'historique XRPL (paginé)
                    │
                    ▼
            Rejoue les mémos → reconstitue les mouvements
                    │
                    ▼
            Génère le relevé :
            - date, description, débit/crédit, solde courant
            - catégorie (envoi, réception, conversion, MoonPay…)
                    │
                    ▼
            Retourne au frontend (affiché comme un relevé bancaire)
```

---

## Les fichiers et ce qu'ils font

### Couche 1 — Connexion blockchain

| Fichier | Rôle |
|---------|------|
| `services/xrplClient.js` | Connexion WebSocket au réseau XRPL |
| `services/xrplPayments.js` | Lit et comprend les transactions XRPL (direction, montant, devise) |

### Couche 2 — Logique métier

| Fichier | Rôle |
|---------|------|
| `services/walletOnchainReplay.js` | Moteur de replay : relit les mémos XCANNES et reconstitue l'état du wallet |
| `services/walletCurrencyLines.js` | Extrait le solde RLUSD et calcule le résumé des lignes de devises |
| `services/walletStatement.js` | Transforme les mouvements bruts en relevé bancaire lisible |

### Couche 3 — Orchestration et helpers

| Fichier | Rôle |
|---------|------|
| `services/routes/walletReplayHelpers.js` | Orchestre la collecte, la pagination et le replay complet |
| `services/routes/walletHelpers.js` | Module façade qui ré-exporte toutes les fonctions depuis un seul point |
| `services/routes/walletDbHelpers.js` | MongoDB : suivi des adresses actives, purge après 48h |
| `services/routes/walletConstants.js` | Toutes les constantes (réseau XRPL, issuer RLUSD, limites, TTL…) |
| `services/routes/walletRateLimiters.js` | Protection anti-abus : limite les requêtes par IP |

### Couche 4 — Routes Express

| Fichier | Rôle |
|---------|------|
| `services/routes/walletRoutes.js` | Routes : balance, label, statement |
| `services/routes/convertRoutes.js` | Route : conversion entre devises |
| `services/routes/currencyLinesRoutes.js` | Routes : consultation et modification des lignes de devises |
| `services/walletRelay/walletRelayRouter.js` | Routes : relay desktop ↔ mobile (challenges QR) |

---

## Protections

| Protection | Détail |
|------------|--------|
| Rate limiting | 30 req/min pour balance, 60 req/min pour currency-lines (par IP) |
| Validation d'adresse | Vérifie le format XRPL (commence par `r`, longueur ≥ 25) |
| Vérification de signature | Chaque transaction soumise est vérifiée cryptographiquement |
| Invariant financier | Le total alloué ne peut jamais dépasser le solde RLUSD réel on-chain |
| Purge automatique | Les adresses inactives sont supprimées de MongoDB après 48h |
| Challenges TTL | Les challenges relay expirent après 5 minutes |

---

## Les types de mémos XCANNES

Chaque opération du wallet est inscrite sur la blockchain via un mémo attaché à une transaction XRPL :

| Type de mémo | Ce qu'il enregistre |
|--------------|---------------------|
| `wallet_label` | Le nom donné au wallet |
| `currency_line` | L'activation ou la modification d'une ligne de devise |
| `conversion` | Un transfert de RLUSD d'une ligne vers une autre |
| `payreq` | Un paiement entrant ou sortant |
| `allocation_adjust` | Un ajustement manuel des allocations entre devises |
| `moonpay` | Un achat ou une vente via MoonPay |

Ces mémos sont validés selon un schéma strict (`utils/xcannesMemoSchemas.js`) pour éviter toute donnée corrompue.

---

## Schéma global

```
┌─────────────┐     ┌─────────────┐     ┌──────────────────┐
│   Mobile    │     │   Desktop   │     │   XRPL Ledger    │
│  (clé privée│     │ (navigateur)│     │  (blockchain)    │
│   Face ID)  │     │             │     │                  │
└──────┬──────┘     └──────┬──────┘     └────────┬─────────┘
       │                   │                     │
       │   QR scan/sign    │   API calls         │  WebSocket
       │                   │                     │
       └───────┬───────────┘                     │
               │                                 │
        ┌──────▼──────┐                          │
        │   Serveur   │◄────────────────────────►│
        │  (Express)  │   lit les transactions   │
        │             │   soumet les tx signées  │
        │  MongoDB    │                          │
        │  (adresses  │                          │
        │   actives)  │                          │
        └─────────────┘
```
