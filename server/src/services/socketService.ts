import { Server, Socket } from 'socket.io';
import jwt from 'jsonwebtoken';
import { config } from '../config/environment';
import { ChatRoom } from '../models/ChatRoom';
import { Message } from '../models/Message';
import { User } from '../models/User';
import { AuthenticatedUser } from '../middleware/auth';

export interface AuthenticatedSocket extends Socket {
  user?: AuthenticatedUser;
  lastActivity?: Date;
  connectionTime?: Date;
}

export interface MessageData {
  roomId: string;
  content: string;
  messageType?: 'text' | 'system' | 'request_update';
  clientMessageId?: string | undefined; // For delivery confirmation tracking
}

export interface JoinRoomData {
  roomId: string;
  requestId: string;
}

export interface TypingData {
  roomId: string;
  isTyping: boolean;
}

export interface DeliveryConfirmation {
  messageId: string;
  clientMessageId?: string | undefined;
  status: 'sent' | 'delivered' | 'read' | 'failed';
  timestamp: Date;
  error?: string;
}

export interface ConnectionStats {
  totalConnections: number;
  activeRooms: number;
  messagesDelivered: number;
  averageResponseTime: number;
}

export class SocketService {
  private io: Server;
  private connectedUsers: Map<string, string> = new Map(); // userId -> socketId
  private userSockets: Map<string, AuthenticatedSocket> = new Map(); // socketId -> socket
  private roomParticipants: Map<string, Set<string>> = new Map(); // roomId -> Set<userId>
  private connectionStats: ConnectionStats = {
    totalConnections: 0,
    activeRooms: 0,
    messagesDelivered: 0,
    averageResponseTime: 0,
  };
  private messageDeliveryQueue: Map<string, DeliveryConfirmation[]> = new Map(); // userId -> pending confirmations
  private heartbeatInterval: NodeJS.Timeout | null = null;

  constructor(io: Server) {
    this.io = io;
    this.setupSocketAuthentication();
    this.setupConnectionHandlers();
    this.startHeartbeat();
  }

  /**
   * Set up Socket.io authentication middleware with enhanced security
   */
  private setupSocketAuthentication(): void {
    this.io.use(async (socket: AuthenticatedSocket, next) => {
      try {
        // Extract token from multiple possible sources
        const token =
          socket.handshake.auth.token ||
          socket.handshake.headers.authorization?.split(' ')[1] ||
          (socket.handshake.query.token as string);

        if (!token) {
          console.warn(
            `Authentication failed: No token provided from ${socket.handshake.address}`
          );
          return next(new Error('Authentication token required'));
        }

        // Verify JWT token with enhanced validation
        const decoded = jwt.verify(token, config.JWT_ACCESS_SECRET) as any;

        if (!decoded.userId || !decoded.email || !decoded.role) {
          console.warn(
            `Authentication failed: Invalid token payload from ${socket.handshake.address}`
          );
          return next(new Error('Invalid token payload'));
        }

        // Verify user exists, is active, and not suspended
        const user = await User.findById(decoded.userId);
        if (!user || !user.isActive) {
          console.warn(
            `Authentication failed: User ${decoded.userId} not found or inactive`
          );
          return next(new Error('User not found or inactive'));
        }

        // Check for rate limiting - prevent too many connections from same user
        const existingSocketId = this.connectedUsers.get(decoded.userId);
        if (existingSocketId && this.userSockets.has(existingSocketId)) {
          // Disconnect existing connection to prevent multiple sessions
          const existingSocket = this.userSockets.get(existingSocketId);
          if (existingSocket) {
            existingSocket.emit('session-replaced', {
              message: 'New session started from another device',
            });
            existingSocket.disconnect(true);
          }
        }

        // Attach enhanced user info to socket
        socket.user = {
          userId: decoded.userId,
          email: decoded.email,
          role: decoded.role,
          ...(user.location?.coordinates && {
            location: {
              coordinates: user.location.coordinates,
            },
          }),
        };

        // Track connection metadata
        socket.connectionTime = new Date();
        socket.lastActivity = new Date();

        console.log(`✅ Socket authenticated: ${decoded.email} (${socket.id})`);
        next();
      } catch (error) {
        let errorMessage = 'Authentication failed';

        if (error instanceof jwt.TokenExpiredError) {
          errorMessage = 'Token expired';
          console.warn(
            `Authentication failed: Token expired from ${socket.handshake.address}`
          );
        } else if (error instanceof jwt.JsonWebTokenError) {
          errorMessage = 'Invalid token';
          console.warn(
            `Authentication failed: Invalid token from ${socket.handshake.address}`
          );
        } else {
          console.error('Socket authentication error:', error);
        }

        next(new Error(errorMessage));
      }
    });
  }

