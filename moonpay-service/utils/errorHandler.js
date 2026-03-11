const logger = require('./logger');

/**
 * Gestionnaire d'erreurs centralisé pour le service MoonPay
 */
class ErrorHandler extends Error {
  constructor(statusCode, message, details = null) {
    super(message);
    this.statusCode = statusCode;
    this.details = details;
  }
}

/**
 * Middleware Express pour gérer les erreurs
 */
const handleError = (err, req, res, next) => {
  const { statusCode = 500, message, details } = err;

  // Logger l'erreur
  logger.error('Error occurred', {
    statusCode,
    message,
    details,
    path: req.path,
    method: req.method,
    ip: req.ip,
    stack: err.stack,
  });

  // Réponse au client
  const isProduction = process.env.NODE_ENV === 'production';
  res.status(statusCode).json({
    success: false,
    error: {
      message: isProduction && statusCode >= 500 ? 'Internal server error' : message,
      ...(!isProduction && details && { details }),
      ...(!isProduction && { stack: err.stack }),
    },
  });
};

/**
 * Wrapper pour les fonctions async pour capturer les erreurs
 */
const asyncHandler = (fn) => (req, res, next) => {
  Promise.resolve(fn(req, res, next)).catch(next);
};

module.exports = {
  ErrorHandler,
  handleError,
  asyncHandler,
};
