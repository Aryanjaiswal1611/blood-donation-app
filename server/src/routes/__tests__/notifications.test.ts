/**
 * Integration tests for Notification Routes
 * Tests device token management and notification preferences endpoints
 */

import request from 'supertest';
import express from 'express';
import { User } from '../../models/User';
import notificationRoutes from '../notifications';
import { pushNotificationService } from '../../services/pushNotificationService';

// Mock dependencies
jest.mock('../../models/User');
jest.mock('../../services/pushNotificationService');
jest.mock('../../middleware/auth', () => ({
  authenticate: (req: any, _res: any, next: any) => {
    req.authUser = { userId: '507f1f77bcf86cd799439011' };
    next();
  }
}));

const app = express();
app.use(express.json());
app.use('/api/notifications', notificationRoutes);

describe('Notification Routes', () => {
  let mockUser: any;
  let mockToken: string;

  beforeEach(() => {
    jest.clearAllMocks();

    mockUser = {
      _id: '507f1f77bcf86cd799439011',
      email: 'test@example.com',
      firstName: 'John',
      lastName: 'Doe',
      deviceTokens: [],
      notificationPreferences: {
        pushNotifications: true,
        emailNotifications: true,
        smsNotifications: false,
        emergencyAlerts: true,
        donorResponseAlerts: true,
        requestUpdates: true,
        cooldownReminders: true,
        dailySummary: false
      },
      save: jest.fn().mockResolvedValue(true)
    };

    mockToken = 'valid_jwt_token';
  });

  describe('POST /api/notifications/device-token', () => {
    it('should register a device token', async () => {
      (User.findById as jest.Mock).mockResolvedValue(mockUser);
      (pushNotificationService.registerDeviceToken as jest.Mock).mockResolvedValue(undefined);

      const response = await request(app)
        .post('/api/notifications/device-token')
        .set('Authorization', `Bearer ${mockToken}`)
        .send({
          token: 'fcm_token_123',
          platform: 'ios',
          deviceId: 'device_123'
        });

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(response.body.message).toContain('registered successfully');
      expect(pushNotificationService.registerDeviceToken).toHaveBeenCalledWith(
        mockUser,
        'fcm_token_123',
        'ios',
        'device_123'
      );
    });

    it('should return 400 if required fields are missing', async () => {
      const response = await request(app)
        .post('/api/notifications/device-token')
        .set('Authorization', `Bearer ${mockToken}`)
        .send({
          token: 'fcm_token_123'
          // Missing platform and deviceId
        });

      expect(response.status).toBe(400);
      expect(response.body.success).toBe(false);
      expect(response.body.message).toContain('required');
    });

    it('should return 400 if platform is invalid', async () => {
      const response = await request(app)
        .post('/api/notifications/device-token')
        .set('Authorization', `Bearer ${mockToken}`)
        .send({
          token: 'fcm_token_123',
          platform: 'invalid_platform',
          deviceId: 'device_123'
        });

      expect(response.status).toBe(400);
      expect(response.body.success).toBe(false);
      expect(response.body.message).toContain('Platform must be');
    });

    it('should return 404 if user not found', async () => {
      (User.findById as jest.Mock).mockResolvedValue(null);

      const response = await request(app)
        .post('/api/notifications/device-token')
        .set('Authorization', `Bearer ${mockToken}`)
        .send({
          token: 'fcm_token_123',
          platform: 'ios',
          deviceId: 'device_123'
        });

      expect(response.status).toBe(404);
      expect(response.body.success).toBe(false);
      expect(response.body.message).toContain('User not found');
    });
  });

  describe('DELETE /api/notifications/device-token/:deviceId', () => {
    it('should unregister a device token', async () => {
      (User.findById as jest.Mock).mockResolvedValue(mockUser);
      (pushNotificationService.unregisterDeviceToken as jest.Mock).mockResolvedValue(undefined);

      const response = await request(app)
        .delete('/api/notifications/device-token/device_123')
        .set('Authorization', `Bearer ${mockToken}`);

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(response.body.message).toContain('unregistered successfully');
      expect(pushNotificationService.unregisterDeviceToken).toHaveBeenCalledWith(
        mockUser,
        'device_123'
      );
    });

    it('should return 404 if user not found', async () => {
      (User.findById as jest.Mock).mockResolvedValue(null);

      const response = await request(app)
        .delete('/api/notifications/device-token/device_123')
        .set('Authorization', `Bearer ${mockToken}`);

      expect(response.status).toBe(404);
      expect(response.body.success).toBe(false);
    });
  });

  describe('GET /api/notifications/device-tokens', () => {
    it('should return user device tokens', async () => {
      mockUser.deviceTokens = [
        {
          token: 'token_1',
          platform: 'ios',
          deviceId: 'device_1',
          lastUsed: new Date()
        },
        {
          token: 'token_2',
          platform: 'android',
          deviceId: 'device_2',
          lastUsed: new Date()
        }
      ];

      (User.findById as jest.Mock).mockResolvedValue(mockUser);

      const response = await request(app)
        .get('/api/notifications/device-tokens')
        .set('Authorization', `Bearer ${mockToken}`);

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(response.body.deviceTokens).toHaveLength(2);
      expect(response.body.deviceTokens[0]).toHaveProperty('platform');
      expect(response.body.deviceTokens[0]).toHaveProperty('deviceId');
      expect(response.body.deviceTokens[0]).not.toHaveProperty('token'); // Token should not be exposed
    });

    it('should return empty array if no tokens', async () => {
      (User.findById as jest.Mock).mockResolvedValue(mockUser);

      const response = await request(app)
        .get('/api/notifications/device-tokens')
        .set('Authorization', `Bearer ${mockToken}`);

      expect(response.status).toBe(200);
      expect(response.body.deviceTokens).toHaveLength(0);
    });
  });

  describe('GET /api/notifications/preferences', () => {
    it('should return notification preferences', async () => {
      (User.findById as jest.Mock).mockResolvedValue(mockUser);

      const response = await request(app)
        .get('/api/notifications/preferences')
        .set('Authorization', `Bearer ${mockToken}`);

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(response.body.preferences).toMatchObject({
        pushNotifications: true,
        emailNotifications: true,
        smsNotifications: false,
        emergencyAlerts: true,
        donorResponseAlerts: true,
        requestUpdates: true,
        cooldownReminders: true,
        dailySummary: false
      });
    });

    it('should return 404 if user not found', async () => {
      (User.findById as jest.Mock).mockResolvedValue(null);

      const response = await request(app)
        .get('/api/notifications/preferences')
        .set('Authorization', `Bearer ${mockToken}`);

      expect(response.status).toBe(404);
      expect(response.body.success).toBe(false);
    });
  });

  describe('PUT /api/notifications/preferences', () => {
    it('should update notification preferences', async () => {
      (User.findById as jest.Mock).mockResolvedValue(mockUser);

      const response = await request(app)
        .put('/api/notifications/preferences')
        .set('Authorization', `Bearer ${mockToken}`)
        .send({
          pushNotifications: false,
          emergencyAlerts: false,
          dailySummary: true
        });

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(response.body.message).toContain('updated successfully');
      expect(mockUser.notificationPreferences.pushNotifications).toBe(false);
      expect(mockUser.notificationPreferences.emergencyAlerts).toBe(false);
      expect(mockUser.notificationPreferences.dailySummary).toBe(true);
      expect(mockUser.save).toHaveBeenCalled();
    });

    it('should only update provided preferences', async () => {
      (User.findById as jest.Mock).mockResolvedValue(mockUser);

      const response = await request(app)
        .put('/api/notifications/preferences')
        .set('Authorization', `Bearer ${mockToken}`)
        .send({
          pushNotifications: false
        });

      expect(response.status).toBe(200);
      expect(mockUser.notificationPreferences.pushNotifications).toBe(false);
      expect(mockUser.notificationPreferences.emailNotifications).toBe(true); // Unchanged
    });

    it('should return 404 if user not found', async () => {
      (User.findById as jest.Mock).mockResolvedValue(null);

      const response = await request(app)
        .put('/api/notifications/preferences')
        .set('Authorization', `Bearer ${mockToken}`)
        .send({
          pushNotifications: false
        });

      expect(response.status).toBe(404);
      expect(response.body.success).toBe(false);
    });
  });

  describe('POST /api/notifications/test', () => {
    it('should send a test notification', async () => {
      (User.findById as jest.Mock).mockResolvedValue(mockUser);
      (pushNotificationService.sendPushNotification as jest.Mock).mockResolvedValue(undefined);

      const response = await request(app)
        .post('/api/notifications/test')
        .set('Authorization', `Bearer ${mockToken}`);

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(response.body.message).toContain('Test notification sent');
      expect(pushNotificationService.sendPushNotification).toHaveBeenCalledWith(
        mockUser,
        expect.objectContaining({
          type: 'general',
          title: 'Test Notification'
        })
      );
    });

    it('should return 404 if user not found', async () => {
      (User.findById as jest.Mock).mockResolvedValue(null);

      const response = await request(app)
        .post('/api/notifications/test')
        .set('Authorization', `Bearer ${mockToken}`);

      expect(response.status).toBe(404);
      expect(response.body.success).toBe(false);
    });
  });
});
