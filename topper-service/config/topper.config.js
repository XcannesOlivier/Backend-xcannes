// ========================================
// 🟣 Topper Service - Configuration
// ========================================

const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '../../.env') });

function normalizeEnvString(value) {
  if (value == null) return '';
  return String(value).trim();
}

function resolveBoolEnv(name, fallback) {
  const raw = normalizeEnvString(process.env[name]);
  if (!raw) return fallback;
  const normalized = raw.toLowerCase();
  if (['true', '1', 'yes', 'y', 'on'].includes(normalized)) return true;
  if (['false', '0', 'no', 'n', 'off'].includes(normalized)) return false;
  return fallback;
}

const environment = normalizeEnvString(process.env.TOPPER_ENVIRONMENT || 'sandbox').toLowerCase();
const isProduction = environment === 'production';

module.exports = {
  service: {
    name: 'topper-service',
    port: process.env.TOPPER_SERVICE_PORT || 3020,
    host: process.env.TOPPER_SERVICE_HOST || 'localhost',
  },

  webhooks: {
    // Disabled by default until Topper provides a webhook verification public key.
    enabled: resolveBoolEnv('TOPPER_WEBHOOK_ENABLED', false),
    // Dev-only escape hatch: accept webhooks without signature verification.
    // Never enable this in production.
    allowUnverifiedInDev: resolveBoolEnv('TOPPER_WEBHOOK_ALLOW_UNVERIFIED', false),
    // Public JWK provided by Topper during webhook onboarding (per URL).
    // Used to verify the `X-Topper-JWS-Signature` header.
    publicJwk: normalizeEnvString(process.env.TOPPER_WEBHOOK_PUBLIC_JWK),
  },

  topper: {
    enabled: resolveBoolEnv('TOPPER_ENABLED', true),
    environment,
    appUrl:
      normalizeEnvString(process.env.TOPPER_APP_URL) ||
      (isProduction ? 'https://app.topperpay.com' : 'https://app.sandbox.topperpay.com'),

    partnerDisplayName: normalizeEnvString(process.env.TOPPER_PARTNER_DISPLAY_NAME) || 'XCannes',
    continueUrlBase: normalizeEnvString(process.env.TOPPER_CONTINUE_URL_BASE) || normalizeEnvString(process.env.NEXT_PUBLIC_APP_URL),
    continueUrlTarget: normalizeEnvString(process.env.TOPPER_CONTINUE_URL_TARGET) || 'parent-tab',
    simulationCountry: normalizeEnvString(process.env.TOPPER_SIMULATION_COUNTRY) || '',

    // Defaults for prefill (can be overridden per request via options)
    defaultFiatAsset: normalizeEnvString(process.env.TOPPER_DEFAULT_FIAT_ASSET) || 'EUR',
    defaultCryptoAsset: normalizeEnvString(process.env.TOPPER_DEFAULT_CRYPTO_ASSET) || 'XRP',
    defaultCryptoNetwork: normalizeEnvString(process.env.TOPPER_DEFAULT_CRYPTO_NETWORK) || 'xrpl',
    defaultRecipientEditMode:
      normalizeEnvString(process.env.TOPPER_DEFAULT_RECIPIENT_EDIT_MODE) || 'only-address-and-tag',

    // On-ramp signing
    onrampWidgetId: normalizeEnvString(process.env.TOPPER_ONRAMP_WIDGET_ID),
    onrampKeyId: normalizeEnvString(process.env.TOPPER_ONRAMP_KEY_ID),
    onrampPrivateJwk: normalizeEnvString(process.env.TOPPER_ONRAMP_PRIVATE_JWK),

    // Off-ramp signing
    offrampWidgetId: normalizeEnvString(process.env.TOPPER_OFFRAMP_WIDGET_ID),
    offrampKeyId: normalizeEnvString(process.env.TOPPER_OFFRAMP_KEY_ID),
    offrampPrivateJwk: normalizeEnvString(process.env.TOPPER_OFFRAMP_PRIVATE_JWK),
  },

  cors: {
    origin: [
      ...(process.env.NODE_ENV !== 'production' ? ['http://localhost:2500'] : []),
      process.env.NEXT_PUBLIC_APP_URL,
    ].filter(Boolean),
    credentials: true,
  },

  rateLimit: {
    windowMs: 15 * 60 * 1000,
    max: 200,
  },

  logging: {
    level: process.env.LOG_LEVEL || 'info',
  },
};
