import fc from 'fast-check';
import { AdminService } from '../adminService';
import { User } from '../../models/User';
import { DonorProfile } from '../../models/DonorProfile';
import { AdminAuditLog } from '../../models/AdminAuditLog';
import { AppError } from '../../utils/AppError';

// Feature: blood-donation-platform, Property 22: Profile Verification Processing

// Mock the models
jest.mock('../../models/User');
jest.mock('../../models/DonorProfile');
jest.mock('../../models/AdminAuditLog');

const MockedUser = User as jest.Mocked<typeof User>;
const MockedDonorProfile = DonorProfile as jest.Mocked<typeof DonorProfile>;
const MockedAdminAuditLog = AdminAuditLog as jest.Mocked<typeof AdminAuditLog>;

describe('AdminService - Profile Verification Processing Property Tests', () => {
  let adminService: AdminService;

  beforeEach(() => {
    adminService = new AdminService();
    jest.clearAllMocks();
  });

  /**
   * **Validates: Requirements 6.3**
   * Property 22: Profile Verification Processing
   * For any administrator profile verification, the system should update verification status and increase the user's trust score
   */
  describe('Property 22: Profile Verification Processing', () => {
    it('should always update verification status and increase trust score for donor profiles', async () => {
      await fc.assert(
        fc.asyncProperty(
          fc.string({ minLength: 1, maxLength: 50 }), // userId
          fc.string({ minLength: 1, maxLength: 50 }), // adminId
          fc.option(fc.string({ minLength: 1, maxLength: 200 })), // reason
          fc.integer({ min: 0, max: 85 }), // initial trust score (max 85 so we can add 15)
          fc.constantFrom('donor', 'seeker'), // user role
          async (userId, adminId, reason, initialTrustScore, userRole) => {
            // Arrange
            const mockUser = {
              _id: userId,
              role: userRole,
              isVerified: false,
              save: jest.fn().mockResolvedValue(true),
              toJSON: jest.fn().mockReturnValue({ _id: userId, isVerified: true, role: userRole }),
            };

            const mockDonorProfile = userRole === 'donor' ? {
              trustScore: initialTrustScore,
              save: jest.fn().mockResolvedValue(true),
            } : null;

            MockedUser.findById.mockResolvedValue(mockUser as any);
            if (userRole === 'donor') {
              MockedDonorProfile.findOne.mockResolvedValue(mockDonorProfile as any);
            } else {
              MockedDonorProfile.findOne.mockResolvedValue(null);
            }
            MockedAdminAuditLog.prototype.save = jest.fn().mockResolvedValue(true);

            // Act
            const result = await adminService.verifyUser(userId, adminId, reason || undefined);

            // Assert - Verification status should always be updated
            expect(mockUser.isVerified).toBe(true);
            expect(mockUser.save).toHaveBeenCalled();
            expect(result.user.isVerified).toBe(true);

            // Assert - Trust score should be increased for donors
            if (userRole === 'donor' && mockDonorProfile) {
              expect(mockDonorProfile.trustScore).toBe(Math.min(100, initialTrustScore + 15));
              expect(mockDonorProfile.save).toHaveBeenCalled();
            }

            // Assert - Admin action should be logged
            expect(MockedAdminAuditLog.prototype.save).toHaveBeenCalled();
          }
        ),
        { numRuns: 100 }
      );
    });

    it('should handle bulk verification operations correctly', async () => {
      await fc.assert(
        fc.asyncProperty(
          fc.array(fc.string({ minLength: 1, maxLength: 50 }), { minLength: 1, maxLength: 10 }), // userIds
          fc.string({ minLength: 1, maxLength: 50 }), // adminId
          fc.option(fc.string({ minLength: 1, maxLength: 200 })), // reason
          async (userIds, adminId, reason) => {
            // Arrange - Create unique user IDs to avoid duplicates
            const uniqueUserIds = [...new Set(userIds)];
            
            // Mock successful verification for all users
            for (const userId of uniqueUserIds) {
              const mockUser = {
                _id: userId,
                role: 'donor',
                isVerified: false,
                save: jest.fn().mockResolvedValue(true),
                toJSON: jest.fn().mockReturnValue({ _id: userId, isVerified: true }),
              };

              const mockDonorProfile = {
                trustScore: 50,
                save: jest.fn().mockResolvedValue(true),
              };

              MockedUser.findById.mockResolvedValueOnce(mockUser as any);
              MockedDonorProfile.findOne.mockResolvedValueOnce(mockDonorProfile as any);
            }

            MockedAdminAuditLog.prototype.save = jest.fn().mockResolvedValue(true);

            // Act
            const result = await adminService.bulkVerifyUsers(uniqueUserIds, adminId, reason || undefined);

            // Assert - All operations should be processed
            expect(result.totalProcessed).toBe(uniqueUserIds.length);
            expect(result.successful.length).toBe(uniqueUserIds.length);
            expect(result.failed.length).toBe(0);

            // Assert - Bulk operation should be logged
            expect(MockedAdminAuditLog.prototype.save).toHaveBeenCalledWith();
          }
        ),
        { numRuns: 50 }
      );
    });

    it('should reject verification of already verified users', async () => {
      await fc.assert(
        fc.asyncProperty(
          fc.string({ minLength: 1, maxLength: 50 }), // userId
          fc.string({ minLength: 1, maxLength: 50 }), // adminId
          async (userId, adminId) => {
            // Arrange - User is already verified
            const mockUser = {
              _id: userId,
              isVerified: true, // Already verified
            };

            MockedUser.findById.mockResolvedValue(mockUser as any);

            // Act & Assert
            await expect(
              adminService.verifyUser(userId, adminId, 'test reason')
            ).rejects.toThrow(AppError);
          }
        ),
        { numRuns: 50 }
      );
    });

    it('should handle non-existent users gracefully', async () => {
      await fc.assert(
        fc.asyncProperty(
          fc.string({ minLength: 1, maxLength: 50 }), // userId
          fc.string({ minLength: 1, maxLength: 50 }), // adminId
          async (userId, adminId) => {
            // Arrange - User does not exist
            MockedUser.findById.mockResolvedValue(null);

            // Act & Assert
            await expect(
              adminService.verifyUser(userId, adminId, 'test reason')
            ).rejects.toThrow(AppError);
          }
        ),
        { numRuns: 50 }
      );
    });

    it('should maintain trust score bounds when verifying donors', async () => {
      await fc.assert(
        fc.asyncProperty(
          fc.string({ minLength: 1, maxLength: 50 }), // userId
          fc.string({ minLength: 1, maxLength: 50 }), // adminId
          fc.integer({ min: 0, max: 100 }), // initial trust score
          async (userId, adminId, initialTrustScore) => {
            // Arrange
            const mockUser = {
              _id: userId,
              role: 'donor',
              isVerified: false,
              save: jest.fn().mockResolvedValue(true),
              toJSON: jest.fn().mockReturnValue({ _id: userId, isVerified: true }),
            };

            const mockDonorProfile = {
              trustScore: initialTrustScore,
              save: jest.fn().mockResolvedValue(true),
            };

            MockedUser.findById.mockResolvedValue(mockUser as any);
            MockedDonorProfile.findOne.mockResolvedValue(mockDonorProfile as any);
            MockedAdminAuditLog.prototype.save = jest.fn().mockResolvedValue(true);

            // Act
            await adminService.verifyUser(userId, adminId, 'test reason');

            // Assert - Trust score should never exceed 100
            expect(mockDonorProfile.trustScore).toBeLessThanOrEqual(100);
            expect(mockDonorProfile.trustScore).toBeGreaterThanOrEqual(0);
            
            // Trust score should increase by 15 or cap at 100
            const expectedScore = Math.min(100, initialTrustScore + 15);
            expect(mockDonorProfile.trustScore).toBe(expectedScore);
          }
        ),
        { numRuns: 100 }
      );
    });

    it('should handle verification statistics correctly', async () => {
      await fc.assert(
        fc.asyncProperty(
          fc.integer({ min: 0, max: 1000 }), // total users
          fc.integer({ min: 0, max: 1000 }), // verified users
          fc.integer({ min: 0, max: 500 }), // verified donors
          fc.integer({ min: 0, max: 500 }), // verified seekers
          fc.integer({ min: 0, max: 100 }), // recent verifications
          async (totalUsers, verifiedUsers, verifiedDonors, verifiedSeekers, recentVerifications) => {
            // Ensure verified users doesn't exceed total
            const actualVerified = Math.min(verifiedUsers, totalUsers);
            const unverified = totalUsers - actualVerified;

            // Arrange
            MockedUser.countDocuments
              .mockResolvedValueOnce(totalUsers) // total
              .mockResolvedValueOnce(actualVerified) // verified
              .mockResolvedValueOnce(unverified) // unverified
              .mockResolvedValueOnce(Math.min(verifiedDonors, actualVerified)) // verified donors
              .mockResolvedValueOnce(Math.min(verifiedSeekers, actualVerified)); // verified seekers

            MockedAdminAuditLog.countDocuments.mockResolvedValue(recentVerifications);

            // Act
            const stats = await adminService.getVerificationStats();

            // Assert
            expect(stats.total).toBe(totalUsers);
            expect(stats.verified).toBe(actualVerified);
            expect(stats.unverified).toBe(unverified);
            expect(stats.verificationRate).toBeGreaterThanOrEqual(0);
            expect(stats.verificationRate).toBeLessThanOrEqual(100);
            expect(stats.byRole.donors).toBeLessThanOrEqual(actualVerified);
            expect(stats.byRole.seekers).toBeLessThanOrEqual(actualVerified);
            expect(stats.recentActivity).toBe(recentVerifications);
          }
        ),
        { numRuns: 100 }
      );
    });
  });
});