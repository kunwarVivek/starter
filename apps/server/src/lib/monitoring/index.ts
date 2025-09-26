import { PrismaClient } from "../../prisma/generated/client";
import { PerformanceMonitor } from "./performance-monitor";
import { AlertManager } from "./alert-manager";
import { PerformanceOptimizer } from "./performance-optimizer";

export interface MonitoringConfig {
  enabled: boolean;
  realTimeMetrics: boolean;
  performanceThresholds: {
    responseTime: number;
    errorRate: number;
    memoryUsage: number;
    cpuUsage: number;
  };
  alertChannels: {
    email?: string[];
    slack?: string[];
    webhook?: string[];
  };
  optimization: {
    enabled: boolean;
    autoOptimize: boolean;
    loadTestInterval: number; // hours
  };
}

export class MonitoringSystem {
  private prisma: PrismaClient;
  private performanceMonitor: PerformanceMonitor;
  private alertManager: AlertManager;
  private performanceOptimizer: PerformanceOptimizer;
  private config: MonitoringConfig;
  private initialized = false;

  constructor(prisma: PrismaClient, config: MonitoringConfig) {
    this.prisma = prisma;
    this.config = config;

    if (config.enabled) {
      this.initialize();
    }
  }

  /**
   * Initialize the monitoring system
   */
  private initialize(): void {
    if (this.initialized) return;

    this.performanceMonitor = new PerformanceMonitor(this.prisma);
    this.alertManager = new AlertManager(this.prisma, this.performanceMonitor);
    this.performanceOptimizer = new PerformanceOptimizer(
      this.prisma,
      this.performanceMonitor,
      this.alertManager
    );

    this.initialized = true;
    this.startPeriodicTasks();
  }

  /**
   * Record API performance metrics
   */
  async recordAPIMetrics(
    endpoint: string,
    method: string,
    responseTime: number,
    statusCode: number,
    organizationId?: string,
    userId?: string
  ): Promise<void> {
    if (!this.initialized) return;

    const apmData = {
      responseTime,
      throughput: 0, // Will be calculated by monitor
      errorRate: statusCode >= 400 ? 100 : 0,
      memoryUsage: 0, // Will be populated by system metrics
      cpuUsage: 0,
      databaseConnections: 0,
      cacheHitRate: 0,
      activeUsers: 0,
      queueSize: 0
    };

    await this.performanceMonitor.recordAPMMetrics(apmData, {
      endpoint,
      method,
      organizationId,
      userId
    });
  }

  /**
   * Record tenant-specific metrics
   */
  async recordTenantMetrics(
    organizationId: string,
    metrics: Record<string, number>
  ): Promise<void> {
    if (!this.initialized) return;

    await this.performanceMonitor.recordTenantMetrics(organizationId, metrics);
  }

  /**
   * Monitor infrastructure health
   */
  async monitorInfrastructure(): Promise<any> {
    if (!this.initialized) return null;

    return await this.performanceMonitor.monitorInfrastructureHealth();
  }

  /**
   * Monitor tenant isolation
   */
  async monitorTenantIsolation(): Promise<any> {
    if (!this.initialized) return null;

    return await this.performanceMonitor.monitorTenantIsolation();
  }

  /**
   * Create alert rule
   */
  async createAlertRule(rule: any): Promise<any> {
    if (!this.initialized) return null;

    return await this.alertManager.createAlertRule(rule);
  }

  /**
   * Get active alerts
   */
  async getActiveAlerts(organizationId?: string): Promise<any[]> {
    if (!this.initialized) return [];

    return await this.alertManager.getActiveAlerts(organizationId);
  }

  /**
   * Acknowledge alert
   */
  async acknowledgeAlert(alertId: string, userId: string): Promise<void> {
    if (!this.initialized) return;

    await this.alertManager.acknowledgeAlert(alertId, userId);
  }

  /**
   * Analyze performance and get optimization recommendations
   */
  async analyzePerformance(): Promise<any[]> {
    if (!this.initialized) return [];

    return await this.performanceOptimizer.analyzePerformance();
  }

  /**
   * Run load test
   */
  async runLoadTest(config: any): Promise<any> {
    if (!this.initialized) return null;

    return await this.performanceOptimizer.runLoadTest(config);
  }

  /**
   * Detect performance regressions
   */
  async detectRegressions(): Promise<any[]> {
    if (!this.initialized) return [];

    return await this.performanceOptimizer.detectPerformanceRegressions();
  }

