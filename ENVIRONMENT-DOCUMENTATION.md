# Environment Variables Documentation

## Overview

This document provides comprehensive documentation for all environment variables used in the B2B Enterprise SaaS Boilerplate. The configuration supports multiple deployment targets (Docker, Railway) and environments (development, staging, production).

## Environment Files Structure

```
├── .env.example              # Comprehensive template with all variables
├── .env.development         # Development-specific overrides
├── .env.staging            # Staging-specific overrides
├── .env.production         # Production-specific overrides
├── .env.railway            # Railway-specific configuration
├── apps/server/.env.example # Server-specific variables
└── apps/native/.env.example # Mobile app-specific variables
```

## Core Configuration Categories

### 1. Application Configuration

| Variable | Description | Default | Required |
|----------|-------------|---------|----------|
| `COMPOSE_PROJECT_NAME` | Docker Compose project name | boilerplate-saas | Yes |
| `ENVIRONMENT` | Environment identifier (development/staging/production) | development | Yes |
| `NODE_ENV` | Node.js environment | development | Yes |
| `DEBUG` | Enable debug mode | true | No |
| `LOG_LEVEL` | Logging level (debug/info/warn/error) | info | No |
| `LOG_FORMAT` | Log output format (json/text) | json | No |

### 2. Domain and URL Configuration

| Variable | Description | Default | Required |
|----------|-------------|---------|----------|
| `CORS_ORIGIN` | CORS allowed origin | http://localhost:3001 | Yes |
| `BETTER_AUTH_URL` | Better Auth base URL | http://localhost:3000 | Yes |
| `POLAR_SUCCESS_URL` | Polar.sh success redirect URL | http://localhost:3001/success | Yes |
| `CDN_URL` | CDN base URL | - | No |

### 3. Database Configuration

#### PostgreSQL Settings
| Variable | Description | Default | Required |
|----------|-------------|---------|----------|
| `DATABASE_URL` | Primary database connection string | - | Yes |
| `POSTGRES_DB` | Database name | boilerplate | Yes |
| `POSTGRES_USER` | Database username | postgres | Yes |
| `POSTGRES_HOST` | Database host | localhost | Yes |
| `POSTGRES_PORT` | Database port | 5432 | Yes |

#### Connection Pool Settings
| Variable | Description | Default | Required |
|----------|-------------|---------|----------|
| `DATABASE_POOL_MIN` | Minimum pool connections | 5 | No |
| `DATABASE_POOL_MAX` | Maximum pool connections | 20 | No |
| `DATABASE_POOL_TIMEOUT` | Pool timeout (seconds) | 20 | No |
| `DATABASE_POOL_IDLE_TIMEOUT` | Idle timeout (seconds) | 300 | No |

#### PgBouncer Configuration
| Variable | Description | Default | Required |
|----------|-------------|---------|----------|
| `PGBOUNCER_POOL_MODE` | Pool mode (transaction/session) | transaction | No |
| `PGBOUNCER_MAX_CLIENT_CONN` | Maximum client connections | 2000 | No |
| `PGBOUNCER_DEFAULT_POOL_SIZE` | Default pool size | 50 | No |
| `PGBOUNCER_SERVER_IDLE_TIMEOUT` | Server idle timeout | 600 | No |

### 4. Redis Configuration

| Variable | Description | Default | Required |
|----------|-------------|---------|----------|
| `REDIS_URL` | Redis connection URL | redis://localhost:6379 | Yes |
| `REDIS_HOST` | Redis host | localhost | Yes |
| `REDIS_PORT` | Redis port | 6379 | Yes |
| `REDIS_TTL` | Default TTL (seconds) | 3600 | No |
| `REDIS_SESSION_TTL` | Session TTL (seconds) | 86400 | No |

### 5. Multi-Tenancy Configuration

#### Core Settings
| Variable | Description | Default | Required |
|----------|-------------|---------|----------|
| `MAX_TENANTS_PER_CONNECTION` | Max tenants per DB connection | 100 | Yes |
| `TENANT_ISOLATION_ENABLED` | Enable tenant isolation | true | Yes |
| `CROSS_TENANT_QUERIES_ENABLED` | Allow cross-tenant queries | false | Yes |

