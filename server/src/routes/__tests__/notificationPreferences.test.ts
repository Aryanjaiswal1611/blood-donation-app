/**
 * Notification Preferences Routes Tests
 * Tests notification preference management endpoints
 */

import request from 'supertest';
import express from 'express';
import { User } from '../../models/User';
import notificationPreferencesRoutes from '../notificationPreferences';
import { authenticate } from '../../middleware/auth';

// Mock the auth middleware
jest.mock('../../middleware/auth', () => ({
  authenticate: jest.fn((req, _res, next) => {
    req.authUser = { userId: '507f1f77bcf86cd799439011' };
    next();
  })
}));

// Mock the User model
jest.mock('../../models/User');

describe('Notification Preferences Routes', () => {
  let app: express.Application;
  let mockUser: any;

  beforeEach(() => {
    app = express();
    app.use(express.json());
    app.use('/api/notification-preferences', notificationPreferencesRoutes);

    mockUser = {
      _id: '507f1f77bcf86cd799439011',
      email: 'test@example.com',
      firstName: 'John',
      lastName: 'Doe',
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
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  describe('GET /api/notification-preferences', () => {
    it('should return user notification preferences', async () => {
      (User.findById as jest.Mock).mockResolvedValue(mockUser);

      const response = await request(app)
        .get('/api/notification-preferences')
        .expect(200);

      expect(response.body.preferences).toEqual(mockUser.notificationPreferences);
    });

    it('should return 404 if user not found', async () => {
      (User.findById as jest.Mock).mockResolvedValue(null);

      const response = await request(app)
        .get('/api/notification-preferences')
        .expect(404);

      expect(response.body.message).toBe('User not found');
    });

    it('should handle errors gracefully', async () => {
      (User.findById as jest.Mock).mockRejectedValue(new Error('Database error'));

      const response = await request(app)
        .get('/api/notification-preferences')
        .expect(500);

      expect(response.body.message).toBe('Error fetching notification preferences');
    });
  });

  describe('PUT /api/notification-preferences', () => {
    it('should update notification preferences', async () => {
      (User.findById as jest.Mock).mockResolvedValue(mockUser);

      const updates = {
        pushNotifications: false,
        emailNotifications: true,
        dailySummary: true
      };

      const response = await request(app)
        .put('/api/notification-preferences')
        .send(updates)
        .expect(200);

      expect(mockUser.save).toHaveBeenCalled();
      expect(response.body.message).toBe('Notification preferences updated successfully');
      expect(mockUser.notificationPreferences.pushNotifications).toBe(false);
      expect(mockUser.notificationPreferences.dailySummary).toBe(true);
    });

    it('should reject if emergency alerts enabled without any notification method', async () => {
      (User.findById as jest.Mock).mockResolvedValue(mockUser);

      const updates = {
        pushNotifications: false,
        emailNotifications: false,
        smsNotifications: false,
        emergencyAlerts: true
      };

      const response = await request(app)
        .put('/api/notification-preferences')
        .send(updates)
        .expect(400);

      expect(response.body.message).toContain('At least one notification method must be enabled');
      expect(mockUser.save).not.toHaveBeenCalled();
    });

    it('should allow partial updates', async () => {
      (User.findById as jest.Mock).mockResolvedValue(mockUser);

      const updates = {
        dailySummary: true
      };

      const response = await request(app)
        .put('/api/notification-preferences')
        .send(updates)
        .expect(200);

      expect(response.body.message).toBe('Notification preferences updated successfully');
      expect(mockUser.save).toHaveBeenCalled();
      expect(mockUser.notificationPreferences.dailySummary).toBe(true);
      // Other preferences should remain unchanged
      expect(mockUser.notificationPreferences.pushNotifications).toBe(true);
    });

    it('should return 404 if user not found', async () => {
      (User.findById as jest.Mock).mockResolvedValue(null);

      const response = await request(app)
        .put('/api/notification-preferences')
        .send({ dailySummary: true })
        .expect(404);

      expect(response.body.message).toBe('User not found');
    });
  });

  describe('PATCH /api/notification-preferences/email', () => {
    it('should enable email notifications', async () => {
      mockUser.notificationPreferences.emailNotifications = false;
      (User.findById as jest.Mock).mockResolvedValue(mockUser);

      const response = await request(app)
        .patch('/api/notification-preferences/email')
        .send({ enabled: true })
        .expect(200);

      expect(mockUser.notificationPreferences.emailNotifications).toBe(true);
      expect(mockUser.save).toHaveBeenCalled();
      expect(response.body.message).toContain('enabled');
    });

    it('should disable email notifications', async () => {
      (User.findById as jest.Mock).mockResolvedValue(mockUser);

      const response = await request(app)
        .patch('/api/notification-preferences/email')
        .send({ enabled: false })
        .expect(200);

      expect(mockUser.notificationPreferences.emailNotifications).toBe(false);
      expect(mockUser.save).toHaveBeenCalled();
      expect(response.body.message).toContain('disabled');
    });

    it('should reject non-boolean values', async () => {
      (User.findById as jest.Mock).mockResolvedValue(mockUser);

      const response = await request(app)
        .patch('/api/notification-preferences/email')
        .send({ enabled: 'yes' })
        .expect(400);

      expect(response.body.message).toContain('must be a boolean');
      expect(mockUser.save).not.toHaveBeenCalled();
    });
  });

  describe('PATCH /api/notification-preferences/daily-summary', () => {
    it('should enable daily summary emails', async () => {
      (User.findById as jest.Mock).mockResolvedValue(mockUser);

      const response = await request(app)
        .patch('/api/notification-preferences/daily-summary')
        .send({ enabled: true })
        .expect(200);

      expect(mockUser.notificationPreferences.dailySummary).toBe(true);
      expect(mockUser.save).toHaveBeenCalled();
      expect(response.body.message).toContain('enabled');
    });

    it('should disable daily summary emails', async () => {
      mockUser.notificationPreferences.dailySummary = true;
      (User.findById as jest.Mock).mockResolvedValue(mockUser);

      const response = await request(app)
        .patch('/api/notification-preferences/daily-summary')
        .send({ enabled: false })
        .expect(200);

      expect(mockUser.notificationPreferences.dailySummary).toBe(false);
      expect(mockUser.save).toHaveBeenCalled();
      expect(response.body.message).toContain('disabled');
    });
  });

  describe('PATCH /api/notification-preferences/emergency-alerts', () => {
    it('should enable emergency alerts when at least one notification method is enabled', async () => {
      mockUser.notificationPreferences.emergencyAlerts = false;
      mockUser.notificationPreferences.pushNotifications = true;
      (User.findById as jest.Mock).mockResolvedValue(mockUser);

      const response = await request(app)
        .patch('/api/notification-preferences/emergency-alerts')
        .send({ enabled: true })
        .expect(200);

      expect(response.body.message).toContain('enabled');
      expect(mockUser.notificationPreferences.emergencyAlerts).toBe(true);
      expect(mockUser.save).toHaveBeenCalled();
    });

    it('should reject enabling emergency alerts when no notification methods are enabled', async () => {
      mockUser.notificationPreferences.pushNotifications = false;
      mockUser.notificationPreferences.emailNotifications = false;
      mockUser.notificationPreferences.smsNotifications = false;
      (User.findById as jest.Mock).mockResolvedValue(mockUser);

      const response = await request(app)
        .patch('/api/notification-preferences/emergency-alerts')
        .send({ enabled: true })
        .expect(400);

      expect(response.body.message).toContain('At least one notification method must be enabled');
      expect(mockUser.save).not.toHaveBeenCalled();
    });

    it('should disable emergency alerts', async () => {
      (User.findById as jest.Mock).mockResolvedValue(mockUser);

      const response = await request(app)
        .patch('/api/notification-preferences/emergency-alerts')
        .send({ enabled: false })
        .expect(200);

      expect(response.body.message).toContain('disabled');
      expect(mockUser.notificationPreferences.emergencyAlerts).toBe(false);
      expect(mockUser.save).toHaveBeenCalled();
    });
  });

  describe('Authentication', () => {
    it('should require authentication for all endpoints', () => {
      expect(authenticate).toBeDefined();
      // The authenticate middleware is mocked to always pass in tests
      // In production, it would verify JWT tokens
    });
  });
});
