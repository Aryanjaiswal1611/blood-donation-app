import { Request, Response, NextFunction } from 'express';
import {
  errorHandler,
  CustomError,
  CircuitBreaker,
  ServiceHealthCheck,
  withGracefulDegradation,
  correlationIdMiddleware
} from '../errorHandler';

// Mock uuid
jest.mock('uuid', () => ({
  v4: () => 'test-uuid-12345'
}));

describe('Error Handler Middleware', () => {
  let mockRequest: Partial<Request>;
  let mockResponse: Partial<Response>;
  let mockNext: NextFunction;
  let jsonMock: jest.Mock;
  let statusMock: jest.Mock;
  let setHeaderMock: jest.Mock;

  beforeEach(() => {
    jsonMock = jest.fn();
    statusMock = jest.fn().mockReturnValue({ json: jsonMock });
    setHeaderMock = jest.fn();

    mockRequest = {
      url: '/api/test',
      method: 'GET',
      ip: '127.0.0.1',
      path: '/api/test/endpoint',
      get: jest.fn().mockReturnValue('test-agent'),
      correlationId: 'test-correlation-id'
    };

    mockResponse = {
      status: statusMock,
      json: jsonMock,
      setHeader: setHeaderMock
    };

    mockNext = jest.fn();

    // Suppress console output during tests
    jest.spyOn(console, 'error').mockImplementation();
    jest.spyOn(console, 'warn').mockImplementation();
    jest.spyOn(console, 'log').mockImplementation();
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  describe('CustomError', () => {
    it('should create error with all properties', () => {
      const error = new CustomError(
        'Test error',
        400,
        true,
        'TEST_ERROR',
        { key: 'value' }
      );

      expect(error.message).toBe('Test error');
      expect(error.statusCode).toBe(400);
      expect(error.isOperational).toBe(true);
      expect(error.errorCode).toBe('TEST_ERROR');
      expect(error.context).toEqual({ key: 'value' });
    });

    it('should use default values when not provided', () => {
      const error = new CustomError('Test error');

      expect(error.statusCode).toBe(500);
      expect(error.isOperational).toBe(true);
      expect(error.errorCode).toBeUndefined();
      expect(error.context).toBeUndefined();
    });
  });

  describe('correlationIdMiddleware', () => {
    it('should add correlation ID to request and response', () => {
      mockRequest.headers = {}; // Initialize headers

      correlationIdMiddleware(
        mockRequest as Request,
        mockResponse as Response,
        mockNext
      );

      expect(mockRequest.correlationId).toBeDefined();
      expect(setHeaderMock).toHaveBeenCalledWith(
        'X-Correlation-ID',
        mockRequest.correlationId
      );
      expect(mockNext).toHaveBeenCalled();
    });

    it('should use existing correlation ID from headers', () => {
      mockRequest.headers = { 'x-correlation-id': 'existing-id' };

      correlationIdMiddleware(
        mockRequest as Request,
        mockResponse as Response,
        mockNext
      );

      expect(mockRequest.correlationId).toBe('existing-id');
      expect(setHeaderMock).toHaveBeenCalledWith('X-Correlation-ID', 'existing-id');
    });
  });

  describe('errorHandler', () => {
    it('should handle validation errors with 400 status', () => {
      const error = new Error('Validation failed');
      error.name = 'ValidationError';

      errorHandler(
        error,
        mockRequest as Request,
        mockResponse as Response,
        mockNext
      );

      expect(statusMock).toHaveBeenCalledWith(400);
      expect(jsonMock).toHaveBeenCalledWith(
        expect.objectContaining({
          error: expect.objectContaining({
            statusCode: 400,
            correlationId: 'test-correlation-id'
          })
        })
      );
    });

    it('should handle JWT errors with 401 status', () => {
      const error = new Error('Invalid token');
      error.name = 'JsonWebTokenError';

      errorHandler(
        error,
        mockRequest as Request,
        mockResponse as Response,
        mockNext
      );

      expect(statusMock).toHaveBeenCalledWith(401);
      expect(jsonMock).toHaveBeenCalledWith(
        expect.objectContaining({
          error: expect.objectContaining({
            statusCode: 401,
            message: 'Authentication required. Please log in again.'
          })
        })
      );
    });

    it('should handle duplicate key errors with 409 status', () => {
      const error: any = new Error('Duplicate key');
      error.name = 'MongoServerError';
      error.code = 11000;

      errorHandler(
        error,
        mockRequest as Request,
        mockResponse as Response,
        mockNext
      );

      expect(statusMock).toHaveBeenCalledWith(409);
    });

    it('should include retry information for retryable errors', () => {
      const error = new CustomError('Service unavailable', 503);

      errorHandler(
        error,
        mockRequest as Request,
        mockResponse as Response,
        mockNext
      );

      expect(statusMock).toHaveBeenCalledWith(503);
      expect(jsonMock).toHaveBeenCalledWith(
        expect.objectContaining({
          error: expect.objectContaining({
            retryable: true,
            retryAfter: 120
          })
        })
      );
      expect(setHeaderMock).toHaveBeenCalledWith('Retry-After', '120');
    });

    it('should include fallback options for appropriate errors', () => {
      const error = new CustomError('Unauthorized', 401);

      errorHandler(
        error,
        mockRequest as Request,
        mockResponse as Response,
        mockNext
      );

      expect(jsonMock).toHaveBeenCalledWith(
        expect.objectContaining({
          error: expect.objectContaining({
            fallbackOptions: expect.arrayContaining([
              'Log in again',
              'Reset password if needed'
            ])
          })
        })
      );
    });

    it('should include support contact for critical errors', () => {
      const error = new CustomError('Internal server error', 500);

      errorHandler(
        error,
        mockRequest as Request,
        mockResponse as Response,
        mockNext
      );

      expect(jsonMock).toHaveBeenCalledWith(
        expect.objectContaining({
          error: expect.objectContaining({
            support: 'support@blooddonation.com'
          })
        })
      );
    });

    it('should log errors with structured format', () => {
      const error = new CustomError(
        'Test error',
        500,
        true,
        'TEST_ERROR',
        { testContext: 'value' }
      );

      errorHandler(
        error,
        mockRequest as Request,
        mockResponse as Response,
        mockNext
      );

      expect(console.error).toHaveBeenCalledWith(
        expect.stringContaining('SYSTEM'),
        expect.objectContaining({
          correlationId: 'test-correlation-id',
          errorCode: 'TEST_ERROR',
          message: 'Test error'
        })
      );
    });
  });

  describe('CircuitBreaker', () => {
    let circuitBreaker: CircuitBreaker;

    beforeEach(() => {
      circuitBreaker = new CircuitBreaker(3, 1000, 2000);
    });

    it('should execute operation successfully when circuit is closed', async () => {
      const operation = jest.fn().mockResolvedValue('success');

      const result = await circuitBreaker.execute(operation);

      expect(result).toBe('success');
      expect(operation).toHaveBeenCalled();
      expect(circuitBreaker.getState()).toBe('CLOSED');
    });

    it('should open circuit after threshold failures', async () => {
      const operation = jest.fn().mockRejectedValue(new Error('failure'));
      const fallback = jest.fn().mockResolvedValue('fallback');

      // Trigger failures to open circuit
      for (let i = 0; i < 3; i++) {
        await circuitBreaker.execute(operation, fallback).catch(() => {});
      }

      expect(circuitBreaker.getState()).toBe('OPEN');
    });

    it('should use fallback when circuit is open', async () => {
      const operation = jest.fn().mockRejectedValue(new Error('failure'));
      const fallback = jest.fn().mockResolvedValue('fallback');

      // Open the circuit
      for (let i = 0; i < 3; i++) {
        await circuitBreaker.execute(operation, fallback).catch(() => {});
      }

      // Try operation with open circuit
      const result = await circuitBreaker.execute(operation, fallback);

      expect(result).toBe('fallback');
      expect(fallback).toHaveBeenCalled();
    });

    it('should throw error when circuit is open and no fallback provided', async () => {
      const operation = jest.fn().mockRejectedValue(new Error('failure'));

      // Open the circuit
      for (let i = 0; i < 3; i++) {
        await circuitBreaker.execute(operation).catch(() => {});
      }

      // Try operation without fallback
      await expect(circuitBreaker.execute(operation)).rejects.toThrow(
        'Service temporarily unavailable'
      );
    });

    it('should transition to half-open after reset timeout', async () => {
      jest.useFakeTimers();
      const operation = jest.fn().mockRejectedValue(new Error('failure'));

      // Open the circuit
      for (let i = 0; i < 3; i++) {
        await circuitBreaker.execute(operation).catch(() => {});
      }

      expect(circuitBreaker.getState()).toBe('OPEN');

      // Fast forward time
      jest.advanceTimersByTime(2500);

      // Next execution should transition to HALF_OPEN
      const successOperation = jest.fn().mockResolvedValue('success');
      await circuitBreaker.execute(successOperation);

      expect(circuitBreaker.getState()).toBe('CLOSED');

      jest.useRealTimers();
    });

    it('should reset circuit breaker state', () => {
      const operation = jest.fn().mockRejectedValue(new Error('failure'));

      // Trigger some failures
      circuitBreaker.execute(operation).catch(() => {});

      circuitBreaker.reset();

      expect(circuitBreaker.getState()).toBe('CLOSED');
    });

    it('should timeout long-running operations', async () => {
      const operation = jest.fn().mockImplementation(
        () => new Promise(resolve => setTimeout(resolve, 5000))
      );
      const fallback = jest.fn().mockResolvedValue('fallback');

      const result = await circuitBreaker.execute(operation, fallback);

      expect(result).toBe('fallback');
    });
  });

  describe('ServiceHealthCheck', () => {
    let healthCheck: ServiceHealthCheck;

    beforeEach(() => {
      healthCheck = new ServiceHealthCheck();
    });

    it('should mark service as healthy', () => {
      healthCheck.markHealthy('test-service');

      expect(healthCheck.isHealthy('test-service')).toBe(true);
    });

    it('should mark service as unhealthy', () => {
      healthCheck.markUnhealthy('test-service');

      expect(healthCheck.isHealthy('test-service')).toBe(false);
    });

    it('should return true for untracked services', () => {
      expect(healthCheck.isHealthy('unknown-service')).toBe(true);
    });

    it('should get status of all services', () => {
      healthCheck.markHealthy('service1');
      healthCheck.markUnhealthy('service2');

      const status = healthCheck.getStatus();

      expect(status).toEqual({
        service1: true,
        service2: false
      });
    });
  });

  describe('withGracefulDegradation', () => {
    it('should execute operation successfully', async () => {
      const operation = jest.fn().mockResolvedValue('success');
      const fallback = jest.fn().mockResolvedValue('fallback');

      const result = await withGracefulDegradation(
        operation,
        fallback,
        'test-service'
      );

      expect(result).toBe('success');
      expect(operation).toHaveBeenCalled();
      expect(fallback).not.toHaveBeenCalled();
    });

    it('should use fallback when operation fails', async () => {
      const operation = jest.fn().mockRejectedValue(new Error('failure'));
      const fallback = jest.fn().mockResolvedValue('fallback');

      const result = await withGracefulDegradation(
        operation,
        fallback,
        'test-service'
      );

      expect(result).toBe('fallback');
      expect(fallback).toHaveBeenCalled();
    });

    it('should throw error when both operation and fallback fail', async () => {
      const operation = jest.fn().mockRejectedValue(new Error('failure'));
      const fallback = jest.fn().mockRejectedValue(new Error('fallback failure'));

      await expect(
        withGracefulDegradation(operation, fallback, 'test-service')
      ).rejects.toThrow('Service test-service is temporarily unavailable');
    });
  });
});
