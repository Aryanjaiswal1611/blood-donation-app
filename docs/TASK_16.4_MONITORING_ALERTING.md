# Task 16.4: Production Monitoring and Alerting Implementation

## Overview

This document describes the comprehensive production monitoring and alerting system implemented for the Blood Donation Platform. The system provides real-time visibility into application performance, business metrics, system health, and automated alerting for critical events.

## Implementation Summary

### Components Implemented

1. **Application Performance Monitoring (APM) Service**
   - Real-time request tracking and performance metrics
   - Response time percentiles (p50, p95, p99)
   - Endpoint-specific performance analysis
   - Error tracking and categorization
   - Slow request detection and logging

2. **Business Metrics Service**
   - Blood donation platform-specific metrics
   - User engagement and donor activity tracking
   - Donation funnel analysis
   - Blood type supply/demand analysis
   - Geographic distribution insights

3. **Alerting Service**
   - Automated alert generation based on configurable rules
   - Multi-severity alert levels (critical, high, medium, low, info)
   - Alert categorization (system, security, performance, business, database)
   - Cooldown periods to prevent alert fatigue
   - Email notifications for critical alerts
   - Alert resolution tracking and history

4. **Log Analysis Service**
   - Centralized log aggregation and analysis
   - Error pattern detection and trending
   - Performance insights from logs
   - Security event analysis
   - Log search and filtering capabilities
   - Export functionality for compliance

5. **Monitoring API Routes**
   - RESTful endpoints for all monitoring data
   - Admin-only access with authentication
   - Comprehensive dashboard endpoint
   - Real-time metrics retrieval

## Architecture

### Service Integration

```
┌─────────────────────────────────────────────────────────────┐
│                     Express Application                      │
├─────────────────────────────────────────────────────────────┤
│                                                               │
│  ┌──────────────┐  ┌──────────────┐  ┌──────────────┐      │
│  │ APM Tracking │  │ Correlation  │  │ HTTP Logger  │      │
│  │  Middleware  │  │      ID      │  │  Middleware  │      │
│  └──────┬───────┘  └──────┬───────┘  └──────┬───────┘      │
│         │                  │                  │              │
│         └──────────────────┴──────────────────┘              │
│                            │                                 │
│         ┌──────────────────▼──────────────────┐             │
│         │      Monitoring Services Layer       │             │
│         ├──────────────────────────────────────┤             │
│         │                                      │             │
│         │  ┌────────────┐  ┌────────────┐    │             │
│         │  │ APM Service│  │  Business  │    │             │
│         │  │            │  │  Metrics   │    │             │
│         │  └─────┬──────┘  └─────┬──────┘    │             │
│         │        │               │            │             │
│         │  ┌─────▼──────┐  ┌────▼──────┐    │             │
│         │  │  Alerting  │  │    Log    │    │             │
│         │  │  Service   │  │  Analysis │    │             │
│         │  └────────────┘  └───────────┘    │             │
│         │                                      │             │
│         └──────────────────────────────────────┘             │
│                            │                                 │
│         ┌──────────────────▼──────────────────┐             │
│         │      Monitoring API Routes           │             │
│         │  /api/monitoring/*                   │             │
│         └──────────────────────────────────────┘             │
│                                                               │
└─────────────────────────────────────────────────────────────┘
```

## Features

### 1. Application Performance Monitoring (APM)

#### Metrics Collected

- **Request Metrics**
  - Total requests
  - Successful requests (2xx, 3xx)
  - Failed requests (4xx, 5xx)
  - Average response time
  - Response time percentiles (p50, p95, p99)

- **Endpoint Performance**
  - Request count per endpoint
  - Average response time per endpoint
  - Error rate per endpoint
  - Slow request identification

- **Error Tracking**
  - Total errors
  - Errors by type
  - Errors by status code
  - Recent error details

#### API Endpoints

