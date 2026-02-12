import { Router, Request, Response, NextFunction } from 'express';
import { gdprComplianceService } from '../services/gdprComplianceService';
import { healthcareComplianceService } from '../services/healthcareComplianceService';
import { authenticate, requireAdmin } from '../middleware/auth';
import { AppError } from '../utils/AppError';

const router = Router();

/**
 * GET /api/compliance/export-data
 * Export all user data (GDPR Article 20 - Right to Data Portability)
 */
router.get(
  '/export-data',
  authenticate,
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      if (!req.authUser) {
        throw new AppError('User not authenticated', 401);
      }

      const exportData = await gdprComplianceService.exportUserData(
        req.authUser.userId
      );

      // Set headers for file download
      res.setHeader('Content-Type', 'application/json');
      res.setHeader(
        'Content-Disposition',
        `attachment; filename="user-data-export-${req.authUser.userId}-${Date.now()}.json"`
      );

      res.status(200).json({
        success: true,
        message: 'Data export completed successfully',
        data: exportData,
      });
    } catch (error) {
      next(error);
    }
  }
);

/**
 * DELETE /api/compliance/delete-account
 * Delete user account and all associated data (GDPR Article 17 - Right to be Forgotten)
 */
router.delete(
  '/delete-account',
  authenticate,
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      if (!req.authUser) {
        throw new AppError('User not authenticated', 401);
      }

      const { reason, confirmEmail } = req.body;

      // Verify email confirmation
      const { User } = await import('../models/User');
      const user = await User.findById(req.authUser.userId);

      if (!user) {
        throw new AppError('User not found', 404);
      }

      if (confirmEmail && confirmEmail !== user.email) {
        throw new AppError('Email confirmation does not match', 400);
      }

      const deletionResult = await gdprComplianceService.deleteUserData(
        req.authUser.userId,
        reason
      );

      // Clear authentication cookies
      res.clearCookie('refreshToken', {
        path: '/api/auth/refresh',
      });

      res.status(200).json({
        success: true,
        message: 'Account deleted successfully',
        data: {
          deletionResult,
          note: 'Some data has been retained for legal compliance as indicated in the result',
        },
      });
    } catch (error) {
      next(error);
    }
  }
);

/**
 * POST /api/compliance/anonymize-account
 * Anonymize user account (alternative to deletion)
 */
router.post(
  '/anonymize-account',
  authenticate,
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      if (!req.authUser) {
        throw new AppError('User not authenticated', 401);
      }

      await gdprComplianceService.anonymizeUserData(req.authUser.userId);

      // Clear authentication cookies
      res.clearCookie('refreshToken', {
        path: '/api/auth/refresh',
      });

      res.status(200).json({
        success: true,
        message: 'Account anonymized successfully',
      });
    } catch (error) {
      next(error);
    }
  }
);

/**
 * POST /api/compliance/consent
 * Record user consent for data processing
 */
router.post(
  '/consent',
  authenticate,
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      if (!req.authUser) {
        throw new AppError('User not authenticated', 401);
      }

      const { consentType, granted } = req.body;

      if (!consentType || typeof granted !== 'boolean') {
        throw new AppError('Invalid consent data', 400);
      }

      const validConsentTypes = [
        'data_processing',
        'health_data',
        'location_sharing',
        'marketing',
      ];

      if (!validConsentTypes.includes(consentType)) {
        throw new AppError('Invalid consent type', 400);
      }

      const ipAddress = req.ip || req.socket.remoteAddress || 'unknown';
      const userAgent = req.get('user-agent') || 'unknown';

      await gdprComplianceService.recordConsent(
        req.authUser.userId,
        consentType,
        granted,
        ipAddress,
        userAgent
      );

      res.status(200).json({
        success: true,
        message: `Consent ${granted ? 'granted' : 'withdrawn'} successfully`,
      });
    } catch (error) {
      next(error);
    }
  }
);

/**
 * GET /api/compliance/consent-history
 * Get user's consent history
 */
router.get(
  '/consent-history',
  authenticate,
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      if (!req.authUser) {
        throw new AppError('User not authenticated', 401);
      }

      const consentHistory = await gdprComplianceService.getConsentHistory(
        req.authUser.userId
      );

      res.status(200).json({
        success: true,
        data: {
          consentHistory,
        },
      });
    } catch (error) {
      next(error);
    }
  }
);

/**
 * GET /api/compliance/privacy-policy
 * Get current privacy policy
 */
router.get(
  '/privacy-policy',
  async (_req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      // In production, this would fetch from a database or CMS
      res.status(200).json({
        success: true,
        data: {
          version: '1.0',
          lastUpdated: '2024-12-01',
          url: '/docs/legal/privacy-policy',
          summary: 'We protect your personal and health information with GDPR and HIPAA compliance',
        },
      });
    } catch (error) {
      next(error);
    }
  }
);

/**
 * GET /api/compliance/terms-of-service
 * Get current terms of service
 */
router.get(
  '/terms-of-service',
  async (_req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      // In production, this would fetch from a database or CMS
      res.status(200).json({
        success: true,
        data: {
          version: '1.0',
          lastUpdated: '2024-12-01',
          url: '/docs/legal/terms-of-service',
          summary: 'Terms governing the use of the Blood Donation Communication Platform',
        },
      });
    } catch (error) {
      next(error);
    }
  }
);

