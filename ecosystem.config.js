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
        "API_PORT": "3001"
      }
    },
    {
      "name": "news-feed",
      "script": "/root/xcannes-dex/services/newsFeedService.js",
      "cwd": "/root/xcannes-dex",
      "instances": 1,
      "autorestart": true,
      "watch": false,
      "max_memory_restart": "300M",
      "error_file": "./logs/news-feed-error.log",
      "out_file": "./logs/news-feed-out.log",
      "env": {
        "NODE_ENV": "production"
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
        "WS_PORT": "3002"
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
        "MARKET_API_PORT": "3003"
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
        "NODE_ENV": "production"
      }
    },
    {
      "name": "xrpl-payment-sync",
      "script": "/root/xcannes-dex/services/xrplPaymentSyncWorker.js",
      "cwd": "/root/xcannes-dex",
      "instances": 1,
      "autorestart": true,
      "watch": false,
      "max_memory_restart": "200M",
      "error_file": "./logs/xrpl-payment-sync-error.log",
      "out_file": "./logs/xrpl-payment-sync-out.log",
      "env": {
        "NODE_ENV": "production"
      }
    },
    {
      "name": "moonpay-service",
      "script": "/root/xcannes-dex/moonpay-service/server.js",
      "cwd": "/root/xcannes-dex/moonpay-service",
      "instances": 1,
      "autorestart": true,
      "watch": false,
      "max_memory_restart": "300M",
      "error_file": "/root/xcannes-dex/logs/moonpay-error.log",
      "out_file": "/root/xcannes-dex/logs/moonpay-out.log",
      "env": {
        "NODE_ENV": "production",
        "MOONPAY_SERVICE_PORT": "3010",
        "MOONPAY_SERVICE_HOST": "localhost",
        "MOONPAY_API_KEY": process.env.MOONPAY_API_KEY,
        "MOONPAY_SECRET_KEY": process.env.MOONPAY_SECRET_KEY,
        "MOONPAY_ENVIRONMENT": process.env.MOONPAY_ENVIRONMENT || "sandbox",
        "MONGODB_URI": process.env.MONGODB_URI || "mongodb://localhost:27017/xcannes",
        "NEXT_PUBLIC_APP_URL": process.env.NEXT_PUBLIC_APP_URL || "http://149.28.238.173:2500",
        "LOG_LEVEL": "info"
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
