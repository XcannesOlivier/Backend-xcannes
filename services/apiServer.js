require('dotenv').config({ path: require('path').resolve(__dirname, '../.env') });

const express = require('express');
const cors = require('cors');
const Stripe = require('stripe');
const { XummSdk } = require('xumm-sdk');
const { Client: XrplClient } = require('xrpl');

const { xrplRequest } = require('./xrplClient');
const { getJSON } = require('../utils/cacheClient');
const { fetchOrderbook } = require('../utils/xrplHelpers');
const settings = require('../config/settings.json');

const PORT = Number(process.env.API_PORT || 3001);
const ALLOWED_ORIGINS = process.env.ALLOWED_ORIGINS || '*';
const FRONTEND_URL = process.env.FRONTEND_URL || process.env.NEXT_PUBLIC_RETURN_URL_WEB || 'https://xcannes.com';
const XRPL_NETWORK = process.env.XRPL_NETWORK || 'wss://xrplcluster.com';

const RLUSD_ISSUER = 'rLSnM5KHoCZXgXX8jYzuqg1cRtmCE1XMhC';

const stripeSecret = process.env.STRIPE_SECRET_KEY;
const stripeWebhookSecret = process.env.STRIPE_WEBHOOK_SECRET;
const stripe = stripeSecret ? new Stripe(stripeSecret) : null;

let xummClient = null;

const MARKET_DATA_BASE_URL = process.env.MARKET_DATA_BASE_URL || 'http://127.0.0.1:3003';

function getXummClient() {
  if (xummClient) return xummClient;
  if (!process.env.XUMM_API_KEY || !process.env.XUMM_API_SECRET) {
    return null;
  }
  xummClient = new XummSdk(process.env.XUMM_API_KEY, process.env.XUMM_API_SECRET);
  return xummClient;
}