  /**
   * Set up connection event handlers with enhanced error handling
   */
  private setupConnectionHandlers(): void {
    this.io.on('connection', (socket: AuthenticatedSocket) => {
      try {
        console.log(`🔗 User connected: ${socket.user?.email} (${socket.id})`);

        // Update connection statistics
        this.connectionStats.totalConnections++;

        // Track connected user with enhanced session management
        if (socket.user) {
          this.connectedUsers.set(socket.user.userId, socket.id);
          this.userSockets.set(socket.id, socket);

          // Initialize delivery queue for this user
          if (!this.messageDeliveryQueue.has(socket.user.userId)) {
            this.messageDeliveryQueue.set(socket.user.userId, []);
          }

          // Send connection confirmation with server capabilities
          socket.emit('connection-established', {
            userId: socket.user.userId,
            serverTime: new Date(),
            capabilities: {
              messageEncryption: true,
              deliveryConfirmation: true,
              typingIndicators: true,
              fileSharing: false, // Future feature
              voiceMessages: false, // Future feature
            },
          });
        }

        // Set up event handlers with error boundaries
        this.setupMessageHandlers(socket);
        this.setupRoomHandlers(socket);
        this.setupTypingHandlers(socket);
        this.setupDeliveryConfirmationHandlers(socket);
        this.setupDisconnectionHandler(socket);

        // Set up activity tracking
        this.setupActivityTracking(socket);
      } catch (error) {
        console.error('Error setting up connection handlers:', error);
        socket.emit('connection-error', {
          error: 'Failed to establish connection properly',
        });
        socket.disconnect(true);
      }
    });
  }

  /**
   * Set up activity tracking for connected sockets
   */
  private setupActivityTracking(socket: AuthenticatedSocket): void {
    // Track user activity for connection health
    const activityEvents = [
      'send-message',
      'join-room',
      'typing',
      'mark-messages-read',
    ];

    activityEvents.forEach(event => {
      socket.on(event, () => {
        if (socket.user) {
          socket.lastActivity = new Date();
        }
      });
    });
  }

  /**
   * Set up delivery confirmation handlers
   */
  private setupDeliveryConfirmationHandlers(socket: AuthenticatedSocket): void {
    socket.on(
      'message-delivered',
      (data: { messageId: string; clientMessageId?: string }) => {
        try {
          this.handleMessageDelivered(socket, data);
        } catch (error) {
          console.error(
            'Error handling message delivered confirmation:',
            error
          );
        }
      }
    );

    socket.on(
      'message-read',
      (data: { messageId: string; clientMessageId?: string }) => {
        try {
          this.handleMessageRead(socket, data);
        } catch (error) {
          console.error('Error handling message read confirmation:', error);
        }
      }
    );

    socket.on('request-delivery-status', (data: { messageIds: string[] }) => {
      try {
        this.handleDeliveryStatusRequest(socket, data);
      } catch (error) {
        console.error('Error handling delivery status request:', error);
      }
    });
  }

