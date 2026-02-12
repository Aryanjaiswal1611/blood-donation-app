import { redis } from '../config/redis';

export interface CacheOptions {
  ttl?: number; // Time to live in seconds
  prefix?: string; // Key prefix for namespacing
}

export interface CacheStats {
  hits: number;
  misses: number;
  hitRate: number;
  totalRequests: number;
}

/**
 * Redis-based caching service for API responses and frequently accessed data
 * Provides cache invalidation strategies and performance monitoring
 */
export class CacheService {
  private static instance: CacheService;
  private stats: Map<string, { hits: number; misses: number }> = new Map();
  private readonly DEFAULT_TTL = 300; // 5 minutes in seconds
  private readonly STATS_KEY = 'cache:stats';

  private constructor() {
    // Initialize stats tracking
    this.initializeStats();
  }

  public static getInstance(): CacheService {
    if (!CacheService.instance) {
      CacheService.instance = new CacheService();
    }
    return CacheService.instance;
  }

  private async initializeStats(): Promise<void> {
    const client = redis.getClient();
    if (!client) return;

    try {
      const existingStats = await client.get(this.STATS_KEY);
      if (existingStats) {
        const parsed = JSON.parse(existingStats);
        this.stats = new Map(Object.entries(parsed));
      }
    } catch (error) {
      console.error('Failed to initialize cache stats:', error);
    }
  }

  /**
   * Get a value from cache
   */
  public async get<T>(
    key: string,
    options: CacheOptions = {}
  ): Promise<T | null> {
    const client = redis.getClient();
    if (!client || !redis.getConnectionStatus()) {
      this.recordMiss(key);
      return null;
    }

    try {
      const fullKey = this.buildKey(key, options.prefix);
      const value = await client.get(fullKey);

      if (value) {
        this.recordHit(key);
        return JSON.parse(value) as T;
      }

      this.recordMiss(key);
      return null;
    } catch (error) {
      console.error(`Cache get error for key ${key}:`, error);
      this.recordMiss(key);
      return null;
    }
  }

  /**
   * Set a value in cache
   */
  public async set(
    key: string,
    value: any,
    options: CacheOptions = {}
  ): Promise<boolean> {
    const client = redis.getClient();
    if (!client || !redis.getConnectionStatus()) {
      return false;
    }

    try {
      const fullKey = this.buildKey(key, options.prefix);
      const ttl = options.ttl || this.DEFAULT_TTL;
      const serialized = JSON.stringify(value);

      await client.setEx(fullKey, ttl, serialized);
      return true;
    } catch (error) {
      console.error(`Cache set error for key ${key}:`, error);
      return false;
    }
  }

  /**
   * Delete a specific key from cache
   */
  public async delete(
    key: string,
    options: CacheOptions = {}
  ): Promise<boolean> {
    const client = redis.getClient();
    if (!client || !redis.getConnectionStatus()) {
      return false;
    }

    try {
      const fullKey = this.buildKey(key, options.prefix);
      await client.del(fullKey);
      return true;
    } catch (error) {
      console.error(`Cache delete error for key ${key}:`, error);
      return false;
    }
  }

  /**
   * Delete all keys matching a pattern
   */
  public async deletePattern(pattern: string): Promise<number> {
    const client = redis.getClient();
    if (!client || !redis.getConnectionStatus()) {
      return 0;
    }

    try {
      const keys = await client.keys(pattern);
      if (keys.length === 0) {
        return 0;
      }

      await client.del(keys);
      return keys.length;
    } catch (error) {
      console.error(`Cache delete pattern error for ${pattern}:`, error);
      return 0;
    }
  }

  /**
   * Invalidate cache for a specific donor (when their profile changes)
   */
  public async invalidateDonorCache(donorId: string): Promise<void> {
    await this.deletePattern(`donor:${donorId}:*`);
    await this.deletePattern(`matches:*:${donorId}:*`);
    await this.delete('donors:available');
    await this.delete('donors:all');
  }

  /**
   * Invalidate cache for a specific blood request
   */
  public async invalidateRequestCache(requestId: string): Promise<void> {
    await this.deletePattern(`request:${requestId}:*`);
    await this.deletePattern(`matches:${requestId}:*`);
  }

  /**
   * Invalidate all matching-related caches
   */
  public async invalidateMatchingCache(): Promise<void> {
    await this.deletePattern('matches:*');
    await this.deletePattern('donors:available');
  }

  /**
   * Get or set pattern - fetch from cache or compute and cache
   */
  public async getOrSet<T>(
    key: string,
    fetchFn: () => Promise<T>,
    options: CacheOptions = {}
  ): Promise<T> {
    // Try to get from cache first
    const cached = await this.get<T>(key, options);
    if (cached !== null) {
      return cached;
    }

    // Cache miss - fetch data
    const data = await fetchFn();

    // Store in cache for next time
    await this.set(key, data, options);

    return data;
  }

