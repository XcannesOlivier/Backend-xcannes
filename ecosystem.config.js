const path = require("path");

const ROOT = __dirname;
const rootPath = (...parts) => path.join(ROOT, ...parts);

module.exports = {
  apps: [
    {
      "name": "xcannes-api",
      "script": rootPath("services", "apiServer.js"),
      "cwd": ROOT,
      "instances": 2,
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
        "NEXT_PUBLIC_APP_URL": process.env.NEXT_PUBLIC_APP_URL || "https://www.xcannes.com",
        "LOG_LEVEL": "info"
      }
    },
    {
      "name": "topper-service",
      "script": rootPath("topper-service", "server.js"),
      "cwd": rootPath("topper-service"),
      "instances": 1,
      "autorestart": true,
      "watch": false,
      "max_memory_restart": "300M",
      "error_file": rootPath("logs", "topper-error.log"),
      "out_file": rootPath("logs", "topper-out.log"),
      "env": {
        "NODE_ENV": "production",
        "TOPPER_SERVICE_PORT": "3020",
        "TOPPER_SERVICE_HOST": "localhost",
        "TOPPER_ENABLED": process.env.TOPPER_ENABLED || "false",
        "TOPPER_ENVIRONMENT": process.env.TOPPER_ENVIRONMENT || "sandbox",
        "TOPPER_APP_URL": process.env.TOPPER_APP_URL,
        "TOPPER_PARTNER_DISPLAY_NAME": process.env.TOPPER_PARTNER_DISPLAY_NAME,
        "TOPPER_CONTINUE_URL_BASE": process.env.TOPPER_CONTINUE_URL_BASE,
        "TOPPER_CONTINUE_URL_TARGET": process.env.TOPPER_CONTINUE_URL_TARGET,
        "TOPPER_SIMULATION_COUNTRY": process.env.TOPPER_SIMULATION_COUNTRY,
        "TOPPER_DEFAULT_FIAT_ASSET": process.env.TOPPER_DEFAULT_FIAT_ASSET,
        "TOPPER_DEFAULT_CRYPTO_ASSET": process.env.TOPPER_DEFAULT_CRYPTO_ASSET,
        "TOPPER_DEFAULT_CRYPTO_NETWORK": process.env.TOPPER_DEFAULT_CRYPTO_NETWORK,
        "TOPPER_DEFAULT_RECIPIENT_EDIT_MODE": process.env.TOPPER_DEFAULT_RECIPIENT_EDIT_MODE,
        "TOPPER_ONRAMP_WIDGET_ID": process.env.TOPPER_ONRAMP_WIDGET_ID,
        "TOPPER_ONRAMP_KEY_ID": process.env.TOPPER_ONRAMP_KEY_ID,
        "TOPPER_ONRAMP_PRIVATE_JWK": process.env.TOPPER_ONRAMP_PRIVATE_JWK,
        "TOPPER_OFFRAMP_WIDGET_ID": process.env.TOPPER_OFFRAMP_WIDGET_ID,
        "TOPPER_OFFRAMP_KEY_ID": process.env.TOPPER_OFFRAMP_KEY_ID,
        "TOPPER_OFFRAMP_PRIVATE_JWK": process.env.TOPPER_OFFRAMP_PRIVATE_JWK,
        "NEXT_PUBLIC_APP_URL": process.env.NEXT_PUBLIC_APP_URL || "https://www.xcannes.com",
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
        "NEXT_PUBLIC_XCANNES_API_URL": "https://api.xcannes.com",
        "MOONPAY_UI_ENABLED": process.env.MOONPAY_UI_ENABLED || "false",
        "MOONPAY_STATEMENT_TAG_FALLBACK": process.env.MOONPAY_STATEMENT_TAG_FALLBACK || "false",
        "MOONPAY_SELL_STATUS_ENABLED": process.env.MOONPAY_SELL_STATUS_ENABLED || "false",
        "TOPPER_UI_ENABLED": process.env.TOPPER_UI_ENABLED || "false",
        "RAMP_DEFAULT_PROVIDER": process.env.RAMP_DEFAULT_PROVIDER || "moonpay"
      }
    }
  ]
};
