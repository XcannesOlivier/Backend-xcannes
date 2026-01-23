const path = require("path");

const ROOT = __dirname;
const rootPath = (...parts) => path.join(ROOT, ...parts);

module.exports = {
  apps: [
    {
      "name": "xcannes-orderbook",
      "script": rootPath("services", "orderbookReader.js"),
      "cwd": ROOT,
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
      "script": rootPath("services", "tradeHistoryReader.js"),
      "cwd": ROOT,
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
      "script": rootPath("services", "apiServer.js"),
      "cwd": ROOT,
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
      "script": rootPath("services", "newsFeedService.js"),
      "cwd": ROOT,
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
      "script": rootPath("services", "websocketEnhanced.js"),
      "cwd": ROOT,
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
      "script": rootPath("services", "marketDataAPI.js"),
      "cwd": ROOT,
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
      "script": rootPath("services", "pythPriceFeed.js"),
      "cwd": ROOT,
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
      "script": rootPath("services", "fawazForexFeed.js"),
      "cwd": ROOT,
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
      "script": rootPath("services", "xrplPaymentSyncWorker.js"),
      "cwd": ROOT,
      "instances": 1,
      "autorestart": true,
      "watch": false,
      "max_memory_restart": "200M",
      "error_file": "./logs/xrpl-payment-sync-error.log",
      "out_file": "./logs/xrpl-payment-sync-out.log",
      "env": {
        "NODE_ENV": "production",
        "XRPL_PAYMENT_SYNC_INTERVAL_MS": "4000"
      }
    },
    {
      "name": "moonpay-service",
      "script": rootPath("moonpay-service", "server.js"),
      "cwd": rootPath("moonpay-service"),
      "instances": 1,
      "autorestart": true,
      "watch": false,
      "max_memory_restart": "300M",
      "error_file": rootPath("logs", "moonpay-error.log"),
      "out_file": rootPath("logs", "moonpay-out.log"),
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
      "cwd": rootPath("Xcannes-"),
      "instances": 1,
      "autorestart": true,
      "watch": false,
      "max_memory_restart": "300M",
      "error_file": rootPath("logs", "xcannes-frontend-error.log"),
      "out_file": rootPath("logs", "xcannes-frontend-out.log"),
      "env": {
        "NODE_ENV": "production",
        "PORT": "2500",
        "NEXT_PUBLIC_ENVIRONMENT": "production",
        "NEXT_PUBLIC_XCANNES_API_URL": "http://149.28.238.173:3001"
      }
    }
  ]
};
