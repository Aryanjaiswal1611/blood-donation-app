import express from 'express';
import { seekerProfileService } from '../services/seekerProfileService';
import { authenticateToken, requireSeeker } from '../middleware/auth';
import { validate, validateQuery } from '../middleware/validation';
import mongoose from 'mongoose';
import Joi from 'joi';

const router = express.Router();

// Validation schemas
const createSeekerProfileSchema = Joi.object({
  maxDistance: Joi.number().min(1).max(200).optional(),
  emergencyNotifications: Joi.boolean().optional(),
  preferredContactMethod: Joi.string().valid('email', 'sms', 'both').optional(),
});

const updateSeekerProfileSchema = Joi.object({
  maxDistance: Joi.number().min(1).max(200).optional(),
  emergencyNotifications: Joi.boolean().optional(),
  preferredContactMethod: Joi.string().valid('email', 'sms', 'both').optional(),
  isActive: Joi.boolean().optional(),
});

const updateLocationSchema = Joi.object({
  city: Joi.string().min(1).max(100).required(),
  state: Joi.string().min(1).max(100).required(),
  country: Joi.string().min(1).max(100).required(),
  coordinates: Joi.array().items(Joi.number()).length(2).required(),
});

const paginationSchema = Joi.object({
  limit: Joi.number().min(1).max(100).optional(),
  offset: Joi.number().min(0).optional(),
});

/**
 * POST /api/seekers/profile
 * Create a new seeker profile
 * Requires user to have complete location and contact information
 */
router.post(
  '/profile',
  authenticateToken,
  requireSeeker,
  validate(createSeekerProfileSchema),
  async (req, res) => {
    try {
      const userId = new mongoose.Types.ObjectId(req.authUser!.userId);

      const seekerProfile = await seekerProfileService.createSeekerProfile({
        userId,
        maxDistance: req.body.maxDistance,
        emergencyNotifications: req.body.emergencyNotifications,
        preferredContactMethod: req.body.preferredContactMethod,
      });

      res.status(201).json({
        success: true,
        message: 'Seeker profile created successfully',
        data: seekerProfile,
      });
    } catch (error) {
      console.error('Error creating seeker profile:', error);

      if (error instanceof Error) {
        if (error.message.includes('already exists')) {
          return res.status(409).json({
            success: false,
            message: error.message,
          });
        }

        if (error.message.includes('must have')) {
          return res.status(400).json({
            success: false,
            message: error.message,
          });
        }
      }

      res.status(500).json({
        success: false,
        message: 'Failed to create seeker profile',
      });
    }
  }
);

/**
 * GET /api/seekers/profile
 * Get current user's seeker profile
 */
router.get('/profile', authenticateToken, requireSeeker, async (req, res) => {
  try {
    const userId = new mongoose.Types.ObjectId(req.authUser!.userId);
    const seekerProfile = await seekerProfileService.getSeekerProfile(userId);

    if (!seekerProfile) {
      return res.status(404).json({
        success: false,
        message: 'Seeker profile not found',
      });
    }

    res.json({
      success: true,
      data: seekerProfile,
    });
  } catch (error) {
    console.error('Error fetching seeker profile:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to fetch seeker profile',
    });
  }
});

/**
 * PUT /api/seekers/profile
 * Update seeker profile
 */
router.put(
  '/profile',
  authenticateToken,
  requireSeeker,
  validate(updateSeekerProfileSchema),
  async (req, res) => {
    try {
      const userId = new mongoose.Types.ObjectId(req.authUser!.userId);

      const updatedProfile = await seekerProfileService.updateSeekerProfile(
        userId,
        req.body
      );

      if (!updatedProfile) {
        return res.status(404).json({
          success: false,
          message: 'Seeker profile not found',
        });
      }

      res.json({
        success: true,
        message: 'Seeker profile updated successfully',
        data: updatedProfile,
      });
    } catch (error) {
      console.error('Error updating seeker profile:', error);

      if (error instanceof Error && error.message.includes('not found')) {
        return res.status(404).json({
          success: false,
          message: error.message,
        });
      }

      res.status(500).json({
        success: false,
        message: 'Failed to update seeker profile',
      });
    }
  }
);

/**
 * GET /api/seekers/dashboard
 * Get comprehensive seeker dashboard data
 * Implements requirement 3.6: real-time status tracking
 */
router.get('/dashboard', authenticateToken, requireSeeker, async (req, res) => {
  try {
    const userId = new mongoose.Types.ObjectId(req.authUser!.userId);
    const dashboardData = await seekerProfileService.getSeekerDashboard(userId);

    res.json({
      success: true,
      data: dashboardData,
    });
  } catch (error) {
    console.error('Error fetching seeker dashboard:', error);

    if (error instanceof Error && error.message.includes('not found')) {
      return res.status(404).json({
        success: false,
        message: error.message,
      });
    }

    res.status(500).json({
      success: false,
      message: 'Failed to fetch seeker dashboard',
    });
  }
});

/**
 * GET /api/seekers/requests/history
 * Get request history for the seeker
 * Implements requirement 3.6: track request status
 */
