import * as fc from 'fast-check';
import { MongoMemoryServer } from 'mongodb-memory-server';
import mongoose from 'mongoose';
import { DonorProfileService } from '../donorProfileService';
import { DonorProfile } from '../../models/DonorProfile';
import { User } from '../../models/User';

describe('DonorProfileService Property-Based Tests - Donation Cooldown Enforcement', () => {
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
    fc.constant(`donor${num}_${Date.now()}_${Math.random().toString(36).substring(2, 9)}@example.com`)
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

  // Generate donation dates with various time offsets
  const donationDateArb = fc.integer({ min: 0, max: 365 }).map(daysAgo => {
    return new Date(Date.now() - daysAgo * 24 * 60 * 60 * 1000);
  });

  // Helper function to create a user and donor profile
  const createDonorWithProfile = async (userData: any, bloodGroup: any, lastDonationDate?: Date) => {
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
      lastDonationDate,
      preferences: {
        maxDistance: 25,
        emergencyOnly: false,
        preferredTimes: ['anytime']
      },
      trustScore: 50,
      donationCount: lastDonationDate ? 1 : 0
    });
    await profile.save();

    return { user, profile };
  };

  // Feature: blood-donation-platform, Property 7: Donation Cooldown Enforcement
  describe('Property 7: Donation Cooldown Enforcement', () => {
    it('**Validates: Requirements 2.3** - For any completed donation, the system should enforce 56-day cooldown period', async () => {
      await fc.assert(
        fc.asyncProperty(
          fc.record({
            userData: userDataArb,
            bloodGroup: bloodGroupArb,
            donationDate: donationDateArb
          }),
          async ({ userData, bloodGroup, donationDate }) => {
            let user: any = null;
            let profile: any = null;

            try {
              // Create donor with a donation history
              const created = await createDonorWithProfile(userData, bloodGroup, donationDate);
              user = created.user;
              profile = created.profile;

              // Calculate days since donation
              const now = new Date();
              const daysSinceDonation = Math.ceil(
                Math.abs(now.getTime() - donationDate.getTime()) / (1000 * 60 * 60 * 24)
              );

              // Get the profile to check eligibility
              const freshProfile = await DonorProfile.findById(profile._id);
              expect(freshProfile).toBeDefined();

              // Property 7a: Donors with donations within 56 days should not be eligible
              if (daysSinceDonation < 56) {
                expect(freshProfile!.isEligibleToDonate()).toBe(false);
                expect(freshProfile!.getDaysSinceLastDonation()).toBeLessThan(56);
              }

              // Property 7b: Donors with donations 56+ days ago should be eligible (if otherwise qualified)
              if (daysSinceDonation >= 56) {
                expect(freshProfile!.isEligibleToDonate()).toBe(true);
                expect(freshProfile!.getDaysSinceLastDonation()).toBeGreaterThanOrEqual(56);
              }

              // Property 7c: The cooldown calculation should be consistent
              const calculatedDays = freshProfile!.getDaysSinceLastDonation();
              expect(Math.abs(calculatedDays - daysSinceDonation)).toBeLessThanOrEqual(1); // Allow 1 day tolerance for timing

            } finally {
              // Clean up
              if (user) await User.findByIdAndDelete(user._id);
              if (profile) await DonorProfile.findByIdAndDelete(profile._id);
            }
          }
        ),
        { numRuns: 1 }
      );
    }, 60000);

    it('**Validates: Requirements 2.3** - Recording a new donation should immediately trigger cooldown period', async () => {
      await fc.assert(
        fc.asyncProperty(
          fc.record({
            userData: userDataArb,
            bloodGroup: bloodGroupArb,
            donationLocation: fc.string({ minLength: 1, maxLength: 50 }).filter(s => s.trim().length > 0),
            unitsCollected: fc.integer({ min: 1, max: 3 }),
            notes: fc.option(fc.string({ maxLength: 100 }))
          }),
          async ({ userData, bloodGroup, donationLocation, unitsCollected, notes }) => {
            let user: any = null;
            let profile: any = null;

            try {
              // Create donor without previous donations (eligible)
              const created = await createDonorWithProfile(userData, bloodGroup);
              user = created.user;
              profile = created.profile;

              // Verify donor is initially eligible
              const initialProfile = await DonorProfile.findById(profile._id);
              expect(initialProfile!.isEligibleToDonate()).toBe(true);
              expect(initialProfile!.lastDonationDate).toBeUndefined();

              // Record a new donation
              const donationDate = new Date();
              const donationData: any = {
                date: donationDate,
                location: donationLocation,
                bloodType: bloodGroup,
                unitsCollected
              };

              // Only add notes if it's not null
              if (notes !== null) {
                donationData.notes = notes;
              }

              const updatedProfile = await donorProfileService.recordDonation(user._id, donationData);
              expect(updatedProfile).toBeDefined();

              // Property 7d: After recording donation, donor should be in cooldown
              expect(updatedProfile!.lastDonationDate).toEqual(donationDate);
              expect(updatedProfile!.isEligibleToDonate()).toBe(false);
              expect(updatedProfile!.getDaysSinceLastDonation()).toBeLessThanOrEqual(1); // Should be 0 or 1

              // Property 7e: Donation count should be incremented
              expect(updatedProfile!.donationCount).toBe(1);

            } finally {
              // Clean up
              if (user) await User.findByIdAndDelete(user._id);
              if (profile) await DonorProfile.findByIdAndDelete(profile._id);
            }
          }
        ),
        { numRuns: 1 }
      );
    }, 60000);

    it('**Validates: Requirements 2.3** - Donors without donation history should be eligible', async () => {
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
              // Create donor without any donation history
              const created = await createDonorWithProfile(userData, bloodGroup);
              user = created.user;
              profile = created.profile;

              // Property 7f: Donors without donation history should be eligible
              expect(profile.lastDonationDate).toBeUndefined();
              expect(profile.isEligibleToDonate()).toBe(true);
              expect(profile.getDaysSinceLastDonation()).toBe(Infinity);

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

    it('**Validates: Requirements 2.3** - Cooldown should be enforced regardless of other eligibility factors', async () => {
      await fc.assert(
        fc.asyncProperty(
          fc.record({
            userData: userDataArb,
            bloodGroup: bloodGroupArb,
            isAvailable: fc.boolean(),
            isCleared: fc.boolean(),
            trustScore: fc.integer({ min: 0, max: 100 }),
            daysAgo: fc.integer({ min: 0, max: 55 }) // Within cooldown period
          }),
          async ({ userData, bloodGroup, isAvailable, isCleared, trustScore, daysAgo }) => {
            let user: any = null;
            let profile: any = null;

            try {
              // Create donor with recent donation (within cooldown)
              const recentDonationDate = new Date(Date.now() - daysAgo * 24 * 60 * 60 * 1000);
              const created = await createDonorWithProfile(userData, bloodGroup, recentDonationDate);
              user = created.user;
              profile = created.profile;

              // Update profile with various eligibility factors
              profile.isAvailable = isAvailable;
              profile.medicalClearance.isCleared = isCleared;
              profile.trustScore = trustScore;
              await profile.save();

              // Property 7g: Cooldown should override other eligibility factors
              // If donor is in cooldown (< 56 days), they should not be eligible regardless of other factors
              const actualDaysSince = profile.getDaysSinceLastDonation();
              if (actualDaysSince < 56) {
                expect(profile.isEligibleToDonate()).toBe(false);
              } else {
                // If it's been 56+ days, eligibility depends on other factors
                if (isAvailable && isCleared) {
                  expect(profile.isEligibleToDonate()).toBe(true);
                } else {
                  expect(profile.isEligibleToDonate()).toBe(false);
                }
              }

            } finally {
              // Clean up
              if (user) await User.findByIdAndDelete(user._id);
              if (profile) await DonorProfile.findByIdAndDelete(profile._id);
            }
          }
        ),
        { numRuns: 1 }
      );
    }, 60000);

    it('**Validates: Requirements 2.3** - Cooldown period should be exactly 56 days for whole blood donations', async () => {
      await fc.assert(
        fc.asyncProperty(
          fc.record({
            userData: userDataArb,
            bloodGroup: bloodGroupArb,
            exactDaysAgo: fc.constantFrom(55, 56, 57) // Test boundary conditions
          }),
          async ({ userData, bloodGroup, exactDaysAgo }) => {
            let user: any = null;
            let profile: any = null;

            try {
              // Create donor with donation exactly N days ago
              const donationDate = new Date(Date.now() - exactDaysAgo * 24 * 60 * 60 * 1000);
              const created = await createDonorWithProfile(userData, bloodGroup, donationDate);
              user = created.user;
              profile = created.profile;

              // Property 7h: Exact 56-day boundary should be enforced
              const daysSince = profile.getDaysSinceLastDonation();
              
              // Due to timing precision, we need to check the actual calculated days
              if (daysSince < 56) {
                // Should not be eligible if less than 56 days
                expect(profile.isEligibleToDonate()).toBe(false);
              } else {
                // Should be eligible if 56 days or more
                expect(profile.isEligibleToDonate()).toBe(true);
              }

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

    it('**Validates: Requirements 2.3** - Multiple donations should reset cooldown period each time', async () => {
      await fc.assert(
        fc.asyncProperty(
          fc.record({
            userData: userDataArb,
            bloodGroup: bloodGroupArb,
            firstDonationDaysAgo: fc.integer({ min: 60, max: 120 }), // Well past cooldown
            secondDonationDaysAgo: fc.integer({ min: 0, max: 55 }) // Within cooldown
          }),
          async ({ userData, bloodGroup, firstDonationDaysAgo, secondDonationDaysAgo }) => {
            let user: any = null;
            let profile: any = null;

            try {
              // Create donor with first donation (past cooldown)
              const firstDonationDate = new Date(Date.now() - firstDonationDaysAgo * 24 * 60 * 60 * 1000);
              const created = await createDonorWithProfile(userData, bloodGroup, firstDonationDate);
              user = created.user;
              profile = created.profile;

              // Verify donor is eligible after first donation cooldown
              expect(profile.isEligibleToDonate()).toBe(true);

              // Record second donation
              const secondDonationDate = new Date(Date.now() - secondDonationDaysAgo * 24 * 60 * 60 * 1000);
              const secondDonationData = {
                date: secondDonationDate,
                location: 'Second Donation Center',
                bloodType: bloodGroup,
                unitsCollected: 1
              };

              const updatedProfile = await donorProfileService.recordDonation(user._id, secondDonationData);
              expect(updatedProfile).toBeDefined();

              // Property 7i: Most recent donation should determine cooldown status
              expect(updatedProfile!.lastDonationDate).toEqual(secondDonationDate);
              expect(updatedProfile!.donationCount).toBe(2);
              
              // Should not be eligible due to recent second donation
              if (secondDonationDaysAgo < 56) {
                expect(updatedProfile!.isEligibleToDonate()).toBe(false);
              } else {
                expect(updatedProfile!.isEligibleToDonate()).toBe(true);
              }

            } finally {
              // Clean up
              if (user) await User.findByIdAndDelete(user._id);
              if (profile) await DonorProfile.findByIdAndDelete(profile._id);
            }
          }
        ),
        { numRuns: 1 }
      );
    }, 60000);
  });
});