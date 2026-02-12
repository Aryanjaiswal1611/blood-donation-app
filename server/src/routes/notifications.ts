/**
 * Notification Routes for Blood Donation Platform
 * Handles device token registration and notification preferences
 * Implements Requirements 10.1, 10.6
 */

import express, { Request, Response } from 'express';
import { authenticate } from '../middleware/auth';
import { User } from '../models/User';
import { pushNotificationService } from '../services/pushNotificationService';

const router = express.Router();

/**
 * Register device token for push notifications
 * POST /api/notifications/device-token
 */
router.post(
  '/device-token',
  authenticate,
  async (req: Request, res: Response) => {
    try {
      const { token, platform, deviceId } = req.body;

      // Validate input
      if (!token || !platform || !deviceId) {
        return res.status(400).json({
          success: false,
          message: 'Token, platform, and deviceId are required',
        });
      }

      if (!['ios', 'android', 'web'].includes(platform)) {
        return res.status(400).json({
          success: false,
          message: 'Platform must be ios, android, or web',
        });
      }

      const user = await User.findById(req.authUser!.userId);
      if (!user) {
        return res.status(404).json({
          success: false,
          message: 'User not found',
        });
      }

      await pushNotificationService.registerDeviceToken(
        user,
        token,
        platform as 'ios' | 'android' | 'web',
        deviceId
      );

      res.status(200).json({
        success: true,
        message: 'Device token registered successfully',
      });
    } catch (error) {
      console.error('Error registering device token:', error);
      res.status(500).json({
        success: false,
        message: 'Failed to register device token',
        error: error instanceof Error ? error.message : 'Unknown error',
      });
    }
  }
);

/**
 * Unregister device token
 * DELETE /api/notifications/device-token/:deviceId
 */
router.delete(
  '/device-token/:deviceId',
  authenticate,
  async (req: Request, res: Response) => {
    try {
      const { deviceId } = req.params;

      const user = await User.findById(req.authUser!.userId);
      if (!user) {
        return res.status(404).json({
          success: false,
          message: 'User not found',
        });
      }

      await pushNotificationService.unregisterDeviceToken(user, deviceId);

      res.status(200).json({
        success: true,
        message: 'Device token unregistered successfully',
      });
    } catch (error) {
      console.error('Error unregistering device token:', error);
      res.status(500).json({
        success: false,
        message: 'Failed to unregister device token',
        error: error instanceof Error ? error.message : 'Unknown error',
      });
    }
  }
);

/**
 * Get user's device tokens
 * GET /api/notifications/device-tokens
 */
router.get(
  '/device-tokens',
  authenticate,
  async (req: Request, res: Response) => {
    try {
      const user = await User.findById(req.authUser!.userId);
      if (!user) {
        return res.status(404).json({
          success: false,
          message: 'User not found',
        });
      }

      res.status(200).json({
        success: true,
        deviceTokens: user.deviceTokens.map(token => ({
          platform: token.platform,
          deviceId: token.deviceId,
          lastUsed: token.lastUsed,
        })),
      });
    } catch (error) {
      console.error('Error fetching device tokens:', error);
      res.status(500).json({
        success: false,
        message: 'Failed to fetch device tokens',
        error: error instanceof Error ? error.message : 'Unknown error',
      });
    }
  }
);

/**
 * Get notification preferences
 * GET /api/notifications/preferences
 */
router.get(
  '/preferences',
  authenticate,
  async (req: Request, res: Response) => {
    try {
      const user = await User.findById(req.authUser!.userId);
      if (!user) {
        return res.status(404).json({
          success: false,
          message: 'User not found',
        });
      }

      res.status(200).json({
        success: true,
        preferences: user.notificationPreferences,
      });
    } catch (error) {
      console.error('Error fetching notification preferences:', error);
      res.status(500).json({
        success: false,
        message: 'Failed to fetch notification preferences',
        error: error instanceof Error ? error.message : 'Unknown error',
      });
    }
  }
);

/**
 * Update notification preferences
 * PUT /api/notifications/preferences
 */
router.put(
  '/preferences',
  authenticate,
  async (req: Request, res: Response) => {
    try {
      const user = await User.findById(req.authUser!.userId);
      if (!user) {
        return res.status(404).json({
          success: false,
          message: 'User not found',
        });
      }

      const {
        pushNotifications,
        emailNotifications,
        smsNotifications,
        emergencyAlerts,
        donorResponseAlerts,
        requestUpdates,
        cooldownReminders,
        dailySummary,
      } = req.body;

      // Update only provided preferences
      if (pushNotifications !== undefined) {
        user.notificationPreferences.pushNotifications = pushNotifications;
      }
      if (emailNotifications !== undefined) {
        user.notificationPreferences.emailNotifications = emailNotifications;
      }
      if (smsNotifications !== undefined) {
        user.notificationPreferences.smsNotifications = smsNotifications;
      }
      if (emergencyAlerts !== undefined) {
        user.notificationPreferences.emergencyAlerts = emergencyAlerts;
      }
      if (donorResponseAlerts !== undefined) {
        user.notificationPreferences.donorResponseAlerts = donorResponseAlerts;
      }
      if (requestUpdates !== undefined) {
        user.notificationPreferences.requestUpdates = requestUpdates;
      }
      if (cooldownReminders !== undefined) {
        user.notificationPreferences.cooldownReminders = cooldownReminders;
      }
      if (dailySummary !== undefined) {
        user.notificationPreferences.dailySummary = dailySummary;
      }

      await user.save();

      res.status(200).json({
        success: true,
        message: 'Notification preferences updated successfully',
        preferences: user.notificationPreferences,
      });
    } catch (error) {
      console.error('Error updating notification preferences:', error);
      res.status(500).json({
        success: false,
        message: 'Failed to update notification preferences',
        error: error instanceof Error ? error.message : 'Unknown error',
      });
    }
  }
);

/**
 * Test push notification (for development/testing)
 * POST /api/notifications/test
 */
router.post('/test', authenticate, async (req: Request, res: Response) => {
  try {
    const user = await User.findById(req.authUser!.userId);
    if (!user) {
      return res.status(404).json({
        success: false,
        message: 'User not found',
      });
    }

    const testNotification = {
      type: 'general' as const,
      title: 'Test Notification',
      message:
        'This is a test push notification from the Blood Donation Platform',
      priority: 'medium' as const,
      data: {
        test: true,
        timestamp: new Date().toISOString(),
      },
    };

    await pushNotificationService.sendPushNotification(user, testNotification);

    res.status(200).json({
      success: true,
      message: 'Test notification sent successfully',
    });
  } catch (error) {
    console.error('Error sending test notification:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to send test notification',
      error: error instanceof Error ? error.message : 'Unknown error',
    });
  }
});

export default router;