  /**
   * Start heartbeat mechanism for connection health monitoring
   */
  private startHeartbeat(): void {
    this.heartbeatInterval = setInterval(() => {
      const now = new Date();
      const staleConnections: string[] = [];

      // Check for stale connections (no activity for 5 minutes)
      this.userSockets.forEach((socket, socketId) => {
        if (socket.lastActivity) {
          const timeSinceActivity =
            now.getTime() - socket.lastActivity.getTime();
          if (timeSinceActivity > 5 * 60 * 1000) {
            // 5 minutes
            staleConnections.push(socketId);
          }
        }
      });

      // Clean up stale connections
      staleConnections.forEach(socketId => {
        const socket = this.userSockets.get(socketId);
        if (socket) {
          console.log(
            `🧹 Cleaning up stale connection: ${socket.user?.email} (${socketId})`
          );
          socket.disconnect(true);
        }
      });

      // Update room statistics
      this.updateRoomStatistics();
    }, 60000); // Run every minute
  }

  /**
   * Update room statistics
   */
  private updateRoomStatistics(): void {
    this.connectionStats.activeRooms = this.roomParticipants.size;
  }
  private setupMessageHandlers(socket: AuthenticatedSocket): void {
    socket.on('send-message', async (data: MessageData) => {
      try {
        await this.handleSendMessage(socket, data);
      } catch (error) {
        console.error('Error handling send-message:', error);
        socket.emit('message-error', {
          error: 'Failed to send message',
          details: error instanceof Error ? error.message : 'Unknown error',
          clientMessageId: data.clientMessageId,
        });
      }
    });

    socket.on('mark-messages-read', async (data: { roomId: string }) => {
      try {
        await this.handleMarkMessagesRead(socket, data.roomId);
      } catch (error) {
        console.error('Error marking messages as read:', error);
        socket.emit('read-status-error', {
          error: 'Failed to mark messages as read',
        });
      }
    });

    socket.on(
      'get-message-history',
      async (data: { roomId: string; limit?: number; offset?: number }) => {
        try {
          await this.handleGetMessageHistory(socket, data);
        } catch (error) {
          console.error('Error getting message history:', error);
          socket.emit('message-history-error', {
            error: 'Failed to get message history',
          });
        }
      }
    );

    socket.on(
      'resend-message',
      async (data: { messageId: string; clientMessageId?: string }) => {
        try {
          await this.handleResendMessage(socket, data);
        } catch (error) {
          console.error('Error resending message:', error);
          socket.emit('resend-error', {
            error: 'Failed to resend message',
            messageId: data.messageId,
          });
        }
      }
    );
  }

  /**
   * Set up room-related event handlers with enhanced room management
   */
  private setupRoomHandlers(socket: AuthenticatedSocket): void {
    socket.on('join-room', async (data: JoinRoomData) => {
      try {
        await this.handleJoinRoom(socket, data);
      } catch (error) {
        console.error('Error joining room:', error);
        socket.emit('join-room-error', {
          error: 'Failed to join room',
          details: error instanceof Error ? error.message : 'Unknown error',
        });
      }
    });

    socket.on('leave-room', (data: { roomId: string }) => {
      try {
        this.handleLeaveRoom(socket, data.roomId);
      } catch (error) {
        console.error('Error leaving room:', error);
      }
    });

    socket.on('get-room-info', async (data: { roomId: string }) => {
      try {
        await this.handleGetRoomInfo(socket, data.roomId);
      } catch (error) {
        console.error('Error getting room info:', error);
        socket.emit('room-info-error', {
          error: 'Failed to get room information',
        });
      }
    });

    socket.on('get-active-rooms', async () => {
      try {
        await this.handleGetActiveRooms(socket);
      } catch (error) {
        console.error('Error getting active rooms:', error);
        socket.emit('active-rooms-error', {
          error: 'Failed to get active rooms',
        });
      }
    });
  }

