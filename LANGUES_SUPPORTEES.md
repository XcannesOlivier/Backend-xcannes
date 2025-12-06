# 🌍 Langues Supportées - Xcannes News System

> Système de news multilingue avec 189 flux RSS couvrant 57 langues

**Date de mise à jour** : 6 décembre 2025

---

## 📊 Statistiques Globales

- **Langues supportées** : 57
- **Codes ISO disponibles** : 74
- **Flux RSS actifs** : 189
- **Pays couverts** : 150+
- **Articles en base** : 2,806+

---

## 🔝 Top 20 Langues par Nombre de Flux

| Rang | Langue | Flux | Code(s) ISO |
|------|--------|------|-------------|
|  1 | English | 62 | `en` |
|  2 | French | 23 | `fr` |
|  3 | Spanish | 19 | `es` |
|  4 | Arabic | 11 | `ar` |
|  5 | Portuguese | 8 | `pt` |
|  6 | Russian | 5 | `ru` |
|  7 | German | 3 | `de` |
|  8 | Dutch | 3 | `nl` |
|  9 | Italian | 3 | `it` |
| 10 | Albanian | 2 | `sq` |
| 11 | Malay | 2 | `ms` |
| 12 | Greek | 2 | `el` |
| 13 | Romanian | 2 | `ro` |
| 14 | Catalan | 1 | `ca` |
| 15 | Armenian | 1 | `hy` |
| 16 | Azerbaijani | 1 | `az` |
| 17 | Dari | 1 | `prs` |
| 18 | Bengali | 1 | `bn` |
| 19 | Belarusian | 1 | `be` |
| 20 | Burmese | 1 | `my` |

---

## 🗺️ Liste Complète des Langues (Alphabétique)

### Langues Européennes

- **Albanian** - 2 flux - Codes: `sq`
- **Belarusian** - 1 flux - Codes: `be`
- **Bosnian** - 1 flux - Codes: `bs`
- **Bulgarian** - 1 flux - Codes: `bg`
- **Catalan** - 1 flux - Codes: `ca`
- **Croatian** - 1 flux - Codes: `hr`
- **Czech** - 1 flux - Codes: `cs`
- **Danish** - 1 flux - Codes: `da`
- **Dutch** - 3 flux - Codes: `nl`
- **English** - 62 flux - Codes: `en`
- **Estonian** - 1 flux - Codes: `et`
- **Finnish** - 1 flux - Codes: `fi`
- **French** - 23 flux - Codes: `fr`
- **German** - 3 flux - Codes: `de`
- **Greek** - 2 flux - Codes: `el`
- **Hungarian** - 1 flux - Codes: `hu`
- **Icelandic** - 1 flux - Codes: `is`
- **Italian** - 3 flux - Codes: `it`
- **Latvian** - 1 flux - Codes: `lv`
- **Lithuanian** - 1 flux - Codes: `lt`
- **Macedonian** - 1 flux - Codes: `mk`
- **Montenegrin** - 1 flux - Codes: `cnr, me`
- **Norwegian** - 1 flux - Codes: `no`
- **Polish** - 1 flux - Codes: `pl`
- **Portuguese** - 8 flux - Codes: `pt`
- **Romanian** - 2 flux - Codes: `ro`
- **Serbian** - 1 flux - Codes: `sr`
- **Slovak** - 1 flux - Codes: `sk`
- **Slovenian** - 1 flux - Codes: `sl`
- **Spanish** - 19 flux - Codes: `es`
- **Swedish** - 1 flux - Codes: `sv`
- **Ukrainian** - 1 flux - Codes: `uk`

### Langues Asiatiques

- **Armenian** - 1 flux - Codes: `hy`
- **Azerbaijani** - 1 flux - Codes: `az`
- **Bengali** - 1 flux - Codes: `bn`
- **Burmese** - 1 flux - Codes: `my`
- **Chinese** - 1 flux - Codes: `zh`
- **Dhivehi** - 1 flux - Codes: `dv`
- **Georgian** - 1 flux - Codes: `ka`
- **Hindi** - 1 flux - Codes: `hi`
- **Indonesian** - 1 flux - Codes: `id`
- **Japanese** - 1 flux - Codes: `ja`
- **Khmer** - 1 flux - Codes: `km`
- **Korean** - 1 flux - Codes: `ko`
- **Lao** - 1 flux - Codes: `lo`
- **Malay** - 2 flux - Codes: `ms`
- **Mongolian** - 1 flux - Codes: `mn`
- **Nepali** - 1 flux - Codes: `ne`
- **Thai** - 1 flux - Codes: `th`
- **Vietnamese** - 1 flux - Codes: `vi`

