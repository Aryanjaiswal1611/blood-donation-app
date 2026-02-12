/**
 * Property-Based Tests for Security Monitoring and Logging
 * Feature: blood-donation-platform, Property 23: Security Monitoring and Logging
 * 
 * Tests the property: "For any suspicious activity detection, the system should flag the account and generate comprehensive audit logs"
 * **Validates: Requirements 6.4**
 */

import fc from 'fast-check';
import { MongoMemoryServer } from 'mongodb-memory-server';
import mongoose from 'mongoose';
import { User } from '../../models/User';
import { SecurityAuditLog } from '../../models/SecurityAuditLog';
import { SecurityMonitoringService } from '../securityMonitoringService';

describe('Property-Based Tests: Security Monitoring and Logging', () => {
  let mongoServer: MongoMemoryServer;
  let securityService: SecurityMonitoringService;

  beforeAll(async () => {
    mongoServer = await MongoMemoryServer.create();
    const mongoUri = mongoServer.getUri();
    await mongoose.connect(mongoUri);
  });

  afterAll(async () => {
    await mongoose.disconnect();
    await mongoServer.stop();
  });

  beforeEach(async () => {
    await User.deleteMany({});
    await SecurityAuditLog.deleteMany({});
    securityService = new SecurityMonitoringService();
  });

  // Generators for test data
  const ipAddressGenerator = fc.tuple(
    fc.integer({ min: 1, max: 255 }),
    fc.integer({ min: 0, max: 255 }),
    fc.integer({ min: 0, max: 255 }),
    fc.integer({ min: 1, max: 255 })
  ).map(([a, b, c, d]) => `${a}.${b}.${c}.${d}`);

  const userAgentGenerator = fc.constantFrom(
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
    'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36',
    'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36',
    'Mozilla/5.0 (iPhone; CPU iPhone OS 14_0 like Mac OS X) AppleWebKit/605.1.15'
  );

  const eventTypeGenerator = fc.constantFrom(
    'login_attempt',
    'login_success',
    'login_failure',
    'logout',
    'password_change',
    'token_refresh',
    'suspicious_activity',
    'rate_limit_exceeded',
    'unauthorized_access',
    'data_access',
    'data_modification',
    'security_violation',
    'account_lockout'
  );

  const severityGenerator = fc.constantFrom('low', 'medium', 'high', 'critical');

  const httpMethodGenerator = fc.constantFrom('GET', 'POST', 'PUT', 'PATCH', 'DELETE');

  const endpointGenerator = fc.constantFrom(
    '/api/auth/login',
    '/api/auth/register',
    '/api/donors/profile',
    '/api/requests',
    '/api/admin/users'
  );

  const securityEventGenerator = fc.record({
    eventType: eventTypeGenerator,
    severity: severityGenerator,
    ipAddress: ipAddressGenerator,
    userAgent: userAgentGenerator,
    endpoint: endpointGenerator,
    method: httpMethodGenerator,
    statusCode: fc.integer({ min: 200, max: 599 }),
    message: fc.string({ minLength: 10, maxLength: 200 }).filter(s => s.trim().length >= 10),
  });

  it('should create comprehensive audit logs for any security event', async () => {
    await fc.assert(
      fc.asyncProperty(
        securityEventGenerator,
        async (eventData) => {
          await SecurityAuditLog.deleteMany({});

          const beforeTimestamp = new Date();
          const auditLog = await securityService.logSecurityEvent(eventData);
          const afterTimestamp = new Date();

          // Verify audit log was created
          expect(auditLog).toBeDefined();
          expect(auditLog._id).toBeDefined();

          // Verify all event data is logged
          expect(auditLog.eventType).toBe(eventData.eventType);
          expect(auditLog.severity).toBe(eventData.severity);
          expect(auditLog.ipAddress).toBe(eventData.ipAddress);
          expect(auditLog.userAgent).toBe(eventData.userAgent);
          expect(auditLog.endpoint).toBe(eventData.endpoint);
          expect(auditLog.method).toBe(eventData.method);
          expect(auditLog.statusCode).toBe(eventData.statusCode);
          expect(auditLog.message).toBe(eventData.message);

          // Verify timestamp is within expected range
          expect(auditLog.timestamp).toBeInstanceOf(Date);
          expect(auditLog.timestamp.getTime()).toBeGreaterThanOrEqual(beforeTimestamp.getTime());
          expect(auditLog.timestamp.getTime()).toBeLessThanOrEqual(afterTimestamp.getTime());

          // Verify audit log is persisted in database
          const savedLog = await SecurityAuditLog.findById(auditLog._id);
          expect(savedLog).toBeDefined();
          expect(savedLog?.eventType).toBe(eventData.eventType);
          expect(savedLog?.ipAddress).toBe(eventData.ipAddress);
        }
      ),
      { numRuns: 5 }
    );
  }, 120000);

  it('should automatically flag high and critical severity events', async () => {
    await fc.assert(
      fc.asyncProperty(
        fc.record({
          eventType: eventTypeGenerator,
          severity: fc.constantFrom('high', 'critical'),
          ipAddress: ipAddressGenerator,
          message: fc.string({ minLength: 10, maxLength: 200 }).filter(s => s.trim().length >= 10),
        }),
        async (eventData) => {
          await SecurityAuditLog.deleteMany({});

          const auditLog = await securityService.logSecurityEvent(eventData);

          // Verify high/critical events are automatically flagged
          expect(auditLog.flagged).toBe(true);
          expect(auditLog.resolved).toBe(false);

          // Verify flagged status is persisted
          const savedLog = await SecurityAuditLog.findById(auditLog._id);
          expect(savedLog?.flagged).toBe(true);
        }
      ),
      { numRuns: 3 }
    );
  }, 120000);

  it('should detect and flag suspicious activity patterns for multiple failed logins', async () => {
    await fc.assert(
      fc.asyncProperty(
        ipAddressGenerator,
        fc.string({ minLength: 10, maxLength: 100 }).filter(s => s.trim().length >= 10),
        async (ipAddress, message) => {
          await SecurityAuditLog.deleteMany({});

          // Simulate multiple failed login attempts from same IP
          const failedLoginCount = 5 + Math.floor(Math.random() * 6); // 5-10 attempts
          
          for (let i = 0; i < failedLoginCount; i++) {
            await securityService.logSecurityEvent({
              eventType: 'login_failure',
              severity: 'medium',
              ipAddress,
              message: `${message} - attempt ${i + 1}`,
            });
          }

          // Verify suspicious activity was detected and logged
          const suspiciousActivityLogs = await SecurityAuditLog.find({
            eventType: 'suspicious_activity',
            ipAddress,
          });

          expect(suspiciousActivityLogs.length).toBeGreaterThan(0);
          
          const suspiciousLog = suspiciousActivityLogs[0];
          expect(suspiciousLog.severity).toMatch(/high|critical/);
          expect(suspiciousLog.flagged).toBe(true);
          expect(suspiciousLog.metadata?.pattern).toBe('multiple_failed_logins');
          expect(suspiciousLog.metadata?.occurrences).toBeGreaterThanOrEqual(5);
        }
      ),
      { numRuns: 2 }
    );
  }, 120000);

  it('should detect and flag suspicious activity patterns for rate limit violations', async () => {
    await fc.assert(
      fc.asyncProperty(
        ipAddressGenerator,
        fc.string({ minLength: 10, maxLength: 100 }).filter(s => s.trim().length >= 10),
        async (ipAddress, message) => {
          await SecurityAuditLog.deleteMany({});

          // Simulate multiple rate limit violations from same IP
          const violationCount = 3 + Math.floor(Math.random() * 3); // 3-5 violations
          
          for (let i = 0; i < violationCount; i++) {
            await securityService.logSecurityEvent({
              eventType: 'rate_limit_exceeded',
              severity: 'medium',
              ipAddress,
              message: `${message} - violation ${i + 1}`,
            });
          }

          // Verify suspicious activity was detected and logged
          const suspiciousActivityLogs = await SecurityAuditLog.find({
            eventType: 'suspicious_activity',
            ipAddress,
          });

          expect(suspiciousActivityLogs.length).toBeGreaterThan(0);
          
          const suspiciousLog = suspiciousActivityLogs[0];
          expect(suspiciousLog.severity).toBe('high');
          expect(suspiciousLog.flagged).toBe(true);
          expect(suspiciousLog.metadata?.pattern).toBe('excessive_rate_limiting');
          expect(suspiciousLog.metadata?.occurrences).toBeGreaterThanOrEqual(3);
        }
      ),
      { numRuns: 2 }
    );
  }, 120000);

  it('should detect and flag suspicious activity patterns for unauthorized access attempts', async () => {
    await fc.assert(
      fc.asyncProperty(
        ipAddressGenerator,
        fc.string({ minLength: 10, maxLength: 100 }).filter(s => s.trim().length >= 10),
        async (ipAddress, message) => {
          await SecurityAuditLog.deleteMany({});

          // Simulate multiple unauthorized access attempts from same IP
          const attemptCount = 3 + Math.floor(Math.random() * 3); // 3-5 attempts
          
          for (let i = 0; i < attemptCount; i++) {
            await securityService.logSecurityEvent({
              eventType: 'unauthorized_access',
              severity: 'high',
              ipAddress,
              message: `${message} - attempt ${i + 1}`,
            });
          }

          // Verify suspicious activity was detected and logged
          const suspiciousActivityLogs = await SecurityAuditLog.find({
            eventType: 'suspicious_activity',
            ipAddress,
          });

          expect(suspiciousActivityLogs.length).toBeGreaterThan(0);
          
          const suspiciousLog = suspiciousActivityLogs[0];
          expect(suspiciousLog.severity).toBe('critical');
          expect(suspiciousLog.flagged).toBe(true);
          expect(suspiciousLog.metadata?.pattern).toBe('repeated_unauthorized_access');
          expect(suspiciousLog.metadata?.occurrences).toBeGreaterThanOrEqual(3);
        }
      ),
      { numRuns: 2 }
    );
  }, 120000);

  it('should flag user accounts when critical suspicious activity is detected', async () => {
    await fc.assert(
      fc.asyncProperty(
        fc.record({
          firstName: fc.string({ minLength: 2, maxLength: 50 }).filter(s => s.trim().length > 1),
          lastName: fc.string({ minLength: 2, maxLength: 50 }).filter(s => s.trim().length > 1),
        }),
        ipAddressGenerator,
        fc.string({ minLength: 10, maxLength: 100 }).filter(s => s.trim().length >= 10),
        async (userData, ipAddress, message) => {
          await User.deleteMany({});
          await SecurityAuditLog.deleteMany({});

          const timestamp = Date.now();
          const random = Math.random().toString(36).substring(7);

          // Create a user
          const user = await User.create({
            ...userData,
            email: `user_${timestamp}_${random}@test.com`,
            passwordHash: 'hashedpassword',
            role: 'donor',
            location: {
              city: 'Test City',
              state: 'Test State',
              country: 'Test Country',
              coordinates: [0, 0],
            },
          });

          // Simulate critical suspicious activity (unauthorized access attempts)
          for (let i = 0; i < 3; i++) {
            await securityService.logSecurityEvent({
              userId: user._id.toString(),
              eventType: 'unauthorized_access',
              severity: 'high',
              ipAddress,
              message: `${message} - attempt ${i + 1}`,
            });
          }

          // Verify user account was flagged
          const flaggedUser = await User.findById(user._id);
          expect(flaggedUser).toBeDefined();
          expect(flaggedUser?.security?.flagged).toBe(true);
          expect(flaggedUser?.security?.flaggedAt).toBeInstanceOf(Date);
          expect(flaggedUser?.security?.flagReason).toBe('repeated_unauthorized_access');
        }
      ),
      { numRuns: 2 }
    );
  }, 120000);

  it('should generate comprehensive security metrics for any time range', async () => {
    await fc.assert(
      fc.asyncProperty(
        fc.array(securityEventGenerator, { minLength: 5, maxLength: 20 }),
        async (events) => {
          await SecurityAuditLog.deleteMany({});

          const startTime = new Date();
          
          // Log multiple security events
          for (const event of events) {
            await securityService.logSecurityEvent(event);
          }

          const endTime = new Date();

          // Get security metrics
          const metrics = await securityService.getSecurityMetrics({
            start: startTime,
            end: endTime,
          });

          // Verify metrics are comprehensive
          expect(metrics.totalEvents).toBeGreaterThanOrEqual(events.length);
          expect(metrics.eventsByType).toBeDefined();
          expect(Object.keys(metrics.eventsByType).length).toBeGreaterThan(0);
          expect(metrics.eventsBySeverity).toBeDefined();
          expect(Object.keys(metrics.eventsBySeverity).length).toBeGreaterThan(0);
          expect(metrics.topThreats).toBeDefined();
          expect(Array.isArray(metrics.topThreats)).toBe(true);
          expect(metrics.recentIncidents).toBeDefined();
          expect(Array.isArray(metrics.recentIncidents)).toBe(true);

          // Verify event counts match
          const totalEventsByType = (Object.values(metrics.eventsByType) as number[]).reduce(
            (sum, count) => sum + count,
            0
          );
          expect(totalEventsByType).toBe(metrics.totalEvents);
        }
      ),
      { numRuns: 2 }
    );
  }, 120000);

  it('should generate compliance reports with all required security data', async () => {
    await fc.assert(
      fc.asyncProperty(
        fc.array(
          fc.record({
            eventType: eventTypeGenerator,
            severity: severityGenerator,
            ipAddress: ipAddressGenerator,
            message: fc.string({ minLength: 10, maxLength: 200 }).filter(s => s.trim().length >= 10),
          }),
          { minLength: 10, maxLength: 30 }
        ),
        async (events) => {
          await SecurityAuditLog.deleteMany({});

          const startTime = new Date();
          
          // Log multiple security events
          for (const event of events) {
            await securityService.logSecurityEvent(event);
          }

          const endTime = new Date();

          // Generate compliance report
          const report = await securityService.generateComplianceReport({
            start: startTime,
            end: endTime,
          });

          // Verify report structure
          expect(report.reportDate).toBeInstanceOf(Date);
          expect(report.period.start).toEqual(startTime);
          expect(report.period.end).toEqual(endTime);

          // Verify summary section
          expect(report.summary).toBeDefined();
          expect(report.summary.totalSecurityEvents).toBeGreaterThanOrEqual(events.length);
          expect(typeof report.summary.criticalIncidents).toBe('number');
          expect(typeof report.summary.resolvedIncidents).toBe('number');
          expect(typeof report.summary.unresolvedIncidents).toBe('number');
          expect(typeof report.summary.averageResolutionTime).toBe('number');

          // Verify authentication section
          expect(report.authentication).toBeDefined();
          expect(typeof report.authentication.totalLoginAttempts).toBe('number');
          expect(typeof report.authentication.successfulLogins).toBe('number');
          expect(typeof report.authentication.failedLogins).toBe('number');
          expect(typeof report.authentication.suspiciousLogins).toBe('number');

          // Verify data access section
          expect(report.dataAccess).toBeDefined();
          expect(typeof report.dataAccess.totalDataAccess).toBe('number');
          expect(typeof report.dataAccess.unauthorizedAttempts).toBe('number');
          expect(typeof report.dataAccess.dataModifications).toBe('number');

          // Verify violations section
          expect(report.violations).toBeDefined();
          expect(typeof report.violations.rateLimitExceeded).toBe('number');
          expect(typeof report.violations.securityViolations).toBe('number');
          expect(typeof report.violations.accountLockouts).toBe('number');

          // Verify top risks section
          expect(report.topRisks).toBeDefined();
          expect(Array.isArray(report.topRisks)).toBe(true);
        }
      ),
      { numRuns: 1 }
    );
  }, 120000);

  it('should maintain audit trail integrity across all operations', async () => {
    await fc.assert(
      fc.asyncProperty(
        fc.array(securityEventGenerator, { minLength: 3, maxLength: 10 }),
        async (events) => {
          await SecurityAuditLog.deleteMany({});

          const logIds: string[] = [];

          // Log events and collect IDs
          for (const event of events) {
            const log = await securityService.logSecurityEvent(event);
            logIds.push(log._id.toString());
          }

          // Verify all logs are retrievable and unchanged
          for (const logId of logIds) {
            const retrievedLog = await SecurityAuditLog.findById(logId);
            expect(retrievedLog).toBeDefined();
            expect(retrievedLog?._id.toString()).toBe(logId);
            expect(retrievedLog?.timestamp).toBeInstanceOf(Date);
          }

          // Verify total count matches
          const totalLogs = await SecurityAuditLog.countDocuments({});
          expect(totalLogs).toBeGreaterThanOrEqual(events.length);
        }
      ),
      { numRuns: 2 }
    );
  }, 120000);
});
