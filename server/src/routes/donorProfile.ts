import express from 'express';
import { donorProfileService } from '../services/donorProfileService';
import { authenticateToken, requireAdmin } from '../middleware/auth';
import { validate } from '../middleware/validation';
import { BloodGroup } from '../models/DonorProfile';
import mongoose from 'mongoose';
import Joi from 'joi';

const router = express.Router();

// Validation schemas
const createDonorProfileSchema = Joi.object({
  bloodGroup: Joi.string()
    .valid('A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-')
    .required(),
  maxDistance: Joi.number().min(1).max(100).optional(),
  emergencyOnly: Joi.boolean().optional(),
  preferredTimes: Joi.array()
    .items(
      Joi.string().valid('morning', 'afternoon', 'evening', 'night', 'anytime')
    )
    .optional(),
});

const updateDonorProfileSchema = Joi.object({
  bloodGroup: Joi.string()
    .valid('A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-')
    .optional(),
  isAvailable: Joi.boolean().optional(),
  maxDistance: Joi.number().min(1).max(100).optional(),
  emergencyOnly: Joi.boolean().optional(),
  preferredTimes: Joi.array()
    .items(
      Joi.string().valid('morning', 'afternoon', 'evening', 'night', 'anytime')
    )
    .optional(),
  medicalClearance: Joi.object({
    isCleared: Joi.boolean().required(),
    clearanceDate: Joi.date().optional(),
    expiryDate: Joi.date().optional(),
  }).optional(),
});

const recordDonationSchema = Joi.object({
  date: Joi.date().required(),
  location: Joi.string().min(1).max(200).required(),
  bloodType: Joi.string()
    .valid('A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-')
    .required(),
  unitsCollected: Joi.number().min(1).max(10).required(),
  notes: Joi.string().max(500).optional(),
});

const updateLocationSchema = Joi.object({
  city: Joi.string().min(1).max(100).required(),
  state: Joi.string().min(1).max(100).required(),
  country: Joi.string().min(1).max(100).required(),
  coordinates: Joi.array().items(Joi.number()).length(2).required(),
});

const availabilitySchema = Joi.object({
  isAvailable: Joi.boolean().required(),
});

// Query validation schema for eligible donors
const eligibleDonorsQuerySchema = Joi.object({
  bloodGroup: Joi.string()
    .valid('A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-')
    .required(),
  longitude: Joi.number().min(-180).max(180).optional(),
  latitude: Joi.number().min(-90).max(90).optional(),
  maxDistance: Joi.number().min(1).max(100).optional(),
});

/**
 * POST /api/donors/profile
 * Create a new donor profile
 * Implements requirement 2.1: require blood group, location, and contact information
 */
router.post(
  '/profile',
  authenticateToken,
  validate(createDonorProfileSchema),
  async (req, res) => {
    try {
      const userId = new mongoose.Types.ObjectId(req.authUser!.userId);

      const donorProfile = await donorProfileService.createDonorProfile({
        userId,
        bloodGroup: req.body.bloodGroup as BloodGroup,
        maxDistance: req.body.maxDistance,
        emergencyOnly: req.body.emergencyOnly,
        preferredTimes: req.body.preferredTimes,
      });

      res.status(201).json({
        success: true,
        message: 'Donor profile created successfully',
        data: donorProfile,
      });
    } catch (error) {
      console.error('Error creating donor profile:', error);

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
        message: 'Failed to create donor profile',
      });
    }
  }
);

/**
 * GET /api/donors/profile
 * Get current user's donor profile
 */
router.get('/profile', authenticateToken, async (req, res) => {
  try {
    const userId = new mongoose.Types.ObjectId(req.authUser!.userId);
    const donorProfile = await donorProfileService.getDonorProfile(userId);

    if (!donorProfile) {
      return res.status(404).json({
        success: false,
        message: 'Donor profile not found',
      });
    }

    res.json({
      success: true,
      data: donorProfile,
    });
    return; // Add explicit return
  } catch (error) {
    console.error('Error fetching donor profile:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to fetch donor profile',
    });
  }
});

/**
 * PUT /api/donors/profile
 * Update donor profile
 */
router.put(
  '/profile',
  authenticateToken,
  validate(updateDonorProfileSchema),
  async (req, res) => {
    try {
      const userId = new mongoose.Types.ObjectId(req.authUser!.userId);

      const updatedProfile = await donorProfileService.updateDonorProfile(
        userId,
        req.body
      );

      if (!updatedProfile) {
        return res.status(404).json({
          success: false,
          message: 'Donor profile not found',
        });
      }

      res.json({
        success: true,
        message: 'Donor profile updated successfully',
        data: updatedProfile,
      });
      return; // Add explicit return
    } catch (error) {
      console.error('Error updating donor profile:', error);

      if (error instanceof Error && error.message.includes('not found')) {
        return res.status(404).json({
          success: false,
          message: error.message,
        });
      }

      res.status(500).json({
        success: false,
        message: 'Failed to update donor profile',
      });
    }
  }
);

/**
 * PUT /api/donors/availability
 * Set donor availability status
 * Implements requirement 2.2: inactive donors excluded from matching
 */
