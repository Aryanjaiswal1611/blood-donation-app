import mongoose from 'mongoose';
import {
  BloodRequest,
  IBloodRequest,
  UrgencyLevel,
  RequestStatus,
  ContactStatus,
} from '../models/BloodRequest';
import { User, IUser } from '../models/User';
import { DonorProfile, IDonorProfile } from '../models/DonorProfile';
import { SeekerProfile } from '../models/SeekerProfile';
import { notificationService } from './notificationService';
import { priorityQueueService } from './priorityQueueService';
import { aiMatchingService } from './aiMatchingService';
import { aiRequestEnhancementService } from './aiRequestEnhancementService';

export interface CreateBloodRequestData {
  seekerId: mongoose.Types.ObjectId;
  bloodGroup: string;
  urgencyLevel: UrgencyLevel;
  unitsNeeded: number;
  location: {
    hospital?: string;
    address: string;
    city: string;
    coordinates: [number, number];
  };
  patientInfo?: {
    age?: number;
    gender?: string;
    condition?: string;
  };
  description: string;
}

export interface UpdateBloodRequestData {
  status?: RequestStatus;
  description?: string;
  patientInfo?: {
    age?: number;
    gender?: string;
    condition?: string;
  };
}

export interface BloodRequestMatch {
  request: IBloodRequest;
  matchedDonors: Array<{
    donor: IDonorProfile;
    user: IUser;
    distance: number;
    compatibilityScore: number;
    lastDonationDate?: Date | undefined;
    trustScore: number;
  }>;
}

export interface BloodRequestFilters {
  bloodGroup?: string;
  urgencyLevel?: UrgencyLevel;
  status?: RequestStatus;
  location?: {
    coordinates: [number, number];
    maxDistance: number; // km
  };
  dateRange?: {
    start: Date;
    end: Date;
  };
}

export class BloodRequestService {
  /**
   * Create a new blood request
   * Implements requirements 3.1: require blood group, location, and urgency level
   */
  async createBloodRequest(
    data: CreateBloodRequestData
  ): Promise<IBloodRequest> {
    // Verify seeker exists and has required information
    const seeker = await User.findById(data.seekerId);
    if (!seeker) {
      throw new Error('Seeker not found');
    }

    // Verify seeker has a profile
    const seekerProfile = await SeekerProfile.findOne({
      userId: data.seekerId,
    });
    if (!seekerProfile) {
      throw new Error(
        'Seeker profile not found. Please create a seeker profile first.'
      );
    }

    if (!seekerProfile.isActive) {
      throw new Error(
        'Seeker profile is inactive. Please activate your profile to create requests.'
      );
    }

    // Validate blood group compatibility
    if (!this.isValidBloodGroup(data.bloodGroup)) {
      throw new Error('Invalid blood group specified');
    }

    // Validate location coordinates
    if (!this.isValidCoordinates(data.location.coordinates)) {
      throw new Error('Invalid location coordinates');
    }

    // Validate urgency level
    if (!this.isValidUrgencyLevel(data.urgencyLevel)) {
      throw new Error('Invalid urgency level specified');
    }

    // Enhance the request description using AI
    let enhancedDescription = data.description;

    try {
      const enhancement = await aiRequestEnhancementService.enhanceRequest(
        data.description,
        {
          bloodGroup: data.bloodGroup as any,
          location: data.location.hospital || data.location.city,
          ...(data.patientInfo?.age !== undefined && {
            patientAge: data.patientInfo.age,
          }),
          unitsNeeded: data.unitsNeeded,
        }
      );

      enhancedDescription = enhancement.enhancedText;

      // If AI detected higher urgency than user specified, log it
      const urgencyLevels = ['low', 'medium', 'high', 'emergency'];
      const userUrgencyIndex = urgencyLevels.indexOf(data.urgencyLevel);
      const detectedUrgencyIndex = urgencyLevels.indexOf(
        enhancement.urgencyLevel
      );

      if (detectedUrgencyIndex > userUrgencyIndex) {
        console.log(
          `AI detected higher urgency (${enhancement.urgencyLevel}) than user specified (${data.urgencyLevel}) for request`
        );
      }
    } catch (error) {
      console.error('Error enhancing blood request:', error);
      // Continue with original description if enhancement fails
    }

    // Create the blood request
    const bloodRequest = new BloodRequest({
      seekerId: data.seekerId,
      bloodGroup: data.bloodGroup,
      urgencyLevel: data.urgencyLevel,
      unitsNeeded: data.unitsNeeded,
      location: data.location,
      patientInfo: data.patientInfo || {},
      description: data.description,
      enhancedDescription,
      status: 'active',
    });

    const savedRequest = await bloodRequest.save();

    // Update seeker profile statistics
    seekerProfile.requestStats.totalRequests += 1;
    await seekerProfile.save();

    // Add to priority queue for processing and notifications
    await priorityQueueService.addToQueue(savedRequest);

    // For emergency requests, send immediate notifications
    if (savedRequest.urgencyLevel === 'emergency') {
      console.log(
        `Emergency request created: ${savedRequest._id}, initiating immediate notifications`
      );
    }

    return savedRequest;
  }

