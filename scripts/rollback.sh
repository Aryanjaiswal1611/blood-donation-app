#!/bin/bash
# Rollback Script for Blood Donation Platform
# This script rolls back to the previous stable deployment

set -e

echo "🔄 Blood Donation Platform - Rollback Procedure"
echo "================================================"
echo ""

# Color codes
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
NC='\033[0m'

print_success() {
    echo -e "${GREEN}✓ $1${NC}"
}

print_error() {
    echo -e "${RED}✗ $1${NC}"
}

print_warning() {
    echo -e "${YELLOW}⚠ $1${NC}"
}

# Check if running as root or with sudo
if [ "$EUID" -ne 0 ] && [ -z "$SUDO_USER" ]; then 
    print_warning "This script may require sudo privileges"
fi

# Deployment directory
DEPLOY_DIR="/opt/blood-donation-platform"
BACKUP_DIR="$DEPLOY_DIR/backups"
ROLLBACK_LOG="$DEPLOY_DIR/logs/rollback-$(date +%Y%m%d-%H%M%S).log"

# Create log directory if it doesn't exist
mkdir -p "$DEPLOY_DIR/logs"

# Log function
log() {
    echo "[$(date '+%Y-%m-%d %H:%M:%S')] $1" | tee -a "$ROLLBACK_LOG"
}

log "Starting rollback procedure"

# Check if backup directory exists
if [ ! -d "$BACKUP_DIR" ]; then
    print_error "Backup directory not found: $BACKUP_DIR"
    log "ERROR: Backup directory not found"
    exit 1
fi

# Find the most recent backup
LATEST_BACKUP=$(ls -t "$BACKUP_DIR" | grep "deployment-" | head -1)

if [ -z "$LATEST_BACKUP" ]; then
    print_error "No backup found to rollback to"
    log "ERROR: No backup found"
    exit 1
fi

print_warning "Rolling back to: $LATEST_BACKUP"
log "Rollback target: $LATEST_BACKUP"

# Confirm rollback
read -p "Are you sure you want to rollback? (yes/no): " CONFIRM
if [ "$CONFIRM" != "yes" ]; then
    print_warning "Rollback cancelled"
    log "Rollback cancelled by user"
    exit 0
fi

echo ""
echo "Step 1: Creating backup of current state..."
log "Creating backup of current state"

CURRENT_BACKUP="$BACKUP_DIR/pre-rollback-$(date +%Y%m%d-%H%M%S)"
mkdir -p "$CURRENT_BACKUP"

# Backup current docker-compose files
cp docker-compose.production.yml "$CURRENT_BACKUP/" 2>/dev/null || true
cp docker-compose.scale.yml "$CURRENT_BACKUP/" 2>/dev/null || true
cp .env.production "$CURRENT_BACKUP/" 2>/dev/null || true

# Backup current container images
docker images --format "{{.Repository}}:{{.Tag}}" | grep "blood-donation" > "$CURRENT_BACKUP/images.txt"

print_success "Current state backed up to: $CURRENT_BACKUP"
log "Current state backed up"

echo ""
echo "Step 2: Stopping current services..."
log "Stopping current services"

# Stop all running containers
docker-compose -f docker-compose.production.yml down 2>/dev/null || true
docker-compose -f docker-compose.scale.yml down 2>/dev/null || true

print_success "Services stopped"
log "Services stopped successfully"

echo ""
echo "Step 3: Restoring previous deployment..."
log "Restoring from backup: $LATEST_BACKUP"

# Restore docker-compose files
if [ -f "$BACKUP_DIR/$LATEST_BACKUP/docker-compose.production.yml" ]; then
    cp "$BACKUP_DIR/$LATEST_BACKUP/docker-compose.production.yml" "$DEPLOY_DIR/"
    print_success "Restored docker-compose.production.yml"
fi

if [ -f "$BACKUP_DIR/$LATEST_BACKUP/docker-compose.scale.yml" ]; then
    cp "$BACKUP_DIR/$LATEST_BACKUP/docker-compose.scale.yml" "$DEPLOY_DIR/"
    print_success "Restored docker-compose.scale.yml"
fi

# Restore environment file (if exists)
if [ -f "$BACKUP_DIR/$LATEST_BACKUP/.env.production" ]; then
    cp "$BACKUP_DIR/$LATEST_BACKUP/.env.production" "$DEPLOY_DIR/"
    print_success "Restored .env.production"
