import { alertingService, AlertSeverity, AlertCategory } from '../alertingService';

describe('Alerting Service', () => {
  beforeEach(() => {
    // Clear alerts before each test
    alertingService.clearAlerts();
  });

  describe('createAlert', () => {
    it('should create an alert', async () => {
      const alert = await alertingService.createAlert(
        'high',
        'system',
        'Test Alert',
        'This is a test alert',
        { testData: 'value' }
      );

      expect(alert).toBeDefined();
      expect(alert.severity).toBe('high');
      expect(alert.category).toBe('system');
      expect(alert.title).toBe('Test Alert');
      expect(alert.resolved).toBe(false);
    });

    it('should add alert to active alerts', async () => {
      await alertingService.createAlert(
        'critical',
        'database',
        'Database Down',
        'Database connection lost'
      );

      const activeAlerts = alertingService.getActiveAlerts();
      expect(activeAlerts.length).toBe(1);
      expect(activeAlerts[0].title).toBe('Database Down');
    });

    it('should generate unique alert IDs', async () => {
      const alert1 = await alertingService.createAlert(
        'low',
        'system',
        'Alert 1',
        'Message 1'
      );

      const alert2 = await alertingService.createAlert(
        'low',
        'system',
        'Alert 2',
        'Message 2'
      );

      expect(alert1.id).not.toBe(alert2.id);
    });
  });

  describe('resolveAlert', () => {
    it('should resolve an active alert', async () => {
      const alert = await alertingService.createAlert(
        'medium',
        'performance',
        'Slow Response',
        'Response time exceeded threshold'
      );

      const resolved = alertingService.resolveAlert(alert.id);
      expect(resolved).toBe(true);

      const activeAlerts = alertingService.getActiveAlerts();
      expect(activeAlerts.length).toBe(0);

      const history = alertingService.getAlertHistory();
      expect(history.length).toBe(1);
      expect(history[0].resolved).toBe(true);
    });

    it('should return false for non-existent alert', () => {
      const resolved = alertingService.resolveAlert('non-existent-id');
      expect(resolved).toBe(false);
    });
  });

  describe('getActiveAlerts', () => {
    beforeEach(async () => {
      await alertingService.createAlert('critical', 'system', 'Alert 1', 'Message 1');
      await alertingService.createAlert('high', 'security', 'Alert 2', 'Message 2');
      await alertingService.createAlert('medium', 'performance', 'Alert 3', 'Message 3');
    });

    it('should return all active alerts', () => {
      const alerts = alertingService.getActiveAlerts();
      expect(alerts.length).toBe(3);
    });

    it('should filter by severity', () => {
      const criticalAlerts = alertingService.getActiveAlerts({ severity: 'critical' });
      expect(criticalAlerts.length).toBe(1);
      expect(criticalAlerts[0].severity).toBe('critical');
    });

    it('should filter by category', () => {
      const securityAlerts = alertingService.getActiveAlerts({ category: 'security' });
      expect(securityAlerts.length).toBe(1);
      expect(securityAlerts[0].category).toBe('security');
    });

    it('should sort by timestamp descending', () => {
      const alerts = alertingService.getActiveAlerts();
      
      for (let i = 0; i < alerts.length - 1; i++) {
        expect(alerts[i].timestamp.getTime()).toBeGreaterThanOrEqual(
          alerts[i + 1].timestamp.getTime()
        );
      }
    });
  });

  describe('getAlertStatistics', () => {
    beforeEach(async () => {
      await alertingService.createAlert('critical', 'system', 'Alert 1', 'Message 1');
      await alertingService.createAlert('critical', 'database', 'Alert 2', 'Message 2');
      await alertingService.createAlert('high', 'security', 'Alert 3', 'Message 3');
      
      const alert = await alertingService.createAlert('medium', 'performance', 'Alert 4', 'Message 4');
      alertingService.resolveAlert(alert.id);
    });

    it('should calculate correct statistics', () => {
      const stats = alertingService.getAlertStatistics();

      expect(stats.total).toBe(4);
      expect(stats.active).toBe(3);
      expect(stats.resolved).toBe(1);
    });

    it('should group by severity', () => {
      const stats = alertingService.getAlertStatistics();

      expect(stats.bySeverity.critical).toBe(2);
      expect(stats.bySeverity.high).toBe(1);
      expect(stats.bySeverity.medium).toBe(0); // Resolved alert not counted
    });

    it('should group by category', () => {
      const stats = alertingService.getAlertStatistics();

      expect(stats.byCategory.system).toBe(1);
      expect(stats.byCategory.database).toBe(1);
      expect(stats.byCategory.security).toBe(1);
      expect(stats.byCategory.performance).toBe(0); // Resolved alert not counted
    });
  });

  describe('evaluateRules', () => {
    it('should trigger alert when rule condition is met', async () => {
      await alertingService.evaluateRules({
        cpuUsage: 85,
      });

      const alerts = alertingService.getActiveAlerts();
      const cpuAlert = alerts.find(a => a.title === 'High CPU Usage');
      
      expect(cpuAlert).toBeDefined();
    });

    it('should not trigger alert when condition is not met', async () => {
      await alertingService.evaluateRules({
        cpuUsage: 50,
      });

      const alerts = alertingService.getActiveAlerts();
      const cpuAlert = alerts.find(a => a.title === 'High CPU Usage');
      
      expect(cpuAlert).toBeUndefined();
    });

    it('should respect cooldown period', async () => {
      // First trigger
      await alertingService.evaluateRules({
        cpuUsage: 85,
      });

      const firstAlertCount = alertingService.getActiveAlerts().length;

      // Immediate second trigger (should be ignored due to cooldown)
      await alertingService.evaluateRules({
        cpuUsage: 85,
      });

      const secondAlertCount = alertingService.getActiveAlerts().length;

      expect(secondAlertCount).toBe(firstAlertCount);
    });

    it('should trigger multiple rules', async () => {
      await alertingService.evaluateRules({
        cpuUsage: 85,
        memoryUsage: 90,
        errorRate: 10,
      });

      const alerts = alertingService.getActiveAlerts();
      expect(alerts.length).toBeGreaterThanOrEqual(3);
    });
  });

  describe('custom alert rules', () => {
    it('should add custom alert rule', () => {
      const customRule = {
        id: 'custom_rule',
        name: 'Custom Rule',
        condition: (data: any) => data.customMetric > 100,
        severity: 'high' as AlertSeverity,
        category: 'business' as AlertCategory,
        cooldown: 10,
        notificationChannels: ['log' as const],
      };

      alertingService.addAlertRule(customRule);

      // Verify rule was added by triggering it
      alertingService.evaluateRules({ customMetric: 150 });

      const alerts = alertingService.getActiveAlerts();
      const customAlert = alerts.find(a => a.title === 'Custom Rule');
      
      expect(customAlert).toBeDefined();
    });

    it('should remove alert rule', () => {
      const customRule = {
        id: 'removable_rule',
        name: 'Removable Rule',
        condition: (data: any) => data.test > 0,
        severity: 'low' as AlertSeverity,
        category: 'system' as AlertCategory,
        cooldown: 5,
        notificationChannels: ['log' as const],
      };

      alertingService.addAlertRule(customRule);
      const removed = alertingService.removeAlertRule('removable_rule');

      expect(removed).toBe(true);
    });
  });

  describe('clearAlerts', () => {
    it('should move all alerts to history', async () => {
      await alertingService.createAlert('high', 'system', 'Alert 1', 'Message 1');
      await alertingService.createAlert('medium', 'security', 'Alert 2', 'Message 2');

      alertingService.clearAlerts();

      const activeAlerts = alertingService.getActiveAlerts();
      const history = alertingService.getAlertHistory();

      expect(activeAlerts.length).toBe(0);
      expect(history.length).toBe(2);
      expect(history.every(a => a.resolved)).toBe(true);
    });
  });
});