  /**
   * Get blood request by ID
   */
  async getBloodRequest(
    requestId: mongoose.Types.ObjectId
  ): Promise<IBloodRequest | null> {
    return await BloodRequest.findById(requestId)
      .populate('seekerId', 'firstName lastName email location')
      .populate('matchedDonors.donorId', 'firstName lastName location');
  }

  /**
   * Update blood request
   */
  async updateBloodRequest(
    requestId: mongoose.Types.ObjectId,
    updateData: UpdateBloodRequestData
  ): Promise<IBloodRequest | null> {
    const request = await BloodRequest.findById(requestId);
    if (!request) {
      throw new Error('Blood request not found');
    }

    // Only allow updates to active requests
    if (request.status !== 'active') {
      throw new Error('Cannot update inactive blood request');
    }

    // Update allowed fields
    if (updateData.status !== undefined) {
      request.status = updateData.status;
    }

    if (updateData.description !== undefined) {
      request.description = updateData.description;
    }

    if (updateData.patientInfo !== undefined) {
      request.patientInfo = {
        ...request.patientInfo,
        ...updateData.patientInfo,
      };
    }

    return await request.save();
  }

  /**
   * Cancel blood request
   */
  async cancelBloodRequest(
    requestId: mongoose.Types.ObjectId
  ): Promise<IBloodRequest | null> {
    const request = await BloodRequest.findById(requestId);
    if (!request) {
      throw new Error('Blood request not found');
    }

    if (request.status !== 'active') {
      throw new Error('Cannot cancel inactive blood request');
    }

    request.status = 'cancelled';
    return await request.save();
  }

  /**
   * Find matching donors for a blood request using AI matching algorithm
   * Implements requirements 3.2: rank donors by distance, availability, and trust score
   * Implements requirements 3.4: show distance, last donation date, and trust score
   */
  async findMatchingDonors(
    requestId: mongoose.Types.ObjectId,
    maxDistance: number = 50
  ): Promise<BloodRequestMatch> {
    const request = await BloodRequest.findById(requestId);
    if (!request) {
      throw new Error('Blood request not found');
    }

    // Use AI matching service for enhanced donor ranking
    const aiRankedDonors = await aiMatchingService.findAndRankDonors({
      bloodGroup: request.bloodGroup,
      location: {
        longitude: request.location.coordinates[0],
        latitude: request.location.coordinates[1],
      },
      urgencyLevel: request.urgencyLevel,
      unitsNeeded: request.unitsNeeded,
      maxDistance,
      excludeDonorIds: request.matchedDonors.map(match => match.donorId),
      patientInfo: request.patientInfo,
    });

    // Convert AI ranked donors to BloodRequestMatch format
    const matchedDonors = aiRankedDonors.map(aiDonor => ({
      donor: aiDonor.donor,
      user: aiDonor.user,
      distance: aiDonor.distance,
      compatibilityScore: aiDonor.aiScore, // Use AI score as compatibility score
      lastDonationDate: aiDonor.lastDonationDate,
      trustScore: aiDonor.trustScore,
    }));

    return {
      request,
      matchedDonors,
    };
  }

