import { ChatService } from './chatService';
import { emailService, DailySummaryData } from './emailService';
import { donationReminderService } from './donationReminderService';
import { User } from '../models/User';
import { BloodRequest } from '../models/BloodRequest';
import { DonorProfile } from '../models/DonorProfile';

export class ScheduledJobService {
  private chatService: ChatService;
  private archiveInterval: NodeJS.Timeout | null = null;
  private dailySummaryInterval: NodeJS.Timeout | null = null;
  private eligibilityReminderInterval: NodeJS.Timeout | null = null;
  private upcomingEligibilityInterval: NodeJS.Timeout | null = null;
  private anniversaryReminderInterval: NodeJS.Timeout | null = null;

  constructor() {
    this.chatService = new ChatService();
  }

  /**
   * Start all scheduled jobs
   */
  public startScheduledJobs(): void {
    console.log('🕐 Starting scheduled jobs...');

    // Archive inactive chat rooms every hour
    this.startChatRoomArchiving();

    // Send daily summary emails (once per day at 8 AM)
    this.startDailySummaryEmails();

    // Send eligibility reminders (once per day at 9 AM)
    this.startEligibilityReminders();

    // Send upcoming eligibility reminders (once per day at 10 AM)
    this.startUpcomingEligibilityReminders();

    // Send anniversary reminders (once per day at 11 AM)
    this.startAnniversaryReminders();

    console.log('✅ Scheduled jobs started successfully');
  }

  /**
   * Stop all scheduled jobs
   */
  public stopScheduledJobs(): void {
    console.log('🛑 Stopping scheduled jobs...');

    if (this.archiveInterval) {
      clearInterval(this.archiveInterval);
      this.archiveInterval = null;
    }

    if (this.dailySummaryInterval) {
      clearInterval(this.dailySummaryInterval);
      this.dailySummaryInterval = null;
    }

    if (this.eligibilityReminderInterval) {
      clearInterval(this.eligibilityReminderInterval);
      this.eligibilityReminderInterval = null;
    }

    if (this.upcomingEligibilityInterval) {
      clearInterval(this.upcomingEligibilityInterval);
      this.upcomingEligibilityInterval = null;
    }

    if (this.anniversaryReminderInterval) {
      clearInterval(this.anniversaryReminderInterval);
      this.anniversaryReminderInterval = null;
    }

    console.log('✅ Scheduled jobs stopped successfully');
  }

  /**
   * Start chat room archiving job
   * Runs every hour to archive rooms inactive for 24+ hours
   */
  private startChatRoomArchiving(): void {
    // Run immediately on startup
    this.archiveInactiveChatRooms();

    // Then run every hour (3600000 ms)
    this.archiveInterval = setInterval(
      () => {
        this.archiveInactiveChatRooms();
      },
      60 * 60 * 1000
    );

    console.log('📦 Chat room archiving job started (runs every hour)');
  }

  /**
   * Archive inactive chat rooms
   * Implements requirement 4.5: archive conversations after 24 hours of inactivity
   */
  private async archiveInactiveChatRooms(): Promise<void> {
    try {
      const archivedCount = await this.chatService.archiveInactiveRooms();

      if (archivedCount > 0) {
        console.log(`📦 Archived ${archivedCount} inactive chat rooms`);
      }
    } catch (error) {
      console.error('Error archiving inactive chat rooms:', error);
    }
  }

  /**
   * Manual trigger for archiving inactive rooms (for testing or admin use)
   */
  public async manualArchiveInactiveRooms(): Promise<number> {
    try {
      const archivedCount = await this.chatService.archiveInactiveRooms();
      console.log(`📦 Manually archived ${archivedCount} inactive chat rooms`);
      return archivedCount;
    } catch (error) {
      console.error('Error manually archiving inactive chat rooms:', error);
      throw error;
    }
  }

