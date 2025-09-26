#!/bin/bash

# Configuration Test Script for Boilerplate SaaS
# This script validates the Docker Compose configuration

set -e

# Colors for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m' # No Color

# Function to print colored output
print_status() {
    echo -e "${GREEN}[INFO]${NC} $1"
}

print_warning() {
    echo -e "${YELLOW}[WARN]${NC} $1"
}

print_error() {
    echo -e "${RED}[ERROR]${NC} $1"
}

print_header() {
    echo -e "${BLUE}[TEST]${NC} $1"
}

# Test counter
TESTS_PASSED=0
TESTS_FAILED=0

# Function to run test
run_test() {
    local test_name="$1"
    local test_command="$2"

    print_header "Testing: $test_name"

    if eval "$test_command"; then
        print_status "✓ PASSED"
        ((TESTS_PASSED++))
    else
        print_error "✗ FAILED"
        ((TESTS_FAILED++))
    fi
    echo
}

# Function to check if command exists
command_exists() {
    command -v "$1" >/dev/null 2>&1
}

# Main test function
main() {
    print_header "Starting Docker Compose Configuration Tests"
    echo "=================================================="

    # Test 1: Check if Docker is available
    run_test "Docker availability" "docker --version"

    # Test 2: Check if Docker Compose is available
    run_test "Docker Compose availability" "docker-compose --version"

    # Test 3: Check if main docker-compose.yml exists
    run_test "Main docker-compose.yml exists" "test -f docker-compose.yml"

    # Test 4: Check if environment-specific files exist
    run_test "Development override exists" "test -f docker-compose.development.yml"
    run_test "Staging override exists" "test -f docker-compose.staging.yml"
    run_test "Production override exists" "test -f docker-compose.production.yml"

    # Test 5: Check if secrets directory exists
    run_test "Secrets directory exists" "test -d secrets"

    # Test 6: Check if scripts exist
    run_test "Deploy script exists" "test -f scripts/deploy.sh"
    run_test "Secrets generation script exists" "test -f scripts/generate-secrets.sh"

    # Test 7: Check if documentation exists
    run_test "Deployment documentation exists" "test -f README-DEPLOYMENT.md"

    # Test 8: Check if .env.example exists
    run_test ".env.example exists" "test -f .env.example"

    # Test 9: Validate docker-compose.yml syntax
    run_test "Main docker-compose.yml syntax" "docker-compose config --quiet"

    # Test 10: Validate development configuration
    run_test "Development configuration syntax" "docker-compose -f docker-compose.yml -f docker-compose.development.yml config --quiet"

    # Test 11: Validate staging configuration
    run_test "Staging configuration syntax" "docker-compose -f docker-compose.yml -f docker-compose.staging.yml config --quiet"

    # Test 12: Validate production configuration
    run_test "Production configuration syntax" "docker-compose -f docker-compose.yml -f docker-compose.production.yml config --quiet"

    # Test 13: Check if required secrets examples exist
    run_test "PostgreSQL password example exists" "test -f secrets/postgres_password.txt.example"
    run_test "Better Auth secret example exists" "test -f secrets/better_auth_secret.txt.example"
    run_test "Grafana password example exists" "test -f secrets/grafana_admin_password.txt.example"

    # Test 14: Check if scripts are executable
    run_test "Deploy script is executable" "test -x scripts/deploy.sh"
    run_test "Secrets script is executable" "test -x scripts/generate-secrets.sh"

    # Test 15: Check if secrets README exists
    run_test "Secrets documentation exists" "test -f secrets/README.md"

    # Test 16: Check if secrets .gitignore exists
    run_test "Secrets .gitignore exists" "test -f secrets/.gitignore"

    # Summary
    echo "=================================================="
    print_header "Test Summary"
    echo "=================================================="
    print_status "Tests Passed: $TESTS_PASSED"
    print_error "Tests Failed: $TESTS_FAILED"
    echo "=================================================="

    if [ $TESTS_FAILED -eq 0 ]; then
        print_status "🎉 All tests passed! Configuration is valid."
        return 0
    else
        print_error "❌ Some tests failed. Please fix the issues above."
        return 1
    fi
}

# Run main function
main "$@"