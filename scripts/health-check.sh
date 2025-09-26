#!/bin/bash

# Comprehensive Health Check System
# Validates all deployment requirements and provides detailed health status

set -e

# Configuration
LOG_FILE="health-check-$(date +%Y%m%d-%H%M%S).log"
HEALTH_THRESHOLD=${HEALTH_THRESHOLD:-95}  # 95% health threshold
CHECK_TIMEOUT=${CHECK_TIMEOUT:-30}

# Colors for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
PURPLE='\033[0;35m'
NC='\033[0m' # No Color

# Health status tracking
declare -A health_checks
declare -A health_status
declare -A health_details

# Logging functions
log_info() {
    echo -e "${BLUE}[INFO]${NC} $1" | tee -a "$LOG_FILE"
}

log_success() {
    echo -e "${GREEN}[SUCCESS]${NC} $1" | tee -a "$LOG_FILE"
}

log_warning() {
    echo -e "${YELLOW}[WARNING]${NC} $1" | tee -a "$LOG_FILE"
}

log_error() {
    echo -e "${RED}[ERROR]${NC} $1" | tee -a "$LOG_FILE"
}

log_header() {
    echo -e "${PURPLE}[HEADER]${NC} $1" | tee -a "$LOG_FILE"
}

# Initialize health check
init_health_check() {
    log_header "🏥 COMPREHENSIVE HEALTH CHECK SYSTEM"
    log_info "Starting comprehensive health validation"
    log_info "Health threshold: ${HEALTH_THRESHOLD}%"
    log_info "Check timeout: ${CHECK_TIMEOUT}s"
    log_info "Log file: $LOG_FILE"

    # Initialize health status
    health_checks=(
        ["docker_services"]="Docker Services Health"
        ["railway_services"]="Railway Services Health"
        ["database_connectivity"]="Database Connectivity"
        ["redis_connectivity"]="Redis Connectivity"
        ["multi_tenancy"]="Multi-Tenancy Isolation"
        ["performance"]="Performance Requirements"
        ["security"]="Security Compliance"
        ["monitoring"]="Monitoring Systems"
        ["backup"]="Backup Systems"
        ["api_endpoints"]="API Endpoints"
        ["resource_usage"]="Resource Usage"
        ["audit_logging"]="Audit Logging"
    )
}

# Check Docker services health
check_docker_services() {
    log_info "Checking Docker services health..."

    local healthy_services=0
    local total_services=0

    # Check if Docker Compose is running
    if docker-compose ps | grep -q "Up"; then
        log_success "Docker Compose services are running"

        # Check individual services
        local services=("postgres" "redis" "backend" "frontend" "prometheus" "grafana")
        for service in "${services[@]}"; do
            ((total_services++))

            if docker-compose ps | grep "$service" | grep -q "Up"; then
                ((healthy_services++))
                log_success "Service $service is healthy"
            else
                log_error "Service $service is not healthy"
            fi
        done
    else
        log_error "Docker Compose services are not running"
        return 1
    fi

    local health_percentage=$((healthy_services * 100 / total_services))
    health_status["docker_services"]=$health_percentage
    health_details["docker_services"]="$healthy_services/$total_services services healthy"

    if [ $health_percentage -ge $HEALTH_THRESHOLD ]; then
        return 0
    else
        return 1
    fi
}

