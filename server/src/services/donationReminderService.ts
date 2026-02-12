/**
 * Donation Reminder Service for Blood Donation Platform
 * Handles cooldown period tracking and automated eligibility notifications
 * Implements Requirement 10.3: remind donors of renewed eligibility
 */

import { User, IUser } from '../models/User';
import { DonorProfile, IDonorProfile } from '../models/DonorProfile';
import { emailService } from './emailService';
import { pushNotificationService } from './pushNotificationService';
import { NotificationData } from './notificationService';

export interface ReminderResult {
  success: boolean;
  remindedDonors: number;
  failedReminders: number;
  errors: string[];
}

export class DonationReminderService {
  /**
   * Send eligibility reminders to donors whose cooldown period has ended
   * Implements Requirement 10.3: remind donors of renewed eligibility
   */
  async sendEligibilityReminders(): Promise<ReminderResult> {
    const result: ReminderResult = {
      success: true,
      remindedDonors: 0,
      failedReminders: 0,
      errors: [],
    };

    try {
      // Find donors who became eligible today (cooldown ended exactly 56 days after last donation)
      const eligibleDonors = await this.findNewlyEligibleDonors();

      console.log(`Found ${eligibleDonors.length} newly eligible donors`);

      // Send reminders to each eligible donor
      for (const donor of eligibleDonors) {
        try {
          await this.sendEligibilityReminder(donor.user, donor.profile);
          result.remindedDonors++;
        } catch (error) {
          result.failedReminders++;
          result.errors.push(
            `Failed to send reminder to donor ${donor.user._id}: ${
              error instanceof Error ? error.message : 'Unknown error'
            }`
          );
        }
      }

      if (result.failedReminders > 0) {
        result.success = false;
      }

      return result;
    } catch (error) {
      console.error('Error sending eligibility reminders:', error);
      return {
        success: false,
        remindedDonors: 0,
        failedReminders: 0,
        errors: [
          error instanceof Error ? error.message : 'Unknown error occurred',
        ],
      };
    }
  }

  /**
   * Send upcoming eligibility reminders (3 days before eligibility)
   */
  async sendUpcomingEligibilityReminders(): Promise<ReminderResult> {
    const result: ReminderResult = {
      success: true,
      remindedDonors: 0,
      failedReminders: 0,
      errors: [],
    };

    try {
      // Find donors who will be eligible in 3 days
      const upcomingDonors = await this.findUpcomingEligibleDonors(3);

      console.log(`Found ${upcomingDonors.length} donors eligible in 3 days`);

      // Send reminders to each donor
      for (const donor of upcomingDonors) {
        try {
          await this.sendUpcomingEligibilityReminder(
            donor.user,
            donor.profile,
            3
          );
          result.remindedDonors++;
        } catch (error) {
          result.failedReminders++;
          result.errors.push(
            `Failed to send upcoming reminder to donor ${donor.user._id}: ${
              error instanceof Error ? error.message : 'Unknown error'
            }`
          );
        }
      }

      if (result.failedReminders > 0) {
        result.success = false;
      }

      return result;
    } catch (error) {
      console.error('Error sending upcoming eligibility reminders:', error);
      return {
        success: false,
        remindedDonors: 0,
        failedReminders: 0,
        errors: [
          error instanceof Error ? error.message : 'Unknown error occurred',
        ],
      };
    }
  }

  /**
   * Send donation anniversary reminders
   */
  async sendAnniversaryReminders(): Promise<ReminderResult> {
    const result: ReminderResult = {
      success: true,
      remindedDonors: 0,
      failedReminders: 0,
      errors: [],
    };

    try {
      // Find donors with donation anniversaries today
      const anniversaryDonors = await this.findAnniversaryDonors();

      console.log(
        `Found ${anniversaryDonors.length} donors with anniversaries today`
      );

      // Send reminders to each donor
      for (const donor of anniversaryDonors) {
        try {
          await this.sendAnniversaryReminder(
            donor.user,
            donor.profile,
            donor.yearsAgo
          );
          result.remindedDonors++;
        } catch (error) {
          result.failedReminders++;
          result.errors.push(
            `Failed to send anniversary reminder to donor ${donor.user._id}: ${
              error instanceof Error ? error.message : 'Unknown error'
            }`
          );
        }
      }

      if (result.failedReminders > 0) {
        result.success = false;
      }

      return result;
    } catch (error) {
      console.error('Error sending anniversary reminders:', error);
      return {
        success: false,
        remindedDonors: 0,
        failedReminders: 0,
        errors: [
          error instanceof Error ? error.message : 'Unknown error occurred',
        ],
      };
    }
  }