// Simple in-memory rate limiter
function resolveIntEnv(name, fallback) {
  const value = process.env[name];
  if (!value) return fallback;
  const parsed = parseInt(value, 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}

function createRateLimiter({ windowMs, max, envWindowVar, envMaxVar, label }) {
  const resolvedWindow = resolveIntEnv(envWindowVar, windowMs);
  const resolvedMax = resolveIntEnv(envMaxVar, max);
  const hits = new Map();
  let lastCleanup = Date.now();

  return (req, res, next) => {
    const ip = req.ip || req.headers['x-forwarded-for'] || req.connection.remoteAddress || 'unknown';
    const now = Date.now();
    const windowDuration = resolveIntEnv(envWindowVar, resolvedWindow);
    const maxHits = resolveIntEnv(envMaxVar, resolvedMax);
    const entry = hits.get(ip) || { count: 0, reset: now + windowDuration };

    if (now > entry.reset) {
      entry.count = 0;
      entry.reset = now + windowDuration;
    }

    entry.count += 1;
    hits.set(ip, entry);

    // Opportunistic cleanup to éviter accumulation mémoire
    if (hits.size > 1000 || now - lastCleanup > windowDuration) {
      for (const [key, value] of hits.entries()) {
        if (now > value.reset) {
          hits.delete(key);
        }
      }
      lastCleanup = now;
    }

    if (entry.count > maxHits) {
      console.warn(
        `[RateLimit] ${label || 'endpoint'} threshold exceeded`,
        {
          ip,
          limit: maxHits,
          windowMs: windowDuration,
          retryAfter: Math.ceil((entry.reset - now) / 1000),
        }
      );
      return res.status(429).json({ error: 'Too many requests', retryAfter: Math.ceil((entry.reset - now) / 1000) });
    }

    next();
  };
}

const rateLimiters = {
  xummConnect: createRateLimiter({
    windowMs: 60 * 60 * 1000,
    max: 10,
    envWindowVar: 'RATE_LIMIT_XUMM_CONNECT_WINDOW_MS',
    envMaxVar: 'RATE_LIMIT_XUMM_CONNECT_MAX',
    label: 'xumm_connect',
  }),
  xummSign: createRateLimiter({
    windowMs: 60 * 60 * 1000,
    max: 20,
    envWindowVar: 'RATE_LIMIT_XUMM_SIGN_WINDOW_MS',
    envMaxVar: 'RATE_LIMIT_XUMM_SIGN_MAX',
    label: 'xumm_sign',
  }),
  balance: createRateLimiter({
    windowMs: 60 * 1000,
    max: 30,
    envWindowVar: 'RATE_LIMIT_BALANCE_WINDOW_MS',
    envMaxVar: 'RATE_LIMIT_BALANCE_MAX',
    label: 'xumm_balance',
  }),
  checkout: createRateLimiter({
    windowMs: 60 * 60 * 1000,
    max: 5,
    envWindowVar: 'RATE_LIMIT_CHECKOUT_WINDOW_MS',
    envMaxVar: 'RATE_LIMIT_CHECKOUT_MAX',
    label: 'stripe_checkout',
  }),
};

const app = express();
app.set('trust proxy', true);

const corsOptions = {
  origin: (origin, callback) => {
    if (!origin || ALLOWED_ORIGINS === '*') return callback(null, true);
    const allowed = ALLOWED_ORIGINS.split(',').map(o => o.trim());
    return allowed.includes(origin) ? callback(null, true) : callback(new Error('Not allowed by CORS'));
  },
  methods: ['GET', 'POST', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization', 'Stripe-Signature'],
};
app.use(cors(corsOptions));

app.use('/stripe/webhook', express.raw({ type: 'application/json' }));
app.use((req, res, next) => {
  if (req.originalUrl === '/stripe/webhook') {
    return next();
  }
  return express.json({ limit: '1mb' })(req, res, next);
});
app.use(express.urlencoded({ extended: false }));

app.use((req, res, next) => {
  if (req.method === 'OPTIONS') {
    return res.sendStatus(204);
  }
  next();
});

app.use('/api/v1', async (req, res, next) => {
  try {
    const targetUrl = `${MARKET_DATA_BASE_URL}${req.originalUrl}`;

    const headers = {
      'Content-Type': 'application/json',
    };

    const options = {
      method: req.method,
      headers,
    };

    if (!['GET', 'HEAD'].includes(req.method)) {
      options.body = JSON.stringify(req.body ?? {});
    }

    const response = await fetch(targetUrl, options);
    const text = await response.text();

    response.headers.forEach((value, key) => {
      if (!['transfer-encoding'].includes(key.toLowerCase())) {
        res.setHeader(key, value);
      }
    });

    res.status(response.status).send(text);
  } catch (error) {
    console.error('❌ Proxy /api/v1 erreur', error);
    next(error);
  }
});

app.get('/health', async (_req, res) => {
  res.json({
    status: 'ok',
    timestamp: new Date().toISOString(),
    services: {
      xrpl: 'connected',
      pairs: settings.pairs.length,
    },
  });
});

app.get('/pairs', async (_req, res) => {
  res.json({
    pairs: settings.pairs.map(p => ({
      base: p.base,
      counter: p.counter,
      issuer: p.issuer,
      counterIssuer: p.counterIssuer,
    })),
  });
});

app.get('/orderbook', async (req, res) => {
  try {
    const base = req.query.base || 'XCS';
    const counter = req.query.counter || 'XRP';

    const pair = settings.pairs.find(p => p.base === base && p.counter === counter);
    if (!pair) {
      return res.status(404).json({ error: 'Paire non trouvée' });
    }

    const cacheKey = `${pair.base}_${pair.counter}`;
    const cached = await getJSON(`orderbook:${cacheKey}`);
    if (cached) {
      return res.json({ pair: `${base}/${counter}`, source: 'cache', ...cached });
    }

    const toCurrency = (code, issuer) => (code === 'XRP' ? { currency: 'XRP' } : { currency: code, issuer });

    const response = await xrplRequest({
      command: 'book_offers',
      taker_gets: toCurrency(pair.base, pair.issuer),
      taker_pays: toCurrency(pair.counter, pair.counterIssuer),
      limit: 20,
      ledger_index: 'validated',
    });

    res.json({
      pair: `${base}/${counter}`,
      offers: response.result.offers || [],
      timestamp: new Date().toISOString(),
    });
  } catch (error) {
    console.error('❌ /orderbook error', error);
    res.status(500).json({ error: 'Erreur serveur' });
  }
});

app.get('/stable-swap/pairs', async (_req, res) => {
  res.json({
    pairs: STABLE_SWAP_PAIRS.map((pair) => ({
      id: pair.id,
      label: pair.label,
      description: pair.description,
      provider: pair.provider || null,
      from: pair.from,
      to: pair.to,
      minAmount: pair.minAmount,
      maxAmount: pair.maxAmount,
      feeBps: pair.feeBps,
      orderbook: pair.orderbook.cacheKey,
    })),
  });
});

app.get('/stable-swap/quote', async (req, res) => {
  try {
    const from = String(req.query.from || '').toUpperCase();
    const to = String(req.query.to || '').toUpperCase();
    const amount = Number(req.query.amount || '0');

    if (!from || !to || from === to) {
      return res.status(400).json({ error: 'Invalid from/to parameters' });
    }
    if (!Number.isFinite(amount) || amount <= 0) {
      return res.status(400).json({ error: 'Invalid amount parameter' });
    }

    const pair = STABLE_SWAP_PAIRS.find(
      (p) =>
        (p.from.currency === from && p.to.currency === to) ||
        (p.from.currency === to && p.to.currency === from),
    );

    if (!pair) {
      return res.status(404).json({ error: 'Pair not supported' });
    }

    if (amount < pair.minAmount || amount > pair.maxAmount) {
      return res
        .status(400)
        .json({ error: `Amount must be between ${pair.minAmount} and ${pair.maxAmount}` });
    }

    const direct = pair.from.currency === from && pair.to.currency === to;
    const reverse = pair.from.currency === to && pair.to.currency === from;
    const direction = direct ? 'forward' : reverse ? 'reverse' : null;
    if (!direction) {
      return res.status(400).json({ error: 'Unsupported direction for this pair' });
    }

    let orderbook =
      normalizeOrderbook(await getJSON(`orderbook:${pair.orderbook.cacheKey}`), pair.orderbook.cacheKey) ||
      normalizeOrderbook(
        await fetchOrderbook(
          {
            base: pair.orderbook.base,
            counter: pair.orderbook.counter,
            issuer: pair.orderbook.issuer,
            counterIssuer: pair.orderbook.counterIssuer,
          },
          20,
        ),
        pair.orderbook.cacheKey,
      );

    if (!orderbook || orderbook.asks.length === 0 || orderbook.bids.length === 0) {
      return res.status(503).json({ error: 'No liquidity available for this pair' });
    }

    const bestAsk = orderbook.asks[0].price;
    const bestBid = orderbook.bids[0].price;
    const midPrice = (bestAsk + bestBid) / 2;
    const spread = bestAsk - bestBid;
    const spreadPercent = spread / midPrice;

    let rate; // to currency per 1 unit of "from"
    if (direction === 'forward') {
      // from RLUSD -> to XRP (orderbook price is RLUSD per XRP)
      rate = 1 / midPrice;
    } else {
      rate = midPrice;
    }

    const amountOut = amount * rate;
    const fee = (pair.feeBps / 10000) * amount;
    const amountOutAfterFee = amountOut * (1 - pair.feeBps / 10000);

    res.json({
      pair: {
        id: pair.id,
        label: pair.label,
        direction,
        provider: pair.provider || null,
        from: {
          currency: from,
          issuer: direct ? pair.from.issuer : pair.to.issuer,
          icon: direct ? pair.from.icon : pair.to.icon,
        },
        to: {
          currency: to,
          issuer: direct ? pair.to.issuer : pair.from.issuer,
          icon: direct ? pair.to.icon : pair.from.icon,
        },
      },
      amountIn: amount,
      amountOut,
      amountOutAfterFee,
      rate,
      inverseRate: rate ? 1 / rate : null,
      fee,
      feePercent: pair.feeBps / 100,
      spread,
      spreadPercent,
      bestAsk,
      bestBid,
      timestamp: orderbook.timestamp,
      source: orderbook.source,
    });
  } catch (error) {
    console.error('❌ /stable-swap/quote error', error);
    res.status(500).json({ error: 'Failed to compute quote', message: error.message });
  }
});

app.post('/xumm/connect', rateLimiters.xummConnect, async (req, res) => {
  const xumm = getXummClient();
  if (!xumm) {
    return res.status(500).json({ error: 'XUMM not configured' });
  }

  try {
    const { returnUrl } = req.body || {};
    const payload = await xumm.payload.create({
      txjson: { TransactionType: 'SignIn' },
      options: {
        submit: false,
        return_url: {
          web: returnUrl || FRONTEND_URL,
        },
      },
      custom_meta: {
        identifier: `xcannes_connect_${Date.now()}`,
        blob: { purpose: 'Connect wallet to XCANNES DEX' },
      },
    });

    res.json({
      uuid: payload.uuid,
      qrUrl: payload.refs.qr_png,
      qrSvg: payload.refs.qr_svg,
      deepLink: payload.next.always,
      websocket: payload.refs.websocket_status,
      expiresIn: 300,
    });
  } catch (error) {
    console.error('❌ xumm/connect failed', error);
    res.status(500).json({ error: 'Failed to create XUMM connection', message: error.message });
  }
});

app.get('/xumm/check', async (req, res) => {
  const xumm = getXummClient();
  if (!xumm) {
    return res.status(500).json({ error: 'XUMM not configured' });
  }

  const { uuid } = req.query;
  if (!uuid) {
    return res.status(400).json({ error: 'Missing uuid parameter' });
  }

  try {
    const payload = await xumm.payload.get(uuid);
    const wallet = payload.meta.signed && payload.response ? payload.response.account : null;

    res.json({
      signed: payload.meta.signed,
      resolved: payload.meta.resolved,
      expired: payload.meta.expired,
      wallet,
      returnUrl: payload.response?.return_url,
    });
  } catch (error) {
    console.error('❌ xumm/check failed', error);
    res.status(500).json({ error: 'Failed to check XUMM status', message: error.message });
  }
});

app.post('/xumm/sign', rateLimiters.xummSign, async (req, res) => {
  const xumm = getXummClient();
  if (!xumm) {
    return res.status(500).json({ error: 'XUMM not configured' });
  }

  const { txjson, userToken } = req.body || {};
  if (!txjson) {
    return res.status(400).json({ error: 'Missing txjson parameter' });
  }

  try {
    const payload = await xumm.payload.create({
      txjson,
      options: {
        submit: true,
        return_url: {
          web: process.env.XUMM_RETURN_URL_WEB || FRONTEND_URL,
        },
      },
      custom_meta: {
        identifier: `xcannes_tx_${Date.now()}`,
        blob: { purpose: 'Sign transaction on XCANNES DEX' },
      },
      ...(userToken && { user_token: userToken }),
    });

    res.json({
      uuid: payload.uuid,
      qrUrl: payload.refs.qr_png,
      qrSvg: payload.refs.qr_svg,
      deepLink: payload.next.always,
      websocket: payload.refs.websocket_status,
      expiresIn: 300,
    });
  } catch (error) {
    console.error('❌ xumm/sign failed', error);
    res.status(500).json({ error: 'Failed to create signature request', message: error.message });
  }
});

app.get('/xumm/balance', rateLimiters.balance, async (req, res) => {
  const { address } = req.query;
  if (!address) {
    return res.status(400).json({ error: 'Missing address parameter' });
  }
  if (!address.startsWith('r') || address.length < 25) {
    return res.status(400).json({ error: 'Invalid XRPL address format' });
  }

  const client = new XrplClient(XRPL_NETWORK);
  try {
    await client.connect();
    const accountInfo = await client.request({ command: 'account_info', account: address, ledger_index: 'validated' });
    const xrpBalance = parseFloat(accountInfo.result.account_data.Balance) / 1_000_000;

    const accountLines = await client.request({ command: 'account_lines', account: address, ledger_index: 'validated' });
    const tokens = accountLines.result.lines.map(line => ({
      currency: line.currency,
      value: parseFloat(line.balance),
      issuer: line.account,
      limit: parseFloat(line.limit),
    }));

    res.json({
      address,
      xrp: xrpBalance,
      tokens,
      timestamp: new Date().toISOString(),
    });
  } catch (error) {
    if (error.data?.error === 'actNotFound') {
      return res.status(404).json({ error: 'Account not found', message: 'This XRPL address is not activated' });
    }
    console.error('❌ xumm/balance failed', error);
    res.status(500).json({ error: 'Failed to fetch balance', message: error.message });
  } finally {
    if (client.isConnected()) {
      await client.disconnect();
    }
  }
});

app.post('/stripe/checkout-session', rateLimiters.checkout, async (req, res) => {
  if (!stripe) {
    return res.status(500).json({ error: 'Stripe payment not configured' });
  }

  try {
    const { walletAddress, xcsAmount = 100, packageType = 'basic', email } = req.body || {};

    const pricePerXCS = parseFloat(process.env.XCS_PRICE_USD || '0.10');
    const totalAmount = Math.round(Number(xcsAmount) * pricePerXCS * 100);
    const origin = req.get('origin') || FRONTEND_URL;
    const imageUrl = `${origin.replace(/\/$/, '')}/assets/img/xcs-logo.png`;

    const session = await stripe.checkout.sessions.create({
      payment_method_types: ['card'],
      mode: 'payment',
      line_items: [
        {
          price_data: {
            currency: 'usd',
            product_data: {
              name: `XCS Token Pack - ${xcsAmount} XCS`,
              description: `Purchase of ${xcsAmount} XCS tokens on XCANNES DEX`,
              images: [imageUrl],
            },
            unit_amount: totalAmount,
          },
          quantity: 1,
        },
      ],
      metadata: {
        walletAddress: walletAddress || 'unknown',
        xcsAmount: String(xcsAmount),
        packageType,
        timestamp: new Date().toISOString(),
      },
      customer_email: email || undefined,
      success_url: `${origin.replace(/\/$/, '')}/success?session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${origin.replace(/\/$/, '')}/cancel`,
      expires_at: Math.floor(Date.now() / 1000) + 1800,
    });

    res.json({ id: session.id, url: session.url });
  } catch (error) {
    console.error('❌ stripe/checkout-session failed', error);
    res.status(500).json({ error: error.message });
  }
});

app.post('/stripe/webhook', async (req, res) => {
  if (!stripe || !stripeWebhookSecret) {
    return res.status(500).json({ error: 'Stripe webhook not configured' });
  }

  const signature = req.headers['stripe-signature'];
  let event;

  try {
    event = stripe.webhooks.constructEvent(req.body, signature, stripeWebhookSecret);
  } catch (err) {
    console.error('❌ stripe/webhook verify failed', err);
    return res.status(400).json({ error: `Webhook Error: ${err.message}` });
  }

  try {
    switch (event.type) {
      case 'customer.subscription.created':
        handleSubscriptionCreated(event.data.object);
        break;
      case 'customer.subscription.updated':
        handleSubscriptionUpdated(event.data.object);
        break;
      case 'customer.subscription.deleted':
        handleSubscriptionDeleted(event.data.object);
        break;
      case 'invoice.paid':
        handleInvoicePaid(event.data.object);
        break;
      case 'invoice.payment_failed':
        handleInvoicePaymentFailed(event.data.object);
        break;
      case 'checkout.session.completed':
        handleCheckoutCompleted(event.data.object);
        break;
      default:
        console.log('ℹ️ Stripe webhook event ignored:', event.type);
    }

    res.json({ received: true });
  } catch (error) {
    console.error('❌ stripe/webhook handler failed', error);
    res.status(500).json({ error: 'Webhook processing failed' });
  }
});

function handleSubscriptionCreated(subscription) {
  console.log('📬 Subscription created', subscription.id, subscription.status);
}
function handleSubscriptionUpdated(subscription) {
  console.log('📬 Subscription updated', subscription.id, subscription.status);
}
function handleSubscriptionDeleted(subscription) {
  console.log('📬 Subscription deleted', subscription.id);
}
function handleInvoicePaid(invoice) {
  console.log('💰 Invoice paid', invoice.id, invoice.amount_paid);
}
function handleInvoicePaymentFailed(invoice) {
  console.warn('⚠️ Invoice payment failed', invoice.id, invoice.amount_due);
}
function handleCheckoutCompleted(session) {
  console.log('✅ Checkout completed', session.id, session.amount_total, session.currency);
}

app.use((err, _req, res, _next) => {
  console.error('❌ API server error', err);
  res.status(500).json({ error: 'Internal server error' });
});

const server = app.listen(PORT, '0.0.0.0', () => {
  console.log(`✅ API Server lancé sur http://0.0.0.0:${PORT}`);
  console.log(`📡 Routes disponibles :`);
  console.log(`   GET /health`);
  console.log(`   GET /pairs`);
  console.log(`   GET /orderbook?base=XCS&counter=XRP`);
  console.log(`   POST /xumm/connect`);
  console.log(`   GET /xumm/check?uuid=...`);
  console.log(`   POST /xumm/sign`);
  console.log(`   GET /xumm/balance?address=rXXXX`);
  console.log(`   POST /stripe/checkout-session`);
  console.log(`   POST /stripe/webhook`);
});

process.on('SIGINT', () => {
  console.log('\n🛑 Arrêt du serveur API...');
  server.close(() => {
    console.log('✅ API Server arrêté');
    process.exit(0);
  });
});
const STABLE_SWAP_PAIRS = [
  {
    id: 'RLUSD_XRP',
    label: 'RLUSD ↔ XRP',
    description: 'Exchange Ripple USD against XRP instantly',
    provider: 'Ripple USD',
    from: {
      currency: 'RLUSD',
      issuer: RLUSD_ISSUER,
      icon: '🏦',
    },
    to: {
      currency: 'XRP',
      issuer: null,
      icon: '⚡',
    },
    orderbook: {
      base: 'XRP',
      counter: 'RLUSD',
      issuer: null,
      counterIssuer: RLUSD_ISSUER,
      cacheKey: 'XRP_RLUSD',
    },
    minAmount: 10,
    maxAmount: 50000,
    feeBps: 15,
  },
];

function normalizeOrderbook(raw, fallbackKey) {
  if (!raw) return null;
  const mapRows = (rows = []) =>
    rows
      .map((row) => {
        const price = Number(row.price);
        const amount = Number(row.amount || row.quantity || 0);
        const total =
          row.total !== undefined ? Number(row.total) : Number((price || 0) * amount);
        if (!Number.isFinite(price) || !Number.isFinite(amount)) {
          return null;
        }
        return { price, amount, total };
      })
      .filter(Boolean);

  return {
    asks: mapRows(raw.asks),
    bids: mapRows(raw.bids),
    timestamp: raw.timestamp || Date.now(),
    source: raw.source || (fallbackKey ? `orderbook:${fallbackKey}` : 'unknown'),
  };
}
