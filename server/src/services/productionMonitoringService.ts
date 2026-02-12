import os from 'os';
import { logger, logInfo, logWarn, logError } from '../config/logger';
import { database } from '../config/database';
import { redis } from '../config/redis';

interface SystemMetrics {
  timestamp: Date;
  cpu: {
    usage: number;
    loadAverage: number[];
  };
  memory: {
    total: number;
    free: number;
    used: number;
    usagePercent: number;
  };
  uptime: number;
  connections: {
    database: boolean;
    redis: boolean;
  };
}

interface HealthStatus {
  status: 'healthy' | 'degraded' | 'unhealthy';
  timestamp: Date;
  services: {
    api: boolean;
    database: boolean;
    redis: boolean;
  };
  metrics: SystemMetrics;
  issues: string[];
}

class ProductionMonitoringService {
  private monitoringInterval: NodeJS.Timeout | null = null;
  private readonly MONITORING_INTERVAL_MS = 60000; // 1 minute
  private readonly CPU_THRESHOLD = 80; // 80% CPU usage
  private readonly MEMORY_THRESHOLD = 85; // 85% memory usage

  /**
   * Start production monitoring
   */
  public startMonitoring(): void {
    if (this.monitoringInterval) {
      logWarn('Production monitoring is already running');
      return;
    }

    logInfo('Starting production monitoring service');

    // Initial metrics collection
    this.collectMetrics();

    // Set up periodic monitoring
    this.monitoringInterval = setInterval(() => {
      this.collectMetrics();
    }, this.MONITORING_INTERVAL_MS);

    logInfo('Production monitoring service started', {
      interval: `${this.MONITORING_INTERVAL_MS / 1000}s`,
    });
  }

  /**
   * Stop production monitoring
   */
  public stopMonitoring(): void {
    if (this.monitoringInterval) {
      clearInterval(this.monitoringInterval);
      this.monitoringInterval = null;
      logInfo('Production monitoring service stopped');
    }
  }

  /**
   * Collect system metrics
   */
  private async collectMetrics(): Promise<void> {
    try {
      const metrics = this.getSystemMetrics();
      
      // Check for issues
      this.checkCPUUsage(metrics.cpu.usage);
      this.checkMemoryUsage(metrics.memory.usagePercent);
      this.checkConnections(metrics.connections);

      // Log metrics
      logger.info({
        type: 'system_metrics',
        ...metrics,
      });
    } catch (error) {
      logError(error as Error, {
        context: 'metrics_collection',
      });
    }
  }

  /**
   * Get current system metrics
   */
  public getSystemMetrics(): SystemMetrics {
    const totalMemory = os.totalmem();
    const freeMemory = os.freemem();
    const usedMemory = totalMemory - freeMemory;

    return {
      timestamp: new Date(),
      cpu: {
        usage: this.getCPUUsage(),
        loadAverage: os.loadavg(),
      },
      memory: {
        total: totalMemory,
        free: freeMemory,
        used: usedMemory,
        usagePercent: (usedMemory / totalMemory) * 100,
      },
      uptime: process.uptime(),
      connections: {
        database: database.getConnectionStatus(),
        redis: redis.getConnectionStatus(),
      },
    };
  }

  /**
   * Get CPU usage percentage
   */
  private getCPUUsage(): number {
    const cpus = os.cpus();
    let totalIdle = 0;
    let totalTick = 0;

    cpus.forEach((cpu) => {
      for (const type in cpu.times) {
        totalTick += cpu.times[type as keyof typeof cpu.times];
      }
      totalIdle += cpu.times.idle;
    });

    const idle = totalIdle / cpus.length;
    const total = totalTick / cpus.length;
    const usage = 100 - (100 * idle) / total;

    return Math.round(usage * 100) / 100;
  }

  /**
   * Check CPU usage and alert if threshold exceeded
   */
  private checkCPUUsage(usage: number): void {
    if (usage > this.CPU_THRESHOLD) {
      logWarn('High CPU usage detected', {
        usage: `${usage.toFixed(2)}%`,
        threshold: `${this.CPU_THRESHOLD}%`,
      });
    }
  }

  /**
   * Check memory usage and alert if threshold exceeded
   */
  private checkMemoryUsage(usagePercent: number): void {
    if (usagePercent > this.MEMORY_THRESHOLD) {
      logWarn('High memory usage detected', {
        usage: `${usagePercent.toFixed(2)}%`,
        threshold: `${this.MEMORY_THRESHOLD}%`,
      });
    }
  }

  /**
   * Check service connections
   */
  private checkConnections(connections: { database: boolean; redis: boolean }): void {
    if (!connections.database) {
      logError(new Error('Database connection lost'), {
        context: 'connection_check',
      });
    }

    if (!connections.redis) {
      logWarn('Redis connection lost', {
        context: 'connection_check',
      });
    }
  }

  /**
   * Get comprehensive health status
   */
  public async getHealthStatus(): Promise<HealthStatus> {
    const metrics = this.getSystemMetrics();
    const issues: string[] = [];

    // Check for issues
    if (metrics.cpu.usage > this.CPU_THRESHOLD) {
      issues.push(`High CPU usage: ${metrics.cpu.usage.toFixed(2)}%`);
    }

    if (metrics.memory.usagePercent > this.MEMORY_THRESHOLD) {
      issues.push(`High memory usage: ${metrics.memory.usagePercent.toFixed(2)}%`);
    }

    if (!metrics.connections.database) {
      issues.push('Database connection lost');
    }

    if (!metrics.connections.redis) {
      issues.push('Redis connection lost');
    }

    // Determine overall status
    let status: 'healthy' | 'degraded' | 'unhealthy' = 'healthy';
    
    if (!metrics.connections.database) {
      status = 'unhealthy';
    } else if (issues.length > 0) {
      status = 'degraded';
    }

    return {
      status,
      timestamp: new Date(),
      services: {
        api: true, // If we're responding, API is up
        database: metrics.connections.database,
        redis: metrics.connections.redis,
      },
      metrics,
      issues,
    };
  }

  /**
   * Log application startup
   */
  public logStartup(config: Record<string, any>): void {
    logInfo('Application started', {
      environment: config.NODE_ENV,
      port: config.PORT,
      nodeVersion: process.version,
      platform: os.platform(),
      arch: os.arch(),
      hostname: os.hostname(),
      cpus: os.cpus().length,
      totalMemory: `${(os.totalmem() / 1024 / 1024 / 1024).toFixed(2)} GB`,
    });
  }

  /**
   * Log application shutdown
   */
  public logShutdown(reason?: string): void {
    logInfo('Application shutting down', {
      reason: reason || 'Normal shutdown',
      uptime: `${(process.uptime() / 60).toFixed(2)} minutes`,
    });
  }
}

export const productionMonitoringService = new ProductionMonitoringService();
