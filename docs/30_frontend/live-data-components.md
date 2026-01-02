# Composants qui consomment des données live ou en polling

> **Status:** OUTDATED  
> **Last Reviewed:** 2026-01-01  
> **Superseded By:** `docs/00_product/READMEULTIME.md`

Objectif : identifier, sans détailler le câblage backend ni le XrplCandleChart, les composants qui s'appuient sur des flux WebSocket ou des appels réguliers vers l'API.

- **TradingPanel** (`Xcannes-/components/TradingPanel.jsx`) — écoute en continu les orderbooks et trades (WebSocket) et, pour les paires externes, les prix live.
- **OrderbookSidebar** (`Xcannes-/components/OrderbookSidebar.jsx`) — affichage de la profondeur de marché et de l'historique des trades en temps réel via WebSocket.
- **PriceTicker** (`Xcannes-/components/PriceTicker.jsx`) — récupère les tickers via REST + polling et les rafraîchit via WebSocket (ticker/orderbook).
- **WSStatus** (`Xcannes-/components/WSStatus.jsx`) — indicateur d'état des flux WebSocket (connectivité et présence de données).
- **NewsFeed** (`Xcannes-/components/NewsFeed.jsx`) — fetch des articles au chargement puis repoll toutes les 5 minutes, avec rechargement sur changement de pays.
- **XummQRModal** (`Xcannes-/components/XummQRModal.jsx`) — polling de l'état d'une requête XUMM (connexion ou signature) toutes les 2 secondes jusqu'à succès/expiration.
- **WalletDashboard** (`Xcannes-/components/WalletDashboard.jsx`) — chargement des "wallet lines" via l'API et rafraîchissement après ajout/suppression.
- **DexSidebar** (`Xcannes-/components/DexSidebar.jsx`) — encapsule `WalletDashboard`, donc dépend des mêmes appels live/polling.

Notes rapides :
- Les hooks sous-jacents (`useXcannesWS`, `useTicker`, `useWalletLines`) sont les points d'entrée pour ces flux/pollings.
- Les autres composants statiques ou purement UI ne consomment pas de données live/polling.
