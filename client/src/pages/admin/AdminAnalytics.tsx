import React, { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { 
  TrendingUp, 
  BarChart3, 
  PieChart, 
  MapPin, 
  Calendar,
  Download,
  RefreshCw
} from 'lucide-react';
import LoadingSpinner from '../../components/common/LoadingSpinner';
import { useToasts, ToastContainer } from '../../components/common/Toast';

interface DonationPattern {
  bloodGroup: string;
  totalRequests: number;
  fulfilledRequests: number;
  averageResponseTime: number;
}

interface GeographicData {
  city: string;
  state: string;
  requestCount: number;
  coordinates: [number, number];
}

interface PredictiveAnalytics {
  bloodGroup: string;
  predictedShortage: boolean;
  currentSupply: number;
  averageDemand: number;
  riskLevel: 'low' | 'medium' | 'high';
}

interface DonorEngagement {
  totalDonors: number;
  activeDonors: number;
  averageDonationsPerDonor: number;
  retentionRate: number;
}

interface OverallStatistics {
  totalUsers: number;
  totalRequests: number;
  activeRequests: number;
  fulfilledRequests: number;
  successRate: number;
}

const AdminAnalytics: React.FC = () => {
  const { toasts, success: showSuccess, error: showError, removeToast } = useToasts();
  const [patterns, setPatterns] = useState<DonationPattern[]>([]);
  const [geoData, setGeoData] = useState<GeographicData[]>([]);
  const [predictive, setPredictive] = useState<PredictiveAnalytics[]>([]);
  const [engagement, setEngagement] = useState<DonorEngagement | null>(null);
  const [statistics, setStatistics] = useState<OverallStatistics | null>(null);
  const [loading, setLoading] = useState(true);
  const [lastUpdated, setLastUpdated] = useState<Date>(new Date());

  useEffect(() => {
    fetchAnalytics();
    // Auto-refresh every 5 minutes
    const interval = setInterval(fetchAnalytics, 5 * 60 * 1000);
    return () => clearInterval(interval);
  }, []);

  const fetchAnalytics = async () => {
    try {
      setLoading(true);
      const token = localStorage.getItem('accessToken');
      if (!token) throw new Error('No access token found');

      const headers = {
        'Authorization': `Bearer ${token}`,
        'Content-Type': 'application/json',
      };

      const [
        patternsRes,
        geoRes,
        predictiveRes,
        engagementRes,
        statisticsRes,
      ] = await Promise.all([
        fetch('/api/analytics/donation-patterns', { headers }),
        fetch('/api/analytics/geographic-heatmap', { headers }),
        fetch('/api/analytics/predictive-analytics', { headers }),
        fetch('/api/analytics/donor-engagement', { headers }),
        fetch('/api/analytics/statistics', { headers }),
      ]);

      if (!patternsRes.ok || !geoRes.ok || !predictiveRes.ok || !engagementRes.ok || !statisticsRes.ok) {
        throw new Error('Failed to fetch analytics data');
      }

      const [patternsData, geoDataRes, predictiveData, engagementData, statisticsData] = await Promise.all([
        patternsRes.json(),
        geoRes.json(),
        predictiveRes.json(),
        engagementRes.json(),
        statisticsRes.json(),
      ]);

      setPatterns(patternsData);
      setGeoData(geoDataRes);
      setPredictive(predictiveData);
      setEngagement(engagementData);
      setStatistics(statisticsData);
      setLastUpdated(new Date());
    } catch (err) {
      console.error('Error fetching analytics:', err);
      showError('Failed to load analytics data');
    } finally {
      setLoading(false);
    }
  };

  const exportData = async (type: string) => {
    try {
      const token = localStorage.getItem('accessToken');
      if (!token) throw new Error('No access token found');

      // This would typically generate and download a CSV/Excel file
      // For now, we'll just show a success message
      showSuccess(`${type} data export initiated`);
    } catch (err) {
      console.error('Error exporting data:', err);
      showError('Failed to export data');
    }
  };

  const getRiskColor = (riskLevel: string) => {
    switch (riskLevel) {
      case 'high': return 'text-red-600 dark:text-red-400 bg-red-50 dark:bg-red-900/20';
      case 'medium': return 'text-yellow-600 dark:text-yellow-400 bg-yellow-50 dark:bg-yellow-900/20';
      case 'low': return 'text-green-600 dark:text-green-400 bg-green-50 dark:bg-green-900/20';
      default: return 'text-gray-600 dark:text-gray-400 bg-gray-50 dark:bg-gray-900/20';
    }
  };

  if (loading && !patterns.length) {
    return (
      <div className="min-h-screen bg-gray-50 dark:bg-gray-900 flex items-center justify-center">
        <LoadingSpinner />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50 dark:bg-gray-900 p-8">
      <motion.div
        initial={{ opacity: 0, y: -20 }}
        animate={{ opacity: 1, y: 0 }}
        className="max-w-7xl mx-auto"
      >
        {/* Header */}
        <div className="flex justify-between items-center mb-8">
          <div>
            <h1 className="text-3xl font-bold text-gray-900 dark:text-white mb-2">
              Platform Analytics
            </h1>
            <p className="text-gray-600 dark:text-gray-400">
              Comprehensive insights into platform performance and user behavior
            </p>
            <p className="text-sm text-gray-500 dark:text-gray-400 mt-1">
              Last updated: {lastUpdated.toLocaleString()}
            </p>
          </div>
          <div className="flex space-x-3">
            <button
              onClick={fetchAnalytics}
              disabled={loading}
              className="flex items-center px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg transition-colors disabled:opacity-50"
            >
              <RefreshCw className={`h-4 w-4 mr-2 ${loading ? 'animate-spin' : ''}`} />
              Refresh
            </button>
            <button
              onClick={() => exportData('analytics')}
              className="flex items-center px-4 py-2 bg-green-600 hover:bg-green-700 text-white rounded-lg transition-colors"
            >
              <Download className="h-4 w-4 mr-2" />
              Export
            </button>
          </div>
        </div>

        {/* Overall Statistics */}
        {statistics && (
          <div className="grid grid-cols-1 md:grid-cols-5 gap-6 mb-8">
            <motion.div
              initial={{ opacity: 0, scale: 0.9 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ delay: 0.1 }}
              className="bg-white dark:bg-gray-800 p-6 rounded-lg shadow-sm border border-gray-200 dark:border-gray-700"
            >
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm text-gray-500 dark:text-gray-400">Total Users</p>
                  <p className="text-2xl font-bold text-gray-900 dark:text-white">
                    {statistics.totalUsers.toLocaleString()}
                  </p>
                </div>
                <TrendingUp className="h-8 w-8 text-blue-500" />
              </div>
            </motion.div>

            <motion.div
              initial={{ opacity: 0, scale: 0.9 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ delay: 0.2 }}
              className="bg-white dark:bg-gray-800 p-6 rounded-lg shadow-sm border border-gray-200 dark:border-gray-700"
            >
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm text-gray-500 dark:text-gray-400">Total Requests</p>
                  <p className="text-2xl font-bold text-gray-900 dark:text-white">
                    {statistics.totalRequests.toLocaleString()}
                  </p>
                </div>
                <BarChart3 className="h-8 w-8 text-purple-500" />
              </div>
            </motion.div>

            <motion.div
              initial={{ opacity: 0, scale: 0.9 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ delay: 0.3 }}
              className="bg-white dark:bg-gray-800 p-6 rounded-lg shadow-sm border border-gray-200 dark:border-gray-700"
            >
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm text-gray-500 dark:text-gray-400">Active Requests</p>
                  <p className="text-2xl font-bold text-gray-900 dark:text-white">
                    {statistics.activeRequests.toLocaleString()}
                  </p>
                </div>
                <Calendar className="h-8 w-8 text-orange-500" />
              </div>
            </motion.div>

            <motion.div
              initial={{ opacity: 0, scale: 0.9 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ delay: 0.4 }}
              className="bg-white dark:bg-gray-800 p-6 rounded-lg shadow-sm border border-gray-200 dark:border-gray-700"
            >
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm text-gray-500 dark:text-gray-400">Fulfilled</p>
                  <p className="text-2xl font-bold text-gray-900 dark:text-white">
                    {statistics.fulfilledRequests.toLocaleString()}
                  </p>
                </div>
                <PieChart className="h-8 w-8 text-green-500" />
              </div>
            </motion.div>

            <motion.div
              initial={{ opacity: 0, scale: 0.9 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ delay: 0.5 }}
              className="bg-white dark:bg-gray-800 p-6 rounded-lg shadow-sm border border-gray-200 dark:border-gray-700"
            >
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm text-gray-500 dark:text-gray-400">Success Rate</p>
                  <p className="text-2xl font-bold text-gray-900 dark:text-white">
                    {statistics.successRate.toFixed(1)}%
                  </p>
                </div>
                <TrendingUp className="h-8 w-8 text-green-500" />
              </div>
            </motion.div>
          </div>
        )}

        {/* Donor Engagement Metrics */}
        {engagement && (
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.6 }}
            className="bg-white dark:bg-gray-800 p-6 rounded-lg shadow-sm border border-gray-200 dark:border-gray-700 mb-8"
          >
            <h3 className="text-lg font-semibold text-gray-900 dark:text-white mb-4">
              Donor Engagement Metrics
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-4 gap-6">
              <div className="text-center">
                <p className="text-3xl font-bold text-blue-600 dark:text-blue-400">
                  {engagement.totalDonors.toLocaleString()}
                </p>
                <p className="text-sm text-gray-500 dark:text-gray-400">Total Donors</p>
              </div>
              <div className="text-center">
                <p className="text-3xl font-bold text-green-600 dark:text-green-400">
                  {engagement.activeDonors.toLocaleString()}
                </p>
                <p className="text-sm text-gray-500 dark:text-gray-400">Active Donors</p>
              </div>
              <div className="text-center">
                <p className="text-3xl font-bold text-purple-600 dark:text-purple-400">
                  {engagement.averageDonationsPerDonor.toFixed(1)}
                </p>
                <p className="text-sm text-gray-500 dark:text-gray-400">Avg Donations</p>
              </div>
              <div className="text-center">
                <p className="text-3xl font-bold text-orange-600 dark:text-orange-400">
                  {engagement.retentionRate.toFixed(1)}%
                </p>
                <p className="text-sm text-gray-500 dark:text-gray-400">Retention Rate</p>
              </div>
            </div>
          </motion.div>
        )}

        {/* Blood Group Analysis */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 mb-8">
          {/* Donation Patterns */}
          <motion.div
            initial={{ opacity: 0, x: -20 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ delay: 0.7 }}
            className="bg-white dark:bg-gray-800 p-6 rounded-lg shadow-sm border border-gray-200 dark:border-gray-700"
          >
            <h3 className="text-lg font-semibold text-gray-900 dark:text-white mb-4">
              Donation Success by Blood Group
            </h3>
            <div className="space-y-4">
              {patterns.map((pattern) => {
                const successRate = pattern.totalRequests > 0 
                  ? (pattern.fulfilledRequests / pattern.totalRequests) * 100 
                  : 0;
                
                return (
                  <div key={pattern.bloodGroup} className="flex items-center justify-between">
                    <div className="flex items-center space-x-3">
                      <div className="w-12 h-8 bg-red-100 dark:bg-red-900/20 rounded flex items-center justify-center">
                        <span className="text-sm font-bold text-red-600 dark:text-red-400">
                          {pattern.bloodGroup}
                        </span>
                      </div>
                      <div>
                        <p className="text-sm font-medium text-gray-900 dark:text-white">
                          {pattern.fulfilledRequests}/{pattern.totalRequests} fulfilled
                        </p>
                        <p className="text-xs text-gray-500 dark:text-gray-400">
                          {successRate.toFixed(1)}% success rate
                        </p>
                      </div>
                    </div>
                    <div className="w-24 bg-gray-200 dark:bg-gray-700 rounded-full h-2">
                      <div
                        className="bg-green-500 h-2 rounded-full transition-all duration-300"
                        style={{ width: `${successRate}%` }}
                      ></div>
                    </div>
                  </div>
                );
              })}
            </div>
          </motion.div>

          {/* Predictive Analytics */}
          <motion.div
            initial={{ opacity: 0, x: 20 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ delay: 0.8 }}
            className="bg-white dark:bg-gray-800 p-6 rounded-lg shadow-sm border border-gray-200 dark:border-gray-700"
          >
            <h3 className="text-lg font-semibold text-gray-900 dark:text-white mb-4">
              Blood Shortage Risk Analysis
            </h3>
            <div className="space-y-3">
              {predictive.map((pred) => (
                <div
                  key={pred.bloodGroup}
                  className={`p-3 rounded-lg border-l-4 ${
                    pred.riskLevel === 'high'
                      ? 'border-red-500 bg-red-50 dark:bg-red-900/20'
                      : pred.riskLevel === 'medium'
                        ? 'border-yellow-500 bg-yellow-50 dark:bg-yellow-900/20'
                        : 'border-green-500 bg-green-50 dark:bg-green-900/20'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="font-medium text-gray-900 dark:text-white">
                        {pred.bloodGroup}
                      </p>
                      <p className="text-sm text-gray-600 dark:text-gray-400">
                        Supply: {pred.currentSupply} | Demand: {pred.averageDemand.toFixed(1)}/day
                      </p>
                    </div>
                    <span className={`px-2 py-1 text-xs font-semibold rounded-full ${getRiskColor(pred.riskLevel)}`}>
                      {pred.riskLevel.toUpperCase()}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </motion.div>
        </div>

        {/* Geographic Distribution */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.9 }}
          className="bg-white dark:bg-gray-800 p-6 rounded-lg shadow-sm border border-gray-200 dark:border-gray-700"
        >
          <h3 className="text-lg font-semibold text-gray-900 dark:text-white mb-4 flex items-center">
            <MapPin className="h-5 w-5 mr-2" />
            Geographic Distribution of Requests
          </h3>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {geoData.slice(0, 12).map((location) => (
              <div
                key={`${location.city}-${location.state}`}
                className="flex items-center justify-between p-3 bg-gray-50 dark:bg-gray-700 rounded-lg"
              >
                <div>
                  <p className="font-medium text-gray-900 dark:text-white">
                    {location.city}
                  </p>
                  <p className="text-sm text-gray-500 dark:text-gray-400">
                    {location.state}
                  </p>
                </div>
                <div className="text-right">
                  <p className="font-bold text-blue-600 dark:text-blue-400">
                    {location.requestCount}
                  </p>
                  <p className="text-xs text-gray-500 dark:text-gray-400">
                    requests
                  </p>
                </div>
              </div>
            ))}
          </div>
        </motion.div>
      </motion.div>

      <ToastContainer toasts={toasts} onClose={removeToast} />
    </div>
  );
};

export default AdminAnalytics;