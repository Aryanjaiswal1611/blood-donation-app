import jwt from 'jsonwebtoken';
import { User, IUser } from '../models/User';
import { config } from '../config/environment';
import { AppError } from '../utils/AppError';

export interface TokenPair {
  accessToken: string;
  refreshToken: string;
}

export interface AuthResponse {
  user: any; // Using any to avoid complex type casting issues
  tokens: TokenPair;
}

export interface UserRegistration {
  email: string;
  password: string;
  firstName: string;
  lastName: string;
  role: 'donor' | 'seeker' | 'admin';
  bloodGroup?: string;
  location: {
    city: string;
    state: string;
    country: string;
    coordinates: [number, number];
  };
}

export interface GoogleOAuthUser {
  email: string;
  firstName: string;
  lastName: string;
  googleId: string;
  isVerified: boolean;
}

export interface LoginCredentials {
  email: string;
  password: string;
}

export interface UserPayload {
  userId: string;
  email: string;
  role: string;
  isVerified: boolean;
  isAdmin?: boolean; // Add admin flag for easier checks
}

export class AuthService {
  /**
   * Generate JWT access and refresh tokens
   */
  private generateTokens(user: IUser): TokenPair {
    const payload: UserPayload = {
      userId: user._id.toString(),
      email: user.email,
      role: user.role,
      isVerified: user.isVerified,
      isAdmin: user.role === 'admin', // Add admin flag
    };

    const accessToken = jwt.sign(payload, config.JWT_ACCESS_SECRET, {
      expiresIn: config.JWT_ACCESS_EXPIRES_IN,
      issuer: 'blood-donation-platform',
      audience: 'blood-donation-users',
    });

    const refreshToken = jwt.sign(
      { userId: user._id.toString() },
      config.JWT_REFRESH_SECRET,
      {
        expiresIn: config.JWT_REFRESH_EXPIRES_IN,
        issuer: 'blood-donation-platform',
        audience: 'blood-donation-users',
      }
    );

    return { accessToken, refreshToken };
  }

  /**
   * Register a new user
   */
  async register(userData: UserRegistration): Promise<AuthResponse> {
    // Check if user already exists
    const existingUser = await User.findOne({
      email: userData.email.toLowerCase(),
    });
    if (existingUser) {
      throw new AppError('User with this email already exists', 409);
    }

    // Validate admin registration (admins can only be created by existing admins)
    if (userData.role === 'admin') {
      throw new AppError(
        'Admin accounts cannot be created through public registration',
        403
      );
    }

    // Hash password using bcrypt
    const passwordHash = await User.hashPassword(userData.password);

    // Create new user
    const user = new User({
      email: userData.email.toLowerCase(),
      passwordHash,
      firstName: userData.firstName,
      lastName: userData.lastName,
      role: userData.role,
      location: userData.location,
    });

    await user.save();

    // Generate tokens
    const tokens = this.generateTokens(user);

    // Return user without password hash
    const userResponse = user.toJSON();

    return {
      user: userResponse,
      tokens,
    };
  }

  /**
   * Create a new admin user (can only be called by existing admins)
   */
  async createAdmin(
    userData: Omit<UserRegistration, 'role'>,
    createdByAdminId: string
  ): Promise<AuthResponse> {
    // Check if user already exists
    const existingUser = await User.findOne({
      email: userData.email.toLowerCase(),
    });
    if (existingUser) {
      throw new AppError('User with this email already exists', 409);
    }

    // Verify the creating user is an admin
    const creatingAdmin = await User.findById(createdByAdminId);
    if (!creatingAdmin || creatingAdmin.role !== 'admin') {
      throw new AppError('Only admins can create admin accounts', 403);
    }

    // Hash password using bcrypt
    const passwordHash = await User.hashPassword(userData.password);

    // Create new admin user
    const user = new User({
      email: userData.email.toLowerCase(),
      passwordHash,
      firstName: userData.firstName,
      lastName: userData.lastName,
      role: 'admin',
      location: userData.location,
      isVerified: true, // Admins are automatically verified
    });

    await user.save();

    // Generate tokens
    const tokens = this.generateTokens(user);

    // Return user without password hash
    const userResponse = user.toJSON();

    return {
      user: userResponse,
      tokens,
    };
  }

