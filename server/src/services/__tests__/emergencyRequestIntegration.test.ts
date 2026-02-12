/**
 * Integration Test for Emergency Request Handling
 * Tests the complete emergency request workflow from creation to notification
 */

import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import bcrypt from 'bcrypt';
import { User } from '../../models/User';
import { DonorProfile } from '../../models/DonorProfile';
import { SeekerProfile } from '../../models/SeekerProfile';
import { BloodRequest } from '../../models/BloodRequest';
import { bloodRequestService } from '../bloodRequestService';
import { priorityQueueService } from '../priorityQueueService';
import { notificationService } from '../notificationService';

// Mock the notification service to avoid actual notifications during testing
jest.mock('../notificationService', () => ({
  notificationService: {
    notifyEmergencyDonors: jest.fn().mockResolvedValue({
      success: true,
      notifiedDonors: 3,
      failedNotifications: 0,
      errors: []
    }),
    notifyBloodRequestCreated: jest.fn().mockResolvedValue({
      success: true,
      notifiedDonors: 2,
      failedNotifications: 0,
      errors: []
    })
  }
}));

describe('Emergency Request Integration Test', () => {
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
    
    // Clear the priority queue before each test
    priorityQueueService.clearQueue();
    jest.clearAllMocks();
  });

  describe('Complete Emergency Request Workflow', () => {
    it('should handle emergency request from creation to notification', async () => {
      // Step 1: Create seeker
      const seeker = await User.create({
        email: 'emergency-seeker@test.com',
        passwordHash: hashedPassword,
        firstName: 'Emergency',
        lastName: 'Seeker',
        role: 'seeker',
        location: {
          city: 'Emergency City',
          state: 'Emergency State',
          country: 'Test Country',
          coordinates: [-74.006, 40.7128] // New York coordinates
        }
      });

      await SeekerProfile.create({
        userId: seeker._id,
        preferences: {
          maxDistance: 50,
          emergencyNotifications: true,
          preferredContactMethod: 'both'
        }
      });

      // Step 2: Create compatible donors within 50km
      const donor1 = await User.create({
        email: 'donor1@test.com',
        passwordHash: hashedPassword,
        firstName: 'John',
        lastName: 'Donor',
        role: 'donor',
        location: {
          city: 'Nearby City',
          state: 'Test State',
          country: 'Test Country',
          coordinates: [-74.1, 40.7] // Close to New York
        }
      });

      const donor2 = await User.create({
        email: 'donor2@test.com',
        passwordHash: hashedPassword,
        firstName: 'Jane',
        lastName: 'Donor',
        role: 'donor',
        location: {
          city: 'Another City',
          state: 'Test State',
          country: 'Test Country',
          coordinates: [-73.9, 40.8] // Also close to New York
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
        bloodGroup: 'O-', // Universal donor
        isAvailable: true,
        trustScore: 90,
        medicalClearance: {
          isCleared: true,
          clearanceDate: new Date(),
          expiryDate: new Date(Date.now() + 365 * 24 * 60 * 60 * 1000)
        }
      });

      // Create seeker profiles for emergency notification preferences
      await SeekerProfile.create({
        userId: donor1._id,
        preferences: {
          maxDistance: 50,
          emergencyNotifications: true,
          preferredContactMethod: 'email'
        }
      });

      await SeekerProfile.create({
        userId: donor2._id,
        preferences: {
          maxDistance: 50,
          emergencyNotifications: true,
          preferredContactMethod: 'both'
        }
      });

      // Step 3: Create emergency blood request
      const emergencyRequestData = {
        seekerId: seeker._id,
        bloodGroup: 'O+' as any,
        urgencyLevel: 'emergency' as any,
        unitsNeeded: 2,
        location: {
          hospital: 'Emergency Hospital',
          address: '123 Emergency St',
          city: 'Emergency City',
          coordinates: [-74.006, 40.7128] as [number, number]
        },
        patientInfo: {
          age: 35,
          gender: 'male',
          condition: 'Emergency surgery'
        },
        description: 'Critical emergency blood needed for surgery'
      };

      const bloodRequest = await bloodRequestService.createBloodRequest(emergencyRequestData);

      // Step 4: Verify request was created correctly
      expect(bloodRequest).toBeDefined();
      expect(bloodRequest.urgencyLevel).toBe('emergency');
      expect(bloodRequest.status).toBe('active');
      expect(bloodRequest.bloodGroup).toBe('O+');
      expect(bloodRequest.unitsNeeded).toBe(2);

      // Step 5: Verify seeker profile was updated
      const updatedSeekerProfile = await SeekerProfile.findOne({ userId: seeker._id });
      expect(updatedSeekerProfile?.requestStats.totalRequests).toBe(1);

      // Step 6: Handle emergency request (this should trigger immediate notifications)
      const emergencyResult = await bloodRequestService.handleEmergencyRequest(bloodRequest._id);

      // Step 7: Verify emergency handling results
      expect(emergencyResult).toBeDefined();
      expect(emergencyResult.request._id.toString()).toBe(bloodRequest._id.toString());
      expect(emergencyResult.notificationResult.success).toBe(true);
      expect(emergencyResult.notificationResult.notifiedDonors).toBeGreaterThan(0);
      expect(emergencyResult.notificationResult.failedNotifications).toBe(0);
      expect(emergencyResult.notificationResult.errors).toHaveLength(0);

      // Step 8: Verify notification service was called correctly
      expect(notificationService.notifyEmergencyDonors).toHaveBeenCalledWith(
        expect.objectContaining({
          requestId: bloodRequest._id,
          bloodGroup: 'O+',
          urgencyLevel: 'emergency',
          location: expect.objectContaining({
            hospital: 'Emergency Hospital',
            address: '123 Emergency St',
            city: 'Emergency City',
            coordinates: [-74.006, 40.7128]
          }),
          unitsNeeded: 2,
          seekerName: 'Emergency Seeker',
          patientInfo: expect.objectContaining({
            age: 35,
            gender: 'male',
            condition: 'Emergency surgery'
          })
        })
      );

      // Step 9: Verify emergency requests can be retrieved
      const emergencyRequests = await bloodRequestService.getEmergencyRequests(
        [-74.006, 40.7128],
        50
      );

      expect(emergencyRequests).toBeDefined();
      expect(emergencyRequests.length).toBeGreaterThan(0);
      
      const foundRequest = emergencyRequests.find(
        req => req._id.toString() === bloodRequest._id.toString()
      );
      expect(foundRequest).toBeDefined();

      // Step 10: Test finding matching donors
      const matches = await bloodRequestService.findMatchingDonors(bloodRequest._id, 50);
      
      expect(matches).toBeDefined();
      expect(matches.request._id.toString()).toBe(bloodRequest._id.toString());
      expect(matches.matchedDonors.length).toBeGreaterThan(0);

      // Verify donors are ranked correctly
      const rankedDonors = matches.matchedDonors;
      expect(rankedDonors.every(donor => donor.distance <= 50)).toBe(true);
      expect(rankedDonors.every(donor => donor.compatibilityScore > 0)).toBe(true);
      expect(rankedDonors.every(donor => donor.trustScore >= 0)).toBe(true);

      // Step 11: Test contacting a donor
      if (rankedDonors.length > 0) {
        const topDonor = rankedDonors[0];
        const contactResult = await bloodRequestService.contactDonor(
          bloodRequest._id,
          topDonor.user._id
        );

        expect(contactResult).toBeDefined();
        expect(contactResult.matchedDonors.length).toBe(1);
        expect(contactResult.matchedDonors[0].donorId.toString()).toBe(topDonor.user._id.toString());
        expect(contactResult.matchedDonors[0].status).toBe('contacted');
      }
    });

    it('should prioritize emergency requests in queue processing', async () => {
      // Create seeker
      const seeker = await User.create({
        email: 'queue-seeker@test.com',
        passwordHash: hashedPassword,
        firstName: 'Queue',
        lastName: 'Seeker',
        role: 'seeker',
        location: {
          city: 'Queue City',
          state: 'Test State',
          country: 'Test Country',
          coordinates: [-74.006, 40.7128]
        }
      });

      await SeekerProfile.create({
        userId: seeker._id,
        preferences: {
          maxDistance: 50,
          emergencyNotifications: true,
          preferredContactMethod: 'both'
        }
      });

      // Create high priority request first
      const highPriorityRequest = await BloodRequest.create({
        seekerId: seeker._id,
        bloodGroup: 'A+',
        urgencyLevel: 'high',
        unitsNeeded: 1,
        location: {
          address: '123 High Priority St',
          city: 'Queue City',
          coordinates: [-74.006, 40.7128]
        },
        description: 'High priority blood needed'
      });

      // Add to queue
      await priorityQueueService.addToQueue(highPriorityRequest);

      // Create emergency request
      const emergencyRequest = await BloodRequest.create({
        seekerId: seeker._id,
        bloodGroup: 'O-',
        urgencyLevel: 'emergency',
        unitsNeeded: 2,
        location: {
          hospital: 'Emergency Hospital',
          address: '456 Emergency Ave',
          city: 'Queue City',
          coordinates: [-74.006, 40.7128]
        },
        description: 'Critical emergency blood needed'
      });

      // Add emergency request to queue (should be processed immediately)
      await priorityQueueService.addToQueue(emergencyRequest);

      // Also explicitly handle the emergency request to ensure notifications are sent
      await bloodRequestService.handleEmergencyRequest(emergencyRequest._id);

      // Check queue status
      const queueStatus = priorityQueueService.getQueueStatus();
      
      // Emergency request should be processed immediately and removed from queue
      // High priority request should remain in queue
      expect(queueStatus.queueLength).toBeGreaterThanOrEqual(1);
      expect(queueStatus.emergencyRequests).toBe(0); // Emergency processed immediately
      expect(queueStatus.highPriorityRequests).toBeGreaterThanOrEqual(1);

      // Verify emergency notification was called
      expect(notificationService.notifyEmergencyDonors).toHaveBeenCalled();
    });

    it('should handle multiple emergency requests simultaneously', async () => {
      // Create multiple seekers
      const seekers = [];
      for (let i = 0; i < 3; i++) {
        const seeker = await User.create({
          email: `multi-seeker-${i}@test.com`,
          passwordHash: hashedPassword,
          firstName: `Multi${i}`,
          lastName: 'Seeker',
          role: 'seeker',
          location: {
            city: 'Multi City',
            state: 'Test State',
            country: 'Test Country',
            coordinates: [-74.006 + (i * 0.01), 40.7128 + (i * 0.01)]
          }
        });

        await SeekerProfile.create({
          userId: seeker._id,
          preferences: {
            maxDistance: 50,
            emergencyNotifications: true,
            preferredContactMethod: 'both'
          }
        });

        seekers.push(seeker);
      }

      // Create multiple emergency requests
      const emergencyRequests: any[] = [];
      for (let i = 0; i < seekers.length; i++) {
        const request = await BloodRequest.create({
          seekerId: seekers[i]._id,
          bloodGroup: ['O+', 'A+', 'B+'][i],
          urgencyLevel: 'emergency',
          unitsNeeded: i + 1,
          location: {
            hospital: `Emergency Hospital ${i}`,
            address: `${123 + i} Emergency St`,
            city: 'Multi City',
            coordinates: [-74.006 + (i * 0.01), 40.7128 + (i * 0.01)]
          },
          description: `Emergency blood needed ${i}`
        });

        emergencyRequests.push(request);
      }

      // Process all emergency requests
      const results = await Promise.all(
        emergencyRequests.map(request => 
          bloodRequestService.handleEmergencyRequest(request._id)
        )
      );

      // Verify all requests were processed successfully
      expect(results).toHaveLength(3);
      results.forEach((result, index) => {
        expect(result.request._id.toString()).toBe(emergencyRequests[index]._id.toString());
        expect(result.notificationResult.success).toBe(true);
      });

      // Verify notification service was called for each request
      expect(notificationService.notifyEmergencyDonors).toHaveBeenCalledTimes(3);
    });
  });
});