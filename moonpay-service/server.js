const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const rateLimit = require('express-rate-limit');
const bodyParser = require('body-parser');
const mongoose = require('mongoose');

const config = require('./config/moonpay.config');
const logger = require('./utils/logger');
const { handleError } = require('./utils/errorHandler');

// Import routes
const kycRoutes = require('./routes/kyc.routes');
const buyRoutes = require('./routes/buy.routes');
const webhookRoutes = require('./routes/webhook.routes');

// Initialiser Express
const app = express();

// ========================================
// Middleware de sécurité et configuration
// ========================================

// Helmet pour la sécurité HTTP
app.use(helmet());

// CORS
app.use(cors(config.cors));

// Body parser
app.use('/api/webhook', bodyParser.raw({ type: 'application/json' }));
app.use((req, res, next) => {
  if (req.originalUrl && req.originalUrl.startsWith('/api/webhook')) {
    return next();
  }
  return bodyParser.json({ limit: '10mb' })(req, res, next);
});
app.use(bodyParser.urlencoded({ extended: true, limit: '10mb' }));

// Rate limiting
const limiter = rateLimit(config.rateLimit);
app.use(limiter);

// Logger des requêtes
app.use((req, res, next) => {
  logger.info(`${req.method} ${req.path}`, {
    ip: req.ip,
    userAgent: req.get('user-agent'),
  });
  next();
});

// ========================================
// Connexion MongoDB
// ========================================

mongoose
  .connect(config.mongodb.uri, config.mongodb.options)
  .then(() => {
    logger.info('MongoDB connected successfully');
  })
  .catch((error) => {
    logger.error('MongoDB connection error:', error);
    process.exit(1);
  });

// ========================================
// Routes
// ========================================

// Health check
app.get('/health', (req, res) => {
  res.json({
    success: true,
    service: config.service.name,
    status: 'healthy',
    timestamp: new Date().toISOString(),
    mongodb: mongoose.connection.readyState === 1 ? 'connected' : 'disconnected',
  });
});

// Info sur le service
app.get('/', (req, res) => {
  res.json({
    success: true,
    service: config.service.name,
    version: '1.0.0',
    description: 'Service dédié pour l\'intégration MoonPay avec XCannes',
    environment: config.moonpay.environment,
    endpoints: {
      kyc: '/api/kyc/*',
      buy: '/api/buy/*',
      sell: '/api/sell/*',
      transactions: '/api/buy/transactions/*',
      webhook: '/api/webhook',
    },
  });
});

// Routes MoonPay
app.use('/api/kyc', kycRoutes);
app.use('/api', buyRoutes); // /api/buy/* et /api/sell/* et /api/transactions/*
app.use('/api/webhook', webhookRoutes);

// 404 handler
app.use((req, res) => {
  res.status(404).json({
    success: false,
    error: {
      message: 'Route not found',
      path: req.path,
    },
  });
});

// Error handler global
app.use(handleError);

// ========================================
// Démarrage du serveur
// ========================================

const PORT = config.service.port;
const HOST = config.service.host;

const server = app.listen(PORT, HOST, () => {
  logger.info(`🌙 MoonPay Service started successfully`);
  logger.info(`📍 Listening on http://${HOST}:${PORT}`);
  logger.info(`🌍 Environment: ${config.moonpay.environment}`);
  logger.info(`💳 MoonPay API: ${config.moonpay.baseUrl}`);
});

// Graceful shutdown
process.on('SIGTERM', () => {
  logger.info('SIGTERM signal received: closing HTTP server');
  server.close(() => {
    logger.info('HTTP server closed');
    mongoose.connection.close(false, () => {
      logger.info('MongoDB connection closed');
      process.exit(0);
    });
  });
});

process.on('SIGINT', () => {
  logger.info('SIGINT signal received: closing HTTP server');
  server.close(() => {
    logger.info('HTTP server closed');
    mongoose.connection.close(false, () => {
      logger.info('MongoDB connection closed');
      process.exit(0);
    });
  });
});

module.exports = app;
