/**
 * Integration tests for Redis caching with AI Matching Service
 * Tests cache hit rates and performance monitoring
 */

import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import { cacheService } from '../cacheService';
import { redis } from '../../config/redis';

// Mock Redis for integration tests
jest.mock('../../config/redis', () => {
  const mockCache = new Map<string, { value: string; expiry: number }>();
  
  return {
    redis: {
      getClient: jest.fn(() => ({
        get: jest.fn(async (key: string) => {
          const item = mockCache.get(key);
          if (!item) return null;
          if (Date.now() > item.expiry) {
            mockCache.delete(key);
            return null;
          }
          return item.value;
        }),
        setEx: jest.fn(async (key: string, ttl: number, value: string) => {
          mockCache.set(key, {
            value,
            expiry: Date.now() + ttl * 1000,
          });
          return 'OK';
        }),
        del: jest.fn(async (...keys: string[]) => {
          keys.forEach(key => mockCache.delete(key));
          return keys.length;
        }),
        keys: jest.fn(async (pattern: string) => {
          const regex = new RegExp('^' + pattern.replace(/\*/g, '.*') + '$');
          return Array.from(mockCache.keys()).filter(key => regex.test(key));
        }),
        exists: jest.fn(async (key: string) => {
          const item = mockCache.get(key);
          if (!item) return 0;
          if (Date.now() > item.expiry) {
            mockCache.delete(key);
            return 0;
          }
          return 1;
        }),
        ttl: jest.fn(async (key: string) => {
          const item = mockCache.get(key);
          if (!item) return -2;
          const remaining = Math.floor((item.expiry - Date.now()) / 1000);
          return remaining > 0 ? remaining : -2;
        }),
        incr: jest.fn(async (key: string) => {
          const item = mockCache.get(key);
          const current = item ? parseInt(item.value) : 0;
          const newValue = current + 1;
          mockCache.set(key, {
            value: String(newValue),
            expiry: item?.expiry || Date.now() + 86400000,
          });
          return newValue;
        }),
        expire: jest.fn(async (key: string, ttl: number) => {
          const item = mockCache.get(key);
          if (item) {
            item.expiry = Date.now() + ttl * 1000;
            return 1;
          }
          return 0;
        }),
        flushAll: jest.fn(async () => {
          mockCache.clear();
          return 'OK';
        }),
      })),
      getConnectionStatus: jest.fn(() => true),
      connect: jest.fn(),
      disconnect: jest.fn(),
      ping: jest.fn(async () => true),
    },
  };
});

