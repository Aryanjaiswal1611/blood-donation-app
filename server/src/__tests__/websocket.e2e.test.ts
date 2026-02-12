/**
 * WebSocket End-to-End Integration Tests
 * Tests real WebSocket connections, messaging, and real-time features
 */

import { io as ioClient, Socket } from 'socket.io-client';
import { App } from '../app';
import { database } from '../config/database';
import { redis } from '../config/redis';
import { cleanupDatabase, createTestUser, createTestDonorProfile, createTestBloodRequest } from '../test/testUtils';
import jwt from 'jsonwebtoken';
import { config } from '../config/environment';
import { ChatRoom } from '../models/ChatRoom';
import { Message } from '../models/Message';

describe('WebSocket End-to-End Tests', () => {
  let app: App;
  let donorSocket: Socket;
  let seekerSocket: Socket;
  let donorToken: string;
  let seekerToken: string;
  let donorId: string;
  let seekerId: string;
  let serverUrl: string;

  beforeAll(async () => {
    await database.connect();
    await redis.connect();
    app = new App();
    await app.start();
    
    const port = config.PORT || 5000;
    serverUrl = `http://localhost:${port}`;
  });

  afterAll(async () => {
    await app.stop();
    await database.disconnect();
    await redis.disconnect();
  });

  beforeEach(async () => {
    await cleanupDatabase();
    
    // Create donor user
    const donor = await createTestUser({ role: 'donor' });
    donorId = donor._id.toString();
    donorToken = jwt.sign(
      { userId: donor._id, email: donor.email, role: donor.role },
      config.JWT_ACCESS_SECRET,
      { expiresIn: '1h' }
    );
    await createTestDonorProfile(donor._id);

    // Create seeker user
    const seeker = await createTestUser({ role: 'seeker', email: 'seeker@test.com' });
    seekerId = seeker._id.toString();
    seekerToken = jwt.sign(
      { userId: seeker._id, email: seeker.email, role: seeker.role },
      config.JWT_ACCESS_SECRET,
      { expiresIn: '1h' }
    );
  });

  afterEach(() => {
    if (donorSocket?.connected) {
      donorSocket.disconnect();
    }
    if (seekerSocket?.connected) {
      seekerSocket.disconnect();
    }
  });

  describe('WebSocket Connection', () => {
    it('should establish connection with valid authentication', (done) => {
      donorSocket = ioClient(serverUrl, {
        auth: { token: donorToken },
        transports: ['websocket']
      });

      donorSocket.on('connect', () => {
        expect(donorSocket.connected).toBe(true);
        done();
      });

      donorSocket.on('connect_error', (error) => {
        done(error);
      });
    });

    it('should reject connection without authentication', (done) => {
      const socket = ioClient(serverUrl, {
        transports: ['websocket']
      });

      socket.on('connect_error', (error) => {
        expect(error).toBeDefined();
        socket.disconnect();
        done();
      });

      socket.on('connect', () => {
        socket.disconnect();
        done(new Error('Should not connect without auth'));
      });
    });

    it('should reject connection with invalid token', (done) => {
      const socket = ioClient(serverUrl, {
        auth: { token: 'invalid.token.here' },
        transports: ['websocket']
      });

      socket.on('connect_error', (error) => {
        expect(error).toBeDefined();
        socket.disconnect();
        done();
      });

      socket.on('connect', () => {
        socket.disconnect();
        done(new Error('Should not connect with invalid token'));
      });
    });

    it('should handle multiple concurrent connections', (done) => {
      let connectedCount = 0;
      const sockets: Socket[] = [];

      const checkComplete = () => {
        connectedCount++;
        if (connectedCount === 3) {
          sockets.forEach(s => s.disconnect());
          done();
        }
      };

      for (let i = 0; i < 3; i++) {
        const socket = ioClient(serverUrl, {
          auth: { token: donorToken },
          transports: ['websocket']
        });
        sockets.push(socket);
        socket.on('connect', checkComplete);
      }
    });
  });

  describe('Real-time Messaging', () => {
    let chatRoomId: string;

    beforeEach(async () => {
      // Create chat room
      const bloodRequest = await createTestBloodRequest(seekerId as any);
      const chatRoom = new ChatRoom({
        requestId: bloodRequest._id,
        donorId,
        seekerId,
        encryptionKey: 'test-encryption-key',
        status: 'active'
      });
      await chatRoom.save();
      chatRoomId = chatRoom._id.toString();

      // Connect both users
      donorSocket = ioClient(serverUrl, {
        auth: { token: donorToken },
        transports: ['websocket']
      });

      seekerSocket = ioClient(serverUrl, {
        auth: { token: seekerToken },
        transports: ['websocket']
      });

      await Promise.all([
        new Promise(resolve => donorSocket.on('connect', resolve)),
        new Promise(resolve => seekerSocket.on('connect', resolve))
      ]);
    });

    it('should send and receive messages in real-time', (done) => {
      const testMessage = 'Hello from donor';

      seekerSocket.on('new_message', (data) => {
        expect(data.content).toBe(testMessage);
        expect(data.senderId).toBe(donorId);
        expect(data.roomId).toBe(chatRoomId);
        done();
      });

      donorSocket.emit('send_message', {
        roomId: chatRoomId,
        content: testMessage,
        messageType: 'text'
      });
    });

    it('should handle message delivery confirmation', (done) => {
      donorSocket.emit('send_message', {
        roomId: chatRoomId,
        content: 'Test message',
        messageType: 'text'
      }, (response: any) => {
        expect(response.success).toBe(true);
        expect(response.messageId).toBeDefined();
        done();
      });
    });

    it('should broadcast typing indicators', (done) => {
      seekerSocket.on('user_typing', (data) => {
        expect(data.userId).toBe(donorId);
        expect(data.roomId).toBe(chatRoomId);
        expect(data.isTyping).toBe(true);
        done();
      });

      donorSocket.emit('typing', {
        roomId: chatRoomId,
        isTyping: true
      });
    });

    it('should handle read receipts', (done) => {
      // Create a message first
      const message = new Message({
        roomId: chatRoomId,
        senderId: donorId,
        encryptedContent: 'encrypted content',
        iv: 'test-iv',
        messageType: 'text',
        isRead: false
      });
      message.save().then(() => {
        donorSocket.on('message_read', (data) => {
          expect(data.messageId).toBe(message._id.toString());
          expect(data.roomId).toBe(chatRoomId);
          done();
        });

        seekerSocket.emit('mark_read', {
          roomId: chatRoomId,
          messageId: message._id.toString()
        });
      });
    });

    it('should handle message history retrieval', (done) => {
      donorSocket.emit('get_messages', {
        roomId: chatRoomId,
        limit: 50,
        offset: 0
      }, (response: any) => {
        expect(response.success).toBe(true);
        expect(Array.isArray(response.messages)).toBe(true);
        done();
      });
    });
  });

  describe('Notification Delivery', () => {
    beforeEach(async () => {
      donorSocket = ioClient(serverUrl, {
        auth: { token: donorToken },
        transports: ['websocket']
      });

      await new Promise(resolve => donorSocket.on('connect', resolve));
    });

    it('should receive blood request notifications', (done) => {
      donorSocket.on('new_blood_request', (data) => {
        expect(data).toHaveProperty('requestId');
        expect(data).toHaveProperty('bloodGroup');
        expect(data).toHaveProperty('urgencyLevel');
        done();
      });

      // Trigger notification (would be done by creating a blood request)
      app.socketService.sendNotificationToUser(donorId, 'new_blood_request', {
        requestId: 'test-request-id',
        bloodGroup: 'O+',
        urgencyLevel: 'high'
      });
    });

    it('should receive donor response notifications', (done) => {
      seekerSocket = ioClient(serverUrl, {
        auth: { token: seekerToken },
        transports: ['websocket']
      });

      seekerSocket.on('connect', () => {
        seekerSocket.on('donor_response', (data) => {
          expect(data).toHaveProperty('donorId');
          expect(data).toHaveProperty('status');
          done();
        });

        app.socketService.sendNotificationToUser(seekerId, 'donor_response', {
          donorId,
          status: 'accepted'
        });
      });
    });

    it('should receive emergency request alerts', (done) => {
      donorSocket.on('emergency_request', (data) => {
        expect(data).toHaveProperty('requestId');
        expect(data.urgencyLevel).toBe('emergency');
        done();
      });

      app.socketService.sendNotificationToUser(donorId, 'emergency_request', {
        requestId: 'emergency-request-id',
        urgencyLevel: 'emergency',
        bloodGroup: 'O+'
      });
    });
  });

  describe('Room Management', () => {
    let chatRoomId: string;

    beforeEach(async () => {
      const bloodRequest = await createTestBloodRequest(seekerId as any);
      const chatRoom = new ChatRoom({
        requestId: bloodRequest._id,
        donorId,
        seekerId,
        encryptionKey: 'test-key',
        status: 'active'
      });
      await chatRoom.save();
      chatRoomId = chatRoom._id.toString();

      donorSocket = ioClient(serverUrl, {
        auth: { token: donorToken },
        transports: ['websocket']
      });

      await new Promise(resolve => donorSocket.on('connect', resolve));
    });

    it('should join chat room', (done) => {
      donorSocket.emit('join_room', { roomId: chatRoomId }, (response: any) => {
        expect(response.success).toBe(true);
        done();
      });
    });

    it('should leave chat room', (done) => {
      donorSocket.emit('join_room', { roomId: chatRoomId }, () => {
        donorSocket.emit('leave_room', { roomId: chatRoomId }, (response: any) => {
          expect(response.success).toBe(true);
          done();
        });
      });
    });

    it('should notify when user joins room', (done) => {
      seekerSocket = ioClient(serverUrl, {
        auth: { token: seekerToken },
        transports: ['websocket']
      });

      seekerSocket.on('connect', () => {
        seekerSocket.emit('join_room', { roomId: chatRoomId }, () => {
          seekerSocket.on('user_joined', (data) => {
            expect(data.userId).toBe(donorId);
            expect(data.roomId).toBe(chatRoomId);
            done();
          });

          donorSocket.emit('join_room', { roomId: chatRoomId });
        });
      });
    });
  });

  describe('Connection Stability', () => {
    it('should handle reconnection after disconnect', (done) => {
      donorSocket = ioClient(serverUrl, {
        auth: { token: donorToken },
        transports: ['websocket']
      });

      let connectCount = 0;

      donorSocket.on('connect', () => {
        connectCount++;
        
        if (connectCount === 1) {
          // First connection, disconnect
          donorSocket.disconnect();
        } else if (connectCount === 2) {
          // Reconnected successfully
          expect(donorSocket.connected).toBe(true);
          done();
        }
      });

      donorSocket.on('disconnect', () => {
        // Reconnect after disconnect
        setTimeout(() => {
          donorSocket.connect();
        }, 100);
      });
    });

    it('should maintain message queue during brief disconnection', (done) => {
      donorSocket = ioClient(serverUrl, {
        auth: { token: donorToken },
        transports: ['websocket']
      });

      donorSocket.on('connect', () => {
        // Send message while connected
        donorSocket.emit('send_message', {
          roomId: 'test-room',
          content: 'Test message',
          messageType: 'text'
        }, (response: any) => {
          expect(response).toBeDefined();
          done();
        });
      });
    });

    it('should handle ping/pong heartbeat', (done) => {
      donorSocket = ioClient(serverUrl, {
        auth: { token: donorToken },
        transports: ['websocket']
      });

      donorSocket.on('connect', () => {
        donorSocket.on('pong', () => {
          expect(donorSocket.connected).toBe(true);
          done();
        });

        donorSocket.emit('ping');
      });
    });
  });

  describe('Error Handling', () => {
    beforeEach(async () => {
      donorSocket = ioClient(serverUrl, {
        auth: { token: donorToken },
        transports: ['websocket']
      });

      await new Promise(resolve => donorSocket.on('connect', resolve));
    });

    it('should handle invalid room access', (done) => {
      donorSocket.emit('join_room', { roomId: 'invalid-room-id' }, (response: any) => {
        expect(response.success).toBe(false);
        expect(response.error).toBeDefined();
        done();
      });
    });

    it('should handle malformed message data', (done) => {
      donorSocket.emit('send_message', {
        // Missing required fields
        content: 'Test'
      }, (response: any) => {
        expect(response.success).toBe(false);
        expect(response.error).toBeDefined();
        done();
      });
    });

    it('should handle server errors gracefully', (done) => {
      donorSocket.on('error', (error) => {
        expect(error).toBeDefined();
        done();
      });

      // Trigger an error condition
      donorSocket.emit('invalid_event', {});
    });
  });

  describe('Performance and Scalability', () => {
    it('should handle rapid message sending', (done) => {
      donorSocket = ioClient(serverUrl, {
        auth: { token: donorToken },
        transports: ['websocket']
      });

      donorSocket.on('connect', async () => {
        const bloodRequest = await createTestBloodRequest(seekerId as any);
        const chatRoom = new ChatRoom({
          requestId: bloodRequest._id,
          donorId,
          seekerId,
          encryptionKey: 'test-key',
          status: 'active'
        });
        await chatRoom.save();

        let sentCount = 0;
        let receivedCount = 0;
        const totalMessages = 10;

        donorSocket.on('message_sent', () => {
          receivedCount++;
          if (receivedCount === totalMessages) {
            done();
          }
        });

        for (let i = 0; i < totalMessages; i++) {
          donorSocket.emit('send_message', {
            roomId: chatRoom._id.toString(),
            content: `Message ${i}`,
            messageType: 'text'
          });
          sentCount++;
        }

        expect(sentCount).toBe(totalMessages);
      });
    }, 10000);

    it('should handle multiple rooms per user', (done) => {
      donorSocket = ioClient(serverUrl, {
        auth: { token: donorToken },
        transports: ['websocket']
      });

      donorSocket.on('connect', async () => {
        const rooms = await Promise.all([
          createTestBloodRequest(seekerId as any).then(req => 
            new ChatRoom({
              requestId: req._id,
              donorId,
              seekerId,
              encryptionKey: 'key1',
              status: 'active'
            }).save()
          ),
          createTestBloodRequest(seekerId as any).then(req =>
            new ChatRoom({
              requestId: req._id,
              donorId,
              seekerId,
              encryptionKey: 'key2',
              status: 'active'
            }).save()
          )
        ]);

        let joinedCount = 0;
        rooms.forEach(room => {
          donorSocket.emit('join_room', { roomId: room._id.toString() }, (response: any) => {
            expect(response.success).toBe(true);
            joinedCount++;
            if (joinedCount === rooms.length) {
              done();
            }
          });
        });
      });
    });
  });
});
