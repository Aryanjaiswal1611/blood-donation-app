import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import { DonorProfileService } from '../donorProfileService';
import { DonorProfile } from '../../models/DonorProfile';
import { User } from '../../models/User';

describe('DonorProfileService', () => {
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

  describe('createDonorProfile', () => {
    it('should create a donor profile with valid data', async () => {
      // Create a user first
      const user = new User({
        email: 'donor@test.com',
        passwordHash: 'hashedpassword',
        firstName: 'John',
        lastName: 'Doe',
        role: 'donor',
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
        bloodGroup: 'O+' as const,
        maxDistance: 30,
        emergencyOnly: false,
        preferredTimes: ['morning', 'afternoon']
      };

      const profile = await donorProfileService.createDonorProfile(profileData);

      expect(profile).toBeDefined();
      expect(profile.userId.toString()).toBe(user._id.toString());
      expect(profile.bloodGroup).toBe('O+');
      expect(profile.preferences.maxDistance).toBe(30);
      expect(profile.preferences.emergencyOnly).toBe(false);
      expect(profile.preferences.preferredTimes).toEqual(['morning', 'afternoon']);
      expect(profile.isAvailable).toBe(true);
      expect(profile.donationCount).toBe(0);
      expect(profile.trustScore).toBe(50);
    });

    it('should throw error if user does not exist', async () => {
      const nonExistentUserId = new mongoose.Types.ObjectId();
      const profileData = {
        userId: nonExistentUserId,
        bloodGroup: 'O+' as const
      };

      await expect(donorProfileService.createDonorProfile(profileData))
        .rejects.toThrow('User not found');
    });

    it('should validate required location information', async () => {
      const user = new User({
        email: 'donor@test.com',
        passwordHash: 'hashedpassword',
        firstName: 'John',
        lastName: 'Doe',
        role: 'donor',
        location: {
          city: '',
          state: 'NY',
          country: 'USA',
          coordinates: [-74.006, 40.7128]
        }
      });
      await user.save();

      const profileData = {
        userId: user._id,
        bloodGroup: 'O+' as const
      };

      await expect(donorProfileService.createDonorProfile(profileData))
        .rejects.toThrow('User must have complete location information');
    });
  });

  describe('recordDonation', () => {
    it('should record donation and update profile', async () => {
      const user = new User({
        email: 'donor@test.com',
        passwordHash: 'hashedpassword',
        firstName: 'John',
        lastName: 'Doe',
        role: 'donor',
        location: {
          city: 'New York',
          state: 'NY',
          country: 'USA',
          coordinates: [-74.006, 40.7128]
        }
      });
      await user.save();

      const profile = new DonorProfile({
        userId: user._id,
        bloodGroup: 'A+',
        donationCount: 0,
        trustScore: 50
      });
      await profile.save();

      const donationData = {
        date: new Date(),
        location: 'Red Cross Center',
        bloodType: 'A+' as const,
        unitsCollected: 1,
        notes: 'Successful donation'
      };

      const updatedProfile = await donorProfileService.recordDonation(user._id, donationData);
      expect(updatedProfile).toBeDefined();
      expect(updatedProfile!.donationCount).toBe(1);
      expect(updatedProfile!.lastDonationDate).toEqual(donationData.date);
      expect(updatedProfile!.trustScore).toBe(55); // Increased by 5
    });
  });

  describe('getEligibleDonors', () => {
    it('should return eligible donors for blood type', async () => {
      // Create eligible donor
      const user1 = new User({
        email: 'donor1@test.com',
        passwordHash: 'hashedpassword',
        firstName: 'John',
        lastName: 'Doe',
        role: 'donor',
        location: {
          city: 'New York',
          state: 'NY',
          country: 'USA',
          coordinates: [-74.006, 40.7128]
        }
      });
      await user1.save();

      const profile1 = new DonorProfile({
        userId: user1._id,
        bloodGroup: 'O-', // Universal donor
        isAvailable: true,
        medicalClearance: { isCleared: true },
        lastDonationDate: new Date('2023-01-01') // Long ago, eligible
      });
      await profile1.save();

      const eligibleDonors = await donorProfileService.getEligibleDonors('A+', [0, 0], 25);
      expect(eligibleDonors).toHaveLength(1);
      expect(eligibleDonors[0].bloodGroup).toBe('O-');
      expect(eligibleDonors[0].userId.toString()).toBe(user1._id.toString());
    });
  });
});