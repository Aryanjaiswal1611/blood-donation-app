/**
 * Geo-Matching Service for Blood Donation Platform
 * Handles location-based donor-seeker matching with privacy controls
 */

import mongoose from 'mongoose';
import { User, IUser } from '../models/User';
import {
  DonorProfile,
  IDonorProfile,
  BloodGroup,
} from '../models/DonorProfile';
import { BloodRequest } from '../models/BloodRequest';
import {
  calculateHaversineDistance,
  createBoundingBox,
  validateCoordinates,
  generateCityApproximateCoordinates,
  getCityCenterCoordinates,
  Coordinates,
  LocationPrivacySettings,
} from '../utils/locationUtils';

export interface RankedDonor {
  donor: IDonorProfile;
  user: IUser;
  distance: number;
  trustScore: number;
  lastDonationDate?: Date;
  compatibilityScore: number;
  overallRank: number;
  isWithinPreferredRadius: boolean;
}

export interface MatchingCriteria {
  bloodGroup: BloodGroup;
  location: Coordinates;
  maxDistance: number;
  urgencyLevel: 'low' | 'medium' | 'high' | 'emergency';
  excludeDonorIds?: mongoose.Types.ObjectId[];
}

export interface LocationUpdateData {
  coordinates: Coordinates;
  city: string;
  state: string;
  country: string;
  privacySettings?: LocationPrivacySettings;
}

export class GeoMatchingService {
  private readonly EMERGENCY_RADIUS_KM = 50;
  private readonly DEFAULT_RADIUS_KM = 25;

  /**
   * Find and rank donors based on location, compatibility, and other factors
   */
  async findMatchingDonors(criteria: MatchingCriteria): Promise<RankedDonor[]> {
    try {
      // Validate input coordinates
      if (!validateCoordinates(criteria.location)) {
        throw new Error('Invalid coordinates provided');
      }

      // Determine search radius based on urgency
      const searchRadius =
        criteria.urgencyLevel === 'emergency'
          ? this.EMERGENCY_RADIUS_KM
          : Math.min(criteria.maxDistance, this.EMERGENCY_RADIUS_KM);

      // Create bounding box for efficient MongoDB query
      const boundingBox = createBoundingBox(criteria.location, searchRadius);

      // Build MongoDB aggregation pipeline
      const pipeline = this.buildDonorMatchingPipeline(
        criteria,
        boundingBox,
        searchRadius
      );

      // Execute aggregation
      const results = await DonorProfile.aggregate(pipeline);

      console.log(
        `GeoMatching: Found ${results.length} donors before ranking for ${criteria.bloodGroup}`
      );

      // Calculate distances and rank donors
      const rankedDonors = await this.rankDonors(results, criteria);

      console.log(`GeoMatching: Ranked ${rankedDonors.length} eligible donors`);

      return rankedDonors;
    } catch (error) {
      console.error('Error in findMatchingDonors:', error);
      throw new Error('Failed to find matching donors');
    }
  }