  /**
   * Start daily summary email job
   * Runs once per day at 8 AM local time
   * Implements requirement 10.5: daily summaries of platform activity
   */
  private startDailySummaryEmails(): void {
    // Calculate time until next 8 AM
    const now = new Date();
    const next8AM = new Date();
    next8AM.setHours(8, 0, 0, 0);

    // If it's already past 8 AM today, schedule for tomorrow
    if (now.getHours() >= 8) {
      next8AM.setDate(next8AM.getDate() + 1);
    }

    const timeUntilNext8AM = next8AM.getTime() - now.getTime();

    // Schedule first run at 8 AM
    setTimeout(() => {
      this.sendDailySummaryEmails();

      // Then run every 24 hours
      this.dailySummaryInterval = setInterval(
        () => {
          this.sendDailySummaryEmails();
        },
        24 * 60 * 60 * 1000
      );
    }, timeUntilNext8AM);

    console.log(
      `📧 Daily summary email job scheduled (next run at ${next8AM.toLocaleString()})`
    );
  }

  /**
   * Send daily summary emails to all users with the preference enabled
   * Implements requirement 10.5: daily summaries of platform activity
   */
  private async sendDailySummaryEmails(): Promise<void> {
    try {
      console.log('📧 Starting daily summary email job...');

      // Find all users with daily summary enabled
      const users = await User.find({
        'notificationPreferences.emailNotifications': true,
        'notificationPreferences.dailySummary': true,
        isActive: true,
      });

      console.log(`📧 Found ${users.length} users with daily summary enabled`);

      // Get platform statistics for the last 24 hours
      const yesterday = new Date();
      yesterday.setDate(yesterday.getDate() - 1);

      const [newRequests, emergencyRequests, completedRequests] =
        await Promise.all([
          BloodRequest.countDocuments({ createdAt: { $gte: yesterday } }),
          BloodRequest.countDocuments({
            createdAt: { $gte: yesterday },
            urgencyLevel: 'emergency',
          }),
          BloodRequest.countDocuments({
            updatedAt: { $gte: yesterday },
            status: 'fulfilled',
          }),
        ]);

      // Send summary to each user
      let sentCount = 0;
      let failedCount = 0;

      for (const user of users) {
        try {
          const summaryData = await this.generateUserSummaryData(user, {
            newRequests,
            emergencyRequests,
            completedRequests,
          });

          await emailService.sendDailySummaryEmail(user, summaryData);
          sentCount++;
        } catch (error) {
          console.error(
            `Error sending daily summary to user ${user._id}:`,
            error
          );
          failedCount++;
        }
      }

      console.log(
        `📧 Daily summary emails sent: ${sentCount} successful, ${failedCount} failed`
      );
    } catch (error) {
      console.error('Error sending daily summary emails:', error);
    }
  }

