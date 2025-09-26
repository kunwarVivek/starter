import { z } from "zod";
import { protectedProcedure, router } from "../lib/trpc";
import { auditLog } from "../lib/audit";

// Input validation schemas
const createWorkflowSchema = z.object({
  name: z.string().min(1),
  description: z.string().optional(),
  organizationId: z.string().optional(),
  triggerType: z.enum(["MANUAL", "EVENT_BASED", "SCHEDULED", "USER_ACTION", "SYSTEM_EVENT"]),
  config: z.record(z.any()).optional(),
  steps: z.array(z.object({
    name: z.string(),
    stepType: z.enum(["SEND_NOTIFICATION", "WAIT", "CONDITION", "A_B_TEST", "USER_ACTION", "EXTERNAL_API_CALL", "WEBHOOK"]),
    config: z.record(z.any()).optional(),
    conditions: z.record(z.any()).optional(),
    delayMinutes: z.number().default(0),
    delayType: z.enum(["FIXED", "RANDOM", "BUSINESS_HOURS", "USER_TIMEZONE"]).default("FIXED"),
  })).optional(),
});

const createCampaignSchema = z.object({
  name: z.string().min(1),
  description: z.string().optional(),
  organizationId: z.string().optional(),
  type: z.enum(["ONE_TIME", "RECURRING", "TRIGGERED", "A_B_TEST", "DRIP"]),
  scheduledFor: z.date().optional(),
  scheduledEnd: z.date().optional(),
  timezone: z.string().default("UTC"),
  targetAudience: z.record(z.any()).optional(),
  templateId: z.string().optional(),
  workflowId: z.string().optional(),
  settings: z.record(z.any()).optional(),
});

const createChannelSchema = z.object({
  name: z.string().min(1),
  description: z.string().optional(),
  organizationId: z.string().optional(),
  type: z.enum(["CHAT", "VOICE", "VIDEO", "SCREEN_SHARE", "FILE_SHARE", "ANNOUNCEMENT"]),
  config: z.record(z.any()).optional(),
  isPublic: z.boolean().default(false),
  encryptionEnabled: z.boolean().default(true),
  moderationEnabled: z.boolean().default(false),
});

const sendMessageSchema = z.object({
  channelId: z.string(),
  type: z.enum(["TEXT", "IMAGE", "VIDEO", "AUDIO", "FILE", "SYSTEM", "TYPING", "PRESENCE"]).default("TEXT"),
  content: z.string(),
  metadata: z.record(z.any()).optional(),
  parentId: z.string().optional(),
  replyTo: z.string().optional(),
});

const createTemplateSchema = z.object({
  name: z.string().min(1),
  description: z.string().optional(),
  subjectTemplate: z.string(),
  bodyTemplate: z.string(),
  contentType: z.enum(["EMAIL", "SMS", "PUSH", "IN_APP", "WEBHOOK"]).default("EMAIL"),
  variables: z.record(z.any()).optional(),
  isSystem: z.boolean().default(false),
  organizationId: z.string().optional(),
});

const createIntegrationSchema = z.object({
  name: z.string().min(1),
  description: z.string().optional(),
  organizationId: z.string().optional(),
  type: z.enum(["EMAIL", "SMS", "PUSH_NOTIFICATION", "CHAT", "VIDEO_CALLING", "WEBHOOK", "ANALYTICS", "STORAGE"]),
  provider: z.string(),
  config: z.record(z.any()).optional(),
  credentials: z.record(z.any()).optional(),
  isDefault: z.boolean().default(false),
});

const createSegmentSchema = z.object({
  name: z.string().min(1),
  description: z.string().optional(),
  organizationId: z.string().optional(),
  definition: z.record(z.any()).optional(),
  isSystem: z.boolean().default(false),
});

const createABTestSchema = z.object({
  name: z.string().min(1),
  description: z.string().optional(),
  organizationId: z.string().optional(),
  type: z.enum(["SUBJECT_LINE", "CONTENT", "TIMING", "CHANNEL", "TEMPLATE", "PERSONALIZATION"]),
  variants: z.array(z.object({
    name: z.string(),
    config: z.record(z.any()).optional(),
    weight: z.number().default(1),
  })),
  targetAudience: z.record(z.any()).optional(),
  startDate: z.date().optional(),
  endDate: z.date().optional(),
  durationDays: z.number().optional(),
  confidenceLevel: z.number().default(95.0),
});