```
GET /api/monitoring/apm/metrics          - Get APM metrics summary
GET /api/monitoring/apm/slow-requests    - Get slow requests
GET /api/monitoring/apm/errors           - Get error summary
```

#### Usage Example

```typescript
// APM automatically tracks all requests via middleware
// Access metrics programmatically:
const metrics = apmService.getMetricsSummary();
console.log(`Average response time: ${metrics.requests.averageResponseTime}ms`);
console.log(`P95 response time: ${metrics.requests.p95}ms`);
```

### 2. Business Metrics Tracking

#### Metrics Collected

- **User Metrics**
  - Total users (donors, seekers, admins)
  - Active users today
  - New users this week
  - User growth trends

- **Donation Metrics**
  - Total blood requests
  - Active requests
  - Fulfilled requests
  - Emergency requests
  - Success rate

- **Matching Metrics**
  - Total matches
  - Average matches per request
  - Acceptance rate
  - Average distance between donors and seekers

- **Communication Metrics**
  - Active chat rooms
  - Total messages
  - Average messages per room
  - Response times

- **Donor Engagement**
  - Available donors
  - Donors in cooldown
  - Average trust score
  - Top performers (5+ donations)

- **Geographic Analysis**
  - Top cities by request count
  - Blood type coverage by region
  - Supply/demand ratios

#### API Endpoints

```
GET /api/monitoring/business/metrics          - Get comprehensive business metrics
GET /api/monitoring/business/funnel           - Get donation funnel analysis
GET /api/monitoring/business/blood-demand     - Get blood type demand analysis
GET /api/monitoring/business/donor-engagement - Get donor engagement metrics
```

#### Usage Example

```typescript
// Get business metrics
const metrics = await businessMetricsService.getBusinessMetrics();

// Analyze donation funnel
const funnel = await businessMetricsService.getDonationFunnel(30); // Last 30 days
console.log(`Conversion rate: ${funnel.conversionRate}%`);

// Check blood supply
const demand = await businessMetricsService.getBloodTypeDemand();
const critical = demand.filter(d => d.supplyDemandRatio < 0.5);
console.log(`Critical blood types: ${critical.map(d => d.bloodType).join(', ')}`);
```

### 3. Automated Alerting

#### Alert Severity Levels

- **Critical**: Immediate action required (database down, system crash)
- **High**: Urgent attention needed (high CPU, failed auth spike)
- **Medium**: Should be addressed soon (slow responses, low blood supply)
- **Low**: Informational, monitor (minor issues)
- **Info**: General information (system events)

#### Alert Categories

- **System**: CPU, memory, uptime issues
- **Security**: Authentication failures, suspicious activity
- **Performance**: Slow responses, high error rates
- **Business**: Low blood supply, unfulfilled emergency requests
- **Database**: Connection issues, slow queries

#### Default Alert Rules

1. **High CPU Usage** (>80%)
   - Severity: High
   - Cooldown: 15 minutes
   - Notifications: Email + Log

2. **High Memory Usage** (>85%)
   - Severity: High
   - Cooldown: 15 minutes
   - Notifications: Email + Log

3. **Database Connection Lost**
   - Severity: Critical
   - Cooldown: 5 minutes
   - Notifications: Email + Log

4. **High Error Rate** (>5%)
   - Severity: High
   - Cooldown: 10 minutes
   - Notifications: Email + Log

5. **Slow Response Time** (>2 seconds)
   - Severity: Medium
   - Cooldown: 20 minutes
   - Notifications: Log

6. **Failed Authentication Spike** (>10 attempts)
   - Severity: High
   - Cooldown: 10 minutes
   - Notifications: Email + Log

7. **Low Blood Supply** (supply/demand ratio <0.5)
   - Severity: Medium
   - Cooldown: 60 minutes
   - Notifications: Email + Log

8. **Emergency Request Unfulfilled** (>30 minutes old)
   - Severity: Critical
   - Cooldown: 15 minutes
   - Notifications: Email + Log