  /**
   * Set up typing indicator handlers
   */
  private setupTypingHandlers(socket: AuthenticatedSocket): void {
    socket.on('typing', (data: TypingData) => {
      try {
        this.handleTyping(socket, data);
      } catch (error) {
        console.error('Error handling typing:', error);
      }
    });
  }

  /**
   * Set up disconnection handler
   */
  private setupDisconnectionHandler(socket: AuthenticatedSocket): void {
    socket.on('disconnect', () => {
      console.log(`User disconnected: ${socket.user?.email} (${socket.id})`);

      if (socket.user) {
        this.connectedUsers.delete(socket.user.userId);
        this.userSockets.delete(socket.id);
      }
    });
  }

  /**
   * Handle sending a message with enhanced delivery confirmation
   */
  private async handleSendMessage(
    socket: AuthenticatedSocket,
    data: MessageData
  ): Promise<void> {
    if (!socket.user) {
      throw new Error('User not authenticated');
    }

    const { roomId, content, messageType = 'text', clientMessageId } = data;

    // Validate input
    if (!roomId || !content.trim()) {
      throw new Error('Room ID and message content are required');
    }

    // Get chat room with encryption key
    const chatRoom = await ChatRoom.findById(roomId).select('+encryptionKey');
    if (!chatRoom) {
      throw new Error('Chat room not found');
    }

    // Verify user is participant in this room
    const isParticipant =
      chatRoom.donorId.toString() === socket.user.userId ||
      chatRoom.seekerId.toString() === socket.user.userId;

    if (!isParticipant) {
      throw new Error('User not authorized for this chat room');
    }

    // Create encrypted message
    const message = await Message.createMessage(
      roomId,
      socket.user.userId,
      content.trim(),
      chatRoom.encryptionKey,
      messageType
    );

    // Update room last activity and statistics
    chatRoom.lastActivity = new Date();
    await chatRoom.save();
    this.connectionStats.messagesDelivered++;

    // Get sender info for broadcasting
    const sender = await User.findById(socket.user.userId);

    // Prepare message for broadcasting (without encrypted content)
    const messageForBroadcast = {
      _id: message._id,
      roomId: message.roomId,
      senderId: message.senderId,
      sender: {
        _id: sender?._id,
        firstName: sender?.firstName,
        lastName: sender?.lastName,
        role: sender?.role,
      },
      content: content.trim(), // Send plain text to room participants
      messageType: message.messageType,
      timestamp: message.timestamp,
      deliveryStatus: 'delivered',
      clientMessageId,
    };

    // Broadcast to room participants and track delivery
    const roomParticipants = this.roomParticipants.get(roomId) || new Set();

    // Send to each participant and track delivery
    roomParticipants.forEach(userId => {
      if (userId !== socket.user!.userId) {
        // Don't send to sender
        const participantSocketId = this.connectedUsers.get(userId);
        if (participantSocketId) {
          const participantSocket = this.userSockets.get(participantSocketId);
          if (participantSocket) {
            participantSocket.emit('new-message', messageForBroadcast);

            // Create delivery confirmation entry
            const deliveryConfirmation: DeliveryConfirmation = {
              messageId: message._id.toString(),
              clientMessageId: clientMessageId || undefined,
              status: 'delivered',
              timestamp: new Date(),
            };

            const userQueue = this.messageDeliveryQueue.get(userId) || [];
            userQueue.push(deliveryConfirmation);
            this.messageDeliveryQueue.set(userId, userQueue);
          }
        }
      }
    });

    // Also broadcast to room (fallback for any missed participants)
    this.io.to(roomId).emit('new-message', messageForBroadcast);

    // Mark message as delivered
    await message.markAsDelivered();

    // Send enhanced delivery confirmation to sender
    socket.emit('message-sent', {
      messageId: message._id,
      clientMessageId,
      timestamp: message.timestamp,
      deliveryStatus: 'delivered',
      participantCount: roomParticipants.size - 1, // Exclude sender
      roomId,
    });

    console.log(
      `📨 Message sent: ${socket.user.email} -> Room ${roomId} (${content.substring(0, 50)}...)`
    );
  }

