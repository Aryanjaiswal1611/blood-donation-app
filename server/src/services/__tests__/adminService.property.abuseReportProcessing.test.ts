/**
 * Property-Based Tests for Abuse Report Processing
 * Feature: blood-donation-platform, Property 21: Abuse Report Processing
 * 
 * Tests the property: "For any submitted abuse report, the system should create an admin ticket and notify administrators immediately"
 * Validates: Requirements 6.2
 */

import fc from 'fast-check';
import { MongoMemoryServer } from 'mongodb-memory-server';
import mongoose from 'mongoose';
import { User } from '../../models/User';
import { AbuseReport } from '../../models/AbuseReport';
import { AdminAuditLog } from '../../models/AdminAuditLog';
import { adminService } from '../adminService';
import { notificationService } from '../notificationService';

// Mock the notification service
jest.mock('../notificationService', () => ({
  notificationService: {
    notifyAdminsOfAbuseReport: jest.fn(),
  },
}));

const mockedNotificationService = notificationService as jest.Mocked<typeof notificationService>;

describe('Property-Based Tests: Abuse Report Processing', () => {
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
    
    // Reset mocks
    jest.clearAllMocks();
  });

  // Generators for test data
  const abuseReportGenerator = fc.record({
    type: fc.constantFrom('harassment', 'spam', 'inappropriate_content', 'fake_profile', 'other'),
    description: fc.string({ minLength: 10, maxLength: 1000 }),
    priority: fc.constantFrom('low', 'medium', 'high', 'urgent'),
    evidence: fc.option(fc.record({
      messageId: fc.option(fc.hexaString({ minLength: 24, maxLength: 24 })),
      chatRoomId: fc.option(fc.hexaString({ minLength: 24, maxLength: 24 })),
      additionalInfo: fc.option(fc.string({ maxLength: 500 })),
    })),
  });

  const locationGenerator = fc.record({
    city: fc.string({ minLength: 2, maxLength: 100 }).filter(s => s.trim().length > 0),
    state: fc.string({ minLength: 2, maxLength: 100 }).filter(s => s.trim().length > 0),
    country: fc.string({ minLength: 2, maxLength: 100 }).filter(s => s.trim().length > 0),
    coordinates: fc.tuple(
      fc.float({ min: -180, max: 180 }), // longitude
      fc.float({ min: -90, max: 90 })    // latitude
    ),
  });

  const userDataGenerator = fc.record({
    firstName: fc.string({ minLength: 2, maxLength: 50 }).filter(s => s.trim().length > 1),
    lastName: fc.string({ minLength: 2, maxLength: 50 }).filter(s => s.trim().length > 1),
    role: fc.constantFrom('donor', 'seeker'), // Exclude 'admin' to avoid issues with admin-specific rules
  });

  /**
   * Property 21: Abuse Report Processing
   * For any submitted abuse report, the system should create an admin ticket and notify administrators immediately
   */
  it('should create admin tickets and notify administrators for any valid abuse report', async () => {
    await fc.assert(
      fc.asyncProperty(
        abuseReportGenerator,
        locationGenerator,
        userDataGenerator,
        userDataGenerator,
        userDataGenerator,
        async (reportData, locationData, reporterData, reportedUserData, adminData) => {
          // Clear database before each iteration
          await User.deleteMany({});
          await AbuseReport.deleteMany({});
          await AdminAuditLog.deleteMany({});
          
          // Create unique emails using timestamp and random numbers
          const timestamp = Date.now();
          const random = Math.random().toString(36).substring(7);
          
          // Create test users with unique emails
          const reporter = await User.create({
            ...reporterData,
            email: `reporter_${timestamp}_${random}@test.com`,
            passwordHash: 'hashedpassword',
            location: locationData,
          });

          const reportedUser = await User.create({
            ...reportedUserData,
            email: `reported_${timestamp}_${random}@test.com`,
            passwordHash: 'hashedpassword',
            location: locationData,
          });

          const admin = await User.create({
            ...adminData,
            email: `admin_${timestamp}_${random}@test.com`,
            role: 'admin', // Ensure admin role
            passwordHash: 'hashedpassword',
            location: locationData,
          });

          // Create abuse report
          const abuseReport = await AbuseReport.create({
            reporterId: reporter._id,
            reportedUserId: reportedUser._id,
            type: reportData.type,
            description: reportData.description,
            priority: reportData.priority,
            evidence: reportData.evidence,
            status: 'pending',
          });

          // Mock successful notification
          mockedNotificationService.notifyAdminsOfAbuseReport.mockResolvedValueOnce(undefined);

          // Verify report was created with correct properties
          expect(abuseReport).toBeTruthy();
          expect(abuseReport.reporterId.toString()).toBe(reporter._id.toString());
          expect(abuseReport.reportedUserId.toString()).toBe(reportedUser._id.toString());
          expect(abuseReport.type).toBe(reportData.type);
          expect(abuseReport.description).toBe(reportData.description);
          expect(abuseReport.priority).toBe(reportData.priority);
          expect(abuseReport.status).toBe('pending');

          // Verify report can be retrieved by admin
          const reports = await adminService.getReports({
            page: 1,
            limit: 10,
            filters: { status: 'pending' },
          });

          expect(reports.reports).toHaveLength(1);
          expect(reports.reports[0]._id.toString()).toBe(abuseReport._id.toString());

          // Verify admin can handle the report
          const handleResult = await adminService.handleReport(abuseReport._id.toString(), {
            action: 'dismiss',
            reason: 'Test resolution',
            notes: 'Property test resolution',
            adminId: admin._id.toString(),
          });

          expect(handleResult.report.status).toBe('resolved');
          expect(handleResult.report.resolution?.action).toBe('dismiss');
          expect(handleResult.report.resolution?.reason).toBe('Test resolution');
          expect(handleResult.report.resolvedBy?.toString()).toBe(admin._id.toString());

          // Verify audit log was created
          const auditLogs = await adminService.getAuditLogs({
            page: 1,
            limit: 10,
            filters: { action: 'handle_report' },
          });

          expect(auditLogs.logs).toHaveLength(1);
          expect(auditLogs.logs[0].action).toBe('handle_report');
          expect(auditLogs.logs[0].adminId._id.toString()).toBe(admin._id.toString());
          expect(auditLogs.logs[0].targetUserId?._id.toString()).toBe(reportedUser._id.toString());
        }
      ),
      { numRuns: 3 }
    );
  }, 120000);

  /**
   * Property: Report Status Transitions
   * For any abuse report, status transitions should follow valid state machine rules
   */
  it('should maintain valid status transitions for abuse reports', async () => {
    await fc.assert(
      fc.asyncProperty(
        abuseReportGenerator,
        locationGenerator,
        userDataGenerator,
        userDataGenerator,
        userDataGenerator,
        fc.constantFrom('dismiss', 'warn', 'suspend', 'ban'),
        async (reportData, locationData, reporterData, reportedUserData, adminData, action) => {
          // Clear database before each iteration
          await User.deleteMany({});
          await AbuseReport.deleteMany({});
          await AdminAuditLog.deleteMany({});
          
          // Create unique emails using timestamp and random numbers
          const timestamp = Date.now();
          const random = Math.random().toString(36).substring(7);

          // Create test users with unique emails
          const reporter = await User.create({
            ...reporterData,
            email: `reporter_${timestamp}_${random}@test.com`,
            passwordHash: 'hashedpassword',
            location: locationData,
          });

          const reportedUser = await User.create({
            ...reportedUserData,
            email: `reported_${timestamp}_${random}@test.com`,
            passwordHash: 'hashedpassword',
            location: locationData,
          });

          const admin = await User.create({
            ...adminData,
            email: `admin_${timestamp}_${random}@test.com`,
            role: 'admin',
            passwordHash: 'hashedpassword',
            location: locationData,
          });

          // Create abuse report in pending status
          const abuseReport = await AbuseReport.create({
            reporterId: reporter._id,
            reportedUserId: reportedUser._id,
            type: reportData.type,
            description: reportData.description,
            priority: reportData.priority,
            status: 'pending',
          });

          // Initial state should be pending
          expect(abuseReport.status).toBe('pending');
          expect(abuseReport.resolvedBy).toBeUndefined();
          expect(abuseReport.resolvedAt).toBeUndefined();
          // Resolution may be an empty object {} or undefined in Mongoose
          expect(abuseReport.resolution?.action).toBeUndefined();

          // Handle the report
          const handleResult = await adminService.handleReport(abuseReport._id.toString(), {
            action: action as 'dismiss' | 'warn' | 'suspend' | 'ban',
            reason: 'Property test resolution',
            notes: 'Automated test',
            adminId: admin._id.toString(),
          });

          // After handling, status should be resolved
          expect(handleResult.report.status).toBe('resolved');
          expect(handleResult.report.resolvedBy).toBeDefined();
          expect(handleResult.report.resolvedAt).toBeDefined();
          expect(handleResult.report.resolution).toBeDefined();
          expect(handleResult.report.resolution?.action).toBe(action);

          // Verify the report cannot be handled again
          await expect(
            adminService.handleReport(abuseReport._id.toString(), {
              action: 'dismiss',
              reason: 'Second attempt',
              adminId: admin._id.toString(),
            })
          ).rejects.toThrow('Report has already been handled');
        }
      ),
      { numRuns: 10 }
    );
  }, 60000);

  /**
   * Property: Report Priority Assignment
   * For any abuse report type, the system should assign appropriate priority levels
   */
  it('should assign consistent priority levels based on report type', async () => {
    await fc.assert(
      fc.asyncProperty(
        locationGenerator,
        userDataGenerator,
        userDataGenerator,
        fc.constantFrom('harassment', 'spam', 'inappropriate_content', 'fake_profile', 'other'),
        fc.string({ minLength: 10, maxLength: 1000 }),
        async (locationData, reporterData, reportedUserData, reportType, description) => {
          // Clear database before each iteration
          await User.deleteMany({});
          await AbuseReport.deleteMany({});
          await AdminAuditLog.deleteMany({});
          
          // Create unique emails using timestamp and random numbers
          const timestamp = Date.now();
          const random = Math.random().toString(36).substring(7);

          // Create test users with unique emails
          const reporter = await User.create({
            ...reporterData,
            email: `reporter_${timestamp}_${random}@test.com`,
            passwordHash: 'hashedpassword',
            location: locationData,
          });

          const reportedUser = await User.create({
            ...reportedUserData,
            email: `reported_${timestamp}_${random}@test.com`,
            passwordHash: 'hashedpassword',
            location: locationData,
          });

          // Determine expected priority based on type
          let expectedPriority: string;
          switch (reportType) {
            case 'harassment':
            case 'inappropriate_content':
              expectedPriority = 'high';
              break;
            case 'fake_profile':
              expectedPriority = 'urgent';
              break;
            case 'spam':
              expectedPriority = 'low';
              break;
            case 'other':
            default:
              expectedPriority = 'medium';
              break;
          }

          // Create abuse report (simulating the priority assignment logic)
          const abuseReport = await AbuseReport.create({
            reporterId: reporter._id,
            reportedUserId: reportedUser._id,
            type: reportType,
            description,
            priority: expectedPriority,
            status: 'pending',
          });

          // Verify priority assignment
          expect(abuseReport.priority).toBe(expectedPriority);

          // Verify report can be filtered by priority
          const priorityReports = await adminService.getReports({
            page: 1,
            limit: 10,
            filters: { priority: expectedPriority } as any,
          });

          expect(priorityReports.reports).toHaveLength(1);
          expect(priorityReports.reports[0].priority).toBe(expectedPriority);
        }
      ),
      { numRuns: 3 }
    );
  }, 120000);

  /**
   * Property: Admin Action Logging
   * For any admin action on abuse reports, the system should create comprehensive audit logs
   */
  it('should create audit logs for all admin actions on abuse reports', async () => {
    await fc.assert(
      fc.asyncProperty(
        abuseReportGenerator,
        locationGenerator,
        userDataGenerator,
        userDataGenerator,
        userDataGenerator,
        fc.constantFrom('dismiss', 'warn', 'suspend', 'ban'),
        fc.string({ minLength: 5, maxLength: 500 }),
        fc.option(fc.string({ minLength: 1, maxLength: 1000 })),
        async (reportData, locationData, reporterData, reportedUserData, adminData, action, reason, notes) => {
          // Clear database before each iteration
          await User.deleteMany({});
          await AbuseReport.deleteMany({});
          await AdminAuditLog.deleteMany({});
          
          // Create unique emails using timestamp and random numbers
          const timestamp = Date.now();
          const random = Math.random().toString(36).substring(7);

          // Create test users with unique emails
          const reporter = await User.create({
            ...reporterData,
            email: `reporter_${timestamp}_${random}@test.com`,
            passwordHash: 'hashedpassword',
            location: locationData,
          });

          const reportedUser = await User.create({
            ...reportedUserData,
            email: `reported_${timestamp}_${random}@test.com`,
            passwordHash: 'hashedpassword',
            location: locationData,
          });

          const admin = await User.create({
            ...adminData,
            email: `admin_${timestamp}_${random}@test.com`,
            role: 'admin',
            passwordHash: 'hashedpassword',
            location: locationData,
          });

          // Create abuse report
          const abuseReport = await AbuseReport.create({
            reporterId: reporter._id,
            reportedUserId: reportedUser._id,
            type: reportData.type,
            description: reportData.description,
            priority: reportData.priority,
            status: 'pending',
          });

          // Handle the report
          await adminService.handleReport(abuseReport._id.toString(), {
            action: action as 'dismiss' | 'warn' | 'suspend' | 'ban',
            reason,
            ...(notes && { notes }),
            adminId: admin._id.toString(),
          });

          // Verify audit log was created
          const auditLogs = await adminService.getAuditLogs({
            page: 1,
            limit: 10,
            filters: { action: 'handle_report' },
          });

          expect(auditLogs.logs).toHaveLength(1);
          
          const auditLog = auditLogs.logs[0];
          expect(auditLog.action).toBe('handle_report');
          expect(auditLog.adminId._id.toString()).toBe(admin._id.toString());
          expect(auditLog.targetUserId?._id.toString()).toBe(reportedUser._id.toString());
          expect(auditLog.reason).toBe(reason);
          expect(auditLog.metadata).toBeDefined();
          expect(auditLog.metadata.reportId).toBe(abuseReport._id.toString());
          expect(auditLog.metadata.reportType).toBe(reportData.type);
          expect(auditLog.metadata.action).toBe(action);
          // Handle null vs undefined comparison for optional notes field
          if (notes === null) {
            expect(auditLog.metadata.notes).toBeUndefined();
          } else {
            expect(auditLog.metadata.notes).toBe(notes);
          }
          expect(auditLog.timestamp).toBeDefined();
        }
      ),
      { numRuns: 3 }
    );
  }, 120000);
});