#### API Endpoints

```
GET  /api/monitoring/alerts                - Get active alerts
GET  /api/monitoring/alerts/history        - Get alert history
GET  /api/monitoring/alerts/statistics     - Get alert statistics
POST /api/monitoring/alerts/:id/resolve    - Resolve an alert
```

#### Usage Example

```typescript
// Create custom alert
await alertingService.createAlert(
  'high',
  'business',
  'Low O- Blood Supply',
  'O- blood type has only 2 available donors',
  { bloodType: 'O-', availableDonors: 2 }
);

// Add custom alert rule
alertingService.addAlertRule({
  id: 'custom_business_rule',
  name: 'High Request Volume',
  condition: (data) => data.requestsPerHour > 100,
  severity: 'medium',
  category: 'business',
  cooldown: 30,
  notificationChannels: ['email', 'log'],
});

// Evaluate rules with current data
await alertingService.evaluateRules({
  cpuUsage: 85,
  memoryUsage: 90,
  errorRate: 6,
  requestsPerHour: 120,
});
```

### 4. Log Aggregation and Analysis

#### Features

- **Log Analysis**
  - Total entries by log level
  - Error pattern detection
  - Top errors with counts
  - Time distribution analysis
  - Slow request identification
  - Security event tracking

- **Log Search**
  - Full-text search across logs
  - Filter by log level
  - Date range filtering
  - Pagination support

- **Error Analysis**
  - Error trends (increasing/decreasing/stable)
  - Errors by day
  - Top errors with last occurrence
  - Error rate calculation

- **Performance Insights**
  - Slow requests by endpoint
  - Average response times
  - P95 response times
  - Request distribution by endpoint

- **Security Insights**
  - Total security events
  - Events by type
  - Suspicious IP addresses
  - Failed authentication attempts
  - Rate limit violations

#### API Endpoints

```
GET /api/monitoring/logs/analyze      - Analyze logs for specific date
GET /api/monitoring/logs/search       - Search logs with filters
GET /api/monitoring/logs/errors       - Get error summary
GET /api/monitoring/logs/performance  - Get performance insights
GET /api/monitoring/logs/security     - Get security insights
```

#### Usage Example

```typescript
// Analyze today's logs
const analysis = await logAnalysisService.analyzeLogs();
console.log(`Total log entries: ${analysis.totalEntries}`);
console.log(`Errors: ${analysis.byLevel.error}`);

// Search for specific errors
const results = await logAnalysisService.searchLogs('database connection', {
  level: 'error',
  startDate: '2024-01-01',
  endDate: '2024-01-31',
  page: 1,
  pageSize: 50,
});

// Get error trends
const errorSummary = await logAnalysisService.getErrorSummary(7);
console.log(`Error trend: ${errorSummary.errorTrend}`);
console.log(`Total errors: ${errorSummary.totalErrors}`);

// Get security insights
const security = await logAnalysisService.getSecurityInsights(7);
console.log(`Failed auth attempts: ${security.failedAuthAttempts}`);
console.log(`Suspicious IPs: ${security.suspiciousIPs.length}`);
```

### 5. Comprehensive Monitoring Dashboard

#### Dashboard Endpoint

```
GET /api/monitoring/dashboard
```

Returns consolidated data from all monitoring services:

```json
{
  "apm": {
    "requests": {
      "total": 10000,
      "successful": 9500,
      "failed": 500,
      "averageResponseTime": 250,
      "p50": 200,
      "p95": 500,
      "p99": 1000
    },
    "endpoints": { ... },
    "errors": { ... }
  },
  "business": {
    "users": { ... },
    "donations": { ... },
    "matching": { ... },
    "donors": { ... }
  },
  "alerts": {
    "active": [ ... ],
    "statistics": { ... }
  },
  "system": {
    "status": "healthy",
    "metrics": { ... }
  },
  "errors": {
    "totalErrors": 150,
    "errorTrend": "decreasing",
    "topErrors": [ ... ]
  },
  "timestamp": "2024-01-15T10:30:00.000Z"
}
```

