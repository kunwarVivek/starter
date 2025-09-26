#!/bin/bash

# Comprehensive Docker Deployment Test Suite
# Tests Docker Compose configuration, service startup, dependencies, multi-tenancy, and performance

set -e

# Configuration
COMPOSE_FILE="docker-compose.yml"
TEST_DURATION=${TEST_DURATION:-300}  # 5 minutes default
MAX_TENANTS=${MAX_TENANTS:-100}
CONCURRENT_USERS=${CONCURRENT_USERS:-50}
LOG_FILE="test-results/docker-test-$(date +%Y%m%d-%H%M%S).log"

# Colors for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m' # No Color

# Logging functions
log_info() {
    echo -e "${BLUE}[INFO]${NC} $1" | tee -a "$LOG_FILE"
}

log_success() {
    echo -e "${GREEN}[SUCCESS]${NC} $1" | tee -a "$LOG_FILE"
}

log_warning() {
    echo -e "${YELLOW}[WARNING]${NC} $1" | tee -a "$LOG_FILE"
}

log_error() {
    echo -e "${RED}[ERROR]${NC} $1" | tee -a "$LOG_FILE"
}

# Initialize test environment
init_test_env() {
    log_info "Initializing test environment..."

    # Create test results directory
    mkdir -p "test-results"

    # Generate test secrets if they don't exist
    if [ ! -f "secrets/postgres_password.txt" ]; then
        log_info "Generating test secrets..."
        mkdir -p secrets
        echo -n "test_password_123" > secrets/postgres_password.txt
        openssl rand -hex 64 > secrets/better_auth_secret.txt
        echo -n "test_key_123" > secrets/google_ai_api_key.txt
        echo -n "test_token_123" > secrets/polar_access_token.txt
        echo -n "test_key_456" > secrets/grafana_admin_password.txt
        echo -n "test_key_789" > secrets/grafana_secret_key.txt
        echo -n "test_backup_key" > secrets/backup_encryption_key.txt
    fi

    # Create test environment file
    cat > .env.test << EOF
NODE_ENV=test
ENVIRONMENT=test
PORT=3000
DATABASE_URL=postgresql://postgres:test_password_123@postgres:5432/boilerplate?schema=public
REDIS_URL=redis://redis:6379
CORS_ORIGIN=http://localhost:3001
BETTER_AUTH_URL=http://localhost:3000
BETTER_AUTH_SECRET_FILE=/run/secrets/better_auth_secret
GOOGLE_GENERATIVE_AI_API_KEY_FILE=/run/secrets/google_ai_api_key
POLAR_ACCESS_TOKEN_FILE=/run/secrets/polar_access_token
MAX_TENANTS_PER_CONNECTION=200
TENANT_ISOLATION_ENABLED=true
CROSS_TENANT_QUERIES_ENABLED=false
ENABLE_AUDIT_LOGGING=true
AUDIT_LOG_RETENTION_DAYS=2555
ENABLE_PERFORMANCE_MONITORING=true
DATABASE_POOL_MIN=10
DATABASE_POOL_MAX=50
DATABASE_POOL_TIMEOUT=20
DATABASE_POOL_IDLE_TIMEOUT=300
REDIS_TTL=3600
CACHE_ENABLED=true
CACHE_TTL=3600
SESSION_COOKIE_SECURE=false
SESSION_COOKIE_SAME_SITE=lax
RATE_LIMIT_WINDOW_MS=900000
RATE_LIMIT_MAX_REQUESTS=1000
SOC2_COMPLIANCE_ENABLED=true
FEATURE_TENANT_ANALYTICS=true
FEATURE_ADVANCED_REPORTING=true
FEATURE_API_RATE_LIMITING=true
FEATURE_AUDIT_LOGGING=true
FEATURE_MULTI_TENANCY=true
FEATURE_PERFORMANCE_OPTIMIZATION=true
VITE_SERVER_URL=http://localhost:3000/api/trpc
VITE_APP_NAME=Test Boilerplate SaaS
VITE_APP_VERSION=1.0.0-test
VITE_ENVIRONMENT=test
VITE_API_TIMEOUT=10000
VITE_MAX_RETRIES=3
VITE_RETRY_DELAY=1000
VITE_ENABLE_ANALYTICS=true
VITE_ENABLE_ERROR_REPORTING=true
VITE_ENABLE_PERFORMANCE_MONITORING=true
VITE_HSTS_ENABLED=false
VITE_CSP_ENABLED=true
VITE_DEV_TOOLS_ENABLED=true
VITE_DEBUG=true
PROMETHEUS_URL=http://prometheus:9090
GRAFANA_URL=http://grafana:3000
EOF

    log_success "Test environment initialized"
}

