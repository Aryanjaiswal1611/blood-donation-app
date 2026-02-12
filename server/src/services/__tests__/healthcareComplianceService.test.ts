import { healthcareComplianceService } from '../healthcareComplianceService';
import { User } from '../../models/User';
import { DonorProfile } from '../../models/DonorProfile';
import { Message } from '../../models/Message';
import { AdminAuditLog } from '../../models/AdminAuditLog';
import { ChatRoom } from '../../models/ChatRoom';
import { setupTestEnvironment, teardownTestEnvironment } from '../../test/testUtils';
import mongoose from 'mongoose';

describe('HealthcareComplianceService', () => {
  beforeAll(async () => {
    await setupTestEnvironment();
  });

  afterAll(async () => {
    await teardownTestEnvironment();
  });

  beforeEach(async () => {
    await User.deleteMany({});
    await DonorProfile.deleteMany({});
    await Message.deleteMany({});
    await AdminAuditLog.deleteMany({});
    await ChatRoom.deleteMany({});
  });

  describe('performHIPAAComplianceCheck', () => {
    it('should pass compliance check with no issues', async () => {
      // Create encrypted messages
      const room = await ChatRoom.create({
        requestId: new mongoose.Types.ObjectId(),
        donorId: new mongoose.Types.ObjectId(),
        seekerId: new mongoose.Types.ObjectId(),
        encryptionKey: 'test-key',
        status: 'active',
      });

      await Message.create({
        roomId: room._id,
        senderId: new mongoose.Types.ObjectId(),
        encryptedContent: 'encrypted-content',
        iv: 'test-iv',
        messageType: 'text',
        timestamp: new Date(),
      });

      // Create audit log
      await AdminAuditLog.create({
        action: 'test_action',
        adminId: new mongoose.Types.ObjectId(),
        targetUserId: new mongoose.Types.ObjectId(),
        details: 'Test audit log',
        timestamp: new Date(),
      });

      const result = await healthcareComplianceService.performHIPAAComplianceCheck();

      expect(result).toBeDefined();
      expect(result.compliant).toBe(true);
      expect(result.issues).toHaveLength(0);
      expect(result.checkedAt).toBeInstanceOf(Date);
    });

    it('should detect unencrypted messages', async () => {
      // Create unencrypted message (missing encryptedContent)
      const room = await ChatRoom.create({
        requestId: new mongoose.Types.ObjectId(),
        donorId: new mongoose.Types.ObjectId(),
        seekerId: new mongoose.Types.ObjectId(),
        encryptionKey: 'test-key',
        status: 'active',
      });

      await Message.create({
        roomId: room._id,
        senderId: new mongoose.Types.ObjectId(),
        messageType: 'text',
        timestamp: new Date(),
        // Missing encryptedContent
      });

      const result = await healthcareComplianceService.performHIPAAComplianceCheck();

      expect(result.compliant).toBe(false);
      expect(result.issues.length).toBeGreaterThan(0);
      expect(result.issues[0]).toContain('unencrypted');
    });

    it('should detect unverified admin accounts', async () => {
      await User.create({
        email: 'admin@example.com',
        passwordHash: await User.hashPassword('password123'),
        firstName: 'Admin',
        lastName: 'User',
        role: 'admin',
        isVerified: false, // Unverified admin
        location: {
          city: 'Test City',
          state: 'Test State',
          country: 'Test Country',
          coordinates: [0, 0],
        },
      });

      const result = await healthcareComplianceService.performHIPAAComplianceCheck();

      expect(result.compliant).toBe(false);
      expect(result.issues.some((issue) => issue.includes('unverified admin'))).toBe(
        true
      );
    });
  });

  describe('logPHIAccess', () => {
    it('should log PHI access to audit trail', async () => {
      const userId = new mongoose.Types.ObjectId().toString();
      const resourceId = new mongoose.Types.ObjectId().toString();

      await healthcareComplianceService.logPHIAccess(
        userId,
        'read',
        'donor_profile',
        resourceId,
        '127.0.0.1',
        'test-agent',
        'success',
        'User viewed donor profile'
      );

      const auditLog = await AdminAuditLog.findOne({
        action: 'phi_access_read',
      });

      expect(auditLog).toBeDefined();
      expect(auditLog?.metadata?.resourceType).toBe('donor_profile');
      expect(auditLog?.metadata?.result).toBe('success');
    });

    it('should log failed PHI access attempts', async () => {
      const userId = new mongoose.Types.ObjectId().toString();
      const resourceId = new mongoose.Types.ObjectId().toString();

      await healthcareComplianceService.logPHIAccess(
        userId,
        'read',
        'user',
        resourceId,
        '127.0.0.1',
        'test-agent',
        'failure',
        'Unauthorized access attempt'
      );

      const auditLog = await AdminAuditLog.findOne({
        action: 'phi_access_read',
      });

      expect(auditLog).toBeDefined();
      expect(auditLog?.metadata?.result).toBe('failure');
    });
  });

  describe('getAuditTrail', () => {
    it('should retrieve audit trail for specific user', async () => {
      const userId = new mongoose.Types.ObjectId();

      // Create audit logs
      await AdminAuditLog.create({
        action: 'phi_access_read',
        adminId: userId,
        targetUserId: new mongoose.Types.ObjectId(),
        details: 'User accessed profile',
        timestamp: new Date(),
        metadata: {
          resourceType: 'user',
          result: 'success',
        },
      });

      const auditTrail = await healthcareComplianceService.getAuditTrail({
        userId: userId.toString(),
      });

      expect(auditTrail).toHaveLength(1);
      expect(auditTrail[0].action).toBe('phi_access_read');
      expect(auditTrail[0].result).toBe('success');
    });

    it('should filter audit trail by date range', async () => {
      const userId = new mongoose.Types.ObjectId();
      const yesterday = new Date(Date.now() - 24 * 60 * 60 * 1000);
      const tomorrow = new Date(Date.now() + 24 * 60 * 60 * 1000);

      await AdminAuditLog.create({
        action: 'phi_access_read',
        adminId: userId,
        targetUserId: new mongoose.Types.ObjectId(),
        details: 'Recent access',
        timestamp: new Date(),
      });

      const auditTrail = await healthcareComplianceService.getAuditTrail({
        userId: userId.toString(),
        startDate: yesterday,
        endDate: tomorrow,
      });

      expect(auditTrail.length).toBeGreaterThan(0);
    });
  });

  describe('generateComplianceMetrics', () => {
    it('should generate compliance metrics for date range', async () => {
      const startDate = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
      const endDate = new Date();

      // Create test data
      const user = await User.create({
        email: 'test@example.com',
        passwordHash: await User.hashPassword('password123'),
        firstName: 'Test',
        lastName: 'User',
        role: 'donor',
        location: {
          city: 'Test City',
          state: 'Test State',
          country: 'Test Country',
          coordinates: [0, 0],
        },
      });

      await AdminAuditLog.create({
        action: 'phi_access_read',
        adminId: user._id,
        targetUserId: user._id,
        details: 'Test access',
        timestamp: new Date(),
      });

      const metrics = await healthcareComplianceService.generateComplianceMetrics(
        startDate,
        endDate
      );

      expect(metrics).toBeDefined();
      expect(metrics.period).toBeDefined();
      expect(metrics.dataAccess).toBeDefined();
      expect(metrics.security).toBeDefined();
      expect(metrics.userManagement).toBeDefined();
    });
  });

  describe('verifyEncryptionCompliance', () => {
    it('should verify all messages are encrypted', async () => {
      const room = await ChatRoom.create({
        requestId: new mongoose.Types.ObjectId(),
        donorId: new mongoose.Types.ObjectId(),
        seekerId: new mongoose.Types.ObjectId(),
        encryptionKey: 'test-key',
        status: 'active',
      });

      // Create encrypted messages
      await Message.create({
        roomId: room._id,
        senderId: new mongoose.Types.ObjectId(),
        encryptedContent: 'encrypted-content-1',
        iv: 'test-iv-1',
        messageType: 'text',
        timestamp: new Date(),
      });

      await Message.create({
        roomId: room._id,
        senderId: new mongoose.Types.ObjectId(),
        encryptedContent: 'encrypted-content-2',
        iv: 'test-iv-2',
        messageType: 'text',
        timestamp: new Date(),
      });

      const result = await healthcareComplianceService.verifyEncryptionCompliance();

      expect(result.compliant).toBe(true);
      expect(result.details.messagesEncrypted).toBe(2);
      expect(result.details.messagesUnencrypted).toBe(0);
      expect(result.details.encryptionRate).toBe(100);
    });

    it('should detect unencrypted messages', async () => {
      const room = await ChatRoom.create({
        requestId: new mongoose.Types.ObjectId(),
        donorId: new mongoose.Types.ObjectId(),
        seekerId: new mongoose.Types.ObjectId(),
        encryptionKey: 'test-key',
        status: 'active',
      });

      // Create one encrypted and one unencrypted message
      await Message.create({
        roomId: room._id,
        senderId: new mongoose.Types.ObjectId(),
        encryptedContent: 'encrypted-content',
        iv: 'test-iv',
        messageType: 'text',
        timestamp: new Date(),
      });

      await Message.create({
        roomId: room._id,
        senderId: new mongoose.Types.ObjectId(),
        messageType: 'text',
        timestamp: new Date(),
        // Missing encryptedContent
      });

      const result = await healthcareComplianceService.verifyEncryptionCompliance();

      expect(result.compliant).toBe(false);
      expect(result.details.messagesUnencrypted).toBeGreaterThan(0);
      expect(result.details.encryptionRate).toBeLessThan(100);
    });
  });

  describe('checkForSecurityBreaches', () => {
    it('should detect no breaches when system is secure', async () => {
      const result = await healthcareComplianceService.checkForSecurityBreaches(7);

      expect(result.breachesDetected).toBe(false);
      expect(result.incidents).toHaveLength(0);
    });

    it('should detect security incidents', async () => {
      await AdminAuditLog.create({
        action: 'security_incident_detected',
        adminId: new mongoose.Types.ObjectId(),
        targetUserId: new mongoose.Types.ObjectId(),
        details: 'Suspicious activity detected',
        timestamp: new Date(),
      });

      const result = await healthcareComplianceService.checkForSecurityBreaches(7);

      expect(result.breachesDetected).toBe(true);
      expect(result.incidents.length).toBeGreaterThan(0);
      expect(result.incidents[0].severity).toBeDefined();
    });
  });

  describe('generateComprehensiveReport', () => {
    it('should generate comprehensive compliance report', async () => {
      const startDate = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
      const endDate = new Date();

      // Create test data
      const room = await ChatRoom.create({
        requestId: new mongoose.Types.ObjectId(),
        donorId: new mongoose.Types.ObjectId(),
        seekerId: new mongoose.Types.ObjectId(),
        encryptionKey: 'test-key',
        status: 'active',
      });

      await Message.create({
        roomId: room._id,
        senderId: new mongoose.Types.ObjectId(),
        encryptedContent: 'encrypted-content',
        iv: 'test-iv',
        messageType: 'text',
        timestamp: new Date(),
      });

      await AdminAuditLog.create({
        action: 'test_action',
        adminId: new mongoose.Types.ObjectId(),
        targetUserId: new mongoose.Types.ObjectId(),
        details: 'Test audit log',
        timestamp: new Date(),
      });

      const report = await healthcareComplianceService.generateComprehensiveReport(
        startDate,
        endDate
      );

      expect(report).toBeDefined();
      expect(report.reportPeriod).toBeDefined();
      expect(report.hipaaCompliance).toBeDefined();
      expect(report.metrics).toBeDefined();
      expect(report.encryptionCompliance).toBeDefined();
      expect(report.securityBreaches).toBeDefined();
      expect(report.overallStatus).toMatch(/compliant|warning|non-compliant/);
    });
  });
});
