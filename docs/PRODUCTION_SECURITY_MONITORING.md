# Production Security and Monitoring Configuration

## Overview

This document describes the production security hardening and monitoring infrastructure implemented for the Blood Donation Platform. All configurations follow healthcare industry best practices and HIPAA compliance guidelines.

## Table of Contents

1. [SSL/TLS Configuration](#ssltls-configuration)
2. [Security Headers](#security-headers)
3. [CORS Policies](#cors-policies)
4. [Rate Limiting and DDoS Protection](#rate-limiting-and-ddos-protection)
5. [Production Logging](#production-logging)
6. [Monitoring and Alerting](#monitoring-and-alerting)
7. [Security Best Practices](#security-best-practices)

## SSL/TLS Configuration

### Certificate Setup

The platform enforces HTTPS/WSS for all communications in production:

**Nginx SSL Configuration** (`nginx/nginx.conf`):
```nginx
# SSL protocols and ciphers
ssl_protocols TLSv1.2 TLSv1.3;
ssl_ciphers 'ECDHE-ECDSA-AES128-GCM-SHA256:ECDHE-RSA-AES128-GCM-SHA256:ECDHE-ECDSA-AES256-GCM-SHA384:ECDHE-RSA-AES256-GCM-SHA384';
ssl_prefer_server_ciphers off;

# SSL session optimization
ssl_session_cache shared:SSL:10m;
ssl_session_timeout 10m;

# OCSP stapling
ssl_stapling on;
ssl_stapling_verify on;
```

**Features:**
- TLS 1.2 and 1.3 only (TLS 1.0/1.1 disabled)
- Strong cipher suites (ECDHE with AES-GCM)
- Perfect Forward Secrecy (PFS)
- OCSP stapling for certificate validation
- Session caching for performance

### HTTPS Enforcement

**Application-Level Enforcement** (`server/src/middleware/security.ts`):
```typescript
export const enforceHTTPS = (req, res, next) => {
  if (config.NODE_ENV === 'production') {
    const isSecure = req.secure || 
                     req.headers['x-forwarded-proto'] === 'https';
    
    if (!isSecure) {
      return res.redirect(301, `https://${req.hostname}${req.url}`);
    }
    
    // Add HSTS header
    res.setHeader('Strict-Transport-Security', 
                  'max-age=31536000; includeSubDomains; preload');
  }
  next();
};
```

**HTTP to HTTPS Redirect** (Nginx):
```nginx
server {
    listen 80;
    location / {
        return 301 https://$host$request_uri;
    }
}
```

### WebSocket Security (WSS)

WebSocket connections are enforced to use WSS protocol:

```typescript
export const enforceWSS = (req, res, next) => {
  if (config.NODE_ENV === 'production' && 
      req.headers.upgrade === 'websocket') {
    const isSecure = req.secure || 
                     req.headers['x-forwarded-proto'] === 'https';
    
    if (!isSecure) {
      return res.status(426).json({
        error: 'Upgrade Required',
        message: 'WebSocket connections must use WSS protocol'
      });
    }
  }
  next();
};
```

## Security Headers

### Helmet Configuration

Comprehensive security headers via Helmet middleware:

```typescript
helmet({
  contentSecurityPolicy: {
    directives: {
      defaultSrc: ["'self'"],
      styleSrc: ["'self'", "'unsafe-inline'", 'https://fonts.googleapis.com'],
      fontSrc: ["'self'", 'https://fonts.gstatic.com'],
      imgSrc: ["'self'", 'data:', 'https:'],
      scriptSrc: ["'self'"],
      connectSrc: ["'self'", 'ws:', 'wss:'],
      frameSrc: ["'none'"],
      objectSrc: ["'none'"],
      upgradeInsecureRequests: [],
    },
  },
  hsts: {
    maxAge: 31536000,
    includeSubDomains: true,
    preload: true,
  },
})
```

### Additional Security Headers

**Nginx Configuration**:
```nginx
add_header X-Frame-Options "SAMEORIGIN" always;
add_header X-Content-Type-Options "nosniff" always;
add_header X-XSS-Protection "1; mode=block" always;
add_header Referrer-Policy "strict-origin-when-cross-origin" always;
add_header Permissions-Policy "geolocation=(self), microphone=(), camera=()" always;
```

**Application Middleware**:
```typescript
export const securityHeaders = (req, res, next) => {
  res.removeHeader('X-Powered-By');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('X-XSS-Protection', '1; mode=block');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Permissions-Policy', 'geolocation=(self), microphone=(), camera=()');
  next();
};
```

### Header Security Features

| Header | Purpose | Configuration |
|--------|---------|---------------|
| `Strict-Transport-Security` | Force HTTPS for 1 year | `max-age=31536000; includeSubDomains; preload` |
| `X-Frame-Options` | Prevent clickjacking | `DENY` |
| `X-Content-Type-Options` | Prevent MIME sniffing | `nosniff` |
| `X-XSS-Protection` | Enable XSS filter | `1; mode=block` |
| `Content-Security-Policy` | Control resource loading | Strict CSP directives |
| `Referrer-Policy` | Control referrer information | `strict-origin-when-cross-origin` |
| `Permissions-Policy` | Control browser features | Geolocation only for self |

## CORS Policies

### CORS Configuration

Strict CORS policy for production:

```typescript
cors({
  origin: function (origin, callback) {
    const allowedOrigins = config.CORS_ORIGIN.split(',').map(o => o.trim());
    
    if (!origin || allowedOrigins.includes(origin)) {
      return callback(null, true);
    }
    
    return callback(new Error('Not allowed by CORS'));
  },
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'DELETE', 'PATCH', 'OPTIONS'],
  allowedHeaders: [
    'Origin',
    'X-Requested-With',
    'Content-Type',
    'Accept',
    'Authorization',
    'Cache-Control',
    'Pragma',
  ],
  exposedHeaders: ['X-Total-Count', 'X-Page-Count'],
})
```

### Nginx CORS Headers

```nginx
add_header Access-Control-Allow-Origin "https://blood-donation-platform.com" always;
add_header Access-Control-Allow-Methods "GET, POST, PUT, DELETE, OPTIONS" always;
add_header Access-Control-Allow-Headers "Authorization, Content-Type" always;
add_header Access-Control-Allow-Credentials "true" always;
```

## Rate Limiting and DDoS Protection

### Multi-Layer Rate Limiting

#### 1. Nginx Rate Limiting

**Zone Configuration**:
```nginx
limit_req_zone $binary_remote_addr zone=api_limit:10m rate=10r/s;
limit_req_zone $binary_remote_addr zone=auth_limit:10m rate=5r/m;
limit_conn_zone $binary_remote_addr zone=conn_limit:10m;
```

**Application**:
```nginx
location /api/ {
    limit_req zone=api_limit burst=20 nodelay;
    limit_conn conn_limit 10;
}

location /api/auth/ {
    limit_req zone=auth_limit burst=5 nodelay;
    limit_conn conn_limit 5;
}
```

#### 2. Express Rate Limiting

**General API Rate Limiter**:
```typescript
export const apiRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 100, // 100 requests per window
  message: {
    error: 'Too many requests from this IP, please try again later.',
    retryAfter: 900,
  },
  standardHeaders: true,
  legacyHeaders: false,
});
```

**Authentication Rate Limiter**:
```typescript
export const authRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 5, // 5 login attempts per window
  message: 'Too many authentication attempts, please try again later.',
});
```

### Rate Limiting Strategy

| Endpoint Type | Nginx Limit | Express Limit | Purpose |
|---------------|-------------|---------------|---------|
| General API | 10 req/s | 100 req/15min | Prevent API abuse |
| Authentication | 5 req/min | 5 req/15min | Prevent brute force |
| WebSocket | No limit | Connection-based | Real-time communication |
| Health Check | No limit | No limit | Monitoring |

### DDoS Protection Features

1. **Connection Limiting**: Max 10 concurrent connections per IP
2. **Request Rate Limiting**: Tiered limits by endpoint sensitivity
3. **Burst Handling**: Allow short bursts with `nodelay` flag
4. **IP-Based Tracking**: Use `$binary_remote_addr` for efficiency
5. **Automatic Blocking**: 429 responses for exceeded limits

## Production Logging

### Winston Logger Configuration

**Log Levels**:
- `error`: Error events (0)
- `warn`: Warning events (1)
- `info`: Informational messages (2)
- `http`: HTTP request logs (3)
- `debug`: Debug information (4)

**Log Transports**:

1. **Console**: All environments
2. **Error Log**: Production errors only (`logs/error-YYYY-MM-DD.log`)
3. **Combined Log**: All production logs (`logs/combined-YYYY-MM-DD.log`)
4. **Access Log**: HTTP requests (`logs/access-YYYY-MM-DD.log`)

**Log Rotation**:
- Daily rotation by date
- Max file size: 20MB
- Retention: 30 days (errors), 14 days (combined), 7 days (access)

### Structured Logging

**Log Format**:
```json
{
  "timestamp": "2024-01-15 10:30:45",
  "level": "info",
  "message": "User logged in",
  "userId": "user123",
  "correlationId": "req-abc-123",
  "context": {
    "ip": "192.168.1.1",
    "userAgent": "Mozilla/5.0..."
  }
}
```

### HTTP Request Logging

**Morgan Integration**:
```typescript
const productionFormat =
  ':remote-addr - :user-id [:date[clf]] ":method :url HTTP/:http-version" ' +
  ':status :res[content-length] ":referrer" ":user-agent" ' +
  'correlation-id=:correlation-id response-time=:response-time ms';
