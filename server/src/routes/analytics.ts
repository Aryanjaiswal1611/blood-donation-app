import express from 'express';
import analyticsService from '../services/analyticsService';
import { authenticate } from '../middleware/auth';

const router = express.Router();

// Get donation patterns analysis
router.get('/donation-patterns', authenticate, async (req, res) => {
  try {
    const patterns = await analyticsService.getDonationPatterns();
    res.json(patterns);
  } catch (error) {
    res.status(500).json({ error: 'Failed to fetch donation patterns' });
  }
});

// Get geographic heat map data
router.get('/geographic-heatmap', authenticate, async (req, res) => {
  try {
    const heatmap = await analyticsService.getGeographicHeatMap();
    res.json(heatmap);
  } catch (error) {
    res.status(500).json({ error: 'Failed to fetch geographic data' });
  }
});

// Get predictive analytics for blood shortages
router.get('/predictive-analytics', authenticate, async (req, res) => {
  try {
    const analytics = await analyticsService.getPredictiveAnalytics();
    res.json(analytics);
  } catch (error) {
    res.status(500).json({ error: 'Failed to fetch predictive analytics' });
  }
});

// Get donor engagement metrics
router.get('/donor-engagement', authenticate, async (req, res) => {
  try {
    const engagement = await analyticsService.getDonorEngagementMetrics();
    res.json(engagement);
  } catch (error) {
    res.status(500).json({ error: 'Failed to fetch donor engagement metrics' });
  }
});

// Get overall statistics
router.get('/statistics', authenticate, async (req, res) => {
  try {
    const stats = await analyticsService.getOverallStatistics();
    res.json(stats);
  } catch (error) {
    res.status(500).json({ error: 'Failed to fetch statistics' });
  }
});

export default router;
