import { TRPCError } from "@trpc/server";
import z from "zod";
import prisma from "../db";
import { router, adminProcedure, protectedProcedure, publicProcedure, withAudit } from "../lib/trpc";
import { auditLog } from "../lib/audit";
import { WorkflowIntegrationService, WebhookPayload, ApiCallConfig, EventFilter } from "../lib/workflow-integration";
import { WorkflowEngine } from "../lib/workflow-engine";

// Input validation schemas
const webhookPayloadSchema = z.object({
  id: z.string(),
  event: z.string(),
  data: z.record(z.any()),
  timestamp: z.string(),
  source: z.string(),
  signature: z.string().optional(),
});

const apiCallConfigSchema = z.object({
  method: z.enum(['GET', 'POST', 'PUT', 'PATCH', 'DELETE']),
  url: z.string().url(),
  headers: z.record(z.string()).optional(),
  body: z.any().optional(),
  timeout: z.number().optional(),
  retries: z.number().optional(),
  retryDelay: z.number().optional(),
});

const eventFilterSchema = z.object({
  eventType: z.string(),
  conditions: z.record(z.any()).optional(),
  organizationId: z.string().optional(),
  userId: z.string().optional(),
});

const workflowIntegrationService = new WorkflowIntegrationService(prisma, new WorkflowEngine(prisma));

