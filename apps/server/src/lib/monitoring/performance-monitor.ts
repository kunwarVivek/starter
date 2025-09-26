import { PrismaClient } from "../../prisma/generated/client";
import { AuditMiddleware } from "../audit-middleware";

export interface PerformanceMetric {
  id: string;
  name: string;
  value: number;
  unit: string;
  timestamp: Date;
  organizationId?: string;
  tenantId?: string;
  endpoint?: string;
  method?: string;
  userId?: string;
  sessionId?: string;
  metadata?: Record<string, any>;
}

export interface APMData {
  responseTime: number;
  throughput: number;
  errorRate: number;
  memoryUsage: number;
  cpuUsage: number;
  databaseConnections: number;
  cacheHitRate: number;
  activeUsers: number;
  queueSize: number;
}

export interface TenantIsolationMetrics {
  organizationId: string;
  queryIsolationScore: number;
  dataAccessPatterns: Record<string, number>;
  crossTenantRiskScore: number;
  resourceQuotaUtilization: Record<string, number>;
  performanceBaseline: {
    avgResponseTime: number;
    p95ResponseTime: number;
    throughput: number;
    errorRate: number;
  };
}

export class PerformanceMonitor {
  private prisma: PrismaClient;
  private auditMiddleware: AuditMiddleware;
  private metricsBuffer: PerformanceMetric[] = [];
  private readonly bufferSize = 100;
  private readonly flushInterval = 5000; // 5 seconds

  constructor(prisma: PrismaClient) {
    this.prisma = prisma;
    this.auditMiddleware = new AuditMiddleware(prisma);
    this.startPeriodicFlush();
  }

  /**
   * Record Application Performance Metrics
   */
  async recordAPMMetrics(data: APMData, context?: any): Promise<void> {
    const metrics: PerformanceMetric[] = [
      {
        id: crypto.randomUUID(),
        name: "response_time",
        value: data.responseTime,
        unit: "ms",
        timestamp: new Date(),
        organizationId: context?.organizationId,
        metadata: { endpoint: context?.endpoint, method: context?.method }
      },
      {
        id: crypto.randomUUID(),
        name: "throughput",
        value: data.throughput,
        unit: "requests/min",
        timestamp: new Date(),
        organizationId: context?.organizationId,
        metadata: { endpoint: context?.endpoint }
      },
      {
        id: crypto.randomUUID(),
        name: "error_rate",
        value: data.errorRate,
        unit: "percentage",
        timestamp: new Date(),
        organizationId: context?.organizationId,
        metadata: { endpoint: context?.endpoint }
      },
      {
        id: crypto.randomUUID(),
        name: "memory_usage",
        value: data.memoryUsage,
        unit: "percentage",
        timestamp: new Date(),
        organizationId: context?.organizationId,
        metadata: { server: context?.server }
      },
      {
        id: crypto.randomUUID(),
        name: "cpu_usage",
        value: data.cpuUsage,
        unit: "percentage",
        timestamp: new Date(),
        organizationId: context?.organizationId,
        metadata: { server: context?.server }
      },
      {
        id: crypto.randomUUID(),
        name: "database_connections",
        value: data.databaseConnections,
        unit: "count",
        timestamp: new Date(),
        organizationId: context?.organizationId,
        metadata: { pool: context?.pool }
      },
      {
        id: crypto.randomUUID(),
        name: "cache_hit_rate",
        value: data.cacheHitRate,
        unit: "percentage",
        timestamp: new Date(),
        organizationId: context?.organizationId,
        metadata: { cache: context?.cache }
      },
      {
        id: crypto.randomUUID(),
        name: "active_users",
        value: data.activeUsers,
        unit: "count",
        timestamp: new Date(),
        organizationId: context?.organizationId,
        metadata: { session: context?.session }
      },
      {
        id: crypto.randomUUID(),
        name: "queue_size",
        value: data.queueSize,
        unit: "count",
        timestamp: new Date(),
        organizationId: context?.organizationId,
        metadata: { queue: context?.queue }
      }
    ];

    this.bufferMetrics(metrics);
    await this.checkPerformanceThresholds(data, context);
  }