  /**
   * Contact a donor for a blood request
   * Implements requirements 3.5: create notification and enable chat access
   */
  async contactDonor(
    requestId: mongoose.Types.ObjectId,
    donorId: mongoose.Types.ObjectId
  ): Promise<IBloodRequest> {
    const request = await BloodRequest.findById(requestId);
    if (!request) {
      throw new Error('Blood request not found');
    }

    if (request.status !== 'active') {
      throw new Error('Cannot contact donors for inactive requests');
    }

    // Check if donor is already contacted
    const existingMatch = request.matchedDonors.find(
      match => match.donorId.toString() === donorId.toString()
    );

    if (existingMatch) {
      throw new Error('Donor has already been contacted for this request');
    }

    // Verify donor exists and is available
    const donor = await DonorProfile.findOne({
      userId: donorId,
      isAvailable: true,
    });
    if (!donor) {
      throw new Error('Donor not found or not available');
    }

    // Add donor to matched donors list
    request.addMatchedDonor(donorId);

    const updatedRequest = await request.save();

    // Send notification to donor about the contact
    try {
      const donor = await User.findById(donorId);
      if (donor) {
        const seeker = await User.findById(request.seekerId);
        const seekerName = seeker
          ? `${seeker.firstName} ${seeker.lastName}`
          : 'Someone';

        await notificationService.sendNotificationToDonor(donor, {
          type: 'request_update',
          title: 'New Blood Request',
          message: `${seekerName} has contacted you about their ${request.bloodGroup} blood request. Please respond as soon as possible.`,
          priority: request.urgencyLevel === 'emergency' ? 'emergency' : 'high',
          data: {
            requestId: request._id.toString(),
            seekerName,
            bloodGroup: request.bloodGroup,
            urgencyLevel: request.urgencyLevel,
            contactedAt: new Date().toISOString(),
          },
        });
      }
    } catch (notificationError) {
      console.error(
        'Error sending donor contact notification:',
        notificationError
      );
      // Don't fail the main operation if notification fails
    }

    // Create chat room for communication
    try {
      const { ChatService } = await import('./chatService');
      const chatService = new ChatService();

      const chatRoom = await chatService.createChatRoom(
        requestId.toString(),
        donorId.toString(),
        request.seekerId.toString()
      );

      console.log(
        `Chat room created for request ${requestId} between donor ${donorId} and seeker ${request.seekerId}`
      );

      // Update the matched donor entry with chat room ID
      const matchedDonorIndex = updatedRequest.matchedDonors.findIndex(
        match => match.donorId.toString() === donorId.toString()
      );

      if (matchedDonorIndex !== -1) {
        updatedRequest.matchedDonors[matchedDonorIndex].chatRoomId =
          chatRoom._id as any;
        await updatedRequest.save();
      }
    } catch (chatError) {
      console.error('Error creating chat room:', chatError);
      // Don't fail the main operation if chat room creation fails
    }

    return updatedRequest;
  }

