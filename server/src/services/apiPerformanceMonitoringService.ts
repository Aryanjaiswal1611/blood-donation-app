/**
 * API Performance Monitoring Service
 * Tracks response times, creates performance benchmarks, and triggers alerts
 * Requirements: 9.3 (API performance monitoring and optimization)
 */

export interface PerformanceMetric {
  endpoint: string;
  method: string;
  responseTime: number;
  statusCode: number;
  timestamp: Date;
  userId?: string;
}

export interface EndpointBenchmark {
  endpoint: string;
  method: string;
  avgResponseTime: number;
  p50: number;
  p95: number;
  p99: number;
  maxResponseTime: number;
  minResponseTime: number;
  totalRequests: number;
  errorRate: number;
}

export interface PerformanceAlert {
  type: 'slow_response' | 'high_error_rate' | 'threshold_exceeded';
  endpoint: string;
  message: string;
  severity: 'warning' | 'critical';
  timestamp: Date;
  metrics: any;
}

export interface ScalingRecommendation {
  shouldScale: boolean;
  reason: string;
  currentLoad: number;
  threshold: number;
  recommendedAction: string;
}

class APIPerformanceMonitoringService {
  private metrics: PerformanceMetric[] = [];
  private maxMetricsSize: number = 10000; // Keep last 10k metrics in memory
  private slowResponseThreshold: number = 500; // 500ms per requirement 9.3
  private criticalResponseThreshold: number = 1000; // 1000ms for critical alerts
  private highErrorRateThreshold: number = 0.05; // 5% error rate
  private alerts: PerformanceAlert[] = [];
  private maxAlertsSize: number = 1000;

  // Critical endpoints that require strict monitoring
  private criticalEndpoints: Set<string> = new Set([
    '/api/requests',
    '/api/donors/search',
    '/api/chat/rooms',
    '/api/notifications',
    '/api/auth/login',
    '/api/auth/register',
  ]);

  /**
   * Track a single API request performance
   */
  trackRequest(metric: PerformanceMetric): void {
    this.metrics.push(metric);

    // Maintain max size by removing oldest metrics
    if (this.metrics.length > this.maxMetricsSize) {
      this.metrics.shift();
    }

    // Check for performance issues and create alerts
    this.checkPerformanceThresholds(metric);
  }

  /**
   * Check if a request exceeds performance thresholds
   */
  private checkPerformanceThresholds(metric: PerformanceMetric): void {
    const endpointKey = `${metric.method} ${metric.endpoint}`;
    const isCritical = this.criticalEndpoints.has(metric.endpoint);

    // Check for slow responses
    if (metric.responseTime > this.criticalResponseThreshold) {
      this.createAlert({
        type: 'slow_response',
        endpoint: endpointKey,
        message: `Critical slow response: ${metric.responseTime}ms (threshold: ${this.criticalResponseThreshold}ms)`,
        severity: 'critical',
        timestamp: new Date(),
        metrics: {
          responseTime: metric.responseTime,
          statusCode: metric.statusCode,
        },
      });
    } else if (metric.responseTime > this.slowResponseThreshold && isCritical) {
      this.createAlert({
        type: 'slow_response',
        endpoint: endpointKey,
        message: `Slow response on critical endpoint: ${metric.responseTime}ms (threshold: ${this.slowResponseThreshold}ms)`,
        severity: 'warning',
        timestamp: new Date(),
        metrics: {
          responseTime: metric.responseTime,
          statusCode: metric.statusCode,
        },
      });
    }

    // Check for error responses
    if (metric.statusCode >= 500) {
      this.createAlert({
        type: 'high_error_rate',
        endpoint: endpointKey,
        message: `Server error detected: ${metric.statusCode}`,
        severity: 'critical',
        timestamp: new Date(),
        metrics: {
          statusCode: metric.statusCode,
          responseTime: metric.responseTime,
        },
      });
    }
  }

  /**
   * Create and store a performance alert
   */
  private createAlert(alert: PerformanceAlert): void {
    this.alerts.push(alert);

    // Maintain max size
    if (this.alerts.length > this.maxAlertsSize) {
      this.alerts.shift();
    }

    // Log alert for external monitoring systems
    if (alert.severity === 'critical') {
      console.error(`[CRITICAL ALERT] ${alert.message}`, alert.metrics);
    } else {
      console.warn(`[WARNING] ${alert.message}`, alert.metrics);
    }
  }

