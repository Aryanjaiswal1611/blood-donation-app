/**
 * Notification Service for Blood Donation Platform
 * Handles immediate donor notifications for emergency requests
 * Implements Requirements 3.3: emergency mode with immediate donor notifications
 */

import mongoose from 'mongoose';
import { User, IUser } from '../models/User';
import { DonorProfile } from '../models/DonorProfile';
import { SeekerProfile } from '../models/SeekerProfile';
import { IBloodRequest } from '../models/BloodRequest';
import { geoMatchingService } from './geoMatchingService';
import { pushNotificationService } from './pushNotificationService';
import {
  emailService,
  EmergencyEmailData as EmailEmergencyData,
} from './emailService';

export interface NotificationData {
  type: 'emergency_request' | 'request_update' | 'donor_response' | 'general';
  title: string;
  message: string;
  data?: Record<string, any>;
  priority: 'low' | 'medium' | 'high' | 'emergency';
}

export interface EmergencyNotificationData {
  requestId: mongoose.Types.ObjectId;
  bloodGroup: string;
  urgencyLevel: string;
  location: {
    hospital?: string;
    address: string;
    city: string;
    coordinates: [number, number];
  };
  unitsNeeded: number;
  description: string;
  seekerName: string;
  patientInfo?: {
    age?: number;
    gender?: string;
    condition?: string;
  };
}

export interface NotificationResult {
  success: boolean;
  notifiedDonors: number;
  failedNotifications: number;
  errors: string[];
}

export class NotificationService {
  /**
   * Send immediate notifications to all compatible donors within 50km for emergency requests
   * Implements Requirements 3.3: notify all compatible donors within 50km
   */
  async notifyEmergencyDonors(
    emergencyData: EmergencyNotificationData
  ): Promise<NotificationResult> {
    try {
      const result: NotificationResult = {
        success: true,
        notifiedDonors: 0,
        failedNotifications: 0,
        errors: [],
      };

      // Find all compatible donors within 50km radius
      const compatibleDonors = await geoMatchingService.findEmergencyDonors(
        emergencyData.bloodGroup as any,
        {
          longitude: emergencyData.location.coordinates[0],
          latitude: emergencyData.location.coordinates[1],
        }
      );

      if (compatibleDonors.length === 0) {
        result.success = false;
        result.errors.push('No compatible donors found within 50km radius');
        return result;
      }

      // Filter donors who have emergency notifications enabled
      const eligibleDonors =
        await this.filterDonorsWithEmergencyNotifications(compatibleDonors);

      // Create notification data
      const notificationData: NotificationData = {
        type: 'emergency_request',
        title: '🚨 EMERGENCY BLOOD REQUEST',
        message: this.createEmergencyNotificationMessage(emergencyData),
        priority: 'emergency',
        data: {
          requestId: emergencyData.requestId.toString(),
          bloodGroup: emergencyData.bloodGroup,
          location: emergencyData.location,
          unitsNeeded: emergencyData.unitsNeeded,
          seekerName: emergencyData.seekerName,
          patientInfo: emergencyData.patientInfo,
        },
      };

      // Send notifications to all eligible donors
      const notificationPromises = eligibleDonors.map(async rankedDonor => {
        try {
          await this.sendNotificationToDonor(
            rankedDonor.user,
            notificationData
          );
          result.notifiedDonors++;
        } catch (error) {
          result.failedNotifications++;
          result.errors.push(
            `Failed to notify donor ${rankedDonor.user._id}: ${error instanceof Error ? error.message : 'Unknown error'}`
          );
        }
      });

      await Promise.allSettled(notificationPromises);

      // Log emergency notification statistics
      console.log(
        `Emergency notification sent: ${result.notifiedDonors} donors notified, ${result.failedNotifications} failed`
      );

      return result;
    } catch (error) {
      console.error('Error sending emergency notifications:', error);
      return {
        success: false,
        notifiedDonors: 0,
        failedNotifications: 0,
        errors: [
          error instanceof Error ? error.message : 'Unknown error occurred',
        ],
      };
    }
  }

