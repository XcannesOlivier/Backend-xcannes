// ========================================
// 🌙 MoonPay Service - Configuration
// ========================================

const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '../../.env') });

module.exports = {
  // Service configuration
  service: {
    name: 'moonpay-service',
    port: process.env.MOONPAY_SERVICE_PORT || 3010,
    host: process.env.MOONPAY_SERVICE_HOST || 'localhost',
  },

  // MoonPay API configuration
  moonpay: {
    apiKey: process.env.MOONPAY_API_KEY,
    secretKey: process.env.MOONPAY_SECRET_KEY,
    environment: process.env.MOONPAY_ENVIRONMENT || 'sandbox', // 'sandbox' | 'production'
    
    // URLs
    // MoonPay API base URL is the same for sandbox + production (keys differ: pk_test_/sk_test_ vs pk_live_/sk_live_).
    // Allow override for future changes / self-hosted proxies.
    baseUrl: process.env.MOONPAY_API_BASE_URL || 'https://api.moonpay.com',
    
    widgetUrl: process.env.MOONPAY_ENVIRONMENT === 'production'
      ? 'https://buy.moonpay.com'
      : 'https://buy-sandbox.moonpay.com',
    
    // Widget customization
    theme: 'dark',
    // Keep MoonPay accents aligned with the wallet design (Tailwind `xcannes-green`).
    // Can be overridden per environment via MOONPAY_COLOR_CODE.
    colorCode: process.env.MOONPAY_COLOR_CODE || '#16a34a',
    language: 'fr',
    
    // URLs de redirection
    redirectUrl: process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:2500',

    // Tag XRPL pour identifier les achats MoonPay on-chain (fallback XRP)
    walletAddressTag: Number(process.env.MOONPAY_TAG_XRP || process.env.MOONPAY_TAG || 589),
  },

  // MongoDB configuration
  mongodb: {
    uri: process.env.MONGODB_URI || 'mongodb://localhost:27017/xcannes',
    options: {
      useNewUrlParser: true,
      useUnifiedTopology: true,
    },
  },

  // CORS configuration
  cors: {
    origin: [
      ...(process.env.NODE_ENV !== 'production' ? ['http://localhost:2500'] : []),
      process.env.NEXT_PUBLIC_APP_URL,
    ].filter(Boolean),
    credentials: true,
  },

  // Rate limiting
  rateLimit: {
    windowMs: 15 * 60 * 1000, // 15 minutes
    max: 100, // Limite 100 requêtes par IP par fenêtre
  },

  // Logging
  logging: {
    level: process.env.LOG_LEVEL || 'info',
    file: 'logs/moonpay.log',
  },

  // Security
  security: {
    webhookSecret: process.env.MOONPAY_WEBHOOK_SECRET,
  },
};
