import { apmService } from '../apmService';

describe('APM Service', () => {
  beforeEach(() => {
    // Clear metrics before each test
    (apmService as any).metrics = [];
  });

  describe('recordMetric', () => {
    it('should record a performance metric', () => {
      const metric = {
        timestamp: new Date(),
        endpoint: '/api/test',
        method: 'GET',
        duration: 150,
        statusCode: 200,
      };

      apmService.recordMetric(metric);
      const summary = apmService.getMetricsSummary();

      expect(summary.requests.total).toBe(1);
      expect(summary.requests.successful).toBe(1);
      expect(summary.requests.failed).toBe(0);
    });

    it('should track slow requests', () => {
      const slowMetric = {
        timestamp: new Date(),
        endpoint: '/api/slow',
        method: 'GET',
        duration: 2500,
        statusCode: 200,
      };

      apmService.recordMetric(slowMetric);
      const slowRequests = apmService.getSlowRequests();

      expect(slowRequests.length).toBeGreaterThan(0);
      expect(slowRequests[0].duration).toBe(2500);
    });

    it('should track errors', () => {
      const errorMetric = {
        timestamp: new Date(),
        endpoint: '/api/error',
        method: 'POST',
        duration: 100,
        statusCode: 500,
        errorMessage: 'Internal server error',
      };

      apmService.recordMetric(errorMetric);
      const errorSummary = apmService.getErrorSummary();

      expect(errorSummary.total).toBe(1);
      expect(errorSummary.byStatusCode[500]).toBe(1);
    });

    it('should limit stored metrics', () => {
      const maxMetrics = 10000;
      
      // Add more than max metrics
      for (let i = 0; i < maxMetrics + 100; i++) {
        apmService.recordMetric({
          timestamp: new Date(),
          endpoint: '/api/test',
          method: 'GET',
          duration: 100,
          statusCode: 200,
        });
      }

      const metrics = (apmService as any).metrics;
      expect(metrics.length).toBeLessThanOrEqual(maxMetrics);
    });
  });

  describe('getMetricsSummary', () => {
    it('should calculate correct percentiles', () => {
      // Add metrics with known durations
      const durations = [100, 200, 300, 400, 500, 600, 700, 800, 900, 1000];
      
      durations.forEach(duration => {
        apmService.recordMetric({
          timestamp: new Date(),
          endpoint: '/api/test',
          method: 'GET',
          duration,
          statusCode: 200,
        });
      });

      const summary = apmService.getMetricsSummary();

      expect(summary.requests.p50).toBeGreaterThan(0);
      expect(summary.requests.p95).toBeGreaterThan(summary.requests.p50);
      expect(summary.requests.p99).toBeGreaterThanOrEqual(summary.requests.p95);
    });

    it('should group metrics by endpoint', () => {
      apmService.recordMetric({
        timestamp: new Date(),
        endpoint: '/api/users',
        method: 'GET',
        duration: 100,
        statusCode: 200,
      });

      apmService.recordMetric({
        timestamp: new Date(),
        endpoint: '/api/users',
        method: 'GET',
        duration: 150,
        statusCode: 200,
      });

      const summary = apmService.getMetricsSummary();
      const endpoint = summary.endpoints['GET /api/users'];

      expect(endpoint).toBeDefined();
      expect(endpoint.count).toBe(2);
      expect(endpoint.averageTime).toBe(125);
    });

    it('should calculate error rates', () => {
      // Add successful requests
      for (let i = 0; i < 8; i++) {
        apmService.recordMetric({
          timestamp: new Date(),
          endpoint: '/api/test',
          method: 'GET',
          duration: 100,
          statusCode: 200,
        });
      }

      // Add failed requests
      for (let i = 0; i < 2; i++) {
        apmService.recordMetric({
          timestamp: new Date(),
          endpoint: '/api/test',
          method: 'GET',
          duration: 100,
          statusCode: 500,
        });
      }

      const summary = apmService.getMetricsSummary();
      const endpoint = summary.endpoints['GET /api/test'];

      expect(endpoint.errorRate).toBe(20); // 2/10 = 20%
    });
  });

  describe('getEndpointPerformance', () => {
    it('should return performance data for specific endpoint', () => {
      const endpoint = '/api/specific';
      
      apmService.recordMetric({
        timestamp: new Date(),
        endpoint,
        method: 'GET',
        duration: 100,
        statusCode: 200,
      });

      apmService.recordMetric({
        timestamp: new Date(),
        endpoint,
        method: 'GET',
        duration: 200,
        statusCode: 200,
      });

      const performance = apmService.getEndpointPerformance(endpoint);

      expect(performance).toBeDefined();
      expect(performance!.count).toBe(2);
      expect(performance!.averageTime).toBe(150);
      expect(performance!.minTime).toBe(100);
      expect(performance!.maxTime).toBe(200);
    });

    it('should return null for non-existent endpoint', () => {
      const performance = apmService.getEndpointPerformance('/api/nonexistent');
      expect(performance).toBeNull();
    });
  });

  describe('monitoring lifecycle', () => {
    it('should start and stop monitoring', () => {
      apmService.startMonitoring();
      expect((apmService as any).aggregationInterval).toBeDefined();

      apmService.stopMonitoring();
      expect((apmService as any).aggregationInterval).toBeNull();
    });

    it('should not start monitoring twice', () => {
      apmService.startMonitoring();
      const firstInterval = (apmService as any).aggregationInterval;
      
      apmService.startMonitoring();
      const secondInterval = (apmService as any).aggregationInterval;

      expect(firstInterval).toBe(secondInterval);
      
      apmService.stopMonitoring();
    });
  });
});