  /**
   * Send notification to a specific donor
   */
  async sendNotificationToDonor(
    donor: IUser,
    notification: NotificationData
  ): Promise<void> {
    try {
      // Get donor profile to check preferences
      const donorProfile = await DonorProfile.findOne({ userId: donor._id });
      if (!donorProfile) {
        throw new Error('Donor profile not found');
      }

      // Check if donor is available and has emergency notifications enabled
      if (!donorProfile.isAvailable) {
        throw new Error('Donor is not available');
      }

      // Send push notification (placeholder - would integrate with actual push service)
      await this.sendPushNotification(donor, notification);

      // Send email notification for emergency requests
      if (notification.priority === 'emergency') {
        await this.sendEmailNotification(donor, notification);
      }

      // Send SMS notification if preferred contact method includes SMS
      const seekerProfile = await SeekerProfile.findOne({ userId: donor._id });
      if (
        seekerProfile?.preferences.preferredContactMethod === 'sms' ||
        seekerProfile?.preferences.preferredContactMethod === 'both'
      ) {
        await this.sendSMSNotification(donor, notification);
      }
    } catch (error) {
      console.error(`Error sending notification to donor ${donor._id}:`, error);
      throw error;
    }
  }

  /**
   * Send notification to any user (seeker or donor)
   */
  async sendNotificationToUser(
    user: IUser,
    notification: NotificationData
  ): Promise<void> {
    try {
      // Send push notification (placeholder - would integrate with actual push service)
      await this.sendPushNotification(user, notification);

      // Send email notification for high priority and emergency requests
      if (
        notification.priority === 'emergency' ||
        notification.priority === 'high'
      ) {
        await this.sendEmailNotification(user, notification);
      }

      // Check if user has seeker profile for SMS preferences
      const seekerProfile = await SeekerProfile.findOne({ userId: user._id });
      if (
        seekerProfile?.preferences.preferredContactMethod === 'sms' ||
        seekerProfile?.preferences.preferredContactMethod === 'both'
      ) {
        await this.sendSMSNotification(user, notification);
      }
    } catch (error) {
      console.error(`Error sending notification to user ${user._id}:`, error);
      throw error;
    }
  }

  /**
   * Send push notification (now using pushNotificationService)
   */
  private async sendPushNotification(
    user: IUser,
    notification: NotificationData
  ): Promise<void> {
    try {
      await pushNotificationService.sendPushNotification(user, notification);
    } catch (error) {
      console.error(
        `Error sending push notification to user ${user._id}:`,
        error
      );
      // Don't throw - allow other notification methods to proceed
    }
  }

  /**
   * Send email notification using emailService
   */
  private async sendEmailNotification(
    user: IUser,
    notification: NotificationData
  ): Promise<void> {
    try {
      // For emergency requests, use emergency email template
      if (notification.type === 'emergency_request' && notification.data) {
        const emergencyData: EmailEmergencyData = {
          requestId: notification.data.requestId,
          bloodGroup: notification.data.bloodGroup,
          urgencyLevel: 'emergency',
          location: notification.data.location,
          unitsNeeded: notification.data.unitsNeeded,
          description: notification.message,
          seekerName: notification.data.seekerName,
          patientInfo: notification.data.patientInfo,
        };
        await emailService.sendEmergencyRequestEmail(user, emergencyData);
      }
      // For donor responses, use request update email
      else if (notification.type === 'donor_response' && notification.data) {
        await emailService.sendRequestUpdateEmail(user, {
          requestId: notification.data.requestId,
          bloodGroup: notification.data.bloodGroup || 'Unknown',
          location: notification.data.location || 'Unknown',
          seekerName: notification.data.donorName || 'A donor',
          updateType: 'donor_response',
          message: notification.message,
        });
      }
      // For general request updates
      else if (notification.type === 'request_update' && notification.data) {
        await emailService.sendRequestUpdateEmail(user, {
          requestId: notification.data.requestId,
          bloodGroup: notification.data.bloodGroup || 'Unknown',
          location:
            notification.data.location?.city ||
            notification.data.location ||
            'Unknown',
          seekerName: notification.data.seekerName || 'Someone',
          updateType: 'new_match',
          message: notification.message,
        });
      }
    } catch (error) {
      console.error(
        `Error sending email notification to user ${user._id}:`,
        error
      );
      // Don't throw - allow other notification methods to proceed
    }
  }

  /**
   * Send SMS notification (placeholder implementation)
   */
  private async sendSMSNotification(
    user: IUser,
    notification: NotificationData
  ): Promise<void> {
    // TODO: Integrate with actual SMS service (Twilio, AWS SNS, etc.)
    console.log(
      `[SMS] Sending to ${user.email} (phone placeholder): ${notification.message}`
    );

    // Simulate SMS sending delay
    await new Promise(resolve => setTimeout(resolve, 150));
  }

