import request from 'supertest';
import { Express } from 'express';
import { User } from '../../models/User';
import { AdminAuditLog } from '../../models/AdminAuditLog';
import { AbuseReport } from '../../models/AbuseReport';
import { setupTestApp, cleanupTestApp, createTestUser, generateAuthToken } from '../../utils/testHelpers';

describe('Admin Routes', () => {
  let app: Express;
  let adminUser: any;
  let regularUser: any;
  let adminToken: string;
  let userToken: string;

  beforeAll(async () => {
    app = await setupTestApp();
  });

  afterAll(async () => {
    await cleanupTestApp();
  });

  beforeEach(async () => {
    // Create admin user
    adminUser = await createTestUser({
      email: 'admin@test.com',
      role: 'admin',
      isVerified: true,
    });
    adminToken = generateAuthToken(adminUser);

    // Create regular user
    regularUser = await createTestUser({
      email: 'user@test.com',
      role: 'donor',
    });
    userToken = generateAuthToken(regularUser);
  });

  afterEach(async () => {
    await User.deleteMany({});
    await AdminAuditLog.deleteMany({});
    await AbuseReport.deleteMany({});
  });

  describe('POST /api/admin/create-admin', () => {
    it('should create a new admin user when called by existing admin', async () => {
      const adminData = {
        email: 'newadmin@test.com',
        password: 'AdminPass123!',
        firstName: 'New',
        lastName: 'Admin',
        location: {
          city: 'Test City',
          state: 'Test State',
          country: 'Test Country',
          coordinates: [-74.006, 40.7128],
        },
      };

      const response = await request(app)
        .post('/api/admin/create-admin')
        .set('Authorization', `Bearer ${adminToken}`)
        .send(adminData)
        .expect(201);

      expect(response.body.success).toBe(true);
      expect(response.body.data.user.email).toBe(adminData.email);
      expect(response.body.data.user.role).toBe('admin');
      expect(response.body.data.user.isVerified).toBe(true);

      // Verify user was created in database
      const createdUser = await User.findOne({ email: adminData.email });
      expect(createdUser).toBeTruthy();
      expect(createdUser!.role).toBe('admin');
    });

    it('should reject admin creation by non-admin user', async () => {
      const adminData = {
        email: 'newadmin@test.com',
        password: 'AdminPass123!',
        firstName: 'New',
        lastName: 'Admin',
        location: {
          city: 'Test City',
          state: 'Test State',
          country: 'Test Country',
          coordinates: [-74.006, 40.7128],
        },
      };

      const response = await request(app)
        .post('/api/admin/create-admin')
        .set('Authorization', `Bearer ${userToken}`)
        .send(adminData)
        .expect(403);

      expect(response.body.success).toBe(false);
      expect(response.body.message).toBe('Insufficient permissions');
    });

    it('should reject admin creation without authentication', async () => {
      const adminData = {
        email: 'newadmin@test.com',
        password: 'AdminPass123!',
        firstName: 'New',
        lastName: 'Admin',
        location: {
          city: 'Test City',
          state: 'Test State',
          country: 'Test Country',
          coordinates: [-74.006, 40.7128],
        },
      };

      const response = await request(app)
        .post('/api/admin/create-admin')
        .send(adminData)
        .expect(401);

      expect(response.body.success).toBe(false);
    });
  });

  describe('GET /api/admin/dashboard', () => {
    it('should return dashboard statistics for admin user', async () => {
      const response = await request(app)
        .get('/api/admin/dashboard')
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data).toHaveProperty('users');
      expect(response.body.data).toHaveProperty('requests');
      expect(response.body.data).toHaveProperty('donations');
      expect(response.body.data).toHaveProperty('chat');
      expect(response.body.data).toHaveProperty('system');

      // Check user statistics structure
      expect(response.body.data.users).toHaveProperty('total');
      expect(response.body.data.users).toHaveProperty('donors');
      expect(response.body.data.users).toHaveProperty('seekers');
      expect(response.body.data.users).toHaveProperty('admins');
    });

    it('should reject dashboard access for non-admin user', async () => {
      const response = await request(app)
        .get('/api/admin/dashboard')
        .set('Authorization', `Bearer ${userToken}`)
        .expect(403);

      expect(response.body.success).toBe(false);
      expect(response.body.message).toBe('Insufficient permissions');
    });
  });

  describe('GET /api/admin/users', () => {
    it('should return paginated list of users for admin', async () => {
      const response = await request(app)
        .get('/api/admin/users')
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data).toHaveProperty('users');
      expect(response.body.data).toHaveProperty('pagination');
      expect(Array.isArray(response.body.data.users)).toBe(true);
    });

    it('should filter users by role', async () => {
      const response = await request(app)
        .get('/api/admin/users?role=admin')
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data.users.length).toBeGreaterThan(0);
      response.body.data.users.forEach((user: any) => {
        expect(user.role).toBe('admin');
      });
    });

    it('should reject user list access for non-admin', async () => {
      const response = await request(app)
        .get('/api/admin/users')
        .set('Authorization', `Bearer ${userToken}`)
        .expect(403);

      expect(response.body.success).toBe(false);
    });
  });

  describe('PUT /api/admin/users/:id/verify', () => {
    it('should verify a user and update trust score', async () => {
      const response = await request(app)
        .put(`/api/admin/users/${regularUser._id}/verify`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ reason: 'Profile verification completed' })
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data.user.isVerified).toBe(true);

      // Check audit log was created
      const auditLog = await AdminAuditLog.findOne({
        adminId: adminUser._id,
        action: 'verify_user',
        targetUserId: regularUser._id,
      });
      expect(auditLog).toBeTruthy();
    });

    it('should reject verification by non-admin', async () => {
      const response = await request(app)
        .put(`/api/admin/users/${regularUser._id}/verify`)
        .set('Authorization', `Bearer ${userToken}`)
        .send({ reason: 'Profile verification completed' })
        .expect(403);

      expect(response.body.success).toBe(false);
    });
  });

  describe('PUT /api/admin/users/:id/deactivate', () => {
    it('should deactivate a user account', async () => {
      const response = await request(app)
        .put(`/api/admin/users/${regularUser._id}/deactivate`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ reason: 'Policy violation' })
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data.user.isActive).toBe(false);

      // Check audit log was created
      const auditLog = await AdminAuditLog.findOne({
        adminId: adminUser._id,
        action: 'deactivate_user',
        targetUserId: regularUser._id,
      });
      expect(auditLog).toBeTruthy();
    });

    it('should prevent deactivating admin accounts', async () => {
      const anotherAdmin = await createTestUser({
        email: 'admin2@test.com',
        role: 'admin',
      });

      const response = await request(app)
        .put(`/api/admin/users/${anotherAdmin._id}/deactivate`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ reason: 'Test deactivation' })
        .expect(403);

      expect(response.body.success).toBe(false);
      expect(response.body.message).toBe('Cannot deactivate admin accounts');
    });
  });

  describe('GET /api/admin/audit-logs', () => {
    beforeEach(async () => {
      // Create some audit logs
      await AdminAuditLog.create({
        adminId: adminUser._id,
        action: 'verify_user',
        targetUserId: regularUser._id,
        reason: 'Test verification',
        timestamp: new Date(),
      });
    });

    it('should return paginated audit logs for admin', async () => {
      const response = await request(app)
        .get('/api/admin/audit-logs')
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data).toHaveProperty('logs');
      expect(response.body.data).toHaveProperty('pagination');
      expect(Array.isArray(response.body.data.logs)).toBe(true);
    });

    it('should filter audit logs by admin ID', async () => {
      const response = await request(app)
        .get(`/api/admin/audit-logs?adminId=${adminUser._id}`)
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(200);

      expect(response.body.success).toBe(true);
      response.body.data.logs.forEach((log: any) => {
        expect(log.adminId._id || log.adminId).toBe(adminUser._id.toString());
      });
    });

    it('should reject audit log access for non-admin', async () => {
      const response = await request(app)
        .get('/api/admin/audit-logs')
        .set('Authorization', `Bearer ${userToken}`)
        .expect(403);

      expect(response.body.success).toBe(false);
    });
  });

  describe('GET /api/admin/system-health', () => {
    it('should return system health metrics for admin', async () => {
      const response = await request(app)
        .get('/api/admin/system-health')
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data).toHaveProperty('server');
      expect(response.body.data).toHaveProperty('database');
      expect(response.body.data).toHaveProperty('timestamp');

      // Check server metrics
      expect(response.body.data.server).toHaveProperty('uptime');
      expect(response.body.data.server).toHaveProperty('memory');
      expect(response.body.data.server).toHaveProperty('nodeVersion');

      // Check database metrics
      expect(response.body.data.database).toHaveProperty('status');
    });

    it('should reject system health access for non-admin', async () => {
      const response = await request(app)
        .get('/api/admin/system-health')
        .set('Authorization', `Bearer ${userToken}`)
        .expect(403);

      expect(response.body.success).toBe(false);
    });
  });
});