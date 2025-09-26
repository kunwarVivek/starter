# 🛠️ Development Environment Deployment Guide

## B2B SaaS Boilerplate - Development Environment Setup

This guide provides comprehensive instructions for setting up and managing the development environment for the B2B SaaS application with Docker Compose and Railway.

## 📋 Table of Contents

1. [Overview](#overview)
2. [Environment Characteristics](#environment-characteristics)
3. [Prerequisites](#prerequisites)
4. [Quick Start](#quick-start)
5. [Docker Compose Setup](#docker-compose-setup)
6. [Railway Development Setup](#railway-development-setup)
7. [Development Tools](#development-tools)
8. [Debugging and Testing](#debugging-and-testing)
9. [Performance Monitoring](#performance-monitoring)
10. [Common Issues](#common-issues)

## 🎯 Overview

The development environment is optimized for:

- **Rapid development** with hot reload capabilities
- **Full debugging** support with detailed logging
- **Development tools** integration (Adminer, MailHog)
- **Minimal resource** allocation for local development
- **Easy testing** of multi-tenant features

## 🔧 Environment Characteristics

### Development Configuration

| Aspect | Configuration | Purpose |
|--------|---------------|---------|
| **Environment** | `NODE_ENV=development` | Full debugging and development features |
| **Logging** | `LOG_LEVEL=debug` | Detailed logging for troubleshooting |
| **Hot Reload** | Enabled | Instant code changes without restart |
| **Debug Tools** | Adminer, MailHog | Database and email testing |
| **Resource Limits** | Minimal | Optimized for local development |
| **Security** | Relaxed | Development convenience over security |

### Service Ports (Development)

| Service | Port | Purpose |
|---------|------|---------|
| Frontend | 3001 | React development server with hot reload |
| Backend | 3000 | tRPC API server with debug logging |
| PostgreSQL | 5432 | Development database with Adminer access |
| PgBouncer | 6432 | Connection pooling for development |
| Redis | 6379 | Caching and session storage |
| Grafana | 3002 | Development metrics and dashboards |
| Adminer | 8080 | Database management interface |
| MailHog | 8025 | Email testing interface |

## 📋 Prerequisites

### System Requirements

- **Operating System**: Linux, macOS, or Windows (WSL2)
- **Docker Engine**: 20.10+
- **Docker Compose**: 2.0+
- **Memory**: At least 4GB RAM available
- **Storage**: At least 10GB free disk space
- **Network**: Stable internet connection

### Required Tools

```bash
# Check Docker installation
docker --version
docker-compose --version

# Install development tools
npm install -g nodemon          # For hot reload
npm install -g @railway/cli     # For Railway development
```

### Development Accounts

- **GitHub/GitLab**: For source code repository
- **Railway Account**: For cloud development environment (optional)

## 🚀 Quick Start

### 1. Clone and Setup

```bash
git clone <your-repository-url>
cd boilerplate
```

### 2. Generate Development Secrets

```bash
# Generate development secrets
./scripts/generate-secrets.sh

# Or create minimal development secrets
echo -n "dev-password" > secrets/postgres_password.txt
openssl rand -hex 64 > secrets/better_auth_secret.txt
openssl rand -base64 16 > secrets/grafana_admin_password.txt
```

### 3. Configure Development Environment

```bash
# Copy development environment template
cp .env.example .env.development

# Edit development configuration
nano .env.development
```

### 4. Deploy Development Environment

#### Docker Compose (Local Development)

```bash
# Start development environment
./scripts/deploy.sh development up

# Or use Docker Compose directly
docker-compose -f docker-compose.yml -f docker-compose.development.yml up -d
```

#### Railway Development Environment

```bash
# Login to Railway
railway login

# Deploy to development environment
./scripts/deploy-railway.sh deploy --environment development
```

### 5. Verify Setup

```bash
# Check service status
./scripts/deploy.sh development status

# View logs
./scripts/deploy.sh development logs

# Run health checks
curl http://localhost:3000/api/health
curl http://localhost:3001/health
```

### 6. Access Development Tools

- **Frontend**: http://localhost:3001 (with hot reload)
- **Backend API**: http://localhost:3000 (with debug logging)
- **Grafana**: http://localhost:3002 (admin/admin)
- **Adminer**: http://localhost:8080 (postgres/dev-password)
- **MailHog**: http://localhost:8025 (email testing)

## 🐳 Docker Compose Setup

### Development Docker Compose Configuration

```yaml
# docker-compose.development.yml
version: '3.8'
services:
  backend:
    environment:
      - NODE_ENV=development
      - DEBUG=true
      - LOG_LEVEL=debug
      - HOT_RELOAD=true
    volumes:
      - ./apps/server:/app
      - /app/node_modules
      - ./secrets:/run/secrets:ro
    ports:
      - "9229:9229"  # Debug port
    command: npm run dev

  frontend:
    environment:
      - NODE_ENV=development
      - VITE_DEV_TOOLS_ENABLED=true
      - VITE_DEBUG=true
    volumes:
      - ./apps/web:/app
      - /app/node_modules
    ports:
      - "3001:3000"  # Vite dev server
    command: npm run dev

  # Development database with Adminer
  adminer:
    image: adminer:latest
    container_name: boilerplate-adminer
    ports:
      - "127.0.0.1:8080:8080"
    networks:
      - boilerplate-network
    depends_on:
      - postgres
    environment:
      - ADMINER_DEFAULT_SERVER=postgres
    restart: unless-stopped

  # Email testing with MailHog
  mailhog:
    image: mailhog/mailhog:latest
    container_name: boilerplate-mailhog
    ports:
      - "127.0.0.1:8025:8025"  # Web interface
      - "127.0.0.1:1025:1025"  # SMTP server
    networks:
      - boilerplate-network
    restart: unless-stopped
```

### Development Environment Variables

```bash
# Development Environment Configuration
COMPOSE_PROJECT_NAME=boilerplate-saas-dev
ENVIRONMENT=development
NODE_ENV=development

# Debug Configuration
DEBUG=true
LOG_LEVEL=debug
LOG_FORMAT=pretty

# Development URLs
CORS_ORIGIN=http://localhost:3001
BETTER_AUTH_URL=http://localhost:3000

# Database (Development)
DATABASE_URL=postgresql://postgres:dev-password@postgres:5432/boilerplate_dev
REDIS_URL=redis://redis:6379

# Development Features
HOT_RELOAD=true
DEV_TOOLS_ENABLED=true
MOCK_SERVICES=false

# Performance (Development)
DATABASE_POOL_MIN=2
DATABASE_POOL_MAX=10
CACHE_ENABLED=false
COMPRESSION_ENABLED=false
```

## 🚂 Railway Development Setup

### Railway Development Environment

Railway provides excellent development environment features:

- **Instant deployments** from Git
- **Development databases** with data persistence
- **Built-in logging** and monitoring
- **Collaborative development** features

### Setting Up Railway Development

```bash
# Login to Railway
railway login

# Create development project
railway init

# Set development environment variables
railway secrets set NODE_ENV=development
railway secrets set DEBUG=true
railway secrets set LOG_LEVEL=debug

# Deploy to development
railway up --environment development
```

### Railway Development Configuration

```toml
# railway.development.toml
[build]
builder = "nixpacks"

[deploy]
healthcheckPath = "/"
restartPolicyType = "ON_FAILURE"

[services.backend]
name = "boilerplate-backend-dev"
environment = "development"

[services.backend.variables]
NODE_ENV = "development"
DEBUG = "true"
LOG_LEVEL = "debug"
HOT_RELOAD = "true"

[services.frontend]
name = "boilerplate-frontend-dev"
environment = "development"

[services.frontend.variables]
NODE_ENV = "development"
VITE_DEV_TOOLS_ENABLED = "true"
VITE_DEBUG = "true"
```

## 🔧 Development Tools

### Database Management

#### Adminer (Local Development)

```bash
# Access Adminer
open http://localhost:8080

# Login credentials
System: PostgreSQL
Server: postgres
Username: postgres
Password: dev-password
Database: boilerplate_dev
```

#### Database Operations

```bash
# Connect to development database
docker-compose exec postgres psql -U postgres -d boilerplate_dev

# Run migrations
npm run db:migrate

# Seed development data
npm run db:seed

# Reset database (WARNING: Destroys data)
npm run db:reset
```

### Email Testing

#### MailHog (Local Development)

```bash
# Access MailHog
open http://localhost:8025

# SMTP Configuration for testing
SMTP_HOST=localhost
SMTP_PORT=1025
SMTP_USER=
SMTP_PASS=
FROM_EMAIL=noreply@localhost
```

### API Testing

#### Using curl

```bash
# Test health endpoint
curl http://localhost:3000/api/health

# Test with debug headers
curl -H "X-Debug: true" http://localhost:3000/api/health

# Test tenant-specific endpoints
curl -H "Authorization: Bearer dev-token" \
     -H "X-Tenant-ID: dev-tenant" \
     http://localhost:3000/api/tenants/me
```

#### Using Postman/Insomnia

```bash
# Import environment variables
POSTMAN_ENV=development
BASE_URL=http://localhost:3000
DEBUG=true
```

## 🐛 Debugging and Testing

### Debug Configuration

```bash
# Enable debug mode
DEBUG=*
LOG_LEVEL=debug

# Enable source maps
GENERATE_SOURCEMAP=true

# Enable debug ports
DEBUG_PORT=9229
```

### Debugging Backend

```bash
# Attach debugger to backend
node --inspect=0.0.0.0:9229 apps/server/src/index.ts

# Debug with VS Code
{
  "type": "node",
  "request": "attach",
  "name": "Attach to Backend",
  "port": 9229,
  "restart": true,
  "sourceMaps": true
}
```

### Debugging Frontend

```bash
# Debug React components
# Open browser DevTools
# Add breakpoints in VS Code

# Debug API calls
# Use React DevTools
# Monitor network requests
```

### Testing Multi-Tenancy

```bash
# Test tenant isolation
curl -H "X-Tenant-ID: tenant-1" http://localhost:3000/api/users
curl -H "X-Tenant-ID: tenant-2" http://localhost:3000/api/users

# Test tenant-specific caching
redis-cli KEYS "tenant:*"

# Test tenant performance
curl -w "@curl-format.txt" -s -o /dev/null \
     -H "X-Tenant-ID: tenant-1" \
     http://localhost:3000/api/health
```

## 📊 Performance Monitoring

### Development Metrics

```bash
# Monitor development performance
curl http://localhost:3000/metrics

# Database performance
docker-compose exec postgres psql -c "
SELECT tenant_id, avg(mean_time) as avg_time
FROM pg_stat_statements
WHERE tenant_id IS NOT NULL
GROUP BY tenant_id
ORDER BY avg_time DESC;
"

# Cache performance
docker-compose exec redis redis-cli INFO stats
```

### Development Dashboards

```bash
# Access Grafana development dashboard
open http://localhost:3002

# Login credentials
Username: admin
Password: admin

# Import development dashboards
# Navigate to Dashboards > Import
# Upload development dashboard JSON
```

## 🔧 Common Issues

### 1. Hot Reload Not Working

```bash
# Check file watching
ls -la apps/server/src/
ls -la apps/web/src/

# Restart with hot reload
docker-compose restart backend frontend

# Check for file permission issues
chmod -R 755 apps/
```

### 2. Database Connection Issues

```bash
# Check database logs
docker-compose logs postgres

# Test database connectivity
docker-compose exec postgres pg_isready -U postgres

# Reset development database
docker-compose down -v
docker-compose up -d postgres
npm run db:migrate
```

### 3. Port Conflicts

```bash
# Check port usage
lsof -i :3000
lsof -i :3001

# Kill conflicting processes
kill -9 <PID>

# Use different ports
PORT=3001 npm run dev
```

### 4. Memory Issues

```bash
# Check Docker memory usage
docker stats

# Increase Docker memory
# Docker Desktop > Settings > Resources > Memory

# Clean up Docker resources
docker system prune -a --volumes
```

### 5. Environment Variable Issues

```bash
# Check environment variables
docker-compose exec backend env | grep NODE_ENV

# Verify .env file
cat .env.development

# Restart with fresh environment
docker-compose down
docker-compose up -d
```

## 📞 Getting Help

### Development Support

1. **Check logs**: `./scripts/deploy.sh development logs`
2. **Review documentation**: See this guide
3. **Check GitHub issues**: Search existing issues
4. **Team chat**: Ask in development channel
5. **Code review**: Request peer review

### Development Best Practices

1. **Use hot reload** for rapid development
2. **Test multi-tenancy** features regularly
3. **Monitor performance** during development
4. **Use development tools** (Adminer, MailHog)
5. **Write tests** alongside features
6. **Document changes** in commit messages

---

## 🎯 Development Features Summary

✅ **Hot reload** for instant code changes
✅ **Full debugging** support with detailed logging
✅ **Development tools** (Adminer, MailHog, Grafana)
✅ **Minimal resource** allocation for local development
✅ **Easy testing** of multi-tenant features
✅ **Debug-friendly** configuration
✅ **Performance monitoring** during development
✅ **Collaborative development** with Railway

---

**Happy Developing! 🛠️✨**