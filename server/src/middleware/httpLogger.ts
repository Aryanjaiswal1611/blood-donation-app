import morgan from 'morgan';
import { Request, Response } from 'express';
import { stream, logSecurityEvent } from '../config/logger';
import { config } from '../config/environment';

// Custom token for correlation ID
morgan.token('correlation-id', (req: Request) => {
  return (req as any).correlationId || 'N/A';
});

// Custom token for user ID
morgan.token('user-id', (req: Request) => {
  return (req as any).user?.id || 'anonymous';
});

// Custom token for response time in ms
morgan.token('response-time-ms', (_req: Request, res: Response) => {
  const responseTime = res.getHeader('X-Response-Time');
  return responseTime ? `${responseTime}ms` : 'N/A';
});

// Production format with detailed information
const productionFormat =
  ':remote-addr - :user-id [:date[clf]] ":method :url HTTP/:http-version" ' +
  ':status :res[content-length] ":referrer" ":user-agent" ' +
  'correlation-id=:correlation-id response-time=:response-time ms';

// Development format (simpler)
const developmentFormat = ':method :url :status :response-time ms - :res[content-length]';

// Create HTTP logger middleware
export const httpLogger = morgan(
  config.NODE_ENV === 'production' ? productionFormat : developmentFormat,
  {
    stream,
    skip: (req: Request) => {
      // Skip health check endpoints to reduce noise
      return req.url === '/health' || req.url === '/api/health';
    },
  }
);

// Security event logger for suspicious requests
export const securityLogger = (req: Request, res: Response, next: Function) => {
  // Log failed authentication attempts
  res.on('finish', () => {
    if (req.path.includes('/auth/') && res.statusCode === 401) {
      logSecurityEvent('failed_authentication', 'medium', {
        ip: req.ip,
        path: req.path,
        method: req.method,
        userAgent: req.get('user-agent'),
        correlationId: (req as any).correlationId,
      });
    }

    // Log rate limit violations
    if (res.statusCode === 429) {
      logSecurityEvent('rate_limit_exceeded', 'medium', {
        ip: req.ip,
        path: req.path,
        method: req.method,
        correlationId: (req as any).correlationId,
      });
    }

    // Log suspicious 4xx errors (excluding common ones)
    if (res.statusCode >= 400 && res.statusCode < 500 && res.statusCode !== 404) {
      if (req.path.includes('/admin/') || req.path.includes('/api/')) {
        logSecurityEvent('suspicious_request', 'low', {
          ip: req.ip,
          path: req.path,
          method: req.method,
          statusCode: res.statusCode,
          correlationId: (req as any).correlationId,
        });
      }
    }

    // Log server errors
    if (res.statusCode >= 500) {
      logSecurityEvent('server_error', 'high', {
        ip: req.ip,
        path: req.path,
        method: req.method,
        statusCode: res.statusCode,
        correlationId: (req as any).correlationId,
      });
    }
  });

  next();
};
