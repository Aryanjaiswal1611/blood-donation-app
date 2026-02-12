import jwt from 'jsonwebtoken';
import mongoose from 'mongoose';
import { User, IUser } from '../models/User';
import { config } from '../config/environment';
import { database } from '../config/database';
import App from '../app';

let testApp: App;

export async function setupTestApp(): Promise<any> {
  // Connect to test database
  await database.connect();

  // Create test app instance
  testApp = new App();

  return testApp.app;
}

export async function cleanupTestApp(): Promise<void> {
  if (testApp) {
    await testApp.stop();
  }
  await database.disconnect();
}

export async function createTestUser(
  userData: Partial<IUser> = {}
): Promise<IUser> {
  const defaultUser = {
    email: `test${Date.now()}@example.com`,
    passwordHash: 'hashedpassword123',
    firstName: 'Test',
    lastName: 'User',
    role: 'donor' as const,
    location: {
      city: 'Test City',
      state: 'Test State',
      country: 'Test Country',
      coordinates: [-74.006, 40.7128] as [number, number],
    },
    isVerified: false,
    isActive: true,
    ...userData,
  };

  const user = new User(defaultUser);
  await user.save();
  return user;
}

export function generateAuthToken(user: IUser): string {
  const payload = {
    userId: user._id.toString(),
    email: user.email,
    role: user.role,
    isVerified: user.isVerified,
    isAdmin: user.role === 'admin',
  };

  return jwt.sign(payload, config.JWT_ACCESS_SECRET, {
    expiresIn: config.JWT_ACCESS_EXPIRES_IN,
    issuer: 'blood-donation-platform',
    audience: 'blood-donation-users',
  });
}

export async function clearTestData(): Promise<void> {
  // Clear all test collections
  try {
    const collections = await mongoose.connection.db?.collections();
    if (collections) {
      await Promise.all(
        collections.map((collection: any) => collection.deleteMany({}))
      );
    }
  } catch (error) {
    console.error('Error clearing test data:', error);
  }
}