  /**
   * Record Tenant-Specific Performance Metrics
   */
  async recordTenantMetrics(
    organizationId: string,
    metrics: Record<string, number>,
    context?: any
  ): Promise<void> {
    const tenantMetrics: PerformanceMetric[] = Object.entries(metrics).map(
      ([name, value]) => ({
        id: crypto.randomUUID(),
        name: `tenant_${name}`,
        value,
        unit: this.getUnitForMetric(name),
        timestamp: new Date(),
        organizationId,
        metadata: { context }
      })
    );

    this.bufferMetrics(tenantMetrics);
  }

  /**
   * Monitor Tenant Isolation and Data Segregation
   */
  async monitorTenantIsolation(): Promise<TenantIsolationMetrics[]> {
    const organizations = await this.prisma.organization.findMany({
      where: { isActive: true },
      select: {
        id: true,
        name: true,
        _count: {
          select: {
            auditLogs: true,
            usageMetrics: true,
            users: true
          }
        }
      }
    });

    const isolationMetrics: TenantIsolationMetrics[] = [];

    for (const org of organizations) {
      // Analyze query patterns for isolation compliance
      const auditLogs = await this.prisma.auditLog.findMany({
        where: {
          organizationId: org.id,
          timestamp: {
            gte: new Date(Date.now() - 24 * 60 * 60 * 1000) // Last 24 hours
          }
        },
        select: {
          resourceType: true,
          action: true,
          details: true
        }
      });

      // Calculate isolation score based on query patterns
      const queryIsolationScore = this.calculateIsolationScore(auditLogs);
      const dataAccessPatterns = this.analyzeDataAccessPatterns(auditLogs);
      const crossTenantRiskScore = this.calculateCrossTenantRisk(auditLogs);
      const resourceQuotaUtilization = await this.calculateResourceQuotaUtilization(org.id);
      const performanceBaseline = await this.getTenantPerformanceBaseline(org.id);

      isolationMetrics.push({
        organizationId: org.id,
        queryIsolationScore,
        dataAccessPatterns,
        crossTenantRiskScore,
        resourceQuotaUtilization,
        performanceBaseline
      });

      // Alert if isolation breach detected
      if (crossTenantRiskScore > 0.7) {
        await this.auditMiddleware.logSecurityEvent(
          {
            organizationId: org.id,
            userId: "system",
            ipAddress: "127.0.0.1"
          },
          "TENANT_ISOLATION_BREACH",
          `Potential tenant isolation breach detected for organization ${org.name}`,
          "WARNING",
          {
            riskScore: crossTenantRiskScore,
            isolationScore: queryIsolationScore,
            organizationId: org.id
          }
        );
      }
    }

    return isolationMetrics;
  }

  /**
   * Monitor Infrastructure Health
   */
  async monitorInfrastructureHealth(): Promise<any> {
    // This would integrate with infrastructure monitoring tools
    // For now, we'll simulate infrastructure metrics
    const infrastructureMetrics = {
      servers: {
        total: 5,
        healthy: 5,
        cpuUsage: 45,
        memoryUsage: 62,
        diskUsage: 58
      },
      databases: {
        connections: 150,
        activeQueries: 25,
        slowQueries: 2,
        connectionPoolUtilization: 75
      },
      cache: {
        hitRate: 94,
        memoryUsage: 68,
        evictions: 120,
        keys: 15420
      },
      network: {
        latency: 12,
        throughput: 850,
        errorRate: 0.02,
        activeConnections: 340
      }
    };

    // Store infrastructure metrics
    await this.recordInfrastructureMetrics(infrastructureMetrics);

    return infrastructureMetrics;
  }