  /**
   * Update donor response status
   * Implements requirements 3.6: track request status in real-time
   */
  async updateDonorResponse(
    requestId: mongoose.Types.ObjectId,
    donorId: mongoose.Types.ObjectId,
    status: ContactStatus
  ): Promise<IBloodRequest> {
    const request = await BloodRequest.findById(requestId);
    if (!request) {
      throw new Error('Blood request not found');
    }

    // Update donor status
    request.updateDonorStatus(donorId, status);

    // If donor accepted and request is still active, mark as fulfilled
    if (status === 'accepted' && request.status === 'active') {
      request.status = 'fulfilled';

      // Update seeker profile statistics
      const seekerProfile = await SeekerProfile.findOne({
        userId: request.seekerId,
      });
      if (seekerProfile) {
        seekerProfile.requestStats.fulfilledRequests += 1;
        seekerProfile.requestStats.successRate = seekerProfile.getSuccessRate();
        await seekerProfile.save();
      }

      // Update donor trust score for completion
      try {
        await aiMatchingService.updateTrustScoreAfterInteraction(
          donorId,
          'completion'
        );
      } catch (error) {
        console.error('Error updating trust score for completion:', error);
      }
    } else if (status === 'accepted') {
      // Update trust score for acceptance
      try {
        await aiMatchingService.updateTrustScoreAfterInteraction(
          donorId,
          'acceptance'
        );
      } catch (error) {
        console.error('Error updating trust score for acceptance:', error);
      }
    } else if (status === 'rejected') {
      // Update trust score for rejection
      try {
        await aiMatchingService.updateTrustScoreAfterInteraction(
          donorId,
          'rejection'
        );
      } catch (error) {
        console.error('Error updating trust score for rejection:', error);
      }
    }

    const updatedRequest = await request.save();

    // Send notification to seeker about donor response
    try {
      const donor = await User.findById(donorId);
      if (donor && (status === 'accepted' || status === 'rejected')) {
        const donorName = `${donor.firstName} ${donor.lastName}`;
        await notificationService.notifyDonorResponse(
          request.seekerId,
          donorName,
          status,
          request._id
        );
      }
    } catch (notificationError) {
      console.error(
        'Error sending donor response notification:',
        notificationError
      );
      // Don't fail the main operation if notification fails
    }

    return updatedRequest;
  }

  /**
   * Get blood requests with filters
   */
  async getBloodRequests(
    filters: BloodRequestFilters = {},
    limit: number = 20,
    offset: number = 0
  ): Promise<IBloodRequest[]> {
    const query: any = {};

    // Apply filters
    if (filters.bloodGroup) {
      query.bloodGroup = filters.bloodGroup;
    }

    if (filters.urgencyLevel) {
      query.urgencyLevel = filters.urgencyLevel;
    }

    if (filters.status) {
      query.status = filters.status;
    } else {
      // Default to active requests only
      query.status = 'active';
    }

    if (filters.dateRange) {
      query.createdAt = {
        $gte: filters.dateRange.start,
        $lte: filters.dateRange.end,
      };
    }

    let queryBuilder = BloodRequest.find(query)
      .populate('seekerId', 'firstName lastName location')
      .sort({ urgencyLevel: 1, createdAt: -1 }) // Emergency first, then by creation date
      .limit(limit)
      .skip(offset);

    // Apply location filter if provided
    if (filters.location) {
      queryBuilder = queryBuilder.where('location.coordinates').near({
        center: filters.location.coordinates,
        maxDistance: filters.location.maxDistance * 1000, // Convert km to meters
        spherical: true,
      });
    }

    return await queryBuilder.exec();
  }

  /**
   * Get emergency blood requests
   * Implements requirements 3.3: emergency mode with expedited matching
   */
  async getEmergencyRequests(
    location?: [number, number],
    maxDistance: number = 50
  ): Promise<IBloodRequest[]> {
    const query: any = {
      urgencyLevel: 'emergency',
      status: 'active',
      expiresAt: { $gt: new Date() },
    };

    let queryBuilder = BloodRequest.find(query)
      .populate('seekerId', 'firstName lastName location')
      .sort({ createdAt: -1 });

    // Apply location filter if provided
    if (location) {
      queryBuilder = queryBuilder.where('location.coordinates').near({
        center: location,
        maxDistance: maxDistance * 1000, // Convert km to meters
        spherical: true,
      });
    }

    return await queryBuilder.exec();
  }

  /**
   * Handle emergency blood request with immediate 50km radius notifications
   * Implements requirements 3.3: notify all compatible donors within 50km
   */
  async handleEmergencyRequest(requestId: mongoose.Types.ObjectId): Promise<{
    request: IBloodRequest;
    notificationResult: {
      success: boolean;
      notifiedDonors: number;
      failedNotifications: number;
      errors: string[];
    };
  }> {
    try {
      const request = await BloodRequest.findById(requestId);
      if (!request) {
        throw new Error('Emergency request not found');
      }

      if (request.urgencyLevel !== 'emergency') {
        throw new Error('Request is not marked as emergency');
      }

      if (request.status !== 'active') {
        throw new Error('Request is not active');
      }

      // Get seeker information for notifications
      const seeker = await User.findById(request.seekerId);
      if (!seeker) {
        throw new Error('Seeker not found');
      }

      // Send immediate notifications to all compatible donors within 50km
      const notificationResult =
        await notificationService.notifyEmergencyDonors({
          requestId: request._id,
          bloodGroup: request.bloodGroup,
          urgencyLevel: request.urgencyLevel,
          location: request.location,
          unitsNeeded: request.unitsNeeded,
          description: request.description,
          seekerName: `${seeker.firstName} ${seeker.lastName}`,
          patientInfo: request.patientInfo,
        });

      console.log(
        `Emergency request ${requestId} processed: ${notificationResult.notifiedDonors} donors notified within 50km`
      );

      return {
        request,
        notificationResult,
      };
    } catch (error) {
      console.error('Error handling emergency request:', error);
      throw error;
    }
  }

