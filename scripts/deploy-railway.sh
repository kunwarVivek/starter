#!/bin/bash

# Railway Deployment Script
# Deploys the B2B SaaS application to Railway with all optimizations

set -e

# Colors for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
PURPLE='\033[0;35m'
NC='\033[0m' # No Color

# Configuration
PROJECT_NAME="boilerplate-saas"
ENVIRONMENT="${RAILWAY_ENVIRONMENT:-production}"
BUILD_COMMAND="npm run build"
DEPLOY_TIMEOUT=1800  # 30 minutes
HEALTH_CHECK_RETRIES=10
HEALTH_CHECK_DELAY=30

echo -e "${BLUE}🚂 Starting Railway deployment for ${PROJECT_NAME}...${NC}"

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

# Function to check if project exists
check_project() {
    if ! railway list --project "$PROJECT_NAME" &> /dev/null; then
        echo -e "${YELLOW}⚠️  Project $PROJECT_NAME does not exist. Creating it...${NC}"
        railway init --project "$PROJECT_NAME"
    fi
}

# Function to validate environment
validate_environment() {
    echo -e "${BLUE}🔍 Validating environment: $ENVIRONMENT${NC}"

    # Check if environment exists
    if ! railway environment --project "$PROJECT_NAME" | grep -q "$ENVIRONMENT"; then
        echo -e "${YELLOW}⚠️  Environment $ENVIRONMENT does not exist. Creating it...${NC}"
        railway environment create "$ENVIRONMENT" --project "$PROJECT_NAME"
    fi

    # Validate secrets
    echo -e "${BLUE}🔍 Validating secrets...${NC}"
    if ! railway secrets --project "$PROJECT_NAME" --environment "$ENVIRONMENT" | grep -q "POSTGRES_PASSWORD\|REDIS_PASSWORD\|BETTER_AUTH_SECRET"; then
        echo -e "${RED}❌ Required secrets are missing. Please run the secrets setup script first:${NC}"
        echo -e "${YELLOW}./scripts/setup-railway-secrets.sh${NC}"
        exit 1
    fi

    echo -e "${GREEN}✅ Environment validation passed${NC}"
}

# Function to build services
build_services() {
    echo -e "${BLUE}🔨 Building services...${NC}"

    # Build backend
    echo -e "${PURPLE}📦 Building backend service...${NC}"
    cd apps/server
    npm run build
    cd ../..

    # Build frontend
    echo -e "${PURPLE}📦 Building frontend service...${NC}"
    cd apps/web
    npm run build
    cd ../..

    echo -e "${GREEN}✅ All services built successfully${NC}"
}

# Function to deploy services
deploy_services() {
    echo -e "${BLUE}🚀 Deploying services to Railway...${NC}"

    # Deploy backend service
    echo -e "${PURPLE}🚀 Deploying backend service...${NC}"
    railway up --project "$PROJECT_NAME" --environment "$ENVIRONMENT" --service "backend" --path "apps/server"

    # Deploy frontend service
    echo -e "${PURPLE}🚀 Deploying frontend service...${NC}"
    railway up --project "$PROJECT_NAME" --environment "$ENVIRONMENT" --service "frontend" --path "apps/web"

    # Deploy PostgreSQL service
    echo -e "${PURPLE}🚀 Deploying PostgreSQL service...${NC}"
    railway up --project "$PROJECT_NAME" --environment "$ENVIRONMENT" --service "postgres" --path "apps/server/postgres"

    # Deploy Redis service
    echo -e "${PURPLE}🚀 Deploying Redis service...${NC}"
    railway up --project "$PROJECT_NAME" --environment "$ENVIRONMENT" --service "redis" --path "apps/server/redis"

    echo -e "${GREEN}✅ All services deployed successfully${NC}"
}

