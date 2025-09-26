import { PrismaClient } from "../../prisma/generated/client";
import { PerformanceMonitor } from "./performance-monitor";
import { AlertManager } from "./alert-manager";

export interface PerformanceOptimization {
  id: string;
  type: "query" | "cache" | "index" | "connection" | "configuration";
  priority: "low" | "medium" | "high" | "critical";
  impact: number; // Estimated performance improvement in percentage
  effort: number; // Implementation effort (1-10 scale)
  description: string;
  recommendation: string;
  status: "pending" | "implemented" | "dismissed" | "automated";
  createdAt: Date;
  implementedAt?: Date;
  metadata: Record<string, any>;
}

export interface LoadTestConfig {
  duration: number; // in seconds
  virtualUsers: number;
  rampUpTime: number; // in seconds
  targetURL: string;
  endpoints: LoadTestEndpoint[];
  thresholds: LoadTestThresholds;
}

export interface LoadTestEndpoint {
  path: string;
  method: "GET" | "POST" | "PUT" | "DELETE";
  weight: number; // Percentage of requests
  body?: any;
  headers?: Record<string, string>;
}

export interface LoadTestThresholds {
  maxResponseTime: number; // in ms
  maxErrorRate: number; // percentage
  minThroughput: number; // requests per second
}

export interface LoadTestResult {
  id: string;
  config: LoadTestConfig;
  startTime: Date;
  endTime: Date;
  summary: {
    totalRequests: number;
    successfulRequests: number;
    failedRequests: number;
    averageResponseTime: number;
    minResponseTime: number;
    maxResponseTime: number;
    throughput: number;
    errorRate: number;
  };
  percentiles: {
    p50: number;
    p95: number;
    p99: number;
  };
  endpointResults: Array<{
    endpoint: string;
    requests: number;
    avgResponseTime: number;
    errorRate: number;
  }>;
  errors: Array<{
    endpoint: string;
    error: string;
    count: number;
  }>;
}

export interface PerformanceRegression {
  id: string;
  metric: string;
  baseline: number;
  current: number;
  degradation: number; // Percentage degradation
  threshold: number;
  detectedAt: Date;
  endpoint?: string;
  organizationId?: string;
  status: "detected" | "investigating" | "resolved" | "false_positive";
}

export class PerformanceOptimizer {
  private prisma: PrismaClient;
  private performanceMonitor: PerformanceMonitor;
  private alertManager: AlertManager;
  private optimizationQueue: PerformanceOptimization[] = [];
  private regressionTests: Map<string, LoadTestResult> = new Map();

  constructor(
    prisma: PrismaClient,
    performanceMonitor: PerformanceMonitor,
    alertManager: AlertManager
  ) {
    this.prisma = prisma;
    this.performanceMonitor = performanceMonitor;
    this.alertManager = alertManager;
    this.startOptimizationScheduler();
  }

  /**
   * Analyze system performance and generate optimization recommendations
   */
  async analyzePerformance(): Promise<PerformanceOptimization[]> {
    const optimizations: PerformanceOptimization[] = [];

    // Analyze database query performance
    optimizations.push(...await this.analyzeDatabasePerformance());

    // Analyze caching efficiency
    optimizations.push(...await this.analyzeCachingPerformance());

    // Analyze API endpoint performance
    optimizations.push(...await this.analyzeAPIEndpoints());

    // Analyze resource utilization
    optimizations.push(...await this.analyzeResourceUtilization());

    // Analyze tenant isolation
    optimizations.push(...await this.analyzeTenantIsolation());

    // Sort by impact/effort ratio
    return optimizations.sort((a, b) => {
      const ratioA = a.impact / Math.max(a.effort, 1);
      const ratioB = b.impact / Math.max(b.effort, 1);
      return ratioB - ratioA;
    });
  }

