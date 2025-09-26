import { TRPCError } from "@trpc/server";
import z from "zod";
import prisma from "../db";
import { router, adminProcedure, protectedProcedure, withAudit } from "../lib/trpc";
import { auditLog } from "../lib/audit";
import { WorkflowTemplateService, WorkflowTemplateConfig, TemplateCustomization } from "../lib/workflow-templates";
import { WorkflowEngine } from "../lib/workflow-engine";

// Input validation schemas
const createTemplateSchema = z.object({
  organizationId: z.string().optional(),
  name: z.string().min(1, "Name is required").max(100, "Name must be less than 100 characters"),
  description: z.string().optional(),
  triggerType: z.nativeEnum(require("../generated").WorkflowTriggerType),
  category: z.nativeEnum(require("../generated").WorkflowCategory).default("CUSTOM"),
  priority: z.nativeEnum(require("../generated").WorkflowPriority).default("MEDIUM"),
  tags: z.array(z.string()).default([]),
  config: z.record(z.any()).optional(),
  schema: z.record(z.any()).optional(),
  isPublic: z.boolean().default(false),
  isSystem: z.boolean().default(false),
  steps: z.array(z.object({
    name: z.string(),
    description: z.string().optional(),
    stepType: z.nativeEnum(require("../generated").WorkflowStepType),
    order: z.number(),
    config: z.record(z.any()).optional(),
    conditions: z.record(z.any()).optional(),
    retryPolicy: z.record(z.any()).optional(),
    timeout: z.number().default(300),
    isRequired: z.boolean().default(true),
    isActive: z.boolean().default(true),
  })),
  variables: z.array(z.object({
    name: z.string(),
    description: z.string().optional(),
    type: z.string(),
    defaultValue: z.any().optional(),
    isRequired: z.boolean().default(false),
    isSecret: z.boolean().default(false),
    validationRules: z.record(z.any()).optional(),
    isActive: z.boolean().default(true),
  })).optional(),
  triggers: z.array(z.object({
    triggerType: z.nativeEnum(require("../generated").WorkflowTriggerType),
    config: z.record(z.any()).optional(),
    isActive: z.boolean().default(true),
    scheduleExpression: z.string().optional(),
    timezone: z.string().default("UTC"),
    webhookUrl: z.string().optional(),
    webhookSecret: z.string().optional(),
    webhookMethod: z.string().default("POST"),
    eventType: z.string().optional(),
    eventSource: z.string().optional(),
  })).optional(),
});

const customizeTemplateSchema = z.object({
  templateId: z.string(),
  customName: z.string().optional(),
  customDescription: z.string().optional(),
  customConfig: z.record(z.any()).optional(),
  customSteps: z.array(z.object({
    name: z.string(),
    description: z.string().optional(),
    stepType: z.nativeEnum(require("../generated").WorkflowStepType),
    order: z.number(),
    config: z.record(z.any()).optional(),
    conditions: z.record(z.any()).optional(),
    retryPolicy: z.record(z.any()).optional(),
    timeout: z.number().default(300),
    isRequired: z.boolean().default(true),
    isActive: z.boolean().default(true),
  })).optional(),
  customVariables: z.array(z.object({
    name: z.string(),
    description: z.string().optional(),
    type: z.string(),
    defaultValue: z.any().optional(),
    isRequired: z.boolean().default(false),
    isSecret: z.boolean().default(false),
    validationRules: z.record(z.any()).optional(),
    isActive: z.boolean().default(true),
  })).optional(),
  customTriggers: z.array(z.object({
    triggerType: z.nativeEnum(require("../generated").WorkflowTriggerType),
    config: z.record(z.any()).optional(),
    isActive: z.boolean().default(true),
    scheduleExpression: z.string().optional(),
    timezone: z.string().default("UTC"),
    webhookUrl: z.string().optional(),
    webhookSecret: z.string().optional(),
    webhookMethod: z.string().default("POST"),
    eventType: z.string().optional(),
    eventSource: z.string().optional(),
  })).optional(),
  organizationId: z.string().optional(),
});

const workflowTemplateService = new WorkflowTemplateService(prisma, new WorkflowEngine(prisma));

