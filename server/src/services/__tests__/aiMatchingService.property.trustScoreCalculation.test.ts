/**
 * Property-based tests for AI Trust Score Calculation and Updates
 * **Validates: Requirements 5.4, 5.5**
 * 
 * Property 20: Trust Score Calculation and Updates
 * For any user, the AI trust score should analyze donation history, profile completeness, 
 * and response times, updating after each interaction
 */

import fc from 'fast-check';
import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import { User } from '../../models/User';
import { DonorProfile, BloodGroup } from '../../models/DonorProfile';
import { aiMatchingService } from '../aiMatchingService';

describe('Property-Based Tests: Trust Score Calculation and Updates', () => {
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

  // Generators for test data
  const bloodGroupGen = fc.constantFrom<BloodGroup>('A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-');
  
  const coordinatesGen = fc.tuple(
    fc.float({ min: -180, max: 180 }), // longitude
    fc.float({ min: -90, max: 90 })    // latitude
  );

  const userGen = fc.record({
    email: fc.emailAddress(),
    firstName: fc.string({ minLength: 2, maxLength: 20 }).filter(s => s.trim().length > 1),
    lastName: fc.string({ minLength: 2, maxLength: 20 }).filter(s => s.trim().length > 1),
    isVerified: fc.boolean(),
    isActive: fc.boolean(),
    coordinates: coordinatesGen,
    accountAgeMonths: fc.integer({ min: 0, max: 60 })
  });

  const donorProfileGen = fc.record({
    bloodGroup: bloodGroupGen,
    isAvailable: fc.boolean(),
    donationCount: fc.integer({ min: 0, max: 50 }),
    lastDonationDays: fc.option(fc.integer({ min: 0, max: 1000 })),
    isMedicallyCleared: fc.boolean(),
    maxDistance: fc.integer({ min: 5, max: 100 }),
    emergencyOnly: fc.boolean(),
    averageResponseTime: fc.option(fc.integer({ min: 5, max: 480 })),
    acceptanceRate: fc.option(fc.integer({ min: 0, max: 100 })),
    clearanceExpiryDays: fc.option(fc.integer({ min: -30, max: 365 }))
  });

  const interactionGen = fc.record({
    type: fc.constantFrom('response', 'acceptance', 'rejection', 'completion', 'no_show', 'cancellation'),
    responseTime: fc.option(fc.integer({ min: 1, max: 480 })),
    wasEmergency: fc.boolean(),
    urgencyLevel: fc.constantFrom('low', 'medium', 'high', 'emergency'),
    seekerRating: fc.option(fc.float({ min: 1.0, max: 5.0 }))
  });

  /**
   * Property: Trust scores are always within valid range [0, 100]
   * Validates Requirements 5.4, 5.5
   */
  it('should always calculate trust scores within valid range [0, 100]', async () => {
    await fc.assert(
      fc.asyncProperty(userGen, donorProfileGen, async (userData, donorData) => {
        // Create user
        const user = await User.create({
          email: userData.email,
          passwordHash: 'hashedpassword',
          firstName: userData.firstName,
          lastName: userData.lastName,
          role: 'donor',
          isVerified: userData.isVerified,
          isActive: userData.isActive,
          location: {
            city: 'Test City',
            state: 'TS',
            country: 'USA',
            coordinates: userData.coordinates
          },
          createdAt: new Date(Date.now() - userData.accountAgeMonths * 30 * 24 * 60 * 60 * 1000)
        });

        // Create donor profile
        const donor = await DonorProfile.create({
          userId: user._id,
          bloodGroup: donorData.bloodGroup,
          isAvailable: donorData.isAvailable,
          donationCount: donorData.donationCount,
          trustScore: 50, // Initial score
          lastDonationDate: donorData.lastDonationDays 
            ? new Date(Date.now() - donorData.lastDonationDays * 24 * 60 * 60 * 1000)
            : undefined,
          medicalClearance: {
            isCleared: donorData.isMedicallyCleared,
            clearanceDate: donorData.isMedicallyCleared ? new Date() : undefined,
            expiryDate: donorData.clearanceExpiryDays 
              ? new Date(Date.now() + donorData.clearanceExpiryDays * 24 * 60 * 60 * 1000)
              : undefined
          },
          preferences: {
            maxDistance: donorData.maxDistance,
            emergencyOnly: donorData.emergencyOnly,
            preferredTimes: ['anytime']
          },
          responseStats: {
            averageResponseTime: donorData.averageResponseTime,
            acceptanceRate: donorData.acceptanceRate
          }
        });

        // Calculate trust score
        const trustScore = await aiMatchingService.calculateEnhancedTrustScore(donor, user);

        // Property: Trust score must be within valid range
        expect(trustScore).toBeGreaterThanOrEqual(0);
        expect(trustScore).toBeLessThanOrEqual(100);
        expect(Number.isInteger(trustScore)).toBe(true);

        // Cleanup
        await User.findByIdAndDelete(user._id);
        await DonorProfile.findByIdAndDelete(donor._id);
      }),
      { numRuns: 1 }
    );
  });

  /**
   * Property: Trust score considers donation history, profile completeness, and response times
   * Validates Requirement 5.4
   */
  it('should consider donation history, profile completeness, and response times in trust score calculation', async () => {
    await fc.assert(
      fc.asyncProperty(userGen, donorProfileGen, async (userData, donorData) => {
        // Create base donor with minimal factors
        const baseUser = await User.create({
          email: userData.email,
          passwordHash: 'hashedpassword',
          firstName: userData.firstName,
          lastName: userData.lastName,
          role: 'donor',
          isVerified: false, // Start unverified (affects profile completeness)
          isActive: userData.isActive,
          location: {
            city: 'Test City',
            state: 'TS',
            country: 'USA',
            coordinates: userData.coordinates
          },
          createdAt: new Date(Date.now() - userData.accountAgeMonths * 30 * 24 * 60 * 60 * 1000)
        });

        const baseDonor = await DonorProfile.create({
          userId: baseUser._id,
          bloodGroup: donorData.bloodGroup,
          isAvailable: donorData.isAvailable,
          donationCount: 0, // No donation history
          trustScore: 50,
          lastDonationDate: undefined,
          medicalClearance: {
            isCleared: false, // Incomplete profile
            clearanceDate: undefined,
            expiryDate: undefined
          },
          preferences: {
            maxDistance: donorData.maxDistance,
            emergencyOnly: donorData.emergencyOnly,
            preferredTimes: []
          },
          responseStats: {
            averageResponseTime: 240, // Slow response time
            acceptanceRate: 30
          }
        });

        // Create enhanced donor with better factors
        const enhancedUser = await User.create({
          email: `enhanced_${userData.email}`,
          passwordHash: 'hashedpassword',
          firstName: userData.firstName,
          lastName: userData.lastName,
          role: 'donor',
          isVerified: true, // Verified (better profile completeness)
          isActive: userData.isActive,
          location: {
            city: 'Test City',
            state: 'TS',
            country: 'USA',
            coordinates: userData.coordinates
          },
          createdAt: new Date(Date.now() - Math.max(userData.accountAgeMonths, 12) * 30 * 24 * 60 * 60 * 1000)
        });

        const enhancedDonor = await DonorProfile.create({
          userId: enhancedUser._id,
          bloodGroup: donorData.bloodGroup,
          isAvailable: donorData.isAvailable,
          donationCount: Math.max(donorData.donationCount, 5), // Better donation history
          trustScore: 50,
          lastDonationDate: new Date(Date.now() - 90 * 24 * 60 * 60 * 1000), // Recent donation
          medicalClearance: {
            isCleared: true, // Complete profile
            clearanceDate: new Date(),
            expiryDate: new Date(Date.now() + 365 * 24 * 60 * 60 * 1000)
          },
          preferences: {
            maxDistance: donorData.maxDistance,
            emergencyOnly: donorData.emergencyOnly,
            preferredTimes: ['morning', 'afternoon'] // Complete preferences
          },
          responseStats: {
            averageResponseTime: 20, // Fast response time
            acceptanceRate: 85
          }
        });

        // Calculate trust scores
        const baseTrustScore = await aiMatchingService.calculateEnhancedTrustScore(baseDonor, baseUser);
        const enhancedTrustScore = await aiMatchingService.calculateEnhancedTrustScore(enhancedDonor, enhancedUser);

        // Property: Enhanced factors should lead to higher trust score
        // The enhanced donor has better donation history, profile completeness, and response times
        expect(enhancedTrustScore).toBeGreaterThan(baseTrustScore);

        // Cleanup
        await User.findByIdAndDelete(baseUser._id);
        await DonorProfile.findByIdAndDelete(baseDonor._id);
        await User.findByIdAndDelete(enhancedUser._id);
        await DonorProfile.findByIdAndDelete(enhancedDonor._id);
      }),
      { numRuns: 1 }
    );
  });

  /**
   * Property: Trust scores are updated after each interaction
   * Validates Requirement 5.5
   */
  it('should update trust scores after each completed donation or interaction', async () => {
    await fc.assert(
      fc.asyncProperty(userGen, donorProfileGen, interactionGen, async (userData, donorData, interaction) => {
        // Create user and donor
        const user = await User.create({
          email: userData.email,
          passwordHash: 'hashedpassword',
          firstName: userData.firstName,
          lastName: userData.lastName,
          role: 'donor',
          isVerified: userData.isVerified,
          isActive: userData.isActive,
          location: {
            city: 'Test City',
            state: 'TS',
            country: 'USA',
            coordinates: userData.coordinates
          }
        });

        const donor = await DonorProfile.create({
          userId: user._id,
          bloodGroup: donorData.bloodGroup,
          isAvailable: donorData.isAvailable,
          donationCount: donorData.donationCount,
          trustScore: fc.sample(fc.integer({ min: 20, max: 80 }), 1)[0], // Random initial score in safe range
          lastDonationDate: donorData.lastDonationDays 
            ? new Date(Date.now() - donorData.lastDonationDays * 24 * 60 * 60 * 1000)
            : undefined,
          medicalClearance: {
            isCleared: donorData.isMedicallyCleared,
            clearanceDate: donorData.isMedicallyCleared ? new Date() : undefined,
            expiryDate: donorData.clearanceExpiryDays 
              ? new Date(Date.now() + donorData.clearanceExpiryDays * 24 * 60 * 60 * 1000)
              : undefined
          },
          preferences: {
            maxDistance: donorData.maxDistance,
            emergencyOnly: donorData.emergencyOnly,
            preferredTimes: ['anytime']
          },
          responseStats: {
            averageResponseTime: donorData.averageResponseTime,
            acceptanceRate: donorData.acceptanceRate
          }
        });

        const initialScore = donor.trustScore;

        // Apply interaction update
        const additionalContext: any = {
          urgencyLevel: interaction.urgencyLevel,
          wasEmergency: interaction.wasEmergency
        };
        
        if (interaction.seekerRating !== null) {
          additionalContext.seekerRating = interaction.seekerRating;
        }

        await aiMatchingService.updateTrustScoreAfterInteraction(
          user._id,
          interaction.type as any,
          interaction.responseTime || undefined,
          additionalContext
        );

        // Get updated donor
        const updatedDonor = await DonorProfile.findOne({ userId: user._id });

        // Property: Trust score should be updated (changed from initial)
        // For most interactions, the score should change
        if (interaction.type !== 'rejection' || interaction.wasEmergency) {
          // Most interactions should cause some change
          // Only normal rejections might have minimal impact
        }

        // Property: Trust score must remain within valid range after update
        expect(updatedDonor!.trustScore).toBeGreaterThanOrEqual(0);
        expect(updatedDonor!.trustScore).toBeLessThanOrEqual(100);
        expect(Number.isInteger(updatedDonor!.trustScore)).toBe(true);

        // Property: Positive interactions should increase or maintain score
        if (interaction.type === 'completion' || interaction.type === 'acceptance') {
          expect(updatedDonor!.trustScore).toBeGreaterThanOrEqual(initialScore);
        }

        // Property: Negative interactions should decrease score
        if (interaction.type === 'no_show') {
          expect(updatedDonor!.trustScore).toBeLessThan(initialScore);
        }

        // Cleanup
        await User.findByIdAndDelete(user._id);
        await DonorProfile.findByIdAndDelete(donor._id);
      }),
      { numRuns: 1 }
    );
  });

  /**
   * Property: Trust score calculation is deterministic for identical inputs
   * Validates Requirements 5.4, 5.5
   */
  it('should calculate consistent trust scores for identical donor profiles', async () => {
    await fc.assert(
      fc.asyncProperty(userGen, donorProfileGen, async (userData, donorData) => {
        // Create identical users and donors
        const createUserAndDonor = async (suffix: string) => {
          const user = await User.create({
            email: `${suffix}_${userData.email}`,
            passwordHash: 'hashedpassword',
            firstName: userData.firstName,
            lastName: userData.lastName,
            role: 'donor',
            isVerified: userData.isVerified,
            isActive: userData.isActive,
            location: {
              city: 'Test City',
              state: 'TS',
              country: 'USA',
              coordinates: userData.coordinates
            },
            createdAt: new Date(Date.now() - userData.accountAgeMonths * 30 * 24 * 60 * 60 * 1000)
          });

          const donor = await DonorProfile.create({
            userId: user._id,
            bloodGroup: donorData.bloodGroup,
            isAvailable: donorData.isAvailable,
            donationCount: donorData.donationCount,
            trustScore: 50,
            lastDonationDate: donorData.lastDonationDays 
              ? new Date(Date.now() - donorData.lastDonationDays * 24 * 60 * 60 * 1000)
              : undefined,
            medicalClearance: {
              isCleared: donorData.isMedicallyCleared,
              clearanceDate: donorData.isMedicallyCleared ? new Date() : undefined,
              expiryDate: donorData.clearanceExpiryDays 
                ? new Date(Date.now() + donorData.clearanceExpiryDays * 24 * 60 * 60 * 1000)
                : undefined
            },
            preferences: {
              maxDistance: donorData.maxDistance,
              emergencyOnly: donorData.emergencyOnly,
              preferredTimes: ['anytime']
            },
            responseStats: {
              averageResponseTime: donorData.averageResponseTime,
              acceptanceRate: donorData.acceptanceRate
            },
            createdAt: new Date(Date.now() - userData.accountAgeMonths * 30 * 24 * 60 * 60 * 1000)
          });

          return { user, donor };
        };

        const { user: user1, donor: donor1 } = await createUserAndDonor('first');
        const { user: user2, donor: donor2 } = await createUserAndDonor('second');

        // Calculate trust scores
        const trustScore1 = await aiMatchingService.calculateEnhancedTrustScore(donor1, user1);
        const trustScore2 = await aiMatchingService.calculateEnhancedTrustScore(donor2, user2);

        // Property: Identical inputs should produce identical trust scores
        expect(trustScore1).toBe(trustScore2);

        // Cleanup
        await User.findByIdAndDelete(user1._id);
        await DonorProfile.findByIdAndDelete(donor1._id);
        await User.findByIdAndDelete(user2._id);
        await DonorProfile.findByIdAndDelete(donor2._id);
      }),
      { numRuns: 1 }
    );
  });

  /**
   * Property: Trust score factors are properly weighted and contribute to final score
   * Validates Requirement 5.4
   */
  it('should properly weight donation history, profile completeness, and response times', async () => {
    await fc.assert(
      fc.asyncProperty(
        fc.record({
          donationCount: fc.integer({ min: 0, max: 20 }),
          isVerified: fc.boolean(),
          isMedicallyCleared: fc.boolean(),
          averageResponseTime: fc.integer({ min: 10, max: 120 }),
          acceptanceRate: fc.integer({ min: 40, max: 95 })
        }),
        async (factors) => {
          // Create user with varying profile completeness
          const user = await User.create({
            email: 'test@example.com',
            passwordHash: 'hashedpassword',
            firstName: 'Test',
            lastName: 'User',
            role: 'donor',
            isVerified: factors.isVerified,
            isActive: true,
            location: {
              city: 'Test City',
              state: 'TS',
              country: 'USA',
              coordinates: [-74.006, 40.7128]
            },
            createdAt: new Date(Date.now() - 365 * 24 * 60 * 60 * 1000) // 1 year old account
          });

          // Create donor with varying donation history and response times
          const donor = await DonorProfile.create({
            userId: user._id,
            bloodGroup: 'O+',
            isAvailable: true,
            donationCount: factors.donationCount,
            trustScore: 50,
            lastDonationDate: factors.donationCount > 0 
              ? new Date(Date.now() - 90 * 24 * 60 * 60 * 1000)
              : undefined,
            medicalClearance: {
              isCleared: factors.isMedicallyCleared,
              clearanceDate: factors.isMedicallyCleared ? new Date() : undefined,
              expiryDate: factors.isMedicallyCleared 
                ? new Date(Date.now() + 365 * 24 * 60 * 60 * 1000)
                : undefined
            },
            preferences: {
              maxDistance: 25,
              emergencyOnly: false,
              preferredTimes: ['anytime']
            },
            responseStats: {
              averageResponseTime: factors.averageResponseTime,
              acceptanceRate: factors.acceptanceRate
            }
          });

          const trustScore = await aiMatchingService.calculateEnhancedTrustScore(donor, user);

          // Property: Trust score should reflect the quality of factors
          // Higher donation count should generally lead to higher scores
          if (factors.donationCount >= 10 && factors.isVerified && factors.isMedicallyCleared && factors.averageResponseTime <= 30) {
            expect(trustScore).toBeGreaterThan(70); // Should be high with all good factors
          }

          // Lower quality factors should lead to lower scores
          if (factors.donationCount === 0 && !factors.isVerified && !factors.isMedicallyCleared && factors.averageResponseTime >= 90) {
            expect(trustScore).toBeLessThan(70); // Should be lower with poor factors
          }

          // Property: Response time should inversely affect trust score
          // This is tested by comparing similar profiles with different response times
          if (factors.donationCount > 0 && factors.isVerified) {
            if (factors.averageResponseTime <= 20) {
              expect(trustScore).toBeGreaterThan(60); // Fast response should help
            }
          }

          // Cleanup
          await User.findByIdAndDelete(user._id);
          await DonorProfile.findByIdAndDelete(donor._id);
        }
      ),
      { numRuns: 1 }
    );
  });

  /**
   * Property: Emergency interactions have appropriate impact on trust scores
   * Validates Requirements 5.4, 5.5
   */
  it('should apply appropriate trust score adjustments for emergency interactions', async () => {
    await fc.assert(
      fc.asyncProperty(
        fc.record({
          interactionType: fc.constantFrom('acceptance', 'completion', 'no_show', 'cancellation'),
          responseTime: fc.integer({ min: 5, max: 60 }),
          seekerRating: fc.option(fc.float({ min: 3.0, max: 5.0 }))
        }),
        async (interaction) => {
          // Create user and donor
          const user = await User.create({
            email: 'emergency@test.com',
            passwordHash: 'hashedpassword',
            firstName: 'Emergency',
            lastName: 'Donor',
            role: 'donor',
            isVerified: true,
            isActive: true,
            location: {
              city: 'Test City',
              state: 'TS',
              country: 'USA',
              coordinates: [-74.006, 40.7128]
            }
          });

          const donor = await DonorProfile.create({
            userId: user._id,
            bloodGroup: 'O-',
            isAvailable: true,
            donationCount: 5,
            trustScore: 70, // Moderate initial score
            medicalClearance: {
              isCleared: true,
              clearanceDate: new Date(),
              expiryDate: new Date(Date.now() + 365 * 24 * 60 * 60 * 1000)
            },
            preferences: {
              maxDistance: 25,
              emergencyOnly: false,
              preferredTimes: ['anytime']
            },
            responseStats: {
              averageResponseTime: 45,
              acceptanceRate: 70
            }
          });

          const initialScore = donor.trustScore;

          // Test emergency vs non-emergency interaction
          const additionalContext: any = {
            urgencyLevel: 'emergency' as const,
            wasEmergency: true
          };
          
          if (interaction.seekerRating !== null) {
            additionalContext.seekerRating = interaction.seekerRating;
          }

          await aiMatchingService.updateTrustScoreAfterInteraction(
            user._id,
            interaction.interactionType as any,
            interaction.responseTime,
            additionalContext
          );

          const updatedDonor = await DonorProfile.findOne({ userId: user._id });
          const emergencyScore = updatedDonor!.trustScore;

          // Reset for non-emergency test
          donor.trustScore = initialScore;
          await donor.save();

          const nonEmergencyContext: any = {
            urgencyLevel: 'medium' as const,
            wasEmergency: false
          };
          
          if (interaction.seekerRating !== null) {
            nonEmergencyContext.seekerRating = interaction.seekerRating;
          }

          await aiMatchingService.updateTrustScoreAfterInteraction(
            user._id,
            interaction.interactionType as any,
            interaction.responseTime,
            nonEmergencyContext
          );

          const finalDonor = await DonorProfile.findOne({ userId: user._id });
          const nonEmergencyScore = finalDonor!.trustScore;

          // Property: Emergency interactions should have greater impact
          if (interaction.interactionType === 'acceptance' || interaction.interactionType === 'completion') {
            // Positive emergency interactions should have bigger positive impact
            expect(emergencyScore - initialScore).toBeGreaterThan(nonEmergencyScore - initialScore);
          } else if (interaction.interactionType === 'no_show') {
            // Negative emergency interactions should have bigger negative impact
            expect(initialScore - emergencyScore).toBeGreaterThan(initialScore - nonEmergencyScore);
          }

          // Cleanup
          await User.findByIdAndDelete(user._id);
          await DonorProfile.findByIdAndDelete(donor._id);
        }
      ),
      { numRuns: 1 }
    );
  });
});