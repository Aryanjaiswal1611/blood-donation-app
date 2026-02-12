import { gdprComplianceService } from '../gdprComplianceService';
import { User } from '../../models/User';
import { DonorProfile } from '../../models/DonorProfile';
import { SeekerProfile } from '../../models/SeekerProfile';
import { BloodRequest } from '../../models/BloodRequest';
import { ChatRoom } from '../../models/ChatRoom';
import { Message } from '../../models/Message';
import { AdminAuditLog } from '../../models/AdminAuditLog';
import { setupTestEnvironment, teardownTestEnvironment } from '../../test/testUtils';
import mongoose from 'mongoose';

describe('GDPRComplianceService', () => {
  beforeAll(async () => {
    await setupTestEnvironment();
  });

  afterAll(async () => {
    await teardownTestEnvironment();
  });

  beforeEach(async () => {
    await User.deleteMany({});
    await DonorProfile.deleteMany({});
    await SeekerProfile.deleteMany({});
    await BloodRequest.deleteMany({});
    await ChatRoom.deleteMany({});
    await Message.deleteMany({});
    await AdminAuditLog.deleteMany({});
  });

  describe('exportUserData', () => {
    it('should export all user data in portable format', async () => {
      // Create test user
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

      // Create donor profile
      await DonorProfile.create({
        userId: user._id,
        bloodGroup: 'O+',
        isAvailable: true,
        donationCount: 5,
      });

      // Export data
      const exportData = await gdprComplianceService.exportUserData(
        user._id.toString()
      );

      expect(exportData).toBeDefined();
      expect(exportData.user).toBeDefined();
      expect(exportData.user.email).toBe('test@example.com');
      expect(exportData.donorProfile).toBeDefined();
      expect(exportData.donorProfile.bloodGroup).toBe('O+');
      expect(exportData.format).toBe('json');
      expect(exportData.exportDate).toBeInstanceOf(Date);
    });

    it('should not include password hash in export', async () => {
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

      const exportData = await gdprComplianceService.exportUserData(
        user._id.toString()
      );

      expect(exportData.user.passwordHash).toBeUndefined();
    });

    it('should throw error for non-existent user', async () => {
      const fakeId = new mongoose.Types.ObjectId().toString();

      await expect(
        gdprComplianceService.exportUserData(fakeId)
      ).rejects.toThrow('User not found');
    });
  });

  describe('deleteUserData', () => {
    it('should delete user account and associated data', async () => {
      // Create test user
      const user = await User.create({
        email: 'test@example.com',
        passwordHash: await User.hashPassword('password123'),
        firstName: 'Test',
        lastName: 'User',
        role: 'seeker',
        location: {
          city: 'Test City',
          state: 'Test State',
          country: 'Test Country',
          coordinates: [0, 0],
        },
      });

      // Create seeker profile
      await SeekerProfile.create({
        userId: user._id,
        requestHistory: [],
      });

      // Delete data
      const result = await gdprComplianceService.deleteUserData(
        user._id.toString(),
        'User requested deletion'
      );

      expect(result).toBeDefined();
      expect(result.itemsDeleted.user).toBe(true);
      expect(result.itemsDeleted.seekerProfile).toBe(true);

      // Verify user is deleted
      const deletedUser = await User.findById(user._id);
      expect(deletedUser).toBeNull();
    });

    it('should anonymize donor profile with donation history instead of deleting', async () => {
      // Create donor with donation history
      const user = await User.create({
        email: 'donor@example.com',
        passwordHash: await User.hashPassword('password123'),
        firstName: 'Donor',
        lastName: 'User',
        role: 'donor',
        location: {
          city: 'Test City',
          state: 'Test State',
          country: 'Test Country',
          coordinates: [0, 0],
        },
      });

      await DonorProfile.create({
        userId: user._id,
        bloodGroup: 'A+',
        isAvailable: true,
        donationCount: 3, // Has donation history
        lastDonationDate: new Date(),
      });

      const result = await gdprComplianceService.deleteUserData(
        user._id.toString()
      );

      expect(result.retainedForCompliance.donationHistory).toBe(true);
      expect(result.itemsDeleted.user).toBe(true);

      // Verify donor profile is anonymized, not deleted
      const donorProfile = await DonorProfile.findOne({ bloodGroup: 'A+' });
      expect(donorProfile).toBeDefined();
      expect(donorProfile?.isAvailable).toBe(false);
    });

    it('should anonymize blood requests instead of deleting', async () => {
      const user = await User.create({
        email: 'seeker@example.com',
        passwordHash: await User.hashPassword('password123'),
        firstName: 'Seeker',
        lastName: 'User',
        role: 'seeker',
        location: {
          city: 'Test City',
          state: 'Test State',
          country: 'Test Country',
          coordinates: [0, 0],
        },
      });

      await BloodRequest.create({
        seekerId: user._id,
        bloodGroup: 'B+',
        urgencyLevel: 'high',
        unitsNeeded: 2,
        location: {
          hospital: 'Test Hospital',
          address: '123 Test St',
          city: 'Test City',
          coordinates: [0, 0],
        },
        patientInfo: {
          age: 30,
          gender: 'male',
          condition: 'surgery',
        },
        description: 'Urgent blood needed',
        status: 'active',
        expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
      });

      const result = await gdprComplianceService.deleteUserData(
        user._id.toString()
      );

      expect(result.itemsDeleted.bloodRequests).toBeGreaterThan(0);

      // Verify blood request is anonymized
      const bloodRequest = await BloodRequest.findOne({ bloodGroup: 'B+' });
      expect(bloodRequest).toBeDefined();
      expect(bloodRequest?.description).toContain('DELETED');
    });
  });

  describe('recordConsent', () => {
    it('should record user consent in audit log', async () => {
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

      await gdprComplianceService.recordConsent(
        user._id.toString(),
        'health_data',
        true,
        '127.0.0.1',
        'test-agent'
      );

      const consentLog = await AdminAuditLog.findOne({
        action: 'consent_granted',
        targetUserId: user._id,
      });

      expect(consentLog).toBeDefined();
      expect(consentLog?.details).toContain('health_data');
    });

    it('should record consent withdrawal', async () => {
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

      await gdprComplianceService.recordConsent(
        user._id.toString(),
        'marketing',
        false,
        '127.0.0.1',
        'test-agent'
      );

      const consentLog = await AdminAuditLog.findOne({
        action: 'consent_withdrawn',
        targetUserId: user._id,
      });

      expect(consentLog).toBeDefined();
      expect(consentLog?.details).toContain('withdrew');
    });
  });

  describe('getConsentHistory', () => {
    it('should retrieve user consent history', async () => {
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

      // Record multiple consents
      await gdprComplianceService.recordConsent(
        user._id.toString(),
        'health_data',
        true,
        '127.0.0.1',
        'test-agent'
      );

      await gdprComplianceService.recordConsent(
        user._id.toString(),
        'location_sharing',
        true,
        '127.0.0.1',
        'test-agent'
      );

      const history = await gdprComplianceService.getConsentHistory(
        user._id.toString()
      );

      expect(history).toHaveLength(2);
      expect(history[0].action).toMatch(/consent/);
    });
  });

  describe('generateComplianceReport', () => {
    it('should generate compliance report for date range', async () => {
      const startDate = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
      const endDate = new Date();

      // Create test user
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

      // Record some activities
      await gdprComplianceService.recordConsent(
        user._id.toString(),
        'health_data',
        true,
        '127.0.0.1',
        'test-agent'
      );

      const report = await gdprComplianceService.generateComplianceReport(
        startDate,
        endDate
      );

      expect(report).toBeDefined();
      expect(report.reportPeriod).toBeDefined();
      expect(report.gdprRequests).toBeDefined();
      expect(report.userStatistics).toBeDefined();
      expect(report.generatedAt).toBeInstanceOf(Date);
    });
  });
});
