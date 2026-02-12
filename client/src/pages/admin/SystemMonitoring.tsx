import React, { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import {
  Server,
  Database,
  Activity,
  AlertTriangle,
  CheckCircle,
  XCircle,
  RefreshCw,
  Clock,
  Zap,
  TrendingUp,
  AlertCircle,
} from 'lucide-react';
import LoadingSpinner from '../../components/common/LoadingSpinner';
import { useToasts, ToastContainer } from '../../components/common/Toast';

interface ServiceHealth {
  name: string;
  status: 'healthy' | 'degraded' | 'unhealthy';
  responseTime?: number;
  lastCheck: Date;
  message?: string;
  details?: Record<string, any>;
}

interface SystemMetrics {
  memory: {
    used: number;
    total: number;
    percentage: number;
  };
  cpu: {
    usage: number;
  };
}

interface SystemHealth {
  status: 'healthy' | 'degraded' | 'unhealthy';
  uptime: number;
  timestamp: Date;
  services: ServiceHealth[];
  metrics: SystemMetrics;
}

interface CircuitBreakerStats {
  state: 'CLOSED' | 'OPEN' | 'HALF_OPEN';
  failures: number;
  successes: number;
  lastFailureTime?: Date;
  lastSuccessTime?: Date;
  totalRequests: number;
  totalFailures: number;
  totalSuccesses: number;
}

interface RecoveryAction {
  serviceName: string;
  action: string;
  timestamp: Date;
  success: boolean;
  message: string;
}

interface DashboardData {
  system: {
    status: string;
    uptime: number;
    timestamp: Date;
    metrics: SystemMetrics;
  };
  services: ServiceHealth[];
  database: {
    health: string;
    connectionStatus: string;
    collections: any[];
    slowQueries: any[];
  };
  performance: {
    totalRequests: number;
    avgResponseTime: number;
    errorRate: number;
    slowRequestCount: number;
    criticalAlertCount: number;
    warningAlertCount: number;
  };
  recovery: {
    recentActions: RecoveryAction[];
    isMonitoring: boolean;
  };
  circuitBreakers: Record<string, CircuitBreakerStats>;
}

const SystemMonitoring: React.FC = () => {
  const { toasts, success: showSuccess, error: showError, removeToast } = useToasts();
  const [dashboardData, setDashboardData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  useEffect(() => {
    fetchDashboardData();
    // Auto-refresh every 30 seconds
    const interval = setInterval(fetchDashboardData, 30000);
    return () => clearInterval(interval);
  }, []);

  const fetchDashboardData = async (showRefreshMessage = false) => {
    try {
      if (showRefreshMessage) setRefreshing(true);
      
      const token = localStorage.getItem('accessToken');
      if (!token) {
        throw new Error('No access token found');
      }

      const response = await fetch('/api/health/dashboard', {
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
      });

      if (!response.ok) {
        throw new Error('Failed to fetch dashboard data');
      }

      const data = await response.json();
      setDashboardData(data);
      
      if (showRefreshMessage) {
        showSuccess('Dashboard data refreshed');
      }
    } catch (err) {
      console.error('Error fetching dashboard data:', err);
      showError('Failed to load dashboard data');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  const handleManualRecovery = async (serviceName: string) => {
    try {
      const token = localStorage.getItem('accessToken');
      const response = await fetch(`/api/health/recovery/${serviceName}`, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
      });

      if (!response.ok) {
        throw new Error('Recovery failed');
      }

      const result = await response.json();
      
      if (result.action.success) {
        showSuccess(`Successfully recovered ${serviceName}`);
      } else {
        showError(`Failed to recover ${serviceName}: ${result.action.message}`);
      }

      // Refresh dashboard data
      await fetchDashboardData();
    } catch (err) {
      console.error('Error triggering recovery:', err);
      showError('Failed to trigger recovery');
    }
  };

  const handleResetCircuitBreaker = async (serviceName: string) => {
    try {
      const token = localStorage.getItem('accessToken');
      const response = await fetch(`/api/health/circuit-breakers/${serviceName}/reset`, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
      });

      if (!response.ok) {
        throw new Error('Reset failed');
      }

      showSuccess(`Circuit breaker for ${serviceName} has been reset`);
      await fetchDashboardData();
    } catch (err) {
      console.error('Error resetting circuit breaker:', err);
      showError('Failed to reset circuit breaker');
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
    const mb = bytes / (1024 * 1024);
    return `${mb.toFixed(1)} MB`;
  };

  const getStatusIcon = (status: string) => {
    switch (status) {
      case 'healthy':
        return <CheckCircle className="h-5 w-5 text-green-500" />;
      case 'degraded':
        return <AlertTriangle className="h-5 w-5 text-yellow-500" />;
      case 'unhealthy':
        return <XCircle className="h-5 w-5 text-red-500" />;
      default:
        return <AlertCircle className="h-5 w-5 text-gray-500" />;
    }
  };

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'healthy':
      case 'CLOSED':
        return 'text-green-600 dark:text-green-400';
      case 'degraded':
      case 'HALF_OPEN':
        return 'text-yellow-600 dark:text-yellow-400';
      case 'unhealthy':
      case 'OPEN':
        return 'text-red-600 dark:text-red-400';
      default:
        return 'text-gray-600 dark:text-gray-400';
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-gray-50 dark:bg-gray-900 flex items-center justify-center">
        <LoadingSpinner />
      </div>
    );
  }

  if (!dashboardData) {
    return (
      <div className="min-h-screen bg-gray-50 dark:bg-gray-900 p-8">
        <div className="max-w-7xl mx-auto text-center">
          <AlertTriangle className="mx-auto h-12 w-12 text-red-500 mb-4" />
          <h2 className="text-2xl font-bold text-gray-900 dark:text-white mb-2">
            Unable to Load System Monitoring
          </h2>
          <p className="text-gray-600 dark:text-gray-400 mb-4">
            Failed to fetch system health data. Please try again.
          </p>
          <button
            onClick={() => fetchDashboardData(true)}
            className="bg-blue-600 hover:bg-blue-700 text-white px-4 py-2 rounded-lg transition-colors"
          >
            Retry
          </button>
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
        <div className="mb-8 flex items-center justify-between">
          <div>
            <h1 className="text-3xl font-bold text-gray-900 dark:text-white mb-2 flex items-center">
              <Server className="h-8 w-8 mr-3" />
              System Monitoring
            </h1>
            <p className="text-gray-600 dark:text-gray-400">
              Real-time system health and performance monitoring
            </p>
          </div>
          <button
            onClick={() => fetchDashboardData(true)}
            disabled={refreshing}
            className="flex items-center gap-2 bg-blue-600 hover:bg-blue-700 disabled:bg-blue-400 text-white px-4 py-2 rounded-lg transition-colors"
          >
            <RefreshCw className={`h-4 w-4 ${refreshing ? 'animate-spin' : ''}`} />
            Refresh
          </button>
        </div>

        {/* Overall System Status */}
        <motion.div
          initial={{ opacity: 0, scale: 0.95 }}
          animate={{ opacity: 1, scale: 1 }}
          className="bg-white dark:bg-gray-800 p-6 rounded-lg shadow-sm border border-gray-200 dark:border-gray-700 mb-6"
        >
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-4">
              {getStatusIcon(dashboardData.system.status)}
              <div>
                <h2 className="text-2xl font-bold text-gray-900 dark:text-white capitalize">
                  System {dashboardData.system.status}
                </h2>
                <p className="text-sm text-gray-600 dark:text-gray-400">
                  Uptime: {formatUptime(dashboardData.system.uptime)}
                </p>
              </div>
            </div>
            <div className="text-right">
              <p className="text-sm text-gray-600 dark:text-gray-400">Last Updated</p>
              <p className="text-sm font-medium text-gray-900 dark:text-white">
                {new Date(dashboardData.system.timestamp).toLocaleTimeString()}
              </p>
            </div>
          </div>
        </motion.div>

        {/* System Metrics */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-6">
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.1 }}
            className="bg-white dark:bg-gray-800 p-6 rounded-lg shadow-sm border border-gray-200 dark:border-gray-700"
          >
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-semibold text-gray-900 dark:text-white">Memory Usage</h3>
              <Activity className="h-5 w-5 text-blue-500" />
            </div>
            <div className="space-y-2">
              <div className="flex justify-between text-sm">
                <span className="text-gray-600 dark:text-gray-400">Used:</span>
                <span className="font-medium text-gray-900 dark:text-white">
                  {formatBytes(dashboardData.system.metrics.memory.used)}
                </span>
              </div>
              <div className="flex justify-between text-sm">
                <span className="text-gray-600 dark:text-gray-400">Total:</span>
                <span className="font-medium text-gray-900 dark:text-white">
                  {formatBytes(dashboardData.system.metrics.memory.total)}
                </span>
              </div>
              <div className="w-full bg-gray-200 dark:bg-gray-700 rounded-full h-2 mt-2">
                <div
                  className={`h-2 rounded-full ${
                    dashboardData.system.metrics.memory.percentage > 85
                      ? 'bg-red-500'
                      : dashboardData.system.metrics.memory.percentage > 70
                      ? 'bg-yellow-500'
                      : 'bg-green-500'
                  }`}
                  style={{ width: `${dashboardData.system.metrics.memory.percentage}%` }}
                ></div>
              </div>
              <p className="text-xs text-gray-600 dark:text-gray-400 text-center">
                {dashboardData.system.metrics.memory.percentage.toFixed(1)}% used
              </p>
            </div>
          </motion.div>

          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.2 }}
            className="bg-white dark:bg-gray-800 p-6 rounded-lg shadow-sm border border-gray-200 dark:border-gray-700"
          >
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-semibold text-gray-900 dark:text-white">Performance</h3>
              <Zap className="h-5 w-5 text-yellow-500" />
            </div>
            <div className="space-y-2">
              <div className="flex justify-between text-sm">
                <span className="text-gray-600 dark:text-gray-400">Total Requests:</span>
                <span className="font-medium text-gray-900 dark:text-white">
                  {dashboardData.performance.totalRequests.toLocaleString()}
                </span>
              </div>
              <div className="flex justify-between text-sm">
                <span className="text-gray-600 dark:text-gray-400">Avg Response:</span>
                <span className="font-medium text-gray-900 dark:text-white">
                  {dashboardData.performance.avgResponseTime.toFixed(0)}ms
                </span>
              </div>
              <div className="flex justify-between text-sm">
                <span className="text-gray-600 dark:text-gray-400">Error Rate:</span>
                <span className={`font-medium ${
                  dashboardData.performance.errorRate > 5 ? 'text-red-600' : 'text-green-600'
                }`}>
                  {dashboardData.performance.errorRate.toFixed(2)}%
                </span>
              </div>
            </div>
          </motion.div>

          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.3 }}
            className="bg-white dark:bg-gray-800 p-6 rounded-lg shadow-sm border border-gray-200 dark:border-gray-700"
          >
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-semibold text-gray-900 dark:text-white">Alerts</h3>
              <AlertTriangle className="h-5 w-5 text-orange-500" />
            </div>
            <div className="space-y-2">
              <div className="flex justify-between text-sm">
                <span className="text-gray-600 dark:text-gray-400">Critical:</span>
                <span className="font-medium text-red-600">
                  {dashboardData.performance.criticalAlertCount}
                </span>
              </div>
              <div className="flex justify-between text-sm">
                <span className="text-gray-600 dark:text-gray-400">Warnings:</span>
                <span className="font-medium text-yellow-600">
                  {dashboardData.performance.warningAlertCount}
                </span>
              </div>
              <div className="flex justify-between text-sm">
                <span className="text-gray-600 dark:text-gray-400">Slow Requests:</span>
                <span className="font-medium text-gray-900 dark:text-white">
                  {dashboardData.performance.slowRequestCount}
                </span>
              </div>
            </div>
          </motion.div>
        </div>

        {/* Services Health */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.4 }}
          className="bg-white dark:bg-gray-800 p-6 rounded-lg shadow-sm border border-gray-200 dark:border-gray-700 mb-6"
        >
          <h3 className="text-lg font-semibold text-gray-900 dark:text-white mb-4 flex items-center">
            <Database className="h-5 w-5 mr-2" />
            Services Health
          </h3>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {dashboardData.services.map((service, index) => (
              <div
                key={service.name}
                className="border border-gray-200 dark:border-gray-700 rounded-lg p-4"
              >
                <div className="flex items-center justify-between mb-2">
                  <div className="flex items-center gap-2">
                    {getStatusIcon(service.status)}
                    <span className="font-medium text-gray-900 dark:text-white capitalize">
                      {service.name}
                    </span>
                  </div>
                  {service.responseTime && (
                    <span className="text-xs text-gray-600 dark:text-gray-400">
                      {service.responseTime}ms
                    </span>
                  )}
                </div>
                <p className={`text-sm capitalize ${getStatusColor(service.status)}`}>
                  {service.status}
                </p>
                {service.message && (
                  <p className="text-xs text-gray-600 dark:text-gray-400 mt-1">
                    {service.message}
                  </p>
                )}
                {service.status === 'unhealthy' && (
                  <button
                    onClick={() => handleManualRecovery(service.name)}
                    className="mt-2 text-xs bg-blue-600 hover:bg-blue-700 text-white px-3 py-1 rounded transition-colors"
                  >
                    Trigger Recovery
                  </button>
                )}
              </div>
            ))}
          </div>
        </motion.div>

        {/* Circuit Breakers */}
        {Object.keys(dashboardData.circuitBreakers).length > 0 && (
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.5 }}
            className="bg-white dark:bg-gray-800 p-6 rounded-lg shadow-sm border border-gray-200 dark:border-gray-700 mb-6"
          >
            <h3 className="text-lg font-semibold text-gray-900 dark:text-white mb-4 flex items-center">
              <Zap className="h-5 w-5 mr-2" />
              Circuit Breakers
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {Object.entries(dashboardData.circuitBreakers).map(([serviceName, stats]) => (
                <div
                  key={serviceName}
                  className="border border-gray-200 dark:border-gray-700 rounded-lg p-4"
                >
                  <div className="flex items-center justify-between mb-2">
                    <span className="font-medium text-gray-900 dark:text-white">
                      {serviceName}
                    </span>
                    <span className={`text-sm font-semibold ${getStatusColor(stats.state)}`}>
                      {stats.state}
                    </span>
                  </div>
                  <div className="space-y-1 text-xs text-gray-600 dark:text-gray-400">
                    <div className="flex justify-between">
                      <span>Total Requests:</span>
                      <span className="text-gray-900 dark:text-white">{stats.totalRequests}</span>
                    </div>
                    <div className="flex justify-between">
                      <span>Successes:</span>
                      <span className="text-green-600">{stats.totalSuccesses}</span>
                    </div>
                    <div className="flex justify-between">
                      <span>Failures:</span>
                      <span className="text-red-600">{stats.totalFailures}</span>
                    </div>
                  </div>
                  {stats.state === 'OPEN' && (
                    <button
                      onClick={() => handleResetCircuitBreaker(serviceName)}
                      className="mt-2 w-full text-xs bg-orange-600 hover:bg-orange-700 text-white px-3 py-1 rounded transition-colors"
                    >
                      Reset Circuit
                    </button>
                  )}
                </div>
              ))}
            </div>
          </motion.div>
        )}

        {/* Recovery History */}
        {dashboardData.recovery.recentActions.length > 0 && (
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.6 }}
            className="bg-white dark:bg-gray-800 p-6 rounded-lg shadow-sm border border-gray-200 dark:border-gray-700"
          >
            <h3 className="text-lg font-semibold text-gray-900 dark:text-white mb-4 flex items-center">
              <Clock className="h-5 w-5 mr-2" />
              Recent Recovery Actions
            </h3>
            <div className="space-y-2">
              {dashboardData.recovery.recentActions.slice(0, 10).map((action, index) => (
                <div
                  key={index}
                  className="flex items-center justify-between p-3 border border-gray-200 dark:border-gray-700 rounded-lg"
                >
                  <div className="flex items-center gap-3">
                    {action.success ? (
                      <CheckCircle className="h-4 w-4 text-green-500" />
                    ) : (
                      <XCircle className="h-4 w-4 text-red-500" />
                    )}
                    <div>
                      <p className="text-sm font-medium text-gray-900 dark:text-white">
                        {action.serviceName} - {action.action}
                      </p>
                      <p className="text-xs text-gray-600 dark:text-gray-400">
                        {action.message}
                      </p>
                    </div>
                  </div>
                  <span className="text-xs text-gray-600 dark:text-gray-400">
                    {new Date(action.timestamp).toLocaleTimeString()}
                  </span>
                </div>
              ))}
            </div>
          </motion.div>
        )}
      </motion.div>

      <ToastContainer toasts={toasts} onClose={removeToast} />
    </div>
  );
};

export default SystemMonitoring;
