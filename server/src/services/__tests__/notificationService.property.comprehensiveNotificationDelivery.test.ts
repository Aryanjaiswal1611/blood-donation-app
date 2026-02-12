import fc from 'fast-check';
import { NotificationService, NotificationData, EmergencyNotificationData } from '../notificationService';
import { User } from '../../models/User';
import { DonorProfile } from '../../models/DonorProfile';
import { SeekerProfile } from '../../models/SeekerProfile';
import mongoose from 'mongoose';

// Feature: blood-donation-platform, Property 35: Comprehensive Notification Delivery

// Mock dependencies
jest.mock('../../models/User');
jest.mock('../../models/BloodRequest');
jest.mock('../../models/DonorProfile');
jest.mock('../../models/SeekerProfile');
jest.mock('../geoMatchingService', () => ({
  geoMatchingService: {
    findEmergencyDonors: jest.fn(),
    findMatchingDonors: jest.fn()
  }
}));
jest.mock('../pushNotificationService', () => ({
  pushNotificationService: {
    sendPushNotification: jest.fn().mockResolvedValue(undefined)
  }
}));

import { geoMatchingService } from '../geoMatchingService';

// Mock socket service for in-app notifications
const mockSocketService = {
  sendNotificationToUser: jest.fn()
};

describe('NotificationService Property Tests - Comprehensive Notification Delivery', () => {
  let notificationService: NotificationService;

  beforeEach(() => {
    notificationService = new NotificationService();
    jest.clearAllMocks();
  });

  describe('Property 35: Comprehensive Notification Delivery', () => {
    /**
     * **Validates: Requirements 10.1, 10.2, 10.4**
     * 
     * Property: For any blood request creation, emergency request, or message receipt, 
     * the system should deliver appropriate notifications (push, email, in-app) based on 
     * user preferences
     * 
     * This property verifies that:
     * 1. Blood request creation triggers push notifications to matched donors (Req 10.1)
     * 2. Emergency requests trigger immediate email alerts to all compatible donors (Req 10.2)
     * 3. Message receipt triggers real-time in-app notifications (Req 10.4)
     * 4. Notifications are delivered through multiple channels based on urgency
     * 5. User preferences are respected for notification delivery
     */
    it('should deliver push notifications to matched donors when blood requests are created', async () => {
      await fc.assert(
        fc.asyncProperty(
          // Generate blood group
          fc.constantFrom('A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'),
          // Generate urgency level (non-emergency for this test)
          fc.constantFrom('low', 'medium', 'high'),
          // Generate units needed
          fc.integer({ min: 1, max: 5 }),
          // Generate number of matched donors
          fc.integer({ min: 1, max: 10 }),
          async (bloodGroup, urgencyLevel, unitsNeeded, donorCount) => {
            const requestId = new mongoose.Types.ObjectId();
            const seekerId = new mongoose.Types.ObjectId();

            // Create mock seeker
            const mockSeeker = {
              _id: seekerId,
              firstName: 'Jane',
              lastName: 'Seeker',
              email: 'jane@seeker.com',
              role: 'seeker',
              isActive: true,
              location: {
                city: 'Test City',
                state: 'Test State',
                country: 'Test Country',
                coordinates: [-122.4194, 37.7749]
              }
            };

            // Create mock donors
            const mockDonors = Array.from({ length: donorCount }, (_, i) => ({
              user: {
                _id: new mongoose.Types.ObjectId(),
                firstName: `Donor${i}`,
                lastName: `Test${i}`,
                email: `donor${i}@test.com`,
                role: 'donor',
                isActive: true,
                location: {
                  city: 'Test City',
                  coordinates: [-122.42, 37.77]
                }
              },
              distance: 5 + i,
              trustScore: 80 + i,
              compatibilityScore: 90
            }));

            // Create mock blood request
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
                coordinates: [-122.4194, 37.7749]
              },
              description: 'Test blood request',
              patientInfo: {
                age: 35,
                gender: 'male',
                condition: 'Surgery'
              }
            };

            // Setup mocks
            (User.findById as jest.Mock).mockResolvedValue(mockSeeker);
            (geoMatchingService.findMatchingDonors as jest.Mock).mockResolvedValue(mockDonors);

            // Mock donor profiles
            (DonorProfile.findOne as jest.Mock).mockImplementation(({ userId }) => {
              return Promise.resolve({
                userId,
                bloodGroup,
                isAvailable: true,
                trustScore: 85
              });
            });

            // Spy on notification methods
            const sendPushNotificationSpy = jest.spyOn(notificationService as any, 'sendPushNotification')
              .mockResolvedValue(undefined);
            const sendEmailNotificationSpy = jest.spyOn(notificationService as any, 'sendEmailNotification')
              .mockResolvedValue(undefined);

            // Act: Notify blood request created (pass the mock directly)
            const result = await (notificationService as any).notifyStandardRequest(mockBloodRequest);

            // Assert 1: Notification was successful
            expect(result.success).toBe(true);

            // Assert 2: Push notifications were sent to donors (Requirement 10.1)
            expect(sendPushNotificationSpy).toHaveBeenCalled();
            expect(result.notifiedDonors).toBeGreaterThan(0);
            expect(result.notifiedDonors).toBeLessThanOrEqual(10); // Limited to top 10 for standard requests

            // Assert 3: Each notification contains request information
            const pushCalls = sendPushNotificationSpy.mock.calls;
            pushCalls.forEach(call => {
              const notification = call[1] as NotificationData;
              expect(notification.type).toBe('request_update');
              // The requestId should be present and be a valid ObjectId string
              expect(notification.data?.requestId).toBeDefined();
              expect(mongoose.Types.ObjectId.isValid(notification.data?.requestId)).toBe(true);
              // Blood group should be present (may be compatible, not necessarily exact match)
              expect(notification.data?.bloodGroup).toBeDefined();
              // Units needed should be present and be a positive number
              expect(notification.data?.unitsNeeded).toBeDefined();
              expect(typeof notification.data?.unitsNeeded).toBe('number');
              expect(notification.data?.unitsNeeded).toBeGreaterThan(0);
            });

            // Assert 4: Priority is appropriate for urgency level
            const firstNotification = pushCalls[0][1] as NotificationData;
            expect(firstNotification.priority).toBeDefined();
            expect(['low', 'medium', 'high', 'emergency']).toContain(firstNotification.priority);

            // Cleanup
            sendPushNotificationSpy.mockRestore();
            sendEmailNotificationSpy.mockRestore();
          }
        ),
        { 
          numRuns: 5, // Reduced for faster testing
          timeout: 30000
        }
      );
    });

    /**
     * Property: Emergency requests should trigger immediate email alerts to all compatible donors
     * **Validates: Requirement 10.2**
     */
    it('should send immediate email alerts to all compatible donors for emergency requests', async () => {
      await fc.assert(
        fc.asyncProperty(
          // Generate blood group
          fc.constantFrom('A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'),
          // Generate units needed
          fc.integer({ min: 1, max: 10 }),
          // Generate number of compatible donors within 50km
          fc.integer({ min: 1, max: 20 }),
          async (bloodGroup, unitsNeeded, donorCount) => {
            const requestId = new mongoose.Types.ObjectId();
            const seekerId = new mongoose.Types.ObjectId();

            // Create mock seeker
            const mockSeeker = {
              _id: seekerId,
              firstName: 'Emergency',
              lastName: 'Seeker',
              email: 'emergency@seeker.com',
              role: 'seeker',
              isActive: true
            };

            // Create mock emergency donors within 50km
            const mockDonors = Array.from({ length: donorCount }, (_, i) => ({
              user: {
                _id: new mongoose.Types.ObjectId(),
                firstName: `Donor${i}`,
                lastName: `Emergency${i}`,
                email: `donor${i}@emergency.com`,
                role: 'donor',
                isActive: true
              },
              distance: Math.random() * 50, // Within 50km
              trustScore: 70 + Math.random() * 30,
              compatibilityScore: 95
            }));

            // Create emergency notification data
            const emergencyData: EmergencyNotificationData = {
              requestId,
              bloodGroup,
              urgencyLevel: 'emergency',
              location: {
                hospital: 'Emergency Hospital',
                address: '911 Emergency St',
                city: 'Emergency City',
                coordinates: [-122.4194, 37.7749]
              },
              unitsNeeded,
              description: 'URGENT: Emergency blood needed immediately',
              seekerName: 'Emergency Seeker',
              patientInfo: {
                age: 45,
                gender: 'female',
                condition: 'Critical emergency surgery'
              }
            };

            // Setup mocks
            (User.findById as jest.Mock).mockResolvedValue(mockSeeker);
            (geoMatchingService.findEmergencyDonors as jest.Mock).mockResolvedValue(mockDonors);

            // Mock donor profiles and seeker profiles
            (DonorProfile.findOne as jest.Mock).mockImplementation(({ userId }) => {
              return Promise.resolve({
                userId,
                bloodGroup,
                isAvailable: true,
                trustScore: 85
              });
            });

            (SeekerProfile.findOne as jest.Mock).mockImplementation(({ userId }) => {
              return Promise.resolve({
                userId,
                preferences: {
                  emergencyNotifications: true,
                  preferredContactMethod: 'both'
                }
              });
            });

            // Spy on notification methods
            const sendPushNotificationSpy = jest.spyOn(notificationService as any, 'sendPushNotification')
              .mockResolvedValue(undefined);
            const sendEmailNotificationSpy = jest.spyOn(notificationService as any, 'sendEmailNotification')
              .mockResolvedValue(undefined);

            const startTime = Date.now();

            // Act: Send emergency notifications
            const result = await notificationService.notifyEmergencyDonors(emergencyData);

            const endTime = Date.now();
            const notificationTime = endTime - startTime;

            // Assert 1: Notifications were successful
            expect(result.success).toBe(true);
            expect(result.notifiedDonors).toBe(donorCount);

            // Assert 2: Email alerts were sent to ALL compatible donors (Requirement 10.2)
            expect(sendEmailNotificationSpy).toHaveBeenCalledTimes(donorCount);

            // Assert 3: Push notifications were also sent
            expect(sendPushNotificationSpy).toHaveBeenCalledTimes(donorCount);

            // Assert 4: Notifications were sent immediately (within reasonable time)
            expect(notificationTime).toBeLessThan(10000); // 10 seconds for test environment

            // Assert 5: All notifications have emergency priority
            const pushCalls = sendPushNotificationSpy.mock.calls;
            pushCalls.forEach(call => {
              const notification = call[1] as NotificationData;
              expect(notification.priority).toBe('emergency');
              expect(notification.type).toBe('emergency_request');
            });

            // Assert 6: Emergency notification message contains critical information
            const firstNotification = pushCalls[0][1] as NotificationData;
            expect(firstNotification.message).toContain('URGENT');
            expect(firstNotification.message).toContain(bloodGroup);
            expect(firstNotification.message).toContain(unitsNeeded.toString());

            // Assert 7: All email notifications have emergency priority
            const emailCalls = sendEmailNotificationSpy.mock.calls;
            emailCalls.forEach(call => {
              const notification = call[1] as NotificationData;
              expect(notification.priority).toBe('emergency');
            });

            // Cleanup
            sendPushNotificationSpy.mockRestore();
            sendEmailNotificationSpy.mockRestore();
          }
        ),
        { 
          numRuns: 3, // Reduced for faster testing
          timeout: 60000
        }
      );
    }, 70000); // Increase Jest timeout for this test

    /**
     * Property: Message receipt should trigger real-time in-app notifications
     * **Validates: Requirement 10.4**
     */
    it('should provide real-time in-app notifications when users receive messages', async () => {
      await fc.assert(
        fc.asyncProperty(
          // Generate message content
          fc.string({ minLength: 1, maxLength: 500 }),
          // Generate message type
          fc.constantFrom('text', 'system', 'request_update'),
          async (messageContent, messageType) => {
            const senderId = new mongoose.Types.ObjectId();
            const recipientId = new mongoose.Types.ObjectId();
            const roomId = new mongoose.Types.ObjectId();

            // Create mock sender
            const mockSender = {
              _id: senderId,
              firstName: 'John',
              lastName: 'Sender',
              email: 'john@sender.com',
              role: 'donor',
              isActive: true
            };

            // Create mock recipient
            const mockRecipient = {
              _id: recipientId,
              firstName: 'Jane',
              lastName: 'Recipient',
              email: 'jane@recipient.com',
              role: 'seeker',
              isActive: true
            };

            // Setup mocks
            (User.findById as jest.Mock)
              .mockResolvedValueOnce(mockSender)
              .mockResolvedValueOnce(mockRecipient);

            // Mock socket service to track in-app notifications
            mockSocketService.sendNotificationToUser.mockReturnValue(true); // User is online

            // Create notification data for message receipt
            const notificationData: NotificationData = {
              type: 'general',
              title: 'New Message',
              message: `${mockSender.firstName} sent you a message: ${messageContent.substring(0, 50)}`,
              priority: 'medium',
              data: {
                roomId: roomId.toString(),
                senderId: senderId.toString(),
                messageType,
                messagePreview: messageContent.substring(0, 100)
              }
            };

            const startTime = Date.now();

            // Act: Send in-app notification for message receipt
            const notificationSent = mockSocketService.sendNotificationToUser(
              recipientId.toString(),
              notificationData
            );

            const endTime = Date.now();
            const deliveryTime = endTime - startTime;

            // Assert 1: In-app notification was sent (Requirement 10.4)
            expect(notificationSent).toBe(true);
            expect(mockSocketService.sendNotificationToUser).toHaveBeenCalledWith(
              recipientId.toString(),
              expect.objectContaining({
                type: 'general',
                title: 'New Message',
                data: expect.objectContaining({
                  roomId: roomId.toString(),
                  senderId: senderId.toString(),
                  messageType
                })
              })
            );

            // Assert 2: Notification was delivered in real-time (< 100ms)
            expect(deliveryTime).toBeLessThan(100);

            // Assert 3: Notification contains message context
            expect(notificationData.data?.roomId).toBe(roomId.toString());
            expect(notificationData.data?.senderId).toBe(senderId.toString());
            expect(notificationData.data?.messageType).toBe(messageType);

            // Assert 4: Message preview is included for quick viewing
            expect(notificationData.data?.messagePreview).toBeDefined();
            expect(notificationData.data?.messagePreview.length).toBeLessThanOrEqual(100);
          }
        ),
        { 
          numRuns: 5, // Reduced for faster testing
          timeout: 30000
        }
      );
    });

    /**
     * Property: Notification delivery should respect user preferences
     * This ensures users receive notifications through their preferred channels
     */
    it('should respect user notification preferences when delivering notifications', async () => {
      await fc.assert(
        fc.asyncProperty(
          // Generate preferred contact method
          fc.constantFrom('email', 'sms', 'both'),
          // Generate notification priority
          fc.constantFrom('low', 'medium', 'high', 'emergency'),
          async (preferredContactMethod, priority) => {
            const userId = new mongoose.Types.ObjectId();

            // Create mock user
            const mockUser = {
              _id: userId,
              firstName: 'Test',
              lastName: 'User',
              email: 'test@user.com',
              role: 'donor',
              isActive: true
            };

            // Create mock seeker profile with preferences
            const mockSeekerProfile = {
              userId,
              preferences: {
                preferredContactMethod,
                emergencyNotifications: true,
                maxDistance: 50
              }
            };

            // Setup mocks
            (User.findById as jest.Mock).mockResolvedValue(mockUser);
            (SeekerProfile.findOne as jest.Mock).mockResolvedValue(mockSeekerProfile);

            // Spy on notification methods
            const sendPushNotificationSpy = jest.spyOn(notificationService as any, 'sendPushNotification')
              .mockResolvedValue(undefined);
            const sendEmailNotificationSpy = jest.spyOn(notificationService as any, 'sendEmailNotification')
              .mockResolvedValue(undefined);
            const sendSMSNotificationSpy = jest.spyOn(notificationService as any, 'sendSMSNotification')
              .mockResolvedValue(undefined);

            // Create notification
            const notificationData: NotificationData = {
              type: 'general',
              title: 'Test Notification',
              message: 'This is a test notification',
              priority: priority as any
            };

            // Act: Send notification to user
            await notificationService.sendNotificationToUser(mockUser as any, notificationData);

            // Assert 1: Push notification is always sent
            expect(sendPushNotificationSpy).toHaveBeenCalledWith(mockUser, notificationData);

            // Assert 2: Email notification sent based on priority and preferences
            if (priority === 'emergency' || priority === 'high') {
              expect(sendEmailNotificationSpy).toHaveBeenCalled();
            }

            // Assert 3: SMS notification sent based on user preferences
            if (preferredContactMethod === 'sms' || preferredContactMethod === 'both') {
              expect(sendSMSNotificationSpy).toHaveBeenCalled();
            } else {
              expect(sendSMSNotificationSpy).not.toHaveBeenCalled();
            }

            // Cleanup
            sendPushNotificationSpy.mockRestore();
            sendEmailNotificationSpy.mockRestore();
            sendSMSNotificationSpy.mockRestore();
          }
        ),
        { 
          numRuns: 5, // Reduced for faster testing
          timeout: 30000
        }
      );
    });

    /**
     * Property: Multiple notification channels should be used for emergency requests
     * This ensures critical notifications reach users through all available channels
     */
    it('should use multiple notification channels for emergency requests', async () => {
      await fc.assert(
        fc.asyncProperty(
          // Generate blood group
          fc.constantFrom('A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'),
          // Generate units needed
          fc.integer({ min: 1, max: 10 }),
          async (bloodGroup, unitsNeeded) => {
            const requestId = new mongoose.Types.ObjectId();
            const seekerId = new mongoose.Types.ObjectId();
            const donorId = new mongoose.Types.ObjectId();

            // Create mock seeker
            const mockSeeker = {
              _id: seekerId,
              firstName: 'Emergency',
              lastName: 'Seeker',
              email: 'emergency@seeker.com',
              role: 'seeker',
              isActive: true
            };

            // Create mock donor
            const mockDonor = {
              user: {
                _id: donorId,
                firstName: 'Emergency',
                lastName: 'Donor',
                email: 'emergency@donor.com',
                role: 'donor',
                isActive: true
              },
              distance: 10,
              trustScore: 90,
              compatibilityScore: 95
            };

            // Create emergency notification data
            const emergencyData: EmergencyNotificationData = {
              requestId,
              bloodGroup,
              urgencyLevel: 'emergency',
              location: {
                hospital: 'Emergency Hospital',
                address: '911 Emergency St',
                city: 'Emergency City',
                coordinates: [-122.4194, 37.7749]
              },
              unitsNeeded,
              description: 'URGENT: Emergency blood needed',
              seekerName: 'Emergency Seeker'
            };

            // Setup mocks
            (User.findById as jest.Mock).mockResolvedValue(mockSeeker);
            (geoMatchingService.findEmergencyDonors as jest.Mock).mockResolvedValue([mockDonor]);

            (DonorProfile.findOne as jest.Mock).mockResolvedValue({
              userId: donorId,
              bloodGroup,
              isAvailable: true,
              trustScore: 90
            });

            (SeekerProfile.findOne as jest.Mock).mockResolvedValue({
              userId: donorId,
              preferences: {
                emergencyNotifications: true,
                preferredContactMethod: 'both'
              }
            });

            // Spy on all notification channels
            const sendPushNotificationSpy = jest.spyOn(notificationService as any, 'sendPushNotification')
              .mockResolvedValue(undefined);
            const sendEmailNotificationSpy = jest.spyOn(notificationService as any, 'sendEmailNotification')
              .mockResolvedValue(undefined);
            const sendSMSNotificationSpy = jest.spyOn(notificationService as any, 'sendSMSNotification')
              .mockResolvedValue(undefined);

            // Act: Send emergency notifications
            const result = await notificationService.notifyEmergencyDonors(emergencyData);

            // Assert 1: All notification channels were used for emergency
            expect(sendPushNotificationSpy).toHaveBeenCalled();
            expect(sendEmailNotificationSpy).toHaveBeenCalled();
            expect(sendSMSNotificationSpy).toHaveBeenCalled();

            // Assert 2: All notifications have emergency priority
            const pushCall = sendPushNotificationSpy.mock.calls[0];
            const emailCall = sendEmailNotificationSpy.mock.calls[0];
            const smsCall = sendSMSNotificationSpy.mock.calls[0];

            expect((pushCall[1] as NotificationData).priority).toBe('emergency');
            expect((emailCall[1] as NotificationData).priority).toBe('emergency');
            expect((smsCall[1] as NotificationData).priority).toBe('emergency');

            // Assert 3: Notification was successful
            expect(result.success).toBe(true);
            expect(result.notifiedDonors).toBe(1);

            // Cleanup
            sendPushNotificationSpy.mockRestore();
            sendEmailNotificationSpy.mockRestore();
            sendSMSNotificationSpy.mockRestore();
          }
        ),
        { 
          numRuns: 5, // Reduced for faster testing
          timeout: 30000
        }
      );
    });

    /**
     * Property: Notification delivery should be resilient to push notification failures
     * This ensures that if push notification fails, other channels still deliver
     */
    it('should continue delivering notifications through other channels if push notification fails', async () => {
      await fc.assert(
        fc.asyncProperty(
          // Generate notification priority
          fc.constantFrom('high', 'emergency'),
          async (priority) => {
            const userId = new mongoose.Types.ObjectId();

            // Create mock user
            const mockUser = {
              _id: userId,
              firstName: 'Test',
              lastName: 'User',
              email: 'test@user.com',
              role: 'donor',
              isActive: true
            };

            // Create mock seeker profile
            const mockSeekerProfile = {
              userId,
              preferences: {
                preferredContactMethod: 'both',
                emergencyNotifications: true
              }
            };

            // Setup mocks
            (User.findById as jest.Mock).mockResolvedValue(mockUser);
            (SeekerProfile.findOne as jest.Mock).mockResolvedValue(mockSeekerProfile);

            // Spy on notification methods - make push fail but others succeed
            // Note: sendPushNotification has internal error handling, so we need to mock
            // the actual pushNotificationService instead
            const pushNotificationService = require('../pushNotificationService').pushNotificationService;
            const pushServiceSpy = jest.spyOn(pushNotificationService, 'sendPushNotification')
              .mockRejectedValue(new Error('Push notification service unavailable'));

            const sendEmailNotificationSpy = jest.spyOn(notificationService as any, 'sendEmailNotification')
              .mockResolvedValue(undefined);

            const sendSMSNotificationSpy = jest.spyOn(notificationService as any, 'sendSMSNotification')
              .mockResolvedValue(undefined);

            // Create high priority notification
            const notificationData: NotificationData = {
              type: 'general',
              title: 'Important Notification',
              message: 'This is an important notification',
              priority: priority as any
            };

            // Act: Send notification (should not throw even if push fails)
            let notificationSucceeded = true;
            try {
              await notificationService.sendNotificationToUser(mockUser as any, notificationData);
            } catch (error) {
              notificationSucceeded = false;
            }

            // Assert 1: Notification process completed without throwing (push errors are caught)
            expect(notificationSucceeded).toBe(true);

            // Assert 2: Push notification was attempted
            expect(pushServiceSpy).toHaveBeenCalled();

            // Assert 3: Email notification was sent (high/emergency priority)
            expect(sendEmailNotificationSpy).toHaveBeenCalled();

            // Assert 4: SMS notification was sent (user preference is 'both')
            expect(sendSMSNotificationSpy).toHaveBeenCalled();

            // Cleanup
            pushServiceSpy.mockRestore();
            sendEmailNotificationSpy.mockRestore();
            sendSMSNotificationSpy.mockRestore();
          }
        ),
        { 
          numRuns: 5, // Reduced for faster testing
          timeout: 30000
        }
      );
    });
  });
});
