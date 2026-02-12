import fc from 'fast-check';
import { NotificationService, NotificationData } from '../notificationService';
import { BloodRequestService } from '../bloodRequestService';
import { User } from '../../models/User';
import { BloodRequest, ContactStatus } from '../../models/BloodRequest';
import { SeekerProfile } from '../../models/SeekerProfile';
import mongoose from 'mongoose';

// Feature: blood-donation-platform, Property 17: Donor Response Notifications

// Mock dependencies
jest.mock('../../models/User');
jest.mock('../../models/BloodRequest');
jest.mock('../../models/DonorProfile');
jest.mock('../../models/SeekerProfile');
jest.mock('../aiMatchingService', () => ({
  aiMatchingService: {
    updateTrustScoreAfterInteraction: jest.fn().mockResolvedValue(undefined)
  }
}));

describe('NotificationService Property Tests - Donor Response Notifications', () => {
  let notificationService: NotificationService;
  let bloodRequestService: BloodRequestService;

  beforeEach(() => {
    notificationService = new NotificationService();
    bloodRequestService = new BloodRequestService();
    jest.clearAllMocks();
  });

  describe('Property 17: Donor Response Notifications', () => {
    /**
     * **Validates: Requirements 4.3**
     * 
     * Property: For any donor acceptance or rejection of a request, the seeker should receive 
     * immediate notification
     * 
     * This property verifies that:
     * 1. When a donor accepts a blood request, the seeker receives an immediate notification
     * 2. When a donor rejects a blood request, the seeker receives an immediate notification
     * 3. Notifications contain relevant information (donor name, response type, request ID)
     * 4. Notifications are sent with appropriate priority (high for donor responses)
     * 5. The notification system handles both acceptance and rejection responses correctly
     */
    it('should send immediate notification to seeker for any donor acceptance or rejection', async () => {
      await fc.assert(
        fc.asyncProperty(
          // Generate donor response type
          fc.constantFrom('accepted', 'rejected'),
          // Generate blood groups
          fc.constantFrom('A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'),
          // Generate urgency levels
          fc.constantFrom('low', 'medium', 'high', 'emergency'),
          // Generate units needed
          fc.integer({ min: 1, max: 10 }),
          // Generate donor name
          fc.record({
            firstName: fc.string({ minLength: 2, maxLength: 20 }).filter(s => /^[a-zA-Z\s]+$/.test(s)),
            lastName: fc.string({ minLength: 2, maxLength: 20 }).filter(s => /^[a-zA-Z\s]+$/.test(s))
          }),
          // Generate seeker name
          fc.record({
            firstName: fc.string({ minLength: 2, maxLength: 20 }).filter(s => /^[a-zA-Z\s]+$/.test(s)),
            lastName: fc.string({ minLength: 2, maxLength: 20 }).filter(s => /^[a-zA-Z\s]+$/.test(s))
          }),
          async (responseStatus, bloodGroup, urgencyLevel, unitsNeeded, donorName, seekerName) => {
            // Generate consistent IDs for this test run
            const requestId = new mongoose.Types.ObjectId();
            const donorId = new mongoose.Types.ObjectId();
            const seekerId = new mongoose.Types.ObjectId();

            // Mock donor user
            const mockDonor = {
              _id: donorId,
              firstName: donorName.firstName,
              lastName: donorName.lastName,
              email: `${donorName.firstName.toLowerCase()}@donor.com`,
              role: 'donor',
              isActive: true
            };

            // Mock seeker user
            const mockSeeker = {
              _id: seekerId,
              firstName: seekerName.firstName,
              lastName: seekerName.lastName,
              email: `${seekerName.firstName.toLowerCase()}@seeker.com`,
              role: 'seeker',
              isActive: true
            };

            // Mock blood request
            const mockBloodRequest = {
              _id: requestId,
              seekerId: seekerId,
              bloodGroup,
              urgencyLevel,
              unitsNeeded,
              status: 'active',
              location: {
                hospital: 'Test Hospital',
                address: '123 Test St',
                city: 'Test City',
                coordinates: [-122.4194, 37.7749] as [number, number]
              },
              description: 'Test blood request',
              matchedDonors: [
                {
                  donorId: donorId,
                  contactedAt: new Date(),
                  status: 'contacted' as ContactStatus
                }
              ],
              updateDonorStatus: jest.fn(),
              save: jest.fn().mockResolvedValue(true)
            };

            // Mock seeker profile
            const mockSeekerProfile = {
              userId: seekerId,
              preferences: {
                preferredContactMethod: 'email',
                emergencyNotifications: true
              },
              requestStats: {
                fulfilledRequests: 0,
                successRate: 0
              },
              getSuccessRate: jest.fn().mockReturnValue(0),
              save: jest.fn().mockResolvedValue(true)
            };

            // Setup mocks
            // updateDonorResponse calls User.findById twice: once for donor, once for seeker
            (User.findById as jest.Mock)
              .mockResolvedValueOnce(mockDonor)   // First call in updateDonorResponse for donor
              .mockResolvedValueOnce(mockSeeker)  // Second call in notifyDonorResponse for seeker
              .mockResolvedValue(mockSeeker);     // Any additional calls

            (BloodRequest.findById as jest.Mock).mockResolvedValue(mockBloodRequest);
            (SeekerProfile.findOne as jest.Mock).mockResolvedValue(mockSeekerProfile);

            // Spy on notification methods
            const sendPushNotificationSpy = jest.spyOn(notificationService as any, 'sendPushNotification')
              .mockResolvedValue(undefined);
            const sendEmailNotificationSpy = jest.spyOn(notificationService as any, 'sendEmailNotification')
              .mockResolvedValue(undefined);

            // Act: Update donor response (which should trigger notification)
            await bloodRequestService.updateDonorResponse(
              requestId,
              donorId,
              responseStatus as ContactStatus
            );

            // Assert 1: Seeker user was fetched for notification
            expect(User.findById).toHaveBeenCalledWith(seekerId);

            // Assert 2: Notification was sent to seeker
            expect(sendPushNotificationSpy).toHaveBeenCalledWith(
              mockSeeker,
              expect.objectContaining({
                type: 'donor_response',
                priority: 'high',
                data: expect.objectContaining({
                  requestId: requestId.toString(),
                  donorName: `${donorName.firstName} ${donorName.lastName}`,
                  response: responseStatus
                })
              })
            );

            // Assert 3: Email notification was sent (high priority)
            expect(sendEmailNotificationSpy).toHaveBeenCalledWith(
              mockSeeker,
              expect.objectContaining({
                type: 'donor_response',
                priority: 'high'
              })
            );

            // Assert 4: Notification title is appropriate for response type
            const notificationCall = sendPushNotificationSpy.mock.calls[0][1] as NotificationData;
            if (responseStatus === 'accepted') {
              expect(notificationCall.title).toContain('Accepted');
              expect(notificationCall.message).toContain('accepted');
              expect(notificationCall.message).toContain(donorName.firstName);
            } else {
              expect(notificationCall.title).toContain('Declined');
              expect(notificationCall.message).toContain('declined');
              expect(notificationCall.message).toContain(donorName.firstName);
            }

            // Assert 5: Notification contains request ID for tracking
            expect(notificationCall.data?.requestId).toBe(requestId.toString());

            // Assert 6: Donor status was updated in the blood request
            expect(mockBloodRequest.updateDonorStatus).toHaveBeenCalledWith(donorId, responseStatus);

            // Cleanup
            sendPushNotificationSpy.mockRestore();
            sendEmailNotificationSpy.mockRestore();
          }
        ),
        { 
          numRuns: 1,
          timeout: 10000
        }
      );
    });

    /**
     * Property: Notification should be sent immediately regardless of urgency level
     * This ensures donor responses are always communicated promptly
     */
    it('should send immediate notifications for donor responses regardless of request urgency', async () => {
      await fc.assert(
        fc.asyncProperty(
          fc.constantFrom('accepted', 'rejected'),
          fc.constantFrom('low', 'medium', 'high', 'emergency'),
          async (responseStatus, urgencyLevel) => {
            const requestId = new mongoose.Types.ObjectId();
            const donorId = new mongoose.Types.ObjectId();
            const seekerId = new mongoose.Types.ObjectId();

            const mockDonor = {
              _id: donorId,
              firstName: 'John',
              lastName: 'Donor',
              email: 'john@donor.com',
              role: 'donor',
              isActive: true
            };

            const mockSeeker = {
              _id: seekerId,
              firstName: 'Jane',
              lastName: 'Seeker',
              email: 'jane@seeker.com',
              role: 'seeker',
              isActive: true
            };

            const mockBloodRequest = {
              _id: requestId,
              seekerId: seekerId,
              bloodGroup: 'A+',
              urgencyLevel,
              unitsNeeded: 2,
              status: 'active',
              location: {
                hospital: 'Test Hospital',
                address: '123 Test St',
                city: 'Test City',
                coordinates: [-122.4194, 37.7749] as [number, number]
              },
              description: 'Test request',
              matchedDonors: [
                {
                  donorId: donorId,
                  contactedAt: new Date(),
                  status: 'contacted' as ContactStatus
                }
              ],
              updateDonorStatus: jest.fn(),
              save: jest.fn().mockResolvedValue(true)
            };

            const mockSeekerProfile = {
              userId: seekerId,
              preferences: {
                preferredContactMethod: 'email',
                emergencyNotifications: true
              },
              requestStats: {
                fulfilledRequests: 0,
                successRate: 0
              },
              getSuccessRate: jest.fn().mockReturnValue(0),
              save: jest.fn().mockResolvedValue(true)
            };

            (User.findById as jest.Mock)
              .mockResolvedValueOnce(mockDonor)
              .mockResolvedValueOnce(mockSeeker)
              .mockResolvedValue(mockSeeker);

            (BloodRequest.findById as jest.Mock).mockResolvedValue(mockBloodRequest);
            (SeekerProfile.findOne as jest.Mock).mockResolvedValue(mockSeekerProfile);

            const sendPushNotificationSpy = jest.spyOn(notificationService as any, 'sendPushNotification')
              .mockResolvedValue(undefined);

            const startTime = Date.now();

            // Act: Update donor response
            await bloodRequestService.updateDonorResponse(
              requestId,
              donorId,
              responseStatus as ContactStatus
            );

            const endTime = Date.now();
            const notificationTime = endTime - startTime;

            // Assert 1: Notification was sent
            expect(sendPushNotificationSpy).toHaveBeenCalled();

            // Assert 2: Notification was sent immediately (within reasonable time)
            // In a real system, this would be < 100ms, but in tests we allow more time
            expect(notificationTime).toBeLessThan(5000); // 5 seconds for test environment

            // Assert 3: Priority is always high for donor responses
            const notificationCall = sendPushNotificationSpy.mock.calls[0][1] as NotificationData;
            expect(notificationCall.priority).toBe('high');

            // Cleanup
            sendPushNotificationSpy.mockRestore();
          }
        ),
        { 
          numRuns: 1,
          timeout: 10000
        }
      );
    });

    /**
     * Property: Multiple donor responses should each trigger separate notifications
     * This ensures all donor responses are communicated to the seeker
     */
    it('should send separate notifications for each donor response to the same request', async () => {
      await fc.assert(
        fc.asyncProperty(
          // Generate array of donor responses (2-5 donors)
          fc.array(
            fc.record({
              donorName: fc.record({
                firstName: fc.string({ minLength: 2, maxLength: 20 }).filter(s => /^[a-zA-Z\s]+$/.test(s)),
                lastName: fc.string({ minLength: 2, maxLength: 20 }).filter(s => /^[a-zA-Z\s]+$/.test(s))
              }),
              response: fc.constantFrom('accepted', 'rejected')
            }),
            { minLength: 2, maxLength: 5 }
          ),
          async (donorResponses) => {
            const requestId = new mongoose.Types.ObjectId();
            const seekerId = new mongoose.Types.ObjectId();

            const mockSeeker = {
              _id: seekerId,
              firstName: 'Jane',
              lastName: 'Seeker',
              email: 'jane@seeker.com',
              role: 'seeker',
              isActive: true
            };

            const mockSeekerProfile = {
              userId: seekerId,
              preferences: {
                preferredContactMethod: 'email',
                emergencyNotifications: true
              },
              requestStats: {
                fulfilledRequests: 0,
                successRate: 0
              },
              getSuccessRate: jest.fn().mockReturnValue(0),
              save: jest.fn().mockResolvedValue(true)
            };

            const sendPushNotificationSpy = jest.spyOn(notificationService as any, 'sendPushNotification')
              .mockResolvedValue(undefined);

            // Process each donor response
            for (const donorResponse of donorResponses) {
              const donorId = new mongoose.Types.ObjectId();

              const mockDonor = {
                _id: donorId,
                firstName: donorResponse.donorName.firstName,
                lastName: donorResponse.donorName.lastName,
                email: `${donorResponse.donorName.firstName.toLowerCase()}@donor.com`,
                role: 'donor',
                isActive: true
              };

              const mockBloodRequest = {
                _id: requestId,
                seekerId: seekerId,
                bloodGroup: 'A+',
                urgencyLevel: 'medium',
                unitsNeeded: 2,
                status: 'active',
                location: {
                  hospital: 'Test Hospital',
                  address: '123 Test St',
                  city: 'Test City',
                  coordinates: [-122.4194, 37.7749] as [number, number]
                },
                description: 'Test request',
                matchedDonors: [
                  {
                    donorId: donorId,
                    contactedAt: new Date(),
                    status: 'contacted' as ContactStatus
                  }
                ],
                updateDonorStatus: jest.fn(),
                save: jest.fn().mockResolvedValue(true)
              };

              (User.findById as jest.Mock)
                .mockResolvedValueOnce(mockDonor)
                .mockResolvedValueOnce(mockSeeker)
                .mockResolvedValue(mockSeeker);

              (BloodRequest.findById as jest.Mock).mockResolvedValue(mockBloodRequest);
              (SeekerProfile.findOne as jest.Mock).mockResolvedValue(mockSeekerProfile);

              // Act: Update donor response
              await bloodRequestService.updateDonorResponse(
                requestId,
                donorId,
                donorResponse.response as ContactStatus
              );
            }

            // Assert: Each donor response triggered a notification
            expect(sendPushNotificationSpy).toHaveBeenCalledTimes(donorResponses.length);

            // Assert: Each notification contains the correct donor name
            donorResponses.forEach((donorResponse, index) => {
              const notificationCall = sendPushNotificationSpy.mock.calls[index][1] as NotificationData;
              expect(notificationCall.data?.donorName).toContain(donorResponse.donorName.firstName);
              expect(notificationCall.data?.response).toBe(donorResponse.response);
            });

            // Cleanup
            sendPushNotificationSpy.mockRestore();
          }
        ),
        { 
          numRuns: 1,
          timeout: 10000
        }
      );
    });

    /**
     * Property: Notification should not fail the donor response update if notification fails
     * This ensures system resilience - donor response is recorded even if notification fails
     */
    it('should record donor response even if notification delivery fails', async () => {
      await fc.assert(
        fc.asyncProperty(
          fc.constantFrom('accepted', 'rejected'),
          async (responseStatus) => {
            const requestId = new mongoose.Types.ObjectId();
            const donorId = new mongoose.Types.ObjectId();
            const seekerId = new mongoose.Types.ObjectId();

            const mockDonor = {
              _id: donorId,
              firstName: 'John',
              lastName: 'Donor',
              email: 'john@donor.com',
              role: 'donor',
              isActive: true
            };

            const mockSeeker = {
              _id: seekerId,
              firstName: 'Jane',
              lastName: 'Seeker',
              email: 'jane@seeker.com',
              role: 'seeker',
              isActive: true
            };

            const mockBloodRequest = {
              _id: requestId,
              seekerId: seekerId,
              bloodGroup: 'A+',
              urgencyLevel: 'medium',
              unitsNeeded: 2,
              status: 'active',
              location: {
                hospital: 'Test Hospital',
                address: '123 Test St',
                city: 'Test City',
                coordinates: [-122.4194, 37.7749] as [number, number]
              },
              description: 'Test request',
              matchedDonors: [
                {
                  donorId: donorId,
                  contactedAt: new Date(),
                  status: 'contacted' as ContactStatus
                }
              ],
              updateDonorStatus: jest.fn(),
              save: jest.fn().mockResolvedValue(true)
            };

            const mockSeekerProfile = {
              userId: seekerId,
              preferences: {
                preferredContactMethod: 'email',
                emergencyNotifications: true
              },
              requestStats: {
                fulfilledRequests: 0,
                successRate: 0
              },
              getSuccessRate: jest.fn().mockReturnValue(0),
              save: jest.fn().mockResolvedValue(true)
            };

            (User.findById as jest.Mock)
              .mockResolvedValueOnce(mockDonor)
              .mockResolvedValueOnce(mockSeeker)
              .mockResolvedValue(mockSeeker);

            (BloodRequest.findById as jest.Mock).mockResolvedValue(mockBloodRequest);
            (SeekerProfile.findOne as jest.Mock).mockResolvedValue(mockSeekerProfile);

            // Mock notification to fail
            const sendPushNotificationSpy = jest.spyOn(notificationService as any, 'sendPushNotification')
              .mockRejectedValue(new Error('Notification service unavailable'));

            // Act: Update donor response (should not throw even if notification fails)
            let updateSucceeded = false;
            let thrownError = null;

            try {
              await bloodRequestService.updateDonorResponse(
                requestId,
                donorId,
                responseStatus as ContactStatus
              );
              updateSucceeded = true;
            } catch (error) {
              thrownError = error;
            }

            // Assert 1: Update succeeded despite notification failure
            expect(updateSucceeded).toBe(true);
            expect(thrownError).toBeNull();

            // Assert 2: Donor status was still updated
            expect(mockBloodRequest.updateDonorStatus).toHaveBeenCalledWith(donorId, responseStatus);

            // Assert 3: Blood request was saved
            expect(mockBloodRequest.save).toHaveBeenCalled();

            // Assert 4: Notification was attempted
            expect(sendPushNotificationSpy).toHaveBeenCalled();

            // Cleanup
            sendPushNotificationSpy.mockRestore();
          }
        ),
        { 
          numRuns: 1,
          timeout: 10000
        }
      );
    });

    /**
     * Property: Notification should include all relevant context for the seeker
     * This ensures seekers have complete information to act on donor responses
     */
    it('should include complete context in donor response notifications', async () => {
      await fc.assert(
        fc.asyncProperty(
          fc.constantFrom('accepted', 'rejected'),
          fc.record({
            firstName: fc.string({ minLength: 2, maxLength: 20 }).filter(s => /^[a-zA-Z\s]+$/.test(s)),
            lastName: fc.string({ minLength: 2, maxLength: 20 }).filter(s => /^[a-zA-Z\s]+$/.test(s))
          }),
          async (responseStatus, donorName) => {
            const requestId = new mongoose.Types.ObjectId();
            const donorId = new mongoose.Types.ObjectId();
            const seekerId = new mongoose.Types.ObjectId();

            const mockDonor = {
              _id: donorId,
              firstName: donorName.firstName,
              lastName: donorName.lastName,
              email: `${donorName.firstName.toLowerCase()}@donor.com`,
              role: 'donor',
              isActive: true
            };

            const mockSeeker = {
              _id: seekerId,
              firstName: 'Jane',
              lastName: 'Seeker',
              email: 'jane@seeker.com',
              role: 'seeker',
              isActive: true
            };

            const mockBloodRequest = {
              _id: requestId,
              seekerId: seekerId,
              bloodGroup: 'A+',
              urgencyLevel: 'medium',
              unitsNeeded: 2,
              status: 'active',
              location: {
                hospital: 'Test Hospital',
                address: '123 Test St',
                city: 'Test City',
                coordinates: [-122.4194, 37.7749] as [number, number]
              },
              description: 'Test request',
              matchedDonors: [
                {
                  donorId: donorId,
                  contactedAt: new Date(),
                  status: 'contacted' as ContactStatus
                }
              ],
              updateDonorStatus: jest.fn(),
              save: jest.fn().mockResolvedValue(true)
            };

            const mockSeekerProfile = {
              userId: seekerId,
              preferences: {
                preferredContactMethod: 'email',
                emergencyNotifications: true
              },
              requestStats: {
                fulfilledRequests: 0,
                successRate: 0
              },
              getSuccessRate: jest.fn().mockReturnValue(0),
              save: jest.fn().mockResolvedValue(true)
            };

            (User.findById as jest.Mock)
              .mockResolvedValueOnce(mockDonor)
              .mockResolvedValueOnce(mockSeeker)
              .mockResolvedValue(mockSeeker);

            (BloodRequest.findById as jest.Mock).mockResolvedValue(mockBloodRequest);
            (SeekerProfile.findOne as jest.Mock).mockResolvedValue(mockSeekerProfile);

            const sendPushNotificationSpy = jest.spyOn(notificationService as any, 'sendPushNotification')
              .mockResolvedValue(undefined);

            // Act: Update donor response
            await bloodRequestService.updateDonorResponse(
              requestId,
              donorId,
              responseStatus as ContactStatus
            );

            // Assert: Notification contains all required context
            const notificationCall = sendPushNotificationSpy.mock.calls[0][1] as NotificationData;

            // Assert 1: Notification type is correct
            expect(notificationCall.type).toBe('donor_response');

            // Assert 2: Title is descriptive
            expect(notificationCall.title).toBeDefined();
            expect(notificationCall.title.length).toBeGreaterThan(0);

            // Assert 3: Message contains donor name
            expect(notificationCall.message).toContain(donorName.firstName);

            // Assert 4: Message describes the action
            if (responseStatus === 'accepted') {
              expect(notificationCall.message.toLowerCase()).toContain('accept');
            } else {
              expect(notificationCall.message.toLowerCase()).toContain('declin');
            }

            // Assert 5: Data includes request ID for navigation
            expect(notificationCall.data?.requestId).toBe(requestId.toString());

            // Assert 6: Data includes donor name
            expect(notificationCall.data?.donorName).toBe(`${donorName.firstName} ${donorName.lastName}`);

            // Assert 7: Data includes response status
            expect(notificationCall.data?.response).toBe(responseStatus);

            // Assert 8: Priority is high
            expect(notificationCall.priority).toBe('high');

            // Cleanup
            sendPushNotificationSpy.mockRestore();
          }
        ),
        { 
          numRuns: 1,
          timeout: 10000
        }
      );
    });
  });
});
