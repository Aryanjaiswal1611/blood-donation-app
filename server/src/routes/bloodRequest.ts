import express from 'express';
import { bloodRequestService } from '../services/bloodRequestService';
import { priorityQueueService } from '../services/priorityQueueService';
import {
  authenticateToken,
  requireSeeker,
  requireDonorOrSeeker,
  requireAdmin,
} from '../middleware/auth';
import {
  validate,
  validateQuery,
  validateParams,
  schemas,
} from '../middleware/validation';
import mongoose from 'mongoose';
import Joi from 'joi';

const router = express.Router();

// Additional validation schemas specific to blood requests
const updateBloodRequestSchema = Joi.object({
  status: Joi.string()
    .valid('active', 'fulfilled', 'cancelled', 'expired')
    .optional(),
  description: Joi.string().trim().min(10).max(1000).optional(),
  patientInfo: Joi.object({
    age: Joi.number().integer().min(0).max(150).optional(),
    gender: Joi.string()
      .valid('male', 'female', 'other', 'prefer-not-to-say')
      .optional(),
    condition: Joi.string().trim().max(500).optional(),
  }).optional(),
});

const bloodRequestFiltersSchema = Joi.object({
  bloodGroup: Joi.string()
    .valid('A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-')
    .optional(),
  urgencyLevel: Joi.string()
    .valid('low', 'medium', 'high', 'emergency')
    .optional(),
  status: Joi.string()
    .valid('active', 'fulfilled', 'cancelled', 'expired')
    .optional(),
  maxDistance: Joi.number().min(1).max(200).optional(),
  startDate: Joi.date().optional(),
  endDate: Joi.date().optional(),
  limit: Joi.number().min(1).max(100).optional(),
  offset: Joi.number().min(0).optional(),
});

const contactDonorSchema = Joi.object({
  donorId: Joi.string()
    .pattern(/^[0-9a-fA-F]{24}$/)
    .required()
    .messages({
      'string.pattern.base': 'Invalid donor ID format',
    }),
});

const updateDonorResponseSchema = Joi.object({
  donorId: Joi.string()
    .pattern(/^[0-9a-fA-F]{24}$/)
    .required()
    .messages({
      'string.pattern.base': 'Invalid donor ID format',
    }),
  status: Joi.string()
    .valid('contacted', 'accepted', 'rejected', 'expired')
    .required(),
});

/**
 * POST /api/requests
 * Create a new blood request
 * Implements requirements 3.1: require blood group, location, and urgency level
 */
router.post(
  '/',
  authenticateToken,
  requireSeeker,
  validate(schemas.bloodRequest),
  async (req, res) => {
    try {
      const userId = new mongoose.Types.ObjectId(req.authUser!.userId);

      const bloodRequest = await bloodRequestService.createBloodRequest({
        seekerId: userId,
        bloodGroup: req.body.bloodGroup,
        urgencyLevel: req.body.urgencyLevel,
        unitsNeeded: req.body.unitsNeeded,
        location: req.body.location,
        patientInfo: req.body.patientInfo,
        description: req.body.description,
      });

      res.status(201).json({
        success: true,
        message: 'Blood request created successfully',
        data: bloodRequest,
      });
    } catch (error) {
      console.error('Error creating blood request:', error);

      if (error instanceof Error) {
        if (
          error.message.includes('not found') ||
          error.message.includes('inactive')
        ) {
          return res.status(400).json({
            success: false,
            message: error.message,
          });
        }

        if (error.message.includes('Invalid')) {
          return res.status(400).json({
            success: false,
            message: error.message,
          });
        }
      }

      res.status(500).json({
        success: false,
        message: 'Failed to create blood request',
      });
    }
  }
);

/**
 * GET /api/requests
 * Get blood requests with optional filters
 */