  /**
   * Get performance benchmarks for a specific endpoint
   */
  getEndpointBenchmark(
    endpoint: string,
    method?: string
  ): EndpointBenchmark | null {
    const filteredMetrics = this.metrics.filter(
      m => m.endpoint === endpoint && (!method || m.method === method)
    );

    if (filteredMetrics.length === 0) {
      return null;
    }

    const responseTimes = filteredMetrics
      .map(m => m.responseTime)
      .sort((a, b) => a - b);
    const errorCount = filteredMetrics.filter(m => m.statusCode >= 400).length;

    return {
      endpoint,
      method: method || 'ALL',
      avgResponseTime: this.calculateAverage(responseTimes),
      p50: this.calculatePercentile(responseTimes, 50),
      p95: this.calculatePercentile(responseTimes, 95),
      p99: this.calculatePercentile(responseTimes, 99),
      maxResponseTime: Math.max(...responseTimes),
      minResponseTime: Math.min(...responseTimes),
      totalRequests: filteredMetrics.length,
      errorRate: errorCount / filteredMetrics.length,
    };
  }

  /**
   * Get benchmarks for all monitored endpoints
   */
  getAllBenchmarks(): EndpointBenchmark[] {
    const endpointMap = new Map<string, PerformanceMetric[]>();

    // Group metrics by endpoint and method
    this.metrics.forEach(metric => {
      const key = `${metric.method} ${metric.endpoint}`;
      if (!endpointMap.has(key)) {
        endpointMap.set(key, []);
      }
      endpointMap.get(key)!.push(metric);
    });

    // Calculate benchmarks for each endpoint
    const benchmarks: EndpointBenchmark[] = [];
    endpointMap.forEach((metrics, key) => {
      const [method, ...endpointParts] = key.split(' ');
      const endpoint = endpointParts.join(' ');

      const responseTimes = metrics
        .map(m => m.responseTime)
        .sort((a, b) => a - b);
      const errorCount = metrics.filter(m => m.statusCode >= 400).length;

      benchmarks.push({
        endpoint,
        method,
        avgResponseTime: this.calculateAverage(responseTimes),
        p50: this.calculatePercentile(responseTimes, 50),
        p95: this.calculatePercentile(responseTimes, 95),
        p99: this.calculatePercentile(responseTimes, 99),
        maxResponseTime: Math.max(...responseTimes),
        minResponseTime: Math.min(...responseTimes),
        totalRequests: metrics.length,
        errorRate: errorCount / metrics.length,
      });
    });

    return benchmarks.sort((a, b) => b.totalRequests - a.totalRequests);
  }

  /**
   * Get recent performance alerts
   */
  getRecentAlerts(limit: number = 50): PerformanceAlert[] {
    return this.alerts.slice(-limit).reverse();
  }

  /**
   * Get alerts for a specific endpoint
   */
  getEndpointAlerts(endpoint: string, limit: number = 20): PerformanceAlert[] {
    return this.alerts
      .filter(alert => alert.endpoint.includes(endpoint))
      .slice(-limit)
      .reverse();
  }

