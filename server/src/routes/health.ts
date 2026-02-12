/**
 * Health Check Routes
 * Provides comprehensive health monitoring endpoints
 * Requirements: 15.3 (System monitoring and health checks)
 */

import { Router, Request, Response } from 'express';
import { healthCheckService } from '../services/healthCheckService';
import { autoRecoveryService } from '../services/autoRecoveryService';
import { circuitBreakerManager } from '../services/circuitBreakerService';
import { productionMonitoringService } from '../services/productionMonitoringService';
import { asyncHandler } from '../middleware/errorHandler';
import { authenticate, requireAdmin } from '../middleware/auth';

const router = Router();

/**
 * GET /api/health
 * Basic health check endpoint with production monitoring
 */
router.get(
  '/',
  asyncHandler(async (req: Request, res: Response) => {
    const socketService = (req.app as any).socketService;
    const health = await healthCheckService.performHealthCheck(socketService);
    const monitoring = await productionMonitoringService.getHealthStatus();

    const statusCode = health.status === 'healthy' && monitoring.status === 'healthy'
      ? 200
      : health.status === 'unhealthy' || monitoring.status === 'unhealthy'
      ? 503
      : 200;

    res.status(statusCode).json({
      status: health.status === 'unhealthy' || monitoring.status === 'unhealthy' ? 'unhealthy' : health.status,
      timestamp: health.timestamp,
      uptime: health.uptime,
      services: health.services.map(s => ({
        name: s.name,
        status: s.status,
        responseTime: s.responseTime,
        message: s.message,
      })),
      monitoring: {
        status: monitoring.status,
        cpu: monitoring.metrics.cpu.usage,
        memory: monitoring.metrics.memory.usagePercent,
        issues: monitoring.issues,
      },
    });
  })
);

/**
 * GET /api/health/detailed
 * Detailed health check with all metrics and production monitoring
 */
router.get(
  '/detailed',
  authenticate,
  requireAdmin,
  asyncHandler(async (req: Request, res: Response) => {
    const socketService = (req.app as any).socketService;
    const health = await healthCheckService.performHealthCheck(socketService);
    const monitoring = await productionMonitoringService.getHealthStatus();

    res.json({
      status: health.status,
      timestamp: health.timestamp,
      uptime: health.uptime,
      services: health.services,
      metrics: health.metrics,
      monitoring: {
        status: monitoring.status,
        metrics: monitoring.metrics,
        issues: monitoring.issues,
      },
    });
  })
);

/**
 * GET /api/health/services/:serviceName
 * Get health status for a specific service
 */
router.get(
  '/services/:serviceName',
  authenticate,
  requireAdmin,
  asyncHandler(async (req: Request, res: Response) => {
    const { serviceName } = req.params;
    const serviceHealth = healthCheckService.getServiceStatus(serviceName);

    if (!serviceHealth) {
      return res.status(404).json({
        error: 'Service not found',
        serviceName,
      });
    }

    res.json(serviceHealth);
  })
);

/**
 * GET /api/health/dashboard
 * System status dashboard with comprehensive metrics
 */
router.get(
  '/dashboard',
  authenticate,
  requireAdmin,
  asyncHandler(async (req: Request, res: Response) => {
    const socketService = (req.app as any).socketService;
    
    // Get system health
    const systemHealth = await healthCheckService.performHealthCheck(socketService);
    
    // Get recovery history and circuit breaker stats
    const recoveryHistory = autoRecoveryService.getRecoveryHistory(20);
    const circuitBreakerStats = circuitBreakerManager.getAllStats();
    
    // Basic database and performance data
    const dbHealth = {
      overallHealth: systemHealth.services.find(s => s.name === 'database')?.status || 'unknown',
      connectionStatus: systemHealth.services.find(s => s.name === 'database')?.status || 'unknown',
      collections: [],
      slowQueries: [],
    };
    
    const performanceSummary = {
      totalRequests: 0,
      avgResponseTime: 0,
      errorRate: 0,
      slowRequestCount: 0,
      criticalAlertCount: 0,
      warningAlertCount: 0,
    };

    res.json({
      system: {
        status: systemHealth.status,
        uptime: systemHealth.uptime,
        timestamp: systemHealth.timestamp,
        metrics: systemHealth.metrics,
      },
      services: systemHealth.services,
      database: {
        health: dbHealth.overallHealth,
        connectionStatus: dbHealth.connectionStatus,
        collections: dbHealth.collections,
        slowQueries: dbHealth.slowQueries,
      },
      performance: {
        totalRequests: performanceSummary.totalRequests,
        avgResponseTime: performanceSummary.avgResponseTime,
        errorRate: performanceSummary.errorRate,
        slowRequestCount: performanceSummary.slowRequestCount,
        criticalAlertCount: performanceSummary.criticalAlertCount,
        warningAlertCount: performanceSummary.warningAlertCount,
      },
      recovery: {
        recentActions: recoveryHistory,
        isMonitoring: autoRecoveryService['isMonitoring'],
      },
      circuitBreakers: circuitBreakerStats,
    });
  })
);

