import { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import { config } from '../config/environment';
import { User, IUser } from '../models/User';

export interface AuthenticatedUser {
  userId: string;
  email: string;
  role: 'donor' | 'seeker' | 'admin';
  location?: {
    coordinates: [number, number];
  };
}

// Extend Express Request type to include authenticated user
declare global {
  namespace Express {
    interface Request {
      authUser?: AuthenticatedUser;
      user?: IUser;
    }
  }
}

/**
 * Middleware to authenticate JWT tokens
 * Verifies the access token and adds user info to request
 */
export const authenticateToken = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  const authHeader = req.headers.authorization;
  const token = authHeader && authHeader.split(' ')[1]; // Bearer TOKEN

  if (!token) {
    res.status(401).json({
      success: false,
      message: 'Access token required',
    });
    return;
  }

  try {
    const decoded = jwt.verify(token, config.JWT_ACCESS_SECRET) as any;

    // Validate token payload structure
    if (!decoded.userId || !decoded.email || !decoded.role) {
      res.status(401).json({
        success: false,
        message: 'Invalid token payload',
      });
      return;
    }

    req.authUser = {
      userId: decoded.userId,
      email: decoded.email,
      role: decoded.role,
    };

    // Load full user object for convenience
    const user = await User.findById(decoded.userId);
    if (user) {
      req.user = user;
    }

    next();
  } catch (error) {
    if (error instanceof jwt.TokenExpiredError) {
      res.status(401).json({
        success: false,
        message: 'Token expired',
        code: 'TOKEN_EXPIRED',
      });
      return;
    }

    if (error instanceof jwt.JsonWebTokenError) {
      res.status(401).json({
        success: false,
        message: 'Invalid token',
        code: 'INVALID_TOKEN',
      });
      return;
    }

    console.error('Token verification error:', error);
    res.status(500).json({
      success: false,
      message: 'Token verification failed',
    });
  }
};

/**
 * Middleware to check if user has required role
 */
export const requireRole = (roles: string | string[]) => {
  return (req: Request, res: Response, next: NextFunction): void => {
    if (!req.authUser) {
      res.status(401).json({
        success: false,
        message: 'Authentication required',
      });
      return;
    }

    const allowedRoles = Array.isArray(roles) ? roles : [roles];

    if (!allowedRoles.includes(req.authUser.role)) {
      res.status(403).json({
        success: false,
        message: 'Insufficient permissions',
      });
      return;
    }

    next();
  };
};

/**
 * Middleware to check if user is a donor
 */
export const requireDonor = requireRole('donor');

/**
 * Middleware to check if user is a seeker
 */
export const requireSeeker = requireRole('seeker');

/**
 * Middleware to check if user is an admin
 */
export const requireAdmin = requireRole('admin');

/**
 * Middleware to check if user is donor or seeker
 */
export const requireDonorOrSeeker = requireRole(['donor', 'seeker']);

/**
 * Alias for authenticateToken for backward compatibility
 */
export const authenticate = authenticateToken;
