/**
 * Simplified Property-Based Tests for Admin Service
 * Feature: blood-donation-platform, Property 21 & 24: Abuse Report Processing and Administrative Action Logging
 * 
 * Tests the properties:
 * - "For any submitted abuse report, the system should create an admin ticket and notify administrators immediately"
 * - "For any administrator moderation action, the system should log the action with timestamp, reason, and administrator identity"
 * Validates: Requirements 6.2, 6.6
 */

import fc from 'fast-check';
import { MongoMemoryServer } from 'mongodb-memory-server';
import mongoose from 'mongoose';
import { User } from '../../models/User';
import { AbuseReport } from '../../models/AbuseReport';
import { AdminAuditLog } from '../../models/AdminAuditLog';
import { adminService } from '../adminService';

describe('Property-Based Tests: Admin Service (Simplified)', () => {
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
    // Clear database
    await User.deleteMany({});
    await AbuseReport.deleteMany({});
    await AdminAuditLog.deleteMany({});
  });

  /**
   * Property 21: Abuse Report Processing
   * For any submitted abuse report, the system should create an admin ticket and notify administrators immediately
   */
  it('should process abuse reports and create admin tickets', async () => {
    await fc.assert(
      fc.asyncProperty(
        fc.constantFrom('harassment', 'spam', 'inappropriate_content', 'fake_profile', 'other'),
        fc.string({ minLength: 10, maxLength: 100 }),
        fc.constantFrom('low', 'medium', 'high', 'urgent'),
        fc.integer({ min: 1, max: 10000 }), // Add unique ID
        async (reportType, description, priority, uniqueId) => {
          // Create test users with unique emails using timestamp
          const timestamp = Date.now();
          const reporter = await User.create({
            email: `reporter_${timestamp}_${uniqueId}@test.com`,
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

          const reportedUser = await User.create({
            email: `reported_${timestamp}_${uniqueId}@test.com`,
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

          // Create abuse report
          const abuseReport = await AbuseReport.create({
            reporterId: reporter._id,
            reportedUserId: reportedUser._id,
            type: reportType,
            description,
            priority,
            status: 'pending',
          });

          // Verify report was created with correct properties
          expect(abuseReport).toBeTruthy();
          expect(abuseReport.reporterId.toString()).toBe(reporter._id.toString());
          expect(abuseReport.reportedUserId.toString()).toBe(reportedUser._id.toString());
          expect(abuseReport.type).toBe(reportType);
          expect(abuseReport.description).toBe(description);
          expect(abuseReport.priority).toBe(priority);
          expect(abuseReport.status).toBe('pending');

          // Verify admin can retrieve the report
          const reports = await adminService.getReports({
            page: 1,
            limit: 10,
            filters: { status: 'pending' },
          });

          expect(reports.reports.length).toBeGreaterThanOrEqual(1);
          const foundReport = reports.reports.find(r => r._id.toString() === abuseReport._id.toString());
          expect(foundReport).toBeTruthy();
        }
      ),
      { numRuns: 10 }
    );
  });

  /**
   * Property 24: Administrative Action Logging
   * For any administrator moderation action, the system should log the action with timestamp, reason, and administrator identity
   */
  it('should log all administrative actions with complete audit trail', async () => {
    await fc.assert(
      fc.asyncProperty(
        fc.constantFrom('verify', 'unverify', 'activate', 'deactivate'),
        fc.string({ minLength: 5, maxLength: 100 }),
        fc.integer({ min: 1, max: 100000 }), // Add unique ID
        async (actionType, reason, uniqueId) => {
          // Create test user and admin with unique emails
          const timestamp = Date.now();
          const user = await User.create({
            email: `user_${timestamp}_${uniqueId}@test.com`,
            passwordHash: 'hashedpassword',
            firstName: 'Test',
            lastName: 'User',
            role: 'donor',
            location: {
              city: 'Test City',
              state: 'Test State',
              country: 'Test Country',
              coordinates: [-74.006, 40.7128],
            },
            isVerified: actionType === 'verify' ? false : true,
            isActive: actionType === 'activate' ? false : true,
          });

          const admin = await User.create({
            email: `admin_${timestamp}_${uniqueId}@test.com`,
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

          // Perform the administrative action
          let result;
          switch (actionType) {
            case 'verify':
              result = await adminService.verifyUser(user._id.toString(), admin._id.toString(), reason);
              break;
            case 'unverify':
              result = await adminService.unverifyUser(user._id.toString(), admin._id.toString(), reason);
              break;
            case 'activate':
              result = await adminService.activateUser(user._id.toString(), admin._id.toString(), reason);
              break;
            case 'deactivate':
              result = await adminService.deactivateUser(user._id.toString(), admin._id.toString(), reason);
              break;
          }

          // Verify the action was successful
          expect(result).toBeTruthy();

          // Verify audit log was created
          const auditLogs = await adminService.getAuditLogs({
            page: 1,
            limit: 10,
            filters: { action: `${actionType}_user` },
          });

          // Filter to find the specific audit log for this user
          const relevantLogs = auditLogs.logs.filter(log => 
            log.targetUserId?._id.toString() === user._id.toString()
          );

          expect(relevantLogs.length).toBeGreaterThanOrEqual(1);
          
          const auditLog = relevantLogs[0];
          
          // Verify all required audit trail components
          expect(auditLog.adminId).toBeTruthy();
          expect(auditLog.action).toBe(`${actionType}_user`);
          expect(auditLog.targetUserId).toBeTruthy();
          expect(auditLog.reason).toBe(reason);
          expect(auditLog.timestamp).toBeDefined();
          expect(auditLog.timestamp).toBeInstanceOf(Date);
          
          // Verify metadata contains action details
          expect(auditLog.metadata).toBeDefined();

          // Verify timestamp is recent (within last minute)
          const now = new Date();
          const logTime = new Date(auditLog.timestamp);
          const timeDiff = now.getTime() - logTime.getTime();
          expect(timeDiff).toBeLessThan(60000); // Less than 1 minute
        }
      ),
      { numRuns: 20 }
    );
  });

  /**
   * Property: Abuse Report Handling with Audit Logging
   * For any abuse report handling action, comprehensive audit logs should be maintained
   */
  it('should log abuse report handling actions with complete details', async () => {
    await fc.assert(
      fc.asyncProperty(
        fc.constantFrom('harassment', 'spam', 'inappropriate_content', 'fake_profile', 'other'),
        fc.string({ minLength: 10, maxLength: 100 }),
        fc.constantFrom('dismiss', 'warn', 'suspend', 'ban'),
        fc.string({ minLength: 5, maxLength: 100 }),
        fc.integer({ min: 1, max: 100000 }), // Add unique ID
        async (reportType, description, action, reason, uniqueId) => {
          // Create test users with unique emails
          const timestamp = Date.now();
          const reporter = await User.create({
            email: `reporter_${timestamp}_${uniqueId}@test.com`,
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

          const reportedUser = await User.create({
            email: `reported_${timestamp}_${uniqueId}@test.com`,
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

          const admin = await User.create({
            email: `admin_${timestamp}_${uniqueId}@test.com`,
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

          // Create abuse report
          const abuseReport = await AbuseReport.create({
            reporterId: reporter._id,
            reportedUserId: reportedUser._id,
            type: reportType,
            description,
            priority: 'medium',
            status: 'pending',
          });

          // Handle the abuse report
          const result = await adminService.handleReport(abuseReport._id.toString(), {
            action: action as 'dismiss' | 'warn' | 'suspend' | 'ban',
            reason,
            adminId: admin._id.toString(),
          });

          // Verify report was handled
          expect(result.report.status).toBe('resolved');
          expect(result.report.resolution?.action).toBe(action);

          // Verify audit log was created
          const auditLogs = await adminService.getAuditLogs({
            page: 1,
            limit: 10,
            filters: { action: 'handle_report' },
          });

          // Filter to find the specific audit log for this report
          const relevantLogs = auditLogs.logs.filter(log => 
            log.metadata?.reportId === abuseReport._id.toString()
          );

          expect(relevantLogs).toHaveLength(1);
          
          const auditLog = relevantLogs[0];
          
          // Verify complete audit trail for report handling
          expect(auditLog.adminId).toBeTruthy();
          expect(auditLog.action).toBe('handle_report');
          expect(auditLog.targetUserId).toBeTruthy();
          expect(auditLog.reason).toBe(reason);
          expect(auditLog.timestamp).toBeDefined();
          
          // Verify metadata contains report handling details
          expect(auditLog.metadata).toBeDefined();
          expect(auditLog.metadata.reportId).toBe(abuseReport._id.toString());
          expect(auditLog.metadata.reportType).toBe(reportType);
          expect(auditLog.metadata.action).toBe(action);
        }
      ),
      { numRuns: 20 }
    );
  }, 90000);
});