  /**
   * Get blood request statistics
   */
  async getBloodRequestStatistics(): Promise<{
    totalRequests: number;
    activeRequests: number;
    fulfilledRequests: number;
    emergencyRequests: number;
    averageResponseTime: number;
    successRate: number;
  }> {
    const [
      totalRequests,
      activeRequests,
      fulfilledRequests,
      emergencyRequests,
    ] = await Promise.all([
      BloodRequest.countDocuments(),
      BloodRequest.countDocuments({ status: 'active' }),
      BloodRequest.countDocuments({ status: 'fulfilled' }),
      BloodRequest.countDocuments({
        urgencyLevel: 'emergency',
        status: 'active',
      }),
    ]);

    // Calculate average response time and success rate
    const responseTimeAgg = await BloodRequest.aggregate([
      { $match: { matchedDonors: { $exists: true, $ne: [] } } },
      { $unwind: '$matchedDonors' },
      {
        $project: {
          responseTime: {
            $divide: [
              { $subtract: ['$matchedDonors.contactedAt', '$createdAt'] },
              1000 * 60, // Convert to minutes
            ],
          },
        },
      },
      { $group: { _id: null, averageResponseTime: { $avg: '$responseTime' } } },
    ]);

    const averageResponseTime = responseTimeAgg[0]?.averageResponseTime || 0;
    const successRate =
      totalRequests > 0
        ? Math.round((fulfilledRequests / totalRequests) * 100)
        : 0;

    return {
      totalRequests,
      activeRequests,
      fulfilledRequests,
      emergencyRequests,
      averageResponseTime: Math.round(averageResponseTime),
      successRate,
    };
  }

  /**
   * Validate blood group
   */
  private isValidBloodGroup(bloodGroup: string): boolean {
    const validBloodGroups = ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'];
    return validBloodGroups.includes(bloodGroup);
  }

  /**
   * Validate urgency level
   */
  private isValidUrgencyLevel(urgencyLevel: string): boolean {
    const validUrgencyLevels = ['low', 'medium', 'high', 'emergency'];
    return validUrgencyLevels.includes(urgencyLevel);
  }

  /**
   * Validate coordinates
   */
  private isValidCoordinates(coordinates: [number, number]): boolean {
    if (!Array.isArray(coordinates) || coordinates.length !== 2) {
      return false;
    }

    const [longitude, latitude] = coordinates;
    return (
      longitude >= -180 && longitude <= 180 && latitude >= -90 && latitude <= 90
    );
  }

  /**
   * Get AI enhancement suggestions for an existing blood request
   * Implements requirements 5.3: suggest improvements for clarity and urgency communication
   */
  async getRequestEnhancementSuggestions(
    requestId: mongoose.Types.ObjectId
  ): Promise<{
    originalRequest: IBloodRequest;
    enhancement: {
      enhancedText: string;
      urgencyLevel: 'low' | 'medium' | 'high' | 'emergency';
      suggestedImprovements: string[];
      clarityScore: number;
      completenessScore: number;
      overallScore: number;
    };
  }> {
    const request = await BloodRequest.findById(requestId);
    if (!request) {
      throw new Error('Blood request not found');
    }

    const enhancement = await aiRequestEnhancementService.enhanceRequest(
      request.description,
      {
        bloodGroup: request.bloodGroup as any,
        location: request.location.hospital || request.location.city,
        ...(request.patientInfo?.age !== undefined && {
          patientAge: request.patientInfo.age,
        }),
        unitsNeeded: request.unitsNeeded,
      }
    );

    return {
      originalRequest: request,
      enhancement: {
        enhancedText: enhancement.enhancedText,
        urgencyLevel: enhancement.urgencyLevel,
        suggestedImprovements: enhancement.suggestedImprovements,
        clarityScore: enhancement.clarityScore,
        completenessScore: enhancement.completenessScore,
        overallScore: enhancement.overallScore,
      },
    };
  }

