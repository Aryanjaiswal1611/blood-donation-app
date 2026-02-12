import * as fc from 'fast-check';
import request from 'supertest';
import express from 'express';
import { MongoMemoryServer } from 'mongodb-memory-server';
import mongoose from 'mongoose';
import { createRateLimiter } from '../security';

describe('Security Middleware Property-Based Tests - Rate Limiting', () => {
  let mongoServer: MongoMemoryServer;
  let originalNodeEnv: string | undefined;

  beforeAll(async () => {
    // Store original NODE_ENV and set to development to enable rate limiting
    originalNodeEnv = process.env.NODE_ENV;
    process.env.NODE_ENV = 'development';
    
    mongoServer = await MongoMemoryServer.create();
    const mongoUri = mongoServer.getUri();
    await mongoose.connect(mongoUri);
  });

  afterAll(async () => {
    // Restore original NODE_ENV
    if (originalNodeEnv !== undefined) {
      process.env.NODE_ENV = originalNodeEnv;
    } else {
      delete process.env.NODE_ENV;
    }
    
    await mongoose.disconnect();
    await mongoServer.stop();
  });

  // Custom generators for rate limiting test scenarios
  const rateLimitConfigArb = fc.record({
    windowMs: fc.integer({ min: 5000, max: 15000 }), // 5-15 seconds for stable testing
    maxRequests: fc.integer({ min: 2, max: 8 }), // 2 to 8 requests
  });

  const httpMethodArb = fc.constantFrom('GET', 'POST', 'PUT', 'DELETE', 'PATCH');

  // Helper function to create a fresh Express app
  const createTestApp = () => {
    const testApp = express();
    testApp.use(express.json());
    return testApp;
  };

  // Feature: blood-donation-platform, Property 3: Rate Limiting Protection
  describe('Property 3: Rate Limiting Protection', () => {
    it('**Validates: Requirements 1.5** - For any API endpoint, when request rates exceed configured limits, the system should reject requests with appropriate HTTP error codes', async () => {
      await fc.assert(
        fc.asyncProperty(rateLimitConfigArb, async (rateLimitConfig) => {
          // Create fresh Express app for this test iteration
          const testApp = createTestApp();
          
          // Create rate limiter with test configuration
          const testRateLimiter = createRateLimiter(rateLimitConfig.windowMs, rateLimitConfig.maxRequests);
          
          // Set up test endpoint with rate limiting
          testApp.use('/api/test', testRateLimiter);
          testApp.get('/api/test', (_req, res) => {
            res.status(200).json({ message: 'Success', timestamp: Date.now() });
          });

          const responses: request.Response[] = [];
          
          // Property 3a: Requests within limit should succeed
          for (let i = 0; i < rateLimitConfig.maxRequests; i++) {
            const response = await request(testApp).get('/api/test');
            responses.push(response);
            
            // Add small delay between requests to avoid timing issues
            if (i < rateLimitConfig.maxRequests - 1) {
              await new Promise(resolve => setTimeout(resolve, 10));
            }
          }
          
          // All requests within limit should return 200
          const successfulRequests = responses.filter(r => r.status === 200);
          expect(successfulRequests.length).toBe(rateLimitConfig.maxRequests);
          
          // Property 3b: Request exceeding limit should be rejected with 429
          const exceededResponse = await request(testApp).get('/api/test');
          
          expect(exceededResponse.status).toBe(429);
          expect(exceededResponse.body).toHaveProperty('error');
          expect(exceededResponse.body.error).toContain('Too many requests');
          
          // Property 3c: Rate limit response should include retry-after information
          expect(exceededResponse.body).toHaveProperty('retryAfter');
          expect(typeof exceededResponse.body.retryAfter).toBe('number');
          expect(exceededResponse.body.retryAfter).toBeGreaterThan(0);
          
          // Property 3d: Rate limit headers should be present
          expect(exceededResponse.headers).toHaveProperty('ratelimit-limit');
          expect(exceededResponse.headers).toHaveProperty('ratelimit-remaining');
          expect(exceededResponse.headers).toHaveProperty('ratelimit-reset');
          
          // Property 3e: Rate limit values should be consistent with configuration
          expect(parseInt(exceededResponse.headers['ratelimit-limit'])).toBe(rateLimitConfig.maxRequests);
          expect(parseInt(exceededResponse.headers['ratelimit-remaining'])).toBe(0);
        }),
        { numRuns: 1 }
      );
    }, 60000);

    it('**Validates: Requirements 1.5** - Rate limiting should handle different HTTP methods consistently', async () => {
      await fc.assert(
        fc.asyncProperty(
          fc.record({
            windowMs: fc.constant(10000),
            maxRequests: fc.integer({ min: 3, max: 6 }),
            methods: fc.array(httpMethodArb, { minLength: 2, maxLength: 3 })
              .filter(methods => new Set(methods).size === methods.length) // Unique methods
          }),
          async ({ windowMs, maxRequests, methods }) => {
            const testApp = createTestApp();
            const testRateLimiter = createRateLimiter(windowMs, maxRequests);
            
            testApp.use('/api/test', testRateLimiter);
            
            // Set up handlers for all HTTP methods
            methods.forEach(method => {
              const methodLower = method.toLowerCase() as keyof express.Application;
              if (typeof testApp[methodLower] === 'function') {
                (testApp[methodLower] as any)('/api/test', (_req: any, res: any) => {
                  res.status(200).json({ message: `${method} success` });
                });
              }
            });

            // Property 3f: Rate limiting should apply across all HTTP methods for same endpoint
            const responses: request.Response[] = [];
            
            // Make requests using different methods until rate limited
            for (let i = 0; i < maxRequests + 2; i++) {
              const method = methods[i % methods.length];
              let response: request.Response;
              
              switch (method) {
                case 'GET':
                  response = await request(testApp).get('/api/test');
                  break;
                case 'POST':
                  response = await request(testApp).post('/api/test').send({ test: 'data' });
                  break;
                case 'PUT':
                  response = await request(testApp).put('/api/test').send({ test: 'data' });
                  break;
                case 'DELETE':
                  response = await request(testApp).delete('/api/test');
                  break;
                case 'PATCH':
                  response = await request(testApp).patch('/api/test').send({ test: 'data' });
                  break;
                default:
                  response = await request(testApp).get('/api/test');
              }
              
              responses.push(response);
              
              if (i < maxRequests + 1) {
                await new Promise(resolve => setTimeout(resolve, 10));
              }
            }
            
            // Property 3g: Should have exactly maxRequests successful requests
            const successfulResponses = responses.filter(r => r.status === 200);
            const rateLimitedResponses = responses.filter(r => r.status === 429);
            
            expect(successfulResponses.length).toBe(maxRequests);
            expect(rateLimitedResponses.length).toBeGreaterThan(0);
            
            // Property 3h: All rate limited responses should have proper error structure
            rateLimitedResponses.forEach(response => {
              expect(response.body).toHaveProperty('error');
              expect(response.body.error).toContain('Too many requests');
              expect(response.body).toHaveProperty('retryAfter');
            });
          }
        ),
        { numRuns: 1 }
      );
    }, 60000);

    it('**Validates: Requirements 1.5** - Rate limiting should handle concurrent requests correctly', async () => {
      await fc.assert(
        fc.asyncProperty(
          fc.record({
            windowMs: fc.constant(15000), // 15 seconds
            maxRequests: fc.integer({ min: 5, max: 8 }),
            concurrentRequests: fc.integer({ min: 12, max: 18 })
          }),
          async ({ windowMs, maxRequests, concurrentRequests }) => {
            const testApp = createTestApp();
            const testRateLimiter = createRateLimiter(windowMs, maxRequests);
            
            testApp.use('/api/concurrent', testRateLimiter);
            testApp.get('/api/concurrent', (_req, res) => {
              // Add small delay to simulate processing
              setTimeout(() => {
                res.status(200).json({ message: 'Concurrent test', timestamp: Date.now() });
              }, 10);
            });

            // Property 3i: Concurrent requests should be properly rate limited
            const requestPromises = Array.from({ length: concurrentRequests }, () =>
              request(testApp).get('/api/concurrent')
            );
            
            const responses = await Promise.all(requestPromises);
            
            const successfulResponses = responses.filter(r => r.status === 200);
            const rateLimitedResponses = responses.filter(r => r.status === 429);
            
            // Property 3j: Should have exactly maxRequests successful responses
            expect(successfulResponses.length).toBe(maxRequests);
            expect(rateLimitedResponses.length).toBe(concurrentRequests - maxRequests);
            
            // Property 3k: All rate limited responses should have proper structure
            rateLimitedResponses.forEach(response => {
              expect(response.status).toBe(429);
              expect(response.body).toHaveProperty('error');
              expect(response.body).toHaveProperty('retryAfter');
            });
          }
        ),
        { numRuns: 1 }
      );
    }, 60000);

    it('**Validates: Requirements 1.5** - Rate limiting should reset after the configured window period', async () => {
      await fc.assert(
        fc.asyncProperty(
          fc.record({
            windowMs: fc.integer({ min: 2000, max: 4000 }), // 2-4 seconds for testing
            maxRequests: fc.integer({ min: 2, max: 4 })
          }),
          async ({ windowMs, maxRequests }) => {
            const testApp = createTestApp();
            const testRateLimiter = createRateLimiter(windowMs, maxRequests);
            
            testApp.use('/api/test', testRateLimiter);
            testApp.get('/api/test', (_req, res) => {
              res.status(200).json({ message: 'Success', timestamp: Date.now() });
            });

            // Property 3l: Exhaust rate limit
            for (let i = 0; i < maxRequests; i++) {
              await request(testApp).get('/api/test').expect(200);
              if (i < maxRequests - 1) {
                await new Promise(resolve => setTimeout(resolve, 10));
              }
            }
            
            // Verify rate limit is exceeded
            await request(testApp).get('/api/test').expect(429);
            
            // Property 3m: Wait for window to reset
            await new Promise(resolve => setTimeout(resolve, windowMs + 200));
            
            // Property 3n: Requests should succeed again after window reset
            const resetResponse = await request(testApp).get('/api/test');
            expect(resetResponse.status).toBe(200);
            expect(resetResponse.body.message).toBe('Success');
          }
        ),
        { numRuns: 1 } // Reduced due to timing requirements
      );
    }, 90000); // Increased timeout for window reset tests

    it('**Validates: Requirements 1.5** - Rate limiting should work with custom configurations', async () => {
      await fc.assert(
        fc.asyncProperty(
          fc.record({
            scenarios: fc.array(
              fc.record({
                windowMs: fc.integer({ min: 5000, max: 10000 }),
                maxRequests: fc.integer({ min: 2, max: 6 }),
                endpoint: fc.string({ minLength: 5, maxLength: 15 }).map(s => `/test/${s.replace(/[^a-zA-Z0-9]/g, 'x')}`)
              }),
              { minLength: 2, maxLength: 3 }
            )
          }),
          async ({ scenarios }) => {
            const testApp = createTestApp();
            
            // Set up multiple endpoints with different rate limiting configurations
            scenarios.forEach(scenario => {
              const rateLimiter = createRateLimiter(scenario.windowMs, scenario.maxRequests);
              testApp.use(scenario.endpoint, rateLimiter);
              testApp.get(scenario.endpoint, (_req, res) => {
                res.status(200).json({ 
                  message: 'Success',
                  endpoint: scenario.endpoint,
                  config: { windowMs: scenario.windowMs, maxRequests: scenario.maxRequests }
                });
              });
            });

            // Property 3o: Each endpoint should respect its own rate limiting configuration
            for (const scenario of scenarios) {
              let successCount = 0;
              let rateLimited = false;
              
              // Test up to double the max requests to ensure rate limiting kicks in
              for (let i = 0; i < scenario.maxRequests * 2 && !rateLimited; i++) {
                const response = await request(testApp).get(scenario.endpoint);
                
                if (response.status === 200) {
                  successCount++;
                  expect(response.body.config.maxRequests).toBe(scenario.maxRequests);
                } else if (response.status === 429) {
                  rateLimited = true;
                  expect(response.headers['ratelimit-limit']).toBe(scenario.maxRequests.toString());
                }
                
                await new Promise(resolve => setTimeout(resolve, 10));
              }
              
              // Property 3p: Should have exactly maxRequests successful requests
              expect(successCount).toBe(scenario.maxRequests);
              expect(rateLimited).toBe(true);
            }
          }
        ),
        { numRuns: 1 }
      );
    }, 60000);

    it('**Validates: Requirements 1.5** - Rate limiting should handle malformed requests appropriately', async () => {
      await fc.assert(
        fc.asyncProperty(
          fc.record({
            windowMs: fc.constant(8000),
            maxRequests: fc.integer({ min: 3, max: 5 }),
            malformedRequests: fc.array(
              fc.record({
                headers: fc.record({
                  'Content-Type': fc.oneof(
                    fc.constant('application/json'),
                    fc.constant('text/plain'),
                    fc.constant('invalid-content-type'),
                    fc.constant('')
                  ),
                  'User-Agent': fc.oneof(
                    fc.string({ minLength: 1, maxLength: 50 }),
                    fc.constant(''),
                    fc.constant('test-bot/1.0')
                  )
                }),
                body: fc.oneof(
                  fc.record({ valid: fc.string() }),
                  fc.constant('invalid json'),
                  fc.constant('')
                )
              }),
              { minLength: 2, maxLength: 4 }
            )
          }),
          async ({ windowMs, maxRequests, malformedRequests }) => {
            const testApp = createTestApp();
            const testRateLimiter = createRateLimiter(windowMs, maxRequests);
            
            testApp.use('/api/malformed', testRateLimiter);
            testApp.post('/api/malformed', (_req, res) => {
              res.status(200).json({ message: 'Processed request' });
            });

            // Property 3q: Rate limiting should apply to malformed requests
            let processedRequests = 0;
            let rateLimitedRequests = 0;
            let errorRequests = 0;
            
            // Send more requests than the limit using malformed data
            const totalRequests = maxRequests + Math.max(2, Math.floor(maxRequests / 2));
            for (let i = 0; i < totalRequests; i++) {
              const malformedRequest = malformedRequests[i % malformedRequests.length];
              
              let requestBody = malformedRequest.body;
              // Convert object body to string if needed to avoid type errors
              if (typeof requestBody === 'object' && requestBody !== null) {
                requestBody = JSON.stringify(requestBody);
              }
              
              const response = await request(testApp)
                .post('/api/malformed')
                .set(malformedRequest.headers)
                .send(requestBody);
              
              if (response.status === 200) {
                processedRequests++;
              } else if (response.status === 429) {
                rateLimitedRequests++;
                // Property 3r: Rate limited responses should have proper structure even for malformed requests
                expect(response.body).toHaveProperty('error');
                expect(response.body).toHaveProperty('retryAfter');
              } else {
                // Count other errors (400, 500, etc.) that might occur with malformed requests
                errorRequests++;
              }
              
              await new Promise(resolve => setTimeout(resolve, 10));
            }
            
            // Property 3s: Should have processed requests up to the limit, then rate limited
            // Note: Some malformed requests might cause errors before reaching rate limiter
            expect(processedRequests + errorRequests).toBeLessThanOrEqual(maxRequests);
            expect(rateLimitedRequests).toBeGreaterThan(0);
            
            // Property 3t: Total responses should equal total requests
            expect(processedRequests + rateLimitedRequests + errorRequests).toBe(totalRequests);
          }
        ),
        { numRuns: 1 }
      );
    }, 60000);
  });
});