  /**
   * Check if a key exists in cache
   */
  public async exists(
    key: string,
    options: CacheOptions = {}
  ): Promise<boolean> {
    const client = redis.getClient();
    if (!client || !redis.getConnectionStatus()) {
      return false;
    }

    try {
      const fullKey = this.buildKey(key, options.prefix);
      const result = await client.exists(fullKey);
      return result === 1;
    } catch (error) {
      console.error(`Cache exists error for key ${key}:`, error);
      return false;
    }
  }

  /**
   * Get remaining TTL for a key
   */
  public async getTTL(
    key: string,
    options: CacheOptions = {}
  ): Promise<number> {
    const client = redis.getClient();
    if (!client || !redis.getConnectionStatus()) {
      return -1;
    }

    try {
      const fullKey = this.buildKey(key, options.prefix);
      return await client.ttl(fullKey);
    } catch (error) {
      console.error(`Cache TTL error for key ${key}:`, error);
      return -1;
    }
  }

  /**
   * Increment a counter in cache
   */
  public async increment(
    key: string,
    options: CacheOptions = {}
  ): Promise<number> {
    const client = redis.getClient();
    if (!client || !redis.getConnectionStatus()) {
      return 0;
    }

    try {
      const fullKey = this.buildKey(key, options.prefix);
      const value = await client.incr(fullKey);

      // Set expiry if specified
      if (options.ttl) {
        await client.expire(fullKey, options.ttl);
      }

      return value;
    } catch (error) {
      console.error(`Cache increment error for key ${key}:`, error);
      return 0;
    }
  }

  /**
   * Get cache statistics for monitoring
   */
  public async getStats(namespace?: string): Promise<CacheStats> {
    const stats = namespace ? this.stats.get(namespace) : this.getTotalStats();

    const hits = stats?.hits || 0;
    const misses = stats?.misses || 0;
    const totalRequests = hits + misses;
    const hitRate = totalRequests > 0 ? (hits / totalRequests) * 100 : 0;

    return {
      hits,
      misses,
      hitRate: Math.round(hitRate * 100) / 100,
      totalRequests,
    };
  }

  /**
   * Reset cache statistics
   */
  public async resetStats(): Promise<void> {
    this.stats.clear();
    const client = redis.getClient();
    if (client && redis.getConnectionStatus()) {
      await client.del(this.STATS_KEY);
    }
  }

  /**
   * Flush all cache data (use with caution!)
   */
  public async flushAll(): Promise<boolean> {
    const client = redis.getClient();
    if (!client || !redis.getConnectionStatus()) {
      return false;
    }

    try {
      await client.flushAll();
      await this.resetStats();
      return true;
    } catch (error) {
      console.error('Cache flush error:', error);
      return false;
    }
  }

  /**
   * Build full cache key with optional prefix
   */
  private buildKey(key: string, prefix?: string): string {
    return prefix ? `${prefix}:${key}` : key;
  }

  /**
   * Record a cache hit for statistics
   */
  private recordHit(key: string): void {
    const namespace = this.extractNamespace(key);
    const stats = this.stats.get(namespace) || { hits: 0, misses: 0 };
    stats.hits++;
    this.stats.set(namespace, stats);
    this.persistStats();
  }

  /**
   * Record a cache miss for statistics
   */
  private recordMiss(key: string): void {
    const namespace = this.extractNamespace(key);
    const stats = this.stats.get(namespace) || { hits: 0, misses: 0 };
    stats.misses++;
    this.stats.set(namespace, stats);
    this.persistStats();
  }

  /**
   * Extract namespace from key (first part before colon)
   */
  private extractNamespace(key: string): string {
    const parts = key.split(':');
    return parts[0] || 'default';
  }

  /**
   * Get total stats across all namespaces
   */
  private getTotalStats(): { hits: number; misses: number } {
    let totalHits = 0;
    let totalMisses = 0;

    for (const stats of this.stats.values()) {
      totalHits += stats.hits;
      totalMisses += stats.misses;
    }

    return { hits: totalHits, misses: totalMisses };
  }

  /**
   * Persist stats to Redis (debounced)
   */
  private persistStatsTimeout: NodeJS.Timeout | null = null;
  private persistStats(): void {
    if (this.persistStatsTimeout) {
      clearTimeout(this.persistStatsTimeout);
    }

    this.persistStatsTimeout = setTimeout(async () => {
      const client = redis.getClient();
      if (!client || !redis.getConnectionStatus()) return;

      try {
        const statsObj = Object.fromEntries(this.stats);
        await client.setEx(this.STATS_KEY, 86400, JSON.stringify(statsObj)); // 24 hours
      } catch (error) {
        console.error('Failed to persist cache stats:', error);
      }
    }, 5000); // Persist every 5 seconds
  }
}

export const cacheService = CacheService.getInstance();