router.get(
  '/requests/history',
  authenticateToken,
  requireSeeker,
  validateQuery(paginationSchema),
  async (req, res) => {
    try {
      const userId = new mongoose.Types.ObjectId(req.authUser!.userId);
      const limit = parseInt(req.query.limit as string) || 20;
      const offset = parseInt(req.query.offset as string) || 0;

      const requestHistory = await seekerProfileService.getRequestHistory(
        userId,
        limit,
        offset
      );

      res.json({
        success: true,
        data: {
          requests: requestHistory,
          pagination: {
            limit,
            offset,
            total: requestHistory.length,
          },
        },
      });
    } catch (error) {
      console.error('Error fetching request history:', error);
      res.status(500).json({
        success: false,
        message: 'Failed to fetch request history',
      });
    }
  }
);

/**
 * GET /api/seekers/requests/active
 * Get active requests for the seeker
 * Implements requirement 3.6: real-time status tracking
 */
router.get(
  '/requests/active',
  authenticateToken,
  requireSeeker,
  async (req, res) => {
    try {
      const userId = new mongoose.Types.ObjectId(req.authUser!.userId);
      const activeRequests =
        await seekerProfileService.getActiveRequests(userId);

      res.json({
        success: true,
        data: activeRequests,
      });
    } catch (error) {
      console.error('Error fetching active requests:', error);
      res.status(500).json({
        success: false,
        message: 'Failed to fetch active requests',
      });
    }
  }
);

/**
 * GET /api/seekers/requests/:requestId/status
 * Track status of a specific request in real-time
 * Implements requirement 3.6: real-time status tracking
 */
router.get(
  '/requests/:requestId/status',
  authenticateToken,
  requireSeeker,
  async (req, res) => {
    try {
      const requestId = new mongoose.Types.ObjectId(req.params.requestId);
      const statusData =
        await seekerProfileService.trackRequestStatus(requestId);

      // Verify the request belongs to the current user
      const userId = new mongoose.Types.ObjectId(req.authUser!.userId);
      if (statusData.request.seekerId.toString() !== userId.toString()) {
        return res.status(403).json({
          success: false,
          message: 'Access denied: Request does not belong to current user',
        });
      }

      res.json({
        success: true,
        data: statusData,
      });
    } catch (error) {
      console.error('Error tracking request status:', error);

      if (error instanceof Error && error.message.includes('not found')) {
        return res.status(404).json({
          success: false,
          message: error.message,
        });
      }

      res.status(500).json({
        success: false,
        message: 'Failed to track request status',
      });
    }
  }
);

/**
 * PUT /api/seekers/requests/:requestId/complete
 * Mark a request as completed and update statistics
 * Implements requirement 3.6: track request status
 */
router.put(
  '/requests/:requestId/complete',
  authenticateToken,
  requireSeeker,
  async (req, res) => {
    try {
      const userId = new mongoose.Types.ObjectId(req.authUser!.userId);
      const requestId = new mongoose.Types.ObjectId(req.params.requestId);
      const fulfilled = req.body.fulfilled === true;

      const updatedProfile = await seekerProfileService.updateRequestStats(
        userId,
        requestId,
        fulfilled
      );

      if (!updatedProfile) {
        return res.status(404).json({
          success: false,
          message: 'Seeker profile not found',
        });
      }

      res.json({
        success: true,
        message: 'Request status updated successfully',
        data: {
          profile: updatedProfile,
          requestFulfilled: fulfilled,
        },
      });
    } catch (error) {
      console.error('Error updating request status:', error);

      if (error instanceof Error && error.message.includes('not found')) {
        return res.status(404).json({
          success: false,
          message: error.message,
        });
      }

      res.status(500).json({
        success: false,
        message: 'Failed to update request status',
      });
    }
  }
);

/**
 * GET /api/seekers/statistics
 * Get request statistics for the seeker
 */
router.get(
  '/statistics',
  authenticateToken,
  requireSeeker,
  async (req, res) => {
    try {
      const userId = new mongoose.Types.ObjectId(req.authUser!.userId);
      const statistics =
        await seekerProfileService.getRequestStatistics(userId);

      res.json({
        success: true,
        data: statistics,
      });
    } catch (error) {
      console.error('Error fetching seeker statistics:', error);
      res.status(500).json({
        success: false,
        message: 'Failed to fetch seeker statistics',
      });
    }
  }
);

/**
 * PUT /api/seekers/location
 * Update seeker location
 */
router.put(
  '/location',
  authenticateToken,
  requireSeeker,
  validate(updateLocationSchema),
  async (req, res) => {
    try {
      const userId = new mongoose.Types.ObjectId(req.authUser!.userId);

      const result = await seekerProfileService.updateSeekerLocation(
        userId,
        req.body
      );

      res.json({
        success: true,
        message: 'Location updated successfully',
        data: result,
      });
    } catch (error) {
      console.error('Error updating seeker location:', error);

      if (error instanceof Error && error.message.includes('not found')) {
        return res.status(404).json({
          success: false,
          message: error.message,
        });
      }

      res.status(500).json({
        success: false,
        message: 'Failed to update location',
      });
    }
  }
);

export default router;
