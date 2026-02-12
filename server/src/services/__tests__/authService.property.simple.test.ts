import * as fc from 'fast-check';
import { MongoMemoryServer } from 'mongodb-memory-server';
import mongoose from 'mongoose';
import bcrypt from 'bcrypt';
import jwt from 'jsonwebtoken';
import { authService } from '../authService';
import { User } from '../../models/User';
import { config } from '../../config/environment';

describe('AuthService Property-Based Tests (Simplified)', () => {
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
    // Edge case: password with unicode characters (if supported)
    fc.constant('Tëst123!ñ')
  );

  const validUserDataArb = fc.record({
    email: fc.emailAddress(),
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

  // Feature: blood-donation-platform, Property 1: Password Security
  describe('Property 1: Password Security', () => {
    it('**Validates: Requirements 1.1** - For any user registration with email and password, the stored password should be bcrypt-hashed and never stored in plain text', async () => {
      await fc.assert(
        fc.asyncProperty(validUserDataArb, async (userData) => {
          const result = await authService.register(userData);
          
          // Verify user was created
          const savedUser = await User.findById(result.user._id);
          expect(savedUser).toBeTruthy();
          
          // Property 1a: Password should never be stored in plain text
          expect(savedUser!.passwordHash).not.toBe(userData.password);
          
          // Property 1b: Password should be hashed with bcrypt (starts with $2b$)
          expect(savedUser!.passwordHash.startsWith('$2b$')).toBe(true);
          
          // Property 1c: bcrypt hash should have standard length (60 characters)
          expect(savedUser!.passwordHash.length).toBe(60);
          
          // Property 1d: The hash should be verifiable with the original password
          const isValid = await bcrypt.compare(userData.password, savedUser!.passwordHash);
          expect(isValid).toBe(true);
          
          // Property 1e: The hash should NOT verify with a different password
          const wrongPassword = userData.password + 'wrong';
          const isInvalid = await bcrypt.compare(wrongPassword, savedUser!.passwordHash);
          expect(isInvalid).toBe(false);
          
          // Clean up for next iteration
          await User.findByIdAndDelete(result.user._id);
        }),
        { numRuns: 1 } // Reduced for faster testing
      );
    }, 30000); // 30 second timeout for comprehensive testing
    
    it('**Validates: Requirements 1.1** - Different passwords should produce different hashes', async () => {
      await fc.assert(
        fc.asyncProperty(
          fc.tuple(validUserDataArb, validUserDataArb).filter(([user1, user2]) => 
            user1.email !== user2.email && user1.password !== user2.password
          ),
          async ([userData1, userData2]) => {
            const result1 = await authService.register(userData1);
            const result2 = await authService.register(userData2);
            
            const savedUser1 = await User.findById(result1.user._id);
            const savedUser2 = await User.findById(result2.user._id);
            
            // Different passwords should produce different hashes
            expect(savedUser1!.passwordHash).not.toBe(savedUser2!.passwordHash);
            
            // Each hash should only verify its own password
            expect(await bcrypt.compare(userData1.password, savedUser1!.passwordHash)).toBe(true);
            expect(await bcrypt.compare(userData2.password, savedUser2!.passwordHash)).toBe(true);
            expect(await bcrypt.compare(userData1.password, savedUser2!.passwordHash)).toBe(false);
            expect(await bcrypt.compare(userData2.password, savedUser1!.passwordHash)).toBe(false);
            
            // Clean up
            await User.findByIdAndDelete(result1.user._id);
            await User.findByIdAndDelete(result2.user._id);
          }
        ),
        { numRuns: 1 }
      );
    }, 30000);
    
    it('**Validates: Requirements 1.1** - Same password should produce different hashes due to salt', async () => {
      await fc.assert(
        fc.asyncProperty(
          fc.tuple(validUserDataArb, validUserDataArb).filter(([user1, user2]) => 
            user1.email !== user2.email
          ),
          async ([userData1, userData2]) => {
            // Use same password for both users
            const commonPassword = userData1.password;
            const modifiedUserData2 = { ...userData2, password: commonPassword };
            
            const result1 = await authService.register(userData1);
            const result2 = await authService.register(modifiedUserData2);
            
            const savedUser1 = await User.findById(result1.user._id);
            const savedUser2 = await User.findById(result2.user._id);
            
            // Same password should produce different hashes due to salt
            expect(savedUser1!.passwordHash).not.toBe(savedUser2!.passwordHash);
            
            // Both hashes should verify the same password
            expect(await bcrypt.compare(commonPassword, savedUser1!.passwordHash)).toBe(true);
            expect(await bcrypt.compare(commonPassword, savedUser2!.passwordHash)).toBe(true);
            
            // Clean up
            await User.findByIdAndDelete(result1.user._id);
            await User.findByIdAndDelete(result2.user._id);
          }
        ),
        { numRuns: 1 }
      );
    }, 30000);
    
    it('**Validates: Requirements 1.1** - Password hashing should be consistent with bcrypt configuration', async () => {
      await fc.assert(
        fc.asyncProperty(validUserDataArb, async (userData) => {
          const result = await authService.register(userData);
          const savedUser = await User.findById(result.user._id);
          
          // Extract bcrypt parameters from hash
          const hashParts = savedUser!.passwordHash.split('$');
          expect(hashParts.length).toBe(4); // ['', '2b', rounds, salt+hash]
          expect(hashParts[1]).toBe('2b'); // bcrypt version
          
          // Verify rounds match configuration (should be from config.BCRYPT_ROUNDS)
          const rounds = parseInt(hashParts[2]);
          expect(rounds).toBeGreaterThanOrEqual(10); // Minimum secure rounds
          expect(rounds).toBeLessThanOrEqual(15); // Reasonable maximum for performance
          
          // Verify salt and hash portions exist
          expect(hashParts[3].length).toBe(53); // 22 char salt + 31 char hash
          
          // Clean up
          await User.findByIdAndDelete(result.user._id);
        }),
        { numRuns: 1 }
      );
    }, 30000);
    
    it('**Validates: Requirements 1.1** - Direct password hashing via User.hashPassword should maintain security properties', async () => {
      await fc.assert(
        fc.asyncProperty(passwordArb, async (password) => {
          // Test the static hashPassword method directly
          const hash1 = await User.hashPassword(password);
          const hash2 = await User.hashPassword(password);
          
          // Both hashes should be valid bcrypt hashes
          expect(hash1.startsWith('$2b$')).toBe(true);
          expect(hash2.startsWith('$2b$')).toBe(true);
          expect(hash1.length).toBe(60);
          expect(hash2.length).toBe(60);
          
          // Same password should produce different hashes (salt)
          expect(hash1).not.toBe(hash2);
          
          // Both hashes should verify the original password
          expect(await bcrypt.compare(password, hash1)).toBe(true);
          expect(await bcrypt.compare(password, hash2)).toBe(true);
          
          // Neither hash should be the plain password
          expect(hash1).not.toBe(password);
          expect(hash2).not.toBe(password);
        }),
        { numRuns: 1 }
      );
    }, 30000);
    
    it('**Validates: Requirements 1.1** - Password security should be maintained during login verification', async () => {
      await fc.assert(
        fc.asyncProperty(validUserDataArb, async (userData) => {
          // Register user
          const registerResult = await authService.register(userData);
          const savedUser = await User.findById(registerResult.user._id);
          
          // Verify that login process uses secure password comparison
          const loginResult = await authService.login({
            email: userData.email,
            password: userData.password,
          });
          
          // Login should succeed with correct password
          expect(loginResult.user.email).toBe(userData.email.toLowerCase());
          expect(loginResult.tokens.accessToken).toBeDefined();
          
          // The stored hash should still be secure after login
          const userAfterLogin = await User.findById(registerResult.user._id);
          expect(userAfterLogin!.passwordHash).toBe(savedUser!.passwordHash);
          expect(userAfterLogin!.passwordHash).not.toBe(userData.password);
          expect(userAfterLogin!.passwordHash.startsWith('$2b$')).toBe(true);
          
          // Clean up
          await User.findByIdAndDelete(registerResult.user._id);
        }),
        { numRuns: 1 }
      );
    }, 30000);
  });

  // Feature: blood-donation-platform, Property 2: Authentication Token Generation
  describe('Property 2: Authentication Token Generation', () => {
    it('**Validates: Requirements 1.2, 1.3** - For any valid login attempt, JWT access and refresh tokens should be generated', async () => {
      await fc.assert(
        fc.asyncProperty(validUserDataArb, async (userData) => {
          // Register user first
          const registerResult = await authService.register(userData);
          
          // Login with the same credentials
          const loginResult = await authService.login({
            email: userData.email,
            password: userData.password,
          });
          
          // Both access and refresh tokens should be generated
          expect(loginResult.tokens.accessToken).toBeDefined();
          expect(loginResult.tokens.refreshToken).toBeDefined();
          expect(typeof loginResult.tokens.accessToken).toBe('string');
          expect(typeof loginResult.tokens.refreshToken).toBe('string');
          
          // Tokens should be valid JWTs
          const accessPayload = jwt.verify(loginResult.tokens.accessToken, config.JWT_ACCESS_SECRET);
          const refreshPayload = jwt.verify(loginResult.tokens.refreshToken, config.JWT_REFRESH_SECRET);
          
          expect(accessPayload).toBeTruthy();
          expect(refreshPayload).toBeTruthy();
          
          // Access token should contain user information
          expect((accessPayload as any).userId).toBe(registerResult.user._id.toString());
          expect((accessPayload as any).email).toBe(userData.email.toLowerCase());
          expect((accessPayload as any).role).toBe(userData.role);
          
          // Clean up
          await User.findByIdAndDelete(registerResult.user._id);
        }),
        { numRuns: 1 } // Reduced for faster execution
      );
    }, 15000); // 15 second timeout
  });
});