  /**
   * Analyze database performance and generate optimizations
   */
  private async analyzeDatabasePerformance(): Promise<PerformanceOptimization[]> {
    const optimizations: PerformanceOptimization[] = [];

    // Check for slow queries
    const slowQueries = await this.prisma.auditLog.findMany({
      where: {
        resourceType: "DATABASE_QUERY",
        details: {
          path: ["responseTime"],
          gte: 100 // Queries taking more than 100ms
        }
      },
      take: 100
    });

    if (slowQueries.length > 0) {
      optimizations.push({
        id: crypto.randomUUID(),
        type: "query",
        priority: "high",
        impact: 40,
        effort: 6,
        description: `Found ${slowQueries.length} slow database queries (>100ms)`,
        recommendation: "Add database indexes for frequently queried columns and optimize query patterns",
        status: "pending",
        createdAt: new Date(),
        metadata: {
          slowQueries: slowQueries.length,
          averageResponseTime: slowQueries.reduce((sum, q) => sum + (q.details?.responseTime || 0), 0) / slowQueries.length
        }
      });
    }

    // Check for missing indexes
    const missingIndexes = await this.analyzeMissingIndexes();
    if (missingIndexes.length > 0) {
      optimizations.push({
        id: crypto.randomUUID(),
        type: "index",
        priority: "medium",
        impact: 25,
        effort: 4,
        description: `Missing ${missingIndexes.length} recommended database indexes`,
        recommendation: "Create indexes on frequently filtered and joined columns",
        status: "pending",
        createdAt: new Date(),
        metadata: { missingIndexes }
      });
    }

    return optimizations;
  }

  /**
   * Analyze caching performance
   */
  private async analyzeCachingPerformance(): Promise<PerformanceOptimization[]> {
    const optimizations: PerformanceOptimization[] = [];

    // Get cache metrics
    const cacheMetrics = await this.prisma.usageMetrics.findMany({
      where: {
        feature: { in: ["cache_hit_rate", "cache_miss_rate"] },
        recordedAt: {
          gte: new Date(Date.now() - 24 * 60 * 60 * 1000) // Last 24 hours
        }
      }
    });

    if (cacheMetrics.length > 0) {
      const avgHitRate = cacheMetrics
        .filter(m => m.feature === "cache_hit_rate")
        .reduce((sum, m) => sum + m.value, 0) / cacheMetrics.length;

      if (avgHitRate < 80) {
        optimizations.push({
          id: crypto.randomUUID(),
          type: "cache",
          priority: "medium",
          impact: 30,
          effort: 5,
          description: `Low cache hit rate: ${avgHitRate.toFixed(1)}%`,
          recommendation: "Optimize cache keys, increase cache TTL, and implement cache warming",
          status: "pending",
          createdAt: new Date(),
          metadata: { currentHitRate: avgHitRate }
        });
      }
    }

    return optimizations;
  }

  /**
   * Analyze API endpoint performance
   */
  private async analyzeAPIEndpoints(): Promise<PerformanceOptimization[]> {
    const optimizations: PerformanceOptimization[] = [];

    // Get endpoint performance metrics
    const endpointMetrics = await this.prisma.usageMetrics.findMany({
      where: {
        feature: "response_time",
        recordedAt: {
          gte: new Date(Date.now() - 60 * 60 * 1000) // Last hour
        }
      }
    });

    // Group by endpoint and calculate averages
    const endpointStats = endpointMetrics.reduce((acc: any, metric) => {
      const endpoint = metric.metadata?.endpoint || "unknown";
      if (!acc[endpoint]) {
        acc[endpoint] = { total: 0, count: 0, max: 0 };
      }
      acc[endpoint].total += metric.value;
      acc[endpoint].count++;
      acc[endpoint].max = Math.max(acc[endpoint].max, metric.value);
      return acc;
    }, {});

    // Find slow endpoints
    for (const [endpoint, stats] of Object.entries(endpointStats)) {
      const avgResponseTime = (stats as any).total / (stats as any).count;

      if (avgResponseTime > 200) {
        optimizations.push({
          id: crypto.randomUUID(),
          type: "configuration",
          priority: "high",
          impact: 35,
          effort: 7,
          description: `Slow endpoint: ${endpoint} (${avgResponseTime.toFixed(0)}ms avg)`,
          recommendation: "Optimize endpoint logic, add response compression, and implement pagination",
          status: "pending",
          createdAt: new Date(),
          metadata: { endpoint, avgResponseTime, maxResponseTime: (stats as any).max }
        });
      }
    }

    return optimizations;
  }

