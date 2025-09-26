import { TRPCError } from "@trpc/server";
import z from "zod";
import prisma from "../db";
import { router, superAdminProcedure, adminProcedure, protectedProcedure, withAudit } from "../lib/trpc";
import { auditLog } from "../lib/audit";
import { TenantLifecycleService, TenantLifecycleEvent, TenantScalingConfig, TenantMaintenanceWindow } from "../lib/tenant-lifecycle";
import { WorkflowEngine } from "../lib/workflow-engine";

// Input validation schemas
const lifecycleEventSchema = z.object({
  organizationId: z.string(),
  eventType: z.enum(['activate', 'deactivate', 'suspend', 'terminate', 'scale_up', 'scale_down', 'maintenance']),
  reason: z.string().optional(),
  metadata: z.record(z.any()).optional(),
  scheduledFor: z.date().optional(),
  triggeredBy: z.string(),
});

const scalingConfigSchema = z.object({
  organizationId: z.string(),
  targetTier: z.enum(['free', 'pro', 'enterprise']),
  maxUsers: z.number().min(1),
  maxTeams: z.number().min(1),
  features: z.array(z.string()),
  immediate: z.boolean().default(true),
  scheduledFor: z.date().optional(),
  triggeredBy: z.string(),
});

const maintenanceWindowSchema = z.object({
  organizationId: z.string(),
  startTime: z.date(),
  endTime: z.date(),
  description: z.string(),
  notifyUsers: z.boolean().default(true),
  createdBy: z.string(),
});

const tenantLifecycleService = new TenantLifecycleService(prisma, new WorkflowEngine(prisma));

