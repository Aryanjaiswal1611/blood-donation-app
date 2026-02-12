# Deployment Quick Reference Guide

## Quick Commands

### Standard Deployment

```bash
# Deploy to production (blue-green)
bash scripts/blue-green-deploy.sh

# Deploy with specific version
bash scripts/blue-green-deploy.sh v1.2.3

# Deploy using GitHub Actions
gh workflow run production-deploy.yml -f deployment_type=blue-green
```

### Scaling

```bash
# Scale to 5 API instances
docker-compose -f docker-compose.scale.yml up -d --scale api=5

# Start auto-scaler
nohup bash scripts/auto-scale.sh > /var/log/autoscale.log 2>&1 &

# Check current scale
docker ps --filter "name=blood-donation-api" --format "{{.Names}}"
```

### Rollback

```bash
# Quick rollback (blue-green)
cp nginx/nginx.blue.conf nginx/nginx.conf
docker-compose exec nginx nginx -s reload

# Full rollback
bash scripts/rollback.sh
```

### Health Checks

```bash
# API health
curl https://blood-donation-platform.com/api/health

# Check all instances
for i in 1 2 3; do
  echo "Instance $i:"
  curl http://localhost:500$i/api/health
done

# Nginx status
curl http://localhost/nginx_status
```

### Monitoring

```bash
# View logs
docker-compose logs -f api

# Resource usage
docker stats

# Running containers
docker-compose ps
```

## Deployment Strategies Comparison

| Strategy | Downtime | Resources | Rollback Speed | Complexity | Best For |
|----------|----------|-----------|----------------|------------|----------|
| Blue-Green | None | 2x | Instant | Low | Critical updates |
| Rolling | None | 1x | Slow | Medium | Regular updates |
| Canary | None | 1.1x | Medium | High | Risky changes |

## Scaling Thresholds

| Metric | Scale Up | Scale Down | Min | Max |
|--------|----------|------------|-----|-----|
| CPU | >70% | <30% | 2 | 10 |
| Memory | >80% | <40% | 2 | 10 |
| Cooldown | - | - | 5 min | - |

## Emergency Procedures

### Complete System Failure

```bash
# 1. Stop all services
docker-compose down

# 2. Restore from backup
bash scripts/rollback.sh

# 3. Verify health
curl http://localhost:5000/api/health
```

### Database Issues

```bash
# Check MongoDB
docker-compose exec mongodb mongosh --eval "db.adminCommand('ping')"

# Restore from backup
# See BACKUP_DISASTER_RECOVERY_SUMMARY.md
```

### High Load

```bash
# Quick scale up
docker-compose -f docker-compose.scale.yml up -d --scale api=10

# Enable caching
# Check nginx cache configuration
```

## Configuration Files

| File | Purpose |
|------|---------|
| `docker-compose.production.yml` | Standard production setup |
| `docker-compose.scale.yml` | Horizontal scaling setup |
| `docker-compose.blue.yml` | Blue environment |
| `docker-compose.green.yml` | Green environment |
| `nginx/nginx.conf` | Standard nginx config |
| `nginx/nginx.scale.conf` | Load balancing config |
| `nginx/nginx.blue.conf` | Blue environment routing |
| `nginx/nginx.green.conf` | Green environment routing |

## GitHub Actions Workflows

| Workflow | Trigger | Purpose |
|----------|---------|---------|
| `ci.yml` | Push/PR | Testing and validation |
| `staging-deploy.yml` | Push to develop | Staging deployment |
| `production-deploy.yml` | Push to main/tags | Production deployment |

## Common Issues

### Issue: Health check fails after deployment

```bash
# Check logs
docker-compose logs api

# Verify environment
docker-compose exec api env | grep -E "MONGODB|REDIS|JWT"

# Test database connection
docker-compose exec api npm run db:ping
```

### Issue: Nginx not routing traffic

```bash
# Check nginx config
docker-compose exec nginx nginx -t

# Reload nginx
docker-compose exec nginx nginx -s reload

# View nginx logs
docker-compose logs nginx
```

### Issue: Out of memory

```bash
# Check resource usage
docker stats

# Scale down if needed
docker-compose up -d --scale api=2

# Restart services
docker-compose restart
```

## Contact Information

- **DevOps Team:** devops@blood-donation-platform.com
- **On-Call:** +1-XXX-XXX-XXXX
- **Incident Management:** https://incidents.blood-donation-platform.com

## Additional Documentation

- [Full Deployment Guide](./DEPLOYMENT_AUTOMATION.md)
- [Production Deployment](./PRODUCTION_DEPLOYMENT.md)
- [Security Monitoring](./PRODUCTION_SECURITY_MONITORING.md)
- [Disaster Recovery](../server/docs/BACKUP_DISASTER_RECOVERY_SUMMARY.md)