/**
 * POST /api/health/recovery/:serviceName
 * Trigger manual recovery for a service
 */
router.post(
  '/recovery/:serviceName',
  authenticate,
  requireAdmin,
  asyncHandler(async (req: Request, res: Response) => {
    const { serviceName } = req.params;

    const action = await autoRecoveryService.triggerManualRecovery(serviceName);

    res.json({
      message: action.success
        ? `Successfully recovered ${serviceName}`
        : `Failed to recover ${serviceName}`,
      action,
    });
  })
);

/**
 * GET /api/health/recovery/history
 * Get recovery action history
 */
router.get(
  '/recovery/history',
  authenticate,
  requireAdmin,
  asyncHandler(async (req: Request, res: Response) => {
    const limit = parseInt(req.query.limit as string) || 50;
    const history = autoRecoveryService.getRecoveryHistory(limit);

    res.json({
      history,
      total: history.length,
    });
  })
);

/**
 * GET /api/health/liveness
 * Kubernetes liveness probe endpoint
 */
router.get('/liveness', (_req: Request, res: Response) => {
  // Simple check - is the process running?
  res.status(200).json({ status: 'alive' });
});

/**
 * GET /api/health/readiness
 * Kubernetes readiness probe endpoint
 */
router.get(
  '/readiness',
  asyncHandler(async (req: Request, res: Response) => {
    const socketService = (req.app as any).socketService;
    const health = await healthCheckService.performHealthCheck(socketService);

    // Ready if not unhealthy
    if (health.status === 'unhealthy') {
      return res.status(503).json({
        status: 'not ready',
        reason: 'One or more critical services are unhealthy',
      });
    }

    res.status(200).json({ status: 'ready' });
  })
);

/**
 * GET /api/health/circuit-breakers
 * Get all circuit breaker statuses
 */
router.get(
  '/circuit-breakers',
  authenticate,
  requireAdmin,
  asyncHandler(async (_req: Request, res: Response) => {
    const stats = circuitBreakerManager.getAllStats();
    const serviceNames = circuitBreakerManager.getServiceNames();

    res.json({
      services: serviceNames,
      stats,
      summary: {
        total: serviceNames.length,
        open: Object.values(stats).filter(s => s.state === 'OPEN').length,
        halfOpen: Object.values(stats).filter(s => s.state === 'HALF_OPEN').length,
        closed: Object.values(stats).filter(s => s.state === 'CLOSED').length,
      },
    });
  })
);

/**
 * GET /api/health/circuit-breakers/:serviceName
 * Get circuit breaker status for a specific service
 */
router.get(
  '/circuit-breakers/:serviceName',
  authenticate,
  requireAdmin,
  asyncHandler(async (req: Request, res: Response) => {
    const { serviceName } = req.params;
    const stats = circuitBreakerManager.getStats(serviceName);

    if (!stats) {
      return res.status(404).json({
        error: 'Circuit breaker not found',
        serviceName,
      });
    }

    res.json({
      serviceName,
      ...stats,
    });
  })
);

/**
 * POST /api/health/circuit-breakers/:serviceName/reset
 * Reset a specific circuit breaker
 */
router.post(
  '/circuit-breakers/:serviceName/reset',
  authenticate,
  requireAdmin,
  asyncHandler(async (req: Request, res: Response) => {
    const { serviceName } = req.params;
    
    circuitBreakerManager.reset(serviceName);

    res.json({
      message: `Circuit breaker for ${serviceName} has been reset`,
      serviceName,
    });
  })
);

/**
 * POST /api/health/circuit-breakers/reset-all
 * Reset all circuit breakers
 */
router.post(
  '/circuit-breakers/reset-all',
  authenticate,
  requireAdmin,
  asyncHandler(async (_req: Request, res: Response) => {
    circuitBreakerManager.resetAll();

    res.json({
      message: 'All circuit breakers have been reset',
    });
  })
);

export default router;