router.get(
  '/',
  authenticateToken,
  requireDonorOrSeeker,
  validateQuery(bloodRequestFiltersSchema),
  async (req, res) => {
    try {
      const limit = parseInt(req.query.limit as string) || 20;
      const offset = parseInt(req.query.offset as string) || 0;

      const filters: any = {};

      // Apply filters from query parameters
      if (req.query.bloodGroup) {
        filters.bloodGroup = req.query.bloodGroup;
      }

      if (req.query.urgencyLevel) {
        filters.urgencyLevel = req.query.urgencyLevel;
      }

      if (req.query.status) {
        filters.status = req.query.status;
      }

      if (req.query.startDate || req.query.endDate) {
        filters.dateRange = {};
        if (req.query.startDate) {
          filters.dateRange.start = new Date(req.query.startDate as string);
        }
        if (req.query.endDate) {
          filters.dateRange.end = new Date(req.query.endDate as string);
        }
      }

      // Add location filter if maxDistance is provided and user has location
      if (req.query.maxDistance && req.authUser?.location?.coordinates) {
        filters.location = {
          coordinates: req.authUser.location.coordinates,
          maxDistance: parseInt(req.query.maxDistance as string),
        };
      }

      const bloodRequests = await bloodRequestService.getBloodRequests(
        filters,
        limit,
        offset
      );

      res.json({
        success: true,
        data: {
          requests: bloodRequests,
          pagination: {
            limit,
            offset,
            total: bloodRequests.length,
          },
        },
      });
    } catch (error) {
      console.error('Error fetching blood requests:', error);
      res.status(500).json({
        success: false,
        message: 'Failed to fetch blood requests',
      });
    }
  }
);

/**
 * GET /api/requests/emergency
 * Get emergency blood requests
 * Implements requirements 3.3: emergency mode with expedited matching
 */
router.get(
  '/emergency',
  authenticateToken,
  requireDonorOrSeeker,
  validateQuery(
    Joi.object({
      maxDistance: Joi.number().min(1).max(200).optional(),
    })
  ),
  async (req, res) => {
    try {
      const maxDistance = parseInt(req.query.maxDistance as string) || 50;
      const userLocation = req.authUser?.location?.coordinates;

      const emergencyRequests = await bloodRequestService.getEmergencyRequests(
        userLocation,
        maxDistance
      );

      res.json({
        success: true,
        data: emergencyRequests,
      });
    } catch (error) {
      console.error('Error fetching emergency requests:', error);
      res.status(500).json({
        success: false,
        message: 'Failed to fetch emergency requests',
      });
    }
  }
);

/**
 * GET /api/requests/:requestId
 * Get a specific blood request by ID
 */
router.get(
  '/:requestId',
  authenticateToken,
  requireDonorOrSeeker,
  validateParams(
    Joi.object({
      requestId: schemas.objectId.required(),
    })
  ),
  async (req, res) => {
    try {
      const requestId = new mongoose.Types.ObjectId(req.params.requestId);
      const bloodRequest = await bloodRequestService.getBloodRequest(requestId);

      if (!bloodRequest) {
        return res.status(404).json({
          success: false,
          message: 'Blood request not found',
        });
      }

      res.json({
        success: true,
        data: bloodRequest,
      });
    } catch (error) {
      console.error('Error fetching blood request:', error);
      res.status(500).json({
        success: false,
        message: 'Failed to fetch blood request',
      });
    }
  }
);

/**
 * PUT /api/requests/:requestId
 * Update a blood request
 * Only the seeker who created the request can update it
 */
router.put(
  '/:requestId',
  authenticateToken,
  requireSeeker,
  validateParams(
    Joi.object({
      requestId: schemas.objectId.required(),
    })
  ),
  validate(updateBloodRequestSchema),
  async (req, res) => {
    try {
      const requestId = new mongoose.Types.ObjectId(req.params.requestId);
      const userId = new mongoose.Types.ObjectId(req.authUser!.userId);

      // Verify the request belongs to the current user
      const existingRequest =
        await bloodRequestService.getBloodRequest(requestId);
      if (!existingRequest) {
        return res.status(404).json({
          success: false,
          message: 'Blood request not found',
        });
      }

      if (existingRequest.seekerId.toString() !== userId.toString()) {
        return res.status(403).json({
          success: false,
          message: 'Access denied: Request does not belong to current user',
        });
      }

      const updatedRequest = await bloodRequestService.updateBloodRequest(
        requestId,
        req.body
      );

      res.json({
        success: true,
        message: 'Blood request updated successfully',
        data: updatedRequest,
      });
    } catch (error) {
      console.error('Error updating blood request:', error);

      if (error instanceof Error) {
        if (error.message.includes('not found')) {
          return res.status(404).json({
            success: false,
            message: error.message,
          });
        }

        if (error.message.includes('Cannot update')) {
          return res.status(400).json({
            success: false,
            message: error.message,
          });
        }
      }

      res.status(500).json({
        success: false,
        message: 'Failed to update blood request',
      });
    }
  }
);

