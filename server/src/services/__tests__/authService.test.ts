import { MongoMemoryServer } from 'mongodb-memory-server';
import mongoose from 'mongoose';
import { authService } from '../authService';
import { User } from '../../models/User';
import { AppError } from '../../utils/AppError';

describe('AuthService', () => {
  let mongoServer: MongoMemoryServer;

  beforeAll(async () => {
    mongoServer = await MongoMemoryServer.create();
    const mongoUri = mongoServer.getUri();
    await mongoose.connect(mongoUri);
  });

  afterAll(async () => {
    await mongoose.disconnect();
    await mongoServer.stop();
  });

  beforeEach(async () => {
    await User.deleteMany({});
  });

  const validUserData = {
    email: 'test@example.com',
    password: 'TestPassword123!',
    firstName: 'John',
    lastName: 'Doe',
    role: 'donor' as const,
    location: {
      city: 'New York',
      state: 'NY',
      country: 'USA',
      coordinates: [-74.006, 40.7128] as [number, number],
    },
  };

  describe('register', () => {
    it('should register a new user successfully', async () => {
      const result = await authService.register(validUserData);

      expect(result.user.email).toBe(validUserData.email);
      expect(result.user.firstName).toBe(validUserData.firstName);
      expect(result.user.lastName).toBe(validUserData.lastName);
      expect(result.user.role).toBe(validUserData.role);
      expect(result.tokens.accessToken).toBeDefined();
      expect(result.tokens.refreshToken).toBeDefined();

      // Verify user was saved to database
      const savedUser = await User.findOne({ email: validUserData.email });
      expect(savedUser).toBeTruthy();
      expect(savedUser?.passwordHash).not.toBe(validUserData.password);
      expect(savedUser?.passwordHash.startsWith('$2b$')).toBe(true);
    });

    it('should throw error if user already exists', async () => {
      await authService.register(validUserData);

      await expect(authService.register(validUserData)).rejects.toThrow(
        new AppError('User with this email already exists', 409)
      );
    });

    it('should hash password using bcrypt', async () => {
      const result = await authService.register(validUserData);
      
      const savedUser = await User.findById(result.user._id);
      expect(savedUser?.passwordHash).not.toBe(validUserData.password);
      expect(savedUser?.passwordHash.startsWith('$2b$')).toBe(true);
      expect(savedUser?.passwordHash.length).toBe(60); // bcrypt hash length
    });

    it('should convert email to lowercase', async () => {
      const userData = { ...validUserData, email: 'TEST@EXAMPLE.COM' };
      const result = await authService.register(userData);

      expect(result.user.email).toBe('test@example.com');
    });
  });

  describe('login', () => {
    beforeEach(async () => {
      await authService.register(validUserData);
    });

    it('should login with valid credentials', async () => {
      const credentials = {
        email: validUserData.email,
        password: validUserData.password,
      };

      const result = await authService.login(credentials);

      expect(result.user.email).toBe(validUserData.email);
      expect(result.tokens.accessToken).toBeDefined();
      expect(result.tokens.refreshToken).toBeDefined();
    });

    it('should throw error with invalid email', async () => {
      const credentials = {
        email: 'nonexistent@example.com',
        password: validUserData.password,
      };

      await expect(authService.login(credentials)).rejects.toThrow(
        new AppError('Invalid email or password', 401)
      );
    });

    it('should throw error with invalid password', async () => {
      const credentials = {
        email: validUserData.email,
        password: 'wrongpassword',
      };

      await expect(authService.login(credentials)).rejects.toThrow(
        new AppError('Invalid email or password', 401)
      );
    });

    it('should not login inactive user', async () => {
      await User.findOneAndUpdate(
        { email: validUserData.email },
        { isActive: false }
      );

      const credentials = {
        email: validUserData.email,
        password: validUserData.password,
      };

      await expect(authService.login(credentials)).rejects.toThrow(
        new AppError('Invalid email or password', 401)
      );
    });

    it('should handle case-insensitive email login', async () => {
      const credentials = {
        email: 'TEST@EXAMPLE.COM',
        password: validUserData.password,
      };

      const result = await authService.login(credentials);
      expect(result.user.email).toBe(validUserData.email);
    });
  });

  describe('refreshToken', () => {
    let refreshToken: string;

    beforeEach(async () => {
      const result = await authService.register(validUserData);
      refreshToken = result.tokens.refreshToken;
    });

    it('should refresh tokens with valid refresh token', async () => {
      const result = await authService.refreshToken(refreshToken);

      expect(result.accessToken).toBeDefined();
      expect(result.refreshToken).toBeDefined();
      expect(result.accessToken).not.toBe(refreshToken);
    });

    it('should throw error with invalid refresh token', async () => {
      const invalidToken = 'invalid.token.here';

      await expect(authService.refreshToken(invalidToken)).rejects.toThrow(
        new AppError('Invalid refresh token', 401)
      );
    });

    it('should throw error if user no longer exists', async () => {
      await User.deleteMany({});

      await expect(authService.refreshToken(refreshToken)).rejects.toThrow(
        new AppError('Invalid refresh token', 401)
      );
    });

    it('should throw error if user is inactive', async () => {
      await User.findOneAndUpdate(
        { email: validUserData.email },
        { isActive: false }
      );

      await expect(authService.refreshToken(refreshToken)).rejects.toThrow(
        new AppError('Invalid refresh token', 401)
      );
    });
  });

  describe('verifyToken', () => {
    let accessToken: string;

    beforeEach(async () => {
      const result = await authService.register(validUserData);
      accessToken = result.tokens.accessToken;
    });

    it('should verify valid access token', async () => {
      const result = await authService.verifyToken(accessToken);

      expect(result.email).toBe(validUserData.email);
      expect(result.role).toBe(validUserData.role);
      expect(result.userId).toBeDefined();
      expect(result.isVerified).toBe(false);
    });

    it('should throw error with invalid access token', async () => {
      const invalidToken = 'invalid.token.here';

      await expect(authService.verifyToken(invalidToken)).rejects.toThrow(
        new AppError('Invalid access token', 401)
      );
    });

    it('should throw error if user no longer exists', async () => {
      await User.deleteMany({});

      await expect(authService.verifyToken(accessToken)).rejects.toThrow(
        new AppError('User not found or inactive', 401)
      );
    });

    it('should throw error if user is inactive', async () => {
      await User.findOneAndUpdate(
        { email: validUserData.email },
        { isActive: false }
      );

      await expect(authService.verifyToken(accessToken)).rejects.toThrow(
        new AppError('User not found or inactive', 401)
      );
    });
  });

  describe('logout', () => {
    let userId: string;

    beforeEach(async () => {
      const result = await authService.register(validUserData);
      userId = result.user._id.toString();
    });

    it('should logout successfully with valid user ID', async () => {
      await expect(authService.logout(userId)).resolves.toBeUndefined();
    });

    it('should throw error with invalid user ID', async () => {
      const invalidUserId = new mongoose.Types.ObjectId().toString();

      await expect(authService.logout(invalidUserId)).rejects.toThrow(
        new AppError('User not found', 404)
      );
    });
  });
});