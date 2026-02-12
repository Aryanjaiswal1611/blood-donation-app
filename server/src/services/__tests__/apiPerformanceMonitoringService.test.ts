/**
 * Unit tests for API Performance Monitoring Service
 * Tests response time tracking, alerting, and scaling triggers
 */

import { apiPerformanceMonitoring } from '../apiPerformanceMonitoringService';
import type { PerformanceMetric } from '../apiPerformanceMonitoringService';

describe('API Performance Monitoring Service', () => {
  beforeEach(() => {
    // Clear metrics and alerts before each test
    apiPerformanceMonitoring.clearMetrics();
    apiPerformanceMonitoring.clearAlerts();
    apiPerformanceMonitoring.setSlowResponseThreshold(500);
    apiPerformanceMonitoring.setCriticalResponseThreshold(1000);
  });

  describe('trackRequest', () => {
    it('should track a single API request', () => {
      const metric: PerformanceMetric = {
        endpoint: '/api/test',
        method: 'GET',
        responseTime: 100,
        statusCode: 200,
        timestamp: new Date(),
      };

      apiPerformanceMonitoring.trackRequest(metric);

      expect(apiPerformanceMonitoring.getMetricsCount()).toBe(1);
    });

    it('should track multiple API requests', () => {
      for (let i = 0; i < 10; i++) {
        apiPerformanceMonitoring.trackRequest({
          endpoint: '/api/test',
          method: 'GET',
          responseTime: 100 + i * 10,
          statusCode: 200,
          timestamp: new Date(),
        });
      }

      expect(apiPerformanceMonitoring.getMetricsCount()).toBe(10);
    });

    it('should maintain max metrics size', () => {
      // Track more than max size (10000)
      for (let i = 0; i < 10100; i++) {
        apiPerformanceMonitoring.trackRequest({
          endpoint: '/api/test',
          method: 'GET',
          responseTime: 100,
          statusCode: 200,
          timestamp: new Date(),
        });
      }

      expect(apiPerformanceMonitoring.getMetricsCount()).toBe(10000);
    });
  });

  describe('Performance Alerts', () => {
    it('should create warning alert for slow response on critical endpoint', () => {
      apiPerformanceMonitoring.trackRequest({
        endpoint: '/api/requests',
        method: 'POST',
        responseTime: 600, // Above 500ms threshold
        statusCode: 200,
        timestamp: new Date(),
      });

      const alerts = apiPerformanceMonitoring.getRecentAlerts(10);
      expect(alerts.length).toBeGreaterThan(0);
      expect(alerts[0].type).toBe('slow_response');
      expect(alerts[0].severity).toBe('warning');
    });

    it('should create critical alert for very slow response', () => {
      apiPerformanceMonitoring.trackRequest({
        endpoint: '/api/test',
        method: 'GET',
        responseTime: 1500, // Above 1000ms critical threshold
        statusCode: 200,
        timestamp: new Date(),
      });

      const alerts = apiPerformanceMonitoring.getRecentAlerts(10);
      expect(alerts.length).toBeGreaterThan(0);
      expect(alerts[0].type).toBe('slow_response');
      expect(alerts[0].severity).toBe('critical');
    });

    it('should create critical alert for server errors', () => {
      apiPerformanceMonitoring.trackRequest({
        endpoint: '/api/test',
        method: 'GET',
        responseTime: 100,
        statusCode: 500,
        timestamp: new Date(),
      });

      const alerts = apiPerformanceMonitoring.getRecentAlerts(10);
      expect(alerts.length).toBeGreaterThan(0);
      expect(alerts[0].type).toBe('high_error_rate');
      expect(alerts[0].severity).toBe('critical');
    });

    it('should not create alert for fast responses', () => {
      apiPerformanceMonitoring.trackRequest({
        endpoint: '/api/test',
        method: 'GET',
        responseTime: 50,
        statusCode: 200,
        timestamp: new Date(),
      });

      const alerts = apiPerformanceMonitoring.getRecentAlerts(10);
      expect(alerts.length).toBe(0);
    });

    it('should get alerts for specific endpoint', () => {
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

      const requestAlerts = apiPerformanceMonitoring.getEndpointAlerts('/api/requests');
      expect(requestAlerts.length).toBeGreaterThan(0);
      expect(requestAlerts[0].endpoint).toContain('/api/requests');
    });
  });

  describe('Endpoint Benchmarks', () => {
    beforeEach(() => {
      // Add sample metrics
      const responseTimes = [100, 150, 200, 250, 300, 350, 400, 450, 500, 550];
      responseTimes.forEach((time) => {
        apiPerformanceMonitoring.trackRequest({
          endpoint: '/api/test',
          method: 'GET',
          responseTime: time,
          statusCode: 200,
          timestamp: new Date(),
        });
      });
    });

    it('should calculate endpoint benchmark correctly', () => {
      const benchmark = apiPerformanceMonitoring.getEndpointBenchmark('/api/test', 'GET');

      expect(benchmark).not.toBeNull();
      expect(benchmark!.endpoint).toBe('/api/test');
      expect(benchmark!.method).toBe('GET');
      expect(benchmark!.totalRequests).toBe(10);
      expect(benchmark!.avgResponseTime).toBe(325);
      expect(benchmark!.minResponseTime).toBe(100);
      expect(benchmark!.maxResponseTime).toBe(550);
    });

    it('should calculate percentiles correctly', () => {
      const benchmark = apiPerformanceMonitoring.getEndpointBenchmark('/api/test', 'GET');

      expect(benchmark).not.toBeNull();
      expect(benchmark!.p50).toBeGreaterThan(0);
      expect(benchmark!.p95).toBeGreaterThan(benchmark!.p50);
      expect(benchmark!.p99).toBeGreaterThanOrEqual(benchmark!.p95);
    });

    it('should calculate error rate correctly', () => {
      // Add some error responses
      apiPerformanceMonitoring.trackRequest({
        endpoint: '/api/test',
        method: 'GET',
        responseTime: 100,
        statusCode: 400,
        timestamp: new Date(),
      });

      apiPerformanceMonitoring.trackRequest({
        endpoint: '/api/test',
        method: 'GET',
        responseTime: 100,
        statusCode: 500,
        timestamp: new Date(),
      });

      const benchmark = apiPerformanceMonitoring.getEndpointBenchmark('/api/test', 'GET');

      expect(benchmark).not.toBeNull();
      expect(benchmark!.errorRate).toBeGreaterThan(0);
      expect(benchmark!.errorRate).toBe(2 / 12); // 2 errors out of 12 total requests
    });

    it('should return null for endpoint with no metrics', () => {
      const benchmark = apiPerformanceMonitoring.getEndpointBenchmark('/api/nonexistent');

      expect(benchmark).toBeNull();
    });

    it('should get all benchmarks', () => {
      // Add metrics for another endpoint
      apiPerformanceMonitoring.trackRequest({
        endpoint: '/api/other',
        method: 'POST',
        responseTime: 200,
        statusCode: 200,
        timestamp: new Date(),
      });

      const benchmarks = apiPerformanceMonitoring.getAllBenchmarks();

      expect(benchmarks.length).toBeGreaterThanOrEqual(2);
      expect(benchmarks.some((b) => b.endpoint === '/api/test')).toBe(true);
      expect(benchmarks.some((b) => b.endpoint === '/api/other')).toBe(true);
    });
  });

  describe('Scaling Triggers', () => {
    it('should recommend scaling when average response time is high', () => {
      // Add metrics with high response times
      for (let i = 0; i < 100; i++) {
        apiPerformanceMonitoring.trackRequest({
          endpoint: '/api/test',
          method: 'GET',
          responseTime: 800, // Above threshold
          statusCode: 200,
          timestamp: new Date(),
        });
      }

      const recommendation = apiPerformanceMonitoring.checkScalingTriggers();

      expect(recommendation.shouldScale).toBe(true);
      expect(recommendation.reason).toContain('response time');
    });

    it('should recommend scaling when error rate is high', () => {
      // Add metrics with high error rate
      for (let i = 0; i < 100; i++) {
        apiPerformanceMonitoring.trackRequest({
          endpoint: '/api/test',
          method: 'GET',
          responseTime: 100,
          statusCode: i < 10 ? 500 : 200, // 10% error rate
          timestamp: new Date(),
        });
      }

      const recommendation = apiPerformanceMonitoring.checkScalingTriggers();

      expect(recommendation.shouldScale).toBe(true);
      expect(recommendation.reason).toContain('error rate');
    });

    it('should recommend scaling for slow critical endpoints', () => {
      // Add metrics for critical endpoint with slow responses
      for (let i = 0; i < 100; i++) {
        apiPerformanceMonitoring.trackRequest({
          endpoint: '/api/requests',
          method: 'POST',
          responseTime: 600, // Above threshold
          statusCode: 200,
          timestamp: new Date(),
        });
      }

      const recommendation = apiPerformanceMonitoring.checkScalingTriggers();

      expect(recommendation.shouldScale).toBe(true);
      expect(recommendation.reason).toContain('Critical endpoints');
    });

    it('should not recommend scaling when performance is good', () => {
      // Add metrics with good performance
      for (let i = 0; i < 100; i++) {
        apiPerformanceMonitoring.trackRequest({
          endpoint: '/api/test',
          method: 'GET',
          responseTime: 100,
          statusCode: 200,
          timestamp: new Date(),
        });
      }

      const recommendation = apiPerformanceMonitoring.checkScalingTriggers();

      expect(recommendation.shouldScale).toBe(false);
      expect(recommendation.reason).toContain('acceptable limits');
    });

    it('should handle insufficient data gracefully', () => {
      const recommendation = apiPerformanceMonitoring.checkScalingTriggers();

      expect(recommendation.shouldScale).toBe(false);
      expect(recommendation.reason).toContain('Insufficient data');
    });
  });

  describe('Performance Summary', () => {
    beforeEach(() => {
      // Add diverse metrics
      for (let i = 0; i < 50; i++) {
        apiPerformanceMonitoring.trackRequest({
          endpoint: i < 10 ? '/api/requests' : '/api/test', // Use critical endpoint for slow requests
          method: 'GET',
          responseTime: i < 10 ? 600 : 200, // 10 slow requests on critical endpoint
          statusCode: i < 5 ? 500 : 200, // 5 errors
          timestamp: new Date(),
        });
      }
    });

    it('should provide comprehensive performance summary', () => {
      const summary = apiPerformanceMonitoring.getPerformanceSummary();

      expect(summary.totalRequests).toBe(50);
      expect(summary.avgResponseTime).toBeGreaterThan(0);
      expect(summary.errorRate).toBeGreaterThan(0);
      expect(summary.slowRequestCount).toBe(10);
      expect(summary).toHaveProperty('scalingRecommendation');
    });

    it('should count alerts correctly in summary', () => {
      const summary = apiPerformanceMonitoring.getPerformanceSummary();

      expect(summary.criticalAlertCount).toBeGreaterThan(0);
      expect(summary.warningAlertCount).toBeGreaterThan(0);
    });
  });

  describe('Threshold Management', () => {
    it('should allow setting slow response threshold', () => {
      apiPerformanceMonitoring.setSlowResponseThreshold(300);
      expect(apiPerformanceMonitoring.getSlowResponseThreshold()).toBe(300);
    });

    it('should allow setting critical response threshold', () => {
      apiPerformanceMonitoring.setCriticalResponseThreshold(800);
      
      // Track a request that would be critical with new threshold
      apiPerformanceMonitoring.trackRequest({
        endpoint: '/api/test',
        method: 'GET',
        responseTime: 900,
        statusCode: 200,
        timestamp: new Date(),
      });

      const alerts = apiPerformanceMonitoring.getRecentAlerts(10);
      expect(alerts.length).toBeGreaterThan(0);
      expect(alerts[0].severity).toBe('critical');
    });
  });

  describe('Metrics and Alerts Management', () => {
    it('should clear metrics', () => {
      apiPerformanceMonitoring.trackRequest({
        endpoint: '/api/test',
        method: 'GET',
        responseTime: 100,
        statusCode: 200,
        timestamp: new Date(),
      });

      expect(apiPerformanceMonitoring.getMetricsCount()).toBeGreaterThan(0);

      apiPerformanceMonitoring.clearMetrics();

      expect(apiPerformanceMonitoring.getMetricsCount()).toBe(0);
    });

    it('should clear alerts', () => {
      apiPerformanceMonitoring.trackRequest({
        endpoint: '/api/test',
        method: 'GET',
        responseTime: 1500,
        statusCode: 200,
        timestamp: new Date(),
      });

      expect(apiPerformanceMonitoring.getAlertsCount()).toBeGreaterThan(0);

      apiPerformanceMonitoring.clearAlerts();

      expect(apiPerformanceMonitoring.getAlertsCount()).toBe(0);
    });
  });
});
