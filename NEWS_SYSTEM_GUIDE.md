# 📰 Guide du Système de News Xcannes

## Architecture du Système

```
┌─────────────────────┐
│   189 Flux RSS      │ (Monde entier, multi-langues)
│   Globaux           │
└──────────┬──────────┘
           │
           │ Récupération toutes les 30 min
           │ (Traitement par lots de 20)
           ▼
┌─────────────────────┐
│  news-feed Service  │ (PM2 Process ID: 9)
│  (Node.js)          │
└──────────┬──────────┘
           │
           │ Stockage avec TTL 3 jours
           ▼
┌─────────────────────┐
│  MongoDB            │
│  Collection:        │
│  news_articles      │
│  - 2,806 articles   │
│  - Index: URL       │
│  - Index: language  │
└──────────┬──────────┘
           │
           │ GET /news?locale=XX&limit=NN
           ▼
┌─────────────────────┐
│  API REST           │ (Port 3001)
│  /news endpoint     │
└──────────┬──────────┘
           │
           │ fetch() toutes les 5 min
           ▼
┌─────────────────────┐
│  Frontend Next.js   │ (Port 2500)
│  NewsFeed.jsx       │
│  Auto-scroll        │
└─────────────────────┘
```

## 🔧 Backend : Service de Récupération

### Fichier : `/root/xcannes-dex/services/newsFeedService.js`

#### Configuration :
```javascript
const COLLECTION_NAME = 'news_articles';      // Collection MongoDB
const MAX_ARTICLES_PER_FEED = 20;            // Articles max par flux
const BATCH_SIZE = 20;                        // Flux en parallèle
const DELAY_BETWEEN_BATCHES = 2000;          // 2 secondes entre lots
```

#### Fonctionnalités :
- ✅ 189 flux RSS de pays du monde entier
- ✅ Traitement par lots (20 flux en parallèle)
- ✅ Délai anti-rate-limiting (2 secondes entre lots)
- ✅ Détection de doublons (index unique sur URL)
- ✅ TTL automatique (3 jours)
- ✅ Métadonnées : source, pays, langue, catégories
- ✅ Cycle automatique toutes les 30 minutes

#### Langues supportées :
```javascript
const LANGUAGE_MAP = {
  'en': 'English',     // 773 articles
  'fr': 'French',      // 304 articles
  'es': 'Spanish',     // 299 articles
  'ar': 'Arabic',      // 144 articles
  'ru': 'Russian',     // 100 articles
  'pt': 'Portuguese',  // 78 articles
  'de': 'German',      // 60 articles
  // ... 25+ langues au total
};
```

#### Gestion PM2 :
```bash
# Démarrer le service
pm2 start services/newsFeedService.js --name news-feed

# Voir les logs
pm2 logs news-feed

# Redémarrer
pm2 restart news-feed

# Stopper
pm2 stop news-feed
```

## 🌐 API REST Endpoint

### Fichier : `/root/xcannes-dex/services/apiServer.js`

#### Endpoint : `GET /news`

**Paramètres :**
- `locale` (string, optionnel) : Code i18n (en, fr, es, etc.) - Par défaut: `en`
- `limit` (number, optionnel) : Nombre d'articles - Par défaut: `20`, Max: `100`

**Exemples :**
```bash
# Articles en anglais (par défaut)
curl http://localhost:3001/news

# Articles en français (20 max)
curl http://localhost:3001/news?locale=fr&limit=20

# Articles en espagnol (50 max)
curl http://localhost:3001/news?locale=es&limit=50
```

**Réponse JSON :**
```json
{
  "locale": "en",
  "language": "English",
  "count": 3,
  "articles": [
    {
      "title": "Article Title",
      "description": "Article description or snippet",
      "image": "https://...",
      "url": "https://...",
      "publishedAt": "2025-12-06T15:19:59.000Z",
      "source": "BBC News",
      "language": "English",
      "country": "United Kingdom"
    }
  ]
}
```

## 🎨 Frontend : Composant NewsFeed

### Fichier : `/root/xcannes-dex/Xcannes-/components/NewsFeed.jsx`

#### Configuration :
```javascript
const API_BASE_URL = process.env.NEXT_PUBLIC_API_BASE_URL || "http://149.28.238.173:3001";
```

#### Fonctionnalités :
- ✅ Chargement automatique selon la locale (router.locale)
- ✅ Rechargement automatique toutes les 5 minutes
- ✅ Auto-scroll fluide et continu
- ✅ Pause auto-scroll sur interaction utilisateur
- ✅ Reprise auto-scroll après 10 secondes d'inactivité
- ✅ Affichage responsive avec images
- ✅ Liens externes vers les articles sources

#### Utilisation dans les pages :
```jsx
import NewsFeed from '@/components/NewsFeed';

export default function HomePage() {
  return (
    <div>
      <NewsFeed />
    </div>
  );
}
```

#### Props disponibles :
```jsx
<NewsFeed 
  category="finance"  // Optionnel, pour usage futur
/>
```

## 📊 MongoDB : Collection news_articles

### Structure d'un document :
```javascript
{
  _id: ObjectId("..."),
  title: "Article Title",
  description: "Content snippet",
  image: "https://...",
  url: "https://...",  // Unique (index)
  publishedAt: ISODate("2025-12-06T15:19:59.000Z"),
  source: "BBC News",
  language: "English",  // Index (avec publishedAt)
  country: "United Kingdom",
  categories: ["Latest News", "Politics"],
  createdAt: ISODate("2025-12-06T15:28:36.563Z")  // TTL index
}
```

### Index configurés :
```javascript
// Index unique pour éviter les doublons
{ url: 1 }, { unique: true }

// Index pour les requêtes par langue
{ language: 1, publishedAt: -1 }

// Index TTL pour suppression automatique (3 jours)
{ createdAt: 1 }, { expireAfterSeconds: 259200 }
```

