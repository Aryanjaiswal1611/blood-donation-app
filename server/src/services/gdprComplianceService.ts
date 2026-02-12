import { User, IUser } from '../models/User';
import { DonorProfile } from '../models/DonorProfile';
import { SeekerProfile } from '../models/SeekerProfile';
import { BloodRequest } from '../models/BloodRequest';
import { ChatRoom } from '../models/ChatRoom';
import { Message } from '../models/Message';
import { AdminAuditLog } from '../models/AdminAuditLog';
import { AbuseReport } from '../models/AbuseReport';
import { AppError } from '../utils/AppError';
import { logger } from '../config/logger';
import mongoose from 'mongoose';

export interface DataExportResult {
  user: any;
  donorProfile?: any;
  seekerProfile?: any;
  bloodRequests: any[];
  chatRooms: any[];
  messages: any[];
  auditLogs: any[];
  exportDate: Date;
  format: 'json';
}

export interface DataDeletionResult {
  userId: string;
  deletedAt: Date;
  itemsDeleted: {
    user: boolean;
    donorProfile: boolean;
    seekerProfile: boolean;
    bloodRequests: number;
    chatRooms: number;
    messages: number;
    auditLogs: number;
  };
  retainedForCompliance: {
    donationHistory: boolean;
    auditLogs: boolean;
    retentionPeriod: string;
  };
}

export interface ConsentRecord {
  userId: mongoose.Types.ObjectId;
  consentType: 'data_processing' | 'health_data' | 'location_sharing' | 'marketing';
  granted: boolean;
  grantedAt: Date;
  withdrawnAt?: Date;
  ipAddress: string;
  userAgent: string;
}

class GDPRComplianceService {
  /**
   * Export all user data in a portable format (GDPR Article 20)
   */
  async exportUserData(userId: string): Promise<DataExportResult> {
    try {
      logger.info(`Starting data export for user ${userId}`);

      const userObjectId = new mongoose.Types.ObjectId(userId);

      // Fetch all user-related data
      const [
        user,
        donorProfile,
        seekerProfile,
        bloodRequests,
        chatRooms,
        messages,
        auditLogs,
      ] = await Promise.all([
        User.findById(userObjectId).select('-passwordHash').lean(),
        DonorProfile.findOne({ userId: userObjectId }).lean(),
        SeekerProfile.findOne({ userId: userObjectId }).lean(),
        BloodRequest.find({ seekerId: userObjectId }).lean(),
        ChatRoom.find({
          $or: [{ donorId: userObjectId }, { seekerId: userObjectId }],
        }).lean(),
        Message.find({
          senderId: userObjectId,
        }).lean(),
        AdminAuditLog.find({
          $or: [{ adminId: userObjectId }, { targetUserId: userObjectId }],
        }).lean(),
      ]);

      if (!user) {
        throw new AppError('User not found', 404);
      }

      // Create comprehensive export
      const exportData: DataExportResult = {
        user: this.sanitizeForExport(user),
        donorProfile: donorProfile ? this.sanitizeForExport(donorProfile) : undefined,
        seekerProfile: seekerProfile ? this.sanitizeForExport(seekerProfile) : undefined,
        bloodRequests: bloodRequests.map((req) => this.sanitizeForExport(req)),
        chatRooms: chatRooms.map((room) => this.sanitizeForExport(room)),
        messages: messages.map((msg) => ({
          ...this.sanitizeForExport(msg),
          content: '[ENCRYPTED - Cannot be exported in plain text]',
        })),
        auditLogs: auditLogs.map((log) => this.sanitizeForExport(log)),
        exportDate: new Date(),
        format: 'json',
      };

      // Log the export for audit trail
      await this.logDataAccess(userId, 'data_export', 'User requested data export');

      logger.info(`Data export completed for user ${userId}`);
      return exportData;
    } catch (error) {
      logger.error(`Data export failed for user ${userId}:`, error);
      throw error;
    }
  }

