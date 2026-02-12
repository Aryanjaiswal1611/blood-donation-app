import { User } from '../models/User';
import { DonorProfile } from '../models/DonorProfile';
import { SeekerProfile } from '../models/SeekerProfile';
import { BloodRequest } from '../models/BloodRequest';
import { ChatRoom } from '../models/ChatRoom';
import { AdminAuditLog, IAdminAuditLog } from '../models/AdminAuditLog';
import { AbuseReport } from '../models/AbuseReport';
import { AppError } from '../utils/AppError';
import mongoose from 'mongoose';

export interface DashboardStats {
  users: {
    total: number;
    donors: number;
    seekers: number;
    admins: number;
    verified: number;
    active: number;
    newThisMonth: number;
  };
  requests: {
    total: number;
    active: number;
    fulfilled: number;
    cancelled: number;
    emergency: number;
  };
  donations: {
    totalCompleted: number;
    thisMonth: number;
    successRate: number;
  };
  chat: {
    activeRooms: number;
    totalMessages: number;
    averageResponseTime: number;
  };
  system: {
    uptime: number;
    databaseStatus: string;
    lastBackup: Date | null;
  };
}

export interface UserFilters {
  role?: string;
  isVerified?: boolean;
  isActive?: boolean;
  search?: string;
}

export interface PaginationParams {
  page: number;
  limit: number;
  filters?: UserFilters;
}

export interface ReportFilters {
  status?: string;
  type?: string;
}

export interface AuditLogFilters {
  adminId?: string;
  action?: string;
  startDate?: Date;
  endDate?: Date;
}

export class AdminService {
  /**
   * Get comprehensive dashboard statistics
   * Requirement 6.1: Display user statistics, active requests, and system health metrics
   */
  async getDashboardStats(): Promise<DashboardStats> {
    const now = new Date();
    const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);

    // User statistics
    const [
      totalUsers,
      donorCount,
      seekerCount,
      adminCount,
      verifiedCount,
      activeCount,
      newUsersThisMonth,
    ] = await Promise.all([
      User.countDocuments(),
      User.countDocuments({ role: 'donor' }),
      User.countDocuments({ role: 'seeker' }),
      User.countDocuments({ role: 'admin' }),
      User.countDocuments({ isVerified: true }),
      User.countDocuments({ isActive: true }),
      User.countDocuments({ createdAt: { $gte: startOfMonth } }),
    ]);

    // Request statistics
    const [
      totalRequests,
      activeRequests,
      fulfilledRequests,
      cancelledRequests,
      emergencyRequests,
    ] = await Promise.all([
      BloodRequest.countDocuments(),
      BloodRequest.countDocuments({ status: 'active' }),
      BloodRequest.countDocuments({ status: 'fulfilled' }),
      BloodRequest.countDocuments({ status: 'cancelled' }),
      BloodRequest.countDocuments({ urgencyLevel: 'emergency' }),
    ]);

    // Donation statistics
    const donorProfiles = await DonorProfile.find();
    const totalDonations = donorProfiles.reduce(
      (sum, profile) => sum + profile.donationCount,
      0
    );

    const donationsThisMonth = await DonorProfile.aggregate([
      {
        $match: {
          lastDonationDate: { $gte: startOfMonth },
        },
      },
      {
        $count: 'count',
      },
    ]);

    const successRate =
      totalRequests > 0 ? (fulfilledRequests / totalRequests) * 100 : 0;

    // Chat statistics
    const [activeRooms, totalMessages] = await Promise.all([
      ChatRoom.countDocuments({ status: 'active' }),
      ChatRoom.aggregate([
        {
          $lookup: {
            from: 'messages',
            localField: '_id',
            foreignField: 'roomId',
            as: 'messages',
          },
        },
        {
          $project: {
            messageCount: { $size: '$messages' },
          },
        },
        {
          $group: {
            _id: null,
            total: { $sum: '$messageCount' },
          },
        },
      ]),
    ]);

    // System health
    const uptime = process.uptime();
    const databaseStatus =
      mongoose.connection.readyState === 1 ? 'connected' : 'disconnected';

