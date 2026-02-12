/**
 * Database Index Configuration
 * Implements optimized indexes for complex queries and geospatial searches
 * Requirements: 9.1 (Database optimization), 9.5 (Pagination)
 */

import mongoose from 'mongoose';
import { User } from '../models/User';
import { DonorProfile } from '../models/DonorProfile';
import { BloodRequest } from '../models/BloodRequest';
import { ChatRoom } from '../models/ChatRoom';
import { Message } from '../models/Message';

export interface IndexCreationResult {
  collection: string;
  indexName: string;
  success: boolean;
  error?: string;
}

/**
 * Create all optimized indexes for the application
 */
export async function createOptimizedIndexes(): Promise<IndexCreationResult[]> {
  const results: IndexCreationResult[] = [];

  try {
    // User collection indexes
    results.push(...(await createUserIndexes()));

    // DonorProfile collection indexes
    results.push(...(await createDonorProfileIndexes()));

    // BloodRequest collection indexes
    results.push(...(await createBloodRequestIndexes()));

    // ChatRoom collection indexes
    results.push(...(await createChatRoomIndexes()));

    // Message collection indexes
    results.push(...(await createMessageIndexes()));

    console.log('✓ All database indexes created successfully');
    return results;
  } catch (error) {
    console.error('Error creating indexes:', error);
    throw error;
  }
}

/**
 * User collection indexes
 */
async function createUserIndexes(): Promise<IndexCreationResult[]> {
  const results: IndexCreationResult[] = [];
  const collection = User.collection;

  const indexes = [
    // Unique email index (already exists in schema)
    { keys: { email: 1 }, options: { unique: true, name: 'email_unique' } },

    // Geospatial index for location-based queries
    {
      keys: { 'location.coordinates': '2dsphere' },
      options: { name: 'location_2dsphere' },
    },

    // Compound index for role-based active user queries
    {
      keys: { role: 1, isActive: 1, isVerified: 1 },
      options: { name: 'role_active_verified' },
    },

    // Index for OAuth users
    {
      keys: { googleId: 1 },
      options: { unique: true, sparse: true, name: 'googleId_unique' },
    },

    // Index for recent user queries
    { keys: { createdAt: -1 }, options: { name: 'created_desc' } },

    // Compound index for location-based donor searches
    {
      keys: { role: 1, isActive: 1, 'location.coordinates': '2dsphere' },
      options: { name: 'role_active_location' },
    },
  ];

  for (const index of indexes) {
    try {
      await collection.createIndex(index.keys, index.options);
      results.push({
        collection: 'users',
        indexName: index.options.name,
        success: true,
      });
    } catch (error) {
      results.push({
        collection: 'users',
        indexName: index.options.name,
        success: false,
        error: error instanceof Error ? error.message : 'Unknown error',
      });
    }
  }

  return results;
}

/**
 * DonorProfile collection indexes
 */
async function createDonorProfileIndexes(): Promise<IndexCreationResult[]> {
  const results: IndexCreationResult[] = [];
  const collection = DonorProfile.collection;

  const indexes = [
    // Unique userId index
    { keys: { userId: 1 }, options: { unique: true, name: 'userId_unique' } },

    // Compound index for matching queries (most important)
    {
      keys: { bloodGroup: 1, isAvailable: 1, 'medicalClearance.isCleared': 1 },
      options: { name: 'matching_criteria' },
    },

    // Compound index for ranking donors
    {
      keys: { isAvailable: 1, trustScore: -1, lastDonationDate: -1 },
      options: { name: 'ranking_criteria' },
    },

    // Index for trust score queries
    { keys: { trustScore: -1 }, options: { name: 'trustScore_desc' } },

    // Index for donation history queries
    {
      keys: { lastDonationDate: -1, donationCount: -1 },
      options: { name: 'donation_history' },
    },

    // Compound index for emergency matching
    {
      keys: { bloodGroup: 1, isAvailable: 1, trustScore: -1 },
      options: { name: 'emergency_matching' },
    },

    // Index for cooldown period checks
    {
      keys: { lastDonationDate: 1, isAvailable: 1 },
      options: { name: 'cooldown_check' },
    },
  ];

  for (const index of indexes) {
    try {
      await collection.createIndex(index.keys, index.options);
      results.push({
        collection: 'donorprofiles',
        indexName: index.options.name,
        success: true,
      });
    } catch (error) {
      results.push({
        collection: 'donorprofiles',
        indexName: index.options.name,
        success: false,
        error: error instanceof Error ? error.message : 'Unknown error',
      });
    }
  }

  return results;
}

/**
 * BloodRequest collection indexes
 */