## Configuration

### Environment Variables

```bash
# Monitoring Configuration
ADMIN_EMAIL=admin@blood-donation-platform.com
AUTO_BACKUP_ENABLED=true
AUTO_BACKUP_INTERVAL_HOURS=24

# APM Configuration
APM_ENABLED=true
APM_AGGREGATION_INTERVAL_MS=300000  # 5 minutes

# Alerting Configuration
ALERT_EMAIL_ENABLED=true
ALERT_WEBHOOK_URL=https://your-webhook-url.com

# Log Configuration
LOG_LEVEL=info
LOG_RETENTION_DAYS=30
```

### Monitoring Thresholds

Customize alert thresholds in `server/src/services/alertingService.ts`:

```typescript
{
  id: 'high_cpu_usage',
  name: 'High CPU Usage',
  condition: (data) => data.cpuUsage > 80,  // Adjust threshold
  severity: 'high',
  category: 'system',
  cooldown: 15,  // Adjust cooldown period
  notificationChannels: ['email', 'log'],
}
```

## Integration with Existing Systems

### Middleware Integration

The monitoring system integrates seamlessly with the existing middleware stack:

1. **Correlation ID Middleware**: Tracks requests across services
2. **APM Tracking Middleware**: Records performance metrics
3. **HTTP Logger Middleware**: Logs all HTTP requests
4. **Security Logger Middleware**: Logs security events

### Service Integration

Monitoring services are initialized in `app.ts`:

```typescript
// Start APM service in production
if (config.NODE_ENV === 'production') {
  apmService.startMonitoring();
  productionMonitoringService.startMonitoring();
}
```

### Automatic Monitoring

All API requests are automatically monitored without code changes:

- Performance metrics collected via middleware
- Errors logged automatically
- Alerts triggered based on configured rules
- Business events tracked via service calls

## Usage Guide

### For Administrators

#### Accessing the Monitoring Dashboard

1. Log in as an admin user
2. Navigate to `/api/monitoring/dashboard`
3. View comprehensive metrics and alerts

#### Viewing Active Alerts

```bash
curl -X GET https://your-domain.com/api/monitoring/alerts \
  -H "Authorization: Bearer YOUR_ADMIN_TOKEN"
```

#### Resolving Alerts

```bash
curl -X POST https://your-domain.com/api/monitoring/alerts/ALERT_ID/resolve \
  -H "Authorization: Bearer YOUR_ADMIN_TOKEN"
```

#### Searching Logs

```bash
curl -X GET "https://your-domain.com/api/monitoring/logs/search?query=error&level=error&days=7" \
  -H "Authorization: Bearer YOUR_ADMIN_TOKEN"
```

### For Developers

#### Adding Custom Business Metrics

```typescript
// Track custom business event
businessMetricsService.trackEvent('blood_request_created', {
  bloodType: 'O+',
  urgency: 'emergency',
  location: 'New York',
});
```

#### Creating Custom Alerts

```typescript
// Create alert programmatically
await alertingService.createAlert(
  'high',
  'business',
  'Custom Alert Title',
  'Custom alert message',
  { customData: 'value' }
);
```

#### Adding Custom Alert Rules

```typescript
alertingService.addAlertRule({
  id: 'my_custom_rule',
  name: 'My Custom Rule',
  condition: (data) => data.myMetric > threshold,
  severity: 'medium',
  category: 'business',
  cooldown: 20,
  notificationChannels: ['log'],
});
```

## Performance Considerations

### Memory Management

- APM service stores max 10,000 recent metrics
- Alerts limited to 1,000 active + 10,000 history
- Metrics aggregated every 5 minutes
- Old data automatically pruned

### Caching

- Business metrics cached for 5 minutes
- System metrics cached for 1 minute
- Log analysis results not cached (real-time)