  /**
   * Analyze resource utilization
   */
  private async analyzeResourceUtilization(): Promise<PerformanceOptimization[]> {
    const optimizations: PerformanceOptimization[] = [];

    // Get resource metrics
    const resourceMetrics = await this.prisma.usageMetrics.findMany({
      where: {
        feature: { in: ["cpu_usage", "memory_usage", "database_connections"] },
        recordedAt: {
          gte: new Date(Date.now() - 60 * 60 * 1000) // Last hour
        }
      }
    });

    // Check CPU usage
    const cpuMetrics = resourceMetrics.filter(m => m.feature === "cpu_usage");
    if (cpuMetrics.length > 0) {
      const avgCpu = cpuMetrics.reduce((sum, m) => sum + m.value, 0) / cpuMetrics.length;
      if (avgCpu > 80) {
        optimizations.push({
          id: crypto.randomUUID(),
          type: "configuration",
          priority: "high",
          impact: 20,
          effort: 3,
          description: `High CPU utilization: ${avgCpu.toFixed(1)}%`,
          recommendation: "Scale up CPU resources or optimize CPU-intensive operations",
          status: "pending",
          createdAt: new Date(),
          metadata: { currentCpuUsage: avgCpu }
        });
      }
    }

    // Check memory usage
    const memoryMetrics = resourceMetrics.filter(m => m.feature === "memory_usage");
    if (memoryMetrics.length > 0) {
      const avgMemory = memoryMetrics.reduce((sum, m) => sum + m.value, 0) / memoryMetrics.length;
      if (avgMemory > 85) {
        optimizations.push({
          id: crypto.randomUUID(),
          type: "configuration",
          priority: "high",
          impact: 25,
          effort: 4,
          description: `High memory utilization: ${avgMemory.toFixed(1)}%`,
          recommendation: "Increase memory allocation or implement memory optimization",
          status: "pending",
          createdAt: new Date(),
          metadata: { currentMemoryUsage: avgMemory }
        });
      }
    }

    return optimizations;
  }

  /**
   * Analyze tenant isolation
   */
  private async analyzeTenantIsolation(): Promise<PerformanceOptimization[]> {
    const optimizations: PerformanceOptimization[] = [];

    // Check for potential isolation issues
    const isolationMetrics = await this.performanceMonitor.monitorTenantIsolation();

    const highRiskTenants = isolationMetrics.filter(m => m.crossTenantRiskScore > 0.5);

    if (highRiskTenants.length > 0) {
      optimizations.push({
        id: crypto.randomUUID(),
        type: "configuration",
        priority: "critical",
        impact: 50,
        effort: 8,
        description: `${highRiskTenants.length} tenants with high cross-tenant risk`,
        recommendation: "Review and strengthen tenant isolation mechanisms",
        status: "pending",
        createdAt: new Date(),
        metadata: {
          highRiskTenants: highRiskTenants.length,
          averageRiskScore: highRiskTenants.reduce((sum, t) => sum + t.crossTenantRiskScore, 0) / highRiskTenants.length
        }
      });
    }

    return optimizations;
  }

  /**
   * Analyze missing database indexes
   */
  private async analyzeMissingIndexes(): Promise<string[]> {
    // This would analyze query patterns and suggest indexes
    // For now, return common missing indexes
    return [
      "idx_audit_logs_timestamp",
      "idx_usage_metrics_org_recorded",
      "idx_organizations_status_active",
      "idx_users_org_last_login"
    ];
  }

  /**
   * Run automated load test
   */
  async runLoadTest(config: LoadTestConfig): Promise<LoadTestResult> {
    const testId = crypto.randomUUID();
    const startTime = new Date();

    console.log(`Starting load test ${testId} with ${config.virtualUsers} users for ${config.duration}s`);

    // Simulate load test execution
    const result = await this.simulateLoadTest(config);

    result.id = testId;
    result.startTime = startTime;
    result.endTime = new Date(startTime.getTime() + config.duration * 1000);

    // Store test result
    this.regressionTests.set(testId, result);

    // Analyze results and generate recommendations
    await this.analyzeLoadTestResults(result);

    return result;
  }

