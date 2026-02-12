import { Request, Response, NextFunction } from 'express';
import { config } from '../config/environment';
import { v4 as uuidv4 } from 'uuid';

export interface AppError extends Error {
  statusCode?: number;
  isOperational?: boolean;
  errorCode?: string | undefined;
  context?: Record<string, any> | undefined;
}

// Custom error class
export class CustomError extends Error implements AppError {
  public statusCode: number;
  public isOperational: boolean;
  public errorCode?: string | undefined;
  public context?: Record<string, any> | undefined;

  constructor(
    message: string,
    statusCode: number = 500,
    isOperational: boolean = true,
    errorCode?: string | undefined,
    context?: Record<string, any> | undefined
  ) {
    super(message);
    this.statusCode = statusCode;
    this.isOperational = isOperational;
    this.errorCode = errorCode;
    this.context = context;

    Error.captureStackTrace(this, this.constructor);
  }
}

// Error categories for structured logging
export enum ErrorCategory {
  AUTHENTICATION = 'AUTHENTICATION',
  VALIDATION = 'VALIDATION',
  DATABASE = 'DATABASE',
  EXTERNAL_SERVICE = 'EXTERNAL_SERVICE',
  BUSINESS_LOGIC = 'BUSINESS_LOGIC',
  SYSTEM = 'SYSTEM',
  SECURITY = 'SECURITY',
  NETWORK = 'NETWORK',
}

// Structured error log interface
interface ErrorLog {
  timestamp: Date;
  level: 'error' | 'warn' | 'info';
  service: string;
  errorCode: string;
  message: string;
  userId?: string | undefined;
  correlationId: string;
  stackTrace?: string | undefined;
  context: Record<string, any>;
  category: ErrorCategory;
}

// Error recovery guidance
interface RecoveryGuidance {
  userMessage: string;
  technicalMessage: string;
  retryable: boolean;
  retryAfter?: number;
  fallbackOptions?: string[];
  supportContact?: string;
}

// Middleware to add correlation ID to requests
export const correlationIdMiddleware = (
  req: Request,
  res: Response,
  next: NextFunction
): void => {
  const correlationId = (req.headers['x-correlation-id'] as string) || uuidv4();
  req.correlationId = correlationId;
  res.setHeader('X-Correlation-ID', correlationId);
  next();
};

// Declare correlation ID on Request interface
declare global {
  namespace Express {
    interface Request {
      correlationId?: string;
    }
  }
}

// Get error category based on error type
const getErrorCategory = (error: AppError): ErrorCategory => {
  if (error.name === 'ValidationError' || error.name === 'CastError') {
    return ErrorCategory.VALIDATION;
  }
  if (
    error.name === 'JsonWebTokenError' ||
    error.name === 'TokenExpiredError'
  ) {
    return ErrorCategory.AUTHENTICATION;
  }
  if (error.name === 'MongoServerError' || error.name === 'MongoError') {
    return ErrorCategory.DATABASE;
  }
  if (error.errorCode?.startsWith('SEC_')) {
    return ErrorCategory.SECURITY;
  }
  if (error.errorCode?.startsWith('EXT_')) {
    return ErrorCategory.EXTERNAL_SERVICE;
  }
  if (error.errorCode?.startsWith('BIZ_')) {
    return ErrorCategory.BUSINESS_LOGIC;
  }
  return ErrorCategory.SYSTEM;
};