### Scalability

- Monitoring services run in-process (no external dependencies)
- Can be extended to use external APM tools (Datadog, New Relic)
- Log aggregation can be offloaded to ELK stack or CloudWatch

## Testing

### Unit Tests

Comprehensive unit tests included for all services:

- `server/src/services/__tests__/apmService.test.ts`
- `server/src/services/__tests__/alertingService.test.ts`

Run tests:

```bash
cd server
npm test -- apmService
npm test -- alertingService
```

### Integration Testing

Test monitoring endpoints:

```bash
# Get dashboard data
curl -X GET http://localhost:5000/api/monitoring/dashboard \
  -H "Authorization: Bearer YOUR_ADMIN_TOKEN"

# Get business metrics
curl -X GET http://localhost:5000/api/monitoring/business/metrics \
  -H "Authorization: Bearer YOUR_ADMIN_TOKEN"
```

## Monitoring Best Practices

### 1. Regular Review

- Review dashboard daily
- Check active alerts
- Analyze error trends weekly
- Review performance metrics monthly

### 2. Alert Management

- Resolve alerts promptly
- Adjust thresholds based on patterns
- Add custom rules for business-specific needs
- Monitor alert fatigue (too many alerts)

### 3. Performance Optimization

- Investigate slow requests regularly
- Optimize endpoints with high error rates
- Monitor resource usage trends
- Plan capacity based on metrics

### 4. Security Monitoring

- Review security events daily
- Investigate suspicious IPs
- Monitor failed authentication attempts
- Track rate limit violations

### 5. Business Intelligence

- Track donation success rates
- Monitor blood supply/demand
- Analyze donor engagement
- Identify geographic gaps in coverage

## Troubleshooting

### High Memory Usage

If monitoring services consume too much memory:

1. Reduce `MAX_METRICS` in APM service
2. Reduce `MAX_ALERTS` in alerting service
3. Increase aggregation interval
4. Enable log rotation more frequently

### Missing Metrics

If metrics are not appearing:

1. Verify APM service is started
2. Check middleware order in `app.ts`
3. Verify admin authentication
4. Check browser console for errors

### Alerts Not Triggering

If alerts are not being created:

1. Verify alert rules are configured
2. Check cooldown periods
3. Verify email service configuration
4. Check alert evaluation frequency

### Log Analysis Errors

If log analysis fails:

1. Verify log directory exists
2. Check log file permissions
3. Verify log format is JSON
4. Check date format in queries

## Future Enhancements

### Planned Features

1. **External APM Integration**
   - Datadog integration
   - New Relic integration
   - Prometheus metrics export

2. **Advanced Analytics**
   - Machine learning for anomaly detection
   - Predictive alerting
   - Trend analysis and forecasting

3. **Enhanced Visualization**
   - Real-time dashboard UI
   - Custom chart builder
   - Export to PDF/Excel

4. **Webhook Notifications**
   - Slack integration
   - PagerDuty integration
   - Custom webhook support

5. **Distributed Tracing**
   - Request tracing across services
   - Performance bottleneck identification
   - Service dependency mapping

## Conclusion

The production monitoring and alerting system provides comprehensive visibility into the Blood Donation Platform's health, performance, and business metrics. With automated alerting, log analysis, and real-time metrics, administrators can proactively identify and resolve issues before they impact users.

## Related Documentation

- [Production Deployment Guide](./PRODUCTION_DEPLOYMENT.md)
- [Production Security Monitoring](./PRODUCTION_SECURITY_MONITORING.md)
- [Backup and Disaster Recovery](../server/docs/BACKUP_DISASTER_RECOVERY_SUMMARY.md)
- [System Monitoring Implementation](../server/docs/task-15.3-system-monitoring-implementation.md)

## Support

For questions or issues with the monitoring system:

1. Check this documentation
2. Review service logs in `logs/` directory
3. Contact the DevOps team
4. Create an issue in the project repository