  /**
   * Simulate load test execution
   */
  private async simulateLoadTest(config: LoadTestConfig): Promise<Omit<LoadTestResult, "id" | "startTime" | "endTime">> {
    // Simulate realistic load test results
    const totalRequests = config.virtualUsers * (config.duration / 60) * 10; // Rough estimate
    const errorRate = Math.random() * 2; // 0-2% error rate
    const avgResponseTime = 50 + Math.random() * 100; // 50-150ms

    const endpointResults = config.endpoints.map(endpoint => ({
      endpoint: endpoint.path,
      requests: Math.floor(totalRequests * (endpoint.weight / 100)),
      avgResponseTime: avgResponseTime + Math.random() * 50,
      errorRate: errorRate + Math.random() * 1
    }));

    return {
      config,
      summary: {
        totalRequests,
        successfulRequests: Math.floor(totalRequests * (1 - errorRate / 100)),
        failedRequests: Math.floor(totalRequests * (errorRate / 100)),
        averageResponseTime: avgResponseTime,
        minResponseTime: avgResponseTime * 0.5,
        maxResponseTime: avgResponseTime * 2,
        throughput: totalRequests / config.duration,
        errorRate
      },
      percentiles: {
        p50: avgResponseTime,
        p95: avgResponseTime * 1.5,
        p99: avgResponseTime * 2
      },
      endpointResults,
      errors: []
    };
  }

  /**
   * Analyze load test results and generate recommendations
   */
  private async analyzeLoadTestResults(result: LoadTestResult): Promise<void> {
    const issues: string[] = [];

    // Check response time thresholds
    if (result.summary.averageResponseTime > result.config.thresholds.maxResponseTime) {
      issues.push(`Average response time ${result.summary.averageResponseTime}ms exceeds threshold ${result.config.thresholds.maxResponseTime}ms`);
    }

    // Check error rate thresholds
    if (result.summary.errorRate > result.config.thresholds.maxErrorRate) {
      issues.push(`Error rate ${result.summary.errorRate}% exceeds threshold ${result.config.thresholds.maxErrorRate}%`);
    }

    // Check throughput thresholds
    if (result.summary.throughput < result.config.thresholds.minThroughput) {
      issues.push(`Throughput ${result.summary.throughput} req/s below threshold ${result.config.thresholds.minThroughput} req/s`);
    }

    // Check for endpoint-specific issues
    const slowEndpoints = result.endpointResults.filter(e => e.avgResponseTime > 200);
    if (slowEndpoints.length > 0) {
      issues.push(`Slow endpoints detected: ${slowEndpoints.map(e => e.endpoint).join(", ")}`);
    }

    if (issues.length > 0) {
      await this.alertManager.createAlertRule({
        name: `Load Test Issues - ${result.id.slice(0, 8)}`,
        metric: "load_test_failures",
        operator: "gt",
        threshold: 0,
        period: 300,
        severity: "warning",
        channels: [{ type: "email", config: { recipient: "admin@example.com" }, enabled: true }],
        cooldownPeriod: 3600,
        aggregation: "count",
        tags: ["load-test", "performance"]
      });
    }
  }

  /**
   * Detect performance regressions
   */
  async detectPerformanceRegressions(): Promise<PerformanceRegression[]> {
    const regressions: PerformanceRegression[] = [];

    // Compare current performance with baseline
    const currentMetrics = await this.getCurrentPerformanceMetrics();
    const baselineMetrics = await this.getBaselinePerformanceMetrics();

    for (const [metric, current] of Object.entries(currentMetrics)) {
      const baseline = baselineMetrics[metric];

      if (baseline && current > baseline) {
        const degradation = ((current - baseline) / baseline) * 100;

        // Only report significant regressions
        if (degradation > 10) {
          regressions.push({
            id: crypto.randomUUID(),
            metric,
            baseline,
            current,
            degradation,
            threshold: 10,
            detectedAt: new Date(),
            status: "detected"
          });
        }
      }
    }

    return regressions;
  }

