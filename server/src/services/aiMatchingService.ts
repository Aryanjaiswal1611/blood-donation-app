/**
 * AI Matching Service for Blood Donation Platform
 * Implements core AI matching algorithm with donor ranking, trust score calculation, and caching
 * Requirements: 3.2, 5.1
 */

import mongoose from 'mongoose';
import { User, IUser } from '../models/User';
import {
  DonorProfile,
  IDonorProfile,
  BloodGroup,
} from '../models/DonorProfile';
import { geoMatchingService, RankedDonor } from './geoMatchingService';
import { cacheService } from './cacheService';
import { Coordinates } from '../utils/locationUtils';

export interface AIMatchingCriteria {
  bloodGroup: BloodGroup;
  location: Coordinates;
  urgencyLevel: 'low' | 'medium' | 'high' | 'emergency';
  unitsNeeded: number;
  maxDistance?: number;
  excludeDonorIds?: mongoose.Types.ObjectId[];
  patientInfo?: {
    age?: number;
    condition?: string;
  };
}

export interface AIRankedDonor extends RankedDonor {
  aiScore: number;
  rankingFactors: {
    bloodCompatibility: number;
    distance: number;
    trustScore: number;
    availability: number;
    recency: number;
    responseTime: number;
    urgencyBonus: number;
  };
  recommendationReason: string;
}

export interface TrustScoreFactors {
  donationHistory: number;
  profileCompleteness: number;
  responseTime: number;
  acceptanceRate: number;
  verificationStatus: number;
  communityFeedback: number;
}

export interface MatchResult {
  requestId: mongoose.Types.ObjectId;
  rankedDonors: AIRankedDonor[];
  totalEligibleDonors: number;
  searchRadius: number;
  processingTime: number;
  cacheKey: string;
  generatedAt: Date;
}

export class AIMatchingService {
  private readonly EMERGENCY_RADIUS_KM = 50;
  private readonly DEFAULT_RADIUS_KM = 25;
  private readonly MAX_DONORS_TO_RANK = 100;
  private readonly CACHE_TTL_SECONDS = 300; // 5 minutes

  constructor() {
    // Redis handles cache expiration automatically
  }

  /**
   * Main AI matching algorithm - finds and ranks donors using AI scoring
   * Implements Requirements 3.2 and 5.1: AI-powered donor-seeker matching with scoring
   */
  async findAndRankDonors(
    criteria: AIMatchingCriteria
  ): Promise<AIRankedDonor[]> {
    const startTime = Date.now();

    try {
      // Check cache first
      const cacheKey = this.generateCacheKey(criteria);
      const cachedResult = await this.getCachedResult(cacheKey);
      if (cachedResult) {
        console.log(`AI matching cache hit for key: ${cacheKey}`);
        return cachedResult.rankedDonors;
      }

      // Determine search radius based on urgency
      const searchRadius =
        criteria.urgencyLevel === 'emergency'
          ? this.EMERGENCY_RADIUS_KM
          : criteria.maxDistance || this.DEFAULT_RADIUS_KM;

      // Get initial donor matches from geo-matching service
      const geoMatches = await geoMatchingService.findMatchingDonors({
        bloodGroup: criteria.bloodGroup,
        location: criteria.location,
        maxDistance: searchRadius,
        urgencyLevel: criteria.urgencyLevel,
        excludeDonorIds: criteria.excludeDonorIds || [],
      });

      // Apply AI ranking algorithm
      const aiRankedDonors = await this.applyAIRanking(geoMatches, criteria);

      // Limit results for performance
      const finalResults = aiRankedDonors.slice(0, this.MAX_DONORS_TO_RANK);

      // Cache the results
      const processingTime = Date.now() - startTime;
      const matchResult: MatchResult = {
        requestId: new mongoose.Types.ObjectId(), // Placeholder - will be set by caller
        rankedDonors: finalResults,
        totalEligibleDonors: geoMatches.length,
        searchRadius,
        processingTime,
        cacheKey,
        generatedAt: new Date(),
      };

      await this.cacheResult(cacheKey, matchResult);

      console.log(
        `AI matching completed: ${finalResults.length} donors ranked in ${processingTime}ms`
      );
      return finalResults;
    } catch (error) {
      console.error('Error in AI matching algorithm:', error);
      if (error instanceof Error) {
        throw new Error(
          `Failed to execute AI matching algorithm: ${error.message}`
        );
      }
      throw new Error('Failed to execute AI matching algorithm');
    }
  }

