# Cache frontend

## Objectif
Ce document decrit le cache cote frontend et les dernieres modifications liees au LRU/TTL.

## Modifications recentes (LRU/TTL)
### LruCache utilitaire
- Nouveau helper: `Xcannes-/src/utils/lruCache.js`
- Gere LRU + TTL par entree, avec taille max.
- Expiration: controlee au `get` (si expire, suppression et retour null).

### xcannesApi (cache REST)
- Fichier: `Xcannes-/src/lib/xcannesApi.js`
- Passage de `Map` a `LruCache`
- Taille max: `API_CONFIG.CACHE_MAX_ENTRIES = 200`
- TTL par defaut: `API_CONFIG.CACHE_TTL = 5000` (ms)
- Le TTL peut etre surcharge par requete via `cacheTTL` (inchage pour les appels existants).

### candlesCache (charts)
- Fichier: `Xcannes-/src/components/dex/XrplCandleChart/hooks/useMarketData.js`
- Passage de `Map` a `LruCache`
- Taille max: `CANDLES_CACHE_MAX_ENTRIES = 20`
- TTL: `CANDLES_CACHE_TTL_MS = 10 * 60 * 1000` (10 min)
- Cle cache par pair + intervalle (via `getCacheKey()`).

## Tableau recapitulatif
```
Cache: xcannesApi
+-----------+------------------------------------------+
| Cle       | endpoint (path + query)                  |
| TTL       | 5000 ms (defaut, surcharge via cacheTTL) |
| Taille    | 200                                      |
| Fichier   | Xcannes-/src/lib/xcannesApi.js            |
+-----------+------------------------------------------+

Cache: candlesCache
+-----------+------------------------------------------+
| Cle       | fx:${fxBase}/${fxQuote}:${interval}      |
|           | ou ${backendPair}:${interval}            |
| TTL       | 10 min                                   |
| Taille    | 20                                       |
| Fichier   | Xcannes-/src/components/dex/             |
|           | XrplCandleChart/hooks/useMarketData.js   |
+-----------+------------------------------------------+

Cache: globalCache (PriceTicker)
+-----------+------------------------------------------+
| Cle       | backendPair                              |
| TTL       | 4000 ms                                  |
| Taille    | non limite                               |
| Fichier   | Xcannes-/src/components/marketGlobal/    |
|           | PriceTicker.jsx                          |
+-----------+------------------------------------------+
```

## Parametres a ajuster
- `API_CONFIG.CACHE_MAX_ENTRIES` (xcannesApi)
- `CANDLES_CACHE_MAX_ENTRIES` et `CANDLES_CACHE_TTL_MS` (candlesCache)

## Notes
- LRU: eviction des plus anciens des que la limite est depassee.
- TTL: une entree expiree n est plus servie au `get`.
