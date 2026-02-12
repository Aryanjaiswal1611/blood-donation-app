/**
 * Notification Preferences Routes
 * Handles user notification preference management
 * Implements Requirement 10.6: notification preference customization
 */

import express, { Request, Response } from 'express';
import { authenticate } from '../middleware/auth';
import { User } from '../models/User';

const router = express.Router();

/**
 * GET /api/notification-preferences
 * Get current user's notification preferences
 */
router.get('/', authenticate, async (req: Request, res: Response) => {
  try {
    const user = await User.findById(req.authUser?.userId);

    if (!user) {
      return res.status(404).json({ message: 'User not found' });
    }

    res.json({
      preferences: user.notificationPreferences,
    });
  } catch (error) {
    console.error('Error fetching notification preferences:', error);
    res
      .status(500)
      .json({ message: 'Error fetching notification preferences' });
  }
});

/**
 * PUT /api/notification-preferences
 * Update user's notification preferences
 */
router.put('/', authenticate, async (req: Request, res: Response) => {
  try {
    const user = await User.findById(req.authUser?.userId);

    if (!user) {
      return res.status(404).json({ message: 'User not found' });
    }

    // Update preferences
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

    // Validate that at least one notification method is enabled for emergency alerts
    if (
      emergencyAlerts === true &&
      pushNotifications === false &&
      emailNotifications === false &&
      smsNotifications === false
    ) {
      return res.status(400).json({
        message:
          'At least one notification method must be enabled for emergency alerts',
      });
    }

    // Update preferences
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

    res.json({
      message: 'Notification preferences updated successfully',
      preferences: user.notificationPreferences,
    });
  } catch (error) {
    console.error('Error updating notification preferences:', error);
    res
      .status(500)
      .json({ message: 'Error updating notification preferences' });
  }
});

/**
 * PATCH /api/notification-preferences/email
 * Toggle email notifications on/off
 */
router.patch('/email', authenticate, async (req: Request, res: Response) => {
  try {
    const user = await User.findById(req.authUser?.userId);

    if (!user) {
      return res.status(404).json({ message: 'User not found' });
    }

    const { enabled } = req.body;

    if (typeof enabled !== 'boolean') {
      return res
        .status(400)
        .json({ message: 'enabled must be a boolean value' });
    }

    user.notificationPreferences.emailNotifications = enabled;
    await user.save();

    res.json({
      message: `Email notifications ${enabled ? 'enabled' : 'disabled'} successfully`,
      emailNotifications: user.notificationPreferences.emailNotifications,
    });
  } catch (error) {
    console.error('Error toggling email notifications:', error);
    res.status(500).json({ message: 'Error toggling email notifications' });
  }
});

/**
 * PATCH /api/notification-preferences/daily-summary
 * Toggle daily summary emails on/off
 */
router.patch(
  '/daily-summary',
  authenticate,
  async (req: Request, res: Response) => {
    try {
      const user = await User.findById(req.authUser?.userId);

      if (!user) {
        return res.status(404).json({ message: 'User not found' });
      }

      const { enabled } = req.body;

      if (typeof enabled !== 'boolean') {
        return res
          .status(400)
          .json({ message: 'enabled must be a boolean value' });
      }

      user.notificationPreferences.dailySummary = enabled;
      await user.save();

      res.json({
        message: `Daily summary emails ${enabled ? 'enabled' : 'disabled'} successfully`,
        dailySummary: user.notificationPreferences.dailySummary,
      });
    } catch (error) {
      console.error('Error toggling daily summary:', error);
      res.status(500).json({ message: 'Error toggling daily summary' });
    }
  }
);

/**
 * PATCH /api/notification-preferences/emergency-alerts
 * Toggle emergency alerts on/off
 */
router.patch(
  '/emergency-alerts',
  authenticate,
  async (req: Request, res: Response) => {
    try {
      const user = await User.findById(req.authUser?.userId);

      if (!user) {
        return res.status(404).json({ message: 'User not found' });
      }

      const { enabled } = req.body;

      if (typeof enabled !== 'boolean') {
        return res
          .status(400)
          .json({ message: 'enabled must be a boolean value' });
      }

      // Ensure at least one notification method is enabled if enabling emergency alerts
      if (
        enabled &&
        !user.notificationPreferences.pushNotifications &&
        !user.notificationPreferences.emailNotifications &&
        !user.notificationPreferences.smsNotifications
      ) {
        return res.status(400).json({
          message:
            'At least one notification method must be enabled for emergency alerts',
        });
      }

      user.notificationPreferences.emergencyAlerts = enabled;
      await user.save();

      res.json({
        message: `Emergency alerts ${enabled ? 'enabled' : 'disabled'} successfully`,
        emergencyAlerts: user.notificationPreferences.emergencyAlerts,
      });
    } catch (error) {
      console.error('Error toggling emergency alerts:', error);
      res.status(500).json({ message: 'Error toggling emergency alerts' });
    }
  }
);

export default router;
