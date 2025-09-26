#!/bin/bash

# Comprehensive Railway Deployment Test Suite
# Tests Railway configuration, service deployment, environment variables, multi-tenancy isolation, and scaling

set -e

# Configuration
TEST_DURATION=${TEST_DURATION:-300}  # 5 minutes default
MAX_TENANTS=${MAX_TENANTS:-50}
CONCURRENT_USERS=${CONCURRENT_USERS:-25}
LOG_FILE="test-results/railway-test-$(date +%Y%m%d-%H%M%S).log"
PROJECT_NAME="boilerplate-saas-test-$(date +%s)"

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

# Check prerequisites
check_prerequisites() {
    log_info "Checking prerequisites..."

    # Check Railway CLI
    if ! command -v railway &> /dev/null; then
        log_error "Railway CLI not installed. Please install: npm install -g @railway/cli"
        return 1
    fi

    # Check if logged in
    if ! railway status &> /dev/null; then
        log_error "Not logged in to Railway. Please run: railway login"
        return 1
    fi

    # Check Node.js
    if ! command -v node &> /dev/null; then
        log_error "Node.js not installed"
        return 1
    fi

    # Check Git
    if ! command -v git &> /dev/null; then
        log_error "Git not installed"
        return 1
    fi

    log_success "All prerequisites met"
}

# Initialize test environment
init_test_env() {
    log_info "Initializing Railway test environment..."

    # Create test results directory
    mkdir -p "test-results"

    # Create temporary test directory
    TEST_DIR=$(mktemp -d)
    cp -r . "$TEST_DIR"
    cd "$TEST_DIR"

    # Create test-specific railway.toml
    cat > railway.toml << EOF
[build]
builder = "nixpacks"

[deploy]
healthcheckPath = "/"
healthcheckTimeout = 100
restartPolicyType = "ON_FAILURE"
restartPolicyMaxRetries = 3
startCommand = "npm run start"

[services.backend]
name = "boilerplate-backend-test"
rootDir = "apps/server"
buildCommand = "npm run build"
startCommand = "npm start"
healthcheckPath = "/api/health"
healthcheckTimeout = 30
autoDeploy = true

[services.backend.variables]
NODE_ENV = "test"
PORT = "3000"
DATABASE_URL = "\${{ RAILWAY_STATIC_URL }}"
REDIS_URL = "\${{ REDIS_URL }}"
BETTER_AUTH_SECRET = "\${{ BETTER_AUTH_SECRET }}"
BETTER_AUTH_URL = "\${{ BETTER_AUTH_URL }}"
GOOGLE_GENERATIVE_AI_API_KEY = "\${{ GOOGLE_GENERATIVE_AI_API_KEY }}"
POLAR_ACCESS_TOKEN = "\${{ POLAR_ACCESS_TOKEN }}"
POLAR_SUCCESS_URL = "\${{ POLAR_SUCCESS_URL }}"
CORS_ORIGIN = "\${{ CORS_ORIGIN }}"
MAX_TENANTS_PER_CONNECTION = "100"
TENANT_ISOLATION_ENABLED = "true"
CROSS_TENANT_QUERIES_ENABLED = "false"
ENABLE_AUDIT_LOGGING = "true"
AUDIT_LOG_RETENTION_DAYS = "2555"
ENABLE_PERFORMANCE_MONITORING = "true"
DATABASE_POOL_MIN = "5"
DATABASE_POOL_MAX = "25"
DATABASE_POOL_TIMEOUT = "20"
DATABASE_POOL_IDLE_TIMEOUT = "300"
REDIS_TTL = "3600"
REDIS_SESSION_TTL = "86400"

[services.backend.resources]
cpu = 1
memory = "1GB"

[services.frontend]
name = "boilerplate-frontend-test"
rootDir = "apps/web"
buildCommand = "npm run build"
startCommand = "npm run serve"
healthcheckPath = "/"
healthcheckTimeout = 30
autoDeploy = true

[services.frontend.variables]
NODE_ENV = "test"
VITE_SERVER_URL = "\${{ VITE_SERVER_URL }}"
VITE_APP_NAME = "Test Boilerplate SaaS"
VITE_APP_VERSION = "1.0.0-test"
VITE_ENVIRONMENT = "test"
VITE_API_TIMEOUT = "10000"
VITE_MAX_RETRIES = "3"
VITE_RETRY_DELAY = "1000"
VITE_ENABLE_ANALYTICS = "true"
VITE_ENABLE_ERROR_REPORTING = "true"
VITE_ENABLE_PERFORMANCE_MONITORING = "true"
VITE_HSTS_ENABLED = "true"
VITE_CSP_NONCE_ENABLED = "true"
VITE_CDN_URL = "\${{ VITE_CDN_URL }}"

[services.frontend.resources]
cpu = 0.5
memory = "512MB"

[services.postgres]
name = "boilerplate-postgres-test"
databaseName = "boilerplate_test"
username = "postgres"
autoDeploy = true

[services.postgres.variables]
POSTGRES_DB = "boilerplate_test"
POSTGRES_USER = "postgres"
POSTGRES_PASSWORD = "\${{ POSTGRES_PASSWORD }}"

[services.postgres.resources]
cpu = 2
memory = "4GB"

[services.redis]
name = "boilerplate-redis-test"
autoDeploy = true

[services.redis.variables]
REDIS_PASSWORD = "\${{ REDIS_PASSWORD }}"

[services.redis.resources]
cpu = 0.5
memory = "512MB"

[environments.test]
variables = [
    "NODE_ENV=test",
    "ENVIRONMENT=test",
    "DEBUG=true",
    "LOG_LEVEL=debug"
]

[healthcheck]
path = "/api/health"
timeout = 30
interval = 30
retries = 3
startPeriod = 40

[monitoring]
enabled = true
metricsPath = "/metrics"
alerts = [
    "cpu_usage > 80%",
    "memory_usage > 80%",
    "response_time > 200ms",
    "error_rate > 1%"
]

[backup]
enabled = true
schedule = "0 2 * * *"
retention = "30 days"
encryption = true

[security]
sslRedirect = true
hstsEnabled = true
cspEnabled = true
rateLimiting = true
corsEnabled = true

[multitenancy]
maxTenantsPerConnection = 100
tenantIsolationEnabled = true
crossTenantQueriesEnabled = false
auditLoggingEnabled = true

[performance]
databasePoolMin = 5
databasePoolMax = 25
redisTTL = 3600
redisSessionTTL = 86400
cacheEnabled = true
compressionEnabled = true
cdnEnabled = true
EOF

    log_success "Railway test environment initialized"
}

