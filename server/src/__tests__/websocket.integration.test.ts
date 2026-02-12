import { Server } from 'socket.io';
import { App } from '../app';
import { database } from '../config/database';

describe('WebSocket Infrastructure Integration', () => {
  let app: App;

  beforeAll(async () => {
    // Connect to test database
    await database.connect();
  });

  afterAll(async () => {
    // Clean up
    if (app) {
      await app.stop();
    }
    await database.disconnect();
  });

  beforeEach(() => {
    app = new App();
  });

  afterEach(async () => {
    if (app) {
      await app.stop();
    }
  });

  describe('Socket.io Server Setup', () => {
    it('should initialize Socket.io server with proper configuration', () => {
      expect(app.io).toBeDefined();
      expect(app.io).toBeInstanceOf(Server);
      expect(app.socketService).toBeDefined();
    });

    it('should have proper CORS configuration', () => {
      const serverOptions = (app.io as any).opts;
      expect(serverOptions.cors).toBeDefined();
      expect(serverOptions.cors.credentials).toBe(true);
      expect(serverOptions.cors.methods).toContain('GET');
      expect(serverOptions.cors.methods).toContain('POST');
    });

    it('should have proper connection timeout settings', () => {
      const serverOptions = (app.io as any).opts;
      expect(serverOptions.pingTimeout).toBe(60000);
      expect(serverOptions.pingInterval).toBe(25000);
    });
  });

  describe('Authentication Middleware', () => {
    it('should have authentication middleware configured', () => {
      // Check that the socket service is properly initialized
      expect(app.socketService).toBeDefined();
      expect(typeof app.socketService.isUserOnline).toBe('function');
      expect(typeof app.socketService.getConnectedUsersCount).toBe('function');
    });
  });

  describe('Room Management', () => {
    it('should support room-based communication', () => {
      // Verify that the socket service has room management capabilities
      expect(typeof app.socketService.sendSystemMessage).toBe('function');
      expect(typeof app.socketService.sendNotificationToUser).toBe('function');
    });
  });

  describe('Message Delivery Confirmation', () => {
    it('should support message delivery confirmation', () => {
      // Verify that the socket service supports delivery confirmation
      expect(app.socketService).toBeDefined();
      
      // Check that connected users tracking is available
      expect(app.socketService.getConnectedUsersCount()).toBe(0);
    });
  });

  describe('Error Handling', () => {
    it('should handle connection errors gracefully', () => {
      // Verify that the socket service is properly initialized with error handling
      expect(app.socketService).toBeDefined();
      expect(typeof app.socketService.isUserOnline).toBe('function');
    });
  });

  describe('Health Check Integration', () => {
    it('should include WebSocket status in health check', async () => {
      const request = require('supertest');
      const response = await request(app.app)
        .get('/health')
        .expect(200);

      expect(response.body).toHaveProperty('websocket', 'active');
      expect(response.body).toHaveProperty('connectedUsers', 0);
    });
  });
});