  /**
   * Filter donors who have emergency notifications enabled
   */
  private async filterDonorsWithEmergencyNotifications(
    donors: any[]
  ): Promise<any[]> {
    const eligibleDonors = [];

    for (const rankedDonor of donors) {
      try {
        // Check if donor has a seeker profile with emergency notifications enabled
        const seekerProfile = await SeekerProfile.findOne({
          userId: rankedDonor.user._id,
        });

        // If no seeker profile exists, assume emergency notifications are enabled (default behavior)
        // If seeker profile exists, check the emergencyNotifications setting
        const hasEmergencyNotifications =
          !seekerProfile || seekerProfile.preferences.emergencyNotifications;

        if (hasEmergencyNotifications) {
          eligibleDonors.push(rankedDonor);
        }
      } catch (error) {
        console.error(
          `Error checking emergency notification preference for donor ${rankedDonor.user._id}:`,
          error
        );
        // In case of error, include the donor (fail-safe approach for emergency situations)
        eligibleDonors.push(rankedDonor);
      }
    }

    return eligibleDonors;
  }

  /**
   * Create emergency notification message
   */
  private createEmergencyNotificationMessage(
    data: EmergencyNotificationData
  ): string {
    const locationStr = data.location.hospital
      ? `${data.location.hospital}, ${data.location.city}`
      : `${data.location.address}, ${data.location.city}`;

    let message = `URGENT: ${data.seekerName} needs ${data.unitsNeeded} unit(s) of ${data.bloodGroup} blood at ${locationStr}.`;

    if (data.patientInfo?.condition) {
      message += ` Condition: ${data.patientInfo.condition}.`;
    }

    if (data.patientInfo?.age) {
      message += ` Patient age: ${data.patientInfo.age}.`;
    }

    message += ` Please respond immediately if you can help. Every minute counts!`;

    return message;
  }

  /**
   * Send notification when donor responds to a request
   */
  async notifyDonorResponse(
    seekerId: mongoose.Types.ObjectId,
    donorName: string,
    response: 'accepted' | 'rejected',
    requestId: mongoose.Types.ObjectId
  ): Promise<void> {
    try {
      const seeker = await User.findById(seekerId);
      if (!seeker) {
        throw new Error('Seeker not found');
      }

      const notificationData: NotificationData = {
        type: 'donor_response',
        title:
          response === 'accepted' ? '✅ Donor Accepted!' : '❌ Donor Declined',
        message:
          response === 'accepted'
            ? `${donorName} has accepted your blood request and will contact you soon.`
            : `${donorName} has declined your blood request. We're still looking for other donors.`,
        priority: 'high',
        data: {
          requestId: requestId.toString(),
          donorName,
          response,
        },
      };

      // Send notification directly to seeker (no need for donor profile check)
      await this.sendNotificationToUser(seeker, notificationData);
    } catch (error) {
      console.error('Error sending donor response notification:', error);
      throw error;
    }
  }

  /**
   * Send notification when a blood request is created
   */
  async notifyBloodRequestCreated(
    request: IBloodRequest
  ): Promise<NotificationResult> {
    try {
      // For emergency requests, use the emergency notification system
      if (request.urgencyLevel === 'emergency') {
        const seeker = await User.findById(request.seekerId);
        if (!seeker) {
          throw new Error('Seeker not found');
        }

        const emergencyData: EmergencyNotificationData = {
          requestId: request._id,
          bloodGroup: request.bloodGroup,
          urgencyLevel: request.urgencyLevel,
          location: request.location,
          unitsNeeded: request.unitsNeeded,
          description: request.description,
          seekerName: `${seeker.firstName} ${seeker.lastName}`,
          patientInfo: request.patientInfo,
        };

        return await this.notifyEmergencyDonors(emergencyData);
      }

      // For non-emergency requests, use standard notification approach
      return await this.notifyStandardRequest(request);
    } catch (error) {
      console.error('Error notifying blood request creation:', error);
      return {
        success: false,
        notifiedDonors: 0,
        failedNotifications: 0,
        errors: [
          error instanceof Error ? error.message : 'Unknown error occurred',
        ],
      };
    }
  }

