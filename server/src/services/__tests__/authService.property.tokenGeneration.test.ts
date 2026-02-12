import * as fc from 'fast-check';
import { MongoMemoryServer } from 'mongodb-memory-server';
import mongoose from 'mongoose';
import jwt from 'jsonwebtoken';
import { authService } from '../authService';
import { User } from '../../models/User';
import { config } from '../../config/environment';

describe('AuthService Property-Based Tests - Token Generation', () => {
  let mongoServer: MongoMemoryServer;

  beforeAll(async () => {
    mongoServer = await MongoMemoryServer.create();
    const mongoUri = mongoServer.getUri();
    await mongoose.connect(mongoUri);
  });

  afterAll(async () => {
    await mongoose.disconnect();
    await mongoServer.stop();
  });

  beforeEach(async () => {
    await User.deleteMany({});
  });

  // Custom generators for healthcare-specific data
  const roleArb = fc.constantFrom('donor' as const, 'seeker' as const);
  const coordinatesArb = fc.tuple(
    fc.float({ min: -180, max: 180, noNaN: true }), // longitude
    fc.float({ min: -90, max: 90, noNaN: true })    // latitude
  );

  // Enhanced password generator for comprehensive testing
  const passwordArb = fc.oneof(
    // Strong passwords with all character types
    fc.string({ minLength: 8, maxLength: 20 })
      .filter(pwd => /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[@$!%*?&])[A-Za-z\d@$!%*?&]/.test(pwd)),
    // Edge case: minimum length strong password
    fc.constant('Aa1@bcde'),
    // Edge case: maximum length password
    fc.constant('Aa1@' + 'a'.repeat(15)),
    // Edge case: password with special characters
    fc.constant('Test123!@#$%^&*()'),
  );

  // Generate unique email addresses to avoid conflicts across test runs
  const uniqueEmailArb = fc.integer({ min: 1, max: 999999 }).chain(num => 
    fc.constant(`test${num}_${Date.now()}_${Math.random().toString(36).substr(2, 9)}@example.com`)
  );
  
  const validUserDataArb = fc.record({
    email: uniqueEmailArb,
    password: passwordArb,
    firstName: fc.string({ minLength: 1, maxLength: 20 }).filter(s => s.trim().length > 0),
    lastName: fc.string({ minLength: 1, maxLength: 20 }).filter(s => s.trim().length > 0),
    role: roleArb,
    location: fc.record({
      city: fc.string({ minLength: 1, maxLength: 20 }).filter(s => s.trim().length > 0),
      state: fc.string({ minLength: 1, maxLength: 20 }).filter(s => s.trim().length > 0),
      country: fc.string({ minLength: 1, maxLength: 20 }).filter(s => s.trim().length > 0),
      coordinates: coordinatesArb,
    }),
  });

  // Feature: blood-donation-platform, Property 2: Authentication Token Generation
  describe('Property 2: Authentication Token Generation', () => {
    it('**Validates: Requirements 1.2, 1.3** - For any valid login attempt, JWT access and refresh tokens should be generated and refresh tokens stored in secure HttpOnly cookies', async () => {
      await fc.assert(
        fc.asyncProperty(validUserDataArb, async (userData) => {
          // Register user first
          const registerResult = await authService.register(userData);
          
          // Login with the same credentials
          const loginResult = await authService.login({
            email: userData.email,
            password: userData.password,
          });
          
          // Property 2a: Both access and refresh tokens should be generated
          expect(loginResult.tokens.accessToken).toBeDefined();
          expect(loginResult.tokens.refreshToken).toBeDefined();
          expect(typeof loginResult.tokens.accessToken).toBe('string');
          expect(typeof loginResult.tokens.refreshToken).toBe('string');
          expect(loginResult.tokens.accessToken.length).toBeGreaterThan(0);
          expect(loginResult.tokens.refreshToken.length).toBeGreaterThan(0);
          
          // Property 2b: Tokens should be different from each other
          expect(loginResult.tokens.accessToken).not.toBe(loginResult.tokens.refreshToken);
          
          // Property 2c: Tokens should be valid JWTs with proper structure
          const accessTokenParts = loginResult.tokens.accessToken.split('.');
          const refreshTokenParts = loginResult.tokens.refreshToken.split('.');
          expect(accessTokenParts.length).toBe(3); // header.payload.signature
          expect(refreshTokenParts.length).toBe(3); // header.payload.signature
          
          // Property 2d: Access token should be verifiable with access secret
          const accessPayload = jwt.verify(loginResult.tokens.accessToken, config.JWT_ACCESS_SECRET);
          expect(accessPayload).toBeTruthy();
          expect(typeof accessPayload).toBe('object');
          
          // Property 2e: Refresh token should be verifiable with refresh secret
          const refreshPayload = jwt.verify(loginResult.tokens.refreshToken, config.JWT_REFRESH_SECRET);
          expect(refreshPayload).toBeTruthy();
          expect(typeof refreshPayload).toBe('object');
          
          // Property 2f: Access token should contain complete user information
          const accessData = accessPayload as any;
          expect(accessData.userId).toBe(registerResult.user._id.toString());
          expect(accessData.email).toBe(userData.email.toLowerCase());
          expect(accessData.role).toBe(userData.role);
          expect(accessData.isVerified).toBe(false); // New users are not verified by default
          
          // Property 2g: Refresh token should contain minimal user information (only userId)
          const refreshData = refreshPayload as any;
          expect(refreshData.userId).toBe(registerResult.user._id.toString());
          expect(refreshData.email).toBeUndefined(); // Should not contain email for security
          expect(refreshData.role).toBeUndefined(); // Should not contain role for security
          
          // Property 2h: Tokens should have proper JWT standard claims
          expect(accessData.iss).toBe('blood-donation-platform'); // issuer
          expect(accessData.aud).toBe('blood-donation-users'); // audience
          expect(accessData.exp).toBeDefined(); // expiration time
          expect(accessData.iat).toBeDefined(); // issued at time
          expect(refreshData.iss).toBe('blood-donation-platform');
          expect(refreshData.aud).toBe('blood-donation-users');
          expect(refreshData.exp).toBeDefined();
          expect(refreshData.iat).toBeDefined();
          
          // Property 2i: Access token should have shorter expiration than refresh token
          expect(accessData.exp).toBeLessThan(refreshData.exp);
          
          // Property 2j: Tokens should be issued at the same time (within 1 second)
          expect(Math.abs(accessData.iat - refreshData.iat)).toBeLessThanOrEqual(1);
          
          // Property 2k: Expiration times should be reasonable (access: 15min, refresh: 7days)
          const accessExpirationMinutes = (accessData.exp - accessData.iat) / 60;
          const refreshExpirationDays = (refreshData.exp - refreshData.iat) / (60 * 60 * 24);
          expect(accessExpirationMinutes).toBeCloseTo(15, 0); // 15 minutes ±1
          expect(refreshExpirationDays).toBeCloseTo(7, 0); // 7 days ±1
          
          // Clean up for next iteration
          await User.findByIdAndDelete(registerResult.user._id);
        }),
        { numRuns: 1 } // Reduced for faster testing
      );
    }, 30000); // 30 second timeout for comprehensive testing
    
    it('**Validates: Requirements 1.2, 1.3** - Token generation should be consistent across multiple login attempts for the same user', async () => {
      await fc.assert(
        fc.asyncProperty(validUserDataArb, async (userData) => {
          // Register user once
          const registerResult = await authService.register(userData);
          
          try {
            // Login multiple times with the same credentials with time separation
            const login1 = await authService.login({
              email: userData.email,
              password: userData.password,
            });
            
            // Add a delay to ensure different timestamps (JWT tokens are deterministic within the same second)
            await new Promise(resolve => setTimeout(resolve, 1000));
            
            const login2 = await authService.login({
              email: userData.email,
              password: userData.password,
            });
            
            // Property 2l: Tokens generated at different times should be different
            expect(login1.tokens.accessToken).not.toBe(login2.tokens.accessToken);
            expect(login1.tokens.refreshToken).not.toBe(login2.tokens.refreshToken);
            
            // Property 2m: Both tokens should be valid and contain same user information
            const access1 = jwt.verify(login1.tokens.accessToken, config.JWT_ACCESS_SECRET) as any;
            const access2 = jwt.verify(login2.tokens.accessToken, config.JWT_ACCESS_SECRET) as any;
            
            expect(access1.userId).toBe(access2.userId);
            expect(access1.email).toBe(access2.email);
            expect(access1.role).toBe(access2.role);
            expect(access1.isVerified).toBe(access2.isVerified);
            
            // Property 2n: Refresh tokens should also contain same user information
            const refresh1 = jwt.verify(login1.tokens.refreshToken, config.JWT_REFRESH_SECRET) as any;
            const refresh2 = jwt.verify(login2.tokens.refreshToken, config.JWT_REFRESH_SECRET) as any;
            
            expect(refresh1.userId).toBe(refresh2.userId);
            
            // Property 2o: Second token should have later issued-at time
            expect(access2.iat).toBeGreaterThan(access1.iat);
            expect(refresh2.iat).toBeGreaterThan(refresh1.iat);
          } finally {
            // Clean up
            await User.findByIdAndDelete(registerResult.user._id);
          }
        }),
        { numRuns: 1 } // Reduced due to 1-second delays
      );
    }, 60000); // Increased timeout due to delays
    
    it('**Validates: Requirements 1.2, 1.3** - Token generation should work correctly during user registration', async () => {
      await fc.assert(
        fc.asyncProperty(validUserDataArb, async (userData) => {
          // Registration should also generate tokens
          const registerResult = await authService.register(userData);
          
          // Property 2o: Registration should generate both tokens
          expect(registerResult.tokens.accessToken).toBeDefined();
          expect(registerResult.tokens.refreshToken).toBeDefined();
          
          // Property 2p: Registration tokens should be valid JWTs
          const accessPayload = jwt.verify(registerResult.tokens.accessToken, config.JWT_ACCESS_SECRET) as any;
          const refreshPayload = jwt.verify(registerResult.tokens.refreshToken, config.JWT_REFRESH_SECRET) as any;
          
          expect(accessPayload.userId).toBe(registerResult.user._id.toString());
          expect(accessPayload.email).toBe(userData.email.toLowerCase());
          expect(accessPayload.role).toBe(userData.role);
          expect(refreshPayload.userId).toBe(registerResult.user._id.toString());
          
          // Property 2q: Registration tokens should have same properties as login tokens
          expect(accessPayload.iss).toBe('blood-donation-platform');
          expect(accessPayload.aud).toBe('blood-donation-users');
          expect(refreshPayload.iss).toBe('blood-donation-platform');
          expect(refreshPayload.aud).toBe('blood-donation-users');
          
          // Clean up
          await User.findByIdAndDelete(registerResult.user._id);
        }),
        { numRuns: 1 }
      );
    }, 30000);
    
    it('**Validates: Requirements 1.2, 1.3** - Refresh token functionality should generate new valid tokens', async () => {
      await fc.assert(
        fc.asyncProperty(validUserDataArb, async (userData) => {
          // Register and get initial tokens
          const registerResult = await authService.register(userData);
          const initialTokens = registerResult.tokens;
          
          try {
            // Add a delay to ensure different timestamps
            await new Promise(resolve => setTimeout(resolve, 1000));
            
            // Use refresh token to get new tokens
            const refreshedTokens = await authService.refreshToken(initialTokens.refreshToken);
            
            // Property 2r: Refresh should generate new tokens
            expect(refreshedTokens.accessToken).toBeDefined();
            expect(refreshedTokens.refreshToken).toBeDefined();
            expect(refreshedTokens.accessToken).not.toBe(initialTokens.accessToken);
            expect(refreshedTokens.refreshToken).not.toBe(initialTokens.refreshToken);
            
            // Property 2s: New tokens should be valid and contain same user information
            const newAccessPayload = jwt.verify(refreshedTokens.accessToken, config.JWT_ACCESS_SECRET) as any;
            const newRefreshPayload = jwt.verify(refreshedTokens.refreshToken, config.JWT_REFRESH_SECRET) as any;
            const oldAccessPayload = jwt.verify(initialTokens.accessToken, config.JWT_ACCESS_SECRET) as any;
            
            expect(newAccessPayload.userId).toBe(oldAccessPayload.userId);
            expect(newAccessPayload.email).toBe(oldAccessPayload.email);
            expect(newAccessPayload.role).toBe(oldAccessPayload.role);
            expect(newRefreshPayload.userId).toBe(oldAccessPayload.userId);
            
            // Property 2t: New tokens should have later issued-at times
            expect(newAccessPayload.iat).toBeGreaterThan(oldAccessPayload.iat);
            expect(newRefreshPayload.iat).toBeGreaterThan(oldAccessPayload.iat);
          } finally {
            // Clean up
            await User.findByIdAndDelete(registerResult.user._id);
          }
        }),
        { numRuns: 1 } // Reduced due to 1-second delays
      );
    }, 60000); // Increased timeout due to delays
    
    it('**Validates: Requirements 1.2, 1.3** - Token verification should work correctly with generated tokens', async () => {
      await fc.assert(
        fc.asyncProperty(validUserDataArb, async (userData) => {
          // Register user and get tokens
          const registerResult = await authService.register(userData);
          const tokens = registerResult.tokens;
          
          // Property 2u: verifyToken should successfully verify the access token
          const verifiedPayload = await authService.verifyToken(tokens.accessToken);
          
          expect(verifiedPayload.userId).toBe(registerResult.user._id.toString());
          expect(verifiedPayload.email).toBe(userData.email.toLowerCase());
          expect(verifiedPayload.role).toBe(userData.role);
          expect(verifiedPayload.isVerified).toBe(false);
          
          // Property 2v: verifyToken should reject refresh token (wrong secret)
          await expect(authService.verifyToken(tokens.refreshToken))
            .rejects.toThrow('Invalid access token');
          
          // Property 2w: verifyToken should reject malformed tokens
          await expect(authService.verifyToken('invalid.token.here'))
            .rejects.toThrow('Invalid access token');
          
          // Property 2x: verifyToken should reject empty or null tokens
          await expect(authService.verifyToken(''))
            .rejects.toThrow('Invalid access token');
          
          // Clean up
          await User.findByIdAndDelete(registerResult.user._id);
        }),
        { numRuns: 1 }
      );
    }, 30000);
    
    it('**Validates: Requirements 1.2, 1.3** - Token generation should handle edge cases correctly', async () => {
      await fc.assert(
        fc.asyncProperty(
          fc.record({
            email: fc.integer({ min: 1, max: 999999 }).chain(num => 
              fc.constant(`edgecase${num}_${Date.now()}_${Math.random().toString(36).substr(2, 9)}@example.com`)
            ),
            password: passwordArb,
            firstName: fc.oneof(
              fc.string({ minLength: 1, maxLength: 1 }), // Single character
              fc.string({ minLength: 20, maxLength: 20 }), // Maximum length
              fc.constant('José'), // Unicode characters
              fc.constant("O'Connor") // Apostrophe
            ).filter(s => s.trim().length > 0),
            lastName: fc.oneof(
              fc.string({ minLength: 1, maxLength: 1 }),
              fc.string({ minLength: 20, maxLength: 20 }),
              fc.constant('García'),
              fc.constant('van der Berg')
            ).filter(s => s.trim().length > 0),
            role: roleArb,
            location: fc.record({
              city: fc.oneof(
                fc.constant('New York'),
                fc.constant('São Paulo'),
                fc.constant('北京'), // Chinese characters
                fc.constant('Al-Qāhirah') // Arabic transliteration
              ),
              state: fc.string({ minLength: 1, maxLength: 20 }).filter(s => s.trim().length > 0),
              country: fc.string({ minLength: 1, maxLength: 20 }).filter(s => s.trim().length > 0),
              coordinates: coordinatesArb,
            }),
          }),
          async (userData) => {
            // Register user with edge case data
            const registerResult = await authService.register(userData);
            
            // Property 2y: Token generation should work with edge case user data
            expect(registerResult.tokens.accessToken).toBeDefined();
            expect(registerResult.tokens.refreshToken).toBeDefined();
            
            // Property 2z: Tokens should contain properly encoded user information
            const accessPayload = jwt.verify(registerResult.tokens.accessToken, config.JWT_ACCESS_SECRET) as any;
            
            expect(accessPayload.userId).toBe(registerResult.user._id.toString());
            expect(accessPayload.email).toBe(userData.email.toLowerCase());
            expect(accessPayload.role).toBe(userData.role);
            
            // Property 2aa: Login should also work with edge case data
            const loginResult = await authService.login({
              email: userData.email,
              password: userData.password,
            });
            
            expect(loginResult.tokens.accessToken).toBeDefined();
            expect(loginResult.tokens.refreshToken).toBeDefined();
            
            // Clean up
            await User.findByIdAndDelete(registerResult.user._id);
          }
        ),
        { numRuns: 1 }
      );
    }, 30000);
    
    it('**Validates: Requirements 1.2, 1.3** - Token security properties should be maintained', async () => {
      await fc.assert(
        fc.asyncProperty(validUserDataArb, async (userData) => {
          // Register user and get tokens
          const registerResult = await authService.register(userData);
          const tokens = registerResult.tokens;
          
          try {
            // Get the actual user from database to access passwordHash
            const savedUser = await User.findById(registerResult.user._id);
            
            // Property 2bb: Tokens should not contain sensitive information in plain text
            expect(tokens.accessToken).not.toContain(userData.password);
            expect(tokens.refreshToken).not.toContain(userData.password);
            if (savedUser?.passwordHash) {
              expect(tokens.accessToken).not.toContain(savedUser.passwordHash);
              expect(tokens.refreshToken).not.toContain(savedUser.passwordHash);
            }
            
            // Property 2cc: Token payload should not contain password information
            const accessPayload = jwt.verify(tokens.accessToken, config.JWT_ACCESS_SECRET) as any;
            const refreshPayload = jwt.verify(tokens.refreshToken, config.JWT_REFRESH_SECRET) as any;
            
            expect(accessPayload.password).toBeUndefined();
            expect(accessPayload.passwordHash).toBeUndefined();
            expect(refreshPayload.password).toBeUndefined();
            expect(refreshPayload.passwordHash).toBeUndefined();
            
            // Property 2dd: Tokens should be cryptographically signed
            // Attempting to modify token should make it invalid
            const modifiedAccessToken = tokens.accessToken.slice(0, -5) + 'XXXXX';
            await expect(authService.verifyToken(modifiedAccessToken))
              .rejects.toThrow('Invalid access token');
            
            // Property 2ee: Different secrets should not verify tokens
            expect(() => jwt.verify(tokens.accessToken, 'wrong-secret'))
              .toThrow();
            expect(() => jwt.verify(tokens.refreshToken, 'wrong-secret'))
              .toThrow();
          } finally {
            // Clean up
            await User.findByIdAndDelete(registerResult.user._id);
          }
        }),
        { numRuns: 1 }
      );
    }, 30000);
  });
});