    return {
      users: {
        total: totalUsers,
        donors: donorCount,
        seekers: seekerCount,
        admins: adminCount,
        verified: verifiedCount,
        active: activeCount,
        newThisMonth: newUsersThisMonth,
      },
      requests: {
        total: totalRequests,
        active: activeRequests,
        fulfilled: fulfilledRequests,
        cancelled: cancelledRequests,
        emergency: emergencyRequests,
      },
      donations: {
        totalCompleted: totalDonations,
        thisMonth: donationsThisMonth[0]?.count || 0,
        successRate: Math.round(successRate * 100) / 100,
      },
      chat: {
        activeRooms,
        totalMessages: totalMessages[0]?.total || 0,
        averageResponseTime: 0, // TODO: Implement response time tracking
      },
      system: {
        uptime: Math.round(uptime),
        databaseStatus,
        lastBackup: null, // TODO: Implement backup tracking
      },
    };
  }

  /**
   * Get paginated list of users with filtering
   */
  async getUsers(params: PaginationParams & { filters?: UserFilters }) {
    const { page, limit, filters = {} } = params;
    const skip = (page - 1) * limit;

    // Build query
    const query: any = {};

    if (filters.role) {
      query.role = filters.role;
    }

    if (filters.isVerified !== undefined) {
      query.isVerified = filters.isVerified;
    }

    if (filters.isActive !== undefined) {
      query.isActive = filters.isActive;
    }

    if (filters.search) {
      query.$or = [
        { email: { $regex: filters.search, $options: 'i' } },
        { firstName: { $regex: filters.search, $options: 'i' } },
        { lastName: { $regex: filters.search, $options: 'i' } },
      ];
    }

    const [users, total] = await Promise.all([
      User.find(query)
        .select('-passwordHash')
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .lean(),
      User.countDocuments(query),
    ]);

    return {
      users,
      pagination: {
        page,
        limit,
        total,
        pages: Math.ceil(total / limit),
      },
    };
  }

  /**
   * Get detailed user information by ID
   */
  async getUserById(userId: string) {
    const user = await User.findById(userId).select('-passwordHash').lean();

    if (!user) {
      throw new AppError('User not found', 404);
    }

    // Get additional profile information based on role
    let profile = null;
    if (user.role === 'donor') {
      profile = await DonorProfile.findOne({ userId }).lean();
    } else if (user.role === 'seeker') {
      profile = await SeekerProfile.findOne({ userId }).lean();
    }

    return {
      ...user,
      profile,
    };
  }

  /**
   * Verify a user profile and update trust score
   * Requirement 6.3: Update verification status and increase trust score
   */
  async verifyUser(userId: string, adminId: string, reason?: string) {
    const user = await User.findById(userId);

    if (!user) {
      throw new AppError('User not found', 404);
    }

    if (user.isVerified) {
      throw new AppError('User is already verified', 400);
    }

    // Update user verification status
    user.isVerified = true;
    await user.save();

    // If user is a donor, increase trust score
    if (user.role === 'donor') {
      const donorProfile = await DonorProfile.findOne({ userId });
      if (donorProfile) {
        donorProfile.trustScore = Math.min(100, donorProfile.trustScore + 15);
        await donorProfile.save();
      }
    }

    // Log admin action
    await this.logAdminAction({
      adminId,
      action: 'verify_user',
      targetUserId: userId,
      reason: reason || 'User profile verified by admin',
      metadata: {
        previousVerificationStatus: false,
        newVerificationStatus: true,
      },
    });

    return {
      user: user.toJSON(),
      message: 'User verified successfully',
    };
  }
  /**
   * Bulk verify multiple users
   * Requirement 6.3: Implement bulk verification operations
   */
  async bulkVerifyUsers(userIds: string[], adminId: string, reason?: string) {
    const results = {
      successful: [] as string[],
      failed: [] as { userId: string; error: string }[],
      totalProcessed: 0,
    };

    for (const userId of userIds) {
      try {
        await this.verifyUser(
          userId,
          adminId,
          reason || 'Bulk verification by admin'
        );
        results.successful.push(userId);
      } catch (error) {
        results.failed.push({
          userId,
          error: error instanceof Error ? error.message : 'Unknown error',
        });
      }
      results.totalProcessed++;
    }

    // Log bulk operation
    await this.logAdminAction({
      adminId,
      action: 'bulk_operation',
      reason: reason || 'Bulk user verification',
      metadata: {
        operation: 'bulk_verify',
        totalUsers: userIds.length,
        successful: results.successful.length,
        failed: results.failed.length,
        userIds,
      },
    });

    return results;
  }

  /**
   * Bulk unverify multiple users
   */
  async bulkUnverifyUsers(userIds: string[], adminId: string, reason?: string) {
    const results = {
      successful: [] as string[],
      failed: [] as { userId: string; error: string }[],
      totalProcessed: 0,
    };

    for (const userId of userIds) {
      try {
        await this.unverifyUser(
          userId,
          adminId,
          reason || 'Bulk unverification by admin'
        );
        results.successful.push(userId);
      } catch (error) {
        results.failed.push({
          userId,
          error: error instanceof Error ? error.message : 'Unknown error',
        });
      }
      results.totalProcessed++;
    }

    // Log bulk operation
    await this.logAdminAction({
      adminId,
      action: 'bulk_operation',
      reason: reason || 'Bulk user unverification',
      metadata: {
        operation: 'bulk_unverify',
        totalUsers: userIds.length,
        successful: results.successful.length,
        failed: results.failed.length,
        userIds,
      },
    });

    return results;
  }

  /**
   * Bulk activate multiple users
   */
  async bulkActivateUsers(userIds: string[], adminId: string, reason?: string) {
    const results = {
      successful: [] as string[],
      failed: [] as { userId: string; error: string }[],
      totalProcessed: 0,
    };

    for (const userId of userIds) {
      try {
        await this.activateUser(
          userId,
          adminId,
          reason || 'Bulk activation by admin'
        );
        results.successful.push(userId);
      } catch (error) {
        results.failed.push({
          userId,
          error: error instanceof Error ? error.message : 'Unknown error',
        });
      }
      results.totalProcessed++;
    }

    // Log bulk operation
    await this.logAdminAction({
      adminId,
      action: 'bulk_operation',
      reason: reason || 'Bulk user activation',
      metadata: {
        operation: 'bulk_activate',
        totalUsers: userIds.length,
        successful: results.successful.length,
        failed: results.failed.length,
        userIds,
      },
    });

    return results;
  }

  /**
   * Bulk deactivate multiple users
   */
  async bulkDeactivateUsers(
    userIds: string[],
    adminId: string,
    reason?: string
  ) {
    const results = {
      successful: [] as string[],
      failed: [] as { userId: string; error: string }[],
      totalProcessed: 0,
    };

    for (const userId of userIds) {
      try {
        await this.deactivateUser(
          userId,
          adminId,
          reason || 'Bulk deactivation by admin'
        );
        results.successful.push(userId);
      } catch (error) {
        results.failed.push({
          userId,
          error: error instanceof Error ? error.message : 'Unknown error',
        });
      }
      results.totalProcessed++;
    }

    // Log bulk operation
    await this.logAdminAction({
      adminId,
      action: 'bulk_operation',
      reason: reason || 'Bulk user deactivation',
      metadata: {
        operation: 'bulk_deactivate',
        totalUsers: userIds.length,
        successful: results.successful.length,
        failed: results.failed.length,
        userIds,
      },
    });

    return results;
  }

  /**
   * Get verification statistics
   * Requirement 6.3: Verification status management
   */
  async getVerificationStats() {
    const [
      totalUsers,
      verifiedUsers,
      unverifiedUsers,
      verifiedDonors,
      verifiedSeekers,
      recentVerifications,
    ] = await Promise.all([
      User.countDocuments(),
      User.countDocuments({ isVerified: true }),
      User.countDocuments({ isVerified: false }),
      User.countDocuments({ role: 'donor', isVerified: true }),
      User.countDocuments({ role: 'seeker', isVerified: true }),
      AdminAuditLog.countDocuments({
        action: { $in: ['verify_user', 'unverify_user'] },
        timestamp: { $gte: new Date(Date.now() - 7 * 24 * 60 * 60 * 1000) }, // Last 7 days
      }),
    ]);

    const verificationRate =
      totalUsers > 0 ? (verifiedUsers / totalUsers) * 100 : 0;

    return {
      total: totalUsers,
      verified: verifiedUsers,
      unverified: unverifiedUsers,
      verificationRate: Math.round(verificationRate * 100) / 100,
      byRole: {
        donors: verifiedDonors,
        seekers: verifiedSeekers,
      },
      recentActivity: recentVerifications,
    };
  }

  /**
   * Remove verification from a user profile
   */
  async unverifyUser(userId: string, adminId: string, reason?: string) {
    const user = await User.findById(userId);

    if (!user) {
      throw new AppError('User not found', 404);
    }

    if (!user.isVerified) {
      throw new AppError('User is not verified', 400);
    }

    // Update user verification status
    user.isVerified = false;
    await user.save();

    // If user is a donor, decrease trust score
    if (user.role === 'donor') {
      const donorProfile = await DonorProfile.findOne({ userId });
      if (donorProfile) {
        donorProfile.trustScore = Math.max(0, donorProfile.trustScore - 15);
        await donorProfile.save();
      }
    }

    // Log admin action
    await this.logAdminAction({
      adminId,
      action: 'unverify_user',
      targetUserId: userId,
      reason: reason || 'User verification removed by admin',
      metadata: {
        previousVerificationStatus: true,
        newVerificationStatus: false,
      },
    });

    return {
      user: user.toJSON(),
      message: 'User verification removed successfully',
    };
  }

  /**
   * Activate a user account
   */
  async activateUser(userId: string, adminId: string, reason?: string) {
    const user = await User.findById(userId);

    if (!user) {
      throw new AppError('User not found', 404);
    }

    if (user.isActive) {
      throw new AppError('User is already active', 400);
    }

    user.isActive = true;
    await user.save();

    // Log admin action
    await this.logAdminAction({
      adminId,
      action: 'activate_user',
      targetUserId: userId,
      reason: reason || 'User account activated by admin',
      metadata: {
        previousActiveStatus: false,
        newActiveStatus: true,
      },
    });

    return {
      user: user.toJSON(),
      message: 'User activated successfully',
    };
  }

  /**
   * Deactivate a user account
   */
  async deactivateUser(userId: string, adminId: string, reason?: string) {
    const user = await User.findById(userId);

    if (!user) {
      throw new AppError('User not found', 404);
    }

    if (!user.isActive) {
      throw new AppError('User is already inactive', 400);
    }

    // Prevent deactivating admin accounts
    if (user.role === 'admin') {
      throw new AppError('Cannot deactivate admin accounts', 403);
    }

    user.isActive = false;
    await user.save();

    // Log admin action
    await this.logAdminAction({
      adminId,
      action: 'deactivate_user',
      targetUserId: userId,
      reason: reason || 'User account deactivated by admin',
      metadata: {
        previousActiveStatus: true,
        newActiveStatus: false,
      },
    });

    return {
      user: user.toJSON(),
      message: 'User deactivated successfully',
    };
  }

  /**
   * Get abuse reports with pagination and filtering
   */
  async getReports(params: PaginationParams & { filters?: ReportFilters }) {
    const { page, limit, filters = {} } = params;
    const skip = (page - 1) * limit;

    // Build query
    const query: any = {};

    if (filters.status) {
      query.status = filters.status;
    }

    if (filters.type) {
      query.type = filters.type;
    }

    const [reports, total] = await Promise.all([
      AbuseReport.find(query)
        .populate('reporterId', 'firstName lastName email')
        .populate('reportedUserId', 'firstName lastName email role')
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .lean(),
      AbuseReport.countDocuments(query),
    ]);

    return {
      reports,
      pagination: {
        page,
        limit,
        total,
        pages: Math.ceil(total / limit),
      },
    };
  }

  /**
   * Handle an abuse report
   * Requirement 6.2: Create tickets and notify administrators
   */
  async handleReport(
    reportId: string,
    data: {
      action: 'dismiss' | 'warn' | 'suspend' | 'ban';
      reason: string;
      notes?: string;
      adminId: string;
    }
  ) {
    const report = await AbuseReport.findById(reportId);

    if (!report) {
      throw new AppError('Report not found', 404);
    }

    if (report.status !== 'pending') {
      throw new AppError('Report has already been handled', 400);
    }

    // Update report status
    report.status = 'resolved';
    report.resolvedBy = new mongoose.Types.ObjectId(data.adminId);
    report.resolvedAt = new Date();
    report.resolution = {
      action: data.action,
      reason: data.reason,
      ...(data.notes && { notes: data.notes }),
    };
    await report.save();

    // Take action on reported user
    if (data.action === 'suspend' || data.action === 'ban') {
      await this.deactivateUser(
        report.reportedUserId.toString(),
        data.adminId,
        `${data.action} due to abuse report: ${data.reason}`
      );
    }

    // Log admin action
    await this.logAdminAction({
      adminId: data.adminId,
      action: 'handle_report',
      targetUserId: report.reportedUserId.toString(),
      reason: data.reason,
      metadata: {
        reportId,
        reportType: report.type,
        action: data.action,
        notes: data.notes,
      },
    });

    return {
      report: report.toJSON(),
      message: 'Report handled successfully',
    };
  }

  /**
   * Get audit logs with pagination and filtering
   * Requirement 6.6: Log all admin actions with timestamps and reasons
   */
  async getAuditLogs(params: PaginationParams & { filters?: AuditLogFilters }) {
    const { page, limit, filters = {} } = params;
    const skip = (page - 1) * limit;

    // Build query
    const query: any = {};

    if (filters.adminId) {
      query.adminId = filters.adminId;
    }

    if (filters.action) {
      query.action = filters.action;
    }

    if (filters.startDate || filters.endDate) {
      query.timestamp = {};
      if (filters.startDate) {
        query.timestamp.$gte = filters.startDate;
      }
      if (filters.endDate) {
        query.timestamp.$lte = filters.endDate;
      }
    }

    const [logs, total] = await Promise.all([
      AdminAuditLog.find(query)
        .populate('adminId', 'firstName lastName email')
        .populate('targetUserId', 'firstName lastName email role')
        .sort({ timestamp: -1 })
        .skip(skip)
        .limit(limit)
        .lean(),
      AdminAuditLog.countDocuments(query),
    ]);

    return {
      logs,
      pagination: {
        page,
        limit,
        total,
        pages: Math.ceil(total / limit),
      },
    };
  }

  /**
   * Log an admin action
   * Requirement 6.6: Log all actions with timestamps and reasons
   */
  private async logAdminAction(data: {
    adminId: string;
    action: string;
    targetUserId?: string;
    reason: string;
    metadata?: any;
  }): Promise<IAdminAuditLog> {
    const auditLog = new AdminAuditLog({
      adminId: data.adminId,
      action: data.action,
      targetUserId: data.targetUserId,
      reason: data.reason,
      metadata: data.metadata,
      timestamp: new Date(),
    });

    await auditLog.save();
    return auditLog;
  }

  /**
   * Get system health metrics
   */
  async getSystemHealth() {
    const uptime = process.uptime();
    const memoryUsage = process.memoryUsage();
    const databaseStatus =
      mongoose.connection.readyState === 1 ? 'connected' : 'disconnected';

    // Get database statistics
    const dbStats = await mongoose.connection.db?.stats();

    return {
      server: {
        uptime: Math.round(uptime),
        memory: {
          heapUsed: Math.round(memoryUsage.heapUsed / 1024 / 1024), // MB
          heapTotal: Math.round(memoryUsage.heapTotal / 1024 / 1024), // MB
          external: Math.round(memoryUsage.external / 1024 / 1024), // MB
        },
        nodeVersion: process.version,
        platform: process.platform,
      },
      database: {
        status: databaseStatus,
        collections: dbStats?.collections || 0,
        dataSize: dbStats?.dataSize
          ? Math.round(dbStats.dataSize / 1024 / 1024)
          : 0, // MB
        indexSize: dbStats?.indexSize
          ? Math.round(dbStats.indexSize / 1024 / 1024)
          : 0, // MB
      },
      timestamp: new Date(),
    };
  }
}

export const adminService = new AdminService();