# Function to wait for deployment completion
wait_for_deployment() {
    echo -e "${BLUE}⏳ Waiting for deployment to complete...${NC}"

    local start_time=$(date +%s)
    local elapsed=0

    while [ $elapsed -lt $DEPLOY_TIMEOUT ]; do
        if railway status --project "$PROJECT_NAME" --environment "$ENVIRONMENT" | grep -q "Deployed"; then
            echo -e "${GREEN}✅ Deployment completed successfully${NC}"
            return 0
        fi

        echo -e "${YELLOW}⏳ Deployment in progress... (${elapsed}s elapsed)${NC}"
        sleep 30
        elapsed=$(( $(date +%s) - start_time ))
    done

    echo -e "${RED}❌ Deployment timed out after ${DEPLOY_TIMEOUT} seconds${NC}"
    return 1
}

# Function to perform health checks
perform_health_checks() {
    echo -e "${BLUE}🏥 Performing health checks...${NC}"

    local backend_url
    local frontend_url
    local retries=0

    # Get service URLs
    backend_url=$(railway service --project "$PROJECT_NAME" --environment "$ENVIRONMENT" | grep "backend" | awk '{print $3}')
    frontend_url=$(railway service --project "$PROJECT_NAME" --environment "$ENVIRONMENT" | grep "frontend" | awk '{print $3}')

    # Health check backend
    echo -e "${PURPLE}🏥 Checking backend health...${NC}"
    while [ $retries -lt $HEALTH_CHECK_RETRIES ]; do
        if curl -f -s "${backend_url}/api/health" > /dev/null 2>&1; then
            echo -e "${GREEN}✅ Backend is healthy${NC}"
            break
        fi

        echo -e "${YELLOW}⏳ Backend not ready yet, retrying... (${retries}/${HEALTH_CHECK_RETRIES})${NC}"
        sleep $HEALTH_CHECK_DELAY
        retries=$((retries + 1))
    done

    if [ $retries -eq $HEALTH_CHECK_RETRIES ]; then
        echo -e "${RED}❌ Backend health check failed${NC}"
        return 1
    fi

    # Health check frontend
    echo -e "${PURPLE}🏥 Checking frontend health...${NC}"
    retries=0
    while [ $retries -lt $HEALTH_CHECK_RETRIES ]; do
        if curl -f -s "$frontend_url" > /dev/null 2>&1; then
            echo -e "${GREEN}✅ Frontend is healthy${NC}"
            break
        fi

        echo -e "${YELLOW}⏳ Frontend not ready yet, retrying... (${retries}/${HEALTH_CHECK_RETRIES})${NC}"
        sleep $HEALTH_CHECK_DELAY
        retries=$((retries + 1))
    done

    if [ $retries -eq $HEALTH_CHECK_RETRIES ]; then
        echo -e "${RED}❌ Frontend health check failed${NC}"
        return 1
    fi

    echo -e "${GREEN}✅ All health checks passed${NC}"
}

# Function to run database migrations
run_migrations() {
    echo -e "${BLUE}🗄️  Running database migrations...${NC}"

    # Get database URL from Railway
    local db_url=$(railway secrets --project "$PROJECT_NAME" --environment "$ENVIRONMENT" | grep "RAILWAY_STATIC_URL" | cut -d'=' -f2)

    if [ -z "$db_url" ]; then
        echo -e "${RED}❌ Could not get database URL${NC}"
        return 1
    fi

    # Run migrations using the backend service
    echo -e "${PURPLE}🗄️  Executing Prisma migrations...${NC}"
    railway run --project "$PROJECT_NAME" --environment "$ENVIRONMENT" --service "backend" "npm run db:migrate"

    echo -e "${GREEN}✅ Database migrations completed${NC}"
}

# Function to show deployment summary
show_deployment_summary() {
    echo -e "${BLUE}📋 Deployment Summary${NC}"
    echo -e "${BLUE}━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━${NC}"

    echo -e "${GREEN}✅ Project: $PROJECT_NAME${NC}"
    echo -e "${GREEN}✅ Environment: $ENVIRONMENT${NC}"
    echo -e "${GREEN}✅ Status: Deployed successfully${NC}"

    # Show service URLs
    echo ""
    echo -e "${BLUE}🌐 Service URLs:${NC}"
    railway services --project "$PROJECT_NAME" --environment "$ENVIRONMENT"

    # Show resource usage
    echo ""
    echo -e "${BLUE}📊 Resource Usage:${NC}"
    railway status --project "$PROJECT_NAME" --environment "$ENVIRONMENT"

    echo ""
    echo -e "${GREEN}🎉 Deployment completed successfully!${NC}"
    echo -e "${YELLOW}📝 Next steps:${NC}"
    echo -e "   1. Update your DNS to point to the frontend URL"
    echo -e "   2. Configure SSL certificates if needed"
    echo -e "   3. Set up monitoring and alerting"
    echo -e "   4. Test your application thoroughly"
    echo -e "   5. Update your CI/CD pipeline to use this script"
}