  /**
   * Check Performance Thresholds and Alert
   */
  private async checkPerformanceThresholds(data: APMData, context?: any): Promise<void> {
    const alerts: string[] = [];

    // Response time thresholds
    if (data.responseTime > 200) {
      alerts.push(`High response time: ${data.responseTime}ms`);
    }

    // Error rate thresholds
    if (data.errorRate > 5) {
      alerts.push(`High error rate: ${data.errorRate}%`);
    }

    // Memory usage thresholds
    if (data.memoryUsage > 85) {
      alerts.push(`High memory usage: ${data.memoryUsage}%`);
    }

    // CPU usage thresholds
    if (data.cpuUsage > 80) {
      alerts.push(`High CPU usage: ${data.cpuUsage}%`);
    }

    // Database connection thresholds
    if (data.databaseConnections > 90) {
      alerts.push(`High database connections: ${data.databaseConnections}`);
    }

    // Cache hit rate thresholds
    if (data.cacheHitRate < 80) {
      alerts.push(`Low cache hit rate: ${data.cacheHitRate}%`);
    }

    if (alerts.length > 0) {
      await this.auditMiddleware.logSystemEvent(
        {
          organizationId: context?.organizationId,
          userId: "system",
          ipAddress: "127.0.0.1"
        },
        "PERFORMANCE_THRESHOLD_EXCEEDED",
        `Performance thresholds exceeded: ${alerts.join(", ")}`,
        "WARNING",
        {
          metrics: data,
          alerts,
          context
        }
      );
    }
  }

  /**
   * Buffer metrics for batch processing
   */
  private bufferMetrics(metrics: PerformanceMetric[]): void {
    this.metricsBuffer.push(...metrics);

    if (this.metricsBuffer.length >= this.bufferSize) {
      this.flushMetrics();
    }
  }

  /**
   * Flush buffered metrics to database
   */
  private async flushMetrics(): Promise<void> {
    if (this.metricsBuffer.length === 0) return;

    const metricsToFlush = [...this.metricsBuffer];
    this.metricsBuffer = [];

    try {
      await this.prisma.usageMetrics.createMany({
        data: metricsToFlush.map(metric => ({
          organizationId: metric.organizationId,
          feature: metric.name,
          value: metric.value,
          unit: metric.unit,
          period: "realtime",
          periodStart: metric.timestamp,
          periodEnd: metric.timestamp,
          metadata: metric.metadata || {},
          recordedAt: metric.timestamp
        }))
      });
    } catch (error) {
      console.error("Failed to flush performance metrics:", error);
      // Re-buffer failed metrics
      this.metricsBuffer.unshift(...metricsToFlush);
    }
  }

  /**
   * Start periodic flush of buffered metrics
   */
  private startPeriodicFlush(): void {
    setInterval(() => {
      this.flushMetrics();
    }, this.flushInterval);
  }

  /**
   * Calculate tenant isolation score
   */
  private calculateIsolationScore(auditLogs: any[]): number {
    if (auditLogs.length === 0) return 100;

    // Check for proper organizationId filtering
    const queriesWithoutOrgFilter = auditLogs.filter(log =>
      log.resourceType === "DATABASE_QUERY" &&
      !log.details?.organizationId
    ).length;

    const totalQueries = auditLogs.length;
    const isolationCompliance = (totalQueries - queriesWithoutOrgFilter) / totalQueries;

    return Math.round(isolationCompliance * 100);
  }

  /**
   * Analyze data access patterns
   */
  private analyzeDataAccessPatterns(auditLogs: any[]): Record<string, number> {
    const patterns: Record<string, number> = {};

    auditLogs.forEach(log => {
      const pattern = `${log.resourceType}:${log.action}`;
      patterns[pattern] = (patterns[pattern] || 0) + 1;
    });

    return patterns;
  }

  /**
   * Calculate cross-tenant risk score
   */
  private calculateCrossTenantRisk(auditLogs: any[]): number {
    // Analyze for potential cross-tenant data access
    const suspiciousPatterns = auditLogs.filter(log =>
      log.resourceType === "USER_DATA" &&
      log.action === "ACCESS" &&
      !log.details?.authorized
    );

    return suspiciousPatterns.length / Math.max(auditLogs.length, 1);
  }

