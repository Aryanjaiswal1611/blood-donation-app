import express, { Request, Response, NextFunction } from 'express';
import { SecurityMonitoringService } from '../services/securityMonitoringService';
import { authenticate, requireAdmin } from '../middleware/auth';
import { AppError } from '../utils/AppError';

const router = express.Router();
const securityService = new SecurityMonitoringService();

/**
 * Get security metrics
 * Admin only - Requirement 6.4
 */
router.get(
  '/metrics',
  authenticate,
  requireAdmin,
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { startDate, endDate } = req.query;

      if (!startDate || !endDate) {
        throw new AppError('Start date and end date are required', 400);
      }

      const timeRange = {
        start: new Date(startDate as string),
        end: new Date(endDate as string),
      };

      const metrics = await securityService.getSecurityMetrics(timeRange);

      res.json({
        success: true,
        data: metrics,
      });
    } catch (error) {
      next(error);
    }
  }
);

/**
 * Generate compliance report
 * Admin only - Requirement 6.4
 */
router.get(
  '/compliance-report',
  authenticate,
  requireAdmin,
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { startDate, endDate } = req.query;

      if (!startDate || !endDate) {
        throw new AppError('Start date and end date are required', 400);
      }

      const period = {
        start: new Date(startDate as string),
        end: new Date(endDate as string),
      };

      const report = await securityService.generateComplianceReport(period);

      res.json({
        success: true,
        data: report,
      });
    } catch (error) {
      next(error);
    }
  }
);

/**
 * Get flagged incidents
 * Admin only - Requirement 6.4
 */
router.get(
  '/incidents/flagged',
  authenticate,
  requireAdmin,
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { resolved } = req.query;
      const isResolved = resolved === 'true';

      const incidents = await securityService.getFlaggedIncidents(isResolved);

      res.json({
        success: true,
        data: incidents,
      });
    } catch (error) {
      next(error);
    }
  }
);

/**
 * Resolve a security incident
 * Admin only - Requirement 6.4
 */
router.patch(
  '/incidents/:id/resolve',
  authenticate,
  requireAdmin,
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { id } = req.params;
      const { resolution } = req.body;

      if (!resolution) {
        throw new AppError('Resolution description is required', 400);
      }

      const incident = await securityService.resolveIncident(
        id,
        req.authUser!.userId,
        resolution
      );

      res.json({
        success: true,
        data: incident,
      });
    } catch (error) {
      next(error);
    }
  }
);

/**
 * Get audit logs for a user
 * Admin only - Requirement 6.4
 */
router.get(
  '/audit-logs/user/:userId',
  authenticate,
  requireAdmin,
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { userId } = req.params;
      const { limit, skip, eventType } = req.query;

      const options = {
        limit: limit ? parseInt(limit as string) : 50,
        skip: skip ? parseInt(skip as string) : 0,
        eventType: eventType as string | undefined,
      };

      const logs = await securityService.getUserAuditLogs(userId, options);

      res.json({
        success: true,
        data: logs,
      });
    } catch (error) {
      next(error);
    }
  }
);

/**
 * Get audit logs by IP address
 * Admin only - Requirement 6.4
 */
router.get(
  '/audit-logs/ip/:ipAddress',
  authenticate,
  requireAdmin,
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { ipAddress } = req.params;
      const { limit, skip } = req.query;

      const options = {
        limit: limit ? parseInt(limit as string) : 50,
        skip: skip ? parseInt(skip as string) : 0,
      };

      const logs = await securityService.getAuditLogsByIP(ipAddress, options);

      res.json({
        success: true,
        data: logs,
      });
    } catch (error) {
      next(error);
    }
  }
);

export default router;
