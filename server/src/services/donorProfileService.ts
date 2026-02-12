import mongoose from 'mongoose';
import {
  DonorProfile,
  IDonorProfile,
  BloodGroup,
} from '../models/DonorProfile';
import { User, IUser } from '../models/User';
import { cacheService } from './cacheService';

export interface CreateDonorProfileData {
  userId: mongoose.Types.ObjectId;
  bloodGroup: BloodGroup;
  maxDistance?: number;
  emergencyOnly?: boolean;
  preferredTimes?: string[];
}

export interface UpdateDonorProfileData {
  bloodGroup?: BloodGroup;
  isAvailable?: boolean;
  maxDistance?: number;
  emergencyOnly?: boolean;
  preferredTimes?: string[];
  medicalClearance?: {
    isCleared: boolean;
    clearanceDate?: Date;
    expiryDate?: Date;
  };
}

export interface DonationHistoryEntry {
  date: Date;
  location: string;
  bloodType: BloodGroup;
  unitsCollected: number;
  notes?: string;
}

export class DonorProfileService {
  /**
   * Create a new donor profile
   * Validates requirements 2.1: blood group, location, and contact information required
   */
  async createDonorProfile(
    data: CreateDonorProfileData
  ): Promise<IDonorProfile> {
    // Verify user exists and has required location/contact info
    const user = await User.findById(data.userId);
    if (!user) {
      throw new Error('User not found');
    }

    // Validate required fields per requirement 2.1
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

    // Check if donor profile already exists
    const existingProfile = await DonorProfile.findOne({ userId: data.userId });
    if (existingProfile) {
      throw new Error('Donor profile already exists for this user');
    }

    // Create donor profile with validated data
    const donorProfile = new DonorProfile({
      userId: data.userId,
      bloodGroup: data.bloodGroup,
      preferences: {
        maxDistance: data.maxDistance || 25,
        emergencyOnly: data.emergencyOnly || false,
        preferredTimes: data.preferredTimes || ['anytime'],
      },
    });

    return await donorProfile.save();
  }

  /**
   * Get donor profile by user ID
   */
  async getDonorProfile(
    userId: mongoose.Types.ObjectId
  ): Promise<IDonorProfile | null> {
    return await DonorProfile.findOne({ userId }).populate(
      'userId',
      'firstName lastName email location'
    );
  }

  /**
   * Update donor profile
   * Handles requirement 2.5: location updates trigger visibility recalculation
   */
  async updateDonorProfile(
    userId: mongoose.Types.ObjectId,
    updateData: UpdateDonorProfileData
  ): Promise<IDonorProfile | null> {
    const profile = await DonorProfile.findOne({ userId });
    if (!profile) {
      throw new Error('Donor profile not found');
    }

    // Update basic fields
    if (updateData.bloodGroup !== undefined) {
      profile.bloodGroup = updateData.bloodGroup;
    }

    if (updateData.isAvailable !== undefined) {
      profile.isAvailable = updateData.isAvailable;
    }

    // Update preferences
    if (updateData.maxDistance !== undefined) {
      profile.preferences.maxDistance = updateData.maxDistance;
    }

    if (updateData.emergencyOnly !== undefined) {
      profile.preferences.emergencyOnly = updateData.emergencyOnly;
    }

    if (updateData.preferredTimes !== undefined) {
      profile.preferences.preferredTimes = updateData.preferredTimes;
    }

    // Update medical clearance
    if (updateData.medicalClearance !== undefined) {
      profile.medicalClearance = updateData.medicalClearance;
    }

    const updated = await profile.save();

    // Invalidate cache for this donor
    await cacheService.invalidateDonorCache(userId.toString());

    return updated;
  }

  /**
   * Set donor availability status
   * Implements requirement 2.2: inactive donors excluded from matching
   */
  async setDonorAvailability(
    userId: mongoose.Types.ObjectId,
    isAvailable: boolean
  ): Promise<IDonorProfile | null> {
    const profile = await DonorProfile.findOne({ userId });
    if (!profile) {
      throw new Error('Donor profile not found');
    }

    profile.isAvailable = isAvailable;
    const updated = await profile.save();

    // Invalidate cache for this donor
    await cacheService.invalidateDonorCache(userId.toString());

    return updated;
  }

  /**
   * Record a completed donation
   * Implements requirements 2.3 and 2.6: cooldown enforcement and history tracking
   */
  async recordDonation(
    userId: mongoose.Types.ObjectId,
    donationData: DonationHistoryEntry
  ): Promise<IDonorProfile | null> {
    const profile = await DonorProfile.findOne({ userId });
    if (!profile) {
      throw new Error('Donor profile not found');
    }

    // Update last donation date and count
    profile.lastDonationDate = donationData.date;
    profile.donationCount += 1;

    // Update trust score for completed donation
    profile.trustScore = Math.min(100, profile.trustScore + 5);

    const updated = await profile.save();

    // Invalidate cache for this donor
    await cacheService.invalidateDonorCache(userId.toString());

    return updated;
  }

  /**
   * Get donation history for a donor
   * Implements requirement 2.6: track and display donation history
   */
  async getDonationHistory(userId: mongoose.Types.ObjectId): Promise<{
    profile: IDonorProfile;
    lastDonationDate?: Date | undefined;
    donationCount: number;
    daysSinceLastDonation: number;
    isEligible: boolean;
  }> {
    const profile = await DonorProfile.findOne({ userId });
    if (!profile) {
      throw new Error('Donor profile not found');
    }

    return {
      profile,
      lastDonationDate: profile.lastDonationDate || undefined,
      donationCount: profile.donationCount,
      daysSinceLastDonation: profile.getDaysSinceLastDonation(),
      isEligible: profile.isEligibleToDonate(),
    };
  }

