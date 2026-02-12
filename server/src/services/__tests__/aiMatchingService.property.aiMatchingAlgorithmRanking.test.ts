/**
 * Property-Based Tests for AI Matching Algorithm Ranking
 * Feature: blood-donation-platform, Property 11: AI Matching Algorithm Ranking
 * **Validates: Requirements 3.2, 5.1**
 */

import * as fc from 'fast-check';
import { MongoMemoryServer } from 'mongodb-memory-server';
import mongoose from 'mongoose';
import { User } from '../../models/User';
import { DonorProfile } from '../../models/DonorProfile';
import { aiMatchingService, AIMatchingCriteria } from '../aiMatchingService';

describe('AIMatchingService Property-Based Tests - AI Matching Algorithm Ranking', () => {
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
    aiMatchingService.clearCache();
  });

  // Custom generators for healthcare-specific data
  const bloodGroupArb = fc.constantFrom(
    'A+' as const, 'A-' as const, 'B+' as const, 'B-' as const,
    'AB+' as const, 'AB-' as const, 'O+' as const, 'O-' as const
  );

  const urgencyLevelArb = fc.constantFrom(
    'low' as const, 'medium' as const, 'high' as const, 'emergency' as const
  );

  const coordinatesArb = fc.record({
    longitude: fc.float({ min: -180, max: 180, noNaN: true }),
    latitude: fc.float({ min: -85, max: 85, noNaN: true })
  });

  const uniqueEmailArb = fc.integer({ min: 1, max: 999999 }).chain(num => 
    fc.constant(`donor${num}_${Date.now()}_${Math.random().toString(36).substring(2, 9)}@example.com`)
  );

  const donorCharacteristicsArb = fc.record({
    email: uniqueEmailArb,
    bloodGroup: bloodGroupArb,
    coordinates: fc.tuple(
      fc.float({ min: -180, max: 180, noNaN: true }),
      fc.float({ min: -90, max: 90, noNaN: true })
    ),
    trustScore: fc.integer({ min: 0, max: 100 }),
    donationCount: fc.integer({ min: 0, max: 50 }),
    isVerified: fc.boolean(),
    isAvailable: fc.boolean(),
    isCleared: fc.boolean(),
    averageResponseTime: fc.integer({ min: 5, max: 300 }), // 5 minutes to 5 hours
    acceptanceRate: fc.integer({ min: 0, max: 100 }),
    lastDonationDays: fc.option(fc.integer({ min: 0, max: 1000 })) // Days since last donation
  });

  const createDonorFromCharacteristics = async (characteristics: any) => {
    const user = new User({
      email: characteristics.email,
      passwordHash: '$2b$10$abcdefghijklmnopqrstuvwxyz1234567890abcdefghijklmnopqr',
      firstName: 'Test',
      lastName: 'Donor',
      role: 'donor',
      isVerified: characteristics.isVerified,
      isActive: true,
      location: {
        city: 'Test City',
        state: 'Test State',
        country: 'Test Country',
        coordinates: characteristics.coordinates
      }
    });
    await user.save();

    const lastDonationDate = characteristics.lastDonationDays 
      ? new Date(Date.now() - characteristics.lastDonationDays * 24 * 60 * 60 * 1000)
      : undefined;

    const profile = new DonorProfile({
      userId: user._id,
      bloodGroup: characteristics.bloodGroup,
      isAvailable: characteristics.isAvailable,
      donationCount: characteristics.donationCount,
      trustScore: characteristics.trustScore,
      lastDonationDate,
      medicalClearance: {
        isCleared: characteristics.isCleared,
        clearanceDate: characteristics.isCleared ? new Date('2020-01-01') : undefined,
        expiryDate: characteristics.isCleared ? new Date('2025-12-31') : undefined
      },
      preferences: {
        maxDistance: 50,
        emergencyOnly: false,
        preferredTimes: ['anytime']
      },
      responseStats: {
        averageResponseTime: characteristics.averageResponseTime,
        acceptanceRate: characteristics.acceptanceRate
      }
    });
    await profile.save();

    return { user, profile };
  };

  // Feature: blood-donation-platform, Property 11: AI Matching Algorithm Ranking
  describe('Property 11: AI Matching Algorithm Ranking', () => {
    it('**Validates: Requirements 3.2, 5.1** - For any blood request, the AI matching engine should rank available donors considering distance, availability, trust score, and blood compatibility', async () => {
      await fc.assert(
        fc.asyncProperty(
          fc.record({
            seekerLocation: coordinatesArb,
            bloodGroup: bloodGroupArb,
            urgencyLevel: urgencyLevelArb,
            unitsNeeded: fc.integer({ min: 1, max: 5 }),
            donors: fc.array(donorCharacteristicsArb, { minLength: 2, maxLength: 5 })
          }),
          async ({ seekerLocation, bloodGroup, urgencyLevel, unitsNeeded, donors }) => {
            const createdUsers: any[] = [];
            const createdProfiles: any[] = [];

            try {
              // Create donors from generated characteristics
              const donorData: Array<{ user: any; profile: any; characteristics: any }> = [];
              
              for (const donorChar of donors) {
                const { user, profile } = await createDonorFromCharacteristics(donorChar);
                donorData.push({ user, profile, characteristics: donorChar });
                createdUsers.push(user);
                createdProfiles.push(profile);
              }

              // Create matching criteria
              const criteria: AIMatchingCriteria = {
                bloodGroup,
                location: seekerLocation,
                urgencyLevel,
                unitsNeeded,
                maxDistance: 100 // Large radius to include all test donors
              };

              // Execute AI matching algorithm
              const rankedDonors = await aiMatchingService.findAndRankDonors(criteria);

              // Property 11a: Algorithm should return results (if any compatible donors exist)
              const compatibleDonors = donorData.filter(d => 
                d.characteristics.isAvailable && 
                d.characteristics.isCleared &&
                d.profile.canDonateToBloodGroup(bloodGroup)
              );

              if (compatibleDonors.length > 0) {
                expect(rankedDonors.length).toBeGreaterThan(0);
              }

              // Skip further tests if no results (can happen with incompatible blood groups)
              if (rankedDonors.length === 0) {
                return;
              }

              // Property 11b: Results should be sorted by AI score (highest first)
              for (let i = 0; i < rankedDonors.length - 1; i++) {
                expect(rankedDonors[i].aiScore).toBeGreaterThanOrEqual(rankedDonors[i + 1].aiScore);
              }

              // Property 11c: Each result should have all required AI ranking fields
              rankedDonors.forEach(result => {
                expect(result.aiScore).toBeDefined();
                expect(typeof result.aiScore).toBe('number');
                expect(result.aiScore).toBeGreaterThanOrEqual(0);
                expect(result.aiScore).toBeLessThanOrEqual(1000);

                expect(result.rankingFactors).toBeDefined();
                expect(result.rankingFactors.bloodCompatibility).toBeDefined();
                expect(result.rankingFactors.distance).toBeDefined();
                expect(result.rankingFactors.trustScore).toBeDefined();
                expect(result.rankingFactors.availability).toBeDefined();
                expect(result.rankingFactors.recency).toBeDefined();
                expect(result.rankingFactors.responseTime).toBeDefined();
                expect(result.rankingFactors.urgencyBonus).toBeDefined();

                expect(result.recommendationReason).toBeDefined();
                expect(typeof result.recommendationReason).toBe('string');
                expect(result.recommendationReason.length).toBeGreaterThan(0);
              });

              // Property 11d: Perfect blood matches should score higher than compatible matches
              const perfectMatches = rankedDonors.filter(rd => rd.donor.bloodGroup === bloodGroup);
              const compatibleMatches = rankedDonors.filter(rd => 
                rd.donor.bloodGroup !== bloodGroup && rd.rankingFactors.bloodCompatibility > 0
              );

              if (perfectMatches.length > 0 && compatibleMatches.length > 0) {
                const minPerfectScore = Math.min(...perfectMatches.map(rd => rd.rankingFactors.bloodCompatibility));
                const maxCompatibleScore = Math.max(...compatibleMatches.map(rd => rd.rankingFactors.bloodCompatibility));
                expect(minPerfectScore).toBeGreaterThan(maxCompatibleScore);
              }

              // Property 11e: Higher trust scores should contribute to higher AI scores (all else being equal)
              const sortedByTrust = [...rankedDonors].sort((a, b) => b.trustScore - a.trustScore);
              if (sortedByTrust.length >= 2) {
                const highTrust = sortedByTrust[0];
                const lowTrust = sortedByTrust[sortedByTrust.length - 1];
                
                // If trust scores are significantly different, it should impact ranking factors
                if (Math.abs(highTrust.trustScore - lowTrust.trustScore) > 20) {
                  expect(highTrust.rankingFactors.trustScore).toBeGreaterThan(lowTrust.rankingFactors.trustScore);
                }
              }

              // Property 11f: Available donors should be ranked higher than unavailable ones
              const availableDonors = rankedDonors.filter(rd => rd.donor.isAvailable);
              const unavailableDonors = rankedDonors.filter(rd => !rd.donor.isAvailable);
              
              if (availableDonors.length > 0 && unavailableDonors.length > 0) {
                const minAvailableScore = Math.min(...availableDonors.map(rd => rd.rankingFactors.availability));
                const maxUnavailableScore = Math.max(...unavailableDonors.map(rd => rd.rankingFactors.availability));
                expect(minAvailableScore).toBeGreaterThan(maxUnavailableScore);
              }

              // Property 11g: Emergency requests should have higher urgency bonuses
              if (urgencyLevel === 'emergency') {
                rankedDonors.forEach(result => {
                  expect(result.rankingFactors.urgencyBonus).toBeGreaterThanOrEqual(50);
                });
              } else if (urgencyLevel === 'low') {
                rankedDonors.forEach(result => {
                  expect(result.rankingFactors.urgencyBonus).toBeLessThanOrEqual(15);
                });
              }

              // Property 11h: Donors with faster response times should score higher on response factor
              const fastResponders = rankedDonors.filter(rd => 
                rd.donor.responseStats.averageResponseTime && rd.donor.responseStats.averageResponseTime <= 30
              );
              const slowResponders = rankedDonors.filter(rd => 
                rd.donor.responseStats.averageResponseTime && rd.donor.responseStats.averageResponseTime >= 120
              );

              if (fastResponders.length > 0 && slowResponders.length > 0) {
                const minFastScore = Math.min(...fastResponders.map(rd => rd.rankingFactors.responseTime));
                const maxSlowScore = Math.max(...slowResponders.map(rd => rd.rankingFactors.responseTime));
                expect(minFastScore).toBeGreaterThan(maxSlowScore);
              }

              // Property 11i: Verified donors should have higher trust factor scores
              const verifiedDonors = rankedDonors.filter(rd => {
                const userData = donorData.find(d => d.user._id.equals(rd.user._id));
                return userData?.characteristics.isVerified;
              });
              const unverifiedDonors = rankedDonors.filter(rd => {
                const userData = donorData.find(d => d.user._id.equals(rd.user._id));
                return !userData?.characteristics.isVerified;
              });

              if (verifiedDonors.length > 0 && unverifiedDonors.length > 0) {
                const avgVerifiedTrust = verifiedDonors.reduce((sum, rd) => sum + rd.rankingFactors.trustScore, 0) / verifiedDonors.length;
                const avgUnverifiedTrust = unverifiedDonors.reduce((sum, rd) => sum + rd.rankingFactors.trustScore, 0) / unverifiedDonors.length;
                expect(avgVerifiedTrust).toBeGreaterThan(avgUnverifiedTrust);
              }

            } finally {
              // Cleanup
              for (const user of createdUsers) {
                await User.findByIdAndDelete(user._id);
              }
              for (const profile of createdProfiles) {
                await DonorProfile.findByIdAndDelete(profile._id);
              }
            }
          }
        ),
        { numRuns: 1 }
      );
    }, 90000);

    it('**Validates: Requirements 3.2, 5.1** - AI ranking should be consistent and deterministic for identical inputs', async () => {
      await fc.assert(
        fc.asyncProperty(
          fc.record({
            seekerLocation: coordinatesArb,
            bloodGroup: bloodGroupArb,
            urgencyLevel: urgencyLevelArb,
            donors: fc.array(donorCharacteristicsArb, { minLength: 2, maxLength: 4 })
          }),
          async ({ seekerLocation, bloodGroup, urgencyLevel, donors }) => {
            const createdUsers: any[] = [];
            const createdProfiles: any[] = [];

            try {
              // Create identical donors
              for (const donorChar of donors) {
                const { user, profile } = await createDonorFromCharacteristics(donorChar);
                createdUsers.push(user);
                createdProfiles.push(profile);
              }

              const criteria: AIMatchingCriteria = {
                bloodGroup,
                location: seekerLocation,
                urgencyLevel,
                unitsNeeded: 2,
                maxDistance: 100
              };

              // Run matching algorithm multiple times
              const results1 = await aiMatchingService.findAndRankDonors(criteria);
              
              // Clear cache to ensure fresh calculation
              aiMatchingService.clearCache();
              
              const results2 = await aiMatchingService.findAndRankDonors(criteria);

              // Property 11j: Results should be identical for identical inputs
              expect(results1.length).toBe(results2.length);
              
              for (let i = 0; i < results1.length; i++) {
                expect(results1[i].aiScore).toBe(results2[i].aiScore);
                expect(results1[i].user._id.toString()).toBe(results2[i].user._id.toString());
                expect(results1[i].rankingFactors.bloodCompatibility).toBe(results2[i].rankingFactors.bloodCompatibility);
                expect(results1[i].rankingFactors.trustScore).toBe(results2[i].rankingFactors.trustScore);
              }

            } finally {
              // Cleanup
              for (const user of createdUsers) {
                await User.findByIdAndDelete(user._id);
              }
              for (const profile of createdProfiles) {
                await DonorProfile.findByIdAndDelete(profile._id);
              }
            }
          }
        ),
        { numRuns: 1 }
      );
    }, 60000);

    it('**Validates: Requirements 3.2, 5.1** - AI ranking should handle edge cases gracefully', async () => {
      await fc.assert(
        fc.asyncProperty(
          fc.record({
            seekerLocation: coordinatesArb,
            bloodGroup: bloodGroupArb,
            urgencyLevel: urgencyLevelArb
          }),
          async ({ seekerLocation, bloodGroup, urgencyLevel }) => {
            const createdUsers: any[] = [];
            const createdProfiles: any[] = [];

            try {
              // Create edge case donors
              const edgeCases = [
                // New donor with no history
                {
                  ...await fc.sample(donorCharacteristicsArb, 1)[0],
                  donationCount: 0,
                  trustScore: 50,
                  lastDonationDays: null,
                  averageResponseTime: undefined,
                  acceptanceRate: undefined
                },
                // Veteran donor with perfect stats
                {
                  ...await fc.sample(donorCharacteristicsArb, 1)[0],
                  donationCount: 50,
                  trustScore: 100,
                  isVerified: true,
                  averageResponseTime: 5,
                  acceptanceRate: 100,
                  lastDonationDays: 365
                },
                // Donor with poor stats
                {
                  ...await fc.sample(donorCharacteristicsArb, 1)[0],
                  donationCount: 1,
                  trustScore: 10,
                  isVerified: false,
                  averageResponseTime: 300,
                  acceptanceRate: 20,
                  lastDonationDays: 30 // Recently donated, might be in cooldown
                }
              ];

              for (const edgeCase of edgeCases) {
                const { user, profile } = await createDonorFromCharacteristics(edgeCase);
                createdUsers.push(user);
                createdProfiles.push(profile);
              }

              const criteria: AIMatchingCriteria = {
                bloodGroup,
                location: seekerLocation,
                urgencyLevel,
                unitsNeeded: 1,
                maxDistance: 100
              };

              const results = await aiMatchingService.findAndRankDonors(criteria);

              // Property 11k: Algorithm should handle edge cases without errors
              expect(() => results).not.toThrow();

              if (results.length > 0) {
                // Property 11l: All scores should be within valid ranges
                results.forEach(result => {
                  expect(result.aiScore).toBeGreaterThanOrEqual(0);
                  expect(result.aiScore).toBeLessThanOrEqual(1000);
                  
                  Object.values(result.rankingFactors).forEach(factor => {
                    expect(typeof factor).toBe('number');
                    expect(factor).not.toBeNaN();
                    expect(factor).toBeGreaterThanOrEqual(0);
                  });
                });

                // Property 11m: Veteran donor should generally rank higher than new donor (if compatible)
                const veteranResult = results.find(r => r.donor.donationCount >= 50);
                const newResult = results.find(r => r.donor.donationCount === 0);
                
                if (veteranResult && newResult && veteranResult.donor.bloodGroup === newResult.donor.bloodGroup) {
                  // Veteran should have higher trust-related scores
                  expect(veteranResult.rankingFactors.trustScore).toBeGreaterThanOrEqual(newResult.rankingFactors.trustScore);
                }
              }

            } finally {
              // Cleanup
              for (const user of createdUsers) {
                await User.findByIdAndDelete(user._id);
              }
              for (const profile of createdProfiles) {
                await DonorProfile.findByIdAndDelete(profile._id);
              }
            }
          }
        ),
        { numRuns: 1 }
      );
    }, 75000);

    it('**Validates: Requirements 3.2, 5.1** - AI ranking should properly weight factors based on urgency level', async () => {
      await fc.assert(
        fc.asyncProperty(
          fc.record({
            seekerLocation: coordinatesArb,
            bloodGroup: bloodGroupArb,
            donors: fc.array(donorCharacteristicsArb, { minLength: 3, maxLength: 4 })
          }),
          async ({ seekerLocation, bloodGroup, donors }) => {
            const createdUsers: any[] = [];
            const createdProfiles: any[] = [];

            try {
              // Create donors
              for (const donorChar of donors) {
                const { user, profile } = await createDonorFromCharacteristics(donorChar);
                createdUsers.push(user);
                createdProfiles.push(profile);
              }

              // Test different urgency levels
              const urgencyLevels: Array<'low' | 'medium' | 'high' | 'emergency'> = ['low', 'medium', 'high', 'emergency'];
              const resultsByUrgency: Record<string, any[]> = {};

              for (const urgencyLevel of urgencyLevels) {
                const criteria: AIMatchingCriteria = {
                  bloodGroup,
                  location: seekerLocation,
                  urgencyLevel,
                  unitsNeeded: 1,
                  maxDistance: 100
                };

                resultsByUrgency[urgencyLevel] = await aiMatchingService.findAndRankDonors(criteria);
                
                // Clear cache between runs
                aiMatchingService.clearCache();
              }

              // Property 11n: Emergency requests should have highest urgency bonuses
              if (resultsByUrgency.emergency.length > 0 && resultsByUrgency.low.length > 0) {
                const emergencyBonuses = resultsByUrgency.emergency.map((r: any) => r.rankingFactors.urgencyBonus);
                const lowBonuses = resultsByUrgency.low.map((r: any) => r.rankingFactors.urgencyBonus);
                
                const avgEmergencyBonus = emergencyBonuses.reduce((a: number, b: number) => a + b, 0) / emergencyBonuses.length;
                const avgLowBonus = lowBonuses.reduce((a: number, b: number) => a + b, 0) / lowBonuses.length;
                
                expect(avgEmergencyBonus).toBeGreaterThan(avgLowBonus);
              }

              // Property 11o: Rankings may differ between urgency levels due to different weighting
              const urgencyPairs = [['emergency', 'low'], ['high', 'medium']];
              
              for (const [urgent, normal] of urgencyPairs) {
                if (resultsByUrgency[urgent].length > 0 && resultsByUrgency[normal].length > 0) {
                  // At least some differences in ranking should exist if there are multiple donors
                  if (resultsByUrgency[urgent].length > 1) {
                    const urgentTop = resultsByUrgency[urgent][0];
                    const normalTop = resultsByUrgency[normal][0];
                    
                    // The top donor might be different, or at least have different scores
                    const sameTopDonor = urgentTop.user._id.equals(normalTop.user._id);
                    if (sameTopDonor) {
                      // Same donor, but scores should be different due to urgency weighting
                      expect(urgentTop.aiScore).not.toBe(normalTop.aiScore);
                    }
                  }
                }
              }

            } finally {
              // Cleanup
              for (const user of createdUsers) {
                await User.findByIdAndDelete(user._id);
              }
              for (const profile of createdProfiles) {
                await DonorProfile.findByIdAndDelete(profile._id);
              }
            }
          }
        ),
        { numRuns: 1 }
      );
    }, 80000);
  });
});