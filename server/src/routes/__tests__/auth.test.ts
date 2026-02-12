import request from 'supertest';
import { MongoMemoryServer } from 'mongodb-memory-server';
import mongoose from 'mongoose';
import { App } from '../../app';
import { User } from '../../models/User';
import { authService } from '../../services/authService';

describe('Auth Routes Integration Tests', () => {
  let app: App;
  let mongoServer: MongoMemoryServer;

  beforeAll(async () => {
    mongoServer = await MongoMemoryServer.create();
    const mongoUri = mongoServer.getUri();
    
    // Set test environment variables
    process.env.MONGODB_URI = mongoUri;
    process.env.JWT_ACCESS_SECRET = 'test-access-secret-key-32-chars-long';
    process.env.JWT_REFRESH_SECRET = 'test-refresh-secret-key-32-chars-long';
    process.env.ENCRYPTION_KEY = 'test-encryption-key-32-chars-long';
    process.env.EMAIL_FROM = 'test@example.com';
    process.env.NODE_ENV = 'test'; // Set to test environment
    
    await mongoose.connect(mongoUri);
    app = new App();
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
    role: 'donor',
    bloodGroup: 'O+', // Required for donors
    location: {
      city: 'New York',
      state: 'NY',
      country: 'USA',
      coordinates: [-74.006, 40.7128],
    },
  };

  describe('POST /api/auth/register', () => {
    it('should register a new user successfully', async () => {
      const response = await request(app.app)
        .post('/api/auth/register')
        .send(validUserData)
        .expect(201);

      expect(response.body.success).toBe(true);
      expect(response.body.message).toBe('User registered successfully');
      expect(response.body.data.user.email).toBe(validUserData.email);
      expect(response.body.data.user.firstName).toBe(validUserData.firstName);
      expect(response.body.data.user.lastName).toBe(validUserData.lastName);
      expect(response.body.data.user.role).toBe(validUserData.role);
      expect(response.body.data.accessToken).toBeDefined();
      expect(response.body.data.user.passwordHash).toBeUndefined();

      // Check that refresh token cookie is set
      const cookies = response.headers['set-cookie'] as unknown as string[];
      expect(cookies).toBeDefined();
      if (cookies) {
        expect(cookies.some((cookie: string) => cookie.startsWith('refreshToken='))).toBe(true);
      }
    });

    it('should return 409 if user already exists', async () => {
      await request(app.app)
        .post('/api/auth/register')
        .send(validUserData)
        .expect(201);

      const response = await request(app.app)
        .post('/api/auth/register')
        .send(validUserData)
        .expect(409);

      expect(response.body.success).toBeFalsy();
    });

    it('should validate required fields', async () => {
      const invalidData = { ...validUserData };
      delete (invalidData as any).email;

      const response = await request(app.app)
        .post('/api/auth/register')
        .send(invalidData)
        .expect(400);

      expect(response.body.error).toBe('Validation failed');
      expect(response.body.details).toBeDefined();
    });

    it('should validate email format', async () => {
      const invalidData = { ...validUserData, email: 'invalid-email' };

      const response = await request(app.app)
        .post('/api/auth/register')
        .send(invalidData)
        .expect(400);

      expect(response.body.error).toBe('Validation failed');
    });

    it('should validate password strength', async () => {
      const invalidData = { ...validUserData, password: 'weak' };

      const response = await request(app.app)
        .post('/api/auth/register')
        .send(invalidData)
        .expect(400);

      expect(response.body.error).toBe('Validation failed');
    });

    it('should validate location coordinates', async () => {
      const invalidData = {
        ...validUserData,
        location: {
          ...validUserData.location,
          coordinates: [200, 100], // Invalid coordinates
        },
      };

      const response = await request(app.app)
        .post('/api/auth/register')
        .send(invalidData)
        .expect(400);

      expect(response.body.error).toContain('Validation');
    });
  });

  describe('POST /api/auth/login', () => {
    beforeEach(async () => {
      await request(app.app)
        .post('/api/auth/register')
        .send(validUserData);
    });

    it('should login with valid credentials', async () => {
      const loginData = {
        email: validUserData.email,
        password: validUserData.password,
      };

      const response = await request(app.app)
        .post('/api/auth/login')
        .send(loginData)
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.message).toBe('Login successful');
      expect(response.body.data.user.email).toBe(validUserData.email);
      expect(response.body.data.accessToken).toBeDefined();

      // Check that refresh token cookie is set
      const cookies = response.headers['set-cookie'] as unknown as string[];
      expect(cookies).toBeDefined();
      if (cookies) {
        expect(cookies.some((cookie: string) => cookie.startsWith('refreshToken='))).toBe(true);
      }
    });

    it('should return 401 with invalid email', async () => {
      const loginData = {
        email: 'nonexistent@example.com',
        password: validUserData.password,
      };

      const response = await request(app.app)
        .post('/api/auth/login')
        .send(loginData)
        .expect(401);

      expect(response.body.success).toBeFalsy();
    });

    it('should return 401 with invalid password', async () => {
      const loginData = {
        email: validUserData.email,
        password: 'wrongpassword',
      };

      const response = await request(app.app)
        .post('/api/auth/login')
        .send(loginData)
        .expect(401);

      expect(response.body.success).toBeFalsy();
    });

    it('should handle case-insensitive email login', async () => {
      const loginData = {
        email: validUserData.email.toUpperCase(),
        password: validUserData.password,
      };

      const response = await request(app.app)
        .post('/api/auth/login')
        .send(loginData)
        .expect(200);

      expect(response.body.data.user.email).toBe(validUserData.email);
    });
  });

  describe('POST /api/auth/refresh', () => {
    let refreshToken: string;

    beforeEach(async () => {
      const registerResponse = await request(app.app)
        .post('/api/auth/register')
        .send(validUserData);

      // Extract refresh token from cookie
      const cookies = registerResponse.headers['set-cookie'] as unknown as string[];
      const refreshCookie = cookies?.find((cookie: string) => 
        cookie.startsWith('refreshToken=')
      );
      refreshToken = refreshCookie?.split('=')[1].split(';')[0] || '';
    });

    it('should refresh tokens with valid refresh token', async () => {
      const response = await request(app.app)
        .post('/api/auth/refresh')
        .set('Cookie', `refreshToken=${refreshToken}`)
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.message).toBe('Token refreshed successfully');
      expect(response.body.data.accessToken).toBeDefined();

      // Check that new refresh token cookie is set
      const cookies = response.headers['set-cookie'] as unknown as string[];
      expect(cookies).toBeDefined();
      if (cookies) {
        expect(cookies.some((cookie: string) => cookie.startsWith('refreshToken='))).toBe(true);
      }
    });

    it('should return 401 without refresh token', async () => {
      const response = await request(app.app)
        .post('/api/auth/refresh')
        .expect(401);

      expect(response.body.success).toBeFalsy();
    });

    it('should return 401 with invalid refresh token', async () => {
      const response = await request(app.app)
        .post('/api/auth/refresh')
        .set('Cookie', 'refreshToken=invalid.token.here')
        .expect(401);

      expect(response.body.success).toBeFalsy();
    });
  });

  describe('GET /api/auth/profile', () => {
    let accessToken: string;

    beforeEach(async () => {
      const registerResponse = await request(app.app)
        .post('/api/auth/register')
        .send(validUserData);

      accessToken = registerResponse.body.data.accessToken;
    });

    it('should get user profile with valid token', async () => {
      const response = await request(app.app)
        .get('/api/auth/profile')
        .set('Authorization', `Bearer ${accessToken}`)
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data.user.email).toBe(validUserData.email);
      expect(response.body.data.user.firstName).toBe(validUserData.firstName);
      expect(response.body.data.user.passwordHash).toBeUndefined();
    });

    it('should return 401 without token', async () => {
      const response = await request(app.app)
        .get('/api/auth/profile')
        .expect(401);

      expect(response.body.success).toBeFalsy();
    });

    it('should return 401 with invalid token', async () => {
      const response = await request(app.app)
        .get('/api/auth/profile')
        .set('Authorization', 'Bearer invalid.token.here')
        .expect(401);

      expect(response.body.success).toBeFalsy();
    });
  });

  describe('POST /api/auth/logout', () => {
    let accessToken: string;

    beforeEach(async () => {
      const registerResponse = await request(app.app)
        .post('/api/auth/register')
        .send(validUserData);

      accessToken = registerResponse.body.data.accessToken;
    });

    it('should logout successfully with valid token', async () => {
      const response = await request(app.app)
        .post('/api/auth/logout')
        .set('Authorization', `Bearer ${accessToken}`)
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.message).toBe('Logout successful');

      // Check that refresh token cookie is cleared
      const cookies = response.headers['set-cookie'] as unknown as string[];
      if (cookies) {
        const refreshCookie = cookies.find((cookie: string) => 
          cookie.startsWith('refreshToken=')
        );
        if (refreshCookie) {
          // Cookie should be expired (either Max-Age=0 or past Expires date)
          expect(refreshCookie).toMatch(/(Max-Age=0|Expires=.*1970)/);
        }
      }
    });

    it('should return 401 without token', async () => {
      const response = await request(app.app)
        .post('/api/auth/logout')
        .expect(401);

      expect(response.body.success).toBeFalsy();
    });
  });

  describe('PUT /api/auth/profile', () => {
    let accessToken: string;

    beforeEach(async () => {
      const registerResponse = await request(app.app)
        .post('/api/auth/register')
        .send(validUserData);

      accessToken = registerResponse.body.data.accessToken;
    });

    it('should update profile successfully', async () => {
      const updateData = {
        firstName: 'Jane',
        lastName: 'Smith',
        location: {
          city: 'Los Angeles',
          state: 'CA',
          country: 'USA',
          coordinates: [-118.2437, 34.0522],
        },
      };

      const response = await request(app.app)
        .put('/api/auth/profile')
        .set('Authorization', `Bearer ${accessToken}`)
        .send(updateData)
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.message).toBe('Profile updated successfully');
      expect(response.body.data.user.firstName).toBe(updateData.firstName);
      expect(response.body.data.user.lastName).toBe(updateData.lastName);
      expect(response.body.data.user.location.city).toBe(updateData.location.city);
    });

    it('should return 400 with no valid fields to update', async () => {
      const response = await request(app.app)
        .put('/api/auth/profile')
        .set('Authorization', `Bearer ${accessToken}`)
        .send({})
        .expect(400);

      expect(response.body.success).toBeFalsy();
    });

    it('should not allow updating restricted fields', async () => {
      const updateData = {
        email: 'newemail@example.com',
        role: 'admin',
        isVerified: true,
      };

      const response = await request(app.app)
        .put('/api/auth/profile')
        .set('Authorization', `Bearer ${accessToken}`)
        .send(updateData)
        .expect(400);

      expect(response.body.success).toBeFalsy();
    });
  });

  describe('Google OAuth Routes', () => {
    describe('GET /api/auth/google', () => {
      it('should redirect to Google OAuth when Google credentials are not configured', async () => {
        // Since we don't have Google credentials in test environment,
        // this will redirect to Google OAuth (302) or fail gracefully
        const response = await request(app.app)
          .get('/api/auth/google');

        // This could be either 302 (redirect to Google) or 500 (missing credentials)
        expect([302, 500]).toContain(response.status);
      });
    });

    describe('POST /api/auth/google/link', () => {
      let accessToken: string;
      let userId: string;

      beforeEach(async () => {
        const registerResponse = await request(app.app)
          .post('/api/auth/register')
          .send(validUserData);

        accessToken = registerResponse.body.data.accessToken;
        userId = registerResponse.body.data.user._id;
      });

      it('should require authentication', async () => {
        const response = await request(app.app)
          .post('/api/auth/google/link')
          .send({ googleId: 'test-google-id' })
          .expect(401);

        expect(response.body.success).toBeFalsy();
      });

      it('should require googleId parameter', async () => {
        const response = await request(app.app)
          .post('/api/auth/google/link')
          .set('Authorization', `Bearer ${accessToken}`)
          .send({})
          .expect(400);

        expect(response.body.success).toBeFalsy();
        expect(response.body.error).toBe('Google ID is required');
      });

      it('should link Google account successfully', async () => {
        const response = await request(app.app)
          .post('/api/auth/google/link')
          .set('Authorization', `Bearer ${accessToken}`)
          .send({ googleId: 'test-google-id-123' })
          .expect(200);

        expect(response.body.success).toBe(true);
        expect(response.body.message).toBe('Google account linked successfully');

        // Verify the user was updated in database
        const user = await User.findById(userId);
        expect(user?.googleId).toBe('test-google-id-123');
        expect(user?.isVerified).toBe(true);
      });

      it('should prevent linking same Google ID to different users', async () => {
        // First, link Google account to first user
        await request(app.app)
          .post('/api/auth/google/link')
          .set('Authorization', `Bearer ${accessToken}`)
          .send({ googleId: 'test-google-id-123' })
          .expect(200);

        // Create second user
        const secondUserData = {
          ...validUserData,
          email: 'second@example.com',
        };

        const secondUserResponse = await request(app.app)
          .post('/api/auth/register')
          .send(secondUserData);

        const secondAccessToken = secondUserResponse.body.data.accessToken;

        // Try to link same Google ID to second user
        const response = await request(app.app)
          .post('/api/auth/google/link')
          .set('Authorization', `Bearer ${secondAccessToken}`)
          .send({ googleId: 'test-google-id-123' })
          .expect(409);

        expect(response.body.success).toBeFalsy();
        expect(response.body.error).toBe('Google account is already linked to another user');
      });
    });

    describe('DELETE /api/auth/google/unlink', () => {
      let accessToken: string;
      let userId: string;

      beforeEach(async () => {
        const registerResponse = await request(app.app)
          .post('/api/auth/register')
          .send(validUserData);

        accessToken = registerResponse.body.data.accessToken;
        userId = registerResponse.body.data.user._id;

        // Link Google account first
        await request(app.app)
          .post('/api/auth/google/link')
          .set('Authorization', `Bearer ${accessToken}`)
          .send({ googleId: 'test-google-id-123' });
      });

      it('should require authentication', async () => {
        const response = await request(app.app)
          .delete('/api/auth/google/unlink')
          .expect(401);

        expect(response.body.success).toBeFalsy();
      });

      it('should unlink Google account successfully', async () => {
        const response = await request(app.app)
          .delete('/api/auth/google/unlink')
          .set('Authorization', `Bearer ${accessToken}`)
          .expect(200);

        expect(response.body.success).toBe(true);
        expect(response.body.message).toBe('Google account unlinked successfully');

        // Verify the user was updated in database
        const user = await User.findById(userId);
        expect(user?.googleId).toBeNull();
      });

      it('should return 400 if Google account is not linked', async () => {
        // First unlink the account
        await request(app.app)
          .delete('/api/auth/google/unlink')
          .set('Authorization', `Bearer ${accessToken}`)
          .expect(200);

        // Try to unlink again
        const response = await request(app.app)
          .delete('/api/auth/google/unlink')
          .set('Authorization', `Bearer ${accessToken}`)
          .expect(400);

        expect(response.body.success).toBeFalsy();
        expect(response.body.error).toBe('Google account is not linked');
      });
    });

    describe('OAuth User Creation', () => {
      it('should create OAuth user with proper defaults', async () => {
        // Create a user directly with Google OAuth data (simulating OAuth callback)
        const oauthUser = new User({
          email: 'oauth@example.com',
          firstName: 'OAuth',
          lastName: 'User',
          googleId: 'google-oauth-123',
          isVerified: true,
          role: 'seeker',
          location: {
            city: 'Unknown',
            state: 'Unknown',
            country: 'Unknown',
            coordinates: [0, 0],
          },
        });

        await oauthUser.save();

        expect(oauthUser.passwordHash).toBe('oauth_user_no_password');
        expect(oauthUser.isVerified).toBe(true);
        expect(oauthUser.googleId).toBe('google-oauth-123');

        // Test that OAuth user cannot login with password
        const canLogin = await oauthUser.comparePassword('any-password');
        expect(canLogin).toBe(false);
      });

      it('should prevent OAuth user from unlinking without password', async () => {
        // Create OAuth-only user
        const oauthUser = new User({
          email: 'oauth-only@example.com',
          firstName: 'OAuth',
          lastName: 'Only',
          googleId: 'google-oauth-456',
          isVerified: true,
          role: 'seeker',
          location: {
            city: 'Unknown',
            state: 'Unknown',
            country: 'Unknown',
            coordinates: [0, 0],
          },
        });

        await oauthUser.save();

        // Generate token for OAuth user
        const authResponse = await authService.googleOAuth(oauthUser);
        const oauthAccessToken = authResponse.tokens.accessToken;

        // Try to unlink Google account (should fail because no password is set)
        const response = await request(app.app)
          .delete('/api/auth/google/unlink')
          .set('Authorization', `Bearer ${oauthAccessToken}`)
          .expect(400);

        expect(response.body.success).toBeFalsy();
        expect(response.body.error).toBe('Cannot unlink Google account without setting a password first');
      });
    });
  });
});