  /**
   * Apply AI ranking algorithm to donor matches
   * Considers multiple factors with intelligent weighting
   */
  private async applyAIRanking(
    geoMatches: RankedDonor[],
    criteria: AIMatchingCriteria
  ): Promise<AIRankedDonor[]> {
    const aiRankedDonors: AIRankedDonor[] = [];

    for (const match of geoMatches) {
      // Calculate individual ranking factors
      const factors = await this.calculateRankingFactors(match, criteria);

      // Calculate AI score using weighted algorithm
      const aiScore = this.calculateAIScore(factors, criteria.urgencyLevel);

      // Generate recommendation reason
      const recommendationReason = this.generateRecommendationReason(
        factors,
        match
      );

      aiRankedDonors.push({
        ...match,
        aiScore,
        rankingFactors: factors,
        recommendationReason,
      });
    }

    // Sort by AI score (highest first)
    return aiRankedDonors.sort((a, b) => b.aiScore - a.aiScore);
  }

  /**
   * Calculate individual ranking factors for a donor
   */
  private async calculateRankingFactors(
    match: RankedDonor,
    criteria: AIMatchingCriteria
  ): Promise<AIRankedDonor['rankingFactors']> {
    const donor = match.donor;
    const user = match.user;

    return {
      bloodCompatibility: this.calculateBloodCompatibilityScore(
        donor.bloodGroup,
        criteria.bloodGroup
      ),
      distance: this.calculateDistanceScore(
        match.distance,
        criteria.urgencyLevel
      ),
      trustScore: await this.calculateEnhancedTrustScore(donor, user),
      availability: this.calculateAvailabilityScore(donor),
      recency: this.calculateRecencyScore(donor.lastDonationDate),
      responseTime: this.calculateResponseTimeScore(
        donor.responseStats?.averageResponseTime || 60
      ),
      urgencyBonus: this.calculateUrgencyBonus(
        criteria.urgencyLevel,
        match.distance
      ),
    };
  }

  /**
   * Calculate AI score using weighted factors
   */
  private calculateAIScore(
    factors: AIRankedDonor['rankingFactors'],
    urgencyLevel: string
  ): number {
    // Dynamic weights based on urgency level
    const weights = this.getWeightsByUrgency(urgencyLevel);

    const baseScore =
      factors.bloodCompatibility * weights.bloodCompatibility +
      factors.distance * weights.distance +
      factors.trustScore * weights.trustScore +
      factors.availability * weights.availability +
      factors.recency * weights.recency +
      factors.responseTime * weights.responseTime;

    // Apply urgency bonus
    const finalScore = baseScore + factors.urgencyBonus;

    return Math.min(1000, Math.max(0, Math.round(finalScore)));
  }

  /**
   * Get dynamic weights based on urgency level
   */
  private getWeightsByUrgency(urgencyLevel: string): Record<string, number> {
    const weightConfigs = {
      emergency: {
        bloodCompatibility: 0.25,
        distance: 0.3,
        availability: 0.2,
        trustScore: 0.1,
        recency: 0.1,
        responseTime: 0.05,
      },
      high: {
        bloodCompatibility: 0.25,
        distance: 0.25,
        trustScore: 0.2,
        availability: 0.15,
        recency: 0.1,
        responseTime: 0.05,
      },
      medium: {
        bloodCompatibility: 0.2,
        distance: 0.2,
        trustScore: 0.25,
        availability: 0.15,
        recency: 0.15,
        responseTime: 0.05,
      },
      low: {
        bloodCompatibility: 0.2,
        distance: 0.15,
        trustScore: 0.3,
        availability: 0.15,
        recency: 0.15,
        responseTime: 0.05,
      },
    };

    return (
      weightConfigs[urgencyLevel as keyof typeof weightConfigs] ||
      weightConfigs.medium
    );
  }

  /**
   * Enhanced blood compatibility scoring with AI logic
   */
  private calculateBloodCompatibilityScore(
    donorBloodGroup: BloodGroup,
    recipientBloodGroup: BloodGroup
  ): number {
    // Perfect match gets highest score
    if (donorBloodGroup === recipientBloodGroup) {
      return 100;
    }

    // Universal donor (O-) gets very high score
    if (donorBloodGroup === 'O-') {
      return 95;
    }

    // O+ universal for positive recipients
    if (donorBloodGroup === 'O+' && recipientBloodGroup.endsWith('+')) {
      return 90;
    }

    // Same ABO group but different Rh
    const donorABO = donorBloodGroup.slice(0, -1);
    const recipientABO = recipientBloodGroup.slice(0, -1);

    if (donorABO === recipientABO) {
      return 85;
    }

    // Other compatible combinations
    const compatibilityMatrix: Record<string, number> = {
      'A->AB': 80,
      'B->AB': 80,
      'A-->AB-': 75,
      'B-->AB-': 75,
      'O+->A+': 70,
      'O+->B+': 70,
      'O+->AB+': 70,
    };

    const key = `${donorBloodGroup}->${recipientBloodGroup}`;
    return compatibilityMatrix[key] || 0;
  }

