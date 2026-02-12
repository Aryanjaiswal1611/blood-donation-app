import fc from 'fast-check';
import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import { seekerProfileService } from '../seekerProfileService';
import { SeekerProfile } from '../../models/SeekerProfile';
import { BloodRequest } from '../../models/BloodRequest';
import { User } from '../../models/User';
import { BloodGroup } from '../../models/DonorProfile';

// Feature: blood-donation-platform, Property 15: Real-time Status Tracking

// Helper function to create a valid bcrypt hash for testing
const VALID_BCRYPT_HASH = '$2b$10$yc3YtOEPrDtyw1vPqJRvIOGTIIr8EjfRKrbY/PUNF7x4xEoJS.J5C'; // Valid 60-char bcrypt hash for 'password'

describe('SeekerProfileService Property Tests - Real-time Status Tracking', () => {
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

  /**
   * Property 15: Real-time Status Tracking
   * For any blood request, seekers should be able to track status changes 
   * (contacted, accepted, rejected) in real-time
   * **Validates: Requirements 3.6**
   */
  it('should allow seekers to track request status changes in real-time', async () => {
    await fc.assert(
      fc.asyncProperty(
        // Generate seeker data
        fc.record({
          email: fc.integer({ min: 1, max: 1000000 }).map(i => `seeker${i}_${Date.now()}_${Math.random()}@test.com`),
          firstName: fc.string({ minLength: 1, maxLength: 20 }).filter(s => s.trim().length > 0),
          lastName: fc.string({ minLength: 1, maxLength: 20 }).filter(s => s.trim().length > 0),
          city: fc.string({ minLength: 1, maxLength: 50 }).filter(s => s.trim().length > 0),
          state: fc.string({ minLength: 1, maxLength: 50 }).filter(s => s.trim().length > 0),
          country: fc.string({ minLength: 1, maxLength: 50 }).filter(s => s.trim().length > 0),
          longitude: fc.float({ min: -180, max: 180, noNaN: true }),
          latitude: fc.float({ min: -90, max: 90, noNaN: true })
        }),
        // Generate blood request data
        fc.record({
          bloodGroup: fc.constantFrom('A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-') as fc.Arbitrary<BloodGroup>,
          urgencyLevel: fc.constantFrom('low', 'medium', 'high', 'emergency'),
          unitsNeeded: fc.integer({ min: 1, max: 5 }),
          description: fc.string({ minLength: 10, maxLength: 100 })
        }),
        // Generate donor data for status changes
        fc.array(
          fc.record({
            email: fc.integer({ min: 1, max: 1000000 }).map(i => `donor${i}_${Date.now()}_${Math.random()}@test.com`),
            firstName: fc.string({ minLength: 1, maxLength: 20 }).filter(s => s.trim().length > 0),
            lastName: fc.string({ minLength: 1, maxLength: 20 }).filter(s => s.trim().length > 0),
            status: fc.constantFrom('contacted', 'accepted', 'rejected')
          }),
          { minLength: 1, maxLength: 3 }
        ),
        async (seekerData, requestData, donorData) => {
          // Create seeker user
          const seekerUser = new User({
            email: seekerData.email,
            passwordHash: VALID_BCRYPT_HASH,
            firstName: seekerData.firstName,
            lastName: seekerData.lastName,
            role: 'seeker',
            location: {
              city: seekerData.city,
              state: seekerData.state,
              country: seekerData.country,
              coordinates: [seekerData.longitude, seekerData.latitude]
            }
          });
          await seekerUser.save();

          // Create seeker profile
          await seekerProfileService.createSeekerProfile({ userId: seekerUser._id });

          // Create donor users
          const donorUsers = await Promise.all(
            donorData.map(async (donor) => {
              const donorUser = new User({
                email: donor.email,
                passwordHash: VALID_BCRYPT_HASH,
                firstName: donor.firstName,
                lastName: donor.lastName,
                role: 'donor',
                location: {
                  city: seekerData.city,
                  state: seekerData.state,
                  country: seekerData.country,
                  coordinates: [seekerData.longitude + 0.01, seekerData.latitude + 0.01]
                }
              });
              await donorUser.save();
              return donorUser;
            })
          );

          // Create blood request with matched donors
          const matchedDonors = donorUsers.map((donorUser, index) => ({
            donorId: donorUser._id,
            contactedAt: new Date(Date.now() + index * 1000), // Stagger contact times
            status: donorData[index].status as 'contacted' | 'accepted' | 'rejected'
          }));

          const bloodRequest = new BloodRequest({
            seekerId: seekerUser._id,
            bloodGroup: requestData.bloodGroup,
            urgencyLevel: requestData.urgencyLevel,
            unitsNeeded: requestData.unitsNeeded,
            location: {
              address: '123 Hospital St',
              city: seekerData.city,
              coordinates: [seekerData.longitude, seekerData.latitude]
            },
            description: requestData.description,
            expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
            matchedDonors
          });
          await bloodRequest.save();

          // Test real-time status tracking
          const statusData = await seekerProfileService.trackRequestStatus(bloodRequest._id);

          // Verify request data is returned
          expect(statusData.request).toBeDefined();
          expect(statusData.request._id.toString()).toBe(bloodRequest._id.toString());
          expect(statusData.request.seekerId.toString()).toBe(seekerUser._id.toString());

          // Verify status history includes all status changes
          expect(statusData.statusHistory).toBeDefined();
          expect(statusData.statusHistory.length).toBeGreaterThanOrEqual(donorData.length + 1); // +1 for 'created' status

          // Verify 'created' status is first
          const sortedHistory = statusData.statusHistory.sort((a, b) => 
            a.timestamp.getTime() - b.timestamp.getTime()
          );
          expect(sortedHistory[0].status).toBe('created');

          // Verify all donor status changes are tracked
          const donorStatuses = sortedHistory.slice(1); // Skip 'created' status
          donorStatuses.forEach((statusEntry, index) => {
            expect(statusEntry.status).toBe(donorData[index].status);
            expect(statusEntry.donorId).toBeDefined();
            expect(statusEntry.timestamp).toBeInstanceOf(Date);
          });

          // Test active requests tracking
          if (bloodRequest.status === 'active') {
            const activeRequests = await seekerProfileService.getActiveRequests(seekerUser._id);
            const foundRequest = activeRequests.find(req => 
              req._id.toString() === bloodRequest._id.toString()
            );
            expect(foundRequest).toBeDefined();
          }

          // Test request history tracking
          const requestHistory = await seekerProfileService.getRequestHistory(seekerUser._id, 10, 0);
          expect(requestHistory.length).toBeGreaterThan(0);
          
          const historyEntry = requestHistory.find(entry => 
            entry.request._id.toString() === bloodRequest._id.toString()
          );
          expect(historyEntry).toBeDefined();
          expect(historyEntry!.status).toBe(bloodRequest.status);
          expect(historyEntry!.matchedDonorsCount).toBe(donorData.length);

          // Test dashboard data includes real-time information
          const dashboardData = await seekerProfileService.getSeekerDashboard(seekerUser._id);
          expect(dashboardData.profile).toBeDefined();
          expect(dashboardData.stats).toBeDefined();
          
          // Verify stats reflect current request status
          expect(dashboardData.stats.totalRequests).toBeGreaterThanOrEqual(1);
          if (bloodRequest.status === 'active') {
            expect(dashboardData.stats.activeRequests).toBeGreaterThanOrEqual(1);
          }
        }
      ),
      { 
        numRuns: 1,
        timeout: 30000,
        verbose: true
      }
    );
  });

  /**
   * Property: Status tracking should handle concurrent updates correctly
   */
  it('should handle concurrent status updates without data corruption', async () => {
    await fc.assert(
      fc.asyncProperty(
        fc.record({
          email: fc.integer({ min: 1, max: 1000000 }).map(i => `seeker${i}_${Date.now()}_${Math.random()}@test.com`),
          firstName: fc.string({ minLength: 1, maxLength: 20 }).filter(s => s.trim().length > 0),
          lastName: fc.string({ minLength: 1, maxLength: 20 }).filter(s => s.trim().length > 0)
        }),
        fc.array(
          fc.record({
            fulfilled: fc.boolean(),
            responseTime: fc.integer({ min: 1, max: 1440 }) // 1 minute to 24 hours
          }),
          { minLength: 1, maxLength: 5 }
        ),
        async (userData, requestUpdates) => {
          // Create seeker user
          const seekerUser = new User({
            email: userData.email,
            passwordHash: VALID_BCRYPT_HASH,
            firstName: userData.firstName,
            lastName: userData.lastName,
            role: 'seeker',
            location: {
              city: 'Test City',
              state: 'Test State',
              country: 'Test Country',
              coordinates: [0, 0]
            }
          });
          await seekerUser.save();

          // Create seeker profile
          await seekerProfileService.createSeekerProfile({ userId: seekerUser._id });

          // Create multiple blood requests
          const requests = await Promise.all(
            requestUpdates.map(async (_, index) => {
              const request = new BloodRequest({
                seekerId: seekerUser._id,
                bloodGroup: 'O+',
                urgencyLevel: 'medium',
                unitsNeeded: 1,
                location: {
                  address: `${index} Hospital St`,
                  city: 'Test City',
                  coordinates: [0, 0]
                },
                description: `Test request ${index}`,
                expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000)
              });
              await request.save();
              return request;
            })
          );

          // Perform concurrent status updates
          const updatePromises = requests.map((request, index) =>
            seekerProfileService.updateRequestStats(
              seekerUser._id,
              request._id,
              requestUpdates[index].fulfilled
            )
          );

          const updatedProfiles = await Promise.all(updatePromises);

          // Verify all updates completed successfully
          updatedProfiles.forEach(profile => {
            expect(profile).toBeDefined();
            expect(profile!.requestStats.totalRequests).toBeGreaterThan(0);
          });

          // Verify final state is consistent
          const finalProfile = await seekerProfileService.getSeekerProfile(seekerUser._id);
          expect(finalProfile).toBeDefined();
          expect(finalProfile!.requestStats.totalRequests).toBe(requestUpdates.length);

          const expectedFulfilled = requestUpdates.filter(update => update.fulfilled).length;
          expect(finalProfile!.requestStats.fulfilledRequests).toBe(expectedFulfilled);

          // Verify success rate calculation
          const expectedSuccessRate = requestUpdates.length > 0 ? 
            Math.round((expectedFulfilled / requestUpdates.length) * 100) : 0;
          expect(finalProfile!.requestStats.successRate).toBe(expectedSuccessRate);
        }
      ),
      { 
        numRuns: 1,
        timeout: 30000
      }
    );
  });
});