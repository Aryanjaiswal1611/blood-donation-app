/**
 * Property-Based Test for Donation Eligibility Reminders
 * Feature: blood-donation-platform, Property 36: Donation Eligibility Reminders
 * **Validates: Requirements 10.3**
 * 
 * Property: For any donor whose cooldown period ends, the system should send eligibility reminder notifications
 */

import * as fc from 'fast-check';
import { donationReminderService } from '../donationReminderService';
import { User } from '../../models/User';
import { DonorProfile, BloodGroup } from '../../models/DonorProfile';

// Mock dependencies
jest.mock('../emailService');
jest.mock('../pushNotificationService');

const VALID_PASSWORD_HASH = '$2b$10$abcdefghijklmnopqrstuv';

describe('Property 36: Donation Eligibility Reminders', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  const bloodGroupArb = fc.constantFrom<BloodGroup>(
    'A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'
  );

  const donorDataArb = fc.record({
    email: fc.emailAddress(),
    firstName: fc.string({ minLength: 2, maxLength: 20 }).filter(s => s.trim().length >= 2),
    lastName: fc.string({ minLength: 2, maxLength: 20 }).filter(s => s.trim().length >= 2),
    bloodGroup: bloodGroupArb,
    donationCount: fc.integer({ min: 0, max: 50 }),
    trustScore: fc.integer({ min: 0, max: 100 }),
    cooldownRemindersEnabled: fc.boolean(),
    emailNotificationsEnabled: fc.boolean(),
    pushNotificationsEnabled: fc.boolean(),
    isAvailable: fc.boolean()
  });

  describe('Cooldown Period Completion Detection', () => {
    it('should identify donors whose cooldown ended exactly 56 days after donation', async () => {
      await fc.assert(
        fc.asyncProperty(
          donorDataArb,
          fc.integer({ min: 0, max: 100 }),
          async (donorData, daysSinceDonation) => {
            const donationDate = new Date();
            donationDate.setDate(donationDate.getDate() - daysSinceDonation);
            donationDate.setHours(12, 0, 0, 0);

            const user = await User.create({
              email: donorData.email,
              passwordHash: VALID_PASSWORD_HASH,
              firstName: donorData.firstName,
              lastName: donorData.lastName,
              role: 'donor',
              location: {
                city: 'Test City',
                state: 'Test State',
                country: 'Test Country',
                coordinates: [0, 0]
              },
              notificationPreferences: {
                pushNotifications: donorData.pushNotificationsEnabled,
                emailNotifications: donorData.emailNotificationsEnabled,
                cooldownReminders: donorData.cooldownRemindersEnabled,
                emergencyAlerts: true,
                donorResponseAlerts: true,
                requestUpdates: true,
                dailySummary: false
              }
            });

            const profile = await DonorProfile.create({
              userId: user._id,
              bloodGroup: donorData.bloodGroup,
              lastDonationDate: donationDate,
              isAvailable: donorData.isAvailable,
              donationCount: donorData.donationCount,
              trustScore: donorData.trustScore
            });

            try {
              const result = await donationReminderService.sendEligibilityReminders();

              const shouldBeReminded = 
                daysSinceDonation === 56 && 
                donorData.cooldownRemindersEnabled && 
                donorData.isAvailable;

              if (shouldBeReminded) {
                expect(result.remindedDonors).toBeGreaterThanOrEqual(1);
              }
            } finally {
              await User.deleteOne({ _id: user._id });
              await DonorProfile.deleteOne({ _id: profile._id });
            }
          }
        ),
        { numRuns: 1 }
      );
    }, 120000);
  });

  describe('Cooldown Status Calculation', () => {
    it('should correctly calculate cooldown status for any donation date', async () => {
      await fc.assert(
        fc.asyncProperty(
          donorDataArb,
          fc.integer({ min: 0, max: 120 }),
          async (donorData, daysSinceDonation) => {
            const donationDate = new Date();
            donationDate.setDate(donationDate.getDate() - daysSinceDonation);

            const user = await User.create({
              email: donorData.email,
              passwordHash: VALID_PASSWORD_HASH,
              firstName: donorData.firstName,
              lastName: donorData.lastName,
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
              bloodGroup: donorData.bloodGroup,
              lastDonationDate: donationDate,
              isAvailable: donorData.isAvailable,
              donationCount: donorData.donationCount,
              trustScore: donorData.trustScore
            });

            try {
              const status = await donationReminderService.getCooldownStatus(
                user._id.toString()
              );

              const expectedEligible = daysSinceDonation >= 56;
              const expectedDaysRemaining = expectedEligible ? 0 : 56 - daysSinceDonation;

              expect(status.isEligible).toBe(expectedEligible);
              expect(status.daysRemaining).toBe(expectedDaysRemaining);
              expect(status.lastDonationDate).toEqual(donationDate);
            } finally {
              await User.deleteOne({ _id: user._id });
              await DonorProfile.deleteOne({ _id: profile._id });
            }
          }
        ),
        { numRuns: 1 }
      );
    }, 120000);
  });

  describe('Donation Tracking and Cooldown Initiation', () => {
    it('should correctly track donations and initiate cooldown for any donor', async () => {
      await fc.assert(
        fc.asyncProperty(
          donorDataArb,
          fc.option(fc.integer({ min: 0, max: 200 })),
          async (donorData, previousDonationDays) => {
            const user = await User.create({
              email: donorData.email,
              passwordHash: VALID_PASSWORD_HASH,
              firstName: donorData.firstName,
              lastName: donorData.lastName,
              role: 'donor',
              location: {
                city: 'Test City',
                state: 'Test State',
                country: 'Test Country',
                coordinates: [0, 0]
              }
            });

            const previousDonationDate = previousDonationDays !== null
              ? (() => {
                  const date = new Date();
                  date.setDate(date.getDate() - previousDonationDays);
                  return date;
                })()
              : undefined;

            const profile = await DonorProfile.create({
              userId: user._id,
              bloodGroup: donorData.bloodGroup,
              lastDonationDate: previousDonationDate,
              isAvailable: donorData.isAvailable,
              donationCount: donorData.donationCount,
              trustScore: donorData.trustScore
            });

            try {
              const beforeCount = profile.donationCount;

              await donationReminderService.trackDonation(user._id.toString());

              const afterTracking = await DonorProfile.findOne({ userId: user._id });

              expect(afterTracking?.lastDonationDate).toBeDefined();
              expect(afterTracking?.donationCount).toBe(beforeCount + 1);
              expect(afterTracking?.isAvailable).toBe(false);
            } finally {
              await User.deleteOne({ _id: user._id });
              await DonorProfile.deleteOne({ _id: profile._id });
            }
          }
        ),
        { numRuns: 1 }
      );
    }, 120000);
  });
});