  /**
   * Enhanced distance scoring with AI logic
   */
  private calculateDistanceScore(
    distance: number,
    urgencyLevel: string
  ): number {
    // Emergency requests prioritize very close donors
    if (urgencyLevel === 'emergency') {
      if (distance <= 5) return 100;
      if (distance <= 10) return 90;
      if (distance <= 25) return 75;
      if (distance <= 50) return 50;
      return 0;
    }

    // Standard distance scoring with 25km priority boost
    let baseScore: number;
    if (distance <= 5) baseScore = 100;
    else if (distance <= 10) baseScore = 95;
    else if (distance <= 25)
      baseScore = 85; // Priority zone
    else if (distance <= 50) baseScore = 60;
    else baseScore = Math.max(0, 100 - distance);

    // Apply 25km priority boost as per Requirements 7.3
    const priorityBoost = distance <= 25 ? 15 : 0;

    return Math.min(100, baseScore + priorityBoost);
  }

  /**
   * Enhanced trust score calculation with AI analysis
   * Implements Requirements 5.4 and 5.5: AI trust score based on multiple factors
   */
  async calculateEnhancedTrustScore(
    donor: IDonorProfile,
    user: IUser
  ): Promise<number> {
    const factors = await this.calculateTrustScoreFactors(donor, user);

    // Dynamic weights based on donor experience level
    const weights = this.getDynamicTrustScoreWeights(donor.donationCount);

    const enhancedTrustScore =
      factors.donationHistory * weights.donationHistory +
      factors.profileCompleteness * weights.profileCompleteness +
      factors.responseTime * weights.responseTime +
      factors.acceptanceRate * weights.acceptanceRate +
      factors.verificationStatus * weights.verificationStatus +
      factors.communityFeedback * weights.communityFeedback;

    // Apply behavioral bonuses and penalties
    const behavioralAdjustment = this.calculateBehavioralAdjustment(
      donor,
      user
    );
    const finalScore = enhancedTrustScore + behavioralAdjustment;

    return Math.min(100, Math.max(0, Math.round(finalScore)));
  }

  /**
   * Get dynamic trust score weights based on donor experience
   */
  private getDynamicTrustScoreWeights(
    donationCount: number
  ): Record<string, number> {
    if (donationCount === 0) {
      // New donors: emphasize profile completeness and verification
      return {
        donationHistory: 0.1,
        profileCompleteness: 0.3,
        responseTime: 0.15,
        acceptanceRate: 0.15,
        verificationStatus: 0.25,
        communityFeedback: 0.05,
      };
    } else if (donationCount < 5) {
      // Beginner donors: balance between profile and early behavior
      return {
        donationHistory: 0.2,
        profileCompleteness: 0.2,
        responseTime: 0.2,
        acceptanceRate: 0.2,
        verificationStatus: 0.15,
        communityFeedback: 0.05,
      };
    } else {
      // Experienced donors: emphasize behavior and history
      return {
        donationHistory: 0.3,
        profileCompleteness: 0.1,
        responseTime: 0.25,
        acceptanceRate: 0.25,
        verificationStatus: 0.05,
        communityFeedback: 0.05,
      };
    }
  }

  /**
   * Calculate behavioral adjustments to trust score
   */
  private calculateBehavioralAdjustment(
    donor: IDonorProfile,
    user: IUser
  ): number {
    let adjustment = 0;

    // Account age bonus (older accounts are more trustworthy)
    const accountAgeMonths = Math.floor(
      (Date.now() - user.createdAt.getTime()) / (1000 * 60 * 60 * 24 * 30)
    );
    if (accountAgeMonths >= 12) adjustment += 3;
    else if (accountAgeMonths >= 6) adjustment += 2;
    else if (accountAgeMonths >= 3) adjustment += 1;

    // Consistency bonus (regular donations)
    if (donor.donationCount >= 3) {
      const avgDonationInterval = this.calculateAverageDonationInterval(donor);
      if (avgDonationInterval && avgDonationInterval <= 90) {
        // Regular donations every ~3 months
        adjustment += 3;
      }
    }

    // Availability reliability bonus
    if (donor.isAvailable && donor.medicalClearance.isCleared) {
      adjustment += 1;
    }

    // Emergency willingness bonus
    if (!donor.preferences.emergencyOnly) {
      adjustment += 2; // Willing to help in non-emergency situations
    }

    // Medical clearance currency bonus
    if (donor.medicalClearance.expiryDate) {
      const daysUntilExpiry = Math.floor(
        (donor.medicalClearance.expiryDate.getTime() - Date.now()) /
          (1000 * 60 * 60 * 24)
      );
      if (daysUntilExpiry > 180) adjustment += 1; // Current clearance
    }

    return adjustment;
  }

