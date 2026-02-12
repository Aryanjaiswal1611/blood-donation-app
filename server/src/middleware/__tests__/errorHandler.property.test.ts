import * as fc from 'fast-check';
import { Request, Response, NextFunction } from 'express';
import {
  errorHandler,
  CustomError,
  CircuitBreaker,
  ServiceHealthCheck,
  correlationIdMiddleware,
  withGracefulDegradation
} from '../errorHandler';

// Mock uuid with unique IDs
let uuidCounter = 0;
jest.mock('uuid', () => ({
  v4: () => `test-uuid-${uuidCounter++}`
}));

// Feature: blood-donation-platform, Property 34: System Error Handling
describe('Error Handler Property-Based Tests', () => {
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

    jest.spyOn(console, 'error').mockImplementation();
    jest.spyOn(console, 'warn').mockImplementation();
    jest.spyOn(console, 'log').mockImplementation();
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  /**
   * **Validates: Requirements 9.6**
   * 
   * Property: For any system error, the error handler should:
   * 1. Return a valid HTTP status code (400-599)
   * 2. Include a correlation ID for tracking
   * 3. Provide a user-friendly error message
   * 4. Log the error with structured format
   * 5. Maintain system availability (not crash)
   */
  it('should handle any error with proper structure and logging', () => {
    fc.assert(
      fc.property(
        fc.record({
          message: fc.string({ minLength: 1, maxLength: 200 }),
          statusCode: fc.integer({ min: 400, max: 599 }),
          errorCode: fc.option(fc.string({ minLength: 3, maxLength: 20 }), { nil: undefined }),
          context: fc.option(
            fc.dictionary(fc.string(), fc.anything()),
            { nil: undefined }
          )
        }),
        (errorData) => {
          const error = new CustomError(
            errorData.message,
            errorData.statusCode,
            true,
            errorData.errorCode,
            errorData.context
          );

          // Reset mocks
          jsonMock.mockClear();
          statusMock.mockClear();

          errorHandler(
            error,
            mockRequest as Request,
            mockResponse as Response,
            mockNext
          );

          // Verify status code is set correctly
          expect(statusMock).toHaveBeenCalledWith(errorData.statusCode);

          // Verify response structure
          expect(jsonMock).toHaveBeenCalledWith(
            expect.objectContaining({
              error: expect.objectContaining({
                statusCode: errorData.statusCode,
                correlationId: expect.any(String),
                message: expect.any(String),
                retryable: expect.any(Boolean)
              })
            })
          );

          // Verify correlation ID is present
          const response = jsonMock.mock.calls[0][0];
          expect(response.error.correlationId).toBeTruthy();

          // Verify error was logged (could be error, warn, or log depending on status code)
          const wasLogged = 
            (console.error as jest.Mock).mock.calls.length > 0 ||
            (console.warn as jest.Mock).mock.calls.length > 0 ||
            (console.log as jest.Mock).mock.calls.length > 0;
          expect(wasLogged).toBe(true);
        }
      ),
      { numRuns: 100 }
    );
  });

  /**
   * **Validates: Requirements 9.6**
   * 
   * Property: Correlation IDs should be unique and consistent across request lifecycle
   */
  it('should generate unique correlation IDs for different requests', () => {
    fc.assert(
      fc.property(
        fc.array(fc.record({ url: fc.webUrl(), method: fc.constantFrom('GET', 'POST', 'PUT', 'DELETE') }), {
          minLength: 2,
          maxLength: 20
        }),
        (requests) => {
          const correlationIds = new Set<string>();

          requests.forEach((reqData) => {
            const req: Partial<Request> = {
              ...mockRequest,
              url: reqData.url,
              method: reqData.method,
              headers: {} // Initialize headers
            };
            const res: Partial<Response> = {
              setHeader: jest.fn()
            };

            correlationIdMiddleware(req as Request, res as Response, mockNext);

            expect(req.correlationId).toBeDefined();
            correlationIds.add(req.correlationId!);
          });

          // All correlation IDs should be unique
          expect(correlationIds.size).toBe(requests.length);
        }
      ),
      { numRuns: 50 }
    );
  });

  /**
   * **Validates: Requirements 9.6**
   * 
   * Property: Circuit breaker should open after threshold failures and use fallback
   */
  it('should open circuit after threshold failures', () => {
    fc.assert(
      fc.asyncProperty(
        fc.record({
          threshold: fc.integer({ min: 2, max: 10 }),
          failureCount: fc.integer({ min: 1, max: 20 })
        }),
        async (config) => {
          const circuitBreaker = new CircuitBreaker(config.threshold, 1000, 2000);
          const operation = jest.fn().mockRejectedValue(new Error('failure'));
          const fallback = jest.fn().mockResolvedValue('fallback');

          // Trigger failures
          for (let i = 0; i < config.failureCount; i++) {
            await circuitBreaker.execute(operation, fallback).catch(() => {});
          }

          // Circuit should be open if failures >= threshold
          if (config.failureCount >= config.threshold) {
            expect(circuitBreaker.getState()).toBe('OPEN');
            
            // Next call should use fallback without calling operation
            const beforeCallCount = operation.mock.calls.length;
            await circuitBreaker.execute(operation, fallback);
            expect(operation.mock.calls.length).toBe(beforeCallCount);
            expect(fallback).toHaveBeenCalled();
          } else {
            expect(circuitBreaker.getState()).toBe('CLOSED');
          }
        }
      ),
      { numRuns: 50 }
    );
  });

  /**
   * **Validates: Requirements 9.6**
   * 
   * Property: Service health check should accurately track service states
   */
  it('should accurately track service health states', () => {
    fc.assert(
      fc.property(
        fc.array(
          fc.record({
            serviceName: fc.string({ minLength: 3, maxLength: 20 }),
            healthy: fc.boolean()
          }),
          { minLength: 1, maxLength: 10 }
        ),
        (services) => {
          const healthCheck = new ServiceHealthCheck();

          // Set health states
          services.forEach((service) => {
            if (service.healthy) {
              healthCheck.markHealthy(service.serviceName);
            } else {
              healthCheck.markUnhealthy(service.serviceName);
            }
          });

          // Verify all states are correct
          services.forEach((service) => {
            expect(healthCheck.isHealthy(service.serviceName)).toBe(service.healthy);
          });

          // Verify status report
          const status = healthCheck.getStatus();
          services.forEach((service) => {
            expect(status[service.serviceName]).toBe(service.healthy);
          });
        }
      ),
      { numRuns: 100 }
    );
  });

  /**
   * **Validates: Requirements 9.6**
   * 
   * Property: Error responses should always include required fields for client recovery
   */
  it('should include recovery information in error responses', () => {
    fc.assert(
      fc.property(
        fc.record({
          statusCode: fc.constantFrom(400, 401, 403, 404, 409, 422, 429, 500, 502, 503),
          message: fc.string({ minLength: 1, maxLength: 100 })
        }),
        (errorData) => {
          const error = new CustomError(errorData.message, errorData.statusCode);

          jsonMock.mockClear();
          statusMock.mockClear();

          errorHandler(
            error,
            mockRequest as Request,
            mockResponse as Response,
            mockNext
          );

          const response = jsonMock.mock.calls[0][0];

          // All error responses should have these fields
          expect(response.error).toHaveProperty('message');
          expect(response.error).toHaveProperty('code');
          expect(response.error).toHaveProperty('correlationId');
          expect(response.error).toHaveProperty('statusCode');
          expect(response.error).toHaveProperty('retryable');

          // Retryable errors should have appropriate guidance
          if (response.error.retryable) {
            expect([401, 429, 500, 502, 503]).toContain(errorData.statusCode);
          }

          // Some errors should have fallback options
          if (response.error.fallbackOptions) {
            expect(Array.isArray(response.error.fallbackOptions)).toBe(true);
            expect(response.error.fallbackOptions.length).toBeGreaterThan(0);
          }
        }
      ),
      { numRuns: 100 }
    );
  });

  /**
   * **Validates: Requirements 9.6**
   * 
   * Property: Circuit breaker should reset to closed state after successful operations in half-open state
   */
  it('should reset circuit breaker after successful recovery', async () => {
    fc.assert(
      fc.asyncProperty(
        fc.integer({ min: 2, max: 5 }),
        async (threshold) => {
          jest.useFakeTimers();
          
          const circuitBreaker = new CircuitBreaker(threshold, 1000, 1000);
          const failingOp = jest.fn().mockRejectedValue(new Error('failure'));
          const successOp = jest.fn().mockResolvedValue('success');

          // Open the circuit
          for (let i = 0; i < threshold; i++) {
            await circuitBreaker.execute(failingOp).catch(() => {});
          }

          expect(circuitBreaker.getState()).toBe('OPEN');

          // Wait for reset timeout
          jest.advanceTimersByTime(1500);

          // Successful operation should close the circuit
          await circuitBreaker.execute(successOp);

          expect(circuitBreaker.getState()).toBe('CLOSED');

          jest.useRealTimers();
        }
      ),
      { numRuns: 20 }
    );
  });

  /**
   * **Validates: Requirements 9.6**
   * 
   * Property: System should maintain availability - error handler never crashes and always returns valid response
   */
  it('should maintain system availability for any error type', () => {
    fc.assert(
      fc.property(
        fc.record({
          errorType: fc.constantFrom(
            'Error',
            'ValidationError',
            'CastError',
            'MongoServerError',
            'JsonWebTokenError',
            'TokenExpiredError',
            'TypeError',
            'ReferenceError',
            'SyntaxError'
          ),
          message: fc.string({ minLength: 1, maxLength: 200 }),
          statusCode: fc.option(fc.integer({ min: 400, max: 599 }), { nil: undefined }),
          mongoCode: fc.option(fc.constantFrom(11000, 11001), { nil: undefined })
        }),
        (errorData) => {
          // Create error based on type
          let error: any;
          switch (errorData.errorType) {
            case 'ValidationError':
              error = new Error(errorData.message);
              error.name = 'ValidationError';
              break;
            case 'CastError':
              error = new Error(errorData.message);
              error.name = 'CastError';
              break;
            case 'MongoServerError':
              error = new Error(errorData.message);
              error.name = 'MongoServerError';
              if (errorData.mongoCode) {
                error.code = errorData.mongoCode;
              }
              break;
            case 'JsonWebTokenError':
              error = new Error(errorData.message);
              error.name = 'JsonWebTokenError';
              break;
            case 'TokenExpiredError':
              error = new Error(errorData.message);
              error.name = 'TokenExpiredError';
              break;
            case 'TypeError':
              error = new TypeError(errorData.message);
              break;
            case 'ReferenceError':
              error = new ReferenceError(errorData.message);
              break;
            case 'SyntaxError':
              error = new SyntaxError(errorData.message);
              break;
            default:
              error = new CustomError(
                errorData.message,
                errorData.statusCode || 500
              );
          }

          // Reset mocks
          jsonMock.mockClear();
          statusMock.mockClear();
          setHeaderMock.mockClear();

          // Error handler should never throw
          let didThrow = false;
          try {
            errorHandler(
              error,
              mockRequest as Request,
              mockResponse as Response,
              mockNext
            );
          } catch (e) {
            didThrow = true;
          }

          // System availability: error handler never crashes
          expect(didThrow).toBe(false);

          // System availability: always returns a response
          expect(statusMock).toHaveBeenCalled();
          expect(jsonMock).toHaveBeenCalled();

          // Response structure is always valid
          const response = jsonMock.mock.calls[0][0];
          expect(response).toHaveProperty('error');
          expect(response.error).toHaveProperty('message');
          expect(response.error).toHaveProperty('statusCode');
          expect(response.error).toHaveProperty('correlationId');

          // Status code is always in valid range
          const statusCode = statusMock.mock.calls[0][0];
          expect(statusCode).toBeGreaterThanOrEqual(400);
          expect(statusCode).toBeLessThan(600);
        }
      ),
      { numRuns: 200 }
    );
  });

  /**
   * **Validates: Requirements 9.6**
   * 
   * Property: Graceful degradation should always provide fallback when primary operation fails
   */
  it('should provide graceful degradation for any service failure', () => {
    fc.assert(
      fc.asyncProperty(
        fc.record({
          serviceName: fc.string({ minLength: 3, maxLength: 30 }),
          primaryError: fc.string({ minLength: 1, maxLength: 100 }),
          fallbackSuccess: fc.boolean(),
          fallbackValue: fc.anything()
        }),
        async (testData) => {
          const primaryOp = jest.fn().mockRejectedValue(new Error(testData.primaryError));
          const fallbackOp = testData.fallbackSuccess
            ? jest.fn().mockResolvedValue(testData.fallbackValue)
            : jest.fn().mockRejectedValue(new Error('Fallback failed'));

          if (testData.fallbackSuccess) {
            // When fallback succeeds, system should return fallback value
            const result = await withGracefulDegradation(
              primaryOp,
              fallbackOp,
              testData.serviceName
            );

            expect(result).toBe(testData.fallbackValue);
            expect(primaryOp).toHaveBeenCalled();
            expect(fallbackOp).toHaveBeenCalled();
          } else {
            // When both fail, should throw structured error
            await expect(
              withGracefulDegradation(
                primaryOp,
                fallbackOp,
                testData.serviceName
              )
            ).rejects.toThrow();

            // But the error should be a CustomError with proper structure
            try {
              await withGracefulDegradation(
                primaryOp,
                fallbackOp,
                testData.serviceName
              );
            } catch (error: any) {
              expect(error).toBeInstanceOf(CustomError);
              expect(error.statusCode).toBe(503);
              expect(error.errorCode).toBe('SERVICE_DEGRADED');
              expect(error.context).toHaveProperty('serviceName', testData.serviceName);
            }
          }
        }
      ),
      { numRuns: 100 }
    );
  });

  /**
   * **Validates: Requirements 9.6**
   * 
   * Property: Error logging should never fail and should always produce structured output
   */
  it('should always produce structured error logs without failing', () => {
    fc.assert(
      fc.property(
        fc.record({
          url: fc.webUrl(),
          method: fc.constantFrom('GET', 'POST', 'PUT', 'DELETE', 'PATCH'),
          errorMessage: fc.string({ minLength: 1, maxLength: 200 }),
          statusCode: fc.integer({ min: 400, max: 599 }),
          userId: fc.option(fc.uuid(), { nil: undefined }),
          context: fc.option(
            fc.dictionary(
              fc.string({ minLength: 1, maxLength: 20 }),
              fc.oneof(fc.string(), fc.integer(), fc.boolean())
            ),
            { nil: undefined }
          )
        }),
        (testData) => {
          const req: Partial<Request> = {
            url: testData.url,
            method: testData.method,
            ip: '127.0.0.1',
            path: new URL(testData.url).pathname,
            get: jest.fn().mockReturnValue('test-agent'),
            correlationId: 'test-correlation-id'
          };

          if (testData.userId) {
            (req as any).user = { id: testData.userId };
          }

          const error = new CustomError(
            testData.errorMessage,
            testData.statusCode,
            true,
            'TEST_ERROR',
            testData.context
          );

          // Clear console mocks
          (console.error as jest.Mock).mockClear();
          (console.warn as jest.Mock).mockClear();
          (console.log as jest.Mock).mockClear();

          // Logging should never throw
          let didThrow = false;
          try {
            errorHandler(
              error,
              req as Request,
              mockResponse as Response,
              mockNext
            );
          } catch (e) {
            didThrow = true;
          }

          expect(didThrow).toBe(false);

          // Verify logging occurred
          const wasLogged = 
            (console.error as jest.Mock).mock.calls.length > 0 ||
            (console.warn as jest.Mock).mock.calls.length > 0 ||
            (console.log as jest.Mock).mock.calls.length > 0;
          
          expect(wasLogged).toBe(true);

          // Verify log structure
          const logCalls = [
            ...(console.error as jest.Mock).mock.calls,
            ...(console.warn as jest.Mock).mock.calls,
            ...(console.log as jest.Mock).mock.calls
          ];

          expect(logCalls.length).toBeGreaterThan(0);
          
          // Check that log contains structured data
          const logData = logCalls[0][1];
          expect(logData).toHaveProperty('correlationId');
          expect(logData).toHaveProperty('errorCode');
          expect(logData).toHaveProperty('message');
        }
      ),
      { numRuns: 100 }
    );
  });
});
