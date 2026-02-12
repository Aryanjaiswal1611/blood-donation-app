import mongoose from 'mongoose';
import { SeekerProfile, ISeekerProfile } from '../models/SeekerProfile';
import {
  BloodRequest,
  IBloodRequest,
  RequestStatus,
} from '../models/BloodRequest';
import { User, IUser } from '../models/User';

export interface CreateSeekerProfileData {
  userId: mongoose.Types.ObjectId;
  maxDistance?: number;
  emergencyNotifications?: boolean;
  preferredContactMethod?: 'email' | 'sms' | 'both';
}

export interface UpdateSeekerProfileData {
  maxDistance?: number;
  emergencyNotifications?: boolean;
  preferredContactMethod?: 'email' | 'sms' | 'both';
  isActive?: boolean;
}

export interface RequestHistoryEntry {
  request: IBloodRequest;
  status: RequestStatus;
  createdAt: Date;
  matchedDonorsCount: number;
  responseTime?: number; // minutes to get first donor response
}

export interface SeekerDashboardData {
  profile: ISeekerProfile;
  activeRequests: IBloodRequest[];
  recentRequests: RequestHistoryEntry[];
  stats: {
    totalRequests: number;
    activeRequests: number;
    fulfilledRequests: number;
    successRate: number;
    averageResponseTime?: number;
  };
}

export class SeekerProfileService {
  /**
   * Create a new seeker profile
   * Validates that user exists and has required information
   */
  async createSeekerProfile(
    data: CreateSeekerProfileData
  ): Promise<ISeekerProfile> {
    // Verify user exists and has required location/contact info
    const user = await User.findById(data.userId);
    if (!user) {
      throw new Error('User not found');
    }

    // Validate required fields
    if (!user.location || !user.location.city || !user.location.coordinates) {
      throw new Error(
        'User must have complete location information (city and coordinates)'
      );
    }

    if (!user.email || !user.firstName || !user.lastName) {
      throw new Error(
        'User must have complete contact information (email, first name, last name)'
      );
    }

    // Check if seeker profile already exists
    const existingProfile = await SeekerProfile.findOne({
      userId: data.userId,
    });
    if (existingProfile) {
      throw new Error('Seeker profile already exists for this user');
    }

    // Create seeker profile with validated data
    const seekerProfile = new SeekerProfile({
      userId: data.userId,
      preferences: {
        maxDistance: data.maxDistance || 50,
        emergencyNotifications:
          data.emergencyNotifications !== undefined
            ? data.emergencyNotifications
            : true,
        preferredContactMethod: data.preferredContactMethod || 'both',
      },
    });

    return await seekerProfile.save();
  }

  /**
   * Get seeker profile by user ID
   */
  async getSeekerProfile(
    userId: mongoose.Types.ObjectId
  ): Promise<ISeekerProfile | null> {
    return await SeekerProfile.findOne({ userId }).populate(
      'userId',
      'firstName lastName email location'
    );
  }

  /**
   * Update seeker profile
   */
  async updateSeekerProfile(
    userId: mongoose.Types.ObjectId,
    updateData: UpdateSeekerProfileData
  ): Promise<ISeekerProfile | null> {
    const profile = await SeekerProfile.findOne({ userId });
    if (!profile) {
      throw new Error('Seeker profile not found');
    }

    // Update preferences
    if (updateData.maxDistance !== undefined) {
      profile.preferences.maxDistance = updateData.maxDistance;
    }

    if (updateData.emergencyNotifications !== undefined) {
      profile.preferences.emergencyNotifications =
        updateData.emergencyNotifications;
    }

    if (updateData.preferredContactMethod !== undefined) {
      profile.preferences.preferredContactMethod =
        updateData.preferredContactMethod;
    }

    // Update active status
    if (updateData.isActive !== undefined) {
      profile.isActive = updateData.isActive;
    }

    return await profile.save();
  }

  /**
   * Get request history for a seeker
   * Implements requirement 3.6: track request status in real-time
   */
  async getRequestHistory(
    userId: mongoose.Types.ObjectId,
    limit: number = 20,
    offset: number = 0
  ): Promise<RequestHistoryEntry[]> {
    const requests = await BloodRequest.find({ seekerId: userId })
      .sort({ createdAt: -1 })
      .limit(limit)
      .skip(offset)
      .populate('matchedDonors.donorId', 'firstName lastName');

    return requests.map(request => {
      const responseTime = this.calculateResponseTime(request);
      return {
        request,
        status: request.status,
        createdAt: request.createdAt,
        matchedDonorsCount: request.matchedDonors.length,
        ...(responseTime !== undefined && { responseTime }),
      };
    });
  }

  /**
   * Get active requests for a seeker
   * Implements requirement 3.6: real-time status tracking
   */
  async getActiveRequests(
    userId: mongoose.Types.ObjectId
  ): Promise<IBloodRequest[]> {
    return await BloodRequest.find({
      seekerId: userId,
      status: 'active',
      expiresAt: { $gt: new Date() },
    })
      .sort({ urgencyLevel: 1, createdAt: -1 }) // Emergency first, then by creation date
      .populate('matchedDonors.donorId', 'firstName lastName location');
  }

  /**
   * Get seeker dashboard data
   * Comprehensive view of seeker's profile and request status
   */
  async getSeekerDashboard(
    userId: mongoose.Types.ObjectId
  ): Promise<SeekerDashboardData> {
    const profile = await this.getSeekerProfile(userId);
    if (!profile) {
      throw new Error('Seeker profile not found');
    }

    const [activeRequests, recentRequests, requestStats] = await Promise.all([
      this.getActiveRequests(userId),
      this.getRequestHistory(userId, 10, 0),
      this.getRequestStatistics(userId),
    ]);

    return {
      profile,
      activeRequests,
      recentRequests,
      stats: requestStats,
    };
  }

