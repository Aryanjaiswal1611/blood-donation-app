import express from 'express';
import { authenticate } from '../middleware/auth';
import { cacheService } from '../services/cacheService';
import { redis } from '../config/redis';

const router = express.Router();

/**
 * Get cache statistics and performance metrics
 * Requires authentication
 */
router.get('/stats', authenticate, async (_req, res) => {
  try {
    const overallStats = await cacheService.getStats();
    const namespaceStats: Record<string, any> = {};

    // Get stats for common namespaces
    const namespaces = ['matches', 'donor', 'request', 'session'];
    for (const namespace of namespaces) {
      namespaceStats[namespace] = await cacheService.getStats(namespace);
    }

    res.json({
      success: true,
      data: {
        overall: overallStats,
        byNamespace: namespaceStats,
        redis: {
          connected: redis.getConnectionStatus(),
          healthy: await redis.ping(),
        },
      },
    });
  } catch (error) {
    console.error('Error fetching cache stats:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to fetch cache statistics',
    });
  }
});

/**
 * Clear cache for a specific pattern (admin only)
 */
router.delete('/clear', authenticate, async (req, res) => {
  try {
    const { pattern } = req.body;

    if (!pattern) {
      return res.status(400).json({
        success: false,
        message: 'Pattern is required',
      });
    }

    // Check if user is admin
    const user = req.user as any;
    if (user.role !== 'admin') {
      return res.status(403).json({
        success: false,
        message: 'Admin access required',
      });
    }

    const deletedCount = await cacheService.deletePattern(pattern);

    res.json({
      success: true,
      message: `Cleared ${deletedCount} cache entries matching pattern: ${pattern}`,
      deletedCount,
    });
  } catch (error) {
    console.error('Error clearing cache:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to clear cache',
    });
  }
});

/**
 * Reset cache statistics (admin only)
 */
router.post('/stats/reset', authenticate, async (req, res) => {
  try {
    // Check if user is admin
    const user = req.user as any;
    if (user.role !== 'admin') {
      return res.status(403).json({
        success: false,
        message: 'Admin access required',
      });
    }

    await cacheService.resetStats();

    res.json({
      success: true,
      message: 'Cache statistics reset successfully',
    });
  } catch (error) {
    console.error('Error resetting cache stats:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to reset cache statistics',
    });
  }
});

/**
 * Health check for Redis connection
 */
router.get('/health', async (_req, res) => {
  try {
    const isConnected = redis.getConnectionStatus();
    const canPing = await redis.ping();

    res.json({
      success: true,
      data: {
        connected: isConnected,
        responsive: canPing,
        status: isConnected && canPing ? 'healthy' : 'unhealthy',
      },
    });
  } catch (error) {
    console.error('Error checking cache health:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to check cache health',
    });
  }
});

export default router;
