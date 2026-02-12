# Testing Framework Documentation

## Overview

The Blood Donation Platform uses a comprehensive dual testing approach combining **unit tests** and **property-based tests** to ensure reliability in life-critical healthcare scenarios.

## Testing Stack

- **Jest**: Primary testing framework with TypeScript support
- **fast-check**: Property-based testing library for randomized input testing
- **MongoDB Memory Server**: In-memory database for test isolation
- **Supertest**: HTTP assertion library for API testing
- **ts-jest**: TypeScript preprocessor for Jest

## Test Structure

```
server/src/
├── test/
│   ├── setup.ts              # Global test setup with MongoDB Memory Server
│   ├── testUtils.ts          # Common test helpers and fixtures
│   ├── fastCheckConfig.ts    # Property-based testing configuration
│   ├── testEnvironment.ts    # Test environment configuration
│   └── README.md             # This file
├── **/__tests__/             # Test files co-located with source
│   ├── *.test.ts             # Unit tests
│   └── *.property.test.ts    # Property-based tests
```

## Running Tests

```bash
# Run all tests
npm test

# Run tests in watch mode
npm run test:watch

# Run tests with coverage
npm run test:coverage

# Run specific test file
npm test -- path/to/test.test.ts

# Run tests matching pattern
npm test -- --testNamePattern="authentication"
```

## Test Types

### 1. Unit Tests

Unit tests verify specific examples, edge cases, and error conditions.

**Example:**
```typescript
describe('AuthService', () => {
  it('should hash password during registration', async () => {
    const user = await authService.register({
      email: 'test@example.com',
      password: 'password123',
      firstName: 'Test',
      lastName: 'User',
      role: 'donor',
    });

    expect(user.passwordHash).not.toBe('password123');
    expect(user.passwordHash).toMatch(/^\$2[aby]\$/);
  });
});
```

### 2. Property-Based Tests

Property-based tests verify universal properties across randomized inputs.

**Example:**
```typescript
import * as fc from 'fast-check';
import { PBT_CONFIG, emailArbitrary, passwordArbitrary } from '../test/fastCheckConfig';

// Feature: blood-donation-platform, Property 1: Password Security
describe('Property: Password Security', () => {
  it('should never store passwords in plain text', () => {
    fc.assert(
      fc.asyncProperty(
        emailArbitrary(),
        passwordArbitrary(),
        async (email, password) => {
          const user = await authService.register({
            email,
            password,
            firstName: 'Test',
            lastName: 'User',
            role: 'donor',
          });

          // Property: stored password should never equal plain text password
          expect(user.passwordHash).not.toBe(password);
          expect(user.passwordHash).toMatch(/^\$2[aby]\$/);
        }
      ),
      PBT_CONFIG
    );
  });
});
```

## Test Utilities

### Creating Test Data

```typescript
import { createTestUser, createTestDonorProfile, createTestBloodRequest } from '../test/testUtils';

// Create a test user
const user = await createTestUser({
  email: 'custom@example.com',
  role: 'donor',
});

// Create a test donor profile
const donorProfile = await createTestDonorProfile(user._id, {
  bloodGroup: 'O+',
  isAvailable: true,
});

// Create a test blood request
const request = await createTestBloodRequest(seekerId, {
  urgencyLevel: 'emergency',
  unitsNeeded: 2,
});
```

### Custom Arbitraries

```typescript
import {
  bloodGroupArbitrary,
  coordinatesArbitrary,
  urgencyLevelArbitrary,
  trustScoreArbitrary,
} from '../test/fastCheckConfig';

// Generate random blood groups
fc.assert(
  fc.property(bloodGroupArbitrary(), (bloodGroup) => {
    expect(['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-']).toContain(bloodGroup);
  })
);

// Generate random coordinates
fc.assert(
  fc.property(coordinatesArbitrary(), ([lng, lat]) => {
    expect(lng).toBeGreaterThanOrEqual(-180);
    expect(lng).toBeLessThanOrEqual(180);
    expect(lat).toBeGreaterThanOrEqual(-90);
    expect(lat).toBeLessThanOrEqual(90);
  })
);
```

## Database Testing

### Automatic Setup and Cleanup

The test setup automatically:
1. Creates a MongoDB Memory Server instance before all tests
2. Connects to the in-memory database
3. Clears all collections after each test for isolation
4. Disconnects and stops the server after all tests

