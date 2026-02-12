import { logError, logWarn, logInfo } from '../config/logger';
import { config } from '../config/environment';

export type AlertSeverity = 'critical' | 'high' | 'medium' | 'low' | 'info';
export type AlertCategory = 'system' | 'security' | 'performance' | 'business' | 'database';

interface Alert {
  id: string;
  timestamp: Date;
  severity: AlertSeverity;
  category: AlertCategory;
  title: string;
  message: string;
  details: Record<string, any>;
  resolved: boolean;
  resolvedAt?: Date;
}

interface AlertRule {
  id: string;
  name: string;
  condition: (data: any) => boolean;
  severity: AlertSeverity;
  category: AlertCategory;
  cooldown: number; // minutes
  notificationChannels: ('email' | 'log' | 'webhook')[];
}

class AlertingService {
  private alerts: Alert[] = [];
  private alertHistory: Alert[] = [];
  private readonly MAX_ALERTS = 1000;
  private readonly MAX_HISTORY = 10000;
  private lastAlertTime: Map<string, Date> = new Map();
  private alertRules: AlertRule[] = [];

  constructor() {
    this.initializeDefaultRules();
  }

  /**
   * Initialize default alert rules
   */
  private initializeDefaultRules(): void {
    this.alertRules = [
      {
        id: 'high_cpu_usage',
        name: 'High CPU Usage',
        condition: (data) => data.cpuUsage > 80,
        severity: 'high',
        category: 'system',
        cooldown: 15,
        notificationChannels: ['email', 'log'],
      },
      {
        id: 'high_memory_usage',
        name: 'High Memory Usage',
        condition: (data) => data.memoryUsage > 85,
        severity: 'high',
        category: 'system',
        cooldown: 15,
        notificationChannels: ['email', 'log'],
      },
      {
        id: 'database_connection_lost',
        name: 'Database Connection Lost',
        condition: (data) => !data.databaseConnected,
        severity: 'critical',
        category: 'database',
        cooldown: 5,
        notificationChannels: ['email', 'log'],
      },
      {
        id: 'high_error_rate',
        name: 'High Error Rate',
        condition: (data) => data.errorRate > 5,
        severity: 'high',
        category: 'performance',
        cooldown: 10,
        notificationChannels: ['email', 'log'],
      },
      {
        id: 'slow_response_time',
        name: 'Slow Response Time',
        condition: (data) => data.averageResponseTime > 2000,
        severity: 'medium',
        category: 'performance',
        cooldown: 20,
        notificationChannels: ['log'],
      },
      {
        id: 'failed_authentication_spike',
        name: 'Failed Authentication Spike',
        condition: (data) => data.failedAuthAttempts > 10,
        severity: 'high',
        category: 'security',
        cooldown: 10,
        notificationChannels: ['email', 'log'],
      },
      {
        id: 'low_blood_supply',
        name: 'Low Blood Supply',
        condition: (data) => data.supplyDemandRatio < 0.5,
        severity: 'medium',
        category: 'business',
        cooldown: 60,
        notificationChannels: ['email', 'log'],
      },
      {
        id: 'emergency_request_unfulfilled',
        name: 'Emergency Request Unfulfilled',
        condition: (data) => data.emergencyRequestAge > 30,
        severity: 'critical',
        category: 'business',
        cooldown: 15,
        notificationChannels: ['email', 'log'],
      },
    ];
  }

  /**
   * Create an alert
   */
  public async createAlert(
    severity: AlertSeverity,
    category: AlertCategory,
    title: string,
    message: string,
    details: Record<string, any> = {}
  ): Promise<Alert> {
    const alert: Alert = {
      id: this.generateAlertId(),
      timestamp: new Date(),
      severity,
      category,
      title,
      message,
      details,
      resolved: false,
    };

    // Add to active alerts
    this.alerts.push(alert);

    // Keep only recent alerts
    if (this.alerts.length > this.MAX_ALERTS) {
      this.alerts = this.alerts.slice(-this.MAX_ALERTS);
    }

    // Log the alert
    this.logAlert(alert);

    // Send notifications
    await this.sendNotifications(alert);

    return alert;
  }

  /**
   * Evaluate alert rules
   */
  public async evaluateRules(data: Record<string, any>): Promise<void> {
    for (const rule of this.alertRules) {
      try {
        // Check if rule condition is met
        if (rule.condition(data)) {
          // Check cooldown period
          const lastAlert = this.lastAlertTime.get(rule.id);
          const now = new Date();
          
          if (lastAlert) {
            const minutesSinceLastAlert = (now.getTime() - lastAlert.getTime()) / (1000 * 60);
            if (minutesSinceLastAlert < rule.cooldown) {
              continue; // Skip if still in cooldown
            }
          }

          // Create alert
          await this.createAlert(
            rule.severity,
            rule.category,
            rule.name,
            `Alert triggered: ${rule.name}`,
            { rule: rule.id, data }
          );

          // Update last alert time
          this.lastAlertTime.set(rule.id, now);
        }
      } catch (error) {
        logError(error as Error, {
          context: 'alert_rule_evaluation',
          ruleId: rule.id,
        });
      }
    }
  }