  /**
   * Delete all user data (GDPR Article 17 - Right to be Forgotten)
   * Note: Some data must be retained for legal compliance
   */
  async deleteUserData(
    userId: string,
    reason?: string
  ): Promise<DataDeletionResult> {
    const session = await mongoose.startSession();
    session.startTransaction();

    try {
      logger.info(`Starting data deletion for user ${userId}, reason: ${reason}`);

      const userObjectId = new mongoose.Types.ObjectId(userId);

      // Verify user exists
      const user = await User.findById(userObjectId).session(session);
      if (!user) {
        throw new AppError('User not found', 404);
      }

      // Log deletion request before deleting
      await this.logDataAccess(
        userId,
        'data_deletion',
        `User requested account deletion. Reason: ${reason || 'Not specified'}`
      );

      // Delete user data
      const deletionResult: DataDeletionResult = {
        userId,
        deletedAt: new Date(),
        itemsDeleted: {
          user: false,
          donorProfile: false,
          seekerProfile: false,
          bloodRequests: 0,
          chatRooms: 0,
          messages: 0,
          auditLogs: 0,
        },
        retainedForCompliance: {
          donationHistory: false,
          auditLogs: false,
          retentionPeriod: '7 years for medical records, 3 years for audit logs',
        },
      };

      // Check if user has donation history (must be retained for medical compliance)
      const donorProfile = await DonorProfile.findOne({ userId: userObjectId }).session(
        session
      );
      if (donorProfile && donorProfile.donationCount > 0) {
        // Anonymize donor profile instead of deleting
        await DonorProfile.findOneAndUpdate(
          { userId: userObjectId },
          {
            $set: {
              userId: new mongoose.Types.ObjectId('000000000000000000000000'), // Anonymized
              isAvailable: false,
              'preferences.maxDistance': 0,
            },
            $unset: {
              medicalClearance: '',
            },
          },
          { session }
        );
        deletionResult.retainedForCompliance.donationHistory = true;
      } else if (donorProfile) {
        await DonorProfile.deleteOne({ userId: userObjectId }).session(session);
        deletionResult.itemsDeleted.donorProfile = true;
      }

      // Delete seeker profile
      const seekerResult = await SeekerProfile.deleteOne({ userId: userObjectId }).session(
        session
      );
      deletionResult.itemsDeleted.seekerProfile = seekerResult.deletedCount > 0;

      // Anonymize blood requests (retain for medical records)
      const bloodRequestsResult = await BloodRequest.updateMany(
        { seekerId: userObjectId },
        {
          $set: {
            seekerId: new mongoose.Types.ObjectId('000000000000000000000000'),
            'patientInfo.age': 0,
            'patientInfo.gender': 'anonymized',
            'patientInfo.condition': 'anonymized',
            description: '[DELETED - User requested data removal]',
          },
        },
        { session }
      );
      deletionResult.itemsDeleted.bloodRequests = bloodRequestsResult.modifiedCount;

      // Delete chat rooms and messages
      const chatRoomsToDelete = await ChatRoom.find({
        $or: [{ donorId: userObjectId }, { seekerId: userObjectId }],
      })
        .select('_id')
        .session(session);

      const roomIds = chatRoomsToDelete.map((room) => room._id);

      const messagesResult = await Message.deleteMany(
        { roomId: { $in: roomIds } },
        { session }
      );
      deletionResult.itemsDeleted.messages = messagesResult.deletedCount;

      const chatRoomsResult = await ChatRoom.deleteMany(
        { _id: { $in: roomIds } },
        { session }
      );
      deletionResult.itemsDeleted.chatRooms = chatRoomsResult.deletedCount;

      // Anonymize audit logs (retain for compliance)
      await AdminAuditLog.updateMany(
        { targetUserId: userObjectId },
        {
          $set: {
            targetUserId: new mongoose.Types.ObjectId('000000000000000000000000'),
            details: 'User data anonymized per GDPR request',
          },
        },
        { session }
      );
      deletionResult.retainedForCompliance.auditLogs = true;

      // Anonymize abuse reports
      await AbuseReport.updateMany(
        { $or: [{ reporterId: userObjectId }, { reportedUserId: userObjectId }] },
        {
          $set: {
            reporterId: new mongoose.Types.ObjectId('000000000000000000000000'),
            reportedUserId: new mongoose.Types.ObjectId('000000000000000000000000'),
          },
        },
        { session }
      );

      // Finally, delete the user account
      await User.deleteOne({ _id: userObjectId }).session(session);
      deletionResult.itemsDeleted.user = true;

      await session.commitTransaction();
      logger.info(`Data deletion completed for user ${userId}`);

      return deletionResult;
    } catch (error) {
      await session.abortTransaction();
      logger.error(`Data deletion failed for user ${userId}:`, error);
      throw error;
    } finally {
      session.endSession();
    }
  }

