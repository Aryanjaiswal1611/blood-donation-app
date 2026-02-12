/**
 * Unit tests for AI Trust Score Calculation
 * Tests the enhanced trust score algorithm and interaction updates
 * Requirements: 5.4, 5.5
 */

import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import { User, IUser } from '../../models/User';
import { DonorProfile, IDonorProfile } from '../../models/DonorProfile';
import { aiMatchingService } from '../aiMatchingService';

describe('AI Trust Score Calculation', () => {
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

  describe('Enhanced Trust Score Calculation', () => {
    it('should calculate trust score for new donor with complete profile', async () => {
      // Create a new verified user with complete profile
      const user = await User.create({
        email: 'newdonor@test.com',
        passwordHash: '$2b$10$Pb/hwPYArk.Gp462VD3hD.DESHO9HBH18c1m6oxvVVebO8fgZ14Z6',
        firstName: 'John',
        lastName: 'Doe',
        role: 'donor',
        isVerified: true,
        isActive: true,
        location: {
          city: 'New York',
          state: 'NY',
          country: 'USA',
          coordinates: [-74.006, 40.7128]
        }
      });

      const donor = await DonorProfile.create({
        userId: user._id,
        bloodGroup: 'O+',
        isAvailable: true,
        donationCount: 0,
        trustScore: 50,
        medicalClearance: {
          isCleared: true,
          clearanceDate: new Date(),
          expiryDate: new Date(Date.now() + 365 * 24 * 60 * 60 * 1000) // 1 year from now
        },
        preferences: {
          maxDistance: 25,
          emergencyOnly: false,
          preferredTimes: ['morning', 'afternoon']
        }
      });

      const trustScore = await aiMatchingService.calculateEnhancedTrustScore(donor, user);

      // New donor with complete profile should get a good score
      expect(trustScore).toBeGreaterThan(60);
      expect(trustScore).toBeLessThan(80);
    });

    it('should calculate higher trust score for experienced donor', async () => {
      const user = await User.create({
        email: 'experienced@test.com',
        passwordHash: '$2b$10$Pb/hwPYArk.Gp462VD3hD.DESHO9HBH18c1m6oxvVVebO8fgZ14Z6',
        firstName: 'Jane',
        lastName: 'Smith',
        role: 'donor',
        isVerified: true,
        isActive: true,
        location: {
          city: 'Los Angeles',
          state: 'CA',
          country: 'USA',
          coordinates: [-118.2437, 34.0522]
        },
        createdAt: new Date(Date.now() - 365 * 24 * 60 * 60 * 1000) // 1 year old account
      });

      const donor = await DonorProfile.create({
        userId: user._id,
        bloodGroup: 'A+',
        isAvailable: true,
        donationCount: 15,
        trustScore: 85,
        lastDonationDate: new Date(Date.now() - 90 * 24 * 60 * 60 * 1000), // 90 days ago
        medicalClearance: {
          isCleared: true,
          clearanceDate: new Date(),
          expiryDate: new Date(Date.now() + 365 * 24 * 60 * 60 * 1000)
        },
        preferences: {
          maxDistance: 50,
          emergencyOnly: false,
          preferredTimes: ['anytime']
        },
        responseStats: {
          averageResponseTime: 20,
          acceptanceRate: 85
        },
        createdAt: new Date(Date.now() - 365 * 24 * 60 * 60 * 1000)
      });

      const trustScore = await aiMatchingService.calculateEnhancedTrustScore(donor, user);

      // Experienced donor should get high trust score
      expect(trustScore).toBeGreaterThan(80);
    });

    it('should calculate lower trust score for incomplete profile', async () => {
      const user = await User.create({
        email: 'incomplete@test.com',
        passwordHash: '$2b$10$Pb/hwPYArk.Gp462VD3hD.DESHO9HBH18c1m6oxvVVebO8fgZ14Z6',
        firstName: 'Bob',
        lastName: 'Johnson',
        role: 'donor',
        isVerified: false,
        isActive: true,
        location: {
          city: 'Chicago',
          state: 'IL',
          country: 'USA',
          coordinates: [-87.6298, 41.8781]
        }
      });

      const donor = await DonorProfile.create({
        userId: user._id,
        bloodGroup: 'B-',
        isAvailable: true,
        donationCount: 0,
        trustScore: 50,
        medicalClearance: {
          isCleared: false
        },
        preferences: {
          maxDistance: 25,
          emergencyOnly: false,
          preferredTimes: []
        }
      });

      const trustScore = await aiMatchingService.calculateEnhancedTrustScore(donor, user);

      // Incomplete profile should get lower trust score
      expect(trustScore).toBeLessThan(60);
    });

    it('should apply behavioral adjustments correctly', async () => {
      const user = await User.create({
        email: 'behavioral@test.com',
        passwordHash: '$2b$10$Pb/hwPYArk.Gp462VD3hD.DESHO9HBH18c1m6oxvVVebO8fgZ14Z6',
        firstName: 'Alice',
        lastName: 'Wilson',
        role: 'donor',
        isVerified: true,
        isActive: true,
        location: {
          city: 'Houston',
          state: 'TX',
          country: 'USA',
          coordinates: [-95.3698, 29.7604]
        },
        createdAt: new Date(Date.now() - 18 * 30 * 24 * 60 * 60 * 1000) // 18 months old
      });

      const donor = await DonorProfile.create({
        userId: user._id,
        bloodGroup: 'AB+',
        isAvailable: true,
        donationCount: 6,
        trustScore: 70,
        lastDonationDate: new Date(Date.now() - 60 * 24 * 60 * 60 * 1000), // 60 days ago
        medicalClearance: {
          isCleared: true,
          clearanceDate: new Date(),
          expiryDate: new Date(Date.now() + 200 * 24 * 60 * 60 * 1000) // 200 days from now
        },
        preferences: {
          maxDistance: 30,
          emergencyOnly: false,
          preferredTimes: ['anytime']
        },
        responseStats: {
          averageResponseTime: 15,
          acceptanceRate: 80
        },
        createdAt: new Date(Date.now() - 18 * 30 * 24 * 60 * 60 * 1000)
      });

      const trustScore = await aiMatchingService.calculateEnhancedTrustScore(donor, user);

      // Should get behavioral bonuses for:
      // - Account age (18 months)
      // - Regular donations
      // - Current medical clearance
      // - Non-emergency-only availability
      expect(trustScore).toBeGreaterThan(75);
    });
  });

  describe('Trust Score Updates After Interactions', () => {
    let user: IUser;
    let donor: IDonorProfile;

    beforeEach(async () => {
      user = await User.create({
        email: 'interaction@test.com',
        passwordHash: '$2b$10$Pb/hwPYArk.Gp462VD3hD.DESHO9HBH18c1m6oxvVVebO8fgZ14Z6',
        firstName: 'Test',
        lastName: 'User',
        role: 'donor',
        isVerified: true,
        isActive: true,
        location: {
          city: 'Miami',
          state: 'FL',
          country: 'USA',
          coordinates: [-80.1918, 25.7617]
        }
      });

      donor = await DonorProfile.create({
        userId: user._id,
        bloodGroup: 'O-',
        isAvailable: true,
        donationCount: 5,
        trustScore: 70,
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
    });

    it('should increase trust score for fast response', async () => {
      const initialScore = donor.trustScore;

      await aiMatchingService.updateTrustScoreAfterInteraction(
        user._id,
        'response',
        15 // 15 minutes response time
      );

      const updatedDonor = await DonorProfile.findOne({ userId: user._id });
      expect(updatedDonor!.trustScore).toBeGreaterThan(initialScore);
    });

    it('should significantly increase trust score for emergency acceptance', async () => {
      const initialScore = donor.trustScore;

      await aiMatchingService.updateTrustScoreAfterInteraction(
        user._id,
        'acceptance',
        undefined,
        { wasEmergency: true, urgencyLevel: 'emergency' }
      );

      const updatedDonor = await DonorProfile.findOne({ userId: user._id });
      expect(updatedDonor!.trustScore).toBeGreaterThan(initialScore + 8);
    });

    it('should decrease trust score for no-show', async () => {
      const initialScore = donor.trustScore;

      await aiMatchingService.updateTrustScoreAfterInteraction(
        user._id,
        'no_show',
        undefined,
        { wasEmergency: false }
      );

      const updatedDonor = await DonorProfile.findOne({ userId: user._id });
      expect(updatedDonor!.trustScore).toBeLessThan(initialScore - 10);
    });

    it('should heavily penalize emergency no-show', async () => {
      const initialScore = donor.trustScore;

      await aiMatchingService.updateTrustScoreAfterInteraction(
        user._id,
        'no_show',
        undefined,
        { wasEmergency: true }
      );

      const updatedDonor = await DonorProfile.findOne({ userId: user._id });
      expect(updatedDonor!.trustScore).toBeLessThan(initialScore - 20);
    });

    it('should increase trust score for successful completion with high rating', async () => {
      const initialScore = donor.trustScore;

      await aiMatchingService.updateTrustScoreAfterInteraction(
        user._id,
        'completion',
        undefined,
        { seekerRating: 4.8, wasEmergency: false }
      );

      const updatedDonor = await DonorProfile.findOne({ userId: user._id });
      expect(updatedDonor!.trustScore).toBeGreaterThan(initialScore + 12);
    });

    it('should update response statistics correctly', async () => {
      const initialAvgResponseTime = donor.responseStats?.averageResponseTime || 45;

      await aiMatchingService.updateTrustScoreAfterInteraction(
        user._id,
        'response',
        30 // 30 minutes response time
      );

      const updatedDonor = await DonorProfile.findOne({ userId: user._id });
      const newAvgResponseTime = updatedDonor!.responseStats?.averageResponseTime;

      expect(newAvgResponseTime).toBeDefined();
      expect(newAvgResponseTime).not.toBe(initialAvgResponseTime);
    });

    it('should not allow trust score to go below 0 or above 100', async () => {
      // Set very low initial score
      donor.trustScore = 5;
      await donor.save();

      await aiMatchingService.updateTrustScoreAfterInteraction(
        user._id,
        'no_show',
        undefined,
        { wasEmergency: true }
      );

      let updatedDonor = await DonorProfile.findOne({ userId: user._id });
      expect(updatedDonor!.trustScore).toBeGreaterThanOrEqual(0);

      // Set very high initial score
      donor.trustScore = 95;
      await donor.save();

      await aiMatchingService.updateTrustScoreAfterInteraction(
        user._id,
        'completion',
        undefined,
        { seekerRating: 5.0, wasEmergency: true }
      );

      updatedDonor = await DonorProfile.findOne({ userId: user._id });
      expect(updatedDonor!.trustScore).toBeLessThanOrEqual(100);
    });
  });

  describe('Trust Score Insights', () => {
    it('should provide comprehensive trust score insights', async () => {
      const user = await User.create({
        email: 'insights@test.com',
        passwordHash: '$2b$10$Pb/hwPYArk.Gp462VD3hD.DESHO9HBH18c1m6oxvVVebO8fgZ14Z6',
        firstName: 'Insight',
        lastName: 'User',
        role: 'donor',
        isVerified: true,
        isActive: true,
        location: {
          city: 'Seattle',
          state: 'WA',
          country: 'USA',
          coordinates: [-122.3321, 47.6062]
        }
      });

      await DonorProfile.create({
        userId: user._id,
        bloodGroup: 'A-',
        isAvailable: true,
        donationCount: 8,
        trustScore: 75,
        medicalClearance: {
          isCleared: true,
          clearanceDate: new Date(),
          expiryDate: new Date(Date.now() + 365 * 24 * 60 * 60 * 1000)
        },
        preferences: {
          maxDistance: 25,
          emergencyOnly: false,
          preferredTimes: ['morning', 'afternoon']
        },
        responseStats: {
          averageResponseTime: 25,
          acceptanceRate: 80
        }
      });

      const insights = await aiMatchingService.getTrustScoreInsights(user._id);

      expect(insights).toHaveProperty('currentScore');
      expect(insights).toHaveProperty('factors');
      expect(insights).toHaveProperty('strengths');
      expect(insights).toHaveProperty('improvementAreas');
      expect(insights).toHaveProperty('recommendations');
      expect(insights).toHaveProperty('scoreHistory');

      expect(insights.currentScore).toBeGreaterThan(0);
      expect(Array.isArray(insights.strengths)).toBe(true);
      expect(Array.isArray(insights.improvementAreas)).toBe(true);
      expect(Array.isArray(insights.recommendations)).toBe(true);
    });
  });

  describe('Batch Trust Score Updates', () => {
    it('should update trust scores for multiple donors', async () => {
      // Create multiple donors
      const donors = [];
      for (let i = 0; i < 3; i++) {
        const user = await User.create({
          email: `batch${i}@test.com`,
          passwordHash: '$2b$10$Pb/hwPYArk.Gp462VD3hD.DESHO9HBH18c1m6oxvVVebO8fgZ14Z6',
          firstName: `User${i}`,
          lastName: 'Batch',
          role: 'donor',
          isVerified: true,
          isActive: true,
          location: {
            city: 'Denver',
            state: 'CO',
            country: 'USA',
            coordinates: [-104.9903, 39.7392]
          }
        });

        const donor = await DonorProfile.create({
          userId: user._id,
          bloodGroup: 'B+',
          isAvailable: true,
          donationCount: i * 2,
          trustScore: 50 + i * 10,
          medicalClearance: {
            isCleared: true,
            clearanceDate: new Date(),
            expiryDate: new Date(Date.now() + 365 * 24 * 60 * 60 * 1000)
          },
          preferences: {
            maxDistance: 25,
            emergencyOnly: false,
            preferredTimes: ['anytime']
          }
        });

        donors.push({ user, donor });
      }

      const result = await aiMatchingService.batchUpdateTrustScores();

      expect(result.updated).toBe(3);
      expect(result.errors).toBe(0);
      expect(result.averageScore).toBeGreaterThan(0);
    });
  });

  describe('Trust Score Statistics', () => {
    it('should provide trust score statistics', async () => {
      // Create donors with different trust scores
      const trustScores = [95, 85, 75, 65, 55, 45];
      
      for (let i = 0; i < trustScores.length; i++) {
        const user = await User.create({
          email: `stats${i}@test.com`,
          passwordHash: '$2b$10$Pb/hwPYArk.Gp462VD3hD.DESHO9HBH18c1m6oxvVVebO8fgZ14Z6',
          firstName: `Stats${i}`,
          lastName: 'User',
          role: 'donor',
          isVerified: i % 2 === 0,
          isActive: true,
          location: {
            city: 'Phoenix',
            state: 'AZ',
            country: 'USA',
            coordinates: [-112.0740, 33.4484]
          }
        });

        await DonorProfile.create({
          userId: user._id,
          bloodGroup: 'AB-',
          isAvailable: i % 3 !== 0,
          donationCount: i,
          trustScore: trustScores[i],
          medicalClearance: {
            isCleared: true,
            clearanceDate: new Date(),
            expiryDate: new Date(Date.now() + 365 * 24 * 60 * 60 * 1000)
          },
          preferences: {
            maxDistance: 25,
            emergencyOnly: false,
            preferredTimes: ['anytime']
          }
        });
      }

      const stats = await aiMatchingService.getTrustScoreStatistics();

      expect(stats).toHaveProperty('averageScore');
      expect(stats).toHaveProperty('scoreDistribution');
      expect(stats).toHaveProperty('totalDonors');
      expect(stats).toHaveProperty('verifiedDonors');
      expect(stats).toHaveProperty('activeDonors');

      expect(stats.totalDonors).toBe(6);
      expect(stats.verifiedDonors).toBe(3);
      expect(stats.activeDonors).toBe(4);
      expect(stats.averageScore).toBeGreaterThan(0);
    });
  });
});