import { ChatRoom } from '../models/ChatRoom';
import { Message } from '../models/Message';
import { User } from '../models/User';
import { BloodRequest } from '../models/BloodRequest';
import mongoose from 'mongoose';

export interface ChatRoomInfo {
  _id: string;
  requestId: string;
  donorId: string;
  seekerId: string;
  status: 'active' | 'archived' | 'blocked';
  lastActivity: Date;
  createdAt: Date;
  unreadCount?: number;
  participants?: {
    donor?: {
      _id: string;
      firstName: string;
      lastName: string;
      role: string;
    };
    seeker?: {
      _id: string;
      firstName: string;
      lastName: string;
      role: string;
    };
  };
  bloodRequest?: {
    _id: string;
    bloodGroup: string;
    urgencyLevel: string;
    unitsNeeded: number;
    status: string;
  };
}

export interface MessageHistory {
  messages: Array<{
    _id: string;
    senderId: string;
    sender: {
      _id: string;
      firstName: string;
      lastName: string;
      role: string;
    };
    content: string;
    messageType: 'text' | 'system' | 'request_update';
    timestamp: Date;
    isRead: boolean;
  }>;
  hasMore: boolean;
  totalCount: number;
}

export class ChatService {
  /**
   * Create a new chat room for donor-seeker communication
   * Implements requirement 4.1: enable real-time messaging between parties
   */
  async createChatRoom(
    requestId: string,
    donorId: string,
    seekerId: string
  ): Promise<ChatRoomInfo> {
    try {
      // Validate that the blood request exists and is active
      const bloodRequest = await BloodRequest.findById(requestId);
      if (!bloodRequest) {
        throw new Error('Blood request not found');
      }

      if (bloodRequest.status !== 'active') {
        throw new Error('Cannot create chat room for inactive blood request');
      }

      // Validate that the seeker owns this request
      if (bloodRequest.seekerId.toString() !== seekerId) {
        throw new Error('Seeker is not authorized for this blood request');
      }

      // Validate that both users exist and are active
      const [donor, seeker] = await Promise.all([
        User.findById(donorId),
        User.findById(seekerId),
      ]);

      if (!donor || !donor.isActive) {
        throw new Error('Donor not found or inactive');
      }

      if (!seeker || !seeker.isActive) {
        throw new Error('Seeker not found or inactive');
      }

      if (donor.role !== 'donor') {
        throw new Error('User is not a donor');
      }

      if (seeker.role !== 'seeker') {
        throw new Error('User is not a seeker');
      }

      // Create or reactivate chat room
      const chatRoom = await ChatRoom.createChatRoom(
        requestId,
        donorId,
        seekerId
      );

      // Send welcome system message for new rooms
      if (chatRoom.createdAt.getTime() === chatRoom.updatedAt.getTime()) {
        const welcomeMessage = `Welcome to the chat room! ${seeker.firstName} has requested ${bloodRequest.unitsNeeded} unit(s) of ${bloodRequest.bloodGroup} blood. Please coordinate the donation details here.`;

        await this.sendSystemMessage(
          chatRoom._id.toString(),
          welcomeMessage,
          'system'
        );
      }

      // Return chat room info with participants
      return {
        _id: chatRoom._id.toString(),
        requestId: chatRoom.requestId.toString(),
        donorId: chatRoom.donorId.toString(),
        seekerId: chatRoom.seekerId.toString(),
        status: chatRoom.status,
        lastActivity: chatRoom.lastActivity,
        createdAt: chatRoom.createdAt,
        participants: {
          donor: {
            _id: donor._id.toString(),
            firstName: donor.firstName,
            lastName: donor.lastName,
            role: donor.role,
          },
          seeker: {
            _id: seeker._id.toString(),
            firstName: seeker.firstName,
            lastName: seeker.lastName,
            role: seeker.role,
          },
        },
        bloodRequest: {
          _id: bloodRequest._id.toString(),
          bloodGroup: bloodRequest.bloodGroup,
          urgencyLevel: bloodRequest.urgencyLevel,
          unitsNeeded: bloodRequest.unitsNeeded,
          status: bloodRequest.status,
        },
      };
    } catch (error) {
      console.error('Error creating chat room:', error);
      throw error;
    }
  }

