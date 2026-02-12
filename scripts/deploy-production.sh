#!/bin/bash
# Production Deployment Script for Blood Donation Platform

set -e

echo "🚀 Blood Donation Platform - Production Deployment"
echo "=================================================="
echo ""

# Color codes for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
NC='\033[0m' # No Color

# Function to print colored output
print_success() {
    echo -e "${GREEN}✓ $1${NC}"
}

print_error() {
    echo -e "${RED}✗ $1${NC}"
}

print_warning() {
    echo -e "${YELLOW}⚠ $1${NC}"
}

# Check if .env.production exists
if [ ! -f ".env.production" ]; then
    print_error ".env.production file not found!"
    echo "Please create .env.production from .env.production.example"
    exit 1
fi

print_success ".env.production file found"

# Load environment variables
export $(cat .env.production | grep -v '^#' | xargs)

# Validate required environment variables
REQUIRED_VARS=(
    "MONGODB_URI"
    "REDIS_URL"
    "JWT_ACCESS_SECRET"
    "JWT_REFRESH_SECRET"
    "ENCRYPTION_KEY"
)

echo ""
echo "Validating environment variables..."
for var in "${REQUIRED_VARS[@]}"; do
    if [ -z "${!var}" ]; then
        print_error "Required environment variable $var is not set"
        exit 1
    fi
done
print_success "All required environment variables are set"

# Generate MongoDB keyfile if it doesn't exist
echo ""
echo "Checking MongoDB keyfile..."
if [ ! -f "scripts/mongodb-keyfile" ]; then
    print_warning "MongoDB keyfile not found, generating..."
    bash scripts/generate-mongodb-keyfile.sh
    print_success "MongoDB keyfile generated"
else
    print_success "MongoDB keyfile exists"
fi

# Build Docker images
echo ""
echo "Building Docker images..."
docker-compose -f docker-compose.production.yml build --no-cache
print_success "Docker images built successfully"

# Stop existing containers
echo ""
echo "Stopping existing containers..."
docker-compose -f docker-compose.production.yml down
print_success "Existing containers stopped"

# Start services
echo ""
echo "Starting services..."
docker-compose -f docker-compose.production.yml up -d
print_success "Services started"

# Wait for services to be healthy
echo ""
echo "Waiting for services to be healthy..."
sleep 10

# Check MongoDB health
echo "Checking MongoDB..."
docker-compose -f docker-compose.production.yml exec -T mongodb mongosh --eval "db.adminCommand('ping')" > /dev/null 2>&1
if [ $? -eq 0 ]; then
    print_success "MongoDB is healthy"
else
    print_error "MongoDB health check failed"
    exit 1
fi

# Check Redis health
echo "Checking Redis..."
docker-compose -f docker-compose.production.yml exec -T redis redis-cli ping > /dev/null 2>&1
if [ $? -eq 0 ]; then
    print_success "Redis is healthy"
else
    print_error "Redis health check failed"
    exit 1
fi

# Wait for API to be ready
echo "Waiting for API to be ready..."
max_attempts=30
attempt=0
while [ $attempt -lt $max_attempts ]; do
    if curl -f http://localhost:5000/api/health > /dev/null 2>&1; then
        print_success "API is healthy"
        break
    fi
    attempt=$((attempt + 1))
    sleep 2
done

if [ $attempt -eq $max_attempts ]; then
    print_error "API health check timeout"
    exit 1
fi

# Run database migrations
echo ""
echo "Running database migrations..."
cd server
npm run db:migrate
cd ..
print_success "Database migrations completed"

# Show running containers
echo ""
echo "Running containers:"
docker-compose -f docker-compose.production.yml ps

# Show logs
echo ""
echo "Recent logs:"
docker-compose -f docker-compose.production.yml logs --tail=20

echo ""
print_success "Deployment completed successfully!"
echo ""
echo "📊 Service URLs:"
echo "  - Frontend: https://blood-donation-platform.com"
echo "  - API: https://api.blood-donation-platform.com"
echo "  - Health Check: https://api.blood-donation-platform.com/api/health"
echo ""
echo "📝 Next steps:"
echo "  1. Verify all services are running: docker-compose -f docker-compose.production.yml ps"
echo "  2. Check logs: docker-compose -f docker-compose.production.yml logs -f"
echo "  3. Test the application endpoints"
echo "  4. Set up monitoring and alerting"
echo "  5. Configure SSL certificates"
echo ""
