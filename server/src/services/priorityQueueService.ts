/**
 * Priority Queue Service for Blood Donation Platform
 * Handles priority queuing for urgent and emergency blood requests
 * Implements Requirements 3.3: priority queuing for urgent requests
 */

import mongoose from 'mongoose';
import { BloodRequest, IBloodRequest } from '../models/BloodRequest';
import { notificationService } from './notificationService';

export interface QueuedRequest {
  request: IBloodRequest;
  priority: number;
  queuedAt: Date;
  processedAt?: Date;
  notificationsSent: number;
  lastNotificationAt?: Date;
}

export interface PriorityQueueStats {
  totalQueued: number;
  emergencyQueued: number;
  highPriorityQueued: number;
  averageProcessingTime: number;
  successfulNotifications: number;
  failedNotifications: number;
}

export class PriorityQueueService {
  private readonly PRIORITY_WEIGHTS = {
    emergency: 1000,
    high: 100,
    medium: 10,
    low: 1,
  };

  private readonly NOTIFICATION_INTERVALS = {
    emergency: 5 * 60 * 1000, // 5 minutes for emergency
    high: 15 * 60 * 1000, // 15 minutes for high priority
    medium: 60 * 60 * 1000, // 1 hour for medium priority
    low: 4 * 60 * 60 * 1000, // 4 hours for low priority
  };

  private processingQueue: QueuedRequest[] = [];
  private isProcessing = false;

  /**
   * Add a blood request to the priority queue
   */
  async addToQueue(request: IBloodRequest): Promise<void> {
    try {
      const priority = this.calculatePriority(request);

      const queuedRequest: QueuedRequest = {
        request,
        priority,
        queuedAt: new Date(),
        notificationsSent: 0,
      };

      // Insert request in priority order (higher priority first)
      this.insertInPriorityOrder(queuedRequest);

      console.log(
        `Added request ${request._id} to priority queue with priority ${priority}`
      );

      // Start processing if not already running
      if (!this.isProcessing) {
        this.startProcessing();
      }

      // For emergency requests, process immediately
      if (request.urgencyLevel === 'emergency') {
        await this.processEmergencyRequest(queuedRequest);
      }
    } catch (error) {
      console.error('Error adding request to priority queue:', error);
      throw error;
    }
  }

  /**
   * Calculate priority score for a blood request
   */
  private calculatePriority(request: IBloodRequest): number {
    let priority = this.PRIORITY_WEIGHTS[request.urgencyLevel];

    // Add time-based urgency (older requests get higher priority)
    const ageInHours =
      (Date.now() - request.createdAt.getTime()) / (1000 * 60 * 60);
    priority += Math.floor(ageInHours * 10);

    // Add blood group rarity factor (rarer blood types get higher priority)
    const rarityBonus = this.getBloodGroupRarityBonus(request.bloodGroup);
    priority += rarityBonus;

    // Add units needed factor (more units needed = higher priority)
    priority += request.unitsNeeded * 5;

    return priority;
  }

  /**
   * Get blood group rarity bonus for priority calculation
   */
  private getBloodGroupRarityBonus(bloodGroup: string): number {
    const rarityScores: Record<string, number> = {
      'AB-': 50, // Rarest
      'AB+': 40,
      'B-': 35,
      'A-': 30,
      'O-': 25, // Universal donor but rare
      'B+': 20,
      'A+': 15,
      'O+': 10, // Most common
    };

    return rarityScores[bloodGroup] || 0;
  }

  /**
   * Insert request in priority order
   */
  private insertInPriorityOrder(queuedRequest: QueuedRequest): void {
    let insertIndex = 0;

    // Find the correct position to insert (higher priority first)
    while (
      insertIndex < this.processingQueue.length &&
      this.processingQueue[insertIndex].priority >= queuedRequest.priority
    ) {
      insertIndex++;
    }

    this.processingQueue.splice(insertIndex, 0, queuedRequest);
  }

