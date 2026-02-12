import fc from 'fast-check';
import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import bcrypt from 'bcrypt';
import { bloodRequestService } from '../bloodRequestService';
import { User } from '../../models/User';
import { SeekerProfile } from '../../models/SeekerProfile';
import { BloodRequest } from '../../models/BloodRequest';
import { UrgencyLevel } from '../../models/BloodRequest';

// Feature: blood-donation-platform, Property 10: Blood Request Validation

/**
 * Property 10: Blood Request Validation
 * For any blood request submission, the system should require and validate 
 * blood group, location, and urgency level before creating the request
 * **Validates: Requirements 3.1**
 */

describe('Property-Based Test: Blood Request Validation', () => {
  let mongoServer: MongoMemoryServer;
  let validSeekerId: mongoose.Types.ObjectId;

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
    // Clear all collections
    await Promise.all([
      User.deleteMany({}),
      SeekerProfile.deleteMany({}),
      BloodRequest.deleteMany({})
    ]);

    // Create proper bcrypt hash for password
    const hashedPassword = await bcrypt.hash('testpassword', 10);

    // Create a valid seeker for testing
    const seekerUser = new User({
      email: 'seeker@test.com',
      passwordHash: hashedPassword,
      firstName: 'John',
      lastName: 'Seeker',
      role: 'seeker',
      location: {
        city: 'Test City',
        state: 'Test State',
        country: 'Test Country',
        coordinates: [-74.006, 40.7128]
      }
    });
    await seekerUser.save();
    validSeekerId = seekerUser._id;

    // Create active seeker profile
    const seekerProfile = new SeekerProfile({
      userId: validSeekerId,
      isActive: true
    });
    await seekerProfile.save();
  });

  // Generators for test data
  const validBloodGroups = ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'];
  const validUrgencyLevels: UrgencyLevel[] = ['low', 'medium', 'high', 'emergency'];

  const validBloodGroupGen = fc.constantFrom(...validBloodGroups);
  const invalidBloodGroupGen = fc.string().filter(s => !validBloodGroups.includes(s));

  const validUrgencyLevelGen = fc.constantFrom(...validUrgencyLevels);
  const invalidUrgencyLevelGen = fc.string().filter(s => !(validUrgencyLevels as string[]).includes(s));

  const validCoordinatesGen = fc.tuple(
    fc.float({ min: -180, max: 180, noNaN: true }), // longitude
    fc.float({ min: -90, max: 90, noNaN: true })    // latitude
  );

  const invalidCoordinatesGen = fc.oneof(
    fc.tuple(fc.float({ min: -200, max: -181 }), fc.float({ min: -90, max: 90 })), // Invalid longitude (too low)
    fc.tuple(fc.float({ min: 181, max: 200 }), fc.float({ min: -90, max: 90 })),   // Invalid longitude (too high)
    fc.tuple(fc.float({ min: -180, max: 180 }), fc.float({ min: -100, max: -91 })), // Invalid latitude (too low)
    fc.tuple(fc.float({ min: -180, max: 180 }), fc.float({ min: 91, max: 100 })),   // Invalid latitude (too high)
    fc.array(fc.float(), { minLength: 0, maxLength: 1 }),  // Too few elements
    fc.array(fc.float(), { minLength: 3, maxLength: 5 })   // Too many elements
  );

  const validLocationGen = fc.record({
    address: fc.string({ minLength: 1, maxLength: 200 }).filter(s => s.trim().length > 0),
    city: fc.string({ minLength: 1, maxLength: 100 }).filter(s => s.trim().length > 0),
    coordinates: validCoordinatesGen,
    hospital: fc.option(fc.string({ minLength: 1, maxLength: 100 }), { nil: undefined })
  });

  const validDescriptionGen = fc.string({ minLength: 10, maxLength: 1000 }).filter(s => s.trim().length >= 10);

  test('Property: Valid blood request data should always create a request successfully', async () => {
    const validRequestDataGen = fc.record({
      seekerId: fc.constant(validSeekerId),
      bloodGroup: validBloodGroupGen,
      urgencyLevel: validUrgencyLevelGen,
      unitsNeeded: fc.integer({ min: 1, max: 10 }),
      location: validLocationGen,
      description: validDescriptionGen,
      patientInfo: fc.option(fc.record({
        age: fc.option(fc.integer({ min: 0, max: 150 })),
        gender: fc.option(fc.constantFrom('male', 'female', 'other', 'prefer-not-to-say')),
        condition: fc.option(fc.string({ maxLength: 500 }))
      }), { nil: undefined })
    });

    await fc.assert(
      fc.asyncProperty(validRequestDataGen, async (requestData: any) => {
        const bloodRequest = await bloodRequestService.createBloodRequest(requestData);

        // Verify all required fields are present and valid
        expect(bloodRequest).toBeDefined();
        expect(bloodRequest.seekerId.toString()).toBe(validSeekerId.toString());
        expect(validBloodGroups).toContain(bloodRequest.bloodGroup);
        expect(validUrgencyLevels).toContain(bloodRequest.urgencyLevel);
        expect(bloodRequest.unitsNeeded).toBeGreaterThanOrEqual(1);
        expect(bloodRequest.unitsNeeded).toBeLessThanOrEqual(10);
        expect(bloodRequest.location.address).toBeDefined();
        expect(bloodRequest.location.city).toBeDefined();
        expect(bloodRequest.location.coordinates).toHaveLength(2);
        expect(bloodRequest.description).toBeDefined();
        expect(bloodRequest.status).toBe('active');
        expect(bloodRequest.expiresAt).toBeDefined();
        expect(bloodRequest.createdAt).toBeDefined();

        // Verify coordinates are within valid ranges
        const [longitude, latitude] = bloodRequest.location.coordinates;
        expect(longitude).toBeGreaterThanOrEqual(-180);
        expect(longitude).toBeLessThanOrEqual(180);
        expect(latitude).toBeGreaterThanOrEqual(-90);
        expect(latitude).toBeLessThanOrEqual(90);
      }),
      { numRuns: 1 }
    );
  });

  test('Property: Invalid blood group should always be rejected', async () => {
    await fc.assert(
      fc.asyncProperty(
        fc.record({
          seekerId: fc.constant(validSeekerId),
          bloodGroup: invalidBloodGroupGen,
          urgencyLevel: validUrgencyLevelGen,
          unitsNeeded: fc.integer({ min: 1, max: 10 }),
          location: validLocationGen,
          description: fc.string({ minLength: 10, maxLength: 1000 })
        }),
        async (requestData: any) => {
          await expect(bloodRequestService.createBloodRequest(requestData))
            .rejects.toThrow('Invalid blood group specified');
        }
      ),
      { numRuns: 1 }
    );
  });

  test('Property: Invalid urgency level should always be rejected', async () => {
    await fc.assert(
      fc.asyncProperty(
        fc.record({
          seekerId: fc.constant(validSeekerId),
          bloodGroup: validBloodGroupGen,
          urgencyLevel: invalidUrgencyLevelGen,
          unitsNeeded: fc.integer({ min: 1, max: 10 }),
          location: validLocationGen,
          description: fc.string({ minLength: 10, maxLength: 1000 })
        }),
        async (requestData: any) => {
          await expect(bloodRequestService.createBloodRequest(requestData))
            .rejects.toThrow('Invalid urgency level specified');
        }
      ),
      { numRuns: 1 }
    );
  });

  test('Property: Invalid location coordinates should always be rejected', async () => {
    await fc.assert(
      fc.asyncProperty(
        fc.record({
          seekerId: fc.constant(validSeekerId),
          bloodGroup: validBloodGroupGen,
          urgencyLevel: validUrgencyLevelGen,
          unitsNeeded: fc.integer({ min: 1, max: 10 }),
          location: fc.record({
            address: fc.string({ minLength: 1, maxLength: 200 }),
            city: fc.string({ minLength: 1, maxLength: 100 }),
            coordinates: invalidCoordinatesGen
          }),
          description: fc.string({ minLength: 10, maxLength: 1000 })
        }),
        async (requestData: any) => {
          await expect(bloodRequestService.createBloodRequest(requestData))
            .rejects.toThrow('Invalid location coordinates');
        }
      ),
      { numRuns: 1 }
    );
  });

  test('Property: Missing required fields should always be rejected', async () => {
    // Test missing blood group
    await fc.assert(
      fc.asyncProperty(
        fc.record({
          seekerId: fc.constant(validSeekerId),
          urgencyLevel: validUrgencyLevelGen,
          unitsNeeded: fc.integer({ min: 1, max: 10 }),
          location: validLocationGen,
          description: fc.string({ minLength: 10, maxLength: 1000 })
        }),
        async (requestData: any) => {
          // TypeScript will catch this at compile time, but we test runtime behavior
          const invalidData = { ...requestData, bloodGroup: undefined } as any;
          await expect(bloodRequestService.createBloodRequest(invalidData))
            .rejects.toThrow();
        }
      ),
      { numRuns: 1 }
    );

    // Test missing urgency level
    await fc.assert(
      fc.asyncProperty(
        fc.record({
          seekerId: fc.constant(validSeekerId),
          bloodGroup: validBloodGroupGen,
          unitsNeeded: fc.integer({ min: 1, max: 10 }),
          location: validLocationGen,
          description: fc.string({ minLength: 10, maxLength: 1000 })
        }),
        async (requestData: any) => {
          const invalidData = { ...requestData, urgencyLevel: undefined } as any;
          await expect(bloodRequestService.createBloodRequest(invalidData))
            .rejects.toThrow();
        }
      ),
      { numRuns: 1 }
    );

    // Test missing location
    await fc.assert(
      fc.asyncProperty(
        fc.record({
          seekerId: fc.constant(validSeekerId),
          bloodGroup: validBloodGroupGen,
          urgencyLevel: validUrgencyLevelGen,
          unitsNeeded: fc.integer({ min: 1, max: 10 }),
          description: fc.string({ minLength: 10, maxLength: 1000 })
        }),
        async (requestData: any) => {
          const invalidData = { ...requestData, location: undefined } as any;
          await expect(bloodRequestService.createBloodRequest(invalidData))
            .rejects.toThrow();
        }
      ),
      { numRuns: 1 }
    );
  });

  test('Property: Units needed should be within valid range', async () => {
    // Test units below minimum
    await fc.assert(
      fc.asyncProperty(
        fc.record({
          seekerId: fc.constant(validSeekerId),
          bloodGroup: validBloodGroupGen,
          urgencyLevel: validUrgencyLevelGen,
          unitsNeeded: fc.integer({ min: -10, max: 0 }),
          location: validLocationGen,
          description: fc.string({ minLength: 10, maxLength: 1000 })
        }),
        async (requestData: any) => {
          await expect(bloodRequestService.createBloodRequest(requestData))
            .rejects.toThrow();
        }
      ),
      { numRuns: 1 }
    );

    // Test units above maximum
    await fc.assert(
      fc.asyncProperty(
        fc.record({
          seekerId: fc.constant(validSeekerId),
          bloodGroup: validBloodGroupGen,
          urgencyLevel: validUrgencyLevelGen,
          unitsNeeded: fc.integer({ min: 11, max: 100 }),
          location: validLocationGen,
          description: fc.string({ minLength: 10, maxLength: 1000 })
        }),
        async (requestData: any) => {
          await expect(bloodRequestService.createBloodRequest(requestData))
            .rejects.toThrow();
        }
      ),
      { numRuns: 1 }
    );
  });

  test('Property: Seeker must exist and have active profile', async () => {
    const nonExistentSeekerId = new mongoose.Types.ObjectId();

    await fc.assert(
      fc.asyncProperty(
        fc.record({
          seekerId: fc.constant(nonExistentSeekerId),
          bloodGroup: validBloodGroupGen,
          urgencyLevel: validUrgencyLevelGen,
          unitsNeeded: fc.integer({ min: 1, max: 10 }),
          location: validLocationGen,
          description: fc.string({ minLength: 10, maxLength: 1000 })
        }),
        async (requestData: any) => {
          await expect(bloodRequestService.createBloodRequest(requestData))
            .rejects.toThrow('Seeker not found');
        }
      ),
      { numRuns: 1 }
    );
  });

  test('Property: Request expiration should be set based on urgency level', async () => {
    const urgencyExpirationMap: Record<UrgencyLevel, number> = {
      emergency: 24,   // 24 hours
      high: 72,        // 72 hours
      medium: 168,     // 168 hours (1 week)
      low: 336         // 336 hours (2 weeks)
    };

    await fc.assert(
      fc.asyncProperty(
        validUrgencyLevelGen,
        async (urgencyLevel: UrgencyLevel) => {
          const requestData = {
            seekerId: validSeekerId,
            bloodGroup: 'O+' as const,
            urgencyLevel,
            unitsNeeded: 2,
            location: {
              address: '123 Test St',
              city: 'Test City',
              coordinates: [-74.006, 40.7128] as [number, number]
            },
            description: 'Test blood request for urgency validation'
          };

          const bloodRequest = await bloodRequestService.createBloodRequest(requestData);
          
          const expectedExpirationHours = urgencyExpirationMap[urgencyLevel];
          const expectedExpirationMs = expectedExpirationHours * 60 * 60 * 1000;
          const actualExpirationMs = bloodRequest.expiresAt.getTime() - bloodRequest.createdAt.getTime();

          // Allow for small timing differences (within 1 minute)
          expect(Math.abs(actualExpirationMs - expectedExpirationMs)).toBeLessThan(60 * 1000);
        }
      ),
      { numRuns: 1 }
    );
  });

  test('Property: Blood request should update seeker profile statistics', async () => {
    const validRequestDataGen = fc.record({
      seekerId: fc.constant(validSeekerId),
      bloodGroup: validBloodGroupGen,
      urgencyLevel: validUrgencyLevelGen,
      unitsNeeded: fc.integer({ min: 1, max: 10 }),
      location: validLocationGen,
      description: validDescriptionGen,
      patientInfo: fc.option(fc.record({
        age: fc.option(fc.integer({ min: 0, max: 150 })),
        gender: fc.option(fc.constantFrom('male', 'female', 'other', 'prefer-not-to-say')),
        condition: fc.option(fc.string({ maxLength: 500 }))
      }), { nil: undefined })
    });

    await fc.assert(
      fc.asyncProperty(
        validRequestDataGen,
        async (requestData: any) => {
          // Get initial seeker profile stats
          const initialProfile = await SeekerProfile.findOne({ userId: validSeekerId });
          const initialRequestCount = initialProfile?.requestStats.totalRequests || 0;

          // Create blood request
          await bloodRequestService.createBloodRequest(requestData);

          // Verify seeker profile stats were updated
          const updatedProfile = await SeekerProfile.findOne({ userId: validSeekerId });
          expect(updatedProfile?.requestStats.totalRequests).toBe(initialRequestCount + 1);
        }
      ),
      { numRuns: 1 }
    );
  });
});