  /**
   * Handle joining a chat room with enhanced room management
   */
  private async handleJoinRoom(
    socket: AuthenticatedSocket,
    data: JoinRoomData
  ): Promise<void> {
    if (!socket.user) {
      throw new Error('User not authenticated');
    }

    const { roomId, requestId } = data;

    // Get chat room
    const chatRoom = await ChatRoom.findById(roomId);
    if (!chatRoom) {
      throw new Error('Chat room not found');
    }

    // Verify user is participant in this room
    const isParticipant =
      chatRoom.donorId.toString() === socket.user.userId ||
      chatRoom.seekerId.toString() === socket.user.userId;

    if (!isParticipant) {
      throw new Error('User not authorized for this chat room');
    }

    // Join the socket room
    socket.join(roomId);

    // Track room participants
    if (!this.roomParticipants.has(roomId)) {
      this.roomParticipants.set(roomId, new Set());
    }
    this.roomParticipants.get(roomId)!.add(socket.user.userId);

    // Get unread message count
    const unreadCount = await Message.getUnreadCount(
      roomId,
      socket.user.userId
    );

    // Get other participant info
    const otherParticipantId =
      chatRoom.donorId.toString() === socket.user.userId
        ? chatRoom.seekerId.toString()
        : chatRoom.donorId.toString();

    const otherParticipant = await User.findById(otherParticipantId);
    const isOtherParticipantOnline = this.isUserOnline(otherParticipantId);

    // Notify user they joined successfully with enhanced info
    socket.emit('room-joined', {
      roomId,
      requestId,
      unreadCount,
      participants: {
        donorId: chatRoom.donorId,
        seekerId: chatRoom.seekerId,
      },
      otherParticipant: {
        _id: otherParticipant?._id,
        firstName: otherParticipant?.firstName,
        lastName: otherParticipant?.lastName,
        role: otherParticipant?.role,
        isOnline: isOtherParticipantOnline,
      },
      roomStatus: chatRoom.status,
      lastActivity: chatRoom.lastActivity,
    });

    // Notify other participants that user is online
    socket.to(roomId).emit('user-online', {
      userId: socket.user.userId,
      userRole: socket.user.role,
      timestamp: new Date(),
    });

    console.log(`👥 User ${socket.user.email} joined room ${roomId}`);
  }

  /**
   * Handle leaving a chat room with enhanced cleanup
   */
  private handleLeaveRoom(socket: AuthenticatedSocket, roomId: string): void {
    socket.leave(roomId);

    if (socket.user) {
      // Remove from room participants tracking
      const roomParticipants = this.roomParticipants.get(roomId);
      if (roomParticipants) {
        roomParticipants.delete(socket.user.userId);
        if (roomParticipants.size === 0) {
          this.roomParticipants.delete(roomId);
        }
      }

      // Notify other participants that user went offline
      socket.to(roomId).emit('user-offline', {
        userId: socket.user.userId,
        userRole: socket.user.role,
        timestamp: new Date(),
      });
    }

    console.log(`👋 User ${socket.user?.email} left room ${roomId}`);
  }

  /**
   * Handle typing indicators
   */
  private handleTyping(socket: AuthenticatedSocket, data: TypingData): void {
    if (!socket.user) return;

    const { roomId, isTyping } = data;

    // Broadcast typing status to other room participants
    socket.to(roomId).emit('user-typing', {
      userId: socket.user.userId,
      userRole: socket.user.role,
      isTyping,
    });
  }