fi

# Restore Docker images
if [ -f "$BACKUP_DIR/$LATEST_BACKUP/images.txt" ]; then
    print_warning "Pulling previous Docker images..."
    while IFS= read -r image; do
        if [[ $image == *"blood-donation"* ]]; then
            docker pull "$image" 2>/dev/null || print_warning "Could not pull $image"
        fi
    done < "$BACKUP_DIR/$LATEST_BACKUP/images.txt"
fi

log "Backup restored"

echo ""
echo "Step 4: Starting services with previous version..."
log "Starting services"

# Load environment variables
if [ -f "$DEPLOY_DIR/.env.production" ]; then
    export $(cat "$DEPLOY_DIR/.env.production" | grep -v '^#' | xargs)
fi

# Start services
cd "$DEPLOY_DIR"

# Determine which compose file to use
if [ -f "docker-compose.scale.yml" ] && grep -q "api-1" docker-compose.scale.yml; then
    COMPOSE_FILE="docker-compose.scale.yml"
    print_warning "Using scaled deployment configuration"
else
    COMPOSE_FILE="docker-compose.production.yml"
    print_warning "Using standard deployment configuration"
fi

docker-compose -f "$COMPOSE_FILE" up -d

print_success "Services started"
log "Services started with $COMPOSE_FILE"

echo ""
echo "Step 5: Waiting for services to be healthy..."
log "Waiting for services to be healthy"

sleep 15

# Health check function
check_health() {
    local url=$1
    local max_attempts=30
    local attempt=0
    
    while [ $attempt -lt $max_attempts ]; do
        if curl -f -s "$url" > /dev/null 2>&1; then
            return 0
        fi
        attempt=$((attempt + 1))
        sleep 2
    done
    return 1
}

# Check MongoDB
echo "Checking MongoDB..."
if docker-compose -f "$COMPOSE_FILE" exec -T mongodb mongosh --eval "db.adminCommand('ping')" > /dev/null 2>&1; then
    print_success "MongoDB is healthy"
    log "MongoDB health check passed"
else
    print_error "MongoDB health check failed"
    log "ERROR: MongoDB health check failed"
fi

# Check Redis
echo "Checking Redis..."
if docker-compose -f "$COMPOSE_FILE" exec -T redis redis-cli ping > /dev/null 2>&1; then
    print_success "Redis is healthy"
    log "Redis health check passed"
else
    print_error "Redis health check failed"
    log "ERROR: Redis health check failed"
fi

# Check API
echo "Checking API..."
if check_health "http://localhost:5000/api/health"; then
    print_success "API is healthy"
    log "API health check passed"
else
    print_error "API health check failed"
    log "ERROR: API health check failed"
    print_warning "Rollback may have failed. Check logs: docker-compose -f $COMPOSE_FILE logs"
    exit 1
fi

echo ""
echo "Step 6: Verifying deployment..."
log "Verifying deployment"

# Show running containers
echo "Running containers:"
docker-compose -f "$COMPOSE_FILE" ps

# Test API endpoint
API_RESPONSE=$(curl -s http://localhost:5000/api/health)
if echo "$API_RESPONSE" | grep -q "healthy\|ok"; then
    print_success "API responding correctly"
    log "API verification successful"
else
    print_warning "API response unexpected: $API_RESPONSE"
    log "WARNING: API response unexpected"
fi

echo ""
print_success "Rollback completed successfully!"
log "Rollback completed successfully"

echo ""
echo "📊 Rollback Summary:"
echo "  - Rolled back to: $LATEST_BACKUP"
echo "  - Current state backed up to: $CURRENT_BACKUP"
echo "  - Configuration: $COMPOSE_FILE"
echo "  - Log file: $ROLLBACK_LOG"
echo ""
echo "📝 Next steps:"
echo "  1. Verify application functionality"
echo "  2. Check logs: docker-compose -f $COMPOSE_FILE logs -f"
echo "  3. Monitor system metrics"
echo "  4. Investigate root cause of deployment failure"
echo ""
echo "⚠️  Important:"
echo "  - The failed deployment has been backed up to: $CURRENT_BACKUP"
echo "  - Review logs to understand what went wrong"
echo "  - Fix issues before attempting redeployment"
echo ""

log "Rollback procedure completed"
