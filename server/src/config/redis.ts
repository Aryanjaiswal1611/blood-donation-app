import { createClient, RedisClientType } from 'redis';
import { config } from './environment';

export class RedisConnection {
  private static instance: RedisConnection;
  private client: RedisClientType | null = null;
  private isConnected = false;

  private constructor() {}

  public static getInstance(): RedisConnection {
    if (!RedisConnection.instance) {
      RedisConnection.instance = new RedisConnection();
    }
    return RedisConnection.instance;
  }

  public async connect(): Promise<void> {
    if (this.isConnected && this.client) {
      return;
    }

    try {
      this.client = createClient({
        url: config.REDIS_URL,
        socket: {
          reconnectStrategy: retries => {
            if (retries > 10) {
              console.error('Redis: Max reconnection attempts reached');
              return new Error('Max reconnection attempts reached');
            }
            // Exponential backoff: 50ms, 100ms, 200ms, etc.
            return Math.min(retries * 50, 3000);
          },
        },
      });

      // Error handling
      this.client.on('error', error => {
        console.error('Redis Client Error:', error);
        this.isConnected = false;
      });

      this.client.on('connect', () => {
        console.log('Redis client connecting...');
      });

      this.client.on('ready', () => {
        console.log('✅ Redis client ready');
        this.isConnected = true;
      });

      this.client.on('reconnecting', () => {
        console.log('Redis client reconnecting...');
        this.isConnected = false;
      });

      this.client.on('end', () => {
        console.log('Redis client connection closed');
        this.isConnected = false;
      });

      await this.client.connect();

      // Graceful shutdown
      process.on('SIGINT', async () => {
        await this.disconnect();
      });

      process.on('SIGTERM', async () => {
        await this.disconnect();
      });
    } catch (error) {
      console.error('Failed to connect to Redis:', error);
      this.isConnected = false;
      // Don't throw - allow app to run without Redis in development
      if (config.NODE_ENV === 'production') {
        throw error;
      }
    }
  }

  public async disconnect(): Promise<void> {
    if (!this.client) {
      return;
    }

    try {
      await this.client.quit();
      this.isConnected = false;
      this.client = null;
      console.log('Disconnected from Redis');
    } catch (error) {
      console.error('Error disconnecting from Redis:', error);
      // Force close if quit fails
      if (this.client) {
        await this.client.disconnect();
        this.client = null;
      }
    }
  }

  public getClient(): RedisClientType | null {
    return this.client;
  }

  public getConnectionStatus(): boolean {
    return this.isConnected && this.client !== null && this.client.isOpen;
  }

  /**
   * Ping Redis to check connection health
   */
  public async ping(): Promise<boolean> {
    if (!this.client || !this.isConnected) {
      return false;
    }

    try {
      const result = await this.client.ping();
      return result === 'PONG';
    } catch (error) {
      console.error('Redis ping failed:', error);
      return false;
    }
  }

  /**
   * Set a key-value pair
   */
  public async set(
    key: string,
    value: string,
    expirationSeconds?: number
  ): Promise<void> {
    if (!this.client || !this.isConnected) {
      throw new Error('Redis client not connected');
    }

    if (expirationSeconds) {
      await this.client.setEx(key, expirationSeconds, value);
    } else {
      await this.client.set(key, value);
    }
  }

  /**
   * Get a value by key
   */
  public async get(key: string): Promise<string | null> {
    if (!this.client || !this.isConnected) {
      throw new Error('Redis client not connected');
    }

    return await this.client.get(key);
  }

  /**
   * Delete one or more keys
   */
  public async del(...keys: string[]): Promise<number> {
    if (!this.client || !this.isConnected) {
      throw new Error('Redis client not connected');
    }

    return await this.client.del(keys);
  }

  /**
   * Find keys matching a pattern
   */
  public async keys(pattern: string): Promise<string[]> {
    if (!this.client || !this.isConnected) {
      throw new Error('Redis client not connected');
    }

    return await this.client.keys(pattern);
  }

  /**
   * Set expiration on a key
   */
  public async expire(key: string, seconds: number): Promise<number> {
    if (!this.client || !this.isConnected) {
      throw new Error('Redis client not connected');
    }

    return (await this.client.expire(key, seconds)) ? 1 : 0;
  }
}

export const redis = RedisConnection.getInstance();