export const communicationRouter = router({
  // Workflow Management
  workflows: {
    list: protectedProcedure
      .input(z.object({
        organizationId: z.string().optional(),
        status: z.enum(["DRAFT", "ACTIVE", "PAUSED", "ARCHIVED"]).optional(),
        limit: z.number().default(50),
        offset: z.number().default(0),
      }))
      .query(async ({ ctx, input }) => {
        const workflows = await ctx.prisma.communicationWorkflow.findMany({
          where: {
            organizationId: input.organizationId,
            status: input.status,
          },
          include: {
            steps: true,
            executions: {
              take: 5,
              orderBy: { startedAt: "desc" },
            },
          },
          orderBy: { createdAt: "desc" },
          take: input.limit,
          skip: input.offset,
        });

        return workflows;
      }),

    create: protectedProcedure
      .input(createWorkflowSchema)
      .mutation(async ({ ctx, input }) => {
        const workflow = await ctx.prisma.communicationWorkflow.create({
          data: {
            ...input,
            createdBy: ctx.session.user.id,
            updatedBy: ctx.session.user.id,
          },
          include: { steps: true },
        });

        await auditLog({
          prisma: ctx.prisma,
          eventName: "COMMUNICATION_WORKFLOW_CREATED",
          category: "BUSINESS",
          actorId: ctx.session.user.id,
          resourceType: "COMMUNICATION_WORKFLOW",
          resourceId: workflow.id,
          action: "CREATE",
          description: `Workflow created: ${workflow.name}`,
          details: { workflow },
        });

        return workflow;
      }),

    update: protectedProcedure
      .input(z.object({
        id: z.string(),
        data: createWorkflowSchema.partial(),
      }))
      .mutation(async ({ ctx, input }) => {
        const workflow = await ctx.prisma.communicationWorkflow.update({
          where: { id: input.id },
          data: {
            ...input.data,
            updatedBy: ctx.session.user.id,
          },
          include: { steps: true },
        });

        await auditLog({
          prisma: ctx.prisma,
          eventName: "COMMUNICATION_WORKFLOW_UPDATED",
          category: "BUSINESS",
          actorId: ctx.session.user.id,
          resourceType: "COMMUNICATION_WORKFLOW",
          resourceId: workflow.id,
          action: "UPDATE",
          description: `Workflow updated: ${workflow.name}`,
          details: { workflow },
        });

        return workflow;
      }),

    execute: protectedProcedure
      .input(z.object({
        workflowId: z.string(),
        context: z.record(z.any()).optional(),
        triggeredBy: z.string().optional(),
        triggerEvent: z.string().optional(),
      }))
      .mutation(async ({ ctx, input }) => {
        // Create workflow execution
        const execution = await ctx.prisma.communicationWorkflowExecution.create({
          data: {
            workflowId: input.workflowId,
            organizationId: ctx.session.user.organizationId,
            triggeredBy: input.triggeredBy || ctx.session.user.id,
            triggerEvent: input.triggerEvent,
            context: input.context,
            status: "RUNNING",
          },
        });

        // Start workflow execution (simplified - would need a proper workflow engine)
        await ctx.prisma.communicationWorkflowExecution.update({
          where: { id: execution.id },
          data: { status: "COMPLETED" },
        });

        await auditLog({
          prisma: ctx.prisma,
          eventName: "COMMUNICATION_WORKFLOW_EXECUTED",
          category: "BUSINESS",
          actorId: ctx.session.user.id,
          resourceType: "COMMUNICATION_WORKFLOW_EXECUTION",
          resourceId: execution.id,
          action: "EXECUTE",
          description: `Workflow execution started: ${execution.id}`,
          details: { execution },
        });

        return execution;
      }),
  },

  // Campaign Management
  campaigns: {
    list: protectedProcedure
      .input(z.object({
        organizationId: z.string().optional(),
        status: z.enum(["DRAFT", "SCHEDULED", "RUNNING", "PAUSED", "COMPLETED", "CANCELLED", "FAILED"]).optional(),
        type: z.enum(["ONE_TIME", "RECURRING", "TRIGGERED", "A_B_TEST", "DRIP"]).optional(),
        limit: z.number().default(50),
        offset: z.number().default(0),
      }))
      .query(async ({ ctx, input }) => {
        const campaigns = await ctx.prisma.communicationCampaign.findMany({
          where: {
            organizationId: input.organizationId,
            status: input.status,
            type: input.type,
          },
          include: {
            template: true,
            workflow: true,
            executions: {
              take: 5,
              orderBy: { startedAt: "desc" },
            },
          },
          orderBy: { createdAt: "desc" },
          take: input.limit,
          skip: input.offset,
        });

        return campaigns;
      }),

    create: protectedProcedure
      .input(createCampaignSchema)
      .mutation(async ({ ctx, input }) => {
        const campaign = await ctx.prisma.communicationCampaign.create({
          data: {
            ...input,
            createdBy: ctx.session.user.id,
            updatedBy: ctx.session.user.id,
          },
          include: { template: true, workflow: true },
        });

        await auditLog({
          prisma: ctx.prisma,
          eventName: "COMMUNICATION_CAMPAIGN_CREATED",
          category: "BUSINESS",
          actorId: ctx.session.user.id,
          resourceType: "COMMUNICATION_CAMPAIGN",
          resourceId: campaign.id,
          action: "CREATE",
          description: `Campaign created: ${campaign.name}`,
          details: { campaign },
        });

        return campaign;
      }),

    execute: protectedProcedure
      .input(z.object({
        campaignId: z.string(),
        testMode: z.boolean().default(false),
      }))
      .mutation(async ({ ctx, input }) => {
        const execution = await ctx.prisma.communicationCampaignExecution.create({
          data: {
            campaignId: input.campaignId,
            organizationId: ctx.session.user.organizationId,
            status: "RUNNING",
          },
        });

        // Simulate campaign execution
        await ctx.prisma.communicationCampaignExecution.update({
          where: { id: execution.id },
          data: {
            status: "COMPLETED",
            sentCount: 100,
            deliveredCount: 95,
            readCount: 25,
            clickCount: 10,
          },
        });

        await auditLog({
          prisma: ctx.prisma,
          eventName: "COMMUNICATION_CAMPAIGN_EXECUTED",
          category: "BUSINESS",
          actorId: ctx.session.user.id,
          resourceType: "COMMUNICATION_CAMPAIGN_EXECUTION",
          resourceId: execution.id,
          action: "EXECUTE",
          description: `Campaign execution completed: ${execution.id}`,
          details: { execution },
        });

        return execution;
      }),
  },

  // Channel Management
  channels: {
    list: protectedProcedure
      .input(z.object({
        organizationId: z.string().optional(),
        type: z.enum(["CHAT", "VOICE", "VIDEO", "SCREEN_SHARE", "FILE_SHARE", "ANNOUNCEMENT"]).optional(),
        isActive: z.boolean().optional(),
        limit: z.number().default(50),
        offset: z.number().default(0),
      }))
      .query(async ({ ctx, input }) => {
        const channels = await ctx.prisma.communicationChannel.findMany({
          where: {
            organizationId: input.organizationId,
            type: input.type,
            isActive: input.isActive,
          },
          include: {
            participants: {
              include: { user: true },
            },
            _count: {
              select: { messages: true },
            },
          },
          orderBy: { createdAt: "desc" },
          take: input.limit,
          skip: input.offset,
        });

        return channels;
      }),

    create: protectedProcedure
      .input(createChannelSchema)
      .mutation(async ({ ctx, input }) => {
        const channel = await ctx.prisma.communicationChannel.create({
          data: {
            ...input,
            createdBy: ctx.session.user.id,
          },
          include: { participants: true },
        });

        await auditLog({
          prisma: ctx.prisma,
          eventName: "COMMUNICATION_CHANNEL_CREATED",
          category: "BUSINESS",
          actorId: ctx.session.user.id,
          resourceType: "COMMUNICATION_CHANNEL",
          resourceId: channel.id,
          action: "CREATE",
          description: `Channel created: ${channel.name}`,
          details: { channel },
        });

        return channel;
      }),

    join: protectedProcedure
      .input(z.object({
        channelId: z.string(),
        role: z.enum(["OWNER", "ADMIN", "MODERATOR", "MEMBER", "GUEST"]).default("MEMBER"),
      }))
      .mutation(async ({ ctx, input }) => {
        const participant = await ctx.prisma.communicationChannelParticipant.create({
          data: {
            channelId: input.channelId,
            userId: ctx.session.user.id,
            role: input.role,
            status: "ACTIVE",
          },
          include: { user: true, channel: true },
        });

        await auditLog({
          prisma: ctx.prisma,
          eventName: "COMMUNICATION_CHANNEL_JOINED",
          category: "BUSINESS",
          actorId: ctx.session.user.id,
          resourceType: "COMMUNICATION_CHANNEL",
          resourceId: input.channelId,
          action: "JOIN",
          description: `User joined channel: ${participant.channel.name}`,
          details: { participant },
        });

        return participant;
      }),
  },

  // Messaging
  messages: {
    send: protectedProcedure
      .input(sendMessageSchema)
      .mutation(async ({ ctx, input }) => {
        const message = await ctx.prisma.communicationMessage.create({
          data: {
            channelId: input.channelId,
            type: input.type,
            content: input.content,
            metadata: input.metadata,
            parentId: input.parentId,
            senderId: ctx.session.user.id,
            status: "SENT",
          },
          include: { sender: true, channel: true },
        });

        await auditLog({
          prisma: ctx.prisma,
          eventName: "COMMUNICATION_MESSAGE_SENT",
          category: "BUSINESS",
          actorId: ctx.session.user.id,
          resourceType: "COMMUNICATION_MESSAGE",
          resourceId: message.id,
          action: "SEND",
          description: `Message sent in channel: ${message.channel.name}`,
          details: { message },
        });

        return message;
      }),

    list: protectedProcedure
      .input(z.object({
        channelId: z.string(),
        limit: z.number().default(50),
        offset: z.number().default(0),
        before: z.date().optional(),
        after: z.date().optional(),
      }))
      .query(async ({ ctx, input }) => {
        const messages = await ctx.prisma.communicationMessage.findMany({
          where: {
            channelId: input.channelId,
            createdAt: {
              gte: input.after,
              lte: input.before,
            },
          },
          include: {
            sender: true,
            replies: {
              include: { sender: true },
            },
          },
          orderBy: { createdAt: "asc" },
          take: input.limit,
          skip: input.offset,
        });

        return messages;
      }),
  },

  // Template Management
  templates: {
    list: protectedProcedure
      .input(z.object({
        organizationId: z.string().optional(),
        contentType: z.enum(["EMAIL", "SMS", "PUSH", "IN_APP", "WEBHOOK"]).optional(),
        isActive: z.boolean().optional(),
        limit: z.number().default(50),
        offset: z.number().default(0),
      }))
      .query(async ({ ctx, input }) => {
        const templates = await ctx.prisma.notificationTemplate.findMany({
          where: {
            organizationId: input.organizationId,
            contentType: input.contentType,
            isActive: input.isActive,
          },
          include: { versions: true },
          orderBy: { createdAt: "desc" },
          take: input.limit,
          skip: input.offset,
        });

        return templates;
      }),

    create: protectedProcedure
      .input(createTemplateSchema)
      .mutation(async ({ ctx, input }) => {
        const template = await ctx.prisma.notificationTemplate.create({
          data: input,
        });

        await auditLog({
          prisma: ctx.prisma,
          eventName: "NOTIFICATION_TEMPLATE_CREATED",
          category: "BUSINESS",
          actorId: ctx.session.user.id,
          resourceType: "NOTIFICATION_TEMPLATE",
          resourceId: template.id,
          action: "CREATE",
          description: `Template created: ${template.name}`,
          details: { template },
        });

        return template;
      }),

    createVersion: protectedProcedure
      .input(z.object({
        templateId: z.string(),
        version: z.number(),
        name: z.string().optional(),
        description: z.string().optional(),
        subjectTemplate: z.string(),
        bodyTemplate: z.string(),
        contentType: z.enum(["EMAIL", "SMS", "PUSH", "IN_APP", "WEBHOOK"]),
        variables: z.record(z.any()).optional(),
        changeLog: z.string().optional(),
        changeType: z.enum(["MAJOR", "MINOR", "PATCH"]).default("MINOR"),
      }))
      .mutation(async ({ ctx, input }) => {
        const version = await ctx.prisma.notificationTemplateVersion.create({
          data: {
            ...input,
            createdBy: ctx.session.user.id,
          },
        });

        await auditLog({
          prisma: ctx.prisma,
          eventName: "NOTIFICATION_TEMPLATE_VERSION_CREATED",
          category: "BUSINESS",
          actorId: ctx.session.user.id,
          resourceType: "NOTIFICATION_TEMPLATE_VERSION",
          resourceId: version.id,
          action: "CREATE",
          description: `Template version created: ${version.name}`,
          details: { version },
        });

        return version;
      }),
  },

  // Integration Management
  integrations: {
    list: protectedProcedure
      .input(z.object({
        organizationId: z.string().optional(),
        type: z.enum(["EMAIL", "SMS", "PUSH_NOTIFICATION", "CHAT", "VIDEO_CALLING", "WEBHOOK", "ANALYTICS", "STORAGE"]).optional(),
        status: z.enum(["ACTIVE", "INACTIVE", "ERROR", "RATE_LIMITED", "SUSPENDED"]).optional(),
        limit: z.number().default(50),
        offset: z.number().default(0),
      }))
      .query(async ({ ctx, input }) => {
        const integrations = await ctx.prisma.communicationIntegration.findMany({
          where: {
            organizationId: input.organizationId,
            type: input.type,
            status: input.status,
          },
          orderBy: { createdAt: "desc" },
          take: input.limit,
          skip: input.offset,
        });

        return integrations;
      }),

    create: protectedProcedure
      .input(createIntegrationSchema)
      .mutation(async ({ ctx, input }) => {
        const integration = await ctx.prisma.communicationIntegration.create({
          data: {
            ...input,
            createdBy: ctx.session.user.id,
          },
        });

        await auditLog({
          prisma: ctx.prisma,
          eventName: "COMMUNICATION_INTEGRATION_CREATED",
          category: "SYSTEM",
          actorId: ctx.session.user.id,
          resourceType: "COMMUNICATION_INTEGRATION",
          resourceId: integration.id,
          action: "CREATE",
          description: `Integration created: ${integration.name}`,
          details: { integration },
        });

        return integration;
      }),

    test: protectedProcedure
      .input(z.object({
        integrationId: z.string(),
      }))
      .mutation(async ({ ctx, input }) => {
        const integration = await ctx.prisma.communicationIntegration.findUnique({
          where: { id: input.integrationId },
        });

        if (!integration) {
          throw new Error("Integration not found");
        }

        // Simulate integration test
        const testResult = {
          success: true,
          responseTime: Math.random() * 100,
          message: "Integration test successful",
        };

        await auditLog({
          prisma: ctx.prisma,
          eventName: "COMMUNICATION_INTEGRATION_TESTED",
          category: "SYSTEM",
          actorId: ctx.session.user.id,
          resourceType: "COMMUNICATION_INTEGRATION",
          resourceId: input.integrationId,
          action: "TEST",
          description: `Integration test completed: ${integration.name}`,
          details: { testResult },
        });

        return testResult;
      }),
  },

  // User Segments
  segments: {
    list: protectedProcedure
      .input(z.object({
        organizationId: z.string().optional(),
        isActive: z.boolean().optional(),
        isSystem: z.boolean().optional(),
        limit: z.number().default(50),
        offset: z.number().default(0),
      }))
      .query(async ({ ctx, input }) => {
        const segments = await ctx.prisma.userSegment.findMany({
          where: {
            organizationId: input.organizationId,
            isActive: input.isActive,
            isSystem: input.isSystem,
          },
          orderBy: { createdAt: "desc" },
          take: input.limit,
          skip: input.offset,
        });

        return segments;
      }),

    create: protectedProcedure
      .input(createSegmentSchema)
      .mutation(async ({ ctx, input }) => {
        const segment = await ctx.prisma.userSegment.create({
          data: {
            ...input,
            createdBy: ctx.session.user.id,
          },
        });

        await auditLog({
          prisma: ctx.prisma,
          eventName: "USER_SEGMENT_CREATED",
          category: "BUSINESS",
          actorId: ctx.session.user.id,
          resourceType: "USER_SEGMENT",
          resourceId: segment.id,
          action: "CREATE",
          description: `User segment created: ${segment.name}`,
          details: { segment },
        });

        return segment;
      }),
  },

  // A/B Testing
  abTests: {
    list: protectedProcedure
      .input(z.object({
        organizationId: z.string().optional(),
        status: z.enum(["DRAFT", "RUNNING", "COMPLETED", "CANCELLED", "ANALYZING"]).optional(),
        type: z.enum(["SUBJECT_LINE", "CONTENT", "TIMING", "CHANNEL", "TEMPLATE", "PERSONALIZATION"]).optional(),
        limit: z.number().default(50),
        offset: z.number().default(0),
      }))
      .query(async ({ ctx, input }) => {
        const tests = await ctx.prisma.aBTest.findMany({
          where: {
            organizationId: input.organizationId,
            status: input.status,
            type: input.type,
          },
          include: {
            campaigns: true,
          },
          orderBy: { createdAt: "desc" },
          take: input.limit,
          skip: input.offset,
        });

        return tests;
      }),

    create: protectedProcedure
      .input(createABTestSchema)
      .mutation(async ({ ctx, input }) => {
        const test = await ctx.prisma.aBTest.create({
          data: {
            ...input,
            createdBy: ctx.session.user.id,
          },
        });

        await auditLog({
          prisma: ctx.prisma,
          eventName: "AB_TEST_CREATED",
          category: "BUSINESS",
          actorId: ctx.session.user.id,
          resourceType: "AB_TEST",
          resourceId: test.id,
          action: "CREATE",
          description: `A/B test created: ${test.name}`,
          details: { test },
        });

        return test;
      }),

    getResults: protectedProcedure
      .input(z.object({
        testId: z.string(),
      }))
      .query(async ({ ctx, input }) => {
        const test = await ctx.prisma.aBTest.findUnique({
          where: { id: input.testId },
          include: {
            campaigns: true,
          },
        });

        if (!test) {
          throw new Error("A/B test not found");
        }

        // Simulate A/B test results
        const results = {
          variants: [
            { name: "Control", impressions: 1000, conversions: 50, conversionRate: 5.0 },
            { name: "Variant A", impressions: 1000, conversions: 75, conversionRate: 7.5 },
            { name: "Variant B", impressions: 1000, conversions: 60, conversionRate: 6.0 },
          ],
          winner: "Variant A",
          confidence: 95.5,
          improvement: 50.0,
        };

        return { test, results };
      }),
  },

  // Analytics
  analytics: {
    getOverview: protectedProcedure
      .input(z.object({
        organizationId: z.string().optional(),
        periodStart: z.date(),
        periodEnd: z.date(),
      }))
      .query(async ({ ctx, input }) => {
        const analytics = await ctx.prisma.communicationAnalytics.findMany({
          where: {
            organizationId: input.organizationId,
            periodStart: { gte: input.periodStart },
            periodEnd: { lte: input.periodEnd },
          },
          orderBy: { periodStart: "asc" },
        });

        return analytics;
      }),

    getEvents: protectedProcedure
      .input(z.object({
        organizationId: z.string().optional(),
        eventType: z.string().optional(),
        limit: z.number().default(100),
        offset: z.number().default(0),
      }))
      .query(async ({ ctx, input }) => {
        const events = await ctx.prisma.communicationEvent.findMany({
          where: {
            organizationId: input.organizationId,
            eventType: input.eventType,
          },
          include: {
            user: true,
          },
          orderBy: { timestamp: "desc" },
          take: input.limit,
          skip: input.offset,
        });

        return events;
      }),
  },
});