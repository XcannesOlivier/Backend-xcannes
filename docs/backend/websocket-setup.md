# 🔌 Guide de Configuration WebSocket pour Xcannes DEX

## 📋 Problème Identifié

Le frontend tente de se connecter à `wss://stream.xcannes.com` mais :
- ❌ Le DNS ne résout pas (NXDOMAIN)
- ❌ Aucun reverse proxy configuré
- ❌ Aucun certificat SSL

**IP du serveur :** `149.28.238.173`

## 🎯 Solution : Configuration Nginx + SSL

### Étape 1 : Configurer le DNS

Ajoutez les enregistrements DNS suivants (chez votre registrar ou Cloudflare) :

```
Type    Name            Value               TTL
A       stream          149.28.238.173      Auto
A       api             149.28.238.173      Auto
```

⏱️ **Attendre 5-15 minutes** pour la propagation DNS.

### Étape 2 : Installer Nginx

```bash
sudo apt update
sudo apt install -y nginx
sudo systemctl enable nginx
sudo systemctl start nginx
```

### Étape 3 : Installer Certbot (Let's Encrypt)

```bash
sudo apt install -y certbot python3-certbot-nginx
```

### Étape 4 : Créer la configuration Nginx pour stream.xcannes.com

Créer `/etc/nginx/sites-available/stream.xcannes.com` :

```nginx
# Configuration WebSocket pour stream.xcannes.com
server {
    listen 80;
    server_name stream.xcannes.com;

    # Redirection HTTP -> HTTPS (sera ajoutée par Certbot)
    location / {
        return 301 https://$host$request_uri;
    }
}

server {
    listen 443 ssl http2;
    server_name stream.xcannes.com;

    # Certificats SSL (générés par Certbot)
    ssl_certificate /etc/letsencrypt/live/stream.xcannes.com/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/stream.xcannes.com/privkey.pem;

    # Configuration SSL moderne
    ssl_protocols TLSv1.2 TLSv1.3;
    ssl_ciphers HIGH:!aNULL:!MD5;
    ssl_prefer_server_ciphers on;

    # Headers de sécurité
    add_header Strict-Transport-Security "max-age=31536000; includeSubDomains" always;
    add_header X-Frame-Options "SAMEORIGIN" always;
    add_header X-Content-Type-Options "nosniff" always;

    # Proxy vers le service WebSocket local
    location / {
        proxy_pass http://127.0.0.1:3002;
        proxy_http_version 1.1;
        
        # Headers WebSocket essentiels
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection "Upgrade";
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        
        # Timeouts pour WebSocket
        proxy_connect_timeout 60s;
        proxy_send_timeout 60s;
        proxy_read_timeout 60s;
        
        # Pas de buffering pour WebSocket
        proxy_buffering off;
    }

    # Endpoint de status (optionnel)
    location /status {
        proxy_pass http://127.0.0.1:3102/status;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        add_header Content-Type application/json;
    }

    # Logs
    access_log /var/log/nginx/stream.xcannes.com.access.log;
    error_log /var/log/nginx/stream.xcannes.com.error.log warn;
}
```

### Étape 5 : Créer la configuration Nginx pour api.xcannes.com

Créer `/etc/nginx/sites-available/api.xcannes.com` :

```nginx
# Configuration API REST pour api.xcannes.com
server {
    listen 80;
    server_name api.xcannes.com;

    location / {
        return 301 https://$host$request_uri;
    }
}

server {
    listen 443 ssl http2;
    server_name api.xcannes.com;

    # Certificats SSL
    ssl_certificate /etc/letsencrypt/live/api.xcannes.com/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/api.xcannes.com/privkey.pem;

    # Configuration SSL
    ssl_protocols TLSv1.2 TLSv1.3;
    ssl_ciphers HIGH:!aNULL:!MD5;
    ssl_prefer_server_ciphers on;

    # CORS headers
    add_header Access-Control-Allow-Origin "https://xcannes.com" always;
    add_header Access-Control-Allow-Methods "GET, POST, OPTIONS" always;
    add_header Access-Control-Allow-Headers "Content-Type, Authorization" always;
    add_header Access-Control-Max-Age 3600 always;

    # Headers de sécurité
    add_header Strict-Transport-Security "max-age=31536000; includeSubDomains" always;
    add_header X-Frame-Options "SAMEORIGIN" always;
    add_header X-Content-Type-Options "nosniff" always;

    # Proxy vers l'API REST locale
    location / {
        if ($request_method = 'OPTIONS') {
            return 204;
        }

        proxy_pass http://127.0.0.1:3001;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        
        proxy_connect_timeout 30s;
        proxy_send_timeout 30s;
        proxy_read_timeout 30s;
    }

    # Logs
    access_log /var/log/nginx/api.xcannes.com.access.log;
    error_log /var/log/nginx/api.xcannes.com.error.log warn;
}
```

