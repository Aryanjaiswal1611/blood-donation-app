import { Router, Request, Response, NextFunction } from 'express';
import { authenticate, requireAdmin } from '../middleware/auth';
import {
  adminService,
  UserFilters,
  AuditLogFilters,
} from '../services/adminService';
import { authService } from '../services/authService';
import { validate, schemas } from '../middleware/validation';
import { AppError } from '../utils/AppError';

const router = Router();

/**
 * POST /api/admin/create-admin
 * Create a new admin user (admin only)
 */
router.post(
  '/create-admin',
  authenticate,
  requireAdmin,
  validate(schemas.adminCreation),
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      if (!req.authUser) {
        throw new AppError('Admin user not found', 401);
      }

      const authResponse = await authService.createAdmin(
        req.body,
        req.authUser.userId
      );

      res.status(201).json({
        success: true,
        message: 'Admin user created successfully',
        data: {
          user: authResponse.user,
        },
      });
    } catch (error) {
      next(error);
    }
  }
);

/**
 * GET /api/admin/dashboard
 * Get admin dashboard statistics and metrics
 * Requirement 6.1: Display user statistics, active requests, and system health metrics
 */
router.get(
  '/dashboard',
  authenticate,
  requireAdmin,
  async (_req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const dashboardData = await adminService.getDashboardStats();

      res.status(200).json({
        success: true,
        message: 'Dashboard data retrieved successfully',
        data: dashboardData,
      });
    } catch (error) {
      next(error);
    }
  }
);

/**
 * GET /api/admin/users
 * Get paginated list of users with filtering options
 */
router.get(
  '/users',
  authenticate,
  requireAdmin,
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const {
        page = 1,
        limit = 20,
        role,
        isVerified,
        isActive,
        search,
      } = req.query;

      // Build clean filters object
      const cleanFilters: UserFilters = {};
      if (role) cleanFilters.role = role as string;
      if (isVerified === 'true') cleanFilters.isVerified = true;
      if (isVerified === 'false') cleanFilters.isVerified = false;
      if (isActive === 'true') cleanFilters.isActive = true;
      if (isActive === 'false') cleanFilters.isActive = false;
      if (search) cleanFilters.search = search as string;

      const users = await adminService.getUsers({
        page: parseInt(page as string),
        limit: parseInt(limit as string),
        filters: cleanFilters,
      });

      res.status(200).json({
        success: true,
        message: 'Users retrieved successfully',
        data: users,
      });
    } catch (error) {
      next(error);
    }
  }
);

/**
 * GET /api/admin/users/:id
 * Get detailed user information by ID
 */
router.get(
  '/users/:id',
  authenticate,
  requireAdmin,
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const { id } = req.params;
      const user = await adminService.getUserById(id);

      res.status(200).json({
        success: true,
        message: 'User details retrieved successfully',
        data: { user },
      });
    } catch (error) {
      next(error);
    }
  }
);

/**
 * PUT /api/admin/users/:id/verify
 * Verify a user profile and update trust score
 * Requirement 6.3: Update verification status and increase trust score
 */
router.put(
  '/users/:id/verify',
  authenticate,
  requireAdmin,
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const { id } = req.params;
      const { reason } = req.body;

      if (!req.authUser) {
        throw new AppError('Admin user not found', 401);
      }

      const result = await adminService.verifyUser(
        id,
        req.authUser.userId,
        reason
      );

      res.status(200).json({
        success: true,
        message: 'User verified successfully',
        data: result,
      });
    } catch (error) {
      next(error);
    }
  }
);

/**
 * PUT /api/admin/users/:id/unverify
 * Remove verification from a user profile
 */
router.put(
  '/users/:id/unverify',
  authenticate,
  requireAdmin,
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const { id } = req.params;
      const { reason } = req.body;

      if (!req.authUser) {
        throw new AppError('Admin user not found', 401);
      }

      const result = await adminService.unverifyUser(
        id,
        req.authUser.userId,
        reason
      );

      res.status(200).json({
        success: true,
        message: 'User verification removed successfully',
        data: result,
      });
    } catch (error) {
      next(error);
    }
  }
);

/**
 * PUT /api/admin/users/:id/activate
 * Activate a user account
 */
router.put(
  '/users/:id/activate',
  authenticate,
  requireAdmin,
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const { id } = req.params;
      const { reason } = req.body;

      if (!req.authUser) {
        throw new AppError('Admin user not found', 401);
      }

      const result = await adminService.activateUser(
        id,
        req.authUser.userId,
        reason
      );

      res.status(200).json({
        success: true,
        message: 'User activated successfully',
        data: result,
      });
    } catch (error) {
      next(error);
    }
  }
);

/**
 * PUT /api/admin/users/:id/deactivate
 * Deactivate a user account
 */