  /**
   * Resolve an alert
   */
  public resolveAlert(alertId: string): boolean {
    const alert = this.alerts.find(a => a.id === alertId);
    
    if (!alert) {
      return false;
    }

    alert.resolved = true;
    alert.resolvedAt = new Date();

    // Move to history
    this.alertHistory.push(alert);
    this.alerts = this.alerts.filter(a => a.id !== alertId);

    // Keep history size manageable
    if (this.alertHistory.length > this.MAX_HISTORY) {
      this.alertHistory = this.alertHistory.slice(-this.MAX_HISTORY);
    }

    logInfo('Alert resolved', {
      alertId,
      title: alert.title,
      duration: alert.resolvedAt.getTime() - alert.timestamp.getTime(),
    });

    return true;
  }

  /**
   * Get active alerts
   */
  public getActiveAlerts(filters?: {
    severity?: AlertSeverity;
    category?: AlertCategory;
  }): Alert[] {
    let filtered = this.alerts;

    if (filters?.severity) {
      filtered = filtered.filter(a => a.severity === filters.severity);
    }

    if (filters?.category) {
      filtered = filtered.filter(a => a.category === filters.category);
    }

    return filtered.sort((a, b) => b.timestamp.getTime() - a.timestamp.getTime());
  }

  /**
   * Get alert history
   */
  public getAlertHistory(limit: number = 100): Alert[] {
    return this.alertHistory
      .slice(-limit)
      .sort((a, b) => b.timestamp.getTime() - a.timestamp.getTime());
  }

  /**
   * Get alert statistics
   */
  public getAlertStatistics(): {
    total: number;
    active: number;
    resolved: number;
    bySeverity: { [key in AlertSeverity]: number };
    byCategory: { [key in AlertCategory]: number };
  } {
    const bySeverity: { [key in AlertSeverity]: number } = {
      critical: 0,
      high: 0,
      medium: 0,
      low: 0,
      info: 0,
    };

    const byCategory: { [key in AlertCategory]: number } = {
      system: 0,
      security: 0,
      performance: 0,
      business: 0,
      database: 0,
    };

    this.alerts.forEach(alert => {
      bySeverity[alert.severity]++;
      byCategory[alert.category]++;
    });

    return {
      total: this.alerts.length + this.alertHistory.length,
      active: this.alerts.length,
      resolved: this.alertHistory.length,
      bySeverity,
      byCategory,
    };
  }

  /**
   * Log alert
   */
  private logAlert(alert: Alert): void {
    const logData = {
      type: 'alert',
      alertId: alert.id,
      severity: alert.severity,
      category: alert.category,
      title: alert.title,
      message: alert.message,
      ...alert.details,
    };

    switch (alert.severity) {
      case 'critical':
      case 'high':
        logError(new Error(alert.message), logData);
        break;
      case 'medium':
        logWarn(alert.message, logData);
        break;
      default:
        logInfo(alert.message, logData);
    }
  }

  /**
   * Send notifications
   */
  private async sendNotifications(alert: Alert): Promise<void> {
    // Email notifications for critical and high severity alerts
    if (alert.severity === 'critical' || alert.severity === 'high') {
      await this.sendEmailNotification(alert);
    }

    // Could add webhook notifications here
    // await this.sendWebhookNotification(alert);
  }

  /**
   * Send email notification
   */
  private async sendEmailNotification(alert: Alert): Promise<void> {
    try {
      const adminEmail = process.env.ADMIN_EMAIL || 'admin@blood-donation-platform.com';
      
      // Skip email in test environment
      if (config.NODE_ENV === 'test') {
        return;
      }

      // Note: Email service sendEmail is private, so we log instead
      // In production, this would integrate with the email service
      logInfo('Alert email notification', {
        to: adminEmail,
        subject: `[${alert.severity.toUpperCase()}] ${alert.title}`,
        alertId: alert.id,
      });
    } catch (error) {
      logError(error as Error, {
        context: 'alert_email_notification',
        alertId: alert.id,
      });
    }
  }

  /**
   * Generate alert ID
   */
  private generateAlertId(): string {
    return `alert_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
  }

  /**
   * Add custom alert rule
   */
  public addAlertRule(rule: AlertRule): void {
    this.alertRules.push(rule);
    logInfo('Alert rule added', { ruleId: rule.id, name: rule.name });
  }

  /**
   * Remove alert rule
   */
  public removeAlertRule(ruleId: string): boolean {
    const initialLength = this.alertRules.length;
    this.alertRules = this.alertRules.filter(r => r.id !== ruleId);
    return this.alertRules.length < initialLength;
  }

  /**
   * Clear all alerts
   */
  public clearAlerts(): void {
    this.alertHistory.push(...this.alerts.map(a => ({ ...a, resolved: true, resolvedAt: new Date() })));
    this.alerts = [];
    logInfo('All alerts cleared');
  }
}

export const alertingService = new AlertingService();
