import { TRPCError } from "@trpc/server";
import z from "zod";
import prisma from "../db";
import { router, adminProcedure, protectedProcedure, withAudit } from "../lib/trpc";
import { auditLog } from "../lib/audit";
import { WorkflowTestingService, TestWorkflowConfig, ValidationRule } from "../lib/workflow-testing";
import { WorkflowEngine } from "../lib/workflow-engine";

// Input validation schemas
const testWorkflowSchema = z.object({
  name: z.string(),
  description: z.string().optional(),
  organizationId: z.string().optional(),
  steps: z.array(z.object({
    name: z.string(),
    stepType: z.nativeEnum(require("../generated").WorkflowStepType),
    config: z.record(z.any()),
    expectedOutput: z.any().optional(),
    expectedDuration: z.number().optional(),
    shouldFail: z.boolean().default(false),
    errorMessage: z.string().optional(),
  })),
  expectedResults: z.array(z.object({
    stepName: z.string(),
    executionStatus: z.nativeEnum(require("../generated").WorkflowStepExecutionStatus),
    outputValidation: z.string().optional(), // Function as string for now
    durationValidation: z.string().optional(),
    errorValidation: z.string().optional(),
  })),
  variables: z.record(z.any()).optional(),
  triggers: z.array(z.any()).optional(),
});

const workflowTestingService = new WorkflowTestingService(prisma, new WorkflowEngine(prisma));

