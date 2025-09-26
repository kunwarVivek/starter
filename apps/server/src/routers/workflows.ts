import { TRPCError } from "@trpc/server";
import z from "zod";
import prisma from "../db";
import { router, adminProcedure, protectedProcedure, withAudit } from "../lib/trpc";
import { auditLog } from "../lib/audit";
import { WorkflowEngine, WorkflowContext } from "../lib/workflow-engine";

// Input validation schemas
const createWorkflowSchema = z.object({
  organizationId: z.string().optional(),
  name: z.string().min(1, "Name is required").max(100, "Name must be less than 100 characters"),
  description: z.string().optional(),
  triggerType: z.nativeEnum(require("../generated").WorkflowTriggerType),
  config: z.record(z.any()).optional(),
  category: z.nativeEnum(require("../generated").WorkflowCategory).default("CUSTOM"),
  priority: z.nativeEnum(require("../generated").WorkflowPriority).default("MEDIUM"),
  tags: z.array(z.string()).default([]),
  maxRetries: z.number().min(0).max(10).default(3),
  timeout: z.number().min(1).max(3600).default(3600),
  concurrencyLimit: z.number().min(1).max(100).default(1),
  templateId: z.string().optional(),
});

const updateWorkflowSchema = z.object({
  id: z.string(),
  name: z.string().min(1).max(100).optional(),
  description: z.string().optional(),
  triggerType: z.nativeEnum(require("../generated").WorkflowTriggerType).optional(),
  config: z.record(z.any()).optional(),
  category: z.nativeEnum(require("../generated").WorkflowCategory).optional(),
  priority: z.nativeEnum(require("../generated").WorkflowPriority).optional(),
  tags: z.array(z.string()).optional(),
  maxRetries: z.number().min(0).max(10).optional(),
  timeout: z.number().min(1).max(3600).optional(),
  concurrencyLimit: z.number().min(1).max(100).optional(),
  status: z.nativeEnum(require("../generated").WorkflowStatus).optional(),
  isActive: z.boolean().optional(),
});

const executeWorkflowSchema = z.object({
  workflowId: z.string(),
  parameters: z.record(z.any()).optional(),
  metadata: z.record(z.any()).optional(),
});

const createWorkflowTemplateSchema = z.object({
  organizationId: z.string().optional(),
  name: z.string().min(1, "Name is required").max(100, "Name must be less than 100 characters"),
  description: z.string().optional(),
  triggerType: z.nativeEnum(require("../generated").WorkflowTriggerType),
  config: z.record(z.any()).optional(),
  schema: z.record(z.any()).optional(),
  category: z.nativeEnum(require("../generated").WorkflowCategory).default("CUSTOM"),
  tags: z.array(z.string()).default([]),
  isPublic: z.boolean().default(false),
});

const workflowEngine = new WorkflowEngine(prisma);

