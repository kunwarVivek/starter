#!/bin/bash

# Backend Docker Deployment Script
# This script handles the deployment of the backend service with all optimizations

set -e

echo "🚀 Starting backend deployment..."

# Environment validation
if [ -z "$POSTGRES_PASSWORD" ]; then
  echo "❌ POSTGRES_PASSWORD environment variable is required"
  exit 1
fi

if [ -z "$BETTER_AUTH_SECRET" ]; then
  echo "❌ BETTER_AUTH_SECRET environment variable is required"
  exit 1
fi

# Create environment file if it doesn't exist
if [ ! -f .env ]; then
  echo "📝 Creating .env file from .env.example..."
  cp .env.example .env
  echo "✅ .env file created. Please update with your actual values."
fi

# Build and deploy with Docker Compose
echo "🐳 Building and starting services..."

# Stop existing services
docker compose down --remove-orphans || true

# Pull latest images
docker compose pull

# Build and start services
docker compose up -d --build

# Wait for services to be healthy
echo "⏳ Waiting for services to be healthy..."

# Wait for PostgreSQL
timeout=60
while [ $timeout -gt 0 ]; do
  if docker compose exec -T postgres pg_isready -U postgres >/dev/null 2>&1; then
    echo "✅ PostgreSQL is ready"
    break
  fi
  timeout=$((timeout-1))
  sleep 1
done

if [ $timeout -eq 0 ]; then
  echo "❌ PostgreSQL failed to start"
  exit 1
fi

# Wait for Redis
timeout=30
while [ $timeout -gt 0 ]; do
  if docker compose exec -T redis redis-cli ping | grep -q PONG; then
    echo "✅ Redis is ready"
    break
  fi
  timeout=$((timeout-1))
  sleep 1
done

if [ $timeout -eq 0 ]; then
  echo "❌ Redis failed to start"
  exit 1
fi

# Wait for backend
timeout=120
while [ $timeout -gt 0 ]; do
  if curl -f http://localhost:3000/health >/dev/null 2>&1; then
    echo "✅ Backend is ready"
    break
  fi
  timeout=$((timeout-1))
  sleep 2
done

if [ $timeout -eq 0 ]; then
  echo "❌ Backend failed to start"
  echo "📊 Checking logs..."
  docker compose logs backend
  exit 1
fi

echo "🎉 Deployment completed successfully!"
echo ""
echo "📋 Service Information:"
echo "   Backend: http://localhost:3000"
echo "   Health:  http://localhost:3000/health"
echo "   PostgreSQL: localhost:5432"
echo "   Redis: localhost:6379"
echo ""
echo "📊 Monitoring Commands:"
echo "   View logs: docker compose logs -f"
echo "   Stop services: docker compose down"
echo "   Restart services: docker compose restart"
echo ""
echo "⚠️  Security Reminders:"
echo "   - Update all secrets in .env file"
echo "   - Configure CORS_ORIGIN for your frontend domain"
echo "   - Set up SSL certificates for production"
echo "   - Configure proper firewall rules"
echo ""
echo "✅ Deployment completed at $(date)"