export const workflowTemplatesRouter = router({
  // Get all workflow templates
  getAll: protectedProcedure
    .input(z.object({
      organizationId: z.string().optional(),
      category: z.nativeEnum(require("../generated").WorkflowCategory).optional(),
      isPublic: z.boolean().optional(),
      isSystem: z.boolean().optional(),
      tags: z.array(z.string()).optional(),
      limit: z.number().min(1).max(100).default(20),
      offset: z.number().min(0).default(0),
    }))
    .use(withAudit("workflowTemplates.getAll", "WORKFLOW_MANAGEMENT"))
    .query(async ({ ctx, input }) => {
      const { organizationId, category, isPublic, isSystem, tags, limit, offset } = input;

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
            message: "You don't have access to this organization's templates",
          });
        }
      }

      const result = await workflowTemplateService.getTemplates({
        organizationId,
        category,
        isPublic,
        isSystem,
        tags,
        limit,
        offset,
      });

      return result;
    }),

  // Get template by ID
  getById: protectedProcedure
    .input(z.object({ id: z.string() }))
    .use(withAudit("workflowTemplates.getById", "WORKFLOW_MANAGEMENT"))
    .query(async ({ ctx, input }) => {
      const { id } = input;

      const template = await workflowTemplateService.getTemplate(id);

      if (!template) {
        throw new TRPCError({
          code: "NOT_FOUND",
          message: "Workflow template not found",
        });
      }

      // Verify user has access to this organization
      if (template.organizationId) {
        const userRole = await prisma.userRole.findFirst({
          where: {
            userId: ctx.user.id,
            organizationId: template.organizationId,
            isActive: true,
          },
        });

        if (!userRole) {
          throw new TRPCError({
            code: "FORBIDDEN",
            message: "You don't have access to this template",
          });
        }
      }

      return { template };
    }),

  // Create workflow template
  create: adminProcedure
    .input(createTemplateSchema)
    .use(withAudit("workflowTemplates.create", "WORKFLOW_MANAGEMENT"))
    .mutation(async ({ ctx, input }) => {
      const {
        organizationId,
        name,
        description,
        triggerType,
        category,
        priority,
        tags,
        config,
        schema,
        isPublic,
        isSystem,
        steps,
        variables,
        triggers,
      } = input;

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
        const templateConfig: WorkflowTemplateConfig = {
          organizationId,
          name,
          description,
          triggerType,
          category,
          priority,
          tags,
          config,
          schema,
          isPublic,
          isSystem,
          steps,
          variables: variables || [],
          triggers: triggers || [],
        };

        const result = await workflowTemplateService.createTemplate(templateConfig);

        // Audit log
        await auditLog({
          prisma: ctx.prisma,
          eventName: "workflow_template.created",
          category: "WORKFLOW_MANAGEMENT",
          actorId: ctx.session.user.id,
          resourceType: "WorkflowTemplate",
          resourceId: result.template.id,
          action: "CREATE",
          description: `Workflow template ${result.template.name} created`,
          details: { category, isPublic, organizationId },
        });

        return { template: result.template, version: result.version };
      } catch (error) {
        throw new TRPCError({
          code: "INTERNAL_SERVER_ERROR",
          message: error instanceof Error ? error.message : "Failed to create workflow template",
        });
      }
    }),

  // Update workflow template
  update: adminProcedure
    .input(z.object({
      id: z.string(),
      name: z.string().min(1).max(100).optional(),
      description: z.string().optional(),
      triggerType: z.nativeEnum(require("../generated").WorkflowTriggerType).optional(),
      category: z.nativeEnum(require("../generated").WorkflowCategory).optional(),
      priority: z.nativeEnum(require("../generated").WorkflowPriority).optional(),
      tags: z.array(z.string()).optional(),
      config: z.record(z.any()).optional(),
      schema: z.record(z.any()).optional(),
      isPublic: z.boolean().optional(),
      isSystem: z.boolean().optional(),
      steps: z.array(z.object({
        name: z.string(),
        description: z.string().optional(),
        stepType: z.nativeEnum(require("../generated").WorkflowStepType),
        order: z.number(),
        config: z.record(z.any()).optional(),
        conditions: z.record(z.any()).optional(),
        retryPolicy: z.record(z.any()).optional(),
        timeout: z.number().default(300),
        isRequired: z.boolean().default(true),
        isActive: z.boolean().default(true),
      })).optional(),
      variables: z.array(z.object({
        name: z.string(),
        description: z.string().optional(),
        type: z.string(),
        defaultValue: z.any().optional(),
        isRequired: z.boolean().default(false),
        isSecret: z.boolean().default(false),
        validationRules: z.record(z.any()).optional(),
        isActive: z.boolean().default(true),
      })).optional(),
      triggers: z.array(z.object({
        triggerType: z.nativeEnum(require("../generated").WorkflowTriggerType),
        config: z.record(z.any()).optional(),
        isActive: z.boolean().default(true),
        scheduleExpression: z.string().optional(),
        timezone: z.string().default("UTC"),
        webhookUrl: z.string().optional(),
        webhookSecret: z.string().optional(),
        webhookMethod: z.string().default("POST"),
        eventType: z.string().optional(),
        eventSource: z.string().optional(),
      })).optional(),
    }))
    .use(withAudit("workflowTemplates.update", "WORKFLOW_MANAGEMENT"))
    .mutation(async ({ ctx, input }) => {
      const { id, ...updateData } = input;

      // Get existing template
      const existingTemplate = await workflowTemplateService.getTemplate(id);

      if (!existingTemplate) {
        throw new TRPCError({
          code: "NOT_FOUND",
          message: "Workflow template not found",
        });
      }

      // Verify user has access to this organization
      if (existingTemplate.organizationId) {
        const userRole = await prisma.userRole.findFirst({
          where: {
            userId: ctx.user.id,
            organizationId: existingTemplate.organizationId,
            isActive: true,
          },
        });

        if (!userRole) {
          throw new TRPCError({
            code: "FORBIDDEN",
            message: "You don't have access to this template",
          });
        }
      }

      try {
        const result = await workflowTemplateService.updateTemplateVersion(id, '1.1.0', updateData);

        // Audit log
        await auditLog({
          prisma: ctx.prisma,
          eventName: "workflow_template.updated",
          category: "WORKFLOW_MANAGEMENT",
          actorId: ctx.session.user.id,
          resourceType: "WorkflowTemplate",
          resourceId: id,
          action: "UPDATE",
          description: `Workflow template ${existingTemplate.name} updated`,
          details: { changes: Object.keys(updateData) },
        });

        return { template: result.template, version: result.version };
      } catch (error) {
        throw new TRPCError({
          code: "INTERNAL_SERVER_ERROR",
          message: error instanceof Error ? error.message : "Failed to update workflow template",
        });
      }
    }),

  // Delete workflow template
  delete: adminProcedure
    .input(z.object({ id: z.string() }))
    .use(withAudit("workflowTemplates.delete", "WORKFLOW_MANAGEMENT"))
    .mutation(async ({ ctx, input }) => {
      const { id } = input;

      // Get existing template
      const existingTemplate = await workflowTemplateService.getTemplate(id);

      if (!existingTemplate) {
        throw new TRPCError({
          code: "NOT_FOUND",
          message: "Workflow template not found",
        });
      }

      // Verify user has access to this organization
      if (existingTemplate.organizationId) {
        const userRole = await prisma.userRole.findFirst({
          where: {
            userId: ctx.user.id,
            organizationId: existingTemplate.organizationId,
            isActive: true,
          },
        });

        if (!userRole) {
          throw new TRPCError({
            code: "FORBIDDEN",
            message: "You don't have access to this template",
          });
        }
      }

      try {
        const success = await workflowTemplateService.deleteTemplate(id);

        if (!success) {
          throw new TRPCError({
            code: "INTERNAL_SERVER_ERROR",
            message: "Failed to delete workflow template",
          });
        }

        // Audit log
        await auditLog({
          prisma: ctx.prisma,
          eventName: "workflow_template.deleted",
          category: "WORKFLOW_MANAGEMENT",
          actorId: ctx.session.user.id,
          resourceType: "WorkflowTemplate",
          resourceId: id,
          action: "DELETE",
          description: `Workflow template ${existingTemplate.name} deleted`,
        });

        return { success: true };
      } catch (error) {
        throw new TRPCError({
          code: "INTERNAL_SERVER_ERROR",
          message: error instanceof Error ? error.message : "Failed to delete workflow template",
        });
      }
    }),

  // Create workflow from template
  createFromTemplate: adminProcedure
    .input(customizeTemplateSchema)
    .use(withAudit("workflowTemplates.createFromTemplate", "WORKFLOW_MANAGEMENT"))
    .mutation(async ({ ctx, input }) => {
      const {
        templateId,
        customName,
        customDescription,
        customConfig,
        customSteps,
        customVariables,
        customTriggers,
        organizationId,
      } = input;

      // Get template
      const template = await workflowTemplateService.getTemplate(templateId);

      if (!template) {
        throw new TRPCError({
          code: "NOT_FOUND",
          message: "Workflow template not found",
        });
      }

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
        const customization: TemplateCustomization = {
          templateId,
          customName,
          customDescription,
          customConfig,
          customSteps,
          customVariables,
          customTriggers,
          organizationId,
        };

        const workflow = await workflowTemplateService.createFromTemplate(customization);

        // Audit log
        await auditLog({
          prisma: ctx.prisma,
          eventName: "workflow.created_from_template",
          category: "WORKFLOW_MANAGEMENT",
          actorId: ctx.session.user.id,
          resourceType: "Workflow",
          resourceId: workflow.id,
          action: "CREATE",
          description: `Workflow created from template ${template.name}`,
          details: { templateId, organizationId },
        });

        return { workflow };
      } catch (error) {
        throw new TRPCError({
          code: "INTERNAL_SERVER_ERROR",
          message: error instanceof Error ? error.message : "Failed to create workflow from template",
        });
      }
    }),

  // Clone workflow template
  clone: adminProcedure
    .input(z.object({
      templateId: z.string(),
      newName: z.string().min(1, "New name is required"),
      organizationId: z.string().optional(),
    }))
    .use(withAudit("workflowTemplates.clone", "WORKFLOW_MANAGEMENT"))
    .mutation(async ({ ctx, input }) => {
      const { templateId, newName, organizationId } = input;

      // Get template
      const template = await workflowTemplateService.getTemplate(templateId);

      if (!template) {
        throw new TRPCError({
          code: "NOT_FOUND",
          message: "Workflow template not found",
        });
      }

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
        const result = await workflowTemplateService.cloneTemplate(templateId, newName, organizationId);

        // Audit log
        await auditLog({
          prisma: ctx.prisma,
          eventName: "workflow_template.cloned",
          category: "WORKFLOW_MANAGEMENT",
          actorId: ctx.session.user.id,
          resourceType: "WorkflowTemplate",
          resourceId: result.template.id,
          action: "CREATE",
          description: `Workflow template ${newName} cloned from ${template.name}`,
          details: { originalTemplateId: templateId, organizationId },
        });

        return { template: result.template, version: result.version };
      } catch (error) {
        throw new TRPCError({
          code: "INTERNAL_SERVER_ERROR",
          message: error instanceof Error ? error.message : "Failed to clone workflow template",
        });
      }
    }),

  // Get template usage statistics
  getUsageStats: protectedProcedure
    .input(z.object({ templateId: z.string() }))
    .use(withAudit("workflowTemplates.getUsageStats", "WORKFLOW_MANAGEMENT"))
    .query(async ({ ctx, input }) => {
      const { templateId } = input;

      const template = await workflowTemplateService.getTemplate(templateId);

      if (!template) {
        throw new TRPCError({
          code: "NOT_FOUND",
          message: "Workflow template not found",
        });
      }

      // Verify user has access to this organization
      if (template.organizationId) {
        const userRole = await prisma.userRole.findFirst({
          where: {
            userId: ctx.user.id,
            organizationId: template.organizationId,
            isActive: true,
          },
        });

        if (!userRole) {
          throw new TRPCError({
            code: "FORBIDDEN",
            message: "You don't have access to this template",
          });
        }
      }

      try {
        const stats = await workflowTemplateService.getTemplateUsageStats(templateId);
        return { stats };
      } catch (error) {
        throw new TRPCError({
          code: "INTERNAL_SERVER_ERROR",
          message: error instanceof Error ? error.message : "Failed to get template usage statistics",
        });
      }
    }),

  // Publish template version
  publishVersion: adminProcedure
    .input(z.object({
      templateId: z.string(),
      version: z.string(),
    }))
    .use(withAudit("workflowTemplates.publishVersion", "WORKFLOW_MANAGEMENT"))
    .mutation(async ({ ctx, input }) => {
      const { templateId, version } = input;

      const template = await workflowTemplateService.getTemplate(templateId);

      if (!template) {
        throw new TRPCError({
          code: "NOT_FOUND",
          message: "Workflow template not found",
        });
      }

      // Verify user has access to this organization
      if (template.organizationId) {
        const userRole = await prisma.userRole.findFirst({
          where: {
            userId: ctx.user.id,
            organizationId: template.organizationId,
            isActive: true,
          },
        });

        if (!userRole) {
          throw new TRPCError({
            code: "FORBIDDEN",
            message: "You don't have access to this template",
          });
        }
      }

      try {
        const success = await workflowTemplateService.publishTemplateVersion(templateId, version);

        if (!success) {
          throw new TRPCError({
            code: "INTERNAL_SERVER_ERROR",
            message: "Failed to publish template version",
          });
        }

        // Audit log
        await auditLog({
          prisma: ctx.prisma,
          eventName: "workflow_template_version.published",
          category: "WORKFLOW_MANAGEMENT",
          actorId: ctx.session.user.id,
          resourceType: "WorkflowTemplate",
          resourceId: templateId,
          action: "UPDATE",
          description: `Template version ${version} published`,
          details: { version },
        });

        return { success: true };
      } catch (error) {
        throw new TRPCError({
          code: "INTERNAL_SERVER_ERROR",
          message: error instanceof Error ? error.message : "Failed to publish template version",
        });
      }
    }),
});

export type WorkflowTemplatesRouter = typeof workflowTemplatesRouter;