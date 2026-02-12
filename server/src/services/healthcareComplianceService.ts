import { logger } from '../config/logger';
import { AdminAuditLog } from '../models/AdminAuditLog';
import { User } from '../models/User';
import { DonorProfile } from '../models/DonorProfile';
import { BloodRequest } from '../models/BloodRequest';
import { Message } from '../models/Message';
import mongoose from 'mongoose';

export interface HIPAAComplianceCheck {
  compliant: boolean;
  issues: string[];
  recommendations: string[];
  checkedAt: Date;
}

export interface AuditTrailEntry {
  timestamp: Date;
  userId: string;
  action: string;
  resourceType: string;
  resourceId: string;
  ipAddress?: string;
  userAgent?: string;
  result: 'success' | 'failure';
  details?: string;
}

export interface ComplianceMetrics {
  period: {
    startDate: Date;
    endDate: Date;
  };
  dataAccess: {
    totalAccesses: number;
    unauthorizedAttempts: number;
    dataExports: number;
  };
  security: {
    encryptedMessages: number;
    securityIncidents: number;
    suspiciousActivities: number;
  };
  userManagement: {
    newUsers: number;
    deletedAccounts: number;
    verifiedProfiles: number;
  };
}

class HealthcareComplianceService {
  /**
   * Perform HIPAA compliance check
   */
  async performHIPAAComplianceCheck(): Promise<HIPAAComplianceCheck> {
    const issues: string[] = [];
    const recommendations: string[] = [];

    try {
      // Check 1: Verify encryption is enabled
      const unencryptedMessages = await Message.countDocuments({
        encryptedContent: { $exists: false },
      });

      if (unencryptedMessages > 0) {
        issues.push(`Found ${unencryptedMessages} unencrypted messages`);
        recommendations.push('Ensure all messages are encrypted before storage');
      }

      // Check 2: Verify audit logging is active
      const recentAuditLogs = await AdminAuditLog.countDocuments({
        timestamp: { $gte: new Date(Date.now() - 24 * 60 * 60 * 1000) },
      });

      if (recentAuditLogs === 0) {
        issues.push('No audit logs found in the last 24 hours');
        recommendations.push('Verify audit logging system is functioning');
      }

      // Check 3: Verify user access controls
      const unverifiedAdmins = await User.countDocuments({
        role: 'admin',
        isVerified: false,
      });

      if (unverifiedAdmins > 0) {
        issues.push(`Found ${unverifiedAdmins} unverified admin accounts`);
        recommendations.push('Verify all admin accounts before granting access');
      }

      // Check 4: Check for inactive accounts with sensitive data
      const inactiveUsersWithData = await User.countDocuments({
        isActive: false,
        updatedAt: { $lt: new Date(Date.now() - 730 * 24 * 60 * 60 * 1000) }, // 2 years
      });

      if (inactiveUsersWithData > 0) {
        recommendations.push(
          `Consider reviewing ${inactiveUsersWithData} inactive accounts older than 2 years`
        );
      }

      // Check 5: Verify data retention policies
      const oldMessages = await Message.countDocuments({
        timestamp: { $lt: new Date(Date.now() - 365 * 24 * 60 * 60 * 1000) }, // 1 year
      });

      if (oldMessages > 100) {
        recommendations.push(
          `Consider archiving or deleting ${oldMessages} messages older than 1 year`
        );
      }

      const compliant = issues.length === 0;

      logger.info(
        `HIPAA compliance check completed: ${compliant ? 'COMPLIANT' : 'ISSUES FOUND'}`
      );

      return {
        compliant,
        issues,
        recommendations,
        checkedAt: new Date(),
      };
    } catch (error) {
      logger.error('HIPAA compliance check failed:', error);
      throw error;
    }
  }