  /**
   * Get chat rooms for a user
   */
  async getUserChatRooms(
    userId: string,
    status: 'active' | 'archived' | 'all' = 'active'
  ): Promise<ChatRoomInfo[]> {
    try {
      const user = await User.findById(userId);
      if (!user) {
        throw new Error('User not found');
      }

      // Build query based on user role
      const query: any = {
        $or: [
          { donorId: new mongoose.Types.ObjectId(userId) },
          { seekerId: new mongoose.Types.ObjectId(userId) },
        ],
      };

      if (status !== 'all') {
        query.status = status;
      }

      // Get chat rooms with populated data
      const chatRooms = await ChatRoom.find(query)
        .populate('donorId', 'firstName lastName role')
        .populate('seekerId', 'firstName lastName role')
        .populate('requestId', 'bloodGroup urgencyLevel unitsNeeded status')
        .sort({ lastActivity: -1 })
        .exec();

      // Get unread counts for each room
      const chatRoomInfos = await Promise.all(
        chatRooms.map(async room => {
          const unreadCount = await Message.getUnreadCount(
            room._id.toString(),
            userId
          );

          return {
            _id: room._id.toString(),
            requestId: room.requestId._id.toString(),
            donorId: room.donorId._id.toString(),
            seekerId: room.seekerId._id.toString(),
            status: room.status,
            lastActivity: room.lastActivity,
            createdAt: room.createdAt,
            unreadCount,
            participants: {
              donor: {
                _id: (room.donorId as any)._id.toString(),
                firstName: (room.donorId as any).firstName,
                lastName: (room.donorId as any).lastName,
                role: (room.donorId as any).role,
              },
              seeker: {
                _id: (room.seekerId as any)._id.toString(),
                firstName: (room.seekerId as any).firstName,
                lastName: (room.seekerId as any).lastName,
                role: (room.seekerId as any).role,
              },
            },
            bloodRequest: {
              _id: (room.requestId as any)._id.toString(),
              bloodGroup: (room.requestId as any).bloodGroup,
              urgencyLevel: (room.requestId as any).urgencyLevel,
              unitsNeeded: (room.requestId as any).unitsNeeded,
              status: (room.requestId as any).status,
            },
          };
        })
      );

      return chatRoomInfos;
    } catch (error) {
      console.error('Error getting user chat rooms:', error);
      throw error;
    }
  }

  /**
   * Get a specific chat room with validation
   */
  async getChatRoom(roomId: string, userId: string): Promise<ChatRoomInfo> {
    try {
      const chatRoom = await ChatRoom.findById(roomId)
        .populate('donorId', 'firstName lastName role')
        .populate('seekerId', 'firstName lastName role')
        .populate('requestId', 'bloodGroup urgencyLevel unitsNeeded status')
        .exec();

      if (!chatRoom) {
        throw new Error('Chat room not found');
      }

      // Verify user is participant
      const isParticipant =
        chatRoom.donorId._id.toString() === userId ||
        chatRoom.seekerId._id.toString() === userId;

      if (!isParticipant) {
        throw new Error('User not authorized for this chat room');
      }

      const unreadCount = await Message.getUnreadCount(roomId, userId);

      return {
        _id: chatRoom._id.toString(),
        requestId: chatRoom.requestId._id.toString(),
        donorId: chatRoom.donorId._id.toString(),
        seekerId: chatRoom.seekerId._id.toString(),
        status: chatRoom.status,
        lastActivity: chatRoom.lastActivity,
        createdAt: chatRoom.createdAt,
        unreadCount,
        participants: {
          donor: {
            _id: (chatRoom.donorId as any)._id.toString(),
            firstName: (chatRoom.donorId as any).firstName,
            lastName: (chatRoom.donorId as any).lastName,
            role: (chatRoom.donorId as any).role,
          },
          seeker: {
            _id: (chatRoom.seekerId as any)._id.toString(),
            firstName: (chatRoom.seekerId as any).firstName,
            lastName: (chatRoom.seekerId as any).lastName,
            role: (chatRoom.seekerId as any).role,
          },
        },
        bloodRequest: {
          _id: (chatRoom.requestId as any)._id.toString(),
          bloodGroup: (chatRoom.requestId as any).bloodGroup,
          urgencyLevel: (chatRoom.requestId as any).urgencyLevel,
          unitsNeeded: (chatRoom.requestId as any).unitsNeeded,
          status: (chatRoom.requestId as any).status,
        },
      };
    } catch (error) {
      console.error('Error getting chat room:', error);
      throw error;
    }
  }

