#!/bin/bash
# Blue-Green Deployment Script for Blood Donation Platform

set -e

echo "🔄 Blood Donation Platform - Blue-Green Deployment"
echo "==================================================="
echo ""

# Color codes
RED='\033[0;31m'
GREEN='\033[0;32m'
BLUE='\033[0;34m'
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

print_blue() {
    echo -e "${BLUE}● $1${NC}"
}

# Check current active environment
get_active_environment() {
    if docker ps | grep -q "blood-donation-api-blue"; then
        echo "blue"
    elif docker ps | grep -q "blood-donation-api-green"; then
        echo "green"
    else
        echo "none"
    fi
}

# Get target environment
get_target_environment() {
    local current=$1
    if [ "$current" == "blue" ]; then
        echo "green"
    else
        echo "blue"
    fi
}

CURRENT_ENV=$(get_active_environment)
TARGET_ENV=$(get_target_environment "$CURRENT_ENV")

if [ "$CURRENT_ENV" == "none" ]; then
    print_warning "No active environment detected. Starting with blue environment."
    CURRENT_ENV="none"
    TARGET_ENV="blue"
fi

print_blue "Current active environment: $CURRENT_ENV"
print_blue "Target deployment environment: $TARGET_ENV"
echo ""

# Load environment variables
if [ -f ".env.production" ]; then
    export $(cat .env.production | grep -v '^#' | xargs)
    print_success "Environment variables loaded"
else
    print_error ".env.production file not found"
    exit 1
fi

# Set deployment version
export DEPLOYMENT_VERSION=${1:-$(git rev-parse --short HEAD 2>/dev/null || echo "latest")}
print_blue "Deployment version: $DEPLOYMENT_VERSION"
echo ""

# Step 1: Build new images
echo "Step 1: Building Docker images for $TARGET_ENV environment..."
docker-compose -f docker-compose.$TARGET_ENV.yml build --no-cache
print_success "Images built successfully"
echo ""

# Step 2: Start target environment
echo "Step 2: Starting $TARGET_ENV environment..."
docker-compose -f docker-compose.$TARGET_ENV.yml up -d
print_success "$TARGET_ENV environment started"
echo ""

# Step 3: Wait for services to be ready
echo "Step 3: Waiting for $TARGET_ENV services to be healthy..."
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

# Determine health check port based on target environment
if [ "$TARGET_ENV" == "blue" ]; then
    API_PORT=5000
    CLIENT_PORT=8080
else
    API_PORT=5001
    CLIENT_PORT=8081
fi

# Check API health
echo "Checking API health on port $API_PORT..."
if check_health "http://localhost:$API_PORT/api/health"; then
    print_success "API is healthy"
else
    print_error "API health check failed"
    echo "Rolling back..."
    docker-compose -f docker-compose.$TARGET_ENV.yml down
    exit 1
fi

# Check Client health
echo "Checking Client health on port $CLIENT_PORT..."
if check_health "http://localhost:$CLIENT_PORT/health"; then
    print_success "Client is healthy"
else
    print_error "Client health check failed"
    echo "Rolling back..."
    docker-compose -f docker-compose.$TARGET_ENV.yml down
    exit 1
fi

print_success "$TARGET_ENV environment is healthy"
echo ""

# Step 4: Run smoke tests
echo "Step 4: Running smoke tests on $TARGET_ENV environment..."

# Test API endpoints
echo "Testing API endpoints..."
API_RESPONSE=$(curl -s http://localhost:$API_PORT/api/health)
if echo "$API_RESPONSE" | grep -q "healthy\|ok"; then
    print_success "API smoke test passed"
else
    print_error "API smoke test failed"
    echo "Rolling back..."
    docker-compose -f docker-compose.$TARGET_ENV.yml down
    exit 1
fi

print_success "All smoke tests passed"
echo ""

# Step 5: Switch traffic
echo "Step 5: Switching traffic to $TARGET_ENV environment..."
print_warning "This will redirect all production traffic to the new environment"
read -p "Continue with traffic switch? (yes/no): " CONFIRM

if [ "$CONFIRM" != "yes" ]; then
    print_warning "Traffic switch cancelled"
    echo "The $TARGET_ENV environment is running but not receiving traffic"
    echo "To switch manually later, run: docker-compose exec nginx nginx -s reload"
    exit 0
fi

# Update nginx configuration
if [ -f "nginx/nginx.$TARGET_ENV.conf" ]; then
    cp nginx/nginx.$TARGET_ENV.conf nginx/nginx.conf
    docker-compose exec nginx nginx -s reload 2>/dev/null || print_warning "Nginx reload failed, may need manual restart"
    print_success "Traffic switched to $TARGET_ENV environment"
else
    print_error "Nginx configuration for $TARGET_ENV not found"
    exit 1
fi

echo ""

# Step 6: Monitor new deployment
echo "Step 6: Monitoring $TARGET_ENV deployment..."
print_blue "Monitoring for 60 seconds..."

for i in {1..12}; do
    if ! curl -f -s "http://localhost:$API_PORT/api/health" > /dev/null 2>&1; then
        print_error "Health check failed during monitoring"
        print_warning "Rolling back to $CURRENT_ENV"
        
        # Rollback
        if [ "$CURRENT_ENV" != "none" ]; then
            cp nginx/nginx.$CURRENT_ENV.conf nginx/nginx.conf
            docker-compose exec nginx nginx -s reload
            print_success "Rolled back to $CURRENT_ENV"
        fi
        
        exit 1
    fi
    echo -n "."
    sleep 5
done

echo ""
print_success "Deployment is stable"
echo ""

# Step 7: Cleanup old environment
if [ "$CURRENT_ENV" != "none" ]; then
    echo "Step 7: Cleaning up $CURRENT_ENV environment..."
    read -p "Stop and remove $CURRENT_ENV environment? (yes/no): " CLEANUP_CONFIRM
    
    if [ "$CLEANUP_CONFIRM" == "yes" ]; then
        docker-compose -f docker-compose.$CURRENT_ENV.yml down
        print_success "$CURRENT_ENV environment stopped and removed"
    else
        print_warning "$CURRENT_ENV environment is still running (can be used for quick rollback)"
    fi
else
    echo "Step 7: No cleanup needed (first deployment)"
fi

echo ""
print_success "Blue-Green deployment completed successfully!"
echo ""
echo "📊 Deployment Summary:"
echo "  - Previous environment: $CURRENT_ENV"
echo "  - New active environment: $TARGET_ENV"
echo "  - Deployment version: $DEPLOYMENT_VERSION"
echo "  - API Port: $API_PORT"
echo "  - Client Port: $CLIENT_PORT"
echo ""
echo "📝 Next steps:"
echo "  1. Monitor application metrics and logs"
echo "  2. Verify all features are working correctly"
echo "  3. If issues occur, rollback with: bash scripts/rollback.sh"
echo ""
echo "🔍 Useful commands:"
echo "  - View logs: docker-compose -f docker-compose.$TARGET_ENV.yml logs -f"
echo "  - Check status: docker-compose -f docker-compose.$TARGET_ENV.yml ps"
echo "  - Quick rollback: cp nginx/nginx.$CURRENT_ENV.conf nginx/nginx.conf && docker-compose exec nginx nginx -s reload"
echo ""