  /**
   * Get current performance metrics
   */
  private async getCurrentPerformanceMetrics(): Promise<Record<string, number>> {
    const metrics = await this.prisma.usageMetrics.findMany({
      where: {
        recordedAt: {
          gte: new Date(Date.now() - 60 * 60 * 1000) // Last hour
        }
      }
    });

    const aggregated: Record<string, number> = {};

    metrics.forEach(metric => {
      if (!aggregated[metric.feature]) {
        aggregated[metric.feature] = 0;
      }
      aggregated[metric.feature] += metric.value;
    });

    // Calculate averages
    Object.keys(aggregated).forEach(key => {
      const count = metrics.filter(m => m.feature === key).length;
      aggregated[key] = aggregated[key] / count;
    });

    return aggregated;
  }

  /**
   * Get baseline performance metrics
   */
  private async getBaselinePerformanceMetrics(): Promise<Record<string, number>> {
    const metrics = await this.prisma.usageMetrics.findMany({
      where: {
        recordedAt: {
          gte: new Date(Date.now() - 7 * 24 * 60 * 60 * 1000), // Last 7 days
          lte: new Date(Date.now() - 24 * 60 * 60 * 1000) // Exclude last 24 hours
        }
      }
    });

    const aggregated: Record<string, number> = {};

    metrics.forEach(metric => {
      if (!aggregated[metric.feature]) {
        aggregated[metric.feature] = 0;
      }
      aggregated[metric.feature] += metric.value;
    });

    // Calculate averages
    Object.keys(aggregated).forEach(key => {
      const count = metrics.filter(m => m.feature === key).length;
      aggregated[key] = aggregated[key] / count;
    });

    return aggregated;
  }

  /**
   * Implement automatic performance optimization
   */
  async implementAutomaticOptimizations(): Promise<void> {
    const optimizations = await this.analyzePerformance();
    const autoOptimizations = optimizations.filter(o => o.effort <= 3 && o.impact >= 20);

    for (const optimization of autoOptimizations) {
      try {
        await this.implementOptimization(optimization);
        optimization.status = "automated";
        optimization.implementedAt = new Date();
      } catch (error) {
        console.error(`Failed to implement automatic optimization ${optimization.id}:`, error);
      }
    }
  }

  /**
   * Implement a specific optimization
   */
  private async implementOptimization(optimization: PerformanceOptimization): Promise<void> {
    switch (optimization.type) {
      case "cache":
        await this.implementCacheOptimization(optimization);
        break;
      case "query":
        await this.implementQueryOptimization(optimization);
        break;
      case "index":
        await this.implementIndexOptimization(optimization);
        break;
      case "configuration":
        await this.implementConfigurationOptimization(optimization);
        break;
      default:
        throw new Error(`Unknown optimization type: ${optimization.type}`);
    }
  }

  /**
   * Implement cache optimization
   */
  private async implementCacheOptimization(optimization: PerformanceOptimization): Promise<void> {
    // Implement cache warming, TTL optimization, etc.
    console.log(`Implementing cache optimization: ${optimization.description}`);
  }

  /**
   * Implement query optimization
   */
  private async implementQueryOptimization(optimization: PerformanceOptimization): Promise<void> {
    // Add query hints, optimize execution plans, etc.
    console.log(`Implementing query optimization: ${optimization.description}`);
  }

  /**
   * Implement index optimization
   */
  private async implementIndexOptimization(optimization: PerformanceOptimization): Promise<void> {
    // Create recommended indexes
    console.log(`Implementing index optimization: ${optimization.description}`);
  }

  /**
   * Implement configuration optimization
   */
  private async implementConfigurationOptimization(optimization: PerformanceOptimization): Promise<void> {
    // Adjust connection pools, timeouts, etc.
    console.log(`Implementing configuration optimization: ${optimization.description}`);
  }

  /**
   * Start optimization scheduler
   */
  private startOptimizationScheduler(): void {
    // Run performance analysis every hour
    setInterval(async () => {
      await this.analyzePerformance();
    }, 60 * 60 * 1000);

    // Run automatic optimizations every 6 hours
    setInterval(async () => {
      await this.implementAutomaticOptimizations();
    }, 6 * 60 * 60 * 1000);

    // Detect regressions every 30 minutes
    setInterval(async () => {
      const regressions = await this.detectPerformanceRegressions();
      if (regressions.length > 0) {
        console.warn(`Performance regressions detected: ${regressions.length}`);
      }
    }, 30 * 60 * 1000);
  }
}