  /**
   * Send notifications for standard (non-emergency) blood requests
   */
  private async notifyStandardRequest(
    request: IBloodRequest
  ): Promise<NotificationResult> {
    const result: NotificationResult = {
      success: true,
      notifiedDonors: 0,
      failedNotifications: 0,
      errors: [],
    };

    try {
      // Find compatible donors within reasonable distance (25km for standard requests)
      const compatibleDonors = await geoMatchingService.findMatchingDonors({
        bloodGroup: request.bloodGroup as any,
        location: {
          longitude: request.location.coordinates[0],
          latitude: request.location.coordinates[1],
        },
        maxDistance: 25,
        urgencyLevel: request.urgencyLevel,
      });

      // Limit notifications to top 10 donors for standard requests
      const topDonors = compatibleDonors.slice(0, 10);

      const seeker = await User.findById(request.seekerId);
      const seekerName = seeker
        ? `${seeker.firstName} ${seeker.lastName}`
        : 'Someone';

      const notificationData: NotificationData = {
        type: 'request_update',
        title: `New ${request.urgencyLevel.toUpperCase()} Blood Request`,
        message: `${seekerName} needs ${request.unitsNeeded} unit(s) of ${request.bloodGroup} blood in ${request.location.city}. Can you help?`,
        priority: request.urgencyLevel === 'high' ? 'high' : 'medium',
        data: {
          requestId: request._id.toString(),
          bloodGroup: request.bloodGroup,
          location: request.location,
          unitsNeeded: request.unitsNeeded,
          seekerName,
        },
      };

      // Send notifications to top donors
      const notificationPromises = topDonors.map(async rankedDonor => {
        try {
          await this.sendNotificationToDonor(
            rankedDonor.user,
            notificationData
          );
          result.notifiedDonors++;
        } catch (error) {
          result.failedNotifications++;
          result.errors.push(
            `Failed to notify donor ${rankedDonor.user._id}: ${error instanceof Error ? error.message : 'Unknown error'}`
          );
        }
      });

      await Promise.allSettled(notificationPromises);

      return result;
    } catch (error) {
      result.success = false;
      result.errors.push(
        error instanceof Error ? error.message : 'Unknown error occurred'
      );
      return result;
    }
  }

  /**
   * Notify administrators of a new abuse report
   * Requirement 6.2: Create tickets and notify administrators
   */
  async notifyAdminsOfAbuseReport(reportId: string): Promise<void> {
    try {
      // Find all admin users
      const admins = await User.find({ role: 'admin', isActive: true });

      if (admins.length === 0) {
        console.warn('No active admin users found to notify of abuse report');
        return;
      }

      // Get the abuse report details
      const { AbuseReport } = await import('../models/AbuseReport');
      const report = await AbuseReport.findById(reportId)
        .populate('reporterId', 'firstName lastName email')
        .populate('reportedUserId', 'firstName lastName email role');

      if (!report) {
        throw new Error('Abuse report not found');
      }

      const notificationData: NotificationData = {
        type: 'general',
        title: '🚨 New Abuse Report',
        message: `New ${report.type} report submitted against ${(report.reportedUserId as any).firstName} ${(report.reportedUserId as any).lastName}. Priority: ${report.priority.toUpperCase()}`,
        priority: report.priority as any,
        data: {
          reportId,
          reportType: report.type,
          reportedUserName: `${(report.reportedUserId as any).firstName} ${(report.reportedUserId as any).lastName}`,
          reporterName: `${(report.reporterId as any).firstName} ${(report.reporterId as any).lastName}`,
          priority: report.priority,
        },
      };

      // Send notifications to all admins
      const notificationPromises = admins.map(async admin => {
        try {
          await this.sendNotificationToUser(admin, notificationData);
        } catch (error) {
          console.error(
            `Failed to notify admin ${admin._id} of abuse report:`,
            error
          );
        }
      });

      await Promise.allSettled(notificationPromises);

      console.log(
        `Abuse report ${reportId} notification sent to ${admins.length} admin(s)`
      );
    } catch (error) {
      console.error('Error notifying admins of abuse report:', error);
      throw error;
    }
  }

  /**
   * Get notification statistics
   */
  async getNotificationStatistics(): Promise<{
    totalNotificationsSent: number;
    emergencyNotifications: number;
    standardNotifications: number;
    failedNotifications: number;
    averageResponseTime: number;
  }> {
    // TODO: Implement notification statistics tracking
    // This would require a notifications collection to track sent notifications
    return {
      totalNotificationsSent: 0,
      emergencyNotifications: 0,
      standardNotifications: 0,
      failedNotifications: 0,
      averageResponseTime: 0,
    };
  }
}

export const notificationService = new NotificationService();
