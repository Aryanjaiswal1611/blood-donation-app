/**
 * Automatic Recovery Service
 * Handles automatic service restart and recovery procedures
 * Requirements: 15.3 (Automatic service restart and recovery)
 */

import { database } from '../config/database';
import { redis } from '../config/redis';
import { healthCheckService } from './healthCheckService';

export interface RecoveryAction {
  serviceName: string;
  action: 'restart' | 'reconnect' | 'reset';
  timestamp: Date;
  success: boolean;
  message: string;
}

export interface RecoveryConfig {
  maxRetries: number;
  retryDelay: number; // milliseconds
  healthCheckInterval: number; // milliseconds
}

export class AutoRecoveryService {
  private recoveryHistory: RecoveryAction[] = [];
  private recoveryAttempts: Map<string, number> = new Map();
  private isMonitoring: boolean = false;
  private monitoringInterval?: NodeJS.Timeout;

  private config: RecoveryConfig = {
    maxRetries: 3,
    retryDelay: 5000, // 5 seconds
    healthCheckInterval: 30000, // 30 seconds
  };

  constructor(config?: Partial<RecoveryConfig>) {
    if (config) {
      this.config = { ...this.config, ...config };
    }
  }

  /**
   * Start automatic monitoring and recovery
   */
  startMonitoring(): void {
    if (this.isMonitoring) {
      console.log('Auto-recovery monitoring already running');
      return;
    }

    this.isMonitoring = true;
    console.log('🔄 Auto-recovery monitoring started');

    this.monitoringInterval = setInterval(async () => {
      await this.performHealthCheckAndRecover();
    }, this.config.healthCheckInterval);
  }

  /**
   * Stop automatic monitoring
   */
  stopMonitoring(): void {
    if (this.monitoringInterval) {
      clearInterval(this.monitoringInterval);
      this.monitoringInterval = undefined as any;
    }
    this.isMonitoring = false;
    console.log('🛑 Auto-recovery monitoring stopped');
  }

  /**
   * Perform health check and recover unhealthy services
   */
  private async performHealthCheckAndRecover(): Promise<void> {
    try {
      const health = await healthCheckService.performHealthCheck();

      for (const service of health.services) {
        if (service.status === 'unhealthy') {
          console.warn(`⚠️ Service ${service.name} is unhealthy, attempting recovery`);
          await this.recoverService(service.name);
        }
      }
    } catch (error: any) {
      console.error('Error during health check and recovery:', error.message);
    }
  }

  /**
   * Attempt to recover a specific service
   */
  async recoverService(serviceName: string): Promise<RecoveryAction> {
    const attempts = this.recoveryAttempts.get(serviceName) || 0;

    if (attempts >= this.config.maxRetries) {
      const action: RecoveryAction = {
        serviceName,
        action: 'restart',
        timestamp: new Date(),
        success: false,
        message: `Max recovery attempts (${this.config.maxRetries}) reached`,
      };
      this.recoveryHistory.push(action);
      
      // Reset attempts after some time
      setTimeout(() => {
        this.recoveryAttempts.set(serviceName, 0);
      }, 300000); // 5 minutes

      return action;
    }

    this.recoveryAttempts.set(serviceName, attempts + 1);

    let action: RecoveryAction;

    switch (serviceName) {
      case 'database':
        action = await this.recoverDatabase();
        break;
      case 'redis':
        action = await this.recoverRedis();
        break;
      default:
        action = {
          serviceName,
          action: 'restart',
          timestamp: new Date(),
          success: false,
          message: 'Unknown service',
        };
    }

    this.recoveryHistory.push(action);

    if (action.success) {
      this.recoveryAttempts.set(serviceName, 0);
      console.log(`✅ Successfully recovered ${serviceName}`);
    } else {
      console.error(`❌ Failed to recover ${serviceName}: ${action.message}`);
      
      // Wait before next attempt
      await new Promise(resolve => setTimeout(resolve, this.config.retryDelay));
    }

    return action;
  }

  /**
   * Recover database connection
   */
  private async recoverDatabase(): Promise<RecoveryAction> {
    const action: RecoveryAction = {
      serviceName: 'database',
      action: 'reconnect',
      timestamp: new Date(),
      success: false,
      message: '',
    };

    try {
      console.log('🔄 Attempting to reconnect to database...');
      
      // Disconnect if connected
      if (database.getConnectionStatus()) {
        await database.disconnect();
      }

      // Reconnect
      await database.connect();

      action.success = true;
      action.message = 'Database reconnected successfully';
      
      healthCheckService.markServiceHealthy('database', {
        recoveredAt: new Date(),
      });

    } catch (error: any) {
      action.success = false;
      action.message = error.message;
      
      healthCheckService.markServiceUnhealthy('database', error.message, {
        recoveryFailed: true,
      });
    }

    return action;
  }

  /**
   * Recover Redis connection
   */
  private async recoverRedis(): Promise<RecoveryAction> {
    const action: RecoveryAction = {
      serviceName: 'redis',
      action: 'reconnect',
      timestamp: new Date(),
      success: false,
      message: '',
    };

    try {
      console.log('🔄 Attempting to reconnect to Redis...');
      
      // Disconnect if connected
      if (redis.getConnectionStatus()) {
        await redis.disconnect();
      }

      // Reconnect
      await redis.connect();

      action.success = true;
      action.message = 'Redis reconnected successfully';
      
      healthCheckService.markServiceHealthy('redis', {
        recoveredAt: new Date(),
      });

    } catch (error: any) {
      action.success = false;
      action.message = error.message;
      
      healthCheckService.markServiceUnhealthy('redis', error.message, {
        recoveryFailed: true,
      });
    }

    return action;
  }

  /**
   * Get recovery history
   */
  getRecoveryHistory(limit: number = 50): RecoveryAction[] {
    return this.recoveryHistory.slice(-limit);
  }

  /**
   * Get recovery attempts for a service
   */
  getRecoveryAttempts(serviceName: string): number {
    return this.recoveryAttempts.get(serviceName) || 0;
  }

  /**
   * Clear recovery history
   */
  clearRecoveryHistory(): void {
    this.recoveryHistory = [];
    this.recoveryAttempts.clear();
  }

  /**
   * Manual recovery trigger
   */
  async triggerManualRecovery(serviceName: string): Promise<RecoveryAction> {
    console.log(`🔧 Manual recovery triggered for ${serviceName}`);
    return this.recoverService(serviceName);
  }
}

export const autoRecoveryService = new AutoRecoveryService();