  /**
   * Check if automatic scaling is needed
   */
  checkScalingTriggers(): ScalingRecommendation {
    const recentMetrics = this.getRecentMetrics(100);

    if (recentMetrics.length === 0) {
      return {
        shouldScale: false,
        reason: 'Insufficient data for scaling decision',
        currentLoad: 0,
        threshold: 0,
        recommendedAction: 'Continue monitoring',
      };
    }

    // Calculate average response time for recent requests
    const avgResponseTime = this.calculateAverage(
      recentMetrics.map(m => m.responseTime)
    );

    // Calculate error rate
    const errorCount = recentMetrics.filter(m => m.statusCode >= 500).length;
    const errorRate = errorCount / recentMetrics.length;

    // Check if scaling is needed based on response time
    if (avgResponseTime > this.slowResponseThreshold * 1.5) {
      return {
        shouldScale: true,
        reason: 'Average response time exceeds threshold by 50%',
        currentLoad: avgResponseTime,
        threshold: this.slowResponseThreshold,
        recommendedAction: 'Scale up: Add more server instances',
      };
    }

    // Check if scaling is needed based on error rate
    if (errorRate > this.highErrorRateThreshold) {
      return {
        shouldScale: true,
        reason: `High error rate detected: ${(errorRate * 100).toFixed(2)}%`,
        currentLoad: errorRate,
        threshold: this.highErrorRateThreshold,
        recommendedAction: 'Investigate errors and consider scaling',
      };
    }

    // Check for sustained high load on critical endpoints
    const criticalEndpointMetrics = recentMetrics.filter(m =>
      this.criticalEndpoints.has(m.endpoint)
    );

    if (criticalEndpointMetrics.length > 0) {
      const criticalAvgTime = this.calculateAverage(
        criticalEndpointMetrics.map(m => m.responseTime)
      );

      if (criticalAvgTime > this.slowResponseThreshold) {
        return {
          shouldScale: true,
          reason: 'Critical endpoints experiencing high response times',
          currentLoad: criticalAvgTime,
          threshold: this.slowResponseThreshold,
          recommendedAction: 'Scale up: Prioritize critical endpoint capacity',
        };
      }
    }

    return {
      shouldScale: false,
      reason: 'System performance within acceptable limits',
      currentLoad: avgResponseTime,
      threshold: this.slowResponseThreshold,
      recommendedAction: 'Continue monitoring',
    };
  }

  /**
   * Get recent metrics
   */
  private getRecentMetrics(count: number): PerformanceMetric[] {
    return this.metrics.slice(-count);
  }

  /**
   * Calculate average of an array of numbers
   */
  private calculateAverage(numbers: number[]): number {
    if (numbers.length === 0) return 0;
    return numbers.reduce((sum, num) => sum + num, 0) / numbers.length;
  }

  /**
   * Calculate percentile value
   */
  private calculatePercentile(
    sortedNumbers: number[],
    percentile: number
  ): number {
    if (sortedNumbers.length === 0) return 0;
    const index = Math.ceil((percentile / 100) * sortedNumbers.length) - 1;
    return sortedNumbers[Math.max(0, index)];
  }

  /**
   * Get overall system performance summary
   */
  getPerformanceSummary(): {
    totalRequests: number;
    avgResponseTime: number;
    errorRate: number;
    slowRequestCount: number;
    criticalAlertCount: number;
    warningAlertCount: number;
    scalingRecommendation: ScalingRecommendation;
  } {
    const totalRequests = this.metrics.length;
    const responseTimes = this.metrics.map(m => m.responseTime);
    const errorCount = this.metrics.filter(m => m.statusCode >= 400).length;
    const slowRequestCount = this.metrics.filter(
      m => m.responseTime > this.slowResponseThreshold
    ).length;

    const criticalAlertCount = this.alerts.filter(
      a => a.severity === 'critical'
    ).length;
    const warningAlertCount = this.alerts.filter(
      a => a.severity === 'warning'
    ).length;

    return {
      totalRequests,
      avgResponseTime: this.calculateAverage(responseTimes),
      errorRate: totalRequests > 0 ? errorCount / totalRequests : 0,
      slowRequestCount,
      criticalAlertCount,
      warningAlertCount,
      scalingRecommendation: this.checkScalingTriggers(),
    };
  }

  /**
   * Clear all metrics (useful for testing)
   */
  clearMetrics(): void {
    this.metrics = [];
  }

  /**
   * Clear all alerts (useful for testing)
   */
  clearAlerts(): void {
    this.alerts = [];
  }

  /**
   * Set slow response threshold
   */
  setSlowResponseThreshold(threshold: number): void {
    this.slowResponseThreshold = threshold;
  }

  /**
   * Get slow response threshold
   */
  getSlowResponseThreshold(): number {
    return this.slowResponseThreshold;
  }

  /**
   * Set critical response threshold
   */
  setCriticalResponseThreshold(threshold: number): void {
    this.criticalResponseThreshold = threshold;
  }

  /**
   * Get metrics count
   */
  getMetricsCount(): number {
    return this.metrics.length;
  }

  /**
   * Get alerts count
   */
  getAlertsCount(): number {
    return this.alerts.length;
  }
}

// Export singleton instance
export const apiPerformanceMonitoring = new APIPerformanceMonitoringService();