  /**
   * Build MongoDB aggregation pipeline for donor matching
   */
  private buildDonorMatchingPipeline(
    criteria: MatchingCriteria,
    boundingBox: any,
    searchRadius: number
  ): any[] {
    const matchConditions: any = {
      isAvailable: true,
      'medicalClearance.isCleared': true,
      bloodGroup: { $in: this.getCompatibleBloodGroups(criteria.bloodGroup) },
    };

    // Add excluded donors if provided
    if (criteria.excludeDonorIds && criteria.excludeDonorIds.length > 0) {
      matchConditions.userId = { $nin: criteria.excludeDonorIds };
    }

    console.log('Match conditions:', JSON.stringify(matchConditions, null, 2));
    console.log('Bounding box:', JSON.stringify(boundingBox, null, 2));
    console.log('Search radius:', searchRadius);

    const pipeline: any[] = [
      // Match available donors with compatible blood types and medical clearance
      {
        $match: matchConditions,
      },

      // Join with User collection to get location data
      {
        $lookup: {
          from: 'users',
          localField: 'userId',
          foreignField: '_id',
          as: 'user',
        },
      },

      // Unwind user array
      {
        $unwind: '$user',
      },

      // Filter by active users and location bounds
      {
        $match: {
          'user.isActive': true,
          'user.location.coordinates.1': {
            // latitude
            $gte: boundingBox.minLat,
            $lte: boundingBox.maxLat,
          },
          'user.location.coordinates.0': {
            // longitude
            $gte: boundingBox.minLon,
            $lte: boundingBox.maxLon,
          },
        },
      },

      // Add geospatial distance calculation
      {
        $addFields: {
          distance: {
            $multiply: [
              {
                $divide: [
                  {
                    $acos: {
                      $add: [
                        {
                          $multiply: [
                            {
                              $sin: {
                                $multiply: [
                                  {
                                    $divide: [
                                      {
                                        $arrayElemAt: [
                                          '$user.location.coordinates',
                                          1,
                                        ],
                                      },
                                      180,
                                    ],
                                  },
                                  Math.PI,
                                ],
                              },
                            },
                            {
                              $sin: {
                                $multiply: [
                                  {
                                    $divide: [criteria.location.latitude, 180],
                                  },
                                  Math.PI,
                                ],
                              },
                            },
                          ],
                        },
                        {
                          $multiply: [
                            {
                              $cos: {
                                $multiply: [
                                  {
                                    $divide: [
                                      {
                                        $arrayElemAt: [
                                          '$user.location.coordinates',
                                          1,
                                        ],
                                      },
                                      180,
                                    ],
                                  },
                                  Math.PI,
                                ],
                              },
                            },
                            {
                              $cos: {
                                $multiply: [
                                  {
                                    $divide: [criteria.location.latitude, 180],
                                  },
                                  Math.PI,
                                ],
                              },
                            },
                            {
                              $cos: {
                                $multiply: [
                                  {
                                    $subtract: [
                                      {
                                        $arrayElemAt: [
                                          '$user.location.coordinates',
                                          0,
                                        ],
                                      },
                                      criteria.location.longitude,
                                    ],
                                  },
                                  { $divide: [Math.PI, 180] },
                                ],
                              },
                            },
                          ],
                        },
                      ],
                    },
                  },
                  Math.PI,
                ],
              },
              6371, // Earth's radius in km
            ],
          },
        },
      },

      // Filter by distance
      {
        $match: {
          distance: { $lte: searchRadius },
        },
      },

      // Sort by distance and trust score
      {
        $sort: {
          distance: 1,
          trustScore: -1,
        },
      },

      // Limit results for performance
      {
        $limit: 50,
      },
    ];

    return pipeline;
  }

  /**
   * Get compatible blood groups for a recipient
   */
  private getCompatibleBloodGroups(
    recipientBloodGroup: BloodGroup
  ): BloodGroup[] {
    const compatibilityMatrix: Record<BloodGroup, BloodGroup[]> = {
      'AB+': ['O-', 'O+', 'A-', 'A+', 'B-', 'B+', 'AB-', 'AB+'], // Universal recipient
      'AB-': ['O-', 'A-', 'B-', 'AB-'],
      'A+': ['O-', 'O+', 'A-', 'A+'],
      'A-': ['O-', 'A-'],
      'B+': ['O-', 'O+', 'B-', 'B+'],
      'B-': ['O-', 'B-'],
      'O+': ['O-', 'O+'],
      'O-': ['O-'],
    };

    return compatibilityMatrix[recipientBloodGroup] || [];
  }