  /**
   * Process emergency request immediately
   */
  private async processEmergencyRequest(
    queuedRequest: QueuedRequest
  ): Promise<void> {
    try {
      console.log(
        `Processing emergency request ${queuedRequest.request._id} immediately`
      );

      // Send immediate notifications to all compatible donors within 50km
      const notificationResult =
        await notificationService.notifyBloodRequestCreated(
          queuedRequest.request
        );

      // Update queue item with notification results
      queuedRequest.notificationsSent = notificationResult.notifiedDonors;
      queuedRequest.lastNotificationAt = new Date();
      queuedRequest.processedAt = new Date();

      console.log(
        `Emergency request processed: ${notificationResult.notifiedDonors} donors notified`
      );

      // Remove from queue since it's been processed
      this.removeFromQueue(queuedRequest.request._id);
    } catch (error) {
      console.error(
        `Error processing emergency request ${queuedRequest.request._id}:`,
        error
      );
    }
  }

  /**
   * Start the queue processing loop
   */
  private async startProcessing(): Promise<void> {
    if (this.isProcessing) {
      return;
    }

    this.isProcessing = true;
    console.log('Starting priority queue processing');

    try {
      while (this.processingQueue.length > 0) {
        const queuedRequest = this.processingQueue[0];

        // Skip if request is no longer active
        if (!(await this.isRequestStillActive(queuedRequest.request._id))) {
          this.processingQueue.shift();
          continue;
        }

        // Check if it's time to send notifications
        if (this.shouldSendNotifications(queuedRequest)) {
          await this.processQueuedRequest(queuedRequest);
        }

        // Wait before processing next request
        await new Promise(resolve => setTimeout(resolve, 1000));
      }
    } catch (error) {
      console.error('Error in queue processing:', error);
    } finally {
      this.isProcessing = false;
      console.log('Priority queue processing stopped');
    }
  }

  /**
   * Check if notifications should be sent for a queued request
   */
  private shouldSendNotifications(queuedRequest: QueuedRequest): boolean {
    const now = Date.now();
    const urgencyLevel = queuedRequest.request.urgencyLevel;
    const interval = this.NOTIFICATION_INTERVALS[urgencyLevel];

    // Send notifications immediately for new requests
    if (!queuedRequest.lastNotificationAt) {
      return true;
    }

    // Check if enough time has passed since last notification
    const timeSinceLastNotification =
      now - queuedRequest.lastNotificationAt.getTime();
    return timeSinceLastNotification >= interval;
  }

  /**
   * Process a queued request by sending notifications
   */
  private async processQueuedRequest(
    queuedRequest: QueuedRequest
  ): Promise<void> {
    try {
      console.log(`Processing queued request ${queuedRequest.request._id}`);

      // Send notifications based on urgency level
      const notificationResult =
        await notificationService.notifyBloodRequestCreated(
          queuedRequest.request
        );

      // Update queue item with notification results
      queuedRequest.notificationsSent += notificationResult.notifiedDonors;
      queuedRequest.lastNotificationAt = new Date();

      // Mark as processed if this is the first notification
      if (!queuedRequest.processedAt) {
        queuedRequest.processedAt = new Date();
      }

      console.log(
        `Request processed: ${notificationResult.notifiedDonors} additional donors notified`
      );

      // Remove from queue if request has been fulfilled or expired
      const currentRequest = await BloodRequest.findById(
        queuedRequest.request._id
      );
      if (!currentRequest || currentRequest.status !== 'active') {
        this.removeFromQueue(queuedRequest.request._id);
      }
    } catch (error) {
      console.error(
        `Error processing queued request ${queuedRequest.request._id}:`,
        error
      );
    }
  }

  /**
   * Check if a blood request is still active
   */
  private async isRequestStillActive(
    requestId: mongoose.Types.ObjectId
  ): Promise<boolean> {
    try {
      const request = await BloodRequest.findById(requestId);
      return (
        request !== null && request.status === 'active' && !request.isExpired()
      );
    } catch (error) {
      console.error(`Error checking request status ${requestId}:`, error);
      return false;
    }
  }

  /**
   * Remove a request from the queue
   */
  private removeFromQueue(requestId: mongoose.Types.ObjectId): void {
    const index = this.processingQueue.findIndex(
      item => item.request._id.toString() === requestId.toString()
    );

    if (index !== -1) {
      this.processingQueue.splice(index, 1);
      console.log(`Removed request ${requestId} from priority queue`);
    }
  }

