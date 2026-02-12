import express from 'express';
import { authenticate, requireAdmin } from '../middleware/auth';
import { apmService } from '../services/apmService';
import { businessMetricsService } from '../services/businessMetricsService';
import { alertingService } from '../services/alertingService';
import { logAnalysisService } from '../services/logAnalysisService';
import { productionMonitoringService } from '../services/productionMonitoringService';

const router = express.Router();

/**
 * @route   GET /api/monitoring/apm/metrics
 * @desc    Get APM metrics summary
 * @access  Admin
 */
router.get('/apm/metrics', authenticate, requireAdmin, async (req, res) => {
  try {
    const metrics = apmService.getMetricsSummary();
    res.json(metrics);
  } catch (error) {
    res.status(500).json({ error: 'Failed to retrieve APM metrics' });
  }
});

/**
 * @route   GET /api/monitoring/apm/slow-requests
 * @desc    Get slow requests
 * @access  Admin
 */
router.get('/apm/slow-requests', authenticate, requireAdmin, async (req, res) => {
  try {
    const limit = parseInt(req.query.limit as string) || 10;
    const slowRequests = apmService.getSlowRequests(limit);
    res.json(slowRequests);
  } catch (error) {
    res.status(500).json({ error: 'Failed to retrieve slow requests' });
  }
});

/**
 * @route   GET /api/monitoring/apm/errors
 * @desc    Get error summary
 * @access  Admin
 */
router.get('/apm/errors', authenticate, requireAdmin, async (req, res) => {
  try {
    const errorSummary = apmService.getErrorSummary();
    res.json(errorSummary);
  } catch (error) {
    res.status(500).json({ error: 'Failed to retrieve error summary' });
  }
});

/**
 * @route   GET /api/monitoring/business/metrics
 * @desc    Get business metrics
 * @access  Admin
 */
router.get('/business/metrics', authenticate, requireAdmin, async (req, res) => {
  try {
    const metrics = await businessMetricsService.getBusinessMetrics();
    res.json(metrics);
  } catch (error) {
    res.status(500).json({ error: 'Failed to retrieve business metrics' });
  }
});

/**
 * @route   GET /api/monitoring/business/funnel
 * @desc    Get donation funnel metrics
 * @access  Admin
 */
router.get('/business/funnel', authenticate, requireAdmin, async (req, res) => {
  try {
    const days = parseInt(req.query.days as string) || 30;
    const funnel = await businessMetricsService.getDonationFunnel(days);
    res.json(funnel);
  } catch (error) {
    res.status(500).json({ error: 'Failed to retrieve donation funnel' });
  }
});

/**
 * @route   GET /api/monitoring/business/blood-demand
 * @desc    Get blood type demand analysis
 * @access  Admin
 */
router.get('/business/blood-demand', authenticate, requireAdmin, async (req, res) => {
  try {
    const demand = await businessMetricsService.getBloodTypeDemand();
    res.json(demand);
  } catch (error) {
    res.status(500).json({ error: 'Failed to retrieve blood demand' });
  }
});

/**
 * @route   GET /api/monitoring/business/donor-engagement
 * @desc    Get donor engagement metrics
 * @access  Admin
 */
router.get('/business/donor-engagement', authenticate, requireAdmin, async (req, res) => {
  try {
    const engagement = await businessMetricsService.getDonorEngagement();
    res.json(engagement);
  } catch (error) {
    res.status(500).json({ error: 'Failed to retrieve donor engagement' });
  }
});

/**
 * @route   GET /api/monitoring/alerts
 * @desc    Get active alerts
 * @access  Admin
 */
router.get('/alerts', authenticate, requireAdmin, async (req, res) => {
  try {
    const { severity, category } = req.query;
    const alerts = alertingService.getActiveAlerts({
      severity: severity as any,
      category: category as any,
    });
    res.json(alerts);
  } catch (error) {
    res.status(500).json({ error: 'Failed to retrieve alerts' });
  }
});

/**
 * @route   GET /api/monitoring/alerts/history
 * @desc    Get alert history
 * @access  Admin
 */
router.get('/alerts/history', authenticate, requireAdmin, async (req, res) => {
  try {
    const limit = parseInt(req.query.limit as string) || 100;
    const history = alertingService.getAlertHistory(limit);
    res.json(history);
  } catch (error) {
    res.status(500).json({ error: 'Failed to retrieve alert history' });
  }
});

/**
 * @route   GET /api/monitoring/alerts/statistics
 * @desc    Get alert statistics
 * @access  Admin
 */
router.get('/alerts/statistics', authenticate, requireAdmin, async (req, res) => {
  try {
    const statistics = alertingService.getAlertStatistics();
    res.json(statistics);
  } catch (error) {
    res.status(500).json({ error: 'Failed to retrieve alert statistics' });
  }
});

