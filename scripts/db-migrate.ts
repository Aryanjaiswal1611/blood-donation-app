#!/usr/bin/env ts-node
/**
 * Database Migration Script for Blood Donation Platform
 * 
 * This script handles database migrations and index creation for production deployment.
 * Run this script after deploying to ensure all database structures are properly set up.
 * 
 * Usage:
 *   npm run db:migrate
 *   NODE_ENV=production ts-node scripts/db-migrate.ts
 */

import mongoose from 'mongoose';
import dotenv from 'dotenv';
import path from 'path';

// Load environment variables
const envFile = process.env.NODE_ENV === 'production' ? '.env.production' : '.env';
dotenv.config({ path: path.resolve(process.cwd(), 'server', envFile) });

const MONGODB_URI = process.env.MONGODB_URI;

if (!MONGODB_URI) {
  console.error('Error: MONGODB_URI is not defined in environment variables');
  process.exit(1);
}

interface Migration {
  name: string;
  execute: () => Promise<void>;
}

const migrations: Migration[] = [
  {
    name: 'Create User Indexes',
    execute: async () => {
      const db = mongoose.connection.db;
      const usersCollection = db.collection('users');
      
      await usersCollection.createIndex({ email: 1 }, { unique: true });
      await usersCollection.createIndex({ 'location.coordinates': '2dsphere' });
      await usersCollection.createIndex({ role: 1, isActive: 1 });
      
      console.log('✓ User indexes created');
    }
  },
  {
    name: 'Create DonorProfile Indexes',
    execute: async () => {
      const db = mongoose.connection.db;
      const donorProfilesCollection = db.collection('donorprofiles');
      
      await donorProfilesCollection.createIndex({ userId: 1 }, { unique: true });
      await donorProfilesCollection.createIndex({ bloodGroup: 1, isAvailable: 1 });
      await donorProfilesCollection.createIndex({ trustScore: -1 });
      await donorProfilesCollection.createIndex({ lastDonationDate: 1 });
      
      console.log('✓ DonorProfile indexes created');
    }
  },
  {
    name: 'Create BloodRequest Indexes',
    execute: async () => {
      const db = mongoose.connection.db;
      const bloodRequestsCollection = db.collection('bloodrequests');
      
      await bloodRequestsCollection.createIndex({ bloodGroup: 1, status: 1, urgencyLevel: 1 });
      await bloodRequestsCollection.createIndex({ 'location.coordinates': '2dsphere' });
      await bloodRequestsCollection.createIndex({ seekerId: 1, createdAt: -1 });
      await bloodRequestsCollection.createIndex({ status: 1, createdAt: -1 });
      await bloodRequestsCollection.createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 });
      
      console.log('✓ BloodRequest indexes created');
    }
  },
  {
    name: 'Create ChatRoom Indexes',
    execute: async () => {
      const db = mongoose.connection.db;
      const chatRoomsCollection = db.collection('chatrooms');
      
      await chatRoomsCollection.createIndex({ donorId: 1, seekerId: 1 });
      await chatRoomsCollection.createIndex({ requestId: 1 });
      await chatRoomsCollection.createIndex({ lastActivity: -1 });
      await chatRoomsCollection.createIndex({ status: 1 });
      
      console.log('✓ ChatRoom indexes created');
    }
  },
  {
    name: 'Create Message Indexes',
    execute: async () => {
      const db = mongoose.connection.db;
      const messagesCollection = db.collection('messages');
      
      await messagesCollection.createIndex({ roomId: 1, timestamp: -1 });
      await messagesCollection.createIndex({ senderId: 1, timestamp: -1 });
      await messagesCollection.createIndex({ isRead: 1 });
      
      console.log('✓ Message indexes created');
    }
  },
  {
    name: 'Create SeekerProfile Indexes',
    execute: async () => {
      const db = mongoose.connection.db;
      const seekerProfilesCollection = db.collection('seekerprofiles');
      
      await seekerProfilesCollection.createIndex({ userId: 1 }, { unique: true });
      await seekerProfilesCollection.createIndex({ 'activeRequests': 1 });
      
      console.log('✓ SeekerProfile indexes created');
    }
  },
  {
    name: 'Create AdminAuditLog Indexes',
    execute: async () => {
      const db = mongoose.connection.db;
      const auditLogsCollection = db.collection('adminauditlogs');
      
      await auditLogsCollection.createIndex({ adminId: 1, timestamp: -1 });
      await auditLogsCollection.createIndex({ action: 1, timestamp: -1 });
      await auditLogsCollection.createIndex({ targetUserId: 1 });
      
      console.log('✓ AdminAuditLog indexes created');
    }
  },
  {
    name: 'Create AbuseReport Indexes',
    execute: async () => {
      const db = mongoose.connection.db;
      const abuseReportsCollection = db.collection('abusereports');
      
      await abuseReportsCollection.createIndex({ reporterId: 1, createdAt: -1 });
      await abuseReportsCollection.createIndex({ reportedUserId: 1 });
      await abuseReportsCollection.createIndex({ status: 1, createdAt: -1 });
      
      console.log('✓ AbuseReport indexes created');
    }
  },
  {
    name: 'Create NotificationPreference Indexes',
    execute: async () => {
      const db = mongoose.connection.db;
      const notificationPreferencesCollection = db.collection('notificationpreferences');
      
      await notificationPreferencesCollection.createIndex({ userId: 1 }, { unique: true });
      
      console.log('✓ NotificationPreference indexes created');
    }
  },
  {
    name: 'Create PushSubscription Indexes',
    execute: async () => {
      const db = mongoose.connection.db;
      const pushSubscriptionsCollection = db.collection('pushsubscriptions');
      
      await pushSubscriptionsCollection.createIndex({ userId: 1 });
      await pushSubscriptionsCollection.createIndex({ endpoint: 1 }, { unique: true });
      
      console.log('✓ PushSubscription indexes created');
    }
  }
];

async function runMigrations() {
  try {
    console.log('🚀 Starting database migrations...\n');
    console.log(`Environment: ${process.env.NODE_ENV || 'development'}`);
    console.log(`MongoDB URI: ${MONGODB_URI.replace(/\/\/.*@/, '//***:***@')}\n`);

    // Connect to MongoDB
    await mongoose.connect(MONGODB_URI);
    console.log('✓ Connected to MongoDB\n');

    // Run each migration
    for (const migration of migrations) {
      console.log(`Running: ${migration.name}...`);
      try {
        await migration.execute();
      } catch (error: any) {
        // Ignore duplicate key errors (index already exists)
        if (error.code === 85 || error.code === 86) {
          console.log(`  ⚠ Index already exists, skipping...`);
        } else {
          throw error;
        }
      }
    }

    console.log('\n✅ All migrations completed successfully!');
    
  } catch (error) {
    console.error('\n❌ Migration failed:', error);
    process.exit(1);
  } finally {
    await mongoose.disconnect();
    console.log('\n✓ Disconnected from MongoDB');
  }
}

// Run migrations
runMigrations();