  /**
   * Update request statistics when a request is completed
   * Implements requirement 3.6: track request status
   */
  async updateRequestStats(
    userId: mongoose.Types.ObjectId,
    requestId: mongoose.Types.ObjectId,
    fulfilled: boolean
  ): Promise<ISeekerProfile | null> {
    const profile = await SeekerProfile.findOne({ userId });
    if (!profile) {
      throw new Error('Seeker profile not found');
    }

    const request = await BloodRequest.findById(requestId);
    if (!request) {
      throw new Error('Blood request not found');
    }

    // Calculate response time (time to get first donor response)
    const responseTime = this.calculateResponseTime(request);

    // Update profile statistics
    profile.updateRequestStats(fulfilled, responseTime);

    return await profile.save();
  }

  /**
   * Get request statistics for a seeker
   */
  async getRequestStatistics(userId: mongoose.Types.ObjectId): Promise<{
    totalRequests: number;
    activeRequests: number;
    fulfilledRequests: number;
    successRate: number;
    averageResponseTime?: number;
  }> {
    const [totalRequests, activeRequests, fulfilledRequests, profile] =
      await Promise.all([
        BloodRequest.countDocuments({ seekerId: userId }),
        BloodRequest.countDocuments({ seekerId: userId, status: 'active' }),
        BloodRequest.countDocuments({ seekerId: userId, status: 'fulfilled' }),
        SeekerProfile.findOne({ userId }),
      ]);

    const successRate =
      totalRequests > 0
        ? Math.round((fulfilledRequests / totalRequests) * 100)
        : 0;

    const result = {
      totalRequests,
      activeRequests,
      fulfilledRequests,
      successRate,
    };

    if (profile?.requestStats.averageResponseTime !== undefined) {
      return {
        ...result,
        averageResponseTime: profile.requestStats.averageResponseTime,
      };
    }

    return result;
  }

  /**
   * Track request status changes in real-time
   * Implements requirement 3.6: real-time status tracking
   */
  async trackRequestStatus(requestId: mongoose.Types.ObjectId): Promise<{
    request: IBloodRequest;
    statusHistory: Array<{
      status: string;
      timestamp: Date;
      donorId?: mongoose.Types.ObjectId;
    }>;
  }> {
    const request = await BloodRequest.findById(requestId)
      .populate('seekerId', 'firstName lastName')
      .populate('matchedDonors.donorId', 'firstName lastName location');

    if (!request) {
      throw new Error('Blood request not found');
    }

    // Build status history from matched donors
    const statusHistory = [
      {
        status: 'created',
        timestamp: request.createdAt,
      },
      ...request.matchedDonors.map(match => ({
        status: match.status,
        timestamp: match.contactedAt,
        donorId: match.donorId,
      })),
    ].sort((a, b) => a.timestamp.getTime() - b.timestamp.getTime());

    return {
      request,
      statusHistory,
    };
  }

  /**
   * Get seeker statistics for admin dashboard
   */
  async getSeekerStatistics(): Promise<{
    totalSeekers: number;
    activeSeekers: number;
    averageTrustScore: number;
    averageSuccessRate: number;
    totalRequests: number;
    activeRequests: number;
  }> {
    const [totalSeekers, activeSeekers, totalRequests, activeRequests] =
      await Promise.all([
        SeekerProfile.countDocuments(),
        SeekerProfile.countDocuments({ isActive: true }),
        BloodRequest.countDocuments(),
        BloodRequest.countDocuments({ status: 'active' }),
      ]);

    // Calculate average trust score
    const trustScoreAgg = await SeekerProfile.aggregate([
      { $group: { _id: null, averageTrustScore: { $avg: '$trustScore' } } },
    ]);
    const averageTrustScore = trustScoreAgg[0]?.averageTrustScore || 50;

    // Calculate average success rate
    const successRateAgg = await SeekerProfile.aggregate([
      {
        $group: {
          _id: null,
          averageSuccessRate: { $avg: '$requestStats.successRate' },
        },
      },
    ]);
    const averageSuccessRate = successRateAgg[0]?.averageSuccessRate || 0;

    return {
      totalSeekers,
      activeSeekers,
      averageTrustScore: Math.round(averageTrustScore),
      averageSuccessRate: Math.round(averageSuccessRate),
      totalRequests,
      activeRequests,
    };
  }

  /**
   * Calculate response time for a request (time to get first donor response)
   */
  private calculateResponseTime(request: IBloodRequest): number | undefined {
    if (request.matchedDonors.length === 0) {
      return undefined;
    }

    // Find the earliest donor contact
    const firstContact = request.matchedDonors.reduce((earliest, current) => {
      return current.contactedAt < earliest.contactedAt ? current : earliest;
    });

    // Calculate time difference in minutes
    const diffMs =
      firstContact.contactedAt.getTime() - request.createdAt.getTime();
    return Math.round(diffMs / (1000 * 60)); // Convert to minutes
  }

  /**
   * Update seeker location and preferences
   */
  async updateSeekerLocation(
    userId: mongoose.Types.ObjectId,
    location: {
      city: string;
      state: string;
      country: string;
      coordinates: [number, number];
    }
  ): Promise<{ user: IUser; profile: ISeekerProfile }> {
    // Update user location
    const user = await User.findByIdAndUpdate(
      userId,
      { location },
      { new: true }
    );

    if (!user) {
      throw new Error('User not found');
    }

    // Get seeker profile
    const profile = await SeekerProfile.findOne({ userId });
    if (!profile) {
      throw new Error('Seeker profile not found');
    }

    return { user, profile };
  }
}

export const seekerProfileService = new SeekerProfileService();
