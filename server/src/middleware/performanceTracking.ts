/**
 * Performance Tracking Middleware
 * Tracks response times for all API requests
 * Requirements: 9.3 (API performance monitoring)
 */

import { Request, Response, NextFunction } from 'express';
import { apiPerformanceMonitoring } from '../services/apiPerformanceMonitoringService';

/**
 * Middleware to track API request performance
 */
export const performanceTrackingMiddleware = (
  req: Request,
  res: Response,
  next: NextFunction
): void => {
  const startTime = Date.now();

  // Capture the original end function
  const originalEnd = res.end;

  // Override the end function to capture response time
  res.end = function (this: Response, ...args: any[]): Response {
    const responseTime = Date.now() - startTime;

    // Track the request performance
    apiPerformanceMonitoring.trackRequest({
      endpoint: req.path,
      method: req.method,
      responseTime,
      statusCode: res.statusCode,
      timestamp: new Date(),
      userId: (req as any).user?.id,
    });

    // Call the original end function
    return originalEnd.apply(this, args);
  };

  next();
};