async function createBloodRequestIndexes(): Promise<IndexCreationResult[]> {
  const results: IndexCreationResult[] = [];
  const collection = BloodRequest.collection;

  const indexes = [
    // Geospatial index for location-based matching
    {
      keys: { 'location.coordinates': '2dsphere' },
      options: { name: 'location_2dsphere' },
    },

    // Compound index for active request queries (most important)
    {
      keys: { status: 1, bloodGroup: 1, urgencyLevel: 1, createdAt: -1 },
      options: { name: 'active_requests' },
    },

    // Compound index for seeker's request history
    {
      keys: { seekerId: 1, status: 1, createdAt: -1 },
      options: { name: 'seeker_requests' },
    },

    // Index for emergency requests
    {
      keys: { urgencyLevel: 1, status: 1, createdAt: -1 },
      options: { name: 'emergency_requests' },
    },

    // TTL index for automatic expiration
    {
      keys: { expiresAt: 1 },
      options: { expireAfterSeconds: 0, name: 'auto_expire' },
    },

    // Compound index for geospatial + status queries
    {
      keys: { status: 1, urgencyLevel: 1, 'location.coordinates': '2dsphere' },
      options: { name: 'geo_status_urgency' },
    },

    // Index for matched donors queries
    {
      keys: { 'matchedDonors.donorId': 1, status: 1 },
      options: { name: 'matched_donors' },
    },

    // Compound index for analytics queries
    {
      keys: { status: 1, createdAt: -1, bloodGroup: 1 },
      options: { name: 'analytics_queries' },
    },
  ];

  for (const index of indexes) {
    try {
      await collection.createIndex(index.keys, index.options);
      results.push({
        collection: 'bloodrequests',
        indexName: index.options.name,
        success: true,
      });
    } catch (error) {
      results.push({
        collection: 'bloodrequests',
        indexName: index.options.name,
        success: false,
        error: error instanceof Error ? error.message : 'Unknown error',
      });
    }
  }

  return results;
}

/**
 * ChatRoom collection indexes
 */
async function createChatRoomIndexes(): Promise<IndexCreationResult[]> {
  const results: IndexCreationResult[] = [];
  const collection = ChatRoom.collection;

  const indexes = [
    // Unique compound index for room identification
    {
      keys: { requestId: 1, donorId: 1, seekerId: 1 },
      options: { unique: true, name: 'room_unique' },
    },

    // Compound index for donor's chat rooms
    {
      keys: { donorId: 1, status: 1, lastActivity: -1 },
      options: { name: 'donor_rooms' },
    },

    // Compound index for seeker's chat rooms
    {
      keys: { seekerId: 1, status: 1, lastActivity: -1 },
      options: { name: 'seeker_rooms' },
    },

    // Index for request-based room lookup
    { keys: { requestId: 1, status: 1 }, options: { name: 'request_rooms' } },

    // Index for archiving inactive rooms
    {
      keys: { status: 1, lastActivity: 1 },
      options: { name: 'archive_inactive' },
    },

    // Index for recent activity queries
    { keys: { lastActivity: -1 }, options: { name: 'recent_activity' } },
  ];

  for (const index of indexes) {
    try {
      await collection.createIndex(index.keys, index.options);
      results.push({
        collection: 'chatrooms',
        indexName: index.options.name,
        success: true,
      });
    } catch (error) {
      results.push({
        collection: 'chatrooms',
        indexName: index.options.name,
        success: false,
        error: error instanceof Error ? error.message : 'Unknown error',
      });
    }
  }

  return results;
}

/**
 * Message collection indexes
 */
async function createMessageIndexes(): Promise<IndexCreationResult[]> {
  const results: IndexCreationResult[] = [];
  const collection = Message.collection;

  const indexes = [
    // Compound index for message history (most important)
    {
      keys: { roomId: 1, timestamp: -1 },
      options: { name: 'message_history' },
    },

    // Compound index for unread message counts
    {
      keys: { roomId: 1, isRead: 1, senderId: 1 },
      options: { name: 'unread_messages' },
    },

    // Index for sender's message history
    {
      keys: { senderId: 1, timestamp: -1 },
      options: { name: 'sender_history' },
    },

    // Compound index for delivery tracking
    {
      keys: { deliveryStatus: 1, timestamp: 1 },
      options: { name: 'delivery_tracking' },
    },

    // Compound index for room + message type queries
    {
      keys: { roomId: 1, messageType: 1, timestamp: -1 },
      options: { name: 'room_type_time' },
    },

    // Index for recent messages across all rooms
    { keys: { timestamp: -1 }, options: { name: 'recent_messages' } },
  ];

  for (const index of indexes) {
    try {
      await collection.createIndex(index.keys, index.options);
      results.push({
        collection: 'messages',
        indexName: index.options.name,
        success: true,
      });
    } catch (error) {
      results.push({
        collection: 'messages',
        indexName: index.options.name,
        success: false,
        error: error instanceof Error ? error.message : 'Unknown error',
      });
    }
  }

  return results;
}

/**
 * Get index statistics for all collections
 */
export async function getIndexStats(): Promise<any> {
  const stats: any = {};

  try {
    const collections = [
      { name: 'users', model: User },
      { name: 'donorprofiles', model: DonorProfile },
      { name: 'bloodrequests', model: BloodRequest },
      { name: 'chatrooms', model: ChatRoom },
      { name: 'messages', model: Message },
    ];

    for (const { name, model } of collections) {
      const indexes = await model.collection.indexes();
      stats[name] = {
        count: indexes.length,
        indexes: indexes.map((idx: any) => ({
          name: idx.name,
          keys: idx.key,
          unique: idx.unique || false,
          sparse: idx.sparse || false,
        })),
      };
    }

    return stats;
  } catch (error) {
    console.error('Error getting index stats:', error);
    throw error;
  }
}

/**
 * Drop all indexes (except _id) for a fresh start
 * WARNING: Use only in development/testing
 */
export async function dropAllIndexes(): Promise<void> {
  if (process.env.NODE_ENV === 'production') {
    throw new Error('Cannot drop indexes in production');
  }

  const collections = [User, DonorProfile, BloodRequest, ChatRoom, Message];

  for (const model of collections) {
    try {
      await model.collection.dropIndexes();
      console.log(`Dropped indexes for ${model.collection.name}`);
    } catch (error) {
      console.error(
        `Error dropping indexes for ${model.collection.name}:`,
        error
      );
    }
  }
}