  /**
   * Handle marking messages as read
   */
  private async handleMarkMessagesRead(
    socket: AuthenticatedSocket,
    roomId: string
  ): Promise<void> {
    if (!socket.user) {
      throw new Error('User not authenticated');
    }

    // Mark messages as read
    const markedCount = await Message.markRoomMessagesAsRead(
      roomId,
      socket.user.userId
    );

    // Notify user of read status update
    socket.emit('messages-marked-read', {
      roomId,
      markedCount,
    });

    // Notify other participants about read receipts
    socket.to(roomId).emit('messages-read', {
      userId: socket.user.userId,
      roomId,
      readCount: markedCount,
    });
  }

  /**
   * Handle getting message history
   */
  private async handleGetMessageHistory(
    socket: AuthenticatedSocket,
    data: { roomId: string; limit?: number; offset?: number }
  ): Promise<void> {
    if (!socket.user) {
      throw new Error('User not authenticated');
    }

    const { roomId, limit = 50, offset = 0 } = data;

    // Verify user has access to this room
    const chatRoom = await ChatRoom.findById(roomId).select('+encryptionKey');
    if (!chatRoom) {
      throw new Error('Chat room not found');
    }

    const isParticipant =
      chatRoom.donorId.toString() === socket.user.userId ||
      chatRoom.seekerId.toString() === socket.user.userId;

    if (!isParticipant) {
      throw new Error('User not authorized for this chat room');
    }

    // Get message history
    const messages = await Message.getMessageHistory(roomId, limit, offset);

    // Decrypt messages for this user
    const decryptedMessages = messages.map(message => {
      try {
        const decryptedContent = message.decryptMessage(chatRoom.encryptionKey);
        return {
          _id: message._id,
          roomId: message.roomId,
          senderId: message.senderId,
          sender: (message as any).senderId, // Populated sender info
          content: decryptedContent,
          messageType: message.messageType,
          isRead: message.isRead,
          timestamp: message.timestamp,
        };
      } catch (error) {
        console.error('Error decrypting message:', error);
        return {
          _id: message._id,
          roomId: message.roomId,
          senderId: message.senderId,
          sender: (message as any).senderId,
          content: '[Message could not be decrypted]',
          messageType: message.messageType,
          isRead: message.isRead,
          timestamp: message.timestamp,
        };
      }
    });

    // Send message history to user
    socket.emit('message-history', {
      roomId,
      messages: decryptedMessages.reverse(), // Reverse to show oldest first
      hasMore: messages.length === limit, // Indicate if there are more messages
    });
  }

  /**
   * Send a system message to a room
   */
  public async sendSystemMessage(
    roomId: string,
    content: string,
    messageType: 'system' | 'request_update' = 'system'
  ): Promise<void> {
    try {
      const chatRoom = await ChatRoom.findById(roomId).select('+encryptionKey');
      if (!chatRoom) {
        throw new Error('Chat room not found');
      }

      // Create system message (use system user ID or a special system ID)
      const systemUserId = '000000000000000000000000'; // Special system user ID

      const message = await Message.createMessage(
        roomId,
        systemUserId,
        content,
        chatRoom.encryptionKey,
        messageType
      );

      // Update room last activity
      chatRoom.lastActivity = new Date();
      await chatRoom.save();

      // Broadcast system message to room
      this.io.to(roomId).emit('new-message', {
        _id: message._id,
        roomId: message.roomId,
        senderId: systemUserId,
        sender: {
          _id: systemUserId,
          firstName: 'System',
          lastName: '',
          role: 'system',
        },
        content,
        messageType,
        timestamp: message.timestamp,
        deliveryStatus: 'delivered',
      });

      await message.markAsDelivered();
    } catch (error) {
      console.error('Error sending system message:', error);
      throw error;
    }
  }

  /**
   * Check if a user is currently online
   */
  public isUserOnline(userId: string): boolean {
    return this.connectedUsers.has(userId);
  }

  /**
   * Get connected users count
   */
  public getConnectedUsersCount(): number {
    return this.connectedUsers.size;
  }

