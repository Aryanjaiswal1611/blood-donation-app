import React, { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { 
  Users, 
  Activity, 
  AlertTriangle, 
  CheckCircle, 
  Clock, 
  TrendingUp,
  Server,
  Database,
  MessageSquare,
  Heart
} from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import LoadingSpinner from '../../components/common/LoadingSpinner';
import { useToasts, ToastContainer } from '../../components/common/Toast';

interface DashboardStats {
  users: {
    total: number;
    donors: number;
    seekers: number;
    admins: number;
    verified: number;
    active: number;
    newThisMonth: number;
  };
  requests: {
    total: number;
    active: number;
    fulfilled: number;
    cancelled: number;
    emergency: number;
  };
  donations: {
    totalCompleted: number;
    thisMonth: number;
    successRate: number;
  };
  chat: {
    activeRooms: number;
    totalMessages: number;
    averageResponseTime: number;
  };
  system: {
    uptime: number;
    databaseStatus: string;
    lastBackup: Date | null;
  };
}

interface SystemHealth {
  server: {
    uptime: number;
    memory: {
      heapUsed: number;
      heapTotal: number;
      external: number;
    };
    nodeVersion: string;
    platform: string;
  };
  database: {
    status: string;
    collections: number;
    dataSize: number;
    indexSize: number;
  };
  timestamp: Date;
}

const AdminDashboard: React.FC = () => {
  const { user } = useAuth();
  const { toasts, error: showError, removeToast } = useToasts();
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [systemHealth, setSystemHealth] = useState<SystemHealth | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchDashboardData();
    // Refresh data every 30 seconds
    const interval = setInterval(fetchDashboardData, 30000);
    return () => clearInterval(interval);
  }, []);

  const fetchDashboardData = async () => {
    try {
      const token = localStorage.getItem('accessToken');
      if (!token) {
        throw new Error('No access token found');
      }

      const [dashboardRes, healthRes] = await Promise.all([
        fetch('/api/admin/dashboard', {
          headers: {
            'Authorization': `Bearer ${token}`,
            'Content-Type': 'application/json',
          },
        }),
        fetch('/api/admin/system-health', {
          headers: {
            'Authorization': `Bearer ${token}`,
            'Content-Type': 'application/json',
          },
        }),
      ]);

      if (!dashboardRes.ok || !healthRes.ok) {
        throw new Error('Failed to fetch dashboard data');
      }

      const dashboardData = await dashboardRes.json();
      const healthData = await healthRes.json();

      setStats(dashboardData.data);
      setSystemHealth(healthData.data);
    } catch (err) {
      console.error('Error fetching dashboard data:', err);
      showError('Failed to load dashboard data');
    } finally {
      setLoading(false);
    }
  };

  const formatUptime = (seconds: number): string => {
    const days = Math.floor(seconds / 86400);
    const hours = Math.floor((seconds % 86400) / 3600);
    const minutes = Math.floor((seconds % 3600) / 60);
    
    if (days > 0) return `${days}d ${hours}h ${minutes}m`;
    if (hours > 0) return `${hours}h ${minutes}m`;
    return `${minutes}m`;
  };

  const formatBytes = (bytes: number): string => {
    if (bytes === 0) return '0 MB';
    const mb = bytes;
    return `${mb.toFixed(1)} MB`;
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-gray-50 dark:bg-gray-900 flex items-center justify-center">
        <LoadingSpinner />
      </div>
    );
  }

  if (toasts.some(t => t.type === 'error')) {
    return (
      <div className="min-h-screen bg-gray-50 dark:bg-gray-900 p-8">
        <ToastContainer toasts={toasts} onClose={removeToast} />
        <div className="max-w-7xl mx-auto">
          <div className="text-center">
            <AlertTriangle className="mx-auto h-12 w-12 text-red-500 mb-4" />
            <h2 className="text-2xl font-bold text-gray-900 dark:text-white mb-2">
              Dashboard Error
            </h2>
            <p className="text-gray-600 dark:text-gray-400 mb-4">
              Unable to load dashboard data. Please try refreshing the page.
            </p>
            <button
              onClick={fetchDashboardData}
              className="bg-blue-600 hover:bg-blue-700 text-white px-4 py-2 rounded-lg transition-colors"
            >
              Retry
            </button>
          </div>
        </div>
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
        <div className="mb-8">
          <h1 className="text-3xl font-bold text-gray-900 dark:text-white mb-2">
            Admin Dashboard
          </h1>
          <p className="text-gray-600 dark:text-gray-400">
            Welcome back, {user?.firstName}. Here's what's happening on your platform.
          </p>
        </div>

        {stats && (
          <>
            {/* User Statistics */}
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6 mb-8">
              <motion.div
                initial={{ opacity: 0, scale: 0.9 }}
                animate={{ opacity: 1, scale: 1 }}
                transition={{ delay: 0.1 }}
                className="bg-white dark:bg-gray-800 p-6 rounded-lg shadow-sm border border-gray-200 dark:border-gray-700"
              >
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-sm text-gray-500 dark:text-gray-400">Total Users</p>
                    <p className="text-3xl font-bold text-gray-900 dark:text-white">
                      {stats.users.total.toLocaleString()}
                    </p>
                    <p className="text-sm text-green-600 dark:text-green-400">
                      +{stats.users.newThisMonth} this month
                    </p>
                  </div>
                  <Users className="h-12 w-12 text-blue-500" />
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
                    <p className="text-sm text-gray-500 dark:text-gray-400">Active Donors</p>
                    <p className="text-3xl font-bold text-gray-900 dark:text-white">
                      {stats.users.donors.toLocaleString()}
                    </p>
                    <p className="text-sm text-blue-600 dark:text-blue-400">
                      {stats.users.verified} verified
                    </p>
                  </div>
                  <Heart className="h-12 w-12 text-red-500" />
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
                    <p className="text-3xl font-bold text-gray-900 dark:text-white">
                      {stats.requests.active.toLocaleString()}
                    </p>
                    <p className="text-sm text-orange-600 dark:text-orange-400">
                      {stats.requests.emergency} emergency
                    </p>
                  </div>
                  <Activity className="h-12 w-12 text-orange-500" />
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
                    <p className="text-sm text-gray-500 dark:text-gray-400">Success Rate</p>
                    <p className="text-3xl font-bold text-gray-900 dark:text-white">
                      {stats.donations.successRate.toFixed(1)}%
                    </p>
                    <p className="text-sm text-green-600 dark:text-green-400">
                      {stats.donations.thisMonth} this month
                    </p>
                  </div>
                  <TrendingUp className="h-12 w-12 text-green-500" />
                </div>
              </motion.div>
            </div>

            {/* Request and Donation Analytics */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mb-8">
              <motion.div
                initial={{ opacity: 0, x: -20 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ delay: 0.5 }}
                className="bg-white dark:bg-gray-800 p-6 rounded-lg shadow-sm border border-gray-200 dark:border-gray-700"
              >
                <h3 className="text-lg font-semibold text-gray-900 dark:text-white mb-4">
                  Request Status Overview
                </h3>
                <div className="space-y-4">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center">
                      <div className="w-3 h-3 bg-blue-500 rounded-full mr-3"></div>
                      <span className="text-gray-700 dark:text-gray-300">Active</span>
                    </div>
                    <span className="font-semibold text-gray-900 dark:text-white">
                      {stats.requests.active}
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <div className="flex items-center">
                      <div className="w-3 h-3 bg-green-500 rounded-full mr-3"></div>
                      <span className="text-gray-700 dark:text-gray-300">Fulfilled</span>
                    </div>
                    <span className="font-semibold text-gray-900 dark:text-white">
                      {stats.requests.fulfilled}
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <div className="flex items-center">
                      <div className="w-3 h-3 bg-gray-500 rounded-full mr-3"></div>
                      <span className="text-gray-700 dark:text-gray-300">Cancelled</span>
                    </div>
                    <span className="font-semibold text-gray-900 dark:text-white">
                      {stats.requests.cancelled}
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <div className="flex items-center">
                      <div className="w-3 h-3 bg-red-500 rounded-full mr-3"></div>
                      <span className="text-gray-700 dark:text-gray-300">Emergency</span>
                    </div>
                    <span className="font-semibold text-gray-900 dark:text-white">
                      {stats.requests.emergency}
                    </span>
                  </div>
                </div>
              </motion.div>

              <motion.div
                initial={{ opacity: 0, x: 20 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ delay: 0.6 }}
                className="bg-white dark:bg-gray-800 p-6 rounded-lg shadow-sm border border-gray-200 dark:border-gray-700"
              >
                <h3 className="text-lg font-semibold text-gray-900 dark:text-white mb-4">
                  Communication Activity
                </h3>
                <div className="space-y-4">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center">
                      <MessageSquare className="h-5 w-5 text-blue-500 mr-3" />
                      <span className="text-gray-700 dark:text-gray-300">Active Chat Rooms</span>
                    </div>
                    <span className="font-semibold text-gray-900 dark:text-white">
                      {stats.chat.activeRooms}
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <div className="flex items-center">
                      <Activity className="h-5 w-5 text-green-500 mr-3" />
                      <span className="text-gray-700 dark:text-gray-300">Total Messages</span>
                    </div>
                    <span className="font-semibold text-gray-900 dark:text-white">
                      {stats.chat.totalMessages.toLocaleString()}
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <div className="flex items-center">
                      <Clock className="h-5 w-5 text-orange-500 mr-3" />
                      <span className="text-gray-700 dark:text-gray-300">Avg Response Time</span>
                    </div>
                    <span className="font-semibold text-gray-900 dark:text-white">
                      {stats.chat.averageResponseTime || 'N/A'}
                    </span>
                  </div>
                </div>
              </motion.div>
            </div>
          </>
        )}

        {/* System Health Monitoring */}
        {systemHealth && (
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.7 }}
            className="bg-white dark:bg-gray-800 p-6 rounded-lg shadow-sm border border-gray-200 dark:border-gray-700"
          >
            <h3 className="text-lg font-semibold text-gray-900 dark:text-white mb-4 flex items-center">
              <Server className="h-5 w-5 mr-2" />
              System Health Monitoring
            </h3>
            
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
              {/* Server Status */}
              <div className="space-y-2">
                <h4 className="font-medium text-gray-900 dark:text-white">Server Status</h4>
                <div className="space-y-1 text-sm">
                  <div className="flex justify-between">
                    <span className="text-gray-600 dark:text-gray-400">Uptime:</span>
                    <span className="text-gray-900 dark:text-white">
                      {formatUptime(systemHealth.server.uptime)}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-gray-600 dark:text-gray-400">Platform:</span>
                    <span className="text-gray-900 dark:text-white">
                      {systemHealth.server.platform}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-gray-600 dark:text-gray-400">Node.js:</span>
                    <span className="text-gray-900 dark:text-white">
                      {systemHealth.server.nodeVersion}
                    </span>
                  </div>
                </div>
              </div>

              {/* Memory Usage */}
              <div className="space-y-2">
                <h4 className="font-medium text-gray-900 dark:text-white">Memory Usage</h4>
                <div className="space-y-1 text-sm">
                  <div className="flex justify-between">
                    <span className="text-gray-600 dark:text-gray-400">Heap Used:</span>
                    <span className="text-gray-900 dark:text-white">
                      {formatBytes(systemHealth.server.memory.heapUsed)}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-gray-600 dark:text-gray-400">Heap Total:</span>
                    <span className="text-gray-900 dark:text-white">
                      {formatBytes(systemHealth.server.memory.heapTotal)}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-gray-600 dark:text-gray-400">External:</span>
                    <span className="text-gray-900 dark:text-white">
                      {formatBytes(systemHealth.server.memory.external)}
                    </span>
                  </div>
                </div>
              </div>

              {/* Database Status */}
              <div className="space-y-2">
                <h4 className="font-medium text-gray-900 dark:text-white flex items-center">
                  <Database className="h-4 w-4 mr-1" />
                  Database
                </h4>
                <div className="space-y-1 text-sm">
                  <div className="flex justify-between">
                    <span className="text-gray-600 dark:text-gray-400">Status:</span>
                    <span className={`font-medium ${
                      systemHealth.database.status === 'connected' 
                        ? 'text-green-600 dark:text-green-400' 
                        : 'text-red-600 dark:text-red-400'
                    }`}>
                      {systemHealth.database.status}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-gray-600 dark:text-gray-400">Collections:</span>
                    <span className="text-gray-900 dark:text-white">
                      {systemHealth.database.collections}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-gray-600 dark:text-gray-400">Data Size:</span>
                    <span className="text-gray-900 dark:text-white">
                      {formatBytes(systemHealth.database.dataSize)}
                    </span>
                  </div>
                </div>
              </div>

              {/* System Status */}
              <div className="space-y-2">
                <h4 className="font-medium text-gray-900 dark:text-white">System Status</h4>
                <div className="space-y-1 text-sm">
                  <div className="flex items-center">
                    <CheckCircle className="h-4 w-4 text-green-500 mr-2" />
                    <span className="text-gray-900 dark:text-white">All systems operational</span>
                  </div>
                  <div className="text-gray-600 dark:text-gray-400">
                    Last updated: {new Date(systemHealth.timestamp).toLocaleTimeString()}
                  </div>
                </div>
              </div>
            </div>
          </motion.div>
        )}
      </motion.div>
      
      <ToastContainer toasts={toasts} onClose={removeToast} />
    </div>
  );
};

export default AdminDashboard;