/**
 * DELETE /api/requests/:requestId
 * Cancel a blood request
 * Only the seeker who created the request can cancel it
 */
router.delete(
  '/:requestId',
  authenticateToken,
  requireSeeker,
  validateParams(
    Joi.object({
      requestId: schemas.objectId.required(),
    })
  ),
  async (req, res) => {
    try {
      const requestId = new mongoose.Types.ObjectId(req.params.requestId);
      const userId = new mongoose.Types.ObjectId(req.authUser!.userId);

      // Verify the request belongs to the current user
      const existingRequest =
        await bloodRequestService.getBloodRequest(requestId);
      if (!existingRequest) {
        return res.status(404).json({
          success: false,
          message: 'Blood request not found',
        });
      }

      if (existingRequest.seekerId.toString() !== userId.toString()) {
        return res.status(403).json({
          success: false,
          message: 'Access denied: Request does not belong to current user',
        });
      }

      const cancelledRequest =
        await bloodRequestService.cancelBloodRequest(requestId);

      res.json({
        success: true,
        message: 'Blood request cancelled successfully',
        data: cancelledRequest,
      });
    } catch (error) {
      console.error('Error cancelling blood request:', error);

      if (error instanceof Error) {
        if (error.message.includes('not found')) {
          return res.status(404).json({
            success: false,
            message: error.message,
          });
        }

        if (error.message.includes('Cannot cancel')) {
          return res.status(400).json({
            success: false,
            message: error.message,
          });
        }
      }

      res.status(500).json({
        success: false,
        message: 'Failed to cancel blood request',
      });
    }
  }
);

/**
 * GET /api/requests/:requestId/matches
 * Find matching donors for a blood request
 * Implements requirements 3.2: rank donors by distance, availability, and trust score
 * Implements requirements 3.4: show distance, last donation date, and trust score
 */
router.get(
  '/:requestId/matches',
  authenticateToken,
  requireDonorOrSeeker,
  validateParams(
    Joi.object({
      requestId: schemas.objectId.required(),
    })
  ),
  validateQuery(
    Joi.object({
      maxDistance: Joi.number().min(1).max(200).optional(),
    })
  ),
  async (req, res) => {
    try {
      const requestId = new mongoose.Types.ObjectId(req.params.requestId);
      const maxDistance = parseInt(req.query.maxDistance as string) || 50;

      const matches = await bloodRequestService.findMatchingDonors(
        requestId,
        maxDistance
      );

      res.json({
        success: true,
        data: matches,
      });
    } catch (error) {
      console.error('Error finding matching donors:', error);

      if (error instanceof Error && error.message.includes('not found')) {
        return res.status(404).json({
          success: false,
          message: error.message,
        });
      }

      res.status(500).json({
        success: false,
        message: 'Failed to find matching donors',
      });
    }
  }
);

/**
 * POST /api/requests/:requestId/contact-donor
 * Contact a donor for a blood request
 * Implements requirements 3.5: create notification and enable chat access
 */
router.post(
  '/:requestId/contact-donor',
  authenticateToken,
  requireSeeker,
  validateParams(
    Joi.object({
      requestId: schemas.objectId.required(),
    })
  ),
  validate(contactDonorSchema),
  async (req, res) => {
    try {
      const requestId = new mongoose.Types.ObjectId(req.params.requestId);
      const donorId = new mongoose.Types.ObjectId(req.body.donorId);
      const userId = new mongoose.Types.ObjectId(req.authUser!.userId);

      // Verify the request belongs to the current user
      const existingRequest =
        await bloodRequestService.getBloodRequest(requestId);
      if (!existingRequest) {
        return res.status(404).json({
          success: false,
          message: 'Blood request not found',
        });
      }

      if (existingRequest.seekerId.toString() !== userId.toString()) {
        return res.status(403).json({
          success: false,
          message: 'Access denied: Request does not belong to current user',
        });
      }

      const updatedRequest = await bloodRequestService.contactDonor(
        requestId,
        donorId
      );

      res.json({
        success: true,
        message: 'Donor contacted successfully',
        data: updatedRequest,
      });
    } catch (error) {
      console.error('Error contacting donor:', error);

      if (error instanceof Error) {
        if (error.message.includes('not found')) {
          return res.status(404).json({
            success: false,
            message: error.message,
          });
        }

        if (
          error.message.includes('already contacted') ||
          error.message.includes('Cannot contact')
        ) {
          return res.status(400).json({
            success: false,
            message: error.message,
          });
        }
      }

      res.status(500).json({
        success: false,
        message: 'Failed to contact donor',
      });
    }
  }
);

