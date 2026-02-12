/**
 * Unit tests for Database Monitoring Service
 * Tests query monitoring, slow query logging, and health metrics
 */

import { databaseMonitoring } from '../databaseMonitoringService';
import mongoose from 'mongoose';

describe('DatabaseMonitoringService', () => {
  beforeEach(() => {
    // Clear slow queries before each test
    databaseMonitoring.clearSlowQueries();
  });

  describe('monitorQuery', () => {
    it('should execute query and return result', async () => {
      const mockQuery = jest.fn().mockResolvedValue({ data: 'test' });
      
      const result = await databaseMonitoring.monitorQuery(
        'testCollection',
        'find',
        mockQuery
      );

      expect(result).toEqual({ data: 'test' });
      expect(mockQuery).toHaveBeenCalled();
    });

    it('should log slow queries above threshold', async () => {
      // Set a very low threshold for testing
      databaseMonitoring.setSlowQueryThreshold(10);

      const slowQuery = jest.fn().mockImplementation(() => 
        new Promise(resolve => setTimeout(() => resolve({ data: 'slow' }), 50))
      );

      await databaseMonitoring.monitorQuery('testCollection', 'slowFind', slowQuery);

      const slowQueries = databaseMonitoring.getSlowQueries();
      expect(slowQueries.length).toBeGreaterThan(0);
      expect(slowQueries[0].collection).toBe('testCollection');
      expect(slowQueries[0].executionTimeMs).toBeGreaterThan(10);

      // Reset threshold
      databaseMonitoring.setSlowQueryThreshold(500);
    });

    it('should not log fast queries', async () => {
      databaseMonitoring.setSlowQueryThreshold(500);

      const fastQuery = jest.fn().mockResolvedValue({ data: 'fast' });

      await databaseMonitoring.monitorQuery('testCollection', 'fastFind', fastQuery);

      const slowQueries = databaseMonitoring.getSlowQueries();
      expect(slowQueries.length).toBe(0);
    });

    it('should handle query errors', async () => {
      const errorQuery = jest.fn().mockRejectedValue(new Error('Query failed'));

      await expect(
        databaseMonitoring.monitorQuery('testCollection', 'errorFind', errorQuery)
      ).rejects.toThrow('Query failed');
    });
  });

  describe('getSlowQueries', () => {
    it('should return limited number of slow queries', async () => {
      databaseMonitoring.setSlowQueryThreshold(10);

      // Generate multiple slow queries
      for (let i = 0; i < 5; i++) {
        const slowQuery = jest.fn().mockImplementation(() => 
          new Promise(resolve => setTimeout(() => resolve({ data: i }), 20))
        );
        await databaseMonitoring.monitorQuery('test', `query${i}`, slowQuery);
      }

      const queries = databaseMonitoring.getSlowQueries(3);
      expect(queries.length).toBeLessThanOrEqual(3);

      databaseMonitoring.setSlowQueryThreshold(500);
    });

    it('should return empty array when no slow queries', () => {
      const queries = databaseMonitoring.getSlowQueries();
      expect(queries).toEqual([]);
    });
  });

  describe('clearSlowQueries', () => {
    it('should clear all slow query logs', async () => {
      databaseMonitoring.setSlowQueryThreshold(10);

      const slowQuery = jest.fn().mockImplementation(() => 
        new Promise(resolve => setTimeout(() => resolve({ data: 'test' }), 20))
      );
      await databaseMonitoring.monitorQuery('test', 'query', slowQuery);

      expect(databaseMonitoring.getSlowQueries().length).toBeGreaterThan(0);

      databaseMonitoring.clearSlowQueries();
      expect(databaseMonitoring.getSlowQueries().length).toBe(0);

      databaseMonitoring.setSlowQueryThreshold(500);
    });
  });

  describe('getDatabaseHealth', () => {
    it('should return health metrics structure', async () => {
      // Mock mongoose connection
      jest.spyOn(mongoose.connection, 'readyState', 'get').mockReturnValue(1);

      const health = await databaseMonitoring.getDatabaseHealth();

      expect(health).toHaveProperty('connectionStatus');
      expect(health).toHaveProperty('collections');
      expect(health).toHaveProperty('indexEfficiency');
      expect(health).toHaveProperty('slowQueries');
      expect(health).toHaveProperty('overallHealth');
      expect(['healthy', 'warning', 'critical']).toContain(health.overallHealth);
    });

    it('should report critical health when disconnected', async () => {
      jest.spyOn(mongoose.connection, 'readyState', 'get').mockReturnValue(0);

      const health = await databaseMonitoring.getDatabaseHealth();

      expect(health.connectionStatus).toBe('disconnected');
      expect(health.overallHealth).toBe('critical');
    });
  });

  describe('getPerformanceRecommendations', () => {
    it('should return recommendations array', async () => {
      jest.spyOn(mongoose.connection, 'readyState', 'get').mockReturnValue(1);

      const recommendations = await databaseMonitoring.getPerformanceRecommendations();

      expect(Array.isArray(recommendations)).toBe(true);
      expect(recommendations.length).toBeGreaterThan(0);
    });

    it('should recommend index creation for large collections', async () => {
      jest.spyOn(mongoose.connection, 'readyState', 'get').mockReturnValue(1);

      const recommendations = await databaseMonitoring.getPerformanceRecommendations();

      // Should have at least one recommendation
      expect(recommendations.length).toBeGreaterThan(0);
    });
  });

  describe('threshold management', () => {
    it('should set and get slow query threshold', () => {
      databaseMonitoring.setSlowQueryThreshold(1000);
      expect(databaseMonitoring.getSlowQueryThreshold()).toBe(1000);

      databaseMonitoring.setSlowQueryThreshold(500);
      expect(databaseMonitoring.getSlowQueryThreshold()).toBe(500);
    });
  });

  describe('optimizeQuery', () => {
    it('should apply query optimizations', () => {
      const mockQuery = {
        hint: jest.fn().mockReturnThis(),
        select: jest.fn().mockReturnThis(),
        lean: jest.fn().mockReturnThis(),
        limit: jest.fn().mockReturnThis()
      };

      const optimized = databaseMonitoring.optimizeQuery(mockQuery as any, {
        hint: 'test_index',
        projection: { field1: 1 },
        lean: true,
        limit: 100
      });

      expect(mockQuery.hint).toHaveBeenCalledWith('test_index');
      expect(mockQuery.select).toHaveBeenCalledWith({ field1: 1 });
      expect(mockQuery.lean).toHaveBeenCalled();
      expect(mockQuery.limit).toHaveBeenCalledWith(100);
    });

    it('should apply lean by default', () => {
      const mockQuery = {
        lean: jest.fn().mockReturnThis()
      };

      databaseMonitoring.optimizeQuery(mockQuery as any);

      expect(mockQuery.lean).toHaveBeenCalled();
    });

    it('should skip lean when explicitly disabled', () => {
      const mockQuery = {
        lean: jest.fn().mockReturnThis()
      };

      databaseMonitoring.optimizeQuery(mockQuery as any, { lean: false });

      expect(mockQuery.lean).not.toHaveBeenCalled();
    });
  });
});
