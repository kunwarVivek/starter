import { z } from "zod";
import { protectedProcedure, router } from "../lib/trpc";
import { auditLog } from "../lib/audit";
import { AuditCategory, AuditSeverity, AuditStatus, ActorType } from "../../prisma/generated/client";

// Input validation schemas
const createAuditEventSchema = z.object({
  name: z.string().min(1, "Event name is required"),
  description: z.string().optional(),
  category: z.nativeEnum(AuditCategory),
  severity: z.nativeEnum(AuditSeverity).default("INFO"),
  metadata: z.record(z.any()).optional(),
});

const updateAuditEventSchema = z.object({
  id: z.string(),
  name: z.string().min(1, "Event name is required").optional(),
  description: z.string().optional(),
  category: z.nativeEnum(AuditCategory).optional(),
  severity: z.nativeEnum(AuditSeverity).optional(),
  metadata: z.record(z.any()).optional(),
  isActive: z.boolean().optional(),
});

const auditLogFiltersSchema = z.object({
  organizationId: z.string().optional(),
  actorId: z.string().optional(),
  resourceType: z.string().optional(),
  resourceId: z.string().optional(),
  eventId: z.string().optional(),
  category: z.nativeEnum(AuditCategory).optional(),
  severity: z.nativeEnum(AuditSeverity).optional(),
  status: z.nativeEnum(AuditStatus).optional(),
  startDate: z.date().optional(),
  endDate: z.date().optional(),
  limit: z.number().min(1).max(1000).default(50),
  offset: z.number().min(0).default(0),
  search: z.string().optional(),
});

const complianceReportSchema = z.object({
  organizationId: z.string(),
  reportType: z.enum(["COMPLIANCE", "SECURITY", "OPERATIONAL", "CUSTOM"]),
  startDate: z.date(),
  endDate: z.date(),
  includeDetails: z.boolean().default(true),
});

const auditConfigSchema = z.object({
  organizationId: z.string(),
  retentionDays: z.number().min(1).max(3650).default(365),
  enableRealTimeAlerts: z.boolean().default(true),
  alertThresholds: z.record(z.number()).default({}),
  complianceFlags: z.array(z.string()).default([]),
  autoExport: z.object({
    enabled: z.boolean().default(false),
    frequency: z.enum(["DAILY", "WEEKLY", "MONTHLY"]).default("WEEKLY"),
    format: z.enum(["JSON", "CSV", "PDF"]).default("JSON"),
  }).optional(),
});