  /**
   * Calculate average donation interval for consistency analysis
   */
  private calculateAverageDonationInterval(
    donor: IDonorProfile
  ): number | null {
    if (donor.donationCount < 2 || !donor.lastDonationDate) {
      return null;
    }

    // Estimate based on account age and donation count
    const accountAgeMonths = Math.floor(
      (Date.now() - donor.createdAt.getTime()) / (1000 * 60 * 60 * 24 * 30)
    );

    return (accountAgeMonths / donor.donationCount) * 30; // Convert to days
  }

  /**
   * Calculate trust score factors
   */
  private async calculateTrustScoreFactors(
    donor: IDonorProfile,
    user: IUser
  ): Promise<TrustScoreFactors> {
    return {
      donationHistory: this.calculateDonationHistoryScore(donor),
      profileCompleteness: this.calculateProfileCompletenessScore(donor, user),
      responseTime: this.calculateResponseTimeScore(
        donor.responseStats?.averageResponseTime || 60
      ),
      acceptanceRate: donor.responseStats?.acceptanceRate || 50,
      verificationStatus: user.isVerified ? 100 : 30,
      communityFeedback: donor.trustScore, // Use existing trust score as community feedback
    };
  }

  /**
   * Calculate donation history score with experience-based analysis
   */
  private calculateDonationHistoryScore(donor: IDonorProfile): number {
    const donationCount = donor.donationCount;

    if (donationCount === 0) {
      return 45; // New donors get moderate score with potential
    }

    // Base score calculation with diminishing returns
    let baseScore: number;
    if (donationCount >= 50)
      baseScore = 100; // Exceptional donors
    else if (donationCount >= 25)
      baseScore = 95; // Veteran donors
    else if (donationCount >= 15)
      baseScore = 90; // Very experienced
    else if (donationCount >= 10)
      baseScore = 85; // Experienced
    else if (donationCount >= 5)
      baseScore = 75; // Regular donors
    else if (donationCount >= 3)
      baseScore = 65; // Committed donors
    else if (donationCount >= 2)
      baseScore = 60; // Returning donors
    else baseScore = 55; // First-time donors who returned

    // Consistency bonus based on donation frequency
    if (donationCount >= 3) {
      const avgInterval = this.calculateAverageDonationInterval(donor);
      if (avgInterval && avgInterval <= 120) {
        // Regular donations every ~4 months
        baseScore += 5;
      }
    }

    // Recent activity bonus
    if (donor.lastDonationDate) {
      const daysSinceLastDonation = Math.floor(
        (Date.now() - donor.lastDonationDate.getTime()) / (1000 * 60 * 60 * 24)
      );

      if (daysSinceLastDonation <= 365) {
        // Active within last year
        baseScore += 3;
      } else if (daysSinceLastDonation <= 730) {
        // Active within last 2 years
        baseScore += 1;
      }
    }

    return Math.min(100, baseScore);
  }

  /**
   * Calculate profile completeness score with detailed analysis
   */
  private calculateProfileCompletenessScore(
    donor: IDonorProfile,
    user: IUser
  ): number {
    let score = 0;

    // Basic profile fields (30 points max)
    if (
      user.firstName &&
      user.lastName &&
      user.firstName.length > 1 &&
      user.lastName.length > 1
    ) {
      score += 15;
    }
    if (user.email && user.email.includes('@')) score += 5;
    if (user.location?.city && user.location?.state && user.location?.country)
      score += 5;
    if (user.location?.coordinates && user.location.coordinates.length === 2)
      score += 5;

    // Donor-specific fields (25 points max)
    if (donor.bloodGroup) score += 8;
    if (donor.preferences?.maxDistance && donor.preferences.maxDistance > 0)
      score += 5;
    if (
      donor.preferences?.preferredTimes?.length &&
      donor.preferences.preferredTimes.length > 0
    )
      score += 4;
    if (donor.medicalClearance?.isCleared) score += 8;

    // Medical clearance details (20 points max)
    if (donor.medicalClearance?.clearanceDate) score += 10;
    if (donor.medicalClearance?.expiryDate) {
      const isCurrentClearance = donor.medicalClearance.expiryDate > new Date();
      score += isCurrentClearance ? 10 : 5;
    }

    // Verification and activity status (15 points max)
    if (user.isVerified) score += 10;
    if (user.isActive) score += 5;

    // Preference details (10 points max)
    if (
      donor.preferences?.preferredTimes?.includes('anytime') ||
      (donor.preferences?.preferredTimes?.length &&
        donor.preferences.preferredTimes.length >= 2)
    ) {
      score += 5; // Flexible availability
    }
    if (donor.preferences?.maxDistance && donor.preferences.maxDistance >= 25) {
      score += 5; // Willing to travel reasonable distance
    }

    // Return raw score (0-100 scale already)
    return Math.min(100, score);
  }

