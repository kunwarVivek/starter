# 🔧 Deployment Troubleshooting Guide

## B2B SaaS Boilerplate - Common Issues and Solutions

This comprehensive guide covers common deployment issues, troubleshooting procedures, and solutions for the B2B SaaS application across all environments (development, staging, production).

## 📋 Table of Contents

1. [Overview](#overview)
2. [Quick Diagnosis](#quick-diagnosis)
3. [Docker Compose Issues](#docker-compose-issues)
4. [Railway Deployment Issues](#railway-deployment-issues)
5. [Database Issues](#database-issues)
6. [Performance Issues](#performance-issues)
7. [Security Issues](#security-issues)
8. [Multi-Tenancy Issues](#multi-tenancy-issues)
9. [Monitoring Issues](#monitoring-issues)
10. [Emergency Procedures](#emergency-procedures)

## 🎯 Overview

This troubleshooting guide covers:

- **Systematic diagnosis** procedures for all environments
- **Common deployment failures** and their solutions
- **Performance degradation** identification and fixes
- **Security incident** response procedures
- **Emergency recovery** steps for critical issues

## 🚨 Quick Diagnosis

### 1. Check Service Status

```bash
# Docker Compose
./scripts/deploy.sh development status
docker-compose ps

# Railway
railway status
railway service list
```

### 2. Check Logs

```bash
# Docker Compose
./scripts/deploy.sh development logs
docker-compose logs -f backend
docker-compose logs -f postgres

# Railway
railway logs
railway logs --service backend
```

### 3. Run Health Checks

```bash
# Application health
curl http://localhost:3000/api/health
curl http://localhost:3001/health

# Database connectivity
docker-compose exec postgres pg_isready -U postgres

# Redis connectivity
docker-compose exec redis redis-cli ping
```

### 4. Check Resource Usage

```bash
# Docker resource usage
docker stats

# System resources
free -h
df -h
top -n 1
```

## 🐳 Docker Compose Issues

### Issue 1: Services Fail to Start

**Symptoms:**
- Services stuck in "starting" state
- Exit codes in logs
- Port conflicts

**Diagnosis:**
```bash
# Check detailed logs
docker-compose logs -f <service-name>

# Check service status
docker-compose ps -a

# Check port conflicts
lsof -i :3000
lsof -i :3001
```

**Solutions:**
```bash
# Remove orphaned containers
docker-compose down --remove-orphans

# Clean up volumes (WARNING: Destroys data)
docker-compose down -v

# Restart specific service
docker-compose restart backend

# Force rebuild
docker-compose build --no-cache backend
docker-compose up -d backend
```

### Issue 2: Database Connection Issues

**Symptoms:**
- Backend fails to connect to database
- PgBouncer connection errors
- Database timeout errors

**Diagnosis:**
```bash
# Check database logs
docker-compose logs postgres

# Test database connectivity
docker-compose exec postgres pg_isready -U postgres

# Check PgBouncer logs
docker-compose logs pgbouncer

# Test PgBouncer connectivity
docker-compose exec pgbouncer pg_isready -h localhost -p 6432 -U postgres
```

**Solutions:**
```bash
# Restart database services
docker-compose restart postgres pgbouncer

# Reset database (WARNING: Destroys data)
docker-compose down -v
docker-compose up -d postgres
npm run db:migrate

# Check database configuration
docker-compose exec postgres psql -c "SHOW max_connections;"
docker-compose exec postgres psql -c "SHOW shared_buffers;"
```

### Issue 3: Performance Issues

**Symptoms:**
- Slow API responses
- High CPU/memory usage
- Database query timeouts

**Diagnosis:**
```bash
# Check resource usage
docker stats

# Check slow queries
docker-compose logs postgres | grep "duration"

# Check database performance
docker-compose exec postgres psql -c "
SELECT * FROM pg_stat_statements
ORDER BY mean_time DESC
LIMIT 10;
"

# Check cache hit rates
docker-compose exec redis redis-cli INFO stats
```

**Solutions:**
```bash
# Scale services
docker-compose up -d --scale backend=3

# Optimize database
docker-compose exec postgres vacuumdb -U postgres --analyze boilerplate

# Clear Redis cache
docker-compose exec redis redis-cli FLUSHALL

# Restart services
docker-compose restart backend postgres redis
```

### Issue 4: Memory Issues

**Symptoms:**
- Out of memory errors
- Services being killed
- Slow performance

**Diagnosis:**
```bash
# Check memory usage
docker stats

# Check system memory
free -h

# Check Docker memory limits
docker system df -v

# Check for memory leaks
docker-compose logs backend | grep "memory"
```

**Solutions:**
```bash
# Increase memory limits
# Edit docker-compose files
# Restart services after changes

# Clean up Docker resources
docker system prune -a --volumes

# Restart Docker daemon
sudo systemctl restart docker

# Check for memory-intensive processes
docker stats --no-stream | sort -k 4 -r
```

## 🚂 Railway Deployment Issues

### Issue 1: Deployment Failures

**Symptoms:**
- Build failures
- Deployment timeouts
- Service startup errors

**Diagnosis:**
```bash
# Check deployment logs
railway logs --deployment <deployment-id>

# Check build logs
railway logs --build

# Check service status
railway status
```

**Solutions:**
```bash
# Retry deployment
railway up

# Force rebuild
railway up --force-build

# Check environment variables
railway secrets

# Validate configuration
railway service validate
```

### Issue 2: Database Connection Issues

**Symptoms:**
- Database connection timeouts
- Connection pool exhaustion
- Query failures

**Diagnosis:**
```bash
# Check database connectivity
railway run --service backend "npm run db:studio"

# Check database URL
railway secrets | grep DATABASE_URL

# Check database logs
railway logs --service postgres
```

**Solutions:**
```bash
# Restart database service
railway service restart postgres

# Check database configuration
railway run --service postgres "psql -c 'SHOW max_connections;'"

# Reset database connection
railway service update postgres --restart
```

### Issue 3: Performance Issues

**Symptoms:**
- Slow response times
- High latency
- Resource exhaustion

**Diagnosis:**
```bash
# Check service metrics
railway service metrics backend

# Check response times
railway run --service backend "curl -w '@curl-format.txt' -s -o /dev/null http://localhost:3000/api/health"

# Check database performance
railway run --service backend "npx prisma db execute \"SELECT * FROM pg_stat_statements ORDER BY mean_time DESC LIMIT 10;\""
```

**Solutions:**
```bash
# Scale service resources
railway service scale backend --cpu 2 --memory 2GB

# Enable performance monitoring
railway service update backend --enable-monitoring

# Restart service
railway service restart backend
```

## 🗄️ Database Issues

### Issue 1: Connection Pool Exhaustion

**Symptoms:**
- "Too many connections" errors
- Database connection timeouts
- Application slowdown

**Diagnosis:**
```bash
# Check active connections
docker-compose exec postgres psql -c "SELECT count(*) FROM pg_stat_activity;"

# Check connection limits
docker-compose exec postgres psql -c "SHOW max_connections;"

# Check PgBouncer stats
docker-compose exec pgbouncer psql -c "SHOW STATS;"
```

**Solutions:**
```bash
# Increase connection limits
# Edit docker-compose files
# Restart services

# Optimize connection pooling
# Adjust PGBOUNCER_DEFAULT_POOL_SIZE

# Kill idle connections
docker-compose exec postgres psql -c "
SELECT pg_terminate_backend(pid)
FROM pg_stat_activity
WHERE state = 'idle' AND state_change < now() - interval '1 hour';
"
```

### Issue 2: Slow Queries

**Symptoms:**
- High response times
- Database CPU usage
- Query timeouts

**Diagnosis:**
```bash
# Identify slow queries
docker-compose exec postgres psql -c "
SELECT query, mean_time, calls, total_time
FROM pg_stat_statements
ORDER BY mean_time DESC
LIMIT 10;
"

# Check query plans
docker-compose exec postgres psql -c "EXPLAIN ANALYZE <slow-query>;"

# Check missing indexes
docker-compose exec postgres psql -c "
SELECT schemaname, tablename, indexname
FROM pg_indexes
WHERE schemaname = 'public';
"
```

**Solutions:**
```bash
# Add missing indexes
docker-compose exec postgres psql -c "
CREATE INDEX CONCURRENTLY idx_users_organization_id
ON users(organization_id);
"

# Optimize query
# Review and optimize slow queries

# Update statistics
docker-compose exec postgres psql -c "ANALYZE;"
```

### Issue 3: Data Corruption

**Symptoms:**
- Inconsistent data
- Constraint violations
- Application errors

**Diagnosis:**
```bash
# Check data integrity
docker-compose exec postgres psql -c "
SELECT COUNT(*) FROM users WHERE organization_id IS NULL;
"

# Check foreign key constraints
docker-compose exec postgres psql -c "
SELECT conname, conrelid::regclass, confrelid::regclass
FROM pg_constraint
WHERE contype = 'f';
"

# Check for orphaned records
docker-compose exec postgres psql -c "
SELECT COUNT(*) FROM users u
LEFT JOIN organizations o ON u.organization_id = o.id
WHERE o.id IS NULL;
"
```

**Solutions:**
```bash
# Fix orphaned records
docker-compose exec postgres psql -c "
DELETE FROM users
WHERE organization_id NOT IN (SELECT id FROM organizations);
"

# Restore from backup
./scripts/restore.sh backup-file.sql.gz

# Validate data integrity
docker-compose exec postgres psql -c "
SELECT 'users' as table_name, COUNT(*) as count FROM users
UNION ALL
SELECT 'organizations', COUNT(*) FROM organizations;
"
```

## ⚡ Performance Issues

### Issue 1: High CPU Usage

**Symptoms:**
- Slow response times
- High system load
- Service timeouts

**Diagnosis:**
```bash
# Check CPU usage
docker stats

# Check top processes
top -n 1

# Check database CPU usage
docker-compose exec postgres psql -c "
SELECT datname, usename, client_addr, state, now() - query_start as duration
FROM pg_stat_activity
WHERE state = 'active'
ORDER BY duration DESC;
"
```

**Solutions:**
```bash
# Scale CPU resources
docker-compose up -d --scale backend=3

# Optimize database queries
# Review and optimize slow queries

# Restart services
docker-compose restart backend postgres
```

### Issue 2: High Memory Usage

**Symptoms:**
- Out of memory errors
- Services being killed
- Performance degradation

**Diagnosis:**
```bash
# Check memory usage
free -h

# Check Docker memory
docker stats

# Check for memory leaks
docker-compose logs backend | grep "memory"
```

**Solutions:**
```bash
# Increase memory limits
# Edit docker-compose files

# Restart services
docker-compose restart backend

# Clean up memory
docker-compose exec redis redis-cli FLUSHALL
```

### Issue 3: Network Issues

**Symptoms:**
- Connection timeouts
- Intermittent failures
- High latency

**Diagnosis:**
```bash
# Test network connectivity
docker-compose exec backend curl http://postgres:5432

# Check network configuration
docker network ls
docker network inspect boilerplate-network

# Test DNS resolution
docker-compose exec backend nslookup google.com
```

**Solutions:**
```bash
# Restart network
docker-compose down
docker-compose up -d

# Check firewall settings
ufw status

# Test external connectivity
curl -I https://google.com
```

## 🔒 Security Issues

### Issue 1: SSL Certificate Issues

**Symptoms:**
- HTTPS connection failures
- Certificate errors
- Security warnings

**Diagnosis:**
```bash
# Check certificate validity
openssl x509 -in nginx/ssl/cert.pem -text -noout

# Test SSL connection
curl -I https://yourdomain.com

# Check certificate chain
openssl s_client -connect yourdomain.com:443 -servername yourdomain.com
```

**Solutions:**
```bash
# Renew SSL certificate
openssl req -x509 -nodes -days 365 -newkey rsa:2048 \
  -keyout nginx/ssl/key.pem \
  -out nginx/ssl/cert.pem

# Restart nginx
docker-compose restart nginx

# Check certificate installation
ls -la nginx/ssl/
```

### Issue 2: Authentication Issues

**Symptoms:**
- Login failures
- Token validation errors
- Session issues

**Diagnosis:**
```bash
# Check authentication logs
docker-compose logs backend | grep "auth"

# Test authentication endpoint
curl -X POST http://localhost:3000/api/auth/login \
  -H "Content-Type: application/json" \
  -d '{"email":"test@example.com","password":"password"}'

# Check session configuration
docker-compose exec backend env | grep SESSION
```

**Solutions:**
```bash
# Reset authentication
docker-compose restart backend

# Check authentication configuration
# Review environment variables

# Clear sessions
docker-compose exec redis redis-cli FLUSHALL
```

### Issue 3: Rate Limiting Issues

**Symptoms:**
- API calls being blocked
- 429 errors
- Performance issues

**Diagnosis:**
```bash
# Check rate limiting logs
docker-compose logs backend | grep "rate"

# Test rate limiting
for i in {1..100}; do
  curl http://localhost:3000/api/health &
done

# Check Redis rate limiting data
docker-compose exec redis redis-cli KEYS "rate:*"
```

**Solutions:**
```bash
# Adjust rate limits
# Edit environment variables

# Clear rate limiting data
docker-compose exec redis redis-cli DEL "rate:limit:ip"

# Restart services
docker-compose restart backend
```

## 🏢 Multi-Tenancy Issues

### Issue 1: Tenant Isolation Problems

**Symptoms:**
- Cross-tenant data leakage
- Incorrect tenant data
- Tenant-specific failures

**Diagnosis:**
```bash
# Check tenant isolation
curl -H "X-Tenant-ID: tenant-1" http://localhost:3000/api/users
curl -H "X-Tenant-ID: tenant-2" http://localhost:3000/api/users

# Check database queries
docker-compose logs postgres | grep "organization_id"

# Validate tenant data
docker-compose exec postgres psql -c "
SELECT organization_id, COUNT(*) as user_count
FROM users
GROUP BY organization_id
ORDER BY user_count DESC;
"
```

**Solutions:**
```bash
# Fix tenant isolation
# Review and fix database queries

# Add organization_id filters
# Update all database queries

# Validate tenant isolation
# Run tenant isolation tests
```

### Issue 2: Tenant Performance Issues

**Symptoms:**
- Slow tenant-specific queries
- Tenant resource contention
- Uneven performance across tenants

**Diagnosis:**
```bash
# Check tenant-specific performance
docker-compose exec postgres psql -c "
SELECT organization_id, avg(mean_time) as avg_time, count(*) as query_count
FROM pg_stat_statements
WHERE organization_id IS NOT NULL
GROUP BY organization_id
ORDER BY avg_time DESC;
"

# Check tenant resource usage
docker-compose exec postgres psql -c "
SELECT organization_id, COUNT(*) as connections
FROM pg_stat_activity
WHERE organization_id IS NOT NULL
GROUP BY organization_id;
"
```

**Solutions:**
```bash
# Optimize tenant queries
# Add tenant-specific indexes

# Balance tenant resources
# Implement tenant resource limits

# Monitor tenant performance
# Set up tenant-specific monitoring
```

## 📊 Monitoring Issues

### Issue 1: Monitoring Service Failures

**Symptoms:**
- Grafana dashboards not loading
- Prometheus not collecting metrics
- Alerting not working

**Diagnosis:**
```bash
# Check monitoring services
docker-compose ps | grep -E "(prometheus|grafana)"

# Check Prometheus targets
curl http://localhost:9090/api/v1/targets

# Check Grafana logs
docker-compose logs grafana
```

**Solutions:**
```bash
# Restart monitoring services
docker-compose restart prometheus grafana

# Reload Prometheus configuration
curl -X POST http://localhost:9090/-/reload

# Check Grafana configuration
docker-compose exec grafana grafana-cli admin reset-admin-password admin
```

### Issue 2: Missing Metrics

**Symptoms:**
- Empty dashboards
- No metrics data
- Monitoring gaps

**Diagnosis:**
```bash
# Check metrics endpoint
curl http://localhost:3000/metrics

# Check Prometheus scraping
curl http://localhost:9090/metrics

# Check service discovery
docker-compose exec prometheus cat /etc/prometheus/prometheus.yml
```

**Solutions:**
```bash
# Restart metrics collection
docker-compose restart backend prometheus

# Check metrics configuration
# Review prometheus.yml

# Test metrics endpoint
curl -H "Accept: application/json" http://localhost:3000/metrics
```

## 🚨 Emergency Procedures

### 1. Service Outage

```bash
# Quick diagnosis
./scripts/deploy.sh production status
./scripts/deploy.sh production logs

# Emergency restart
docker-compose restart backend postgres

# Check health
curl https://yourdomain.com/api/health

# Scale if needed
docker-compose up -d --scale backend=5
```

### 2. Database Emergency

```bash
# Check database status
docker-compose exec postgres pg_isready -U postgres

# Emergency backup
docker-compose exec postgres pg_dump -U postgres boilerplate > emergency-backup.sql

# Restore from backup
./scripts/restore.sh backup-file.sql.gz

# Emergency restart
docker-compose restart postgres pgbouncer
```

### 3. Security Incident

```bash
# Isolate affected services
docker-compose stop backend

# Check security logs
docker-compose logs backend | grep "security"

# Block malicious IPs
# Add to firewall rules

# Notify team
# Follow incident response procedure
```

### 4. Performance Emergency

```bash
# Scale resources
docker-compose up -d --scale backend=10

# Check resource usage
docker stats

# Optimize database
docker-compose exec postgres vacuumdb -U postgres --analyze boilerplate

# Clear caches
docker-compose exec redis redis-cli FLUSHALL
```

## 📞 Getting Help

### Emergency Contacts

- **Infrastructure**: infrastructure@company.com
- **Security**: security@company.com
- **Development**: dev-team@company.com
- **On-call**: oncall@company.com

### Support Resources

1. **Documentation**: See this troubleshooting guide
2. **GitHub Issues**: Search existing issues
3. **Team Chat**: Ask in #deployment channel
4. **Runbooks**: Check operational runbooks
5. **Monitoring**: Review Grafana dashboards

---

## 🎯 Troubleshooting Summary

✅ **Systematic diagnosis** procedures for all environments
✅ **Common deployment failures** and their solutions
✅ **Performance degradation** identification and fixes
✅ **Security incident** response procedures
✅ **Emergency recovery** steps for critical issues
✅ **Multi-tenancy** specific troubleshooting
✅ **Monitoring and alerting** issue resolution
✅ **Step-by-step solutions** for each issue type

---

**Happy Troubleshooting! 🔧✨**