export const workflowsRouter = router({
  // Get all workflows for an organization
  getAll: protectedProcedure
    .input(z.object({
      organizationId: z.string().optional(),
      category: z.nativeEnum(require("../generated").WorkflowCategory).optional(),
      status: z.nativeEnum(require("../generated").WorkflowStatus).optional(),
      isActive: z.boolean().optional(),
      limit: z.number().min(1).max(100).default(20),
      offset: z.number().min(0).default(0),
    }))
    .use(withAudit("workflows.getAll", "WORKFLOW_MANAGEMENT"))
    .query(async ({ ctx, input }) => {
      const { organizationId, category, status, isActive, limit, offset } = input;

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
            message: "You don't have access to this organization's workflows",
          });
        }
      }

      const where: any = {
        ...(organizationId && { organizationId }),
        ...(category && { category }),
        ...(status && { status }),
        ...(isActive !== undefined && { isActive }),
      };

      const [workflows, total] = await Promise.all([
        prisma.workflow.findMany({
          where,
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
            template: {
              select: {
                id: true,
                name: true,
              },
            },
            _count: {
              select: {
                executions: true,
              },
            },
          },
          take: limit,
          skip: offset,
          orderBy: { createdAt: "desc" },
        }),
        prisma.workflow.count({ where }),
      ]);

      return {
        workflows,
        total,
        hasMore: offset + limit < total,
      };
    }),

  // Get workflow by ID
  getById: protectedProcedure
    .input(z.object({ id: z.string() }))
    .use(withAudit("workflows.getById", "WORKFLOW_MANAGEMENT"))
    .query(async ({ ctx, input }) => {
      const { id } = input;

      const workflow = await prisma.workflow.findUnique({
        where: { id },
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
          template: {
            select: {
              id: true,
              name: true,
              description: true,
            },
          },
          steps: {
            where: { isActive: true },
            orderBy: { order: "asc" },
          },
          triggers: {
            where: { isActive: true },
          },
          variables: {
            where: { isActive: true },
          },
          executions: {
            take: 10,
            orderBy: { createdAt: "desc" },
            include: {
              _count: {
                select: {
                  stepExecutions: true,
                },
              },
            },
          },
        },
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

      return { workflow };
    }),

  // Create workflow
  create: adminProcedure
    .input(createWorkflowSchema)
    .use(withAudit("workflows.create", "WORKFLOW_MANAGEMENT"))
    .mutation(async ({ ctx, input }) => {
      const {
        organizationId,
        name,
        description,
        triggerType,
        config,
        category,
        priority,
        tags,
        maxRetries,
        timeout,
        concurrencyLimit,
        templateId,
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

      // Check if template exists
      if (templateId) {
        const template = await prisma.workflowTemplate.findUnique({
          where: { id: templateId },
        });

        if (!template) {
          throw new TRPCError({
            code: "NOT_FOUND",
            message: "Workflow template not found",
          });
        }
      }

      // Create workflow
      const workflow = await prisma.workflow.create({
        data: {
          organizationId,
          name,
          description,
          triggerType,
          config,
          category,
          priority,
          tags,
          maxRetries,
          timeout,
          concurrencyLimit,
          status: "DRAFT",
          isActive: false,
          templateId,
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
          template: {
            select: {
              id: true,
              name: true,
            },
          },
        },
      });

      // Audit log
      await auditLog({
        prisma: ctx.prisma,
        eventName: "workflow.created",
        category: "WORKFLOW_MANAGEMENT",
        actorId: ctx.session.user.id,
        resourceType: "Workflow",
        resourceId: workflow.id,
        action: "CREATE",
        description: `Workflow ${workflow.name} created`,
        details: { category, priority, organizationId },
      });

      return { workflow };
    }),

  // Update workflow
  update: adminProcedure
    .input(updateWorkflowSchema)
    .use(withAudit("workflows.update", "WORKFLOW_MANAGEMENT"))
    .mutation(async ({ ctx, input }) => {
      const {
        id,
        name,
        description,
        triggerType,
        config,
        category,
        priority,
        tags,
        maxRetries,
        timeout,
        concurrencyLimit,
        status,
        isActive,
      } = input;

      // Get existing workflow
      const existingWorkflow = await prisma.workflow.findUnique({
        where: { id },
      });

      if (!existingWorkflow) {
        throw new TRPCError({
          code: "NOT_FOUND",
          message: "Workflow not found",
        });
      }

      // Verify user has access to this organization
      if (existingWorkflow.organizationId) {
        const userRole = await prisma.userRole.findFirst({
          where: {
            userId: ctx.user.id,
            organizationId: existingWorkflow.organizationId,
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

      // Update workflow
      const updatedWorkflow = await prisma.workflow.update({
        where: { id },
        data: {
          ...(name && { name }),
          ...(description !== undefined && { description }),
          ...(triggerType && { triggerType }),
          ...(config && { config }),
          ...(category && { category }),
          ...(priority && { priority }),
          ...(tags && { tags }),
          ...(maxRetries !== undefined && { maxRetries }),
          ...(timeout !== undefined && { timeout }),
          ...(concurrencyLimit !== undefined && { concurrencyLimit }),
          ...(status && { status }),
          ...(isActive !== undefined && { isActive }),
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
          template: {
            select: {
              id: true,
              name: true,
            },
          },
        },
      });

      // Audit log
      await auditLog({
        prisma: ctx.prisma,
        eventName: "workflow.updated",
        category: "WORKFLOW_MANAGEMENT",
        actorId: ctx.session.user.id,
        resourceType: "Workflow",
        resourceId: updatedWorkflow.id,
        action: "UPDATE",
        description: `Workflow ${updatedWorkflow.name} updated`,
        details: { changes: { name, status, isActive } },
      });

      return { workflow: updatedWorkflow };
    }),

  // Delete workflow
  delete: adminProcedure
    .input(z.object({ id: z.string() }))
    .use(withAudit("workflows.delete", "WORKFLOW_MANAGEMENT"))
    .mutation(async ({ ctx, input }) => {
      const { id } = input;

      // Get existing workflow
      const existingWorkflow = await prisma.workflow.findUnique({
        where: { id },
      });

      if (!existingWorkflow) {
        throw new TRPCError({
          code: "NOT_FOUND",
          message: "Workflow not found",
        });
      }

      // Verify user has access to this organization
      if (existingWorkflow.organizationId) {
        const userRole = await prisma.userRole.findFirst({
          where: {
            userId: ctx.user.id,
            organizationId: existingWorkflow.organizationId,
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

      // Check if workflow has executions
      const executionCount = await prisma.workflowExecution.count({
        where: { workflowId: id },
      });

      if (executionCount > 0) {
        throw new TRPCError({
          code: "CONFLICT",
          message: `Cannot delete workflow that has ${executionCount} executions`,
        });
      }

      // Soft delete workflow
      await prisma.workflow.update({
        where: { id },
        data: {
          status: "ARCHIVED",
          isActive: false,
          updatedAt: new Date(),
        },
      });

      // Audit log
      await auditLog({
        prisma: ctx.prisma,
        eventName: "workflow.deleted",
        category: "WORKFLOW_MANAGEMENT",
        actorId: ctx.session.user.id,
        resourceType: "Workflow",
        resourceId: id,
        action: "DELETE",
        description: `Workflow ${existingWorkflow.name} deleted`,
      });

      return { success: true };
    }),

  // Execute workflow
  execute: protectedProcedure
    .input(executeWorkflowSchema)
    .use(withAudit("workflows.execute", "WORKFLOW_MANAGEMENT"))
    .mutation(async ({ ctx, input }) => {
      const { workflowId, parameters, metadata } = input;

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

      // Execute workflow
      const result = await workflowEngine.executeWorkflow(workflowId, {
        organizationId: workflow.organizationId || undefined,
        userId: ctx.user.id,
        parameters,
        metadata,
      }, ctx.user.id);

      // Audit log
      await auditLog({
        prisma: ctx.prisma,
        eventName: "workflow.execution_triggered",
        category: "WORKFLOW_MANAGEMENT",
        actorId: ctx.session.user.id,
        resourceType: "Workflow",
        resourceId: workflowId,
        action: "EXECUTE",
        description: `Workflow ${workflow.name} execution triggered`,
        details: { executionId: result.executionId, success: result.success },
      });

      return result;
    }),

  // Get workflow execution status
  getExecutionStatus: protectedProcedure
    .input(z.object({ executionId: z.string() }))
    .use(withAudit("workflows.getExecutionStatus", "WORKFLOW_MANAGEMENT"))
    .query(async ({ ctx, input }) => {
      const { executionId } = input;

      const execution = await workflowEngine.getExecutionStatus(executionId);

      if (!execution) {
        throw new TRPCError({
          code: "NOT_FOUND",
          message: "Workflow execution not found",
        });
      }

      // Verify user has access to this organization
      if (execution.organizationId) {
        const userRole = await prisma.userRole.findFirst({
          where: {
            userId: ctx.user.id,
            organizationId: execution.organizationId,
            isActive: true,
          },
        });

        if (!userRole) {
          throw new TRPCError({
            code: "FORBIDDEN",
            message: "You don't have access to this workflow execution",
          });
        }
      }

      return { execution };
    }),

  // Cancel workflow execution
  cancelExecution: protectedProcedure
    .input(z.object({ executionId: z.string(), reason: z.string().optional() }))
    .use(withAudit("workflows.cancelExecution", "WORKFLOW_MANAGEMENT"))
    .mutation(async ({ ctx, input }) => {
      const { executionId, reason } = input;

      const execution = await workflowEngine.getExecutionStatus(executionId);

      if (!execution) {
        throw new TRPCError({
          code: "NOT_FOUND",
          message: "Workflow execution not found",
        });
      }

      // Verify user has access to this organization
      if (execution.organizationId) {
        const userRole = await prisma.userRole.findFirst({
          where: {
            userId: ctx.user.id,
            organizationId: execution.organizationId,
            isActive: true,
          },
        });

        if (!userRole) {
          throw new TRPCError({
            code: "FORBIDDEN",
            message: "You don't have access to this workflow execution",
          });
        }
      }

      const success = await workflowEngine.cancelExecution(executionId, reason);

      // Audit log
      await auditLog({
        prisma: ctx.prisma,
        eventName: "workflow.execution_cancelled",
        category: "WORKFLOW_MANAGEMENT",
        actorId: ctx.session.user.id,
        resourceType: "WorkflowExecution",
        resourceId: executionId,
        action: "CANCEL",
        description: `Workflow execution cancelled`,
        details: { reason },
      });

      return { success };
    }),

  // Retry workflow execution
  retryExecution: protectedProcedure
    .input(z.object({ executionId: z.string() }))
    .use(withAudit("workflows.retryExecution", "WORKFLOW_MANAGEMENT"))
    .mutation(async ({ ctx, input }) => {
      const { executionId } = input;

      const execution = await workflowEngine.getExecutionStatus(executionId);

      if (!execution) {
        throw new TRPCError({
          code: "NOT_FOUND",
          message: "Workflow execution not found",
        });
      }

      // Verify user has access to this organization
      if (execution.organizationId) {
        const userRole = await prisma.userRole.findFirst({
          where: {
            userId: ctx.user.id,
            organizationId: execution.organizationId,
            isActive: true,
          },
        });

        if (!userRole) {
          throw new TRPCError({
            code: "FORBIDDEN",
            message: "You don't have access to this workflow execution",
          });
        }
      }

      const result = await workflowEngine.retryExecution(executionId);

      // Audit log
      await auditLog({
        prisma: ctx.prisma,
        eventName: "workflow.execution_retried",
        category: "WORKFLOW_MANAGEMENT",
        actorId: ctx.session.user.id,
        resourceType: "WorkflowExecution",
        resourceId: executionId,
        action: "RETRY",
        description: `Workflow execution retried`,
        details: { success: result.success },
      });

      return result;
    }),

  // Get workflow templates
  getTemplates: protectedProcedure
    .input(z.object({
      organizationId: z.string().optional(),
      category: z.nativeEnum(require("../generated").WorkflowCategory).optional(),
      isPublic: z.boolean().optional(),
      limit: z.number().min(1).max(100).default(20),
      offset: z.number().min(0).default(0),
    }))
    .use(withAudit("workflows.getTemplates", "WORKFLOW_MANAGEMENT"))
    .query(async ({ ctx, input }) => {
      const { organizationId, category, isPublic, limit, offset } = input;

      const where: any = {
        isActive: true,
        ...(organizationId && { organizationId }),
        ...(category && { category }),
        ...(isPublic !== undefined && { isPublic }),
      };

      const [templates, total] = await Promise.all([
        prisma.workflowTemplate.findMany({
          where,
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
          take: limit,
          skip: offset,
          orderBy: { createdAt: "desc" },
        }),
        prisma.workflowTemplate.count({ where }),
      ]);

      return {
        templates,
        total,
        hasMore: offset + limit < total,
      };
    }),

  // Create workflow template
  createTemplate: adminProcedure
    .input(createWorkflowTemplateSchema)
    .use(withAudit("workflows.createTemplate", "WORKFLOW_MANAGEMENT"))
    .mutation(async ({ ctx, input }) => {
      const {
        organizationId,
        name,
        description,
        triggerType,
        config,
        schema,
        category,
        tags,
        isPublic,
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

      // Create workflow template
      const template = await prisma.workflowTemplate.create({
        data: {
          organizationId,
          name,
          description,
          triggerType,
          config,
          schema,
          category,
          tags,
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
        eventName: "workflow_template.created",
        category: "WORKFLOW_MANAGEMENT",
        actorId: ctx.session.user.id,
        resourceType: "WorkflowTemplate",
        resourceId: template.id,
        action: "CREATE",
        description: `Workflow template ${template.name} created`,
        details: { category, isPublic, organizationId },
      });

      return { template };
    }),
});

export type WorkflowsRouter = typeof workflowsRouter;