export const tenantLifecycleRouter = router({
  // Activate tenant
  activateTenant: adminProcedure
    .input(lifecycleEventSchema)
    .use(withAudit("tenantLifecycle.activateTenant", "ORGANIZATION_MANAGEMENT"))
    .mutation(async ({ ctx, input }) => {
      try {
        const success = await tenantLifecycleService.activateTenant(input);

        if (!success) {
          throw new TRPCError({
            code: "INTERNAL_SERVER_ERROR",
            message: "Failed to activate tenant",
          });
        }

        // Audit log
        await auditLog({
          prisma: ctx.prisma,
          eventName: "tenant.activated",
          category: "ORGANIZATION_MANAGEMENT",
          actorId: ctx.session.user.id,
          resourceType: "Organization",
          resourceId: input.organizationId,
          action: "ACTIVATE",
          description: `Tenant activated`,
          details: { reason: input.reason },
        });

        return { success: true };
      } catch (error) {
        throw new TRPCError({
          code: "INTERNAL_SERVER_ERROR",
          message: error instanceof Error ? error.message : "Failed to activate tenant",
        });
      }
    }),

  // Deactivate tenant
  deactivateTenant: adminProcedure
    .input(lifecycleEventSchema)
    .use(withAudit("tenantLifecycle.deactivateTenant", "ORGANIZATION_MANAGEMENT"))
    .mutation(async ({ ctx, input }) => {
      try {
        const success = await tenantLifecycleService.deactivateTenant(input);

        if (!success) {
          throw new TRPCError({
            code: "INTERNAL_SERVER_ERROR",
            message: "Failed to deactivate tenant",
          });
        }

        // Audit log
        await auditLog({
          prisma: ctx.prisma,
          eventName: "tenant.deactivated",
          category: "ORGANIZATION_MANAGEMENT",
          actorId: ctx.session.user.id,
          resourceType: "Organization",
          resourceId: input.organizationId,
          action: "DEACTIVATE",
          description: `Tenant deactivated`,
          details: { reason: input.reason },
        });

        return { success: true };
      } catch (error) {
        throw new TRPCError({
          code: "INTERNAL_SERVER_ERROR",
          message: error instanceof Error ? error.message : "Failed to deactivate tenant",
        });
      }
    }),

  // Suspend tenant
  suspendTenant: adminProcedure
    .input(lifecycleEventSchema)
    .use(withAudit("tenantLifecycle.suspendTenant", "ORGANIZATION_MANAGEMENT"))
    .mutation(async ({ ctx, input }) => {
      try {
        const success = await tenantLifecycleService.suspendTenant(input);

        if (!success) {
          throw new TRPCError({
            code: "INTERNAL_SERVER_ERROR",
            message: "Failed to suspend tenant",
          });
        }

        // Audit log
        await auditLog({
          prisma: ctx.prisma,
          eventName: "tenant.suspended",
          category: "ORGANIZATION_MANAGEMENT",
          actorId: ctx.session.user.id,
          resourceType: "Organization",
          resourceId: input.organizationId,
          action: "SUSPEND",
          description: `Tenant suspended`,
          details: { reason: input.reason },
        });

        return { success: true };
      } catch (error) {
        throw new TRPCError({
          code: "INTERNAL_SERVER_ERROR",
          message: error instanceof Error ? error.message : "Failed to suspend tenant",
        });
      }
    }),

  // Terminate tenant
  terminateTenant: superAdminProcedure
    .input(lifecycleEventSchema)
    .use(withAudit("tenantLifecycle.terminateTenant", "ORGANIZATION_MANAGEMENT"))
    .mutation(async ({ ctx, input }) => {
      try {
        const success = await tenantLifecycleService.terminateTenant(input);

        if (!success) {
          throw new TRPCError({
            code: "INTERNAL_SERVER_ERROR",
            message: "Failed to terminate tenant",
          });
        }

        // Audit log
        await auditLog({
          prisma: ctx.prisma,
          eventName: "tenant.terminated",
          category: "ORGANIZATION_MANAGEMENT",
          actorId: ctx.session.user.id,
          resourceType: "Organization",
          resourceId: input.organizationId,
          action: "TERMINATE",
          description: `Tenant terminated`,
          details: { reason: input.reason },
        });

        return { success: true };
      } catch (error) {
        throw new TRPCError({
          code: "INTERNAL_SERVER_ERROR",
          message: error instanceof Error ? error.message : "Failed to terminate tenant",
        });
      }
    }),

  // Scale tenant
  scaleTenant: adminProcedure
    .input(scalingConfigSchema)
    .use(withAudit("tenantLifecycle.scaleTenant", "ORGANIZATION_MANAGEMENT"))
    .mutation(async ({ ctx, input }) => {
      try {
        const success = await tenantLifecycleService.scaleTenant(input);

        if (!success) {
          throw new TRPCError({
            code: "INTERNAL_SERVER_ERROR",
            message: "Failed to scale tenant",
          });
        }

        // Audit log
        await auditLog({
          prisma: ctx.prisma,
          eventName: "tenant.scaled",
          category: "ORGANIZATION_MANAGEMENT",
          actorId: ctx.session.user.id,
          resourceType: "Organization",
          resourceId: input.organizationId,
          action: "SCALE",
          description: `Tenant scaled to ${input.targetTier} tier`,
          details: {
            targetTier: input.targetTier,
            maxUsers: input.maxUsers,
            maxTeams: input.maxTeams,
            immediate: input.immediate,
          },
        });

        return { success: true };
      } catch (error) {
        throw new TRPCError({
          code: "INTERNAL_SERVER_ERROR",
          message: error instanceof Error ? error.message : "Failed to scale tenant",
        });
      }
    }),

  // Schedule maintenance
  scheduleMaintenance: adminProcedure
    .input(maintenanceWindowSchema)
    .use(withAudit("tenantLifecycle.scheduleMaintenance", "ORGANIZATION_MANAGEMENT"))
    .mutation(async ({ ctx, input }) => {
      try {
        const success = await tenantLifecycleService.scheduleMaintenance(input);

        if (!success) {
          throw new TRPCError({
            code: "INTERNAL_SERVER_ERROR",
            message: "Failed to schedule maintenance",
          });
        }

        // Audit log
        await auditLog({
          prisma: ctx.prisma,
          eventName: "maintenance.scheduled",
          category: "ORGANIZATION_MANAGEMENT",
          actorId: ctx.session.user.id,
          resourceType: "Organization",
          resourceId: input.organizationId,
          action: "MAINTENANCE",
          description: `Maintenance scheduled`,
          details: {
            startTime: input.startTime,
            endTime: input.endTime,
            description: input.description,
            notifyUsers: input.notifyUsers,
          },
        });

        return { success: true };
      } catch (error) {
        throw new TRPCError({
          code: "INTERNAL_SERVER_ERROR",
          message: error instanceof Error ? error.message : "Failed to schedule maintenance",
        });
      }
    }),

  // Get tenant health status
  getTenantHealth: protectedProcedure
    .input(z.object({ organizationId: z.string() }))
    .use(withAudit("tenantLifecycle.getTenantHealth", "ORGANIZATION_MANAGEMENT"))
    .query(async ({ ctx, input }) => {
      const { organizationId } = input;

      // Verify user has access to this organization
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

      try {
        const health = await tenantLifecycleService.getTenantHealth(organizationId);
        return health;
      } catch (error) {
        throw new TRPCError({
          code: "INTERNAL_SERVER_ERROR",
          message: error instanceof Error ? error.message : "Failed to get tenant health",
        });
      }
    }),

  // Get lifecycle history
  getLifecycleHistory: protectedProcedure
    .input(z.object({
      organizationId: z.string(),
      limit: z.number().min(1).max(100).default(20),
      offset: z.number().min(0).default(0),
    }))
    .use(withAudit("tenantLifecycle.getLifecycleHistory", "ORGANIZATION_MANAGEMENT"))
    .query(async ({ ctx, input }) => {
      const { organizationId, limit, offset } = input;

      // Verify user has access to this organization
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

      try {
        const history = await tenantLifecycleService.getLifecycleHistory(organizationId);
        return {
          history: history.slice(offset, offset + limit),
          total: history.length,
          hasMore: offset + limit < history.length,
        };
      } catch (error) {
        throw new TRPCError({
          code: "INTERNAL_SERVER_ERROR",
          message: error instanceof Error ? error.message : "Failed to get lifecycle history",
        });
      }
    }),

  // Get tenant statistics
  getTenantStats: superAdminProcedure
    .use(withAudit("tenantLifecycle.getTenantStats", "ORGANIZATION_MANAGEMENT"))
    .query(async () => {
      const [
        totalOrganizations,
        activeOrganizations,
        suspendedOrganizations,
        terminatedOrganizations,
        organizationsByTier,
        recentLifecycleEvents,
      ] = await Promise.all([
        prisma.organization.count(),
        prisma.organization.count({
          where: { status: "ACTIVE", isActive: true },
        }),
        prisma.organization.count({
          where: { status: "SUSPENDED" },
        }),
        prisma.organization.count({
          where: { status: "DELETED" },
        }),
        prisma.organization.groupBy({
          by: ["subscriptionTier"],
          _count: true,
        }),
        prisma.auditLog.findMany({
          where: {
            resourceType: "Organization",
            event: {
              category: "ORGANIZATION_MANAGEMENT",
            },
          },
          include: {
            organization: {
              select: {
                id: true,
                name: true,
                slug: true,
              },
            },
          },
          orderBy: { timestamp: "desc" },
          take: 10,
        }),
      ]);

      return {
        totalOrganizations,
        activeOrganizations,
        suspendedOrganizations,
        terminatedOrganizations,
        organizationsByTier: organizationsByTier.map(tier => ({
          tier: tier.subscriptionTier,
          count: tier._count,
        })),
        recentLifecycleEvents,
      };
    }),

  // Get maintenance schedule
  getMaintenanceSchedule: protectedProcedure
    .input(z.object({
      organizationId: z.string().optional(),
      limit: z.number().min(1).max(100).default(20),
      offset: z.number().min(0).default(0),
    }))
    .use(withAudit("tenantLifecycle.getMaintenanceSchedule", "ORGANIZATION_MANAGEMENT"))
    .query(async ({ ctx, input }) => {
      const { organizationId, limit, offset } = input;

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

      // This would return scheduled maintenance windows
      // For now, return empty array as this would require additional database schema
      const maintenanceWindows = [];

      return {
        maintenanceWindows: maintenanceWindows.slice(offset, offset + limit),
        total: maintenanceWindows.length,
        hasMore: offset + limit < maintenanceWindows.length,
      };
    }),

  // Bulk lifecycle operations
  bulkLifecycleOperation: superAdminProcedure
    .input(z.object({
      organizationIds: z.array(z.string()),
      operation: z.enum(['activate', 'deactivate', 'suspend', 'terminate']),
      reason: z.string().optional(),
      triggeredBy: z.string(),
    }))
    .use(withAudit("tenantLifecycle.bulkLifecycleOperation", "ORGANIZATION_MANAGEMENT"))
    .mutation(async ({ ctx, input }) => {
      const { organizationIds, operation, reason, triggeredBy } = input;
      const results = [];
      const errors = [];

      for (const organizationId of organizationIds) {
        try {
          const event: TenantLifecycleEvent = {
            organizationId,
            eventType: operation,
            reason,
            triggeredBy,
          };

          let success = false;
          switch (operation) {
            case 'activate':
              success = await tenantLifecycleService.activateTenant(event);
              break;
            case 'deactivate':
              success = await tenantLifecycleService.deactivateTenant(event);
              break;
            case 'suspend':
              success = await tenantLifecycleService.suspendTenant(event);
              break;
            case 'terminate':
              success = await tenantLifecycleService.terminateTenant(event);
              break;
          }

          if (success) {
            results.push({ organizationId, success: true });

            // Audit log for successful operation
            await auditLog({
              prisma: ctx.prisma,
              eventName: `tenant.${operation}d`,
              category: "ORGANIZATION_MANAGEMENT",
              actorId: ctx.session.user.id,
              resourceType: "Organization",
              resourceId: organizationId,
              action: operation.toUpperCase() as any,
              description: `Bulk ${operation} operation completed`,
              details: { reason },
            });
          } else {
            errors.push({ organizationId, error: `Failed to ${operation} tenant` });
          }
        } catch (error) {
          errors.push({
            organizationId,
            error: error instanceof Error ? error.message : `Failed to ${operation} tenant`,
          });
        }
      }

      return {
        results,
        errors,
        summary: {
          total: organizationIds.length,
          successful: results.length,
          failed: errors.length,
        },
      };
    }),
});

export type TenantLifecycleRouter = typeof tenantLifecycleRouter;