# Function to rollback deployment
rollback_deployment() {
    echo -e "${YELLOW}🔄 Rolling back deployment...${NC}"

    railway rollback --project "$PROJECT_NAME" --environment "$ENVIRONMENT"

    echo -e "${GREEN}✅ Rollback completed${NC}"
}

# Function to show usage
show_usage() {
    echo -e "${BLUE}Usage: $0 [COMMAND] [OPTIONS]${NC}"
    echo ""
    echo "Commands:"
    echo "  deploy          Deploy all services (default)"
    echo "  build           Build services locally"
    echo "  validate        Validate environment and secrets"
    echo "  health          Perform health checks"
    echo "  migrate         Run database migrations"
    echo "  rollback        Rollback to previous deployment"
    echo "  status          Show deployment status"
    echo "  logs            Show service logs"
    echo "  help            Show this help message"
    echo ""
    echo "Options:"
    echo "  --environment   Specify environment (default: production)"
    echo "  --project       Specify project name (default: boilerplate-saas)"
    echo "  --skip-build    Skip local build step"
    echo "  --skip-health   Skip health checks"
    echo "  --skip-migrate  Skip database migrations"
    echo ""
    echo "Examples:"
    echo "  $0 deploy"
    echo "  $0 deploy --environment staging"
    echo "  $0 validate"
    echo "  $0 rollback"
}

# Main deployment function
main() {
    local skip_build=false
    local skip_health=false
    local skip_migrate=false

    # Parse arguments
    while [[ $# -gt 0 ]]; do
        case $1 in
            --environment)
                ENVIRONMENT="$2"
                shift 2
                ;;
            --project)
                PROJECT_NAME="$2"
                shift 2
                ;;
            --skip-build)
                skip_build=true
                shift
                ;;
            --skip-health)
                skip_health=true
                shift
                ;;
            --skip-migrate)
                skip_migrate=true
                shift
                ;;
            -*|--*)
                echo -e "${RED}❌ Unknown option $1${NC}"
                show_usage
                exit 1
                ;;
            *)
                break
                ;;
        esac
    done

    # Set command (default to deploy)
    local command="${1:-deploy}"

    case "$command" in
        "deploy")
            check_railway_cli
            check_login
            check_project
            validate_environment

            if [ "$skip_build" = false ]; then
                build_services
            fi

            deploy_services
            wait_for_deployment

            if [ "$skip_migrate" = false ]; then
                run_migrations
            fi

            if [ "$skip_health" = false ]; then
                perform_health_checks
            fi

            show_deployment_summary
            ;;
        "build")
            check_railway_cli
            check_login
            build_services
            ;;
        "validate")
            check_railway_cli
            check_login
            check_project
            validate_environment
            ;;
        "health")
            check_railway_cli
            check_login
            perform_health_checks
            ;;
        "migrate")
            check_railway_cli
            check_login
            run_migrations
            ;;
        "rollback")
            check_railway_cli
            check_login
            rollback_deployment
            ;;
        "status")
            check_railway_cli
            check_login
            railway status --project "$PROJECT_NAME" --environment "$ENVIRONMENT"
            ;;
        "logs")
            check_railway_cli
            check_login
            railway logs --project "$PROJECT_NAME" --environment "$ENVIRONMENT"
            ;;
        "help"|"-h"|"--help")
            show_usage
            ;;
        *)
            echo -e "${RED}❌ Unknown command: $command${NC}"
            show_usage
            exit 1
            ;;
    esac
}

# Run main function with all arguments
main "$@"