  /**
   * Calculate availability score
   */
  private calculateAvailabilityScore(donor: IDonorProfile): number {
    let score = 0;

    if (donor.isAvailable) score += 40;
    if (donor.medicalClearance.isCleared) score += 30;
    if (!donor.preferences.emergencyOnly) score += 20;

    // Check eligibility manually since donor might be a plain object from aggregation
    const isEligible = this.checkDonorEligibility(donor);
    if (isEligible) score += 10;

    return Math.min(100, score);
  }

  /**
   * Check if donor is eligible to donate (manual check for plain objects)
   */
  private checkDonorEligibility(donor: IDonorProfile): boolean {
    // Check availability and medical clearance
    if (!donor.isAvailable || !donor.medicalClearance.isCleared) {
      return false;
    }

    // Check medical clearance expiry
    if (
      donor.medicalClearance.expiryDate &&
      new Date(donor.medicalClearance.expiryDate) < new Date()
    ) {
      return false;
    }

    // Check cooldown period (56 days for whole blood)
    if (donor.lastDonationDate) {
      const daysSince = Math.floor(
        (Date.now() - new Date(donor.lastDonationDate).getTime()) /
          (1000 * 60 * 60 * 24)
      );
      if (daysSince < 56) {
        return false;
      }
    }

    return true;
  }

  /**
   * Calculate recency score based on last donation
   */
  private calculateRecencyScore(lastDonationDate?: Date): number {
    if (!lastDonationDate) {
      return 100; // New donors get highest score
    }

    const daysSince = Math.floor(
      (Date.now() - lastDonationDate.getTime()) / (1000 * 60 * 60 * 24)
    );

    if (daysSince >= 365) return 100; // 1+ years
    if (daysSince >= 180) return 90; // 6+ months
    if (daysSince >= 120) return 80; // 4+ months
    if (daysSince >= 90) return 70; // 3+ months
    if (daysSince >= 56) return 60; // Eligible (56+ days)

    return 0; // Not eligible yet
  }

  /**
   * Calculate response time score with contextual analysis
   */
  private calculateResponseTimeScore(averageResponseTime?: number): number {
    if (!averageResponseTime) {
      return 50; // Default score for new donors
    }

    // Base scoring with more granular levels
    let baseScore: number;
    if (averageResponseTime <= 10)
      baseScore = 100; // Exceptional (10 min)
    else if (averageResponseTime <= 20)
      baseScore = 95; // Excellent (20 min)
    else if (averageResponseTime <= 30)
      baseScore = 90; // Very good (30 min)
    else if (averageResponseTime <= 45)
      baseScore = 85; // Good (45 min)
    else if (averageResponseTime <= 60)
      baseScore = 80; // Acceptable (1 hour)
    else if (averageResponseTime <= 90)
      baseScore = 70; // Fair (1.5 hours)
    else if (averageResponseTime <= 120)
      baseScore = 60; // Slow (2 hours)
    else if (averageResponseTime <= 240)
      baseScore = 45; // Very slow (4 hours)
    else if (averageResponseTime <= 480)
      baseScore = 30; // Poor (8 hours)
    else baseScore = 20; // Unacceptable

    // Context-based adjustments
    // Emergency response bonus for very fast responders
    if (averageResponseTime <= 15) {
      baseScore += 5; // Bonus for emergency-ready donors
    }

    // Consistency matters more than speed for some donors
    // This would be enhanced with actual response time variance data

    return Math.min(100, baseScore);
  }

  /**
   * Calculate urgency bonus
   */
  private calculateUrgencyBonus(
    urgencyLevel: string,
    distance: number
  ): number {
    const bonusMultipliers = {
      emergency: 50,
      high: 30,
      medium: 15,
      low: 0,
    };

    const baseBonus =
      bonusMultipliers[urgencyLevel as keyof typeof bonusMultipliers] || 0;

    // Additional bonus for very close donors in emergency situations
    if (urgencyLevel === 'emergency' && distance <= 10) {
      return baseBonus + 25;
    }

    return baseBonus;
  }

