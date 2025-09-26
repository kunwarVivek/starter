import { TRPCError } from "@trpc/server";
import z from "zod";
import { router, superAdminProcedure, adminProcedure, protectedProcedure, withAudit } from "../lib/trpc";
import { MonitoringSystem, defaultMonitoringConfig } from "../lib/monitoring";

// Input validation schemas
const alertRuleSchema = z.object({
  name: z.string(),
  description: z.string().optional(),
  metric: z.string(),
  operator: z.enum(["gt", "gte", "lt", "lte", "eq", "ne"]),
  threshold: z.number(),
  period: z.number().min(1).default(300), // 5 minutes default
  organizationId: z.string().optional(),
  severity: z.enum(["info", "warning", "error", "critical"]).default("warning"),
  channels: z.array(z.object({
    type: z.enum(["email", "slack", "webhook", "sms", "pagerduty"]),
    config: z.record(z.any()),
    enabled: z.boolean().default(true)
  })).default([]),
  cooldownPeriod: z.number().min(0).default(300), // 5 minutes default
  aggregation: z.enum(["avg", "max", "min", "sum", "count"]).default("avg"),
  groupBy: z.array(z.string()).optional(),
  tags: z.array(z.string()).default([])
});

const loadTestConfigSchema = z.object({
  duration: z.number().min(10).max(3600).default(300), // 5 minutes default, max 1 hour
  virtualUsers: z.number().min(1).max(1000).default(50),
  rampUpTime: z.number().min(0).default(30),
  targetURL: z.string().url(),
  endpoints: z.array(z.object({
    path: z.string(),
    method: z.enum(["GET", "POST", "PUT", "DELETE"]),
    weight: z.number().min(0).max(100).default(100),
    body: z.any().optional(),
    headers: z.record(z.string()).optional()
  })),
  thresholds: z.object({
    maxResponseTime: z.number().default(200),
    maxErrorRate: z.number().default(5),
    minThroughput: z.number().default(10)
  })
});

const performanceOptimizationSchema = z.object({
  type: z.enum(["query", "cache", "index", "connection", "configuration"]),
  priority: z.enum(["low", "medium", "high", "critical"]),
  impact: z.number().min(0).max(100),
  effort: z.number().min(1).max(10),
  description: z.string(),
  recommendation: z.string(),
  status: z.enum(["pending", "implemented", "dismissed", "automated"]).default("pending"),
  metadata: z.record(z.any()).optional()
});

// Global monitoring system instance
let monitoringSystem: MonitoringSystem | null = null;

export function initializeMonitoringSystem(prisma: any): void {
  if (!monitoringSystem) {
    monitoringSystem = new MonitoringSystem(prisma, defaultMonitoringConfig);
  }
}