  /**
   * Calculate resource quota utilization
   */
  private async calculateResourceQuotaUtilization(organizationId: string): Promise<Record<string, number>> {
    const quota = await this.prisma.organizationQuota.findUnique({
      where: { organizationId }
    });

    if (!quota) return {};

    const usage = await this.prisma.usageMetrics.aggregate({
      where: {
        organizationId,
        recordedAt: {
          gte: new Date(Date.now() - 30 * 24 * 60 * 60 * 1000) // Last 30 days
        }
      },
      _sum: {
        value: true
      }
    });

    const totalUsage = usage._sum.value || 0;

    return {
      apiCalls: Math.min((totalUsage / quota.maxApiCalls) * 100, 100),
      storage: Math.min((totalUsage / quota.maxStorage) * 100, 100),
      users: Math.min((quota.currentUsers / quota.maxUsers) * 100, 100),
      teams: Math.min((quota.currentTeams / quota.maxTeams) * 100, 100)
    };
  }

  /**
   * Get tenant performance baseline
   */
  private async getTenantPerformanceBaseline(organizationId: string): Promise<any> {
    const metrics = await this.prisma.usageMetrics.findMany({
      where: {
        organizationId,
        feature: { in: ["response_time", "throughput", "error_rate"] },
        recordedAt: {
          gte: new Date(Date.now() - 7 * 24 * 60 * 60 * 1000) // Last 7 days
        }
      }
    });

    const responseTimes = metrics.filter(m => m.feature === "response_time").map(m => m.value);
    const throughputs = metrics.filter(m => m.feature === "throughput").map(m => m.value);
    const errorRates = metrics.filter(m => m.feature === "error_rate").map(m => m.value);

    return {
      avgResponseTime: responseTimes.reduce((sum, val) => sum + val, 0) / responseTimes.length || 0,
      p95ResponseTime: this.calculatePercentile(responseTimes, 95),
      throughput: throughputs.reduce((sum, val) => sum + val, 0) / throughputs.length || 0,
      errorRate: errorRates.reduce((sum, val) => sum + val, 0) / errorRates.length || 0
    };
  }

  /**
   * Record infrastructure metrics
   */
  private async recordInfrastructureMetrics(metrics: any): Promise<void> {
    const infrastructureMetrics: PerformanceMetric[] = [
      {
        id: crypto.randomUUID(),
        name: "server_cpu_usage",
        value: metrics.servers.cpuUsage,
        unit: "percentage",
        timestamp: new Date(),
        metadata: { component: "servers" }
      },
      {
        id: crypto.randomUUID(),
        name: "server_memory_usage",
        value: metrics.servers.memoryUsage,
        unit: "percentage",
        timestamp: new Date(),
        metadata: { component: "servers" }
      },
      {
        id: crypto.randomUUID(),
        name: "database_connections",
        value: metrics.databases.connections,
        unit: "count",
        timestamp: new Date(),
        metadata: { component: "database" }
      },
      {
        id: crypto.randomUUID(),
        name: "cache_hit_rate",
        value: metrics.cache.hitRate,
        unit: "percentage",
        timestamp: new Date(),
        metadata: { component: "cache" }
      }
    ];

    this.bufferMetrics(infrastructureMetrics);
  }

  /**
   * Get unit for metric name
   */
  private getUnitForMetric(metricName: string): string {
    const unitMap: Record<string, string> = {
      response_time: "ms",
      throughput: "requests/min",
      error_rate: "percentage",
      memory_usage: "percentage",
      cpu_usage: "percentage",
      database_connections: "count",
      cache_hit_rate: "percentage",
      active_users: "count",
      queue_size: "count",
      api_calls: "count",
      storage: "bytes",
      bandwidth: "bytes"
    };

    return unitMap[metricName] || "count";
  }

  /**
   * Calculate percentile
   */
  private calculatePercentile(values: number[], percentile: number): number {
    if (values.length === 0) return 0;

    const sorted = [...values].sort((a, b) => a - b);
    const index = (percentile / 100) * (sorted.length - 1);
    const lower = Math.floor(index);
    const upper = Math.ceil(index);

    if (lower === upper) {
      return sorted[lower];
    }

    return sorted[lower] + (index - lower) * (sorted[upper] - sorted[lower]);
  }
}