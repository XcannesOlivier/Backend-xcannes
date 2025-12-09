module.exports = {
  apps: [
    {
      "name": "xcannes-orderbook",
      "script": "/root/xcannes-dex/services/orderbookReader.js",
      "cwd": "/root/xcannes-dex",
      "instances": 1,
      "autorestart": true,
      "watch": false,
      "max_memory_restart": "500M",
      "error_file": "./logs/orderbook-error.log",
      "out_file": "./logs/orderbook-out.log",
      "env": {
        "NODE_ENV": "production"
      }
    },
    {
      "name": "xcannes-trades",
      "script": "/root/xcannes-dex/services/tradeHistoryReader.js",
      "cwd": "/root/xcannes-dex",
      "instances": 1,
      "autorestart": true,
      "watch": false,
      "max_memory_restart": "500M",
      "error_file": "./logs/trades-error.log",
      "out_file": "./logs/trades-out.log",
      "env": {
        "NODE_ENV": "production"
      }
    },
    {
      "name": "xcannes-api",
      "script": "/root/xcannes-dex/services/apiServer.js",
      "cwd": "/root/xcannes-dex",
      "instances": 1,
      "autorestart": true,
      "watch": false,
      "max_memory_restart": "300M",
      "error_file": "./logs/api-error.log",
      "out_file": "./logs/api-out.log",
      "env": {
        "NODE_ENV": "production",
        "API_PORT": process.env.API_PORT || "3001",
        "REDIS_URL": process.env.REDIS_URL || "redis://127.0.0.1:6379",
        "CACHE_DEFAULT_TTL": process.env.CACHE_DEFAULT_TTL || "10",
        "CACHE_ORDERBOOK_TTL": process.env.CACHE_ORDERBOOK_TTL || "10",
        "CACHE_TICKER_TTL": process.env.CACHE_TICKER_TTL || "5",
        "ALLOWED_ORIGINS": "https://xcannes.com,https://www.xcannes.com",
        "FRONTEND_URL": process.env.FRONTEND_URL || "https://xcannes.com",
        "XUMM_API_KEY": process.env.XUMM_API_KEY,
        "XUMM_API_SECRET": process.env.XUMM_API_SECRET,
        "XUMM_RETURN_URL_WEB": process.env.XUMM_RETURN_URL_WEB || "https://xcannes.com/dex",
        "STRIPE_SECRET_KEY": process.env.STRIPE_SECRET_KEY,
        "STRIPE_WEBHOOK_SECRET": process.env.STRIPE_WEBHOOK_SECRET,
        "XCS_PRICE_USD": process.env.XCS_PRICE_USD || "0.10"
      }
    },
    {
      "name": "xcannes-websocket",
      "script": "/root/xcannes-dex/services/websocketEnhanced.js",
      "cwd": "/root/xcannes-dex",
      "instances": 1,
      "autorestart": true,
      "watch": false,
      "max_memory_restart": "300M",
      "error_file": "./logs/websocket-error.log",
      "out_file": "./logs/websocket-out.log",
      "env": {
        "NODE_ENV": "production",
        "WS_PORT": process.env.WS_PORT || "3002",
        "REDIS_URL": process.env.REDIS_URL || "redis://127.0.0.1:6379",
        "CACHE_DEFAULT_TTL": process.env.CACHE_DEFAULT_TTL || "10",
        "CACHE_ORDERBOOK_TTL": process.env.CACHE_ORDERBOOK_TTL || "10",
        "CACHE_TICKER_TTL": process.env.CACHE_TICKER_TTL || "5",
        "XRPL_REQUEST_INTERVAL_MS": process.env.XRPL_REQUEST_INTERVAL_MS || "250",
        "XRPL_REQUEST_MAX_RETRIES": process.env.XRPL_REQUEST_MAX_RETRIES || "3",
        "XRPL_REQUEST_BACKOFF_MS": process.env.XRPL_REQUEST_BACKOFF_MS || "500",
        "XRPL_REQUEST_MAX_BACKOFF_MS": process.env.XRPL_REQUEST_MAX_BACKOFF_MS || "5000",
        "WS_ENABLE_XRPL_BACKUP": process.env.WS_ENABLE_XRPL_BACKUP || "false"
      }
    },
    {
      "name": "xcannes-market-data",
      "script": "/root/xcannes-dex/services/marketDataAPI.js",
      "cwd": "/root/xcannes-dex",
      "instances": 1,
      "autorestart": true,
      "watch": false,
      "max_memory_restart": "300M",
      "error_file": "./logs/market-data-error.log",
      "out_file": "./logs/market-data-out.log",
      "env": {
        "NODE_ENV": "production",
        "MARKET_API_PORT": "3003",
        "ALLOWED_ORIGINS": "https://xcannes.com,https://www.xcannes.com"
      }
    },
    {
      "name": "xcannes-pyth",
      "script": "/root/xcannes-dex/services/pythPriceFeed.js",
      "cwd": "/root/xcannes-dex",
      "instances": 1,
      "autorestart": true,
      "watch": false,
      "max_memory_restart": "200M",
      "error_file": "./logs/pyth-error.log",
      "out_file": "./logs/pyth-out.log",
      "env": {
        "NODE_ENV": "production"
      }
    },
    {
      "name": "xcannes-fawaz-forex",
      "script": "/root/xcannes-dex/services/fawazForexFeed.js",
      "cwd": "/root/xcannes-dex",
      "instances": 1,
      "autorestart": true,
      "watch": false,
      "max_memory_restart": "200M",
      "error_file": "./logs/fawaz-forex-error.log",
      "out_file": "./logs/fawaz-forex-out.log",
      "env": {
        "NODE_ENV": "production",
        "FAWAZ_UPDATE_INTERVAL_HOURS": "24",
        "FAWAZ_REQUEST_TIMEOUT_MS": "10000"
      }
    },
    {
      "name": "xcannes-frontend",
      "script": "npm",
      "args": "start",
      "cwd": "/root/xcannes-dex/Xcannes-",
      "instances": 1,
      "autorestart": true,
      "watch": false,
      "max_memory_restart": "300M",
      "error_file": "/root/.pm2/logs/xcannes-frontend-error.log",
      "out_file": "/root/.pm2/logs/xcannes-frontend-out.log",
      "env": {
        "NODE_ENV": "production",
        "PORT": "2500",
        "NEXT_PUBLIC_ENVIRONMENT": "production",
        "NEXT_PUBLIC_XCANNES_API_URL": "http://149.28.238.173:3001"
      }
    }
  ]
};