export const workflowIntegrationRouter = router({
  // Handle webhook (public endpoint)
  handleWebhook: publicProcedure
    .input(z.object({
      webhookId: z.string(),
      payload: webhookPayloadSchema,
      signature: z.string().optional(),
    }))
    .mutation(async ({ input }) => {
      const { webhookId, payload, signature } = input;

      try {
        const success = await workflowIntegrationService.handleWebhook(webhookId, payload, signature);

        if (!success) {
          throw new TRPCError({
            code: "INTERNAL_SERVER_ERROR",
            message: "Failed to process webhook",
          });
        }

        return { success: true };
      } catch (error) {
        throw new TRPCError({
          code: "INTERNAL_SERVER_ERROR",
          message: error instanceof Error ? error.message : "Failed to process webhook",
        });
      }
    }),

  // Make API call
  makeApiCall: protectedProcedure
    .input(apiCallConfigSchema)
    .use(withAudit("workflowIntegration.makeApiCall", "WORKFLOW_MANAGEMENT"))
    .mutation(async ({ ctx, input }) => {
      try {
        const result = await workflowIntegrationService.makeApiCall(input);

        // Audit log
        await auditLog({
          prisma: ctx.prisma,
          eventName: "api_call.executed",
          category: "WORKFLOW_MANAGEMENT",
          actorId: ctx.session.user.id,
          resourceType: "ApiCall",
          resourceId: `api_${Date.now()}`,
          action: "EXECUTE",
          description: `API call to ${input.url}`,
          details: {
            method: input.method,
            url: input.url,
            success: result.success,
            statusCode: result.statusCode,
          },
        });

        return result;
      } catch (error) {
        throw new TRPCError({
          code: "INTERNAL_SERVER_ERROR",
          message: error instanceof Error ? error.message : "Failed to make API call",
        });
      }
    }),

  // Process event
  processEvent: protectedProcedure
    .input(z.object({
      event: eventFilterSchema,
      eventData: z.record(z.any()),
    }))
    .use(withAudit("workflowIntegration.processEvent", "WORKFLOW_MANAGEMENT"))
    .mutation(async ({ ctx, input }) => {
      const { event, eventData } = input;

      try {
        await workflowIntegrationService.processEvent(event, eventData);

        // Audit log
        await auditLog({
          prisma: ctx.prisma,
          eventName: "event.processed",
          category: "WORKFLOW_MANAGEMENT",
          actorId: ctx.session.user.id,
          resourceType: "Event",
          resourceId: `evt_${Date.now()}`,
          action: "PROCESS",
          description: `Event ${event.eventType} processed`,
          details: {
            eventType: event.eventType,
            organizationId: event.organizationId,
          },
        });

        return { success: true };
      } catch (error) {
        throw new TRPCError({
          code: "INTERNAL_SERVER_ERROR",
          message: error instanceof Error ? error.message : "Failed to process event",
        });
      }
    }),

  // Register webhook
  registerWebhook: adminProcedure
    .input(z.object({
      workflowId: z.string(),
      webhookConfig: z.object({
        url: z.string().url(),
        secret: z.string().optional(),
        events: z.array(z.string()),
      }),
    }))
    .use(withAudit("workflowIntegration.registerWebhook", "WORKFLOW_MANAGEMENT"))
    .mutation(async ({ ctx, input }) => {
      const { workflowId, webhookConfig } = input;

      // Verify user has access to this workflow
      const workflow = await prisma.workflow.findUnique({
        where: { id: workflowId },
      });

      if (!workflow) {
        throw new TRPCError({
          code: "NOT_FOUND",
          message: "Workflow not found",
        });
      }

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
        const webhookId = await workflowIntegrationService.registerWebhook(workflowId, webhookConfig);

        // Audit log
        await auditLog({
          prisma: ctx.prisma,
          eventName: "webhook.registered",
          category: "WORKFLOW_MANAGEMENT",
          actorId: ctx.session.user.id,
          resourceType: "WorkflowTrigger",
          resourceId: `wh_${Date.now()}`,
          action: "CREATE",
          description: `Webhook registered for workflow ${workflow.name}`,
          details: {
            workflowId,
            webhookUrl: webhookConfig.url,
            events: webhookConfig.events,
          },
        });

        return { webhookId };
      } catch (error) {
        throw new TRPCError({
          code: "INTERNAL_SERVER_ERROR",
          message: error instanceof Error ? error.message : "Failed to register webhook",
        });
      }
    }),

  // Send webhook
  sendWebhook: protectedProcedure
    .input(z.object({
      webhookId: z.string(),
      event: z.string(),
      data: z.record(z.any()),
    }))
    .use(withAudit("workflowIntegration.sendWebhook", "WORKFLOW_MANAGEMENT"))
    .mutation(async ({ ctx, input }) => {
      const { webhookId, event, data } = input;

      try {
        const success = await workflowIntegrationService.sendWebhook(webhookId, event, data);

        if (!success) {
          throw new TRPCError({
            code: "INTERNAL_SERVER_ERROR",
            message: "Failed to send webhook",
          });
        }

        // Audit log
        await auditLog({
          prisma: ctx.prisma,
          eventName: "webhook.sent",
          category: "WORKFLOW_MANAGEMENT",
          actorId: ctx.session.user.id,
          resourceType: "Webhook",
          resourceId: webhookId,
          action: "SEND",
          description: `Webhook ${event} sent`,
          details: { webhookId, event },
        });

        return { success: true };
      } catch (error) {
        throw new TRPCError({
          code: "INTERNAL_SERVER_ERROR",
          message: error instanceof Error ? error.message : "Failed to send webhook",
        });
      }
    }),

  // Get integration status
  getIntegrationStatus: protectedProcedure
    .input(z.object({ integrationId: z.string() }))
    .use(withAudit("workflowIntegration.getIntegrationStatus", "WORKFLOW_MANAGEMENT"))
    .query(async ({ ctx, input }) => {
      const { integrationId } = input;

      try {
        const status = await workflowIntegrationService.getIntegrationStatus(integrationId);
        return status;
      } catch (error) {
        throw new TRPCError({
          code: "INTERNAL_SERVER_ERROR",
          message: error instanceof Error ? error.message : "Failed to get integration status",
        });
      }
    }),

  // Test integration connection
  testIntegration: protectedProcedure
    .input(z.object({ integrationId: z.string() }))
    .use(withAudit("workflowIntegration.testIntegration", "WORKFLOW_MANAGEMENT"))
    .mutation(async ({ ctx, input }) => {
      const { integrationId } = input;

      try {
        const integration = await prisma.integration.findUnique({
          where: { id: integrationId },
        });

        if (!integration) {
          throw new TRPCError({
            code: "NOT_FOUND",
            message: "Integration not found",
          });
        }

        // Verify user has access to this organization
        if (integration.organizationId) {
          const userRole = await prisma.userRole.findFirst({
            where: {
              userId: ctx.user.id,
              organizationId: integration.organizationId,
              isActive: true,
            },
          });

          if (!userRole) {
            throw new TRPCError({
              code: "FORBIDDEN",
              message: "You don't have access to this integration",
            });
          }
        }

        const isConnected = await workflowIntegrationService['testIntegrationConnection'](integration);

        // Audit log
        await auditLog({
          prisma: ctx.prisma,
          eventName: "integration.tested",
          category: "WORKFLOW_MANAGEMENT",
          actorId: ctx.session.user.id,
          resourceType: "Integration",
          resourceId: integrationId,
          action: "TEST",
          description: `Integration ${integration.name} tested`,
          details: {
            integrationType: integration.type,
            connected: isConnected,
          },
        });

        return {
          integrationId,
          connected: isConnected,
          testedAt: new Date(),
        };
      } catch (error) {
        throw new TRPCError({
          code: "INTERNAL_SERVER_ERROR",
          message: error instanceof Error ? error.message : "Failed to test integration",
        });
      }
    }),

  // Get webhook logs
  getWebhookLogs: protectedProcedure
    .input(z.object({
      webhookId: z.string(),
      limit: z.number().min(1).max(100).default(20),
      offset: z.number().min(0).default(0),
    }))
    .use(withAudit("workflowIntegration.getWebhookLogs", "WORKFLOW_MANAGEMENT"))
    .query(async ({ ctx, input }) => {
      const { webhookId, limit, offset } = input;

      // Get webhook trigger
      const webhook = await prisma.workflowTrigger.findFirst({
        where: {
          config: {
            path: ['webhookId'],
            equals: webhookId,
          },
        },
        include: {
          workflow: true,
        },
      });

      if (!webhook) {
        throw new TRPCError({
          code: "NOT_FOUND",
          message: "Webhook not found",
        });
      }

      // Verify user has access to this workflow
      if (webhook.workflow.organizationId) {
        const userRole = await prisma.userRole.findFirst({
          where: {
            userId: ctx.user.id,
            organizationId: webhook.workflow.organizationId,
            isActive: true,
          },
        });

        if (!userRole) {
          throw new TRPCError({
            code: "FORBIDDEN",
            message: "You don't have access to this webhook",
          });
        }
      }

      // Get workflow execution logs related to this webhook
      const logs = await prisma.workflowExecutionLog.findMany({
        where: {
          execution: {
            workflowId: webhook.workflowId,
            metadata: {
              path: ['webhookId'],
              equals: webhookId,
            },
          },
        },
        include: {
          execution: {
            select: {
              id: true,
              executionId: true,
              status: true,
              startedAt: true,
              completedAt: true,
            },
          },
        },
        orderBy: { timestamp: 'desc' },
        take: limit,
        skip: offset,
      });

      return {
        webhookId,
        logs,
        total: logs.length,
        hasMore: offset + limit < logs.length,
      };
    }),

  // Get API call history
  getApiCallHistory: protectedProcedure
    .input(z.object({
      workflowId: z.string().optional(),
      limit: z.number().min(1).max(100).default(20),
      offset: z.number().min(0).default(0),
    }))
    .use(withAudit("workflowIntegration.getApiCallHistory", "WORKFLOW_MANAGEMENT"))
    .query(async ({ ctx, input }) => {
      const { workflowId, limit, offset } = input;

      // Verify user has access to this workflow
      if (workflowId) {
        const workflow = await prisma.workflow.findUnique({
          where: { id: workflowId },
        });

        if (!workflow) {
          throw new TRPCError({
            code: "NOT_FOUND",
            message: "Workflow not found",
          });
        }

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
      }

      // Get workflow execution logs related to API calls
      const logs = await prisma.workflowExecutionLog.findMany({
        where: {
          source: 'api_call',
          ...(workflowId && {
            execution: {
              workflowId,
            },
          }),
        },
        include: {
          execution: {
            select: {
              id: true,
              executionId: true,
              status: true,
              startedAt: true,
              completedAt: true,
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
        skip: offset,
      });

      return {
        logs,
        total: logs.length,
        hasMore: offset + limit < logs.length,
      };
    }),

  // Get event history
  getEventHistory: protectedProcedure
    .input(z.object({
      eventType: z.string().optional(),
      organizationId: z.string().optional(),
      limit: z.number().min(1).max(100).default(20),
      offset: z.number().min(0).default(0),
    }))
    .use(withAudit("workflowIntegration.getEventHistory", "WORKFLOW_MANAGEMENT"))
    .query(async ({ ctx, input }) => {
      const { eventType, organizationId, limit, offset } = input;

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

      // Get workflow execution logs related to events
      const logs = await prisma.workflowExecutionLog.findMany({
        where: {
          source: 'event_trigger',
          ...(eventType && { message: { contains: eventType } }),
          ...(organizationId && {
            execution: {
              organizationId,
            },
          }),
        },
        include: {
          execution: {
            select: {
              id: true,
              executionId: true,
              status: true,
              startedAt: true,
              completedAt: true,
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
        skip: offset,
      });

      return {
        logs,
        total: logs.length,
        hasMore: offset + limit < logs.length,
      };
    }),

  // Get integration statistics
  getIntegrationStats: protectedProcedure
    .input(z.object({
      organizationId: z.string().optional(),
    }))
    .use(withAudit("workflowIntegration.getIntegrationStats", "WORKFLOW_MANAGEMENT"))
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

      const [
        totalIntegrations,
        activeIntegrations,
        webhookIntegrations,
        apiIntegrations,
        recentActivity,
      ] = await Promise.all([
        prisma.integration.count({
          where: organizationId ? { organizationId } : {},
        }),
        prisma.integration.count({
          where: {
            isActive: true,
            ...(organizationId && { organizationId }),
          },
        }),
        prisma.integration.count({
          where: {
            type: 'webhook',
            ...(organizationId && { organizationId }),
          },
        }),
        prisma.integration.count({
          where: {
            type: 'api',
            ...(organizationId && { organizationId }),
          },
        }),
        prisma.workflowExecutionLog.count({
          where: {
            source: { in: ['webhook', 'api_call', 'event_trigger'] },
            ...(organizationId && {
              execution: {
                organizationId,
              },
            }),
          },
        }),
      ]);

      return {
        totalIntegrations,
        activeIntegrations,
        webhookIntegrations,
        apiIntegrations,
        recentActivity,
        integrationTypes: {
          webhook: webhookIntegrations,
          api: apiIntegrations,
          other: totalIntegrations - webhookIntegrations - apiIntegrations,
        },
      };
    }),
});

export type WorkflowIntegrationRouter = typeof workflowIntegrationRouter;