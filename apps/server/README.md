# Backend Docker Deployment

This directory contains the Docker configuration for the backend service, optimized for multi-tenant SaaS deployment with support for 10,000+ concurrent tenants.

## 🚀 Quick Start

### Prerequisites
- Docker and Docker Compose installed
- At least 2GB RAM available for containers

### Deployment

1. **Set up environment variables:**
   ```bash
   cp .env.example .env
   # Edit .env with your actual values
   ```

2. **Deploy services:**
   ```bash
   ./deploy.sh
   ```

3. **Verify deployment:**
   ```bash
   curl http://localhost:3000/health
   ```

## 🏗️ Architecture

### Services
- **Backend**: Node.js application with tRPC API
- **PostgreSQL**: Primary database with optimized configuration
- **Redis**: Caching and session management

### Key Features
- ✅ Multi-stage Docker build for optimization
- ✅ Health checks for all services
- ✅ Connection pooling for 10,000+ tenants
- ✅ Redis caching for performance
- ✅ Tenant isolation middleware
- ✅ Audit logging compliance
- ✅ SOC2 Type II ready configuration

## 📊 Performance Optimizations

### Database Configuration
- Connection pool: 5-20 connections
- Optimized PostgreSQL settings for high concurrency
- Query performance monitoring
- Tenant-specific query optimization

### Caching Strategy
- Redis for session management
- Application-level caching
- Database query result caching
- Static asset optimization

### Multi-tenancy
- Organization-based data isolation
- Automatic tenant context injection
- Cross-tenant query prevention
- Resource usage monitoring per tenant

## 🔧 Configuration

### Environment Variables

| Variable | Description | Default | Required |
|----------|-------------|---------|----------|
| `DATABASE_URL` | PostgreSQL connection string | - | ✅ |
| `REDIS_URL` | Redis connection string | - | ✅ |
| `BETTER_AUTH_SECRET` | Authentication secret | - | ✅ |
| `BETTER_AUTH_URL` | Authentication base URL | - | ✅ |
| `CORS_ORIGIN` | Frontend origin URL | - | ✅ |
| `GOOGLE_GENERATIVE_AI_API_KEY` | AI service API key | - | ❌ |
| `POLAR_ACCESS_TOKEN` | Payment provider token | - | ❌ |

### Performance Tuning

| Variable | Description | Default | Range |
|----------|-------------|---------|-------|
| `DATABASE_POOL_MIN` | Minimum DB connections | 5 | 1-50 |
| `DATABASE_POOL_MAX` | Maximum DB connections | 20 | 10-200 |
| `DATABASE_POOL_TIMEOUT` | Connection timeout (ms) | 60000 | 1000-300000 |
| `REDIS_TTL` | Cache TTL (seconds) | 3600 | 60-86400 |
| `HEALTH_CHECK_INTERVAL` | Health check interval (s) | 30 | 10-300 |

## 🏥 Health Checks

### Endpoints
- **Application Health**: `GET /health`
- **Database Connectivity**: `GET /health` (internal)
- **Service Dependencies**: Monitored via Docker health checks

### Monitoring
```bash
# View service logs
docker compose logs -f

# Check service status
docker compose ps

# View resource usage
docker stats
```

## 🔒 Security Features

### Container Security
- Non-root user execution
- Minimal base images
- Security patches applied
- No hardcoded credentials

### Data Protection
- Encrypted database connections
- Secure session management
- Audit logging for all operations
- Tenant data isolation

### Compliance
- SOC2 Type II ready
- GDPR compliant logging
- Data retention policies
- Access control enforcement

## 🚨 Troubleshooting

### Common Issues

**Service won't start:**
```bash
# Check logs
docker compose logs backend

# Restart services
docker compose restart
```

**Database connection issues:**
```bash
# Check PostgreSQL logs
docker compose logs postgres

# Verify environment variables
docker compose exec backend env | grep DATABASE
```

**Performance issues:**
```bash
# Monitor resource usage
docker stats

# Check slow queries
docker compose logs backend | grep "Slow query"
```

### Rollback Procedure

1. **Stop current deployment:**
   ```bash
   docker compose down
   ```

2. **Restore from backup:**
   ```bash
   # Restore database backup
   docker compose exec -T postgres psql -U postgres < backup.sql

   # Restore Redis data
   docker compose exec -T redis redis-cli FLUSHALL
   ```

3. **Deploy previous version:**
   ```bash
   # Use specific image tag or rollback git
   git checkout previous-commit
   ./deploy.sh
   ```

## 📈 Scaling

### Horizontal Scaling
```bash
# Scale backend service
docker compose up -d --scale backend=3

# Load balancing configuration
# Configure reverse proxy (nginx, traefik, etc.)
```

### Vertical Scaling
```yaml
# Update resource limits in docker-compose.yml
deploy:
  resources:
    limits:
      cpus: '2.0'      # Increase CPU
      memory: 2G       # Increase memory
```

### Database Scaling
- **Read replicas**: Add PostgreSQL read replicas
- **Connection pooling**: Use PgBouncer for high concurrency
- **Sharding**: Implement tenant-based sharding for 100k+ tenants

## 🔍 Monitoring & Logging

### Application Metrics
- Response times
- Error rates
- Database query performance
- Cache hit rates

### Infrastructure Monitoring
- Container resource usage
- Service health status
- Network I/O
- Disk usage

### Log Aggregation
```bash
# Export logs to external service
docker compose logs -f | your-log-aggregator
```

## 📝 Development

### Local Development
```bash
# Start only database and Redis
docker compose up postgres redis -d

# Run backend locally
npm run dev
```

### Testing
```bash
# Run tests in container
docker compose exec backend npm run test

# Run integration tests
docker compose exec backend npm run test:integration
```

## 🤝 Contributing

1. Follow the established patterns
2. Update documentation for any changes
3. Test changes in staging environment
4. Ensure all health checks pass
5. Update deployment scripts if needed

## 📞 Support

For issues related to:
- **Deployment**: Check logs and health endpoints
- **Performance**: Review monitoring metrics
- **Security**: Contact security team
- **Configuration**: Refer to environment documentation

---

**Last updated**: $(date)
**Version**: 1.0.0
**Environment**: Production-ready