/**
 * GET /api/compliance/report
 * Generate compliance report (Admin only)
 */
router.get(
  '/report',
  authenticate,
  requireAdmin,
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const { startDate, endDate } = req.query;

      if (!startDate || !endDate) {
        throw new AppError('Start date and end date are required', 400);
      }

      const start = new Date(startDate as string);
      const end = new Date(endDate as string);

      if (isNaN(start.getTime()) || isNaN(end.getTime())) {
        throw new AppError('Invalid date format', 400);
      }

      const report = await gdprComplianceService.generateComplianceReport(
        start,
        end
      );

      res.status(200).json({
        success: true,
        data: report,
      });
    } catch (error) {
      next(error);
    }
  }
);

/**
 * GET /api/compliance/data-retention-policy
 * Get data retention policy information
 */
router.get(
  '/data-retention-policy',
  async (_req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      res.status(200).json({
        success: true,
        data: {
          policy: {
            activeAccounts: 'Data retained while account is active',
            inactiveAccounts: 'Deleted after 2 years of inactivity (with notice)',
            donationHistory: 'Retained for 7 years for medical record purposes',
            auditLogs: 'Retained for 3 years for compliance',
            chatMessages: 'Archived after 24 hours of inactivity, deleted after 1 year',
            backups: 'Purged within 90 days after account deletion',
          },
          legalBasis: 'Healthcare regulations require retention of medical records',
          contactForQuestions: 'privacy@blooddonation.platform',
        },
      });
    } catch (error) {
      next(error);
    }
  }
);

/**
 * GET /api/compliance/hipaa-check
 * Perform HIPAA compliance check (Admin only)
 */
router.get(
  '/hipaa-check',
  authenticate,
  requireAdmin,
  async (_req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const complianceCheck = await healthcareComplianceService.performHIPAAComplianceCheck();

      res.status(200).json({
        success: true,
        data: complianceCheck,
      });
    } catch (error) {
      next(error);
    }
  }
);

/**
 * GET /api/compliance/audit-trail
 * Get audit trail for compliance (Admin only)
 */
router.get(
  '/audit-trail',
  authenticate,
  requireAdmin,
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const { userId, resourceId, startDate, endDate, action, limit } = req.query;

      const filters: any = {};
      if (userId) filters.userId = userId as string;
      if (resourceId) filters.resourceId = resourceId as string;
      if (startDate) filters.startDate = new Date(startDate as string);
      if (endDate) filters.endDate = new Date(endDate as string);
      if (action) filters.action = action as string;

      const auditTrail = await healthcareComplianceService.getAuditTrail(
        filters,
        limit ? parseInt(limit as string) : 100
      );

      res.status(200).json({
        success: true,
        data: {
          auditTrail,
          count: auditTrail.length,
        },
      });
    } catch (error) {
      next(error);
    }
  }
);

/**
 * GET /api/compliance/healthcare-metrics
 * Generate healthcare compliance metrics (Admin only)
 */
router.get(
  '/healthcare-metrics',
  authenticate,
  requireAdmin,
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const { startDate, endDate } = req.query;

      if (!startDate || !endDate) {
        throw new AppError('Start date and end date are required', 400);
      }

      const start = new Date(startDate as string);
      const end = new Date(endDate as string);

      if (isNaN(start.getTime()) || isNaN(end.getTime())) {
        throw new AppError('Invalid date format', 400);
      }

      const metrics = await healthcareComplianceService.generateComplianceMetrics(
        start,
        end
      );

      res.status(200).json({
        success: true,
        data: metrics,
      });
    } catch (error) {
      next(error);
    }
  }
);

/**
 * GET /api/compliance/encryption-status
 * Verify encryption compliance (Admin only)
 */
router.get(
  '/encryption-status',
  authenticate,
  requireAdmin,
  async (_req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const encryptionStatus = await healthcareComplianceService.verifyEncryptionCompliance();

      res.status(200).json({
        success: true,
        data: encryptionStatus,
      });
    } catch (error) {
      next(error);
    }
  }
);

/**
 * GET /api/compliance/security-breaches
 * Check for security breaches (Admin only)
 */
router.get(
  '/security-breaches',
  authenticate,
  requireAdmin,
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const { lookbackDays } = req.query;
      const days = lookbackDays ? parseInt(lookbackDays as string) : 7;

      const breachCheck = await healthcareComplianceService.checkForSecurityBreaches(days);

      res.status(200).json({
        success: true,
        data: breachCheck,
      });
    } catch (error) {
      next(error);
    }
  }
);

/**
 * GET /api/compliance/comprehensive-report
 * Generate comprehensive compliance report (Admin only)
 */
router.get(
  '/comprehensive-report',
  authenticate,
  requireAdmin,
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const { startDate, endDate } = req.query;

      if (!startDate || !endDate) {
        throw new AppError('Start date and end date are required', 400);
      }

      const start = new Date(startDate as string);
      const end = new Date(endDate as string);

      if (isNaN(start.getTime()) || isNaN(end.getTime())) {
        throw new AppError('Invalid date format', 400);
      }

      const report = await healthcareComplianceService.generateComprehensiveReport(
        start,
        end
      );

      res.status(200).json({
        success: true,
        data: report,
      });
    } catch (error) {
      next(error);
    }
  }
);

export default router;