#### Tenant Resource Limits
| Variable | Description | Default | Required |
|----------|-------------|---------|----------|
| `TENANT_MAX_CONNECTIONS` | Max connections per tenant | 50 | No |
| `TENANT_MAX_MEMORY` | Max memory per tenant | 100MB | No |
| `TENANT_MAX_QUERIES_PER_HOUR` | Max queries per hour per tenant | 10000 | No |

#### Performance Optimization
| Variable | Description | Default | Required |
|----------|-------------|---------|----------|
| `TENANT_QUERY_TIMEOUT` | Query timeout per tenant (ms) | 5000 | No |
| `TENANT_CONNECTION_TIMEOUT` | Connection timeout (seconds) | 15 | No |
| `TENANT_IDLE_TIMEOUT` | Idle timeout (seconds) | 300 | No |

### 6. Security Configuration

#### Session Security
| Variable | Description | Default | Required |
|----------|-------------|---------|----------|
| `SESSION_COOKIE_SECURE` | HTTPS-only cookies | false | Yes |
| `SESSION_COOKIE_SAME_SITE` | SameSite policy | lax | Yes |
| `SESSION_COOKIE_HTTP_ONLY` | HTTP-only cookies | true | Yes |
| `SESSION_COOKIE_MAX_AGE` | Cookie max age (seconds) | 86400 | No |

#### Rate Limiting
| Variable | Description | Default | Required |
|----------|-------------|---------|----------|
| `RATE_LIMIT_WINDOW_MS` | Rate limit window (ms) | 900000 | No |
| `RATE_LIMIT_MAX_REQUESTS` | Max requests per window | 100 | No |
| `RATE_LIMIT_ENABLED` | Enable rate limiting | true | No |

#### API Security
| Variable | Description | Default | Required |
|----------|-------------|---------|----------|
| `API_TIMEOUT` | API request timeout (ms) | 10000 | No |
| `API_MAX_RETRIES` | Maximum retry attempts | 3 | No |
| `API_RETRY_DELAY` | Retry delay (ms) | 1000 | No |

### 7. SOC2 Compliance Configuration

#### Audit Logging
| Variable | Description | Default | Required |
|----------|-------------|---------|----------|
| `ENABLE_AUDIT_LOGGING` | Enable audit logging | true | Yes |
| `AUDIT_LOG_RETENTION_DAYS` | Audit log retention (days) | 90 | Yes |
| `AUDIT_LOG_LEVEL` | Audit log level | info | No |
| `AUDIT_LOG_FORMAT` | Audit log format | json | No |

#### SOC2 Settings
| Variable | Description | Default | Required |
|----------|-------------|---------|----------|
| `SOC2_COMPLIANCE_ENABLED` | Enable SOC2 compliance | true | Yes |
| `SOC2_AUDIT_RETENTION_DAYS` | SOC2 audit retention (days) | 2555 | Yes |
| `SOC2_RISK_SCORING_ENABLED` | Enable risk scoring | true | No |
| `SOC2_COMPLIANCE_FLAGS_REQUIRED` | Require compliance flags | true | No |

### 8. Performance Monitoring

#### Metrics and Monitoring
| Variable | Description | Default | Required |
|----------|-------------|---------|----------|
| `PROMETHEUS_URL` | Prometheus server URL | http://localhost:9090 | No |
| `GRAFANA_URL` | Grafana dashboard URL | http://localhost:3002 | No |
| `METRICS_ENABLED` | Enable metrics collection | true | No |
| `METRICS_INTERVAL` | Metrics collection interval | 30s | No |

#### Performance Optimization
| Variable | Description | Default | Required |
|----------|-------------|---------|----------|
| `CACHE_ENABLED` | Enable caching | true | No |
| `CACHE_TTL` | Cache TTL (seconds) | 3600 | No |
| `CACHE_MAX_SIZE` | Maximum cache size | 1GB | No |
| `COMPRESSION_ENABLED` | Enable compression | true | No |

### 9. Authentication and Authorization

#### Better Auth Configuration
| Variable | Description | Default | Required |
|----------|-------------|---------|----------|
| `BETTER_AUTH_SECRET` | Better Auth secret key | - | Yes |
| `BETTER_AUTH_TRUST_HOST` | Trust host setting | true | No |