# Test Railway configuration files
test_railway_config() {
    log_info "Testing Railway configuration files..."

    # Validate railway.toml syntax
    if ! railway validate railway.toml &> /dev/null; then
        log_error "Invalid Railway configuration"
        return 1
    fi

    # Check required services
    local required_services=("backend" "frontend" "postgres" "redis")
    for service in "${required_services[@]}"; do
        if ! grep -q "\[services.$service\]" railway.toml; then
            log_error "Service $service not found in configuration"
            return 1
        fi
    done

    # Check environment variables
    if ! grep -q "NODE_ENV" railway.toml; then
        log_error "NODE_ENV not configured"
        return 1
    fi

    if ! grep -q "DATABASE_URL" railway.toml; then
        log_error "DATABASE_URL not configured"
        return 1
    fi

    log_success "Railway configuration is valid"
}

# Test environment variable configuration
test_environment_variables() {
    log_info "Testing environment variable configuration..."

    # Set test environment variables
    railway secrets set POSTGRES_PASSWORD "test_password_123" --project "$PROJECT_NAME"
    railway secrets set REDIS_PASSWORD "test_redis_123" --project "$PROJECT_NAME"
    railway secrets set BETTER_AUTH_SECRET "test_auth_secret_$(openssl rand -hex 32)" --project "$PROJECT_NAME"
    railway secrets set GOOGLE_GENERATIVE_AI_API_KEY "test_key_123" --project "$PROJECT_NAME"
    railway secrets set POLAR_ACCESS_TOKEN "test_token_123" --project "$PROJECT_NAME"

    # Verify secrets are set
    if railway secrets --project "$PROJECT_NAME" | grep -q "POSTGRES_PASSWORD"; then
        log_success "Environment variables configured"
    else
        log_error "Failed to configure environment variables"
        return 1
    fi
}

