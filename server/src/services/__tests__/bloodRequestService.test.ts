import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import bcrypt from 'bcrypt';
import { bloodRequestService } from '../bloodRequestService';
import { BloodRequest } from '../../models/BloodRequest';
import { User } from '../../models/User';
import { SeekerProfile } from '../../models/SeekerProfile';
import { DonorProfile } from '../../models/DonorProfile';

describe('BloodRequestService', () => {
  let mongoServer: MongoMemoryServer;
  let seekerId: mongoose.Types.ObjectId;
  let donorId: mongoose.Types.ObjectId;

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
    // Clear all collections
    await Promise.all([
      User.deleteMany({}),
      SeekerProfile.deleteMany({}),
      DonorProfile.deleteMany({}),
      BloodRequest.deleteMany({})
    ]);

    // Create proper bcrypt hash for password
    const hashedPassword = await bcrypt.hash('testpassword', 10);

    // Create test seeker
    const seekerUser = new User({
      email: 'seeker@test.com',
      passwordHash: hashedPassword,
      firstName: 'John',
      lastName: 'Seeker',
      role: 'seeker',
      location: {
        city: 'Test City',
        state: 'Test State',
        country: 'Test Country',
        coordinates: [-74.006, 40.7128] // New York coordinates
      }
    });
    await seekerUser.save();
    seekerId = seekerUser._id;

    // Create seeker profile
    const seekerProfile = new SeekerProfile({
      userId: seekerId,
      isActive: true
    });
    await seekerProfile.save();

    // Create test donor
    const donorUser = new User({
      email: 'donor@test.com',
      passwordHash: hashedPassword,
      firstName: 'Jane',
      lastName: 'Donor',
      role: 'donor',
      location: {
        city: 'Test City',
        state: 'Test State',
        country: 'Test Country',
        coordinates: [-74.005, 40.7129] // Close to seeker
      }
    });
    await donorUser.save();
    donorId = donorUser._id;

    // Create donor profile
    const donorProfile = new DonorProfile({
      userId: donorId,
      bloodGroup: 'O+',
      isAvailable: true,
      medicalClearance: {
        isCleared: true,
        clearanceDate: new Date(),
        expiryDate: new Date(Date.now() + 365 * 24 * 60 * 60 * 1000) // 1 year from now
      }
    });
    await donorProfile.save();
  });

  describe('createBloodRequest', () => {
    it('should create a blood request successfully', async () => {
      const requestData = {
        seekerId,
        bloodGroup: 'O+',
        urgencyLevel: 'medium' as const,
        unitsNeeded: 2,
        location: {
          address: '123 Test St',
          city: 'Test City',
          coordinates: [-74.006, 40.7128] as [number, number]
        },
        description: 'Urgent blood needed for surgery'
      };

      const bloodRequest = await bloodRequestService.createBloodRequest(requestData);

      expect(bloodRequest).toBeDefined();
      expect(bloodRequest.seekerId.toString()).toBe(seekerId.toString());
      expect(bloodRequest.bloodGroup).toBe('O+');
      expect(bloodRequest.urgencyLevel).toBe('medium');
      expect(bloodRequest.unitsNeeded).toBe(2);
      expect(bloodRequest.status).toBe('active');
      expect(bloodRequest.expiresAt).toBeDefined();
    });

    it('should throw error if seeker not found', async () => {
      const nonExistentId = new mongoose.Types.ObjectId();
      const requestData = {
        seekerId: nonExistentId,
        bloodGroup: 'O+',
        urgencyLevel: 'medium' as const,
        unitsNeeded: 2,
        location: {
          address: '123 Test St',
          city: 'Test City',
          coordinates: [-74.006, 40.7128] as [number, number]
        },
        description: 'Urgent blood needed for surgery'
      };

      await expect(bloodRequestService.createBloodRequest(requestData))
        .rejects.toThrow('Seeker not found');
    });

    it('should throw error if seeker profile not found', async () => {
      // Delete seeker profile
      await SeekerProfile.deleteOne({ userId: seekerId });

      const requestData = {
        seekerId,
        bloodGroup: 'O+',
        urgencyLevel: 'medium' as const,
        unitsNeeded: 2,
        location: {
          address: '123 Test St',
          city: 'Test City',
          coordinates: [-74.006, 40.7128] as [number, number]
        },
        description: 'Urgent blood needed for surgery'
      };

      await expect(bloodRequestService.createBloodRequest(requestData))
        .rejects.toThrow('Seeker profile not found');
    });

    it('should throw error if seeker profile is inactive', async () => {
      // Deactivate seeker profile
      await SeekerProfile.updateOne({ userId: seekerId }, { isActive: false });

      const requestData = {
        seekerId,
        bloodGroup: 'O+',
        urgencyLevel: 'medium' as const,
        unitsNeeded: 2,
        location: {
          address: '123 Test St',
          city: 'Test City',
          coordinates: [-74.006, 40.7128] as [number, number]
        },
        description: 'Urgent blood needed for surgery'
      };

      await expect(bloodRequestService.createBloodRequest(requestData))
        .rejects.toThrow('Seeker profile is inactive');
    });

    it('should throw error for invalid blood group', async () => {
      const requestData = {
        seekerId,
        bloodGroup: 'Invalid',
        urgencyLevel: 'medium' as const,
        unitsNeeded: 2,
        location: {
          address: '123 Test St',
          city: 'Test City',
          coordinates: [-74.006, 40.7128] as [number, number]
        },
        description: 'Urgent blood needed for surgery'
      };

      await expect(bloodRequestService.createBloodRequest(requestData))
        .rejects.toThrow('Invalid blood group specified');
    });

    it('should throw error for invalid coordinates', async () => {
      const requestData = {
        seekerId,
        bloodGroup: 'O+',
        urgencyLevel: 'medium' as const,
        unitsNeeded: 2,
        location: {
          address: '123 Test St',
          city: 'Test City',
          coordinates: [200, 100] as [number, number] // Invalid coordinates
        },
        description: 'Urgent blood needed for surgery'
      };

      await expect(bloodRequestService.createBloodRequest(requestData))
        .rejects.toThrow('Invalid location coordinates');
    });

    it('should set correct expiration time based on urgency level', async () => {
      const emergencyRequestData = {
        seekerId,
        bloodGroup: 'O+',
        urgencyLevel: 'emergency' as const,
        unitsNeeded: 2,
        location: {
          address: '123 Test St',
          city: 'Test City',
          coordinates: [-74.006, 40.7128] as [number, number]
        },
        description: 'Emergency blood needed'
      };

      const emergencyRequest = await bloodRequestService.createBloodRequest(emergencyRequestData);
      const emergencyExpiration = emergencyRequest.expiresAt.getTime() - emergencyRequest.createdAt.getTime();
      const expectedEmergencyExpiration = 24 * 60 * 60 * 1000; // 24 hours

      expect(emergencyExpiration).toBeCloseTo(expectedEmergencyExpiration, -4); // Within 10 seconds
    });
  });

  describe('getBloodRequest', () => {
    it('should retrieve blood request by ID', async () => {
      const requestData = {
        seekerId,
        bloodGroup: 'O+',
        urgencyLevel: 'medium' as const,
        unitsNeeded: 2,
        location: {
          address: '123 Test St',
          city: 'Test City',
          coordinates: [-74.006, 40.7128] as [number, number]
        },
        description: 'Urgent blood needed for surgery'
      };

      const createdRequest = await bloodRequestService.createBloodRequest(requestData);
      const retrievedRequest = await bloodRequestService.getBloodRequest(createdRequest._id);

      expect(retrievedRequest).toBeDefined();
      expect(retrievedRequest!._id.toString()).toBe(createdRequest._id.toString());
      expect(retrievedRequest!.bloodGroup).toBe('O+');
    });

    it('should return null for non-existent request', async () => {
      const nonExistentId = new mongoose.Types.ObjectId();
      const result = await bloodRequestService.getBloodRequest(nonExistentId);
      expect(result).toBeNull();
    });
  });

  describe('updateBloodRequest', () => {
    let requestId: mongoose.Types.ObjectId;

    beforeEach(async () => {
      const requestData = {
        seekerId,
        bloodGroup: 'O+',
        urgencyLevel: 'medium' as const,
        unitsNeeded: 2,
        location: {
          address: '123 Test St',
          city: 'Test City',
          coordinates: [-74.006, 40.7128] as [number, number]
        },
        description: 'Urgent blood needed for surgery'
      };

      const createdRequest = await bloodRequestService.createBloodRequest(requestData);
      requestId = createdRequest._id;
    });

    it('should update blood request successfully', async () => {
      const updateData = {
        description: 'Updated description for blood request',
        patientInfo: {
          age: 35,
          gender: 'male' as const,
          condition: 'Surgery preparation'
        }
      };

      const updatedRequest = await bloodRequestService.updateBloodRequest(requestId, updateData);

      expect(updatedRequest).toBeDefined();
      expect(updatedRequest!.description).toBe('Updated description for blood request');
      expect(updatedRequest!.patientInfo.age).toBe(35);
      expect(updatedRequest!.patientInfo.gender).toBe('male');
      expect(updatedRequest!.patientInfo.condition).toBe('Surgery preparation');
    });

    it('should throw error for non-existent request', async () => {
      const nonExistentId = new mongoose.Types.ObjectId();
      const updateData = { description: 'Updated description' };

      await expect(bloodRequestService.updateBloodRequest(nonExistentId, updateData))
        .rejects.toThrow('Blood request not found');
    });

    it('should throw error when updating inactive request', async () => {
      // Mark request as fulfilled
      await BloodRequest.updateOne({ _id: requestId }, { status: 'fulfilled' });

      const updateData = { description: 'Updated description' };

      await expect(bloodRequestService.updateBloodRequest(requestId, updateData))
        .rejects.toThrow('Cannot update inactive blood request');
    });
  });

  describe('cancelBloodRequest', () => {
    let requestId: mongoose.Types.ObjectId;

    beforeEach(async () => {
      const requestData = {
        seekerId,
        bloodGroup: 'O+',
        urgencyLevel: 'medium' as const,
        unitsNeeded: 2,
        location: {
          address: '123 Test St',
          city: 'Test City',
          coordinates: [-74.006, 40.7128] as [number, number]
        },
        description: 'Urgent blood needed for surgery'
      };

      const createdRequest = await bloodRequestService.createBloodRequest(requestData);
      requestId = createdRequest._id;
    });

    it('should cancel blood request successfully', async () => {
      const cancelledRequest = await bloodRequestService.cancelBloodRequest(requestId);

      expect(cancelledRequest).toBeDefined();
      expect(cancelledRequest!.status).toBe('cancelled');
    });

    it('should throw error for non-existent request', async () => {
      const nonExistentId = new mongoose.Types.ObjectId();

      await expect(bloodRequestService.cancelBloodRequest(nonExistentId))
        .rejects.toThrow('Blood request not found');
    });

    it('should throw error when cancelling inactive request', async () => {
      // Mark request as fulfilled
      await BloodRequest.updateOne({ _id: requestId }, { status: 'fulfilled' });

      await expect(bloodRequestService.cancelBloodRequest(requestId))
        .rejects.toThrow('Cannot cancel inactive blood request');
    });
  });

  describe('findMatchingDonors', () => {
    let requestId: mongoose.Types.ObjectId;

    beforeEach(async () => {
      const requestData = {
        seekerId,
        bloodGroup: 'A+',
        urgencyLevel: 'medium' as const,
        unitsNeeded: 2,
        location: {
          address: '123 Test St',
          city: 'Test City',
          coordinates: [-74.006, 40.7128] as [number, number]
        },
        description: 'Urgent blood needed for surgery'
      };

      const createdRequest = await bloodRequestService.createBloodRequest(requestData);
      requestId = createdRequest._id;
    });

    it('should find compatible donors', async () => {
      const matches = await bloodRequestService.findMatchingDonors(requestId);

      expect(matches).toBeDefined();
      expect(matches.request._id.toString()).toBe(requestId.toString());
      expect(matches.matchedDonors).toBeInstanceOf(Array);
      
      // O+ donor should be compatible with A+ request
      expect(matches.matchedDonors.length).toBeGreaterThan(0);
      expect(matches.matchedDonors[0].donor.bloodGroup).toBe('O+');
      expect(matches.matchedDonors[0].distance).toBeDefined();
      expect(matches.matchedDonors[0].compatibilityScore).toBeDefined();
      expect(matches.matchedDonors[0].trustScore).toBeDefined();
    });

    it('should exclude donors in cooldown period', async () => {
      // Set donor's last donation to recent date (within cooldown)
      await DonorProfile.updateOne(
        { userId: donorId },
        { lastDonationDate: new Date(Date.now() - 30 * 24 * 60 * 60 * 1000) } // 30 days ago
      );

      const matches = await bloodRequestService.findMatchingDonors(requestId);

      expect(matches.matchedDonors.length).toBe(0);
    });

    it('should exclude unavailable donors', async () => {
      // Mark donor as unavailable
      await DonorProfile.updateOne({ userId: donorId }, { isAvailable: false });

      const matches = await bloodRequestService.findMatchingDonors(requestId);

      expect(matches.matchedDonors.length).toBe(0);
    });

    it('should exclude donors without medical clearance', async () => {
      // Remove medical clearance
      await DonorProfile.updateOne(
        { userId: donorId },
        { 'medicalClearance.isCleared': false }
      );

      const matches = await bloodRequestService.findMatchingDonors(requestId);

      expect(matches.matchedDonors.length).toBe(0);
    });

    it('should respect maximum distance filter', async () => {
      const matches = await bloodRequestService.findMatchingDonors(requestId, 0.001); // Very small distance

      expect(matches.matchedDonors.length).toBe(0);
    });

    it('should throw error for non-existent request', async () => {
      const nonExistentId = new mongoose.Types.ObjectId();

      await expect(bloodRequestService.findMatchingDonors(nonExistentId))
        .rejects.toThrow('Blood request not found');
    });
  });

  describe('contactDonor', () => {
    let requestId: mongoose.Types.ObjectId;

    beforeEach(async () => {
      const requestData = {
        seekerId,
        bloodGroup: 'O+',
        urgencyLevel: 'medium' as const,
        unitsNeeded: 2,
        location: {
          address: '123 Test St',
          city: 'Test City',
          coordinates: [-74.006, 40.7128] as [number, number]
        },
        description: 'Urgent blood needed for surgery'
      };

      const createdRequest = await bloodRequestService.createBloodRequest(requestData);
      requestId = createdRequest._id;
    });

    it('should contact donor successfully', async () => {
      const updatedRequest = await bloodRequestService.contactDonor(requestId, donorId);

      expect(updatedRequest.matchedDonors.length).toBe(1);
      expect(updatedRequest.matchedDonors[0].donorId.toString()).toBe(donorId.toString());
      expect(updatedRequest.matchedDonors[0].status).toBe('contacted');
      expect(updatedRequest.matchedDonors[0].contactedAt).toBeDefined();
    });

    it('should throw error if donor already contacted', async () => {
      // Contact donor first time
      await bloodRequestService.contactDonor(requestId, donorId);

      // Try to contact same donor again
      await expect(bloodRequestService.contactDonor(requestId, donorId))
        .rejects.toThrow('Donor has already been contacted for this request');
    });

    it('should throw error for non-existent request', async () => {
      const nonExistentId = new mongoose.Types.ObjectId();

      await expect(bloodRequestService.contactDonor(nonExistentId, donorId))
        .rejects.toThrow('Blood request not found');
    });

    it('should throw error for unavailable donor', async () => {
      // Mark donor as unavailable
      await DonorProfile.updateOne({ userId: donorId }, { isAvailable: false });

      await expect(bloodRequestService.contactDonor(requestId, donorId))
        .rejects.toThrow('Donor not found or not available');
    });

    it('should throw error for inactive request', async () => {
      // Mark request as cancelled
      await BloodRequest.updateOne({ _id: requestId }, { status: 'cancelled' });

      await expect(bloodRequestService.contactDonor(requestId, donorId))
        .rejects.toThrow('Cannot contact donors for inactive requests');
    });
  });

  describe('updateDonorResponse', () => {
    let requestId: mongoose.Types.ObjectId;

    beforeEach(async () => {
      const requestData = {
        seekerId,
        bloodGroup: 'O+',
        urgencyLevel: 'medium' as const,
        unitsNeeded: 2,
        location: {
          address: '123 Test St',
          city: 'Test City',
          coordinates: [-74.006, 40.7128] as [number, number]
        },
        description: 'Urgent blood needed for surgery'
      };

      const createdRequest = await bloodRequestService.createBloodRequest(requestData);
      requestId = createdRequest._id;

      // Contact the donor first
      await bloodRequestService.contactDonor(requestId, donorId);
    });

    it('should update donor response to accepted', async () => {
      const updatedRequest = await bloodRequestService.updateDonorResponse(
        requestId,
        donorId,
        'accepted'
      );

      expect(updatedRequest.matchedDonors[0].status).toBe('accepted');
      expect(updatedRequest.status).toBe('fulfilled');
    });

    it('should update donor response to rejected', async () => {
      const updatedRequest = await bloodRequestService.updateDonorResponse(
        requestId,
        donorId,
        'rejected'
      );

      expect(updatedRequest.matchedDonors[0].status).toBe('rejected');
      expect(updatedRequest.status).toBe('active'); // Should remain active
    });

    it('should throw error for non-existent request', async () => {
      const nonExistentId = new mongoose.Types.ObjectId();

      await expect(bloodRequestService.updateDonorResponse(nonExistentId, donorId, 'accepted'))
        .rejects.toThrow('Blood request not found');
    });
  });

  describe('getEmergencyRequests', () => {
    beforeEach(async () => {
      // Create emergency request
      const emergencyRequestData = {
        seekerId,
        bloodGroup: 'O+',
        urgencyLevel: 'emergency' as const,
        unitsNeeded: 2,
        location: {
          address: '123 Test St',
          city: 'Test City',
          coordinates: [-74.006, 40.7128] as [number, number]
        },
        description: 'Emergency blood needed'
      };

      await bloodRequestService.createBloodRequest(emergencyRequestData);

      // Create non-emergency request
      const regularRequestData = {
        seekerId,
        bloodGroup: 'A+',
        urgencyLevel: 'medium' as const,
        unitsNeeded: 1,
        location: {
          address: '456 Test Ave',
          city: 'Test City',
          coordinates: [-74.007, 40.7130] as [number, number]
        },
        description: 'Regular blood needed'
      };

      await bloodRequestService.createBloodRequest(regularRequestData);
    });

    it('should return only emergency requests', async () => {
      const emergencyRequests = await bloodRequestService.getEmergencyRequests();

      expect(emergencyRequests.length).toBe(1);
      expect(emergencyRequests[0].urgencyLevel).toBe('emergency');
    });

    it('should filter by location when provided', async () => {
      const location: [number, number] = [-74.006, 40.7128];
      const emergencyRequests = await bloodRequestService.getEmergencyRequests(location, 1);

      expect(emergencyRequests.length).toBe(1);
      expect(emergencyRequests[0].urgencyLevel).toBe('emergency');
    });
  });

  describe('getBloodRequestStatistics', () => {
    beforeEach(async () => {
      // Create various requests for statistics
      const requests = [
        {
          seekerId,
          bloodGroup: 'O+',
          urgencyLevel: 'emergency' as const,
          unitsNeeded: 2,
          location: {
            address: '123 Test St',
            city: 'Test City',
            coordinates: [-74.006, 40.7128] as [number, number]
          },
          description: 'Emergency blood needed'
        },
        {
          seekerId,
          bloodGroup: 'A+',
          urgencyLevel: 'medium' as const,
          unitsNeeded: 1,
          location: {
            address: '456 Test Ave',
            city: 'Test City',
            coordinates: [-74.007, 40.7130] as [number, number]
          },
          description: 'Regular blood needed'
        }
      ];

      for (const requestData of requests) {
        await bloodRequestService.createBloodRequest(requestData);
      }

      // Mark one as fulfilled
      const firstRequest = await BloodRequest.findOne({ urgencyLevel: 'emergency' });
      if (firstRequest) {
        firstRequest.status = 'fulfilled';
        await firstRequest.save();
      }
    });

    it('should return correct statistics', async () => {
      const stats = await bloodRequestService.getBloodRequestStatistics();

      expect(stats.totalRequests).toBe(2);
      expect(stats.activeRequests).toBe(1);
      expect(stats.fulfilledRequests).toBe(1);
      expect(stats.emergencyRequests).toBe(0); // Emergency request was fulfilled
      expect(stats.successRate).toBe(50); // 1 out of 2 fulfilled
      expect(stats.averageResponseTime).toBeDefined();
    });
  });
});