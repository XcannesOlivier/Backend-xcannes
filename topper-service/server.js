const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const rateLimit = require('express-rate-limit');
const bodyParser = require('body-parser');

const config = require('./config/topper.config');
const logger = require('./utils/logger');
const { handleError } = require('./utils/errorHandler');

const rampRoutes = require('./routes/ramp.routes');
const webhookRoutes = require('./routes/webhook.routes');

const app = express();

app.use(helmet());
app.use(cors(config.cors));

// Body parser
// Webhook signature verification requires the raw body (Buffer).
app.use('/api/webhook', bodyParser.raw({ type: 'application/json', limit: '1mb' }));
app.use((req, res, next) => {
  if (req.originalUrl && req.originalUrl.startsWith('/api/webhook')) {
    return next();
  }
  return bodyParser.json({ limit: '1mb' })(req, res, next);
});
app.use(bodyParser.urlencoded({ extended: true, limit: '1mb' }));

const limiter = rateLimit(config.rateLimit);
app.use(limiter);

app.use((req, _res, next) => {
  logger.info(`${req.method} ${req.path}`, {
    ip: req.ip,
    userAgent: req.get('user-agent'),
  });
  next();
});

app.get('/health', (_req, res) => {
  res.json({
    success: true,
    service: config.service.name,
    status: 'healthy',
    environment: config.topper.environment,
    timestamp: new Date().toISOString(),
  });
});

app.get('/', (_req, res) => {
  res.json({
    success: true,
    service: config.service.name,
    version: '1.0.0',
    description: "Service dédié pour l'intégration Topper (Uphold) avec XCannes",
    environment: config.topper.environment,
    appUrl: config.topper.appUrl,
    endpoints: {
      buy: '/api/buy/generate-url',
      sell: '/api/sell/generate-url',
      webhook: '/api/webhook',
    },
  });
});

app.use('/api', rampRoutes);
app.use('/api/webhook', webhookRoutes);

app.use((_req, res) => {
  res.status(404).json({
    success: false,
    error: { message: 'Route not found' },
  });
});

app.use(handleError);

const PORT = config.service.port;
const HOST = config.service.host;

const server = app.listen(PORT, HOST, () => {
  logger.info('🟣 Topper Service started successfully');
  logger.info(`📍 Listening on http://${HOST}:${PORT}`);
  logger.info(`🌍 Environment: ${config.topper.environment}`);
  logger.info(`🧩 Topper app URL: ${config.topper.appUrl}`);
});

process.on('SIGTERM', () => {
  logger.info('SIGTERM signal received: closing HTTP server');
  server.close(() => {
    logger.info('HTTP server closed');
    process.exit(0);
  });
});

process.on('SIGINT', () => {
  logger.info('SIGINT signal received: closing HTTP server');
  server.close(() => {
    logger.info('HTTP server closed');
    process.exit(0);
  });
});

module.exports = app;
