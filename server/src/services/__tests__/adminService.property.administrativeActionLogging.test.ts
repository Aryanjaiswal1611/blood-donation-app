/**
 * Property-Based Tests for Administrative Action Logging
 * Feature: blood-donation-platform, Property 24: Administrative Action Logging
 * 
 * Tests the property: "For any administrator moderation action, the system should log the action with timestamp, reason, and administrator identity"
 * **Validates: Requirements 6.6**
 */

import fc from 'fast-check';
import { MongoMemoryServer } from 'mongodb-memory-server';
import mongoose from 'mongoose';
import { User } from '../../models/User';
import { DonorProfile } from '../../models/DonorProfile';
import { AbuseReport } from '../../models/AbuseReport';
import { AdminAuditLog } from '../../models/AdminAuditLog';
import { adminService } from '../adminService';

describe('Property-Based Tests: Administrative Action Logging', () => {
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
    await DonorProfile.deleteMany({});
    await AbuseReport.deleteMany({});
    await AdminAuditLog.deleteMany({});
  });

  const locationGenerator = fc.record({
    city: fc.string({ minLength: 2, maxLength: 100 }).filter(s => s.trim().length > 0),
    state: fc.string({ minLength: 2, maxLength: 100 }).filter(s => s.trim().length > 0),
    country: fc.string({ minLength: 2, maxLength: 100 }).filter(s => s.trim().length > 0),
    coordinates: fc.tuple(
      fc.float({ min: -180, max: 180 }),
      fc.float({ min: -90, max: 90 })
    ),
  });

  const userDataGenerator = fc.record({
    firstName: fc.string({ minLength: 2, maxLength: 50 }).filter(s => s.trim().length > 1),
    lastName: fc.string({ minLength: 2, maxLength: 50 }).filter(s => s.trim().length > 1),
    role: fc.constantFrom('donor', 'seeker'),
  });

  const adminDataGenerator = fc.record({
    firstName: fc.string({ minLength: 2, maxLength: 50 }).filter(s => s.trim().length > 1),
    lastName: fc.string({ minLength: 2, maxLength: 50 }).filter(s => s.trim().length > 1),
  });

  const reasonGenerator = fc.string({ minLength: 5, maxLength: 500 }).filter(s => s.trim().length >= 5);

  it('should log all admin verification actions with timestamp, reason, and admin identity', async () => {
    await fc.assert(
      fc.asyncProperty(
        locationGenerator,
        userDataGenerator,
        adminDataGenerator,
        reasonGenerator,
        async (locationData, userData, adminData, reason) => {
          await User.deleteMany({});
          await DonorProfile.deleteMany({});
          await AdminAuditLog.deleteMany({});

          const timestamp = Date.now();
          const random = Math.random().toString(36).substring(7);

          const user = await User.create({
            ...userData,
            email: `user_${timestamp}_${random}@test.com`,
            passwordHash: 'hashedpassword',
            location: locationData,
            isVerified: false,
          });

          if (userData.role === 'donor') {
            await DonorProfile.create({
              userId: user._id,
              bloodGroup: 'A+',
              isAvailable: true,
              trustScore: 50,
            });
          }

          const admin = await User.create({
            ...adminData,
            email: `admin_${timestamp}_${random}@test.com`,
            role: 'admin',
            passwordHash: 'hashedpassword',
            location: locationData,
          });

          const beforeTimestamp = new Date();
          await adminService.verifyUser(user._id.toString(), admin._id.toString(), reason);
          const afterTimestamp = new Date();

          const auditLogs = await AdminAuditLog.find({ action: 'verify_user' }).lean();
          expect(auditLogs).toHaveLength(1);

          const auditLog = auditLogs[0];
          expect(auditLog.adminId).toBeDefined();
          expect(auditLog.adminId.toString()).toBe(admin._id.toString());
          expect(auditLog.timestamp).toBeInstanceOf(Date);
          expect(auditLog.timestamp.getTime()).toBeGreaterThanOrEqual(beforeTimestamp.getTime());
          expect(auditLog.timestamp.getTime()).toBeLessThanOrEqual(afterTimestamp.getTime());
          expect(auditLog.reason).toBe(reason);
          expect(auditLog.action).toBe('verify_user');
          expect(auditLog.targetUserId).toBeDefined();
          expect(auditLog.targetUserId?.toString()).toBe(user._id.toString());
          expect(auditLog.metadata).toBeDefined();
          expect(auditLog.metadata?.previousVerificationStatus).toBe(false);
          expect(auditLog.metadata?.newVerificationStatus).toBe(true);
        }
      ),
      { numRuns: 10 }
    );
  }, 120000);
});