  /**
   * Log access to protected health information (PHI)
   */
  async logPHIAccess(
    userId: string,
    action: string,
    resourceType: 'user' | 'donor_profile' | 'blood_request' | 'message',
    resourceId: string,
    ipAddress?: string,
    userAgent?: string,
    result: 'success' | 'failure' = 'success',
    details?: string
  ): Promise<void> {
    try {
      await AdminAuditLog.create({
        action: `phi_access_${action}`,
        adminId: new mongoose.Types.ObjectId(userId),
        targetUserId: new mongoose.Types.ObjectId(resourceId),
        details: details || `Accessed ${resourceType} ${resourceId}`,
        metadata: {
          resourceType,
          resourceId,
          ipAddress,
          userAgent,
          result,
          timestamp: new Date(),
        },
      });

      logger.info(
        `PHI access logged: User ${userId} ${action} ${resourceType} ${resourceId}`
      );
    } catch (error) {
      logger.error('Failed to log PHI access:', error);
      // Don't throw - logging failure shouldn't block operations
    }
  }

  /**
   * Get audit trail for a specific user or resource
   */
  async getAuditTrail(
    filters: {
      userId?: string;
      resourceId?: string;
      startDate?: Date;
      endDate?: Date;
      action?: string;
    },
    limit: number = 100
  ): Promise<AuditTrailEntry[]> {
    try {
      const query: any = {};

      if (filters.userId) {
        query.$or = [
          { adminId: new mongoose.Types.ObjectId(filters.userId) },
          { targetUserId: new mongoose.Types.ObjectId(filters.userId) },
        ];
      }

      if (filters.startDate || filters.endDate) {
        query.timestamp = {};
        if (filters.startDate) query.timestamp.$gte = filters.startDate;
        if (filters.endDate) query.timestamp.$lte = filters.endDate;
      }

      if (filters.action) {
        query.action = new RegExp(filters.action, 'i');
      }

      const auditLogs = await AdminAuditLog.find(query)
        .sort({ timestamp: -1 })
        .limit(limit)
        .lean();

      return auditLogs.map((log) => ({
        timestamp: log.timestamp,
        userId: log.adminId.toString(),
        action: log.action,
        resourceType: log.metadata?.resourceType || 'unknown',
        resourceId: log.targetUserId?.toString() || 'unknown',
        ipAddress: log.metadata?.ipAddress,
        userAgent: log.metadata?.userAgent,
        result: log.metadata?.result || 'success',
        details: log.details,
      }));
    } catch (error) {
      logger.error('Failed to get audit trail:', error);
      throw error;
    }
  }

  /**
   * Generate compliance metrics report
   */
  async generateComplianceMetrics(
    startDate: Date,
    endDate: Date
  ): Promise<ComplianceMetrics> {
    try {
      const [
        totalAccesses,
        unauthorizedAttempts,
        dataExports,
        encryptedMessages,
        securityIncidents,
        suspiciousActivities,
        newUsers,
        deletedAccounts,
        verifiedProfiles,
      ] = await Promise.all([
        AdminAuditLog.countDocuments({
          action: { $regex: /^phi_access/ },
          timestamp: { $gte: startDate, $lte: endDate },
        }),
        AdminAuditLog.countDocuments({
          action: { $regex: /^phi_access/ },
          'metadata.result': 'failure',
          timestamp: { $gte: startDate, $lte: endDate },
        }),
        AdminAuditLog.countDocuments({
          action: 'data_export',
          timestamp: { $gte: startDate, $lte: endDate },
        }),
        Message.countDocuments({
          timestamp: { $gte: startDate, $lte: endDate },
          encryptedContent: { $exists: true },
        }),
        AdminAuditLog.countDocuments({
          action: { $regex: /security_incident/ },
          timestamp: { $gte: startDate, $lte: endDate },
        }),
        AdminAuditLog.countDocuments({
          action: 'suspicious_activity_detected',
          timestamp: { $gte: startDate, $lte: endDate },
        }),
        User.countDocuments({
          createdAt: { $gte: startDate, $lte: endDate },
        }),
        AdminAuditLog.countDocuments({
          action: 'data_deletion',
          timestamp: { $gte: startDate, $lte: endDate },
        }),
        DonorProfile.countDocuments({
          updatedAt: { $gte: startDate, $lte: endDate },
          'medicalClearance.isCleared': true,
        }),
      ]);

      return {
        period: {
          startDate,
          endDate,
        },
        dataAccess: {
          totalAccesses,
          unauthorizedAttempts,
          dataExports,
        },
        security: {
          encryptedMessages,
          securityIncidents,
          suspiciousActivities,
        },
        userManagement: {
          newUsers,
          deletedAccounts,
          verifiedProfiles,
        },
      };
    } catch (error) {
      logger.error('Failed to generate compliance metrics:', error);
      throw error;
    }
  }

