import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import bcrypt from 'bcrypt';
import { User } from '../../models/User';
import { DonorProfile } from '../../models/DonorProfile';
import { SeekerProfile } from '../../models/SeekerProfile';
import { BloodRequest } from '../../models/BloodRequest';
import { notificationService, EmergencyNotificationData } from '../notificationService';

describe('NotificationService', () => {
  let mongoServer: MongoMemoryServer;
  let hashedPassword: string;

  beforeAll(async () => {
    mongoServer = await MongoMemoryServer.create();
    const mongoUri = mongoServer.getUri();
    await mongoose.connect(mongoUri);
    
    // Create a proper bcrypt hash for testing
    hashedPassword = await bcrypt.hash('testpassword', 10);
  });

  afterAll(async () => {
    await mongoose.disconnect();
    await mongoServer.stop();
  });

  beforeEach(async () => {
    await User.deleteMany({});
    await DonorProfile.deleteMany({});
    await SeekerProfile.deleteMany({});
    await BloodRequest.deleteMany({});
  });

  describe('notifyEmergencyDonors', () => {
    it('should notify compatible donors within 50km for emergency requests', async () => {
      // Create test users and donor profiles
      const donor1 = await User.create({
        email: 'donor1@test.com',
        passwordHash: hashedPassword,
        firstName: 'John',
        lastName: 'Donor',
        role: 'donor',
        location: {
          city: 'Test City',
          state: 'Test State',
          country: 'Test Country',
          coordinates: [-74.006, 40.7128] // New York coordinates
        }
      });

      const donor2 = await User.create({
        email: 'donor2@test.com',
        passwordHash: hashedPassword,
        firstName: 'Jane',
        lastName: 'Donor',
        role: 'donor',
        location: {
          city: 'Test City',
          state: 'Test State',
          country: 'Test Country',
          coordinates: [-74.1, 40.7] // Close to New York
        }
      });

      // Create donor profiles
      await DonorProfile.create({
        userId: donor1._id,
        bloodGroup: 'O+',
        isAvailable: true,
        trustScore: 85,
        medicalClearance: {
          isCleared: true,
          clearanceDate: new Date(),
          expiryDate: new Date(Date.now() + 365 * 24 * 60 * 60 * 1000)
        }
      });

      await DonorProfile.create({
        userId: donor2._id,
        bloodGroup: 'O-',
        isAvailable: true,
        trustScore: 90,
        medicalClearance: {
          isCleared: true,
          clearanceDate: new Date(),
          expiryDate: new Date(Date.now() + 365 * 24 * 60 * 60 * 1000)
        }
      });

      // Create seeker profiles with emergency notifications enabled
      await SeekerProfile.create({
        userId: donor1._id,
        preferences: {
          maxDistance: 50,
          emergencyNotifications: true,
          preferredContactMethod: 'both'
        }
      });

      await SeekerProfile.create({
        userId: donor2._id,
        preferences: {
          maxDistance: 50,
          emergencyNotifications: true,
          preferredContactMethod: 'email'
        }
      });

      // Create emergency notification data
      const emergencyData: EmergencyNotificationData = {
        requestId: new mongoose.Types.ObjectId(),
        bloodGroup: 'O+',
        urgencyLevel: 'emergency',
        location: {
          hospital: 'Test Hospital',
          address: '123 Test St',
          city: 'Test City',
          coordinates: [-74.006, 40.7128]
        },
        unitsNeeded: 2,
        description: 'Emergency blood needed for surgery',
        seekerName: 'Test Seeker',
        patientInfo: {
          age: 35,
          gender: 'male',
          condition: 'Emergency surgery'
        }
      };

      // Test emergency notification
      const result = await notificationService.notifyEmergencyDonors(emergencyData);

      expect(result.success).toBe(true);
      expect(result.notifiedDonors).toBeGreaterThan(0);
      expect(result.failedNotifications).toBe(0);
      expect(result.errors).toHaveLength(0);
    });

    it('should handle case when no compatible donors are found', async () => {
      const emergencyData: EmergencyNotificationData = {
        requestId: new mongoose.Types.ObjectId(),
        bloodGroup: 'AB-',
        urgencyLevel: 'emergency',
        location: {
          address: '123 Test St',
          city: 'Test City',
          coordinates: [-74.006, 40.7128]
        },
        unitsNeeded: 1,
        description: 'Emergency blood needed',
        seekerName: 'Test Seeker'
      };

      const result = await notificationService.notifyEmergencyDonors(emergencyData);

      expect(result.success).toBe(false);
      expect(result.notifiedDonors).toBe(0);
      expect(result.errors).toContain('No compatible donors found within 50km radius');
    });

    it('should filter out donors with emergency notifications disabled', async () => {
      // Create donor with emergency notifications disabled
      const donor = await User.create({
        email: 'donor@test.com',
        passwordHash: hashedPassword,
        firstName: 'John',
        lastName: 'Donor',
        role: 'donor',
        location: {
          city: 'Test City',
          state: 'Test State',
          country: 'Test Country',
          coordinates: [-74.006, 40.7128]
        }
      });

      await DonorProfile.create({
        userId: donor._id,
        bloodGroup: 'O+',
        isAvailable: true,
        trustScore: 85,
        medicalClearance: {
          isCleared: true,
          clearanceDate: new Date(),
          expiryDate: new Date(Date.now() + 365 * 24 * 60 * 60 * 1000)
        }
      });

      // Create seeker profile with emergency notifications disabled
      await SeekerProfile.create({
        userId: donor._id,
        preferences: {
          maxDistance: 50,
          emergencyNotifications: false,
          preferredContactMethod: 'email'
        }
      });

      const emergencyData: EmergencyNotificationData = {
        requestId: new mongoose.Types.ObjectId(),
        bloodGroup: 'O+',
        urgencyLevel: 'emergency',
        location: {
          address: '123 Test St',
          city: 'Test City',
          coordinates: [-74.006, 40.7128]
        },
        unitsNeeded: 1,
        description: 'Emergency blood needed',
        seekerName: 'Test Seeker'
      };

      const result = await notificationService.notifyEmergencyDonors(emergencyData);

      // Should not notify donors with emergency notifications disabled
      expect(result.notifiedDonors).toBe(0);
    });
  });

  describe('notifyDonorResponse', () => {
    it('should send notification when donor accepts request', async () => {
      const seeker = await User.create({
        email: 'seeker@test.com',
        passwordHash: hashedPassword,
        firstName: 'Jane',
        lastName: 'Seeker',
        role: 'seeker',
        location: {
          city: 'Test City',
          state: 'Test State',
          country: 'Test Country',
          coordinates: [-74.006, 40.7128]
        }
      });

      // Create a donor profile for the seeker (for notification preferences)
      await DonorProfile.create({
        userId: seeker._id,
        bloodGroup: 'O+',
        isAvailable: true,
        trustScore: 85,
        medicalClearance: {
          isCleared: true,
          clearanceDate: new Date(),
          expiryDate: new Date(Date.now() + 365 * 24 * 60 * 60 * 1000)
        }
      });

      // Test notification sending (should not throw error)
      await expect(
        notificationService.notifyDonorResponse(
          seeker._id,
          'John Donor',
          'accepted',
          new mongoose.Types.ObjectId()
        )
      ).resolves.not.toThrow();
    });

    it('should send notification when donor rejects request', async () => {
      const seeker = await User.create({
        email: 'seeker@test.com',
        passwordHash: hashedPassword,
        firstName: 'Jane',
        lastName: 'Seeker',
        role: 'seeker',
        location: {
          city: 'Test City',
          state: 'Test State',
          country: 'Test Country',
          coordinates: [-74.006, 40.7128]
        }
      });

      // Create a donor profile for the seeker (for notification preferences)
      await DonorProfile.create({
        userId: seeker._id,
        bloodGroup: 'O+',
        isAvailable: true,
        trustScore: 85,
        medicalClearance: {
          isCleared: true,
          clearanceDate: new Date(),
          expiryDate: new Date(Date.now() + 365 * 24 * 60 * 60 * 1000)
        }
      });

      // Test notification sending (should not throw error)
      await expect(
        notificationService.notifyDonorResponse(
          seeker._id,
          'John Donor',
          'rejected',
          new mongoose.Types.ObjectId()
        )
      ).resolves.not.toThrow();
    });

    it('should handle case when seeker is not found', async () => {
      const nonExistentId = new mongoose.Types.ObjectId();

      await expect(
        notificationService.notifyDonorResponse(
          nonExistentId,
          'John Donor',
          'accepted',
          new mongoose.Types.ObjectId()
        )
      ).rejects.toThrow('Seeker not found');
    });
  });

  describe('notifyBloodRequestCreated', () => {
    it('should handle emergency blood request notifications', async () => {
      const seeker = await User.create({
        email: 'seeker@test.com',
        passwordHash: hashedPassword,
        firstName: 'Jane',
        lastName: 'Seeker',
        role: 'seeker',
        location: {
          city: 'Test City',
          state: 'Test State',
          country: 'Test Country',
          coordinates: [-74.006, 40.7128]
        }
      });

      const bloodRequest = await BloodRequest.create({
        seekerId: seeker._id,
        bloodGroup: 'O+',
        urgencyLevel: 'emergency',
        unitsNeeded: 2,
        location: {
          hospital: 'Test Hospital',
          address: '123 Test St',
          city: 'Test City',
          coordinates: [-74.006, 40.7128]
        },
        description: 'Emergency blood needed for surgery',
        patientInfo: {
          age: 35,
          gender: 'male',
          condition: 'Emergency surgery'
        }
      });

      const result = await notificationService.notifyBloodRequestCreated(bloodRequest);

      expect(result).toBeDefined();
      expect(result.success).toBeDefined();
      expect(result.notifiedDonors).toBeDefined();
      expect(result.failedNotifications).toBeDefined();
      expect(result.errors).toBeDefined();
    });

    it('should handle standard blood request notifications', async () => {
      const seeker = await User.create({
        email: 'seeker@test.com',
        passwordHash: hashedPassword,
        firstName: 'Jane',
        lastName: 'Seeker',
        role: 'seeker',
        location: {
          city: 'Test City',
          state: 'Test State',
          country: 'Test Country',
          coordinates: [-74.006, 40.7128]
        }
      });

      const bloodRequest = await BloodRequest.create({
        seekerId: seeker._id,
        bloodGroup: 'A+',
        urgencyLevel: 'high',
        unitsNeeded: 1,
        location: {
          address: '123 Test St',
          city: 'Test City',
          coordinates: [-74.006, 40.7128]
        },
        description: 'Blood needed for scheduled surgery'
      });

      const result = await notificationService.notifyBloodRequestCreated(bloodRequest);

      expect(result).toBeDefined();
      expect(result.success).toBeDefined();
      expect(result.notifiedDonors).toBeDefined();
      expect(result.failedNotifications).toBeDefined();
      expect(result.errors).toBeDefined();
    });
  });
});