### Langues du Moyen-Orient

- **Arabic** - 11 flux - Codes: `ar`
- **Dari** - 1 flux - Codes: `prs`
- **Hebrew** - 1 flux - Codes: `he`
- **Persian** - 1 flux - Codes: `fa`
- **Turkish** - 1 flux - Codes: `tr`

### Langues Africaines

- **Somali** - 1 flux - Codes: `so`

---

## 📝 Codes ISO 639 Disponibles

Le système accepte 74 codes différents, incluant :

### Codes Standards (ISO 639-1)

```
ar, az, be, bg, bn, bs, ca, cs, da, de, dv, el, en, es, et, fa, fi, fr, he, hi, hr, hu, hy, id, is, it, ja, ka, km, ko, lo, lt, lv, me, mk, mn, ms, my, ne, nl, no, pl, pt, ro, ru, sk, sl, so, sq, sr, sv, sw, th, tr, uk, vi, zh
```

### Codes Spécifiques (ISO 639-3 et variantes)

```
cnr, prs
```

### Variantes Régionales

```
ar-eg, ar-sa, en-gb, en-us, es-es, es-mx, fa-af, fr-ca, fr-fr, pt-br, pt-pt, sr-cyrl, sr-latn, zh-cn, zh-tw
```

---

## 💡 Utilisation

### Endpoint API

```bash
# Format
GET /news?locale={CODE_ISO}&limit={NOMBRE}

# Exemples
curl "http://localhost:3001/news?locale=fr&limit=20"  # Français
curl "http://localhost:3001/news?locale=ja&limit=10"  # Japonais
curl "http://localhost:3001/news?locale=ar&limit=15"  # Arabe
```

### Frontend Next.js

```jsx
// Détection automatique de la locale
const currentLocale = router.locale; // ex: "fr", "en", "es"

// Appel API
const response = await fetch(
  `${API_BASE_URL}/news?locale=${currentLocale}&limit=20`
);
```

---

## 🔍 Exemples par Région

### Europe de l'Ouest

- `en` - English (62 flux) - BBC, Guardian, etc.
- `fr` - French (23 flux) - Le Monde, etc.
- `de` - German (3 flux) - Der Spiegel, etc.
- `es` - Spanish (19 flux) - El País, etc.
- `it` - Italian (3 flux) - La Repubblica, etc.

### Europe de l'Est

- `ru` - Russian (5 flux)
- `uk` - Ukrainian (1 flux)
- `pl` - Polish (1 flux)
- `cs` - Czech (1 flux)

### Asie de l'Est

- `zh` - Chinese (1 flux)
- `ja` - Japanese (1 flux)
- `ko` - Korean (1 flux)

### Asie du Sud

- `hi` - Hindi (1 flux)
- `bn` - Bengali (1 flux)

### Moyen-Orient

- `ar` - Arabic (11 flux)
- `fa` - Persian (1 flux)
- `he` - Hebrew (1 flux)
- `tr` - Turkish (1 flux)

---

## ⚙️ Configuration Technique

### Fichier : `services/newsFeedService.js`

```javascript
const LANGUAGE_MAP = {
  "en": "English",
  "fr": "French",
  "es": "Spanish",
  // ... 70+ codes au total
};
```

### Base de Données MongoDB

```javascript
// Collection: news_articles
// Index: { language: 1, publishedAt: -1 }
// TTL: 3 jours
```

---

## 📈 Métriques de Couverture

| Région | Langues | Flux | Couverture |
|--------|---------|------|------------|
| Europe | 32 | 123 | ★★★★★ |
| Asie | 18 | 27 | ★★★★☆ |
| Moyen-Orient | 5 | 18 | ★★★★☆ |
| Amériques | 3 | 19 | ★★★☆☆ |
| Afrique | 2 | 2 | ★★☆☆☆ |

---

**Note** : Certaines langues ont plusieurs codes pour compatibilité (variantes régionales, codes ISO alternatifs).

