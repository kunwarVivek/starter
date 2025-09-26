import { TRPCError } from "@trpc/server";
import z from "zod";
import prisma from "../db";
import { router, superAdminProcedure, adminProcedure, protectedProcedure, withAudit } from "../lib/trpc";
import { auditLog } from "../lib/audit";
import { TenantProvisioningService, TenantProvisioningConfig } from "../lib/tenant-provisioning";
import { WorkflowEngine } from "../lib/workflow-engine";

// Input validation schemas
const provisionTenantSchema = z.object({
  organizationName: z.string().min(1, "Organization name is required"),
  slug: z.string().min(1, "Slug is required").regex(/^[a-z0-9-]+$/, "Slug can only contain lowercase letters, numbers, and hyphens"),
  domain: z.string().url().optional(),
  description: z.string().optional(),
  subscriptionTier: z.enum(["free", "pro", "enterprise"]).default("free"),
  maxUsers: z.number().min(1).default(5),
  maxTeams: z.number().min(1).default(1),
  industry: z.string().optional(),
  companySize: z.enum(["1-10", "11-50", "51-200", "201-1000", "1000+"]).optional(),
  adminUser: z.object({
    name: z.string().min(1, "Admin name is required"),
    email: z.string().email("Invalid email format"),
    password: z.string().min(8, "Password must be at least 8 characters").optional(),
  }),
  features: z.array(z.string()).optional(),
  settings: z.record(z.any()).optional(),
});

const bulkProvisionTenantsSchema = z.object({
  tenants: z.array(provisionTenantSchema),
  batchSize: z.number().min(1).max(10).default(5),
});

const tenantProvisioningService = new TenantProvisioningService(prisma, new WorkflowEngine(prisma));