  /**
   * Find donors who became eligible today (56 days after last donation)
   */
  private async findNewlyEligibleDonors(): Promise<
    Array<{ user: IUser; profile: IDonorProfile }>
  > {
    // Calculate the date 56 days ago (donors who donated exactly 56 days ago are eligible today)
    const eligibilityDate = new Date();
    eligibilityDate.setDate(eligibilityDate.getDate() - 56);

    // Set to start of day for comparison
    const startOfDay = new Date(eligibilityDate);
    startOfDay.setHours(0, 0, 0, 0);

    const endOfDay = new Date(eligibilityDate);
    endOfDay.setHours(23, 59, 59, 999);

    // Find donor profiles with last donation date exactly 56 days ago
    const donorProfiles = await DonorProfile.find({
      lastDonationDate: {
        $gte: startOfDay,
        $lte: endOfDay,
      },
      isAvailable: true,
    });

    // Get user data for each donor
    const results: Array<{ user: IUser; profile: IDonorProfile }> = [];

    for (const profile of donorProfiles) {
      const user = await User.findById(profile.userId);
      if (user && user.notificationPreferences.cooldownReminders) {
        results.push({ user, profile });
      }
    }

    return results;
  }

  /**
   * Find donors who will be eligible in N days
   */
  private async findUpcomingEligibleDonors(
    daysUntilEligible: number
  ): Promise<Array<{ user: IUser; profile: IDonorProfile }>> {
    // Calculate the date when donors will be eligible
    const eligibilityDate = new Date();
    eligibilityDate.setDate(
      eligibilityDate.getDate() - (56 - daysUntilEligible)
    );

    // Set to start of day for comparison
    const startOfDay = new Date(eligibilityDate);
    startOfDay.setHours(0, 0, 0, 0);

    const endOfDay = new Date(eligibilityDate);
    endOfDay.setHours(23, 59, 59, 999);

    // Find donor profiles with last donation date that makes them eligible in N days
    const donorProfiles = await DonorProfile.find({
      lastDonationDate: {
        $gte: startOfDay,
        $lte: endOfDay,
      },
      isAvailable: true,
    });

    // Get user data for each donor
    const results: Array<{ user: IUser; profile: IDonorProfile }> = [];

    for (const profile of donorProfiles) {
      const user = await User.findById(profile.userId);
      if (user && user.notificationPreferences.cooldownReminders) {
        results.push({ user, profile });
      }
    }

    return results;
  }

  /**
   * Find donors with donation anniversaries today
   */
  private async findAnniversaryDonors(): Promise<
    Array<{ user: IUser; profile: IDonorProfile; yearsAgo: number }>
  > {
    const today = new Date();
    const currentMonth = today.getMonth();
    const currentDay = today.getDate();

    // Find all donor profiles with last donation date
    const donorProfiles = await DonorProfile.find({
      lastDonationDate: { $exists: true, $ne: null },
    });

    const results: Array<{
      user: IUser;
      profile: IDonorProfile;
      yearsAgo: number;
    }> = [];

    for (const profile of donorProfiles) {
      if (!profile.lastDonationDate) continue;

      const lastDonation = new Date(profile.lastDonationDate);
      const donationMonth = lastDonation.getMonth();
      const donationDay = lastDonation.getDate();

      // Check if today is the anniversary (same month and day)
      if (donationMonth === currentMonth && donationDay === currentDay) {
        const yearsAgo = today.getFullYear() - lastDonation.getFullYear();

        // Only send anniversary reminders for 1+ years
        if (yearsAgo >= 1) {
          const user = await User.findById(profile.userId);
          if (user && user.notificationPreferences.cooldownReminders) {
            results.push({ user, profile, yearsAgo });
          }
        }
      }
    }

    return results;
  }

