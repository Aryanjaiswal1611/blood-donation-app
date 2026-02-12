import * as fc from 'fast-check';
import { Request, Response } from 'express';
import { sanitizeInput, preventInjection } from '../security';

// Feature: blood-donation-platform, Property 4: Input Validation Security

/**
 * Property 4: Input Validation Security
 * For any user input containing malicious content (SQL injection, XSS, etc.),
 * the system should sanitize or reject the input before processing
 * 
 * **Validates: Requirements 1.6**
 */

describe('Property 4: Input Validation Security', () => {
  let mockReq: Partial<Request>;
  let mockRes: Partial<Response>;
  let nextCalled: boolean;
  let responseData: any;

  beforeEach(() => {
    nextCalled = false;
    responseData = undefined;

    mockReq = {
      body: {},
      query: {},
      params: {},
    };

    mockRes = {
      status: jest.fn().mockReturnThis(),
      json: jest.fn((data) => {
        responseData = data;
        return mockRes as Response;
      }),
    };
  });

  const next = () => {
    nextCalled = true;
  };

  describe('XSS Attack Prevention', () => {
    it('should sanitize script tags from any string input', () => {
      fc.assert(
        fc.property(
          fc.string(),
          fc.constantFrom('<script>', '</script>', '<SCRIPT>', '</SCRIPT>'),
          (baseString, scriptTag) => {
            const maliciousInput = `${baseString}${scriptTag}alert('xss')${scriptTag.replace('<', '</')}`;
            
            mockReq.body = { content: maliciousInput };
            sanitizeInput(mockReq as Request, mockRes as Response, next);

            expect(nextCalled).toBe(true);
            expect(mockReq.body.content).not.toContain('<script');
            expect(mockReq.body.content).not.toContain('</script');
            expect(mockReq.body.content).not.toContain('<SCRIPT');
          }
        ),
        { numRuns: 100 }
      );
    });

    it('should remove javascript: protocol from any input', () => {
      fc.assert(
        fc.property(
          fc.string(),
          (baseString) => {
            const maliciousInput = `${baseString}javascript:alert('xss')`;
            
            mockReq.body = { url: maliciousInput };
            sanitizeInput(mockReq as Request, mockRes as Response, next);

            expect(nextCalled).toBe(true);
            expect(mockReq.body.url).not.toContain('javascript:');
          }
        ),
        { numRuns: 100 }
      );
    });

    it('should remove event handlers from any input', () => {
      fc.assert(
        fc.property(
          fc.string(),
          fc.constantFrom('onclick', 'onerror', 'onload', 'onmouseover'),
          (baseString, eventHandler) => {
            const maliciousInput = `${baseString} ${eventHandler}=alert('xss')`;
            
            mockReq.body = { html: maliciousInput };
            sanitizeInput(mockReq as Request, mockRes as Response, next);

            expect(nextCalled).toBe(true);
            expect(mockReq.body.html.toLowerCase()).not.toMatch(/on\w+\s*=/);
          }
        ),
        { numRuns: 100 }
      );
    });

    it('should remove iframe tags from any input', () => {
      fc.assert(
        fc.property(
          fc.string(),
          (baseString) => {
            const maliciousInput = `${baseString}<iframe src="evil.com"></iframe>`;
            
            mockReq.body = { content: maliciousInput };
            sanitizeInput(mockReq as Request, mockRes as Response, next);

            expect(nextCalled).toBe(true);
            expect(mockReq.body.content).not.toContain('<iframe');
            expect(mockReq.body.content).not.toContain('</iframe');
          }
        ),
        { numRuns: 100 }
      );
    });

    it('should sanitize nested objects recursively', () => {
      fc.assert(
        fc.property(
          fc.string(),
          (baseString) => {
            const maliciousInput = {
              level1: {
                level2: {
                  level3: `${baseString}<script>alert('xss')</script>`,
                },
              },
            };
            
            mockReq.body = maliciousInput;
            sanitizeInput(mockReq as Request, mockRes as Response, next);

            expect(nextCalled).toBe(true);
            expect(JSON.stringify(mockReq.body)).not.toContain('<script');
          }
        ),
        { numRuns: 100 }
      );
    });

    it('should sanitize arrays of strings', () => {
      fc.assert(
        fc.property(
          fc.array(fc.string(), { minLength: 1, maxLength: 10 }),
          (strings) => {
            const maliciousArray = strings.map(s => `${s}<script>alert('xss')</script>`);
            
            mockReq.body = { items: maliciousArray };
            sanitizeInput(mockReq as Request, mockRes as Response, next);

            expect(nextCalled).toBe(true);
            expect(JSON.stringify(mockReq.body.items)).not.toContain('<script');
          }
        ),
        { numRuns: 100 }
      );
    });
  });

  describe('SQL/NoSQL Injection Prevention', () => {
    it('should reject MongoDB operator injection in object keys', () => {
      fc.assert(
        fc.property(
          fc.constantFrom('$where', '$ne', '$gt', '$regex', '$or'),
          fc.string(),
          (operator, value) => {
            mockReq.body = { [operator]: value };
            preventInjection(mockReq as Request, mockRes as Response, next);

            expect(nextCalled).toBe(false);
            expect(mockRes.status).toHaveBeenCalledWith(400);
            expect(responseData).toHaveProperty('error');
          }
        ),
        { numRuns: 100 }
      );
    });

    it('should reject MongoDB operators in string values', () => {
      fc.assert(
        fc.property(
          fc.string(),
          fc.constantFrom('$where', '$ne', '$gt', '$lt', '$regex'),
          (baseString, operator) => {
            const maliciousInput = `${baseString}${operator}`;
            
            mockReq.body = { query: maliciousInput };
            preventInjection(mockReq as Request, mockRes as Response, next);

            expect(nextCalled).toBe(false);
            expect(mockRes.status).toHaveBeenCalledWith(400);
          }
        ),
        { numRuns: 100 }
      );
    });

    it('should reject SQL injection keywords', () => {
      fc.assert(
        fc.property(
          fc.string(),
          fc.constantFrom('SELECT', 'DROP', 'DELETE', 'INSERT', 'UPDATE', 'UNION'),
          (baseString, sqlKeyword) => {
            const maliciousInput = `${baseString} ${sqlKeyword} * FROM users`;
            
            mockReq.body = { search: maliciousInput };
            preventInjection(mockReq as Request, mockRes as Response, next);

            expect(nextCalled).toBe(false);
            expect(mockRes.status).toHaveBeenCalledWith(400);
          }
        ),
        { numRuns: 100 }
      );
    });

    it('should reject SQL comment patterns', () => {
      fc.assert(
        fc.property(
          fc.string(),
          fc.constantFrom('--', '/*', '*/', ';'),
          (baseString, commentPattern) => {
            const maliciousInput = `${baseString}${commentPattern}`;
            
            mockReq.body = { input: maliciousInput };
            preventInjection(mockReq as Request, mockRes as Response, next);

            expect(nextCalled).toBe(false);
            expect(mockRes.status).toHaveBeenCalledWith(400);
          }
        ),
        { numRuns: 100 }
      );
    });

    it('should check nested objects for injection patterns', () => {
      fc.assert(
        fc.property(
          fc.string(),
          (baseString) => {
            const maliciousInput = {
              user: {
                email: `${baseString}' OR '1'='1`,
              },
            };
            
            mockReq.body = maliciousInput;
            preventInjection(mockReq as Request, mockRes as Response, next);

            expect(nextCalled).toBe(false);
            expect(mockRes.status).toHaveBeenCalledWith(400);
          }
        ),
        { numRuns: 100 }
      );
    });

    it('should check arrays for injection patterns', () => {
      fc.assert(
        fc.property(
          fc.array(fc.string(), { minLength: 1, maxLength: 5 }),
          (strings) => {
            const maliciousArray = [...strings, '$where: function() { return true; }'];
            
            mockReq.body = { filters: maliciousArray };
            preventInjection(mockReq as Request, mockRes as Response, next);

            expect(nextCalled).toBe(false);
            expect(mockRes.status).toHaveBeenCalledWith(400);
          }
        ),
        { numRuns: 100 }
      );
    });
  });

  describe('Safe Input Handling', () => {
    it('should allow safe strings to pass through', () => {
      fc.assert(
        fc.property(
          fc.string().filter(s => 
            !s.includes('<') && 
            !s.includes('$') && 
            !s.includes('--') &&
            !s.includes('/*') &&
            !/\b(SELECT|DROP|DELETE|INSERT|UPDATE)\b/i.test(s)
          ),
          (safeString) => {
            mockReq.body = { content: safeString };
            
            sanitizeInput(mockReq as Request, mockRes as Response, () => {});
            preventInjection(mockReq as Request, mockRes as Response, next);

            expect(nextCalled).toBe(true);
          }
        ),
        { numRuns: 100 }
      );
    });

    it('should preserve safe nested structures', () => {
      fc.assert(
        fc.property(
          fc.record({
            name: fc.string().filter(s => !s.includes('<') && !s.includes('$')),
            age: fc.integer({ min: 0, max: 150 }),
            active: fc.boolean(),
          }),
          (safeData) => {
            mockReq.body = safeData;
            
            sanitizeInput(mockReq as Request, mockRes as Response, () => {});
            preventInjection(mockReq as Request, mockRes as Response, next);

            expect(nextCalled).toBe(true);
            expect(mockReq.body).toMatchObject(safeData);
          }
        ),
        { numRuns: 100 }
      );
    });
  });

  describe('Query and Params Sanitization', () => {
    it('should sanitize query parameters', () => {
      fc.assert(
        fc.property(
          fc.string(),
          (baseString) => {
            mockReq.query = { search: `${baseString}<script>alert('xss')</script>` };
            sanitizeInput(mockReq as Request, mockRes as Response, next);

            expect(nextCalled).toBe(true);
            expect(JSON.stringify(mockReq.query)).not.toContain('<script');
          }
        ),
        { numRuns: 100 }
      );
    });

    it('should sanitize URL parameters', () => {
      fc.assert(
        fc.property(
          fc.string(),
          (baseString) => {
            mockReq.params = { id: `${baseString}<script>alert('xss')</script>` };
            sanitizeInput(mockReq as Request, mockRes as Response, next);

            expect(nextCalled).toBe(true);
            expect(JSON.stringify(mockReq.params)).not.toContain('<script');
          }
        ),
        { numRuns: 100 }
      );
    });

    it('should reject injection in query parameters', () => {
      fc.assert(
        fc.property(
          fc.constantFrom('$where', '$ne', '$gt'),
          (operator) => {
            mockReq.query = { filter: operator };
            preventInjection(mockReq as Request, mockRes as Response, next);

            expect(nextCalled).toBe(false);
            expect(mockRes.status).toHaveBeenCalledWith(400);
          }
        ),
        { numRuns: 100 }
      );
    });
  });

  describe('Edge Cases', () => {
    it('should handle empty inputs safely', () => {
      mockReq.body = {};
      mockReq.query = {};
      mockReq.params = {};
      
      sanitizeInput(mockReq as Request, mockRes as Response, () => {});
      preventInjection(mockReq as Request, mockRes as Response, next);

      expect(nextCalled).toBe(true);
    });

    it('should handle null and undefined values', () => {
      fc.assert(
        fc.property(
          fc.constantFrom(null, undefined),
          (value) => {
            mockReq.body = { field: value };
            
            sanitizeInput(mockReq as Request, mockRes as Response, () => {});
            preventInjection(mockReq as Request, mockRes as Response, next);

            expect(nextCalled).toBe(true);
          }
        ),
        { numRuns: 50 }
      );
    });

    it('should handle numeric values without modification', () => {
      fc.assert(
        fc.property(
          fc.integer(),
          fc.float(),
          (int, float) => {
            mockReq.body = { intValue: int, floatValue: float };
            
            sanitizeInput(mockReq as Request, mockRes as Response, () => {});
            preventInjection(mockReq as Request, mockRes as Response, next);

            expect(nextCalled).toBe(true);
            expect(mockReq.body.intValue).toBe(int);
            expect(mockReq.body.floatValue).toBe(float);
          }
        ),
        { numRuns: 100 }
      );
    });

    it('should handle boolean values without modification', () => {
      fc.assert(
        fc.property(
          fc.boolean(),
          (bool) => {
            mockReq.body = { flag: bool };
            
            sanitizeInput(mockReq as Request, mockRes as Response, () => {});
            preventInjection(mockReq as Request, mockRes as Response, next);

            expect(nextCalled).toBe(true);
            expect(mockReq.body.flag).toBe(bool);
          }
        ),
        { numRuns: 50 }
      );
    });
  });
});
