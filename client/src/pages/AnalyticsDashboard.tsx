import React, { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import axios from 'axios';

interface DonationPattern {
  bloodGroup: string;
  totalRequests: number;
  fulfilledRequests: number;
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

const AnalyticsDashboard: React.FC = () => {
  const [patterns, setPatterns] = useState<DonationPattern[]>([]);
  const [predictive, setPredictive] = useState<PredictiveAnalytics[]>([]);
  const [engagement, setEngagement] = useState<DonorEngagement | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchAnalytics = async () => {
      try {
        const [patternsRes, predictiveRes, engagementRes] = await Promise.all([
          axios.get('/api/analytics/donation-patterns'),
          axios.get('/api/analytics/predictive-analytics'),
          axios.get('/api/analytics/donor-engagement'),
        ]);

        setPatterns(patternsRes.data);
        setPredictive(predictiveRes.data);
        setEngagement(engagementRes.data);
      } catch (error) {
        console.error('Failed to fetch analytics:', error);
      } finally {
        setLoading(false);
      }
    };

    fetchAnalytics();
  }, []);

  if (loading) {
    return <div className="p-8 text-center">Loading analytics...</div>;
  }

  return (
    <div className="min-h-screen bg-gray-50 dark:bg-gray-900 p-8">
      <motion.div
        initial={{ opacity: 0, y: -20 }}
        animate={{ opacity: 1, y: 0 }}
        className="max-w-7xl mx-auto"
      >
        <h1 className="text-3xl font-bold mb-8 text-gray-900 dark:text-white">
          Analytics Dashboard
        </h1>

        {/* Donor Engagement Metrics */}
        {engagement && (
          <div className="grid grid-cols-1 md:grid-cols-4 gap-4 mb-8">
            <div className="bg-white dark:bg-gray-800 p-6 rounded-lg shadow">
              <h3 className="text-sm text-gray-500 dark:text-gray-400">
                Total Donors
              </h3>
              <p className="text-3xl font-bold text-gray-900 dark:text-white">
                {engagement.totalDonors}
              </p>
            </div>
            <div className="bg-white dark:bg-gray-800 p-6 rounded-lg shadow">
              <h3 className="text-sm text-gray-500 dark:text-gray-400">
                Active Donors
              </h3>
              <p className="text-3xl font-bold text-green-600">
                {engagement.activeDonors}
              </p>
            </div>
            <div className="bg-white dark:bg-gray-800 p-6 rounded-lg shadow">
              <h3 className="text-sm text-gray-500 dark:text-gray-400">
                Avg Donations
              </h3>
              <p className="text-3xl font-bold text-blue-600">
                {engagement.averageDonationsPerDonor.toFixed(1)}
              </p>
            </div>
            <div className="bg-white dark:bg-gray-800 p-6 rounded-lg shadow">
              <h3 className="text-sm text-gray-500 dark:text-gray-400">
                Retention Rate
              </h3>
              <p className="text-3xl font-bold text-purple-600">
                {engagement.retentionRate.toFixed(1)}%
              </p>
            </div>
          </div>
        )}

        {/* Donation Patterns */}
        <div className="bg-white dark:bg-gray-800 p-6 rounded-lg shadow mb-8">
          <h2 className="text-xl font-semibold mb-4 text-gray-900 dark:text-white">
            Donation Patterns by Blood Group
          </h2>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            {patterns.map(pattern => (
              <div
                key={pattern.bloodGroup}
                className="border dark:border-gray-700 p-4 rounded"
              >
                <h3 className="text-lg font-bold text-gray-900 dark:text-white">
                  {pattern.bloodGroup}
                </h3>
                <p className="text-sm text-gray-600 dark:text-gray-400">
                  Total: {pattern.totalRequests}
                </p>
                <p className="text-sm text-gray-600 dark:text-gray-400">
                  Fulfilled: {pattern.fulfilledRequests}
                </p>
                <p className="text-sm font-semibold text-green-600">
                  {pattern.totalRequests > 0
                    ? (
                        (pattern.fulfilledRequests / pattern.totalRequests) *
                        100
                      ).toFixed(1)
                    : 0}
                  % Success
                </p>
              </div>
            ))}
          </div>
        </div>

        {/* Predictive Analytics */}
        <div className="bg-white dark:bg-gray-800 p-6 rounded-lg shadow">
          <h2 className="text-xl font-semibold mb-4 text-gray-900 dark:text-white">
            Predictive Blood Shortage Analysis
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
            {predictive.map(pred => (
              <div
                key={pred.bloodGroup}
                className={`border-2 p-4 rounded ${
                  pred.riskLevel === 'high'
                    ? 'border-red-500 bg-red-50 dark:bg-red-900/20'
                    : pred.riskLevel === 'medium'
                      ? 'border-yellow-500 bg-yellow-50 dark:bg-yellow-900/20'
                      : 'border-green-500 bg-green-50 dark:bg-green-900/20'
                }`}
              >
                <h3 className="text-lg font-bold text-gray-900 dark:text-white">
                  {pred.bloodGroup}
                </h3>
                <p className="text-sm text-gray-600 dark:text-gray-400">
                  Supply: {pred.currentSupply}
                </p>
                <p className="text-sm text-gray-600 dark:text-gray-400">
                  Avg Demand: {pred.averageDemand.toFixed(1)}/day
                </p>
                <p
                  className={`text-sm font-semibold ${
                    pred.riskLevel === 'high'
                      ? 'text-red-600'
                      : pred.riskLevel === 'medium'
                        ? 'text-yellow-600'
                        : 'text-green-600'
                  }`}
                >
                  Risk: {pred.riskLevel.toUpperCase()}
                </p>
              </div>
            ))}
          </div>
        </div>
      </motion.div>
    </div>
  );
};

export default AnalyticsDashboard;
