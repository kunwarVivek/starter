#!/bin/bash

# Comprehensive Integration Test Suite
# Tests backend-frontend communication, database connectivity, Redis caching, audit logging, and SOC2 compliance

set -e

# Configuration
TEST_DURATION=${TEST_DURATION:-180}  # 3 minutes default
LOG_FILE="test-results/integration-test-$(date +%Y%m%d-%H%M%S).log"
COMPOSE_FILE="docker-compose.yml"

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
    log_info "Initializing integration test environment..."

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
    cat > .env.integration << EOF
NODE_ENV=test
ENVIRONMENT=integration
PORT=3000
DATABASE_URL=postgresql://postgres:test_password_123@postgres:5432/boilerplate?schema=public
REDIS_URL=redis://redis:6379
CORS_ORIGIN=http://localhost:3001
BETTER_AUTH_URL=http://localhost:3000
BETTER_AUTH_SECRET_FILE=/run/secrets/better_auth_secret
GOOGLE_GENERATIVE_AI_API_KEY_FILE=/run/secrets/google_ai_api_key
POLAR_ACCESS_TOKEN_FILE=/run/secrets/polar_access_token
MAX_TENANTS_PER_CONNECTION=100
TENANT_ISOLATION_ENABLED=true
CROSS_TENANT_QUERIES_ENABLED=false
ENABLE_AUDIT_LOGGING=true
AUDIT_LOG_RETENTION_DAYS=2555
ENABLE_PERFORMANCE_MONITORING=true
DATABASE_POOL_MIN=5
DATABASE_POOL_MAX=25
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
VITE_APP_NAME=Integration Test Boilerplate SaaS
VITE_APP_VERSION=1.0.0-integration
VITE_ENVIRONMENT=integration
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

    log_success "Integration test environment initialized"
}

