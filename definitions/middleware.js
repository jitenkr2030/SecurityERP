'use strict';

// =================================================================
// Middleware — Request Processing Pipeline
// =================================================================

const jwt = require('jsonwebtoken');
const bcrypt = require('bcryptjs');
const rateLimit = require('express-rate-limit');

// --- JWT Authentication Middleware ---
AUTH = function(roles) {
  return function(req, res, next) {

    // Skip auth for public routes
    if (req.url.startsWith('/api/auth/login') || req.url.startsWith('/api/auth/register')) {
      return next();
    }

    const authHeader = req.headers['authorization'];
    const token = authHeader && authHeader.startsWith('Bearer ') ? authHeader.substring(7) : null;

    if (!token) {
      res.status(401).json({ success: false, error: 'Access token required' });
      return;
    }

    try {
      const decoded = jwt.verify(token, CONF('jwt-secret'));
      req.user = decoded;

      // Role-based access control
      if (roles && roles.length > 0) {
        const allowedRoles = Array.isArray(roles) ? roles : [roles];
        if (!allowedRoles.includes(decoded.role)) {
          res.status(403).json({ success: false, error: 'Insufficient permissions' });
          return;
        }
      }

      next();
    } catch (err) {
      if (err.name === 'TokenExpiredError') {
        res.status(401).json({ success: false, error: 'Token expired', code: 'TOKEN_EXPIRED' });
      } else {
        res.status(401).json({ success: false, error: 'Invalid token' });
      }
    }
  };
};

// --- Password Hashing Utility ---
HASH_PASSWORD = function(password) {
  const salt = bcrypt.genSaltSync(12);
  return bcrypt.hashSync(password, salt);
};

COMPARE_PASSWORD = function(password, hash) {
  return bcrypt.compareSync(password, hash);
};

// --- Token Generation Utility ---
GENERATE_TOKEN = function(payload, expiresIn) {
  return jwt.sign(payload, CONF('jwt-secret'), {
    expiresIn: expiresIn || CONF('jwt-expires')
  });
};

GENERATE_REFRESH_TOKEN = function(payload) {
  return jwt.sign(payload, CONF('jwt-secret'), {
    expiresIn: CONF('jwt-refresh-expires')
  });
};

// --- Request Logger Middleware ---
REQUEST_LOGGER = function(req, res, next) {
  const start = Date.now();
  const method = req.method;
  const url = req.url;
  const ip = req.headers['x-forwarded-for'] || req.connection.remoteAddress;

  res.on('finish', function() {
    const duration = Date.now() - start;
    const status = res.statusCode;
    const logLine = `${method} ${url} ${status} ${duration}ms ${ip}`;

    if (status >= 500) {
      F.logger.error(logLine);
    } else if (status >= 400) {
      F.logger.warn(logLine);
    } else {
      F.logger.info(logLine);
    }
  });

  next();
};

// --- Rate Limiter ---
API_RATE_LIMITER = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 100,
  standardHeaders: true,
  legacyHeaders: false,
  message: { success: false, error: 'Too many requests. Please try again later.' },
  keyGenerator: function(req) {
    return req.headers['x-forwarded-for'] || req.connection.remoteAddress;
  }
});

AUTH_RATE_LIMITER = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 10,
  standardHeaders: true,
  legacyHeaders: false,
  message: { success: false, error: 'Too many login attempts. Please try again later.' }
});

// --- Input Sanitization ---
SANITIZE_INPUT = function(input) {
  if (typeof input === 'string') {
    return input.replace(/[<>]/g, '').trim();
  }
  if (typeof input === 'object' && input !== null) {
    const sanitized = {};
    for (const key of Object.keys(input)) {
      sanitized[key] = SANITIZE_INPUT(input[key]);
    }
    return sanitized;
  }
  return input;
};

// --- Pagination Helper ---
PAGINATE = function(query) {
  let page = parseInt(query.page) || 1;
  let limit = parseInt(query.limit) || CONSTANTS.DEFAULT_PAGE_SIZE;

  page = Math.max(1, page);
  limit = Math.min(Math.max(1, limit), CONSTANTS.MAX_PAGE_SIZE);

  const skip = (page - 1) * limit;

  return { page, limit, skip };
};

// --- Standard API Response ---
SUCCESS_RESPONSE = function(res, data, message, statusCode) {
  return res.status(statusCode || 200).json({
    success: true,
    message: message || 'Operation successful',
    data: data
  });
};

ERROR_RESPONSE = function(res, message, statusCode, errors) {
  return res.status(statusCode || 500).json({
    success: false,
    error: message || 'Internal server error',
    errors: errors || null
  });
};

PAGINATED_RESPONSE = function(res, data, total, page, limit) {
  return res.status(200).json({
    success: true,
    data: data,
    pagination: {
      total: total,
      page: page,
      limit: limit,
      pages: Math.ceil(total / limit)
    }
  });
};

// --- Maintenance Mode Check ---
MAINTENANCE_CHECK = function(req, res, next) {
  if (CONSTANTS.MAINTENANCE_MODE && !req.url.startsWith('/admin')) {
    return res.status(503).json({
      success: false,
      error: CONSTANTS.MAINTENANCE_MESSAGE
    });
  }
  next();
};