  /**
   * Generate human-readable recommendation reason
   */
  private generateRecommendationReason(
    factors: AIRankedDonor['rankingFactors'],
    match: RankedDonor
  ): string {
    const reasons: string[] = [];

    // Blood compatibility
    if (factors.bloodCompatibility >= 95) {
      reasons.push('Perfect blood compatibility');
    } else if (factors.bloodCompatibility >= 85) {
      reasons.push('Excellent blood compatibility');
    }

    // Distance
    if (match.distance <= 5) {
      reasons.push('Very close location');
    } else if (match.distance <= 25) {
      reasons.push('Within priority radius');
    }

    // Trust score
    if (factors.trustScore >= 80) {
      reasons.push('High trust score');
    }

    // Experience
    if (match.donor.donationCount >= 10) {
      reasons.push('Experienced donor');
    } else if (match.donor.donationCount === 0) {
      reasons.push('New donor - eager to help');
    }

    // Response time
    if (factors.responseTime >= 90) {
      reasons.push('Fast response time');
    }

    // Availability
    if (factors.availability >= 90) {
      reasons.push('Highly available');
    }

    return reasons.length > 0
      ? reasons.slice(0, 3).join(', ')
      : 'Good overall match';
  }

  /**
   * Update trust score after interaction with comprehensive analysis
   * Implements Requirements 5.5: update scores after each interaction
   */
  async updateTrustScoreAfterInteraction(
    donorId: mongoose.Types.ObjectId,
    interactionType:
      | 'response'
      | 'acceptance'
      | 'rejection'
      | 'completion'
      | 'no_show'
      | 'cancellation',
    responseTime?: number,
    additionalContext?: {
      urgencyLevel?: string;
      wasEmergency?: boolean;
      seekerRating?: number;
    }
  ): Promise<void> {
    try {
      const donor = await DonorProfile.findOne({ userId: donorId });
      if (!donor) {
        throw new Error('Donor not found');
      }

      const user = await User.findById(donorId);
      if (!user) {
        throw new Error('User not found');
      }

      // Calculate current trust score
      const currentTrustScore = await this.calculateEnhancedTrustScore(
        donor,
        user
      );

      // Calculate interaction-specific adjustments
      const adjustment = this.calculateInteractionAdjustment(
        interactionType,
        responseTime,
        additionalContext
      );

      // Update response statistics
      await this.updateResponseStatistics(donor, interactionType, responseTime);

      // Apply trust score adjustment
      const newTrustScore = Math.min(
        100,
        Math.max(0, currentTrustScore + adjustment)
      );

      // Update donor profile
      donor.trustScore = newTrustScore;
      await donor.save();

      console.log(
        `Trust score updated for donor ${donorId}: ${currentTrustScore} -> ${newTrustScore} (${interactionType}, adjustment: ${adjustment})`
      );
    } catch (error) {
      console.error('Error updating trust score:', error);
      throw new Error('Failed to update trust score');
    }
  }

  /**
   * Calculate interaction-specific trust score adjustment
   */
  private calculateInteractionAdjustment(
    interactionType: string,
    responseTime?: number,
    additionalContext?: {
      urgencyLevel?: string;
      wasEmergency?: boolean;
      seekerRating?: number;
    }
  ): number {
    let adjustment = 0;

    switch (interactionType) {
      case 'response':
        // Base response bonus
        adjustment = 1;

        // Response time bonus/penalty
        if (responseTime) {
          if (responseTime <= 15)
            adjustment += 3; // Very fast response
          else if (responseTime <= 30)
            adjustment += 2; // Fast response
          else if (responseTime <= 60)
            adjustment += 1; // Good response
          else if (responseTime > 240) adjustment -= 1; // Slow response
        }

        // Emergency response bonus
        if (
          additionalContext?.wasEmergency &&
          responseTime &&
          responseTime <= 30
        ) {
          adjustment += 5; // Emergency fast response
        }
        break;

      case 'acceptance':
        adjustment = 5;

        // Emergency acceptance bonus
        if (additionalContext?.wasEmergency) {
          adjustment += 5;
        }

        // Urgency-based bonus
        if (additionalContext?.urgencyLevel === 'high') {
          adjustment += 2;
        }
        break;

      case 'rejection':
        // Reasonable rejection (better than no response)
        adjustment = -1;

        // Emergency rejection penalty
        if (additionalContext?.wasEmergency) {
          adjustment -= 3;
        }
        break;

      case 'completion':
        // Successful donation completion
        adjustment = 10;

        // Seeker rating bonus
        if (additionalContext?.seekerRating) {
          if (additionalContext.seekerRating >= 4.5) adjustment += 5;
          else if (additionalContext.seekerRating >= 4.0) adjustment += 3;
          else if (additionalContext.seekerRating >= 3.5) adjustment += 1;
          else if (additionalContext.seekerRating < 3.0) adjustment -= 2;
        }

        // Emergency completion bonus
        if (additionalContext?.wasEmergency) {
          adjustment += 5;
        }
        break;

      case 'no_show':
        // Significant penalty for no-shows
        adjustment = -12;

        // Emergency no-show severe penalty
        if (additionalContext?.wasEmergency) {
          adjustment -= 13; // Total -25
        }
        break;

      case 'cancellation':
        // Moderate penalty for last-minute cancellations
        adjustment = -5;

        // Emergency cancellation penalty
        if (additionalContext?.wasEmergency) {
          adjustment -= 5;
        }
        break;

      default:
        adjustment = 0;
    }

    return adjustment;
  }

