/**
 * Test Environment Configuration
 *
 * Provides environment-specific configuration for testing
 */

/**
 * Test environment variables
 */
export const TEST_ENV = {
  // JWT Configuration
  JWT_SECRET: 'test-jwt-secret-key-for-testing-only',
  JWT_REFRESH_SECRET: 'test-jwt-refresh-secret-key-for-testing-only',
  JWT_EXPIRES_IN: '15m',
  JWT_REFRESH_EXPIRES_IN: '7d',

  // Database Configuration
  MONGODB_URI: 'mongodb://localhost:27017/blood-donation-test',

  // Redis Configuration (mock for tests)
  REDIS_HOST: 'localhost',
  REDIS_PORT: 6379,
  REDIS_PASSWORD: '',

  // Server Configuration
  PORT: 5001,
  NODE_ENV: 'test',

  // OAuth Configuration (mock)
  GOOGLE_CLIENT_ID: 'test-google-client-id',
  GOOGLE_CLIENT_SECRET: 'test-google-client-secret',
  GOOGLE_CALLBACK_URL: 'http://localhost:5001/api/auth/google/callback',

  // Session Configuration
  SESSION_SECRET: 'test-session-secret-key-for-testing-only',

  // Email Configuration (mock)
  EMAIL_SERVICE: 'test',
  EMAIL_USER: 'test@example.com',
  EMAIL_PASSWORD: 'test-password',

  // Push Notification Configuration (mock)
  PUSH_NOTIFICATION_KEY: 'test-push-notification-key',

  // Encryption Configuration
  ENCRYPTION_KEY: 'test-encryption-key-32-characters',
  ENCRYPTION_ALGORITHM: 'aes-256-cbc',

  // Rate Limiting
  RATE_LIMIT_WINDOW_MS: 60000, // 1 minute
  RATE_LIMIT_MAX_REQUESTS: 100,

  // Cooldown Configuration
  DONATION_COOLDOWN_DAYS: 56,

  // Matching Configuration
  DEFAULT_SEARCH_RADIUS_KM: 25,
  EMERGENCY_SEARCH_RADIUS_KM: 50,
  MAX_MATCHED_DONORS: 20,

  // Chat Configuration
  CHAT_ARCHIVE_HOURS: 24,
  MESSAGE_ENCRYPTION_ENABLED: true,

  // File Upload Configuration
  MAX_FILE_SIZE_MB: 5,
  ALLOWED_FILE_TYPES: [
    'image/jpeg',
    'image/png',
    'image/gif',
    'application/pdf',
  ],

  // Logging Configuration
  LOG_LEVEL: 'error', // Reduce noise in tests
  LOG_TO_FILE: false,
};

/**
 * Set test environment variables
 */
export const setupTestEnvironment = (): void => {
  Object.entries(TEST_ENV).forEach(([key, value]) => {
    process.env[key] = String(value);
  });
};

/**
 * Clear test environment variables
 */
export const clearTestEnvironment = (): void => {
  Object.keys(TEST_ENV).forEach(key => {
    delete process.env[key];
  });
};

/**
 * Mock Redis client for testing
 */
export const createMockRedisClient = () => {
  const store = new Map<string, string>();

  return {
    get: jest.fn(async (key: string) => store.get(key) || null),
    set: jest.fn(async (key: string, value: string, options?: any) => {
      store.set(key, value);
      return 'OK';
    }),
    del: jest.fn(async (key: string) => {
      store.delete(key);
      return 1;
    }),
    exists: jest.fn(async (key: string) => (store.has(key) ? 1 : 0)),
    expire: jest.fn(async () => 1),
    ttl: jest.fn(async () => -1),
    keys: jest.fn(async (pattern: string) => {
      return Array.from(store.keys()).filter(key => {
        const regex = new RegExp(pattern.replace('*', '.*'));
        return regex.test(key);
      });
    }),
    flushall: jest.fn(async () => {
      store.clear();
      return 'OK';
    }),
    quit: jest.fn(async () => 'OK'),
    disconnect: jest.fn(async () => undefined),
    isOpen: true,
    isReady: true,
  };
};

/**
 * Mock email service for testing
 */
export const createMockEmailService = () => {
  return {
    sendEmail: jest.fn(async () => ({
      success: true,
      messageId: 'test-message-id',
    })),
    sendBulkEmail: jest.fn(async () => ({ success: true, sent: 0 })),
    verifyConnection: jest.fn(async () => true),
  };
};

/**
 * Mock push notification service for testing
 */
export const createMockPushNotificationService = () => {
  return {
    sendNotification: jest.fn(async () => ({
      success: true,
      messageId: 'test-notification-id',
    })),
    sendBulkNotification: jest.fn(async () => ({ success: true, sent: 0 })),
    registerDevice: jest.fn(async () => ({ success: true })),
    unregisterDevice: jest.fn(async () => ({ success: true })),
  };
};

/**
 * Mock Socket.IO server for testing
 */
export const createMockSocketServer = () => {
  const rooms = new Map<string, Set<string>>();

  return {
    to: jest.fn((room: string) => ({
      emit: jest.fn((event: string, data: any) => {
        // Mock emit to room
      }),
    })),
    emit: jest.fn((event: string, data: any) => {
      // Mock broadcast emit
    }),
    on: jest.fn((event: string, handler: Function) => {
      // Mock event listener
    }),
    sockets: {
      sockets: new Map(),
    },
  };
};

/**
 * Create a mock Express request object
 */
export const createMockRequest = (overrides: any = {}) => {
  return {
    body: {},
    params: {},
    query: {},
    headers: {},
    user: undefined,
    cookies: {},
    ...overrides,
  };
};

/**
 * Create a mock Express response object
 */
export const createMockResponse = () => {
  const res: any = {
    status: jest.fn().mockReturnThis(),
    json: jest.fn().mockReturnThis(),
    send: jest.fn().mockReturnThis(),
    cookie: jest.fn().mockReturnThis(),
    clearCookie: jest.fn().mockReturnThis(),
    redirect: jest.fn().mockReturnThis(),
    set: jest.fn().mockReturnThis(),
  };
  return res;
};

/**
 * Create a mock Express next function
 */
export const createMockNext = () => {
  return jest.fn();
};