  /**
   * Send notification to a specific user if they're online
   */
  public sendNotificationToUser(userId: string, notification: any): boolean {
    const socketId = this.connectedUsers.get(userId);
    if (socketId) {
      const socket = this.userSockets.get(socketId);
      if (socket) {
        socket.emit('notification', notification);
        return true;
      }
    }
    return false;
  }

  /**
   * Handle message delivered confirmation
   */
  private handleMessageDelivered(
    socket: AuthenticatedSocket,
    data: { messageId: string; clientMessageId?: string }
  ): void {
    if (!socket.user) return;

    const { messageId, clientMessageId } = data;

    // Update delivery status in queue
    const userQueue = this.messageDeliveryQueue.get(socket.user.userId) || [];
    const confirmationIndex = userQueue.findIndex(
      c =>
        c.messageId === messageId ||
        (clientMessageId && c.clientMessageId === clientMessageId)
    );

    if (confirmationIndex !== -1) {
      userQueue[confirmationIndex].status = 'delivered';
      userQueue[confirmationIndex].timestamp = new Date();
    }

    console.log(
      `✅ Message delivered confirmation: ${messageId} from ${socket.user.email}`
    );
  }

  /**
   * Handle message read confirmation
   */
  private handleMessageRead(
    socket: AuthenticatedSocket,
    data: { messageId: string; clientMessageId?: string }
  ): void {
    if (!socket.user) return;

    const { messageId, clientMessageId } = data;

    // Update delivery status in queue
    const userQueue = this.messageDeliveryQueue.get(socket.user.userId) || [];
    const confirmationIndex = userQueue.findIndex(
      c =>
        c.messageId === messageId ||
        (clientMessageId && c.clientMessageId === clientMessageId)
    );

    if (confirmationIndex !== -1) {
      userQueue[confirmationIndex].status = 'read';
      userQueue[confirmationIndex].timestamp = new Date();
    }

    console.log(
      `👁️ Message read confirmation: ${messageId} from ${socket.user.email}`
    );
  }

  /**
   * Handle delivery status request
   */
  private async handleDeliveryStatusRequest(
    socket: AuthenticatedSocket,
    data: { messageIds: string[] }
  ): Promise<void> {
    if (!socket.user) return;

    const { messageIds } = data;
    const userQueue = this.messageDeliveryQueue.get(socket.user.userId) || [];

    const statusUpdates = messageIds.map(messageId => {
      const confirmation = userQueue.find(c => c.messageId === messageId);
      return {
        messageId,
        status: confirmation?.status || 'unknown',
        timestamp: confirmation?.timestamp || new Date(),
      };
    });

    socket.emit('delivery-status-update', {
      statusUpdates,
    });
  }

  /**
   * Handle message resend request
   */
  private async handleResendMessage(
    socket: AuthenticatedSocket,
    data: { messageId: string; clientMessageId?: string }
  ): Promise<void> {
    if (!socket.user) return;

    const { messageId, clientMessageId } = data;

    try {
      // Get the original message
      const message = await Message.findById(messageId);
      if (!message) {
        throw new Error('Message not found');
      }

      // Verify user owns this message
      if (message.senderId.toString() !== socket.user.userId) {
        throw new Error('Not authorized to resend this message');
      }

      // Get chat room for decryption
      const chatRoom = await ChatRoom.findById(message.roomId).select(
        '+encryptionKey'
      );
      if (!chatRoom) {
        throw new Error('Chat room not found');
      }

      // Decrypt and resend the message
      const decryptedContent = message.decryptMessage(chatRoom.encryptionKey);

      // Resend the message
      await this.handleSendMessage(socket, {
        roomId: message.roomId.toString(),
        content: decryptedContent,
        messageType: message.messageType,
        clientMessageId: clientMessageId || undefined,
      });

      console.log(`🔄 Message resent: ${messageId} by ${socket.user.email}`);
    } catch (error) {
      console.error('Error resending message:', error);
      throw error;
    }
  }

