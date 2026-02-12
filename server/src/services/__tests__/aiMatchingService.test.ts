/**
 * Unit Tests for AI Matching Service
 * Tests specific examples and edge cases for the AI matching algorithm
 */

import { MongoMemoryServer } from 'mongodb-memory-server';
import mongoose from 'mongoose';
import { User } from '../../models/User';
import { DonorProfile, BloodGroup } from '../../models/DonorProfile';
import { BloodRequest } from '../../models/BloodRequest';
import { aiMatchingService, AIMatchingCriteria } from '../aiMatchingService';

describe('AIMatchingService Unit Tests', () => {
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
    await BloodRequest.deleteMany({});
    aiMatchingService.clearCache();
  });

  describe('Core AI Matching Algorithm', () => {
    it('should find and rank donors using AI scoring', async () => {
      // Create test donors with different characteristics
      await createTestDonors();
      
      const criteria: AIMatchingCriteria = {
        bloodGroup: 'O+',
        location: { latitude: 40.7128, longitude: -74.0060 }, // NYC
        urgencyLevel: 'high',
        unitsNeeded: 2
      };

      const results = await aiMatchingService.findAndRankDonors(criteria);

      expect(results).toBeDefined();
      expect(results.length).toBeGreaterThan(0);
      
      // Results should be sorted by AI score (highest first)
      for (let i = 0; i < results.length - 1; i++) {
        expect(results[i].aiScore).toBeGreaterThanOrEqual(results[i + 1].aiScore);
      }

      // Each result should have AI-specific fields
      results.forEach(result => {
        expect(result.aiScore).toBeDefined();
        expect(result.rankingFactors).toBeDefined();
        expect(result.recommendationReason).toBeDefined();
        expect(typeof result.aiScore).toBe('number');
        expect(result.aiScore).toBeGreaterThanOrEqual(0);
        expect(result.aiScore).toBeLessThanOrEqual(1000);
      });
    });

    it('should handle emergency requests with appropriate urgency weighting', async () => {
      await createTestDonors();
      
      const emergencyCriteria: AIMatchingCriteria = {
        bloodGroup: 'A+',
        location: { latitude: 40.7128, longitude: -74.0060 },
        urgencyLevel: 'emergency',
        unitsNeeded: 1
      };

      const emergencyResults = await aiMatchingService.findAndRankDonors(emergencyCriteria);
      
      const normalCriteria: AIMatchingCriteria = {
        ...emergencyCriteria,
        urgencyLevel: 'medium'
      };

      const normalResults = await aiMatchingService.findAndRankDonors(normalCriteria);

      // Emergency requests should prioritize distance and availability more heavily
      if (emergencyResults.length > 0 && normalResults.length > 0) {
        const emergencyTop = emergencyResults[0];
        const normalTop = normalResults[0];
        
        // Emergency ranking should give higher weight to distance and availability
        expect(emergencyTop.rankingFactors.urgencyBonus).toBeGreaterThan(
          normalTop.rankingFactors.urgencyBonus
        );
      }
    });

    it('should exclude specified donor IDs from results', async () => {
      const donors = await createTestDonors();
      const excludeIds = [donors[0].user._id];
      
      const criteria: AIMatchingCriteria = {
        bloodGroup: 'O+',
        location: { latitude: 40.7128, longitude: -74.0060 },
        urgencyLevel: 'medium',
        unitsNeeded: 1,
        excludeDonorIds: excludeIds
      };

      const results = await aiMatchingService.findAndRankDonors(criteria);
      
      // Excluded donor should not appear in results
      const excludedDonorInResults = results.some(result => 
        excludeIds.some(id => id.equals(result.user._id))
      );
      expect(excludedDonorInResults).toBe(false);
    });
  });

  describe('Trust Score Calculation', () => {
    it('should calculate enhanced trust scores based on multiple factors', async () => {
      // Create donor with high trust characteristics
      const highTrustDonor = await createDonorWithCharacteristics({
        donationCount: 15,
        isVerified: true,
        averageResponseTime: 20,
        acceptanceRate: 90,
        trustScore: 85
      });

      // Create donor with low trust characteristics
      const lowTrustDonor = await createDonorWithCharacteristics({
        donationCount: 0,
        isVerified: false,
        averageResponseTime: 180,
        acceptanceRate: 30,
        trustScore: 35
      });

      const highTrustScore = await aiMatchingService.calculateEnhancedTrustScore(
        highTrustDonor.profile,
        highTrustDonor.user
      );

      const lowTrustScore = await aiMatchingService.calculateEnhancedTrustScore(
        lowTrustDonor.profile,
        lowTrustDonor.user
      );

      expect(highTrustScore).toBeGreaterThan(lowTrustScore);
      expect(highTrustScore).toBeGreaterThanOrEqual(70);
      expect(lowTrustScore).toBeLessThanOrEqual(50);
    });

    it('should update trust scores after interactions', async () => {
      const donor = await createDonorWithCharacteristics({
        trustScore: 50
      });

      const initialScore = donor.profile.trustScore;

      // Test positive interaction
      await aiMatchingService.updateTrustScoreAfterInteraction(
        donor.user._id,
        'acceptance'
      );

      const updatedDonor = await DonorProfile.findOne({ userId: donor.user._id });
      expect(updatedDonor!.trustScore).toBeGreaterThan(initialScore);

      // Test negative interaction
      await aiMatchingService.updateTrustScoreAfterInteraction(
        donor.user._id,
        'rejection'
      );

      const finalDonor = await DonorProfile.findOne({ userId: donor.user._id });
      expect(finalDonor!.trustScore).toBeLessThan(updatedDonor!.trustScore);
    });
  });

  describe('Blood Compatibility Scoring', () => {
    it('should score perfect blood matches highest', async () => {
      await createDonorWithCharacteristics({
        bloodGroup: 'A+' as BloodGroup
      });

      const criteria: AIMatchingCriteria = {
        bloodGroup: 'A+',
        location: { latitude: 40.7128, longitude: -74.0060 },
        urgencyLevel: 'medium',
        unitsNeeded: 1
      };

      const results = await aiMatchingService.findAndRankDonors(criteria);
      const perfectMatch = results.find(r => r.donor.bloodGroup === 'A+');
      
      expect(perfectMatch).toBeDefined();
      expect(perfectMatch!.rankingFactors.bloodCompatibility).toBe(100);
    });

    it('should score universal donor (O-) very highly', async () => {
      await createDonorWithCharacteristics({
        bloodGroup: 'O-' as BloodGroup
      });

      const criteria: AIMatchingCriteria = {
        bloodGroup: 'AB+',
        location: { latitude: 40.7128, longitude: -74.0060 },
        urgencyLevel: 'medium',
        unitsNeeded: 1
      };

      const results = await aiMatchingService.findAndRankDonors(criteria);
      const universalMatch = results.find(r => r.donor.bloodGroup === 'O-');
      
      expect(universalMatch).toBeDefined();
      expect(universalMatch!.rankingFactors.bloodCompatibility).toBe(95);
    });
  });

  describe('Caching System', () => {
    it('should cache match results for performance', async () => {
      await createTestDonors();
      
      const criteria: AIMatchingCriteria = {
        bloodGroup: 'O+',
        location: { latitude: 40.7128, longitude: -74.0060 },
        urgencyLevel: 'medium',
        unitsNeeded: 1
      };

      // First call - should hit database
      const startTime1 = Date.now();
      const results1 = await aiMatchingService.findAndRankDonors(criteria);
      const duration1 = Date.now() - startTime1;

      // Second call - should hit cache
      const startTime2 = Date.now();
      const results2 = await aiMatchingService.findAndRankDonors(criteria);
      const duration2 = Date.now() - startTime2;

      // Results should be identical
      expect(results1.length).toBe(results2.length);
      expect(results1[0].aiScore).toBe(results2[0].aiScore);

      // Second call should be faster (cached)
      expect(duration2).toBeLessThan(duration1);
    });

    it('should provide cache statistics', () => {
      const stats = aiMatchingService.getCacheStats();
      
      expect(stats).toBeDefined();
      expect(typeof stats.totalEntries).toBe('number');
      expect(typeof stats.memoryUsage).toBe('string');
      expect(typeof stats.hitRate).toBe('number');
    });

    it('should clear cache when requested', async () => {
      await createTestDonors();
      
      const criteria: AIMatchingCriteria = {
        bloodGroup: 'O+',
        location: { latitude: 40.7128, longitude: -74.0060 },
        urgencyLevel: 'medium',
        unitsNeeded: 1
      };

      // Create cache entry
      await aiMatchingService.findAndRankDonors(criteria);
      
      let stats = aiMatchingService.getCacheStats();
      expect(stats.totalEntries).toBeGreaterThan(0);

      // Clear cache
      aiMatchingService.clearCache();
      
      stats = aiMatchingService.getCacheStats();
      expect(stats.totalEntries).toBe(0);
    });
  });

  describe('Recommendation Reasons', () => {
    it('should generate meaningful recommendation reasons', async () => {
      await createTestDonors();
      
      const criteria: AIMatchingCriteria = {
        bloodGroup: 'O+',
        location: { latitude: 40.7128, longitude: -74.0060 },
        urgencyLevel: 'medium',
        unitsNeeded: 1
      };

      const results = await aiMatchingService.findAndRankDonors(criteria);
      
      results.forEach(result => {
        expect(result.recommendationReason).toBeDefined();
        expect(typeof result.recommendationReason).toBe('string');
        expect(result.recommendationReason.length).toBeGreaterThan(0);
        
        // Should contain meaningful keywords
        const reason = result.recommendationReason.toLowerCase();
        const meaningfulKeywords = [
          'compatibility', 'location', 'trust', 'experience', 
          'response', 'available', 'close', 'perfect', 'high'
        ];
        
        const hasKeyword = meaningfulKeywords.some(keyword => 
          reason.includes(keyword)
        );
        expect(hasKeyword).toBe(true);
      });
    });
  });

  describe('Error Handling', () => {
    it('should handle invalid coordinates gracefully', async () => {
      const criteria: AIMatchingCriteria = {
        bloodGroup: 'O+',
        location: { latitude: 999, longitude: 999 }, // Invalid coordinates
        urgencyLevel: 'medium',
        unitsNeeded: 1
      };

      await expect(aiMatchingService.findAndRankDonors(criteria))
        .rejects.toThrow();
    });

    it('should handle empty donor pool', async () => {
      // No donors created
      const criteria: AIMatchingCriteria = {
        bloodGroup: 'O+',
        location: { latitude: 40.7128, longitude: -74.0060 },
        urgencyLevel: 'medium',
        unitsNeeded: 1
      };

      const results = await aiMatchingService.findAndRankDonors(criteria);
      expect(results).toEqual([]);
    });

    it('should handle trust score update for non-existent donor', async () => {
      const fakeId = new mongoose.Types.ObjectId();
      
      await expect(aiMatchingService.updateTrustScoreAfterInteraction(
        fakeId,
        'acceptance'
      )).rejects.toThrow('Donor not found');
    });
  });

  // Helper functions
  async function createTestDonors() {
    const donors = [];
    
    // Create diverse set of test donors
    const donorConfigs = [
      {
        bloodGroup: 'O+' as BloodGroup,
        location: [40.7589, -73.9851], // Close to NYC
        trustScore: 80,
        donationCount: 10,
        isVerified: true
      },
      {
        bloodGroup: 'A+' as BloodGroup,
        location: [40.6782, -73.9442], // Brooklyn
        trustScore: 60,
        donationCount: 5,
        isVerified: false
      },
      {
        bloodGroup: 'O-' as BloodGroup,
        location: [40.8176, -73.9782], // Bronx
        trustScore: 90,
        donationCount: 20,
        isVerified: true
      }
    ];

    for (let i = 0; i < donorConfigs.length; i++) {
      const config = donorConfigs[i];
      const donor = await createDonorWithCharacteristics({
        bloodGroup: config.bloodGroup,
        coordinates: config.location,
        trustScore: config.trustScore,
        donationCount: config.donationCount,
        isVerified: config.isVerified
      });
      donors.push(donor);
    }

    return donors;
  }

  async function createDonorWithCharacteristics(characteristics: {
    bloodGroup?: BloodGroup;
    coordinates?: number[];
    trustScore?: number;
    donationCount?: number;
    isVerified?: boolean;
    averageResponseTime?: number;
    acceptanceRate?: number;
  }) {
    const user = new User({
      email: `donor${Date.now()}${Math.random()}@example.com`,
      passwordHash: '$2b$10$abcdefghijklmnopqrstuvwxyz1234567890abcdefghijklmnopqr',
      firstName: 'Test',
      lastName: 'Donor',
      role: 'donor',
      isVerified: characteristics.isVerified ?? false,
      location: {
        city: 'New York',
        state: 'NY',
        country: 'USA',
        coordinates: characteristics.coordinates ?? [-74.0060, 40.7128]
      }
    });
    await user.save();

    const profile = new DonorProfile({
      userId: user._id,
      bloodGroup: characteristics.bloodGroup ?? 'O+',
      isAvailable: true,
      donationCount: characteristics.donationCount ?? 0,
      trustScore: characteristics.trustScore ?? 50,
      medicalClearance: {
        isCleared: true,
        clearanceDate: new Date('2020-01-01'),
        expiryDate: new Date('2025-12-31')
      },
      preferences: {
        maxDistance: 50,
        emergencyOnly: false,
        preferredTimes: ['anytime']
      },
      responseStats: {
        averageResponseTime: characteristics.averageResponseTime ?? 60,
        acceptanceRate: characteristics.acceptanceRate ?? 70
      }
    });
    await profile.save();

    return { user, profile };
  }
});