import { Router, Request, Response, NextFunction } from 'express';
import passport from 'passport';
import { authService } from '../services/authService';
import { validate, schemas } from '../middleware/validation';
import { authRateLimiter } from '../middleware/security';
import { authenticate } from '../middleware/auth';
import { AppError } from '../utils/AppError';
import { IUser } from '../models/User';
import { config } from '../config/environment';

const router = Router();

/**
 * POST /api/auth/register
 * Register a new user
 */
router.post(
  '/register',
  authRateLimiter,
  validate(schemas.userRegistration),
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const authResponse = await authService.register(req.body);

      // Set refresh token as HttpOnly cookie
      res.cookie('refreshToken', authResponse.tokens.refreshToken, {
        httpOnly: true,
        secure: process.env.NODE_ENV === 'production',
        sameSite: 'strict',
        maxAge: 7 * 24 * 60 * 60 * 1000, // 7 days
        path: '/api/auth/refresh',
      });

      res.status(201).json({
        success: true,
        message: 'User registered successfully',
        data: {
          user: authResponse.user,
          accessToken: authResponse.tokens.accessToken,
        },
      });
    } catch (error) {
      next(error);
    }
  }
);

/**
 * POST /api/auth/login
 * Login user
 */
router.post(
  '/login',
  authRateLimiter,
  validate(schemas.userLogin),
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const authResponse = await authService.login(req.body);

      // Set refresh token as HttpOnly cookie
      res.cookie('refreshToken', authResponse.tokens.refreshToken, {
        httpOnly: true,
        secure: process.env.NODE_ENV === 'production',
        sameSite: 'strict',
        maxAge: 7 * 24 * 60 * 60 * 1000, // 7 days
        path: '/api/auth/refresh',
      });

      res.status(200).json({
        success: true,
        message: 'Login successful',
        data: {
          user: authResponse.user,
          accessToken: authResponse.tokens.accessToken,
        },
      });
    } catch (error) {
      next(error);
    }
  }
);

/**
 * POST /api/auth/refresh
 * Refresh access token using refresh token from cookie
 */
router.post(
  '/refresh',
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const refreshToken = req.cookies?.refreshToken;

      if (!refreshToken) {
        throw new AppError('Refresh token not found', 401);
      }

      const tokens = await authService.refreshToken(refreshToken);

      // Set new refresh token as HttpOnly cookie
      res.cookie('refreshToken', tokens.refreshToken, {
        httpOnly: true,
        secure: process.env.NODE_ENV === 'production',
        sameSite: 'strict',
        maxAge: 7 * 24 * 60 * 60 * 1000, // 7 days
        path: '/api/auth/refresh',
      });

      res.status(200).json({
        success: true,
        message: 'Token refreshed successfully',
        data: {
          accessToken: tokens.accessToken,
        },
      });
    } catch (error) {
      next(error);
    }
  }
);

/**
 * POST /api/auth/logout
 * Logout user
 */
router.post(
  '/logout',
  authenticate,
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      if (!req.authUser) {
        throw new AppError('User not authenticated', 401);
      }

      await authService.logout(req.authUser.userId);

      // Clear refresh token cookie
      res.clearCookie('refreshToken', {
        path: '/api/auth/refresh',
      });

      res.status(200).json({
        success: true,
        message: 'Logout successful',
      });
    } catch (error) {
      next(error);
    }
  }
);

/**
 * GET /api/auth/profile
 * Get current user profile
 */
router.get(
  '/profile',
  authenticate,
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      if (!req.authUser) {
        throw new AppError('User not authenticated', 401);
      }

      // Find user by ID to get latest data
      const { User } = await import('../models/User');
      const user = await User.findById(req.authUser.userId).select(
        '-passwordHash'
      );

      if (!user) {
        throw new AppError('User not found', 404);
      }

      res.status(200).json({
        success: true,
        data: {
          user: user.toJSON(),
        },
      });
    } catch (error) {
      next(error);
    }
  }
);

/**
 * PUT /api/auth/profile
 * Update user profile
 */
router.put(
  '/profile',
  authenticate,
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      if (!req.authUser) {
        throw new AppError('User not authenticated', 401);
      }

      const { User } = await import('../models/User');

      // Only allow updating certain fields
      const allowedUpdates = ['firstName', 'lastName', 'location'];
      const updates: Record<string, any> = {};

      for (const field of allowedUpdates) {
        if (req.body[field] !== undefined) {
          updates[field] = req.body[field];
        }
      }

      if (Object.keys(updates).length === 0) {
        throw new AppError('No valid fields to update', 400);
      }

      const user = await User.findByIdAndUpdate(req.authUser.userId, updates, {
        new: true,
        runValidators: true,
      }).select('-passwordHash');

      if (!user) {
        throw new AppError('User not found', 404);
      }

      res.status(200).json({
        success: true,
        message: 'Profile updated successfully',
        data: {
          user: user.toJSON(),
        },
      });
    } catch (error) {
      next(error);
    }
  }
);

/**
 * GET /api/auth/google
 * Initiate Google OAuth authentication
 */
router.get(
  '/google',
  authRateLimiter,
  passport.authenticate('google', { scope: ['profile', 'email'] })
);

/**
 * GET /api/auth/google/callback
 * Google OAuth callback handler
 */
router.get(
  '/google/callback',
  authRateLimiter,
  passport.authenticate('google', { session: false }),
  async (req: Request, res: Response): Promise<void> => {
    try {
      if (!req.user) {
        throw new AppError('Google authentication failed', 401);
      }

      const user = req.user as IUser;
      const authResponse = await authService.googleOAuth(user);

      // Set refresh token as HttpOnly cookie
      res.cookie('refreshToken', authResponse.tokens.refreshToken, {
        httpOnly: true,
        secure: process.env.NODE_ENV === 'production',
        sameSite: 'strict',
        maxAge: 7 * 24 * 60 * 60 * 1000, // 7 days
        path: '/api/auth/refresh',
      });

      // Redirect to frontend with success
      const frontendUrl = config.FRONTEND_URL;
      const redirectUrl = `${frontendUrl}/auth/callback?token=${authResponse.tokens.accessToken}&success=true`;

      res.redirect(redirectUrl);
    } catch (error) {
      // Redirect to frontend with error
      const frontendUrl = config.FRONTEND_URL;
      const redirectUrl = `${frontendUrl}/auth/callback?error=oauth_failed`;
      res.redirect(redirectUrl);
    }
  }
);

/**
 * POST /api/auth/google/link
 * Link Google account to existing user
 */
router.post(
  '/google/link',
  authenticate,
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      if (!req.authUser) {
        throw new AppError('User not authenticated', 401);
      }

      const { googleId } = req.body;
      if (!googleId) {
        throw new AppError('Google ID is required', 400);
      }

      await authService.linkGoogleAccount(req.authUser.userId, googleId);

      res.status(200).json({
        success: true,
        message: 'Google account linked successfully',
      });
    } catch (error) {
      next(error);
    }
  }
);

/**
 * DELETE /api/auth/google/unlink
 * Unlink Google account from user
 */
router.delete(
  '/google/unlink',
  authenticate,
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      if (!req.authUser) {
        throw new AppError('User not authenticated', 401);
      }

      await authService.unlinkGoogleAccount(req.authUser.userId);

      res.status(200).json({
        success: true,
        message: 'Google account unlinked successfully',
      });
    } catch (error) {
      next(error);
    }
  }
);

export default router;
