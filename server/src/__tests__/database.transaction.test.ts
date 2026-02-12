/**
 * Database Transaction and Consistency Tests
 * Tests ACID properties, transaction handling, and data consistency
 */

import mongoose from 'mongoose';
import { database } from '../config/database';
import { User } from '../models/User';
import { DonorProfile } from '../models/DonorProfile';
import { BloodRequest } from '../models/BloodRequest';
import { ChatRoom } from '../models/ChatRoom';
import { Message } from '../models/Message';
import { cleanupDatabase, createTestUser, createTestDonorProfile, createTestBloodRequest } from '../test/testUtils';

describe('Database Transaction and Consistency Tests', () => {
  beforeAll(async () => {
    await database.connect();
  });

  afterAll(async () => {
    await database.disconnect();
  });

  beforeEach(async () => {
    await cleanupDatabase();
  });

  describe('ACID Properties - Atomicity', () => {
    it('should rollback all changes if transaction fails', async () => {
      const session = await mongoose.startSession();
      session.startTransaction();

      try {
        // Create user
        const user = new User({
          email: 'test@example.com',
          passwordHash: 'hashed',
          firstName: 'Test',
          lastName: 'User',
          role: 'donor',
          location: {
            city: 'Test City',
            coordinates: [0, 0]
          }
        });
        await user.save({ session });

        // Create donor profile
        const profile = new DonorProfile({
          userId: user._id,
          bloodGroup: 'O+',
          isAvailable: true
        });
        await profile.save({ session });

        // Intentionally cause an error
        throw new Error('Simulated error');
      } catch (error) {
        await session.abortTransaction();
      } finally {
        session.endSession();
      }

      // Verify no data was saved
      const userCount = await User.countDocuments();
      const profileCount = await DonorProfile.countDocuments();
      
      expect(userCount).toBe(0);
      expect(profileCount).toBe(0);
    });

    it('should commit all changes if transaction succeeds', async () => {
      const session = await mongoose.startSession();
      session.startTransaction();

      try {
        const user = new User({
          email: 'test@example.com',
          passwordHash: 'hashed',
          firstName: 'Test',
          lastName: 'User',
          role: 'donor',
          location: {
            city: 'Test City',
            coordinates: [0, 0]
          }
        });
        await user.save({ session });

        const profile = new DonorProfile({
          userId: user._id,
          bloodGroup: 'O+',
          isAvailable: true
        });
        await profile.save({ session });

        await session.commitTransaction();
      } finally {
        session.endSession();
      }

      const userCount = await User.countDocuments();
      const profileCount = await DonorProfile.countDocuments();
      
      expect(userCount).toBe(1);
      expect(profileCount).toBe(1);
    });
  });

  describe('ACID Properties - Consistency', () => {
    it('should maintain referential integrity between User and DonorProfile', async () => {
      const user = await createTestUser({ role: 'donor' });
      const profile = await createTestDonorProfile(user._id);

      // Verify relationship
      const foundProfile = await DonorProfile.findOne({ userId: user._id });
      expect(foundProfile).toBeDefined();
      expect(foundProfile!.userId.toString()).toBe(user._id.toString());

      // Verify user exists
      const foundUser = await User.findById(foundProfile!.userId);
      expect(foundUser).toBeDefined();
    });

    it('should maintain referential integrity in ChatRoom relationships', async () => {
      const donor = await createTestUser({ role: 'donor' });
      const seeker = await createTestUser({ role: 'seeker', email: 'seeker@test.com' });
      const bloodRequest = await createTestBloodRequest(seeker._id);

      const chatRoom = new ChatRoom({
        requestId: bloodRequest._id,
        donorId: donor._id,
        seekerId: seeker._id,
        encryptionKey: 'test-key',
        status: 'active'
      });
      await chatRoom.save();

      // Verify all relationships exist
      const foundDonor = await User.findById(chatRoom.donorId);
      const foundSeeker = await User.findById(chatRoom.seekerId);
      const foundRequest = await BloodRequest.findById(chatRoom.requestId);

      expect(foundDonor).toBeDefined();
      expect(foundSeeker).toBeDefined();
      expect(foundRequest).toBeDefined();
    });

    it('should enforce blood group enum constraints', async () => {
      const user = await createTestUser({ role: 'donor' });

      await expect(
        DonorProfile.create({
          userId: user._id,
          bloodGroup: 'INVALID' as any,
          isAvailable: true
        })
      ).rejects.toThrow();
    });

    it('should enforce required fields', async () => {
      await expect(
        User.create({
          email: 'test@example.com',
          // Missing required fields
        })
      ).rejects.toThrow();
    });
  });

  describe('ACID Properties - Isolation', () => {
    it('should handle concurrent updates without conflicts', async () => {
      const user = await createTestUser({ role: 'donor' });
      const profile = await createTestDonorProfile(user._id, {
        donationCount: 0
      });

      // Simulate concurrent updates
      const update1 = DonorProfile.findByIdAndUpdate(
        profile._id,
        { $inc: { donationCount: 1 } },
        { new: true }
      );

      const update2 = DonorProfile.findByIdAndUpdate(
        profile._id,
        { $inc: { donationCount: 1 } },
        { new: true }
      );

      await Promise.all([update1, update2]);

      const updatedProfile = await DonorProfile.findById(profile._id);
      expect(updatedProfile!.donationCount).toBe(2);
    });

    it('should prevent dirty reads during transactions', async () => {
      const user = await createTestUser({ role: 'donor' });
      const profile = await createTestDonorProfile(user._id, {
        trustScore: 50
      });

      const session = await mongoose.startSession();
      session.startTransaction();

      try {
        // Update in transaction
        await DonorProfile.findByIdAndUpdate(
          profile._id,
          { trustScore: 100 },
          { session }
        );

        // Read outside transaction should see old value
        const outsideRead = await DonorProfile.findById(profile._id);
        expect(outsideRead!.trustScore).toBe(50);

        await session.commitTransaction();

        // After commit, should see new value
        const afterCommit = await DonorProfile.findById(profile._id);
        expect(afterCommit!.trustScore).toBe(100);
      } finally {
        session.endSession();
      }
    });
  });

  describe('ACID Properties - Durability', () => {
    it('should persist data after successful write', async () => {
      const user = await createTestUser({ role: 'donor' });
      const userId = user._id;

      // Verify data persists
      const foundUser = await User.findById(userId);
      expect(foundUser).toBeDefined();
      expect(foundUser!.email).toBe(user.email);
    });

    it('should maintain data integrity after multiple operations', async () => {
      const user = await createTestUser({ role: 'donor' });
      const profile = await createTestDonorProfile(user._id);

      // Perform multiple updates
      await DonorProfile.findByIdAndUpdate(profile._id, { donationCount: 1 });
      await DonorProfile.findByIdAndUpdate(profile._id, { donationCount: 2 });
      await DonorProfile.findByIdAndUpdate(profile._id, { donationCount: 3 });

      const finalProfile = await DonorProfile.findById(profile._id);
      expect(finalProfile!.donationCount).toBe(3);
    });
  });

  describe('Data Consistency Across Collections', () => {
    it('should maintain consistency when creating blood request with matched donors', async () => {
      const donor = await createTestUser({ role: 'donor' });
      await createTestDonorProfile(donor._id, { bloodGroup: 'O+' });
      
      const seeker = await createTestUser({ role: 'seeker', email: 'seeker@test.com' });
      
      const bloodRequest = await createTestBloodRequest(seeker._id, {
        bloodGroup: 'O+',
        matchedDonors: [{
          donorId: donor._id,
          contactedAt: new Date(),
          status: 'contacted'
        }]
      });

      // Verify donor exists in matched donors
      const foundRequest = await BloodRequest.findById(bloodRequest._id);
      expect(foundRequest!.matchedDonors).toHaveLength(1);
      expect(foundRequest!.matchedDonors[0].donorId.toString()).toBe(donor._id.toString());

      // Verify donor profile exists
      const donorProfile = await DonorProfile.findOne({ userId: donor._id });
      expect(donorProfile).toBeDefined();
    });

    it('should maintain message count consistency in chat rooms', async () => {
      const donor = await createTestUser({ role: 'donor' });
      const seeker = await createTestUser({ role: 'seeker', email: 'seeker@test.com' });
      const bloodRequest = await createTestBloodRequest(seeker._id);

      const chatRoom = new ChatRoom({
        requestId: bloodRequest._id,
        donorId: donor._id,
        seekerId: seeker._id,
        encryptionKey: 'test-key',
        status: 'active'
      });
      await chatRoom.save();

      // Create multiple messages
      await Promise.all([
        Message.create({
          roomId: chatRoom._id,
          senderId: donor._id,
          encryptedContent: 'msg1',
          iv: 'iv1',
          messageType: 'text'
        }),
        Message.create({
          roomId: chatRoom._id,
          senderId: seeker._id,
          encryptedContent: 'msg2',
          iv: 'iv2',
          messageType: 'text'
        }),
        Message.create({
          roomId: chatRoom._id,
          senderId: donor._id,
          encryptedContent: 'msg3',
          iv: 'iv3',
          messageType: 'text'
        })
      ]);

      // Verify message count
      const messageCount = await Message.countDocuments({ roomId: chatRoom._id });
      expect(messageCount).toBe(3);
    });

    it('should handle cascading updates correctly', async () => {
      const user = await createTestUser({ role: 'donor' });
      await createTestDonorProfile(user._id);

      // Update user
      await User.findByIdAndUpdate(user._id, { isVerified: true });

      // Profile should still reference the same user
      const updatedProfile = await DonorProfile.findOne({ userId: user._id });
      expect(updatedProfile!.userId.toString()).toBe(user._id.toString());

      const updatedUser = await User.findById(user._id);
      expect(updatedUser!.isVerified).toBe(true);
    });
  });

  describe('Concurrent Operations', () => {
    it('should handle concurrent blood request creation', async () => {
      const seeker = await createTestUser({ role: 'seeker' });

      const requests = await Promise.all([
        createTestBloodRequest(seeker._id, { bloodGroup: 'A+' }),
        createTestBloodRequest(seeker._id, { bloodGroup: 'B+' }),
        createTestBloodRequest(seeker._id, { bloodGroup: 'O+' })
      ]);

      expect(requests).toHaveLength(3);
      
      const count = await BloodRequest.countDocuments({ seekerId: seeker._id });
      expect(count).toBe(3);
    });

    it('should handle concurrent profile updates', async () => {
      const user = await createTestUser({ role: 'donor' });
      const profile = await createTestDonorProfile(user._id, {
        donationCount: 0,
        trustScore: 50
      });

      await Promise.all([
        DonorProfile.findByIdAndUpdate(profile._id, { $inc: { donationCount: 1 } }),
        DonorProfile.findByIdAndUpdate(profile._id, { $inc: { trustScore: 5 } }),
        DonorProfile.findByIdAndUpdate(profile._id, { isAvailable: false })
      ]);

      const updatedProfile = await DonorProfile.findById(profile._id);
      expect(updatedProfile!.donationCount).toBe(1);
      expect(updatedProfile!.trustScore).toBe(55);
      expect(updatedProfile!.isAvailable).toBe(false);
    });

    it('should handle concurrent message creation in same room', async () => {
      const donor = await createTestUser({ role: 'donor' });
      const seeker = await createTestUser({ role: 'seeker', email: 'seeker@test.com' });
      const bloodRequest = await createTestBloodRequest(seeker._id);

      const chatRoom = new ChatRoom({
        requestId: bloodRequest._id,
        donorId: donor._id,
        seekerId: seeker._id,
        encryptionKey: 'test-key',
        status: 'active'
      });
      await chatRoom.save();

      const messagePromises = Array(10).fill(null).map((_, i) =>
        Message.create({
          roomId: chatRoom._id,
          senderId: i % 2 === 0 ? donor._id : seeker._id,
          encryptedContent: `message-${i}`,
          iv: `iv-${i}`,
          messageType: 'text'
        })
      );

      await Promise.all(messagePromises);

      const messageCount = await Message.countDocuments({ roomId: chatRoom._id });
      expect(messageCount).toBe(10);
    });
  });

  describe('Index Performance and Consistency', () => {
    it('should use geospatial index for location queries', async () => {
      await Promise.all([
        createTestUser({
          role: 'donor',
          email: 'donor1@test.com',
          location: {
            city: 'City1',
            state: 'State1',
            country: 'Country1',
            coordinates: [0, 0]
          }
        }),
        createTestUser({
          role: 'donor',
          email: 'donor2@test.com',
          location: {
            city: 'City2',
            state: 'State2',
            country: 'Country2',
            coordinates: [1, 1]
          }
        })
      ]);

      // Query using geospatial index
      const nearbyUsers = await User.find({
        'location.coordinates': {
          $near: {
            $geometry: {
              type: 'Point',
              coordinates: [0, 0]
            },
            $maxDistance: 200000 // 200km
          }
        }
      });

      expect(nearbyUsers.length).toBeGreaterThan(0);
    });

    it('should use compound index for blood request queries', async () => {
      const seeker = await createTestUser({ role: 'seeker' });
      
      await Promise.all([
        createTestBloodRequest(seeker._id, {
          bloodGroup: 'O+',
          status: 'active',
          urgencyLevel: 'high'
        }),
        createTestBloodRequest(seeker._id, {
          bloodGroup: 'A+',
          status: 'active',
          urgencyLevel: 'medium'
        }),
        createTestBloodRequest(seeker._id, {
          bloodGroup: 'O+',
          status: 'fulfilled',
          urgencyLevel: 'low'
        })
      ]);

      // Query using compound index
      const activeOPositive = await BloodRequest.find({
        bloodGroup: 'O+',
        status: 'active'
      });

      expect(activeOPositive).toHaveLength(1);
      expect(activeOPositive[0].urgencyLevel).toBe('high');
    });
  });

  describe('Data Validation and Constraints', () => {
    it('should enforce unique email constraint', async () => {
      await createTestUser({ email: 'unique@test.com' });

      await expect(
        createTestUser({ email: 'unique@test.com' })
      ).rejects.toThrow();
    });

    it('should enforce unique donor profile per user', async () => {
      const user = await createTestUser({ role: 'donor' });
      await createTestDonorProfile(user._id);

      await expect(
        createTestDonorProfile(user._id)
      ).rejects.toThrow();
    });

    it('should validate blood group compatibility', async () => {
      const validGroups = ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'];
      
      for (const group of validGroups) {
        const profile = new DonorProfile({
          userId: new mongoose.Types.ObjectId(),
          bloodGroup: group,
          isAvailable: true
        });
        
        const error = profile.validateSync();
        expect(error).toBeUndefined();
      }
    });

    it('should validate urgency level enum', async () => {
      const seeker = await createTestUser({ role: 'seeker' });

      const validLevels = ['low', 'medium', 'high', 'emergency'];
      
      for (const level of validLevels) {
        const request = await createTestBloodRequest(seeker._id, {
          urgencyLevel: level as any
        });
        expect(request.urgencyLevel).toBe(level);
      }
    });
  });

  describe('Error Recovery', () => {
    it('should recover from duplicate key errors', async () => {
      const email = 'duplicate@test.com';
      await createTestUser({ email });

      try {
        await createTestUser({ email });
      } catch (error: any) {
        expect(error.code).toBe(11000); // MongoDB duplicate key error
      }

      // Should still be able to create users with different emails
      const newUser = await createTestUser({ email: 'different@test.com' });
      expect(newUser).toBeDefined();
    });

    it('should handle validation errors gracefully', async () => {
      try {
        await User.create({
          email: 'invalid-user',
          // Missing required fields
        });
      } catch (error) {
        expect(error).toBeDefined();
      }

      // Database should still be functional
      const user = await createTestUser({ email: 'valid@test.com' });
      expect(user).toBeDefined();
    });
  });
});
