/**
 * Integration tests for Performance Monitoring Routes
 * Tests API endpoints for accessing performance metrics
 */

import request from 'supertest';
import express from 'express';
import { apiPerformanceMonitoring } from '../../services/apiPerformanceMonitoringService';
import performanceRoutes from '../performance';

// Mock authentication middleware
jest.mock('../../middleware/auth', () => ({
  authenticate: (req: any, _res: any, next: any) => {
    req.user = { id: 'test-user-id', role: 'admin' };
    next();
  },
  requireAdmin: (req: any, res: any, next: any) => {
    if (req.user?.role === 'admin') {
      next();
    } else {
      res.status(403).json({ error: 'Admin access required' });
    }
  },
}));

describe('Performance Monitoring Routes', () => {
  let app: express.Application;

  beforeAll(() => {
    app = express();
    app.use(express.json());
    app.use('/api/performance', performanceRoutes);
  });

  beforeEach(() => {
    // Clear metrics and alerts before each test
    apiPerformanceMonitoring.clearMetrics();
    apiPerformanceMonitoring.clearAlerts();
    apiPerformanceMonitoring.setSlowResponseThreshold(500);

    // Add sample metrics
    for (let i = 0; i < 20; i++) {
      apiPerformanceMonitoring.trackRequest({
        endpoint: '/api/test',
        method: 'GET',
        responseTime: 100 + i * 10,
        statusCode: i < 2 ? 500 : 200,
        timestamp: new Date(),
      });
    }
  });

  describe('GET /api/performance/summary', () => {
    it('should return performance summary', async () => {
      const response = await request(app)
        .get('/api/performance/summary')
        .expect(200);

      expect(response.body).toHaveProperty('totalRequests');
      expect(response.body).toHaveProperty('avgResponseTime');
      expect(response.body).toHaveProperty('errorRate');
      expect(response.body).toHaveProperty('slowRequestCount');
      expect(response.body).toHaveProperty('scalingRecommendation');
      expect(response.body.totalRequests).toBe(20);
    });

    it('should handle errors gracefully', async () => {
      // Mock an error
      jest.spyOn(apiPerformanceMonitoring, 'getPerformanceSummary').mockImplementationOnce(() => {
        throw new Error('Test error');
      });

      const response = await request(app)
        .get('/api/performance/summary')
        .expect(500);

      expect(response.body).toHaveProperty('error');
    });
  });

  describe('GET /api/performance/benchmarks', () => {
    it('should return all endpoint benchmarks', async () => {
      const response = await request(app)
        .get('/api/performance/benchmarks')
        .expect(200);

      expect(Array.isArray(response.body)).toBe(true);
      expect(response.body.length).toBeGreaterThan(0);
      expect(response.body[0]).toHaveProperty('endpoint');
      expect(response.body[0]).toHaveProperty('method');
      expect(response.body[0]).toHaveProperty('avgResponseTime');
      expect(response.body[0]).toHaveProperty('p50');
      expect(response.body[0]).toHaveProperty('p95');
      expect(response.body[0]).toHaveProperty('p99');
    });
  });

  describe('GET /api/performance/benchmarks/:endpoint', () => {
    it('should return benchmark for specific endpoint', async () => {
      const response = await request(app)
        .get('/api/performance/benchmarks/api/test')
        .expect(200);

      expect(response.body).toHaveProperty('endpoint', '/api/test');
      expect(response.body).toHaveProperty('avgResponseTime');
      expect(response.body).toHaveProperty('totalRequests', 20);
    });

    it('should filter by method when provided', async () => {
      const response = await request(app)
        .get('/api/performance/benchmarks/api/test?method=GET')
        .expect(200);

      expect(response.body).toHaveProperty('method', 'GET');
    });

    it('should return 404 for endpoint with no metrics', async () => {
      const response = await request(app)
        .get('/api/performance/benchmarks/api/nonexistent')
        .expect(404);

      expect(response.body).toHaveProperty('error');
    });
  });

  describe('GET /api/performance/alerts', () => {
    beforeEach(() => {
      // Add some slow requests to generate alerts
      apiPerformanceMonitoring.trackRequest({
        endpoint: '/api/requests',
        method: 'POST',
        responseTime: 1500,
        statusCode: 200,
        timestamp: new Date(),
      });
    });

    it('should return recent alerts', async () => {
      const response = await request(app)
        .get('/api/performance/alerts')
        .expect(200);

      expect(Array.isArray(response.body)).toBe(true);
      expect(response.body.length).toBeGreaterThan(0);
      expect(response.body[0]).toHaveProperty('type');
      expect(response.body[0]).toHaveProperty('severity');
      expect(response.body[0]).toHaveProperty('endpoint');
    });

    it('should respect limit parameter', async () => {
      const response = await request(app)
        .get('/api/performance/alerts?limit=5')
        .expect(200);

      expect(Array.isArray(response.body)).toBe(true);
      expect(response.body.length).toBeLessThanOrEqual(5);
    });
  });

  describe('GET /api/performance/alerts/:endpoint', () => {
    beforeEach(() => {
      // Add alerts for specific endpoint
      apiPerformanceMonitoring.trackRequest({
        endpoint: '/api/requests',
        method: 'POST',
        responseTime: 1500,
        statusCode: 200,
        timestamp: new Date(),
      });

      apiPerformanceMonitoring.trackRequest({
        endpoint: '/api/donors',
        method: 'GET',
        responseTime: 1500,
        statusCode: 200,
        timestamp: new Date(),
      });
    });

    it('should return alerts for specific endpoint', async () => {
      const response = await request(app)
        .get('/api/performance/alerts/api/requests')
        .expect(200);

      expect(Array.isArray(response.body)).toBe(true);
      response.body.forEach((alert: any) => {
        expect(alert.endpoint).toContain('/api/requests');
      });
    });

    it('should respect limit parameter', async () => {
      const response = await request(app)
        .get('/api/performance/alerts/api/requests?limit=2')
        .expect(200);

      expect(Array.isArray(response.body)).toBe(true);
      expect(response.body.length).toBeLessThanOrEqual(2);
    });
  });

  describe('GET /api/performance/scaling', () => {
    it('should return scaling recommendations', async () => {
      const response = await request(app)
        .get('/api/performance/scaling')
        .expect(200);

      expect(response.body).toHaveProperty('shouldScale');
      expect(response.body).toHaveProperty('reason');
      expect(response.body).toHaveProperty('currentLoad');
      expect(response.body).toHaveProperty('threshold');
      expect(response.body).toHaveProperty('recommendedAction');
    });

    it('should recommend scaling when load is high', async () => {
      // Add high-load metrics
      for (let i = 0; i < 100; i++) {
        apiPerformanceMonitoring.trackRequest({
          endpoint: '/api/test',
          method: 'GET',
          responseTime: 800,
          statusCode: 200,
          timestamp: new Date(),
        });
      }

      const response = await request(app)
        .get('/api/performance/scaling')
        .expect(200);

      expect(response.body.shouldScale).toBe(true);
    });
  });

  describe('GET /api/performance/thresholds', () => {
    it('should return current thresholds and counts', async () => {
      const response = await request(app)
        .get('/api/performance/thresholds')
        .expect(200);

      expect(response.body).toHaveProperty('slowResponseThreshold');
      expect(response.body).toHaveProperty('metricsCount');
      expect(response.body).toHaveProperty('alertsCount');
      expect(response.body.slowResponseThreshold).toBe(500);
      expect(response.body.metricsCount).toBeGreaterThan(0);
    });
  });
});