/**
 * PUT /api/requests/:requestId/donor-response
 * Update donor response status
 * Implements requirements 3.6: track request status in real-time
 */
router.put(
  '/:requestId/donor-response',
  authenticateToken,
  requireDonorOrSeeker,
  validateParams(
    Joi.object({
      requestId: schemas.objectId.required(),
    })
  ),
  validate(updateDonorResponseSchema),
  async (req, res) => {
    try {
      const requestId = new mongoose.Types.ObjectId(req.params.requestId);
      const donorId = new mongoose.Types.ObjectId(req.body.donorId);
      const status = req.body.status;

      const updatedRequest = await bloodRequestService.updateDonorResponse(
        requestId,
        donorId,
        status
      );

      res.json({
        success: true,
        message: 'Donor response updated successfully',
        data: updatedRequest,
      });
    } catch (error) {
      console.error('Error updating donor response:', error);

      if (error instanceof Error && error.message.includes('not found')) {
        return res.status(404).json({
          success: false,
          message: error.message,
        });
      }

      res.status(500).json({
        success: false,
        message: 'Failed to update donor response',
      });
    }
  }
);

/**
 * POST /api/requests/:requestId/emergency-notify
 * Trigger emergency notifications for a blood request
 * Implements requirements 3.3: immediate donor notifications within 50km
 */
router.post(
  '/:requestId/emergency-notify',
  authenticateToken,
  requireSeeker,
  validateParams(
    Joi.object({
      requestId: schemas.objectId.required(),
    })
  ),
  async (req, res) => {
    try {
      const requestId = new mongoose.Types.ObjectId(req.params.requestId);
      const userId = new mongoose.Types.ObjectId(req.authUser!.userId);

      // Verify the request belongs to the current user
      const existingRequest =
        await bloodRequestService.getBloodRequest(requestId);
      if (!existingRequest) {
        return res.status(404).json({
          success: false,
          message: 'Blood request not found',
        });
      }

      if (existingRequest.seekerId.toString() !== userId.toString()) {
        return res.status(403).json({
          success: false,
          message: 'Access denied: Request does not belong to current user',
        });
      }

      // Handle emergency request with immediate notifications
      const result =
        await bloodRequestService.handleEmergencyRequest(requestId);

      res.json({
        success: true,
        message: `Emergency notifications sent to ${result.notificationResult.notifiedDonors} donors within 50km`,
        data: {
          request: result.request,
          notificationStats: result.notificationResult,
        },
      });
    } catch (error) {
      console.error('Error triggering emergency notifications:', error);

      if (error instanceof Error) {
        if (error.message.includes('not found')) {
          return res.status(404).json({
            success: false,
            message: error.message,
          });
        }

        if (
          error.message.includes('not marked as emergency') ||
          error.message.includes('not active')
        ) {
          return res.status(400).json({
            success: false,
            message: error.message,
          });
        }
      }

      res.status(500).json({
        success: false,
        message: 'Failed to send emergency notifications',
      });
    }
  }
);

/**
 * GET /api/requests/queue/status
 * Get priority queue status
 */
router.get(
  '/queue/status',
  authenticateToken,
  requireDonorOrSeeker,
  async (_req, res) => {
    try {
      const queueStatus = priorityQueueService.getQueueStatus();
      const queueStats = await priorityQueueService.getPriorityQueueStats();

      res.json({
        success: true,
        data: {
          status: queueStatus,
          statistics: queueStats,
        },
      });
    } catch (error) {
      console.error('Error fetching queue status:', error);
      res.status(500).json({
        success: false,
        message: 'Failed to fetch queue status',
      });
    }
  }
);

/**
 * GET /api/requests/:requestId/enhancement-suggestions
 * Get AI enhancement suggestions for a blood request
 * Implements requirements 5.3: suggest improvements for clarity and urgency communication
 */
