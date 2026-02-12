import session from 'express-session';
import RedisStore from 'connect-redis';
import { redis } from './redis';
import { config } from './environment';

/**
 * Configure Express session with Redis store
 * Provides secure session management with Redis persistence
 */
export function createSessionMiddleware(): session.SessionOptions {
  const client = redis.getClient();

  // Session configuration
  const sessionConfig: session.SessionOptions = {
    secret: config.JWT_ACCESS_SECRET, // Use JWT secret for session signing
    resave: false, // Don't save session if unmodified
    saveUninitialized: false, // Don't create session until something stored
    name: 'sessionId', // Custom session cookie name
    cookie: {
      secure: config.NODE_ENV === 'production', // HTTPS only in production
      httpOnly: true, // Prevent XSS attacks
      maxAge: 24 * 60 * 60 * 1000, // 24 hours
      sameSite: 'lax', // CSRF protection
    },
  };

  // Use Redis store if available
  if (client && redis.getConnectionStatus()) {
    const redisStore = new (RedisStore as any)({
      client: client,
      prefix: 'session:', // Namespace for session keys
      ttl: 86400, // 24 hours in seconds
    });
    sessionConfig.store = redisStore;
    console.log('✅ Session store configured with Redis');
  } else {
    console.warn(
      '⚠️  Redis not available - using memory store (not recommended for production)'
    );
  }

  return sessionConfig;
}
