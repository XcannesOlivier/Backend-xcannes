const logger = require('./logger');

class ErrorHandler extends Error {
  constructor(statusCode, message, details = null) {
    super(message);
    this.statusCode = statusCode;
    this.details = details;
  }
}

const handleError = (err, req, res, _next) => {
  const { statusCode = 500, message, details } = err;

  logger.error('Error occurred', {
    statusCode,
    message,
    details,
    path: req.path,
    method: req.method,
    ip: req.ip,
    stack: err.stack,
  });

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

const asyncHandler = (fn) => (req, res, next) => {
  Promise.resolve(fn(req, res, next)).catch(next);
};

module.exports = {
  ErrorHandler,
  handleError,
  asyncHandler,
};