  /**
   * Rank donors based on multiple factors
   */
  private async rankDonors(
    donorResults: any[],
    criteria: MatchingCriteria
  ): Promise<RankedDonor[]> {
    const rankedDonors: RankedDonor[] = [];
    const now = new Date();
    const cooldownDate = new Date(now.getTime() - 56 * 24 * 60 * 60 * 1000); // 56 days ago

    for (const result of donorResults) {
      const donor = result as IDonorProfile & { user: IUser; distance: number };

      // Filter out ineligible donors
      // Check medical clearance expiry
      if (
        donor.medicalClearance.expiryDate &&
        new Date(donor.medicalClearance.expiryDate) < now
      ) {
        continue; // Skip expired clearance
      }

      // Check cooldown period
      if (
        donor.lastDonationDate &&
        new Date(donor.lastDonationDate) > cooldownDate
      ) {
        continue; // Skip donors in cooldown
      }

      // Calculate compatibility score
      const compatibilityScore = this.calculateCompatibilityScore(
        donor.bloodGroup,
        criteria.bloodGroup
      );

      // Calculate recency score based on last donation
      const recencyScore = this.calculateRecencyScore(donor.lastDonationDate);

      // Calculate availability score
      const availabilityScore = this.calculateAvailabilityScore(donor);

      // Calculate distance score (closer is better)
      const distanceScore = this.calculateDistanceScore(
        donor.distance,
        criteria.maxDistance
      );

      // Calculate overall rank
      const overallRank = this.calculateOverallRank({
        compatibilityScore,
        trustScore: donor.trustScore,
        recencyScore,
        availabilityScore,
        distanceScore,
        urgencyLevel: criteria.urgencyLevel,
        distance: donor.distance,
      });

      rankedDonors.push({
        donor,
        user: donor.user,
        distance: Math.round(donor.distance * 100) / 100, // Round to 2 decimal places
        trustScore: donor.trustScore,
        ...(donor.lastDonationDate && {
          lastDonationDate: donor.lastDonationDate,
        }),
        compatibilityScore,
        overallRank,
        isWithinPreferredRadius:
          donor.distance <= donor.preferences.maxDistance,
      });
    }

    // Sort by overall rank (higher is better)
    return rankedDonors.sort((a, b) => b.overallRank - a.overallRank);
  }

  /**
   * Calculate compatibility score between donor and recipient blood groups
   */
  private calculateCompatibilityScore(
    donorBloodGroup: BloodGroup,
    recipientBloodGroup: BloodGroup
  ): number {
    // Perfect match gets highest score
    if (donorBloodGroup === recipientBloodGroup) {
      return 100;
    }

    // Universal donor (O-) gets high score for all recipients
    if (donorBloodGroup === 'O-') {
      return 95;
    }

    // Other compatible combinations get moderate scores
    const compatibilityMatrix: Record<string, number> = {
      'O+->A+': 80,
      'O+->B+': 80,
      'O+->AB+': 80,
      'O+->O+': 100,
      'A-->A+': 85,
      'A-->AB-': 80,
      'A-->AB+': 80,
      'B-->B+': 85,
      'B-->AB-': 80,
      'B-->AB+': 80,
      'AB-->AB+': 85,
    };

    const key = `${donorBloodGroup}->${recipientBloodGroup}`;
    return compatibilityMatrix[key] || 0;
  }

  /**
   * Calculate recency score based on last donation date
   */
  private calculateRecencyScore(lastDonationDate?: Date): number {
    if (!lastDonationDate) {
      return 100; // New donors get highest score
    }

    const daysSinceLastDonation = Math.floor(
      (Date.now() - lastDonationDate.getTime()) / (1000 * 60 * 60 * 24)
    );

    // Donors who haven't donated in a long time get higher scores
    if (daysSinceLastDonation >= 365) return 100; // 1+ years
    if (daysSinceLastDonation >= 180) return 90; // 6+ months
    if (daysSinceLastDonation >= 90) return 80; // 3+ months
    if (daysSinceLastDonation >= 56) return 70; // Eligible (56+ days)

    return 0; // Not eligible yet
  }