  /**
   * Generate personalized summary data for a user
   */
  private async generateUserSummaryData(
    user: any,
    platformStats: {
      newRequests: number;
      emergencyRequests: number;
      completedRequests: number;
    }
  ): Promise<DailySummaryData> {
    const yesterday = new Date();
    yesterday.setDate(yesterday.getDate() - 1);

    // Get user-specific data
    let pendingResponses = 0;
    let matchedDonors = 0;
    let upcomingEligibility = undefined;

    // If user is a seeker, get their pending requests
    if (user.role === 'seeker') {
      const userRequests = await BloodRequest.find({
        seekerId: user._id,
        status: 'active',
      });

      pendingResponses = userRequests.reduce((sum, req) => {
        return (
          sum + req.matchedDonors.filter(m => m.status === 'contacted').length
        );
      }, 0);

      matchedDonors = userRequests.reduce((sum, req) => {
        return sum + req.matchedDonors.length;
      }, 0);
    }

    // If user is a donor, check eligibility
    if (user.role === 'donor') {
      const donorProfile = await DonorProfile.findOne({ userId: user._id });
      if (donorProfile?.lastDonationDate) {
        const eligibilityDate = new Date(donorProfile.lastDonationDate);
        eligibilityDate.setDate(eligibilityDate.getDate() + 56); // 56 days cooldown

        const now = new Date();
        if (eligibilityDate > now) {
          const daysRemaining = Math.ceil(
            (eligibilityDate.getTime() - now.getTime()) / (1000 * 60 * 60 * 24)
          );
          upcomingEligibility = {
            daysRemaining,
            eligibilityDate: eligibilityDate.toLocaleDateString('en-US', {
              year: 'numeric',
              month: 'long',
              day: 'numeric',
            }),
          };
        }
      }
    }

    // Get recent requests in user's area (within 50km)
    const recentRequests = await BloodRequest.find({
      createdAt: { $gte: yesterday },
      status: 'active',
      'location.coordinates': {
        $near: {
          $geometry: {
            type: 'Point',
            coordinates: user.location.coordinates,
          },
          $maxDistance: 50000, // 50km in meters
        },
      },
    }).limit(5);

    return {
      userName: user.firstName,
      date: new Date().toLocaleDateString('en-US', {
        year: 'numeric',
        month: 'long',
        day: 'numeric',
      }),
      stats: {
        newRequests: platformStats.newRequests,
        emergencyRequests: platformStats.emergencyRequests,
        matchedDonors,
        completedDonations: platformStats.completedRequests,
        pendingResponses,
      },
      recentRequests: recentRequests.map(req => ({
        bloodGroup: req.bloodGroup,
        location: req.location.city,
        urgency: req.urgencyLevel,
        requestId: req._id.toString(),
      })),
      ...(upcomingEligibility && { upcomingEligibility }),
    };
  }

  /**
   * Manual trigger for sending daily summaries (for testing or admin use)
   */
  public async manualSendDailySummaries(): Promise<void> {
    console.log('📧 Manually triggering daily summary emails...');
    await this.sendDailySummaryEmails();
  }

  /**
   * Start eligibility reminder job
   * Runs once per day at 9 AM to send reminders to newly eligible donors
   * Implements requirement 10.3: remind donors of renewed eligibility
   */
  private startEligibilityReminders(): void {
    // Calculate time until next 9 AM
    const now = new Date();
    const next9AM = new Date();
    next9AM.setHours(9, 0, 0, 0);

    // If it's already past 9 AM today, schedule for tomorrow
    if (now.getHours() >= 9) {
      next9AM.setDate(next9AM.getDate() + 1);
    }

    const timeUntilNext9AM = next9AM.getTime() - now.getTime();

    // Schedule first run at 9 AM
    setTimeout(() => {
      this.sendEligibilityReminders();

      // Then run every 24 hours
      this.eligibilityReminderInterval = setInterval(
        () => {
          this.sendEligibilityReminders();
        },
        24 * 60 * 60 * 1000
      );
    }, timeUntilNext9AM);

    console.log(
      `🩸 Eligibility reminder job scheduled (next run at ${next9AM.toLocaleString()})`
    );
  }

  /**
   * Send eligibility reminders to donors whose cooldown has ended
   */
  private async sendEligibilityReminders(): Promise<void> {
    try {
      console.log('🩸 Starting eligibility reminder job...');

      const result = await donationReminderService.sendEligibilityReminders();

      console.log(
        `🩸 Eligibility reminders sent: ${result.remindedDonors} successful, ${result.failedReminders} failed`
      );

      if (result.errors.length > 0) {
        console.error('Eligibility reminder errors:', result.errors);
      }
    } catch (error) {
      console.error('Error sending eligibility reminders:', error);
    }
  }

