/**
 * Enhanced Security Middleware for SURF Dashboard
 * Additional security layers beyond helmet and rate limiting
 */

const crypto = require('crypto');
const { body, validationResult } = require('express-validator');

/**
 * CSRF Protection Middleware
 * Generates and validates CSRF tokens for state-changing operations
 */
const csrfProtection = {
  generateToken: (req, res, next) => {
    if (!req.session) {
      req.session = {};
    }
    
    // Generate CSRF token
    const token = crypto.randomBytes(32).toString('hex');
    req.session.csrfToken = token;
    
    // Add token to response headers for frontend access
    res.setHeader('X-CSRF-Token', token);
    
    next();
  },

  validateToken: (req, res, next) => {
    const token = req.headers['x-csrf-token'] || req.body._csrf;
    const sessionToken = req.session?.csrfToken;

    if (!token || !sessionToken || token !== sessionToken) {
      return res.status(403).json({
        error: 'CSRF_TOKEN_INVALID',
        message: 'Invalid or missing CSRF token'
      });
    }

    next();
  }
};

/**
 * Enhanced Input Validation and Sanitization
 */
const inputValidation = {
  // Sanitize SQL injection attempts
  sanitizeSQL: (req, res, next) => {
    const sqlPatterns = [
      /('|(\\')|(;)|(\\\\)|(\\))|(\/\*)|\*\/)/gi,
      /(union|select|insert|delete|update|drop|create|alter|exec|execute)/gi,
      /(<script|<\/script>|javascript:|vbscript:|onload|onerror)/gi
    ];

    const sanitizeValue = (value) => {
      if (typeof value === 'string') {
        for (const pattern of sqlPatterns) {
          if (pattern.test(value)) {
            return value.replace(pattern, '');
          }
        }
      }
      return value;
    };

    // Sanitize query parameters
    for (const key in req.query) {
      req.query[key] = sanitizeValue(req.query[key]);
    }

    // Sanitize body parameters
    for (const key in req.body) {
      req.body[key] = sanitizeValue(req.body[key]);
    }

    next();
  },

  // System name validation for dashboard routes
  validateSystemName: [
    body('systemName').optional().isIn(['jscp', 'ussd', 'mpu', 'jmg', 'pts'])
      .withMessage('Invalid system name'),
    (req, res, next) => {
      const errors = validationResult(req);
      if (!errors.isEmpty()) {
        return res.status(400).json({
          error: 'VALIDATION_ERROR',
          details: errors.array()
        });
      }
      next();
    }
  ],

  // Date range validation
  validateDateRange: [
    body('startDate').optional().isISO8601().withMessage('Invalid start date format'),
    body('endDate').optional().isISO8601().withMessage('Invalid end date format'),
    (req, res, next) => {
      const errors = validationResult(req);
      if (!errors.isEmpty()) {
        return res.status(400).json({
          error: 'VALIDATION_ERROR',
          details: errors.array()
        });
      }
      next();
    }
  ]
};

/**
 * Request Logging and Monitoring
 */
const securityLogging = (req, res, next) => {
  const startTime = Date.now();
  
  // Log security-relevant request details
  const logData = {
    timestamp: new Date().toISOString(),
    method: req.method,
    url: req.url,
    ip: req.ip,
    userAgent: req.get('User-Agent'),
    referer: req.get('Referer'),
    userId: req.user?.userId,
    username: req.user?.username
  };

  // Log suspicious patterns
  const suspiciousPatterns = [
    /\.\./g,                    // Directory traversal
    /<script/gi,                // XSS attempts
    /union\s+select/gi,         // SQL injection
    /javascript:/gi,            // JavaScript injection
    /(exec|eval|system)/gi      // Code execution attempts
  ];

  const isSuspicious = suspiciousPatterns.some(pattern => 
    pattern.test(req.url) || 
    pattern.test(JSON.stringify(req.body)) ||
    pattern.test(JSON.stringify(req.query))
  );

  if (isSuspicious) {
    console.warn('SUSPICIOUS_REQUEST:', logData);
  }

  // Track response time
  res.on('finish', () => {
    const responseTime = Date.now() - startTime;
    if (responseTime > 5000) { // Log slow requests
      console.warn('SLOW_REQUEST:', { ...logData, responseTime, statusCode: res.statusCode });
    }
  });

  next();
};

/**
 * Enhanced Headers Security
 */
const securityHeaders = (req, res, next) => {
  // Additional security headers beyond helmet
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('X-XSS-Protection', '1; mode=block');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Permissions-Policy', 'geolocation=(), microphone=(), camera=()');
  
  // Content Security Policy
  res.setHeader('Content-Security-Policy', [
    "default-src 'self'",
    "script-src 'self' 'unsafe-inline' 'unsafe-eval'",
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: https:",
    "connect-src 'self'",
    "font-src 'self'",
    "object-src 'none'",
    "media-src 'self'",
    "frame-src 'none'"
  ].join('; '));

  next();
};

/**
 * IP Whitelist/Blacklist (configurable)
 */
const ipFiltering = {
  whitelist: process.env.IP_WHITELIST?.split(',') || [],
  blacklist: process.env.IP_BLACKLIST?.split(',') || [],

  middleware: (req, res, next) => {
    const clientIP = req.ip;

    // Check blacklist first
    if (ipFiltering.blacklist.includes(clientIP)) {
      return res.status(403).json({
        error: 'IP_BLOCKED',
        message: 'Your IP address is blocked'
      });
    }

    // If whitelist is configured, only allow whitelisted IPs
    if (ipFiltering.whitelist.length > 0 && !ipFiltering.whitelist.includes(clientIP)) {
      return res.status(403).json({
        error: 'IP_NOT_WHITELISTED',
        message: 'Your IP address is not authorized'
      });
    }

    next();
  }
};

/**
 * Rate Limiting by User ID (additional to IP-based limiting)
 */
const userRateLimiting = {
  userRequests: new Map(),
  windowMs: 5 * 60 * 1000, // 5 minutes
  maxRequestsPerUser: 300,

  middleware: (req, res, next) => {
    if (!req.user?.userId) {
      return next(); // Skip for unauthenticated requests
    }

    const userId = req.user.userId;
    const now = Date.now();
    const windowStart = now - userRateLimiting.windowMs;

    // Get or create user request history
    if (!userRateLimiting.userRequests.has(userId)) {
      userRateLimiting.userRequests.set(userId, []);
    }

    const userHistory = userRateLimiting.userRequests.get(userId);
    
    // Remove old requests outside the window
    const recentRequests = userHistory.filter(timestamp => timestamp > windowStart);
    userRateLimiting.userRequests.set(userId, recentRequests);

    // Check if user has exceeded the limit
    if (recentRequests.length >= userRateLimiting.maxRequestsPerUser) {
      return res.status(429).json({
        error: 'USER_RATE_LIMIT_EXCEEDED',
        message: `Too many requests from user ${req.user.username}`,
        retryAfter: Math.ceil(userRateLimiting.windowMs / 1000)
      });
    }

    // Add current request
    recentRequests.push(now);

    next();
  }
};

module.exports = {
  csrfProtection,
  inputValidation,
  securityLogging,
  securityHeaders,
  ipFiltering,
  userRateLimiting
};