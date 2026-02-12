import { Router, Request, Response, NextFunction } from 'express';
import { authenticate } from '../middleware/auth';
import { validate, schemas } from '../middleware/validation';
import { AbuseReport } from '../models/AbuseReport';
import { User } from '../models/User';
import { AppError } from '../utils/AppError';
import { notificationService } from '../services/notificationService';

const router = Router();

/**
 * POST /api/abuse-reports
 * Submit an abuse report
 * Requirement 6.2: Create tickets and notify administrators
 */
router.post(
  '/',
  authenticate,
  validate(schemas.abuseReportSubmission),
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      if (!req.authUser) {
        throw new AppError('Authentication required', 401);
      }

      const { reportedUserId, type, description, evidence } = req.body;

      // Validate reported user exists
      const reportedUser = await User.findById(reportedUserId);
      if (!reportedUser) {
        throw new AppError('Reported user not found', 404);
      }

      // Prevent self-reporting
      if (req.authUser.userId === reportedUserId) {
        throw new AppError('Cannot report yourself', 400);
      }

      // Check for duplicate reports within 24 hours
      const existingReport = await AbuseReport.findOne({
        reporterId: req.authUser.userId,
        reportedUserId,
        createdAt: { $gte: new Date(Date.now() - 24 * 60 * 60 * 1000) },
      });

      if (existingReport) {
        throw new AppError(
          'You have already reported this user within the last 24 hours',
          400
        );
      }

      // Determine priority based on report type
      let priority: 'low' | 'medium' | 'high' | 'urgent' = 'medium';
      if (type === 'harassment' || type === 'inappropriate_content') {
        priority = 'high';
      } else if (type === 'fake_profile') {
        priority = 'urgent';
      } else if (type === 'spam') {
        priority = 'low';
      }

      // Create abuse report
      const abuseReport = new AbuseReport({
        reporterId: req.authUser.userId,
        reportedUserId,
        type,
        description,
        evidence,
        priority,
        status: 'pending',
      });

      await abuseReport.save();

      // Notify administrators
      try {
        await notificationService.notifyAdminsOfAbuseReport(
          abuseReport._id.toString()
        );
      } catch (notificationError) {
        console.error(
          'Failed to notify admins of abuse report:',
          notificationError
        );
        // Don't fail the request if notification fails
      }

      res.status(201).json({
        success: true,
        message:
          'Abuse report submitted successfully. Our team will review it shortly.',
        data: {
          reportId: abuseReport._id,
          status: abuseReport.status,
          priority: abuseReport.priority,
        },
      });
    } catch (error) {
      next(error);
    }
  }
);

/**
 * GET /api/abuse-reports/my-reports
 * Get current user's submitted reports
 */
router.get(
  '/my-reports',
  authenticate,
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      if (!req.authUser) {
        throw new AppError('Authentication required', 401);
      }

      const { page = 1, limit = 10, status } = req.query;

      const skip = (parseInt(page as string) - 1) * parseInt(limit as string);

      // Build query
      const query: any = { reporterId: req.authUser.userId };
      if (status) {
        query.status = status;
      }

      const [reports, total] = await Promise.all([
        AbuseReport.find(query)
          .populate('reportedUserId', 'firstName lastName email role')
          .sort({ createdAt: -1 })
          .skip(skip)
          .limit(parseInt(limit as string))
          .lean(),
        AbuseReport.countDocuments(query),
      ]);

      res.status(200).json({
        success: true,
        message: 'Reports retrieved successfully',
        data: {
          reports,
          pagination: {
            page: parseInt(page as string),
            limit: parseInt(limit as string),
            total,
            pages: Math.ceil(total / parseInt(limit as string)),
          },
        },
      });
    } catch (error) {
      next(error);
    }
  }
);

/**
 * GET /api/abuse-reports/:id
 * Get specific abuse report details (only for reporter or admin)
 */
router.get(
  '/:id',
  authenticate,
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      if (!req.authUser) {
        throw new AppError('Authentication required', 401);
      }

      const { id } = req.params;

      const report = await AbuseReport.findById(id)
        .populate('reporterId', 'firstName lastName email')
        .populate('reportedUserId', 'firstName lastName email role')
        .populate('resolvedBy', 'firstName lastName email')
        .lean();

      if (!report) {
        throw new AppError('Report not found', 404);
      }

      // Check if user has permission to view this report
      const isReporter =
        report.reporterId._id.toString() === req.authUser.userId;
      const isAdmin = req.authUser.role === 'admin';

      if (!isReporter && !isAdmin) {
        throw new AppError('Access denied', 403);
      }

      res.status(200).json({
        success: true,
        message: 'Report details retrieved successfully',
        data: { report },
      });
    } catch (error) {
      next(error);
    }
  }
);

export default router;
