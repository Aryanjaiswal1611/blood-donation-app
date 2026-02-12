# Deployment Automation and Scaling Guide

## Overview

This document provides comprehensive guidance on automated deployment pipelines, horizontal scaling, load balancing, and deployment strategies for the Blood Donation Platform.

## Table of Contents

1. [Automated Deployment Pipelines](#automated-deployment-pipelines)
2. [Horizontal Scaling](#horizontal-scaling)
3. [Load Balancing and Traffic Management](#load-balancing-and-traffic-management)
4. [Deployment Strategies](#deployment-strategies)
5. [Rollback Procedures](#rollback-procedures)
6. [Auto-Scaling](#auto-scaling)
7. [Monitoring and Alerts](#monitoring-and-alerts)

## Automated Deployment Pipelines

### GitHub Actions Workflows

The platform includes three automated CI/CD workflows:

#### 1. Continuous Integration (`.github/workflows/ci.yml`)

Runs on every push and pull request:
- Linting and code quality checks
- Unit and integration tests
- Build verification
- Code coverage reporting

```bash
# Triggered automatically on push/PR
# Manual trigger: Not available
```

#### 2. Staging Deployment (`.github/workflows/staging-deploy.yml`)

Deploys to staging environment on `develop` branch:
- Runs full test suite
- Builds Docker images
- Deploys to staging server
- Runs smoke tests

```bash
# Triggered automatically on push to develop
# Manual trigger:
gh workflow run staging-deploy.yml
```

#### 3. Production Deployment (`.github/workflows/production-deploy.yml`)

Deploys to production with multiple strategies:
- Blue-Green deployment (default)
- Rolling deployment
- Canary deployment

```bash
# Triggered automatically on push to main or version tags
# Manual trigger with deployment strategy:
gh workflow run production-deploy.yml -f deployment_type=blue-green
gh workflow run production-deploy.yml -f deployment_type=rolling
gh workflow run production-deploy.yml -f deployment_type=canary
```

### Required GitHub Secrets

Configure these secrets in your GitHub repository:

```
# Docker Hub
DOCKER_USERNAME=your-docker-username
DOCKER_PASSWORD=your-docker-password

# Production Server
PROD_SSH_KEY=your-ssh-private-key
PROD_SSH_USER=deploy-user
PROD_SERVER_IP=your-server-ip

# Application Secrets
PROD_API_URL=https://api.blood-donation-platform.com
PROD_WS_URL=wss://api.blood-donation-platform.com
TEST_MONGODB_URI=mongodb://localhost:27017/test
TEST_REDIS_URL=redis://localhost:6379
TEST_JWT_SECRET=test-secret
TEST_JWT_REFRESH_SECRET=test-refresh-secret
```

### Pipeline Stages

1. **Validate**: Lint, test, security audit
2. **Build**: Create Docker images, push to registry
3. **Deploy**: Execute deployment strategy
4. **Verify**: Health checks, smoke tests
5. **Monitor**: Track deployment metrics
6. **Rollback**: Automatic rollback on failure

## Horizontal Scaling

### Scaling Configuration

The platform supports horizontal scaling with multiple API and client instances.

#### Using docker-compose.scale.yml

```bash
# Start with scaled configuration (3 API instances, 2 client instances)
docker-compose -f docker-compose.scale.yml up -d

# Scale API instances dynamically
docker-compose -f docker-compose.scale.yml up -d --scale api=5

# View running instances
docker-compose -f docker-compose.scale.yml ps
```

#### Architecture Components

**Database Layer (High Availability):**
- MongoDB Replica Set (1 primary + 2 secondaries)
- Redis Master-Replica configuration
- Automatic failover support

**Application Layer (Horizontal Scaling):**
- Multiple API instances (2-10 instances)
- Multiple Client instances (2+ instances)
- Stateless design for easy scaling

**Load Balancer:**
- Nginx with least-connections algorithm
- Health checks and automatic failover
- Connection pooling and keep-alive

### Scaling Limits

```yaml
# Resource limits per instance
API Instance:
  CPU: 1 core (limit), 0.5 core (reservation)
  Memory: 1GB (limit), 512MB (reservation)

Client Instance:
  CPU: 0.5 core (limit)
  Memory: 512MB (limit)
```

### Manual Scaling

```bash
# Scale up to 5 API instances
docker-compose -f docker-compose.scale.yml up -d --scale api=5

# Scale down to 2 API instances
docker-compose -f docker-compose.scale.yml up -d --scale api=2

# Reload nginx to update upstream configuration
docker-compose exec nginx nginx -s reload
```

## Load Balancing and Traffic Management

### Nginx Load Balancing

The platform uses Nginx as a reverse proxy and load balancer with advanced features:

#### Load Balancing Algorithms

**Least Connections (Default):**
```nginx
upstream api_backend {
    least_conn;
    server api-1:5000;
    server api-2:5000;
    server api-3:5000;
}
```

**IP Hash (for sticky sessions):**
```nginx
upstream api_backend {
    ip_hash;
    server api-1:5000;
    server api-2:5000;
}
```

**Round Robin:**
```nginx
upstream api_backend {
    server api-1:5000;
    server api-2:5000;
}
```

#### Health Checks

Passive health checks monitor backend health:
```nginx
server api-1:5000 max_fails=3 fail_timeout=30s;
```

- `max_fails=3`: Mark server as down after 3 failed requests
- `fail_timeout=30s`: Retry after 30 seconds

#### Connection Pooling

```nginx
upstream api_backend {
    keepalive 64;
    keepalive_requests 100;
    keepalive_timeout 60s;
}
```

Benefits:
- Reduced connection overhead
- Improved response times
- Better resource utilization

#### WebSocket Support

Sticky sessions for WebSocket connections:
```nginx
location /socket.io/ {
    ip_hash;  # Ensure same client connects to same server
    proxy_pass http://api_backend;
    proxy_http_version 1.1;
    proxy_set_header Upgrade $http_upgrade;
    proxy_set_header Connection "upgrade";
}
```

### Traffic Management Features

**Rate Limiting:**
```nginx
limit_req_zone $binary_remote_addr zone=api_limit:10m rate=20r/s;
limit_req zone=api_limit burst=40 nodelay;
```

**Connection Limiting:**
```nginx
limit_conn_zone $binary_remote_addr zone=conn_limit:10m;
limit_conn conn_limit 20;
```

**Caching:**
```nginx
proxy_cache api_cache;
proxy_cache_valid 200 5m;
proxy_cache_use_stale error timeout updating;
```

## Deployment Strategies

### 1. Blue-Green Deployment (Recommended)

Zero-downtime deployment with instant rollback capability.

#### How It Works

1. **Blue** environment serves production traffic
2. Deploy new version to **Green** environment
3. Test Green environment
4. Switch traffic from Blue to Green
5. Keep Blue as backup for quick rollback

#### Usage

```bash
# Automated (via GitHub Actions)
gh workflow run production-deploy.yml -f deployment_type=blue-green

# Manual
bash scripts/blue-green-deploy.sh
```

#### Process

```bash
# 1. Start green environment
docker-compose -f docker-compose.green.yml up -d

# 2. Health check green
curl http://localhost:5001/api/health

# 3. Switch traffic
cp nginx/nginx.green.conf nginx/nginx.conf
docker-compose exec nginx nginx -s reload

# 4. Monitor for issues
# If problems occur, switch back to blue:
cp nginx/nginx.blue.conf nginx/nginx.conf
docker-compose exec nginx nginx -s reload
```

#### Advantages

- Zero downtime
- Instant rollback
- Full testing before traffic switch
- Easy to understand and implement

#### Disadvantages

- Requires 2x resources during deployment
- Database migrations need careful planning

### 2. Rolling Deployment

Gradual update of instances one at a time.

#### How It Works

1. Update instance 1, wait for health check
2. Update instance 2, wait for health check
3. Continue until all instances updated

#### Usage

```bash
# Automated (via GitHub Actions)
gh workflow run production-deploy.yml -f deployment_type=rolling

# Manual
for i in 1 2 3; do
  docker-compose stop api-$i
  docker-compose rm -f api-$i
  docker-compose up -d api-$i
  sleep 15
  curl -f http://localhost:500$i/api/health || exit 1
done
```

#### Advantages

- No extra resources needed
- Gradual rollout reduces risk
- Automatic rollback on failure

#### Disadvantages

- Slower deployment
- Mixed versions during deployment
- More complex rollback

### 3. Canary Deployment

Gradual traffic shift to new version.

#### How It Works

1. Deploy canary instance (new version)
2. Route 10% traffic to canary
3. Monitor metrics for 10 minutes
4. Increase to 50% traffic
5. Monitor metrics for 10 minutes
6. Complete rollout to 100%

#### Usage

```bash
# Automated (via GitHub Actions)
gh workflow run production-deploy.yml -f deployment_type=canary

# Manual
# 1. Start canary
docker-compose -f docker-compose.canary.yml up -d

# 2. Route 10% traffic
cp nginx/nginx.canary-10.conf nginx/nginx.conf
docker-compose exec nginx nginx -s reload

# 3. Monitor and increase gradually
```

#### Nginx Configuration for Canary

```nginx
# 10% traffic to canary
upstream api_backend {
    server api-1:5000 weight=9;
    server api-canary:5000 weight=1;
}

# 50% traffic to canary
upstream api_backend {
    server api-1:5000 weight=1;
    server api-canary:5000 weight=1;
}
```

#### Advantages

- Minimal risk exposure
- Real production testing
- Data-driven rollout decisions

#### Disadvantages

- Complex configuration
- Longer deployment time
- Requires good monitoring

## Rollback Procedures

### Automatic Rollback

The deployment pipeline automatically rolls back on:
- Failed health checks
- Failed smoke tests
- Deployment errors

### Manual Rollback

#### Quick Rollback (Blue-Green)

```bash
# Switch back to previous environment
cp nginx/nginx.blue.conf nginx/nginx.conf
docker-compose exec nginx nginx -s reload
```

#### Full Rollback Script

```bash
# Rollback to previous deployment
bash scripts/rollback.sh
```

The rollback script:
1. Creates backup of current state
2. Stops current services
3. Restores previous deployment
4. Starts services with previous version
5. Verifies health
6. Logs all actions

### Rollback Verification

```bash
# Check deployment color
curl -I https://blood-donation-platform.com | grep X-Deployment-Color

# Verify API version
curl https://blood-donation-platform.com/api/health

# Check container versions
docker ps --format "{{.Names}}\t{{.Image}}"
```

## Auto-Scaling

### Automated Scaling Script

The platform includes an auto-scaling script that monitors resource usage and scales automatically.

#### Configuration

```bash
# Edit scripts/auto-scale.sh
MIN_API_INSTANCES=2
MAX_API_INSTANCES=10
CPU_THRESHOLD_UP=70      # Scale up at 70% CPU
CPU_THRESHOLD_DOWN=30    # Scale down at 30% CPU
MEMORY_THRESHOLD_UP=80   # Scale up at 80% memory
MEMORY_THRESHOLD_DOWN=40 # Scale down at 40% memory
CHECK_INTERVAL=60        # Check every 60 seconds
SCALE_COOLDOWN=300       # Wait 5 minutes between scaling operations
```

#### Running Auto-Scaler

```bash
# Start auto-scaler in background
nohup bash scripts/auto-scale.sh > /var/log/autoscale.log 2>&1 &

# View auto-scaler logs
tail -f /var/log/blood-donation/autoscale.log

# Stop auto-scaler
pkill -f auto-scale.sh
```

#### Scaling Logic

**Scale Up Triggers:**
- Average CPU > 70% across all instances
- Average Memory > 80% across all instances

**Scale Down Triggers:**
- Average CPU < 30% AND Average Memory < 40%
- Must maintain minimum instance count

**Cooldown Period:**
- 5 minutes between scaling operations
- Prevents rapid scaling oscillations

### Cloud Provider Auto-Scaling

#### AWS ECS Auto-Scaling

```yaml
# Example ECS service auto-scaling
AutoScalingTarget:
  Type: AWS::ApplicationAutoScaling::ScalableTarget
  Properties:
    MaxCapacity: 10
    MinCapacity: 2
    ResourceId: !Sub service/${ECSCluster}/${ECSService}
    ScalableDimension: ecs:service:DesiredCount
    ServiceNamespace: ecs

ScalingPolicy:
  Type: AWS::ApplicationAutoScaling::ScalingPolicy
  Properties:
    PolicyType: TargetTrackingScaling
    TargetTrackingScalingPolicyConfiguration:
      TargetValue: 70.0
      PredefinedMetricSpecification:
        PredefinedMetricType: ECSServiceAverageCPUUtilization
```

#### Kubernetes HPA

```yaml
apiVersion: autoscaling/v2
kind: HorizontalPodAutoscaler
metadata:
  name: blood-donation-api-hpa
spec:
  scaleTargetRef:
    apiVersion: apps/v1
    kind: Deployment
    name: blood-donation-api
  minReplicas: 2
  maxReplicas: 10
  metrics:
  - type: Resource
    resource:
      name: cpu
      target:
        type: Utilization
        averageUtilization: 70
  - type: Resource
    resource:
      name: memory
      target:
        type: Utilization
        averageUtilization: 80
```

## Monitoring and Alerts

### Deployment Monitoring

**Key Metrics to Monitor:**
- Deployment success/failure rate
- Deployment duration
- Rollback frequency
- Health check status
- Error rates during deployment

**Monitoring Tools:**
- Prometheus + Grafana for metrics
- ELK Stack for logs
- Sentry for error tracking
- UptimeRobot for uptime monitoring

### Alerting Rules

```yaml
# Example Prometheus alerts
groups:
  - name: deployment
    rules:
      - alert: DeploymentFailed
        expr: deployment_status == 0
        for: 1m
        annotations:
          summary: "Deployment failed"
          
      - alert: HighErrorRate
        expr: rate(http_requests_total{status=~"5.."}[5m]) > 0.05
        for: 5m
        annotations:
          summary: "High error rate detected"
          
      - alert: InstanceDown
        expr: up{job="api"} == 0
        for: 2m
        annotations:
          summary: "API instance is down"
```

### Health Check Endpoints

```bash
# API health
curl https://blood-donation-platform.com/api/health

# Nginx status
curl http://localhost/nginx_status

# Container health
docker ps --format "{{.Names}}\t{{.Status}}"
```

## Best Practices

### Deployment Best Practices

1. **Always test in staging first**
2. **Use blue-green for critical updates**
3. **Monitor metrics during deployment**
4. **Have rollback plan ready**
5. **Communicate with team before deployment**
6. **Deploy during low-traffic periods**
7. **Keep deployment window short**

### Scaling Best Practices

1. **Set appropriate resource limits**
2. **Monitor scaling metrics**
3. **Use cooldown periods**
4. **Test scaling procedures**
5. **Document scaling thresholds**
6. **Review and adjust thresholds regularly**

### Security Best Practices

1. **Rotate secrets regularly**
2. **Use least privilege access**
3. **Scan images for vulnerabilities**
4. **Keep dependencies updated**
5. **Enable audit logging**
6. **Implement network segmentation**

## Troubleshooting

### Common Issues

**Deployment Fails:**
```bash
# Check logs
docker-compose logs api

# Verify environment variables
docker-compose exec api env

# Check disk space
df -h
```

**Health Checks Fail:**
```bash
# Test health endpoint directly
curl -v http://localhost:5000/api/health

# Check container logs
docker logs blood-donation-api-1

# Verify database connectivity
docker-compose exec api npm run db:ping
```

**Scaling Issues:**
```bash
# Check resource usage
docker stats

# Verify nginx upstream
docker-compose exec nginx cat /etc/nginx/nginx.conf

# Test load balancing
for i in {1..10}; do curl -s https://blood-donation-platform.com/api/health; done
```

## Additional Resources

- [Production Deployment Guide](./PRODUCTION_DEPLOYMENT.md)
- [Security Monitoring](./PRODUCTION_SECURITY_MONITORING.md)
- [Backup and Disaster Recovery](../server/docs/BACKUP_DISASTER_RECOVERY_SUMMARY.md)
- [Business Continuity Plan](../BUSINESS_CONTINUITY_PLAN.md)

## Support

For deployment issues:
- Check logs: `docker-compose logs -f`
- Review documentation
- Contact DevOps team
- Create incident ticket

---

**Last Updated:** 2024
**Version:** 1.0
**Maintained By:** DevOps Team
