/**
 * Performance Monitoring API Routes
 * Provides endpoints for accessing performance metrics and alerts
 * Requirements: 9.3 (API performance monitoring)
 */

import express from 'express';
import { authenticate, requireAdmin } from '../middleware/auth';
import { apiPerformanceMonitoring } from '../services/apiPerformanceMonitoringService';

const router = express.Router();

/**
 * Get overall performance summary
 * Admin only
 */
router.get('/summary', authenticate, requireAdmin, (_req, res) => {
  try {
    const summary = apiPerformanceMonitoring.getPerformanceSummary();
    res.json(summary);
  } catch (error) {
    res.status(500).json({ error: 'Failed to fetch performance summary' });
  }
});

/**
 * Get all endpoint benchmarks
 * Admin only
 */
router.get('/benchmarks', authenticate, requireAdmin, (_req, res) => {
  try {
    const benchmarks = apiPerformanceMonitoring.getAllBenchmarks();
    res.json(benchmarks);
  } catch (error) {
    res.status(500).json({ error: 'Failed to fetch benchmarks' });
  }
});

/**
 * Get benchmark for a specific endpoint
 * Admin only
 */
router.get(
  '/benchmarks/:endpoint(*)',
  authenticate,
  requireAdmin,
  (req, res) => {
    try {
      const endpoint = '/' + req.params.endpoint;
      const method = req.query.method as string | undefined;

      const benchmark = apiPerformanceMonitoring.getEndpointBenchmark(
        endpoint,
        method
      );

      if (!benchmark) {
        return res
          .status(404)
          .json({ error: 'No metrics found for this endpoint' });
      }

      res.json(benchmark);
    } catch (error) {
      res.status(500).json({ error: 'Failed to fetch endpoint benchmark' });
    }
  }
);

/**
 * Get recent performance alerts
 * Admin only
 */
router.get('/alerts', authenticate, requireAdmin, (req, res) => {
  try {
    const limit = parseInt(req.query.limit as string) || 50;
    const alerts = apiPerformanceMonitoring.getRecentAlerts(limit);
    res.json(alerts);
  } catch (error) {
    res.status(500).json({ error: 'Failed to fetch alerts' });
  }
});

/**
 * Get alerts for a specific endpoint
 * Admin only
 */
router.get('/alerts/:endpoint(*)', authenticate, requireAdmin, (req, res) => {
  try {
    const endpoint = '/' + req.params.endpoint;
    const limit = parseInt(req.query.limit as string) || 20;

    const alerts = apiPerformanceMonitoring.getEndpointAlerts(endpoint, limit);
    res.json(alerts);
  } catch (error) {
    res.status(500).json({ error: 'Failed to fetch endpoint alerts' });
  }
});

/**
 * Get scaling recommendations
 * Admin only
 */
router.get('/scaling', authenticate, requireAdmin, (_req, res) => {
  try {
    const recommendation = apiPerformanceMonitoring.checkScalingTriggers();
    res.json(recommendation);
  } catch (error) {
    res.status(500).json({ error: 'Failed to check scaling triggers' });
  }
});

/**
 * Get current performance thresholds
 * Admin only
 */
router.get('/thresholds', authenticate, requireAdmin, (_req, res) => {
  try {
    res.json({
      slowResponseThreshold:
        apiPerformanceMonitoring.getSlowResponseThreshold(),
      metricsCount: apiPerformanceMonitoring.getMetricsCount(),
      alertsCount: apiPerformanceMonitoring.getAlertsCount(),
    });
  } catch (error) {
    res.status(500).json({ error: 'Failed to fetch thresholds' });
  }
});

export default router;