  /**
   * Start upcoming eligibility reminder job
   * Runs once per day at 10 AM to send reminders to donors eligible in 3 days
   */
  private startUpcomingEligibilityReminders(): void {
    // Calculate time until next 10 AM
    const now = new Date();
    const next10AM = new Date();
    next10AM.setHours(10, 0, 0, 0);

    // If it's already past 10 AM today, schedule for tomorrow
    if (now.getHours() >= 10) {
      next10AM.setDate(next10AM.getDate() + 1);
    }

    const timeUntilNext10AM = next10AM.getTime() - now.getTime();

    // Schedule first run at 10 AM
    setTimeout(() => {
      this.sendUpcomingEligibilityReminders();

      // Then run every 24 hours
      this.upcomingEligibilityInterval = setInterval(
        () => {
          this.sendUpcomingEligibilityReminders();
        },
        24 * 60 * 60 * 1000
      );
    }, timeUntilNext10AM);

    console.log(
      `🩸 Upcoming eligibility reminder job scheduled (next run at ${next10AM.toLocaleString()})`
    );
  }

  /**
   * Send upcoming eligibility reminders (3 days before eligibility)
   */
  private async sendUpcomingEligibilityReminders(): Promise<void> {
    try {
      console.log('🩸 Starting upcoming eligibility reminder job...');

      const result =
        await donationReminderService.sendUpcomingEligibilityReminders();

      console.log(
        `🩸 Upcoming eligibility reminders sent: ${result.remindedDonors} successful, ${result.failedReminders} failed`
      );

      if (result.errors.length > 0) {
        console.error('Upcoming eligibility reminder errors:', result.errors);
      }
    } catch (error) {
      console.error('Error sending upcoming eligibility reminders:', error);
    }
  }

  /**
   * Start anniversary reminder job
   * Runs once per day at 11 AM to send donation anniversary reminders
   */
  private startAnniversaryReminders(): void {
    // Calculate time until next 11 AM
    const now = new Date();
    const next11AM = new Date();
    next11AM.setHours(11, 0, 0, 0);

    // If it's already past 11 AM today, schedule for tomorrow
    if (now.getHours() >= 11) {
      next11AM.setDate(next11AM.getDate() + 1);
    }

    const timeUntilNext11AM = next11AM.getTime() - now.getTime();

    // Schedule first run at 11 AM
    setTimeout(() => {
      this.sendAnniversaryReminders();

      // Then run every 24 hours
      this.anniversaryReminderInterval = setInterval(
        () => {
          this.sendAnniversaryReminders();
        },
        24 * 60 * 60 * 1000
      );
    }, timeUntilNext11AM);

    console.log(
      `🎉 Anniversary reminder job scheduled (next run at ${next11AM.toLocaleString()})`
    );
  }

  /**
   * Send donation anniversary reminders
   */
  private async sendAnniversaryReminders(): Promise<void> {
    try {
      console.log('🎉 Starting anniversary reminder job...');

      const result = await donationReminderService.sendAnniversaryReminders();

      console.log(
        `🎉 Anniversary reminders sent: ${result.remindedDonors} successful, ${result.failedReminders} failed`
      );

      if (result.errors.length > 0) {
        console.error('Anniversary reminder errors:', result.errors);
      }
    } catch (error) {
      console.error('Error sending anniversary reminders:', error);
    }
  }

  /**
   * Manual trigger for eligibility reminders (for testing or admin use)
   */
  public async manualSendEligibilityReminders(): Promise<void> {
    console.log('🩸 Manually triggering eligibility reminders...');
    await this.sendEligibilityReminders();
  }

  /**
   * Manual trigger for upcoming eligibility reminders (for testing or admin use)
   */
  public async manualSendUpcomingEligibilityReminders(): Promise<void> {
    console.log('🩸 Manually triggering upcoming eligibility reminders...');
    await this.sendUpcomingEligibilityReminders();
  }

  /**
   * Manual trigger for anniversary reminders (for testing or admin use)
   */
  public async manualSendAnniversaryReminders(): Promise<void> {
    console.log('🎉 Manually triggering anniversary reminders...');
    await this.sendAnniversaryReminders();
  }
}