  /**
   * Verify data encryption compliance
   */
  async verifyEncryptionCompliance(): Promise<{
    compliant: boolean;
    details: {
      messagesEncrypted: number;
      messagesUnencrypted: number;
      encryptionRate: number;
    };
  }> {
    try {
      const [totalMessages, encryptedMessages] = await Promise.all([
        Message.countDocuments(),
        Message.countDocuments({ encryptedContent: { $exists: true } }),
      ]);

      const unencryptedMessages = totalMessages - encryptedMessages;
      const encryptionRate =
        totalMessages > 0 ? (encryptedMessages / totalMessages) * 100 : 100;

      return {
        compliant: encryptionRate >= 99.9, // Allow 0.1% margin for edge cases
        details: {
          messagesEncrypted: encryptedMessages,
          messagesUnencrypted: unencryptedMessages,
          encryptionRate: Math.round(encryptionRate * 100) / 100,
        },
      };
    } catch (error) {
      logger.error('Failed to verify encryption compliance:', error);
      throw error;
    }
  }

  /**
   * Check for data breaches or unauthorized access
   */
  async checkForSecurityBreaches(
    lookbackDays: number = 7
  ): Promise<{
    breachesDetected: boolean;
    incidents: any[];
  }> {
    try {
      const startDate = new Date(Date.now() - lookbackDays * 24 * 60 * 60 * 1000);

      const incidents = await AdminAuditLog.find({
        timestamp: { $gte: startDate },
        $or: [
          { action: { $regex: /security_incident/ } },
          { action: { $regex: /unauthorized_access/ } },
          { action: 'suspicious_activity_detected' },
          { 'metadata.result': 'failure' },
        ],
      })
        .sort({ timestamp: -1 })
        .limit(100)
        .lean();

      return {
        breachesDetected: incidents.length > 0,
        incidents: incidents.map((incident) => ({
          timestamp: incident.timestamp,
          action: incident.action,
          userId: incident.adminId?.toString(),
          details: incident.details,
          severity: this.calculateIncidentSeverity(incident.action),
        })),
      };
    } catch (error) {
      logger.error('Failed to check for security breaches:', error);
      throw error;
    }
  }

  /**
   * Calculate incident severity
   */
  private calculateIncidentSeverity(action: string): 'low' | 'medium' | 'high' | 'critical' {
    if (action.includes('unauthorized_access') || action.includes('data_breach')) {
      return 'critical';
    }
    if (action.includes('security_incident')) {
      return 'high';
    }
    if (action.includes('suspicious_activity')) {
      return 'medium';
    }
    return 'low';
  }

  /**
   * Generate comprehensive compliance report
   */
  async generateComprehensiveReport(
    startDate: Date,
    endDate: Date
  ): Promise<any> {
    try {
      const [
        hipaaCheck,
        metrics,
        encryptionCompliance,
        securityBreaches,
      ] = await Promise.all([
        this.performHIPAAComplianceCheck(),
        this.generateComplianceMetrics(startDate, endDate),
        this.verifyEncryptionCompliance(),
        this.checkForSecurityBreaches(7),
      ]);

      return {
        reportPeriod: {
          startDate,
          endDate,
          generatedAt: new Date(),
        },
        hipaaCompliance: hipaaCheck,
        metrics,
        encryptionCompliance,
        securityBreaches,
        overallStatus: this.calculateOverallStatus(
          hipaaCheck,
          encryptionCompliance,
          securityBreaches
        ),
      };
    } catch (error) {
      logger.error('Failed to generate comprehensive compliance report:', error);
      throw error;
    }
  }

  /**
   * Calculate overall compliance status
   */
  private calculateOverallStatus(
    hipaaCheck: HIPAAComplianceCheck,
    encryptionCompliance: any,
    securityBreaches: any
  ): 'compliant' | 'warning' | 'non-compliant' {
    if (!hipaaCheck.compliant || !encryptionCompliance.compliant) {
      return 'non-compliant';
    }

    if (securityBreaches.breachesDetected || hipaaCheck.recommendations.length > 3) {
      return 'warning';
    }

    return 'compliant';
  }
}

export const healthcareComplianceService = new HealthcareComplianceService();
