#!/bin/bash

# Railway Secrets Management Script
# Sets up all required secrets for production deployment

set -e

# Colors for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m' # No Color

# Configuration
PROJECT_NAME="boilerplate-saas"
ENVIRONMENT="production"

echo -e "${BLUE}🚂 Setting up Railway secrets for ${PROJECT_NAME}...${NC}"

# Function to check if railway CLI is installed
check_railway_cli() {
    if ! command -v railway &> /dev/null; then
        echo -e "${RED}❌ Railway CLI is not installed. Please install it first:${NC}"
        echo -e "${YELLOW}npm install -g @railway/cli${NC}"
        exit 1
    fi
}

# Function to check if user is logged in
check_login() {
    if ! railway status &> /dev/null; then
        echo -e "${RED}❌ You are not logged in to Railway. Please login first:${NC}"
        echo -e "${YELLOW}railway login${NC}"
        exit 1
    fi
}

# Function to set secret
set_secret() {
    local secret_name=$1
    local secret_value=$2
    local description=${3:-"Secret for production deployment"}

    if [ -z "$secret_value" ]; then
        echo -e "${YELLOW}⚠️  Skipping $secret_name (empty value)${NC}"
        return
    fi

    echo -e "${BLUE}🔐 Setting secret: $secret_name${NC}"
    railway secrets set "$secret_name" "$secret_value" --project "$PROJECT_NAME" --environment "$ENVIRONMENT"
    echo -e "${GREEN}✅ Set $secret_name${NC}"
}

# Function to generate secure random secret
generate_secret() {
    local length=${1:-32}
    openssl rand -base64 "$length"
}

# Main setup function
setup_secrets() {
    echo -e "${BLUE}🔧 Setting up production secrets...${NC}"

    # Database secrets
    if [ -z "${POSTGRES_PASSWORD:-}" ]; then
        echo -e "${YELLOW}🔑 Generating PostgreSQL password...${NC}"
        POSTGRES_PASSWORD=$(generate_secret 64)
    fi
    set_secret "POSTGRES_PASSWORD" "$POSTGRES_PASSWORD" "PostgreSQL database password"

    # Redis secrets
    if [ -z "${REDIS_PASSWORD:-}" ]; then
        echo -e "${YELLOW}🔑 Generating Redis password...${NC}"
        REDIS_PASSWORD=$(generate_secret 64)
    fi
    set_secret "REDIS_PASSWORD" "$REDIS_PASSWORD" "Redis database password"

    # Authentication secrets
    if [ -z "${BETTER_AUTH_SECRET:-}" ]; then
        echo -e "${YELLOW}🔑 Generating Better Auth secret...${NC}"
        BETTER_AUTH_SECRET=$(generate_secret 64)
    fi
    set_secret "BETTER_AUTH_SECRET" "$BETTER_AUTH_SECRET" "Better Auth secret key"

    # API Keys
    if [ -n "${GOOGLE_GENERATIVE_AI_API_KEY:-}" ]; then
        set_secret "GOOGLE_GENERATIVE_AI_API_KEY" "$GOOGLE_GENERATIVE_AI_API_KEY" "Google AI API key"
    else
        echo -e "${YELLOW}⚠️  GOOGLE_GENERATIVE_AI_API_KEY not set. Please set it manually.${NC}"
    fi

    if [ -n "${POLAR_ACCESS_TOKEN:-}" ]; then
        set_secret "POLAR_ACCESS_TOKEN" "$POLAR_ACCESS_TOKEN" "Polar.sh access token"
    else
        echo -e "${YELLOW}⚠️  POLAR_ACCESS_TOKEN not set. Please set it manually.${NC}"
    fi

    # Docker registry secrets (if using custom registry)
    if [ -n "${DOCKER_REGISTRY_USERNAME:-}" ]; then
        set_secret "DOCKER_REGISTRY_USERNAME" "$DOCKER_REGISTRY_USERNAME" "Docker registry username"
    fi

    if [ -n "${DOCKER_REGISTRY_PASSWORD:-}" ]; then
        set_secret "DOCKER_REGISTRY_PASSWORD" "$DOCKER_REGISTRY_PASSWORD" "Docker registry password"
    fi

    # SMTP configuration (if using email)
    if [ -n "${SMTP_HOST:-}" ]; then
        set_secret "SMTP_HOST" "$SMTP_HOST" "SMTP server host"
    fi

    if [ -n "${SMTP_PORT:-}" ]; then
        set_secret "SMTP_PORT" "$SMTP_PORT" "SMTP server port"
    fi

    if [ -n "${SMTP_USER:-}" ]; then
        set_secret "SMTP_USER" "$SMTP_USER" "SMTP username"
    fi

    if [ -n "${SMTP_PASS:-}" ]; then
        set_secret "SMTP_PASS" "$SMTP_PASS" "SMTP password"
    fi

    # Monitoring and alerting
    if [ -n "${SENTRY_DSN:-}" ]; then
        set_secret "SENTRY_DSN" "$SENTRY_DSN" "Sentry DSN for error tracking"
    fi

    if [ -n "${GOOGLE_ANALYTICS_ID:-}" ]; then
        set_secret "GOOGLE_ANALYTICS_ID" "$GOOGLE_ANALYTICS_ID" "Google Analytics ID"
    fi

    # Webhook secrets
    if [ -n "${POLAR_WEBHOOK_SECRET:-}" ]; then
        set_secret "POLAR_WEBHOOK_SECRET" "$POLAR_WEBHOOK_SECRET" "Polar.sh webhook secret"
    fi

    if [ -n "${ALERT_WEBHOOKS:-}" ]; then
        set_secret "ALERT_WEBHOOKS" "$ALERT_WEBHOOKS" "Alert webhook URLs"
    fi

    # Test database (if needed)
    if [ -n "${TEST_DATABASE_URL:-}" ]; then
        set_secret "TEST_DATABASE_URL" "$TEST_DATABASE_URL" "Test database URL"
    fi

    if [ -n "${TEST_REDIS_URL:-}" ]; then
        set_secret "TEST_REDIS_URL" "$TEST_REDIS_URL" "Test Redis URL"
    fi

    echo -e "${GREEN}✅ All secrets have been set up successfully!${NC}"
}