  /**
   * Anonymize user data (alternative to deletion)
   */
  async anonymizeUserData(userId: string): Promise<void> {
    const session = await mongoose.startSession();
    session.startTransaction();

    try {
      logger.info(`Starting data anonymization for user ${userId}`);

      const userObjectId = new mongoose.Types.ObjectId(userId);

      // Anonymize user account
      await User.findByIdAndUpdate(
        userObjectId,
        {
          $set: {
            email: `anonymized_${userId}@deleted.local`,
            firstName: 'Anonymized',
            lastName: 'User',
            passwordHash: 'anonymized',
            isActive: false,
            'location.city': 'Anonymized',
            'location.state': 'Anonymized',
            'location.country': 'Anonymized',
            'location.coordinates': [0, 0],
          },
          $unset: {
            googleId: '',
            deviceTokens: '',
          },
        },
        { session }
      );

      // Anonymize profiles
      await DonorProfile.findOneAndUpdate(
        { userId: userObjectId },
        {
          $set: {
            isAvailable: false,
            trustScore: 0,
          },
          $unset: {
            medicalClearance: '',
            preferences: '',
          },
        },
        { session }
      );

      await session.commitTransaction();
      logger.info(`Data anonymization completed for user ${userId}`);
    } catch (error) {
      await session.abortTransaction();
      logger.error(`Data anonymization failed for user ${userId}:`, error);
      throw error;
    } finally {
      session.endSession();
    }
  }

  /**
   * Record user consent for data processing
   */
  async recordConsent(
    userId: string,
    consentType: ConsentRecord['consentType'],
    granted: boolean,
    ipAddress: string,
    userAgent: string
  ): Promise<void> {
    try {
      const { User } = await import('../models/User');
      const user = await User.findById(userId);

      if (!user) {
        throw new AppError('User not found', 404);
      }

      // Store consent in audit log
      await AdminAuditLog.create({
        action: granted ? 'consent_granted' : 'consent_withdrawn',
        adminId: new mongoose.Types.ObjectId(userId),
        targetUserId: new mongoose.Types.ObjectId(userId),
        details: `User ${granted ? 'granted' : 'withdrew'} consent for ${consentType}`,
        metadata: {
          consentType,
          ipAddress,
          userAgent,
          timestamp: new Date(),
        },
      });

      logger.info(
        `Consent ${granted ? 'granted' : 'withdrawn'} for user ${userId}, type: ${consentType}`
      );
    } catch (error) {
      logger.error(`Failed to record consent for user ${userId}:`, error);
      throw error;
    }
  }

  /**
   * Get user's consent history
   */
  async getConsentHistory(userId: string): Promise<any[]> {
    try {
      const userObjectId = new mongoose.Types.ObjectId(userId);

      const consentLogs = await AdminAuditLog.find({
        targetUserId: userObjectId,
        action: { $in: ['consent_granted', 'consent_withdrawn'] },
      })
        .sort({ timestamp: -1 })
        .lean();

      return consentLogs;
    } catch (error) {
      logger.error(`Failed to get consent history for user ${userId}:`, error);
      throw error;
    }
  }

  /**
   * Log data access for audit trail
   */
  private async logDataAccess(
    userId: string,
    accessType: string,
    details: string
  ): Promise<void> {
    try {
      await AdminAuditLog.create({
        action: accessType,
        adminId: new mongoose.Types.ObjectId(userId),
        targetUserId: new mongoose.Types.ObjectId(userId),
        details,
        metadata: {
          timestamp: new Date(),
          automated: false,
        },
      });
    } catch (error) {
      logger.error(`Failed to log data access for user ${userId}:`, error);
      // Don't throw - logging failure shouldn't block the operation
    }
  }

  /**
   * Sanitize data for export (remove internal fields)
   */
  private sanitizeForExport(data: any): any {
    const sanitized = { ...data };
    delete sanitized.__v;
    delete sanitized.passwordHash;
    delete sanitized.encryptionKey;
    return sanitized;
  }

  /**
   * Generate compliance report
   */
  async generateComplianceReport(startDate: Date, endDate: Date): Promise<any> {
    try {
      const [
        dataExports,
        dataDeletions,
        consentChanges,
        activeUsers,
        totalUsers,
      ] = await Promise.all([
        AdminAuditLog.countDocuments({
          action: 'data_export',
          timestamp: { $gte: startDate, $lte: endDate },
        }),
        AdminAuditLog.countDocuments({
          action: 'data_deletion',
          timestamp: { $gte: startDate, $lte: endDate },
        }),
        AdminAuditLog.countDocuments({
          action: { $in: ['consent_granted', 'consent_withdrawn'] },
          timestamp: { $gte: startDate, $lte: endDate },
        }),
        User.countDocuments({ isActive: true }),
        User.countDocuments(),
      ]);

      return {
        reportPeriod: {
          startDate,
          endDate,
        },
        gdprRequests: {
          dataExports,
          dataDeletions,
          consentChanges,
        },
        userStatistics: {
          activeUsers,
          totalUsers,
          inactiveUsers: totalUsers - activeUsers,
        },
        generatedAt: new Date(),
      };
    } catch (error) {
      logger.error('Failed to generate compliance report:', error);
      throw error;
    }
  }
}

export const gdprComplianceService = new GDPRComplianceService();
