# 🚀 Production Environment Deployment Guide

## B2B SaaS Boilerplate - Production Environment Setup

This guide provides comprehensive instructions for setting up and managing the production environment for the B2B SaaS application with Docker Compose and Railway, optimized for enterprise-grade performance and compliance.

## 📋 Table of Contents

1. [Overview](#overview)
2. [Environment Characteristics](#environment-characteristics)
3. [Prerequisites](#prerequisites)
4. [Quick Start](#quick-start)
5. [Docker Compose Setup](#docker-compose-setup)
6. [Railway Production Setup](#railway-production-setup)
7. [Production Monitoring](#production-monitoring)
8. [Security Hardening](#security-hardening)
9. [Performance Optimization](#performance-optimization)
10. [Common Issues](#common-issues)

## 🎯 Overview

The production environment is optimized for:

- **Maximum performance** with enterprise-grade optimizations
- **SOC2 compliance** with comprehensive audit logging
- **High availability** with zero-downtime deployments
- **Security hardening** with production security measures
- **Scalability** for 10,000+ concurrent tenants
- **Monitoring** with comprehensive observability

## 🔧 Environment Characteristics

### Production Configuration

| Aspect | Configuration | Purpose |
|--------|---------------|---------|
| **Environment** | `NODE_ENV=production` | Maximum performance and security |
| **Logging** | `LOG_LEVEL=warn` | Production logging with minimal overhead |
| **Security** | Maximum security | Full encryption, SSL, security headers |
| **Performance** | Fully optimized | Caching, compression, connection pooling |
| **Monitoring** | Comprehensive | Full observability stack with alerting |
| **Compliance** | SOC2 Type II | Complete audit logging and compliance |

### Service Ports (Production)

| Service | Port | Purpose |
|---------|------|---------|
| Frontend | 3001 | Production frontend with CDN |
| Backend | 3000 | Production API with optimizations |
| PostgreSQL | 5432 | Production database with high availability |
| PgBouncer | 6432 | Production connection pooling |
| Redis | 6379 | Production cache with persistence |
| Grafana | 3002 | Production monitoring dashboards |
| Prometheus | 9090 | Production metrics collection |
| Nginx | 80/443 | Production load balancer and SSL |

## 📋 Prerequisites

### System Requirements

- **Operating System**: Linux (Ubuntu 20.04+, CentOS 8+, etc.)
- **Docker Engine**: 20.10+
- **Docker Compose**: 2.0+
- **Memory**: At least 16GB RAM available
- **Storage**: At least 100GB free disk space (SSD recommended)
- **Network**: High-speed internet connection

### Required Tools

```bash
# Check Docker installation
docker --version
docker-compose --version

# Install production tools
npm install -g @railway/cli     # Railway production
curl -fsSL https://get.docker.com -o get-docker.sh
```

### Production Accounts

- **Railway Account**: For cloud production environment
- **Domain Provider**: For production domain and SSL certificates
- **CDN Provider**: For global content delivery
- **Monitoring Services**: For production monitoring and alerting

## 🚀 Quick Start

### 1. Clone and Setup

```bash
git clone <your-repository-url>
cd boilerplate
```

### 2. Generate Production Secrets

```bash
# Generate production secrets
./scripts/generate-secrets.sh

# Or create production-specific secrets
echo -n "prod-secure-password" > secrets/postgres_password.txt
openssl rand -hex 64 > secrets/better_auth_secret.txt
openssl rand -base64 16 > secrets/grafana_admin_password.txt
```

### 3. Configure Production Environment

```bash
# Copy production environment template
cp .env.example .env.production

# Edit production configuration
nano .env.production
```

### 4. Deploy Production Environment

#### Docker Compose (Self-Hosted Production)

```bash
# Start production environment
./scripts/deploy.sh production up

# Or use Docker Compose directly
docker-compose -f docker-compose.yml -f docker-compose.production.yml up -d
```

#### Railway Production Environment

```bash
# Login to Railway
railway login

# Deploy to production environment
./scripts/deploy-railway.sh deploy --environment production
```

### 5. Verify Setup

```bash
# Check service status
./scripts/deploy.sh production status

# View logs
./scripts/deploy.sh production logs

# Run health checks
curl https://yourdomain.com/api/health
curl https://yourdomain.com/health
```

### 6. Access Production Environment

- **Frontend**: https://yourdomain.com
- **Backend API**: https://yourdomain.com/api
- **Grafana**: https://monitoring.yourdomain.com
- **Custom Domain**: Configured with SSL certificates

## 🐳 Docker Compose Setup

### Production Docker Compose Configuration

```yaml
# docker-compose.production.yml
version: '3.8'
services:
  backend:
    environment:
      - NODE_ENV=production
      - ENVIRONMENT=production
      - LOG_LEVEL=warn
      - DEBUG=false
      - COMPRESSION_ENABLED=true
      - CACHE_ENABLED=true
      - SSL_ENABLED=true
      - AUDIT_LOGGING_ENABLED=true
      - SOC2_COMPLIANCE_ENABLED=true
    deploy:
      resources:
        limits:
          cpus: '2.0'
          memory: 2G
        reservations:
          cpus: '1.0'
          memory: 1G
      restart_policy:
        condition: on-failure
        delay: 5s
        max_attempts: 3
        window: 120s

  frontend:
    environment:
      - NODE_ENV=production
      - ENVIRONMENT=production
      - VITE_ENVIRONMENT=production
      - VITE_CDN_URL=https://cdn.yourdomain.com
    build:
      target: production
    deploy:
      resources:
        limits:
          cpus: '1.0'
          memory: 1G
        reservations:
          cpus: '0.5'
          memory: 512M

  postgres:
    environment:
      - POSTGRES_DB=boilerplate_production
    volumes:
      - boilerplate_production_postgres_data:/var/lib/postgresql/data
    deploy:
      resources:
        limits:
          cpus: '4.0'
          memory: 8G
        reservations:
          cpus: '2.0'
          memory: 4G

  nginx:
    image: nginx:alpine
    container_name: boilerplate-nginx
    ports:
      - "80:80"
      - "443:443"
    volumes:
      - ./nginx/production.conf:/etc/nginx/nginx.conf
      - ./nginx/ssl:/etc/nginx/ssl
      - ./apps/web/dist:/var/www/html
    depends_on:
      - backend
      - frontend
    restart: unless-stopped
    deploy:
      resources:
        limits:
          cpus: '1.0'
          memory: 512M
        reservations:
          cpus: '0.5'
          memory: 256M
```

### Production Environment Variables

```bash
# Production Environment Configuration
COMPOSE_PROJECT_NAME=boilerplate-saas-production
ENVIRONMENT=production
NODE_ENV=production

# Domain Configuration
CORS_ORIGIN=https://yourdomain.com
BETTER_AUTH_URL=https://yourdomain.com

# Database (Production)
DATABASE_URL=postgresql://postgres:prod-secure-password@pgbouncer:6432/boilerplate_production
REDIS_URL=redis://redis:6379

# Performance (Production)
DATABASE_POOL_MIN=10
DATABASE_POOL_MAX=50
CACHE_ENABLED=true
COMPRESSION_ENABLED=true

# Security (Production)
SESSION_COOKIE_SECURE=true
RATE_LIMIT_ENABLED=true
AUDIT_LOGGING_ENABLED=true
SOC2_COMPLIANCE_ENABLED=true

# SSL/TLS (Production)
SSL_CERT_PATH=./nginx/ssl/cert.pem
SSL_KEY_PATH=./nginx/ssl/key.pem
SSL_DH_PARAM_PATH=./nginx/ssl/dhparam.pem

# Monitoring (Production)
MONITORING_ENABLED=true
LOG_LEVEL=warn
ALERT_EMAILS=devops@yourdomain.com
```

## 🚂 Railway Production Setup

### Railway Production Environment

Railway provides excellent production environment features:

- **Auto-scaling** based on load
- **High availability** with automatic failover
- **Production monitoring** with alerting
- **SSL certificates** automatic management
- **Load balancing** built-in

### Setting Up Railway Production

```bash
# Login to Railway
railway login

# Create production project
railway init --environment production

# Set production environment variables
railway secrets set NODE_ENV=production
railway secrets set ENVIRONMENT=production
railway secrets set LOG_LEVEL=warn
railway secrets set SSL_ENABLED=true

# Deploy to production
railway up --environment production
```

### Railway Production Configuration

```toml
# railway.production.toml
[build]
builder = "nixpacks"

[deploy]
healthcheckPath = "/"
restartPolicyType = "ON_FAILURE"
restartPolicyMaxRetries = 3

[environments.production]
variables = [
    "NODE_ENV=production",
    "ENVIRONMENT=production",
    "DEBUG=false",
    "LOG_LEVEL=warn",
    "COMPRESSION_ENABLED=true",
    "CACHE_ENABLED=true",
    "SSL_ENABLED=true",
    "AUDIT_LOGGING_ENABLED=true",
    "SOC2_COMPLIANCE_ENABLED=true"
]

[services.backend]
name = "boilerplate-backend-production"
environment = "production"

[services.backend.resources]
cpu = 2
memory = "2GB"

[services.frontend]
name = "boilerplate-frontend-production"
environment = "production"

[services.frontend.resources]
cpu = 1
memory = "1GB"

[services.postgres]
name = "boilerplate-postgres-production"
databaseName = "boilerplate_production"

[services.postgres.resources]
cpu = 4
memory = "8GB"

[services.redis]
name = "boilerplate-redis-production"

[services.redis.resources]
cpu = 1
memory = "1GB"
```

## 📊 Production Monitoring

### Monitoring Stack

```bash
# Check production metrics
curl https://yourdomain.com/metrics

# Access Grafana dashboards
open https://monitoring.yourdomain.com

# Check Prometheus targets
curl https://monitoring.yourdomain.com/api/v1/targets

# View application logs
./scripts/deploy.sh production logs
```

### Production Alerts

```bash
# Configure alerting rules
# Edit prometheus/rules.yml

# Alert on high CPU usage
alert: HighCPUUsage
expr: rate(container_cpu_usage_seconds_total[5m]) > 0.8
for: 5m
labels:
  severity: warning
annotations:
  summary: "High CPU usage detected"

# Alert on high memory usage
alert: HighMemoryUsage
expr: container_memory_usage_bytes / container_spec_memory_limit_bytes > 0.8
for: 5m
labels:
  severity: warning
annotations:
  summary: "High memory usage detected"
```

### Performance Monitoring

```bash
# Monitor production performance
curl -w "@curl-format.txt" -s -o /dev/null https://yourdomain.com/api/health

# Database performance
docker-compose exec postgres psql -c "
SELECT tenant_id, avg(mean_time) as avg_time, count(*) as query_count
FROM pg_stat_statements
WHERE tenant_id IS NOT NULL
GROUP BY tenant_id
ORDER BY avg_time DESC
LIMIT 10;
"

# Cache performance
docker-compose exec redis redis-cli INFO stats
```

## 🔒 Security Hardening

### SSL/TLS Configuration

```bash
# Generate SSL certificates
openssl req -x509 -nodes -days 365 -newkey rsa:2048 \
  -keyout nginx/ssl/key.pem \
  -out nginx/ssl/cert.pem \
  -subj "/C=US/ST=State/L=City/O=Organization/CN=yourdomain.com"

# Generate DH parameters
openssl dhparam -out nginx/ssl/dhparam.pem 2048
```

### Security Headers

```nginx
# nginx/production.conf
server {
    listen 443 ssl http2;
    server_name yourdomain.com;

    # SSL Configuration
    ssl_certificate /etc/nginx/ssl/cert.pem;
    ssl_certificate_key /etc/nginx/ssl/key.pem;
    ssl_dhparam /etc/nginx/ssl/dhparam.pem;

    # Security Headers
    add_header X-Frame-Options DENY;
    add_header X-Content-Type-Options nosniff;
    add_header X-XSS-Protection "1; mode=block";
    add_header Strict-Transport-Security "max-age=31536000; includeSubDomains";
    add_header Content-Security-Policy "default-src 'self'; script-src 'self' 'unsafe-inline' 'unsafe-eval'; style-src 'self' 'unsafe-inline';";
}
```

### Firewall Configuration

```bash
# Configure UFW firewall
ufw allow ssh
ufw allow 80
ufw allow 443
ufw allow 22
ufw --force enable

# Configure fail2ban
apt install fail2ban
cp /etc/fail2ban/jail.conf /etc/fail2ban/jail.local
```

## ⚡ Performance Optimization

### Production Optimizations

```bash
# Enable production optimizations
COMPRESSION_ENABLED=true
CACHE_ENABLED=true
DATABASE_POOL_MAX=50
REDIS_TTL=3600

# Enable CDN
VITE_CDN_URL=https://cdn.yourdomain.com

# Enable SSL
SSL_ENABLED=true
HSTS_ENABLED=true
```

### Database Optimization

```bash
# Production database settings
max_connections=2000
shared_buffers=2GB
effective_cache_size=6GB
maintenance_work_mem=512MB
checkpoint_completion_target=0.9
wal_buffers=128MB
default_statistics_target=500
random_page_cost=1.1
effective_io_concurrency=200
work_mem=32MB
min_wal_size=2GB
max_wal_size=8GB
```

### Caching Strategy

```bash
# Redis production configuration
maxmemory 2gb
maxmemory-policy allkeys-lru
save 60 1000
appendonly yes
appendfsync everysec
```

## 🔧 Common Issues

### 1. Performance Issues

```bash
# Check production metrics
curl https://yourdomain.com/metrics

# Identify slow queries
docker-compose logs postgres | grep "duration"

# Scale resources
docker-compose up -d --scale backend=3

# Optimize database
docker-compose exec postgres vacuumdb -U postgres --analyze boilerplate_production
```

### 2. Security Issues

```bash
# Check security logs
docker-compose logs backend | grep "security"

# Review SSL certificates
openssl x509 -in nginx/ssl/cert.pem -text -noout

# Update security policies
# Edit nginx/production.conf
```

### 3. High Availability Issues

```bash
# Check service health
curl https://yourdomain.com/api/health

# Restart failed services
docker-compose restart backend

# Check load balancer
curl -H "Host: yourdomain.com" http://localhost
```

### 4. Resource Issues

```bash
# Monitor resource usage
docker stats

# Scale production resources
docker-compose up -d --scale backend=5 --scale frontend=3

# Check memory usage
free -h
df -h
```

## 📞 Getting Help

### Production Support

1. **Check logs**: `./scripts/deploy.sh production logs`
2. **Review documentation**: See this guide
3. **Check GitHub issues**: Search existing issues
4. **Team chat**: Ask in production channel
5. **On-call engineer**: Contact production support

### Production Best Practices

1. **Monitor continuously** with alerting
2. **Test deployments** in staging first
3. **Document incidents** and resolutions
4. **Plan capacity** based on growth
5. **Regular security** audits
6. **Backup testing** regularly

---

## 🎯 Production Features Summary

✅ **Maximum performance** with enterprise-grade optimizations
✅ **SOC2 compliance** with comprehensive audit logging
✅ **High availability** with zero-downtime deployments
✅ **Security hardening** with production security measures
✅ **Scalability** for 10,000+ concurrent tenants
✅ **Comprehensive monitoring** with alerting
✅ **SSL/TLS encryption** with security headers
✅ **Load balancing** and auto-scaling

---

**Happy Producing! 🚀✨**