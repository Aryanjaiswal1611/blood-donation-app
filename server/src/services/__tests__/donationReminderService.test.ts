/**
 * Unit tests for Donation Reminder Service
 * Tests cooldown tracking and automated eligibility notifications
 */

import { donationReminderService } from '../donationReminderService';
import { User } from '../../models/User';
import { DonorProfile } from '../../models/DonorProfile';
import { emailService } from '../emailService';
import { pushNotificationService } from '../pushNotificationService';
import mongoose from 'mongoose';

// Mock dependencies
jest.mock('../emailService');
jest.mock('../pushNotificationService');

const VALID_PASSWORD_HASH = '$2b$10$abcdefghijklmnopqrstuv';

describe('DonationReminderService', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('sendEligibilityReminders', () => {
    it('should send reminders to donors whose cooldown ended today', async () => {
      const donationDate = new Date();
      donationDate.setDate(donationDate.getDate() - 56);
      donationDate.setHours(12, 0, 0, 0);

      const user = await User.create({
        email: 'eligible@test.com',
        passwordHash: VALID_PASSWORD_HASH,
        firstName: 'Eligible',
        lastName: 'Donor',
        role: 'donor',
        location: {
          city: 'Test City',
          state: 'Test State',
          country: 'Test Country',
          coordinates: [0, 0]
        },
        notificationPreferences: {
          pushNotifications: true,
          emailNotifications: true,
          cooldownReminders: true,
          emergencyAlerts: true,
          donorResponseAlerts: true,
          requestUpdates: true,
          dailySummary: false
        }
      });

      const profile = await DonorProfile.create({
        userId: user._id,
        bloodGroup: 'O+',
        lastDonationDate: donationDate,
        isAvailable: true,
        donationCount: 1,
        trustScore: 50
      });

      const result = await donationReminderService.sendEligibilityReminders();

      expect(result.success).toBe(true);
      expect(result.remindedDonors).toBe(1);
      expect(result.failedReminders).toBe(0);
      expect(emailService.sendCooldownReminderEmail).toHaveBeenCalled();
      expect(pushNotificationService.sendPushNotification).toHaveBeenCalled();

      await User.deleteOne({ _id: user._id });
      await DonorProfile.deleteOne({ _id: profile._id });
    });

    it('should not send reminders to donors with cooldown reminders disabled', async () => {
      const donationDate = new Date();
      donationDate.setDate(donationDate.getDate() - 56);

      const user = await User.create({
        email: 'disabled@test.com',
        passwordHash: VALID_PASSWORD_HASH,
        firstName: 'Disabled',
        lastName: 'Donor',
        role: 'donor',
        location: {
          city: 'Test City',
          state: 'Test State',
          country: 'Test Country',
          coordinates: [0, 0]
        },
        notificationPreferences: {
          pushNotifications: true,
          emailNotifications: true,
          cooldownReminders: false,
          emergencyAlerts: true,
          donorResponseAlerts: true,
          requestUpdates: true,
          dailySummary: false
        }
      });

      const profile = await DonorProfile.create({
        userId: user._id,
        bloodGroup: 'A+',
        lastDonationDate: donationDate,
        isAvailable: true,
        donationCount: 1,
        trustScore: 50
      });

      const result = await donationReminderService.sendEligibilityReminders();

      expect(result.remindedDonors).toBe(0);

      await User.deleteOne({ _id: user._id });
      await DonorProfile.deleteOne({ _id: profile._id });
    });
  });

  describe('getCooldownStatus', () => {
    it('should return correct cooldown status for donor in cooldown', async () => {
      const donationDate = new Date();
      donationDate.setDate(donationDate.getDate() - 30);

      const user = await User.create({
        email: 'cooldown@test.com',
        passwordHash: VALID_PASSWORD_HASH,
        firstName: 'Cooldown',
        lastName: 'Donor',
        role: 'donor',
        location: {
          city: 'Test City',
          state: 'Test State',
          country: 'Test Country',
          coordinates: [0, 0]
        }
      });

      const profile = await DonorProfile.create({
        userId: user._id,
        bloodGroup: 'B-',
        lastDonationDate: donationDate,
        isAvailable: false,
        donationCount: 1,
        trustScore: 50
      });

      const status = await donationReminderService.getCooldownStatus(user._id.toString());

      expect(status.isEligible).toBe(false);
      expect(status.daysRemaining).toBe(26);
      expect(status.lastDonationDate).toEqual(donationDate);

      await User.deleteOne({ _id: user._id });
      await DonorProfile.deleteOne({ _id: profile._id });
    });

    it('should return eligible status for donor past cooldown', async () => {
      const donationDate = new Date();
      donationDate.setDate(donationDate.getDate() - 60);

      const user = await User.create({
        email: 'eligible2@test.com',
        passwordHash: VALID_PASSWORD_HASH,
        firstName: 'Eligible2',
        lastName: 'Donor',
        role: 'donor',
        location: {
          city: 'Test City',
          state: 'Test State',
          country: 'Test Country',
          coordinates: [0, 0]
        }
      });

      const profile = await DonorProfile.create({
        userId: user._id,
        bloodGroup: 'AB-',
        lastDonationDate: donationDate,
        isAvailable: true,
        donationCount: 3,
        trustScore: 70
      });

      const status = await donationReminderService.getCooldownStatus(user._id.toString());

      expect(status.isEligible).toBe(true);
      expect(status.daysRemaining).toBe(0);

      await User.deleteOne({ _id: user._id });
      await DonorProfile.deleteOne({ _id: profile._id });
    });
  });

  describe('trackDonation', () => {
    it('should track donation and start cooldown period', async () => {
      const user = await User.create({
        email: 'track@test.com',
        passwordHash: VALID_PASSWORD_HASH,
        firstName: 'Track',
        lastName: 'Donor',
        role: 'donor',
        location: {
          city: 'Test City',
          state: 'Test State',
          country: 'Test Country',
          coordinates: [0, 0]
        }
      });

      const profile = await DonorProfile.create({
        userId: user._id,
        bloodGroup: 'A+',
        isAvailable: true,
        donationCount: 0,
        trustScore: 50
      });

      await donationReminderService.trackDonation(user._id.toString());

      const updatedProfile = await DonorProfile.findOne({ userId: user._id });

      expect(updatedProfile?.lastDonationDate).toBeDefined();
      expect(updatedProfile?.donationCount).toBe(1);
      expect(updatedProfile?.isAvailable).toBe(false);

      await User.deleteOne({ _id: user._id });
      await DonorProfile.deleteOne({ _id: profile._id });
    });

    it('should throw error if donor profile not found', async () => {
      const fakeUserId = new mongoose.Types.ObjectId().toString();

      await expect(
        donationReminderService.trackDonation(fakeUserId)
      ).rejects.toThrow('Donor profile not found');
    });
  });
});
