# 📋 Scripts de Monitoring Pyth Network

Ce dossier contient 5 scripts de vérification de la pipeline Pyth Network, du backend jusqu'au frontend.

---

## 📂 Scripts disponibles

### Script 1️⃣ : Vérifier l'entrée des données (Hermes API)
**Fichier :** `/scripts/monitoring/1-verifier-entree-donnees-pyth.js`  
**Objectif :** Vérifier que les données arrivent bien de Pyth Network

```bash
cd /root/xcannes-dex
node scripts/monitoring/1-verifier-entree-donnees-pyth.js
```

**Ce qu'il vérifie :**
- ✅ Connexion à l'API Hermes (`https://hermes.pyth.network`)
- ✅ Réception des 41 paires configurées
- ✅ Âge des données (doit être < 5 secondes)
- ✅ Format des données (prix, expo, publishTime)

**Résultat attendu :** `✅ 41/41 paires reçoivent des données`

---

### Script 2️⃣ : Vérifier le stockage Redis
**Fichier :** `/scripts/monitoring/2-verifier-stockage-redis.js`  
**Objectif :** Vérifier que `pythPriceFeed.js` stocke dans Redis

```bash
cd /root/xcannes-dex
node scripts/monitoring/2-verifier-stockage-redis.js
```

**Ce qu'il vérifie :**
- ✅ Connexion Redis active
- ✅ Service PM2 `xcannes-pyth` en ligne
- ✅ Clés `pyth:price:*` présentes (41 paires)
- ✅ Âge des données (doit être < 30 secondes)
- ✅ Structure JSON correcte

**Résultat attendu :** `✅ 41/41 paires stockées dans Redis`

---

### Script 3️⃣ : Vérifier le stockage MongoDB
**Fichier :** `/scripts/monitoring/3-verifier-stockage-mongodb.js`  
**Objectif :** Vérifier l'historique et les candles dans MongoDB

```bash
cd /root/xcannes-dex
node scripts/monitoring/3-verifier-stockage-mongodb.js
```

**Ce qu'il vérifie :**
- ✅ Connexion MongoDB active
- ✅ Collection `pyth_prices` (historique brut)
- ✅ Dernière mise à jour par paire (< 30s)
- ✅ Collections de candles (6 timeframes : 1m, 5m, 15m, 1h, 4h, 1d)
- ✅ Nombre de documents par timeframe

**Résultat attendu :** `✅ 614K+ documents, 41/41 paires, 6 timeframes OK`

---

### Script 4️⃣ : Vérifier l'API REST (backend)
**Fichier :** `/scripts/monitoring/4-verifier-api-rest.js`  
**Objectif :** Tester tous les endpoints de `marketDataAPI.js`

```bash
cd /root/xcannes-dex
node scripts/monitoring/4-verifier-api-rest.js
```

**Ce qu'il vérifie :**
- ✅ Endpoint `/api/v1/forex` (liste 19 paires)
- ✅ Endpoint `/api/v1/commodities` (liste 5 paires)
- ✅ Endpoint `/api/v1/ticker/:symbol` (41 paires)
- ✅ Endpoint `/api/v1/klines/:symbol` (41 paires × 6 timeframes)
- ✅ Performance (temps de réponse < 50ms)

**Résultat attendu :** `✅ 289/289 tests réussis (100%)`

**Voir les détails complets :**
```bash
node scripts/monitoring/4-verifier-api-rest.js > /tmp/test-api-complet.log
cat /tmp/test-api-complet.log
```

---

### Script 5️⃣ : Vérifier le frontend (hook useExternalPrice)
**Fichier :** `/Xcannes-/scripts/5-verifier-frontend.js`  
**Objectif :** Simuler le comportement du hook React

```bash
cd /root/xcannes-dex/Xcannes-
node scripts/5-verifier-frontend.js
```