# Test Docker Compose configuration
test_docker_compose_config() {
    log_info "Testing Docker Compose configuration..."

    # Validate compose file syntax
    if ! docker-compose -f "$COMPOSE_FILE" config > /dev/null 2>&1; then
        log_error "Invalid Docker Compose configuration"
        return 1
    fi

    # Check required services
    local required_services=("postgres" "redis" "backend" "frontend" "prometheus" "grafana")
    for service in "${required_services[@]}"; do
        if ! docker-compose -f "$COMPOSE_FILE" config | grep -q "services:"; then
            log_error "Service $service not found in configuration"
            return 1
        fi
    done

    # Check network configuration
    if ! docker-compose -f "$COMPOSE_FILE" config | grep -q "networks:"; then
        log_error "Network configuration missing"
        return 1
    fi

    # Check secrets configuration
    if ! docker-compose -f "$COMPOSE_FILE" config | grep -q "secrets:"; then
        log_error "Secrets configuration missing"
        return 1
    fi

    log_success "Docker Compose configuration is valid"
}

# Test service startup and dependencies
test_service_startup() {
    log_info "Testing service startup and dependencies..."

    # Start services
    log_info "Starting Docker services..."
    docker-compose -f "$COMPOSE_FILE" --env-file .env.test up -d

    # Wait for services to be healthy
    log_info "Waiting for services to become healthy..."
    local max_wait=300
    local wait_count=0

    while [ $wait_count -lt $max_wait ]; do
        local healthy_count=0
        local total_services=4  # postgres, redis, backend, frontend

        # Check PostgreSQL
        if docker-compose -f "$COMPOSE_FILE" exec -T postgres pg_isready -U postgres > /dev/null 2>&1; then
            ((healthy_count++))
        fi

        # Check Redis
        if docker-compose -f "$COMPOSE_FILE" exec -T redis redis-cli ping | grep -q PONG; then
            ((healthy_count++))
        fi

        # Check Backend
        if curl -f http://localhost:3000/health > /dev/null 2>&1; then
            ((healthy_count++))
        fi

        # Check Frontend
        if curl -f http://localhost:3001/health > /dev/null 2>&1; then
            ((healthy_count++))
        fi

        if [ $healthy_count -eq $total_services ]; then
            log_success "All services are healthy"
            return 0
        fi

        sleep 5
        ((wait_count += 5))
        log_info "Waiting... ($wait_count/$max_wait seconds)"
    done

    log_error "Services failed to become healthy within $max_wait seconds"
    return 1
}

