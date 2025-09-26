#!/bin/bash

# Deployment Script for Boilerplate SaaS
# This script handles deployment across different environments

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
    echo -e "${BLUE}[DEPLOY]${NC} $1"
}

# Function to show usage
show_usage() {
    echo "Usage: $0 [environment] [action]"
    echo ""
    echo "Environments:"
    echo "  development    Deploy to development environment"
    echo "  staging        Deploy to staging environment"
    echo "  production     Deploy to production environment"
    echo ""
    echo "Actions:"
    echo "  up             Start services (default)"
    echo "  down           Stop services"
    echo "  restart        Restart services"
    echo "  build          Build images"
    echo "  pull           Pull latest images"
    echo "  logs           Show logs"
    echo "  status         Show service status"
    echo "  cleanup        Clean up unused resources"
    echo ""
    echo "Examples:"
    echo "  $0 development up          # Start development environment"
    echo "  $0 production restart      # Restart production services"
    echo "  $0 staging logs           # Show staging logs"
}

# Check if environment is provided
if [ $# -lt 1 ]; then
    show_usage
    exit 1
fi

ENVIRONMENT=$1
ACTION=${2:-up}

# Validate environment
case $ENVIRONMENT in
    development|staging|production)
        print_status "Deploying to $ENVIRONMENT environment"
        ;;
    *)
        print_error "Invalid environment: $ENVIRONMENT"
        show_usage
        exit 1
        ;;
esac

# Validate action
case $ACTION in
    up|down|restart|build|pull|logs|status|cleanup)
        print_status "Action: $ACTION"
        ;;
    *)
        print_error "Invalid action: $ACTION"
        show_usage
        exit 1
        ;;
esac

# Pre-deployment checks
pre_deployment_checks() {
    print_header "Running pre-deployment checks..."

    # Check if docker is running
    if ! docker info > /dev/null 2>&1; then
        print_error "Docker is not running. Please start Docker first."
        exit 1
    fi

    # Check if docker-compose is available
    if ! command -v docker-compose > /dev/null 2>&1; then
        print_error "docker-compose is not installed."
        exit 1
    fi

    # Check if .env file exists
    if [ ! -f .env ]; then
        print_warning ".env file not found. Using default configuration."
        cp .env.example .env
        print_status "Created .env file from template"
    fi

    # Check if secrets exist
    if [ ! -f secrets/postgres_password.txt ]; then
        print_warning "Secret files not found. Generating development secrets..."
        ./scripts/generate-secrets.sh
    fi

    print_status "✓ Pre-deployment checks completed"
}

# Environment-specific configurations
configure_environment() {
    print_header "Configuring $ENVIRONMENT environment..."

    case $ENVIRONMENT in
        development)
            COMPOSE_FILE="docker-compose.yml:docker-compose.development.yml"
            ;;
        staging)
            COMPOSE_FILE="docker-compose.yml:docker-compose.staging.yml"
            # Additional staging checks
            if [ ! -f secrets/grafana_admin_password.txt ]; then
                print_error "Staging secrets not configured. Please set up secrets first."
                exit 1
            fi
            ;;
        production)
            COMPOSE_FILE="docker-compose.yml:docker-compose.production.yml"
            # Additional production checks
            if [ ! -f secrets/grafana_admin_password.txt ] || [ ! -f secrets/backup_encryption_key.txt ]; then
                print_error "Production secrets not configured. Please set up all secrets first."
                exit 1
            fi
            ;;
    esac

    export COMPOSE_FILE
    print_status "Using compose files: $COMPOSE_FILE"
}

# Execute deployment action
execute_action() {
    print_header "Executing $ACTION in $ENVIRONMENT environment..."

    case $ACTION in
        up)
            print_status "Starting services..."
            docker-compose up -d
            print_status "✓ Services started successfully"
            ;;
        down)
            print_status "Stopping services..."
            docker-compose down
            print_status "✓ Services stopped successfully"
            ;;
        restart)
            print_status "Restarting services..."
            docker-compose restart
            print_status "✓ Services restarted successfully"
            ;;
        build)
            print_status "Building images..."
            docker-compose build --no-cache
            print_status "✓ Images built successfully"
            ;;
        pull)
            print_status "Pulling latest images..."
            docker-compose pull
            print_status "✓ Images pulled successfully"
            ;;
        logs)
            print_status "Showing logs..."
            docker-compose logs -f
            ;;
        status)
            print_status "Service status:"
            docker-compose ps
            ;;
        cleanup)
            print_status "Cleaning up unused resources..."
            docker system prune -f
            docker volume prune -f
            print_status "✓ Cleanup completed"
            ;;
    esac
}

# Post-deployment tasks
post_deployment_tasks() {
    print_header "Running post-deployment tasks..."

    if [ "$ACTION" = "up" ]; then
        print_status "Waiting for services to be healthy..."
        sleep 10

        # Check service health
        if docker-compose ps | grep -q "Up"; then
            print_status "✓ All services are running"

            # Show useful information
            echo ""
            print_status "Deployment completed successfully! 🎉"
            echo ""
            print_status "Useful commands:"
            echo "  View logs:     docker-compose logs -f"
            echo "  Service status: docker-compose ps"
            echo "  Restart service: docker-compose restart [service-name]"
            echo "  Stop services:  docker-compose down"
            echo ""

            if [ "$ENVIRONMENT" = "development" ]; then
                print_status "Development URLs:"
                echo "  Frontend: http://localhost:3001"
                echo "  Backend:  http://localhost:3000"
                echo "  Grafana:  http://localhost:3002"
                echo "  Adminer:  http://localhost:8080"
            fi

        else
            print_error "Some services failed to start. Check logs with: docker-compose logs"
            exit 1
        fi
    fi
}

# Main deployment flow
main() {
    print_header "Starting deployment to $ENVIRONMENT environment..."

    pre_deployment_checks
    configure_environment
    execute_action
    post_deployment_tasks

    print_status "Deployment completed successfully! 🚀"
}

# Run main function
main "$@"