  /**
   * Update donor response statistics
   */
  private async updateResponseStatistics(
    donor: IDonorProfile,
    interactionType: string,
    responseTime?: number
  ): Promise<void> {
    // Update average response time
    if (responseTime && interactionType === 'response') {
      const currentAvg =
        donor.responseStats?.averageResponseTime || responseTime;
      const newAvg = (currentAvg + responseTime) / 2;

      if (!donor.responseStats) {
        donor.responseStats = {};
      }
      donor.responseStats.averageResponseTime = Math.round(newAvg);
    }

    // Update acceptance rate (simplified - in production, track more detailed stats)
    if (interactionType === 'acceptance' || interactionType === 'rejection') {
      const currentRate = donor.responseStats?.acceptanceRate || 50;
      const adjustment = interactionType === 'acceptance' ? 2 : -2;
      const newRate = Math.min(100, Math.max(0, currentRate + adjustment));

      if (!donor.responseStats) {
        donor.responseStats = {};
      }
      donor.responseStats.acceptanceRate = newRate;
    }
  }

  /**
   * Cache management methods using Redis
   */
  private generateCacheKey(criteria: AIMatchingCriteria): string {
    const keyData = {
      bloodGroup: criteria.bloodGroup,
      lat: Math.round(criteria.location.latitude * 1000) / 1000, // Round to 3 decimal places
      lng: Math.round(criteria.location.longitude * 1000) / 1000,
      urgency: criteria.urgencyLevel,
      units: criteria.unitsNeeded,
      maxDist: criteria.maxDistance || this.DEFAULT_RADIUS_KM,
      exclude:
        criteria.excludeDonorIds
          ?.map(id => id.toString())
          .sort()
          .join(',') || '',
    };

    return `ai_match_${Buffer.from(JSON.stringify(keyData)).toString('base64')}`;
  }

  private async getCachedResult(cacheKey: string): Promise<MatchResult | null> {
    return await cacheService.get<MatchResult>(cacheKey, { prefix: 'matches' });
  }

  private async cacheResult(
    cacheKey: string,
    result: MatchResult
  ): Promise<void> {
    await cacheService.set(cacheKey, result, {
      prefix: 'matches',
      ttl: this.CACHE_TTL_SECONDS,
    });
  }

  /**
   * Invalidate matching cache for a specific donor
   */
  public async invalidateDonorMatchCache(
    donorId: mongoose.Types.ObjectId
  ): Promise<void> {
    await cacheService.invalidateDonorCache(donorId.toString());
  }

  /**
   * Invalidate matching cache for a specific request
   */
  public async invalidateRequestMatchCache(
    requestId: mongoose.Types.ObjectId
  ): Promise<void> {
    await cacheService.invalidateRequestCache(requestId.toString());
  }

  /**
   * Get trust score insights and analytics for a donor
   */
  async getTrustScoreInsights(donorId: mongoose.Types.ObjectId): Promise<{
    currentScore: number;
    factors: TrustScoreFactors;
    strengths: string[];
    improvementAreas: string[];
    recommendations: string[];
    scoreHistory?: {
      trend: 'increasing' | 'decreasing' | 'stable';
      changeLastMonth: number;
    };
  }> {
    try {
      const donor = await DonorProfile.findOne({ userId: donorId });
      if (!donor) {
        throw new Error('Donor not found');
      }

      const user = await User.findById(donorId);
      if (!user) {
        throw new Error('User not found');
      }

      const currentScore = await this.calculateEnhancedTrustScore(donor, user);
      const factors = await this.calculateTrustScoreFactors(donor, user);

      // Analyze strengths and weaknesses
      const strengths: string[] = [];
      const improvementAreas: string[] = [];
      const recommendations: string[] = [];

      // Analyze each factor
      if (factors.donationHistory >= 80) {
        strengths.push('Excellent donation history');
      } else if (factors.donationHistory <= 40) {
        improvementAreas.push('Limited donation history');
        recommendations.push('Continue donating regularly to build trust');
      }

      if (factors.profileCompleteness >= 90) {
        strengths.push('Complete and detailed profile');
      } else if (factors.profileCompleteness <= 70) {
        improvementAreas.push('Incomplete profile information');
        recommendations.push(
          'Complete your profile with medical clearance and preferences'
        );
      }

      if (factors.responseTime >= 85) {
        strengths.push('Very responsive to requests');
      } else if (factors.responseTime <= 60) {
        improvementAreas.push('Slow response times');
        recommendations.push(
          'Try to respond to requests within 30 minutes when possible'
        );
      }

      if (factors.acceptanceRate >= 70) {
        strengths.push('High acceptance rate');
      } else if (factors.acceptanceRate <= 40) {
        improvementAreas.push('Low acceptance rate');
        recommendations.push('Consider accepting more requests when available');
      }

      if (factors.verificationStatus >= 80) {
        strengths.push('Verified account');
      } else {
        improvementAreas.push('Unverified account');
        recommendations.push('Complete account verification to increase trust');
      }

      return {
        currentScore,
        factors,
        strengths,
        improvementAreas,
        recommendations,
        scoreHistory: {
          trend: 'stable', // TODO: Implement actual trend analysis
          changeLastMonth: 0,
        },
      };
    } catch (error) {
      console.error('Error getting trust score insights:', error);
      throw new Error('Failed to get trust score insights');
    }
  }