// Get recovery guidance based on error
const getRecoveryGuidance = (
  error: AppError,
  statusCode: number
): RecoveryGuidance => {
  const guidance: RecoveryGuidance = {
    userMessage: 'An error occurred. Please try again.',
    technicalMessage: error.message,
    retryable: false,
  };

  switch (statusCode) {
    case 400:
      guidance.userMessage =
        'Invalid request. Please check your input and try again.';
      guidance.retryable = false;
      break;
    case 401:
      guidance.userMessage = 'Authentication required. Please log in again.';
      guidance.technicalMessage = 'Your session has expired or is invalid.';
      guidance.retryable = true;
      guidance.fallbackOptions = ['Log in again', 'Reset password if needed'];
      break;
    case 403:
      guidance.userMessage =
        'You do not have permission to perform this action.';
      guidance.retryable = false;
      guidance.fallbackOptions = [
        'Contact support for access',
        'Verify your account status',
      ];
      break;
    case 404:
      guidance.userMessage = 'The requested resource was not found.';
      guidance.retryable = false;
      break;
    case 409:
      guidance.userMessage =
        'This resource already exists. Please use a different value.';
      guidance.retryable = false;
      break;
    case 422:
      guidance.userMessage =
        'Unable to process your request due to business rules.';
      guidance.technicalMessage = error.message;
      guidance.retryable = false;
      break;
    case 429:
      guidance.userMessage =
        'Too many requests. Please wait before trying again.';
      guidance.retryable = true;
      guidance.retryAfter = 60;
      break;
    case 500:
      guidance.userMessage =
        'An internal error occurred. Our team has been notified.';
      guidance.retryable = true;
      guidance.fallbackOptions = [
        'Try again in a few moments',
        'Contact support if the issue persists',
      ];
      guidance.supportContact = 'support@blooddonation.com';
      break;
    case 502:
      guidance.userMessage =
        'A service is temporarily unavailable. Please try again.';
      guidance.retryable = true;
      guidance.retryAfter = 30;
      guidance.fallbackOptions = [
        'Wait a moment and retry',
        'Use offline features if available',
      ];
      break;
    case 503:
      guidance.userMessage =
        'Service temporarily unavailable. We are working to restore it.';
      guidance.retryable = true;
      guidance.retryAfter = 120;
      guidance.fallbackOptions = [
        'Check system status page',
        'Try again in a few minutes',
      ];
      break;
  }

  return guidance;
};

// Structured error logging
const logError = (
  error: AppError,
  req: Request,
  statusCode: number,
  correlationId: string
): void => {
  const category = getErrorCategory(error);

  const errorLog: ErrorLog = {
    timestamp: new Date(),
    level: statusCode >= 500 ? 'error' : statusCode >= 400 ? 'warn' : 'info',
    service: req.path.split('/')[2] || 'unknown',
    errorCode: error.errorCode || `HTTP_${statusCode}`,
    message: error.message,
    userId: (req as any).user?.id,
    correlationId,
    stackTrace: config.NODE_ENV === 'development' ? error.stack : undefined,
    context: {
      url: req.url,
      method: req.method,
      ip: req.ip,
      userAgent: req.get('User-Agent'),
      ...(error.context || {}),
    },
    category,
  };

  // Log to console (in production, this would go to a logging service)
  const logMethod =
    errorLog.level === 'error'
      ? console.error
      : errorLog.level === 'warn'
        ? console.warn
        : console.log;

  logMethod(`[${errorLog.level.toUpperCase()}] ${errorLog.category}:`, {
    correlationId: errorLog.correlationId,
    errorCode: errorLog.errorCode,
    message: errorLog.message,
    service: errorLog.service,
    userId: errorLog.userId,
    context: errorLog.context,
    stackTrace: errorLog.stackTrace,
  });
};

