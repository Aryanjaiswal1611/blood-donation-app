import { Request, Response, NextFunction } from 'express';
import { apmService } from '../services/apmService';
import { alertingService } from '../services/alertingService';

/**
 * APM tracking middleware
 * Records performance metrics for all requests
 */
export const apmTracking = (req: Request, res: Response, next: NextFunction) => {
  const startTime = Date.now();

  // Capture response finish event
  res.on('finish', () => {
    const duration = Date.now() - startTime;
    const userId = (req as any).user?.id;

    // Record metric
    apmService.recordMetric({
      timestamp: new Date(),
      endpoint: req.path,
      method: req.method,
      duration,
      statusCode: res.statusCode,
      userId,
      errorMessage: res.statusCode >= 400 ? res.statusMessage : undefined,
    });

    // Check for performance issues and trigger alerts
    if (duration > 2000) {
      alertingService.evaluateRules({
        averageResponseTime: duration,
      });
    }

    // Check for error rate
    if (res.statusCode >= 500) {
      alertingService.evaluateRules({
        errorRate: 10, // Placeholder - would calculate actual rate
      });
    }
  });

  next();
};

/**
 * Correlation ID middleware
 * Adds a unique correlation ID to each request for tracking
 */
export const correlationId = (req: Request, res: Response, next: NextFunction) => {
  const correlationId = req.headers['x-correlation-id'] as string || 
                        `req-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
  
  (req as any).correlationId = correlationId;
  res.setHeader('X-Correlation-ID', correlationId);
  
  next();
};
