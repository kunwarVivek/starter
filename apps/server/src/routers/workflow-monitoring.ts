import { TRPCError } from "@trpc/server";
import z from "zod";
import prisma from "../db";
import { router, adminProcedure, protectedProcedure, withAudit } from "../lib/trpc";
import { auditLog } from "../lib/audit";
import { WorkflowMonitoringService, WorkflowAlert } from "../lib/workflow-monitoring";
import { WorkflowEngine } from "../lib/workflow-engine";

// Input validation schemas
const timeRangeSchema = z.object({
  start: z.date(),
  end: z.date(),
});

const workflowMonitoringService = new WorkflowMonitoringService(prisma, new WorkflowEngine(prisma));

export const workflowMonitoringRouter = router({
  // Get workflow metrics
  getWorkflowMetrics: protectedProcedure
    .input(z.object({
      organizationId: z.string().optional(),
      timeRange: timeRangeSchema.optional(),
    }))
    .use(withAudit("workflowMonitoring.getWorkflowMetrics", "WORKFLOW_MANAGEMENT"))
    .query(async ({ ctx, input }) => {
      const { organizationId, timeRange } = input;

      // Verify user has access to this organization
      if (organizationId) {
        const userRole = await prisma.userRole.findFirst({
          where: {
            userId: ctx.user.id,
            organizationId,
            isActive: true,
          },
        });

        if (!userRole) {
          throw new TRPCError({
            code: "FORBIDDEN",
            message: "You don't have access to this organization",
          });
        }
      }

      try {
        const metrics = await workflowMonitoringService.getWorkflowMetrics(organizationId, timeRange);
        return { metrics };
      } catch (error) {
        throw new TRPCError({
          code: "INTERNAL_SERVER_ERROR",
          message: error instanceof Error ? error.message : "Failed to get workflow metrics",
        });
      }
    }),

  // Get workflow performance
  getWorkflowPerformance: protectedProcedure
    .input(z.object({
      workflowId: z.string(),
      timeRange: timeRangeSchema.optional(),
    }))
    .use(withAudit("workflowMonitoring.getWorkflowPerformance", "WORKFLOW_MANAGEMENT"))
    .query(async ({ ctx, input }) => {
      const { workflowId, timeRange } = input;

      // Get workflow
      const workflow = await prisma.workflow.findUnique({
        where: { id: workflowId },
      });

      if (!workflow) {
        throw new TRPCError({
          code: "NOT_FOUND",
          message: "Workflow not found",
        });
      }

      // Verify user has access to this organization
      if (workflow.organizationId) {
        const userRole = await prisma.userRole.findFirst({
          where: {
            userId: ctx.user.id,
            organizationId: workflow.organizationId,
            isActive: true,
          },
        });

        if (!userRole) {
          throw new TRPCError({
            code: "FORBIDDEN",
            message: "You don't have access to this workflow",
          });
        }
      }

      try {
        const performance = await workflowMonitoringService.getWorkflowPerformance(workflowId, timeRange);
        return { performance };
      } catch (error) {
        throw new TRPCError({
          code: "INTERNAL_SERVER_ERROR",
          message: error instanceof Error ? error.message : "Failed to get workflow performance",
        });
      }
    }),

  // Get real-time status
  getRealtimeStatus: protectedProcedure
    .input(z.object({
      organizationId: z.string().optional(),
    }))
    .use(withAudit("workflowMonitoring.getRealtimeStatus", "WORKFLOW_MANAGEMENT"))
    .query(async ({ ctx, input }) => {
      const { organizationId } = input;

      // Verify user has access to this organization
      if (organizationId) {
        const userRole = await prisma.userRole.findFirst({
          where: {
            userId: ctx.user.id,
            organizationId,
            isActive: true,
          },
        });

        if (!userRole) {
          throw new TRPCError({
            code: "FORBIDDEN",
            message: "You don't have access to this organization",
          });
        }
      }

      try {
        const status = await workflowMonitoringService.getRealtimeStatus(organizationId);
        return { status };
      } catch (error) {
        throw new TRPCError({
          code: "INTERNAL_SERVER_ERROR",
          message: error instanceof Error ? error.message : "Failed to get real-time status",
        });
      }
    }),

  // Create alert
  createAlert: adminProcedure
    .input(z.object({
      type: z.enum(['performance', 'error', 'resource', 'business']),
      severity: z.enum(['info', 'warning', 'error', 'critical']),
      title: z.string(),
      description: z.string(),
      workflowId: z.string().optional(),
      executionId: z.string().optional(),
      stepId: z.string().optional(),
      threshold: z.number(),
      actualValue: z.number(),
    }))
    .use(withAudit("workflowMonitoring.createAlert", "WORKFLOW_MANAGEMENT"))
    .mutation(async ({ ctx, input }) => {
      const {
        type,
        severity,
        title,
        description,
        workflowId,
        executionId,
        stepId,
        threshold,
        actualValue,
      } = input;

      try {
        const alert = await workflowMonitoringService.createAlert({
          type,
          severity,
          title,
          description,
          workflowId,
          executionId,
          stepId,
          threshold,
          actualValue,
        });

        // Audit log
        await auditLog({
          prisma: ctx.prisma,
          eventName: "workflow_alert.created",
          category: "WORKFLOW_MANAGEMENT",
          actorId: ctx.session.user.id,
          resourceType: "WorkflowAlert",
          resourceId: alert.id,
          action: "CREATE",
          description: `Alert created: ${alert.title}`,
          details: {
            type: alert.type,
            severity: alert.severity,
            threshold: alert.threshold,
            actualValue: alert.actualValue,
          },
        });

        return { alert };
      } catch (error) {
        throw new TRPCError({
          code: "INTERNAL_SERVER_ERROR",
          message: error instanceof Error ? error.message : "Failed to create alert",
        });
      }
    }),

  // Get active alerts
  getActiveAlerts: protectedProcedure
    .input(z.object({
      organizationId: z.string().optional(),
      severity: z.enum(['info', 'warning', 'error', 'critical']).optional(),
    }))
    .use(withAudit("workflowMonitoring.getActiveAlerts", "WORKFLOW_MANAGEMENT"))
    .query(async ({ ctx, input }) => {
      const { organizationId, severity } = input;

      // Verify user has access to this organization
      if (organizationId) {
        const userRole = await prisma.userRole.findFirst({
          where: {
            userId: ctx.user.id,
            organizationId,
            isActive: true,
          },
        });

        if (!userRole) {
          throw new TRPCError({
            code: "FORBIDDEN",
            message: "You don't have access to this organization",
          });
        }
      }

      try {
        const alerts = await workflowMonitoringService.getActiveAlerts(organizationId, severity);
        return { alerts };
      } catch (error) {
        throw new TRPCError({
          code: "INTERNAL_SERVER_ERROR",
          message: error instanceof Error ? error.message : "Failed to get active alerts",
        });
      }
    }),

  // Resolve alert
  resolveAlert: adminProcedure
    .input(z.object({
      alertId: z.string(),
    }))
    .use(withAudit("workflowMonitoring.resolveAlert", "WORKFLOW_MANAGEMENT"))
    .mutation(async ({ ctx, input }) => {
      const { alertId } = input;

      try {
        const success = await workflowMonitoringService.resolveAlert(alertId, ctx.user.id);

        if (!success) {
          throw new TRPCError({
            code: "INTERNAL_SERVER_ERROR",
            message: "Failed to resolve alert",
          });
        }

        // Audit log
        await auditLog({
          prisma: ctx.prisma,
          eventName: "workflow_alert.resolved",
          category: "WORKFLOW_MANAGEMENT",
          actorId: ctx.session.user.id,
          resourceType: "WorkflowAlert",
          resourceId: alertId,
          action: "UPDATE",
          description: `Alert ${alertId} resolved`,
        });

        return { success: true };
      } catch (error) {
        throw new TRPCError({
          code: "INTERNAL_SERVER_ERROR",
          message: error instanceof Error ? error.message : "Failed to resolve alert",
        });
      }
    }),

  // Generate performance report
  generatePerformanceReport: adminProcedure
    .input(z.object({
      workflowId: z.string(),
      timeRange: timeRangeSchema,
    }))
    .use(withAudit("workflowMonitoring.generatePerformanceReport", "WORKFLOW_MANAGEMENT"))
    .query(async ({ ctx, input }) => {
      const { workflowId, timeRange } = input;

      // Get workflow
      const workflow = await prisma.workflow.findUnique({
        where: { id: workflowId },
      });

      if (!workflow) {
        throw new TRPCError({
          code: "NOT_FOUND",
          message: "Workflow not found",
        });
      }

      // Verify user has access to this organization
      if (workflow.organizationId) {
        const userRole = await prisma.userRole.findFirst({
          where: {
            userId: ctx.user.id,
            organizationId: workflow.organizationId,
            isActive: true,
          },
        });

        if (!userRole) {
          throw new TRPCError({
            code: "FORBIDDEN",
            message: "You don't have access to this workflow",
          });
        }
      }

      try {
        const report = await workflowMonitoringService.generatePerformanceReport(workflowId, timeRange);
        return { report };
      } catch (error) {
        throw new TRPCError({
          code: "INTERNAL_SERVER_ERROR",
          message: error instanceof Error ? error.message : "Failed to generate performance report",
        });
      }
    }),

  // Export workflow logs
  exportWorkflowLogs: adminProcedure
    .input(z.object({
      workflowId: z.string(),
      timeRange: timeRangeSchema,
      format: z.enum(['json', 'csv']).default('json'),
    }))
    .use(withAudit("workflowMonitoring.exportWorkflowLogs", "WORKFLOW_MANAGEMENT"))
    .query(async ({ ctx, input }) => {
      const { workflowId, timeRange, format } = input;

      // Get workflow
      const workflow = await prisma.workflow.findUnique({
        where: { id: workflowId },
      });

      if (!workflow) {
        throw new TRPCError({
          code: "NOT_FOUND",
          message: "Workflow not found",
        });
      }

      // Verify user has access to this organization
      if (workflow.organizationId) {
        const userRole = await prisma.userRole.findFirst({
          where: {
            userId: ctx.user.id,
            organizationId: workflow.organizationId,
            isActive: true,
          },
        });

        if (!userRole) {
          throw new TRPCError({
            code: "FORBIDDEN",
            message: "You don't have access to this workflow",
          });
        }
      }

      try {
        const exportData = await workflowMonitoringService.exportWorkflowLogs(workflowId, timeRange, format);

        // Audit log
        await auditLog({
          prisma: ctx.prisma,
          eventName: "workflow_logs.exported",
          category: "WORKFLOW_MANAGEMENT",
          actorId: ctx.session.user.id,
          resourceType: "Workflow",
          resourceId: workflowId,
          action: "EXPORT",
          description: `Workflow logs exported in ${format} format`,
          details: {
            timeRange,
            format,
          },
        });

        return exportData;
      } catch (error) {
        throw new TRPCError({
          code: "INTERNAL_SERVER_ERROR",
          message: error instanceof Error ? error.message : "Failed to export workflow logs",
        });
      }
    }),

  // Get workflow execution timeline
  getExecutionTimeline: protectedProcedure
    .input(z.object({
      workflowId: z.string(),
      limit: z.number().min(1).max(100).default(50),
      offset: z.number().min(0).default(0),
    }))
    .use(withAudit("workflowMonitoring.getExecutionTimeline", "WORKFLOW_MANAGEMENT"))
    .query(async ({ ctx, input }) => {
      const { workflowId, limit, offset } = input;

      // Get workflow
      const workflow = await prisma.workflow.findUnique({
        where: { id: workflowId },
      });

      if (!workflow) {
        throw new TRPCError({
          code: "NOT_FOUND",
          message: "Workflow not found",
        });
      }

      // Verify user has access to this organization
      if (workflow.organizationId) {
        const userRole = await prisma.userRole.findFirst({
          where: {
            userId: ctx.user.id,
            organizationId: workflow.organizationId,
            isActive: true,
          },
        });

        if (!userRole) {
          throw new TRPCError({
            code: "FORBIDDEN",
            message: "You don't have access to this workflow",
          });
        }
      }

      // Get execution timeline
      const executions = await prisma.workflowExecution.findMany({
        where: { workflowId },
        include: {
          stepExecutions: {
            select: {
              id: true,
              status: true,
              startedAt: true,
              completedAt: true,
              duration: true,
              step: {
                select: {
                  id: true,
                  name: true,
                  stepType: true,
                },
              },
            },
          },
          logs: {
            select: {
              id: true,
              level: true,
              message: true,
              timestamp: true,
              source: true,
            },
            orderBy: { timestamp: 'asc' },
          },
        },
        orderBy: { createdAt: 'desc' },
        take: limit,
        skip: offset,
      });

      return {
        workflowId,
        executions,
        total: executions.length,
        hasMore: offset + limit < executions.length,
      };
    }),

  // Get error summary
  getErrorSummary: protectedProcedure
    .input(z.object({
      organizationId: z.string().optional(),
      timeRange: timeRangeSchema.optional(),
      limit: z.number().min(1).max(50).default(20),
    }))
    .use(withAudit("workflowMonitoring.getErrorSummary", "WORKFLOW_MANAGEMENT"))
    .query(async ({ ctx, input }) => {
      const { organizationId, timeRange, limit } = input;

      // Verify user has access to this organization
      if (organizationId) {
        const userRole = await prisma.userRole.findFirst({
          where: {
            userId: ctx.user.id,
            organizationId,
            isActive: true,
          },
        });

        if (!userRole) {
          throw new TRPCError({
            code: "FORBIDDEN",
            message: "You don't have access to this organization",
          });
        }
      }

      // Get error logs
      const errorLogs = await prisma.workflowExecutionLog.findMany({
        where: {
          level: { in: ['ERROR', 'CRITICAL'] },
          ...(organizationId && {
            execution: {
              organizationId,
            },
          }),
          ...(timeRange && {
            timestamp: {
              gte: timeRange.start,
              lte: timeRange.end,
            },
          }),
        },
        include: {
          execution: {
            select: {
              id: true,
              executionId: true,
              status: true,
              workflow: {
                select: {
                  id: true,
                  name: true,
                },
              },
            },
          },
        },
        orderBy: { timestamp: 'desc' },
        take: limit,
      });

      // Group errors by type and message
      const errorGroups = new Map<string, {
        count: number;
        lastOccurrence: Date;
        executions: Set<string>;
        workflows: Set<string>;
      }>();

      for (const log of errorLogs) {
        const key = `${log.level}:${log.message}`;
        const existing = errorGroups.get(key);

        if (existing) {
          existing.count++;
          if (log.timestamp > existing.lastOccurrence) {
            existing.lastOccurrence = log.timestamp;
          }
          if (log.execution) {
            existing.executions.add(log.execution.id);
            if (log.execution.workflow) {
              existing.workflows.add(log.execution.workflow.id);
            }
          }
        } else {
          errorGroups.set(key, {
            count: 1,
            lastOccurrence: log.timestamp,
            executions: new Set(log.execution ? [log.execution.id] : []),
            workflows: new Set(log.execution?.workflow ? [log.execution.workflow.id] : []),
          });
        }
      }

      const errorSummary = Array.from(errorGroups.entries()).map(([key, data]) => {
        const [level, message] = key.split(':', 2);
        return {
          errorType: level,
          errorMessage: message,
          frequency: data.count,
          lastOccurrence: data.lastOccurrence,
          affectedExecutions: data.executions.size,
          affectedWorkflows: data.workflows.size,
          severity: level === 'CRITICAL' ? 'critical' : 'high',
        };
      });

      return {
        errorSummary: errorSummary.sort((a, b) => b.frequency - a.frequency),
        totalErrors: errorLogs.length,
        uniqueErrors: errorGroups.size,
      };
    }),

  // Get system health
  getSystemHealth: protectedProcedure
    .use(withAudit("workflowMonitoring.getSystemHealth", "WORKFLOW_MANAGEMENT"))
    .query(async () => {
      try {
        const health = await workflowMonitoringService['getSystemHealth']();
        return { health };
      } catch (error) {
        throw new TRPCError({
          code: "INTERNAL_SERVER_ERROR",
          message: error instanceof Error ? error.message : "Failed to get system health",
        });
      }
    }),

  // Cleanup old monitoring data
  cleanupOldData: adminProcedure
    .input(z.object({
      retentionDays: z.number().min(1).max(365).default(30),
    }))
    .use(withAudit("workflowMonitoring.cleanupOldData", "WORKFLOW_MANAGEMENT"))
    .mutation(async ({ ctx, input }) => {
      const { retentionDays } = input;

      try {
        await workflowMonitoringService.cleanupOldData(retentionDays);

        // Audit log
        await auditLog({
          prisma: ctx.prisma,
          eventName: "monitoring_data.cleaned",
          category: "WORKFLOW_MANAGEMENT",
          actorId: ctx.session.user.id,
          resourceType: "System",
          resourceId: "monitoring",
          action: "CLEANUP",
          description: `Old monitoring data cleaned up (retention: ${retentionDays} days)`,
          details: { retentionDays },
        });

        return { success: true, retentionDays };
      } catch (error) {
        throw new TRPCError({
          code: "INTERNAL_SERVER_ERROR",
          message: error instanceof Error ? error.message : "Failed to cleanup old data",
        });
      }
    }),
});

export type WorkflowMonitoringRouter = typeof workflowMonitoringRouter;