**Ce qu'il vérifie :**
- ✅ Connexion API REST depuis le frontend
- ✅ Méthode `getForexPrice()` (4 paires)
- ✅ Méthode `getCommodityPrice()` (2 paires)
- ✅ Hook `useExternalPrice` (3 cas d'usage)
- ✅ Méthode `getKlines()` pour charts (3 timeframes)
- ✅ Polling toutes les 5 secondes

**Résultat attendu :** `✅ 14/14 tests réussis (100%)`

---

## 🚀 Lancer tous les scripts en séquence

Pour tester toute la pipeline d'un coup :

```bash
cd /root/xcannes-dex

echo "📋 VÉRIFICATION PIPELINE PYTH NETWORK"
echo "======================================"

echo -e "\n1️⃣ Hermes API..."
node scripts/monitoring/1-verifier-entree-donnees-pyth.js

echo -e "\n2️⃣ Redis..."
node scripts/monitoring/2-verifier-stockage-redis.js

echo -e "\n3️⃣ MongoDB..."
node scripts/monitoring/3-verifier-stockage-mongodb.js

echo -e "\n4️⃣ API REST..."
node scripts/monitoring/4-verifier-api-rest.js | head -50

echo -e "\n5️⃣ Frontend..."
cd Xcannes- && node scripts/5-verifier-frontend.js

echo -e "\n✅ TESTS TERMINÉS"
```

---

## 🛠️ Dépannage

### Erreur : "API inaccessible"
```bash
# Vérifier que les services PM2 tournent
pm2 list

# Redémarrer les services
pm2 restart xcannes-pyth
pm2 restart xcannes-api
```

### Erreur : "Redis connexion échouée"
```bash
# Vérifier Redis
redis-cli ping

# Redémarrer Redis
sudo systemctl restart redis
```

### Erreur : "MongoDB connexion échouée"
```bash
# Vérifier MongoDB
mongosh --eval "db.adminCommand('ping')"

# Redémarrer MongoDB
sudo systemctl restart mongod
```

### Erreur : "Pas de données dans MongoDB"
```bash
# Vérifier que pythPriceFeed.js tourne depuis au moins 1 minute
pm2 info xcannes-pyth

# Voir les logs
pm2 logs xcannes-pyth --lines 20
```

### Erreur : "Données vieilles (> 30s)"
```bash
# Redémarrer le service Pyth
pm2 restart xcannes-pyth

# Attendre 15 secondes puis relancer le script
sleep 15
node scripts/monitoring/1-verifier-entree-donnees-pyth.js
```

---

## 📊 Résultats attendus (système sain)

| Script | Tests | Résultat | Temps |
|--------|-------|----------|-------|
| 1️⃣ Hermes API | 41 paires | ✅ 41/41 | ~2s |
| 2️⃣ Redis | 41 paires | ✅ 41/41 | ~1s |
| 3️⃣ MongoDB | 41 paires + 6 TF | ✅ 100% | ~3s |
| 4️⃣ API REST | 289 endpoints | ✅ 289/289 | ~15s |
| 5️⃣ Frontend | 14 tests | ✅ 14/14 | ~10s |

**Total :** ~31 secondes pour vérifier toute la pipeline

---

## 📖 Documentation complète

Voir `/EXPLICATIONS.md` pour :
- Questions/Réponses sur l'architecture
- Schémas des flux de données
- Détails des résultats de chaque script
- Explication du rôle de Redis vs MongoDB

---

## 🔐 Sécurité

Ces scripts sont **en lecture seule** :
- ❌ Aucune modification de données
- ❌ Aucune suppression
- ❌ Aucun redémarrage de services
- ✅ Seulement des lectures et des tests

---

## 📅 Fréquence recommandée

| Script | Fréquence | Cron |
|--------|-----------|------|
| 1️⃣ Hermes | Toutes les 5 min | `*/5 * * * *` |
| 2️⃣ Redis | Toutes les 5 min | `*/5 * * * *` |
| 3️⃣ MongoDB | Toutes les 15 min | `*/15 * * * *` |
| 4️⃣ API REST | Toutes les 30 min | `*/30 * * * *` |
| 5️⃣ Frontend | Toutes les heures | `0 * * * *` |

**Exemple cron pour script 1 :**
```bash
crontab -e
# Ajouter :
*/5 * * * * cd /root/xcannes-dex && node scripts/monitoring/1-verifier-entree-donnees-pyth.js >> /var/log/pyth-monitoring.log 2>&1
```

---

## 🎯 Prochaines améliorations possibles

- [ ] Envoyer des alertes Slack/Discord en cas d'erreur
- [ ] Créer un dashboard de monitoring (Grafana)
- [ ] Logger les résultats dans MongoDB
- [ ] Créer un script de test end-to-end automatique
- [ ] Ajouter des tests de charge (k6, Artillery)

---

**✅ Tous les scripts sont prêts à l'emploi !**
