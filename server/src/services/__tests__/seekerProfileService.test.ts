import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import { seekerProfileService } from '../seekerProfileService';
import { SeekerProfile } from '../../models/SeekerProfile';
import { BloodRequest } from '../../models/BloodRequest';
import { User } from '../../models/User';

// Helper function to create a valid bcrypt hash for testing
const VALID_BCRYPT_HASH = '$2b$10$yc3YtOEPrDtyw1vPqJRvIOGTIIr8EjfRKrbY/PUNF7x4xEoJS.J5C'; // Valid 60-char bcrypt hash for 'password'

describe('SeekerProfileService', () => {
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
    await SeekerProfile.deleteMany({});
    await BloodRequest.deleteMany({});
  });

  describe('createSeekerProfile', () => {
    it('should create a seeker profile with valid data', async () => {
      // Create a test user first
      const user = new User({
        email: 'seeker@test.com',
        passwordHash: VALID_BCRYPT_HASH,
        firstName: 'John',
        lastName: 'Doe',
        role: 'seeker',
        location: {
          city: 'New York',
          state: 'NY',
          country: 'USA',
          coordinates: [-74.006, 40.7128]
        }
      });
      await user.save();

      const profileData = {
        userId: user._id,
        maxDistance: 75,
        emergencyNotifications: true,
        preferredContactMethod: 'email' as const
      };

      const profile = await seekerProfileService.createSeekerProfile(profileData);

      expect(profile).toBeDefined();
      expect(profile.userId.toString()).toBe(user._id.toString());
      expect(profile.preferences.maxDistance).toBe(75);
      expect(profile.preferences.emergencyNotifications).toBe(true);
      expect(profile.preferences.preferredContactMethod).toBe('email');
      expect(profile.trustScore).toBe(50);
      expect(profile.isActive).toBe(true);
    });

    it('should throw error if user does not exist', async () => {
      const nonExistentUserId = new mongoose.Types.ObjectId();
      
      await expect(
        seekerProfileService.createSeekerProfile({
          userId: nonExistentUserId
        })
      ).rejects.toThrow('User not found');
    });

    it('should throw error if user lacks location information', async () => {
      const user = new User({
        email: 'seeker@test.com',
        passwordHash: VALID_BCRYPT_HASH,
        firstName: 'John',
        lastName: 'Doe',
        role: 'seeker',
        location: {
          city: '', // Empty city should trigger validation error
          state: 'NY',
          country: 'USA',
          coordinates: [-74.006, 40.7128]
        }
      });
      await user.save({ validateBeforeSave: false }); // Skip mongoose validation to test service validation

      await expect(
        seekerProfileService.createSeekerProfile({
          userId: user._id
        })
      ).rejects.toThrow('User must have complete location information');
    });

    it('should throw error if seeker profile already exists', async () => {
      const user = new User({
        email: 'seeker@test.com',
        passwordHash: VALID_BCRYPT_HASH,
        firstName: 'John',
        lastName: 'Doe',
        role: 'seeker',
        location: {
          city: 'New York',
          state: 'NY',
          country: 'USA',
          coordinates: [-74.006, 40.7128]
        }
      });
      await user.save();

      // Create first profile
      await seekerProfileService.createSeekerProfile({ userId: user._id });

      // Try to create second profile
      await expect(
        seekerProfileService.createSeekerProfile({ userId: user._id })
      ).rejects.toThrow('Seeker profile already exists for this user');
    });
  });

  describe('getSeekerProfile', () => {
    it('should return seeker profile if exists', async () => {
      const user = new User({
        email: 'seeker@test.com',
        passwordHash: VALID_BCRYPT_HASH,
        firstName: 'John',
        lastName: 'Doe',
        role: 'seeker',
        location: {
          city: 'New York',
          state: 'NY',
          country: 'USA',
          coordinates: [-74.006, 40.7128]
        }
      });
      await user.save();

      const createdProfile = await seekerProfileService.createSeekerProfile({ userId: user._id });
      const retrievedProfile = await seekerProfileService.getSeekerProfile(user._id);

      expect(retrievedProfile).toBeDefined();
      expect(retrievedProfile!._id.toString()).toBe(createdProfile._id.toString());
    });

    it('should return null if profile does not exist', async () => {
      const nonExistentUserId = new mongoose.Types.ObjectId();
      const profile = await seekerProfileService.getSeekerProfile(nonExistentUserId);
      
      expect(profile).toBeNull();
    });
  });

  describe('updateSeekerProfile', () => {
    it('should update seeker profile successfully', async () => {
      const user = new User({
        email: 'seeker@test.com',
        passwordHash: VALID_BCRYPT_HASH,
        firstName: 'John',
        lastName: 'Doe',
        role: 'seeker',
        location: {
          city: 'New York',
          state: 'NY',
          country: 'USA',
          coordinates: [-74.006, 40.7128]
        }
      });
      await user.save();

      await seekerProfileService.createSeekerProfile({ userId: user._id });

      const updateData = {
        maxDistance: 100,
        emergencyNotifications: false,
        preferredContactMethod: 'sms' as const,
        isActive: false
      };

      const updatedProfile = await seekerProfileService.updateSeekerProfile(user._id, updateData);

      expect(updatedProfile).toBeDefined();
      expect(updatedProfile!.preferences.maxDistance).toBe(100);
      expect(updatedProfile!.preferences.emergencyNotifications).toBe(false);
      expect(updatedProfile!.preferences.preferredContactMethod).toBe('sms');
      expect(updatedProfile!.isActive).toBe(false);
    });

    it('should throw error if profile does not exist', async () => {
      const nonExistentUserId = new mongoose.Types.ObjectId();
      
      await expect(
        seekerProfileService.updateSeekerProfile(nonExistentUserId, { maxDistance: 100 })
      ).rejects.toThrow('Seeker profile not found');
    });
  });

  describe('getRequestHistory', () => {
    it('should return request history for seeker', async () => {
      const user = new User({
        email: 'seeker@test.com',
        passwordHash: VALID_BCRYPT_HASH,
        firstName: 'John',
        lastName: 'Doe',
        role: 'seeker',
        location: {
          city: 'New York',
          state: 'NY',
          country: 'USA',
          coordinates: [-74.006, 40.7128]
        }
      });
      await user.save();

      // Create blood requests
      const request1 = new BloodRequest({
        seekerId: user._id,
        bloodGroup: 'A+',
        urgencyLevel: 'high',
        unitsNeeded: 2,
        location: {
          address: '123 Hospital St',
          city: 'New York',
          coordinates: [-74.006, 40.7128]
        },
        description: 'Urgent blood needed for surgery',
        expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000)
      });
      await request1.save();

      const request2 = new BloodRequest({
        seekerId: user._id,
        bloodGroup: 'O+',
        urgencyLevel: 'medium',
        unitsNeeded: 1,
        location: {
          address: '456 Medical Center',
          city: 'New York',
          coordinates: [-74.006, 40.7128]
        },
        description: 'Blood needed for patient',
        expiresAt: new Date(Date.now() + 48 * 60 * 60 * 1000)
      });
      await request2.save();

      const history = await seekerProfileService.getRequestHistory(user._id, 10, 0);

      expect(history).toHaveLength(2);
      expect(history[0].request.bloodGroup).toBe('O+'); // Most recent first
      expect(history[1].request.bloodGroup).toBe('A+');
      expect(history[0].matchedDonorsCount).toBe(0);
    });

    it('should return empty array if no requests exist', async () => {
      const nonExistentUserId = new mongoose.Types.ObjectId();
      const history = await seekerProfileService.getRequestHistory(nonExistentUserId, 10, 0);
      
      expect(history).toHaveLength(0);
    });
  });

  describe('getActiveRequests', () => {
    it('should return only active requests', async () => {
      const user = new User({
        email: 'seeker@test.com',
        passwordHash: VALID_BCRYPT_HASH,
        firstName: 'John',
        lastName: 'Doe',
        role: 'seeker',
        location: {
          city: 'New York',
          state: 'NY',
          country: 'USA',
          coordinates: [-74.006, 40.7128]
        }
      });
      await user.save();

      // Create active request
      const activeRequest = new BloodRequest({
        seekerId: user._id,
        bloodGroup: 'A+',
        urgencyLevel: 'high',
        unitsNeeded: 2,
        location: {
          address: '123 Hospital St',
          city: 'New York',
          coordinates: [-74.006, 40.7128]
        },
        description: 'Urgent blood needed',
        status: 'active',
        expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000)
      });
      await activeRequest.save();

      // Create fulfilled request
      const fulfilledRequest = new BloodRequest({
        seekerId: user._id,
        bloodGroup: 'O+',
        urgencyLevel: 'medium',
        unitsNeeded: 1,
        location: {
          address: '456 Medical Center',
          city: 'New York',
          coordinates: [-74.006, 40.7128]
        },
        description: 'Blood needed',
        status: 'fulfilled',
        expiresAt: new Date(Date.now() + 48 * 60 * 60 * 1000)
      });
      await fulfilledRequest.save();

      const activeRequests = await seekerProfileService.getActiveRequests(user._id);

      expect(activeRequests).toHaveLength(1);
      expect(activeRequests[0].status).toBe('active');
      expect(activeRequests[0].bloodGroup).toBe('A+');
    });
  });

  describe('updateRequestStats', () => {
    it('should update seeker profile statistics when request is completed', async () => {
      const user = new User({
        email: 'seeker@test.com',
        passwordHash: VALID_BCRYPT_HASH,
        firstName: 'John',
        lastName: 'Doe',
        role: 'seeker',
        location: {
          city: 'New York',
          state: 'NY',
          country: 'USA',
          coordinates: [-74.006, 40.7128]
        }
      });
      await user.save();

      await seekerProfileService.createSeekerProfile({ userId: user._id });

      const request = new BloodRequest({
        seekerId: user._id,
        bloodGroup: 'A+',
        urgencyLevel: 'high',
        unitsNeeded: 2,
        location: {
          address: '123 Hospital St',
          city: 'New York',
          coordinates: [-74.006, 40.7128]
        },
        description: 'Urgent blood needed',
        expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000)
      });
      await request.save();

      const updatedProfile = await seekerProfileService.updateRequestStats(user._id, request._id, true);

      expect(updatedProfile).toBeDefined();
      expect(updatedProfile!.requestStats.totalRequests).toBe(1);
      expect(updatedProfile!.requestStats.fulfilledRequests).toBe(1);
      expect(updatedProfile!.requestStats.successRate).toBe(100);
      expect(updatedProfile!.trustScore).toBeGreaterThan(50); // Should increase for fulfilled request
    });

    it('should throw error if seeker profile not found', async () => {
      const nonExistentUserId = new mongoose.Types.ObjectId();
      const requestId = new mongoose.Types.ObjectId();
      
      await expect(
        seekerProfileService.updateRequestStats(nonExistentUserId, requestId, true)
      ).rejects.toThrow('Seeker profile not found');
    });
  });

  describe('trackRequestStatus', () => {
    it('should return request with status history', async () => {
      const user = new User({
        email: 'seeker@test.com',
        passwordHash: VALID_BCRYPT_HASH,
        firstName: 'John',
        lastName: 'Doe',
        role: 'seeker',
        location: {
          city: 'New York',
          state: 'NY',
          country: 'USA',
          coordinates: [-74.006, 40.7128]
        }
      });
      await user.save();

      const donorUser = new User({
        email: 'donor@test.com',
        passwordHash: VALID_BCRYPT_HASH,
        firstName: 'Jane',
        lastName: 'Smith',
        role: 'donor',
        location: {
          city: 'New York',
          state: 'NY',
          country: 'USA',
          coordinates: [-74.006, 40.7128]
        }
      });
      await donorUser.save();

      const request = new BloodRequest({
        seekerId: user._id,
        bloodGroup: 'A+',
        urgencyLevel: 'high',
        unitsNeeded: 2,
        location: {
          address: '123 Hospital St',
          city: 'New York',
          coordinates: [-74.006, 40.7128]
        },
        description: 'Urgent blood needed',
        expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
        matchedDonors: [{
          donorId: donorUser._id,
          contactedAt: new Date(),
          status: 'contacted'
        }]
      });
      await request.save();

      const statusData = await seekerProfileService.trackRequestStatus(request._id);

      expect(statusData.request).toBeDefined();
      expect(statusData.statusHistory).toHaveLength(2); // created + contacted
      expect(statusData.statusHistory[0].status).toBe('created');
      expect(statusData.statusHistory[1].status).toBe('contacted');
    });

    it('should throw error if request not found', async () => {
      const nonExistentRequestId = new mongoose.Types.ObjectId();
      
      await expect(
        seekerProfileService.trackRequestStatus(nonExistentRequestId)
      ).rejects.toThrow('Blood request not found');
    });
  });
});