### Commandes MongoDB utiles :
```bash
# Nombre total d'articles
mongosh xcannes_dex --quiet --eval "db.news_articles.countDocuments()"

# Répartition par langue
mongosh xcannes_dex --quiet --eval 'db.news_articles.aggregate([
  {$group: {_id: "$language", count: {$sum: 1}}}, 
  {$sort: {count: -1}}
]).toArray()'

# Exemple d'article en anglais
mongosh xcannes_dex --quiet --eval 'db.news_articles.findOne({language: "English"})'

# Supprimer tous les articles (si besoin)
mongosh xcannes_dex --quiet --eval 'db.news_articles.deleteMany({})'
```

## 🔍 Flux de Données Complet

### 1. Récupération (Backend)
```
Toutes les 30 minutes :
1. news-feed service se réveille
2. Divise les 189 flux en 10 lots de 20
3. Pour chaque lot :
   - Récupère les 20 flux en parallèle
   - Parse le XML RSS
   - Extrait max 20 articles par flux
   - Attend 2 secondes avant le lot suivant
4. Stocke les nouveaux articles dans MongoDB
5. Ignore les doublons (URL existante)
```

### 2. API (Middleware)
```
À la demande du frontend :
1. Reçoit GET /news?locale=fr&limit=20
2. Convertit locale → language (fr → French)
3. Requête MongoDB : find({language: "French"}).limit(20)
4. Retourne JSON avec articles + métadonnées
```

### 3. Affichage (Frontend)
```
Au chargement de la page :
1. Détecte la locale courante (router.locale)
2. Appelle API : /news?locale=XX
3. Affiche les articles dans le composant
4. Lance auto-scroll fluide
5. Recharge automatiquement toutes les 5 minutes
```

## 🚀 Démarrage Rapide

### Démarrer tous les services :
```bash
cd /root/xcannes-dex

# Backend services (si pas déjà actifs)
pm2 start ecosystem.config.js

# Service news spécifique
pm2 start services/newsFeedService.js --name news-feed

# Vérifier le statut
pm2 status
```

### Test de l'API :
```bash
# Test endpoint news en anglais
curl "http://localhost:3001/news?locale=en&limit=5" | jq .

# Test endpoint news en français
curl "http://localhost:3001/news?locale=fr&limit=5" | jq .
```

### Monitoring :
```bash
# Logs du service news
pm2 logs news-feed

# Logs de l'API
pm2 logs xcannes-api

# Stats MongoDB
mongosh xcannes_dex --quiet --eval "db.news_articles.stats()"
```

## 📝 Variables d'Environnement

### Backend (.env) :
```bash
# MongoDB
MONGODB_URI=mongodb://localhost:27017
MONGODB_DB_NAME=xcannes_dex

# API
API_PORT=3001
ALLOWED_ORIGINS=*
```

### Frontend (.env.local) :
```bash
NEXT_PUBLIC_API_BASE_URL=http://149.28.238.173:3001
```

## ⚙️ Configuration Avancée

### Ajuster la fréquence de récupération :
Dans `newsFeedService.js`, ligne ~1980 :
```javascript
const interval = 30 * 60 * 1000; // 30 minutes
// Modifier pour 15 min : 15 * 60 * 1000
// Modifier pour 1 heure : 60 * 60 * 1000
```

### Ajuster le TTL des articles :
Dans `newsFeedService.js`, fonction `createIndexes()` :
```javascript
await collection.createIndex(
  { createdAt: 1 }, 
  { expireAfterSeconds: 3 * 24 * 60 * 60 } // 3 jours
);
// Modifier pour 7 jours : 7 * 24 * 60 * 60
```

### Ajouter de nouveaux flux RSS :
Dans `newsFeedService.js`, array `RSS_FEEDS` :
```javascript
{
  name: 'Nom de la Source',
  url: 'https://example.com/feed/',
  language: 'English',
  country: 'Nom du Pays',
  locales: ['en']
}
```

## 🐛 Dépannage

### Problème : Pas d'articles affichés
```bash
# Vérifier que le service tourne
pm2 list | grep news-feed

# Vérifier les logs
pm2 logs news-feed --lines 50

# Vérifier MongoDB
mongosh xcannes_dex --quiet --eval "db.news_articles.countDocuments()"

# Tester l'API directement
curl http://localhost:3001/news
```

### Problème : Service crash
```bash
# Voir l'erreur
pm2 logs news-feed --err

# Redémarrer
pm2 restart news-feed

# Si crash persistant, lancer manuellement
node services/newsFeedService.js
```

### Problème : Articles en double
```bash
# MongoDB gère automatiquement avec l'index unique
# Si problème, recréer l'index :
mongosh xcannes_dex --quiet --eval 'db.news_articles.createIndex({url: 1}, {unique: true})'
```

## 📈 Métriques Actuelles

- **Flux RSS actifs** : 189
- **Articles stockés** : 2,806
- **Langues disponibles** : 30+
- **Pays couverts** : 150+
- **Fréquence mise à jour** : 30 minutes
- **TTL articles** : 3 jours
- **Performance** : ~2-3 minutes pour récupérer tous les flux

## 🎯 Prochaines Améliorations

- [ ] Catégorisation automatique (finance, sport, tech, etc.)
- [ ] Analyse de sentiment (positif/négatif)
- [ ] Extraction automatique des images principales
- [ ] Traduction automatique multi-langues
- [ ] Système de trending topics
- [ ] Personnalisation par utilisateur
- [ ] Notification push pour breaking news

---

**Dernière mise à jour** : 6 décembre 2025  
**Version** : 1.0.0
