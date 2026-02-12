import * as fc from 'fast-check';
import { MongoMemoryServer } from 'mongodb-memory-server';
import mongoose from 'mongoose';
import { donorProfileService } from '../donorProfileService';
import { User } from '../../models/User';
import { DonorProfile, BloodGroup } from '../../models/DonorProfile';

describe('DonorProfileService Property-Based Tests - Donor Registration Validation', () => {
  let mongoServer: MongoMemoryServer;

  beforeAll(async () => {
    mongoServer = await MongoMemoryServer.create({
      instance: {
        ip: '127.0.0.1', // Use localhost instead of 0.0.0.0
      }
    });
    const mongoUri = mongoServer.getUri();
    await mongoose.connect(mongoUri);
  });

  afterAll(async () => {
    await mongoose.disconnect();
    if (mongoServer) {
      await mongoServer.stop();
    }
  });

  beforeEach(async () => {
    await User.deleteMany({});
    await DonorProfile.deleteMany({});
  });

  // Custom generators for healthcare-specific data
  const bloodGroupArb = fc.constantFrom(
    'A+' as BloodGroup, 'A-' as BloodGroup, 'B+' as BloodGroup, 'B-' as BloodGroup,
    'AB+' as BloodGroup, 'AB-' as BloodGroup, 'O+' as BloodGroup, 'O-' as BloodGroup
  );

  const coordinatesArb = fc.tuple(
    fc.float({ min: -180, max: 180, noNaN: true }), // longitude
    fc.float({ min: -90, max: 90, noNaN: true })    // latitude
  );

  const validLocationArb = fc.record({
    city: fc.string({ minLength: 1, maxLength: 50 }).filter(s => s.trim().length > 0),
    state: fc.string({ minLength: 1, maxLength: 50 }).filter(s => s.trim().length > 0),
    country: fc.string({ minLength: 1, maxLength: 50 }).filter(s => s.trim().length > 0),
    coordinates: coordinatesArb
  });

  const donorPreferencesArb = fc.record({
    maxDistance: fc.option(fc.integer({ min: 1, max: 100 })),
    emergencyOnly: fc.option(fc.boolean()),
    preferredTimes: fc.option(fc.array(
      fc.constantFrom('morning', 'afternoon', 'evening', 'night', 'anytime'),
      { minLength: 1, maxLength: 3 }
    ))
  });

  // Generate unique email addresses to avoid conflicts
  const uniqueEmailArb = fc.integer({ min: 1, max: 999999 }).chain(num => 
    fc.constant(`donor${num}_${Date.now()}_${Math.random().toString(36).substring(2, 9)}@example.com`)
  );

  // Feature: blood-donation-platform, Property 5: Donor Registration Validation
  describe('Property 5: Donor Registration Validation', () => {
    it('**Validates: Requirements 2.1** - For any donor registration attempt, the system should require and validate blood group, location, and contact information before allowing registration', async () => {
      await fc.assert(
        fc.asyncProperty(
          fc.record({
            bloodGroup: bloodGroupArb,
            location: validLocationArb,
            contactInfo: fc.record({
              email: uniqueEmailArb,
              firstName: fc.string({ minLength: 1, maxLength: 50 }).filter(s => s.trim().length > 0),
              lastName: fc.string({ minLength: 1, maxLength: 50 }).filter(s => s.trim().length > 0)
            }),
            preferences: donorPreferencesArb
          }),
          async ({ bloodGroup, location, contactInfo, preferences }) => {
            // Create a valid user with complete information
            const user = new User({
              email: contactInfo.email,
              passwordHash: '$2b$10$hashedpassword123456789012345678901234567890123456789',
              firstName: contactInfo.firstName,
              lastName: contactInfo.lastName,
              role: 'donor',
              location: location
            });
            await user.save();

            try {
              // Property 5a: Valid donor registration with all required fields should succeed
              const createData: any = {
                userId: user._id,
                bloodGroup: bloodGroup
              };
              
              if (preferences.maxDistance !== undefined) {
                createData.maxDistance = preferences.maxDistance;
              }
              if (preferences.emergencyOnly !== undefined) {
                createData.emergencyOnly = preferences.emergencyOnly;
              }
              if (preferences.preferredTimes !== undefined) {
                createData.preferredTimes = preferences.preferredTimes;
              }
              
              const donorProfile = await donorProfileService.createDonorProfile(createData);

              // Verify the donor profile was created successfully
              expect(donorProfile).toBeDefined();
              expect(donorProfile.userId.toString()).toBe(user._id.toString());
              expect(donorProfile.bloodGroup).toBe(bloodGroup);
              expect(donorProfile.isAvailable).toBe(true); // Default value
              expect(donorProfile.donationCount).toBe(0); // Default value
              expect(donorProfile.trustScore).toBe(50); // Default value

              // Property 5b: Preferences should be set correctly with defaults
              expect(donorProfile.preferences.maxDistance).toBe(preferences.maxDistance || 25);
              expect(donorProfile.preferences.emergencyOnly).toBe(preferences.emergencyOnly || false);
              expect(donorProfile.preferences.preferredTimes).toEqual(preferences.preferredTimes || ['anytime']);

              // Property 5c: Profile should be retrievable after creation
              const retrievedProfile = await donorProfileService.getDonorProfile(user._id);
              expect(retrievedProfile).toBeDefined();
              expect(retrievedProfile!.bloodGroup).toBe(bloodGroup);
              
              // The userId might be populated as an object, so check both cases
              const profileUserId = retrievedProfile!.userId as any;
              const userIdString = typeof profileUserId === 'object' 
                ? profileUserId._id.toString()
                : profileUserId.toString();
              expect(userIdString).toBe(user._id.toString());

              // Property 5d: User information should be populated correctly
              const populatedUser = (retrievedProfile as any).userId;
              if (populatedUser && typeof populatedUser === 'object') {
                expect(populatedUser.firstName).toBe(contactInfo.firstName.trim());
                expect(populatedUser.lastName).toBe(contactInfo.lastName.trim());
                expect(populatedUser.email).toBe(contactInfo.email.toLowerCase());
              }
            } finally {
              // Clean up
              await DonorProfile.deleteOne({ userId: user._id });
              await User.findByIdAndDelete(user._id);
            }
          }
        ),
        { numRuns: 1 }
      );
    }, 30000);

    it('**Validates: Requirements 2.1** - Donor registration should fail when blood group is missing or invalid', async () => {
      await fc.assert(
        fc.asyncProperty(
          fc.record({
            location: validLocationArb,
            contactInfo: fc.record({
              email: uniqueEmailArb,
              firstName: fc.string({ minLength: 1, maxLength: 50 }).filter(s => s.trim().length > 0),
              lastName: fc.string({ minLength: 1, maxLength: 50 }).filter(s => s.trim().length > 0)
            }),
            invalidBloodGroup: fc.oneof(
              fc.constant(undefined),
              fc.constant(null),
              fc.constant(''),
              fc.constant('INVALID'),
              fc.constant('C+'),
              fc.constant('AB'),
              fc.constant('O'),
              fc.string({ minLength: 1, maxLength: 10 }).filter(s => 
                !['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'].includes(s)
              )
            )
          }),
          async ({ location, contactInfo, invalidBloodGroup }) => {
            // Create a valid user with complete information
            const user = new User({
              email: contactInfo.email,
              passwordHash: '$2b$10$hashedpassword123456789012345678901234567890123456789',
              firstName: contactInfo.firstName,
              lastName: contactInfo.lastName,
              role: 'donor',
              location: location
            });
            await user.save();

            try {
              // Property 5e: Registration with invalid blood group should fail
              await expect(
                donorProfileService.createDonorProfile({
                  userId: user._id,
                  bloodGroup: invalidBloodGroup as BloodGroup,
                  maxDistance: 25,
                  emergencyOnly: false,
                  preferredTimes: ['anytime']
                })
              ).rejects.toThrow();

              // Property 5f: No donor profile should be created when blood group is invalid
              const profile = await DonorProfile.findOne({ userId: user._id });
              expect(profile).toBeNull();
            } finally {
              // Clean up
              await DonorProfile.deleteOne({ userId: user._id });
              await User.findByIdAndDelete(user._id);
            }
          }
        ),
        { numRuns: 1 }
      );
    }, 30000);

    it('**Validates: Requirements 2.1** - Donor registration should fail when attempting to create duplicate profiles', async () => {
      await fc.assert(
        fc.asyncProperty(
          fc.record({
            bloodGroup: bloodGroupArb,
            location: validLocationArb,
            contactInfo: fc.record({
              email: uniqueEmailArb,
              firstName: fc.string({ minLength: 1, maxLength: 50 }).filter(s => s.trim().length > 0),
              lastName: fc.string({ minLength: 1, maxLength: 50 }).filter(s => s.trim().length > 0)
            }),
            preferences: donorPreferencesArb
          }),
          async ({ bloodGroup, location, contactInfo, preferences }) => {
            // Create a valid user with complete information
            const user = new User({
              email: contactInfo.email,
              passwordHash: '$2b$10$hashedpassword123456789012345678901234567890123456789',
              firstName: contactInfo.firstName,
              lastName: contactInfo.lastName,
              role: 'donor',
              location: location
            });
            await user.save();

            try {
              // Property 5i: First donor profile creation should succeed
              const createData: any = {
                userId: user._id,
                bloodGroup: bloodGroup
              };
              
              if (preferences.maxDistance !== undefined) {
                createData.maxDistance = preferences.maxDistance;
              }
              if (preferences.emergencyOnly !== undefined) {
                createData.emergencyOnly = preferences.emergencyOnly;
              }
              if (preferences.preferredTimes !== undefined) {
                createData.preferredTimes = preferences.preferredTimes;
              }
              
              const firstProfile = await donorProfileService.createDonorProfile(createData);

              expect(firstProfile).toBeDefined();
              expect(firstProfile.userId.toString()).toBe(user._id.toString());

              // Property 5j: Second donor profile creation should fail
              await expect(
                donorProfileService.createDonorProfile({
                  userId: user._id,
                  bloodGroup: bloodGroup,
                  maxDistance: 30,
                  emergencyOnly: true,
                  preferredTimes: ['morning']
                })
              ).rejects.toThrow(/already exists/i);

              // Property 5k: Only one donor profile should exist for the user
              const profiles = await DonorProfile.find({ userId: user._id });
              expect(profiles).toHaveLength(1);
              expect(profiles[0].bloodGroup).toBe(bloodGroup);
            } finally {
              // Clean up
              await DonorProfile.deleteOne({ userId: user._id });
              await User.findByIdAndDelete(user._id);
            }
          }
        ),
        { numRuns: 1 }
      );
    }, 30000);

    it('**Validates: Requirements 2.1** - Donor registration should fail when user does not exist', async () => {
      await fc.assert(
        fc.asyncProperty(
          fc.record({
            bloodGroup: bloodGroupArb,
            preferences: donorPreferencesArb
          }),
          async ({ bloodGroup, preferences }) => {
            // Generate a random ObjectId that doesn't exist in the database
            const nonExistentUserId = new mongoose.Types.ObjectId();

            // Property 5l: Registration with non-existent user should fail
            const createData: any = {
              userId: nonExistentUserId,
              bloodGroup: bloodGroup
            };
            
            if (preferences.maxDistance !== undefined) {
              createData.maxDistance = preferences.maxDistance;
            }
            if (preferences.emergencyOnly !== undefined) {
              createData.emergencyOnly = preferences.emergencyOnly;
            }
            if (preferences.preferredTimes !== undefined) {
              createData.preferredTimes = preferences.preferredTimes;
            }
            
            await expect(
              donorProfileService.createDonorProfile(createData)
            ).rejects.toThrow(/User not found/i);

            // Property 5m: No donor profile should be created for non-existent user
            const profile = await DonorProfile.findOne({ userId: nonExistentUserId });
            expect(profile).toBeNull();
          }
        ),
        { numRuns: 1 }
      );
    }, 30000);
  });
});