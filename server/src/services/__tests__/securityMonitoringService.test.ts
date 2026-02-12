import { SecurityMonitoringService, SecurityEvent } from '../securityMonitoringService';
import { SecurityAuditLog } from '../../models/SecurityAuditLog';
import { User } from '../../models/User';
import mongoose from 'mongoose';

jest.mock('../../models/SecurityAuditLog');
jest.mock('../../models/User');

describe('SecurityMonitoringService', () => {
  let service: SecurityMonitoringService;

  beforeEach(() => {
    service = new SecurityMonitoringService();
    jest.clearAllMocks();
  });

  describe('logSecurityEvent', () => {
    it('should log a security event successfully', async () => {
      const event: SecurityEvent = {
        userId: new mongoose.Types.ObjectId().toString(),
        eventType: 'login_success',
        severity: 'low',
        ipAddress: '192.168.1.1',
        userAgent: 'Mozilla/5.0',
        endpoint: '/api/auth/login',
        method: 'POST',
        statusCode: 200,
        message: 'User logged in successfully',
      };

      const mockAuditLog = {
        ...event,
        _id: new mongoose.Types.ObjectId(),
        timestamp: new Date(),
        flagged: false,
        resolved: false,
        save: jest.fn().mockResolvedValue(true),
      };

      (SecurityAuditLog as any).mockImplementation(() => mockAuditLog);

      const result = await service.logSecurityEvent(event);

      expect(result).toBeDefined();
      expect(mockAuditLog.save).toHaveBeenCalled();
    });

    it('should flag high severity events automatically', async () => {
      const event: SecurityEvent = {
        eventType: 'unauthorized_access',
        severity: 'high',
        ipAddress: '192.168.1.1',
        message: 'Unauthorized access attempt',
      };

      const mockAuditLog = {
        ...event,
        _id: new mongoose.Types.ObjectId(),
        timestamp: new Date(),
        flagged: true,
        resolved: false,
        save: jest.fn().mockResolvedValue(true),
      };

      (SecurityAuditLog as any).mockImplementation(() => mockAuditLog);
      jest.spyOn(service, 'detectSuspiciousActivity').mockResolvedValue(null);

      await service.logSecurityEvent(event);

      expect(service.detectSuspiciousActivity).toHaveBeenCalledWith(event);
    });
  });

  describe('detectSuspiciousActivity', () => {
    it('should detect multiple failed login attempts', async () => {
      const event: SecurityEvent = {
        eventType: 'login_failure',
        severity: 'medium',
        ipAddress: '192.168.1.1',
        message: 'Failed login attempt',
      };

      (SecurityAuditLog.countDocuments as jest.Mock).mockResolvedValue(5);
      jest.spyOn(service, 'flagSuspiciousActivity').mockResolvedValue(undefined);

      const result = await service.detectSuspiciousActivity(event);

      expect(result).toBeDefined();
      expect(result?.pattern).toBe('multiple_failed_logins');
      expect(result?.severity).toBe('high');
      expect(service.flagSuspiciousActivity).toHaveBeenCalled();
    });

    it('should detect excessive rate limiting violations', async () => {
      const event: SecurityEvent = {
        eventType: 'rate_limit_exceeded',
        severity: 'medium',
        ipAddress: '192.168.1.1',
        message: 'Rate limit exceeded',
      };

      (SecurityAuditLog.countDocuments as jest.Mock).mockResolvedValue(3);
      jest.spyOn(service, 'flagSuspiciousActivity').mockResolvedValue(undefined);

      const result = await service.detectSuspiciousActivity(event);

      expect(result).toBeDefined();
      expect(result?.pattern).toBe('excessive_rate_limiting');
      expect(service.flagSuspiciousActivity).toHaveBeenCalled();
    });

    it('should detect repeated unauthorized access attempts', async () => {
      const event: SecurityEvent = {
        eventType: 'unauthorized_access',
        severity: 'high',
        ipAddress: '192.168.1.1',
        message: 'Unauthorized access attempt',
      };

      (SecurityAuditLog.countDocuments as jest.Mock).mockResolvedValue(3);
      jest.spyOn(service, 'flagSuspiciousActivity').mockResolvedValue(undefined);

      const result = await service.detectSuspiciousActivity(event);

      expect(result).toBeDefined();
      expect(result?.pattern).toBe('repeated_unauthorized_access');
      expect(result?.severity).toBe('critical');
      expect(service.flagSuspiciousActivity).toHaveBeenCalled();
    });

    it('should return null when no suspicious pattern is detected', async () => {
      const event: SecurityEvent = {
        eventType: 'login_failure',
        severity: 'low',
        ipAddress: '192.168.1.1',
        message: 'Failed login attempt',
      };

      (SecurityAuditLog.countDocuments as jest.Mock).mockResolvedValue(2);

      const result = await service.detectSuspiciousActivity(event);

      expect(result).toBeNull();
    });
  });

  describe('flagSuspiciousActivity', () => {
    it('should flag user account for critical severity', async () => {
      const pattern = {
        userId: new mongoose.Types.ObjectId().toString(),
        ipAddress: '192.168.1.1',
        pattern: 'repeated_unauthorized_access',
        occurrences: 5,
        timeWindow: '15 minutes',
        severity: 'critical' as const,
      };

      jest.spyOn(service, 'logSecurityEvent').mockResolvedValue({} as any);
      (User.findByIdAndUpdate as jest.Mock).mockResolvedValue({});

      await service.flagSuspiciousActivity(pattern);

      expect(service.logSecurityEvent).toHaveBeenCalledWith(
        expect.objectContaining({
          eventType: 'suspicious_activity',
          severity: 'critical',
        })
      );
      expect(User.findByIdAndUpdate).toHaveBeenCalledWith(
        pattern.userId,
        expect.objectContaining({
          $set: expect.objectContaining({
            'security.flagged': true,
          }),
        })
      );
    });

    it('should not flag user account for non-critical severity', async () => {
      const pattern = {
        ipAddress: '192.168.1.1',
        pattern: 'excessive_rate_limiting',
        occurrences: 3,
        timeWindow: '15 minutes',
        severity: 'high' as const,
      };

      jest.spyOn(service, 'logSecurityEvent').mockResolvedValue({} as any);

      await service.flagSuspiciousActivity(pattern);

      expect(service.logSecurityEvent).toHaveBeenCalled();
      expect(User.findByIdAndUpdate).not.toHaveBeenCalled();
    });
  });

  describe('getSecurityMetrics', () => {
    it('should return comprehensive security metrics', async () => {
      const timeRange = {
        start: new Date('2024-01-01'),
        end: new Date('2024-01-31'),
      };

      const mockEvents = [
        {
          eventType: 'login_success',
          severity: 'low',
          flagged: false,
        },
        {
          eventType: 'login_failure',
          severity: 'medium',
          flagged: true,
        },
        {
          eventType: 'unauthorized_access',
          severity: 'high',
          flagged: true,
        },
      ];

      (SecurityAuditLog.find as jest.Mock).mockReturnValue({
        sort: jest.fn().mockReturnValue({
          limit: jest.fn().mockResolvedValue([]),
        }),
      });
      (SecurityAuditLog.find as jest.Mock).mockResolvedValueOnce(mockEvents);
      (SecurityAuditLog.countDocuments as jest.Mock).mockResolvedValue(2);

      const metrics = await service.getSecurityMetrics(timeRange);

      expect(metrics.totalEvents).toBe(3);
      expect(metrics.flaggedEvents).toBe(2);
      expect(metrics.eventsByType).toHaveProperty('login_success');
      expect(metrics.eventsBySeverity).toHaveProperty('low');
      expect(metrics.topThreats).toBeDefined();
      expect(metrics.recentIncidents).toBeDefined();
    });
  });

  describe('generateComplianceReport', () => {
    it('should generate a comprehensive compliance report', async () => {
      const period = {
        start: new Date('2024-01-01'),
        end: new Date('2024-01-31'),
      };

      const mockEvents = [
        {
          eventType: 'login_attempt',
          severity: 'low',
          flagged: false,
          resolved: false,
          timestamp: new Date('2024-01-15'),
        },
        {
          eventType: 'login_success',
          severity: 'low',
          flagged: false,
          resolved: false,
          timestamp: new Date('2024-01-15'),
        },
        {
          eventType: 'login_failure',
          severity: 'medium',
          flagged: true,
          resolved: true,
          resolvedAt: new Date('2024-01-16'),
          timestamp: new Date('2024-01-15'),
        },
        {
          eventType: 'unauthorized_access',
          severity: 'critical',
          flagged: true,
          resolved: false,
          timestamp: new Date('2024-01-20'),
        },
      ];

      (SecurityAuditLog.find as jest.Mock).mockResolvedValue(mockEvents);

      const report = await service.generateComplianceReport(period);

      expect(report.reportDate).toBeDefined();
      expect(report.period).toEqual(period);
      expect(report.summary.totalSecurityEvents).toBe(4);
      expect(report.summary.criticalIncidents).toBe(1);
      expect(report.summary.resolvedIncidents).toBe(1);
      expect(report.summary.unresolvedIncidents).toBe(1);
      expect(report.authentication.totalLoginAttempts).toBe(1);
      expect(report.authentication.successfulLogins).toBe(1);
      expect(report.authentication.failedLogins).toBe(1);
      expect(report.dataAccess.unauthorizedAttempts).toBe(1);
      expect(report.topRisks).toBeDefined();
    });
  });

  describe('resolveIncident', () => {
    it('should resolve a security incident successfully', async () => {
      const incidentId = new mongoose.Types.ObjectId().toString();
      const resolvedBy = new mongoose.Types.ObjectId().toString();
      const resolution = 'False positive - user verified';

      const mockIncident = {
        _id: incidentId,
        resolved: false,
        metadata: {},
        save: jest.fn().mockResolvedValue(true),
      };

      (SecurityAuditLog.findById as jest.Mock).mockResolvedValue(mockIncident);
      jest.spyOn(service, 'logSecurityEvent').mockResolvedValue({} as any);

      const result = await service.resolveIncident(incidentId, resolvedBy, resolution);

      expect(result.resolved).toBe(true);
      expect(result.resolvedBy).toBeDefined();
      expect(result.resolvedAt).toBeDefined();
      expect(mockIncident.save).toHaveBeenCalled();
      expect(service.logSecurityEvent).toHaveBeenCalled();
    });

    it('should throw error if incident not found', async () => {
      const incidentId = new mongoose.Types.ObjectId().toString();
      const resolvedBy = new mongoose.Types.ObjectId().toString();

      (SecurityAuditLog.findById as jest.Mock).mockResolvedValue(null);

      await expect(
        service.resolveIncident(incidentId, resolvedBy, 'Resolution')
      ).rejects.toThrow('Security incident not found');
    });
  });

  describe('getUserAuditLogs', () => {
    it('should retrieve audit logs for a specific user', async () => {
      const userId = new mongoose.Types.ObjectId().toString();
      const mockLogs = [
        { eventType: 'login_success', timestamp: new Date() },
        { eventType: 'data_access', timestamp: new Date() },
      ];

      (SecurityAuditLog.find as jest.Mock).mockReturnValue({
        sort: jest.fn().mockReturnValue({
          limit: jest.fn().mockReturnValue({
            skip: jest.fn().mockResolvedValue(mockLogs),
          }),
        }),
      });

      const logs = await service.getUserAuditLogs(userId);

      expect(logs).toEqual(mockLogs);
      expect(SecurityAuditLog.find).toHaveBeenCalledWith(
        expect.objectContaining({ userId: expect.any(mongoose.Types.ObjectId) })
      );
    });

    it('should filter by event type when provided', async () => {
      const userId = new mongoose.Types.ObjectId().toString();
      const mockLogs = [{ eventType: 'login_success', timestamp: new Date() }];

      (SecurityAuditLog.find as jest.Mock).mockReturnValue({
        sort: jest.fn().mockReturnValue({
          limit: jest.fn().mockReturnValue({
            skip: jest.fn().mockResolvedValue(mockLogs),
          }),
        }),
      });

      await service.getUserAuditLogs(userId, { eventType: 'login_success' });

      expect(SecurityAuditLog.find).toHaveBeenCalledWith(
        expect.objectContaining({
          userId: expect.any(mongoose.Types.ObjectId),
          eventType: 'login_success',
        })
      );
    });
  });

  describe('getAuditLogsByIP', () => {
    it('should retrieve audit logs for a specific IP address', async () => {
      const ipAddress = '192.168.1.1';
      const mockLogs = [
        { ipAddress, eventType: 'login_attempt', timestamp: new Date() },
        { ipAddress, eventType: 'login_success', timestamp: new Date() },
      ];

      (SecurityAuditLog.find as jest.Mock).mockReturnValue({
        sort: jest.fn().mockReturnValue({
          limit: jest.fn().mockReturnValue({
            skip: jest.fn().mockResolvedValue(mockLogs),
          }),
        }),
      });

      const logs = await service.getAuditLogsByIP(ipAddress);

      expect(logs).toEqual(mockLogs);
      expect(SecurityAuditLog.find).toHaveBeenCalledWith({ ipAddress });
    });
  });

  describe('getFlaggedIncidents', () => {
    it('should retrieve unresolved flagged incidents', async () => {
      const mockIncidents = [
        { eventType: 'suspicious_activity', flagged: true, resolved: false },
        { eventType: 'unauthorized_access', flagged: true, resolved: false },
      ];

      (SecurityAuditLog.find as jest.Mock).mockReturnValue({
        sort: jest.fn().mockReturnValue({
          limit: jest.fn().mockResolvedValue(mockIncidents),
        }),
      });

      const incidents = await service.getFlaggedIncidents(false);

      expect(incidents).toEqual(mockIncidents);
      expect(SecurityAuditLog.find).toHaveBeenCalledWith({
        flagged: true,
        resolved: false,
      });
    });

    it('should retrieve resolved flagged incidents', async () => {
      const mockIncidents = [
        { eventType: 'suspicious_activity', flagged: true, resolved: true },
      ];

      (SecurityAuditLog.find as jest.Mock).mockReturnValue({
        sort: jest.fn().mockReturnValue({
          limit: jest.fn().mockResolvedValue(mockIncidents),
        }),
      });

      const incidents = await service.getFlaggedIncidents(true);

      expect(incidents).toEqual(mockIncidents);
      expect(SecurityAuditLog.find).toHaveBeenCalledWith({
        flagged: true,
        resolved: true,
      });
    });
  });
});
