# Guide de redemarrage (XCANNES)

Ce document liste les redemarrages les plus courants, avec procedure et commandes.

## 1) Redemarrage complet (tous les services backend + frontend)

Commande:
```bash
pm2 restart ecosystem.config.js
```

Utile apres mise a jour globale (backend + frontend) ou changements d env.

---

## 2) Redemarrer uniquement l API

```bash
pm2 restart xcannes-api --update-env
```

A faire apres:
- changement de `.env` (ALLOWED_ORIGINS, etc.)
- ajout/modification d’endpoint (ex: `/wallet/*`, `/wallet-relay/*`)

---

## 3) Redemarrer uniquement le WebSocket

```bash
pm2 restart xcannes-websocket --update-env
```

A faire apres:
- changement `ALLOWED_ORIGINS`
- probleme d Origin/CORS

---

## 4) Redemarrer uniquement Moonpay service

```bash
pm2 restart moonpay-service --update-env
```

A faire apres:
- changement `NEXT_PUBLIC_APP_URL`
- changement `MOONPAY_*`

---

## 5) Redemarrer FX Data API (taux Fawaz)

```bash
pm2 restart xcannes-market-data --update-env
```

A faire apres:
- mise a jour du service FX data (taux de change Fawaz)

---

## 6) Redemarrer le feed Fawaz Forex

```bash
pm2 restart xcannes-fawaz-forex --update-env
```

---

## 7) Frontend PROD (pm2)

```bash
pm2 restart xcannes-frontend --update-env
```

---

## 8) Frontend DEV (sans rebuild)

### Lancer le dev (next dev)
```bash
pm2 stop xcannes-frontend
pm2 start ecosystem.dev.config.js
```

### Retour prod
```bash
pm2 stop xcannes-frontend-dev
pm2 start ecosystem.config.js --only xcannes-frontend
```

---

## 9) Verification rapide apres restart

```bash
curl -sS https://api.xcannes.com/health
```

```bash
node -e "const WebSocket=require('ws'); const ws=new WebSocket('wss://ws.xcannes.com',{headers:{Origin:'https://www.xcannes.com'}}); ws.on('open',()=>{console.log('ws ok'); ws.close();}); ws.on('error',(e)=>{console.error(e.message||e); process.exit(1);});"
```

---

## Notes

- Toujours utiliser `--update-env` si un `.env` a change.
- Vercel ne redemarre pas le backend: les services PM2 restent sur le VPS.

---

## 9bis) Depannage MongoDB (symptome: FX vide / 503)

Si MongoDB est down, `xcannes-market-data` renvoie `503` sur:
- `GET /api/v1/fx/currencies`
- `GET /api/v1/fx/rate`

### Verifier le service MongoDB
```bash
systemctl status mongod --no-pager
```

### Erreur frequente: socket stale `/tmp/mongodb-27017.sock`
Si les logs indiquent `Failed to unlink socket file /tmp/mongodb-27017.sock (Operation not permitted)`:
```bash
sudo rm -f /tmp/mongodb-27017.sock
sudo systemctl restart mongod
```

Alternative (si tu veux eviter les sockets UNIX): desactiver le unix socket dans `/etc/mongod.conf`:
```yaml
net:
  unixDomainSocket:
    enabled: false
```
puis:
```bash
sudo systemctl restart mongod
```

---

## 10) Tests et couverture de code

### Lancer les tests
```bash
npm test
```

### Lancer les tests avec rapport de couverture (c8)
```bash
XRPL_WS_URL=wss://s1.ripple.com npm run test:coverage
```

Le rapport affiche le % de lignes, branches et fonctions couvertes par fichier.