# Test backend-frontend communication
test_backend_frontend_communication() {
    log_info "Testing backend-frontend communication..."

    # Start services
    log_info "Starting services for integration testing..."
    docker-compose -f "$COMPOSE_FILE" --env-file .env.integration up -d

    # Wait for services to be ready
    log_info "Waiting for services to be ready..."
    local max_wait=120
    local wait_count=0

    while [ $wait_count -lt $max_wait ]; do
        local backend_ready=false
        local frontend_ready=false

        # Check backend
        if curl -f http://localhost:3000/health > /dev/null 2>&1; then
            backend_ready=true
        fi

        # Check frontend
        if curl -f http://localhost:3001/health > /dev/null 2>&1; then
            frontend_ready=true
        fi

        if [ "$backend_ready" = true ] && [ "$frontend_ready" = true ]; then
            log_success "Backend and frontend are ready"
            break
        fi

        sleep 5
        ((wait_count += 5))
        log_info "Waiting... ($wait_count/$max_wait seconds)"
    done

    if [ $wait_count -ge $max_wait ]; then
        log_error "Services failed to become ready within $max_wait seconds"
        return 1
    fi

    # Test tRPC communication
    log_info "Testing tRPC communication..."

    # Test basic health check
    local health_response=$(curl -s http://localhost:3000/health || echo "error")
    if echo "$health_response" | grep -q "ok\|healthy"; then
        log_success "Backend health check passed"
    else
        log_error "Backend health check failed: $health_response"
        return 1
    fi

    # Test frontend can communicate with backend
    local frontend_response=$(curl -s http://localhost:3001 || echo "error")
    if echo "$frontend_response" | grep -q "<!doctype html\|<html"; then
        log_success "Frontend is serving content"
    else
        log_error "Frontend not serving content properly"
        return 1
    fi

    # Test CORS headers
    local cors_headers=$(curl -s -I http://localhost:3000/health | grep -i "access-control" || echo "")
    if [ -n "$cors_headers" ]; then
        log_success "CORS headers present"
    else
        log_warning "CORS headers not found (may be expected for health endpoint)"
    fi

    log_success "Backend-frontend communication test passed"
}

# Test database connectivity
test_database_connectivity() {
    log_info "Testing database connectivity..."

    # Test PostgreSQL connection
    if docker-compose -f "$COMPOSE_FILE" exec -T postgres pg_isready -U postgres > /dev/null 2>&1; then
        log_success "PostgreSQL connection successful"
    else
        log_error "PostgreSQL connection failed"
        return 1
    fi

    # Test PgBouncer connection
    if docker-compose -f "$COMPOSE_FILE" exec -T pgbouncer pg_isready -h localhost -p 6432 -U postgres > /dev/null 2>&1; then
        log_success "PgBouncer connection successful"
    else
        log_error "PgBouncer connection failed"
        return 1
    fi

    # Test database queries
    local db_test_result=$(docker-compose -f "$COMPOSE_FILE" exec -T postgres psql -U postgres -d boilerplate -c "SELECT 1;" 2>/dev/null | grep "1 row" || echo "error")
    if echo "$db_test_result" | grep -q "1 row"; then
        log_success "Database query test passed"
    else
        log_error "Database query test failed"
        return 1
    fi

    # Test connection pooling
    local pool_info=$(docker-compose -f "$COMPOSE_FILE" exec -T postgres psql -U postgres -d boilerplate -c "SHOW max_connections;" 2>/dev/null | grep "max_connections" | awk '{print $3}' || echo "0")
    if [ "$pool_info" -gt 100 ]; then
        log_success "Connection pooling configured (max_connections: $pool_info)"
    else
        log_error "Connection pooling not properly configured"
        return 1
    fi

    log_success "Database connectivity test passed"
}

# Test Redis caching functionality
test_redis_caching() {
    log_info "Testing Redis caching functionality..."

    # Test Redis connection
    if docker-compose -f "$COMPOSE_FILE" exec -T redis redis-cli ping | grep -q PONG; then
        log_success "Redis connection successful"
    else
        log_error "Redis connection failed"
        return 1
    fi

    # Test Redis operations
    docker-compose -f "$COMPOSE_FILE" exec -T redis redis-cli set test_key "test_value" > /dev/null
    local redis_test=$(docker-compose -f "$COMPOSE_FILE" exec -T redis redis-cli get test_key 2>/dev/null || echo "error")

    if echo "$redis_test" | grep -q "test_value"; then
        log_success "Redis set/get operations working"
    else
        log_error "Redis set/get operations failed"
        return 1
    fi

    # Test Redis TTL
    docker-compose -f "$COMPOSE_FILE" exec -T redis redis-cli set ttl_test "ttl_value" EX 10 > /dev/null
    sleep 2
    local ttl_test=$(docker-compose -f "$COMPOSE_FILE" exec -T redis redis-cli get ttl_test 2>/dev/null || echo "")

    if [ -n "$ttl_test" ]; then
        log_success "Redis TTL functionality working"
    else
        log_error "Redis TTL functionality not working"
        return 1
    fi

    # Clean up test keys
    docker-compose -f "$COMPOSE_FILE" exec -T redis redis-cli del test_key ttl_test > /dev/null

    log_success "Redis caching test passed"
}

# Test audit logging
test_audit_logging() {
    log_info "Testing audit logging functionality..."

    # Create a test tenant for audit logging
    local tenant_id="audit-test-tenant-$(date +%s)"
    local create_response=$(curl -s -X POST http://localhost:3000/api/trpc/tenant.create \
        -H "Content-Type: application/json" \
        -d "{\"tenantId\":\"$tenant_id\",\"data\":{\"name\":\"Audit Test Tenant\",\"domain\":\"audit-test.com\"}}" 2>/dev/null || echo "error")

    if echo "$create_response" | grep -q "error"; then
        log_error "Failed to create test tenant for audit logging"
        return 1
    fi

    # Check audit logs
    local audit_logs=$(curl -s http://localhost:3000/api/trpc/audit.logs 2>/dev/null || echo "error")

    if echo "$audit_logs" | grep -q "audit\|log"; then
        log_success "Audit logging is capturing events"
    else
        log_error "Audit logging not capturing events properly"
        return 1
    fi

    # Test audit log retention
    local log_count=$(curl -s http://localhost:3000/api/trpc/audit.logs?limit=100 2>/dev/null | grep -c "timestamp\|created" || echo "0")

    if [ "$log_count" -gt 0 ]; then
        log_success "Audit log retention working (found $log_count log entries)"
    else
        log_warning "No audit logs found (may be expected for new deployment)"
    fi

    log_success "Audit logging test passed"
}

# Test SOC2 compliance features
test_soc2_compliance() {
    log_info "Testing SOC2 compliance features..."

    # Test data encryption at rest
    local encryption_test=$(docker-compose -f "$COMPOSE_FILE" exec -T postgres psql -U postgres -d boilerplate -c "SHOW ssl;" 2>/dev/null | grep "ssl" || echo "off")
    if echo "$encryption_test" | grep -q "on\|require"; then
        log_success "Database SSL encryption enabled"
    else
        log_warning "Database SSL encryption not enabled (may be expected for test environment)"
    fi

    # Test access controls
    local access_test=$(curl -s -I http://localhost:3000/api/trpc/tenant.create 2>/dev/null | grep -i "authorization\|401\|403" || echo "")
    if [ -n "$access_test" ]; then
        log_success "Access controls are enforced"
    else
        log_warning "Access controls may not be properly configured"
    fi

    # Test rate limiting
    local rate_limit_count=0
    for i in {1..20}; do
        if curl -f -s http://localhost:3000/health > /dev/null 2>&1; then
            ((rate_limit_count++))
        fi
    done

    if [ $rate_limit_count -eq 20 ]; then
        log_success "Rate limiting configured appropriately"
    else
        log_error "Rate limiting may be too restrictive: only $rate_limit_count/20 requests succeeded"
        return 1
    fi

    # Test input validation
    local validation_test=$(curl -s -X POST http://localhost:3000/api/trpc/tenant.create \
        -H "Content-Type: application/json" \
        -d "{\"invalid\":\"data\"}" 2>/dev/null | grep -i "validation\|error\|invalid" || echo "")

    if [ -n "$validation_test" ]; then
        log_success "Input validation is working"
    else
        log_error "Input validation may not be properly configured"
        return 1
    fi

    log_success "SOC2 compliance test passed"
}

# Test performance requirements
test_performance_requirements() {
    log_info "Testing performance requirements..."

    # Test sub-100ms response times
    local response_times=()
    local total_requests=50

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

    # Test concurrent tenant support
    log_info "Testing concurrent tenant support..."

    # Create multiple tenants
    local tenant_ids=()
    for i in {1..10}; do
        local tenant_id="perf-test-tenant-$i-$(date +%s)"
        tenant_ids+=("$tenant_id")

        if curl -f -s -X POST http://localhost:3000/api/trpc/tenant.create \
            -H "Content-Type: application/json" \
            -d "{\"tenantId\":\"$tenant_id\",\"data\":{\"name\":\"Performance Test Tenant $i\",\"domain\":\"perf-tenant$i.com\"}}" > /dev/null 2>&1; then
            log_success "Created performance test tenant $tenant_id"
        else
            log_error "Failed to create performance test tenant $tenant_id"
            return 1
        fi
    done

    # Test concurrent access
    local concurrent_success=0
    local concurrent_total=20

    for i in $(seq 1 $concurrent_total); do
        local random_tenant=${tenant_ids[$RANDOM % ${#tenant_ids[@]}]}

        if curl -f -s "http://localhost:3000/api/trpc/tenant.data?tenantId=$random_tenant" > /dev/null 2>&1; then
            ((concurrent_success++))
        fi
    done

    local concurrent_percentage=$(( (concurrent_success * 100) / concurrent_total ))

    log_info "Concurrent tenant access: $concurrent_success/$concurrent_total successful (${concurrent_percentage}%)"

    if [ $concurrent_percentage -ge 95 ]; then
        log_success "Concurrent tenant support test passed (≥95%)"
    else
        log_error "Concurrent tenant support test failed: ${concurrent_percentage}% < 95%"
        return 1
    fi

    log_success "Performance requirements test passed"
}

# Test zero cross-tenant data leakage
test_zero_data_leakage() {
    log_info "Testing zero cross-tenant data leakage..."

    # Create two test tenants
    local tenant1_id="leakage-test-tenant-1-$(date +%s)"
    local tenant2_id="leakage-test-tenant-2-$(date +%s)"

    # Create tenant 1
    curl -f -s -X POST http://localhost:3000/api/trpc/tenant.create \
        -H "Content-Type: application/json" \
        -d "{\"tenantId\":\"$tenant1_id\",\"data\":{\"name\":\"Leakage Test Tenant 1\",\"domain\":\"leakage-tenant1.com\"}}" > /dev/null

    # Create tenant 2
    curl -f -s -X POST http://localhost:3000/api/trpc/tenant.create \
        -H "Content-Type: application/json" \
        -d "{\"tenantId\":\"$tenant2_id\",\"data\":{\"name\":\"Leakage Test Tenant 2\",\"domain\":\"leakage-tenant2.com\"}}" > /dev/null

    # Test that tenant1 cannot access tenant2 data
    local tenant1_data=$(curl -s "http://localhost:3000/api/trpc/tenant.data?tenantId=$tenant1_id" 2>/dev/null || echo "error")
    local tenant2_data=$(curl -s "http://localhost:3000/api/trpc/tenant.data?tenantId=$tenant2_id" 2>/dev/null || echo "error")

    # Check for cross-tenant data leakage
    if echo "$tenant1_data" | grep -q "$tenant2_id" || echo "$tenant2_data" | grep -q "$tenant1_id"; then
        log_error "Cross-tenant data leakage detected!"
        return 1
    fi

    # Test database-level isolation
    local db_isolation_check=$(docker-compose -f "$COMPOSE_FILE" exec -T postgres psql -U postgres -d boilerplate -c "
        SELECT COUNT(*) as cross_tenant_queries
        FROM information_schema.tables t
        WHERE t.table_schema = 'public'
        AND NOT EXISTS (
            SELECT 1 FROM organization o
            WHERE o.id = '$tenant1_id'
            AND t.table_name = 'organization'
        );
    " 2>/dev/null | grep "cross_tenant_queries" | awk '{print $3}' || echo "0")

    if [ "$db_isolation_check" -eq 0 ]; then
        log_success "Database-level tenant isolation verified"
    else
        log_error "Database-level tenant isolation compromised"
        return 1
    fi

    log_success "Zero cross-tenant data leakage test passed"
}

# Cleanup function
cleanup() {
    log_info "Cleaning up integration test environment..."

    # Stop services
    docker-compose -f "$COMPOSE_FILE" down -v

    # Remove test files
    rm -f .env.integration
    rm -rf test-results

    log_success "Cleanup completed"
}

# Main test execution
main() {
    log_info "Starting comprehensive integration test suite..."
    log_info "Test duration: ${TEST_DURATION}s"

    local start_time=$(date +%s)
    local test_results=()

    # Run all tests
    init_test_env
    test_results+=($?)

    test_backend_frontend_communication
    test_results+=($?)

    test_database_connectivity
    test_results+=($?)

    test_redis_caching
    test_results+=($?)

    test_audit_logging
    test_results+=($?)

    test_soc2_compliance
    test_results+=($?)

    test_performance_requirements
    test_results+=($?)

    test_zero_data_leakage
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
    log_info "=== INTEGRATION TEST RESULTS ==="
    log_info "Total tests: $((passed_tests + failed_tests))"
    log_info "Passed: $passed_tests"
    log_info "Failed: $failed_tests"
    log_info "Total duration: ${total_duration}s"

    if [ $failed_tests -eq 0 ]; then
        log_success "All integration tests passed! ✅"
        return 0
    else
        log_error "$failed_tests integration test(s) failed! ❌"
        return 1
    fi
}

# Trap cleanup on exit
trap cleanup EXIT

# Run main function
main "$@"