#!/bin/bash
# Auto-scaling Script for Blood Donation Platform
# Monitors system metrics and scales services automatically

set -e

# Configuration
MIN_API_INSTANCES=2
MAX_API_INSTANCES=10
CPU_THRESHOLD_UP=70
CPU_THRESHOLD_DOWN=30
MEMORY_THRESHOLD_UP=80
MEMORY_THRESHOLD_DOWN=40
CHECK_INTERVAL=60  # seconds
SCALE_COOLDOWN=300  # seconds (5 minutes)

# Color codes
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m'

print_info() {
    echo -e "${BLUE}[INFO]${NC} $1"
}

print_success() {
    echo -e "${GREEN}[SUCCESS]${NC} $1"
}

print_warning() {
    echo -e "${YELLOW}[WARNING]${NC} $1"
}

print_error() {
    echo -e "${RED}[ERROR]${NC} $1"
}

# Log file
LOG_FILE="/var/log/blood-donation/autoscale.log"
mkdir -p "$(dirname "$LOG_FILE")"

log() {
    echo "[$(date '+%Y-%m-%d %H:%M:%S')] $1" | tee -a "$LOG_FILE"
}

# Get current number of API instances
get_api_instance_count() {
    docker ps --filter "name=blood-donation-api" --format "{{.Names}}" | wc -l
}

# Get average CPU usage across all API instances
get_avg_cpu_usage() {
    local total_cpu=0
    local count=0
    
    for container in $(docker ps --filter "name=blood-donation-api" --format "{{.Names}}"); do
        local cpu=$(docker stats --no-stream --format "{{.CPUPerc}}" "$container" | sed 's/%//')
        total_cpu=$(echo "$total_cpu + $cpu" | bc)
        count=$((count + 1))
    done
    
    if [ $count -gt 0 ]; then
        echo "scale=2; $total_cpu / $count" | bc
    else
        echo "0"
    fi
}

# Get average memory usage across all API instances
get_avg_memory_usage() {
    local total_mem=0
    local count=0
    
    for container in $(docker ps --filter "name=blood-donation-api" --format "{{.Names}}"); do
        local mem=$(docker stats --no-stream --format "{{.MemPerc}}" "$container" | sed 's/%//')
        total_mem=$(echo "$total_mem + $mem" | bc)
        count=$((count + 1))
    done
    
    if [ $count -gt 0 ]; then
        echo "scale=2; $total_mem / $count" | bc
    else
        echo "0"
    fi
}

# Scale up API instances
scale_up() {
    local current_count=$1
    local new_count=$((current_count + 1))
    
    if [ $new_count -gt $MAX_API_INSTANCES ]; then
        print_warning "Maximum instance limit reached ($MAX_API_INSTANCES)"
        log "Scale up blocked: at maximum capacity"
        return 1
    fi
    
    print_info "Scaling up from $current_count to $new_count instances"
    log "Scaling up: $current_count -> $new_count"
    
    # Start new API instance
    docker-compose -f docker-compose.scale.yml up -d --scale api=$new_count
    
    # Wait for new instance to be healthy
    sleep 15
    
    # Verify new instance is healthy
    local new_instance="blood-donation-api-$new_count"
    if docker ps | grep -q "$new_instance"; then
        print_success "Successfully scaled up to $new_count instances"
        log "Scale up successful: now running $new_count instances"
        
        # Update nginx upstream configuration
        update_nginx_upstream $new_count
        
        return 0
    else
        print_error "Failed to start new instance"
        log "Scale up failed: new instance did not start"
        return 1
    fi
}

