/**
 * Email Service Unit Tests
 * Tests email notification functionality
 */

import { emailService, EmergencyEmailData, DailySummaryData, RequestUpdateEmailData } from '../emailService';
import { IUser } from '../../models/User';
import mongoose from 'mongoose';

// Mock the config
jest.mock('../../config/environment', () => ({
  config: {
    NODE_ENV: 'test',
    EMAIL_FROM: 'test@blooddonation.com',
    EMAIL_SERVICE: 'sendgrid',
    EMAIL_API_KEY: undefined,
    FRONTEND_URL: 'http://localhost:3000'
  }
}));

describe('EmailService', () => {
  let mockUser: IUser;

  beforeEach(() => {
    // Create mock user with all notification preferences enabled
    mockUser = {
      _id: new mongoose.Types.ObjectId('507f1f77bcf86cd799439011'),
      email: 'donor@example.com',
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
        dailySummary: true
      }
    } as Partial<IUser> as IUser;

    // Spy on console.log to verify email logging in test mode
    jest.spyOn(console, 'log').mockImplementation();
  });

  afterEach(() => {
    jest.restoreAllMocks();
    jest.clearAllMocks();
  });

  describe('sendEmergencyRequestEmail', () => {
    it('should send emergency email when user has email notifications enabled', async () => {
      const emergencyData: EmergencyEmailData = {
        requestId: '507f1f77bcf86cd799439012',
        bloodGroup: 'O+',
        urgencyLevel: 'emergency',
        location: {
          hospital: 'City Hospital',
          address: '123 Main St',
          city: 'New York'
        },
        unitsNeeded: 2,
        description: 'Urgent surgery required',
        seekerName: 'Jane Smith',
        patientInfo: {
          age: 45,
          gender: 'Female',
          condition: 'Accident victim'
        }
      };

      await emailService.sendEmergencyRequestEmail(mockUser, emergencyData);

      // Verify console.log was called (email logging in test mode)
      expect(console.log).toHaveBeenCalledWith(expect.stringContaining('EMAIL'));
    });

    it('should not send email when user has email notifications disabled', async () => {
      mockUser.notificationPreferences.emailNotifications = false;
      
      // Clear previous console.log calls
      (console.log as jest.Mock).mockClear();

      const emergencyData: EmergencyEmailData = {
        requestId: '507f1f77bcf86cd799439012',
        bloodGroup: 'O+',
        urgencyLevel: 'emergency',
        location: {
          hospital: 'City Hospital',
          address: '123 Main St',
          city: 'New York'
        },
        unitsNeeded: 2,
        description: 'Urgent surgery required',
        seekerName: 'Jane Smith'
      };

      await emailService.sendEmergencyRequestEmail(mockUser, emergencyData);

      // Verify email was not sent (no EMAIL log after the call)
      const emailLogs = (console.log as jest.Mock).mock.calls.filter(
        call => call[0]?.includes && call[0].includes('EMAIL')
      );
      expect(emailLogs.length).toBe(0);
    });

    it('should not send email when user has emergency alerts disabled', async () => {
      mockUser.notificationPreferences.emergencyAlerts = false;
      
      // Clear previous console.log calls
      (console.log as jest.Mock).mockClear();

      const emergencyData: EmergencyEmailData = {
        requestId: '507f1f77bcf86cd799439012',
        bloodGroup: 'O+',
        urgencyLevel: 'emergency',
        location: {
          address: '123 Main St',
          city: 'New York'
        },
        unitsNeeded: 2,
        description: 'Urgent surgery required',
        seekerName: 'Jane Smith'
      };

      await emailService.sendEmergencyRequestEmail(mockUser, emergencyData);

      // Verify email was not sent
      const emailLogs = (console.log as jest.Mock).mock.calls.filter(
        call => call[0]?.includes && call[0].includes('EMAIL')
      );
      expect(emailLogs.length).toBe(0);
    });

    it('should include patient info in emergency email when provided', async () => {
      const emergencyData: EmergencyEmailData = {
        requestId: '507f1f77bcf86cd799439012',
        bloodGroup: 'AB-',
        urgencyLevel: 'emergency',
        location: {
          hospital: 'General Hospital',
          address: '456 Oak Ave',
          city: 'Boston'
        },
        unitsNeeded: 3,
        description: 'Critical condition',
        seekerName: 'Bob Johnson',
        patientInfo: {
          age: 30,
          gender: 'Male',
          condition: 'Severe bleeding'
        }
      };

      await emailService.sendEmergencyRequestEmail(mockUser, emergencyData);

      // Verify email contains patient info
      expect(console.log).toHaveBeenCalledWith(expect.stringContaining('30'));
      expect(console.log).toHaveBeenCalledWith(expect.stringContaining('Severe bleeding'));
    });
  });

  describe('sendDailySummaryEmail', () => {
    it('should send daily summary when user has daily summary enabled', async () => {
      const summaryData: DailySummaryData = {
        userName: 'John',
        date: '2024-01-15',
        stats: {
          newRequests: 5,
          emergencyRequests: 2,
          matchedDonors: 10,
          completedDonations: 3,
          pendingResponses: 1
        },
        recentRequests: [
          {
            bloodGroup: 'O+',
            location: 'New York',
            urgency: 'high',
            requestId: '507f1f77bcf86cd799439013'
          }
        ],
        upcomingEligibility: {
          daysRemaining: 30,
          eligibilityDate: 'February 15, 2024'
        }
      };

      await emailService.sendDailySummaryEmail(mockUser, summaryData);

      // Verify email was sent
      expect(console.log).toHaveBeenCalledWith(expect.stringContaining('EMAIL'));
    });

    it('should not send daily summary when user has daily summary disabled', async () => {
      mockUser.notificationPreferences.dailySummary = false;
      
      // Clear previous console.log calls
      (console.log as jest.Mock).mockClear();

      const summaryData: DailySummaryData = {
        userName: 'John',
        date: '2024-01-15',
        stats: {
          newRequests: 5,
          emergencyRequests: 2,
          matchedDonors: 10,
          completedDonations: 3,
          pendingResponses: 1
        },
        recentRequests: []
      };

      await emailService.sendDailySummaryEmail(mockUser, summaryData);

      // Verify email was not sent
      const emailLogs = (console.log as jest.Mock).mock.calls.filter(
        call => call[0]?.includes && call[0].includes('EMAIL')
      );
      expect(emailLogs.length).toBe(0);
    });

    it('should include recent requests in daily summary', async () => {
      const summaryData: DailySummaryData = {
        userName: 'John',
        date: '2024-01-15',
        stats: {
          newRequests: 5,
          emergencyRequests: 2,
          matchedDonors: 10,
          completedDonations: 3,
          pendingResponses: 0
        },
        recentRequests: [
          {
            bloodGroup: 'A+',
            location: 'Boston',
            urgency: 'emergency',
            requestId: '507f1f77bcf86cd799439014'
          },
          {
            bloodGroup: 'B-',
            location: 'Chicago',
            urgency: 'high',
            requestId: '507f1f77bcf86cd799439015'
          }
        ]
      };

      await emailService.sendDailySummaryEmail(mockUser, summaryData);

      // Verify email contains request info
      expect(console.log).toHaveBeenCalledWith(expect.stringContaining('A+'));
      expect(console.log).toHaveBeenCalledWith(expect.stringContaining('Boston'));
    });
  });

  describe('sendRequestUpdateEmail', () => {
    it('should send request update email when user has request updates enabled', async () => {
      const updateData: RequestUpdateEmailData = {
        requestId: '507f1f77bcf86cd799439016',
        bloodGroup: 'O-',
        location: 'Seattle',
        seekerName: 'Alice Brown',
        updateType: 'new_match',
        message: 'A new donor has been matched to your request'
      };

      await emailService.sendRequestUpdateEmail(mockUser, updateData);

      // Verify email was sent
      expect(console.log).toHaveBeenCalledWith(expect.stringContaining('EMAIL'));
    });

    it('should not send request update when user has request updates disabled', async () => {
      mockUser.notificationPreferences.requestUpdates = false;
      
      // Clear previous console.log calls
      (console.log as jest.Mock).mockClear();

      const updateData: RequestUpdateEmailData = {
        requestId: '507f1f77bcf86cd799439016',
        bloodGroup: 'O-',
        location: 'Seattle',
        seekerName: 'Alice Brown',
        updateType: 'donor_response',
        message: 'A donor has responded to your request'
      };

      await emailService.sendRequestUpdateEmail(mockUser, updateData);

      // Verify email was not sent
      const emailLogs = (console.log as jest.Mock).mock.calls.filter(
        call => call[0]?.includes && call[0].includes('EMAIL')
      );
      expect(emailLogs.length).toBe(0);
    });

    it('should handle different update types correctly', async () => {
      const updateTypes: Array<'new_match' | 'donor_response' | 'request_fulfilled' | 'request_cancelled'> = [
        'new_match',
        'donor_response',
        'request_fulfilled',
        'request_cancelled'
      ];

      for (const updateType of updateTypes) {
        const updateData: RequestUpdateEmailData = {
          requestId: '507f1f77bcf86cd799439017',
          bloodGroup: 'AB+',
          location: 'Miami',
          seekerName: 'Charlie Davis',
          updateType,
          message: `Test message for ${updateType}`
        };

        await emailService.sendRequestUpdateEmail(mockUser, updateData);

        // Verify email was sent for each type
        expect(console.log).toHaveBeenCalledWith(expect.stringContaining('EMAIL'));
      }
    });
  });

  describe('sendCooldownReminderEmail', () => {
    it('should send cooldown reminder when user has cooldown reminders enabled', async () => {
      const eligibilityDate = new Date('2024-02-15');

      await emailService.sendCooldownReminderEmail(mockUser, eligibilityDate);

      // Verify email was sent
      expect(console.log).toHaveBeenCalledWith(expect.stringContaining('EMAIL'));
    });

    it('should not send cooldown reminder when user has cooldown reminders disabled', async () => {
      mockUser.notificationPreferences.cooldownReminders = false;
      
      // Clear previous console.log calls
      (console.log as jest.Mock).mockClear();
      
      const eligibilityDate = new Date('2024-02-15');

      await emailService.sendCooldownReminderEmail(mockUser, eligibilityDate);

      // Verify email was not sent
      const emailLogs = (console.log as jest.Mock).mock.calls.filter(
        call => call[0]?.includes && call[0].includes('EMAIL')
      );
      expect(emailLogs.length).toBe(0);
    });

    it('should format eligibility date correctly in reminder email', async () => {
      const eligibilityDate = new Date('2024-03-20');

      await emailService.sendCooldownReminderEmail(mockUser, eligibilityDate);

      // Verify email contains formatted date
      expect(console.log).toHaveBeenCalledWith(expect.stringContaining('2024'));
    });
  });

  describe('Email preference validation', () => {
    it('should respect emailNotifications master switch', async () => {
      mockUser.notificationPreferences.emailNotifications = false;
      mockUser.notificationPreferences.emergencyAlerts = true;
      mockUser.notificationPreferences.dailySummary = true;
      mockUser.notificationPreferences.requestUpdates = true;
      mockUser.notificationPreferences.cooldownReminders = true;
      
      // Clear previous console.log calls
      (console.log as jest.Mock).mockClear();

      const emergencyData: EmergencyEmailData = {
        requestId: '507f1f77bcf86cd799439018',
        bloodGroup: 'O+',
        urgencyLevel: 'emergency',
        location: { address: '123 St', city: 'NYC' },
        unitsNeeded: 1,
        description: 'Test',
        seekerName: 'Test User'
      };

      await emailService.sendEmergencyRequestEmail(mockUser, emergencyData);

      // Verify no emails were sent
      const emailLogs = (console.log as jest.Mock).mock.calls.filter(
        call => call[0]?.includes && call[0].includes('EMAIL')
      );
      expect(emailLogs.length).toBe(0);
    });
  });
});
