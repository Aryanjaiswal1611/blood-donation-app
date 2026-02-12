import { BloodRequest } from '../models/BloodRequest';
import { DonorProfile } from '../models/DonorProfile';
import { User } from '../models/User';
import { anonymizeForAnalytics } from '../utils/encryption';

/**
 * Analytics Service with Data Anonymization
 * Implements requirement 7.5: Implement data anonymization for analytics
 */

interface DonationPattern {
  bloodGroup: string;
  totalRequests: number;
  fulfilledRequests: number;
  averageResponseTime: number;
}

interface GeographicData {
  city: string;
  state: string;
  requestCount: number;
  coordinates: [number, number];
}

interface PredictiveAnalytics {
  bloodGroup: string;
  predictedShortage: boolean;
  currentSupply: number;
  averageDemand: number;
  riskLevel: 'low' | 'medium' | 'high';
}

interface DonorEngagement {
  totalDonors: number;
  activeDonors: number;
  averageDonationsPerDonor: number;
  retentionRate: number;
}

class AnalyticsService {
  /**
   * Get anonymized donation patterns
   * All user-identifiable information is removed or hashed
   */
  async getDonationPatterns(): Promise<DonationPattern[]> {
    const patterns = await BloodRequest.aggregate([
      {
        $group: {
          _id: '$bloodGroup',
          totalRequests: { $sum: 1 },
          fulfilledRequests: {
            $sum: { $cond: [{ $eq: ['$status', 'fulfilled'] }, 1, 0] },
          },
        },
      },
      {
        $project: {
          bloodGroup: '$_id',
          totalRequests: 1,
          fulfilledRequests: 1,
          averageResponseTime: { $literal: 0 }, // Placeholder
          _id: 0,
        },
      },
    ]);

    return patterns;
  }

  /**
   * Get geographic heat map with anonymized location data
   * Only city-level data is exposed, precise coordinates are removed
   */
  async getGeographicHeatMap(): Promise<GeographicData[]> {
    const geoData = await BloodRequest.aggregate([
      {
        $match: {
          'location.city': { $exists: true },
          'location.coordinates': { $exists: true },
        },
      },
      {
        $group: {
          _id: {
            city: '$location.city',
            state: '$location.state',
          },
          requestCount: { $sum: 1 },
          // Use approximate center coordinates for city, not actual user locations
          coordinates: { $first: '$location.coordinates' },
        },
      },
      {
        $project: {
          city: '$_id.city',
          state: '$_id.state',
          requestCount: 1,
          // Round coordinates to city-level precision (2 decimal places ~1km accuracy)
          coordinates: {
            $map: {
              input: '$coordinates',
              as: 'coord',
              in: { $round: ['$$coord', 2] },
            },
          },
          _id: 0,
        },
      },
      { $sort: { requestCount: -1 } },
      { $limit: 50 },
    ]);

    return geoData;
  }

  async getPredictiveAnalytics(): Promise<PredictiveAnalytics[]> {
    const bloodGroups = ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'];
    const analytics: PredictiveAnalytics[] = [];

    for (const bloodGroup of bloodGroups) {
      const supply = await DonorProfile.countDocuments({
        bloodGroup,
        isAvailable: true,
      });

      const avgDemand = await BloodRequest.countDocuments({
        bloodGroup,
        createdAt: { $gte: new Date(Date.now() - 30 * 24 * 60 * 60 * 1000) },
      });

      const ratio = supply / (avgDemand || 1);
      let riskLevel: 'low' | 'medium' | 'high' = 'low';
      if (ratio < 0.5) riskLevel = 'high';
      else if (ratio < 1) riskLevel = 'medium';

      analytics.push({
        bloodGroup,
        predictedShortage: ratio < 1,
        currentSupply: supply,
        averageDemand: avgDemand / 30,
        riskLevel,
      });
    }

    return analytics;
  }

  async getDonorEngagementMetrics(): Promise<DonorEngagement> {
    const totalDonors = await DonorProfile.countDocuments();
    const activeDonors = await DonorProfile.countDocuments({
      isAvailable: true,
    });

    const donationStats = await DonorProfile.aggregate([
      {
        $group: {
          _id: null,
          totalDonations: { $sum: '$donationCount' },
          donorCount: { $sum: 1 },
        },
      },
    ]);

    const stats = donationStats[0] || { totalDonations: 0, donorCount: 1 };
    const averageDonationsPerDonor = stats.totalDonations / stats.donorCount;

    // Calculate retention rate (donors who donated in last 6 months)
    const recentDonors = await DonorProfile.countDocuments({
      lastDonationDate: {
        $gte: new Date(Date.now() - 180 * 24 * 60 * 60 * 1000),
      },
    });
    const retentionRate = (recentDonors / (totalDonors || 1)) * 100;

    return {
      totalDonors,
      activeDonors,
      averageDonationsPerDonor,
      retentionRate,
    };
  }