router.put(
  '/users/:id/deactivate',
  authenticate,
  requireAdmin,
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const { id } = req.params;
      const { reason } = req.body;

      if (!req.authUser) {
        throw new AppError('Admin user not found', 401);
      }

      const result = await adminService.deactivateUser(
        id,
        req.authUser.userId,
        reason
      );

      res.status(200).json({
        success: true,
        message: 'User deactivated successfully',
        data: result,
      });
    } catch (error) {
      next(error);
    }
  }
);

/**
 * GET /api/admin/reports
 * Get abuse reports and moderation tickets
 */
router.get(
  '/reports',
  authenticate,
  requireAdmin,
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const { page = 1, limit = 20, status, type } = req.query;

      const filters = {
        status: status as string,
        type: type as string,
      };

      const reports = await adminService.getReports({
        page: parseInt(page as string),
        limit: parseInt(limit as string),
        filters,
      });

      res.status(200).json({
        success: true,
        message: 'Reports retrieved successfully',
        data: reports,
      });
    } catch (error) {
      next(error);
    }
  }
);

/**
 * POST /api/admin/reports/:id/action
 * Take action on an abuse report
 * Requirement 6.2: Handle abuse reports and create admin tickets
 */
router.post(
  '/reports/:id/action',
  authenticate,
  requireAdmin,
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const { id } = req.params;
      const { action, reason, notes } = req.body;

      if (!req.authUser) {
        throw new AppError('Admin user not found', 401);
      }

      const result = await adminService.handleReport(id, {
        action,
        reason,
        notes,
        adminId: req.authUser.userId,
      });

      res.status(200).json({
        success: true,
        message: 'Report action completed successfully',
        data: result,
      });
    } catch (error) {
      next(error);
    }
  }
);

/**
 * GET /api/admin/audit-logs
 * Get audit logs for admin actions
 * Requirement 6.6: Log all admin actions with timestamps and reasons
 */
router.get(
  '/audit-logs',
  authenticate,
  requireAdmin,
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const {
        page = 1,
        limit = 50,
        adminId,
        action,
        startDate,
        endDate,
      } = req.query;

      // Build clean filters object
      const cleanFilters: AuditLogFilters = {};
      if (adminId) cleanFilters.adminId = adminId as string;
      if (action) cleanFilters.action = action as string;
      if (startDate) cleanFilters.startDate = new Date(startDate as string);
      if (endDate) cleanFilters.endDate = new Date(endDate as string);

      const auditLogs = await adminService.getAuditLogs({
        page: parseInt(page as string),
        limit: parseInt(limit as string),
        filters: cleanFilters,
      });

      res.status(200).json({
        success: true,
        message: 'Audit logs retrieved successfully',
        data: auditLogs,
      });
    } catch (error) {
      next(error);
    }
  }
);

/**
 * POST /api/admin/users/bulk-verify
 * Bulk verify multiple users
 * Requirement 6.3: Implement bulk verification operations
 */
router.post(
  '/users/bulk-verify',
  authenticate,
  requireAdmin,
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const { userIds, reason } = req.body;

      if (!Array.isArray(userIds) || userIds.length === 0) {
        throw new AppError('User IDs array is required', 400);
      }

      if (!req.authUser) {
        throw new AppError('Admin user not found', 401);
      }

      const result = await adminService.bulkVerifyUsers(
        userIds,
        req.authUser.userId,
        reason
      );

      res.status(200).json({
        success: true,
        message: `Bulk verification completed. ${result.successful.length} successful, ${result.failed.length} failed.`,
        data: result,
      });
    } catch (error) {
      next(error);
    }
  }
);

/**
 * POST /api/admin/users/bulk-unverify
 * Bulk unverify multiple users
 */
router.post(
  '/users/bulk-unverify',
  authenticate,
  requireAdmin,
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const { userIds, reason } = req.body;

      if (!Array.isArray(userIds) || userIds.length === 0) {
        throw new AppError('User IDs array is required', 400);
      }

      if (!req.authUser) {
        throw new AppError('Admin user not found', 401);
      }

      const result = await adminService.bulkUnverifyUsers(
        userIds,
        req.authUser.userId,
        reason
      );

      res.status(200).json({
        success: true,
        message: `Bulk unverification completed. ${result.successful.length} successful, ${result.failed.length} failed.`,
        data: result,
      });
    } catch (error) {
      next(error);
    }
  }
);

/**
 * POST /api/admin/users/bulk-activate
 * Bulk activate multiple users
 */
router.post(
  '/users/bulk-activate',
  authenticate,
  requireAdmin,
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const { userIds, reason } = req.body;

      if (!Array.isArray(userIds) || userIds.length === 0) {
        throw new AppError('User IDs array is required', 400);
      }

      if (!req.authUser) {
        throw new AppError('Admin user not found', 401);
      }

      const result = await adminService.bulkActivateUsers(
        userIds,
        req.authUser.userId,
        reason
      );

      res.status(200).json({
        success: true,
        message: `Bulk activation completed. ${result.successful.length} successful, ${result.failed.length} failed.`,
        data: result,
      });
    } catch (error) {
      next(error);
    }
  }
);

