import { logger, logInfo, logWarn, logError } from '../config/logger';

interface PerformanceMetric {
  timestamp: Date;
  endpoint: string;
  method: string;
  duration: number;
  statusCode: number;
  userId?: string;
  errorMessage?: string;
}

interface APMMetrics {
  timestamp: Date;
  requests: {
    total: number;
    successful: number;
    failed: number;
    averageResponseTime: number;
    p50: number;
    p95: number;
    p99: number;
  };
  endpoints: {
    [key: string]: {
      count: number;
      averageTime: number;
      errorRate: number;
    };
  };
  errors: {
    total: number;
    byType: { [key: string]: number };
  };
  database: {
    activeConnections: number;
    queryCount: number;
    slowQueries: number;
    averageQueryTime: number;
  };
  cache: {
    hitRate: number;
    missRate: number;
    evictions: number;
  };
}

class APMService {
  private metrics: PerformanceMetric[] = [];
  private readonly MAX_METRICS = 10000;
  private readonly SLOW_QUERY_THRESHOLD = 1000; // 1 second
  private aggregationInterval: NodeJS.Timeout | null = null;

  /**
   * Start APM monitoring
   */
  public startMonitoring(): void {
    if (this.aggregationInterval) {
      logWarn('APM monitoring is already running');
      return;
    }

    logInfo('Starting APM service');

    // Aggregate metrics every 5 minutes
    this.aggregationInterval = setInterval(() => {
      this.aggregateAndLogMetrics();
    }, 5 * 60 * 1000);

    logInfo('APM service started');
  }

  /**
   * Stop APM monitoring
   */
  public stopMonitoring(): void {
    if (this.aggregationInterval) {
      clearInterval(this.aggregationInterval);
      this.aggregationInterval = null;
      logInfo('APM service stopped');
    }
  }

  /**
   * Record a performance metric
   */
  public recordMetric(metric: PerformanceMetric): void {
    this.metrics.push(metric);

    // Keep only recent metrics
    if (this.metrics.length > this.MAX_METRICS) {
      this.metrics = this.metrics.slice(-this.MAX_METRICS);
    }

    // Log slow requests immediately
    if (metric.duration > this.SLOW_QUERY_THRESHOLD) {
      logWarn('Slow request detected', {
        endpoint: metric.endpoint,
        method: metric.method,
        duration: `${metric.duration}ms`,
        statusCode: metric.statusCode,
      });
    }

    // Log errors immediately
    if (metric.statusCode >= 500) {
      logError(new Error(metric.errorMessage || 'Server error'), {
        endpoint: metric.endpoint,
        method: metric.method,
        statusCode: metric.statusCode,
        userId: metric.userId,
      });
    }
  }

  /**
   * Aggregate and log metrics
   */
  private aggregateAndLogMetrics(): void {
    if (this.metrics.length === 0) {
      return;
    }

    const aggregated = this.calculateAggregatedMetrics();
    
    logger.info({
      type: 'apm_metrics',
      ...aggregated,
    });

    // Clear old metrics after aggregation
    this.metrics = [];
  }

  /**
   * Calculate aggregated metrics
   */
  private calculateAggregatedMetrics(): APMMetrics {
    const successful = this.metrics.filter(m => m.statusCode < 400);
    const failed = this.metrics.filter(m => m.statusCode >= 400);
    
    const durations = this.metrics.map(m => m.duration).sort((a, b) => a - b);
    const avgDuration = durations.reduce((sum, d) => sum + d, 0) / durations.length;

    // Calculate percentiles
    const p50 = this.calculatePercentile(durations, 50);
    const p95 = this.calculatePercentile(durations, 95);
    const p99 = this.calculatePercentile(durations, 99);

    // Group by endpoint
    const endpointMetrics: { [key: string]: { count: number; totalTime: number; errors: number } } = {};
    
    this.metrics.forEach(m => {
      const key = `${m.method} ${m.endpoint}`;
      if (!endpointMetrics[key]) {
        endpointMetrics[key] = { count: 0, totalTime: 0, errors: 0 };
      }
      endpointMetrics[key].count++;
      endpointMetrics[key].totalTime += m.duration;
      if (m.statusCode >= 400) {
        endpointMetrics[key].errors++;
      }
    });

    const endpoints: { [key: string]: { count: number; averageTime: number; errorRate: number } } = {};
    Object.entries(endpointMetrics).forEach(([key, data]) => {
      endpoints[key] = {
        count: data.count,
        averageTime: data.totalTime / data.count,
        errorRate: (data.errors / data.count) * 100,
      };
    });

    // Group errors by type
    const errorsByType: { [key: string]: number } = {};
    failed.forEach(m => {
      const errorType = m.errorMessage || `HTTP ${m.statusCode}`;
      errorsByType[errorType] = (errorsByType[errorType] || 0) + 1;
    });

    return {
      timestamp: new Date(),
      requests: {
        total: this.metrics.length,
        successful: successful.length,
        failed: failed.length,
        averageResponseTime: avgDuration,
        p50,
        p95,
        p99,
      },
      endpoints,
      errors: {
        total: failed.length,
        byType: errorsByType,
      },
      database: {
        activeConnections: 0, // Placeholder - would be populated from DB monitoring
        queryCount: 0,
        slowQueries: 0,
        averageQueryTime: 0,
      },
      cache: {
        hitRate: 0, // Placeholder - would be populated from cache monitoring
        missRate: 0,
        evictions: 0,
      },
    };
  }

  /**
   * Calculate percentile
   */
  private calculatePercentile(sortedArray: number[], percentile: number): number {
    if (sortedArray.length === 0) return 0;
    
    const index = Math.ceil((percentile / 100) * sortedArray.length) - 1;
    return sortedArray[Math.max(0, index)];
  }

  /**
   * Get current metrics summary
   */
  public getMetricsSummary(): APMMetrics {
    return this.calculateAggregatedMetrics();
  }

  /**
   * Get endpoint performance
   */
  public getEndpointPerformance(endpoint: string): {
    count: number;
    averageTime: number;
    minTime: number;
    maxTime: number;
    errorRate: number;
  } | null {
    const endpointMetrics = this.metrics.filter(m => m.endpoint === endpoint);
    
    if (endpointMetrics.length === 0) {
      return null;
    }

    const durations = endpointMetrics.map(m => m.duration);
    const errors = endpointMetrics.filter(m => m.statusCode >= 400).length;

    return {
      count: endpointMetrics.length,
      averageTime: durations.reduce((sum, d) => sum + d, 0) / durations.length,
      minTime: Math.min(...durations),
      maxTime: Math.max(...durations),
      errorRate: (errors / endpointMetrics.length) * 100,
    };
  }

  /**
   * Get slow requests
   */
  public getSlowRequests(limit: number = 10): PerformanceMetric[] {
    return [...this.metrics]
      .sort((a, b) => b.duration - a.duration)
      .slice(0, limit);
  }

  /**
   * Get error summary
   */
  public getErrorSummary(): {
    total: number;
    byStatusCode: { [code: number]: number };
    recent: PerformanceMetric[];
  } {
    const errors = this.metrics.filter(m => m.statusCode >= 400);
    
    const byStatusCode: { [code: number]: number } = {};
    errors.forEach(e => {
      byStatusCode[e.statusCode] = (byStatusCode[e.statusCode] || 0) + 1;
    });

    return {
      total: errors.length,
      byStatusCode,
      recent: errors.slice(-10),
    };
  }
}

export const apmService = new APMService();
