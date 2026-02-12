import { MongoMemoryServer } from 'mongodb-memory-server';
import mongoose from 'mongoose';

// Increase timeout for property-based tests and database operations
jest.setTimeout(30000);

// Mock console methods to reduce noise in tests
global.console = {
  ...console,
  log: jest.fn(),
  warn: jest.fn(),
  error: jest.fn(),
};

// Global MongoDB Memory Server instance
let mongoServer: MongoMemoryServer;

// Setup before all tests
beforeAll(async () => {
  // Only create and connect if not already connected
  if (mongoose.connection.readyState === 0) {
    // Create MongoDB Memory Server instance
    mongoServer = await MongoMemoryServer.create();
    const mongoUri = mongoServer.getUri();

    // Connect to the in-memory database
    await mongoose.connect(mongoUri);
  }
});

// Cleanup after each test
afterEach(async () => {
  // Clear all collections after each test for isolation
  if (mongoose.connection.readyState === 1) {
    const collections = mongoose.connection.collections;
    for (const key in collections) {
      await collections[key].deleteMany({});
    }
  }
});

// Cleanup after all tests
afterAll(async () => {
  // Disconnect from database
  if (mongoose.connection.readyState !== 0) {
    await mongoose.disconnect();
  }

  // Stop MongoDB Memory Server
  if (mongoServer) {
    await mongoServer.stop();
  }
});
