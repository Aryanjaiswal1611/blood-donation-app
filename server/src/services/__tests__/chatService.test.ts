import { ChatService } from '../chatService';
import { ChatRoom } from '../../models/ChatRoom';
import { Message } from '../../models/Message';
import { User } from '../../models/User';
import { BloodRequest } from '../../models/BloodRequest';

// Mock dependencies
jest.mock('../../models/ChatRoom');
jest.mock('../../models/Message');
jest.mock('../../models/User');
jest.mock('../../models/BloodRequest');

describe('ChatService', () => {
  let chatService: ChatService;

  beforeEach(() => {
    chatService = new ChatService();
    jest.clearAllMocks();
  });

  describe('createChatRoom', () => {
    it('should create a chat room for valid donor-seeker communication', async () => {
      const mockBloodRequest = {
        _id: 'request123',
        seekerId: 'seeker123',
        status: 'active',
        bloodGroup: 'O+',
        urgencyLevel: 'high',
        unitsNeeded: 2
      };

      const mockDonor = {
        _id: 'donor123',
        firstName: 'John',
        lastName: 'Doe',
        role: 'donor',
        isActive: true
      };

      const mockSeeker = {
        _id: 'seeker123',
        firstName: 'Jane',
        lastName: 'Smith',
        role: 'seeker',
        isActive: true
      };

      const mockChatRoom = {
        _id: 'room123',
        requestId: 'request123',
        donorId: 'donor123',
        seekerId: 'seeker123',
        status: 'active',
        lastActivity: new Date(),
        createdAt: new Date(),
        updatedAt: new Date()
      };

      (BloodRequest.findById as jest.Mock).mockResolvedValue(mockBloodRequest);
      (User.findById as jest.Mock)
        .mockResolvedValueOnce(mockDonor)
        .mockResolvedValueOnce(mockSeeker);
      (ChatRoom.createChatRoom as jest.Mock).mockResolvedValue(mockChatRoom);

      // Mock the sendSystemMessage method to avoid the select issue
      const sendSystemMessageSpy = jest.spyOn(chatService, 'sendSystemMessage').mockResolvedValue();

      const result = await chatService.createChatRoom('request123', 'donor123', 'seeker123');

      expect(result).toEqual({
        _id: 'room123',
        requestId: 'request123',
        donorId: 'donor123',
        seekerId: 'seeker123',
        status: 'active',
        lastActivity: mockChatRoom.lastActivity,
        createdAt: mockChatRoom.createdAt,
        participants: {
          donor: {
            _id: 'donor123',
            firstName: 'John',
            lastName: 'Doe',
            role: 'donor'
          },
          seeker: {
            _id: 'seeker123',
            firstName: 'Jane',
            lastName: 'Smith',
            role: 'seeker'
          }
        },
        bloodRequest: {
          _id: 'request123',
          bloodGroup: 'O+',
          urgencyLevel: 'high',
          unitsNeeded: 2,
          status: 'active'
        }
      });

      expect(BloodRequest.findById).toHaveBeenCalledWith('request123');
      expect(User.findById).toHaveBeenCalledWith('donor123');
      expect(User.findById).toHaveBeenCalledWith('seeker123');
      expect(ChatRoom.createChatRoom).toHaveBeenCalledWith('request123', 'donor123', 'seeker123');
      expect(sendSystemMessageSpy).toHaveBeenCalled();

      sendSystemMessageSpy.mockRestore();
    });

    it('should throw error for non-existent blood request', async () => {
      (BloodRequest.findById as jest.Mock).mockResolvedValue(null);

      await expect(
        chatService.createChatRoom('nonexistent', 'donor123', 'seeker123')
      ).rejects.toThrow('Blood request not found');
    });

    it('should throw error for inactive blood request', async () => {
      const mockBloodRequest = {
        _id: 'request123',
        seekerId: 'seeker123',
        status: 'fulfilled'
      };

      (BloodRequest.findById as jest.Mock).mockResolvedValue(mockBloodRequest);

      await expect(
        chatService.createChatRoom('request123', 'donor123', 'seeker123')
      ).rejects.toThrow('Cannot create chat room for inactive blood request');
    });

    it('should throw error when seeker is not authorized for the request', async () => {
      const mockBloodRequest = {
        _id: 'request123',
        seekerId: 'different-seeker',
        status: 'active'
      };

      (BloodRequest.findById as jest.Mock).mockResolvedValue(mockBloodRequest);

      await expect(
        chatService.createChatRoom('request123', 'donor123', 'seeker123')
      ).rejects.toThrow('Seeker is not authorized for this blood request');
    });

    it('should throw error for inactive donor', async () => {
      const mockBloodRequest = {
        _id: 'request123',
        seekerId: 'seeker123',
        status: 'active'
      };

      const mockDonor = {
        _id: 'donor123',
        role: 'donor',
        isActive: false
      };

      const mockSeeker = {
        _id: 'seeker123',
        role: 'seeker',
        isActive: true
      };

      (BloodRequest.findById as jest.Mock).mockResolvedValue(mockBloodRequest);
      (User.findById as jest.Mock)
        .mockResolvedValueOnce(mockDonor)
        .mockResolvedValueOnce(mockSeeker);

      await expect(
        chatService.createChatRoom('request123', 'donor123', 'seeker123')
      ).rejects.toThrow('Donor not found or inactive');
    });

    it('should throw error when user is not a donor', async () => {
      const mockBloodRequest = {
        _id: 'request123',
        seekerId: 'seeker123',
        status: 'active'
      };

      const mockUser = {
        _id: 'donor123',
        role: 'seeker', // Wrong role
        isActive: true
      };

      const mockSeeker = {
        _id: 'seeker123',
        role: 'seeker',
        isActive: true
      };

      (BloodRequest.findById as jest.Mock).mockResolvedValue(mockBloodRequest);
      (User.findById as jest.Mock)
        .mockResolvedValueOnce(mockUser)
        .mockResolvedValueOnce(mockSeeker);

      await expect(
        chatService.createChatRoom('request123', 'donor123', 'seeker123')
      ).rejects.toThrow('User is not a donor');
    });
  });

  describe('getUserChatRooms', () => {
    it('should get active chat rooms for a user', async () => {
      const mockUser = {
        _id: '507f1f77bcf86cd799439011', // Valid ObjectId
        role: 'donor'
      };

      const mockChatRooms = [
        {
          _id: 'room123',
          requestId: { _id: 'request123', bloodGroup: 'O+', urgencyLevel: 'high', unitsNeeded: 2, status: 'active' },
          donorId: { _id: 'donor123', firstName: 'John', lastName: 'Doe', role: 'donor' },
          seekerId: { _id: 'seeker123', firstName: 'Jane', lastName: 'Smith', role: 'seeker' },
          status: 'active',
          lastActivity: new Date(),
          createdAt: new Date()
        }
      ];

      (User.findById as jest.Mock).mockResolvedValue(mockUser);
      (ChatRoom.find as jest.Mock).mockReturnValue({
        populate: jest.fn().mockReturnThis(),
        sort: jest.fn().mockReturnThis(),
        exec: jest.fn().mockResolvedValue(mockChatRooms)
      });
      (Message.getUnreadCount as jest.Mock).mockResolvedValue(3);

      const result = await chatService.getUserChatRooms('507f1f77bcf86cd799439011', 'active');

      expect(result).toHaveLength(1);
      expect(result[0]).toMatchObject({
        _id: 'room123',
        status: 'active',
        unreadCount: 3
      });
    });

    it('should throw error for non-existent user', async () => {
      (User.findById as jest.Mock).mockResolvedValue(null);

      await expect(
        chatService.getUserChatRooms('nonexistent')
      ).rejects.toThrow('User not found');
    });
  });

  describe('getChatRoom', () => {
    it('should get a specific chat room for authorized user', async () => {
      const mockChatRoom = {
        _id: 'room123',
        requestId: { _id: 'request123', bloodGroup: 'O+', urgencyLevel: 'high', unitsNeeded: 2, status: 'active' },
        donorId: { _id: 'donor123', firstName: 'John', lastName: 'Doe', role: 'donor' },
        seekerId: { _id: 'seeker123', firstName: 'Jane', lastName: 'Smith', role: 'seeker' },
        status: 'active',
        lastActivity: new Date(),
        createdAt: new Date()
      };

      (ChatRoom.findById as jest.Mock).mockReturnValue({
        populate: jest.fn().mockReturnThis(),
        exec: jest.fn().mockResolvedValue(mockChatRoom)
      });
      (Message.getUnreadCount as jest.Mock).mockResolvedValue(2);

      const result = await chatService.getChatRoom('room123', 'donor123');

      expect(result).toMatchObject({
        _id: 'room123',
        status: 'active',
        unreadCount: 2
      });
    });

    it('should throw error for non-existent chat room', async () => {
      (ChatRoom.findById as jest.Mock).mockReturnValue({
        populate: jest.fn().mockReturnThis(),
        exec: jest.fn().mockResolvedValue(null)
      });

      await expect(
        chatService.getChatRoom('nonexistent', 'user123')
      ).rejects.toThrow('Chat room not found');
    });

    it('should throw error for unauthorized user', async () => {
      const mockChatRoom = {
        _id: 'room123',
        donorId: { _id: 'donor123' },
        seekerId: { _id: 'seeker123' }
      };

      (ChatRoom.findById as jest.Mock).mockReturnValue({
        populate: jest.fn().mockReturnThis(),
        exec: jest.fn().mockResolvedValue(mockChatRoom)
      });

      await expect(
        chatService.getChatRoom('room123', 'unauthorized-user')
      ).rejects.toThrow('User not authorized for this chat room');
    });
  });

  describe('archiveInactiveRooms', () => {
    it('should archive inactive chat rooms', async () => {
      (ChatRoom.archiveInactiveRooms as jest.Mock).mockResolvedValue(5);

      const result = await chatService.archiveInactiveRooms();

      expect(result).toBe(5);
      expect(ChatRoom.archiveInactiveRooms).toHaveBeenCalled();
    });
  });

  describe('getChatRoomStats', () => {
    it('should return chat room statistics', async () => {
      (ChatRoom.countDocuments as jest.Mock)
        .mockResolvedValueOnce(100) // totalRooms
        .mockResolvedValueOnce(75)  // activeRooms
        .mockResolvedValueOnce(25); // archivedRooms

      (Message.countDocuments as jest.Mock)
        .mockResolvedValueOnce(500) // totalMessages
        .mockResolvedValueOnce(50); // messagesLast24h

      const result = await chatService.getChatRoomStats();

      expect(result).toEqual({
        totalRooms: 100,
        activeRooms: 75,
        archivedRooms: 25,
        totalMessages: 500,
        messagesLast24h: 50
      });
    });
  });
});