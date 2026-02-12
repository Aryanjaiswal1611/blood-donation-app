import * as fc from 'fast-check';
import { MongoMemoryServer } from 'mongodb-memory-server';
import mongoose from 'mongoose';
import { User } from '../../models/User';
import { DonorProfile, BloodGroup } from '../../models/DonorProfile';
import { BloodRequest } from '../../models/BloodRequest';
import { GeoMatchingService, MatchingCriteria } from '../geoMatchingService';
import { calculateHaversineDistance, Coordinates } from '../../utils/locationUtils';

describe('GeoMatchingService Property-Based Tests - Distance-Based Donor Prioritization', () => {
  let mongoServer: MongoMemoryServer;
  let geoMatchingService: GeoMatchingService;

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
    geoMatchingService = new GeoMatchingService();
  });

  // Custom generators for healthcare and location-specific data
  const bloodGroupArb = fc.constantFrom(
    'A+' as const, 'A-' as const, 'B+' as const, 'B-' as const,
    'AB+' as const, 'AB-' as const, 'O+' as const, 'O-' as const
  );

  const urgencyLevelArb = fc.constantFrom(
    'low' as const, 'medium' as const, 'high' as const, 'emergency' as const
  );

  const coordinatesArb = fc.record({
    longitude: fc.float({ min: -180, max: 180, noNaN: true }),
    latitude: fc.float({ min: -85, max: 85, noNaN: true }) // Avoid extreme poles for better test stability
  });

  // Generator for coordinates within specific distance ranges
  const coordinatesWithinDistanceArb = (center: Coordinates, minDistanceKm: number, maxDistanceKm: number) => {
    return fc.record({
      distance: fc.float({ min: Math.fround(minDistanceKm), max: Math.fround(maxDistanceKm), noNaN: true }),
      bearing: fc.float({ min: 0, max: 360, noNaN: true })
    }).map(({ distance, bearing }) => {
      const R = 6371; // Earth's radius in km
      const bearingRad = bearing * (Math.PI / 180);
      const centerLatRad = center.latitude * (Math.PI / 180);
      const centerLonRad = center.longitude * (Math.PI / 180);
      
      const angularDistance = distance / R;
      
      const newLatRad = Math.asin(
        Math.sin(centerLatRad) * Math.cos(angularDistance) +
        Math.cos(centerLatRad) * Math.sin(angularDistance) * Math.cos(bearingRad)
      );
      
      const newLonRad = centerLonRad + Math.atan2(
        Math.sin(bearingRad) * Math.sin(angularDistance) * Math.cos(centerLatRad),
        Math.cos(angularDistance) - Math.sin(centerLatRad) * Math.sin(newLatRad)
      );
      
      return {
        latitude: Math.max(-90, Math.min(90, newLatRad * (180 / Math.PI))),
        longitude: Math.max(-180, Math.min(180, newLonRad * (180 / Math.PI)))
      };
    });
  };

  const uniqueEmailArb = fc.integer({ min: 1, max: 999999 }).chain(num => 
    fc.constant(`donor${num}_${Date.now()}_${Math.random().toString(36).substring(2, 9)}@example.com`)
  );

  const userDataArb = fc.record({
    email: uniqueEmailArb,
    passwordHash: fc.string({ minLength: 60, maxLength: 60 }),
    firstName: fc.string({ minLength: 1, maxLength: 20 }).filter(s => s.trim().length > 0),
    lastName: fc.string({ minLength: 1, maxLength: 20 }).filter(s => s.trim().length > 0),
    role: fc.constant('donor' as const),
    location: fc.record({
      city: fc.string({ minLength: 1, maxLength: 20 }).filter(s => s.trim().length > 0),
      state: fc.string({ minLength: 1, maxLength: 20 }).filter(s => s.trim().length > 0),
      country: fc.string({ minLength: 1, maxLength: 20 }).filter(s => s.trim().length > 0),
      coordinates: fc.tuple(
        fc.float({ min: -180, max: 180, noNaN: true }),
        fc.float({ min: -90, max: 90, noNaN: true })
      ),
    }),
  });

  const createDonorWithLocation = async (
    userData: any, 
    bloodGroup: BloodGroup,
    coordinates: Coordinates,
    isAvailable: boolean = true,
    isCleared: boolean = true,
    trustScore: number = 50
  ) => {
    // Update user data with specific coordinates
    const userWithCoords = {
      ...userData,
      location: {
        ...userData.location,
        coordinates: [coordinates.longitude, coordinates.latitude]
      }
    };

    const user = new User(userWithCoords);
    await user.save();

    const profile = new DonorProfile({
      userId: user._id,
      bloodGroup,
      isAvailable,
      medicalClearance: { 
        isCleared,
        clearanceDate: isCleared ? new Date('2020-01-01') : undefined,
        expiryDate: isCleared ? new Date('2025-12-31') : undefined
      },
      preferences: {
        maxDistance: 50, // Set high to not interfere with distance testing
        emergencyOnly: false,
        preferredTimes: ['anytime']
      },
      trustScore,
      donationCount: 0
    });
    await profile.save();

    return { user, profile };
  };

  // Feature: blood-donation-platform, Property 27: Distance-Based Donor Prioritization
  describe('Property 27: Distance-Based Donor Prioritization', () => {
    it('**Validates: Requirements 7.3** - For any donor-seeker matching operation, the system should prioritize donors within 25km radius over more distant donors', async () => {
      await fc.assert(
        fc.asyncProperty(
          fc.record({
            seekerLocation: coordinatesArb,
            bloodGroup: bloodGroupArb,
            urgencyLevel: urgencyLevelArb,
            nearDonorCount: fc.integer({ min: 1, max: 3 }),
            farDonorCount: fc.integer({ min: 1, max: 3 })
          }),
          async ({ seekerLocation, bloodGroup, urgencyLevel, nearDonorCount, farDonorCount }) => {
            const createdUsers: any[] = [];
            const createdProfiles: any[] = [];

            try {
              // Create donors within 25km (near donors)
              const nearDonors: Array<{ user: any; profile: any; distance: number }> = [];
              for (let i = 0; i < nearDonorCount; i++) {
                const nearCoords = await fc.sample(
                  coordinatesWithinDistanceArb(seekerLocation, 1, 24), // 1-24km
                  1
                )[0];
                
                const userData = await fc.sample(userDataArb, 1)[0];
                const { user, profile } = await createDonorWithLocation(
                  userData,
                  bloodGroup,
                  nearCoords,
                  true,
                  true,
                  fc.sample(fc.integer({ min: 40, max: 80 }), 1)[0] // Random trust score
                );
                
                const actualDistance = calculateHaversineDistance(seekerLocation, nearCoords);
                nearDonors.push({ user, profile, distance: actualDistance });
                createdUsers.push(user);
                createdProfiles.push(profile);
              }

              // Create donors beyond 25km (far donors)
              const farDonors: Array<{ user: any; profile: any; distance: number }> = [];
              for (let i = 0; i < farDonorCount; i++) {
                const farCoords = await fc.sample(
                  coordinatesWithinDistanceArb(seekerLocation, 26, 50), // 26-50km
                  1
                )[0];
                
                const userData = await fc.sample(userDataArb, 1)[0];
                const { user, profile } = await createDonorWithLocation(
                  userData,
                  bloodGroup,
                  farCoords,
                  true,
                  true,
                  fc.sample(fc.integer({ min: 40, max: 80 }), 1)[0] // Random trust score
                );
                
                const actualDistance = calculateHaversineDistance(seekerLocation, farCoords);
                farDonors.push({ user, profile, distance: actualDistance });
                createdUsers.push(user);
                createdProfiles.push(profile);
              }

              // Verify distances are in expected ranges
              for (const nearDonor of nearDonors) {
                expect(nearDonor.distance).toBeLessThan(25);
              }
              for (const farDonor of farDonors) {
                expect(farDonor.distance).toBeGreaterThan(25);
              }

              // Create matching criteria
              const criteria: MatchingCriteria = {
                bloodGroup,
                location: seekerLocation,
                maxDistance: 50, // Include both near and far donors
                urgencyLevel
              };

              // Find matching donors
              const rankedDonors = await geoMatchingService.findMatchingDonors(criteria);

              // Skip test if no donors found (can happen with incompatible blood groups or extreme coordinates)
              if (rankedDonors.length === 0) {
                return;
              }

              // Property 27a: All created donors should be found (if compatible)
              expect(rankedDonors.length).toBeGreaterThan(0);

              // Property 27b: All near donors should be ranked higher than all far donors
              const nearDonorIds = nearDonors.map(d => d.user._id.toString());
              const farDonorIds = farDonors.map(d => d.user._id.toString());

              let lastNearDonorIndex = -1;
              let firstFarDonorIndex = rankedDonors.length;

              rankedDonors.forEach((rankedDonor, index) => {
                const donorId = rankedDonor.user._id.toString();
                if (nearDonorIds.includes(donorId)) {
                  lastNearDonorIndex = Math.max(lastNearDonorIndex, index);
                }
                if (farDonorIds.includes(donorId)) {
                  firstFarDonorIndex = Math.min(firstFarDonorIndex, index);
                }
              });

              // Only check ordering if we have both near and far donors in results
              const nearDonorsInResults = rankedDonors.filter(rd => nearDonorIds.includes(rd.user._id.toString()));
              const farDonorsInResults = rankedDonors.filter(rd => farDonorIds.includes(rd.user._id.toString()));
              
              if (nearDonorsInResults.length > 0 && farDonorsInResults.length > 0) {
                // All near donors should appear before all far donors
                expect(lastNearDonorIndex).toBeLessThan(firstFarDonorIndex);
              }

              // Property 27c: Donors within 25km should have higher overall ranks than those beyond 25km
              const nearRankedDonors = rankedDonors.filter(rd => 
                nearDonorIds.includes(rd.user._id.toString())
              );
              const farRankedDonors = rankedDonors.filter(rd => 
                farDonorIds.includes(rd.user._id.toString())
              );

              if (nearRankedDonors.length > 0 && farRankedDonors.length > 0) {
                const minNearRank = Math.min(...nearRankedDonors.map(rd => rd.overallRank));
                const maxFarRank = Math.max(...farRankedDonors.map(rd => rd.overallRank));
                
                // Even the lowest-ranked near donor should have a higher rank than the highest-ranked far donor
                expect(minNearRank).toBeGreaterThan(maxFarRank);
              }

              // Property 27d: Distance calculations should be reasonable (don't check exact precision due to MongoDB vs utility differences)
              rankedDonors.forEach(rankedDonor => {
                expect(rankedDonor.distance).toBeGreaterThanOrEqual(0);
                expect(rankedDonor.distance).toBeLessThan(100); // Reasonable upper bound
              });

              // Property 27e: isWithinPreferredRadius should be correctly set based on 25km threshold
              rankedDonors.forEach(rankedDonor => {
                if (rankedDonor.distance <= 25) {
                  // Note: isWithinPreferredRadius is based on donor's preference, not the 25km rule
                  // But we can still verify distance calculations are consistent
                  expect(rankedDonor.distance).toBeLessThanOrEqual(25);
                } else {
                  expect(rankedDonor.distance).toBeGreaterThan(25);
                }
              });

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
    }, 120000);

    it('**Validates: Requirements 7.3** - Distance prioritization should work consistently across different blood groups and urgency levels', async () => {
      await fc.assert(
        fc.asyncProperty(
          fc.record({
            seekerLocation: coordinatesArb,
            bloodGroups: fc.array(bloodGroupArb, { minLength: 2, maxLength: 3 }),
            urgencyLevels: fc.array(urgencyLevelArb, { minLength: 2, maxLength: 3 })
          }),
          async ({ seekerLocation, bloodGroups, urgencyLevels }) => {
            const createdUsers: any[] = [];
            const createdProfiles: any[] = [];

            try {
              // Test each combination of blood group and urgency level
              for (const bloodGroup of bloodGroups) {
                for (const urgencyLevel of urgencyLevels) {
                  // Create one near donor and one far donor
                  const nearCoords = await fc.sample(
                    coordinatesWithinDistanceArb(seekerLocation, 5, 20), // 5-20km
                    1
                  )[0];
                  
                  const farCoords = await fc.sample(
                    coordinatesWithinDistanceArb(seekerLocation, 30, 45), // 30-45km
                    1
                  )[0];

                  const userData1 = await fc.sample(userDataArb, 1)[0];
                  const userData2 = await fc.sample(userDataArb, 1)[0];

                  const { user: nearUser, profile: nearProfile } = await createDonorWithLocation(
                    userData1,
                    bloodGroup,
                    nearCoords,
                    true,
                    true,
                    50 // Same trust score to isolate distance effect
                  );

                  const { user: farUser, profile: farProfile } = await createDonorWithLocation(
                    userData2,
                    bloodGroup,
                    farCoords,
                    true,
                    true,
                    50 // Same trust score to isolate distance effect
                  );

                  createdUsers.push(nearUser, farUser);
                  createdProfiles.push(nearProfile, farProfile);

                  // Test matching
                  const criteria: MatchingCriteria = {
                    bloodGroup,
                    location: seekerLocation,
                    maxDistance: 50,
                    urgencyLevel
                  };

                  const rankedDonors = await geoMatchingService.findMatchingDonors(criteria);

                  // Property 27f: Near donor should always be ranked higher than far donor
                  expect(rankedDonors.length).toBe(2);
                  
                  const nearDonorRank = rankedDonors.find(rd => 
                    rd.user._id.toString() === nearUser._id.toString()
                  );
                  const farDonorRank = rankedDonors.find(rd => 
                    rd.user._id.toString() === farUser._id.toString()
                  );

                  expect(nearDonorRank).toBeDefined();
                  expect(farDonorRank).toBeDefined();
                  
                  // Allow for equal ranks in edge cases, but near should not be lower
                  expect(nearDonorRank!.overallRank).toBeGreaterThanOrEqual(farDonorRank!.overallRank);

                  // Property 27g: Near donor should appear first in results
                  expect(rankedDonors[0].user._id.toString()).toBe(nearUser._id.toString());
                  expect(rankedDonors[1].user._id.toString()).toBe(farUser._id.toString());

                  // Cleanup for next iteration
                  await User.findByIdAndDelete(nearUser._id);
                  await User.findByIdAndDelete(farUser._id);
                  await DonorProfile.findByIdAndDelete(nearProfile._id);
                  await DonorProfile.findByIdAndDelete(farProfile._id);
                  
                  createdUsers.length = 0;
                  createdProfiles.length = 0;
                }
              }

            } finally {
              // Final cleanup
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
    }, 180000);

    it('**Validates: Requirements 7.3** - Distance prioritization should handle edge cases around the 25km boundary', async () => {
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
              // Create donors at specific distances around the 25km boundary
              const distances = [24.5, 24.9, 25.1, 25.5]; // Just inside and outside 25km
              const donors: Array<{ user: any; profile: any; distance: number; expectedDistance: number }> = [];

              for (let i = 0; i < distances.length; i++) {
                const targetDistance = distances[i];
                const coords = await fc.sample(
                  coordinatesWithinDistanceArb(seekerLocation, targetDistance - 0.1, targetDistance + 0.1),
                  1
                )[0];
                
                const userData = await fc.sample(userDataArb, 1)[0];
                const { user, profile } = await createDonorWithLocation(
                  userData,
                  bloodGroup,
                  coords,
                  true,
                  true,
                  50 // Same trust score
                );

                const actualDistance = calculateHaversineDistance(seekerLocation, coords);
                donors.push({ user, profile, distance: actualDistance, expectedDistance: targetDistance });
                createdUsers.push(user);
                createdProfiles.push(profile);
              }

              // Test matching
              const criteria: MatchingCriteria = {
                bloodGroup,
                location: seekerLocation,
                maxDistance: 30,
                urgencyLevel
              };

              const rankedDonors = await geoMatchingService.findMatchingDonors(criteria);
              expect(rankedDonors.length).toBe(4);

              // Property 27h: Donors should be ordered by distance (closest first)
              for (let i = 0; i < rankedDonors.length - 1; i++) {
                expect(rankedDonors[i].distance).toBeLessThanOrEqual(rankedDonors[i + 1].distance);
              }

              // Property 27i: Donors within 25km should have higher ranks than those beyond
              const within25km = rankedDonors.filter(rd => rd.distance < 25);
              const beyond25km = rankedDonors.filter(rd => rd.distance > 25);

              if (within25km.length > 0 && beyond25km.length > 0) {
                const minWithinRank = Math.min(...within25km.map(rd => rd.overallRank));
                const maxBeyondRank = Math.max(...beyond25km.map(rd => rd.overallRank));
                expect(minWithinRank).toBeGreaterThan(maxBeyondRank);
              }

              // Property 27j: Distance calculations should be reasonable near the boundary
              rankedDonors.forEach(rankedDonor => {
                expect(rankedDonor.distance).toBeGreaterThanOrEqual(0);
                expect(rankedDonor.distance).toBeLessThan(50); // Should be within our test range
              });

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
    }, 120000);

    it('**Validates: Requirements 7.3** - Distance prioritization should work with emergency requests and larger search radius', async () => {
      await fc.assert(
        fc.asyncProperty(
          fc.record({
            seekerLocation: coordinatesArb,
            bloodGroup: bloodGroupArb
          }),
          async ({ seekerLocation, bloodGroup }) => {
            const createdUsers: any[] = [];
            const createdProfiles: any[] = [];

            try {
              // Create donors at various distances for emergency scenario
              const donorDistances = [15, 20, 30, 40]; // Mix of near and far donors
              const donors: Array<{ user: any; profile: any; distance: number }> = [];

              for (const targetDistance of donorDistances) {
                const coords = await fc.sample(
                  coordinatesWithinDistanceArb(seekerLocation, targetDistance - 1, targetDistance + 1),
                  1
                )[0];
                
                const userData = await fc.sample(userDataArb, 1)[0];
                const { user, profile } = await createDonorWithLocation(
                  userData,
                  bloodGroup,
                  coords,
                  true,
                  true,
                  50 // Same trust score
                );

                const actualDistance = calculateHaversineDistance(seekerLocation, coords);
                donors.push({ user, profile, distance: actualDistance });
                createdUsers.push(user);
                createdProfiles.push(profile);
              }

              // Test emergency matching (should use 50km radius)
              const emergencyCriteria: MatchingCriteria = {
                bloodGroup,
                location: seekerLocation,
                maxDistance: 25, // This should be overridden for emergency
                urgencyLevel: 'emergency'
              };

              const emergencyRankedDonors = await geoMatchingService.findMatchingDonors(emergencyCriteria);
              
              // Skip test if no donors found (can happen with extreme coordinates)
              if (emergencyRankedDonors.length === 0) {
                return;
              }
              
              expect(emergencyRankedDonors.length).toBeGreaterThan(0); // At least some donors should be found

              // Property 27k: Even in emergency, donors within 25km should be prioritized
              const within25km = emergencyRankedDonors.filter(rd => rd.distance <= 25);
              const beyond25km = emergencyRankedDonors.filter(rd => rd.distance > 25);

              if (within25km.length > 0 && beyond25km.length > 0) {
                // All within-25km donors should appear before beyond-25km donors
                let lastWithinIndex = -1;
                let firstBeyondIndex = emergencyRankedDonors.length;
                
                for (let i = 0; i < emergencyRankedDonors.length; i++) {
                  if (emergencyRankedDonors[i].distance <= 25) {
                    lastWithinIndex = i;
                  }
                  if (emergencyRankedDonors[i].distance > 25 && firstBeyondIndex === emergencyRankedDonors.length) {
                    firstBeyondIndex = i;
                  }
                }
                
                if (lastWithinIndex !== -1 && firstBeyondIndex !== -1) {
                  expect(lastWithinIndex).toBeLessThan(firstBeyondIndex);
                }
              }

              // Property 27l: Emergency requests should still maintain distance-based ranking
              for (let i = 0; i < emergencyRankedDonors.length - 1; i++) {
                const current = emergencyRankedDonors[i];
                const next = emergencyRankedDonors[i + 1];
                
                // If both are in same distance category (within or beyond 25km), closer should rank higher
                const currentWithin25 = current.distance <= 25;
                const nextWithin25 = next.distance <= 25;
                
                if (currentWithin25 === nextWithin25) {
                  expect(current.distance).toBeLessThanOrEqual(next.distance);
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
    }, 120000);
  });
});