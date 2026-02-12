import { cacheService } from '../cacheService';
import { redis } from '../../config/redis';

// Mock Redis
jest.mock('../../config/redis', () => ({
  redis: {
    getClient: jest.fn(),
    getConnectionStatus: jest.fn(),
  },
}));

describe('CacheService', () => {
  let mockRedisClient: any;

  beforeEach(() => {
    // Create mock Redis client
    mockRedisClient = {
      get: jest.fn(),
      setEx: jest.fn(),
      del: jest.fn(),
      keys: jest.fn(),
      exists: jest.fn(),
      ttl: jest.fn(),
      incr: jest.fn(),
      expire: jest.fn(),
      flushAll: jest.fn(),
    };

    (redis.getClient as jest.Mock).mockReturnValue(mockRedisClient);
    (redis.getConnectionStatus as jest.Mock).mockReturnValue(true);
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  describe('get', () => {
    it('should retrieve and parse cached value', async () => {
      const testData = { name: 'John', age: 30 };
      mockRedisClient.get.mockResolvedValue(JSON.stringify(testData));

      const result = await cacheService.get('test-key');

      expect(mockRedisClient.get).toHaveBeenCalledWith('test-key');
      expect(result).toEqual(testData);
    });

    it('should return null for cache miss', async () => {
      mockRedisClient.get.mockResolvedValue(null);

      const result = await cacheService.get('missing-key');

      expect(result).toBeNull();
    });

    it('should use prefix when provided', async () => {
      mockRedisClient.get.mockResolvedValue(JSON.stringify({ data: 'test' }));

      await cacheService.get('key', { prefix: 'donor' });

      expect(mockRedisClient.get).toHaveBeenCalledWith('donor:key');
    });

    it('should return null when Redis is not connected', async () => {
      (redis.getConnectionStatus as jest.Mock).mockReturnValue(false);

      const result = await cacheService.get('test-key');

      expect(result).toBeNull();
      expect(mockRedisClient.get).not.toHaveBeenCalled();
    });
  });

  describe('set', () => {
    it('should serialize and cache value with TTL', async () => {
      const testData = { name: 'Jane', age: 25 };
      mockRedisClient.setEx.mockResolvedValue('OK');

      const result = await cacheService.set('test-key', testData, { ttl: 600 });

      expect(mockRedisClient.setEx).toHaveBeenCalledWith(
        'test-key',
        600,
        JSON.stringify(testData)
      );
      expect(result).toBe(true);
    });

    it('should use default TTL when not specified', async () => {
      mockRedisClient.setEx.mockResolvedValue('OK');

      await cacheService.set('test-key', { data: 'test' });

      expect(mockRedisClient.setEx).toHaveBeenCalledWith(
        'test-key',
        300, // Default 5 minutes
        expect.any(String)
      );
    });

    it('should use prefix when provided', async () => {
      mockRedisClient.setEx.mockResolvedValue('OK');

      await cacheService.set('key', { data: 'test' }, { prefix: 'matches', ttl: 300 });

      expect(mockRedisClient.setEx).toHaveBeenCalledWith(
        'matches:key',
        300,
        expect.any(String)
      );
    });

    it('should return false when Redis is not connected', async () => {
      (redis.getConnectionStatus as jest.Mock).mockReturnValue(false);

      const result = await cacheService.set('test-key', { data: 'test' });

      expect(result).toBe(false);
      expect(mockRedisClient.setEx).not.toHaveBeenCalled();
    });
  });

  describe('delete', () => {
    it('should delete a specific key', async () => {
      mockRedisClient.del.mockResolvedValue(1);

      const result = await cacheService.delete('test-key');

      expect(mockRedisClient.del).toHaveBeenCalledWith('test-key');
      expect(result).toBe(true);
    });

    it('should use prefix when provided', async () => {
      mockRedisClient.del.mockResolvedValue(1);

      await cacheService.delete('key', { prefix: 'donor' });

      expect(mockRedisClient.del).toHaveBeenCalledWith('donor:key');
    });
  });

  describe('deletePattern', () => {
    it('should delete all keys matching pattern', async () => {
      const matchingKeys = ['donor:1', 'donor:2', 'donor:3'];
      mockRedisClient.keys.mockResolvedValue(matchingKeys);
      mockRedisClient.del.mockResolvedValue(3);

      const result = await cacheService.deletePattern('donor:*');

      expect(mockRedisClient.keys).toHaveBeenCalledWith('donor:*');
      expect(mockRedisClient.del).toHaveBeenCalledWith(matchingKeys);
      expect(result).toBe(3);
    });

    it('should return 0 when no keys match', async () => {
      mockRedisClient.keys.mockResolvedValue([]);

      const result = await cacheService.deletePattern('nonexistent:*');

      expect(result).toBe(0);
      expect(mockRedisClient.del).not.toHaveBeenCalled();
    });
  });

  describe('invalidateDonorCache', () => {
    it('should invalidate all donor-related caches', async () => {
      mockRedisClient.keys.mockResolvedValue([]);
      mockRedisClient.del.mockResolvedValue(0);

      await cacheService.invalidateDonorCache('donor123');

      // Should delete multiple patterns
      expect(mockRedisClient.keys).toHaveBeenCalledWith('donor:donor123:*');
      expect(mockRedisClient.keys).toHaveBeenCalledWith('matches:*:donor123:*');
      expect(mockRedisClient.del).toHaveBeenCalledWith('donors:available');
      expect(mockRedisClient.del).toHaveBeenCalledWith('donors:all');
    });
  });

  describe('getOrSet', () => {
    it('should return cached value if exists', async () => {
      const cachedData = { name: 'Cached' };
      mockRedisClient.get.mockResolvedValue(JSON.stringify(cachedData));

      const fetchFn = jest.fn();
      const result = await cacheService.getOrSet('test-key', fetchFn);

      expect(result).toEqual(cachedData);
      expect(fetchFn).not.toHaveBeenCalled();
    });

    it('should fetch and cache value on cache miss', async () => {
      const freshData = { name: 'Fresh' };
      mockRedisClient.get.mockResolvedValue(null);
      mockRedisClient.setEx.mockResolvedValue('OK');

      const fetchFn = jest.fn().mockResolvedValue(freshData);
      const result = await cacheService.getOrSet('test-key', fetchFn, { ttl: 600 });

      expect(fetchFn).toHaveBeenCalled();
      expect(result).toEqual(freshData);
      expect(mockRedisClient.setEx).toHaveBeenCalledWith(
        'test-key',
        600,
        JSON.stringify(freshData)
      );
    });
  });

  describe('exists', () => {
    it('should return true if key exists', async () => {
      mockRedisClient.exists.mockResolvedValue(1);

      const result = await cacheService.exists('test-key');

      expect(mockRedisClient.exists).toHaveBeenCalledWith('test-key');
      expect(result).toBe(true);
    });

    it('should return false if key does not exist', async () => {
      mockRedisClient.exists.mockResolvedValue(0);

      const result = await cacheService.exists('missing-key');

      expect(result).toBe(false);
    });
  });

  describe('getTTL', () => {
    it('should return remaining TTL for key', async () => {
      mockRedisClient.ttl.mockResolvedValue(300);

      const result = await cacheService.getTTL('test-key');

      expect(mockRedisClient.ttl).toHaveBeenCalledWith('test-key');
      expect(result).toBe(300);
    });
  });

  describe('increment', () => {
    it('should increment counter and return new value', async () => {
      mockRedisClient.incr.mockResolvedValue(5);

      const result = await cacheService.increment('counter-key');

      expect(mockRedisClient.incr).toHaveBeenCalledWith('counter-key');
      expect(result).toBe(5);
    });

    it('should set expiry when TTL is provided', async () => {
      mockRedisClient.incr.mockResolvedValue(1);
      mockRedisClient.expire.mockResolvedValue(1);

      await cacheService.increment('counter-key', { ttl: 3600 });

      expect(mockRedisClient.expire).toHaveBeenCalledWith('counter-key', 3600);
    });
  });

  describe('getStats', () => {
    it('should return cache statistics', async () => {
      const stats = await cacheService.getStats();

      expect(stats).toHaveProperty('hits');
      expect(stats).toHaveProperty('misses');
      expect(stats).toHaveProperty('hitRate');
      expect(stats).toHaveProperty('totalRequests');
    });
  });

  describe('flushAll', () => {
    it('should flush all cache data', async () => {
      mockRedisClient.flushAll.mockResolvedValue('OK');
      mockRedisClient.del.mockResolvedValue(1);

      const result = await cacheService.flushAll();

      expect(mockRedisClient.flushAll).toHaveBeenCalled();
      expect(result).toBe(true);
    });
  });
});
