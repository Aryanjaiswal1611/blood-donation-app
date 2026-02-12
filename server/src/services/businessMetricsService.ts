import { logger, logBusinessEvent } from '../config/logger';
import User from '../models/User';
import DonorProfile from '../models/DonorProfile';
import BloodRequest from '../models/BloodRequest';
import ChatRoom from '../models/ChatRoom';
import Message from '../models/Message';

interface BusinessMetrics {
  timestamp: Date;
  users: {
    total: number;
    donors: number;
    seekers: number;
    activeToday: number;
    newThisWeek: number;
  };
  donations: {
    totalRequests: number;
    activeRequests: number;
    fulfilledRequests: number;
    emergencyRequests: number;
    averageResponseTime: number; // minutes
    successRate: number; // percentage
  };
  matching: {
    totalMatches: number;
    averageMatchesPerRequest: number;
    acceptanceRate: number; // percentage
    averageDistance: number; // km
  };
  communication: {
    activeChatRooms: number;
    totalMessages: number;
    averageMessagesPerRoom: number;
    averageResponseTime: number; // minutes
  };
  donors: {
    available: number;
    inCooldown: number;
    averageTrustScore: number;
    topPerformers: number; // donors with 5+ donations
  };
  geography: {
    topCities: { city: string; requestCount: number }[];
    coverageByBloodType: { [bloodType: string]: number };
  };
}

interface DonationFunnel {
  requestsCreated: number;
  donorsMatched: number;
  donorsContacted: number;
  donorsAccepted: number;
  donationsCompleted: number;
  conversionRate: number;
}

class BusinessMetricsService {
  private metricsCache: BusinessMetrics | null = null;
  private cacheExpiry: Date | null = null;
  private readonly CACHE_TTL = 5 * 60 * 1000; // 5 minutes

  /**
   * Get comprehensive business metrics
   */
  public async getBusinessMetrics(): Promise<BusinessMetrics> {
    // Return cached metrics if still valid
    if (this.metricsCache && this.cacheExpiry && new Date() < this.cacheExpiry) {
      return this.metricsCache;
    }

    const metrics = await this.calculateBusinessMetrics();
    
    // Cache the metrics
    this.metricsCache = metrics;
    this.cacheExpiry = new Date(Date.now() + this.CACHE_TTL);

    // Log business metrics
    logger.info({
      type: 'business_metrics',
      ...metrics,
    });

    return metrics;
  }

  /**
   * Calculate business metrics
   */
  private async calculateBusinessMetrics(): Promise<BusinessMetrics> {
    const now = new Date();
    const oneDayAgo = new Date(now.getTime() - 24 * 60 * 60 * 1000);
    const oneWeekAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);

    // User metrics
    const totalUsers = await User.countDocuments();
    const donors = await User.countDocuments({ role: 'donor' });
    const seekers = await User.countDocuments({ role: 'seeker' });
    const activeToday = await User.countDocuments({ 
      updatedAt: { $gte: oneDayAgo } 
    });
    const newThisWeek = await User.countDocuments({ 
      createdAt: { $gte: oneWeekAgo } 
    });

    // Blood request metrics
    const totalRequests = await BloodRequest.countDocuments();
    const activeRequests = await BloodRequest.countDocuments({ status: 'active' });
    const fulfilledRequests = await BloodRequest.countDocuments({ status: 'fulfilled' });
    const emergencyRequests = await BloodRequest.countDocuments({ 
      urgencyLevel: 'emergency',
      createdAt: { $gte: oneWeekAgo }
    });

    // Calculate success rate
    const completedRequests = await BloodRequest.countDocuments({
      status: { $in: ['fulfilled', 'cancelled', 'expired'] }
    });
    const successRate = completedRequests > 0 
      ? (fulfilledRequests / completedRequests) * 100 
      : 0;

    // Donor metrics
    const availableDonors = await DonorProfile.countDocuments({ isAvailable: true });
    const donorsInCooldown = await DonorProfile.countDocuments({
      lastDonationDate: { 
        $gte: new Date(now.getTime() - 56 * 24 * 60 * 60 * 1000) // 56 days
      }
    });

    const trustScoreAgg = await DonorProfile.aggregate([
      { $group: { _id: null, avgTrustScore: { $avg: '$trustScore' } } }
    ]);
    const averageTrustScore = trustScoreAgg[0]?.avgTrustScore || 50;

    const topPerformers = await DonorProfile.countDocuments({ 
      donationCount: { $gte: 5 } 
    });

    // Matching metrics
    const matchingAgg = await BloodRequest.aggregate([
      { $match: { matchedDonors: { $exists: true, $ne: [] } } },
      {
        $project: {
          matchCount: { $size: '$matchedDonors' },
          acceptedCount: {
            $size: {
              $filter: {
                input: '$matchedDonors',
                as: 'match',
                cond: { $eq: ['$$match.status', 'accepted'] }
              }
            }
          }
        }
      },
      {
        $group: {
          _id: null,
          totalMatches: { $sum: '$matchCount' },
          totalAccepted: { $sum: '$acceptedCount' },
          avgMatches: { $avg: '$matchCount' }
        }
      }
    ]);

    const matchingData = matchingAgg[0] || { 
      totalMatches: 0, 
      totalAccepted: 0, 
      avgMatches: 0 
    };

    const acceptanceRate = matchingData.totalMatches > 0
      ? (matchingData.totalAccepted / matchingData.totalMatches) * 100
      : 0;

