import helmet from 'helmet';
import cors from 'cors';
import rateLimit from 'express-rate-limit';
import { Request, Response, NextFunction } from 'express';
import { config } from '../config/environment';

// Helmet configuration for security headers
export const helmetConfig = helmet({
  contentSecurityPolicy: {
    directives: {
      defaultSrc: ["'self'"],
      styleSrc: ["'self'", "'unsafe-inline'", 'https://fonts.googleapis.com'],
      fontSrc: ["'self'", 'https://fonts.gstatic.com'],
      imgSrc: ["'self'", 'data:', 'https:'],
      scriptSrc: ["'self'"],
      connectSrc: ["'self'", 'ws:', 'wss:'],
      frameSrc: ["'none'"],
      objectSrc: ["'none'"],
      upgradeInsecureRequests: [],
    },
  },
  crossOriginEmbedderPolicy: false, // Allow embedding for OAuth
  hsts: {
    maxAge: 31536000,
    includeSubDomains: true,
    preload: true,
  },
});

// CORS configuration
export const corsConfig = cors({
  origin: function (origin, callback) {
    // Allow requests with no origin (mobile apps, Postman, etc.)
    if (!origin) return callback(null, true);

    const allowedOrigins = config.CORS_ORIGIN.split(',').map((o: string) =>
      o.trim()
    );

    if (allowedOrigins.includes(origin)) {
      return callback(null, true);
    }

    return callback(new Error('Not allowed by CORS'));
  },
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'DELETE', 'PATCH', 'OPTIONS'],
  allowedHeaders: [
    'Origin',
    'X-Requested-With',
    'Content-Type',
    'Accept',
    'Authorization',
    'Cache-Control',
    'Pragma',
  ],
  exposedHeaders: ['X-Total-Count', 'X-Page-Count'],
});

// Rate limiting configuration
export const createRateLimiter = (windowMs?: number, max?: number) => {
  return rateLimit({
    windowMs: windowMs || config.RATE_LIMIT_WINDOW_MS,
    max: max || config.RATE_LIMIT_MAX_REQUESTS,
    message: {
      error: 'Too many requests from this IP, please try again later.',
      retryAfter: Math.ceil((windowMs || config.RATE_LIMIT_WINDOW_MS) / 1000),
    },
    standardHeaders: true,
    legacyHeaders: false,
    handler: (_req: Request, res: Response) => {
      res.status(429).json({
        error: 'Too many requests from this IP, please try again later.',
        retryAfter: Math.ceil((windowMs || config.RATE_LIMIT_WINDOW_MS) / 1000),
      });
    },
  });
};

// Specific rate limiters for different endpoints
export const authRateLimiter =
  process.env.NODE_ENV === 'test'
    ? (_req: any, _res: any, next: any) => next() // Disable in tests
    : createRateLimiter(15 * 60 * 1000, 5); // 5 attempts per 15 minutes

export const apiRateLimiter =
  process.env.NODE_ENV === 'test'
    ? (_req: any, _res: any, next: any) => next() // Disable in tests
    : createRateLimiter(); // Default rate limiting

export const strictRateLimiter =
  process.env.NODE_ENV === 'test'
    ? (_req: any, _res: any, next: any) => next() // Disable in tests
    : createRateLimiter(60 * 1000, 10); // 10 requests per minute