  /**
   * Login user with email and password
   */
  async login(credentials: LoginCredentials): Promise<AuthResponse> {
    // Find user by email
    const user = await User.findOne({
      email: credentials.email.toLowerCase(),
      isActive: true,
    });

    if (!user) {
      throw new AppError('Invalid email or password', 401);
    }

    // Verify password
    const isPasswordValid = await user.comparePassword(credentials.password);
    if (!isPasswordValid) {
      throw new AppError('Invalid email or password', 401);
    }

    // Generate tokens
    const tokens = this.generateTokens(user);

    // Return user without password hash
    const userResponse = user.toJSON();

    return {
      user: userResponse,
      tokens,
    };
  }

  /**
   * Refresh access token using refresh token
   */
  async refreshToken(refreshToken: string): Promise<TokenPair> {
    try {
      // Verify refresh token
      const decoded = jwt.verify(refreshToken, config.JWT_REFRESH_SECRET) as {
        userId: string;
      };

      // Find user
      const user = await User.findById(decoded.userId);
      if (!user || !user.isActive) {
        throw new AppError('Invalid refresh token', 401);
      }

      // Generate new tokens
      return this.generateTokens(user);
    } catch (error) {
      if (error instanceof jwt.JsonWebTokenError) {
        throw new AppError('Invalid refresh token', 401);
      }
      throw error;
    }
  }

  /**
   * Verify JWT access token
   */
  async verifyToken(token: string): Promise<UserPayload> {
    try {
      const decoded = jwt.verify(
        token,
        config.JWT_ACCESS_SECRET
      ) as UserPayload;

      // Verify user still exists and is active
      const user = await User.findById(decoded.userId);
      if (!user || !user.isActive) {
        throw new AppError('User not found or inactive', 401);
      }

      return decoded;
    } catch (error) {
      if (error instanceof jwt.JsonWebTokenError) {
        throw new AppError('Invalid access token', 401);
      }
      throw error;
    }
  }

  /**
   * Handle Google OAuth authentication
   */
  async googleOAuth(user: IUser): Promise<AuthResponse> {
    // Generate tokens for the OAuth user
    const tokens = this.generateTokens(user);

    // Return user without sensitive information
    const userResponse = user.toJSON();

    return {
      user: userResponse,
      tokens,
    };
  }

  /**
   * Link Google account to existing user
   */
  async linkGoogleAccount(userId: string, googleId: string): Promise<void> {
    const user = await User.findById(userId);
    if (!user) {
      throw new AppError('User not found', 404);
    }

    // Check if Google ID is already linked to another account
    const existingGoogleUser = await User.findOne({ googleId });
    if (existingGoogleUser && existingGoogleUser._id.toString() !== userId) {
      throw new AppError(
        'Google account is already linked to another user',
        409
      );
    }

    // Link Google account
    user.googleId = googleId;
    user.isVerified = true; // Google accounts are considered verified
    await user.save();
  }

  /**
   * Unlink Google account from user
   */
  async unlinkGoogleAccount(userId: string): Promise<void> {
    const user = await User.findById(userId);
    if (!user) {
      throw new AppError('User not found', 404);
    }

    if (!user.googleId) {
      throw new AppError('Google account is not linked', 400);
    }

    // Ensure user has a password before unlinking Google account
    if (!user.passwordHash || user.passwordHash === 'oauth_user_no_password') {
      throw new AppError(
        'Cannot unlink Google account without setting a password first',
        400
      );
    }

    // Unlink Google account
    user.googleId = null as any;
    await user.save();
  }

  /**
   * Logout user (in a stateless JWT system, this is mainly for client-side cleanup)
   */
  async logout(userId: string): Promise<void> {
    // In a stateless JWT system, we don't need to do anything server-side
    // This method exists for consistency and future token blacklisting if needed

    // Verify user exists
    const user = await User.findById(userId);
    if (!user) {
      throw new AppError('User not found', 404);
    }

    // For now, just return success
    // In the future, we could implement token blacklisting here
    return;
  }
}

export const authService = new AuthService();
