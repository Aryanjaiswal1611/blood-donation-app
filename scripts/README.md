# Production Deployment Scripts

This directory contains scripts for production deployment, database management, and secrets generation.

## Scripts Overview

### 1. `generate-secrets.sh`

Generates secure random secrets for production deployment.

**Usage:**
```bash
bash scripts/generate-secrets.sh > secrets.txt
```

**Generates:**
- JWT access and refresh secrets (48 characters)
- Session secret (48 characters)
- AES-256 encryption key (64 hex characters)
- Database backup encryption key (64 hex characters)
- MongoDB root password (32 characters)
- Redis password (32 characters)

**Important:**
- Store generated secrets securely (password manager, secrets vault)
- Never commit secrets to version control
- Use different secrets for staging and production
- Rotate secrets every 90 days

### 2. `generate-mongodb-keyfile.sh`

Generates a keyfile for MongoDB replica set authentication.

**Usage:**
```bash
bash scripts/generate-mongodb-keyfile.sh
```

**Output:**
- Creates `scripts/mongodb-keyfile` with proper permissions (400)
- Required for MongoDB replica set security

**Important:**
- Run this before first deployment
- Keep the keyfile secure and backed up
- Never commit to version control (already in .gitignore)

### 3. `init-replica-set.sh`

Initializes MongoDB replica set on first startup.

**Usage:**
This script runs automatically when MongoDB container starts for the first time.

**Manual execution:**
```bash
docker-compose -f docker-compose.production.yml exec mongodb bash /docker-entrypoint-initdb.d/init-replica-set.sh
```

### 4. `db-migrate.ts`

Runs database migrations and creates indexes.

**Usage:**
```bash
cd server
npm run db:migrate
```

**What it does:**
- Creates all required database indexes
- Ensures optimal query performance
- Safe to run multiple times (idempotent)

**When to run:**
- After initial deployment
- After database schema changes
- When adding new indexes

### 5. `deploy-production.sh`

Complete production deployment automation script.

**Usage:**
```bash
bash scripts/deploy-production.sh
```

**What it does:**
1. Validates environment configuration
2. Checks for required secrets
3. Generates MongoDB keyfile if needed
4. Builds Docker images
5. Stops existing containers
6. Starts new containers
7. Waits for services to be healthy
8. Runs database migrations
9. Shows deployment status

**Prerequisites:**
- `.env.production` file must exist
- Docker and Docker Compose installed
- All required secrets configured

## Deployment Workflow

### First-Time Deployment

```bash
# 1. Generate secrets
bash scripts/generate-secrets.sh > secrets.txt

# 2. Create .env.production
cp .env.production.example .env.production
# Edit .env.production and add generated secrets

# 3. Generate MongoDB keyfile
bash scripts/generate-mongodb-keyfile.sh

# 4. Deploy
bash scripts/deploy-production.sh

# 5. Verify deployment
docker-compose -f docker-compose.production.yml ps
curl https://yourdomain.com/api/health
```

### Subsequent Deployments

```bash
# Pull latest code
git pull origin main

# Deploy
bash scripts/deploy-production.sh
```

### Manual Deployment Steps

If you prefer manual control:

```bash
# 1. Build images
docker-compose -f docker-compose.production.yml build

# 2. Start services
docker-compose -f docker-compose.production.yml up -d

# 3. Run migrations
cd server && npm run db:migrate

# 4. Check status
docker-compose -f docker-compose.production.yml ps
```

## Security Best Practices

### Secrets Management

1. **Never commit secrets to version control**
   - Add `.env.production` to `.gitignore`
   - Use `.env.production.example` as template

2. **Use a secrets management service**
   - AWS Secrets Manager
   - HashiCorp Vault
   - Azure Key Vault
   - Google Secret Manager

3. **Rotate secrets regularly**
   - Every 90 days minimum
   - After any security incident
   - When team members leave

4. **Use strong secrets**
   - Minimum 32 characters for passwords
   - 64 hex characters for encryption keys
   - Use the provided generation scripts

### File Permissions

```bash
# Secure script files
chmod 700 scripts/*.sh

# Secure MongoDB keyfile
chmod 400 scripts/mongodb-keyfile

# Secure environment file
chmod 600 .env.production
```

### Access Control

- Limit SSH access to production servers
- Use SSH keys instead of passwords
- Enable two-factor authentication
- Audit access logs regularly

## Troubleshooting

### Script Fails: "Permission denied"

```bash
# Make scripts executable
chmod +x scripts/*.sh
```

### MongoDB Keyfile Error

```bash
# Regenerate keyfile with correct permissions
rm scripts/mongodb-keyfile
bash scripts/generate-mongodb-keyfile.sh
```

### Migration Fails: "Cannot connect to database"

```bash
# Check MongoDB is running
docker-compose -f docker-compose.production.yml ps mongodb

# Check connection string
docker-compose -f docker-compose.production.yml exec api env | grep MONGODB_URI

# Check MongoDB logs
docker-compose -f docker-compose.production.yml logs mongodb
```

### Deployment Fails: "Health check timeout"

```bash
# Check service logs
docker-compose -f docker-compose.production.yml logs api

# Check if port is already in use
sudo netstat -tulpn | grep :5000

# Increase health check timeout in docker-compose.production.yml
```

## Maintenance Scripts

### Backup Database

```bash
# Create backup
docker-compose -f docker-compose.production.yml exec mongodb mongodump \
  --uri="$MONGODB_URI" \
  --gzip \
  --archive=/data/backup/backup-$(date +%Y%m%d-%H%M%S).gz

# Copy to host
docker cp blood-donation-mongodb-prod:/data/backup/backup-*.gz ./backups/
```

### Restore Database

```bash
# Copy backup to container
docker cp ./backups/backup-20240101.gz blood-donation-mongodb-prod:/data/restore/

# Restore
docker-compose -f docker-compose.production.yml exec mongodb mongorestore \
  --uri="$MONGODB_URI" \
  --gzip \
  --archive=/data/restore/backup-20240101.gz
```

### View Logs

```bash
# All services
docker-compose -f docker-compose.production.yml logs -f

# Specific service
docker-compose -f docker-compose.production.yml logs -f api

# Last 100 lines
docker-compose -f docker-compose.production.yml logs --tail=100
```

### Restart Services

```bash
# Restart all services
docker-compose -f docker-compose.production.yml restart

# Restart specific service
docker-compose -f docker-compose.production.yml restart api
```

## Additional Resources

- [Production Deployment Guide](../docs/PRODUCTION_DEPLOYMENT.md)
- [Docker Documentation](https://docs.docker.com/)
- [MongoDB Production Notes](https://docs.mongodb.com/manual/administration/production-notes/)
- [Security Best Practices](../docs/SECURITY.md)