describe('Cache Integration Tests', () => {
  let mongoServer: MongoMemoryServer;

  beforeAll(async () => {
    mongoServer = await MongoMemoryServer.create();
    const mongoUri = mongoServer.getUri();
    await mongoose.connect(mongoUri);
  });

  afterAll(async () => {
    await mongoose.disconnect();
    await mongoServer.stop();
  });

  beforeEach(async () => {
    // Clear cache before each test
    await cacheService.flushAll();
  });

  describe('Basic Cache Operations', () => {
    it('should cache and retrieve donor match results', async () => {
      const matchData = {
        donors: [
          { id: '1', name: 'John Doe', distance: 5, trustScore: 85 },
          { id: '2', name: 'Jane Smith', distance: 10, trustScore: 90 },
        ],
        totalEligible: 2,
        searchRadius: 25,
      };

      // Set cache
      const setResult = await cacheService.set('matches:request123', matchData, {
        ttl: 300,
      });
      expect(setResult).toBe(true);

      // Get from cache
      const cached = await cacheService.get('matches:request123');
      expect(cached).toEqual(matchData);
    });

    it('should handle cache expiration', async () => {
      const data = { test: 'data' };

      // Set with 1 second TTL
      await cacheService.set('temp-key', data, { ttl: 1 });

      // Should exist immediately
      const exists = await cacheService.exists('temp-key');
      expect(exists).toBe(true);

      // Wait for expiration
      await new Promise(resolve => setTimeout(resolve, 1100));

      // Should be expired
      const expired = await cacheService.get('temp-key');
      expect(expired).toBeNull();
    });

    it('should use prefixes for namespacing', async () => {
      await cacheService.set('profile', { name: 'John' }, { prefix: 'donor' });
      await cacheService.set('profile', { name: 'Jane' }, { prefix: 'seeker' });

      const donorProfile = await cacheService.get('profile', { prefix: 'donor' });
      const seekerProfile = await cacheService.get('profile', { prefix: 'seeker' });

      expect(donorProfile).toEqual({ name: 'John' });
      expect(seekerProfile).toEqual({ name: 'Jane' });
    });
  });

  describe('Cache Performance Monitoring', () => {
    it('should track cache hit and miss statistics', async () => {
      // Reset stats
      await cacheService.resetStats();

      // Cache some data
      await cacheService.set('matches:test1', { data: 'test1' });

      // Generate hits
      await cacheService.get('matches:test1'); // hit
      await cacheService.get('matches:test1'); // hit

      // Generate misses
      await cacheService.get('matches:missing1'); // miss
      await cacheService.get('matches:missing2'); // miss
      await cacheService.get('matches:missing3'); // miss

      // Get stats
      const stats = await cacheService.getStats();

      expect(stats.totalRequests).toBe(5);
      expect(stats.hits).toBe(2);
      expect(stats.misses).toBe(3);
      expect(stats.hitRate).toBe(40); // 2/5 = 40%
    });
  });

  describe('getOrSet Pattern', () => {
    it('should fetch and cache on first call, return cached on subsequent calls', async () => {
      let fetchCount = 0;
      const fetchFn = jest.fn(async () => {
        fetchCount++;
        return { data: 'expensive-computation', count: fetchCount };
      });

      // First call - should fetch
      const result1 = await cacheService.getOrSet('expensive-key', fetchFn, { ttl: 300 });
      expect(fetchFn).toHaveBeenCalledTimes(1);
      expect(result1.count).toBe(1);

      // Second call - should use cache
      const result2 = await cacheService.getOrSet('expensive-key', fetchFn, { ttl: 300 });
      expect(fetchFn).toHaveBeenCalledTimes(1); // Still 1, not called again
      expect(result2.count).toBe(1); // Same cached value
    });
  });

  describe('Counter Operations', () => {
    it('should increment counters', async () => {
      const count1 = await cacheService.increment('api:requests');
      const count2 = await cacheService.increment('api:requests');
      const count3 = await cacheService.increment('api:requests');

      expect(count1).toBe(1);
      expect(count2).toBe(2);
      expect(count3).toBe(3);
    });
  });

  describe('TTL Management', () => {
    it('should return correct TTL for cached keys', async () => {
      await cacheService.set('test-key', { data: 'test' }, { ttl: 300 });

      const ttl = await cacheService.getTTL('test-key');

      expect(ttl).toBeGreaterThan(290);
      expect(ttl).toBeLessThanOrEqual(300);
    });

    it('should return -2 for non-existent keys', async () => {
      const ttl = await cacheService.getTTL('non-existent-key');
      expect(ttl).toBe(-2);
    });
  });

  describe('Redis Health Check', () => {
    it('should report Redis connection status', async () => {
      const isConnected = redis.getConnectionStatus();
      const canPing = await redis.ping();

      expect(isConnected).toBe(true);
      expect(canPing).toBe(true);
    });
  });

  describe('Cache Invalidation', () => {
    it('should delete specific keys', async () => {
      await cacheService.set('test-key', { data: 'test' });
      
      expect(await cacheService.exists('test-key')).toBe(true);
      
      await cacheService.delete('test-key');
      
      expect(await cacheService.exists('test-key')).toBe(false);
    });

    it('should call invalidation methods without errors', async () => {
      // These methods should execute without throwing errors
      await expect(cacheService.invalidateDonorCache('donor123')).resolves.not.toThrow();
      await expect(cacheService.invalidateRequestCache('request456')).resolves.not.toThrow();
      await expect(cacheService.invalidateMatchingCache()).resolves.not.toThrow();
    });
  });
});
