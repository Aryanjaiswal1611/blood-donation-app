/**
 * Test Utilities for Blood Donation Platform
 *
 * Provides common test helpers, fixtures, and utilities for unit and property-based tests
 */

import mongoose from 'mongoose';
import bcrypt from 'bcrypt';
import { User, IUser } from '../models/User';
import {
  DonorProfile,
  IDonorProfile,
  BloodGroup,
} from '../models/DonorProfile';
import { SeekerProfile, ISeekerProfile } from '../models/SeekerProfile';
import { BloodRequest, IBloodRequest } from '../models/BloodRequest';

/**
 * Generate a valid MongoDB ObjectId
 */
export const generateObjectId = (): mongoose.Types.ObjectId => {
  return new mongoose.Types.ObjectId();
};

/**
 * Create a test user with default values
 */
export const createTestUser = async (
  overrides: Partial<IUser> = {}
): Promise<IUser> => {
  const defaultUser = {
    email: `test${Date.now()}@example.com`,
    passwordHash: await bcrypt.hash('password123', 10),
    firstName: 'Test',
    lastName: 'User',
    role: 'donor' as const,
    isVerified: false,
    isActive: true,
    location: {
      city: 'Test City',
      state: 'Test State',
      country: 'Test Country',
      coordinates: [0, 0],
    },
    ...overrides,
  };

  const user = new User(defaultUser);
  await user.save();
  return user;
};

/**
 * Create a test donor profile with default values
 */
export const createTestDonorProfile = async (
  userId: mongoose.Types.ObjectId,
  overrides: Partial<IDonorProfile> = {}
): Promise<IDonorProfile> => {
  const defaultProfile = {
    userId,
    bloodGroup: 'O+' as BloodGroup,
    isAvailable: true,
    donationCount: 0,
    trustScore: 50,
    preferences: {
      maxDistance: 25,
      emergencyOnly: false,
      preferredTimes: [],
    },
    responseStats: {
      averageResponseTime: 0,
      acceptanceRate: 0,
    },
    ...overrides,
  };

  const profile = new DonorProfile(defaultProfile);
  await profile.save();
  return profile;
};

/**
 * Create a test seeker profile with default values
 */
export const createTestSeekerProfile = async (
  userId: mongoose.Types.ObjectId,
  overrides: Partial<ISeekerProfile> = {}
): Promise<ISeekerProfile> => {
  const defaultProfile = {
    userId,
    requestHistory: [],
    ...overrides,
  };

  const profile = new SeekerProfile(defaultProfile);
  await profile.save();
  return profile;
};

/**
 * Create a test blood request with default values
 */
export const createTestBloodRequest = async (
  seekerId: mongoose.Types.ObjectId,
  overrides: Partial<IBloodRequest> = {}
): Promise<IBloodRequest> => {
  const defaultRequest = {
    seekerId,
    bloodGroup: 'O+' as BloodGroup,
    urgencyLevel: 'medium' as const,
    unitsNeeded: 1,
    location: {
      hospital: 'Test Hospital',
      address: '123 Test St',
      city: 'Test City',
      coordinates: [0, 0],
    },
    patientInfo: {
      age: 30,
      gender: 'male',
      condition: 'Test condition',
    },
    description: 'Test blood request',
    status: 'active' as const,
    expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000), // 7 days from now
    matchedDonors: [],
    ...overrides,
  };

  const request = new BloodRequest(defaultRequest);
  await request.save();
  return request;
};

/**
 * Clean up all test data from database
 */
export const cleanupDatabase = async (): Promise<void> => {
  const collections = mongoose.connection.collections;
  for (const key in collections) {
    await collections[key].deleteMany({});
  }
};

/**
 * Wait for a specified amount of time (useful for async operations)
 */
export const wait = (ms: number): Promise<void> => {
  return new Promise(resolve => setTimeout(resolve, ms));
};

/**
 * Generate random coordinates within a bounding box
 */
export const generateRandomCoordinates = (
  centerLat: number = 0,
  centerLng: number = 0,
  radiusKm: number = 50
): [number, number] => {
  // Convert radius from km to degrees (approximate)
  const radiusDeg = radiusKm / 111;

  const lat = centerLat + (Math.random() - 0.5) * 2 * radiusDeg;
  const lng = centerLng + (Math.random() - 0.5) * 2 * radiusDeg;

  return [lng, lat]; // MongoDB uses [longitude, latitude]
};

/**
 * Blood group compatibility matrix
 */
export const BLOOD_COMPATIBILITY: Record<BloodGroup, BloodGroup[]> = {
  'O-': ['O-', 'O+', 'A-', 'A+', 'B-', 'B+', 'AB-', 'AB+'],
  'O+': ['O+', 'A+', 'B+', 'AB+'],
  'A-': ['A-', 'A+', 'AB-', 'AB+'],
  'A+': ['A+', 'AB+'],
  'B-': ['B-', 'B+', 'AB-', 'AB+'],
  'B+': ['B+', 'AB+'],
  'AB-': ['AB-', 'AB+'],
  'AB+': ['AB+'],
};

/**
 * Check if donor blood group is compatible with recipient
 */
export const isBloodCompatible = (
  donorBloodGroup: BloodGroup,
  recipientBloodGroup: BloodGroup
): boolean => {
  return BLOOD_COMPATIBILITY[donorBloodGroup].includes(recipientBloodGroup);
};

/**
 * All valid blood groups
 */
export const ALL_BLOOD_GROUPS: BloodGroup[] = [
  'A+',
  'A-',
  'B+',
  'B-',
  'AB+',
  'AB-',
  'O+',
  'O-',
];

/**
 * Mock JWT token for testing
 */
export const generateMockToken = (
  userId: string,
  role: string = 'donor'
): string => {
  // This is a mock token for testing purposes only
  return `mock.jwt.token.${userId}.${role}`;
};

/**
 * Calculate days between two dates
 */
export const daysBetween = (date1: Date, date2: Date): number => {
  const diffTime = Math.abs(date2.getTime() - date1.getTime());
  return Math.ceil(diffTime / (1000 * 60 * 60 * 24));
};
