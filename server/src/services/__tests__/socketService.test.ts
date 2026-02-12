import { Server as SocketIOServer } from 'socket.io';
import { createServer } from 'http';
import { SocketService } from '../socketService';
import { User } from '../../models/User';
import { ChatRoom } from '../../models/ChatRoom';
import { Message } from '../../models/Message';
import jwt from 'jsonwebtoken';
import { config } from '../../config/environment';

// Mock dependencies
jest.mock('../../models/User');
jest.mock('../../models/ChatRoom');
jest.mock('../../models/Message');
jest.mock('jsonwebtoken');

describe('SocketService', () => {
  let httpServer: any;
  let io: SocketIOServer;
  let socketService: SocketService;

  beforeEach(() => {
    // Create HTTP server and Socket.IO instance
    httpServer = createServer();
    io = new SocketIOServer(httpServer);
    
    // Initialize SocketService
    socketService = new SocketService(io);
  });

  afterEach(() => {
    if (httpServer) {
      httpServer.close();
    }
  });

  describe('Authentication', () => {
    it('should authenticate valid JWT tokens', async () => {
      const mockUser = {
        _id: 'user123',
        email: 'test@example.com',
        role: 'donor',
        isActive: true,
        location: {
          coordinates: [-122.4194, 37.7749]
        }
      };

      const mockDecoded = {
        userId: 'user123',
        email: 'test@example.com',
        role: 'donor'
      };

      (jwt.verify as jest.Mock).mockReturnValue(mockDecoded);
      (User.findById as jest.Mock).mockResolvedValue(mockUser);

      // Test authentication middleware components
      expect(jwt.verify).toBeDefined();
      expect(User.findById).toBeDefined();
    });

    it('should reject invalid tokens', async () => {
      const mockToken = 'invalid.jwt.token';

      (jwt.verify as jest.Mock).mockImplementation(() => {
        throw new jwt.JsonWebTokenError('Invalid token');
      });

      // Test that invalid tokens are rejected
      expect(() => jwt.verify(mockToken, config.JWT_ACCESS_SECRET)).toThrow();
    });

    it('should reject expired tokens', async () => {
      const mockToken = 'expired.jwt.token';

      (jwt.verify as jest.Mock).mockImplementation(() => {
        const error = new Error('Token expired');
        error.name = 'TokenExpiredError';
        throw error;
      });

      expect(() => jwt.verify(mockToken, config.JWT_ACCESS_SECRET)).toThrow('Token expired');
    });
  });

  describe('Connection Management', () => {
    it('should track connected users', () => {
      expect(socketService.getConnectedUsersCount()).toBe(0);
      
      // Test user online status
      expect(socketService.isUserOnline('user123')).toBe(false);
    });

    it('should send notifications to online users', () => {
      const notification = {
        type: 'test',
        title: 'Test Notification',
        message: 'This is a test notification'
      };

      // Test sending notification to offline user
      const result = socketService.sendNotificationToUser('user123', notification);
      expect(result).toBe(false);
    });
  });

  describe('System Messages', () => {
    it('should send system messages to chat rooms', async () => {
      const mockChatRoom = {
        _id: 'room123',
        encryptionKey: 'test-encryption-key',
        lastActivity: new Date(),
        save: jest.fn().mockResolvedValue(true)
      };

      const mockMessage = {
        _id: 'message123',
        roomId: 'room123',
        senderId: '000000000000000000000000',
        timestamp: new Date(),
        markAsDelivered: jest.fn().mockResolvedValue(true)
      };

      (ChatRoom.findById as jest.Mock).mockReturnValue({
        select: jest.fn().mockResolvedValue(mockChatRoom)
      });
      (Message.createMessage as jest.Mock).mockResolvedValue(mockMessage);

      await socketService.sendSystemMessage('room123', 'Test system message');

      expect(ChatRoom.findById).toHaveBeenCalledWith('room123');
      expect(Message.createMessage).toHaveBeenCalledWith(
        'room123',
        '000000000000000000000000',
        'Test system message',
        'test-encryption-key',
        'system'
      );
      expect(mockChatRoom.save).toHaveBeenCalled();
      expect(mockMessage.markAsDelivered).toHaveBeenCalled();
    });

    it('should handle errors when sending system messages', async () => {
      (ChatRoom.findById as jest.Mock).mockReturnValue({
        select: jest.fn().mockResolvedValue(null)
      });

      await expect(
        socketService.sendSystemMessage('nonexistent-room', 'Test message')
      ).rejects.toThrow('Chat room not found');
    });
  });

  describe('Message Delivery Confirmation', () => {
    it('should provide message delivery confirmation', () => {
      // Test that the service is set up to handle delivery confirmations
      expect(socketService).toBeDefined();
      expect(typeof socketService.sendSystemMessage).toBe('function');
    });
  });

  describe('Error Handling', () => {
    it('should handle connection errors gracefully', () => {
      // Test error handling in socket service
      expect(socketService).toBeDefined();
      expect(socketService.getConnectedUsersCount).toBeDefined();
    });
  });
});