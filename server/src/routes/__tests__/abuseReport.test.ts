import request from 'supertest';
import { MongoMemoryServer } from 'mongodb-memory-server';
import mongoose from 'mongoose';
import App from '../../app';
import { User } from '../../models/User';
import { AbuseReport } from '../../models/AbuseReport';
import jwt from 'jsonwebtoken';
import { config } from '../../config/environment';

describe('Abuse Report Routes', () => {
  let app: any;
  let mongoServer: MongoMemoryServer;
  let userToken: string;
  let adminToken: string;
  let testUser: any;
  let testReportedUser: any;
  let testAdmin: any;

  beforeAll(async () => {
    // Start in-memory MongoDB
    mongoServer = await MongoMemoryServer.create();
    const mongoUri = mongoServer.getUri();
    await mongoose.connect(mongoUri);

    // Initialize app
    const appInstance = new App();
    app = appInstance.app;
  });

  afterAll(async () => {
    await mongoose.disconnect();
    await mongoServer.stop();
  });

  beforeEach(async () => {
    // Clear database
    await User.deleteMany({});
    await AbuseReport.deleteMany({});

    // Create test users
    testUser = await User.create({
      email: 'reporter@test.com',
      passwordHash: 'hashedpassword',
      firstName: 'Test',
      lastName: 'Reporter',
      role: 'donor',
      location: {
        city: 'Test City',
        state: 'Test State',
        country: 'Test Country',
        coordinates: [-74.006, 40.7128],
      },
    });

    testReportedUser = await User.create({
      email: 'reported@test.com',
      passwordHash: 'hashedpassword',
      firstName: 'Reported',
      lastName: 'User',
      role: 'seeker',
      location: {
        city: 'Test City',
        state: 'Test State',
        country: 'Test Country',
        coordinates: [-74.006, 40.7128],
      },
    });

    testAdmin = await User.create({
      email: 'admin@test.com',
      passwordHash: 'hashedpassword',
      firstName: 'Admin',
      lastName: 'User',
      role: 'admin',
      location: {
        city: 'Test City',
        state: 'Test State',
        country: 'Test Country',
        coordinates: [-74.006, 40.7128],
      },
    });

    // Generate tokens using JWT directly (for testing purposes)
    const userPayload = {
      userId: testUser._id.toString(),
      email: testUser.email,
      role: testUser.role,
      isVerified: testUser.isVerified,
    };
    
    const adminPayload = {
      userId: testAdmin._id.toString(),
      email: testAdmin.email,
      role: testAdmin.role,
      isVerified: testAdmin.isVerified,
    };

    userToken = jwt.sign(userPayload, config.JWT_ACCESS_SECRET, { expiresIn: '1h' });
    adminToken = jwt.sign(adminPayload, config.JWT_ACCESS_SECRET, { expiresIn: '1h' });
  });

  describe('POST /api/abuse-reports', () => {
    it('should create a new abuse report successfully', async () => {
      const reportData = {
        reportedUserId: testReportedUser._id.toString(),
        type: 'harassment',
        description: 'This user was harassing me in chat messages.',
        evidence: {
          additionalInfo: 'They sent multiple threatening messages.',
        },
      };

      const response = await request(app)
        .post('/api/abuse-reports')
        .set('Authorization', `Bearer ${userToken}`)
        .send(reportData)
        .expect(201);

      expect(response.body.success).toBe(true);
      expect(response.body.message).toContain('submitted successfully');
      expect(response.body.data.reportId).toBeDefined();
      expect(response.body.data.status).toBe('pending');
      expect(response.body.data.priority).toBe('high'); // harassment is high priority

      // Verify report was created in database
      const report = await AbuseReport.findById(response.body.data.reportId);
      expect(report).toBeTruthy();
      expect(report?.reporterId.toString()).toBe(testUser._id.toString());
      expect(report?.reportedUserId.toString()).toBe(testReportedUser._id.toString());
      expect(report?.type).toBe('harassment');
      expect(report?.description).toBe(reportData.description);
    });

    it('should set correct priority based on report type', async () => {
      const testCases = [
        { type: 'harassment', expectedPriority: 'high' },
        { type: 'inappropriate_content', expectedPriority: 'high' },
        { type: 'fake_profile', expectedPriority: 'urgent' },
        { type: 'spam', expectedPriority: 'low' },
        { type: 'other', expectedPriority: 'medium' },
      ];

      for (const testCase of testCases) {
        const reportData = {
          reportedUserId: testReportedUser._id.toString(),
          type: testCase.type,
          description: `Test report for ${testCase.type}`,
        };

        const response = await request(app)
          .post('/api/abuse-reports')
          .set('Authorization', `Bearer ${userToken}`)
          .send(reportData)
          .expect(201);

        expect(response.body.data.priority).toBe(testCase.expectedPriority);
      }
    });

    it('should prevent self-reporting', async () => {
      const reportData = {
        reportedUserId: testUser._id.toString(), // Same as reporter
        type: 'harassment',
        description: 'Trying to report myself',
      };

      const response = await request(app)
        .post('/api/abuse-reports')
        .set('Authorization', `Bearer ${userToken}`)
        .send(reportData)
        .expect(400);

      expect(response.body.message).toContain('Cannot report yourself');
    });

    it('should prevent duplicate reports within 24 hours', async () => {
      const reportData = {
        reportedUserId: testReportedUser._id.toString(),
        type: 'spam',
        description: 'First report',
      };

      // Create first report
      await request(app)
        .post('/api/abuse-reports')
        .set('Authorization', `Bearer ${userToken}`)
        .send(reportData)
        .expect(201);

      // Try to create duplicate report
      const duplicateData = {
        ...reportData,
        description: 'Duplicate report',
      };

      const response = await request(app)
        .post('/api/abuse-reports')
        .set('Authorization', `Bearer ${userToken}`)
        .send(duplicateData)
        .expect(400);

      expect(response.body.message).toContain('already reported this user');
    });

    it('should require authentication', async () => {
      const reportData = {
        reportedUserId: testReportedUser._id.toString(),
        type: 'harassment',
        description: 'Test report',
      };

      await request(app)
        .post('/api/abuse-reports')
        .send(reportData)
        .expect(401);
    });

    it('should validate required fields', async () => {
      const invalidData = {
        reportedUserId: testReportedUser._id.toString(),
        type: 'harassment',
        // Missing description
      };

      const response = await request(app)
        .post('/api/abuse-reports')
        .set('Authorization', `Bearer ${userToken}`)
        .send(invalidData)
        .expect(400);

      expect(response.body.error).toBe('Validation failed');
    });

    it('should validate report type', async () => {
      const invalidData = {
        reportedUserId: testReportedUser._id.toString(),
        type: 'invalid_type',
        description: 'Test report',
      };

      const response = await request(app)
        .post('/api/abuse-reports')
        .set('Authorization', `Bearer ${userToken}`)
        .send(invalidData)
        .expect(400);

      expect(response.body.error).toBe('Validation failed');
    });

    it('should handle non-existent reported user', async () => {
      const reportData = {
        reportedUserId: new mongoose.Types.ObjectId().toString(),
        type: 'harassment',
        description: 'Test report',
      };

      const response = await request(app)
        .post('/api/abuse-reports')
        .set('Authorization', `Bearer ${userToken}`)
        .send(reportData)
        .expect(404);

      expect(response.body.message).toContain('Reported user not found');
    });
  });

  describe('GET /api/abuse-reports/my-reports', () => {
    beforeEach(async () => {
      // Create test reports
      await AbuseReport.create({
        reporterId: testUser._id,
        reportedUserId: testReportedUser._id,
        type: 'harassment',
        description: 'Test report 1',
        status: 'pending',
        priority: 'high',
      });

      await AbuseReport.create({
        reporterId: testUser._id,
        reportedUserId: testReportedUser._id,
        type: 'spam',
        description: 'Test report 2',
        status: 'resolved',
        priority: 'low',
      });
    });

    it('should return user\'s reports with pagination', async () => {
      const response = await request(app)
        .get('/api/abuse-reports/my-reports')
        .set('Authorization', `Bearer ${userToken}`)
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data.reports).toHaveLength(2);
      expect(response.body.data.pagination).toBeDefined();
      expect(response.body.data.pagination.total).toBe(2);
    });

    it('should filter reports by status', async () => {
      const response = await request(app)
        .get('/api/abuse-reports/my-reports?status=pending')
        .set('Authorization', `Bearer ${userToken}`)
        .expect(200);

      expect(response.body.data.reports).toHaveLength(1);
      expect(response.body.data.reports[0].status).toBe('pending');
    });

    it('should require authentication', async () => {
      await request(app)
        .get('/api/abuse-reports/my-reports')
        .expect(401);
    });
  });

  describe('GET /api/abuse-reports/:id', () => {
    let testReport: any;

    beforeEach(async () => {
      testReport = await AbuseReport.create({
        reporterId: testUser._id,
        reportedUserId: testReportedUser._id,
        type: 'harassment',
        description: 'Test report',
        status: 'pending',
        priority: 'high',
      });
    });

    it('should return report details for reporter', async () => {
      const response = await request(app)
        .get(`/api/abuse-reports/${testReport._id}`)
        .set('Authorization', `Bearer ${userToken}`)
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data.report._id).toBe(testReport._id.toString());
      expect(response.body.data.report.description).toBe('Test report');
    });

    it('should return report details for admin', async () => {
      const response = await request(app)
        .get(`/api/abuse-reports/${testReport._id}`)
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data.report._id).toBe(testReport._id.toString());
    });

    it('should deny access to non-reporter/non-admin', async () => {
      // Create another user
      const otherUser = await User.create({
        email: 'other@test.com',
        passwordHash: 'hashedpassword',
        firstName: 'Other',
        lastName: 'User',
        role: 'donor',
        location: {
          city: 'Test City',
          state: 'Test State',
          country: 'Test Country',
          coordinates: [-74.006, 40.7128],
        },
      });

      const otherPayload = {
        userId: otherUser._id.toString(),
        email: otherUser.email,
        role: otherUser.role,
        isVerified: otherUser.isVerified,
      };

      const otherToken = jwt.sign(otherPayload, config.JWT_ACCESS_SECRET, { expiresIn: '1h' });

      await request(app)
        .get(`/api/abuse-reports/${testReport._id}`)
        .set('Authorization', `Bearer ${otherToken}`)
        .expect(403);
    });

    it('should handle non-existent report', async () => {
      const nonExistentId = new mongoose.Types.ObjectId();

      await request(app)
        .get(`/api/abuse-reports/${nonExistentId}`)
        .set('Authorization', `Bearer ${userToken}`)
        .expect(404);
    });

    it('should require authentication', async () => {
      await request(app)
        .get(`/api/abuse-reports/${testReport._id}`)
        .expect(401);
    });
  });
});