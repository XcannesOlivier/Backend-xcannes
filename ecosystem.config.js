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
        "PORT": "2500"
      }
    }
  ]
};
