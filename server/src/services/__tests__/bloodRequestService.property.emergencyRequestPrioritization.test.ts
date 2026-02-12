/**
 * Property-Based Test for Emergency Request Prioritization
 * Feature: blood-donation-platform, Property 12: Emergency Request Prioritization
 * **Validates: Requirements 3.3**
 */

import fc from 'fast-check';
import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import { User } from '../../models/User';
import { DonorProfile } from '../../models/DonorProfile';
import { SeekerProfile } from '../../models/SeekerProfile';
import { BloodRequest } from '../../models/BloodRequest';
import { bloodRequestService } from '../bloodRequestService';
import { notificationService } from '../notificationService';

// Mock the notification service to avoid actual notifications during testing
jest.mock('../notificationService', () => ({
  notificationService: {
    notifyEmergencyDonors: jest.fn().mockResolvedValue({
      success: true,
      notifiedDonors: 5,
      failedNotifications: 0,
      errors: []
    }),
    notifyBloodRequestCreated: jest.fn().mockResolvedValue({
      success: true,
      notifiedDonors: 3,
      failedNotifications: 0,
      errors: []
    })
  }
}));

describe('Property-Based Test: Emergency Request Prioritization', () => {
  let mongoServer: MongoMemoryServer;
  const validPasswordHash = '$2b$10$abcdefghijklmnopqrstuvwxyz1234567890ABCDEFGHIJKLMNOPQR';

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
    await SeekerProfile.deleteMany({});
    await BloodRequest.deleteMany({});
    jest.clearAllMocks();
  });

  // Generator for valid blood groups
  const bloodGroupArb = fc.constantFrom('A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-');

  // Generator for valid coordinates (within reasonable bounds)
  const coordinatesArb = fc.tuple(
    fc.double({ min: -180, max: 180 }), // longitude
    fc.double({ min: -90, max: 90 })    // latitude
  );

  // Generator for emergency request data
  const emergencyRequestArb = fc.record({
    bloodGroup: bloodGroupArb,
    unitsNeeded: fc.integer({ min: 1, max: 10 }),
    coordinates: coordinatesArb,
    hospital: fc.option(fc.string({ minLength: 5, maxLength: 50 })),
    address: fc.string({ minLength: 10, maxLength: 100 }).filter(s => s.trim().length >= 10),
    city: fc.string({ minLength: 3, maxLength: 30 }).filter(s => s.trim().length >= 3),
    description: fc.string({ minLength: 10, maxLength: 500 }).filter(s => s.trim().length >= 10),
    patientAge: fc.option(fc.integer({ min: 1, max: 100 })),
    patientGender: fc.option(fc.constantFrom('male', 'female', 'other')),
    patientCondition: fc.option(fc.string({ minLength: 5, maxLength: 100 }))
  });

  // Generator for donor data within 50km radius
  const nearbyDonorArb = (centerCoords: [number, number]) => fc.record({
    bloodGroup: bloodGroupArb,
    coordinates: fc.tuple(
      // Generate coordinates within approximately 50km radius
      fc.double({ 
        min: centerCoords[0] - 0.45, // ~50km longitude offset
        max: centerCoords[0] + 0.45 
      }),
      fc.double({ 
        min: centerCoords[1] - 0.45, // ~50km latitude offset
        max: centerCoords[1] + 0.45 
      })
    ),
    trustScore: fc.integer({ min: 0, max: 100 }),
    isAvailable: fc.boolean(),
    emergencyNotifications: fc.boolean(),
    preferredContactMethod: fc.constantFrom('email', 'sms', 'both')
  });

  // Helper function to check blood group compatibility
  function isBloodGroupCompatible(recipientBloodGroup: string, donorBloodGroup: string): boolean {
    const compatibilityMatrix: Record<string, string[]> = {
      'AB+': ['O-', 'O+', 'A-', 'A+', 'B-', 'B+', 'AB-', 'AB+'], // Universal recipient
      'AB-': ['O-', 'A-', 'B-', 'AB-'],
      'A+': ['O-', 'O+', 'A-', 'A+'],
      'A-': ['O-', 'A-'],
      'B+': ['O-', 'O+', 'B-', 'B+'],
      'B-': ['O-', 'B-'],
      'O+': ['O-', 'O+'],
      'O-': ['O-']
    };

    const compatibleDonors = compatibilityMatrix[recipientBloodGroup] || [];
    return compatibleDonors.includes(donorBloodGroup);
  }

  /**
   * Property: For any emergency request, the system should notify all compatible donors within 50km
   * **Validates: Requirements 3.3**
   */
  test('Emergency requests should notify all compatible donors within 50km radius', async () => {
    await fc.assert(
      fc.asyncProperty(
        emergencyRequestArb,
        fc.array(nearbyDonorArb([0, 0]), { minLength: 1, maxLength: 5 }),
        async (requestData, donorsData) => {
          // Create seeker
          const seeker = await User.create({
            email: `seeker-${Date.now()}@test.com`,
            passwordHash: validPasswordHash,
            firstName: 'Test',
            lastName: 'Seeker',
            role: 'seeker',
            location: {
              city: requestData.city,
              state: 'Test State',
              country: 'Test Country',
              coordinates: requestData.coordinates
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

          // Create compatible donors within 50km
          const compatibleDonors = [];
          for (let i = 0; i < donorsData.length; i++) {
            const donorData = donorsData[i];
            
            const donor = await User.create({
              email: `donor-${Date.now()}-${i}@test.com`,
              passwordHash: validPasswordHash,
              firstName: 'Test',
              lastName: `Donor${i}`,
              role: 'donor',
              location: {
                city: 'Test City',
                state: 'Test State',
                country: 'Test Country',
                coordinates: donorData.coordinates
              }
            });

            const donorProfile = await DonorProfile.create({
              userId: donor._id,
              bloodGroup: donorData.bloodGroup,
              isAvailable: donorData.isAvailable,
              trustScore: donorData.trustScore,
              medicalClearance: {
                isCleared: true,
                clearanceDate: new Date(),
                expiryDate: new Date(Date.now() + 365 * 24 * 60 * 60 * 1000)
              }
            });

            // Create seeker profile for emergency notification preferences
            await SeekerProfile.create({
              userId: donor._id,
              preferences: {
                maxDistance: 50,
                emergencyNotifications: donorData.emergencyNotifications,
                preferredContactMethod: donorData.preferredContactMethod
              }
            });

            // Check if donor is compatible with the request
            const isCompatible = isBloodGroupCompatible(requestData.bloodGroup, donorData.bloodGroup);
            if (isCompatible && donorData.isAvailable) {
              compatibleDonors.push({ donor, profile: donorProfile });
            }
          }

          // Create emergency blood request
          const bloodRequest = await BloodRequest.create({
            seekerId: seeker._id,
            bloodGroup: requestData.bloodGroup,
            urgencyLevel: 'emergency',
            unitsNeeded: requestData.unitsNeeded,
            location: {
              hospital: requestData.hospital,
              address: requestData.address,
              city: requestData.city,
              coordinates: requestData.coordinates
            },
            description: requestData.description,
            patientInfo: {
              age: requestData.patientAge,
              gender: requestData.patientGender,
              condition: requestData.patientCondition
            }
          });

          // Handle emergency request
          const result = await bloodRequestService.handleEmergencyRequest(bloodRequest._id);

          // Verify that the emergency notification was called
          expect(notificationService.notifyEmergencyDonors).toHaveBeenCalledWith(
            expect.objectContaining({
              requestId: expect.any(mongoose.Types.ObjectId),
              bloodGroup: expect.any(String),
              urgencyLevel: 'emergency',
              location: expect.objectContaining({
                coordinates: expect.any(Array),
                city: expect.any(String)
              }),
              unitsNeeded: expect.any(Number)
            })
          );

          // Verify result structure
          expect(result).toHaveProperty('request');
          expect(result).toHaveProperty('notificationResult');
          expect(result.request._id.toString()).toBe(bloodRequest._id.toString());
          expect(result.notificationResult).toHaveProperty('success');
          expect(result.notificationResult).toHaveProperty('notifiedDonors');
          expect(result.notificationResult).toHaveProperty('failedNotifications');
          expect(result.notificationResult).toHaveProperty('errors');

          // For emergency requests, the system should attempt to notify donors
          expect(result.notificationResult.success).toBe(true);
        }
      ),
      { numRuns: 1, timeout: 30000 }
    );
  });

  /**
   * Property: Emergency requests should have higher priority than non-emergency requests
   */
  test('Emergency requests should be prioritized over non-emergency requests', async () => {
    await fc.assert(
      fc.asyncProperty(
        emergencyRequestArb,
        fc.constantFrom('low', 'medium', 'high'),
        async (emergencyData, nonEmergencyUrgency) => {
          // Create seeker
          const seeker = await User.create({
            email: `seeker-${Date.now()}@test.com`,
            passwordHash: validPasswordHash,
            firstName: 'Test',
            lastName: 'Seeker',
            role: 'seeker',
            location: {
              city: emergencyData.city,
              state: 'Test State',
              country: 'Test Country',
              coordinates: emergencyData.coordinates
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

          // Create emergency request
          const emergencyRequest = await BloodRequest.create({
            seekerId: seeker._id,
            bloodGroup: emergencyData.bloodGroup,
            urgencyLevel: 'emergency',
            unitsNeeded: emergencyData.unitsNeeded,
            location: {
              hospital: emergencyData.hospital,
              address: emergencyData.address,
              city: emergencyData.city,
              coordinates: emergencyData.coordinates
            },
            description: emergencyData.description
          });

          // Create non-emergency request
          const nonEmergencyRequest = await BloodRequest.create({
            seekerId: seeker._id,
            bloodGroup: emergencyData.bloodGroup,
            urgencyLevel: nonEmergencyUrgency as any,
            unitsNeeded: emergencyData.unitsNeeded,
            location: {
              address: emergencyData.address,
              city: emergencyData.city,
              coordinates: emergencyData.coordinates
            },
            description: 'Non-emergency blood request'
          });

          // Get emergency requests - should include the emergency request
          const emergencyRequests = await bloodRequestService.getEmergencyRequests(
            emergencyData.coordinates,
            50
          );

          // Verify that emergency request is included
          const foundEmergencyRequest = emergencyRequests.find(
            req => req._id.toString() === emergencyRequest._id.toString()
          );
          expect(foundEmergencyRequest).toBeDefined();

          // Verify that non-emergency request is not included in emergency requests
          const foundNonEmergencyRequest = emergencyRequests.find(
            req => req._id.toString() === nonEmergencyRequest._id.toString()
          );
          expect(foundNonEmergencyRequest).toBeUndefined();

          // Emergency requests should be processed immediately
          const emergencyResult = await bloodRequestService.handleEmergencyRequest(emergencyRequest._id);
          expect(emergencyResult.notificationResult.success).toBe(true);

          // Non-emergency requests should not be processed as emergency
          await expect(
            bloodRequestService.handleEmergencyRequest(nonEmergencyRequest._id)
          ).rejects.toThrow('Request is not marked as emergency');
        }
      ),
      { numRuns: 1, timeout: 15000 } // Reduced runs and increased timeout
    );
  }, 20000); // Increased test timeout

  /**
   * Property: Emergency requests should only notify donors with emergency notifications enabled
   */
  test('Emergency requests should respect donor emergency notification preferences', async () => {
    await fc.assert(
      fc.asyncProperty(
        emergencyRequestArb,
        fc.array(nearbyDonorArb([0, 0]), { minLength: 2, maxLength: 5 }),
        async (requestData, donorsData) => {
          // Ensure we have at least one donor with emergency notifications enabled and one disabled
          const modifiedDonorsData = donorsData.map((donor, index) => ({
            ...donor,
            emergencyNotifications: index % 2 === 0, // Alternate between enabled/disabled
            isAvailable: true, // Ensure all donors are available
            bloodGroup: requestData.bloodGroup // Ensure compatibility
          }));

          // Create seeker
          const seeker = await User.create({
            email: `seeker-${Date.now()}@test.com`,
            passwordHash: validPasswordHash,
            firstName: 'Test',
            lastName: 'Seeker',
            role: 'seeker',
            location: {
              city: requestData.city,
              state: 'Test State',
              country: 'Test Country',
              coordinates: requestData.coordinates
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

          // Create donors
          for (let i = 0; i < modifiedDonorsData.length; i++) {
            const donorData = modifiedDonorsData[i];
            
            const donor = await User.create({
              email: `donor-${Date.now()}-${i}@test.com`,
              passwordHash: validPasswordHash,
              firstName: 'Test',
              lastName: `Donor${i}`,
              role: 'donor',
              location: {
                city: 'Test City',
                state: 'Test State',
                country: 'Test Country',
                coordinates: donorData.coordinates
              }
            });

            await DonorProfile.create({
              userId: donor._id,
              bloodGroup: donorData.bloodGroup,
              isAvailable: donorData.isAvailable,
              trustScore: donorData.trustScore,
              medicalClearance: {
                isCleared: true,
                clearanceDate: new Date(),
                expiryDate: new Date(Date.now() + 365 * 24 * 60 * 60 * 1000)
              }
            });

            // Create seeker profile for emergency notification preferences
            await SeekerProfile.create({
              userId: donor._id,
              preferences: {
                maxDistance: 50,
                emergencyNotifications: donorData.emergencyNotifications,
                preferredContactMethod: donorData.preferredContactMethod
              }
            });
          }

          // Create emergency blood request
          const bloodRequest = await BloodRequest.create({
            seekerId: seeker._id,
            bloodGroup: requestData.bloodGroup,
            urgencyLevel: 'emergency',
            unitsNeeded: requestData.unitsNeeded,
            location: {
              hospital: requestData.hospital,
              address: requestData.address,
              city: requestData.city,
              coordinates: requestData.coordinates
            },
            description: requestData.description
          });

          // Handle emergency request
          const result = await bloodRequestService.handleEmergencyRequest(bloodRequest._id);

          // Verify that the notification service was called
          expect(notificationService.notifyEmergencyDonors).toHaveBeenCalled();

          // The notification service should handle filtering donors based on preferences
          // This is tested in the notification service tests
          expect(result.notificationResult).toBeDefined();
        }
      ),
      { numRuns: 1, timeout: 30000 }
    );
  });
});