  /**
   * Send eligibility reminder to a specific donor
   */
  private async sendEligibilityReminder(
    user: IUser,
    profile: IDonorProfile
  ): Promise<void> {
    const eligibilityDate = new Date();

    // Send email notification
    if (user.notificationPreferences.emailNotifications) {
      await emailService.sendCooldownReminderEmail(user, eligibilityDate);
    }

    // Send push notification
    if (user.notificationPreferences.pushNotifications) {
      const notificationData: NotificationData = {
        type: 'general',
        title: "🩸 You're Eligible to Donate Again!",
        message: `Great news! Your donation cooldown period has ended. You can now help save lives by donating blood again.`,
        priority: 'medium',
        data: {
          type: 'eligibility_reminder',
          eligibilityDate: eligibilityDate.toISOString(),
          bloodGroup: profile.bloodGroup,
          donationCount: profile.donationCount,
        },
      };

      await pushNotificationService.sendPushNotification(
        user,
        notificationData
      );
    }

    console.log(
      `Eligibility reminder sent to donor ${user._id} (${user.email})`
    );
  }

  /**
   * Send upcoming eligibility reminder to a specific donor
   */
  private async sendUpcomingEligibilityReminder(
    user: IUser,
    profile: IDonorProfile,
    daysRemaining: number
  ): Promise<void> {
    const eligibilityDate = new Date();
    eligibilityDate.setDate(eligibilityDate.getDate() + daysRemaining);

    // Send push notification only (less intrusive for upcoming reminders)
    if (user.notificationPreferences.pushNotifications) {
      const notificationData: NotificationData = {
        type: 'general',
        title: '🩸 Almost Ready to Donate!',
        message: `You'll be eligible to donate blood again in ${daysRemaining} days. Get ready to save lives!`,
        priority: 'low',
        data: {
          type: 'upcoming_eligibility_reminder',
          daysRemaining,
          eligibilityDate: eligibilityDate.toISOString(),
          bloodGroup: profile.bloodGroup,
        },
      };

      await pushNotificationService.sendPushNotification(
        user,
        notificationData
      );
    }

    console.log(
      `Upcoming eligibility reminder sent to donor ${user._id} (${daysRemaining} days remaining)`
    );
  }

  /**
   * Send donation anniversary reminder to a specific donor
   */
  private async sendAnniversaryReminder(
    user: IUser,
    profile: IDonorProfile,
    yearsAgo: number
  ): Promise<void> {
    // Send push notification
    if (user.notificationPreferences.pushNotifications) {
      const notificationData: NotificationData = {
        type: 'general',
        title: '🎉 Donation Anniversary!',
        message: `${yearsAgo} year${yearsAgo > 1 ? 's' : ''} ago today, you donated blood and saved lives. Thank you for being a hero! You've donated ${profile.donationCount} time${profile.donationCount > 1 ? 's' : ''} total.`,
        priority: 'low',
        data: {
          type: 'anniversary_reminder',
          yearsAgo,
          totalDonations: profile.donationCount,
          bloodGroup: profile.bloodGroup,
        },
      };

      await pushNotificationService.sendPushNotification(
        user,
        notificationData
      );
    }

    console.log(
      `Anniversary reminder sent to donor ${user._id} (${yearsAgo} years)`
    );
  }

  /**
   * Get cooldown status for a specific donor
   */
  async getCooldownStatus(userId: string): Promise<{
    isEligible: boolean;
    daysRemaining: number;
    eligibilityDate: Date | null;
    lastDonationDate: Date | null;
  }> {
    const profile = await DonorProfile.findOne({ userId });

    if (!profile || !profile.lastDonationDate) {
      return {
        isEligible: true,
        daysRemaining: 0,
        eligibilityDate: null,
        lastDonationDate: null,
      };
    }

    const daysSinceLastDonation = profile.getDaysSinceLastDonation();
    const isEligible = daysSinceLastDonation >= 56;
    const daysRemaining = isEligible ? 0 : 56 - daysSinceLastDonation;

    const eligibilityDate = new Date(profile.lastDonationDate);
    eligibilityDate.setDate(eligibilityDate.getDate() + 56);

    return {
      isEligible,
      daysRemaining,
      eligibilityDate,
      lastDonationDate: profile.lastDonationDate,
    };
  }

  /**
   * Track donation and set up cooldown period
   */
  async trackDonation(userId: string): Promise<void> {
    const profile = await DonorProfile.findOne({ userId });

    if (!profile) {
      throw new Error('Donor profile not found');
    }

    // Update last donation date and increment donation count
    profile.lastDonationDate = new Date();
    profile.donationCount += 1;
    profile.isAvailable = false; // Set to unavailable during cooldown

    await profile.save();

    console.log(
      `Donation tracked for donor ${userId}. Cooldown period started.`
    );
  }
}

export const donationReminderService = new DonationReminderService();