#### OAuth Configuration (Optional)
| Variable | Description | Default | Required |
|----------|-------------|---------|----------|
| `GOOGLE_CLIENT_ID` | Google OAuth client ID | - | No |
| `GOOGLE_CLIENT_SECRET` | Google OAuth client secret | - | No |
| `GITHUB_CLIENT_ID` | GitHub OAuth client ID | - | No |
| `GITHUB_CLIENT_SECRET` | GitHub OAuth client secret | - | No |

### 10. Payment Processing (Polar.sh)

| Variable | Description | Default | Required |
|----------|-------------|---------|----------|
| `POLAR_ACCESS_TOKEN` | Polar.sh access token | - | Yes |
| `POLAR_WEBHOOK_SECRET` | Polar.sh webhook secret | - | Yes |
| `POLAR_ENVIRONMENT` | Polar.sh environment | sandbox | Yes |
| `PAYMENT_CURRENCY` | Payment currency | USD | No |
| `PAYMENT_TAX_ENABLED` | Enable tax calculation | false | No |

### 11. AI and External Services

#### Google AI
| Variable | Description | Default | Required |
|----------|-------------|---------|----------|
| `GOOGLE_GENERATIVE_AI_API_KEY` | Google AI API key | - | No |

#### Email Configuration (Optional)
| Variable | Description | Default | Required |
|----------|-------------|---------|----------|
| `SMTP_HOST` | SMTP server host | - | No |
| `SMTP_PORT` | SMTP server port | 587 | No |
| `SMTP_USER` | SMTP username | - | No |
| `SMTP_PASS` | SMTP password | - | No |
| `FROM_EMAIL` | From email address | - | No |

### 12. File Upload Configuration

| Variable | Description | Default | Required |
|----------|-------------|---------|----------|
| `MAX_FILE_SIZE` | Maximum file size (bytes) | 10485760 | No |
| `ALLOWED_FILE_TYPES` | Allowed file types | jpg,jpeg,png,pdf,doc,docx,xls,xlsx | No |
| `UPLOAD_PATH` | Upload directory path | /tmp/uploads | No |

### 13. Docker Configuration

#### Container Settings
| Variable | Description | Default | Required |
|----------|-------------|---------|----------|
| `DOCKER_NETWORK_NAME` | Docker network name | boilerplate-network | No |
| `DOCKER_SUBNET` | Docker network subnet | 172.20.0.0/16 | No |
| `DOCKER_GATEWAY` | Docker network gateway | 172.20.0.1 | No |

#### Resource Limits
| Variable | Description | Default | Required |
|----------|-------------|---------|----------|
| `MEMORY_LIMIT` | Memory limit | 2GB | No |
| `CPU_LIMIT` | CPU limit | 2 | No |
| `CONNECTION_LIMIT` | Connection limit | 200 | No |

### 14. Railway-Specific Configuration

#### Railway Environment
| Variable | Description | Default | Required |
|----------|-------------|---------|----------|
| `RAILWAY_PROJECT_ID` | Railway project ID | - | Yes |
| `RAILWAY_ENVIRONMENT_ID` | Railway environment ID | - | Yes |
| `RAILWAY_SERVICE_ID` | Railway service ID | - | Yes |

#### Managed Services
| Variable | Description | Default | Required |
|----------|-------------|---------|----------|
| `RAILWAY_DATABASE_URL` | Railway database URL | - | Yes |
| `RAILWAY_REDIS_URL` | Railway Redis URL | - | Yes |
| `RAILWAY_PROMETHEUS_URL` | Railway Prometheus URL | - | No |
| `RAILWAY_GRAFANA_URL` | Railway Grafana URL | - | No |

#### Scaling Configuration
| Variable | Description | Default | Required |
|----------|-------------|---------|----------|
| `AUTO_SCALING_ENABLED` | Enable auto-scaling | true | No |
| `MIN_INSTANCES` | Minimum instances | 2 | No |
| `MAX_INSTANCES` | Maximum instances | 10 | No |
| `TARGET_CPU_UTILIZATION` | Target CPU utilization (%) | 70 | No |
| `TARGET_MEMORY_UTILIZATION` | Target memory utilization (%) | 80 | No |

### 15. Alerting and Notifications

#### Alert Configuration
| Variable | Description | Default | Required |
|----------|-------------|---------|----------|
| `ALERT_ENABLED` | Enable alerting | true | No |
| `ALERT_EMAILS` | Alert email addresses | - | No |
| `ALERT_WEBHOOKS` | Alert webhook URLs | - | No |

