/**
 * Push Notification Service for Blood Donation Platform
 * Handles device token management and push notification delivery
 * Implements Requirements 10.1, 10.6: Push notifications and notification preferences
 */

import { IUser, IDeviceToken } from '../models/User';
import { NotificationData } from './notificationService';
import { circuitBreakerManager } from './circuitBreakerService';

export interface PushNotificationPayload {
  title: string;
  body: string;
  data?: Record<string, any>;
  priority: 'normal' | 'high';
  badge?: number;
  sound?: string;
  icon?: string;
  clickAction?: string;
}

export interface NotificationTemplate {
  title: string;
  body: string;
  data?: Record<string, any>;
}

export class PushNotificationService {
  private fcmEnabled: boolean = false;
  private oneSignalEnabled: boolean = false;

  constructor() {
    // Check if push notification services are configured
    this.fcmEnabled = !!process.env.FCM_SERVER_KEY;
    this.oneSignalEnabled = !!process.env.ONESIGNAL_APP_ID;
  }

  /**
   * Register a device token for push notifications
   */
  async registerDeviceToken(
    user: IUser,
    token: string,
    platform: 'ios' | 'android' | 'web',
    deviceId: string
  ): Promise<void> {
    try {
      // Check if token already exists
      const existingTokenIndex = user.deviceTokens.findIndex(
        dt => dt.deviceId === deviceId
      );

      if (existingTokenIndex >= 0) {
        // Update existing token
        user.deviceTokens[existingTokenIndex].token = token;
        user.deviceTokens[existingTokenIndex].platform = platform;
        user.deviceTokens[existingTokenIndex].lastUsed = new Date();
      } else {
        // Add new token
        user.deviceTokens.push({
          token,
          platform,
          deviceId,
          lastUsed: new Date(),
        });
      }

      await user.save();
      console.log(
        `Device token registered for user ${user._id} on ${platform}`
      );
    } catch (error) {
      console.error('Error registering device token:', error);
      throw error;
    }
  }

  /**
   * Unregister a device token
   */
  async unregisterDeviceToken(user: IUser, deviceId: string): Promise<void> {
    try {
      user.deviceTokens = user.deviceTokens.filter(
        dt => dt.deviceId !== deviceId
      );
      await user.save();
      console.log(`Device token unregistered for user ${user._id}`);
    } catch (error) {
      console.error('Error unregistering device token:', error);
      throw error;
    }
  }

  /**
   * Send push notification to a user
   */
  async sendPushNotification(
    user: IUser,
    notification: NotificationData
  ): Promise<void> {
    try {
      // Check if user has push notifications enabled
      if (!user.notificationPreferences.pushNotifications) {
        console.log(`Push notifications disabled for user ${user._id}`);
        return;
      }

      // Check notification type preferences
      if (!this.shouldSendNotification(user, notification.type)) {
        console.log(
          `Notification type ${notification.type} disabled for user ${user._id}`
        );
        return;
      }

      // Get active device tokens (used within last 30 days)
      const activeTokens = this.getActiveDeviceTokens(user.deviceTokens);

      if (activeTokens.length === 0) {
        console.log(`No active device tokens for user ${user._id}`);
        return;
      }

      // Create push notification payload
      const payload = this.createPushPayload(notification);

      // Send to all active devices
      const sendPromises = activeTokens.map(deviceToken =>
        this.sendToDevice(deviceToken, payload)
      );

      await Promise.allSettled(sendPromises);
      console.log(
        `Push notification sent to ${activeTokens.length} devices for user ${user._id}`
      );
    } catch (error) {
      console.error('Error sending push notification:', error);
      throw error;
    }
  }

  /**
   * Send push notification to multiple users
   */
  async sendBulkPushNotifications(
    users: IUser[],
    notification: NotificationData
  ): Promise<{ success: number; failed: number }> {
    const results = { success: 0, failed: 0 };

    const sendPromises = users.map(async user => {
      try {
        await this.sendPushNotification(user, notification);
        results.success++;
      } catch (error) {
        results.failed++;
        console.error(
          `Failed to send push notification to user ${user._id}:`,
          error
        );
      }
    });

    await Promise.allSettled(sendPromises);
    return results;
  }

  /**
   * Create notification template for different event types
   */
  createNotificationTemplate(
    type: NotificationData['type'],
    data: Record<string, any>
  ): NotificationTemplate {
    switch (type) {
      case 'emergency_request':
        return {
          title: '🚨 EMERGENCY BLOOD REQUEST',
          body: `Urgent: ${data.seekerName} needs ${data.unitsNeeded} unit(s) of ${data.bloodGroup} blood at ${data.location.city}. Please respond immediately!`,
          data: {
            type: 'emergency_request',
            requestId: data.requestId,
            bloodGroup: data.bloodGroup,
            urgencyLevel: 'emergency',
          },
        };

      case 'request_update':
        return {
          title: `New ${data.urgencyLevel?.toUpperCase() || 'STANDARD'} Blood Request`,
          body: `${data.seekerName} needs ${data.unitsNeeded} unit(s) of ${data.bloodGroup} blood in ${data.location.city}. Can you help?`,
          data: {
            type: 'request_update',
            requestId: data.requestId,
            bloodGroup: data.bloodGroup,
            urgencyLevel: data.urgencyLevel,
          },
        };

      case 'donor_response':
        return {
          title:
            data.response === 'accepted'
              ? '✅ Donor Accepted!'
              : '❌ Donor Declined',
          body:
            data.response === 'accepted'
              ? `${data.donorName} has accepted your blood request and will contact you soon.`
              : `${data.donorName} has declined your blood request. We're still looking for other donors.`,
          data: {
            type: 'donor_response',
            requestId: data.requestId,
            donorName: data.donorName,
            response: data.response,
          },
        };

      case 'general':
      default:
        return {
          title: data.title || 'Blood Donation Platform',
          body: data.message || 'You have a new notification',
          data: {
            type: 'general',
            ...data,
          },
        };
    }
  }