### Étape 6 : Activer les sites et obtenir les certificats SSL

```bash
# Activer les configurations (sans SSL d'abord)
sudo ln -s /etc/nginx/sites-available/stream.xcannes.com /etc/nginx/sites-enabled/
sudo ln -s /etc/nginx/sites-available/api.xcannes.com /etc/nginx/sites-enabled/

# Tester la configuration
sudo nginx -t

# Recharger Nginx
sudo systemctl reload nginx

# Obtenir les certificats SSL (une fois le DNS propagé)
sudo certbot --nginx -d stream.xcannes.com
sudo certbot --nginx -d api.xcannes.com

# Vérifier le renouvellement automatique
sudo certbot renew --dry-run
```

### Étape 7 : Configurer le firewall (si nécessaire)

```bash
# Vérifier si ufw est actif
sudo ufw status

# Si actif, autoriser HTTP/HTTPS
sudo ufw allow 80/tcp
sudo ufw allow 443/tcp
sudo ufw reload
```

### Étape 8 : Redémarrer les services PM2

```bash
cd /root/xcannes-dex
pm2 restart xcannes-orderbook xcannes-api xcannes-websocket xcannes-market-data
pm2 status
```

### Étape 9 : Tester la connexion

```bash
# Test local
curl http://localhost:3102/status

# Test via le proxy (une fois SSL configuré)
curl https://stream.xcannes.com/status
curl https://api.xcannes.com/health
```

### Étape 10 : Redémarrer le frontend

```bash
pm2 restart xcannes-frontend
pm2 logs xcannes-websocket --lines 100
```

## 🔍 Vérifications post-configuration

1. **DNS résolu** : `nslookup stream.xcannes.com` doit retourner `149.28.238.173`
2. **SSL valide** : Navigateur ne doit pas afficher d'erreur de certificat
3. **WebSocket connecté** : Logs doivent montrer "🟢 Client connecté"
4. **Status endpoint** : `clients` doit s'incrémenter dans `/status`

## 🐛 Dépannage

### Le DNS ne résout toujours pas
```bash
# Vérifier la propagation DNS
dig stream.xcannes.com
dig api.xcannes.com

# Forcer le flush DNS local
sudo systemd-resolve --flush-caches
```

### Nginx ne démarre pas
```bash
# Vérifier les logs
sudo journalctl -u nginx -n 50

# Vérifier les permissions
sudo chown -R www-data:www-data /var/log/nginx/
```

### Certificat SSL échoue
```bash
# Vérifier que les ports 80/443 sont ouverts
sudo ss -tlnp | grep -E ':(80|443)'

# Vérifier les logs Certbot
sudo tail -f /var/log/letsencrypt/letsencrypt.log
```

### WebSocket se déconnecte immédiatement
```bash
# Vérifier les logs Nginx
sudo tail -f /var/log/nginx/stream.xcannes.com.error.log

# Vérifier que le service écoute
sudo ss -tlnp | grep 3002

# Tester en local
curl -i http://localhost:3002/status
```

## 📊 Monitoring continu

```bash
# Logs WebSocket en temps réel
pm2 logs xcannes-websocket

# Logs Nginx
sudo tail -f /var/log/nginx/stream.xcannes.com.access.log

# Status du WebSocket
watch -n 2 'curl -s http://localhost:3102/status | jq'
```

## 🔒 Sécurité supplémentaire (optionnel)

### Rate limiting
Ajouter dans la config Nginx :

```nginx
limit_req_zone $binary_remote_addr zone=websocket_limit:10m rate=10r/s;

location / {
    limit_req zone=websocket_limit burst=20 nodelay;
    # ... reste de la config
}
```

### IP Whitelisting (si nécessaire)
```nginx
# Autoriser seulement certaines IPs
allow 1.2.3.4;
deny all;
```

## ✅ Checklist finale

- [ ] DNS configuré pour stream.xcannes.com et api.xcannes.com
- [ ] Nginx installé et démarré
- [ ] Configurations Nginx créées et activées
- [ ] Certificats SSL obtenus et valides
- [ ] Services PM2 redémarrés
- [ ] curl https://stream.xcannes.com/status retourne un JSON
- [ ] curl https://api.xcannes.com/health retourne {"status":"ok"}
- [ ] Frontend se connecte au WebSocket (clients > 0)
- [ ] Logs montrent "🟢 Client connecté"
