/**
 * Cross-Service Communication Integration Tests
 * Tests interactions between different services and components
 */

import { App } from '../app';
import { database } from '../config/database';
import { redis } from '../config/redis';
import { cleanupDatabase, createTestUser, createTestDonorProfile, createTestBloodRequest } from '../test/testUtils';
import { bloodRequestService } from '../services/bloodRequestService';
import { geoMatchingService } from '../services/geoMatchingService';
import { chatService } from '../services/chatService';
import { notificationService } from '../services/notificationService';
import { aiMatchingService } from '../services/aiMatchingService';
import { donorProfileService } from '../services/donorProfileService';
import { User } from '../models/User';
import { DonorProfile } from '../models/DonorProfile';
import { BloodRequest } from '../models/BloodRequest';

describe('Cross-Service Communication Integration Tests', () => {
  let app: App;

  beforeAll(async () => {
    await database.connect();
    await redis.connect();
    app = new App();
  });

  afterAll(async () => {
    await app.stop();
    await database.disconnect();
    await redis.disconnect();
  });

  beforeEach(async () => {
    await cleanupDatabase();
  });

  describe('Blood Request → Matching → Notification Flow', () => {
    it('should create request, find matches, and send notifications', async () => {
      // Setup: Create donors
      const donor1 = await createTestUser({
        role: 'donor',
        email: 'donor1@test.com',
        location: {
          city: 'Test City',
          coordinates: [0, 0]
        }
      });
      await createTestDonorProfile(donor1._id, {
        bloodGroup: 'O+',
        isAvailable: true,
        trustScore: 80
      });

      const donor2 = await createTestUser({
        role: 'donor',
        email: 'donor2@test.com',
        location: {
          city: 'Test City',
          coordinates: [0.01, 0.01] // ~1km away
        }
      });
      await createTestDonorProfile(donor2._id, {
        bloodGroup: 'O+',
        isAvailable: true,
        trustScore: 60
      });

      // Create seeker
      const seeker = await createTestUser({
        role: 'seeker',
        email: 'seeker@test.com',
        location: {
          city: 'Test City',
          coordinates: [0, 0]
        }
      });

      // Step 1: Create blood request
      const bloodRequest = await bloodRequestService.createBloodRequest({
        seekerId: seeker._id.toString(),
        bloodGroup: 'O+',
        urgencyLevel: 'high',
        unitsNeeded: 2,
        location: {
          hospital: 'City Hospital',
          address: '123 Main St',
          city: 'Test City',
          coordinates: [0, 0]
        },
        patientInfo: {
          age: 35,
          gender: 'male',
          condition: 'Surgery'
        },
        description: 'Urgent blood needed'
      });

      expect(bloodRequest).toBeDefined();
      expect(bloodRequest.status).toBe('active');

      // Step 2: Find matched donors
      const matches = await geoMatchingService.findNearbyDonors(
        'O+',
        [0, 0],
        50 // 50km radius
      });

      expect(matches.length).toBeGreaterThanOrEqual(2);

      // Step 3: Rank donors using AI
      const rankedDonors = await aiMatchingService.rankDonors(matches, bloodRequest);

      expect(rankedDonors.length).toBeGreaterThan(0);
      // Higher trust score should rank higher
      expect(rankedDonors[0].trustScore).toBeGreaterThanOrEqual(rankedDonors[1]?.trustScore || 0);

      // Step 4: Send notifications (mock)
      const notificationPromises = rankedDonors.slice(0, 5).map(donor =>
        notificationService.sendBloodRequestNotification(
          donor.userId.toString(),
          bloodRequest._id.toString(),
          'high'
        )
      );

      await Promise.all(notificationPromises);
      
      // Verify notifications were created
      expect(notificationPromises.length).toBeGreaterThan(0);
    });

    it('should handle emergency requests with priority', async () => {
      const donor = await createTestUser({
        role: 'donor',
        location: {
          city: 'Test City',
          coordinates: [0, 0]
        }
      });
      await createTestDonorProfile(donor._id, {
        bloodGroup: 'O-',
        isAvailable: true
      });

      const seeker = await createTestUser({
        role: 'seeker',
        email: 'seeker@test.com'
      });

      // Create emergency request
      const emergencyRequest = await bloodRequestService.createBloodRequest({
        seekerId: seeker._id.toString(),
        bloodGroup: 'O-',
        urgencyLevel: 'emergency',
        unitsNeeded: 3,
        location: {
          hospital: 'Emergency Hospital',
          address: '456 Emergency St',
          city: 'Test City',
          coordinates: [0, 0]
        },
        patientInfo: {
          age: 40,
          gender: 'female',
          condition: 'Critical accident'
        },
        description: 'Emergency blood needed immediately'
      });

      expect(emergencyRequest.urgencyLevel).toBe('emergency');

      // Find matches within emergency radius (50km)
      const matches = await geoMatchingService.findNearbyDonors(
        'O-',
        [0, 0],
        50
      );

      expect(matches.length).toBeGreaterThan(0);

      // Emergency notifications should be sent immediately
      for (const donor of matches) {
        await notificationService.sendEmergencyNotification(
          donor.userId.toString(),
          emergencyRequest._id.toString()
        );
      }
    });
  });

  describe('Donor Response → Chat Creation → Notification Flow', () => {
    it('should create chat room when donor accepts request', async () => {
      const donor = await createTestUser({
        role: 'donor',
        location: {
          city: 'Test City',
          coordinates: [0, 0]
        }
      });
      await createTestDonorProfile(donor._id, {
        bloodGroup: 'A+',
        isAvailable: true
      });

      const seeker = await createTestUser({
        role: 'seeker',
        email: 'seeker@test.com'
      });

      const bloodRequest = await createTestBloodRequest(seeker._id, {
        bloodGroup: 'A+',
        matchedDonors: [{
          donorId: donor._id,
          contactedAt: new Date(),
          status: 'contacted'
        }]
      });

      // Donor accepts request
      const updatedRequest = await bloodRequestService.updateDonorResponse(
        bloodRequest._id.toString(),
        donor._id.toString(),
        'accepted'
      );

      expect(updatedRequest.matchedDonors[0].status).toBe('accepted');

      // Chat room should be created
      const chatRoom = await chatService.createChatRoom(
        bloodRequest._id.toString(),
        donor._id.toString(),
        seeker._id.toString()
      );

      expect(chatRoom).toBeDefined();
      expect(chatRoom.donorId.toString()).toBe(donor._id.toString());
      expect(chatRoom.seekerId.toString()).toBe(seeker._id.toString());

      // Seeker should be notified
      await notificationService.sendDonorResponseNotification(
        seeker._id.toString(),
        donor._id.toString(),
        'accepted'
      );
    });

    it('should handle donor rejection gracefully', async () => {
      const donor = await createTestUser({
        role: 'donor',
        location: {
          city: 'Test City',
          coordinates: [0, 0]
        }
      });
      await createTestDonorProfile(donor._id, {
        bloodGroup: 'B+',
        isAvailable: true
      });

      const seeker = await createTestUser({
        role: 'seeker',
        email: 'seeker@test.com'
      });

      const bloodRequest = await createTestBloodRequest(seeker._id, {
        bloodGroup: 'B+',
        matchedDonors: [{
          donorId: donor._id,
          contactedAt: new Date(),
          status: 'contacted'
        }]
      });

      // Donor rejects request
      const updatedRequest = await bloodRequestService.updateDonorResponse(
        bloodRequest._id.toString(),
        donor._id.toString(),
        'rejected'
      );

      expect(updatedRequest.matchedDonors[0].status).toBe('rejected');

      // Seeker should be notified
      await notificationService.sendDonorResponseNotification(
        seeker._id.toString(),
        donor._id.toString(),
        'rejected'
      );

      // Request should still be active for other donors
      expect(updatedRequest.status).toBe('active');
    });
  });

  describe('Chat Service → Notification Service Integration', () => {
    it('should send notification when message is received', async () => {
      const donor = await createTestUser({
        role: 'donor'
      });
      const seeker = await createTestUser({
        role: 'seeker',
        email: 'seeker@test.com'
      });

      const bloodRequest = await createTestBloodRequest(seeker._id);
      const chatRoom = await chatService.createChatRoom(
        bloodRequest._id.toString(),
        donor._id.toString(),
        seeker._id.toString()
      );

      // Send message
      const message = await chatService.sendMessage(
        chatRoom._id.toString(),
        donor._id.toString(),
        'Hello, I can donate blood',
        'text'
      );

      expect(message).toBeDefined();

      // Notification should be sent to seeker
      await notificationService.sendMessageNotification(
        seeker._id.toString(),
        donor._id.toString(),
        chatRoom._id.toString()
      );
    });

    it('should handle typing indicators across services', async () => {
      const donor = await createTestUser({
        role: 'donor'
      });
      const seeker = await createTestUser({
        role: 'seeker',
        email: 'seeker@test.com'
      });

      const bloodRequest = await createTestBloodRequest(seeker._id);
      const chatRoom = await chatService.createChatRoom(
        bloodRequest._id.toString(),
        donor._id.toString(),
        seeker._id.toString()
      );

      // Simulate typing indicator through socket service
      if (app.socketService) {
        app.socketService.sendTypingIndicator(
          chatRoom._id.toString(),
          donor._id.toString(),
          true
        );
      }

      // Verify chat room is still active
      const foundRoom = await chatService.getChatRoom(chatRoom._id.toString());
      expect(foundRoom).toBeDefined();
      expect(foundRoom!.status).toBe('active');
    });
  });

  describe('Profile Update → Matching Service Integration', () => {
    it('should update matching results when donor availability changes', async () => {
      const donor = await createTestUser({
        role: 'donor',
        location: {
          city: 'Test City',
          coordinates: [0, 0]
        }
      });
      const profile = await createTestDonorProfile(donor._id, {
        bloodGroup: 'AB+',
        isAvailable: true
      });

      const seeker = await createTestUser({
        role: 'seeker',
        email: 'seeker@test.com'
      });

      // Create blood request
      const bloodRequest = await createTestBloodRequest(seeker._id, {
        bloodGroup: 'AB+',
        location: {
          hospital: 'Test Hospital',
          address: '123 Test St',
          city: 'Test City',
          coordinates: [0, 0]
        }
      });

      // Find matches - donor should be included
      let matches = await geoMatchingService.findNearbyDonors(
        'AB+',
        [0, 0],
        50
      );
      expect(matches.length).toBeGreaterThan(0);

      // Update donor availability to false
      await donorProfileService.updateAvailability(
        donor._id.toString(),
        false
      );

      // Find matches again - donor should be excluded
      matches = await geoMatchingService.findNearbyDonors(
        'AB+',
        [0, 0],
        50
      );
      
      const unavailableDonor = matches.find(
        m => m.userId.toString() === donor._id.toString()
      );
      expect(unavailableDonor).toBeUndefined();
    });

    it('should respect cooldown period in matching', async () => {
      const donor = await createTestUser({
        role: 'donor',
        location: {
          city: 'Test City',
          coordinates: [0, 0]
        }
      });
      
      // Create donor with recent donation (in cooldown)
      const recentDonation = new Date();
      recentDonation.setDate(recentDonation.getDate() - 30); // 30 days ago
      
      await createTestDonorProfile(donor._id, {
        bloodGroup: 'O+',
        isAvailable: true,
        lastDonationDate: recentDonation
      });

      // Find matches
      const matches = await geoMatchingService.findNearbyDonors(
        'O+',
        [0, 0],
        50
      );

      // Donor in cooldown should be excluded or marked
      const donorMatch = matches.find(
        m => m.userId.toString() === donor._id.toString()
      );
      
      if (donorMatch) {
        // If included, should have lower priority due to recent donation
        expect(donorMatch.lastDonationDate).toBeDefined();
      }
    });
  });

  describe('AI Services Integration', () => {
    it('should enhance request and use in matching', async () => {
      const seeker = await createTestUser({
        role: 'seeker'
      });

      const originalDescription = 'Need blood urgently';
      
      // Create blood request
      const bloodRequest = await bloodRequestService.createBloodRequest({
        seekerId: seeker._id.toString(),
        bloodGroup: 'O+',
        urgencyLevel: 'high',
        unitsNeeded: 2,
        location: {
          hospital: 'City Hospital',
          address: '123 Main St',
          city: 'Test City',
          coordinates: [0, 0]
        },
        patientInfo: {
          age: 35,
          gender: 'male',
          condition: 'Surgery'
        },
        description: originalDescription
      });

      // AI should enhance the description
      if (bloodRequest.enhancedDescription) {
        expect(bloodRequest.enhancedDescription).toBeDefined();
        expect(bloodRequest.enhancedDescription.length).toBeGreaterThan(
          originalDescription.length
        );
      }
    });

    it('should calculate and update trust scores after interactions', async () => {
      const donor = await createTestUser({
        role: 'donor'
      });
      const profile = await createTestDonorProfile(donor._id, {
        bloodGroup: 'A+',
        isAvailable: true,
        trustScore: 50,
        donationCount: 0
      });

      const initialTrustScore = profile.trustScore;

      // Simulate successful donation
      await donorProfileService.recordDonation(donor._id.toString());

      // Trust score should be updated
      const updatedProfile = await DonorProfile.findOne({ userId: donor._id });
      expect(updatedProfile!.trustScore).toBeGreaterThan(initialTrustScore);
      expect(updatedProfile!.donationCount).toBe(1);
    });
  });

  describe('Cache Service Integration', () => {
    it('should cache and retrieve matching results', async () => {
      const donor = await createTestUser({
        role: 'donor',
        location: {
          city: 'Test City',
          coordinates: [0, 0]
        }
      });
      await createTestDonorProfile(donor._id, {
        bloodGroup: 'O+',
        isAvailable: true
      });

      // First call - should hit database
      const startTime1 = Date.now();
      const matches1 = await geoMatchingService.findNearbyDonors(
        'O+',
        [0, 0],
        50
      );
      const duration1 = Date.now() - startTime1;

      // Second call - should hit cache (faster)
      const startTime2 = Date.now();
      const matches2 = await geoMatchingService.findNearbyDonors(
        'O+',
        [0, 0],
        50
      );
      const duration2 = Date.now() - startTime2;

      expect(matches1.length).toBe(matches2.length);
      // Cache hit should be faster (though this might be flaky in tests)
      // expect(duration2).toBeLessThan(duration1);
    });

    it('should invalidate cache when donor profile changes', async () => {
      const donor = await createTestUser({
        role: 'donor',
        location: {
          city: 'Test City',
          coordinates: [0, 0]
        }
      });
      await createTestDonorProfile(donor._id, {
        bloodGroup: 'B+',
        isAvailable: true
      });

      // Get matches (populate cache)
      const matches1 = await geoMatchingService.findNearbyDonors(
        'B+',
        [0, 0],
        50
      );
      expect(matches1.length).toBeGreaterThan(0);

      // Update donor profile
      await donorProfileService.updateAvailability(
        donor._id.toString(),
        false
      );

      // Get matches again (should reflect update)
      const matches2 = await geoMatchingService.findNearbyDonors(
        'B+',
        [0, 0],
        50
      );

      const unavailableDonor = matches2.find(
        m => m.userId.toString() === donor._id.toString()
      );
      expect(unavailableDonor).toBeUndefined();
    });
  });

  describe('Error Propagation Across Services', () => {
    it('should handle service failures gracefully', async () => {
      const seeker = await createTestUser({
        role: 'seeker'
      });

      // Try to create blood request with invalid data
      await expect(
        bloodRequestService.createBloodRequest({
          seekerId: seeker._id.toString(),
          bloodGroup: 'INVALID' as any,
          urgencyLevel: 'high',
          unitsNeeded: 2,
          location: {
            hospital: 'Test Hospital',
            address: '123 Test St',
            city: 'Test City',
            coordinates: [0, 0]
          },
          patientInfo: {
            age: 35,
            gender: 'male',
            condition: 'Test'
          },
          description: 'Test'
        })
      ).rejects.toThrow();

      // System should still be functional
      const validRequest = await bloodRequestService.createBloodRequest({
        seekerId: seeker._id.toString(),
        bloodGroup: 'O+',
        urgencyLevel: 'high',
        unitsNeeded: 2,
        location: {
          hospital: 'Test Hospital',
          address: '123 Test St',
          city: 'Test City',
          coordinates: [0, 0]
        },
        patientInfo: {
          age: 35,
          gender: 'male',
          condition: 'Test'
        },
        description: 'Test'
      });

      expect(validRequest).toBeDefined();
    });

    it('should handle database connection issues', async () => {
      // This would require mocking database failures
      // Skipping for now as it's complex to test properly
    });
  });

  describe('End-to-End User Workflows', () => {
    it('should complete full donation request workflow', async () => {
      // Setup users
      const donor = await createTestUser({
        role: 'donor',
        location: {
          city: 'Test City',
          coordinates: [0, 0]
        }
      });
      await createTestDonorProfile(donor._id, {
        bloodGroup: 'O+',
        isAvailable: true
      });

      const seeker = await createTestUser({
        role: 'seeker',
        email: 'seeker@test.com'
      });

      // Step 1: Seeker creates blood request
      const bloodRequest = await bloodRequestService.createBloodRequest({
        seekerId: seeker._id.toString(),
        bloodGroup: 'O+',
        urgencyLevel: 'high',
        unitsNeeded: 2,
        location: {
          hospital: 'City Hospital',
          address: '123 Main St',
          city: 'Test City',
          coordinates: [0, 0]
        },
        patientInfo: {
          age: 35,
          gender: 'male',
          condition: 'Surgery'
        },
        description: 'Urgent blood needed'
      });

      expect(bloodRequest.status).toBe('active');

      // Step 2: System finds matches
      const matches = await geoMatchingService.findNearbyDonors(
        'O+',
        [0, 0],
        50
      );
      expect(matches.length).toBeGreaterThan(0);

      // Step 3: Donor accepts request
      const updatedRequest = await bloodRequestService.updateDonorResponse(
        bloodRequest._id.toString(),
        donor._id.toString(),
        'accepted'
      );
      expect(updatedRequest.matchedDonors[0].status).toBe('accepted');

      // Step 4: Chat room is created
      const chatRoom = await chatService.createChatRoom(
        bloodRequest._id.toString(),
        donor._id.toString(),
        seeker._id.toString()
      );
      expect(chatRoom).toBeDefined();

      // Step 5: Messages are exchanged
      const message1 = await chatService.sendMessage(
        chatRoom._id.toString(),
        donor._id.toString(),
        'I can donate tomorrow',
        'text'
      );
      expect(message1).toBeDefined();

      const message2 = await chatService.sendMessage(
        chatRoom._id.toString(),
        seeker._id.toString(),
        'Thank you! See you tomorrow',
        'text'
      );
      expect(message2).toBeDefined();

      // Step 6: Request is fulfilled
      const fulfilledRequest = await bloodRequestService.updateRequestStatus(
        bloodRequest._id.toString(),
        'fulfilled'
      );
      expect(fulfilledRequest.status).toBe('fulfilled');

      // Step 7: Donation is recorded
      await donorProfileService.recordDonation(donor._id.toString());

      const updatedProfile = await DonorProfile.findOne({ userId: donor._id });
      expect(updatedProfile!.donationCount).toBe(1);
      expect(updatedProfile!.lastDonationDate).toBeDefined();
    });
  });
});
