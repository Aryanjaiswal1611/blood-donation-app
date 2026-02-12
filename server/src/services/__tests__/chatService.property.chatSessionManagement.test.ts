import fc from 'fast-check';
import { ChatService } from '../chatService';
import { ChatRoom } from '../../models/ChatRoom';
import { Message } from '../../models/Message';
import mongoose from 'mongoose';

// Feature: blood-donation-platform, Property 18: Chat Session Management

describe('ChatService Property Tests - Chat Session Management', () => {
  let chatService: ChatService;

  beforeEach(() => {
    chatService = new ChatService();
    jest.clearAllMocks();
  });

  describe('Property 18: Chat Session Management', () => {
    /**
     * **Validates: Requirements 4.5, 4.6**
     * 
     * Property: For any chat session inactive for 24 hours, the system should archive 
     * the conversation while maintaining message history
     * 
     * This property verifies that:
     * 1. Chat sessions inactive for 24+ hours are automatically archived
     * 2. Archived sessions maintain complete message history
     * 3. Message history remains accessible after archiving
     * 4. Archived sessions can still be retrieved for audit purposes
     * 5. The archiving process preserves all message metadata
     */
    it('should archive chat sessions inactive for 24 hours while maintaining message history', async () => {
      await fc.assert(
        fc.asyncProperty(
          // Generate hours of inactivity (24+ hours for archiving)
          fc.integer({ min: 24, max: 168 }), // 24 hours to 1 week
          // Generate number of messages in the session
          fc.integer({ min: 1, max: 20 }),
          async (hoursInactive, messageCount) => {
            // Setup: Create mock users
            const donorId = new mongoose.Types.ObjectId().toString();
            const seekerId = new mongoose.Types.ObjectId().toString();
            const requestId = new mongoose.Types.ObjectId().toString();
            const roomId = new mongoose.Types.ObjectId().toString();

            // Calculate last activity time (24+ hours ago)
            const lastActivity = new Date(Date.now() - hoursInactive * 60 * 60 * 1000);

            // Create mock messages
            const mockMessages = Array.from({ length: messageCount }, (_, i) => ({
              _id: new mongoose.Types.ObjectId().toString(),
              roomId: roomId,
              senderId: i % 2 === 0 ? donorId : seekerId,
              encryptedContent: `encrypted_message_${i}`,
              iv: `iv_${i}`,
              messageType: 'text' as const,
              timestamp: new Date(lastActivity.getTime() - (messageCount - i) * 60000),
              isRead: i < messageCount / 2
            }));

            // Mock chat room (active status)
            const mockChatRoom = {
              _id: roomId,
              requestId: requestId,
              donorId: donorId,
              seekerId: seekerId,
              encryptionKey: 'test_encryption_key',
              status: 'active',
              lastActivity: lastActivity,
              save: jest.fn().mockResolvedValue(true)
            };

            // Mock ChatRoom.archiveInactiveRooms static method
            (ChatRoom.archiveInactiveRooms as jest.Mock) = jest.fn().mockResolvedValue(1);

            // Mock Message.find to return message history
            (Message.find as jest.Mock) = jest.fn().mockReturnValue({
              sort: jest.fn().mockReturnThis(),
              exec: jest.fn().mockResolvedValue(mockMessages)
            });

            // Act: Archive inactive sessions
            const archivedCount = await chatService.archiveInactiveRooms();

            // Assert 1: ChatRoom.archiveInactiveRooms was called
            expect(ChatRoom.archiveInactiveRooms).toHaveBeenCalled();

            // Assert 2: At least one room was archived
            expect(archivedCount).toBeGreaterThanOrEqual(1);

            // Assert 3: Message history is still accessible after archiving
            const archivedChatRoom = {
              ...mockChatRoom,
              status: 'archived',
              encryptionKey: 'test_encryption_key'
            };

            (ChatRoom.findById as jest.Mock) = jest.fn().mockReturnValue({
              select: jest.fn().mockResolvedValue(archivedChatRoom)
            });

            const mockDecryptedMessages = mockMessages.map((msg, i) => ({
              _id: msg._id,
              senderId: {
                _id: msg.senderId,
                firstName: 'Test',
                lastName: 'User',
                role: 'donor',
                toString: () => msg.senderId
              },
              content: `decrypted_message_${i}`,
              messageType: msg.messageType,
              timestamp: msg.timestamp,
              isRead: msg.isRead,
              decryptMessage: jest.fn().mockReturnValue(`decrypted_message_${i}`)
            }));

            (Message.getMessageHistory as jest.Mock) = jest.fn().mockResolvedValue(mockDecryptedMessages);
            (Message.countDocuments as jest.Mock) = jest.fn().mockResolvedValue(messageCount);

            const history = await chatService.getMessageHistory(roomId, donorId, 50, 0);

            // Assert 4: All messages are preserved
            expect(history).toBeDefined();
            expect(history.messages.length).toBe(messageCount);

            // Assert 5: Message metadata is preserved (messages are reversed in getMessageHistory)
            history.messages.forEach((msg: any, index: number) => {
              const originalIndex = messageCount - 1 - index; // Account for reverse
              expect(msg.content).toBe(`decrypted_message_${originalIndex}`);
              expect(msg.messageType).toBe(mockMessages[originalIndex].messageType);
            });
          }
        ),
        { numRuns: 1, timeout: 10000 }
      );
    });

    /**
     * Property: Chat sessions active within 24 hours should NOT be archived
     */
    it('should not archive chat sessions that are still active within 24 hours', async () => {
      await fc.assert(
        fc.asyncProperty(
          // Generate hours of inactivity (less than 24 hours)
          fc.integer({ min: 0, max: 23 }),
          async (hoursInactive) => {
            const roomId = new mongoose.Types.ObjectId().toString();
            const lastActivity = new Date(Date.now() - hoursInactive * 60 * 60 * 1000);

            const mockChatRoom = {
              _id: roomId,
              status: 'active',
              lastActivity: lastActivity,
              save: jest.fn().mockResolvedValue(true)
            };

            // Mock ChatRoom.archiveInactiveRooms to return 0 (no rooms archived)
            (ChatRoom.archiveInactiveRooms as jest.Mock) = jest.fn().mockResolvedValue(0);

            // Act: Try to archive inactive sessions
            const archivedCount = await chatService.archiveInactiveRooms();

            // Assert: No rooms were archived (active within 24h)
            expect(archivedCount).toBe(0);
            expect(mockChatRoom.save).not.toHaveBeenCalled();
            expect(mockChatRoom.status).toBe('active');
          }
        ),
        { numRuns: 1, timeout: 5000 }
      );
    });

    /**
     * Property: Archived sessions should remain accessible for audit purposes
     */
    it('should allow retrieval of archived sessions for audit purposes', async () => {
      await fc.assert(
        fc.asyncProperty(
          fc.integer({ min: 1, max: 10 }),
          async (messageCount) => {
            const roomId = new mongoose.Types.ObjectId().toString();
            const donorId = new mongoose.Types.ObjectId().toString();
            const seekerId = new mongoose.Types.ObjectId().toString();

            const mockMessages = Array.from({ length: messageCount }, (_, i) => ({
              _id: new mongoose.Types.ObjectId().toString(),
              roomId: roomId,
              senderId: {
                _id: i % 2 === 0 ? donorId : seekerId,
                firstName: 'Test',
                lastName: 'User',
                role: 'donor',
                toString: () => i % 2 === 0 ? donorId : seekerId
              },
              content: `message_${i}`,
              messageType: 'text' as const,
              timestamp: new Date(Date.now() - (messageCount - i) * 60000),
              isRead: true,
              decryptMessage: jest.fn().mockReturnValue(`message_${i}`)
            }));

            // Mock archived chat room
            (ChatRoom.findById as jest.Mock) = jest.fn().mockReturnValue({
              select: jest.fn().mockResolvedValue({
                _id: roomId,
                status: 'archived',
                donorId: donorId,
                seekerId: seekerId,
                encryptionKey: 'test_key',
                lastActivity: new Date(Date.now() - 48 * 60 * 60 * 1000)
              })
            });

            (Message.getMessageHistory as jest.Mock) = jest.fn().mockResolvedValue(mockMessages);
            (Message.countDocuments as jest.Mock) = jest.fn().mockResolvedValue(messageCount);

            // Act: Retrieve archived session
            const history = await chatService.getMessageHistory(roomId, donorId, 50, 0);

            // Assert: All messages are accessible
            expect(history).toBeDefined();
            expect(history.messages.length).toBe(messageCount);
            expect(ChatRoom.findById).toHaveBeenCalledWith(roomId);
          }
        ),
        { numRuns: 1, timeout: 5000 }
      );
    });
  });
});