  /**
   * Check if notification should be sent based on user preferences
   */
  private shouldSendNotification(
    user: IUser,
    type: NotificationData['type']
  ): boolean {
    const prefs = user.notificationPreferences;

    switch (type) {
      case 'emergency_request':
        return prefs.emergencyAlerts;
      case 'donor_response':
        return prefs.donorResponseAlerts;
      case 'request_update':
        return prefs.requestUpdates;
      case 'general':
      default:
        return true;
    }
  }

  /**
   * Get active device tokens (used within last 30 days)
   */
  private getActiveDeviceTokens(deviceTokens: IDeviceToken[]): IDeviceToken[] {
    const thirtyDaysAgo = new Date();
    thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);

    return deviceTokens.filter(
      token => new Date(token.lastUsed) > thirtyDaysAgo
    );
  }

  /**
   * Create push notification payload
   */
  private createPushPayload(
    notification: NotificationData
  ): PushNotificationPayload {
    return {
      title: notification.title,
      body: notification.message,
      data: notification.data || {},
      priority:
        notification.priority === 'emergency' ||
        notification.priority === 'high'
          ? 'high'
          : 'normal',
      badge: 1,
      sound:
        notification.priority === 'emergency' ? 'emergency.wav' : 'default',
      icon: 'blood_drop_icon',
      clickAction: notification.data?.requestId
        ? `/requests/${notification.data.requestId}`
        : '/notifications',
    };
  }

  /**
   * Send push notification to a specific device with circuit breaker protection
   */
  private async sendToDevice(
    deviceToken: IDeviceToken,
    payload: PushNotificationPayload
  ): Promise<void> {
    try {
      if (this.fcmEnabled) {
        await circuitBreakerManager.execute(
          'fcm-service',
          () => this.sendViaFCM(deviceToken, payload),
          {
            failureThreshold: 5,
            successThreshold: 2,
            timeout: 10000,
            resetTimeout: 60000,
          }
        );
      } else if (this.oneSignalEnabled) {
        await circuitBreakerManager.execute(
          'onesignal-service',
          () => this.sendViaOneSignal(deviceToken, payload),
          {
            failureThreshold: 5,
            successThreshold: 2,
            timeout: 10000,
            resetTimeout: 60000,
          }
        );
      } else {
        // Fallback: Log notification (for development/testing)
        console.log(`[PUSH] ${deviceToken.platform} - ${deviceToken.deviceId}`);
        console.log(`Title: ${payload.title}`);
        console.log(`Body: ${payload.body}`);
        console.log(`Data:`, payload.data);
      }
    } catch (error) {
      console.error(`Error sending to device ${deviceToken.deviceId}:`, error);
      // Don't throw error for push notification failures - log and continue
      // This prevents push service failures from breaking the application
    }
  }

  /**
   * Send push notification via Firebase Cloud Messaging
   */
  private async sendViaFCM(
    deviceToken: IDeviceToken,
    payload: PushNotificationPayload
  ): Promise<void> {
    // TODO: Implement FCM integration
    // This would use the firebase-admin SDK to send notifications
    console.log(`[FCM] Sending to ${deviceToken.token}:`, payload.title);

    // Placeholder for FCM implementation:
    // const message = {
    //   token: deviceToken.token,
    //   notification: {
    //     title: payload.title,
    //     body: payload.body
    //   },
    //   data: payload.data,
    //   android: {
    //     priority: payload.priority,
    //     notification: {
    //       sound: payload.sound,
    //       icon: payload.icon
    //     }
    //   },
    //   apns: {
    //     payload: {
    //       aps: {
    //         badge: payload.badge,
    //         sound: payload.sound
    //       }
    //     }
    //   }
    // };
    // await admin.messaging().send(message);
  }

  /**
   * Send push notification via OneSignal
   */
  private async sendViaOneSignal(
    deviceToken: IDeviceToken,
    payload: PushNotificationPayload
  ): Promise<void> {
    // TODO: Implement OneSignal integration
    // This would use the OneSignal REST API to send notifications
    console.log(`[OneSignal] Sending to ${deviceToken.token}:`, payload.title);

    // Placeholder for OneSignal implementation:
    // const notification = {
    //   include_player_ids: [deviceToken.token],
    //   headings: { en: payload.title },
    //   contents: { en: payload.body },
    //   data: payload.data,
    //   priority: payload.priority === 'high' ? 10 : 5,
    //   ios_badgeType: 'Increase',
    //   ios_badgeCount: payload.badge
    // };
    // await fetch('https://onesignal.com/api/v1/notifications', {
    //   method: 'POST',
    //   headers: {
    //     'Content-Type': 'application/json',
    //     'Authorization': `Basic ${process.env.ONESIGNAL_REST_API_KEY}`
    //   },
    //   body: JSON.stringify(notification)
    // });
  }

  /**
   * Clean up expired device tokens (older than 90 days)
   */
  async cleanupExpiredTokens(user: IUser): Promise<void> {
    const ninetyDaysAgo = new Date();
    ninetyDaysAgo.setDate(ninetyDaysAgo.getDate() - 90);

    const initialCount = user.deviceTokens.length;
    user.deviceTokens = user.deviceTokens.filter(
      token => new Date(token.lastUsed) > ninetyDaysAgo
    );

    if (user.deviceTokens.length < initialCount) {
      await user.save();
      console.log(
        `Cleaned up ${initialCount - user.deviceTokens.length} expired tokens for user ${user._id}`
      );
    }
  }
}

export const pushNotificationService = new PushNotificationService();