```typescript
// No manual setup needed - handled by setup.ts
describe('DonorProfileService', () => {
  it('should create donor profile', async () => {
    const user = await createTestUser();
    const profile = await donorProfileService.createProfile(user._id, {
      bloodGroup: 'O+',
    });

    expect(profile.userId.toString()).toBe(user._id.toString());
  });
  // Database automatically cleaned after this test
});
```

### Manual Cleanup (if needed)

```typescript
import { cleanupDatabase } from '../test/testUtils';

afterEach(async () => {
  await cleanupDatabase();
});
```

## Code Coverage

### Coverage Thresholds

- **Server**: 75% coverage (branches, functions, lines, statements)
- **Client**: 65% coverage (branches, functions, lines, statements)

### Viewing Coverage Reports

```bash
# Generate coverage report
npm run test:coverage

# Open HTML report
open coverage/lcov-report/index.html
```

### Coverage Configuration

Coverage excludes:
- Type definition files (`*.d.ts`)
- Test files (`*.test.ts`, `*.spec.ts`)
- Index files (`index.ts`)
- Test utilities (`src/test/**`)

## Best Practices

### 1. Test Naming

```typescript
// Unit tests: describe what the test does
it('should create user with hashed password', async () => {});

// Property tests: describe the property being verified
it('should never store passwords in plain text for any valid input', () => {});
```

### 2. Test Organization

```typescript
describe('AuthService', () => {
  describe('register', () => {
    it('should create user with valid data', async () => {});
    it('should reject duplicate email', async () => {});
    it('should validate required fields', async () => {});
  });

  describe('login', () => {
    it('should return tokens for valid credentials', async () => {});
    it('should reject invalid password', async () => {});
  });
});
```

### 3. Property Test Configuration

```typescript
// Use default configuration for most tests
fc.assert(property, PBT_CONFIG);

// Override for specific needs
fc.assert(property, {
  ...PBT_CONFIG,
  numRuns: 5000, // More iterations for critical properties
  seed: 42, // Reproducible test
});
```

### 4. Async Testing

```typescript
// Always use async/await for database operations
it('should create user', async () => {
  const user = await createTestUser();
  expect(user).toBeDefined();
});

// Property tests with async operations
fc.assert(
  fc.asyncProperty(
    emailArbitrary(),
    async (email) => {
      const user = await authService.register({ email, /* ... */ });
      expect(user.email).toBe(email);
    }
  ),
  PBT_CONFIG
);
```

### 5. Error Testing

```typescript
// Test error conditions
it('should throw error for invalid blood group', async () => {
  await expect(
    donorProfileService.createProfile(userId, {
      bloodGroup: 'INVALID' as any,
    })
  ).rejects.toThrow();
});

// Property test for error handling
fc.assert(
  fc.asyncProperty(
    maliciousInputArbitrary(),
    async (maliciousInput) => {
      await expect(
        authService.register({ email: maliciousInput, /* ... */ })
      ).rejects.toThrow();
    }
  ),
  PBT_CONFIG
);
```

## Troubleshooting

### Tests Timing Out

```typescript
// Increase timeout for specific test
it('should handle long operation', async () => {
  // Test code
}, 30000); // 30 second timeout

// Or increase globally in jest.config.js
testTimeout: 30000
```

### Database Connection Issues

```typescript
// Ensure proper cleanup
afterAll(async () => {
  await mongoose.disconnect();
});

// Check for open handles
npm test -- --detectOpenHandles
```

### Memory Leaks

```typescript
// Clear all timers and intervals
afterEach(() => {
  jest.clearAllTimers();
  jest.clearAllMocks();
});
```

## CI/CD Integration

### GitHub Actions Example

```yaml
- name: Run tests
  run: npm test

- name: Upload coverage
  uses: codecov/codecov-action@v3
  with:
    files: ./coverage/lcov.info
```

## Additional Resources

- [Jest Documentation](https://jestjs.io/docs/getting-started)
- [fast-check Documentation](https://github.com/dubzzz/fast-check)
- [MongoDB Memory Server](https://github.com/nodkz/mongodb-memory-server)
- [Property-Based Testing Guide](https://hypothesis.works/articles/what-is-property-based-testing/)