router.put(
  '/availability',
  authenticateToken,
  validate(availabilitySchema),
  async (req, res) => {
    try {
      const userId = new mongoose.Types.ObjectId(req.authUser!.userId);
      const { isAvailable } = req.body;

      const updatedProfile = await donorProfileService.setDonorAvailability(
        userId,
        isAvailable
      );

      if (!updatedProfile) {
        return res.status(404).json({
          success: false,
          message: 'Donor profile not found',
        });
      }

      res.json({
        success: true,
        message: `Donor status updated to ${isAvailable ? 'available' : 'unavailable'}`,
        data: {
          isAvailable: updatedProfile.isAvailable,
        },
      });
      return; // Add explicit return
    } catch (error) {
      console.error('Error updating donor availability:', error);
      res.status(500).json({
        success: false,
        message: 'Failed to update donor availability',
      });
    }
  }
);

/**
 * POST /api/donors/donation
 * Record a completed donation
 * Implements requirements 2.3 and 2.6: cooldown enforcement and history tracking
 */
router.post(
  '/donation',
  authenticateToken,
  validate(recordDonationSchema),
  async (req, res) => {
    try {
      const userId = new mongoose.Types.ObjectId(req.authUser!.userId);

      const donationData = {
        date: new Date(req.body.date),
        location: req.body.location,
        bloodType: req.body.bloodType as BloodGroup,
        unitsCollected: req.body.unitsCollected,
        notes: req.body.notes,
      };

      const updatedProfile = await donorProfileService.recordDonation(
        userId,
        donationData
      );

      if (!updatedProfile) {
        return res.status(404).json({
          success: false,
          message: 'Donor profile not found',
        });
      }

      res.status(201).json({
        success: true,
        message: 'Donation recorded successfully',
        data: {
          donationCount: updatedProfile.donationCount,
          lastDonationDate: updatedProfile.lastDonationDate,
          trustScore: updatedProfile.trustScore,
          isEligible: updatedProfile.isEligibleToDonate(),
        },
      });
      return; // Add explicit return
    } catch (error) {
      console.error('Error recording donation:', error);
      res.status(500).json({
        success: false,
        message: 'Failed to record donation',
      });
    }
  }
);

/**
 * GET /api/donors/history
 * Get donation history for current user
 * Implements requirement 2.6: track and display donation history
 */
router.get('/history', authenticateToken, async (req, res) => {
  try {
    const userId = new mongoose.Types.ObjectId(req.authUser!.userId);
    const history = await donorProfileService.getDonationHistory(userId);

    res.json({
      success: true,
      data: history,
    });
    return; // Add explicit return
  } catch (error) {
    console.error('Error fetching donation history:', error);

    if (error instanceof Error && error.message.includes('not found')) {
      return res.status(404).json({
        success: false,
        message: error.message,
      });
    }

    res.status(500).json({
      success: false,
      message: 'Failed to fetch donation history',
    });
  }
});

/**
 * PUT /api/donors/location
 * Update donor location
 * Implements requirement 2.5: location updates trigger visibility recalculation
 */
router.put(
  '/location',
  authenticateToken,
  validate(updateLocationSchema),
  async (req, res) => {
    try {
      const userId = new mongoose.Types.ObjectId(req.authUser!.userId);

      const locationData = {
        city: req.body.city,
        state: req.body.state,
        country: req.body.country,
        coordinates: [req.body.coordinates[0], req.body.coordinates[1]] as [
          number,
          number,
        ],
      };

      const result = await donorProfileService.updateDonorLocation(
        userId,
        locationData
      );

      res.json({
        success: true,
        message: 'Location updated successfully',
        data: {
          user: result.user,
          profile: result.profile,
        },
      });
      return; // Add explicit return
    } catch (error) {
      console.error('Error updating donor location:', error);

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

/**
 * GET /api/donors/eligible
 * Get eligible donors for a blood type (admin/seeker use)
 * Implements requirements 2.2 and 2.4: exclude inactive and cooldown donors
 */
router.get('/eligible', authenticateToken, async (req, res) => {
  try {
    // Validate query parameters
    const { error, value } = eligibleDonorsQuerySchema.validate(req.query);
    if (error) {
      return res.status(400).json({
        success: false,
        message: 'Invalid query parameters',
        details: error.details.map(detail => detail.message),
      });
    }

    const { bloodGroup, longitude, latitude, maxDistance } = value;

    let location: [number, number] | undefined;
    if (longitude !== undefined && latitude !== undefined) {
      location = [longitude, latitude];
    }

    const eligibleDonors = await donorProfileService.getEligibleDonors(
      bloodGroup as BloodGroup,
      location || [0, 0], // Default location if not provided
      maxDistance || 25
    );

    res.json({
      success: true,
      data: {
        count: eligibleDonors.length,
        donors: eligibleDonors,
      },
    });
    return; // Add explicit return
  } catch (error) {
    console.error('Error fetching eligible donors:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to fetch eligible donors',
    });
  }
});

/**
 * GET /api/donors/statistics
 * Get donor statistics (admin only)
 */
router.get(
  '/statistics',
  authenticateToken,
  requireAdmin,
  async (_req, res) => {
    try {
      const statistics = await donorProfileService.getDonorStatistics();

      res.json({
        success: true,
        data: statistics,
      });
    } catch (error) {
      console.error('Error fetching donor statistics:', error);
      res.status(500).json({
        success: false,
        message: 'Failed to fetch donor statistics',
      });
    }
  }
);

export default router;