/**
 * POST /api/admin/users/bulk-deactivate
 * Bulk deactivate multiple users
 */
router.post(
  '/users/bulk-deactivate',
  authenticate,
  requireAdmin,
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const { userIds, reason } = req.body;

      if (!Array.isArray(userIds) || userIds.length === 0) {
        throw new AppError('User IDs array is required', 400);
      }

      if (!req.authUser) {
        throw new AppError('Admin user not found', 401);
      }

      const result = await adminService.bulkDeactivateUsers(
        userIds,
        req.authUser.userId,
        reason
      );

      res.status(200).json({
        success: true,
        message: `Bulk deactivation completed. ${result.successful.length} successful, ${result.failed.length} failed.`,
        data: result,
      });
    } catch (error) {
      next(error);
    }
  }
);

/**
 * GET /api/admin/verification-stats
 * Get verification statistics
 * Requirement 6.3: Verification status management
 */
router.get(
  '/verification-stats',
  authenticate,
  requireAdmin,
  async (_req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const stats = await adminService.getVerificationStats();

      res.status(200).json({
        success: true,
        message: 'Verification statistics retrieved successfully',
        data: stats,
      });
    } catch (error) {
      next(error);
    }
  }
);

/**
 * GET /api/admin/system-health
 * Get system health metrics and monitoring data
 */
router.get(
  '/system-health',
  authenticate,
  requireAdmin,
  async (_req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const healthData = await adminService.getSystemHealth();

      res.status(200).json({
        success: true,
        message: 'System health data retrieved successfully',
        data: healthData,
      });
    } catch (error) {
      next(error);
    }
  }
);

export default router;

/**
 * GET /api/admin/database/health
 * Get comprehensive database health metrics and performance data
 * Requirements: 9.1 (Database optimization), 9.5 (Performance monitoring)
 */
router.get(
  '/database/health',
  authenticate,
  requireAdmin,
  async (_req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const { databaseMonitoring } =
        await import('../services/databaseMonitoringService');
      const healthMetrics = await databaseMonitoring.getDatabaseHealth();

      res.status(200).json({
        success: true,
        message: 'Database health metrics retrieved successfully',
        data: healthMetrics,
      });
    } catch (error) {
      next(error);
    }
  }
);

/**
 * GET /api/admin/database/recommendations
 * Get performance optimization recommendations
 * Requirements: 9.1 (Database optimization)
 */
router.get(
  '/database/recommendations',
  authenticate,
  requireAdmin,
  async (_req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const { databaseMonitoring } =
        await import('../services/databaseMonitoringService');
      const recommendations =
        await databaseMonitoring.getPerformanceRecommendations();

      res.status(200).json({
        success: true,
        message: 'Performance recommendations retrieved successfully',
        data: { recommendations },
      });
    } catch (error) {
      next(error);
    }
  }
);

/**
 * GET /api/admin/database/slow-queries
 * Get recent slow query logs
 * Requirements: 9.3 (Search performance)
 */
router.get(
  '/database/slow-queries',
  authenticate,
  requireAdmin,
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const { limit = 20 } = req.query;
      const { databaseMonitoring } =
        await import('../services/databaseMonitoringService');
      const slowQueries = databaseMonitoring.getSlowQueries(
        parseInt(limit as string)
      );

      res.status(200).json({
        success: true,
        message: 'Slow queries retrieved successfully',
        data: {
          slowQueries,
          threshold: databaseMonitoring.getSlowQueryThreshold(),
        },
      });
    } catch (error) {
      next(error);
    }
  }
);

/**
 * POST /api/admin/database/indexes/create
 * Create or recreate all optimized indexes
 * Requirements: 9.1 (Database optimization)
 */
router.post(
  '/database/indexes/create',
  authenticate,
  requireAdmin,
  async (_req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const { createOptimizedIndexes } = await import('../config/indexes');
      const results = await createOptimizedIndexes();

      const successful = results.filter(r => r.success).length;
      const failed = results.filter(r => !r.success).length;

      res.status(200).json({
        success: true,
        message: `Index creation completed. ${successful} successful, ${failed} failed.`,
        data: { results },
      });
    } catch (error) {
      next(error);
    }
  }
);

/**
 * GET /api/admin/database/indexes/stats
 * Get index statistics for all collections
 * Requirements: 9.1 (Database optimization)
 */
router.get(
  '/database/indexes/stats',
  authenticate,
  requireAdmin,
  async (_req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const { getIndexStats } = await import('../config/indexes');
      const stats = await getIndexStats();

      res.status(200).json({
        success: true,
        message: 'Index statistics retrieved successfully',
        data: stats,
      });
    } catch (error) {
      next(error);
    }
  }
);