  /**
   * Calculate availability score
   */
  private calculateAvailabilityScore(donor: IDonorProfile): number {
    let score = 50;

    if (donor.isAvailable) score += 30;
    if (donor.medicalClearance.isCleared) score += 20;
    if (!donor.preferences.emergencyOnly) score += 10;

    return Math.min(score, 100);
  }

  /**
   * Calculate distance score (closer is better)
   * Ensures 25km prioritization as per Requirements 7.3
   */
  private calculateDistanceScore(
    distance: number,
    maxDistance: number
  ): number {
    // Priority boost for donors within 25km (Requirements 7.3)
    const within25kmBoost = distance <= 25 ? 200 : 0;

    let baseScore: number;
    if (distance <= 5)
      baseScore = 100; // Very close
    else if (distance <= 10)
      baseScore = 90; // Close
    else if (distance <= 25)
      baseScore = 80; // Moderate (within priority zone)
    else if (distance <= 50)
      baseScore = 60; // Far but acceptable
    else {
      // Linear decrease for longer distances
      baseScore = Math.max(0, 100 - (distance / maxDistance) * 40);
    }

    return Math.round(baseScore + within25kmBoost);
  }

  /**
   * Calculate overall rank combining all factors
   * Ensures 25km prioritization as per Requirements 7.3
   */
  private calculateOverallRank(factors: {
    compatibilityScore: number;
    trustScore: number;
    recencyScore: number;
    availabilityScore: number;
    distanceScore: number;
    urgencyLevel: string;
    distance: number; // Add actual distance for 25km rule
  }): number {
    // Weight factors based on urgency level
    const weights =
      factors.urgencyLevel === 'emergency'
        ? {
            compatibility: 0.3,
            distance: 0.3,
            availability: 0.2,
            trust: 0.1,
            recency: 0.1,
          }
        : {
            compatibility: 0.25,
            distance: 0.25,
            trust: 0.2,
            availability: 0.15,
            recency: 0.15,
          };

    const baseRank =
      factors.compatibilityScore * weights.compatibility +
      factors.distanceScore * weights.distance +
      factors.trustScore * weights.trust +
      factors.availabilityScore * weights.availability +
      factors.recencyScore * weights.recency;

    // Apply 25km priority boost (Requirements 7.3)
    // Donors within 25km get a massive boost to ensure they ALWAYS rank higher
    // This ensures strict compliance with the 25km prioritization requirement
    const priorityBoost = factors.distance <= 25 ? 10000 : 0;

    return Math.round((baseRank + priorityBoost) * 100) / 100;
  }

  /**
   * Update user location with privacy controls
   */
  async updateUserLocation(
    userId: mongoose.Types.ObjectId,
    locationData: LocationUpdateData
  ): Promise<IUser> {
    try {
      // Validate coordinates
      if (!validateCoordinates(locationData.coordinates)) {
        throw new Error('Invalid coordinates provided');
      }

      // Encrypt coordinates if privacy settings require it
      let coordinates = [
        locationData.coordinates.longitude,
        locationData.coordinates.latitude,
      ];

      if (locationData.privacySettings?.showExactLocation === false) {
        // Use city-based approximate coordinates
        const cityCenter = getCityCenterCoordinates(
          locationData.city,
          locationData.state
        );
        if (cityCenter) {
          const approximateCoords = generateCityApproximateCoordinates(
            cityCenter,
            5
          );
          coordinates = [
            approximateCoords.longitude,
            approximateCoords.latitude,
          ];
        }
      }

      const updatedUser = await User.findByIdAndUpdate(
        userId,
        {
          $set: {
            'location.coordinates': coordinates,
            'location.city': locationData.city,
            'location.state': locationData.state,
            'location.country': locationData.country,
            updatedAt: new Date(),
          },
        },
        { new: true, runValidators: true }
      );

      if (!updatedUser) {
        throw new Error('User not found');
      }

      return updatedUser;
    } catch (error) {
      console.error('Error updating user location:', error);
      throw new Error('Failed to update user location');
    }
  }