  /**
   * Get system health status
   */
  async getSystemHealth(): Promise<any> {
    if (!this.initialized) {
      return { status: "unknown", message: "Monitoring system not initialized" };
    }

    try {
      const infrastructure = await this.monitorInfrastructure();
      const isolation = await this.monitorTenantIsolation();
      const alerts = await this.getActiveAlerts();
      const optimizations = await this.analyzePerformance();

      const criticalAlerts = alerts.filter(a => a.severity === "critical");
      const highRiskTenants = isolation?.filter((t: any) => t.crossTenantRiskScore > 0.7) || [];

      let status: "healthy" | "warning" | "critical" = "healthy";
      let message = "All systems operational";

      if (criticalAlerts.length > 0) {
        status = "critical";
        message = `${criticalAlerts.length} critical alerts active`;
      } else if (highRiskTenants.length > 0) {
        status = "warning";
        message = `${highRiskTenants.length} tenants with isolation concerns`;
      } else if (alerts.length > 0) {
        status = "warning";
        message = `${alerts.length} alerts active`;
      }

      return {
        status,
        message,
        timestamp: new Date(),
        components: {
          infrastructure,
          tenantIsolation: {
            totalTenants: isolation?.length || 0,
            highRiskTenants: highRiskTenants.length,
            averageIsolationScore: isolation?.reduce((sum: number, t: any) => sum + t.queryIsolationScore, 0) / (isolation?.length || 1)
          },
          alerts: {
            total: alerts.length,
            critical: criticalAlerts.length,
            warning: alerts.filter(a => a.severity === "warning").length,
            info: alerts.filter(a => a.severity === "info").length
          },
          performance: {
            pendingOptimizations: optimizations.filter(o => o.status === "pending").length,
            highImpactOptimizations: optimizations.filter(o => o.impact >= 30).length
          }
        }
      };
    } catch (error) {
      return {
        status: "error",
        message: "Failed to retrieve system health",
        error: error instanceof Error ? error.message : "Unknown error"
      };
    }
  }

  /**
   * Get performance dashboard data
   */
  async getPerformanceDashboard(organizationId?: string): Promise<any> {
    if (!this.initialized) return null;

    const [
      infrastructure,
      isolation,
      alerts,
      optimizations,
      systemHealth
    ] = await Promise.all([
      this.monitorInfrastructure(),
      this.monitorTenantIsolation(),
      this.getActiveAlerts(organizationId),
      this.analyzePerformance(),
      this.getSystemHealth()
    ]);

    return {
      systemHealth,
      infrastructure,
      tenantIsolation: {
        totalTenants: isolation?.length || 0,
        averageIsolationScore: isolation?.reduce((sum: number, t: any) => sum + t.queryIsolationScore, 0) / (isolation?.length || 1),
        highRiskTenants: isolation?.filter((t: any) => t.crossTenantRiskScore > 0.7).length || 0
      },
      alerts: {
        total: alerts.length,
        bySeverity: alerts.reduce((acc: any, alert) => {
          acc[alert.severity] = (acc[alert.severity] || 0) + 1;
          return acc;
        }, {})
      },
      optimizations: {
        total: optimizations.length,
        byPriority: optimizations.reduce((acc: any, opt) => {
          acc[opt.priority] = (acc[opt.priority] || 0) + 1;
          return acc;
        }, {}),
        highImpact: optimizations.filter(o => o.impact >= 30).length
      },
      recommendations: optimizations.slice(0, 5) // Top 5 recommendations
    };
  }

  /**
   * Start periodic monitoring tasks
   */
  private startPeriodicTasks(): void {
    if (!this.initialized) return;

    // Monitor infrastructure every 5 minutes
    setInterval(async () => {
      try {
        await this.monitorInfrastructure();
      } catch (error) {
        console.error("Infrastructure monitoring failed:", error);
      }
    }, 5 * 60 * 1000);

    // Monitor tenant isolation every 15 minutes
    setInterval(async () => {
      try {
        await this.monitorTenantIsolation();
      } catch (error) {
        console.error("Tenant isolation monitoring failed:", error);
      }
    }, 15 * 60 * 1000);

    // Evaluate alert rules every minute
    setInterval(async () => {
      try {
        await this.alertManager.evaluateAlertRules();
      } catch (error) {
        console.error("Alert evaluation failed:", error);
      }
    }, 60 * 1000);

    // Run performance analysis every hour
    setInterval(async () => {
      try {
        await this.performanceOptimizer.analyzePerformance();
      } catch (error) {
        console.error("Performance analysis failed:", error);
      }
    }, 60 * 60 * 1000);

    // Run automatic optimizations every 6 hours
    if (this.config.optimization.autoOptimize) {
      setInterval(async () => {
        try {
          await this.performanceOptimizer.implementAutomaticOptimizations();
        } catch (error) {
          console.error("Automatic optimization failed:", error);
        }
      }, 6 * 60 * 60 * 1000);
    }

    // Detect performance regressions every 30 minutes
    setInterval(async () => {
      try {
        const regressions = await this.performanceOptimizer.detectPerformanceRegressions();
        if (regressions.length > 0) {
          console.warn(`Performance regressions detected: ${regressions.length}`);
        }
      } catch (error) {
        console.error("Regression detection failed:", error);
      }
    }, 30 * 60 * 1000);
  }

  /**
   * Update monitoring configuration
   */
  updateConfig(newConfig: Partial<MonitoringConfig>): void {
    this.config = { ...this.config, ...newConfig };
  }

  /**
   * Shutdown monitoring system
   */
  async shutdown(): Promise<void> {
    if (!this.initialized) return;

    // Flush any remaining metrics
    await this.performanceMonitor.flushMetrics();

    this.initialized = false;
    console.log("Monitoring system shutdown complete");
  }
}

// Default configuration
export const defaultMonitoringConfig: MonitoringConfig = {
  enabled: true,
  realTimeMetrics: true,
  performanceThresholds: {
    responseTime: 200, // ms
    errorRate: 5, // percentage
    memoryUsage: 85, // percentage
    cpuUsage: 80 // percentage
  },
  alertChannels: {
    email: ["admin@example.com"],
    slack: ["#monitoring"],
    webhook: ["https://hooks.slack.com/..."]
  },
  optimization: {
    enabled: true,
    autoOptimize: false, // Disabled by default for safety
    loadTestInterval: 24 // hours
  }
};