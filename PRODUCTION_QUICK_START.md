# Production Deployment - Quick Start Guide

## Prerequisites Checklist

- [ ] Ubuntu 20.04+ server with 8GB+ RAM
- [ ] Docker and Docker Compose installed
- [ ] Domain name configured (DNS pointing to server)
- [ ] Ports 80 and 443 open
- [ ] SSL certificate obtained (Let's Encrypt recommended)

## 5-Minute Deployment

### Step 1: Clone Repository

```bash
git clone https://github.com/your-org/blood-donation-platform.git
cd blood-donation-platform
```

### Step 2: Generate Secrets

```bash
bash scripts/generate-secrets.sh > secrets.txt
cat secrets.txt
```

**⚠️ IMPORTANT:** Save these secrets securely and delete `secrets.txt` after copying values.

### Step 3: Configure Environment

```bash
# Create production environment file
cp .env.production.example .env.production

# Edit and add your secrets
nano .env.production
```

**Required values to update:**
- `MONGO_ROOT_PASSWORD` - from secrets.txt
- `REDIS_PASSWORD` - from secrets.txt
- `JWT_ACCESS_SECRET` - from secrets.txt
- `JWT_REFRESH_SECRET` - from secrets.txt
- `SESSION_SECRET` - from secrets.txt
- `ENCRYPTION_KEY` - from secrets.txt
- `GOOGLE_CLIENT_ID` - from Google Console
- `GOOGLE_CLIENT_SECRET` - from Google Console
- `EMAIL_API_KEY` - from SendGrid
- `CORS_ORIGIN` - your domain (https://yourdomain.com)
- `API_URL` - your API domain (https://api.yourdomain.com)

### Step 4: Configure SSL

```bash
# Create SSL directory
mkdir -p nginx/ssl

# Copy your SSL certificates
cp /path/to/fullchain.pem nginx/ssl/certificate.crt
cp /path/to/privkey.pem nginx/ssl/private.key
chmod 600 nginx/ssl/private.key
```

**Using Let's Encrypt:**
```bash
sudo certbot certonly --standalone -d yourdomain.com
sudo cp /etc/letsencrypt/live/yourdomain.com/fullchain.pem nginx/ssl/certificate.crt
sudo cp /etc/letsencrypt/live/yourdomain.com/privkey.pem nginx/ssl/private.key
```

### Step 5: Deploy

```bash
# Make scripts executable
chmod +x scripts/*.sh

# Run deployment
bash scripts/deploy-production.sh
```

### Step 6: Verify Deployment

```bash
# Check services are running
docker-compose -f docker-compose.production.yml ps

# Test health endpoint
curl https://yourdomain.com/api/health

# View logs
docker-compose -f docker-compose.production.yml logs -f
```

## Post-Deployment Checklist

- [ ] All services showing as "healthy"
- [ ] Health endpoint returns 200 OK
- [ ] Frontend loads correctly
- [ ] Can register a new user
- [ ] Can log in successfully
- [ ] WebSocket connection works (check browser console)
- [ ] Email notifications working (test registration email)
- [ ] SSL certificate valid (check browser)
- [ ] Monitoring configured (Sentry, etc.)
- [ ] Backups scheduled
- [ ] Firewall configured

## Common Issues

### Issue: "Cannot connect to MongoDB"

**Solution:**
```bash
# Check MongoDB is running
docker-compose -f docker-compose.production.yml ps mongodb

# Check logs
docker-compose -f docker-compose.production.yml logs mongodb

# Restart MongoDB
docker-compose -f docker-compose.production.yml restart mongodb
```

### Issue: "Health check failed"

**Solution:**
```bash
# Check API logs
docker-compose -f docker-compose.production.yml logs api

# Verify environment variables
docker-compose -f docker-compose.production.yml exec api env | grep -E "MONGODB|REDIS|JWT"

# Restart API
docker-compose -f docker-compose.production.yml restart api
```

### Issue: "SSL certificate error"

**Solution:**
```bash
# Verify certificate files exist
ls -la nginx/ssl/

# Check certificate validity
openssl x509 -in nginx/ssl/certificate.crt -text -noout

# Restart nginx
docker-compose -f docker-compose.production.yml restart nginx
```

### Issue: "Port already in use"

**Solution:**
```bash
# Check what's using the port
sudo netstat -tulpn | grep :5000

# Stop conflicting service or change port in docker-compose.production.yml
```

## Maintenance Commands

### View Logs
```bash
docker-compose -f docker-compose.production.yml logs -f [service-name]
```

### Restart Service
```bash
docker-compose -f docker-compose.production.yml restart [service-name]
```

### Update Application
```bash
git pull origin main
bash scripts/deploy-production.sh
```

### Backup Database
```bash
docker-compose -f docker-compose.production.yml exec mongodb mongodump \
  --uri="$MONGODB_URI" --gzip --archive=/data/backup/backup-$(date +%Y%m%d).gz
```

### Scale API Servers
```bash
docker-compose -f docker-compose.production.yml up -d --scale api=3
```

## Security Reminders

1. **Never commit `.env.production` to git**
2. **Rotate secrets every 90 days**
3. **Keep Docker and dependencies updated**
4. **Monitor logs for suspicious activity**
5. **Enable firewall (ufw)**
6. **Use strong passwords**
7. **Enable 2FA for server access**
8. **Regular security audits**

## Support

- **Documentation:** `docs/PRODUCTION_DEPLOYMENT.md`
- **Scripts Help:** `scripts/README.md`
- **Issues:** Check logs first, then contact support

## Next Steps

1. Set up monitoring (Sentry, Prometheus)
2. Configure automated backups
3. Set up CI/CD pipeline
4. Configure log aggregation
5. Set up alerting
6. Document runbooks
7. Train team on deployment process

---

**Need detailed instructions?** See `docs/PRODUCTION_DEPLOYMENT.md`

**Having issues?** Check `scripts/README.md` troubleshooting section