/**
 * @route   POST /api/monitoring/alerts/:id/resolve
 * @desc    Resolve an alert
 * @access  Admin
 */
router.post('/alerts/:id/resolve', authenticate, requireAdmin, async (req, res) => {
  try {
    const { id } = req.params;
    const resolved = alertingService.resolveAlert(id);
    
    if (resolved) {
      res.json({ message: 'Alert resolved successfully' });
    } else {
      res.status(404).json({ error: 'Alert not found' });
    }
  } catch (error) {
    res.status(500).json({ error: 'Failed to resolve alert' });
  }
});

/**
 * @route   GET /api/monitoring/logs/analyze
 * @desc    Analyze logs for a specific date
 * @access  Admin
 */
router.get('/logs/analyze', authenticate, requireAdmin, async (req, res) => {
  try {
    const { date } = req.query;
    const analysis = await logAnalysisService.analyzeLogs(date as string);
    res.json(analysis);
  } catch (error) {
    res.status(500).json({ error: 'Failed to analyze logs' });
  }
});

/**
 * @route   GET /api/monitoring/logs/search
 * @desc    Search logs
 * @access  Admin
 */
router.get('/logs/search', authenticate, requireAdmin, async (req, res) => {
  try {
    const { query, level, startDate, endDate, page, pageSize } = req.query;
    
    const results = await logAnalysisService.searchLogs(query as string, {
      level: level as string,
      startDate: startDate as string,
      endDate: endDate as string,
      page: page ? parseInt(page as string) : undefined,
      pageSize: pageSize ? parseInt(pageSize as string) : undefined,
    });
    
    res.json(results);
  } catch (error) {
    res.status(500).json({ error: 'Failed to search logs' });
  }
});

/**
 * @route   GET /api/monitoring/logs/errors
 * @desc    Get error summary
 * @access  Admin
 */
router.get('/logs/errors', authenticate, requireAdmin, async (req, res) => {
  try {
    const days = parseInt(req.query.days as string) || 7;
    const errorSummary = await logAnalysisService.getErrorSummary(days);
    res.json(errorSummary);
  } catch (error) {
    res.status(500).json({ error: 'Failed to retrieve error summary' });
  }
});

/**
 * @route   GET /api/monitoring/logs/performance
 * @desc    Get performance insights
 * @access  Admin
 */
router.get('/logs/performance', authenticate, requireAdmin, async (req, res) => {
  try {
    const { date } = req.query;
    const insights = await logAnalysisService.getPerformanceInsights(date as string);
    res.json(insights);
  } catch (error) {
    res.status(500).json({ error: 'Failed to retrieve performance insights' });
  }
});

/**
 * @route   GET /api/monitoring/logs/security
 * @desc    Get security insights
 * @access  Admin
 */
router.get('/logs/security', authenticate, requireAdmin, async (req, res) => {
  try {
    const days = parseInt(req.query.days as string) || 7;
    const insights = await logAnalysisService.getSecurityInsights(days);
    res.json(insights);
  } catch (error) {
    res.status(500).json({ error: 'Failed to retrieve security insights' });
  }
});

/**
 * @route   GET /api/monitoring/system/metrics
 * @desc    Get system metrics
 * @access  Admin
 */
router.get('/system/metrics', authenticate, requireAdmin, async (req, res) => {
  try {
    const metrics = productionMonitoringService.getSystemMetrics();
    res.json(metrics);
  } catch (error) {
    res.status(500).json({ error: 'Failed to retrieve system metrics' });
  }
});

/**
 * @route   GET /api/monitoring/system/health
 * @desc    Get comprehensive health status
 * @access  Admin
 */
router.get('/system/health', authenticate, requireAdmin, async (req, res) => {
  try {
    const health = await productionMonitoringService.getHealthStatus();
    res.json(health);
  } catch (error) {
    res.status(500).json({ error: 'Failed to retrieve health status' });
  }
});

/**
 * @route   GET /api/monitoring/dashboard
 * @desc    Get comprehensive monitoring dashboard data
 * @access  Admin
 */
router.get('/dashboard', authenticate, requireAdmin, async (req, res) => {
  try {
    const [
      apmMetrics,
      businessMetrics,
      alerts,
      alertStats,
      systemHealth,
      errorSummary,
    ] = await Promise.all([
      apmService.getMetricsSummary(),
      businessMetricsService.getBusinessMetrics(),
      alertingService.getActiveAlerts(),
      alertingService.getAlertStatistics(),
      productionMonitoringService.getHealthStatus(),
      logAnalysisService.getErrorSummary(7),
    ]);

    res.json({
      apm: apmMetrics,
      business: businessMetrics,
      alerts: {
        active: alerts,
        statistics: alertStats,
      },
      system: systemHealth,
      errors: errorSummary,
      timestamp: new Date(),
    });
  } catch (error) {
    res.status(500).json({ error: 'Failed to retrieve dashboard data' });
  }
});

export default router;
