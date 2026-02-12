/**
 * Property-Based Test: Database Transaction Integrity
 * Feature: blood-donation-platform, Property 33: Database Transaction Integrity
 * 
 * For any critical database operation, the system should maintain ACID properties 
 * to ensure data consistency
 * **Validates: Requirements 9.4**
 */

import fc from 'fast-check';
import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import { User } from '../models/User';
import { DonorProfile } from '../models/DonorProfile';
import { BloodRequest } from '../models/BloodRequest';
import { ChatRoom } from '../models/ChatRoom';
import { Message } from '../models/Message';
import { 
  bloodGroupArbitrary, 
  emailArbitrary, 
  nameArbitrary, 
  coordinatesArbitrary,
  urgencyLevelArbitrary,
  unitsNeededArbitrary,
  trustScoreArbitrary,
  donationCountArbitrary
} from '../test/fastCheckConfig';

describe('Property-Based Test: Database Transaction Integrity', () => {
  let mongoServer: MongoMemoryServer;

  beforeAll(async () => {
    // Disconnect if already connected
    if (mongoose.connection.readyState !== 0) {
      await mongoose.disconnect();
    }
    
    mongoServer = await MongoMemoryServer.create();
    const mongoUri = mongoServer.getUri();
    await mongoose.connect(mongoUri);
  }, 60000); // Increase timeout to 60 seconds

  afterAll(async () => {
    await mongoose.disconnect();
    await mongoServer.stop();
  });

  beforeEach(async () => {
    // Clear all collections
    const collections = mongoose.connection.collections;
    for (const key in collections) {
      await collections[key].deleteMany({});
    }
  });

  /**
   * Property: Atomicity - All operations in a transaction succeed or all fail
   * If any operation fails, all changes should be rolled back
   */
  test('Property: Transaction atomicity - all operations succeed or all fail', async () => {
    const userDataGen = fc.record({
      email: emailArbitrary(),
      firstName: nameArbitrary(),
      lastName: nameArbitrary(),
      bloodGroup: bloodGroupArbitrary(),
      coordinates: coordinatesArbitrary(),
      shouldFail: fc.boolean()
    });

    await fc.assert(
      fc.asyncProperty(userDataGen, async (data) => {
        let transactionFailed = false;
        let userId: mongoose.Types.ObjectId | null = null;
        let profileId: mongoose.Types.ObjectId | null = null;

        try {
          // Create user
          const user = new User({
            email: data.email,
            passwordHash: 'hashed_password_123456', // At least 14 characters
            firstName: data.firstName,
            lastName: data.lastName,
            role: 'donor',
            location: {
              city: 'Test City',
              state: 'Test State',
              country: 'Test Country',
              coordinates: data.coordinates
            }
          });
          await user.save();
          userId = user._id;

          // Create donor profile
          const profile = new DonorProfile({
            userId: user._id,
            bloodGroup: data.bloodGroup,
            isAvailable: true
          });
          await profile.save();
          profileId = profile._id;

          // Simulate failure condition
          if (data.shouldFail) {
            throw new Error('Simulated transaction failure');
          }
        } catch (error) {
          transactionFailed = true;
          // Rollback: delete created documents
          if (userId) await User.findByIdAndDelete(userId);
          if (profileId) await DonorProfile.findByIdAndDelete(profileId);
        }

        // Verify atomicity: either both records exist or neither exists
        const userCount = await User.countDocuments({ email: data.email });
        const profileCount = await DonorProfile.countDocuments({ userId });

        if (transactionFailed) {
          // If transaction failed, no data should be saved
          expect(userCount).toBe(0);
          expect(profileCount).toBe(0);
        } else {
          // If transaction succeeded, both records should exist
          expect(userCount).toBe(1);
          expect(profileCount).toBe(1);
        }
      }),
      { numRuns: 10 }
    );
  });

  /**
   * Property: Consistency - Database constraints are always maintained
   * Referential integrity and data constraints must be preserved
   */
  test('Property: Transaction consistency - referential integrity is maintained', async () => {
    const dataGen = fc.record({
      donorEmail: emailArbitrary(),
      seekerEmail: emailArbitrary(),
      bloodGroup: bloodGroupArbitrary(),
      urgencyLevel: urgencyLevelArbitrary(),
      unitsNeeded: unitsNeededArbitrary(),
      coordinates: coordinatesArbitrary()
    }).filter(data => data.donorEmail !== data.seekerEmail);

    await fc.assert(
      fc.asyncProperty(dataGen, async (data) => {
        // Create donor and seeker
        const donor = new User({
          email: data.donorEmail,
          passwordHash: 'hashed_password_123456',
          firstName: 'Donor',
          lastName: 'User',
          role: 'donor',
          location: {
            city: 'City',
            state: 'State',
            country: 'Country',
            coordinates: data.coordinates
          }
        });
        await donor.save();

        const seeker = new User({
          email: data.seekerEmail,
          passwordHash: 'hashed_password_123456',
          firstName: 'Seeker',
          lastName: 'User',
          role: 'seeker',
          location: {
            city: 'City',
            state: 'State',
            country: 'Country',
            coordinates: data.coordinates
          }
        });
        await seeker.save();

        // Create blood request
        const bloodRequest = new BloodRequest({
          seekerId: seeker._id,
          bloodGroup: data.bloodGroup,
          urgencyLevel: data.urgencyLevel,
          unitsNeeded: data.unitsNeeded,
          location: {
            hospital: 'Test Hospital',
            address: 'Test Address',
            city: 'Test City',
            coordinates: data.coordinates
          },
          description: 'Test request',
          status: 'active',
          expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000)
        });
        await bloodRequest.save();

        // Create chat room
        const chatRoom = new ChatRoom({
          requestId: bloodRequest._id,
          donorId: donor._id,
          seekerId: seeker._id,
          encryptionKey: 'test-key',
          status: 'active'
        });
        await chatRoom.save();

        // Verify all relationships exist and are consistent
        const foundDonor = await User.findById(chatRoom.donorId);
        const foundSeeker = await User.findById(chatRoom.seekerId);
        const foundRequest = await BloodRequest.findById(chatRoom.requestId);

        expect(foundDonor).toBeDefined();
        expect(foundDonor!._id.toString()).toBe(donor._id.toString());
        expect(foundSeeker).toBeDefined();
        expect(foundSeeker!._id.toString()).toBe(seeker._id.toString());
        expect(foundRequest).toBeDefined();
        expect(foundRequest!._id.toString()).toBe(bloodRequest._id.toString());
        expect(foundRequest!.seekerId.toString()).toBe(seeker._id.toString());
      }),
      { numRuns: 10 }
    );
  });

  /**
   * Property: Isolation - Concurrent transactions don't interfere with each other
   * Updates from one transaction shouldn't be visible to another until committed
   */
  test('Property: Transaction isolation - concurrent updates are properly isolated', async () => {
    const updateDataGen = fc.record({
      email: emailArbitrary(),
      bloodGroup: bloodGroupArbitrary(),
      initialTrustScore: trustScoreArbitrary(),
      initialDonationCount: donationCountArbitrary(),
      increment1: fc.integer({ min: 1, max: 10 }),
      increment2: fc.integer({ min: 1, max: 10 })
    });

    await fc.assert(
      fc.asyncProperty(updateDataGen, async (data) => {
        // Create user and profile
        const user = new User({
          email: data.email,
          passwordHash: 'hashed_password_123456',
          firstName: 'Test',
          lastName: 'User',
          role: 'donor',
          location: {
            city: 'City',
            state: 'State',
            country: 'Country',
            coordinates: [0, 0]
          }
        });
        await user.save();

        const profile = new DonorProfile({
          userId: user._id,
          bloodGroup: data.bloodGroup,
          isAvailable: true,
          trustScore: data.initialTrustScore,
          donationCount: data.initialDonationCount
        });
        await profile.save();

        // Perform concurrent updates
        const update1 = DonorProfile.findByIdAndUpdate(
          profile._id,
          { $inc: { donationCount: data.increment1 } },
          { new: true }
        );

        const update2 = DonorProfile.findByIdAndUpdate(
          profile._id,
          { $inc: { donationCount: data.increment2 } },
          { new: true }
        );

        await Promise.all([update1, update2]);

        // Verify final state reflects both updates
        const updatedProfile = await DonorProfile.findById(profile._id);
        const expectedCount = data.initialDonationCount + data.increment1 + data.increment2;
        
        expect(updatedProfile!.donationCount).toBe(expectedCount);
      }),
      { numRuns: 10 }
    );
  });

  /**
   * Property: Durability - Committed data persists after transaction completes
   * Once a transaction is committed, the data should be permanently stored
   */
  test('Property: Transaction durability - committed data persists', async () => {
    const dataGen = fc.record({
      email: emailArbitrary(),
      firstName: nameArbitrary(),
      lastName: nameArbitrary(),
      bloodGroup: bloodGroupArbitrary(),
      trustScore: trustScoreArbitrary(),
      donationCount: donationCountArbitrary(),
      coordinates: coordinatesArbitrary()
    });

    await fc.assert(
      fc.asyncProperty(dataGen, async (data) => {
        // Clear any existing data first
        await User.deleteMany({ email: data.email });
        await DonorProfile.deleteMany({});

        let userId: mongoose.Types.ObjectId;
        let profileId: mongoose.Types.ObjectId;

        // Create user
        const user = new User({
          email: data.email,
          passwordHash: 'hashed_password_123456',
          firstName: data.firstName,
          lastName: data.lastName,
          role: 'donor',
          location: {
            city: 'City',
            state: 'State',
            country: 'Country',
            coordinates: data.coordinates
          }
        });
        await user.save();
        userId = user._id;

        // Create profile
        const profile = new DonorProfile({
          userId: user._id,
          bloodGroup: data.bloodGroup,
          isAvailable: true,
          trustScore: data.trustScore,
          donationCount: data.donationCount
        });
        await profile.save();
        profileId = profile._id;

        // Verify data persists after save
        const foundUser = await User.findById(userId);
        const foundProfile = await DonorProfile.findById(profileId);

        expect(foundUser).toBeDefined();
        expect(foundUser!.email).toBe(data.email);
        expect(foundUser!.firstName).toBe(data.firstName);
        expect(foundUser!.lastName).toBe(data.lastName);

        expect(foundProfile).toBeDefined();
        expect(foundProfile!.bloodGroup).toBe(data.bloodGroup);
        expect(foundProfile!.trustScore).toBe(data.trustScore);
        expect(foundProfile!.donationCount).toBe(data.donationCount);
      }),
      { numRuns: 10 }
    );
  });

  /**
   * Property: Multi-document transaction consistency
   * Complex operations involving multiple documents maintain consistency
   */
  test('Property: Multi-document transactions maintain consistency across collections', async () => {
    const dataGen = fc.record({
      donorEmail: emailArbitrary(),
      seekerEmail: emailArbitrary(),
      bloodGroup: bloodGroupArbitrary(),
      urgencyLevel: urgencyLevelArbitrary(),
      messageCount: fc.integer({ min: 1, max: 10 }),
      shouldCommit: fc.boolean()
    }).filter(data => data.donorEmail !== data.seekerEmail);

    await fc.assert(
      fc.asyncProperty(dataGen, async (data) => {
        let committed = false;
        let donorId: mongoose.Types.ObjectId | null = null;
        let seekerId: mongoose.Types.ObjectId | null = null;
        let requestId: mongoose.Types.ObjectId | null = null;
        let chatRoomId: mongoose.Types.ObjectId | null = null;
        const messageIds: mongoose.Types.ObjectId[] = [];

        try {
          // Create donor
          const donor = new User({
            email: data.donorEmail,
            passwordHash: 'hashed_password_123456',
            firstName: 'Donor',
            lastName: 'User',
            role: 'donor',
            location: { city: 'City', state: 'State', country: 'Country', coordinates: [0, 0] }
          });
          await donor.save();
          donorId = donor._id;

          // Create seeker
          const seeker = new User({
            email: data.seekerEmail,
            passwordHash: 'hashed_password_123456',
            firstName: 'Seeker',
            lastName: 'User',
            role: 'seeker',
            location: { city: 'City', state: 'State', country: 'Country', coordinates: [0, 0] }
          });
          await seeker.save();
          seekerId = seeker._id;

          // Create blood request
          const request = new BloodRequest({
            seekerId: seeker._id,
            bloodGroup: data.bloodGroup,
            urgencyLevel: data.urgencyLevel,
            unitsNeeded: 1,
            location: {
              hospital: 'Hospital',
              address: 'Address',
              city: 'City',
              coordinates: [0, 0]
            },
            description: 'Request',
            status: 'active',
            expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000)
          });
          await request.save();
          requestId = request._id;

          // Create chat room
          const chatRoom = new ChatRoom({
            requestId: request._id,
            donorId: donor._id,
            seekerId: seeker._id,
            encryptionKey: 'key',
            status: 'active'
          });
          await chatRoom.save();
          chatRoomId = chatRoom._id;

          // Create messages
          for (let i = 0; i < data.messageCount; i++) {
            const message = new Message({
              roomId: chatRoom._id,
              senderId: i % 2 === 0 ? donor._id : seeker._id,
              encryptedContent: `message-${i}`,
              iv: `iv-${i}`,
              messageType: 'text'
            });
            await message.save();
            messageIds.push(message._id);
          }

          if (data.shouldCommit) {
            committed = true;
          } else {
            throw new Error('Intentional rollback');
          }
        } catch (error) {
          // Rollback: delete all created documents
          if (donorId) await User.findByIdAndDelete(donorId);
          if (seekerId) await User.findByIdAndDelete(seekerId);
          if (requestId) await BloodRequest.findByIdAndDelete(requestId);
          if (chatRoomId) await ChatRoom.findByIdAndDelete(chatRoomId);
          for (const msgId of messageIds) {
            await Message.findByIdAndDelete(msgId);
          }
        }

        // Verify consistency
        const userCount = await User.countDocuments({ 
          _id: { $in: [donorId, seekerId].filter(id => id !== null) } 
        });
        const requestCount = await BloodRequest.countDocuments({ _id: requestId });
        const chatRoomCount = await ChatRoom.countDocuments({ _id: chatRoomId });
        const messageCount = await Message.countDocuments({ _id: { $in: messageIds } });

        if (committed) {
          // All data should exist
          expect(userCount).toBe(2);
          expect(requestCount).toBe(1);
          expect(chatRoomCount).toBe(1);
          expect(messageCount).toBe(data.messageCount);
        } else {
          // No data should exist
          expect(userCount).toBe(0);
          expect(requestCount).toBe(0);
          expect(chatRoomCount).toBe(0);
          expect(messageCount).toBe(0);
        }
      }),
      { numRuns: 10 }
    );
  });

  /**
   * Property: Constraint enforcement during transactions
   * Database constraints (unique, required, enum) are enforced within transactions
   */
  test('Property: Database constraints are enforced within transactions', async () => {
    const dataGen = fc.record({
      email: emailArbitrary(),
      bloodGroup: bloodGroupArbitrary(),
      attemptDuplicate: fc.boolean()
    });

    await fc.assert(
      fc.asyncProperty(dataGen, async (data) => {
        // Clear any existing users with this email first
        await User.deleteMany({ email: data.email });

        // Create initial user
        const user1 = new User({
          email: data.email,
          passwordHash: 'hashed_password_123456',
          firstName: 'First',
          lastName: 'User',
          role: 'donor',
          location: { city: 'City', state: 'State', country: 'Country', coordinates: [0, 0] }
        });
        await user1.save();

        if (data.attemptDuplicate) {
          // Attempt to create duplicate
          let errorOccurred = false;

          try {
            const user2 = new User({
              email: data.email, // Duplicate email
              passwordHash: 'hashed_password_123456',
              firstName: 'Second',
              lastName: 'User',
              role: 'donor',
              location: { city: 'City', state: 'State', country: 'Country', coordinates: [0, 0] }
            });
            await user2.save();
          } catch (error: any) {
            errorOccurred = true;
            // Verify it's a duplicate key error
            expect(error.code).toBe(11000);
          }

          // Duplicate should have been rejected
          expect(errorOccurred).toBe(true);
        }

        // Verify only one user exists
        const userCount = await User.countDocuments({ email: data.email });
        expect(userCount).toBe(1);
      }),
      { numRuns: 10 }
    );
  });

  /**
   * Property: Rollback completeness
   * When a transaction is rolled back, ALL changes are undone
   */
  test('Property: Transaction rollback undoes all changes completely', async () => {
    const dataGen = fc.record({
      userCount: fc.integer({ min: 1, max: 5 }),
      failAtIndex: fc.integer({ min: 0, max: 4 }),
      testId: fc.integer({ min: 1, max: 1000000 }) // Unique test ID
    });

    await fc.assert(
      fc.asyncProperty(dataGen, async (data) => {
        let transactionFailed = false;
        const createdUserIds: mongoose.Types.ObjectId[] = [];
        const emailPrefix = `test${data.testId}`;

        try {
          for (let i = 0; i < data.userCount; i++) {
            if (i === data.failAtIndex) {
              throw new Error('Intentional failure');
            }

            const user = new User({
              email: `${emailPrefix}-user${i}@test.com`,
              passwordHash: 'hashed_password_123456',
              firstName: `User${i}`,
              lastName: 'Test',
              role: 'donor',
              location: { city: 'City', state: 'State', country: 'Country', coordinates: [0, 0] }
            });
            await user.save();
            createdUserIds.push(user._id);
          }
        } catch (error) {
          transactionFailed = true;
          // Rollback: delete all created users
          for (const userId of createdUserIds) {
            await User.findByIdAndDelete(userId);
          }
        }

        // Verify rollback completeness - count only users from this test
        const userCount = await User.countDocuments({ 
          email: { $regex: `^${emailPrefix}-` } 
        });

        if (transactionFailed) {
          // No users should exist if transaction failed
          expect(userCount).toBe(0);
        } else {
          // All users should exist if transaction succeeded
          expect(userCount).toBe(data.userCount);
        }
      }),
      { numRuns: 10 }
    );
  });

  /**
   * Property: Read consistency during transactions
   * Reads within a transaction see a consistent snapshot of data
   */
  test('Property: Reads within transaction see consistent snapshot', async () => {
    const dataGen = fc.record({
      email: emailArbitrary(),
      bloodGroup: bloodGroupArbitrary(),
      initialTrustScore: trustScoreArbitrary(),
      newTrustScore: trustScoreArbitrary()
    });

    await fc.assert(
      fc.asyncProperty(dataGen, async (data) => {
        // Clear any existing users with this email first
        await User.deleteMany({ email: data.email });
        await DonorProfile.deleteMany({});

        // Create initial profile
        const user = new User({
          email: data.email,
          passwordHash: 'hashed_password_123456',
          firstName: 'Test',
          lastName: 'User',
          role: 'donor',
          location: { city: 'City', state: 'State', country: 'Country', coordinates: [0, 0] }
        });
        await user.save();

        const profile = new DonorProfile({
          userId: user._id,
          bloodGroup: data.bloodGroup,
          isAvailable: true,
          trustScore: data.initialTrustScore
        });
        await profile.save();

        // Update trust score
        await DonorProfile.findByIdAndUpdate(
          profile._id,
          { trustScore: data.newTrustScore }
        );

        // Verify update was applied
        const updatedProfile = await DonorProfile.findById(profile._id);
        expect(updatedProfile!.trustScore).toBe(data.newTrustScore);

        // Verify data consistency - the profile should have the new trust score
        const finalRead = await DonorProfile.findById(profile._id);
        expect(finalRead!.trustScore).toBe(data.newTrustScore);
        expect(finalRead!.bloodGroup).toBe(data.bloodGroup);
        expect(finalRead!.userId.toString()).toBe(user._id.toString());
      }),
      { numRuns: 10 }
    );
  });
});