  /**
   * Find donors within emergency radius for urgent requests
   */
  async findEmergencyDonors(
    bloodGroup: BloodGroup,
    location: Coordinates,
    excludeDonorIds: mongoose.Types.ObjectId[] = []
  ): Promise<RankedDonor[]> {
    return this.findMatchingDonors({
      bloodGroup,
      location,
      maxDistance: this.EMERGENCY_RADIUS_KM,
      urgencyLevel: 'emergency',
      excludeDonorIds,
    });
  }

  /**
   * Get donors by city (for city-based matching)
   */
  async findDonorsByCity(
    city: string,
    state: string,
    bloodGroup: BloodGroup
  ): Promise<RankedDonor[]> {
    try {
      const cityCenter = getCityCenterCoordinates(city, state);
      if (!cityCenter) {
        throw new Error('City coordinates not found');
      }

      return this.findMatchingDonors({
        bloodGroup,
        location: cityCenter,
        maxDistance: 50, // Larger radius for city-based matching
        urgencyLevel: 'medium',
      });
    } catch (error) {
      console.error('Error finding donors by city:', error);
      throw new Error('Failed to find donors by city');
    }
  }

  /**
   * Calculate distance between two users
   */
  async calculateDistanceBetweenUsers(
    userId1: mongoose.Types.ObjectId,
    userId2: mongoose.Types.ObjectId
  ): Promise<number> {
    try {
      const users = await User.find({
        _id: { $in: [userId1, userId2] },
      }).select('location.coordinates');

      if (users.length !== 2) {
        throw new Error('One or both users not found');
      }

      const [user1, user2] = users;
      const coords1: Coordinates = {
        longitude: user1.location.coordinates[0],
        latitude: user1.location.coordinates[1],
      };
      const coords2: Coordinates = {
        longitude: user2.location.coordinates[0],
        latitude: user2.location.coordinates[1],
      };

      return calculateHaversineDistance(coords1, coords2);
    } catch (error) {
      console.error('Error calculating distance between users:', error);
      throw new Error('Failed to calculate distance');
    }
  }

  /**
   * Check if donor is within seeker's preferred radius
   */
  async isDonorWithinSeekerRadius(
    seekerId: mongoose.Types.ObjectId,
    donorId: mongoose.Types.ObjectId,
    maxDistance: number
  ): Promise<boolean> {
    try {
      const distance = await this.calculateDistanceBetweenUsers(
        seekerId,
        donorId
      );
      return distance <= maxDistance;
    } catch (error) {
      console.error('Error checking donor radius:', error);
      return false;
    }
  }

  /**
   * Get nearby donors for a blood request
   */
  async getNearbyDonorsForRequest(
    requestId: mongoose.Types.ObjectId
  ): Promise<RankedDonor[]> {
    try {
      const request = await BloodRequest.findById(requestId);
      if (!request) {
        throw new Error('Blood request not found');
      }

      const location: Coordinates = {
        longitude: request.location.coordinates[0],
        latitude: request.location.coordinates[1],
      };

      // Get already contacted donor IDs to exclude them
      const excludeDonorIds = request.matchedDonors.map(match => match.donorId);

      return this.findMatchingDonors({
        bloodGroup: request.bloodGroup,
        location,
        maxDistance:
          request.urgencyLevel === 'emergency'
            ? this.EMERGENCY_RADIUS_KM
            : this.DEFAULT_RADIUS_KM,
        urgencyLevel: request.urgencyLevel,
        excludeDonorIds,
      });
    } catch (error) {
      console.error('Error getting nearby donors for request:', error);
      throw new Error('Failed to get nearby donors');
    }
  }
}

export const geoMatchingService = new GeoMatchingService();