export const workflowTestingRouter = router({
  // Run workflow test
  runWorkflowTest: adminProcedure
    .input(testWorkflowSchema)
    .use(withAudit("workflowTesting.runWorkflowTest", "WORKFLOW_MANAGEMENT"))
    .mutation(async ({ ctx, input }) => {
      try {
        const result = await workflowTestingService.runWorkflowTest(input);

        // Audit log
        await auditLog({
          prisma: ctx.prisma,
          eventName: "workflow_test.executed",
          category: "WORKFLOW_MANAGEMENT",
          actorId: ctx.session.user.id,
          resourceType: "WorkflowTest",
          resourceId: `test_${Date.now()}`,
          action: "EXECUTE",
          description: `Workflow test ${input.name} executed`,
          details: {
            success: result.success,
            duration: result.duration,
            stepCount: result.stepResults.length,
          },
        });

        return { result };
      } catch (error) {
        throw new TRPCError({
          code: "INTERNAL_SERVER_ERROR",
          message: error instanceof Error ? error.message : "Failed to run workflow test",
        });
      }
    }),

  // Validate workflow
  validateWorkflow: protectedProcedure
    .input(z.object({ workflowId: z.string() }))
    .use(withAudit("workflowTesting.validateWorkflow", "WORKFLOW_MANAGEMENT"))
    .query(async ({ ctx, input }) => {
      const { workflowId } = input;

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
        const validation = await workflowTestingService.validateWorkflow(workflowId);
        return { validation };
      } catch (error) {
        throw new TRPCError({
          code: "INTERNAL_SERVER_ERROR",
          message: error instanceof Error ? error.message : "Failed to validate workflow",
        });
      }
    }),

  // Run performance test
  runPerformanceTest: adminProcedure
    .input(z.object({
      workflowId: z.string(),
      iterations: z.number().min(1).max(100).default(10),
      concurrent: z.boolean().default(false),
    }))
    .use(withAudit("workflowTesting.runPerformanceTest", "WORKFLOW_MANAGEMENT"))
    .mutation(async ({ ctx, input }) => {
      const { workflowId, iterations, concurrent } = input;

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
        const performance = await workflowTestingService.runPerformanceTest(workflowId, iterations, concurrent);

        // Audit log
        await auditLog({
          prisma: ctx.prisma,
          eventName: "performance_test.executed",
          category: "WORKFLOW_MANAGEMENT",
          actorId: ctx.session.user.id,
          resourceType: "Workflow",
          resourceId: workflowId,
          action: "TEST",
          description: `Performance test executed for workflow ${workflow.name}`,
          details: {
            iterations,
            concurrent,
            successRate: performance.successRate,
            averageDuration: performance.averageDuration,
          },
        });

        return { performance };
      } catch (error) {
        throw new TRPCError({
          code: "INTERNAL_SERVER_ERROR",
          message: error instanceof Error ? error.message : "Failed to run performance test",
        });
      }
    }),

  // Generate test report
  generateTestReport: adminProcedure
    .input(z.object({ workflowId: z.string() }))
    .use(withAudit("workflowTesting.generateTestReport", "WORKFLOW_MANAGEMENT"))
    .query(async ({ ctx, input }) => {
      const { workflowId } = input;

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
        const report = await workflowTestingService.generateTestReport(workflowId);
        return { report };
      } catch (error) {
        throw new TRPCError({
          code: "INTERNAL_SERVER_ERROR",
          message: error instanceof Error ? error.message : "Failed to generate test report",
        });
      }
    }),

  // Create mock data
  createMockData: adminProcedure
    .input(z.object({
      type: z.enum(['organization', 'user', 'workflow']),
      count: z.number().min(1).max(100),
    }))
    .use(withAudit("workflowTesting.createMockData", "WORKFLOW_MANAGEMENT"))
    .mutation(async ({ ctx, input }) => {
      const { type, count } = input;

      try {
        const mockData = await workflowTestingService.createMockData(type, count);

        // Audit log
        await auditLog({
          prisma: ctx.prisma,
          eventName: "mock_data.created",
          category: "WORKFLOW_MANAGEMENT",
          actorId: ctx.session.user.id,
          resourceType: "MockData",
          resourceId: `mock_${Date.now()}`,
          action: "CREATE",
          description: `Mock ${type} data created`,
          details: {
            type,
            count,
            dataCount: mockData.length,
          },
        });

        return {
          success: true,
          mockData: mockData.map(item => ({
            id: item.id,
            name: item.name || item.email,
            type,
          })),
        };
      } catch (error) {
        throw new TRPCError({
          code: "INTERNAL_SERVER_ERROR",
          message: error instanceof Error ? error.message : "Failed to create mock data",
        });
      }
    }),

  // Cleanup test data
  cleanupTestData: adminProcedure
    .use(withAudit("workflowTesting.cleanupTestData", "WORKFLOW_MANAGEMENT"))
    .mutation(async ({ ctx }) => {
      try {
        await workflowTestingService.cleanupTestData();

        // Audit log
        await auditLog({
          prisma: ctx.prisma,
          eventName: "test_data.cleaned",
          category: "WORKFLOW_MANAGEMENT",
          actorId: ctx.session.user.id,
          resourceType: "System",
          resourceId: "cleanup",
          action: "CLEANUP",
          description: "Test data cleaned up",
        });

        return { success: true };
      } catch (error) {
        throw new TRPCError({
          code: "INTERNAL_SERVER_ERROR",
          message: error instanceof Error ? error.message : "Failed to cleanup test data",
        });
      }
    }),

  // Get test history
  getTestHistory: protectedProcedure
    .input(z.object({
      workflowId: z.string().optional(),
      limit: z.number().min(1).max(100).default(20),
      offset: z.number().min(0).default(0),
    }))
    .use(withAudit("workflowTesting.getTestHistory", "WORKFLOW_MANAGEMENT"))
    .query(async ({ ctx, input }) => {
      const { workflowId, limit, offset } = input;

      // Get workflow execution logs that were marked as tests
      const testExecutions = await prisma.workflowExecution.findMany({
        where: {
          metadata: {
            path: ['testMode'],
            equals: true,
          },
          ...(workflowId && { workflowId }),
        },
        include: {
          workflow: {
            select: {
              id: true,
              name: true,
            },
          },
          stepExecutions: {
            select: {
              id: true,
              status: true,
              duration: true,
              step: {
                select: {
                  name: true,
                  stepType: true,
                },
              },
            },
          },
        },
        orderBy: { createdAt: 'desc' },
        take: limit,
        skip: offset,
      });

      return {
        testExecutions: testExecutions.map(execution => ({
          executionId: execution.executionId,
          workflowName: execution.workflow.name,
          status: execution.status,
          duration: execution.duration,
          stepCount: execution.stepExecutions.length,
          failedSteps: execution.stepExecutions.filter(s => s.status === 'FAILED').length,
          createdAt: execution.createdAt,
        })),
        total: testExecutions.length,
        hasMore: offset + limit < testExecutions.length,
      };
    }),

  // Get validation rules
  getValidationRules: protectedProcedure
    .use(withAudit("workflowTesting.getValidationRules", "WORKFLOW_MANAGEMENT"))
    .query(() => {
      const rules = workflowTestingService['getValidationRules']();
      return {
        rules: rules.map(rule => ({
          name: rule.name,
          description: rule.description,
        })),
      };
    }),

  // Run validation on workflow
  runValidation: protectedProcedure
    .input(z.object({ workflowId: z.string() }))
    .use(withAudit("workflowTesting.runValidation", "WORKFLOW_MANAGEMENT"))
    .query(async ({ ctx, input }) => {
      const { workflowId } = input;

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
        const validation = await workflowTestingService.validateWorkflow(workflowId);

        // Audit log
        await auditLog({
          prisma: ctx.prisma,
          eventName: "workflow_validation.executed",
          category: "WORKFLOW_MANAGEMENT",
          actorId: ctx.session.user.id,
          resourceType: "Workflow",
          resourceId: workflowId,
          action: "VALIDATE",
          description: `Workflow validation executed for ${workflow.name}`,
          details: {
            valid: validation.valid,
            errorCount: validation.errors.length,
            warningCount: validation.warnings.length,
          },
        });

        return { validation };
      } catch (error) {
        throw new TRPCError({
          code: "INTERNAL_SERVER_ERROR",
          message: error instanceof Error ? error.message : "Failed to run validation",
        });
      }
    }),

  // Get test statistics
  getTestStatistics: protectedProcedure
    .input(z.object({
      organizationId: z.string().optional(),
      timeRange: z.object({
        start: z.date(),
        end: z.date(),
      }).optional(),
    }))
    .use(withAudit("workflowTesting.getTestStatistics", "WORKFLOW_MANAGEMENT"))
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

      // Get test execution statistics
      const [
        totalTests,
        successfulTests,
        failedTests,
        averageDuration,
        testTrends,
      ] = await Promise.all([
        prisma.workflowExecution.count({
          where: {
            metadata: {
              path: ['testMode'],
              equals: true,
            },
            ...(organizationId && { organizationId }),
            ...(timeRange && {
              createdAt: {
                gte: timeRange.start,
                lte: timeRange.end,
              },
            }),
          },
        }),
        prisma.workflowExecution.count({
          where: {
            metadata: {
              path: ['testMode'],
              equals: true,
            },
            status: 'COMPLETED',
            ...(organizationId && { organizationId }),
            ...(timeRange && {
              createdAt: {
                gte: timeRange.start,
                lte: timeRange.end,
              },
            }),
          },
        }),
        prisma.workflowExecution.count({
          where: {
            metadata: {
              path: ['testMode'],
              equals: true,
            },
            status: 'FAILED',
            ...(organizationId && { organizationId }),
            ...(timeRange && {
              createdAt: {
                gte: timeRange.start,
                lte: timeRange.end,
              },
            }),
          },
        }),
        // Calculate average duration
        prisma.workflowExecution.aggregate({
          where: {
            metadata: {
              path: ['testMode'],
              equals: true,
            },
            status: 'COMPLETED',
            duration: { not: null },
            ...(organizationId && { organizationId }),
            ...(timeRange && {
              createdAt: {
                gte: timeRange.start,
                lte: timeRange.end,
              },
            }),
          },
          _avg: { duration: true },
        }),
        // Get test trends (daily counts for the last 30 days)
        Promise.all(
          Array.from({ length: 30 }, (_, i) => {
            const date = new Date();
            date.setDate(date.getDate() - i);
            const startOfDay = new Date(date);
            startOfDay.setHours(0, 0, 0, 0);
            const endOfDay = new Date(date);
            endOfDay.setHours(23, 59, 59, 999);

            return prisma.workflowExecution.count({
              where: {
                metadata: {
                  path: ['testMode'],
                  equals: true,
                },
                createdAt: {
                  gte: startOfDay,
                  lte: endOfDay,
                },
                ...(organizationId && { organizationId }),
              },
            });
          })
        ),
      ]);

      return {
        totalTests,
        successfulTests,
        failedTests,
        successRate: totalTests > 0 ? (successfulTests / totalTests) * 100 : 0,
        averageDuration: averageDuration._avg.duration || 0,
        testTrends: testTrends.reverse(), // Reverse to get chronological order
      };
    }),
});

export type WorkflowTestingRouter = typeof workflowTestingRouter;