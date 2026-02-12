import Joi from 'joi';
import { Request, Response, NextFunction } from 'express';

// Validation middleware factory
export const validate = (schema: Joi.ObjectSchema) => {
  return (req: Request, res: Response, next: NextFunction): void => {
    const { error, value } = schema.validate(req.body, {
      abortEarly: false,
      stripUnknown: true,
    });

    if (error) {
      const errorDetails = error.details.map(detail => ({
        field: detail.path.join('.'),
        message: detail.message,
      }));

      res.status(400).json({
        error: 'Validation failed',
        details: errorDetails,
      });
      return;
    }

    req.body = value;
    next();
  };
};

// Common validation schemas
export const schemas = {
  // User registration schema
  userRegistration: Joi.object({
    email: Joi.string().email().required().messages({
      'string.email': 'Please provide a valid email address',
      'any.required': 'Email is required',
    }),
    password: Joi.string()
      .min(8)
      .pattern(
        new RegExp(
          '^(?=.*[a-z])(?=.*[A-Z])(?=.*\\d)(?=.*[@$!%*?&])[A-Za-z\\d@$!%*?&]'
        )
      )
      .required()
      .messages({
        'string.min': 'Password must be at least 8 characters long',
        'string.pattern.base':
          'Password must contain at least one uppercase letter, one lowercase letter, one number, and one special character',
        'any.required': 'Password is required',
      }),
    firstName: Joi.string().trim().min(1).max(50).required().messages({
      'string.min': 'First name is required',
      'string.max': 'First name cannot exceed 50 characters',
      'any.required': 'First name is required',
    }),
    lastName: Joi.string().trim().min(1).max(50).required().messages({
      'string.min': 'Last name is required',
      'string.max': 'Last name cannot exceed 50 characters',
      'any.required': 'Last name is required',
    }),
    role: Joi.string().valid('donor', 'seeker').required().messages({
      'any.only': 'Role must be either donor or seeker',
      'any.required': 'Role is required',
    }),
    bloodGroup: Joi.string()
      .valid('A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-')
      .when('role', {
        is: 'donor',
        then: Joi.required(),
        otherwise: Joi.optional(),
      })
      .messages({
        'any.only': 'Please select a valid blood group',
        'any.required': 'Blood group is required for donors',
      }),
    location: Joi.object({
      city: Joi.string().trim().required().messages({
        'any.required': 'City is required',
      }),
      state: Joi.string().trim().required().messages({
        'any.required': 'State is required',
      }),
      country: Joi.string().trim().required().messages({
        'any.required': 'Country is required',
      }),
      coordinates: Joi.array()
        .items(Joi.number())
        .length(2)
        .required()
        .messages({
          'array.length':
            'Coordinates must contain exactly 2 values [longitude, latitude]',
          'any.required': 'Location coordinates are required',
        }),
    })
      .required()
      .messages({
        'any.required': 'Location information is required',
      }),
  }),

  // User login schema
  userLogin: Joi.object({
    email: Joi.string().email().required().messages({
      'string.email': 'Please provide a valid email address',
      'any.required': 'Email is required',
    }),
    password: Joi.string().required().messages({
      'any.required': 'Password is required',
    }),
  }),

  // Blood request schema
  bloodRequest: Joi.object({
    bloodGroup: Joi.string()
      .valid('A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-')
      .required()
      .messages({
        'any.only': 'Please select a valid blood group',
        'any.required': 'Blood group is required',
      }),
    urgencyLevel: Joi.string()
      .valid('low', 'medium', 'high', 'emergency')
      .required()
      .messages({
        'any.only': 'Please select a valid urgency level',
        'any.required': 'Urgency level is required',
      }),
    unitsNeeded: Joi.number().integer().min(1).max(10).required().messages({
      'number.min': 'At least 1 unit is required',
      'number.max': 'Maximum 10 units can be requested',
      'any.required': 'Number of units needed is required',
    }),
    location: Joi.object({
      hospital: Joi.string().trim().optional(),
      address: Joi.string().trim().required().messages({
        'any.required': 'Address is required',
      }),
      city: Joi.string().trim().required().messages({
        'any.required': 'City is required',
      }),
      coordinates: Joi.array()
        .items(Joi.number())
        .length(2)
        .required()
        .messages({
          'array.length':
            'Coordinates must contain exactly 2 values [longitude, latitude]',
          'any.required': 'Location coordinates are required',
        }),
    })
      .required()
      .messages({
        'any.required': 'Location information is required',
      }),
    patientInfo: Joi.object({
      age: Joi.number().integer().min(0).max(150).optional(),
      gender: Joi.string()
        .valid('male', 'female', 'other', 'prefer-not-to-say')
        .optional(),
      condition: Joi.string().trim().max(500).optional(),
    }).optional(),
    description: Joi.string().trim().min(10).max(1000).required().messages({
      'string.min': 'Description must be at least 10 characters long',
      'string.max': 'Description cannot exceed 1000 characters',
      'any.required': 'Description is required',
    }),
  }),

  // Donor profile update schema
  donorProfileUpdate: Joi.object({
    isAvailable: Joi.boolean().optional(),
    preferences: Joi.object({
      maxDistance: Joi.number().min(1).max(100).optional(),
      emergencyOnly: Joi.boolean().optional(),
      preferredTimes: Joi.array()
        .items(
          Joi.string().valid(
            'morning',
            'afternoon',
            'evening',
            'night',
            'anytime'
          )
        )
        .optional(),
    }).optional(),
    medicalClearance: Joi.object({
      isCleared: Joi.boolean().required(),
      clearanceDate: Joi.date().when('isCleared', {
        is: true,
        then: Joi.required(),
        otherwise: Joi.optional(),
      }),
      expiryDate: Joi.date().when('isCleared', {
        is: true,
        then: Joi.required(),
        otherwise: Joi.optional(),
      }),
    }).optional(),
  }),

  // MongoDB ObjectId validation
  objectId: Joi.string()
    .pattern(/^[0-9a-fA-F]{24}$/)
    .messages({
      'string.pattern.base': 'Invalid ID format',
    }),

  // Admin creation schema
  adminCreation: Joi.object({
    email: Joi.string().email().required().messages({
      'string.email': 'Please provide a valid email address',
      'any.required': 'Email is required',
    }),
    password: Joi.string()
      .min(8)
      .pattern(
        new RegExp(
          '^(?=.*[a-z])(?=.*[A-Z])(?=.*\\d)(?=.*[@$!%*?&])[A-Za-z\\d@$!%*?&]'
        )
      )
      .required()
      .messages({
        'string.min': 'Password must be at least 8 characters long',
        'string.pattern.base':
          'Password must contain at least one uppercase letter, one lowercase letter, one number, and one special character',
        'any.required': 'Password is required',
      }),
    firstName: Joi.string().trim().min(1).max(50).required().messages({
      'string.min': 'First name is required',
      'string.max': 'First name cannot exceed 50 characters',
      'any.required': 'First name is required',
    }),
    lastName: Joi.string().trim().min(1).max(50).required().messages({
      'string.min': 'Last name is required',
      'string.max': 'Last name cannot exceed 50 characters',
      'any.required': 'Last name is required',
    }),
    location: Joi.object({
      city: Joi.string().trim().required().messages({
        'any.required': 'City is required',
      }),
      state: Joi.string().trim().required().messages({
        'any.required': 'State is required',
      }),
      country: Joi.string().trim().required().messages({
        'any.required': 'Country is required',
      }),
      coordinates: Joi.array()
        .items(Joi.number())
        .length(2)
        .required()
        .messages({
          'array.length':
            'Coordinates must contain exactly 2 values [longitude, latitude]',
          'any.required': 'Location coordinates are required',
        }),
    })
      .required()
      .messages({
        'any.required': 'Location information is required',
      }),
  }),

  // Abuse report submission schema
  abuseReportSubmission: Joi.object({
    reportedUserId: Joi.string()
      .pattern(/^[0-9a-fA-F]{24}$/)
      .required()
      .messages({
        'string.pattern.base': 'Invalid user ID format',
        'any.required': 'Reported user ID is required',
      }),
    type: Joi.string()
      .valid(
        'harassment',
        'spam',
        'inappropriate_content',
        'fake_profile',
        'other'
      )
      .required()
      .messages({
        'any.only': 'Please select a valid report type',
        'any.required': 'Report type is required',
      }),
    description: Joi.string().trim().min(10).max(1000).required().messages({
      'string.min': 'Description must be at least 10 characters long',
      'string.max': 'Description cannot exceed 1000 characters',
      'any.required': 'Description is required',
    }),
    evidence: Joi.object({
      messageId: Joi.string()
        .pattern(/^[0-9a-fA-F]{24}$/)
        .optional()
        .messages({
          'string.pattern.base': 'Invalid message ID format',
        }),
      chatRoomId: Joi.string()
        .pattern(/^[0-9a-fA-F]{24}$/)
        .optional()
        .messages({
          'string.pattern.base': 'Invalid chat room ID format',
        }),
      screenshots: Joi.array()
        .items(Joi.string().uri())
        .max(5)
        .optional()
        .messages({
          'array.max': 'Maximum 5 screenshots allowed',
          'string.uri': 'Screenshots must be valid URLs',
        }),
      additionalInfo: Joi.string().trim().max(500).optional().messages({
        'string.max': 'Additional information cannot exceed 500 characters',
      }),
    }).optional(),
  }),

  // Chat message schema
  chatMessage: Joi.object({
    content: Joi.string().trim().min(1).max(5000).required().messages({
      'string.min': 'Message cannot be empty',
      'string.max': 'Message cannot exceed 5000 characters',
      'any.required': 'Message content is required',
    }),
    messageType: Joi.string()
      .valid('text', 'system', 'request_update')
      .optional()
      .default('text'),
  }),

  // Notification preferences schema
  notificationPreferences: Joi.object({
    email: Joi.object({
      enabled: Joi.boolean().optional(),
      newRequests: Joi.boolean().optional(),
      messages: Joi.boolean().optional(),
      donorResponses: Joi.boolean().optional(),
      emergencyAlerts: Joi.boolean().optional(),
      dailySummary: Joi.boolean().optional(),
    }).optional(),
    push: Joi.object({
      enabled: Joi.boolean().optional(),
      newRequests: Joi.boolean().optional(),
      messages: Joi.boolean().optional(),
      donorResponses: Joi.boolean().optional(),
      emergencyAlerts: Joi.boolean().optional(),
    }).optional(),
    inApp: Joi.object({
      enabled: Joi.boolean().optional(),
      newRequests: Joi.boolean().optional(),
      messages: Joi.boolean().optional(),
      donorResponses: Joi.boolean().optional(),
    }).optional(),
  }),

  // Device token registration schema
  deviceToken: Joi.object({
    token: Joi.string().trim().min(10).max(500).required().messages({
      'string.min': 'Invalid device token',
      'string.max': 'Device token too long',
      'any.required': 'Device token is required',
    }),
    platform: Joi.string().valid('ios', 'android', 'web').required().messages({
      'any.only': 'Platform must be ios, android, or web',
      'any.required': 'Platform is required',
    }),
    deviceId: Joi.string().trim().min(1).max(200).required().messages({
      'string.min': 'Device ID is required',
      'string.max': 'Device ID too long',
      'any.required': 'Device ID is required',
    }),
  }),

  // Admin action schema
  adminAction: Joi.object({
    reason: Joi.string().trim().min(5).max(500).required().messages({
      'string.min': 'Reason must be at least 5 characters long',
      'string.max': 'Reason cannot exceed 500 characters',
      'any.required': 'Reason is required',
    }),
  }),

  // Report action schema
  reportAction: Joi.object({
    action: Joi.string()
      .valid('dismiss', 'warn_user', 'suspend_user', 'ban_user', 'escalate')
      .required()
      .messages({
        'any.only': 'Invalid action type',
        'any.required': 'Action is required',
      }),
    reason: Joi.string().trim().min(5).max(500).required().messages({
      'string.min': 'Reason must be at least 5 characters long',
      'string.max': 'Reason cannot exceed 500 characters',
      'any.required': 'Reason is required',
    }),
    notes: Joi.string().trim().max(1000).optional().messages({
      'string.max': 'Notes cannot exceed 1000 characters',
    }),
  }),

  // Bulk user action schema
  bulkUserAction: Joi.object({
    userIds: Joi.array()
      .items(
        Joi.string()
          .pattern(/^[0-9a-fA-F]{24}$/)
          .messages({
            'string.pattern.base': 'Invalid user ID format',
          })
      )
      .min(1)
      .max(100)
      .required()
      .messages({
        'array.min': 'At least one user ID is required',
        'array.max': 'Maximum 100 users can be processed at once',
        'any.required': 'User IDs array is required',
      }),
    reason: Joi.string().trim().min(5).max(500).required().messages({
      'string.min': 'Reason must be at least 5 characters long',
      'string.max': 'Reason cannot exceed 500 characters',
      'any.required': 'Reason is required',
    }),
  }),

  // Pagination query schema
  paginationQuery: Joi.object({
    page: Joi.number().integer().min(1).optional().default(1).messages({
      'number.min': 'Page must be at least 1',
    }),
    limit: Joi.number()
      .integer()
      .min(1)
      .max(100)
      .optional()
      .default(20)
      .messages({
        'number.min': 'Limit must be at least 1',
        'number.max': 'Limit cannot exceed 100',
      }),
  }),

  // Cache clear schema
  cacheClear: Joi.object({
    pattern: Joi.string().trim().min(1).max(200).required().messages({
      'string.min': 'Pattern is required',
      'string.max': 'Pattern too long',
      'any.required': 'Cache pattern is required',
    }),
  }),
};

// Query parameter validation middleware
export const validateQuery = (schema: Joi.ObjectSchema) => {
  return (req: Request, res: Response, next: NextFunction): void => {
    const { error, value } = schema.validate(req.query, {
      abortEarly: false,
      stripUnknown: true,
    });

    if (error) {
      const errorDetails = error.details.map(detail => ({
        field: detail.path.join('.'),
        message: detail.message,
      }));

      res.status(400).json({
        error: 'Query validation failed',
        details: errorDetails,
      });
      return;
    }

    req.query = value;
    next();
  };
};

// Params validation middleware
export const validateParams = (schema: Joi.ObjectSchema) => {
  return (req: Request, res: Response, next: NextFunction): void => {
    const { error, value } = schema.validate(req.params, {
      abortEarly: false,
      stripUnknown: true,
    });

    if (error) {
      const errorDetails = error.details.map(detail => ({
        field: detail.path.join('.'),
        message: detail.message,
      }));

      res.status(400).json({
        error: 'Parameter validation failed',
        details: errorDetails,
      });
      return;
    }

    req.params = value;
    next();
  };
};
