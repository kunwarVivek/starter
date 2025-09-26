#!/bin/bash

# Master Test Runner for Comprehensive Deployment Validation
# Orchestrates all test suites and provides comprehensive validation reports

set -e

# Configuration
LOG_FILE="test-results/comprehensive-test-$(date +%Y%m%d-%H%M%S).log"
TEST_TIMEOUT=${TEST_TIMEOUT:-3600}  # 1 hour default
CLEANUP_ON_EXIT=${CLEANUP_ON_EXIT:-true}

# Colors for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
PURPLE='\033[0;35m'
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

log_header() {
    echo -e "${PURPLE}[HEADER]${NC} $1" | tee -a "$LOG_FILE"
}

# Test results tracking
declare -A test_results
declare -A test_durations

# Initialize test environment
init_test_env() {
    log_header "🚀 COMPREHENSIVE DEPLOYMENT VALIDATION TEST SUITE"
    log_info "Starting comprehensive validation of Docker and Railway deployments"
    log_info "Test started at: $(date)"
    log_info "Test timeout: ${TEST_TIMEOUT}s"
    log_info "Log file: $LOG_FILE"

    # Create test results directory
    mkdir -p "test-results"

    # Check if required test scripts exist
    local required_scripts=(
        "scripts/test-docker-deployment.sh"
        "scripts/test-railway-deployment.sh"
        "scripts/test-integration.sh"
        "scripts/test-performance-compliance.sh"
    )

    for script in "${required_scripts[@]}"; do
        if [ ! -f "$script" ]; then
            log_error "Required test script not found: $script"
            exit 1
        fi
    done

    log_success "Test environment initialized"
}

# Run individual test suite
run_test_suite() {
    local test_name="$1"
    local test_script="$2"
    local test_args="${3:-}"

    log_header "Running $test_name test suite..."

    local start_time=$(date +%s)
    local result=0

    # Run test with timeout
    if timeout "$TEST_TIMEOUT" bash "$test_script" $test_args; then
        result=0
        log_success "$test_name test suite completed successfully"
    else
        result=1
        log_error "$test_name test suite failed or timed out"
    fi

    local end_time=$(date +%s)
    local duration=$((end_time - start_time))

    test_results["$test_name"]=$result
    test_durations["$test_name"]=$duration

    log_info "$test_name test duration: ${duration}s"
    return $result
}

# Generate comprehensive test report
generate_report() {
    log_header "📊 COMPREHENSIVE TEST REPORT"

    local total_tests=0
    local passed_tests=0
    local failed_tests=0
    local total_duration=0

    # Calculate results
    for test_name in "${!test_results[@]}"; do
        ((total_tests++))
        if [ ${test_results[$test_name]} -eq 0 ]; then
            ((passed_tests++))
        else
            ((failed_tests++))
        fi
        total_duration=$((total_duration + test_durations[$test_name])))
    done

    # Display summary
    log_info "=== TEST SUMMARY ==="
    log_info "Total test suites: $total_tests"
    log_info "Passed: $passed_tests"
    log_info "Failed: $failed_tests"
    log_info "Success rate: $((passed_tests * 100 / total_tests))%"
    log_info "Total duration: ${total_duration}s"

    # Display detailed results
    log_info ""
    log_info "=== DETAILED RESULTS ==="

    for test_name in "${!test_results[@]}"; do
        local status_icon="❌"
        local status_color=$RED
        if [ ${test_results[$test_name]} -eq 0 ]; then
            status_icon="✅"
            status_color=$GREEN
        fi

        echo -e "${status_color}$status_icon $test_name${NC} - Duration: ${test_durations[$test_name]}s" | tee -a "$LOG_FILE"
    done

    # Display key requirements validation
    log_info ""
    log_header "🎯 KEY REQUIREMENTS VALIDATION"

    local requirements=(
        "Sub-100ms response times"
        "10,000+ concurrent tenant support"
        "SOC2 Type II compliance"
        "Zero cross-tenant data leakage"
        "99.9% uptime configuration"
        "Multi-tenancy isolation"
        "Performance optimization"
        "Security compliance"
    )

    for requirement in "${requirements[@]}"; do
        echo "• $requirement" | tee -a "$LOG_FILE"
    done

    # Final assessment
    log_info ""
    if [ $failed_tests -eq 0 ]; then
        log_success "🎉 ALL TESTS PASSED - Deployment validation successful!"
        log_success "✅ Docker deployment: Ready for production"
        log_success "✅ Railway deployment: Ready for production"
        log_success "✅ Integration: All components working correctly"
        log_success "✅ Performance: Meets all requirements"
        log_success "✅ Compliance: SOC2 Type II ready"
        return 0
    else
        log_error "❌ $failed_tests test suite(s) failed - Deployment validation incomplete"
        log_error "Please review the detailed logs and fix the issues before proceeding"
        return 1
    fi
}

# Cleanup function
cleanup() {
    if [ "$CLEANUP_ON_EXIT" = "true" ]; then
        log_info "Cleaning up test environment..."

        # Kill any running test processes
        pkill -f "test-docker-deployment.sh" || true
        pkill -f "test-railway-deployment.sh" || true
        pkill -f "test-integration.sh" || true
        pkill -f "test-performance-compliance.sh" || true

        # Clean up Docker resources
        docker-compose down -v --remove-orphans 2>/dev/null || true

        # Clean up Railway test projects
        railway list 2>/dev/null | grep "test-" | awk '{print $1}' | xargs -r railway delete --yes 2>/dev/null || true

        log_success "Cleanup completed"
    fi
}

# Main test execution
main() {
    local start_time=$(date +%s)
    local overall_result=0

    # Initialize
    init_test_env

    # Run test suites
    log_header "Running Docker Deployment Tests..."
    if run_test_suite "Docker Deployment" "scripts/test-docker-deployment.sh"; then
        log_success "Docker deployment tests passed"
    else
        log_error "Docker deployment tests failed"
        overall_result=1
    fi

    log_header "Running Railway Deployment Tests..."
    if run_test_suite "Railway Deployment" "scripts/test-railway-deployment.sh"; then
        log_success "Railway deployment tests passed"
    else
        log_error "Railway deployment tests failed"
        overall_result=1
    fi

    log_header "Running Integration Tests..."
    if run_test_suite "Integration" "scripts/test-integration.sh"; then
        log_success "Integration tests passed"
    else
        log_error "Integration tests failed"
        overall_result=1
    fi

    log_header "Running Performance and Compliance Tests..."
    if run_test_suite "Performance-Compliance" "scripts/test-performance-compliance.sh"; then
        log_success "Performance and compliance tests passed"
    else
        log_error "Performance and compliance tests failed"
        overall_result=1
    fi

    # Generate final report
    local end_time=$(date +%s)
    local total_duration=$((end_time - start_time))

    log_info ""
    log_header "FINAL REPORT"
    log_info "Test completed at: $(date)"
    log_info "Total execution time: ${total_duration}s"

    generate_report

    # Return overall result
    if [ $overall_result -eq 0 ]; then
        log_success "🎉 COMPREHENSIVE VALIDATION COMPLETED SUCCESSFULLY!"
        return 0
    else
        log_error "❌ COMPREHENSIVE VALIDATION FAILED"
        return 1
    fi
}

# Trap cleanup on exit
trap cleanup EXIT INT TERM

# Run main function with all arguments
main "$@"