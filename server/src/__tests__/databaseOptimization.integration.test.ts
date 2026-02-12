/**
 * Integration tests for database optimization features
 * Tests indexes, pagination, and monitoring
 */

import { database } from '../config/database';
import { createOptimizedIndexes, getIndexStats } from '../config/indexes';
import { databaseMonitoring } from '../services/databaseMonitoringService';
import { 
  sanitizePaginationParams, 
  buildSortOptions, 
  createProjection,
  createGeoIndexHint 
} from '../utils/queryOptimization';

describe('Database Optimization Integration', () => {
  beforeAll(async () => {
    await database.connect();
  });

  afterAll(async () => {
    await database.disconnect();
  });

  describe('Index Creation', () => {
    it('should create optimized indexes', async () => {
      const results = await createOptimizedIndexes();
      
      expect(Array.isArray(results)).toBe(true);
      expect(results.length).toBeGreaterThan(0);
      
      // Check that most indexes were created successfully
      const successful = results.filter(r => r.success);
      expect(successful.length).toBeGreaterThan(0);
    }, 30000);

    it('should get index statistics', async () => {
      const stats = await getIndexStats();
      
      expect(stats).toHaveProperty('users');
      expect(stats).toHaveProperty('donorprofiles');
      expect(stats).toHaveProperty('bloodrequests');
      expect(stats).toHaveProperty('chatrooms');
      expect(stats).toHaveProperty('messages');
      
      // Each collection should have indexes
      expect(stats.users.count).toBeGreaterThan(0);
    }, 10000);
  });

  describe('Database Monitoring', () => {
    it('should get database health metrics', async () => {
      const health = await databaseMonitoring.getDatabaseHealth();
      
      expect(health).toHaveProperty('connectionStatus');
      expect(health).toHaveProperty('collections');
      expect(health).toHaveProperty('indexEfficiency');
      expect(health).toHaveProperty('slowQueries');
      expect(health).toHaveProperty('overallHealth');
      
      expect(['healthy', 'warning', 'critical']).toContain(health.overallHealth);
    }, 10000);

    it('should get performance recommendations', async () => {
      const recommendations = await databaseMonitoring.getPerformanceRecommendations();
      
      expect(Array.isArray(recommendations)).toBe(true);
      expect(recommendations.length).toBeGreaterThan(0);
    }, 10000);

    it('should monitor query execution', async () => {
      const mockQuery = jest.fn().mockResolvedValue({ data: 'test' });
      
      const result = await databaseMonitoring.monitorQuery(
        'testCollection',
        'find',
        mockQuery
      );
      
      expect(result).toEqual({ data: 'test' });
      expect(mockQuery).toHaveBeenCalled();
    });
  });

  describe('Query Optimization Utilities', () => {
    it('should sanitize pagination parameters', () => {
      const result = sanitizePaginationParams({ page: '2', limit: '20' });
      
      expect(result.page).toBe(2);
      expect(result.limit).toBe(20);
    });

    it('should build sort options', () => {
      const recentSort = buildSortOptions('recent');
      expect(recentSort).toEqual({ createdAt: -1, _id: -1 });
      
      const urgencySort = buildSortOptions('urgency');
      expect(urgencySort).toEqual({ urgencyLevel: 1, createdAt: -1 });
    });

    it('should create projection with sensitive field exclusion', () => {
      const projection = createProjection(['name', 'email']);
      
      expect(projection).toHaveProperty('name', 1);
      expect(projection).toHaveProperty('email', 1);
      expect(projection).toHaveProperty('passwordHash', 0);
      expect(projection).toHaveProperty('encryptionKey', 0);
    });

    it('should create geospatial index hint', () => {
      const hint = createGeoIndexHint(['status', 'urgencyLevel']);
      
      expect(hint).toEqual({
        'location.coordinates': '2dsphere',
        status: 1,
        urgencyLevel: 1
      });
    });
  });

  describe('Slow Query Logging', () => {
    it('should log slow queries', async () => {
      databaseMonitoring.clearSlowQueries();
      databaseMonitoring.setSlowQueryThreshold(10);
      
      const slowQuery = jest.fn().mockImplementation(() => 
        new Promise(resolve => setTimeout(() => resolve({ data: 'slow' }), 50))
      );
      
      await databaseMonitoring.monitorQuery('test', 'slowQuery', slowQuery);
      
      const slowQueries = databaseMonitoring.getSlowQueries();
      expect(slowQueries.length).toBeGreaterThan(0);
      
      // Reset threshold
      databaseMonitoring.setSlowQueryThreshold(500);
      databaseMonitoring.clearSlowQueries();
    });

    it('should manage slow query threshold', () => {
      databaseMonitoring.setSlowQueryThreshold(1000);
      expect(databaseMonitoring.getSlowQueryThreshold()).toBe(1000);
      
      databaseMonitoring.setSlowQueryThreshold(500);
      expect(databaseMonitoring.getSlowQueryThreshold()).toBe(500);
    });
  });
});