  /**
   * Get message history for a chat room
   */
  async getMessageHistory(
    roomId: string,
    userId: string,
    limit: number = 50,
    offset: number = 0
  ): Promise<MessageHistory> {
    try {
      // Verify user has access to this room
      const chatRoom = await ChatRoom.findById(roomId).select('+encryptionKey');
      if (!chatRoom) {
        throw new Error('Chat room not found');
      }

      const isParticipant =
        chatRoom.donorId.toString() === userId ||
        chatRoom.seekerId.toString() === userId;

      if (!isParticipant) {
        throw new Error('User not authorized for this chat room');
      }

      // Get messages
      const messages = await Message.getMessageHistory(roomId, limit, offset);
      const totalCount = await Message.countDocuments({
        roomId: new mongoose.Types.ObjectId(roomId),
      });

      // Decrypt messages
      const decryptedMessages = messages.map(message => {
        try {
          const decryptedContent = message.decryptMessage(
            chatRoom.encryptionKey
          );
          return {
            _id: message._id.toString(),
            senderId: message.senderId.toString(),
            sender: {
              _id: (message as any).senderId._id.toString(),
              firstName: (message as any).senderId.firstName || 'System',
              lastName: (message as any).senderId.lastName || '',
              role: (message as any).senderId.role || 'system',
            },
            content: decryptedContent,
            messageType: message.messageType,
            timestamp: message.timestamp,
            isRead: message.isRead,
          };
        } catch (error) {
          console.error('Error decrypting message:', error);
          return {
            _id: message._id.toString(),
            senderId: message.senderId.toString(),
            sender: {
              _id: (message as any).senderId._id.toString(),
              firstName: (message as any).senderId.firstName || 'Unknown',
              lastName: (message as any).senderId.lastName || '',
              role: (message as any).senderId.role || 'user',
            },
            content: '[Message could not be decrypted]',
            messageType: message.messageType,
            timestamp: message.timestamp,
            isRead: message.isRead,
          };
        }
      });

      return {
        messages: decryptedMessages.reverse(), // Show oldest first
        hasMore: offset + messages.length < totalCount,
        totalCount,
      };
    } catch (error) {
      console.error('Error getting message history:', error);
      throw error;
    }
  }

  /**
   * Send a message in a chat room
   * Implements requirement 4.2: encrypt message content before storage
   * Implements requirement 4.4: provide real-time message delivery
   */
  async sendMessage(
    roomId: string,
    senderId: string,
    content: string,
    messageType: 'text' | 'system' | 'request_update' = 'text'
  ): Promise<{
    _id: string;
    senderId: string;
    content: string;
    messageType: 'text' | 'system' | 'request_update';
    timestamp: Date;
  }> {
    try {
      // Verify user has access to this room and get encryption key
      const chatRoom = await ChatRoom.findById(roomId).select('+encryptionKey');
      if (!chatRoom) {
        throw new Error('Chat room not found');
      }

      const isParticipant =
        chatRoom.donorId.toString() === senderId ||
        chatRoom.seekerId.toString() === senderId;

      if (!isParticipant) {
        throw new Error('User not authorized for this chat room');
      }

      if (chatRoom.status !== 'active') {
        throw new Error('Cannot send message to inactive chat room');
      }

      // Create encrypted message
      const message = await Message.createMessage(
        roomId,
        senderId,
        content,
        chatRoom.encryptionKey,
        messageType
      );

      // Update room last activity
      chatRoom.lastActivity = new Date();
      await chatRoom.save();

      // Return decrypted message for immediate display
      return {
        _id: message._id.toString(),
        senderId: message.senderId.toString(),
        content: content, // Return original content for sender
        messageType: message.messageType,
        timestamp: message.timestamp,
      };
    } catch (error) {
      console.error('Error sending message:', error);
      throw error;
    }
  }

