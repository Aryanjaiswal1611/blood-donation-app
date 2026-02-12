import request from 'supertest';
import { MongoMemoryServer } from 'mongodb-memory-server';
import mongoose from 'mongoose';
import { App } from '../../app';
import { User } from '../../models/User';
import { DonorProfile } from '../../models/DonorProfile';
import { SeekerProfile } from '../../models/SeekerProfile';
import { BloodRequest } from '../../models/BloodRequest';
import { ChatRoom } from '../../models/ChatRoom';
import { Message } from '../../models/Message';
import { AdminAuditLog } from '../../models/AdminAuditLog';

describe('Compliance Routes', () => {
  let app: App;
  let mongoServer: MongoMemoryServer;
  let userToken: string;
  let adminToken: string;
  let userId: string;
  let adminId: string;

  beforeAll(async () => {
    mongoServer = await MongoMemoryServer.create();
    const mongoUri = mongoServer.getUri();

    // Set test environment variables
    process.env.MONGODB_URI = mongoUri;
    process.env.JWT_ACCESS_SECRET = 'test-access-secret-key-32-chars-long';
    process.env.JWT_REFRESH_SECRET = 'test-refresh-secret-key-32-chars-long';
    process.env.ENCRYPTION_KEY = 'test-encryption-key-32-chars-long';
    process.env.EMAIL_FROM = 'test@example.com';
    process.env.NODE_ENV = 'test';

    await mongoose.connect(mongoUri);
    app = new App();
  });

  afterAll(async () => {
    await mongoose.disconnect();
    await mongoServer.stop();
  });

  beforeEach(async () => {
    // Clean up database
    await User.deleteMany({});
    await DonorProfile.deleteMany({});
    await SeekerProfile.deleteMany({});
    await BloodRequest.deleteMany({});
    await ChatRoom.deleteMany({});
    await Message.deleteMany({});
    await AdminAuditLog.deleteMany({});

    // Create test user
    const userResponse = await request(app.server)
      .post('/api/auth/register')
      .send({
        email: 'testuser@example.com',
        password: 'Password123!',
        firstName: 'Test',
        lastName: 'User',
        role: 'donor',
        bloodGroup: 'O+',
        location: {
          city: 'Test City',
          state: 'Test State',
          country: 'Test Country',
          coordinates: [0, 0],
        },
      });

    userToken = userResponse.body.data.accessToken;
    userId = userResponse.body.data.user._id;

    // Create admin user
    const adminUser = await User.create({
      email: 'admin@example.com',
      passwordHash: await User.hashPassword('AdminPass123!'),
      firstName: 'Admin',
      lastName: 'User',
      role: 'admin',
      isVerified: true,
      location: {
        city: 'Admin City',
        state: 'Admin State',
        country: 'Admin Country',
        coordinates: [0, 0],
      },
    });

    adminId = adminUser._id.toString();

    const adminLoginResponse = await request(app.server)
      .post('/api/auth/login')
      .send({
        email: 'admin@example.com',
        password: 'AdminPass123!',
      });

    adminToken = adminLoginResponse.body.data.accessToken;
  });

  describe('GET /api/compliance/export-data', () => {
    it('should export user data successfully', async () => {
      const response = await request(app.server)
        .get('/api/compliance/export-data')
        .set('Authorization', `Bearer ${userToken}`);

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(response.body.data).toBeDefined();
      expect(response.body.data.user).toBeDefined();
      expect(response.body.data.user.email).toBe('testuser@example.com');
      expect(response.body.data.format).toBe('json');
    });

    it('should not include password hash in export', async () => {
      const response = await request(app.server)
        .get('/api/compliance/export-data')
        .set('Authorization', `Bearer ${userToken}`);

      expect(response.status).toBe(200);
      expect(response.body.data.user.passwordHash).toBeUndefined();
    });

    it('should require authentication', async () => {
      const response = await request(app.server)
        .get('/api/compliance/export-data');

      expect(response.status).toBe(401);
    });
  });

  describe('DELETE /api/compliance/delete-account', () => {
    it('should delete user account successfully', async () => {
      const response = await request(app.server)
        .delete('/api/compliance/delete-account')
        .set('Authorization', `Bearer ${userToken}`)
        .send({
          reason: 'No longer need the service',
          confirmEmail: 'testuser@example.com',
        });

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(response.body.data.deletionResult).toBeDefined();

      // Verify user is deleted
      const deletedUser = await User.findById(userId);
      expect(deletedUser).toBeNull();
    });

    it('should fail with incorrect email confirmation', async () => {
      const response = await request(app.server)
        .delete('/api/compliance/delete-account')
        .set('Authorization', `Bearer ${userToken}`)
        .send({
          reason: 'Test deletion',
          confirmEmail: 'wrong@example.com',
        });

      expect(response.status).toBe(400);
      expect(response.body.message).toContain('Email confirmation does not match');
    });

    it('should require authentication', async () => {
      const response = await request(app.server)
        .delete('/api/compliance/delete-account')
        .send({
          reason: 'Test',
          confirmEmail: 'test@example.com',
        });

      expect(response.status).toBe(401);
    });
  });

  describe('POST /api/compliance/consent', () => {
    it('should record user consent successfully', async () => {
      const response = await request(app.server)
        .post('/api/compliance/consent')
        .set('Authorization', `Bearer ${userToken}`)
        .send({
          consentType: 'health_data',
          granted: true,
        });

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(response.body.message).toContain('granted');

      // Verify consent is logged
      const consentLog = await AdminAuditLog.findOne({
        action: 'consent_granted',
        targetUserId: new mongoose.Types.ObjectId(userId),
      });

      expect(consentLog).toBeDefined();
    });

    it('should record consent withdrawal', async () => {
      const response = await request(app.server)
        .post('/api/compliance/consent')
        .set('Authorization', `Bearer ${userToken}`)
        .send({
          consentType: 'marketing',
          granted: false,
        });

      expect(response.status).toBe(200);
      expect(response.body.message).toContain('withdrawn');
    });

    it('should reject invalid consent type', async () => {
      const response = await request(app.server)
        .post('/api/compliance/consent')
        .set('Authorization', `Bearer ${userToken}`)
        .send({
          consentType: 'invalid_type',
          granted: true,
        });

      expect(response.status).toBe(400);
      expect(response.body.message).toContain('Invalid consent type');
    });

    it('should require authentication', async () => {
      const response = await request(app.server)
        .post('/api/compliance/consent')
        .send({
          consentType: 'health_data',
          granted: true,
        });

      expect(response.status).toBe(401);
    });
  });

  describe('GET /api/compliance/consent-history', () => {
    it('should retrieve user consent history', async () => {
      // Record some consents
      await request(app.server)
        .post('/api/compliance/consent')
        .set('Authorization', `Bearer ${userToken}`)
        .send({
          consentType: 'health_data',
          granted: true,
        });

      await request(app.server)
        .post('/api/compliance/consent')
        .set('Authorization', `Bearer ${userToken}`)
        .send({
          consentType: 'location_sharing',
          granted: true,
        });

      const response = await request(app.server)
        .get('/api/compliance/consent-history')
        .set('Authorization', `Bearer ${userToken}`);

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(response.body.data.consentHistory).toBeDefined();
      expect(response.body.data.consentHistory.length).toBeGreaterThan(0);
    });

    it('should require authentication', async () => {
      const response = await request(app.server)
        .get('/api/compliance/consent-history');

      expect(response.status).toBe(401);
    });
  });

  describe('GET /api/compliance/privacy-policy', () => {
    it('should return privacy policy information', async () => {
      const response = await request(app.server)
        .get('/api/compliance/privacy-policy');

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(response.body.data.version).toBeDefined();
      expect(response.body.data.url).toBeDefined();
    });
  });

  describe('GET /api/compliance/terms-of-service', () => {
    it('should return terms of service information', async () => {
      const response = await request(app.server)
        .get('/api/compliance/terms-of-service');

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(response.body.data.version).toBeDefined();
      expect(response.body.data.url).toBeDefined();
    });
  });

  describe('GET /api/compliance/data-retention-policy', () => {
    it('should return data retention policy', async () => {
      const response = await request(app.server)
        .get('/api/compliance/data-retention-policy');

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(response.body.data.policy).toBeDefined();
      expect(response.body.data.legalBasis).toBeDefined();
    });
  });

  describe('GET /api/compliance/report', () => {
    it('should generate compliance report for admins', async () => {
      const startDate = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString();
      const endDate = new Date().toISOString();

      const response = await request(app.server)
        .get('/api/compliance/report')
        .set('Authorization', `Bearer ${adminToken}`)
        .query({ startDate, endDate });

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(response.body.data.reportPeriod).toBeDefined();
      expect(response.body.data.gdprRequests).toBeDefined();
    });

    it('should require admin role', async () => {
      const startDate = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString();
      const endDate = new Date().toISOString();

      const response = await request(app.server)
        .get('/api/compliance/report')
        .set('Authorization', `Bearer ${userToken}`)
        .query({ startDate, endDate });

      expect(response.status).toBe(403);
    });

    it('should require date parameters', async () => {
      const response = await request(app.server)
        .get('/api/compliance/report')
        .set('Authorization', `Bearer ${adminToken}`);

      expect(response.status).toBe(400);
      expect(response.body.message).toContain('required');
    });
  });

  describe('GET /api/compliance/hipaa-check', () => {
    it('should perform HIPAA compliance check for admins', async () => {
      const response = await request(app.server)
        .get('/api/compliance/hipaa-check')
        .set('Authorization', `Bearer ${adminToken}`);

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(response.body.data.compliant).toBeDefined();
      expect(response.body.data.issues).toBeDefined();
      expect(response.body.data.recommendations).toBeDefined();
    });

    it('should require admin role', async () => {
      const response = await request(app.server)
        .get('/api/compliance/hipaa-check')
        .set('Authorization', `Bearer ${userToken}`);

      expect(response.status).toBe(403);
    });
  });

  describe('GET /api/compliance/audit-trail', () => {
    it('should retrieve audit trail for admins', async () => {
      // Create some audit logs
      await AdminAuditLog.create({
        action: 'phi_access_read',
        adminId: new mongoose.Types.ObjectId(adminId),
        targetUserId: new mongoose.Types.ObjectId(userId),
        details: 'Test audit log',
        timestamp: new Date(),
      });

      const response = await request(app.server)
        .get('/api/compliance/audit-trail')
        .set('Authorization', `Bearer ${adminToken}`);

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(response.body.data.auditTrail).toBeDefined();
    });

    it('should filter audit trail by user', async () => {
      const response = await request(app.server)
        .get('/api/compliance/audit-trail')
        .set('Authorization', `Bearer ${adminToken}`)
        .query({ userId });

      expect(response.status).toBe(200);
      expect(response.body.data.auditTrail).toBeDefined();
    });

    it('should require admin role', async () => {
      const response = await request(app.server)
        .get('/api/compliance/audit-trail')
        .set('Authorization', `Bearer ${userToken}`);

      expect(response.status).toBe(403);
    });
  });

  describe('GET /api/compliance/encryption-status', () => {
    it('should verify encryption compliance for admins', async () => {
      const response = await request(app.server)
        .get('/api/compliance/encryption-status')
        .set('Authorization', `Bearer ${adminToken}`);

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(response.body.data.compliant).toBeDefined();
      expect(response.body.data.details).toBeDefined();
    });

    it('should require admin role', async () => {
      const response = await request(app.server)
        .get('/api/compliance/encryption-status')
        .set('Authorization', `Bearer ${userToken}`);

      expect(response.status).toBe(403);
    });
  });

  describe('GET /api/compliance/comprehensive-report', () => {
    it('should generate comprehensive compliance report for admins', async () => {
      const startDate = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString();
      const endDate = new Date().toISOString();

      const response = await request(app.server)
        .get('/api/compliance/comprehensive-report')
        .set('Authorization', `Bearer ${adminToken}`)
        .query({ startDate, endDate });

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(response.body.data.reportPeriod).toBeDefined();
      expect(response.body.data.hipaaCompliance).toBeDefined();
      expect(response.body.data.metrics).toBeDefined();
      expect(response.body.data.overallStatus).toBeDefined();
    });

    it('should require admin role', async () => {
      const startDate = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString();
      const endDate = new Date().toISOString();

      const response = await request(app.server)
        .get('/api/compliance/comprehensive-report')
        .set('Authorization', `Bearer ${userToken}`)
        .query({ startDate, endDate });

      expect(response.status).toBe(403);
    });
  });
});