  /**
   * Get current queue status
   */
  getQueueStatus(): {
    queueLength: number;
    emergencyRequests: number;
    highPriorityRequests: number;
    isProcessing: boolean;
    nextProcessingTime?: Date;
  } {
    const emergencyRequests = this.processingQueue.filter(
      item => item.request.urgencyLevel === 'emergency'
    ).length;

    const highPriorityRequests = this.processingQueue.filter(
      item => item.request.urgencyLevel === 'high'
    ).length;

    let nextProcessingTime: Date | undefined;
    if (this.processingQueue.length > 0) {
      const nextRequest = this.processingQueue[0];
      if (nextRequest.lastNotificationAt) {
        const interval =
          this.NOTIFICATION_INTERVALS[nextRequest.request.urgencyLevel];
        nextProcessingTime = new Date(
          nextRequest.lastNotificationAt.getTime() + interval
        );
      } else {
        nextProcessingTime = new Date(); // Process immediately
      }
    }

    return {
      queueLength: this.processingQueue.length,
      emergencyRequests,
      highPriorityRequests,
      isProcessing: this.isProcessing,
      ...(nextProcessingTime && { nextProcessingTime }),
    };
  }

  /**
   * Get priority queue statistics
   */
  async getPriorityQueueStats(): Promise<PriorityQueueStats> {
    // Calculate statistics from current queue and historical data
    const totalQueued = this.processingQueue.length;
    const emergencyQueued = this.processingQueue.filter(
      item => item.request.urgencyLevel === 'emergency'
    ).length;
    const highPriorityQueued = this.processingQueue.filter(
      item => item.request.urgencyLevel === 'high'
    ).length;

    // Calculate average processing time for processed requests
    const processedRequests = this.processingQueue.filter(
      item => item.processedAt
    );
    const averageProcessingTime =
      processedRequests.length > 0
        ? processedRequests.reduce((sum, item) => {
            const processingTime =
              item.processedAt!.getTime() - item.queuedAt.getTime();
            return sum + processingTime;
          }, 0) /
          processedRequests.length /
          1000 // Convert to seconds
        : 0;

    // Calculate notification success rate
    const totalNotificationsSent = this.processingQueue.reduce(
      (sum, item) => sum + item.notificationsSent,
      0
    );

    return {
      totalQueued,
      emergencyQueued,
      highPriorityQueued,
      averageProcessingTime: Math.round(averageProcessingTime),
      successfulNotifications: totalNotificationsSent,
      failedNotifications: 0, // TODO: Track failed notifications
    };
  }

  /**
   * Force process all emergency requests immediately
   */
  async processAllEmergencyRequests(): Promise<void> {
    const emergencyRequests = this.processingQueue.filter(
      item => item.request.urgencyLevel === 'emergency' && !item.processedAt
    );

    console.log(
      `Force processing ${emergencyRequests.length} emergency requests`
    );

    const processingPromises = emergencyRequests.map(queuedRequest =>
      this.processEmergencyRequest(queuedRequest)
    );

    await Promise.allSettled(processingPromises);
  }

  /**
   * Clear expired requests from the queue
   */
  async clearExpiredRequests(): Promise<number> {
    let removedCount = 0;

    for (let i = this.processingQueue.length - 1; i >= 0; i--) {
      const queuedRequest = this.processingQueue[i];

      if (!(await this.isRequestStillActive(queuedRequest.request._id))) {
        this.processingQueue.splice(i, 1);
        removedCount++;
      }
    }

    if (removedCount > 0) {
      console.log(
        `Cleared ${removedCount} expired requests from priority queue`
      );
    }

    return removedCount;
  }

  /**
   * Clear the processing queue (for testing purposes)
   */
  clearQueue(): void {
    this.processingQueue = [];
    this.isProcessing = false;
  }

  /**
   * Update request priority (for dynamic priority adjustment)
   */
  updateRequestPriority(requestId: mongoose.Types.ObjectId): void {
    const queuedRequest = this.processingQueue.find(
      item => item.request._id.toString() === requestId.toString()
    );

    if (queuedRequest) {
      // Remove from current position
      this.removeFromQueue(requestId);

      // Recalculate priority and reinsert
      queuedRequest.priority = this.calculatePriority(queuedRequest.request);
      this.insertInPriorityOrder(queuedRequest);

      console.log(
        `Updated priority for request ${requestId} to ${queuedRequest.priority}`
      );
    }
  }
}

export const priorityQueueService = new PriorityQueueService();