// Error handling middleware with graceful degradation
export const errorHandler = (
  error: AppError,
  req: Request,
  res: Response,
  _next: NextFunction
): void => {
  let statusCode = error.statusCode || 500;
  const correlationId = req.correlationId || uuidv4();

  // Handle specific error types
  if (error.name === 'ValidationError') {
    statusCode = 400;
  } else if (error.name === 'CastError') {
    statusCode = 400;
  } else if (
    error.name === 'MongoServerError' &&
    (error as any).code === 11000
  ) {
    statusCode = 409;
  } else if (error.name === 'JsonWebTokenError') {
    statusCode = 401;
  } else if (error.name === 'TokenExpiredError') {
    statusCode = 401;
  }

  // Log error with structured logging
  logError(error, req, statusCode, correlationId);

  // Get recovery guidance
  const recovery = getRecoveryGuidance(error, statusCode);

  // Send error response with user-friendly messages
  const errorResponse: any = {
    error: {
      message: recovery.userMessage,
      code: error.errorCode || `HTTP_${statusCode}`,
      correlationId,
      statusCode,
      retryable: recovery.retryable,
    },
  };

  // Add retry information if applicable
  if (recovery.retryAfter) {
    errorResponse.error.retryAfter = recovery.retryAfter;
    res.setHeader('Retry-After', recovery.retryAfter.toString());
  }

  // Add fallback options if available
  if (recovery.fallbackOptions && recovery.fallbackOptions.length > 0) {
    errorResponse.error.fallbackOptions = recovery.fallbackOptions;
  }

  // Add support contact for critical errors
  if (recovery.supportContact) {
    errorResponse.error.support = recovery.supportContact;
  }

  // Include technical details in development
  if (config.NODE_ENV === 'development') {
    errorResponse.error.technicalMessage = recovery.technicalMessage;
    errorResponse.error.stack = error.stack;
    errorResponse.error.context = error.context;
  }

  res.status(statusCode).json(errorResponse);
};

// 404 handler
export const notFoundHandler = (req: Request, res: Response): void => {
  res.status(404).json({
    error: 'Route not found',
    statusCode: 404,
    path: req.originalUrl,
  });
};

// Async error wrapper
export const asyncHandler = (fn: Function) => {
  return (req: Request, res: Response, next: NextFunction) => {
    Promise.resolve(fn(req, res, next)).catch(next);
  };
};

// Circuit breaker for graceful degradation
export class CircuitBreaker {
  private failureCount: number = 0;
  private successCount: number = 0;
  private lastFailureTime: number = 0;
  private lastStateChange: number = Date.now();
  private state: 'CLOSED' | 'OPEN' | 'HALF_OPEN' = 'CLOSED';
  private metrics: {
    totalRequests: number;
    successfulRequests: number;
    failedRequests: number;
    timeoutRequests: number;
  } = {
    totalRequests: 0,
    successfulRequests: 0,
    failedRequests: 0,
    timeoutRequests: 0,
  };

  constructor(
    private readonly threshold: number = 5,
    private readonly timeout: number = 60000, // 1 minute
    private readonly resetTimeout: number = 30000, // 30 seconds
    private readonly halfOpenSuccessThreshold: number = 2 // successes needed to close
  ) {}

  async execute<T>(
    operation: () => Promise<T>,
    fallback?: () => Promise<T>
  ): Promise<T> {
    this.metrics.totalRequests++;

    if (this.state === 'OPEN') {
      if (Date.now() - this.lastFailureTime > this.resetTimeout) {
        this.transitionTo('HALF_OPEN');
      } else {
        if (fallback) {
          console.warn('Circuit breaker OPEN, using fallback');
          return fallback();
        }
        throw new CustomError(
          'Service temporarily unavailable',
          503,
          true,
          'CIRCUIT_OPEN',
          { 
            state: this.state, 
            failureCount: this.failureCount,
            retryAfter: Math.ceil((this.resetTimeout - (Date.now() - this.lastFailureTime)) / 1000)
          }
        );
      }
    }

    try {
      const result = await Promise.race([
        operation(),
        new Promise<never>((_, reject) =>
          setTimeout(() => {
            this.metrics.timeoutRequests++;
            reject(new Error('Operation timeout'));
          }, this.timeout)
        ),
      ]);

      // Success handling
      this.onSuccess();
      return result;
    } catch (error) {
      this.onFailure();

      if (fallback) {
        console.warn('Operation failed, using fallback');
        return fallback();
      }

      throw error;
    }
  }