router.get(
  '/:requestId/enhancement-suggestions',
  authenticateToken,
  requireDonorOrSeeker,
  validateParams(
    Joi.object({
      requestId: schemas.objectId.required(),
    })
  ),
  async (req, res) => {
    try {
      const requestId = new mongoose.Types.ObjectId(req.params.requestId);

      const suggestions =
        await bloodRequestService.getRequestEnhancementSuggestions(requestId);

      res.json({
        success: true,
        data: suggestions,
      });
    } catch (error) {
      console.error('Error getting enhancement suggestions:', error);

      if (error instanceof Error && error.message.includes('not found')) {
        return res.status(404).json({
          success: false,
          message: error.message,
        });
      }

      res.status(500).json({
        success: false,
        message: 'Failed to get enhancement suggestions',
      });
    }
  }
);

/**
 * POST /api/requests/:requestId/apply-enhancements
 * Apply AI enhancement suggestions to a blood request
 * Only the seeker who created the request can apply enhancements
 */
router.post(
  '/:requestId/apply-enhancements',
  authenticateToken,
  requireSeeker,
  validateParams(
    Joi.object({
      requestId: schemas.objectId.required(),
    })
  ),
  validate(
    Joi.object({
      applyEnhancedText: Joi.boolean().default(true),
      applyDetectedUrgency: Joi.boolean().default(false),
    })
  ),
  async (req, res) => {
    try {
      const requestId = new mongoose.Types.ObjectId(req.params.requestId);
      const userId = new mongoose.Types.ObjectId(req.authUser!.userId);

      // Verify the request belongs to the current user
      const existingRequest =
        await bloodRequestService.getBloodRequest(requestId);
      if (!existingRequest) {
        return res.status(404).json({
          success: false,
          message: 'Blood request not found',
        });
      }

      if (existingRequest.seekerId.toString() !== userId.toString()) {
        return res.status(403).json({
          success: false,
          message: 'Access denied: Request does not belong to current user',
        });
      }

      const enhancedRequest =
        await bloodRequestService.applyEnhancementSuggestions(
          requestId,
          req.body.applyEnhancedText,
          req.body.applyDetectedUrgency
        );

      res.json({
        success: true,
        message: 'Enhancement suggestions applied successfully',
        data: enhancedRequest,
      });
    } catch (error) {
      console.error('Error applying enhancement suggestions:', error);

      if (error instanceof Error) {
        if (error.message.includes('not found')) {
          return res.status(404).json({
            success: false,
            message: error.message,
          });
        }

        if (error.message.includes('Cannot enhance')) {
          return res.status(400).json({
            success: false,
            message: error.message,
          });
        }
      }

      res.status(500).json({
        success: false,
        message: 'Failed to apply enhancement suggestions',
      });
    }
  }
);

/**
 * GET /api/requests/analytics/enhancements
 * Get AI enhancement analytics for blood requests (admin only)
 */
router.get(
  '/analytics/enhancements',
  authenticateToken,
  requireAdmin, // Admin only endpoint for analytics
  validateQuery(bloodRequestFiltersSchema),
  async (req, res) => {
    try {
      const limit = parseInt(req.query.limit as string) || 100;

      const filters: any = {};

      // Apply filters from query parameters
      if (req.query.bloodGroup) {
        filters.bloodGroup = req.query.bloodGroup;
      }

      if (req.query.urgencyLevel) {
        filters.urgencyLevel = req.query.urgencyLevel;
      }

      if (req.query.status) {
        filters.status = req.query.status;
      }

      if (req.query.startDate || req.query.endDate) {
        filters.dateRange = {};
        if (req.query.startDate) {
          filters.dateRange.start = new Date(req.query.startDate as string);
        }
        if (req.query.endDate) {
          filters.dateRange.end = new Date(req.query.endDate as string);
        }
      }

      const analytics =
        await bloodRequestService.getRequestEnhancementAnalytics(
          filters,
          limit
        );

      res.json({
        success: true,
        data: analytics,
      });
    } catch (error) {
      console.error('Error fetching enhancement analytics:', error);
      res.status(500).json({
        success: false,
        message: 'Failed to fetch enhancement analytics',
      });
    }
  }
);

/**
 * GET /api/requests/statistics
 * Get blood request statistics
 */
router.get(
  '/statistics',
  authenticateToken,
  requireDonorOrSeeker,
  async (_req, res) => {
    try {
      const statistics = await bloodRequestService.getBloodRequestStatistics();

      res.json({
        success: true,
        data: statistics,
      });
    } catch (error) {
      console.error('Error fetching blood request statistics:', error);
      res.status(500).json({
        success: false,
        message: 'Failed to fetch blood request statistics',
      });
    }
  }
);

export default router;