  /**
   * Batch update trust scores for multiple donors (for maintenance/recalculation)
   */
  async batchUpdateTrustScores(donorIds?: mongoose.Types.ObjectId[]): Promise<{
    updated: number;
    errors: number;
    averageScore: number;
  }> {
    try {
      let query = {};
      if (donorIds && donorIds.length > 0) {
        query = { userId: { $in: donorIds } };
      }

      const donors = await DonorProfile.find(query).populate('userId');
      let updated = 0;
      let errors = 0;
      let totalScore = 0;

      for (const donor of donors) {
        try {
          const user = donor.userId as any; // Populated user
          const newTrustScore = await this.calculateEnhancedTrustScore(
            donor,
            user
          );

          donor.trustScore = newTrustScore;
          await donor.save();

          updated++;
          totalScore += newTrustScore;
        } catch (error) {
          console.error(
            `Error updating trust score for donor ${donor.userId}:`,
            error
          );
          errors++;
        }
      }

      const averageScore = updated > 0 ? Math.round(totalScore / updated) : 0;

      console.log(
        `Batch trust score update completed: ${updated} updated, ${errors} errors, average score: ${averageScore}`
      );

      return {
        updated,
        errors,
        averageScore,
      };
    } catch (error) {
      console.error('Error in batch trust score update:', error);
      throw new Error('Failed to batch update trust scores');
    }
  }

  /**
   * Get cache statistics
   */
  async getCacheStats(): Promise<{
    totalEntries: number;
    memoryUsage: string;
    hitRate: number;
  }> {
    const stats = await cacheService.getStats('matches');
    return {
      totalEntries: stats.totalRequests,
      memoryUsage: 'N/A', // Redis manages memory
      hitRate: stats.hitRate,
    };
  }

  /**
   * Clear all cache entries
   */
  async clearCache(): Promise<void> {
    await cacheService.invalidateMatchingCache();
    console.log('AI matching cache cleared');
  }

  /**
   * Get trust score statistics for analytics
   */
  async getTrustScoreStatistics(): Promise<{
    averageScore: number;
    scoreDistribution: Record<string, number>;
    totalDonors: number;
    verifiedDonors: number;
    activeDonors: number;
  }> {
    try {
      const donors = await DonorProfile.find({}).populate('userId');

      let totalScore = 0;
      let verifiedCount = 0;
      let activeCount = 0;
      const scoreRanges = {
        'Excellent (90-100)': 0,
        'Very Good (80-89)': 0,
        'Good (70-79)': 0,
        'Fair (60-69)': 0,
        'Poor (50-59)': 0,
        'Very Poor (0-49)': 0,
      };

      for (const donor of donors) {
        const user = donor.userId as any;
        totalScore += donor.trustScore;

        if (user.isVerified) verifiedCount++;
        if (donor.isAvailable) activeCount++;

        // Categorize score
        if (donor.trustScore >= 90) scoreRanges['Excellent (90-100)']++;
        else if (donor.trustScore >= 80) scoreRanges['Very Good (80-89)']++;
        else if (donor.trustScore >= 70) scoreRanges['Good (70-79)']++;
        else if (donor.trustScore >= 60) scoreRanges['Fair (60-69)']++;
        else if (donor.trustScore >= 50) scoreRanges['Poor (50-59)']++;
        else scoreRanges['Very Poor (0-49)']++;
      }

      return {
        averageScore:
          donors.length > 0 ? Math.round(totalScore / donors.length) : 0,
        scoreDistribution: scoreRanges,
        totalDonors: donors.length,
        verifiedDonors: verifiedCount,
        activeDonors: activeCount,
      };
    } catch (error) {
      console.error('Error getting trust score statistics:', error);
      throw new Error('Failed to get trust score statistics');
    }
  }
}

export const aiMatchingService = new AIMatchingService();
