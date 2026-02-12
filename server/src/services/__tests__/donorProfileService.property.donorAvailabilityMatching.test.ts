import * as fc from 'fast-check';
import { MongoMemoryServer } from 'mongodb-memory-server';
import mongoose from 'mongoose';
import { DonorProfileService } from '../donorProfileService';
import { DonorProfile } from '../../models/DonorProfile';
import { User } from '../../models/User';

describe('DonorProfileService Property-Based Tests - Donor Availability Matching (Simple)', () => {
  let mongoServer: MongoMemoryServer;
  let donorProfileService: DonorProfileService;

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
    donorProfileService = new DonorProfileService();
  });

  // Custom generators for healthcare-specific data
  const bloodGroupArb = fc.constantFrom(
    'A+' as const, 'A-' as const, 'B+' as const, 'B-' as const,
    'AB+' as const, 'AB-' as const, 'O+' as const, 'O-' as const
  );

  const coordinatesArb = fc.tuple(
    fc.float({ min: -180, max: 180, noNaN: true }), // longitude
    fc.float({ min: -90, max: 90, noNaN: true })    // latitude
  );

  // Generate unique email addresses to avoid conflicts
  const uniqueEmailArb = fc.integer({ min: 1, max: 999999 }).chain(num => 
    fc.constant(`donor${num}_${Date.now()}_${Math.random().toString(36).substr(2, 9)}@example.com`)
  );

  const userDataArb = fc.record({
    email: uniqueEmailArb,
    passwordHash: fc.string({ minLength: 60, maxLength: 60 }), // bcrypt hash length
    firstName: fc.string({ minLength: 1, maxLength: 20 }).filter(s => s.trim().length > 0),
    lastName: fc.string({ minLength: 1, maxLength: 20 }).filter(s => s.trim().length > 0),
    role: fc.constant('donor' as const),
    location: fc.record({
      city: fc.string({ minLength: 1, maxLength: 20 }).filter(s => s.trim().length > 0),
      state: fc.string({ minLength: 1, maxLength: 20 }).filter(s => s.trim().length > 0),
      country: fc.string({ minLength: 1, maxLength: 20 }).filter(s => s.trim().length > 0),
      coordinates: coordinatesArb,
    }),
  });

  // Helper function to create a user and donor profile
  const createDonorWithProfile = async (userData: any, isAvailable: boolean, isCleared: boolean, lastDonationDate?: Date) => {
    const user = new User(userData);
    await user.save();

    const profile = new DonorProfile({
      userId: user._id,
      bloodGroup: 'O-', // Universal donor for simplicity
      isAvailable,
      medicalClearance: { 
        isCleared,
        clearanceDate: isCleared ? new Date('2020-01-01') : undefined,
        expiryDate: isCleared ? new Date('2025-12-31') : undefined
      },
      lastDonationDate,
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

  // Feature: blood-donation-platform, Property 6: Donor Availability Matching
  describe('Property 6: Donor Availability Matching (Simple)', () => {
    it('**Validates: Requirements 2.2, 2.4** - Inactive donors should be excluded from matching results', async () => {
      await fc.assert(
        fc.asyncProperty(
          fc.record({
            requestBloodGroup: bloodGroupArb,
            requestLocation: coordinatesArb,
            maxDistance: fc.integer({ min: 10, max: 50 }),
            userData: userDataArb
          }),
          async ({ requestBloodGroup, requestLocation, maxDistance, userData }) => {
            let user: any = null;
            let profile: any = null;

            try {
              // Create an inactive donor (isAvailable = false)
              const created = await createDonorWithProfile(userData, false, true);
              user = created.user;
              profile = created.profile;

              // Get eligible donors
              const eligibleDonors = await donorProfileService.getEligibleDonors(
                requestBloodGroup,
                requestLocation,
                maxDistance
              );

              // Property 6a: Inactive donors should never appear in results
              const foundInactive = eligibleDonors.find(d => d._id.toString() === profile._id.toString());
              expect(foundInactive).toBeUndefined();

            } finally {
              // Clean up
              if (user) await User.findByIdAndDelete(user._id);
              if (profile) await DonorProfile.findByIdAndDelete(profile._id);
            }
          }
        ),
        { numRuns: 1 }
      );
    }, 30000);

    it('**Validates: Requirements 2.2, 2.4** - Medically uncleared donors should be excluded from matching results', async () => {
      await fc.assert(
        fc.asyncProperty(
          fc.record({
            requestBloodGroup: bloodGroupArb,
            requestLocation: coordinatesArb,
            maxDistance: fc.integer({ min: 10, max: 50 }),
            userData: userDataArb
          }),
          async ({ requestBloodGroup, requestLocation, maxDistance, userData }) => {
            let user: any = null;
            let profile: any = null;

            try {
              // Create a medically uncleared donor (isCleared = false)
              const created = await createDonorWithProfile(userData, true, false);
              user = created.user;
              profile = created.profile;

              // Get eligible donors
              const eligibleDonors = await donorProfileService.getEligibleDonors(
                requestBloodGroup,
                requestLocation,
                maxDistance
              );

              // Property 6b: Medically uncleared donors should never appear in results
              const foundUncleared = eligibleDonors.find(d => d._id.toString() === profile._id.toString());
              expect(foundUncleared).toBeUndefined();

            } finally {
              // Clean up
              if (user) await User.findByIdAndDelete(user._id);
              if (profile) await DonorProfile.findByIdAndDelete(profile._id);
            }
          }
        ),
        { numRuns: 1 }
      );
    }, 30000);

    it('**Validates: Requirements 2.2, 2.4** - Donors in cooldown period should be excluded from matching results', async () => {
      await fc.assert(
        fc.asyncProperty(
          fc.record({
            requestBloodGroup: bloodGroupArb,
            requestLocation: coordinatesArb,
            maxDistance: fc.integer({ min: 10, max: 50 }),
            userData: userDataArb
          }),
          async ({ requestBloodGroup, requestLocation, maxDistance, userData }) => {
            let user: any = null;
            let profile: any = null;

            try {
              // Create a donor in cooldown period (recent donation)
              const recentDonationDate = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000); // 30 days ago (within 56-day cooldown)
              const created = await createDonorWithProfile(userData, true, true, recentDonationDate);
              user = created.user;
              profile = created.profile;

              // Get eligible donors
              const eligibleDonors = await donorProfileService.getEligibleDonors(
                requestBloodGroup,
                requestLocation,
                maxDistance
              );

              // Property 6c: Donors in cooldown should never appear in results
              const foundInCooldown = eligibleDonors.find(d => d._id.toString() === profile._id.toString());
              expect(foundInCooldown).toBeUndefined();

            } finally {
              // Clean up
              if (user) await User.findByIdAndDelete(user._id);
              if (profile) await DonorProfile.findByIdAndDelete(profile._id);
            }
          }
        ),
        { numRuns: 1 }
      );
    }, 30000);

    it('**Validates: Requirements 2.2, 2.4** - Available and eligible donors should appear in matching results', async () => {
      await fc.assert(
        fc.asyncProperty(
          fc.record({
            requestBloodGroup: fc.constant('A+' as const), // O- can donate to A+
            requestLocation: coordinatesArb,
            maxDistance: fc.integer({ min: 10, max: 50 }),
            userData: userDataArb
          }),
          async ({ requestBloodGroup, requestLocation, maxDistance, userData }) => {
            let user: any = null;
            let profile: any = null;

            try {
              // Create an available and eligible donor
              const created = await createDonorWithProfile(userData, true, true);
              user = created.user;
              profile = created.profile;

              // Get eligible donors
              const eligibleDonors = await donorProfileService.getEligibleDonors(
                requestBloodGroup,
                requestLocation,
                maxDistance
              );

              // Property 6d: Available and eligible donors should appear in results
              const foundEligible = eligibleDonors.find(d => d._id.toString() === profile._id.toString());
              expect(foundEligible).toBeDefined();
              expect(foundEligible!.isAvailable).toBe(true);
              expect(foundEligible!.medicalClearance.isCleared).toBe(true);
              expect(foundEligible!.isEligibleToDonate()).toBe(true);

            } finally {
              // Clean up
              if (user) await User.findByIdAndDelete(user._id);
              if (profile) await DonorProfile.findByIdAndDelete(profile._id);
            }
          }
        ),
        { numRuns: 1 }
      );
    }, 30000);

    it('**Validates: Requirements 2.2, 2.4** - Setting donor to inactive should immediately exclude them from results', async () => {
      await fc.assert(
        fc.asyncProperty(
          fc.record({
            requestBloodGroup: fc.constant('A+' as const), // O- can donate to A+
            requestLocation: coordinatesArb,
            maxDistance: fc.integer({ min: 10, max: 50 }),
            userData: userDataArb
          }),
          async ({ requestBloodGroup, requestLocation, maxDistance, userData }) => {
            let user: any = null;
            let profile: any = null;

            try {
              // Create an available donor
              const created = await createDonorWithProfile(userData, true, true);
              user = created.user;
              profile = created.profile;

              // Verify donor is initially eligible
              const initialEligible = await donorProfileService.getEligibleDonors(
                requestBloodGroup,
                requestLocation,
                maxDistance
              );
              const initiallyFound = initialEligible.find(d => d._id.toString() === profile._id.toString());
              expect(initiallyFound).toBeDefined();

              // Set donor to inactive
              await donorProfileService.setDonorAvailability(user._id, false);
              
              // Verify donor is now excluded
              const afterInactiveEligible = await donorProfileService.getEligibleDonors(
                requestBloodGroup,
                requestLocation,
                maxDistance
              );
              const foundAfterInactive = afterInactiveEligible.find(d => d._id.toString() === profile._id.toString());
              expect(foundAfterInactive).toBeUndefined();

            } finally {
              // Clean up
              if (user) await User.findByIdAndDelete(user._id);
              if (profile) await DonorProfile.findByIdAndDelete(profile._id);
            }
          }
        ),
        { numRuns: 1 }
      );
    }, 30000);
  });
});