  /**
   * Apply AI enhancement suggestions to an existing blood request
   */
  async applyEnhancementSuggestions(
    requestId: mongoose.Types.ObjectId,
    applyEnhancedText: boolean = true,
    applyDetectedUrgency: boolean = false
  ): Promise<IBloodRequest> {
    const request = await BloodRequest.findById(requestId);
    if (!request) {
      throw new Error('Blood request not found');
    }

    if (request.status !== 'active') {
      throw new Error('Cannot enhance inactive blood request');
    }

    const enhancement = await aiRequestEnhancementService.enhanceRequest(
      request.description,
      {
        bloodGroup: request.bloodGroup as any,
        location: request.location.hospital || request.location.city,
        ...(request.patientInfo?.age !== undefined && {
          patientAge: request.patientInfo.age,
        }),
        unitsNeeded: request.unitsNeeded,
      }
    );

    // Apply enhanced text if requested
    if (applyEnhancedText) {
      request.enhancedDescription = enhancement.enhancedText;
    }

    // Apply detected urgency level if requested and it's higher than current
    if (applyDetectedUrgency) {
      const urgencyLevels = ['low', 'medium', 'high', 'emergency'];
      const currentUrgencyIndex = urgencyLevels.indexOf(request.urgencyLevel);
      const detectedUrgencyIndex = urgencyLevels.indexOf(
        enhancement.urgencyLevel
      );

      if (detectedUrgencyIndex > currentUrgencyIndex) {
        request.urgencyLevel = enhancement.urgencyLevel;
        console.log(
          `Updated urgency level from ${urgencyLevels[currentUrgencyIndex]} to ${enhancement.urgencyLevel} for request ${requestId}`
        );
      }
    }

    return await request.save();
  }

  /**
   * Get enhancement statistics for multiple requests (admin analytics)
   */
  async getRequestEnhancementAnalytics(
    filters: BloodRequestFilters = {},
    limit: number = 100
  ): Promise<{
    totalRequests: number;
    averageClarityScore: number;
    averageCompletenessScore: number;
    averageOverallScore: number;
    urgencyDistribution: Record<string, number>;
    commonImprovements: Record<string, number>;
    averageWordCount: number;
  }> {
    // Get requests based on filters
    const requests = await this.getBloodRequests(filters, limit, 0);

    if (requests.length === 0) {
      return {
        totalRequests: 0,
        averageClarityScore: 0,
        averageCompletenessScore: 0,
        averageOverallScore: 0,
        urgencyDistribution: {},
        commonImprovements: {},
        averageWordCount: 0,
      };
    }

    // Extract descriptions for analysis
    const descriptions = requests.map(request => request.description);

    // Get enhancement statistics
    const stats =
      await aiRequestEnhancementService.getEnhancementStatistics(descriptions);

    return {
      totalRequests: requests.length,
      ...stats,
    };
  }
  getCompatibleBloodGroups(bloodGroup: string): string[] {
    const compatibility: { [key: string]: string[] } = {
      'A+': ['A+', 'A-', 'O+', 'O-'],
      'A-': ['A-', 'O-'],
      'B+': ['B+', 'B-', 'O+', 'O-'],
      'B-': ['B-', 'O-'],
      'AB+': ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'], // Universal recipient
      'AB-': ['A-', 'B-', 'AB-', 'O-'],
      'O+': ['O+', 'O-'],
      'O-': ['O-'], // Universal donor, but can only receive O-
    };

    return compatibility[bloodGroup] || [];
  }
}

export const bloodRequestService = new BloodRequestService();
