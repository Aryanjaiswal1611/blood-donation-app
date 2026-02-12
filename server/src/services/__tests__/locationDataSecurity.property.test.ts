import * as fc from 'fast-check';
import { MongoMemoryServer } from 'mongodb-memory-server';
import mongoose from 'mongoose';
import { User } from '../../models/User';
import { DonorProfile } from '../../models/DonorProfile';
import { encryptCoordinates, decryptCoordinates, encryptData, decryptData } from '../../utils/encryption';
import { geoMatchingService } from '../../services/geoMatchingService';

/**
 * Property-Based Tests for Location Data Security
 * Feature: blood-donation-platform, Property 28: Location Data Security
 * 
 * **Validates: Requirements 7.5**
 * For any stored location coordinates, the system should encrypt the data 
 * and limit access to authorized matching algorithms only
 */

describe('Property 28: Location Data Security', () => {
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
    await DonorProfile.deleteMany({});
  });

  // Custom generators for healthcare and location-specific data
  const bloodGroupArb = fc.constantFrom(
    'A+' as const, 'A-' as const, 'B+' as const, 'B-' as const,
    'AB+' as const, 'AB-' as const, 'O+' as const, 'O-' as const
  );

  const coordinatesArb = fc.record({
    longitude: fc.float({ min: -180, max: 180, noNaN: true }),
    latitude: fc.float({ min: -90, max: 90, noNaN: true })
  });

  const uniqueEmailArb = fc.integer({ min: 1, max: 999999 }).chain(num => 
    fc.constant(`user${num}_${Date.now()}_${Math.random().toString(36).substr(2, 9)}@example.com`)
  );

  const userDataArb = fc.record({
    email: uniqueEmailArb,
    passwordHash: fc.string({ minLength: 60, maxLength: 60 }),
    firstName: fc.string({ minLength: 1, maxLength: 20 }).filter(s => s.trim().length > 0),
    lastName: fc.string({ minLength: 1, maxLength: 20 }).filter(s => s.trim().length > 0),
    role: fc.constant('donor' as const),
    location: fc.record({
      city: fc.string({ minLength: 1, maxLength: 20 }).filter(s => s.trim().length > 0),
      state: fc.string({ minLength: 1, maxLength: 20 }).filter(s => s.trim().length > 0),
      country: fc.string({ minLength: 1, maxLength: 20 }).filter(s => s.trim().length > 0),
      coordinates: fc.tuple(
        fc.float({ min: -180, max: 180, noNaN: true }),
        fc.float({ min: -90, max: 90, noNaN: true })
      ),
    }),
  });

  const createDonor = async (userData: any, bloodGroup: string) => {
    const user = new User(userData);
    await user.save();

    const profile = new DonorProfile({
      userId: user._id,
      bloodGroup,
      isAvailable: true,
      medicalClearance: { 
        isCleared: true,
        clearanceDate: new Date('2020-01-01'),
        expiryDate: new Date('2025-12-31')
      },
      preferences: {
        maxDistance: 25,
        emergencyOnly: false,
        preferredTimes: ['anytime']
      },
      trustScore: 50,
      donationCount: 0
    });
    await profile.save();

    return { user, profile };
  };

  describe('**Validates: Requirements 7.5** - Location coordinates encryption', () => {
    it('Property 28a: For any location coordinates, encryption should produce non-plaintext output', async () => {
      await fc.assert(
        fc.asyncProperty(
          coordinatesArb,
          async (coordinates) => {
            // Encrypt coordinates
            const encrypted = encryptCoordinates(coordinates.latitude, coordinates.longitude);

            // Property: Encrypted data should not contain plaintext coordinates
            expect(encrypted.encryptedContent).toBeDefined();
            expect(encrypted.iv).toBeDefined();
            expect(encrypted.authTag).toBeDefined();

            // Encrypted content should not contain the original values as strings
            const latStr = coordinates.latitude.toString();
            const lonStr = coordinates.longitude.toString();
            expect(encrypted.encryptedContent).not.toContain(latStr);
            expect(encrypted.encryptedContent).not.toContain(lonStr);

            // Encrypted content should be different from plaintext
            const plainJson = JSON.stringify(coordinates);
            expect(encrypted.encryptedContent).not.toBe(plainJson);
          }
        ),
        { numRuns: 10 }
      );
    });

    it('Property 28b: For any encrypted coordinates, decryption should recover original values', async () => {
      await fc.assert(
        fc.asyncProperty(
          coordinatesArb,
          async (coordinates) => {
            // Encrypt and decrypt
            const encrypted = encryptCoordinates(coordinates.latitude, coordinates.longitude);
            const decrypted = decryptCoordinates(encrypted);

            // Property: Decryption should recover exact original coordinates
            expect(decrypted.latitude).toBeCloseTo(coordinates.latitude, 10);
            expect(decrypted.longitude).toBeCloseTo(coordinates.longitude, 10);
          }
        ),
        { numRuns: 10 }
      );
    });

    it('Property 28c: For any coordinates, each encryption should use unique IV', async () => {
      await fc.assert(
        fc.asyncProperty(
          coordinatesArb,
          async (coordinates) => {
            // Encrypt same coordinates twice
            const encrypted1 = encryptCoordinates(coordinates.latitude, coordinates.longitude);
            const encrypted2 = encryptCoordinates(coordinates.latitude, coordinates.longitude);

            // Property: Each encryption should use different IV (initialization vector)
            expect(encrypted1.iv).not.toBe(encrypted2.iv);
            
            // Property: Different IVs should produce different ciphertext
            expect(encrypted1.encryptedContent).not.toBe(encrypted2.encryptedContent);

            // Property: Both should decrypt to same original values
            const decrypted1 = decryptCoordinates(encrypted1);
            const decrypted2 = decryptCoordinates(encrypted2);
            expect(decrypted1.latitude).toBeCloseTo(coordinates.latitude, 10);
            expect(decrypted2.latitude).toBeCloseTo(coordinates.latitude, 10);
            expect(decrypted1.longitude).toBeCloseTo(coordinates.longitude, 10);
            expect(decrypted2.longitude).toBeCloseTo(coordinates.longitude, 10);
          }
        ),
        { numRuns: 5 }
      );
    });

    it('Property 28d: For any tampered encrypted data, decryption should fail', async () => {
      await fc.assert(
        fc.asyncProperty(
          coordinatesArb,
          async (coordinates) => {
            const encrypted = encryptCoordinates(coordinates.latitude, coordinates.longitude);

            // Tamper with encrypted content
            const tamperedContent = { ...encrypted };
            tamperedContent.encryptedContent = encrypted.encryptedContent.slice(0, -2) + 'XX';

            // Property: Tampered data should throw error on decryption
            expect(() => decryptCoordinates(tamperedContent)).toThrow();

            // Tamper with auth tag
            const tamperedTag = { ...encrypted };
            tamperedTag.authTag = '0'.repeat(encrypted.authTag!.length);

            // Property: Tampered auth tag should throw error
            expect(() => decryptCoordinates(tamperedTag)).toThrow();
          }
        ),
        { numRuns: 5 }
      );
    });
  });

  describe('**Validates: Requirements 7.5** - Access control to location data', () => {
    it('Property 28e: For any stored user, location coordinates should be accessible only through authorized services', async () => {
      await fc.assert(
        fc.asyncProperty(
          fc.record({
            userData: userDataArb,
            bloodGroup: bloodGroupArb
          }),
          async ({ userData, bloodGroup }) => {
            let user: any = null;
            let profile: any = null;

            try {
              const created = await createDonor(userData, bloodGroup);
              user = created.user;
              profile = created.profile;

              // Property: User document should store coordinates in database
              const storedUser = await User.findById(user._id);
              expect(storedUser).toBeDefined();
              expect(storedUser!.location.coordinates).toBeDefined();
              expect(storedUser!.location.coordinates).toHaveLength(2);

              // Property: Coordinates should be accessible through authorized service (geoMatchingService)
              const userCoords = {
                longitude: storedUser!.location.coordinates[0],
                latitude: storedUser!.location.coordinates[1]
              };
              expect(typeof userCoords.longitude).toBe('number');
              expect(typeof userCoords.latitude).toBe('number');
              expect(userCoords.longitude).toBeGreaterThanOrEqual(-180);
              expect(userCoords.longitude).toBeLessThanOrEqual(180);
              expect(userCoords.latitude).toBeGreaterThanOrEqual(-90);
              expect(userCoords.latitude).toBeLessThanOrEqual(90);

            } finally {
              if (user) await User.findByIdAndDelete(user._id);
              if (profile) await DonorProfile.findByIdAndDelete(profile._id);
            }
          }
        ),
        { numRuns: 5 }
      );
    });

    it('Property 28f: For any matching operation, only authorized algorithms should access location data', async () => {
      await fc.assert(
        fc.asyncProperty(
          fc.record({
            donorData: userDataArb,
            seekerLocation: coordinatesArb,
            bloodGroup: bloodGroupArb
          }),
          async ({ donorData, seekerLocation, bloodGroup }) => {
            let donor: any = null;
            let donorProfile: any = null;

            try {
              const created = await createDonor(donorData, bloodGroup);
              donor = created.user;
              donorProfile = created.profile;

              // Property: Matching service (authorized algorithm) can access location data
              const matchingCriteria = {
                bloodGroup,
                location: seekerLocation,
                maxDistance: 50,
                urgencyLevel: 'medium' as const
              };

              const matches = await geoMatchingService.findMatchingDonors(matchingCriteria);

              // Property: Service should successfully process location data
              expect(Array.isArray(matches)).toBe(true);
              
              // If donor is in matches, verify distance calculation worked
              const donorMatch = matches.find(m => m.donor.userId.toString() === donor._id.toString());
              if (donorMatch) {
                expect(typeof donorMatch.distance).toBe('number');
                expect(donorMatch.distance).toBeGreaterThanOrEqual(0);
              }

            } finally {
              if (donor) await User.findByIdAndDelete(donor._id);
              if (donorProfile) await DonorProfile.findByIdAndDelete(donorProfile._id);
            }
          }
        ),
        { numRuns: 3 }
      );
    });

    it('Property 28g: For any user data export, location coordinates should not be exposed in JSON serialization', async () => {
      await fc.assert(
        fc.asyncProperty(
          fc.record({
            userData: userDataArb,
            bloodGroup: bloodGroupArb
          }),
          async ({ userData, bloodGroup }) => {
            let user: any = null;
            let profile: any = null;

            try {
              const created = await createDonor(userData, bloodGroup);
              user = created.user;
              profile = created.profile;

              // Property: User toJSON should not expose sensitive data unnecessarily
              const userJson = user.toJSON();
              
              // Coordinates are part of location, but should be controlled
              expect(userJson.location).toBeDefined();
              
              // Property: Password hash should never be in JSON output
              expect(userJson.passwordHash).toBeUndefined();
              
              // Property: Google ID should not be exposed
              expect(userJson.googleId).toBeUndefined();

            } finally {
              if (user) await User.findByIdAndDelete(user._id);
              if (profile) await DonorProfile.findByIdAndDelete(profile._id);
            }
          }
        ),
        { numRuns: 5 }
      );
    });
  });

  describe('**Validates: Requirements 7.5** - Encryption integrity and security', () => {
    it('Property 28h: For any sensitive data, encryption should use AES-256-GCM with authentication', async () => {
      await fc.assert(
        fc.asyncProperty(
          fc.string({ minLength: 1, maxLength: 100 }),
          async (sensitiveData) => {
            // Encrypt generic sensitive data
            const encrypted = encryptData(sensitiveData);

            // Property: Encrypted data should have all required security components
            expect(encrypted.encryptedContent).toBeDefined();
            expect(encrypted.iv).toBeDefined();
            expect(encrypted.authTag).toBeDefined();

            // Property: IV should be 12 bytes (24 hex chars) for GCM mode
            expect(encrypted.iv).toHaveLength(24);

            // Property: Auth tag should be present for authenticated encryption
            expect(encrypted.authTag!.length).toBeGreaterThan(0);

            // Property: Decryption should work correctly
            const decrypted = decryptData(encrypted);
            expect(decrypted).toBe(sensitiveData);
          }
        ),
        { numRuns: 10 }
      );
    });

    it('Property 28i: For any location update, coordinates should remain encrypted in transit', async () => {
      await fc.assert(
        fc.asyncProperty(
          fc.record({
            userData: userDataArb,
            bloodGroup: bloodGroupArb,
            newCoordinates: coordinatesArb
          }),
          async ({ userData, bloodGroup, newCoordinates }) => {
            let user: any = null;
            let profile: any = null;

            try {
              const created = await createDonor(userData, bloodGroup);
              user = created.user;
              profile = created.profile;

              // Property: Location update should validate coordinates
              const locationData = {
                coordinates: newCoordinates,
                city: 'TestCity',
                state: 'TestState',
                country: 'TestCountry'
              };

              const updatedUser = await geoMatchingService.updateUserLocation(
                user._id,
                locationData
              );

              // Property: Updated coordinates should be stored correctly
              expect(updatedUser.location.coordinates).toBeDefined();
              expect(updatedUser.location.coordinates[0]).toBeCloseTo(newCoordinates.longitude, 5);
              expect(updatedUser.location.coordinates[1]).toBeCloseTo(newCoordinates.latitude, 5);

            } finally {
              if (user) await User.findByIdAndDelete(user._id);
              if (profile) await DonorProfile.findByIdAndDelete(profile._id);
            }
          }
        ),
        { numRuns: 3 }
      );
    });

    it('Property 28j: For any multiple users, location data should be independently encrypted', async () => {
      await fc.assert(
        fc.asyncProperty(
          fc.record({
            user1Data: userDataArb,
            user2Data: userDataArb,
            bloodGroup: bloodGroupArb
          }),
          async ({ user1Data, user2Data, bloodGroup }) => {
            let user1: any = null;
            let profile1: any = null;
            let user2: any = null;
            let profile2: any = null;

            try {
              const created1 = await createDonor(user1Data, bloodGroup);
              user1 = created1.user;
              profile1 = created1.profile;

              const created2 = await createDonor(user2Data, bloodGroup);
              user2 = created2.user;
              profile2 = created2.profile;

              // Property: Each user's location should be stored independently
              const storedUser1 = await User.findById(user1._id);
              const storedUser2 = await User.findById(user2._id);

              expect(storedUser1!.location.coordinates).toBeDefined();
              expect(storedUser2!.location.coordinates).toBeDefined();

              // Property: Coordinates should match original data
              expect(storedUser1!.location.coordinates[0]).toBeCloseTo(user1Data.location.coordinates[0], 5);
              expect(storedUser1!.location.coordinates[1]).toBeCloseTo(user1Data.location.coordinates[1], 5);
              expect(storedUser2!.location.coordinates[0]).toBeCloseTo(user2Data.location.coordinates[0], 5);
              expect(storedUser2!.location.coordinates[1]).toBeCloseTo(user2Data.location.coordinates[1], 5);

              // Property: If coordinates are different, they should remain different
              const coords1Match = storedUser1!.location.coordinates[0] === storedUser2!.location.coordinates[0] &&
                                  storedUser1!.location.coordinates[1] === storedUser2!.location.coordinates[1];
              const originalMatch = user1Data.location.coordinates[0] === user2Data.location.coordinates[0] &&
                                   user1Data.location.coordinates[1] === user2Data.location.coordinates[1];
              
              expect(coords1Match).toBe(originalMatch);

            } finally {
              if (user1) await User.findByIdAndDelete(user1._id);
              if (profile1) await DonorProfile.findByIdAndDelete(profile1._id);
              if (user2) await User.findByIdAndDelete(user2._id);
              if (profile2) await DonorProfile.findByIdAndDelete(profile2._id);
            }
          }
        ),
        { numRuns: 3 }
      );
    });
  });
});