#### Threshold Configuration
| Variable | Description | Default | Required |
|----------|-------------|---------|----------|
| `ALERT_THRESHOLD_CPU` | CPU alert threshold (%) | 80 | No |
| `ALERT_THRESHOLD_MEMORY` | Memory alert threshold (%) | 80 | No |
| `ALERT_THRESHOLD_DISK` | Disk alert threshold (%) | 85 | No |
| `ALERT_THRESHOLD_RESPONSE_TIME` | Response time threshold (ms) | 2000 | No |

### 16. Backup and Recovery

| Variable | Description | Default | Required |
|----------|-------------|---------|----------|
| `BACKUP_RETENTION_DAYS` | Backup retention (days) | 7 | No |
| `BACKUP_SCHEDULE` | Backup schedule (cron) | 0 2 * * * | No |
| `BACKUP_ENCRYPTION_KEY` | Backup encryption key | - | Yes |
| `RECOVERY_POINT_OBJECTIVE_MINUTES` | RPO (minutes) | 15 | No |
| `RECOVERY_TIME_OBJECTIVE_MINUTES` | RTO (minutes) | 60 | No |

### 17. Testing Configuration

| Variable | Description | Default | Required |
|----------|-------------|---------|----------|
| `TEST_ENABLED` | Enable test mode | false | No |
| `TEST_DATABASE_URL` | Test database URL | - | No |
| `TEST_REDIS_URL` | Test Redis URL | - | No |
| `TEST_TIMEOUT` | Test timeout (ms) | 30000 | No |
| `TEST_COVERAGE_THRESHOLD` | Coverage threshold (%) | 90 | No |

### 18. Development Configuration

| Variable | Description | Default | Required |
|----------|-------------|---------|----------|
| `DEVELOPMENT_OVERRIDE` | Development mode override | true | No |
| `DEV_TOOLS_ENABLED` | Enable development tools | true | No |
| `HOT_RELOAD_ENABLED` | Enable hot reload | true | No |
| `DEBUG_PROFILING_ENABLED` | Enable debug profiling | false | No |

## Environment-Specific Notes

### Development Environment
- Use localhost URLs and development settings
- Enable debug logging and hot reload
- Use local database and Redis instances
- Reduced resource allocation for faster startup

### Staging Environment
- Use staging domain and SSL certificates
- Enable monitoring but not production alerts
- Use staging database with limited data
- Some advanced features may be disabled

### Production Environment
- Use production domain with SSL enforcement
- Enable all security headers and monitoring
- Use managed services (Railway, AWS, etc.)
- Enable SOC2 compliance and audit logging

## Security Best Practices

1. **Never commit secrets** to version control
2. **Use Railway secrets** for production deployments
3. **Rotate secrets regularly**
4. **Monitor for security vulnerabilities**
5. **Enable audit logging** for compliance

## Performance Optimization

1. **Monitor resource utilization** regularly
2. **Scale horizontally** for high traffic
3. **Use connection pooling** for database
4. **Implement caching strategies**
5. **Optimize queries** for multi-tenancy

## Compliance Requirements

1. **SOC2 Type II** audit logging enabled
2. **Risk scoring** and compliance flags required
3. **Regular compliance audits** and reviews
4. **Data retention policies** enforced

## Troubleshooting

### Common Issues

1. **Database connection errors**: Check DATABASE_URL and network connectivity
2. **Redis connection errors**: Verify REDIS_URL and Redis service status
3. **Authentication errors**: Ensure BETTER_AUTH_SECRET is properly configured
4. **CORS errors**: Verify CORS_ORIGIN matches your frontend URL
5. **SSL errors**: Check SSL certificate configuration

### Debug Mode

Enable debug mode by setting:
```bash
DEBUG=true
LOG_LEVEL=debug
```

This will provide detailed logging for troubleshooting issues.

## Migration Guide

When upgrading from previous versions:

1. Compare your existing `.env` with `.env.example`
2. Add any new required variables
3. Update deprecated variables
4. Test configuration in development environment
5. Deploy to staging for validation
6. Roll out to production

## Support

For additional support or questions about environment configuration:

1. Check this documentation first
2. Review the example configuration files
3. Check the deployment documentation
4. Contact the development team

---

*Last updated: $(date)*
*Version: 1.0.0*