```

**Logged Information**:
- Remote IP address
- User ID (if authenticated)
- Request method and URL
- HTTP version
- Response status code
- Response size
- Referrer and User-Agent
- Correlation ID for request tracking
- Response time in milliseconds

### Security Event Logging

**Logged Security Events**:
- Failed authentication attempts
- Rate limit violations
- Suspicious requests (4xx errors on sensitive endpoints)
- Server errors (5xx)
- Input validation failures
- Injection attempt detection

**Example**:
```typescript
logSecurityEvent('failed_authentication', 'medium', {
  ip: req.ip,
  path: req.path,
  method: req.method,
  userAgent: req.get('user-agent'),
  correlationId: req.correlationId,
});
```

## Monitoring and Alerting

### Production Monitoring Service

**System Metrics Collected**:
- CPU usage percentage
- Memory usage (total, free, used, percentage)
- System uptime
- Load average
- Database connection status
- Redis connection status

**Monitoring Interval**: 60 seconds

**Alert Thresholds**:
- CPU usage > 80%
- Memory usage > 85%
- Database connection lost
- Redis connection lost

### Health Check Endpoints

#### 1. Basic Health Check
```
GET /api/health
```
Returns basic health status with monitoring metrics.

#### 2. Detailed Health Check
```
GET /api/health/detailed
```
Returns comprehensive health data (admin only).

#### 3. Liveness Probe
```
GET /api/health/liveness
```
Kubernetes liveness probe - checks if process is running.

#### 4. Readiness Probe
```
GET /api/health/readiness
```
Kubernetes readiness probe - checks if service can handle traffic.

### Monitoring Dashboard

Access comprehensive monitoring at:
```
GET /api/health/dashboard
```

**Dashboard Includes**:
- System status and uptime
- Service health (API, database, Redis, WebSocket)
- Performance metrics
- Recovery action history
- Circuit breaker statuses
- Database health and slow queries
- Error rates and response times

### Log Aggregation

**Recommended Setup**:

1. **ELK Stack** (Elasticsearch, Logstash, Kibana)
   - Centralized log storage
   - Real-time log analysis
   - Custom dashboards and visualizations

2. **CloudWatch Logs** (AWS)
   - Automatic log collection
   - Metric filters and alarms
   - Integration with AWS services

3. **Datadog** (SaaS)
   - Application performance monitoring
   - Log management
   - Infrastructure monitoring

### Alerting Configuration

**Critical Alerts** (Immediate notification):
- Database connection failure
- Server crashes
- High error rates (>5%)
- SSL certificate expiration (<7 days)

**Warning Alerts** (Notification within 15 minutes):
- High CPU usage (>80%)
- High memory usage (>85%)
- Slow response times (>2s)
- Failed authentication attempts (>10/min)

**Info Alerts** (Daily summary):
- Backup completion status
- System health summary
- Usage statistics

## Security Best Practices

### 1. Input Validation and Sanitization

**XSS Prevention**:
```typescript
export const sanitizeInput = (req, res, next) => {
  // Remove script tags, event handlers, javascript: protocol
  // Sanitize body, query, and params
};
```

**Injection Prevention**:
```typescript
export const preventInjection = (req, res, next) => {
  // Check for MongoDB operators ($where, $ne, etc.)
  // Check for SQL injection patterns
  // Block requests with malicious content
};
```

### 2. Authentication Security

- JWT tokens with short expiration (15 minutes)
- Refresh tokens in HttpOnly cookies
- Secure session management with Redis
- Rate limiting on authentication endpoints
- Account lockout after failed attempts

### 3. Data Encryption

- AES-256-GCM for data at rest
- TLS 1.2/1.3 for data in transit
- Encrypted database connections
- Secure key management

### 4. Regular Security Audits

**Weekly**:
- Review security logs
- Check for failed authentication attempts
- Monitor rate limit violations

**Monthly**:
- Update dependencies (`npm audit fix`)
- Review access logs
- Test backup restoration

**Quarterly**:
- Rotate secrets and keys
- Security penetration testing
- Review and update security policies

### 5. Incident Response

**Detection**:
- Automated monitoring and alerting
- Log analysis for suspicious patterns
- Real-time security event tracking

**Response**:
1. Identify and isolate affected systems
2. Analyze logs and determine scope
3. Implement fixes and patches
4. Document incident and lessons learned
5. Update security measures

## Configuration Checklist

### Pre-Production

- [ ] SSL/TLS certificates obtained and installed
- [ ] Environment variables configured
- [ ] Secrets generated and stored securely
- [ ] CORS origins configured for production domain
- [ ] Rate limiting thresholds reviewed
- [ ] Logging directories created with proper permissions
- [ ] Monitoring service configured
- [ ] Alert notifications set up

### Post-Deployment

- [ ] Verify HTTPS enforcement
- [ ] Test rate limiting
- [ ] Confirm security headers present
- [ ] Check log file rotation
- [ ] Verify monitoring metrics collection
- [ ] Test health check endpoints
- [ ] Confirm backup automation
- [ ] Review initial security logs

## Maintenance

### Daily
- Monitor system health dashboard
- Review critical alerts
- Check error logs

### Weekly
- Review security event logs
- Analyze performance metrics
- Check backup completion

### Monthly
- Update dependencies
- Review and rotate logs
- Test disaster recovery procedures

### Quarterly
- Rotate secrets and keys
- Security audit
- Update SSL certificates (if needed)

## Support and Resources

### Documentation
- [Production Deployment Guide](./PRODUCTION_DEPLOYMENT.md)
- [Backup and Disaster Recovery](../server/docs/BACKUP_DISASTER_RECOVERY_SUMMARY.md)
- [Business Continuity Plan](../BUSINESS_CONTINUITY_PLAN.md)

### External Resources
- [OWASP Security Guidelines](https://owasp.org/)
- [Mozilla SSL Configuration Generator](https://ssl-config.mozilla.org/)
- [Nginx Security Best Practices](https://nginx.org/en/docs/http/ngx_http_ssl_module.html)

### Monitoring Tools
- Sentry: Error tracking and monitoring
- Prometheus + Grafana: Metrics and visualization
- ELK Stack: Log aggregation and analysis
- UptimeRobot: Uptime monitoring

## Conclusion

This production security and monitoring configuration provides comprehensive protection for the Blood Donation Platform. Regular maintenance, monitoring, and updates are essential to maintain security posture and system reliability.

For questions or issues, contact the DevOps team or refer to the documentation links above.