    // Communication metrics
    const activeChatRooms = await ChatRoom.countDocuments({ status: 'active' });
    const totalMessages = await Message.countDocuments();
    const avgMessagesPerRoom = activeChatRooms > 0 
      ? totalMessages / activeChatRooms 
      : 0;

    // Geography metrics
    const topCitiesAgg = await BloodRequest.aggregate([
      { $match: { 'location.city': { $exists: true } } },
      { $group: { _id: '$location.city', count: { $sum: 1 } } },
      { $sort: { count: -1 } },
      { $limit: 10 },
      { $project: { city: '$_id', requestCount: '$count', _id: 0 } }
    ]);

    const bloodTypeCoverageAgg = await DonorProfile.aggregate([
      { $match: { isAvailable: true } },
      { $group: { _id: '$bloodGroup', count: { $sum: 1 } } },
      { $project: { bloodType: '$_id', count: '$count', _id: 0 } }
    ]);

    const coverageByBloodType: { [bloodType: string]: number } = {};
    bloodTypeCoverageAgg.forEach(item => {
      coverageByBloodType[item.bloodType] = item.count;
    });

    return {
      timestamp: now,
      users: {
        total: totalUsers,
        donors,
        seekers,
        activeToday,
        newThisWeek,
      },
      donations: {
        totalRequests,
        activeRequests,
        fulfilledRequests,
        emergencyRequests,
        averageResponseTime: 0, // Would need to calculate from chat data
        successRate,
      },
      matching: {
        totalMatches: matchingData.totalMatches,
        averageMatchesPerRequest: matchingData.avgMatches,
        acceptanceRate,
        averageDistance: 0, // Would need to calculate from location data
      },
      communication: {
        activeChatRooms,
        totalMessages,
        averageMessagesPerRoom: avgMessagesPerRoom,
        averageResponseTime: 0, // Would need to calculate from message timestamps
      },
      donors: {
        available: availableDonors,
        inCooldown: donorsInCooldown,
        averageTrustScore,
        topPerformers,
      },
      geography: {
        topCities: topCitiesAgg,
        coverageByBloodType,
      },
    };
  }

  /**
   * Get donation funnel metrics
   */
  public async getDonationFunnel(days: number = 30): Promise<DonationFunnel> {
    const startDate = new Date(Date.now() - days * 24 * 60 * 60 * 1000);

    const requestsCreated = await BloodRequest.countDocuments({
      createdAt: { $gte: startDate }
    });

    const requestsWithMatches = await BloodRequest.countDocuments({
      createdAt: { $gte: startDate },
      matchedDonors: { $exists: true, $ne: [] }
    });

    const requestsWithContacts = await BloodRequest.countDocuments({
      createdAt: { $gte: startDate },
      'matchedDonors.status': 'contacted'
    });

    const requestsWithAcceptance = await BloodRequest.countDocuments({
      createdAt: { $gte: startDate },
      'matchedDonors.status': 'accepted'
    });

    const donationsCompleted = await BloodRequest.countDocuments({
      createdAt: { $gte: startDate },
      status: 'fulfilled'
    });

    const conversionRate = requestsCreated > 0
      ? (donationsCompleted / requestsCreated) * 100
      : 0;

    return {
      requestsCreated,
      donorsMatched: requestsWithMatches,
      donorsContacted: requestsWithContacts,
      donorsAccepted: requestsWithAcceptance,
      donationsCompleted,
      conversionRate,
    };
  }

  /**
   * Track business event
   */
  public trackEvent(event: string, details: Record<string, any>): void {
    logBusinessEvent(event, details);
  }

  /**
   * Get blood type demand analysis
   */
  public async getBloodTypeDemand(): Promise<{
    bloodType: string;
    requests: number;
    availableDonors: number;
    supplyDemandRatio: number;
  }[]> {
    const bloodTypes = ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'];
    
    const results = await Promise.all(
      bloodTypes.map(async (bloodType) => {
        const requests = await BloodRequest.countDocuments({
          bloodGroup: bloodType,
          status: 'active'
        });

        const availableDonors = await DonorProfile.countDocuments({
          bloodGroup: bloodType,
          isAvailable: true
        });

        const supplyDemandRatio = requests > 0 ? availableDonors / requests : 0;

        return {
          bloodType,
          requests,
          availableDonors,
          supplyDemandRatio,
        };
      })
    );

    return results.sort((a, b) => a.supplyDemandRatio - b.supplyDemandRatio);
  }

  /**
   * Get donor engagement metrics
   */
  public async getDonorEngagement(): Promise<{
    totalDonors: number;
    activeDonors: number;
    dormantDonors: number;
    averageResponseRate: number;
    averageDonationsPerDonor: number;
  }> {
    const totalDonors = await DonorProfile.countDocuments();
    const activeDonors = await DonorProfile.countDocuments({ isAvailable: true });
    const dormantDonors = totalDonors - activeDonors;

    const donationStats = await DonorProfile.aggregate([
      {
        $group: {
          _id: null,
          avgDonations: { $avg: '$donationCount' },
          avgResponseRate: { $avg: '$responseStats.acceptanceRate' }
        }
      }
    ]);

    const stats = donationStats[0] || { avgDonations: 0, avgResponseRate: 0 };

    return {
      totalDonors,
      activeDonors,
      dormantDonors,
      averageResponseRate: stats.avgResponseRate || 0,
      averageDonationsPerDonor: stats.avgDonations || 0,
    };
  }

  /**
   * Clear metrics cache
   */
  public clearCache(): void {
    this.metricsCache = null;
    this.cacheExpiry = null;
  }
}

export const businessMetricsService = new BusinessMetricsService();