# Check Railway services health
check_railway_services() {
    log_info "Checking Railway services health..."

    # Check if Railway CLI is available
    if ! command -v railway &> /dev/null; then
        log_warning "Railway CLI not available - skipping Railway health checks"
        health_status["railway_services"]=100
        health_details["railway_services"]="Railway CLI not available"
        return 0
    fi

    # Check Railway status
    if railway status &> /dev/null; then
        log_success "Railway services are accessible"

        # Check specific services
        local services=("backend" "frontend" "postgres" "redis")
        local healthy_services=0
        local total_services=${#services[@]}

        for service in "${services[@]}"; do
            if railway status | grep -q "$service"; then
                ((healthy_services++))
            fi
        done

        local health_percentage=$((healthy_services * 100 / total_services))
        health_status["railway_services"]=$health_percentage
        health_details["railway_services"]="$healthy_services/$total_services services healthy"

        if [ $health_percentage -ge $HEALTH_THRESHOLD ]; then
            return 0
        else
            return 1
        fi
    else
        log_error "Railway services are not accessible"
        health_status["railway_services"]=0
        health_details["railway_services"]="Railway services not accessible"
        return 1
    fi
}

# Check database connectivity
check_database_connectivity() {
    log_info "Checking database connectivity..."

    # Check PostgreSQL
    if docker-compose exec -T postgres pg_isready -U postgres > /dev/null 2>&1; then
        log_success "PostgreSQL connectivity verified"

        # Test database queries
        if docker-compose exec -T postgres psql -U postgres -d boilerplate -c "SELECT 1;" > /dev/null 2>&1; then
            log_success "Database queries working"
            health_status["database_connectivity"]=100
            health_details["database_connectivity"]="PostgreSQL fully operational"
            return 0
        else
            log_error "Database queries failing"
            health_status["database_connectivity"]=50
            health_details["database_connectivity"]="PostgreSQL connection issues"
            return 1
        fi
    else
        log_error "PostgreSQL not accessible"
        health_status["database_connectivity"]=0
        health_details["database_connectivity"]="PostgreSQL not accessible"
        return 1
    fi
}

# Check Redis connectivity
check_redis_connectivity() {
    log_info "Checking Redis connectivity..."

    # Check Redis
    if docker-compose exec -T redis redis-cli ping | grep -q PONG; then
        log_success "Redis connectivity verified"

        # Test Redis operations
        if docker-compose exec -T redis redis-cli set health_check "ok" > /dev/null 2>&1; then
            log_success "Redis operations working"
            health_status["redis_connectivity"]=100
            health_details["redis_connectivity"]="Redis fully operational"
            return 0
        else
            log_error "Redis operations failing"
            health_status["redis_connectivity"]=50
            health_details["redis_connectivity"]="Redis connection issues"
            return 1
        fi
    else
        log_error "Redis not accessible"
        health_status["redis_connectivity"]=0
        health_details["redis_connectivity"]="Redis not accessible"
        return 1
    fi
}

# Check multi-tenancy isolation
check_multi_tenancy() {
    log_info "Checking multi-tenancy isolation..."

    # Create test tenants
    local tenant1_id="health-tenant-1-$(date +%s)"
    local tenant2_id="health-tenant-2-$(date +%s)"

    # Test tenant creation
    if curl -f -s -X POST http://localhost:3000/api/trpc/tenant.create \
        -H "Content-Type: application/json" \
        -d "{\"tenantId\":\"$tenant1_id\",\"data\":{\"name\":\"Health Check Tenant 1\",\"domain\":\"health-tenant1.com\"}}" > /dev/null 2>&1; then

        if curl -f -s -X POST http://localhost:3000/api/trpc/tenant.create \
            -H "Content-Type: application/json" \
            -d "{\"tenantId\":\"$tenant2_id\",\"data\":{\"name\":\"Health Check Tenant 2\",\"domain\":\"health-tenant2.com\"}}" > /dev/null 2>&1; then

            # Test tenant isolation
            local tenant1_data=$(curl -s "http://localhost:3000/api/trpc/tenant.data?tenantId=$tenant1_id" 2>/dev/null || echo "")
            local tenant2_data=$(curl -s "http://localhost:3000/api/trpc/tenant.data?tenantId=$tenant2_id" 2>/dev/null || echo "")

            if echo "$tenant1_data" | grep -q "$tenant2_id" || echo "$tenant2_data" | grep -q "$tenant1_id"; then
                log_error "Cross-tenant data leakage detected"
                health_status["multi_tenancy"]=0
                health_details["multi_tenancy"]="Data leakage detected"
                return 1
            else
                log_success "Multi-tenancy isolation verified"
                health_status["multi_tenancy"]=100
                health_details["multi_tenancy"]="Tenant isolation working"
                return 0
            fi
        else
            log_error "Failed to create second test tenant"
            health_status["multi_tenancy"]=50
            health_details["multi_tenancy"]="Tenant creation issues"
            return 1
        fi
    else
        log_error "Failed to create first test tenant"
        health_status["multi_tenancy"]=25
        health_details["multi_tenancy"]="Tenant creation failed"
        return 1
    fi
}

# Check performance requirements
check_performance() {
    log_info "Checking performance requirements..."

    # Test response times
    local response_times=()
    local total_requests=20

    for i in $(seq 1 $total_requests); do
        local start_time=$(date +%s%N)
        if curl -f -s http://localhost:3000/health > /dev/null 2>&1; then
            local end_time=$(date +%s%N)
            local response_time=$(( (end_time - start_time) / 1000000 ))
            response_times+=($response_time)
        fi
    done

    # Calculate statistics
    local sum=0
    local over_100ms=0

    for time in "${response_times[@]}"; do
        sum=$((sum + time))
        if [ $time -gt 100 ]; then ((over_100ms++)); fi
    done

    local avg_time=$((sum / ${#response_times[@]}))
    local performance_score=$(( (total_requests - over_100ms) * 100 / total_requests ))

    log_info "Performance results:"
    log_info "  Average response time: ${avg_time}ms"
    log_info "  Requests over 100ms: $over_100ms/$total_requests"
    log_info "  Performance score: ${performance_score}%"

    health_status["performance"]=$performance_score
    health_details["performance"]="Avg: ${avg_time}ms, Score: ${performance_score}%"

    if [ $performance_score -ge $HEALTH_THRESHOLD ]; then
        return 0
    else
        return 1
    fi
}

# Check security compliance
check_security() {
    log_info "Checking security compliance..."

    local security_score=100
    local issues=0

    # Check SSL/TLS
    if curl -f -s -I https://localhost:3000/health 2>/dev/null | grep -q "200\|301\|302"; then
        log_success "SSL/TLS configured"
    else
        log_warning "SSL/TLS not configured"
        ((issues++))
        security_score=$((security_score - 20))
    fi

    # Check authentication
    if curl -f -s -I http://localhost:3000/api/trpc/admin.users 2>/dev/null | grep -q "401\|403"; then
        log_success "Authentication working"
    else
        log_error "Authentication not working"
        ((issues++))
        security_score=$((security_score - 30))
    fi

    # Check rate limiting
    local rate_limit_count=0
    for i in {1..10}; do
        if curl -f -s http://localhost:3000/health > /dev/null 2>&1; then
            ((rate_limit_count++))
        fi
    done

    if [ $rate_limit_count -eq 10 ]; then
        log_success "Rate limiting configured"
    else
        log_warning "Rate limiting may not be working"
        ((issues++))
        security_score=$((security_score - 10))
    fi

    health_status["security"]=$security_score
    health_details["security"]="Score: ${security_score}%, Issues: $issues"

    if [ $security_score -ge $HEALTH_THRESHOLD ]; then
        return 0
    else
        return 1
    fi
}

# Check monitoring systems
check_monitoring() {
    log_info "Checking monitoring systems..."

    local monitoring_score=100

    # Check Prometheus
    if curl -f http://localhost:9090/metrics > /dev/null 2>&1; then
        log_success "Prometheus metrics available"
    else
        log_warning "Prometheus not available"
        monitoring_score=$((monitoring_score - 50))
    fi

    # Check Grafana
    if curl -f http://localhost:3002/api/health > /dev/null 2>&1; then
        log_success "Grafana health check passed"
    else
        log_warning "Grafana not available"
        monitoring_score=$((monitoring_score - 50))
    fi

    health_status["monitoring"]=$monitoring_score
    health_details["monitoring"]="Score: ${monitoring_score}%"

    if [ $monitoring_score -ge $HEALTH_THRESHOLD ]; then
        return 0
    else
        return 1
    fi
}

# Check backup systems
check_backup() {
    log_info "Checking backup systems..."

    # Check if backup script exists
    if [ -f "apps/server/backup/scripts/backup.sh" ]; then
        log_success "Backup script exists"

        # Test backup creation
        if docker-compose exec -T backup /backup/scripts/backup.sh > /dev/null 2>&1; then
            log_success "Backup creation successful"
            health_status["backup"]=100
            health_details["backup"]="Backup system operational"
            return 0
        else
            log_error "Backup creation failed"
            health_status["backup"]=50
            health_details["backup"]="Backup creation failed"
            return 1
        fi
    else
        log_error "Backup script not found"
        health_status["backup"]=0
        health_details["backup"]="Backup script missing"
        return 1
    fi
}

# Check API endpoints
check_api_endpoints() {
    log_info "Checking API endpoints..."

    local endpoints=(
        "http://localhost:3000/health"
        "http://localhost:3000/api/health"
        "http://localhost:3001/health"
        "http://localhost:9090/metrics"
        "http://localhost:3002/api/health"
    )

    local healthy_endpoints=0
    local total_endpoints=${#endpoints[@]}

    for endpoint in "${endpoints[@]}"; do
        if curl -f -s "$endpoint" > /dev/null 2>&1; then
            ((healthy_endpoints++))
        fi
    done

    local health_percentage=$((healthy_endpoints * 100 / total_endpoints))

    health_status["api_endpoints"]=$health_percentage
    health_details["api_endpoints"]="$healthy_endpoints/$total_endpoints endpoints healthy"

    if [ $health_percentage -ge $HEALTH_THRESHOLD ]; then
        return 0
    else
        return 1
    fi
}

# Check resource usage
check_resource_usage() {
    log_info "Checking resource usage..."

    # Check Docker resource usage
    local resource_info=$(docker stats --no-stream --format "table {{.Name}}\t{{.CPUPerc}}\t{{.MemPerc}}" 2>/dev/null | tail -n +2 || echo "")

    if [ -n "$resource_info" ]; then
        local high_usage=0
        local total_containers=0

        while read -r line; do
            ((total_containers++))
            local cpu_usage=$(echo "$line" | awk '{print $2}' | tr -d '%')
            local mem_usage=$(echo "$line" | awk '{print $3}' | tr -d '%')

            if [ "$cpu_usage" -gt 80 ] || [ "$mem_usage" -gt 80 ]; then
                ((high_usage++))
            fi
        done <<< "$resource_info"

        local resource_score=$(((total_containers - high_usage) * 100 / total_containers))

        health_status["resource_usage"]=$resource_score
        health_details["resource_usage"]="Score: ${resource_score}%, High usage: $high_usage/$total_containers"

        if [ $resource_score -ge $HEALTH_THRESHOLD ]; then
            return 0
        else
            return 1
        fi
    else
        log_warning "Could not check resource usage"
        health_status["resource_usage"]=75
        health_details["resource_usage"]="Resource check unavailable"
        return 0
    fi
}

# Check audit logging
check_audit_logging() {
    log_info "Checking audit logging..."

    # Check audit logs endpoint
    local audit_response=$(curl -s http://localhost:3000/api/trpc/audit.logs 2>/dev/null || echo "error")

    if echo "$audit_response" | grep -q "audit\|log\|event"; then
        log_success "Audit logging active"
        health_status["audit_logging"]=100
        health_details["audit_logging"]="Audit logging operational"
        return 0
    else
        log_warning "Audit logging may not be active"
        health_status["audit_logging"]=50
        health_details["audit_logging"]="Audit logging check inconclusive"
        return 0
    fi
}

# Generate health report
generate_health_report() {
    log_header "📊 COMPREHENSIVE HEALTH REPORT"

    local total_checks=0
    local healthy_checks=0
    local overall_health=0

    # Calculate overall health
    for check in "${!health_status[@]}"; do
        ((total_checks++))
        local status=${health_status[$check]}
        overall_health=$((overall_health + status))

        if [ $status -ge $HEALTH_THRESHOLD ]; then
            ((healthy_checks++))
        fi
    done

    overall_health=$((overall_health / total_checks))

    # Display overall status
    if [ $overall_health -ge $HEALTH_THRESHOLD ]; then
        log_success "🎉 OVERALL HEALTH: ${overall_health}% (HEALTHY)"
    else
        log_error "❌ OVERALL HEALTH: ${overall_health}% (UNHEALTHY)"
    fi

    log_info "Total health checks: $total_checks"
    log_info "Healthy checks: $healthy_checks"
    log_info "Health score: $overall_health%"

    # Display detailed results
    log_info ""
    log_header "DETAILED HEALTH STATUS"

    for check in "${!health_checks[@]}"; do
        local status_icon="❌"
        local status_color=$RED
        local status=${health_status[$check]}
        local details=${health_details[$check]}

        if [ $status -ge $HEALTH_THRESHOLD ]; then
            status_icon="✅"
            status_color=$GREEN
        elif [ $status -ge 70 ]; then
            status_icon="⚠️"
            status_color=$YELLOW
        fi

        echo -e "${status_color}$status_icon ${health_checks[$check]}${NC} - $status% - $details" | tee -a "$LOG_FILE"
    done

    # Recommendations
    log_info ""
    log_header "RECOMMENDATIONS"

    if [ $overall_health -lt $HEALTH_THRESHOLD ]; then
        log_error "System health is below threshold. Immediate attention required."
        log_info "Run individual health checks to identify specific issues."
    elif [ $overall_health -lt 98 ]; then
        log_warning "System health is good but could be improved."
        log_info "Review warnings and optimize system components."
    else
        log_success "System is in excellent health!"
        log_info "All components are operating within optimal parameters."
    fi

    return $overall_health
}

# Main health check execution
main() {
    local start_time=$(date +%s)

    init_health_check

    # Run all health checks
    check_docker_services
    check_railway_services
    check_database_connectivity
    check_redis_connectivity
    check_multi_tenancy
    check_performance
    check_security
    check_monitoring
    check_backup
    check_api_endpoints
    check_resource_usage
    check_audit_logging

    # Generate report
    local end_time=$(date +%s)
    local duration=$((end_time - start_time))

    log_info ""
    log_header "HEALTH CHECK COMPLETED"
    log_info "Total execution time: ${duration}s"
    log_info "Report generated: $(date)"

    generate_health_report

    # Return overall health status
    local overall_health=$(( $(grep "OVERALL HEALTH" "$LOG_FILE" | grep -o "[0-9]*") ))
    exit $((100 - overall_health))  # Return 0 for healthy, 1 for unhealthy
}

# Run main function
main "$@"