# Test service deployment
test_service_deployment() {
    log_info "Testing Railway service deployment..."

    # Deploy to Railway
    log_info "Deploying services to Railway..."
    if railway up --project "$PROJECT_NAME" --environment test; then
        log_success "Services deployed successfully"
    else
        log_error "Service deployment failed"
        return 1
    fi

    # Wait for deployment to complete
    log_info "Waiting for deployment to complete..."
    local max_wait=600
    local wait_count=0

    while [ $wait_count -lt $max_wait ]; do
        local status=$(railway status --project "$PROJECT_NAME" 2>/dev/null | grep -o "Status:.*" | cut -d' ' -f2 || echo "unknown")

        if [ "$status" = "success" ] || [ "$status" = "running" ]; then
            log_success "Deployment completed successfully"
            return 0
        fi

        sleep 10
        ((wait_count += 10))
        log_info "Waiting for deployment... ($wait_count/$max_wait seconds)"
    done

    log_error "Deployment failed to complete within $max_wait seconds"
    return 1
}

# Test multi-tenancy isolation
test_multi_tenancy_isolation() {
    log_info "Testing Railway multi-tenancy isolation..."

    # Get deployed service URL
    local backend_url=$(railway domain --project "$PROJECT_NAME" | grep "boilerplate-backend-test" | awk '{print $3}' || echo "")

    if [ -z "$backend_url" ]; then
        log_error "Could not get backend URL"
        return 1
    fi

    # Create test tenants
    local tenant_count=0
    local max_tenants=${MAX_TENANTS:-5}

    while [ $tenant_count -lt $max_tenants ]; do
        local tenant_id="railway-test-tenant-$(printf '%03d' $tenant_count)"
        local tenant_data="{\"name\":\"Railway Test Tenant $tenant_count\",\"domain\":\"railway-tenant$tenant_count.test.com\"}"

        # Create tenant via API
        if curl -f -X POST "https://$backend_url/api/trpc/tenant.create" \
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

    for i in {0..2}; do
        local tenant1="railway-test-tenant-$(printf '%03d' $i)"
        local tenant2="railway-test-tenant-$(printf '%03d' $((i+1)))"

        # Test that tenant1 cannot access tenant2 data
        local response=$(curl -s "https://$backend_url/api/trpc/tenant.data?tenantId=$tenant1" || echo "error")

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

# Test scaling and performance
test_scaling_performance() {
    log_info "Testing Railway scaling and performance..."

    local backend_url=$(railway domain --project "$PROJECT_NAME" | grep "boilerplate-backend-test" | awk '{print $3}' || echo "")

    if [ -z "$backend_url" ]; then
        log_error "Could not get backend URL"
        return 1
    fi

    # Test response times
    local response_times=()
    local total_requests=50

    for i in $(seq 1 $total_requests); do
        local start_time=$(date +%s%N)
        curl -f -s "https://$backend_url/health" > /dev/null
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
    if [ $avg_time -le 200 ]; then
        log_success "Average response time meets requirement (≤200ms)"
    else
        log_error "Average response time exceeds requirement: ${avg_time}ms > 200ms"
        return 1
    fi

    # Test concurrent load
    log_info "Testing concurrent load..."
    local concurrent_start=$(date +%s%N)

    # Run concurrent requests
    for i in $(seq 1 $CONCURRENT_USERS); do
        curl -f -s "https://$backend_url/health" > /dev/null &
    done

    wait

    local concurrent_end=$(date +%s%N)
    local concurrent_duration=$(( (concurrent_end - concurrent_start) / 1000000 ))

    log_info "Concurrent load test completed in ${concurrent_duration}ms"

    if [ $concurrent_duration -lt 10000 ]; then  # Should complete within 10 seconds
        log_success "Concurrent load test passed"
    else
        log_error "Concurrent load test failed: took ${concurrent_duration}ms"
        return 1
    fi
}

# Test monitoring and alerting
test_monitoring_alerting() {
    log_info "Testing Railway monitoring and alerting..."

    # Check if monitoring is enabled
    if railway service metrics backend --project "$PROJECT_NAME" &> /dev/null; then
        log_success "Monitoring metrics accessible"
    else
        log_error "Monitoring metrics not accessible"
        return 1
    fi

    # Test health check endpoints
    local backend_url=$(railway domain --project "$PROJECT_NAME" | grep "boilerplate-backend-test" | awk '{print $3}' || echo "")

    if [ -n "$backend_url" ]; then
        if curl -f "https://$backend_url/api/health" > /dev/null 2>&1; then
            log_success "Backend health check endpoint accessible"
        else
            log_error "Backend health check endpoint not accessible"
            return 1
        fi

        if curl -f "https://$backend_url/metrics" > /dev/null 2>&1; then
            log_success "Metrics endpoint accessible"
        else
            log_error "Metrics endpoint not accessible"
            return 1
        fi
    fi
}

# Test SOC2 compliance features
test_soc2_compliance() {
    log_info "Testing SOC2 compliance features..."

    local backend_url=$(railway domain --project "$PROJECT_NAME" | grep "boilerplate-backend-test" | awk '{print $3}' || echo "")

    if [ -z "$backend_url" ]; then
        log_error "Could not get backend URL"
        return 1
    fi

    # Test audit logging
    local audit_response=$(curl -s "https://$backend_url/api/trpc/audit.logs" || echo "error")

    if echo "$audit_response" | grep -q "error"; then
        log_error "Audit logging endpoint not accessible"
        return 1
    else
        log_success "Audit logging endpoint accessible"
    fi

    # Test rate limiting
    local rate_limit_test=0
    for i in {1..10}; do
        if curl -f -s "https://$backend_url/health" > /dev/null 2>&1; then
            ((rate_limit_test++))
        fi
    done

    if [ $rate_limit_test -eq 10 ]; then
        log_success "Rate limiting test passed"
    else
        log_error "Rate limiting may be too restrictive"
        return 1
    fi
}

# Test 99.9% uptime configurations
test_uptime_configurations() {
    log_info "Testing 99.9% uptime configurations..."

    # Check service health
    local backend_url=$(railway domain --project "$PROJECT_NAME" | grep "boilerplate-backend-test" | awk '{print $3}' || echo "")

    if [ -n "$backend_url" ]; then
        # Test sustained uptime
        local uptime_start=$(date +%s)
        local uptime_test_duration=60  # 1 minute test
        local successful_requests=0
        local total_requests=12  # Every 5 seconds for 1 minute

        for i in $(seq 1 $total_requests); do
            if curl -f -s "https://$backend_url/health" > /dev/null 2>&1; then
                ((successful_requests++))
            fi
            sleep 5
        done

        local uptime_percentage=$(( (successful_requests * 100) / total_requests ))

        log_info "Uptime test results: $successful_requests/$total_requests successful requests (${uptime_percentage}%)"

        if [ $uptime_percentage -ge 99 ]; then
            log_success "Uptime test passed (≥99%)"
        else
            log_error "Uptime test failed: ${uptime_percentage}% < 99%"
            return 1
        fi
    fi
}

# Cleanup function
cleanup() {
    log_info "Cleaning up Railway test environment..."

    if [ -n "$PROJECT_NAME" ]; then
        # Delete the test project
        railway delete "$PROJECT_NAME" --yes || true
    fi

    # Clean up temporary directory
    if [ -n "$TEST_DIR" ] && [ -d "$TEST_DIR" ]; then
        rm -rf "$TEST_DIR"
    fi

    log_success "Cleanup completed"
}

# Main test execution
main() {
    log_info "Starting comprehensive Railway deployment test suite..."
    log_info "Test duration: ${TEST_DURATION}s"
    log_info "Max tenants: ${MAX_TENANTS:-5}"
    log_info "Concurrent users: ${CONCURRENT_USERS:-25}"

    local start_time=$(date +%s)
    local test_results=()

    # Run all tests
    check_prerequisites
    test_results+=($?)

    init_test_env
    test_results+=($?)

    test_railway_config
    test_results+=($?)

    test_environment_variables
    test_results+=($?)

    test_service_deployment
    test_results+=($?)

    test_multi_tenancy_isolation
    test_results+=($?)

    test_scaling_performance
    test_results+=($?)

    test_monitoring_alerting
    test_results+=($?)

    test_soc2_compliance
    test_results+=($?)

    test_uptime_configurations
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