export const tenantProvisioningRouter = router({
  // Provision single tenant
  provisionTenant: superAdminProcedure
    .input(provisionTenantSchema)
    .use(withAudit("tenantProvisioning.provisionTenant", "ORGANIZATION_MANAGEMENT"))
    .mutation(async ({ ctx, input }) => {
      try {
        const result = await tenantProvisioningService.provisionTenant(input);

        if (!result.success) {
          throw new TRPCError({
            code: "INTERNAL_SERVER_ERROR",
            message: result.error || "Tenant provisioning failed",
          });
        }

        // Create provisioning workflow if it doesn't exist
        await tenantProvisioningService.createProvisioningWorkflow(result.organizationId!);

        // Audit log
        await auditLog({
          prisma: ctx.prisma,
          eventName: "tenant.provisioned",
          category: "ORGANIZATION_MANAGEMENT",
          actorId: ctx.session.user.id,
          resourceType: "Organization",
          resourceId: result.organizationId!,
          action: "CREATE",
          description: `Tenant ${input.organizationName} provisioned successfully`,
          details: {
            subscriptionTier: input.subscriptionTier,
            maxUsers: input.maxUsers,
            maxTeams: input.maxTeams,
          },
        });

        return {
          success: true,
          organizationId: result.organizationId,
          details: result.details,
        };
      } catch (error) {
        throw new TRPCError({
          code: "INTERNAL_SERVER_ERROR",
          message: error instanceof Error ? error.message : "Tenant provisioning failed",
        });
      }
    }),

  // Bulk provision tenants
  bulkProvisionTenants: superAdminProcedure
    .input(bulkProvisionTenantsSchema)
    .use(withAudit("tenantProvisioning.bulkProvisionTenants", "ORGANIZATION_MANAGEMENT"))
    .mutation(async ({ ctx, input }) => {
      const { tenants, batchSize } = input;
      const results = [];
      const errors = [];

      // Process tenants in batches
      for (let i = 0; i < tenants.length; i += batchSize) {
        const batch = tenants.slice(i, i + batchSize);

        for (const tenant of batch) {
          try {
            const result = await tenantProvisioningService.provisionTenant(tenant);

            if (result.success) {
              // Create provisioning workflow
              await tenantProvisioningService.createProvisioningWorkflow(result.organizationId!);

              results.push({
                organizationName: tenant.organizationName,
                organizationId: result.organizationId,
                success: true,
              });

              // Audit log for successful provisioning
              await auditLog({
                prisma: ctx.prisma,
                eventName: "tenant.provisioned",
                category: "ORGANIZATION_MANAGEMENT",
                actorId: ctx.session.user.id,
                resourceType: "Organization",
                resourceId: result.organizationId!,
                action: "CREATE",
                description: `Tenant ${tenant.organizationName} provisioned successfully`,
                details: {
                  subscriptionTier: tenant.subscriptionTier,
                  maxUsers: tenant.maxUsers,
                  maxTeams: tenant.maxTeams,
                },
              });
            } else {
              errors.push({
                organizationName: tenant.organizationName,
                error: result.error,
              });
            }
          } catch (error) {
            errors.push({
              organizationName: tenant.organizationName,
              error: error instanceof Error ? error.message : "Unknown error",
            });
          }
        }
      }

      return {
        results,
        errors,
        summary: {
          total: tenants.length,
          successful: results.length,
          failed: errors.length,
        },
      };
    }),

  // Get tenant provisioning status
  getProvisioningStatus: protectedProcedure
    .input(z.object({ organizationId: z.string() }))
    .use(withAudit("tenantProvisioning.getProvisioningStatus", "ORGANIZATION_MANAGEMENT"))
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

      // Get organization
      const organization = await prisma.organization.findUnique({
        where: { id: organizationId },
        include: {
          _count: {
            select: {
              users: true,
              teams: true,
              roles: true,
              integrations: true,
            },
          },
        },
      });

      if (!organization) {
        throw new TRPCError({
          code: "NOT_FOUND",
          message: "Organization not found",
        });
      }

      // Get organization settings
      const settings = await prisma.organizationSetting.findUnique({
        where: { organizationId },
      });

      // Check provisioning completion
      const provisioningCompleted = organization.settings?.provisioningCompleted || false;

      return {
        organization,
        settings,
        provisioningCompleted,
        stats: {
          users: organization._count.users,
          teams: organization._count.teams,
          roles: organization._count.roles,
          integrations: organization._count.integrations,
        },
      };
    }),

  // Rollback tenant provisioning
  rollbackProvisioning: superAdminProcedure
    .input(z.object({ organizationId: z.string() }))
    .use(withAudit("tenantProvisioning.rollbackProvisioning", "ORGANIZATION_MANAGEMENT"))
    .mutation(async ({ ctx, input }) => {
      const { organizationId } = input;

      try {
        const success = await tenantProvisioningService.rollbackProvisioning(organizationId);

        if (!success) {
          throw new TRPCError({
            code: "INTERNAL_SERVER_ERROR",
            message: "Failed to rollback tenant provisioning",
          });
        }

        // Audit log
        await auditLog({
          prisma: ctx.prisma,
          eventName: "tenant.provisioning_rolled_back",
          category: "ORGANIZATION_MANAGEMENT",
          actorId: ctx.session.user.id,
          resourceType: "Organization",
          resourceId: organizationId,
          action: "DELETE",
          description: "Tenant provisioning rolled back",
        });

        return { success: true };
      } catch (error) {
        throw new TRPCError({
          code: "INTERNAL_SERVER_ERROR",
          message: error instanceof Error ? error.message : "Failed to rollback tenant provisioning",
        });
      }
    }),

  // Execute provisioning workflow
  executeProvisioningWorkflow: adminProcedure
    .input(z.object({
      organizationId: z.string(),
      config: provisionTenantSchema,
    }))
    .use(withAudit("tenantProvisioning.executeProvisioningWorkflow", "WORKFLOW_MANAGEMENT"))
    .mutation(async ({ ctx, input }) => {
      const { organizationId, config } = input;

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
        const result = await tenantProvisioningService.executeProvisioningWorkflow(organizationId, config);

        // Audit log
        await auditLog({
          prisma: ctx.prisma,
          eventName: "tenant.provisioning_workflow_executed",
          category: "WORKFLOW_MANAGEMENT",
          actorId: ctx.session.user.id,
          resourceType: "WorkflowExecution",
          resourceId: result.executionId || "unknown",
          action: "EXECUTE",
          description: "Tenant provisioning workflow executed",
          details: {
            organizationId,
            success: result.success,
          },
        });

        return result;
      } catch (error) {
        throw new TRPCError({
          code: "INTERNAL_SERVER_ERROR",
          message: error instanceof Error ? error.message : "Failed to execute provisioning workflow",
        });
      }
    }),

  // Get provisioning templates
  getProvisioningTemplates: protectedProcedure
    .use(withAudit("tenantProvisioning.getProvisioningTemplates", "ORGANIZATION_MANAGEMENT"))
    .query(async () => {
      const templates = await prisma.workflowTemplate.findMany({
        where: {
          category: "TENANT_PROVISIONING",
          isActive: true,
        },
        include: {
          organization: {
            select: {
              id: true,
              name: true,
              slug: true,
            },
          },
          createdByUser: {
            select: {
              id: true,
              name: true,
              email: true,
            },
          },
          _count: {
            select: {
              workflows: true,
            },
          },
        },
        orderBy: { createdAt: "desc" },
      });

      return { templates };
    }),

  // Create provisioning template
  createProvisioningTemplate: adminProcedure
    .input(z.object({
      organizationId: z.string().optional(),
      name: z.string().min(1, "Name is required"),
      description: z.string().optional(),
      config: z.record(z.any()),
      isPublic: z.boolean().default(false),
    }))
    .use(withAudit("tenantProvisioning.createProvisioningTemplate", "WORKFLOW_MANAGEMENT"))
    .mutation(async ({ ctx, input }) => {
      const { organizationId, name, description, config, isPublic } = input;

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

      const template = await prisma.workflowTemplate.create({
        data: {
          organizationId,
          name,
          description,
          triggerType: "TENANT_CREATED",
          config,
          category: "TENANT_PROVISIONING",
          isActive: true,
          isPublic,
          createdBy: ctx.user.id,
          createdAt: new Date(),
          updatedAt: new Date(),
        },
        include: {
          organization: {
            select: {
              id: true,
              name: true,
              slug: true,
            },
          },
          createdByUser: {
            select: {
              id: true,
              name: true,
              email: true,
            },
          },
        },
      });

      // Audit log
      await auditLog({
        prisma: ctx.prisma,
        eventName: "tenant.provisioning_template_created",
        category: "WORKFLOW_MANAGEMENT",
        actorId: ctx.session.user.id,
        resourceType: "WorkflowTemplate",
        resourceId: template.id,
        action: "CREATE",
        description: `Tenant provisioning template ${template.name} created`,
        details: { isPublic, organizationId },
      });

      return { template };
    }),

  // Get provisioning statistics
  getProvisioningStats: superAdminProcedure
    .use(withAudit("tenantProvisioning.getProvisioningStats", "ORGANIZATION_MANAGEMENT"))
    .query(async () => {
      const [
        totalOrganizations,
        activeOrganizations,
        provisioningCompleted,
        failedProvisioning,
        organizationsByTier,
        recentProvisioning,
      ] = await Promise.all([
        prisma.organization.count(),
        prisma.organization.count({
          where: { status: "ACTIVE", isActive: true },
        }),
        prisma.organization.count({
          where: {
            settings: {
              path: ["provisioningCompleted"],
              equals: true,
            },
          },
        }),
        prisma.auditLog.count({
          where: {
            event: {
              name: "tenant.provisioning_failed",
            },
          },
        }),
        prisma.organization.groupBy({
          by: ["subscriptionTier"],
          _count: true,
        }),
        prisma.auditLog.findMany({
          where: {
            event: {
              name: "tenant.provisioned",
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
        provisioningCompleted,
        failedProvisioning,
        organizationsByTier: organizationsByTier.map(tier => ({
          tier: tier.subscriptionTier,
          count: tier._count,
        })),
        recentProvisioning,
      };
    }),
});

export type TenantProvisioningRouter = typeof tenantProvisioningRouter;