export const auditRouter = router({
  // Audit Event APIs
  createAuditEvent: protectedProcedure
    .input(createAuditEventSchema)
    .mutation(async ({ ctx, input }) => {
      const event = await ctx.prisma.auditEvent.create({
        data: {
          name: input.name,
          description: input.description,
          category: input.category,
          severity: input.severity,
          metadata: input.metadata,
          isActive: true,
        },
      });

      // Log the creation of audit event
      await auditLog({
        prisma: ctx.prisma,
        eventName: "AUDIT_EVENT_CREATED",
        category: "SYSTEM",
        actorId: ctx.session.user.id,
        organizationId: ctx.session.user.organizationId,
        resourceType: "AUDIT_EVENT",
        resourceId: event.id,
        action: "CREATE",
        description: `Created audit event: ${event.name}`,
        details: { eventData: input },
      });

      return event;
    }),

  getAuditEvents: protectedProcedure
    .input(z.object({
      category: z.nativeEnum(AuditCategory).optional(),
      severity: z.nativeEnum(AuditSeverity).optional(),
      isActive: z.boolean().optional(),
      limit: z.number().min(1).max(100).default(20),
      offset: z.number().min(0).default(0),
    }))
    .query(async ({ ctx, input }) => {
      const events = await ctx.prisma.auditEvent.findMany({
        where: {
          category: input.category,
          severity: input.severity,
          isActive: input.isActive,
        },
        orderBy: { createdAt: "desc" },
        take: input.limit,
        skip: input.offset,
      });

      return events;
    }),

  updateAuditEvent: protectedProcedure
    .input(updateAuditEventSchema)
    .mutation(async ({ ctx, input }) => {
      const { id, ...updateData } = input;

      const event = await ctx.prisma.auditEvent.update({
        where: { id },
        data: updateData,
      });

      // Log the update
      await auditLog({
        prisma: ctx.prisma,
        eventName: "AUDIT_EVENT_UPDATED",
        category: "SYSTEM",
        actorId: ctx.session.user.id,
        organizationId: ctx.session.user.organizationId,
        resourceType: "AUDIT_EVENT",
        resourceId: event.id,
        action: "UPDATE",
        description: `Updated audit event: ${event.name}`,
        details: { updateData },
      });

      return event;
    }),

  deleteAuditEvent: protectedProcedure
    .input(z.object({ id: z.string() }))
    .mutation(async ({ ctx, input }) => {
      const event = await ctx.prisma.auditEvent.findUnique({
        where: { id: input.id },
      });

      if (!event) {
        throw new Error("Audit event not found");
      }

      await ctx.prisma.auditEvent.update({
        where: { id: input.id },
        data: { isActive: false },
      });

      // Log the deletion
      await auditLog({
        prisma: ctx.prisma,
        eventName: "AUDIT_EVENT_DELETED",
        category: "SYSTEM",
        actorId: ctx.session.user.id,
        organizationId: ctx.session.user.organizationId,
        resourceType: "AUDIT_EVENT",
        resourceId: input.id,
        action: "DELETE",
        description: `Deleted audit event: ${event.name}`,
      });

      return { success: true };
    }),

  // Audit Log APIs
  getAuditLogs: protectedProcedure
    .input(auditLogFiltersSchema)
    .query(async ({ ctx, input }) => {
      const where: any = {
        organizationId: input.organizationId,
        actorId: input.actorId,
        resourceType: input.resourceType,
        resourceId: input.resourceId,
        event: {
          category: input.category,
          severity: input.severity,
        },
        status: input.status,
        timestamp: {
          gte: input.startDate,
          lte: input.endDate,
        },
      };

      // Add search functionality
      if (input.search) {
        where.OR = [
          { description: { contains: input.search, mode: "insensitive" } },
          { resourceName: { contains: input.search, mode: "insensitive" } },
          { actorName: { contains: input.search, mode: "insensitive" } },
          { event: { name: { contains: input.search, mode: "insensitive" } } },
        ];
      }

      const [logs, total] = await Promise.all([
        ctx.prisma.auditLog.findMany({
          where,
          include: {
            event: true,
            organization: true,
          },
          orderBy: { timestamp: "desc" },
          take: input.limit,
          skip: input.offset,
        }),
        ctx.prisma.auditLog.count({ where }),
      ]);

      return {
        logs,
        pagination: {
          total,
          limit: input.limit,
          offset: input.offset,
          hasMore: (input.offset + input.limit) < total,
        },
      };
    }),

  getAuditStats: protectedProcedure
    .input(z.object({
      organizationId: z.string().optional(),
      startDate: z.date().optional(),
      endDate: z.date().optional(),
    }))
    .query(async ({ ctx, input }) => {
      const where = {
        organizationId: input.organizationId,
        timestamp: {
          gte: input.startDate,
          lte: input.endDate,
        },
      };

      const [
        totalLogs,
        errorLogs,
        securityEvents,
        userActions,
        categoryBreakdown,
        severityBreakdown,
        recentActivity,
      ] = await Promise.all([
        ctx.prisma.auditLog.count({ where }),
        ctx.prisma.auditLog.count({
          where: { ...where, status: "ERROR" }
        }),
        ctx.prisma.auditLog.count({
          where: {
            ...where,
            event: { category: "SECURITY" }
          }
        }),
        ctx.prisma.auditLog.count({
          where: {
            ...where,
            actorType: "USER"
          }
        }),
        ctx.prisma.auditLog.groupBy({
          by: ["event"],
          where,
          _count: { id: true },
          orderBy: { _count: { id: "desc" } },
          take: 10,
        }),
        ctx.prisma.auditLog.groupBy({
          by: ["status"],
          where,
          _count: { id: true },
        }),
        ctx.prisma.auditLog.findMany({
          where,
          include: { event: true },
          orderBy: { timestamp: "desc" },
          take: 20,
        }),
      ]);

      return {
        totalLogs,
        errorLogs,
        securityEvents,
        userActions,
        successRate: totalLogs > 0 ? ((totalLogs - errorLogs) / totalLogs) * 100 : 100,
        categoryBreakdown,
        severityBreakdown,
        recentActivity,
      };
    }),

  // Compliance Reporting APIs
  generateComplianceReport: protectedProcedure
    .input(complianceReportSchema)
    .mutation(async ({ ctx, input }) => {
      const { organizationId, reportType, startDate, endDate, includeDetails } = input;

      // Get audit logs for the period
      const logs = await ctx.prisma.auditLog.findMany({
        where: {
          organizationId,
          timestamp: {
            gte: startDate,
            lte: endDate,
          },
        },
        include: {
          event: true,
          organization: true,
        },
        orderBy: { timestamp: "desc" },
      });

      // Generate compliance metrics
      const complianceMetrics = {
        totalEvents: logs.length,
        securityEvents: logs.filter(log => log.event.category === "SECURITY").length,
        errorEvents: logs.filter(log => log.status === "ERROR").length,
        complianceFlags: logs.flatMap(log => log.complianceFlags),
        riskScore: logs.reduce((sum, log) => sum + log.riskScore, 0) / logs.length || 0,
        topResources: logs.reduce((acc, log) => {
          const key = `${log.resourceType}:${log.resourceId}`;
          acc[key] = (acc[key] || 0) + 1;
          return acc;
        }, {} as Record<string, number>),
      };

      // Create compliance report record
      const report = await ctx.prisma.auditLog.create({
        data: {
          eventId: "system-compliance-report", // This should reference an actual event
          actorId: ctx.session.user.id,
          actorType: "USER",
          organizationId,
          resourceType: "COMPLIANCE_REPORT",
          resourceId: `report-${Date.now()}`,
          action: "GENERATE",
          description: `Generated ${reportType} compliance report`,
          details: {
            reportType,
            dateRange: { startDate, endDate },
            metrics: complianceMetrics,
            logs: includeDetails ? logs : undefined,
          },
          status: "SUCCESS",
          timestamp: new Date(),
        },
      });

      return {
        report,
        metrics: complianceMetrics,
        summary: {
          period: `${startDate.toISOString()} to ${endDate.toISOString()}`,
          reportType,
          generatedAt: new Date().toISOString(),
        },
      };
    }),

  // Audit Configuration APIs
  getAuditConfig: protectedProcedure
    .input(z.object({ organizationId: z.string() }))
    .query(async ({ ctx, input }) => {
      // This would typically come from a configuration table
      // For now, return default configuration
      return {
        organizationId: input.organizationId,
        retentionDays: 365,
        enableRealTimeAlerts: true,
        alertThresholds: {
          ERROR: 5,
          CRITICAL: 1,
          SECURITY: 3,
        },
        complianceFlags: ["GDPR", "SOX", "HIPAA"],
        autoExport: {
          enabled: false,
          frequency: "WEEKLY",
          format: "JSON",
        },
      };
    }),

  updateAuditConfig: protectedProcedure
    .input(auditConfigSchema)
    .mutation(async ({ ctx, input }) => {
      // Log the configuration change
      await auditLog({
        prisma: ctx.prisma,
        eventName: "AUDIT_CONFIG_UPDATED",
        category: "SYSTEM",
        actorId: ctx.session.user.id,
        organizationId: input.organizationId,
        resourceType: "AUDIT_CONFIG",
        resourceId: input.organizationId,
        action: "UPDATE",
        description: "Updated audit configuration",
        details: { config: input },
      });

      // In a real implementation, this would update a configuration table
      return {
        success: true,
        config: input,
      };
    }),

  // Export APIs
  exportAuditLogs: protectedProcedure
    .input(z.object({
      organizationId: z.string(),
      format: z.enum(["JSON", "CSV", "PDF"]).default("JSON"),
      startDate: z.date(),
      endDate: z.date(),
      filters: auditLogFiltersSchema.optional(),
    }))
    .mutation(async ({ ctx, input }) => {
      const logs = await ctx.prisma.auditLog.findMany({
        where: {
          organizationId: input.organizationId,
          timestamp: {
            gte: input.startDate,
            lte: input.endDate,
          },
        },
        include: {
          event: true,
          organization: true,
        },
        orderBy: { timestamp: "desc" },
      });

      const exportData = {
        metadata: {
          organizationId: input.organizationId,
          exportDate: new Date().toISOString(),
          dateRange: {
            start: input.startDate.toISOString(),
            end: input.endDate.toISOString(),
          },
          totalRecords: logs.length,
          format: input.format,
        },
        logs: logs.map(log => ({
          id: log.id,
          timestamp: log.timestamp,
          event: log.event.name,
          category: log.event.category,
          severity: log.event.severity,
          actor: {
            id: log.actorId,
            name: log.actorName,
            type: log.actorType,
          },
          resource: {
            type: log.resourceType,
            id: log.resourceId,
            name: log.resourceName,
          },
          action: log.action,
          description: log.description,
          status: log.status,
          riskScore: log.riskScore,
          complianceFlags: log.complianceFlags,
          ipAddress: log.ipAddress,
          userAgent: log.userAgent,
        })),
      };

      // Log the export
      await auditLog({
        prisma: ctx.prisma,
        eventName: "AUDIT_LOGS_EXPORTED",
        category: "DATA_ACCESS",
        actorId: ctx.session.user.id,
        organizationId: input.organizationId,
        resourceType: "AUDIT_LOGS",
        resourceId: "export",
        action: "EXPORT",
        description: `Exported audit logs in ${input.format} format`,
        details: {
          format: input.format,
          dateRange: { start: input.startDate, end: input.endDate },
          recordCount: logs.length,
        },
      });

      return exportData;
    }),
});