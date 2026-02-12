import { AdminService } from '../adminService';
import { User } from '../../models/User';
import { AdminAuditLog } from '../../models/AdminAuditLog';
import { DonorProfile } from '../../models/DonorProfile';
import { BloodRequest } from '../../models/BloodRequest';
import { AppError } from '../../utils/AppError';

// Mock the models
jest.mock('../../models/User');
jest.mock('../../models/AdminAuditLog');
jest.mock('../../models/DonorProfile');
jest.mock('../../models/BloodRequest');
jest.mock('../../models/SeekerProfile');
jest.mock('../../models/ChatRoom');
jest.mock('../../models/AbuseReport');

const MockedUser = User as jest.Mocked<typeof User>;
const MockedAdminAuditLog = AdminAuditLog as jest.Mocked<typeof AdminAuditLog>;
const MockedDonorProfile = DonorProfile as jest.Mocked<typeof DonorProfile>;
const MockedBloodRequest = BloodRequest as jest.Mocked<typeof BloodRequest>;

describe('AdminService', () => {
  let adminService: AdminService;

  beforeEach(() => {
    adminService = new AdminService();
    jest.clearAllMocks();
  });

  describe('getDashboardStats', () => {
    it('should return comprehensive dashboard statistics', async () => {
      // Mock the database queries
      MockedUser.countDocuments
        .mockResolvedValueOnce(100) // total users
        .mockResolvedValueOnce(60)  // donors
        .mockResolvedValueOnce(35)  // seekers
        .mockResolvedValueOnce(5)   // admins
        .mockResolvedValueOnce(80)  // verified
        .mockResolvedValueOnce(95)  // active
        .mockResolvedValueOnce(15); // new this month

      MockedBloodRequest.countDocuments
        .mockResolvedValueOnce(200) // total requests
        .mockResolvedValueOnce(25)  // active
        .mockResolvedValueOnce(150) // fulfilled
        .mockResolvedValueOnce(20)  // cancelled
        .mockResolvedValueOnce(5);  // emergency

      MockedDonorProfile.find.mockResolvedValue([
        { donationCount: 3 },
        { donationCount: 5 },
        { donationCount: 2 },
      ] as any);

      MockedDonorProfile.aggregate.mockResolvedValue([{ count: 8 }]);

      // Mock ChatRoom queries
      const MockedChatRoom = require('../../models/ChatRoom').ChatRoom;
      MockedChatRoom.countDocuments = jest.fn().mockResolvedValue(15);
      MockedChatRoom.aggregate = jest.fn().mockResolvedValue([{ total: 500 }]);

      const stats = await adminService.getDashboardStats();

      expect(stats).toHaveProperty('users');
      expect(stats).toHaveProperty('requests');
      expect(stats).toHaveProperty('donations');
      expect(stats).toHaveProperty('chat');
      expect(stats).toHaveProperty('system');

      expect(stats.users.total).toBe(100);
      expect(stats.users.donors).toBe(60);
      expect(stats.users.seekers).toBe(35);
      expect(stats.users.admins).toBe(5);
      expect(stats.users.verified).toBe(80);
      expect(stats.users.active).toBe(95);
      expect(stats.users.newThisMonth).toBe(15);

      expect(stats.requests.total).toBe(200);
      expect(stats.requests.active).toBe(25);
      expect(stats.requests.fulfilled).toBe(150);
      expect(stats.requests.cancelled).toBe(20);
      expect(stats.requests.emergency).toBe(5);

      expect(stats.donations.totalCompleted).toBe(10); // 3 + 5 + 2
      expect(stats.donations.thisMonth).toBe(8);
      expect(stats.donations.successRate).toBe(75); // 150/200 * 100

      expect(stats.chat.activeRooms).toBe(15);
      expect(stats.chat.totalMessages).toBe(500);
    });
  });

  describe('verifyUser', () => {
    it('should verify a user and increase trust score for donors', async () => {
      const userId = 'user123';
      const adminId = 'admin123';
      const reason = 'Profile verification completed';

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

      MockedUser.findById.mockResolvedValue(mockUser as any);
      MockedDonorProfile.findOne.mockResolvedValue(mockDonorProfile as any);
      MockedAdminAuditLog.prototype.save = jest.fn().mockResolvedValue(true);

      const result = await adminService.verifyUser(userId, adminId, reason);

      expect(mockUser.isVerified).toBe(true);
      expect(mockUser.save).toHaveBeenCalled();
      expect(mockDonorProfile.trustScore).toBe(65); // 50 + 15
      expect(mockDonorProfile.save).toHaveBeenCalled();
      expect(result.user.isVerified).toBe(true);
    });

    it('should throw error if user not found', async () => {
      MockedUser.findById.mockResolvedValue(null);

      await expect(
        adminService.verifyUser('nonexistent', 'admin123', 'test')
      ).rejects.toThrow(AppError);
    });

    it('should throw error if user is already verified', async () => {
      const mockUser = {
        isVerified: true,
      };

      MockedUser.findById.mockResolvedValue(mockUser as any);

      await expect(
        adminService.verifyUser('user123', 'admin123', 'test')
      ).rejects.toThrow('User is already verified');
    });
  });

  describe('deactivateUser', () => {
    it('should deactivate a user account', async () => {
      const userId = 'user123';
      const adminId = 'admin123';
      const reason = 'Policy violation';

      const mockUser = {
        _id: userId,
        role: 'donor',
        isActive: true,
        save: jest.fn().mockResolvedValue(true),
        toJSON: jest.fn().mockReturnValue({ _id: userId, isActive: false }),
      };

      MockedUser.findById.mockResolvedValue(mockUser as any);
      MockedAdminAuditLog.prototype.save = jest.fn().mockResolvedValue(true);

      const result = await adminService.deactivateUser(userId, adminId, reason);

      expect(mockUser.isActive).toBe(false);
      expect(mockUser.save).toHaveBeenCalled();
      expect(result.user.isActive).toBe(false);
    });

    it('should prevent deactivating admin accounts', async () => {
      const mockUser = {
        role: 'admin',
        isActive: true,
      };

      MockedUser.findById.mockResolvedValue(mockUser as any);

      await expect(
        adminService.deactivateUser('admin123', 'admin456', 'test')
      ).rejects.toThrow('Cannot deactivate admin accounts');
    });

    it('should throw error if user is already inactive', async () => {
      const mockUser = {
        role: 'donor',
        isActive: false,
      };

      MockedUser.findById.mockResolvedValue(mockUser as any);

      await expect(
        adminService.deactivateUser('user123', 'admin123', 'test')
      ).rejects.toThrow('User is already inactive');
    });
  });

  describe('getUsers', () => {
    it('should return paginated list of users', async () => {
      const mockUsers = [
        { _id: 'user1', email: 'user1@test.com', role: 'donor' },
        { _id: 'user2', email: 'user2@test.com', role: 'seeker' },
      ];

      const mockQuery = {
        select: jest.fn().mockReturnThis(),
        sort: jest.fn().mockReturnThis(),
        skip: jest.fn().mockReturnThis(),
        limit: jest.fn().mockReturnThis(),
        lean: jest.fn().mockResolvedValue(mockUsers),
      };

      MockedUser.find.mockReturnValue(mockQuery as any);
      MockedUser.countDocuments.mockResolvedValue(2);

      const result = await adminService.getUsers({
        page: 1,
        limit: 10,
        filters: { role: 'donor' },
      });

      expect(result.users).toEqual(mockUsers);
      expect(result.pagination.total).toBe(2);
      expect(result.pagination.page).toBe(1);
      expect(result.pagination.limit).toBe(10);
      expect(result.pagination.pages).toBe(1);
    });

    it('should filter users by search term', async () => {
      const mockQuery = {
        select: jest.fn().mockReturnThis(),
        sort: jest.fn().mockReturnThis(),
        skip: jest.fn().mockReturnThis(),
        limit: jest.fn().mockReturnThis(),
        lean: jest.fn().mockResolvedValue([]),
      };

      MockedUser.find.mockReturnValue(mockQuery as any);
      MockedUser.countDocuments.mockResolvedValue(0);

      await adminService.getUsers({
        page: 1,
        limit: 10,
        filters: { search: 'john' },
      });

      expect(MockedUser.find).toHaveBeenCalledWith({
        $or: [
          { email: { $regex: 'john', $options: 'i' } },
          { firstName: { $regex: 'john', $options: 'i' } },
          { lastName: { $regex: 'john', $options: 'i' } },
        ],
      });
    });
  });

  describe('getUserById', () => {
    it('should return user details with profile information', async () => {
      const userId = 'user123';
      const mockUser = {
        _id: userId,
        email: 'user@test.com',
        role: 'donor',
      };

      const mockProfile = {
        bloodGroup: 'O+',
        trustScore: 75,
      };

      MockedUser.findById.mockReturnValue({
        select: jest.fn().mockReturnThis(),
        lean: jest.fn().mockResolvedValue(mockUser),
      } as any);

      MockedDonorProfile.findOne.mockReturnValue({
        lean: jest.fn().mockResolvedValue(mockProfile),
      } as any);

      const result = await adminService.getUserById(userId);

      expect(result).toEqual({
        ...mockUser,
        profile: mockProfile,
      });
    });

    it('should throw error if user not found', async () => {
      MockedUser.findById.mockReturnValue({
        select: jest.fn().mockReturnThis(),
        lean: jest.fn().mockResolvedValue(null),
      } as any);

      await expect(
        adminService.getUserById('nonexistent')
      ).rejects.toThrow(AppError);
    });
  });

  describe('bulkVerifyUsers', () => {
    it('should verify multiple users successfully', async () => {
      const userIds = ['user1', 'user2', 'user3'];
      const adminId = 'admin123';
      const reason = 'Bulk verification test';

      // Mock successful verification for all users
      for (const userId of userIds) {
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

      const result = await adminService.bulkVerifyUsers(userIds, adminId, reason);

      expect(result.totalProcessed).toBe(3);
      expect(result.successful.length).toBe(3);
      expect(result.failed.length).toBe(0);
      expect(result.successful).toEqual(userIds);
    });

    it('should handle partial failures in bulk verification', async () => {
      const userIds = ['user1', 'user2', 'user3'];
      const adminId = 'admin123';

      // Mock first user success, second user failure, third user success
      const mockUser1 = {
        _id: 'user1',
        role: 'donor',
        isVerified: false,
        save: jest.fn().mockResolvedValue(true),
        toJSON: jest.fn().mockReturnValue({ _id: 'user1', isVerified: true }),
      };

      const mockUser3 = {
        _id: 'user3',
        role: 'donor',
        isVerified: false,
        save: jest.fn().mockResolvedValue(true),
        toJSON: jest.fn().mockReturnValue({ _id: 'user3', isVerified: true }),
      };

      const mockDonorProfile = {
        trustScore: 50,
        save: jest.fn().mockResolvedValue(true),
      };

      MockedUser.findById
        .mockResolvedValueOnce(mockUser1 as any) // user1 success
        .mockResolvedValueOnce(null) // user2 not found
        .mockResolvedValueOnce(mockUser3 as any); // user3 success

      MockedDonorProfile.findOne
        .mockResolvedValueOnce(mockDonorProfile as any) // for user1
        .mockResolvedValueOnce(mockDonorProfile as any); // for user3

      MockedAdminAuditLog.prototype.save = jest.fn().mockResolvedValue(true);

      const result = await adminService.bulkVerifyUsers(userIds, adminId);

      expect(result.totalProcessed).toBe(3);
      expect(result.successful.length).toBe(2);
      expect(result.failed.length).toBe(1);
      expect(result.successful).toEqual(['user1', 'user3']);
      expect(result.failed[0].userId).toBe('user2');
    });
  });

  describe('getVerificationStats', () => {
    it('should return comprehensive verification statistics', async () => {
      MockedUser.countDocuments
        .mockResolvedValueOnce(100) // total users
        .mockResolvedValueOnce(75)  // verified users
        .mockResolvedValueOnce(25)  // unverified users
        .mockResolvedValueOnce(45)  // verified donors
        .mockResolvedValueOnce(30); // verified seekers

      MockedAdminAuditLog.countDocuments.mockResolvedValue(12); // recent verifications

      const stats = await adminService.getVerificationStats();

      expect(stats.total).toBe(100);
      expect(stats.verified).toBe(75);
      expect(stats.unverified).toBe(25);
      expect(stats.verificationRate).toBe(75);
      expect(stats.byRole.donors).toBe(45);
      expect(stats.byRole.seekers).toBe(30);
      expect(stats.recentActivity).toBe(12);
    });

    it('should handle zero users correctly', async () => {
      MockedUser.countDocuments
        .mockResolvedValueOnce(0) // total users
        .mockResolvedValueOnce(0) // verified users
        .mockResolvedValueOnce(0) // unverified users
        .mockResolvedValueOnce(0) // verified donors
        .mockResolvedValueOnce(0); // verified seekers

      MockedAdminAuditLog.countDocuments.mockResolvedValue(0);

      const stats = await adminService.getVerificationStats();

      expect(stats.total).toBe(0);
      expect(stats.verified).toBe(0);
      expect(stats.unverified).toBe(0);
      expect(stats.verificationRate).toBe(0);
      expect(stats.byRole.donors).toBe(0);
      expect(stats.byRole.seekers).toBe(0);
      expect(stats.recentActivity).toBe(0);
    });
  });

  describe('getSystemHealth', () => {
    it.skip('should return system health metrics', async () => {
      // Mock mongoose connection directly
      const mongoose = require('mongoose');
      mongoose.connection = {
        readyState: 1, // connected
        db: {
          stats: jest.fn().mockResolvedValue({
            collections: 10,
            dataSize: 1024 * 1024, // 1MB
            indexSize: 512 * 1024,  // 512KB
          }),
        },
      };

      const health = await adminService.getSystemHealth();

      expect(health).toHaveProperty('server');
      expect(health).toHaveProperty('database');
      expect(health).toHaveProperty('timestamp');

      expect(health.server).toHaveProperty('uptime');
      expect(health.server).toHaveProperty('memory');
      expect(health.server).toHaveProperty('nodeVersion');
      expect(health.server).toHaveProperty('platform');

      expect(health.database).toHaveProperty('status');
      expect(health.database.status).toBe('connected');
    });
  });
});