  /**
   * Mark messages as read in a chat room
   */
  async markMessagesAsRead(roomId: string, userId: string): Promise<number> {
    try {
      // Verify user has access to this room
      const chatRoom = await ChatRoom.findById(roomId);
      if (!chatRoom) {
        throw new Error('Chat room not found');
      }

      const isParticipant =
        chatRoom.donorId.toString() === userId ||
        chatRoom.seekerId.toString() === userId;

      if (!isParticipant) {
        throw new Error('User not authorized for this chat room');
      }

      return await Message.markRoomMessagesAsRead(roomId, userId);
    } catch (error) {
      console.error('Error marking messages as read:', error);
      throw error;
    }
  }
  async sendSystemMessage(
    roomId: string,
    content: string,
    messageType: 'system' | 'request_update' = 'system'
  ): Promise<void> {
    try {
      const chatRoom = await ChatRoom.findById(roomId).select('+encryptionKey');
      if (!chatRoom) {
        throw new Error('Chat room not found');
      }

      // Use a special system user ID
      const systemUserId = '000000000000000000000000';

      await Message.createMessage(
        roomId,
        systemUserId,
        content,
        chatRoom.encryptionKey,
        messageType
      );

      // Update room last activity
      chatRoom.lastActivity = new Date();
      await chatRoom.save();
    } catch (error) {
      console.error('Error sending system message:', error);
      throw error;
    }
  }

  /**
   * Archive a chat room
   */
  async archiveChatRoom(roomId: string, userId: string): Promise<void> {
    try {
      const chatRoom = await ChatRoom.findById(roomId);
      if (!chatRoom) {
        throw new Error('Chat room not found');
      }

      // Verify user is participant
      const isParticipant =
        chatRoom.donorId.toString() === userId ||
        chatRoom.seekerId.toString() === userId;

      if (!isParticipant) {
        throw new Error('User not authorized for this chat room');
      }

      await chatRoom.archiveRoom();
    } catch (error) {
      console.error('Error archiving chat room:', error);
      throw error;
    }
  }

  /**
   * Archive inactive chat rooms (called by scheduled job)
   * Implements requirement 4.5: archive conversations after 24 hours of inactivity
   */
  async archiveInactiveRooms(): Promise<number> {
    try {
      return await ChatRoom.archiveInactiveRooms();
    } catch (error) {
      console.error('Error archiving inactive rooms:', error);
      throw error;
    }
  }

  /**
   * Get chat room statistics for admin dashboard
   */
  async getChatRoomStats(): Promise<{
    totalRooms: number;
    activeRooms: number;
    archivedRooms: number;
    totalMessages: number;
    messagesLast24h: number;
  }> {
    try {
      const [
        totalRooms,
        activeRooms,
        archivedRooms,
        totalMessages,
        messagesLast24h,
      ] = await Promise.all([
        ChatRoom.countDocuments(),
        ChatRoom.countDocuments({ status: 'active' }),
        ChatRoom.countDocuments({ status: 'archived' }),
        Message.countDocuments(),
        Message.countDocuments({
          timestamp: { $gte: new Date(Date.now() - 24 * 60 * 60 * 1000) },
        }),
      ]);

      return {
        totalRooms,
        activeRooms,
        archivedRooms,
        totalMessages,
        messagesLast24h,
      };
    } catch (error) {
      console.error('Error getting chat room stats:', error);
      throw error;
    }
  }
}