  /**
   * Handle get room info request
   */
  private async handleGetRoomInfo(
    socket: AuthenticatedSocket,
    roomId: string
  ): Promise<void> {
    if (!socket.user) return;

    try {
      const chatRoom = await ChatRoom.findById(roomId);
      if (!chatRoom) {
        throw new Error('Chat room not found');
      }

      // Verify user is participant
      const isParticipant =
        chatRoom.donorId.toString() === socket.user.userId ||
        chatRoom.seekerId.toString() === socket.user.userId;

      if (!isParticipant) {
        throw new Error('Not authorized to access this room');
      }

      // Get participant info
      const participants = await User.find({
        _id: { $in: [chatRoom.donorId, chatRoom.seekerId] },
      }).select('firstName lastName role');

      const roomInfo = {
        _id: chatRoom._id,
        requestId: chatRoom.requestId,
        status: chatRoom.status,
        lastActivity: chatRoom.lastActivity,
        createdAt: chatRoom.createdAt,
        participants: participants.map(p => ({
          _id: p._id,
          firstName: p.firstName,
          lastName: p.lastName,
          role: p.role,
          isOnline: this.isUserOnline(p._id.toString()),
        })),
      };

      socket.emit('room-info', roomInfo);
    } catch (error) {
      console.error('Error getting room info:', error);
      throw error;
    }
  }

  /**
   * Handle get active rooms request
   */
  private async handleGetActiveRooms(
    socket: AuthenticatedSocket
  ): Promise<void> {
    if (!socket.user) return;

    try {
      // Get all chat rooms where user is a participant
      const chatRooms = await ChatRoom.find({
        $or: [
          { donorId: socket.user.userId },
          { seekerId: socket.user.userId },
        ],
        status: 'active',
      })
        .populate('requestId', 'bloodGroup urgencyLevel')
        .sort({ lastActivity: -1 });

      const activeRooms = await Promise.all(
        chatRooms.map(async room => {
          const otherParticipantId =
            room.donorId.toString() === socket.user!.userId
              ? room.seekerId.toString()
              : room.donorId.toString();

          const otherParticipant = await User.findById(
            otherParticipantId
          ).select('firstName lastName role');

          const unreadCount = await Message.getUnreadCount(
            room._id.toString(),
            socket.user!.userId
          );

          return {
            _id: room._id,
            requestId: room.requestId,
            otherParticipant: {
              _id: otherParticipant?._id,
              firstName: otherParticipant?.firstName,
              lastName: otherParticipant?.lastName,
              role: otherParticipant?.role,
              isOnline: this.isUserOnline(otherParticipantId),
            },
            lastActivity: room.lastActivity,
            unreadCount,
            status: room.status,
          };
        })
      );

      socket.emit('active-rooms', { rooms: activeRooms });
    } catch (error) {
      console.error('Error getting active rooms:', error);
      throw error;
    }
  }

  /**
   * Get connection statistics
   */
  public getConnectionStats(): ConnectionStats {
    return { ...this.connectionStats };
  }

  /**
   * Get room participants count
   */
  public getRoomParticipantsCount(roomId: string): number {
    return this.roomParticipants.get(roomId)?.size || 0;
  }

  /**
   * Cleanup method for graceful shutdown
   */
  public cleanup(): void {
    if (this.heartbeatInterval) {
      clearInterval(this.heartbeatInterval);
      this.heartbeatInterval = null;
    }

    // Disconnect all sockets
    this.userSockets.forEach(socket => {
      socket.disconnect(true);
    });

    // Clear all maps
    this.connectedUsers.clear();
    this.userSockets.clear();
    this.roomParticipants.clear();
    this.messageDeliveryQueue.clear();

    console.log('🧹 SocketService cleanup completed');
  }
}