# Function to list all secrets
list_secrets() {
    echo -e "${BLUE}🔍 Current secrets in $PROJECT_NAME ($ENVIRONMENT):${NC}"
    railway secrets --project "$PROJECT_NAME" --environment "$ENVIRONMENT"
}

# Function to validate secrets
validate_secrets() {
    echo -e "${BLUE}🔍 Validating secrets...${NC}"

    local required_secrets=("POSTGRES_PASSWORD" "REDIS_PASSWORD" "BETTER_AUTH_SECRET")
    local missing_secrets=()

    for secret in "${required_secrets[@]}"; do
        if ! railway secrets --project "$PROJECT_NAME" --environment "$ENVIRONMENT" | grep -q "^$secret="; then
            missing_secrets+=("$secret")
        fi
    done

    if [ ${#missing_secrets[@]} -eq 0 ]; then
        echo -e "${GREEN}✅ All required secrets are set${NC}"
    else
        echo -e "${RED}❌ Missing required secrets: ${missing_secrets[*]}${NC}"
        return 1
    fi
}

# Function to show usage
show_usage() {
    echo -e "${BLUE}Usage: $0 [COMMAND]${NC}"
    echo ""
    echo "Commands:"
    echo "  setup     Set up all secrets (default)"
    echo "  list      List all current secrets"
    echo "  validate  Validate that all required secrets are set"
    echo "  help      Show this help message"
    echo ""
    echo "Environment variables you can set before running:"
    echo "  POSTGRES_PASSWORD          PostgreSQL password"
    echo "  REDIS_PASSWORD             Redis password"
    echo "  BETTER_AUTH_SECRET         Better Auth secret"
    echo "  GOOGLE_GENERATIVE_AI_API_KEY  Google AI API key"
    echo "  POLAR_ACCESS_TOKEN         Polar.sh access token"
    echo "  DOCKER_REGISTRY_USERNAME   Docker registry username"
    echo "  DOCKER_REGISTRY_PASSWORD   Docker registry password"
    echo "  SMTP_HOST                  SMTP server host"
    echo "  SMTP_PORT                  SMTP server port"
    echo "  SMTP_USER                  SMTP username"
    echo "  SMTP_PASS                  SMTP password"
    echo "  SENTRY_DSN                 Sentry DSN"
    echo "  GOOGLE_ANALYTICS_ID        Google Analytics ID"
    echo "  POLAR_WEBHOOK_SECRET       Polar.sh webhook secret"
    echo "  ALERT_WEBHOOKS             Alert webhook URLs"
    echo "  TEST_DATABASE_URL          Test database URL"
    echo "  TEST_REDIS_URL             Test Redis URL"
}

# Main script logic
main() {
    check_railway_cli
    check_login

    case "${1:-setup}" in
        "setup")
            setup_secrets
            ;;
        "list")
            list_secrets
            ;;
        "validate")
            validate_secrets
            ;;
        "help"|"-h"|"--help")
            show_usage
            ;;
        *)
            echo -e "${RED}❌ Unknown command: $1${NC}"
            show_usage
            exit 1
            ;;
    esac
}

# Run main function with all arguments
main "$@"