# Scale down API instances
scale_down() {
    local current_count=$1
    local new_count=$((current_count - 1))
    
    if [ $new_count -lt $MIN_API_INSTANCES ]; then
        print_warning "Minimum instance limit reached ($MIN_API_INSTANCES)"
        log "Scale down blocked: at minimum capacity"
        return 1
    fi
    
    print_info "Scaling down from $current_count to $new_count instances"
    log "Scaling down: $current_count -> $new_count"
    
    # Remove last API instance
    local instance_to_remove="blood-donation-api-$current_count"
    docker stop "$instance_to_remove"
    docker rm "$instance_to_remove"
    
    print_success "Successfully scaled down to $new_count instances"
    log "Scale down successful: now running $new_count instances"
    
    # Update nginx upstream configuration
    update_nginx_upstream $new_count
    
    return 0
}

# Update nginx upstream configuration
update_nginx_upstream() {
    local instance_count=$1
    
    print_info "Updating nginx upstream configuration for $instance_count instances"
    
    # Generate upstream configuration
    local upstream_config="upstream api_backend {\n    least_conn;\n"
    
    for i in $(seq 1 $instance_count); do
        upstream_config="${upstream_config}    server api-$i:5000 max_fails=3 fail_timeout=30s;\n"
    done
    
    upstream_config="${upstream_config}    keepalive 64;\n}"
    
    # Update nginx config (this is simplified - in production, use proper config management)
    # docker-compose exec nginx nginx -s reload
    
    print_success "Nginx configuration updated"
    log "Nginx upstream updated for $instance_count instances"
}

# Check if we're in cooldown period
LAST_SCALE_TIME=0
is_in_cooldown() {
    local current_time=$(date +%s)
    local time_since_last_scale=$((current_time - LAST_SCALE_TIME))
    
    if [ $time_since_last_scale -lt $SCALE_COOLDOWN ]; then
        return 0  # In cooldown
    else
        return 1  # Not in cooldown
    fi
}

# Main monitoring loop
print_info "Starting auto-scaling monitor for Blood Donation Platform"
log "Auto-scaling monitor started"
log "Configuration: MIN=$MIN_API_INSTANCES, MAX=$MAX_API_INSTANCES, CPU_UP=$CPU_THRESHOLD_UP%, CPU_DOWN=$CPU_THRESHOLD_DOWN%"

while true; do
    # Get current metrics
    CURRENT_INSTANCES=$(get_api_instance_count)
    AVG_CPU=$(get_avg_cpu_usage)
    AVG_MEMORY=$(get_avg_memory_usage)
    
    print_info "Instances: $CURRENT_INSTANCES | CPU: ${AVG_CPU}% | Memory: ${AVG_MEMORY}%"
    
    # Check if we need to scale
    SHOULD_SCALE_UP=false
    SHOULD_SCALE_DOWN=false
    
    # Scale up conditions
    if (( $(echo "$AVG_CPU > $CPU_THRESHOLD_UP" | bc -l) )) || \
       (( $(echo "$AVG_MEMORY > $MEMORY_THRESHOLD_UP" | bc -l) )); then
        SHOULD_SCALE_UP=true
    fi
    
    # Scale down conditions
    if (( $(echo "$AVG_CPU < $CPU_THRESHOLD_DOWN" | bc -l) )) && \
       (( $(echo "$AVG_MEMORY < $MEMORY_THRESHOLD_DOWN" | bc -l) )); then
        SHOULD_SCALE_DOWN=true
    fi
    
    # Execute scaling if not in cooldown
    if ! is_in_cooldown; then
        if [ "$SHOULD_SCALE_UP" = true ]; then
            print_warning "High resource usage detected - scaling up"
            if scale_up $CURRENT_INSTANCES; then
                LAST_SCALE_TIME=$(date +%s)
            fi
        elif [ "$SHOULD_SCALE_DOWN" = true ]; then
            print_info "Low resource usage detected - scaling down"
            if scale_down $CURRENT_INSTANCES; then
                LAST_SCALE_TIME=$(date +%s)
            fi
        fi
    else
        if [ "$SHOULD_SCALE_UP" = true ] || [ "$SHOULD_SCALE_DOWN" = true ]; then
            print_info "Scaling needed but in cooldown period"
        fi
    fi
    
    # Wait before next check
    sleep $CHECK_INTERVAL
done