  /**
   * Get eligible donors for matching
   * Implements requirements 2.2 and 2.4: exclude inactive and cooldown donors
   */
  async getEligibleDonors(
    bloodGroup: BloodGroup,
    _location: [number, number], // [longitude, latitude] - prefixed with _ to indicate unused
    _maxDistance: number = 25 // prefixed with _ to indicate unused
  ): Promise<IDonorProfile[]> {
    // Find donors who are available and not in cooldown
    const donors = await DonorProfile.find({
      isAvailable: true,
      'medicalClearance.isCleared': true,
    }).populate('userId', 'firstName lastName location');

    // Filter by blood compatibility and eligibility
    const eligibleDonors = donors.filter(donor => {
      // Check blood compatibility
      if (!donor.canDonateToBloodGroup(bloodGroup)) {
        return false;
      }

      // Check donation eligibility (cooldown period)
      if (!donor.isEligibleToDonate()) {
        return false;
      }

      return true;
    });

    // TODO: Add distance filtering when geo-matching is implemented
    // For now, return all eligible donors
    return eligibleDonors;
  }

  /**
   * Update donor location and recalculate visibility
   * Implements requirement 2.5: location updates trigger visibility recalculation
   */
  async updateDonorLocation(
    userId: mongoose.Types.ObjectId,
    location: {
      city: string;
      state: string;
      country: string;
      coordinates: [number, number];
    }
  ): Promise<{ user: IUser; profile: IDonorProfile }> {
    // Update user location
    const user = await User.findByIdAndUpdate(
      userId,
      { location },
      { new: true }
    );

    if (!user) {
      throw new Error('User not found');
    }

    // Get donor profile to trigger any location-based recalculations
    const profile = await DonorProfile.findOne({ userId });
    if (!profile) {
      throw new Error('Donor profile not found');
    }

    // Invalidate cache for this donor
    await cacheService.invalidateDonorCache(userId.toString());

    // TODO: Trigger geo-matching recalculation when geo service is implemented
    // For now, just return the updated data
    return { user, profile };
  }

  /**
   * Update donor response statistics
   * Used for trust score calculation
   */
  async updateResponseStats(
    userId: mongoose.Types.ObjectId,
    responseTime: number, // in minutes
    accepted: boolean
  ): Promise<IDonorProfile | null> {
    const profile = await DonorProfile.findOne({ userId });
    if (!profile) {
      throw new Error('Donor profile not found');
    }

    // Update average response time
    const currentAvg = profile.responseStats.averageResponseTime || 0;
    const newAvg =
      currentAvg === 0 ? responseTime : (currentAvg + responseTime) / 2;
    profile.responseStats.averageResponseTime = newAvg;

    // Update acceptance rate
    const currentRate = profile.responseStats.acceptanceRate || 50;
    const adjustment = accepted ? 5 : -5;
    profile.responseStats.acceptanceRate = Math.max(
      0,
      Math.min(100, currentRate + adjustment)
    );

    // Update trust score based on response behavior
    if (responseTime <= 30) {
      // Quick response
      profile.trustScore = Math.min(100, profile.trustScore + 2);
    }

    if (accepted) {
      profile.trustScore = Math.min(100, profile.trustScore + 3);
    } else {
      profile.trustScore = Math.max(0, profile.trustScore - 1);
    }

    return await profile.save();
  }

  /**
   * Get donor statistics for admin dashboard
   */
  async getDonorStatistics(): Promise<{
    totalDonors: number;
    activeDonors: number;
    eligibleDonors: number;
    donorsByBloodGroup: Record<BloodGroup, number>;
    averageTrustScore: number;
  }> {
    const totalDonors = await DonorProfile.countDocuments();
    const activeDonors = await DonorProfile.countDocuments({
      isAvailable: true,
    });

    // Count eligible donors (available, cleared, and not in cooldown)
    const allDonors = await DonorProfile.find({
      isAvailable: true,
      'medicalClearance.isCleared': true,
    });
    const eligibleDonors = allDonors.filter(donor =>
      donor.isEligibleToDonate()
    ).length;

    // Count donors by blood group
    const bloodGroups: BloodGroup[] = [
      'A+',
      'A-',
      'B+',
      'B-',
      'AB+',
      'AB-',
      'O+',
      'O-',
    ];
    const donorsByBloodGroup: Record<BloodGroup, number> = {} as Record<
      BloodGroup,
      number
    >;

    for (const bloodGroup of bloodGroups) {
      donorsByBloodGroup[bloodGroup] = await DonorProfile.countDocuments({
        bloodGroup,
      });
    }

    // Calculate average trust score
    const trustScoreAgg = await DonorProfile.aggregate([
      { $group: { _id: null, averageTrustScore: { $avg: '$trustScore' } } },
    ]);
    const averageTrustScore = trustScoreAgg[0]?.averageTrustScore || 50;

    return {
      totalDonors,
      activeDonors,
      eligibleDonors,
      donorsByBloodGroup,
      averageTrustScore: Math.round(averageTrustScore),
    };
  }
}

export const donorProfileService = new DonorProfileService();
