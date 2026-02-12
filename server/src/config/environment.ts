import dotenv from 'dotenv';
import Joi from 'joi';

// Load environment variables based on NODE_ENV
const envFile = process.env.NODE_ENV === 'test' ? '.env.test' : '.env';
dotenv.config({ path: envFile });

// Environment validation schema
const envSchema = Joi.object({
  NODE_ENV: Joi.string()
    .valid('development', 'production', 'test', 'staging')
    .default('development'),
  PORT: Joi.number().default(5000),

  // Database
  MONGODB_URI: Joi.string().required(),
  MONGODB_TEST_URI: Joi.string().required(),

  // JWT
  JWT_ACCESS_SECRET: Joi.string().min(32).required(),
  JWT_REFRESH_SECRET: Joi.string().min(32).required(),
  JWT_ACCESS_EXPIRES_IN: Joi.string().default('15m'),
  JWT_REFRESH_EXPIRES_IN: Joi.string().default('7d'),

  // Redis
  REDIS_URL: Joi.string().default('redis://localhost:6379'),

  // Email
  EMAIL_SERVICE: Joi.string().default('sendgrid'),
  EMAIL_API_KEY: Joi.string().when('NODE_ENV', {
    is: 'production',
    then: Joi.required(),
    otherwise: Joi.optional(),
  }),
  EMAIL_FROM: Joi.string().email().required(),

  // Security
  BCRYPT_ROUNDS: Joi.number().min(10).max(15).default(12),
  RATE_LIMIT_WINDOW_MS: Joi.number().default(900000), // 15 minutes
  RATE_LIMIT_MAX_REQUESTS: Joi.number().default(100),

  // CORS
  CORS_ORIGIN: Joi.string().default('http://localhost:3000'),
  FRONTEND_URL: Joi.string().default('http://localhost:3000'),

  // Google OAuth
  GOOGLE_CLIENT_ID: Joi.string().when('NODE_ENV', {
    is: 'production',
    then: Joi.required(),
    otherwise: Joi.optional(),
  }),
  GOOGLE_CLIENT_SECRET: Joi.string().when('NODE_ENV', {
    is: 'production',
    then: Joi.required(),
    otherwise: Joi.optional(),
  }),

  // Encryption
  ENCRYPTION_KEY: Joi.string().length(64).required(), // 64 hex characters = 32 bytes for AES-256
  ENCRYPTION_IV_LENGTH: Joi.number().default(16),

  // Geolocation
  DEFAULT_SEARCH_RADIUS_KM: Joi.number().default(25),
  EMERGENCY_SEARCH_RADIUS_KM: Joi.number().default(50),

  // AI Service
  AI_SERVICE_URL: Joi.string().uri().default('http://localhost:8000'),
  AI_SERVICE_API_KEY: Joi.string().optional(),

  // Push Notifications
  FCM_SERVER_KEY: Joi.string().optional(),
  FCM_PROJECT_ID: Joi.string().optional(),
  ONESIGNAL_APP_ID: Joi.string().optional(),
  ONESIGNAL_REST_API_KEY: Joi.string().optional(),

  // Backup and Disaster Recovery
  BACKUP_DIR: Joi.string().default('./backups'),
  BACKUP_RETENTION_DAYS: Joi.number().default(30),
  AUTO_BACKUP_ENABLED: Joi.boolean().default(true),
  AUTO_BACKUP_INTERVAL_HOURS: Joi.number().default(24),
  PRIMARY_REGION: Joi.string().default('us-east-1'),
  SECONDARY_REGIONS: Joi.string().default('us-west-2,eu-west-1'),
  AUTO_FAILOVER: Joi.boolean().default(false),
  HEALTH_CHECK_INTERVAL: Joi.number().default(60),
  FAILOVER_THRESHOLD: Joi.number().default(3),
}).unknown();

// Validate environment variables
const { error, value: envVars } = envSchema.validate(process.env);

if (error) {
  throw new Error(`Config validation error: ${error.message}`);
}

export const config = {
  NODE_ENV: envVars.NODE_ENV,
  PORT: envVars.PORT,

  // Database
  MONGODB_URI: envVars.MONGODB_URI,
  MONGODB_TEST_URI: envVars.MONGODB_TEST_URI,

  // JWT
  JWT_ACCESS_SECRET: envVars.JWT_ACCESS_SECRET,
  JWT_REFRESH_SECRET: envVars.JWT_REFRESH_SECRET,
  JWT_ACCESS_EXPIRES_IN: envVars.JWT_ACCESS_EXPIRES_IN,
  JWT_REFRESH_EXPIRES_IN: envVars.JWT_REFRESH_EXPIRES_IN,

  // Redis
  REDIS_URL: envVars.REDIS_URL,

  // Email
  EMAIL_SERVICE: envVars.EMAIL_SERVICE,
  EMAIL_API_KEY: envVars.EMAIL_API_KEY,
  EMAIL_FROM: envVars.EMAIL_FROM,

  // Security
  BCRYPT_ROUNDS: envVars.BCRYPT_ROUNDS,
  RATE_LIMIT_WINDOW_MS: envVars.RATE_LIMIT_WINDOW_MS,
  RATE_LIMIT_MAX_REQUESTS: envVars.RATE_LIMIT_MAX_REQUESTS,

  // CORS
  CORS_ORIGIN: envVars.CORS_ORIGIN,
  FRONTEND_URL: envVars.FRONTEND_URL,

  // Google OAuth
  GOOGLE_CLIENT_ID: envVars.GOOGLE_CLIENT_ID,
  GOOGLE_CLIENT_SECRET: envVars.GOOGLE_CLIENT_SECRET,

  // Encryption
  ENCRYPTION_KEY: envVars.ENCRYPTION_KEY,
  ENCRYPTION_IV_LENGTH: envVars.ENCRYPTION_IV_LENGTH,

  // Geolocation
  DEFAULT_SEARCH_RADIUS_KM: envVars.DEFAULT_SEARCH_RADIUS_KM,
  EMERGENCY_SEARCH_RADIUS_KM: envVars.EMERGENCY_SEARCH_RADIUS_KM,

  // AI Service
  AI_SERVICE_URL: envVars.AI_SERVICE_URL,
  AI_SERVICE_API_KEY: envVars.AI_SERVICE_API_KEY,

  // Push Notifications
  FCM_SERVER_KEY: envVars.FCM_SERVER_KEY,
  FCM_PROJECT_ID: envVars.FCM_PROJECT_ID,
  ONESIGNAL_APP_ID: envVars.ONESIGNAL_APP_ID,
  ONESIGNAL_REST_API_KEY: envVars.ONESIGNAL_REST_API_KEY,

  // Backup and Disaster Recovery
  BACKUP_DIR: envVars.BACKUP_DIR,
  BACKUP_RETENTION_DAYS: envVars.BACKUP_RETENTION_DAYS,
  AUTO_BACKUP_ENABLED: envVars.AUTO_BACKUP_ENABLED,
  AUTO_BACKUP_INTERVAL_HOURS: envVars.AUTO_BACKUP_INTERVAL_HOURS,
  PRIMARY_REGION: envVars.PRIMARY_REGION,
  SECONDARY_REGIONS: envVars.SECONDARY_REGIONS,
  AUTO_FAILOVER: envVars.AUTO_FAILOVER,
  HEALTH_CHECK_INTERVAL: envVars.HEALTH_CHECK_INTERVAL,
  FAILOVER_THRESHOLD: envVars.FAILOVER_THRESHOLD,
} as const;