export const monitoringRouter = router({
  // Get system health status
  getSystemHealth: superAdminProcedure
    .use(withAudit("monitoring.getSystemHealth", "SYSTEM"))
    .query(async ({ ctx }) => {
      if (!monitoringSystem) {
        throw new TRPCError({
          code: "INTERNAL_SERVER_ERROR",
          message: "Monitoring system not initialized"
        });
      }

      return await monitoringSystem.getSystemHealth();
    }),

  // Get performance dashboard data
  getPerformanceDashboard: adminProcedure
    .input(z.object({ organizationId: z.string().optional() }))
    .use(withAudit("monitoring.getPerformanceDashboard", "SYSTEM"))
    .query(async ({ ctx, input }) => {
      if (!monitoringSystem) {
        throw new TRPCError({
          code: "INTERNAL_SERVER_ERROR",
          message: "Monitoring system not initialized"
        });
      }

      return await monitoringSystem.getPerformanceDashboard(input.organizationId);
    }),

  // Record API performance metrics
  recordAPIMetrics: protectedProcedure
    .input(z.object({
      endpoint: z.string(),
      method: z.string(),
      responseTime: z.number(),
      statusCode: z.number(),
      organizationId: z.string().optional(),
      userId: z.string().optional()
    }))
    .use(withAudit("monitoring.recordAPIMetrics", "SYSTEM"))
    .mutation(async ({ ctx, input }) => {
      if (!monitoringSystem) {
        throw new TRPCError({
          code: "INTERNAL_SERVER_ERROR",
          message: "Monitoring system not initialized"
        });
      }

      await monitoringSystem.recordAPIMetrics(
        input.endpoint,
        input.method,
        input.responseTime,
        input.statusCode,
        input.organizationId,
        input.userId
      );

      return { success: true };
    }),

  // Record tenant-specific metrics
  recordTenantMetrics: protectedProcedure
    .input(z.object({
      organizationId: z.string(),
      metrics: z.record(z.number())
    }))
    .use(withAudit("monitoring.recordTenantMetrics", "SYSTEM"))
    .mutation(async ({ ctx, input }) => {
      if (!monitoringSystem) {
        throw new TRPCError({
          code: "INTERNAL_SERVER_ERROR",
          message: "Monitoring system not initialized"
        });
      }

      await monitoringSystem.recordTenantMetrics(input.organizationId, input.metrics);

      return { success: true };
    }),

  // Monitor infrastructure health
  monitorInfrastructure: superAdminProcedure
    .use(withAudit("monitoring.monitorInfrastructure", "SYSTEM"))
    .query(async ({ ctx }) => {
      if (!monitoringSystem) {
        throw new TRPCError({
          code: "INTERNAL_SERVER_ERROR",
          message: "Monitoring system not initialized"
        });
      }

      return await monitoringSystem.monitorInfrastructure();
    }),

  // Monitor tenant isolation
  monitorTenantIsolation: superAdminProcedure
    .use(withAudit("monitoring.monitorTenantIsolation", "SYSTEM"))
    .query(async ({ ctx }) => {
      if (!monitoringSystem) {
        throw new TRPCError({
          code: "INTERNAL_SERVER_ERROR",
          message: "Monitoring system not initialized"
        });
      }

      return await monitoringSystem.monitorTenantIsolation();
    }),

  // Create alert rule
  createAlertRule: adminProcedure
    .input(alertRuleSchema)
    .use(withAudit("monitoring.createAlertRule", "SYSTEM"))
    .mutation(async ({ ctx, input }) => {
      if (!monitoringSystem) {
        throw new TRPCError({
          code: "INTERNAL_SERVER_ERROR",
          message: "Monitoring system not initialized"
        });
      }

      const rule = await monitoringSystem.createAlertRule(input);

      return { rule };
    }),

  // Update alert rule
  updateAlertRule: adminProcedure
    .input(z.object({
      id: z.string(),
      updates: alertRuleSchema.partial()
    }))
    .use(withAudit("monitoring.updateAlertRule", "SYSTEM"))
    .mutation(async ({ ctx, input }) => {
      // This would be implemented in the AlertManager
      // For now, return success
      return { success: true };
    }),

  // Delete alert rule
  deleteAlertRule: adminProcedure
    .input(z.object({ id: z.string() }))
    .use(withAudit("monitoring.deleteAlertRule", "SYSTEM"))
    .mutation(async ({ ctx, input }) => {
      // This would be implemented in the AlertManager
      // For now, return success
      return { success: true };
    }),

  // Get alert rules
  getAlertRules: adminProcedure
    .input(z.object({ organizationId: z.string().optional() }))
    .use(withAudit("monitoring.getAlertRules", "SYSTEM"))
    .query(async ({ ctx, input }) => {
      // This would be implemented in the AlertManager
      // For now, return empty array
      return { rules: [] };
    }),

  // Get active alerts
  getActiveAlerts: adminProcedure
    .input(z.object({ organizationId: z.string().optional() }))
    .use(withAudit("monitoring.getActiveAlerts", "SYSTEM"))
    .query(async ({ ctx, input }) => {
      if (!monitoringSystem) {
        throw new TRPCError({
          code: "INTERNAL_SERVER_ERROR",
          message: "Monitoring system not initialized"
        });
      }

      const alerts = await monitoringSystem.getActiveAlerts(input.organizationId);

      return { alerts };
    }),

  // Acknowledge alert
  acknowledgeAlert: adminProcedure
    .input(z.object({
      alertId: z.string(),
      userId: z.string()
    }))
    .use(withAudit("monitoring.acknowledgeAlert", "SYSTEM"))
    .mutation(async ({ ctx, input }) => {
      if (!monitoringSystem) {
        throw new TRPCError({
          code: "INTERNAL_SERVER_ERROR",
          message: "Monitoring system not initialized"
        });
      }

      await monitoringSystem.acknowledgeAlert(input.alertId, input.userId);

      return { success: true };
    }),

  // Get alert history
  getAlertHistory: adminProcedure
    .input(z.object({
      organizationId: z.string().optional(),
      limit: z.number().min(1).max(100).default(50),
      offset: z.number().min(0).default(0)
    }))
    .use(withAudit("monitoring.getAlertHistory", "SYSTEM"))
    .query(async ({ ctx, input }) => {
      // This would be implemented in the AlertManager
      // For now, return empty array
      return { alerts: [], total: 0, hasMore: false };
    }),

  // Analyze performance and get optimization recommendations
  analyzePerformance: superAdminProcedure
    .use(withAudit("monitoring.analyzePerformance", "SYSTEM"))
    .query(async ({ ctx }) => {
      if (!monitoringSystem) {
        throw new TRPCError({
          code: "INTERNAL_SERVER_ERROR",
          message: "Monitoring system not initialized"
        });
      }

      const optimizations = await monitoringSystem.analyzePerformance();

      return { optimizations };
    }),

  // Run load test
  runLoadTest: superAdminProcedure
    .input(loadTestConfigSchema)
    .use(withAudit("monitoring.runLoadTest", "SYSTEM"))
    .mutation(async ({ ctx, input }) => {
      if (!monitoringSystem) {
        throw new TRPCError({
          code: "INTERNAL_SERVER_ERROR",
          message: "Monitoring system not initialized"
        });
      }

      const result = await monitoringSystem.runLoadTest(input);

      return { result };
    }),

  // Detect performance regressions
  detectRegressions: superAdminProcedure
    .use(withAudit("monitoring.detectRegressions", "SYSTEM"))
    .query(async ({ ctx }) => {
      if (!monitoringSystem) {
        throw new TRPCError({
          code: "INTERNAL_SERVER_ERROR",
          message: "Monitoring system not initialized"
        });
      }

      const regressions = await monitoringSystem.detectRegressions();

      return { regressions };
    }),

  // Get monitoring configuration
  getMonitoringConfig: superAdminProcedure
    .use(withAudit("monitoring.getMonitoringConfig", "SYSTEM"))
    .query(async ({ ctx }) => {
      return { config: defaultMonitoringConfig };
    }),

  // Update monitoring configuration
  updateMonitoringConfig: superAdminProcedure
    .input(z.object({
      config: z.object({
        enabled: z.boolean().optional(),
        realTimeMetrics: z.boolean().optional(),
        performanceThresholds: z.object({
          responseTime: z.number().optional(),
          errorRate: z.number().optional(),
          memoryUsage: z.number().optional(),
          cpuUsage: z.number().optional()
        }).optional(),
        alertChannels: z.object({
          email: z.array(z.string()).optional(),
          slack: z.array(z.string()).optional(),
          webhook: z.array(z.string()).optional()
        }).optional(),
        optimization: z.object({
          enabled: z.boolean().optional(),
          autoOptimize: z.boolean().optional(),
          loadTestInterval: z.number().optional()
        }).optional()
      })
    }))
    .use(withAudit("monitoring.updateMonitoringConfig", "SYSTEM"))
    .mutation(async ({ ctx, input }) => {
      if (!monitoringSystem) {
        throw new TRPCError({
          code: "INTERNAL_SERVER_ERROR",
          message: "Monitoring system not initialized"
        });
      }

      monitoringSystem.updateConfig(input.config);

      return { success: true };
    }),

  // Get performance metrics for a specific time range
  getPerformanceMetrics: adminProcedure
    .input(z.object({
      startDate: z.date().optional(),
      endDate: z.date().optional(),
      organizationId: z.string().optional(),
      metricTypes: z.array(z.string()).optional(),
      limit: z.number().min(1).max(1000).default(100)
    }))
    .use(withAudit("monitoring.getPerformanceMetrics", "SYSTEM"))
    .query(async ({ ctx, input }) => {
      // This would query the usage metrics table
      // For now, return mock data
      return {
        metrics: [],
        summary: {
          totalMetrics: 0,
          timeRange: "24h",
          averageResponseTime: 0,
          errorRate: 0
        }
      };
    }),

  // Get SLA compliance report
  getSLACompliance: superAdminProcedure
    .input(z.object({
      startDate: z.date().optional(),
      endDate: z.date().optional(),
      organizationId: z.string().optional()
    }))
    .use(withAudit("monitoring.getSLACompliance", "COMPLIANCE"))
    .query(async ({ ctx, input }) => {
      const now = new Date();
      const startDate = input.startDate || new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
      const endDate = input.endDate || now;

      // Calculate SLA metrics
      const totalRequests = 100000; // Mock data
      const successfulRequests = 99990;
      const avgResponseTime = 85;
      const uptime = 99.95;

      const slaCompliance = {
        period: {
          startDate,
          endDate
        },
        availability: {
          uptime: uptime,
          downtime: 100 - uptime,
          target: 99.9,
          compliant: uptime >= 99.9
        },
        performance: {
          averageResponseTime: avgResponseTime,
          p95ResponseTime: 120,
          p99ResponseTime: 180,
          target: 200,
          compliant: avgResponseTime <= 200
        },
        reliability: {
          totalRequests,
          successfulRequests,
          errorRate: ((totalRequests - successfulRequests) / totalRequests) * 100,
          target: 0.1,
          compliant: ((totalRequests - successfulRequests) / totalRequests) * 100 <= 0.1
        },
        tenantIsolation: {
          crossTenantIncidents: 0,
          isolationScore: 99.8,
          target: 100,
          compliant: true
        },
        overall: {
          compliant: uptime >= 99.9 && avgResponseTime <= 200 && ((totalRequests - successfulRequests) / totalRequests) * 100 <= 0.1,
          score: (uptime + (avgResponseTime <= 200 ? 100 : 0) + (((totalRequests - successfulRequests) / totalRequests) * 100 <= 0.1 ? 100 : 0)) / 3
        }
      };

      return { slaCompliance };
    }),

  // Get real-time monitoring data
  getRealTimeMetrics: superAdminProcedure
    .input(z.object({
      interval: z.enum(["5s", "10s", "30s", "1m", "5m"]).default("30s"),
      duration: z.number().min(10).max(300).default(60) // seconds
    }))
    .use(withAudit("monitoring.getRealTimeMetrics", "SYSTEM"))
    .query(async ({ ctx, input }) => {
      // This would return real-time metrics from the monitoring system
      // For now, return mock data
      return {
        timestamp: new Date(),
        interval: input.interval,
        metrics: {
          activeUsers: Math.floor(Math.random() * 100) + 50,
          activeOrganizations: Math.floor(Math.random() * 20) + 10,
          apiCalls: Math.floor(Math.random() * 1000) + 500,
          errors: Math.floor(Math.random() * 10),
          responseTime: Math.floor(Math.random() * 50) + 50,
          throughput: Math.floor(Math.random() * 100) + 200,
          memoryUsage: Math.floor(Math.random() * 20) + 60,
          cpuUsage: Math.floor(Math.random() * 30) + 40
        }
      };
    })
});

export type MonitoringRouter = typeof monitoringRouter;