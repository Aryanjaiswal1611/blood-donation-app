import request from 'supertest';
import { App } from '../../app';
import { SecurityAuditLog } from '../../models/SecurityAuditLog';
import jwt from 'jsonwebtoken';
import { config } from '../../config/environment';
import mongoose from 'mongoose';

jest.mock('../../models/SecurityAuditLog');

describe('Security Monitoring Routes', () => {
  let app: App;
  let adminToken: string;

  beforeAll(() => {
    app = new App();
  });

  beforeEach(() => {
    jest.clearAllMocks();
    
    // Create admin token
    adminToken = jwt.sign(
      {
        userId: new mongoose.Types.ObjectId().toString(),
        email: 'admin@test.com',
        role: 'admin',
      },
      config.JWT_ACCESS_SECRET,
      { expiresIn: '1h' }
    );
  });

  describe('GET /api/security/metrics', () => {
    it('should return security metrics for admin users', async () => {
      const mockEvents = [
        {
          eventType: 'login_success',
          severity: 'low',
          flagged: false,
          timestamp: new Date(),
        },
        {
          eventType: 'login_failure',
          severity: 'medium',
          flagged: true,
          timestamp: new Date(),
        },
      ];

      (SecurityAuditLog.find as jest.Mock).mockReturnValue({
        sort: jest.fn().mockReturnValue({
          limit: jest.fn().mockResolvedValue([]),
        }),
      });
      (SecurityAuditLog.find as jest.Mock).mockResolvedValueOnce(mockEvents);
      (SecurityAuditLog.countDocuments as jest.Mock).mockResolvedValue(1);

      const response = await request(app.app)
        .get('/api/security/metrics')
        .set('Authorization', `Bearer ${adminToken}`)
        .query({
          startDate: '2024-01-01',
          endDate: '2024-01-31',
        });

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(response.body.data).toHaveProperty('totalEvents');
      expect(response.body.data).toHaveProperty('eventsByType');
      expect(response.body.data).toHaveProperty('eventsBySeverity');
    });

    it('should return 400 if date range is missing', async () => {
      const response = await request(app.app)
        .get('/api/security/metrics')
        .set('Authorization', `Bearer ${adminToken}`);

      expect(response.status).toBe(400);
    });
  });

  describe('GET /api/security/compliance-report', () => {
    it('should generate compliance report for admin users', async () => {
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
      ];

      (SecurityAuditLog.find as jest.Mock).mockResolvedValue(mockEvents);

      const response = await request(app.app)
        .get('/api/security/compliance-report')
        .set('Authorization', `Bearer ${adminToken}`)
        .query({
          startDate: '2024-01-01',
          endDate: '2024-01-31',
        });

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(response.body.data).toHaveProperty('reportDate');
      expect(response.body.data).toHaveProperty('summary');
      expect(response.body.data).toHaveProperty('authentication');
      expect(response.body.data).toHaveProperty('dataAccess');
      expect(response.body.data).toHaveProperty('violations');
    });
  });

  describe('GET /api/security/incidents/flagged', () => {
    it('should return flagged incidents', async () => {
      const mockIncidents = [
        {
          eventType: 'suspicious_activity',
          flagged: true,
          resolved: false,
          timestamp: new Date(),
        },
      ];

      (SecurityAuditLog.find as jest.Mock).mockReturnValue({
        sort: jest.fn().mockReturnValue({
          limit: jest.fn().mockResolvedValue(mockIncidents),
        }),
      });

      const response = await request(app.app)
        .get('/api/security/incidents/flagged')
        .set('Authorization', `Bearer ${adminToken}`)
        .query({ resolved: 'false' });

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(response.body.data).toEqual(mockIncidents);
    });
  });

  describe('PATCH /api/security/incidents/:id/resolve', () => {
    it('should resolve a security incident', async () => {
      const incidentId = new mongoose.Types.ObjectId().toString();
      const mockIncident = {
        _id: incidentId,
        resolved: false,
        metadata: {},
        save: jest.fn().mockResolvedValue(true),
      };

      (SecurityAuditLog.findById as jest.Mock).mockResolvedValue(mockIncident);
      (SecurityAuditLog as any).mockImplementation(() => ({
        save: jest.fn().mockResolvedValue(true),
      }));

      const response = await request(app.app)
        .patch(`/api/security/incidents/${incidentId}/resolve`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ resolution: 'False positive - verified' });

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(mockIncident.save).toHaveBeenCalled();
    });

    it('should return 400 if resolution is missing', async () => {
      const incidentId = new mongoose.Types.ObjectId().toString();

      const response = await request(app.app)
        .patch(`/api/security/incidents/${incidentId}/resolve`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({});

      expect(response.status).toBe(400);
    });
  });
});
