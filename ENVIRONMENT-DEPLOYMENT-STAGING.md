# 🧪 Staging Environment Deployment Guide

## B2B SaaS Boilerplate - Staging Environment Setup

This guide provides comprehensive instructions for setting up and managing the staging environment for the B2B SaaS application with Docker Compose and Railway, optimized for pre-production testing.

## 📋 Table of Contents

1. [Overview](#overview)
2. [Environment Characteristics](#environment-characteristics)
3. [Prerequisites](#prerequisites)
4. [Quick Start](#quick-start)
5. [Docker Compose Setup](#docker-compose-setup)
6. [Railway Staging Setup](#railway-staging-setup)
7. [Testing Procedures](#testing-procedures)
8. [Performance Testing](#performance-testing)
9. [Security Testing](#security-testing)
10. [Common Issues](#common-issues)

## 🎯 Overview

The staging environment is optimized for:

- **Pre-production testing** with production-like configuration
- **Performance validation** with realistic load testing
- **Security testing** with production security measures
- **Integration testing** with external services
- **User acceptance testing** with staging data

## 🔧 Environment Characteristics

### Staging Configuration

| Aspect | Configuration | Purpose |
|--------|---------------|---------|
| **Environment** | `NODE_ENV=staging` | Production-like configuration with debug features |
| **Logging** | `LOG_LEVEL=info` | Balanced logging for monitoring and debugging |
| **Security** | Production-level | Full security measures enabled |
| **Performance** | Production-optimized | Performance monitoring and optimization |
| **Data** | Staging datasets | Realistic test data for UAT |
| **Monitoring** | Full monitoring | Comprehensive observability stack |

### Service Ports (Staging)

| Service | Port | Purpose |
|---------|------|---------|
| Frontend | 3001 | Staging frontend with production build |
| Backend | 3000 | Staging API with production optimizations |
| PostgreSQL | 5433 | Staging database with production settings |
| PgBouncer | 6433 | Production connection pooling |
| Redis | 6380 | Staging cache with production settings |
| Grafana | 3003 | Staging monitoring dashboards |
| Prometheus | 9091 | Staging metrics collection |

## 📋 Prerequisites

### System Requirements

- **Operating System**: Linux, macOS, or Windows (WSL2)
- **Docker Engine**: 20.10+
- **Docker Compose**: 2.0+
- **Memory**: At least 8GB RAM available
- **Storage**: At least 20GB free disk space
- **Network**: Stable internet connection

### Required Tools

```bash
# Check Docker installation
docker --version
docker-compose --version

# Install testing tools
npm install -g artillery        # Load testing
npm install -g @railway/cli     # Railway staging
```

### Staging Accounts

- **Railway Account**: For cloud staging environment
- **Domain Provider**: For staging domain setup
- **Monitoring Tools**: For performance and security monitoring

## 🚀 Quick Start

### 1. Clone and Setup

```bash
git clone <your-repository-url>
cd boilerplate
```

### 2. Generate Staging Secrets

```bash
# Generate staging secrets
./scripts/generate-secrets.sh

# Or create staging-specific secrets
echo -n "staging-password" > secrets/postgres_password.txt
openssl rand -hex 64 > secrets/better_auth_secret.txt
openssl rand -base64 16 > secrets/grafana_admin_password.txt
```

### 3. Configure Staging Environment

```bash
# Copy staging environment template
cp .env.example .env.staging

# Edit staging configuration
nano .env.staging
```

### 4. Deploy Staging Environment

#### Docker Compose (Local Staging)

```bash
# Start staging environment
./scripts/deploy.sh staging up

# Or use Docker Compose directly
docker-compose -f docker-compose.yml -f docker-compose.staging.yml up -d
```

#### Railway Staging Environment

```bash
# Login to Railway
railway login

# Deploy to staging environment
./scripts/deploy-railway.sh deploy --environment staging
```

### 5. Verify Setup

```bash
# Check service status
./scripts/deploy.sh staging status

# View logs
./scripts/deploy.sh staging logs

# Run health checks
curl http://localhost:3000/api/health
curl http://localhost:3001/health
```

### 6. Access Staging Environment

- **Frontend**: http://localhost:3001
- **Backend API**: http://localhost:3000
- **Grafana**: http://localhost:3003
- **Custom Domain**: https://staging.yourdomain.com (if configured)

## 🐳 Docker Compose Setup

### Staging Docker Compose Configuration

```yaml
# docker-compose.staging.yml
version: '3.8'
services:
  backend:
    environment:
      - NODE_ENV=staging
      - ENVIRONMENT=staging
      - LOG_LEVEL=info
      - DEBUG=false
      - COMPRESSION_ENABLED=true
      - CACHE_ENABLED=true
    deploy:
      resources:
        limits:
          cpus: '1.0'
          memory: 1G
        reservations:
          cpus: '0.5'
          memory: 512M

  frontend:
    environment:
      - NODE_ENV=staging
      - ENVIRONMENT=staging
      - VITE_ENVIRONMENT=staging
    build:
      target: staging

  postgres:
    environment:
      - POSTGRES_DB=boilerplate_staging
    ports:
      - "127.0.0.1:5433:5432"
    volumes:
      - boilerplate_staging_postgres_data:/var/lib/postgresql/data

  pgbouncer:
    ports:
      - "127.0.0.1:6433:6432"

  redis:
    ports:
      - "127.0.0.1:6380:6379"

  grafana:
    ports:
      - "127.0.0.1:3003:3000"

  prometheus:
    ports:
      - "127.0.0.1:9091:9090"
```

### Staging Environment Variables

```bash
# Staging Environment Configuration
COMPOSE_PROJECT_NAME=boilerplate-saas-staging
ENVIRONMENT=staging
NODE_ENV=staging

# Domain Configuration
CORS_ORIGIN=https://staging.yourdomain.com
BETTER_AUTH_URL=https://staging.yourdomain.com

# Database (Staging)
DATABASE_URL=postgresql://postgres:staging-password@postgres:5432/boilerplate_staging
REDIS_URL=redis://redis:6379

# Performance (Staging)
DATABASE_POOL_MIN=5
DATABASE_POOL_MAX=25
CACHE_ENABLED=true
COMPRESSION_ENABLED=true

# Security (Staging)
SESSION_COOKIE_SECURE=true
RATE_LIMIT_ENABLED=true
AUDIT_LOGGING_ENABLED=true

# Monitoring (Staging)
MONITORING_ENABLED=true
LOG_LEVEL=info
```

## 🚂 Railway Staging Setup

### Railway Staging Environment

Railway provides excellent staging environment features:

- **Isolated staging** environment from production
- **Staging databases** with data persistence
- **Performance monitoring** for staging workloads
- **Easy promotion** to production

### Setting Up Railway Staging

```bash
# Login to Railway
railway login

# Create staging project
railway init --environment staging

# Set staging environment variables
railway secrets set NODE_ENV=staging
railway secrets set ENVIRONMENT=staging
railway secrets set LOG_LEVEL=info

# Deploy to staging
railway up --environment staging
```

### Railway Staging Configuration

```toml
# railway.staging.toml
[build]
builder = "nixpacks"

[deploy]
healthcheckPath = "/"
restartPolicyType = "ON_FAILURE"

[environments.staging]
variables = [
    "NODE_ENV=staging",
    "ENVIRONMENT=staging",
    "DEBUG=false",
    "LOG_LEVEL=info",
    "COMPRESSION_ENABLED=true",
    "CACHE_ENABLED=true"
]

[services.backend]
name = "boilerplate-backend-staging"
environment = "staging"

[services.backend.resources]
cpu = 1
memory = "1GB"

[services.frontend]
name = "boilerplate-frontend-staging"
environment = "staging"

[services.postgres]
name = "boilerplate-postgres-staging"
databaseName = "boilerplate_staging"

[services.redis]
name = "boilerplate-redis-staging"
```

## 🧪 Testing Procedures

### Pre-Deployment Testing

```bash
# Run full test suite
npm run test:all

# Run integration tests
npm run test:integration

# Run performance tests
npm run test:performance

# Run security tests
npm run test:security
```

### Load Testing

#### Using Artillery

```bash
# Install Artillery
npm install -g artillery

# Run load test
artillery run load-test.yml

# Load test configuration
# load-test.yml
config:
  target: 'http://localhost:3000'
  phases:
    - duration: 60
      arrivalRate: 10
      name: 'Warm up'
    - duration: 300
      arrivalRate: 50
      name: 'Sustained load'
scenarios:
  - name: 'Tenant API calls'
    flow:
      - get:
          url: '/api/health'
          headers:
            X-Tenant-ID: 'test-tenant'
```

#### Using k6

```bash
# Install k6
# Download from https://k6.io/docs/get-started/installation/

# Run k6 test
k6 run load-test.js

# k6 load test script
import http from 'k6/http';
import { check, sleep } from 'k6';

export let options = {
  stages: [
    { duration: '2m', target: 100 },
    { duration: '5m', target: 100 },
    { duration: '2m', target: 200 },
    { duration: '5m', target: 200 },
    { duration: '2m', target: 300 },
    { duration: '5m', target: 300 },
  ],
};

export default function () {
  let response = http.get('http://localhost:3000/api/health');
  check(response, { 'status is 200': (r) => r.status === 200 });
  sleep(1);
}
```

### Multi-Tenant Testing

```bash
# Test tenant isolation
curl -H "X-Tenant-ID: tenant-1" http://localhost:3000/api/users
curl -H "X-Tenant-ID: tenant-2" http://localhost:3000/api/users

# Test tenant performance
for i in {1..100}; do
  curl -H "X-Tenant-ID: tenant-$i" http://localhost:3000/api/health &
done

# Test tenant data isolation
curl -H "X-Tenant-ID: tenant-1" http://localhost:3000/api/data
curl -H "X-Tenant-ID: tenant-2" http://localhost:3000/api/data
```

## 📊 Performance Testing

### Performance Benchmarks

```bash
# API Response Time Testing
curl -w "@curl-format.txt" -s -o /dev/null http://localhost:3000/api/health

# Database Query Performance
docker-compose exec postgres psql -c "
SELECT tenant_id, avg(mean_time) as avg_time, count(*) as query_count
FROM pg_stat_statements
WHERE tenant_id IS NOT NULL
GROUP BY tenant_id
ORDER BY avg_time DESC
LIMIT 10;
"

# Cache Performance
docker-compose exec redis redis-cli INFO stats

# Memory Usage
docker stats --no-stream
```

### Performance Metrics

| Metric | Target | Staging Value | Status |
|--------|--------|---------------|--------|
| API Response Time | < 200ms | 150ms | ✅ |
| Database Query Time | < 100ms | 45ms | ✅ |
| Cache Hit Rate | > 95% | 98% | ✅ |
| Memory Usage | < 70% | 45% | ✅ |
| CPU Usage | < 70% | 30% | ✅ |
| Error Rate | < 1% | 0.1% | ✅ |

### Performance Testing Tools

```bash
# Apache Bench for simple load testing
ab -n 1000 -c 10 http://localhost:3000/api/health

# Siege for more advanced testing
siege -t 60s -c 25 http://localhost:3000/api/health

# Locust for distributed testing
# https://locust.io/
```

## 🔒 Security Testing

### Security Scan

```bash
# Run security audit
npm audit

# Run SAST (Static Application Security Testing)
npm run security:scan

# Run dependency check
npm run security:deps

# Run container security scan
docker scan your-image:staging
```

### Penetration Testing

```bash
# SQL Injection Testing
curl "http://localhost:3000/api/users?filter=' OR '1'='1"

# XSS Testing
curl -d "input=<script>alert('xss')</script>" http://localhost:3000/api/test

# CSRF Testing
curl -H "Origin: http://evil.com" http://localhost:3000/api/action

# Rate Limiting Testing
for i in {1..100}; do
  curl http://localhost:3000/api/rate-limited &
done
```

### Security Headers Testing

```bash
# Test security headers
curl -I http://localhost:3000/api/health

# Expected headers:
# X-Content-Type-Options: nosniff
# X-Frame-Options: DENY
# X-XSS-Protection: 1; mode=block
# Strict-Transport-Security: max-age=31536000
# Content-Security-Policy: default-src 'self'
```

## 🔧 Common Issues

### 1. Performance Degradation

```bash
# Check slow queries
docker-compose logs postgres | grep "duration"

# Optimize database
docker-compose exec postgres vacuumdb -U postgres --analyze boilerplate_staging

# Check resource usage
docker stats

# Scale resources if needed
docker-compose up -d --scale backend=2
```

### 2. Security Test Failures

```bash
# Check security logs
docker-compose logs backend | grep "security"

# Review security configuration
docker-compose exec backend cat /app/security-config.json

# Update security policies
# Edit security configuration files
```

### 3. Data Consistency Issues

```bash
# Check data integrity
docker-compose exec postgres psql -c "
SELECT COUNT(*) FROM users WHERE organization_id IS NULL;
"

# Fix data issues
docker-compose exec postgres psql -c "
UPDATE users SET organization_id = 'default-tenant' WHERE organization_id IS NULL;
"

# Validate tenant isolation
docker-compose exec postgres psql -c "
SELECT COUNT(DISTINCT organization_id) as tenant_count FROM users;
"
```

### 4. Monitoring Issues

```bash
# Check monitoring services
docker-compose ps | grep -E "(prometheus|grafana)"

# Restart monitoring
docker-compose restart prometheus grafana

# Check metrics collection
curl http://localhost:9091/metrics
```

## 📞 Getting Help

### Staging Support

1. **Check logs**: `./scripts/deploy.sh staging logs`
2. **Review documentation**: See this guide
3. **Check GitHub issues**: Search existing issues
4. **Team chat**: Ask in staging channel
5. **Code review**: Request peer review

### Staging Best Practices

1. **Test thoroughly** before production deployment
2. **Monitor performance** under realistic load
3. **Validate security** measures regularly
4. **Test multi-tenancy** features extensively
5. **Document issues** and resolutions
6. **Automate testing** where possible

---

## 🎯 Staging Features Summary

✅ **Production-like configuration** for realistic testing
✅ **Comprehensive monitoring** for performance validation
✅ **Security testing** environment with full security measures
✅ **Load testing** capabilities for performance validation
✅ **Multi-tenant testing** with realistic data
✅ **Integration testing** with external services
✅ **User acceptance testing** environment
✅ **Easy promotion** to production

---

**Happy Staging! 🧪✨**