# Test multi-tenancy functionality
test_multi_tenancy() {
    log_info "Testing multi-tenancy functionality..."

    # Create test tenants
    local tenant_count=0
    local max_tenants=${MAX_TENANTS:-10}

    while [ $tenant_count -lt $max_tenants ]; do
        local tenant_id="test-tenant-$(printf '%03d' $tenant_count)"
        local tenant_data="{\"name\":\"Test Tenant $tenant_count\",\"domain\":\"tenant$tenant_count.test.com\"}"

        # Create tenant via API
        if curl -f -X POST http://localhost:3000/api/trpc/tenant.create \
            -H "Content-Type: application/json" \
            -d "{\"tenantId\":\"$tenant_id\",\"data\":$tenant_data}" > /dev/null 2>&1; then
            log_success "Created tenant $tenant_id"
        else
            log_error "Failed to create tenant $tenant_id"
            return 1
        fi

        ((tenant_count++))
    done

    # Test tenant isolation
    log_info "Testing tenant isolation..."
    local isolation_test_passed=true

    for i in {0..4}; do
        local tenant1="test-tenant-$(printf '%03d' $i)"
        local tenant2="test-tenant-$(printf '%03d' $((i+1)))"

        # Test that tenant1 cannot access tenant2 data
        local response=$(curl -s http://localhost:3000/api/trpc/tenant.data?tenantId="$tenant1" || echo "error")

        if echo "$response" | grep -q "error" || echo "$response" | grep -q "$tenant2"; then
            log_error "Tenant isolation failed between $tenant1 and $tenant2"
            isolation_test_passed=false
            break
        fi
    done

    if [ "$isolation_test_passed" = true ]; then
        log_success "Multi-tenancy isolation test passed"
    else
        log_error "Multi-tenancy isolation test failed"
        return 1
    fi
}

# Test performance requirements
test_performance() {
    log_info "Testing performance requirements..."

    # Test response times
    local response_times=()
    local total_requests=100

    for i in $(seq 1 $total_requests); do
        local start_time=$(date +%s%N)
        curl -f -s http://localhost:3000/health > /dev/null
        local end_time=$(date +%s%N)
        local response_time=$(( (end_time - start_time) / 1000000 ))  # Convert to milliseconds
        response_times+=($response_time)
    done

    # Calculate statistics
    local sum=0
    local min_time=${response_times[0]}
    local max_time=${response_times[0]}

    for time in "${response_times[@]}"; do
        sum=$((sum + time))
        if [ $time -lt $min_time ]; then min_time=$time; fi
        if [ $time -gt $max_time ]; then max_time=$time; fi
    done

    local avg_time=$((sum / total_requests))

    log_info "Performance Results:"
    log_info "  Average response time: ${avg_time}ms"
    log_info "  Min response time: ${min_time}ms"
    log_info "  Max response time: ${max_time}ms"

    # Check against requirements
    if [ $avg_time -le 100 ]; then
        log_success "Average response time meets requirement (≤100ms)"
    else
        log_error "Average response time exceeds requirement: ${avg_time}ms > 100ms"
        return 1
    fi

    # Test concurrent load
    log_info "Testing concurrent load..."
    local concurrent_start=$(date +%s%N)

    # Run concurrent requests
    for i in $(seq 1 $CONCURRENT_USERS); do
        curl -f -s http://localhost:3000/health > /dev/null &
    done

    wait

    local concurrent_end=$(date +%s%N)
    local concurrent_duration=$(( (concurrent_end - concurrent_start) / 1000000 ))

    log_info "Concurrent load test completed in ${concurrent_duration}ms"

    if [ $concurrent_duration -lt 5000 ]; then  # Should complete within 5 seconds
        log_success "Concurrent load test passed"
    else
        log_error "Concurrent load test failed: took ${concurrent_duration}ms"
        return 1
    fi
}

# Test backup and recovery
test_backup_recovery() {
    log_info "Testing backup and recovery procedures..."

    # Trigger manual backup
    log_info "Creating manual backup..."
    docker-compose -f "$COMPOSE_FILE" exec backup /backup/scripts/backup.sh

    # Check if backup was created
    if [ -f "backup_archives/backup-$(date +%Y-%m-%d).sql.gz" ]; then
        log_success "Backup created successfully"
    else
        log_error "Backup creation failed"
        return 1
    fi

    # Test backup integrity (basic check)
    if gzip -t "backup_archives/backup-$(date +%Y-%m-%d).sql.gz" 2>/dev/null; then
        log_success "Backup integrity check passed"
    else
        log_error "Backup integrity check failed"
        return 1
    fi
}

# Test monitoring and observability
test_monitoring() {
    log_info "Testing monitoring and observability..."

    # Test Prometheus metrics endpoint
    if curl -f http://localhost:9090/metrics > /dev/null 2>&1; then
        log_success "Prometheus metrics endpoint accessible"
    else
        log_error "Prometheus metrics endpoint not accessible"
        return 1
    fi

    # Test Grafana
    if curl -f http://localhost:3002/api/health > /dev/null 2>&1; then
        log_success "Grafana health check passed"
    else
        log_error "Grafana health check failed"
        return 1
    fi

    # Test application metrics
    if curl -f http://localhost:3000/metrics > /dev/null 2>&1; then
        log_success "Application metrics endpoint accessible"
    else
        log_error "Application metrics endpoint not accessible"
        return 1
    fi
}

# Cleanup function
cleanup() {
    log_info "Cleaning up test environment..."

    # Stop services
    docker-compose -f "$COMPOSE_FILE" down -v

    # Remove test files
    rm -f .env.test
    rm -rf test-results

    log_success "Cleanup completed"
}

# Main test execution
main() {
    log_info "Starting comprehensive Docker deployment test suite..."
    log_info "Test duration: ${TEST_DURATION}s"
    log_info "Max tenants: ${MAX_TENANTS:-10}"
    log_info "Concurrent users: ${CONCURRENT_USERS:-50}"

    local start_time=$(date +%s)
    local test_results=()

    # Run all tests
    init_test_env
    test_results+=($?)

    test_docker_compose_config
    test_results+=($?)

    test_service_startup
    test_results+=($?)

    test_multi_tenancy
    test_results+=($?)

    test_performance
    test_results+=($?)

    test_backup_recovery
    test_results+=($?)

    test_monitoring
    test_results+=($?)

    # Calculate results
    local end_time=$(date +%s)
    local total_duration=$((end_time - start_time))
    local passed_tests=0
    local failed_tests=0

    for result in "${test_results[@]}"; do
        if [ $result -eq 0 ]; then
            ((passed_tests++))
        else
            ((failed_tests++))
        fi
    done

    # Final report
    log_info "=== TEST RESULTS ==="
    log_info "Total tests: $((passed_tests + failed_tests))"
    log_info "Passed: $passed_tests"
    log_info "Failed: $failed_tests"
    log_info "Total duration: ${total_duration}s"

    if [ $failed_tests -eq 0 ]; then
        log_success "All tests passed! ✅"
        return 0
    else
        log_error "$failed_tests test(s) failed! ❌"
        return 1
    fi
}

# Trap cleanup on exit
trap cleanup EXIT

# Run main function
main "$@"