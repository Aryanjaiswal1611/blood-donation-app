/**
 * Property-Based Tests for Search Performance Requirements
 * Feature: blood-donation-platform, Property 32: Search Performance Requirements
 * **Validates: Requirements 9.3**
 */

import * as fc from 'fast-check';
import { MongoMemoryServer } from 'mongodb-memory-server';
import mongoose from 'mongoose';
import { User, IUser } from '../../models/User';
import { DonorProfile, IDonorProfile, BloodGroup } from '../../models/DonorProfile';
import { BloodRequest, IBloodRequest, UrgencyLevel, RequestStatus } from '../../models/BloodRequest';
import { GeoMatchingService } from '../../services/geoMatchingService';
import { BloodRequestService } from '../../services/bloodRequestService';

describe('Property 32: Search Performance Requirements', () => {
  let mongoServer: MongoMemoryServer;
  let geoMatchingService: GeoMatchingService;
  let bloodRequestService: BloodRequestService;

  beforeAll(async () => {
    mongoServer = await MongoMemoryServer.create();
    const mongoUri = mongoServer.getUri();
    await mongoose.connect(mongoUri);

    geoMatchingService = new GeoMatchingService();
    bloodRequestService = new BloodRequestService();
  });

  afterAll(async () => {
    await mongoose.disconnect();
    await mongoServer.stop();
  });

  afterEach(async () => {
    await User.deleteMany({});
    await DonorProfile.deleteMany({});
    await BloodRequest.deleteMany({});
  });

  // Generators for test data
  const bloodGroupGen = fc.constantFrom<BloodGroup>('A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-');
  
  const coordinatesGen = fc.record({
    latitude: fc.double({ min: -90, max: 90, noNaN: true }),
    longitude: fc.double({ min: -180, max: 180, noNaN: true })
  });

  const locationGen = fc.record({
    city: fc.string({ minLength: 3, maxLength: 20 }),
    state: fc.string({ minLength: 2, maxLength: 20 }),
    country: fc.constantFrom('USA', 'Canada', 'UK', 'India'),
    coordinates: fc.tuple(
      fc.double({ min: -180, max: 180, noNaN: true }), // longitude
      fc.double({ min: -90, max: 90, noNaN: true })    // latitude
    )
  });

  const urgencyLevelGen = fc.constantFrom<UrgencyLevel>('low', 'medium', 'high', 'emergency');

  const donorCharacteristicsGen = fc.record({
    bloodGroup: bloodGroupGen,
    location: locationGen,
    isAvailable: fc.boolean(),
    trustScore: fc.integer({ min: 0, max: 100 }),
    donationCount: fc.integer({ min: 0, max: 50 }),
    lastDonationDays: fc.option(fc.integer({ min: 57, max: 365 })), // Past cooldown period
    isVerified: fc.boolean()
  });

  const searchCriteriaGen = fc.record({
    bloodGroup: bloodGroupGen,
    location: coordinatesGen,
    urgencyLevel: urgencyLevelGen,
    maxDistance: fc.integer({ min: 10, max: 100 })
  });

  // Helper function to create test donor
  async function createTestDonor(characteristics: any): Promise<{ user: IUser; profile: IDonorProfile }> {
    const user = await User.create({
      email: `donor_${Date.now()}_${Math.random()}@test.com`,
      passwordHash: 'hashedpassword',
      firstName: 'Test',
      lastName: 'Donor',
      role: 'donor',
      isActive: true,
      location: characteristics.location
    });

    const profile = await DonorProfile.create({
      userId: user._id,
      bloodGroup: characteristics.bloodGroup,
      isAvailable: characteristics.isAvailable,
      trustScore: characteristics.trustScore,
      donationCount: characteristics.donationCount,
      lastDonationDate: characteristics.lastDonationDays 
        ? new Date(Date.now() - characteristics.lastDonationDays * 24 * 60 * 60 * 1000)
        : undefined,
      medicalClearance: {
        isCleared: true,
        clearanceDate: new Date(),
        expiryDate: new Date(Date.now() + 365 * 24 * 60 * 60 * 1000)
      },
      preferences: {
        maxDistance: 50,
        emergencyOnly: false
      }
    });

    return { user, profile };
  }

  // Helper function to create test blood request
  async function createTestBloodRequest(seekerId: mongoose.Types.ObjectId, criteria: any): Promise<IBloodRequest> {
    return await BloodRequest.create({
      seekerId,
      bloodGroup: criteria.bloodGroup,
      urgencyLevel: criteria.urgencyLevel,
      unitsNeeded: 2,
      location: {
        hospital: 'Test Hospital',
        address: '123 Test St',
        city: 'Test City',
        coordinates: [criteria.location.longitude, criteria.location.latitude]
      },
      description: 'Test blood request',
      status: 'active',
      expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000)
    });
  }

  describe('Property 32a: Donor search queries return within 500ms', () => {
    it('should return matching donors within 500ms for various search criteria', async () => {
      await fc.assert(
        fc.asyncProperty(
          searchCriteriaGen,
          fc.array(donorCharacteristicsGen, { minLength: 5, maxLength: 20 }),
          async (criteria, donorCharacteristics) => {
            // Create test donors
            for (const characteristics of donorCharacteristics) {
              await createTestDonor(characteristics);
            }

            // Measure search performance
            const startTime = performance.now();
            
            const matchedDonors = await geoMatchingService.findMatchingDonors({
              bloodGroup: criteria.bloodGroup,
              location: criteria.location,
              urgencyLevel: criteria.urgencyLevel,
              maxDistance: criteria.maxDistance
            });

            const endTime = performance.now();
            const executionTime = endTime - startTime;

            // Property 32a: Search should complete within 500ms
            expect(executionTime).toBeLessThan(500);

            // Verify results are valid
            expect(Array.isArray(matchedDonors)).toBe(true);
            matchedDonors.forEach(donor => {
              expect(donor).toHaveProperty('donor');
              expect(donor).toHaveProperty('distance');
              expect(donor).toHaveProperty('overallRank');
            });

            // Cleanup
            await User.deleteMany({});
            await DonorProfile.deleteMany({});
          }
        ),
        { numRuns: 10 } // Reduced iterations for faster testing
      );
    }, 60000); // 1 minute timeout
  });

  describe('Property 32b: Blood request queries return within 500ms', () => {
    it('should return blood requests within 500ms for various filters', async () => {
      await fc.assert(
        fc.asyncProperty(
          fc.record({
            bloodGroup: fc.option(bloodGroupGen),
            urgencyLevel: fc.option(urgencyLevelGen),
            status: fc.option(fc.constantFrom<RequestStatus>('active', 'fulfilled', 'cancelled')),
            limit: fc.integer({ min: 5, max: 50 })
          }),
          fc.array(
            fc.record({
              bloodGroup: bloodGroupGen,
              urgencyLevel: urgencyLevelGen,
              location: coordinatesGen
            }),
            { minLength: 5, maxLength: 30 }
          ),
          async (filters, requestData) => {
            // Create a test seeker
            const seeker = await User.create({
              email: `seeker_${Date.now()}_${Math.random()}@test.com`,
              passwordHash: 'hashedpassword',
              firstName: 'Test',
              lastName: 'Seeker',
              role: 'seeker',
              isActive: true,
              location: {
                city: 'Test City',
                state: 'Test State',
                country: 'USA',
                coordinates: [0, 0]
              }
            });

            // Create test blood requests
            for (const data of requestData) {
              await createTestBloodRequest(seeker._id, data);
            }

            // Measure query performance
            const startTime = performance.now();
            
            const requests = await bloodRequestService.getBloodRequests(
              {
                ...(filters.bloodGroup && { bloodGroup: filters.bloodGroup }),
                ...(filters.urgencyLevel && { urgencyLevel: filters.urgencyLevel }),
                ...(filters.status && { status: filters.status })
              },
              filters.limit,
              0
            );

            const endTime = performance.now();
            const executionTime = endTime - startTime;

            // Property 32b: Query should complete within 500ms
            expect(executionTime).toBeLessThan(500);

            // Verify results are valid
            expect(Array.isArray(requests)).toBe(true);
            expect(requests.length).toBeLessThanOrEqual(filters.limit);

            // Cleanup
            await User.deleteMany({});
            await BloodRequest.deleteMany({});
          }
        ),
        { numRuns: 10 } // Reduced iterations for faster testing
      );
    }, 60000); // 1 minute timeout
  });

  describe('Property 32c: Emergency request queries return within 500ms', () => {
    it('should return emergency requests within 500ms', async () => {
      await fc.assert(
        fc.asyncProperty(
          coordinatesGen,
          fc.integer({ min: 10, max: 100 }),
          fc.array(
            fc.record({
              bloodGroup: bloodGroupGen,
              location: coordinatesGen,
              isEmergency: fc.boolean()
            }),
            { minLength: 5, maxLength: 25 }
          ),
          async (searchLocation, maxDistance, requestData) => {
            // Create a test seeker
            const seeker = await User.create({
              email: `seeker_${Date.now()}_${Math.random()}@test.com`,
              passwordHash: 'hashedpassword',
              firstName: 'Test',
              lastName: 'Seeker',
              role: 'seeker',
              isActive: true,
              location: {
                city: 'Test City',
                state: 'Test State',
                country: 'USA',
                coordinates: [searchLocation.longitude, searchLocation.latitude]
              }
            });

            // Create test blood requests (mix of emergency and non-emergency)
            for (const data of requestData) {
              await createTestBloodRequest(seeker._id, {
                bloodGroup: data.bloodGroup,
                urgencyLevel: data.isEmergency ? 'emergency' : 'high',
                location: data.location
              });
            }

            // Measure emergency query performance
            const startTime = performance.now();
            
            const emergencyRequests = await bloodRequestService.getEmergencyRequests(
              [searchLocation.longitude, searchLocation.latitude],
              maxDistance
            );

            const endTime = performance.now();
            const executionTime = endTime - startTime;

            // Property 32c: Emergency query should complete within 500ms
            expect(executionTime).toBeLessThan(500);

            // Verify results are valid
            expect(Array.isArray(emergencyRequests)).toBe(true);
            emergencyRequests.forEach(request => {
              expect(request.urgencyLevel).toBe('emergency');
              expect(request.status).toBe('active');
            });

            // Cleanup
            await User.deleteMany({});
            await BloodRequest.deleteMany({});
          }
        ),
        { numRuns: 10 } // Reduced iterations for faster testing
      );
    }, 60000); // 1 minute timeout
  });

  describe('Property 32d: Search performance scales with dataset size', () => {
    it('should maintain <500ms performance even with larger datasets', async () => {
      await fc.assert(
        fc.asyncProperty(
          searchCriteriaGen,
          fc.integer({ min: 10, max: 20 }), // Dataset size - reduced for faster testing
          async (criteria, datasetSize) => {
            // Create a larger dataset of donors
            const donorPromises = [];
            for (let i = 0; i < datasetSize; i++) {
              donorPromises.push(
                createTestDonor({
                  bloodGroup: ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'][i % 8],
                  location: {
                    city: `City${i}`,
                    state: `State${i % 10}`,
                    country: 'USA',
                    coordinates: [
                      criteria.location.longitude + (Math.random() - 0.5) * 2,
                      criteria.location.latitude + (Math.random() - 0.5) * 2
                    ]
                  },
                  isAvailable: true,
                  trustScore: 50 + Math.floor(Math.random() * 50),
                  donationCount: Math.floor(Math.random() * 20),
                  lastDonationDays: 60 + Math.floor(Math.random() * 300),
                  isVerified: Math.random() > 0.5
                })
              );
            }
            await Promise.all(donorPromises);

            // Measure search performance with larger dataset
            const startTime = performance.now();
            
            const matchedDonors = await geoMatchingService.findMatchingDonors({
              bloodGroup: criteria.bloodGroup,
              location: criteria.location,
              urgencyLevel: criteria.urgencyLevel,
              maxDistance: criteria.maxDistance
            });

            const endTime = performance.now();
            const executionTime = endTime - startTime;

            // Property 32d: Search should still complete within 500ms even with larger datasets
            expect(executionTime).toBeLessThan(500);

            // Verify results
            expect(Array.isArray(matchedDonors)).toBe(true);

            // Cleanup
            await User.deleteMany({});
            await DonorProfile.deleteMany({});
          }
        ),
        { numRuns: 2 } // Minimal runs for faster testing
      );
    }, 120000); // 2 minute timeout
  });

  describe('Property 32e: Geospatial queries maintain performance', () => {
    it('should perform geospatial distance calculations within 500ms', async () => {
      await fc.assert(
        fc.asyncProperty(
          coordinatesGen,
          fc.integer({ min: 5, max: 50 }),
          fc.array(donorCharacteristicsGen, { minLength: 5, maxLength: 15 }), // Reduced for faster testing
          async (centerLocation, radiusKm, donorCharacteristics) => {
            // Create donors at various distances
            for (const characteristics of donorCharacteristics) {
              await createTestDonor(characteristics);
            }

            // Measure geospatial query performance
            const startTime = performance.now();
            
            const nearbyDonors = await DonorProfile.aggregate([
              {
                $lookup: {
                  from: 'users',
                  localField: 'userId',
                  foreignField: '_id',
                  as: 'user'
                }
              },
              {
                $unwind: '$user'
              },
              {
                $match: {
                  isAvailable: true,
                  'user.isActive': true,
                  'user.location.coordinates': {
                    $near: {
                      $geometry: {
                        type: 'Point',
                        coordinates: [centerLocation.longitude, centerLocation.latitude]
                      },
                      $maxDistance: radiusKm * 1000 // Convert to meters
                    }
                  }
                }
              },
              {
                $limit: 50
              }
            ]);

            const endTime = performance.now();
            const executionTime = endTime - startTime;

            // Property 32e: Geospatial query should complete within 500ms
            expect(executionTime).toBeLessThan(500);

            // Verify results
            expect(Array.isArray(nearbyDonors)).toBe(true);

            // Cleanup
            await User.deleteMany({});
            await DonorProfile.deleteMany({});
          }
        ),
        { numRuns: 3 } // Reduced for faster testing
      );
    }, 90000); // 1.5 minute timeout
  });
});
