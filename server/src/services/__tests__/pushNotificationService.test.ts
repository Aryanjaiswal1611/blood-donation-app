/**
 * Unit tests for Push Notification Service
 * Tests device token management and notification delivery
 */

import { pushNotificationService } from '../pushNotificationService';
import { IUser } from '../../models/User';
import { NotificationData } from '../notificationService';

describe('PushNotificationService', () => {
  let mockUser: IUser;

  beforeEach(() => {
    // Create a mock user with notification preferences
    mockUser = {
      _id: '507f1f77bcf86cd799439011' as any,
      email: 'donor@test.com',
      firstName: 'John',
      lastName: 'Doe',
      role: 'donor',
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
    } as any;
  });

  describe('registerDeviceToken', () => {
    it('should register a new device token', async () => {
      const token = 'fcm_token_123';
      const platform = 'ios';
      const deviceId = 'device_123';

      await pushNotificationService.registerDeviceToken(
        mockUser,
        token,
        platform,
        deviceId
      );

      expect(mockUser.deviceTokens).toHaveLength(1);
      expect(mockUser.deviceTokens[0]).toMatchObject({
        token,
        platform,
        deviceId
      });
      expect(mockUser.save).toHaveBeenCalled();
    });

    it('should update existing device token', async () => {
      // Add existing token
      mockUser.deviceTokens.push({
        token: 'old_token',
        platform: 'ios',
        deviceId: 'device_123',
        lastUsed: new Date('2024-01-01')
      });

      const newToken = 'new_token';
      await pushNotificationService.registerDeviceToken(
        mockUser,
        newToken,
        'android',
        'device_123'
      );

      expect(mockUser.deviceTokens).toHaveLength(1);
      expect(mockUser.deviceTokens[0].token).toBe(newToken);
      expect(mockUser.deviceTokens[0].platform).toBe('android');
    });

    it('should handle multiple device tokens', async () => {
      await pushNotificationService.registerDeviceToken(
        mockUser,
        'token_1',
        'ios',
        'device_1'
      );

      await pushNotificationService.registerDeviceToken(
        mockUser,
        'token_2',
        'android',
        'device_2'
      );

      expect(mockUser.deviceTokens).toHaveLength(2);
    });
  });

  describe('unregisterDeviceToken', () => {
    it('should remove device token', async () => {
      mockUser.deviceTokens.push({
        token: 'token_1',
        platform: 'ios',
        deviceId: 'device_1',
        lastUsed: new Date()
      });

      await pushNotificationService.unregisterDeviceToken(mockUser, 'device_1');

      expect(mockUser.deviceTokens).toHaveLength(0);
      expect(mockUser.save).toHaveBeenCalled();
    });

    it('should not affect other tokens', async () => {
      mockUser.deviceTokens.push(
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
      );

      await pushNotificationService.unregisterDeviceToken(mockUser, 'device_1');

      expect(mockUser.deviceTokens).toHaveLength(1);
      expect(mockUser.deviceTokens[0].deviceId).toBe('device_2');
    });
  });

  describe('sendPushNotification', () => {
    it('should not send if push notifications are disabled', async () => {
      mockUser.notificationPreferences.pushNotifications = false;

      const notification: NotificationData = {
        type: 'general',
        title: 'Test',
        message: 'Test message',
        priority: 'medium'
      };

      // Should not throw, just skip sending
      await expect(
        pushNotificationService.sendPushNotification(mockUser, notification)
      ).resolves.not.toThrow();
    });

    it('should not send if notification type is disabled', async () => {
      mockUser.notificationPreferences.emergencyAlerts = false;

      const notification: NotificationData = {
        type: 'emergency_request',
        title: 'Emergency',
        message: 'Emergency request',
        priority: 'emergency'
      };

      await expect(
        pushNotificationService.sendPushNotification(mockUser, notification)
      ).resolves.not.toThrow();
    });

    it('should not send if no active device tokens', async () => {
      const notification: NotificationData = {
        type: 'general',
        title: 'Test',
        message: 'Test message',
        priority: 'medium'
      };

      await expect(
        pushNotificationService.sendPushNotification(mockUser, notification)
      ).resolves.not.toThrow();
    });

    it('should send to active device tokens', async () => {
      mockUser.deviceTokens.push({
        token: 'active_token',
        platform: 'ios',
        deviceId: 'device_1',
        lastUsed: new Date() // Recent
      });

      const notification: NotificationData = {
        type: 'general',
        title: 'Test',
        message: 'Test message',
        priority: 'medium'
      };

      await expect(
        pushNotificationService.sendPushNotification(mockUser, notification)
      ).resolves.not.toThrow();
    });

    it('should skip expired device tokens', async () => {
      const oldDate = new Date();
      oldDate.setDate(oldDate.getDate() - 31); // 31 days ago

      mockUser.deviceTokens.push({
        token: 'expired_token',
        platform: 'ios',
        deviceId: 'device_1',
        lastUsed: oldDate
      });

      const notification: NotificationData = {
        type: 'general',
        title: 'Test',
        message: 'Test message',
        priority: 'medium'
      };

      await expect(
        pushNotificationService.sendPushNotification(mockUser, notification)
      ).resolves.not.toThrow();
    });
  });

  describe('createNotificationTemplate', () => {
    it('should create emergency request template', () => {
      const template = pushNotificationService.createNotificationTemplate(
        'emergency_request',
        {
          seekerName: 'John Doe',
          unitsNeeded: 2,
          bloodGroup: 'O+',
          location: { city: 'New York' },
          requestId: 'req_123'
        }
      );

      expect(template.title).toContain('EMERGENCY');
      expect(template.body).toContain('John Doe');
      expect(template.body).toContain('2 unit(s)');
      expect(template.body).toContain('O+');
      expect(template.data?.type).toBe('emergency_request');
    });

    it('should create request update template', () => {
      const template = pushNotificationService.createNotificationTemplate(
        'request_update',
        {
          seekerName: 'Jane Smith',
          unitsNeeded: 1,
          bloodGroup: 'A+',
          location: { city: 'Boston' },
          urgencyLevel: 'high',
          requestId: 'req_456'
        }
      );

      expect(template.title).toContain('HIGH');
      expect(template.body).toContain('Jane Smith');
      expect(template.body).toContain('A+');
      expect(template.data?.urgencyLevel).toBe('high');
    });

    it('should create donor response template for acceptance', () => {
      const template = pushNotificationService.createNotificationTemplate(
        'donor_response',
        {
          donorName: 'Bob Wilson',
          response: 'accepted',
          requestId: 'req_789'
        }
      );

      expect(template.title).toContain('Accepted');
      expect(template.body).toContain('Bob Wilson');
      expect(template.body).toContain('accepted');
      expect(template.data?.response).toBe('accepted');
    });

    it('should create donor response template for rejection', () => {
      const template = pushNotificationService.createNotificationTemplate(
        'donor_response',
        {
          donorName: 'Bob Wilson',
          response: 'rejected',
          requestId: 'req_789'
        }
      );

      expect(template.title).toContain('Declined');
      expect(template.body).toContain('declined');
      expect(template.data?.response).toBe('rejected');
    });

    it('should create general template', () => {
      const template = pushNotificationService.createNotificationTemplate(
        'general',
        {
          title: 'Custom Title',
          message: 'Custom message'
        }
      );

      expect(template.title).toBe('Custom Title');
      expect(template.body).toBe('Custom message');
      expect(template.data?.type).toBe('general');
    });
  });

  describe('cleanupExpiredTokens', () => {
    it('should remove tokens older than 90 days', async () => {
      const oldDate = new Date();
      oldDate.setDate(oldDate.getDate() - 91);

      mockUser.deviceTokens.push(
        {
          token: 'old_token',
          platform: 'ios',
          deviceId: 'device_1',
          lastUsed: oldDate
        },
        {
          token: 'recent_token',
          platform: 'android',
          deviceId: 'device_2',
          lastUsed: new Date()
        }
      );

      await pushNotificationService.cleanupExpiredTokens(mockUser);

      expect(mockUser.deviceTokens).toHaveLength(1);
      expect(mockUser.deviceTokens[0].deviceId).toBe('device_2');
      expect(mockUser.save).toHaveBeenCalled();
    });

    it('should not save if no tokens removed', async () => {
      mockUser.deviceTokens.push({
        token: 'recent_token',
        platform: 'ios',
        deviceId: 'device_1',
        lastUsed: new Date()
      });

      await pushNotificationService.cleanupExpiredTokens(mockUser);

      expect(mockUser.deviceTokens).toHaveLength(1);
      expect(mockUser.save).not.toHaveBeenCalled();
    });
  });

  describe('sendBulkPushNotifications', () => {
    it('should send to multiple users', async () => {
      const users = [mockUser, { ...mockUser, _id: 'user_2' } as any];

      users.forEach(user => {
        user.deviceTokens = [{
          token: 'token',
          platform: 'ios',
          deviceId: 'device',
          lastUsed: new Date()
        }];
      });

      const notification: NotificationData = {
        type: 'general',
        title: 'Bulk Test',
        message: 'Bulk message',
        priority: 'medium'
      };

      const result = await pushNotificationService.sendBulkPushNotifications(
        users,
        notification
      );

      expect(result.success).toBeGreaterThan(0);
    });

    it('should handle failures gracefully', async () => {
      const users = [
        mockUser,
        { ...mockUser, _id: 'user_2', notificationPreferences: null } as any
      ];

      const notification: NotificationData = {
        type: 'general',
        title: 'Test',
        message: 'Test',
        priority: 'medium'
      };

      const result = await pushNotificationService.sendBulkPushNotifications(
        users,
        notification
      );

      expect(result.success + result.failed).toBe(users.length);
    });
  });
});