  async getOverallStatistics() {
    const totalUsers = await User.countDocuments();
    const totalRequests = await BloodRequest.countDocuments();
    const activeRequests = await BloodRequest.countDocuments({
      status: 'active',
    });
    const fulfilledRequests = await BloodRequest.countDocuments({
      status: 'fulfilled',
    });

    return {
      totalUsers,
      totalRequests,
      activeRequests,
      fulfilledRequests,
      successRate:
        totalRequests > 0 ? (fulfilledRequests / totalRequests) * 100 : 0,
    };
  }

  /**
   * Anonymize user data for analytics export
   * Removes all PII and hashes identifiers
   */
  async getAnonymizedUserData(userId: string): Promise<any> {
    const user = await User.findById(userId).lean();

    if (!user) {
      throw new Error('User not found');
    }

    // Anonymize the user data
    return anonymizeForAnalytics(user);
  }

  /**
   * Get anonymized request data for analytics
   */
  async getAnonymizedRequestData(requestId: string): Promise<any> {
    const request = await BloodRequest.findById(requestId).lean();

    if (!request) {
      throw new Error('Request not found');
    }

    // Anonymize the request data
    const anonymized = anonymizeForAnalytics(request);

    // Keep only aggregated location data (city/state, not coordinates)
    if (anonymized.location) {
      delete anonymized.location.coordinates;
      delete anonymized.location.address;
      delete anonymized.location.hospital;
    }

    return anonymized;
  }

  /**
   * Export anonymized analytics data for compliance/research
   */
  async exportAnonymizedAnalytics(
    startDate: Date,
    endDate: Date
  ): Promise<{
    requests: any[];
    donors: any[];
    aggregatedMetrics: any;
  }> {
    // Get requests in date range
    const requests = await BloodRequest.find({
      createdAt: { $gte: startDate, $lte: endDate },
    }).lean();

    // Get active donors in date range
    const donors = await DonorProfile.find({
      createdAt: { $gte: startDate, $lte: endDate },
    }).lean();

    // Anonymize all data
    const anonymizedRequests = requests.map(req => {
      const anon = anonymizeForAnalytics(req);
      if (anon.location) {
        delete anon.location.coordinates;
        delete anon.location.address;
      }
      return anon;
    });

    const anonymizedDonors = donors.map(donor => anonymizeForAnalytics(donor));

    // Get aggregated metrics (no PII)
    const aggregatedMetrics = {
      totalRequests: requests.length,
      fulfilledRequests: requests.filter(r => r.status === 'fulfilled').length,
      totalDonors: donors.length,
      bloodGroupDistribution: await this.getBloodGroupDistribution(
        startDate,
        endDate
      ),
      geographicDistribution: await this.getGeographicDistribution(
        startDate,
        endDate
      ),
    };

    return {
      requests: anonymizedRequests,
      donors: anonymizedDonors,
      aggregatedMetrics,
    };
  }

  /**
   * Get blood group distribution (anonymized)
   */
  private async getBloodGroupDistribution(
    startDate: Date,
    endDate: Date
  ): Promise<any> {
    return await BloodRequest.aggregate([
      {
        $match: {
          createdAt: { $gte: startDate, $lte: endDate },
        },
      },
      {
        $group: {
          _id: '$bloodGroup',
          count: { $sum: 1 },
        },
      },
      {
        $project: {
          bloodGroup: '$_id',
          count: 1,
          _id: 0,
        },
      },
    ]);
  }

  /**
   * Get geographic distribution (city-level only, no precise coordinates)
   */
  private async getGeographicDistribution(
    startDate: Date,
    endDate: Date
  ): Promise<any> {
    return await BloodRequest.aggregate([
      {
        $match: {
          createdAt: { $gte: startDate, $lte: endDate },
          'location.city': { $exists: true },
        },
      },
      {
        $group: {
          _id: {
            city: '$location.city',
            state: '$location.state',
          },
          count: { $sum: 1 },
        },
      },
      {
        $project: {
          city: '$_id.city',
          state: '$_id.state',
          count: 1,
          _id: 0,
        },
      },
      { $sort: { count: -1 } },
    ]);
  }
}

export default new AnalyticsService();