  private onSuccess(): void {
    this.metrics.successfulRequests++;
    this.successCount++;

    if (this.state === 'HALF_OPEN') {
      if (this.successCount >= this.halfOpenSuccessThreshold) {
        this.transitionTo('CLOSED');
        this.failureCount = 0;
        this.successCount = 0;
      }
    } else if (this.state === 'CLOSED') {
      // Reset failure count on success
      this.failureCount = 0;
    }
  }

  private onFailure(): void {
    this.metrics.failedRequests++;
    this.failureCount++;
    this.successCount = 0;
    this.lastFailureTime = Date.now();

    if (this.state === 'HALF_OPEN') {
      // Immediately open on failure in half-open state
      this.transitionTo('OPEN');
    } else if (this.failureCount >= this.threshold) {
      this.transitionTo('OPEN');
    }
  }

  private transitionTo(newState: 'CLOSED' | 'OPEN' | 'HALF_OPEN'): void {
    const oldState = this.state;
    this.state = newState;
    this.lastStateChange = Date.now();

    console.log(`Circuit breaker state transition: ${oldState} -> ${newState}`);
  }

  getState(): string {
    return this.state;
  }

  getMetrics() {
    return {
      ...this.metrics,
      state: this.state,
      failureCount: this.failureCount,
      successCount: this.successCount,
      errorRate: this.metrics.totalRequests > 0 
        ? (this.metrics.failedRequests / this.metrics.totalRequests) * 100 
        : 0,
      lastStateChange: new Date(this.lastStateChange),
    };
  }

  reset(): void {
    this.state = 'CLOSED';
    this.failureCount = 0;
    this.successCount = 0;
    this.lastFailureTime = 0;
    this.lastStateChange = Date.now();
  }

  resetMetrics(): void {
    this.metrics = {
      totalRequests: 0,
      successfulRequests: 0,
      failedRequests: 0,
      timeoutRequests: 0,
    };
  }
}

// Service health check utility
export class ServiceHealthCheck {
  private services: Map<string, { healthy: boolean; lastCheck: number }> =
    new Map();
  private readonly checkInterval: number = 30000; // 30 seconds

  markHealthy(serviceName: string): void {
    this.services.set(serviceName, {
      healthy: true,
      lastCheck: Date.now(),
    });
  }

  markUnhealthy(serviceName: string): void {
    this.services.set(serviceName, {
      healthy: false,
      lastCheck: Date.now(),
    });
  }

  isHealthy(serviceName: string): boolean {
    const service = this.services.get(serviceName);
    if (!service) return true; // Assume healthy if not tracked

    // Consider stale if not checked recently
    if (Date.now() - service.lastCheck > this.checkInterval * 2) {
      return true; // Give benefit of doubt
    }

    return service.healthy;
  }

  getStatus(): Record<string, boolean> {
    const status: Record<string, boolean> = {};
    this.services.forEach((value, key) => {
      status[key] = value.healthy;
    });
    return status;
  }
}

// Global instances
export const emailServiceBreaker = new CircuitBreaker(3, 10000, 30000);
export const notificationServiceBreaker = new CircuitBreaker(3, 10000, 30000);
export const aiServiceBreaker = new CircuitBreaker(5, 15000, 60000);
export const serviceHealth = new ServiceHealthCheck();

// Graceful degradation wrapper
export const withGracefulDegradation = <T>(
  operation: () => Promise<T>,
  fallback: () => Promise<T>,
  serviceName: string
): Promise<T> => {
  return operation().catch(async error => {
    console.warn(
      `Service ${serviceName} failed, using fallback:`,
      error.message
    );
    serviceHealth.markUnhealthy(serviceName);

    try {
      const result = await fallback();
      return result;
    } catch (fallbackError) {
      console.error(`Fallback also failed for ${serviceName}:`, fallbackError);
      throw new CustomError(
        `Service ${serviceName} is temporarily unavailable`,
        503,
        true,
        'SERVICE_DEGRADED',
        { serviceName, originalError: error.message }
      );
    }
  });
};