// Enhanced input sanitization middleware for XSS prevention
export const sanitizeInput = (
  req: Request,
  _res: Response,
  next: NextFunction
): void => {
  // Comprehensive XSS protection - remove dangerous patterns
  const sanitizeValue = (value: unknown): unknown => {
    if (typeof value === 'string') {
      return (
        value
          // Remove script tags and their content (both opening and closing tags)
          .replace(/<\/?script\b[^<]*(?:(?!<\/?script>)<[^<]*)*>/gi, '')
          // Remove iframe tags (both opening and closing)
          .replace(/<\/?iframe\b[^<]*(?:(?!<\/?iframe>)<[^<]*)*>/gi, '')
          // Remove object and embed tags
          .replace(/<\/?(object|embed|applet)\b[^<]*>/gi, '')
          // Remove javascript: protocol
          .replace(/javascript:/gi, '')
          // Remove data: protocol (can be used for XSS)
          .replace(/data:text\/html/gi, '')
          // Remove event handlers (onclick, onerror, etc.)
          .replace(/on\w+\s*=/gi, '')
          // Remove vbscript: protocol
          .replace(/vbscript:/gi, '')
          // Remove style tags that could contain expressions
          .replace(/<\/?style\b[^<]*>/gi, '')
          // Remove meta refresh redirects
          .replace(/<meta[^>]*http-equiv\s*=\s*["']?refresh["']?[^>]*>/gi, '')
          // Remove base tags that could redirect resources
          .replace(/<base[^>]*>/gi, '')
          // Remove link tags with javascript
          .replace(/<link[^>]*href\s*=\s*["']?javascript:[^>]*>/gi, '')
      );
    }
    if (Array.isArray(value)) {
      return value.map(item => sanitizeValue(item));
    }
    if (typeof value === 'object' && value !== null) {
      const sanitized: Record<string, unknown> = {};
      for (const [key, val] of Object.entries(value)) {
        // Sanitize both keys and values
        const sanitizedKey =
          typeof key === 'string' ? key.replace(/[^\w\s.-]/gi, '') : key;
        sanitized[sanitizedKey] = sanitizeValue(val);
      }
      return sanitized;
    }
    return value;
  };

  if (req.body) {
    req.body = sanitizeValue(req.body);
  }
  if (req.query) {
    req.query = sanitizeValue(req.query) as any;
  }
  if (req.params) {
    req.params = sanitizeValue(req.params) as Record<string, string>;
  }

  next();
};

// SQL/NoSQL injection protection middleware
export const preventInjection = (
  req: Request,
  res: Response,
  next: NextFunction
): void => {
  // Check for common injection patterns
  const checkInjection = (value: unknown): boolean => {
    if (typeof value === 'string') {
      // MongoDB injection patterns
      const mongoInjectionPatterns = [
        /\$where/i,
        /\$ne/i,
        /\$gt/i,
        /\$lt/i,
        /\$gte/i,
        /\$lte/i,
        /\$regex/i,
        /\$or/i,
        /\$and/i,
        /\$not/i,
        /\$nor/i,
        /\$exists/i,
        /\$type/i,
        /\$expr/i,
        /\$jsonSchema/i,
        /\$mod/i,
        /\$text/i,
        /\$elemMatch/i,
      ];

      // SQL injection patterns
      const sqlInjectionPatterns = [
        /(\b(SELECT|INSERT|UPDATE|DELETE|DROP|CREATE|ALTER|EXEC|EXECUTE|UNION|DECLARE)\b)/i,
        /(--|;|\/\*|\*\/|xp_|sp_)/i,
        /('|(\\')|(;)|(\-\-)|(\/\*))/i,
      ];

      // Check for MongoDB injection
      for (const pattern of mongoInjectionPatterns) {
        if (pattern.test(value)) {
          return true;
        }
      }

      // Check for SQL injection
      for (const pattern of sqlInjectionPatterns) {
        if (pattern.test(value)) {
          return true;
        }
      }
    }

    if (Array.isArray(value)) {
      return value.some(item => checkInjection(item));
    }

    if (typeof value === 'object' && value !== null) {
      // Check for MongoDB operator injection in object keys
      for (const key of Object.keys(value)) {
        if (key.startsWith('$')) {
          return true;
        }
        if (checkInjection((value as any)[key])) {
          return true;
        }
      }
    }

    return false;
  };

  // Check all input sources
  const hasInjection =
    checkInjection(req.body) ||
    checkInjection(req.query) ||
    checkInjection(req.params);

  if (hasInjection) {
    res.status(400).json({
      error: 'Invalid input detected',
      message:
        'Your request contains potentially malicious content and has been blocked.',
    });
    return;
  }

  next();
};

// Security headers middleware
export const securityHeaders = (
  _req: Request,
  res: Response,
  next: NextFunction
): void => {
  // Remove X-Powered-By header
  res.removeHeader('X-Powered-By');

  // Add custom security headers
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('X-XSS-Protection', '1; mode=block');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader(
    'Permissions-Policy',
    'geolocation=(self), microphone=(), camera=()'
  );

  next();
};

// HTTPS enforcement middleware
// Implements requirement 7.5: HTTPS/WSS enforcement for all communications
export const enforceHTTPS = (
  req: Request,
  res: Response,
  next: NextFunction
): void => {
  // Skip in development and test environments
  if (config.NODE_ENV === 'development' || config.NODE_ENV === 'test') {
    return next();
  }

  // Check if request is secure
  const isSecure =
    req.secure ||
    req.headers['x-forwarded-proto'] === 'https' ||
    req.headers['x-forwarded-ssl'] === 'on';

  if (!isSecure) {
    // Redirect to HTTPS
    const httpsUrl = `https://${req.hostname}${req.url}`;
    return res.redirect(301, httpsUrl);
  }

  // Add Strict-Transport-Security header to enforce HTTPS
  res.setHeader(
    'Strict-Transport-Security',
    'max-age=31536000; includeSubDomains; preload'
  );

  next();
};

// WebSocket Secure (WSS) enforcement for Socket.io connections
export const enforceWSS = (
  req: Request,
  res: Response,
  next: NextFunction
): void => {
  // Skip in development and test environments
  if (config.NODE_ENV === 'development' || config.NODE_ENV === 'test') {
    return next();
  }

  // For WebSocket upgrade requests, ensure they're secure
  if (req.headers.upgrade === 'websocket') {
    const isSecure =
      req.secure ||
      req.headers['x-forwarded-proto'] === 'https' ||
      req.headers['x-forwarded-ssl'] === 'on';

    if (!isSecure) {
      res.status(426).json({
        error: 'Upgrade Required',
        message:
          'WebSocket connections must use WSS (secure WebSocket) protocol',
      });
      return;
    }
  }

  next();
};
