import { PrismaClient } from "../../prisma/generated/client";
import {
  Workflow,
  WorkflowExecution,
  WorkflowStep,
  WorkflowStepExecution,
  WorkflowTrigger,
  WorkflowVariable,
  WorkflowExecutionLog,
  WorkflowStatus,
  WorkflowExecutionStatus,
  WorkflowStepExecutionStatus,
  WorkflowTriggerType,
  WorkflowPriority,
  LogLevel,
  WorkflowStepType
} from "../../prisma/generated/client";

export interface WorkflowContext {
  organizationId?: string;
  userId?: string;
  parameters?: Record<string, any>;
  metadata?: Record<string, any>;
}

export interface WorkflowExecutionResult {
  success: boolean;
  executionId?: string;
  error?: string;
  duration?: number;
  output?: any;
}

export interface StepExecutionResult {
  success: boolean;
  output?: any;
  error?: string;
  duration?: number;
  nextSteps?: string[];
}

export class WorkflowEngine {
  constructor(private prisma: PrismaClient) {}

  /**
   * Execute a workflow with given context
   */
  async executeWorkflow(
    workflowId: string,
    context: WorkflowContext,
    triggeredBy?: string
  ): Promise<WorkflowExecutionResult> {
    const startTime = Date.now();

    try {
      // Get workflow with steps and triggers
      const workflow = await this.prisma.workflow.findUnique({
        where: { id: workflowId },
        include: {
          steps: {
            where: { isActive: true },
            orderBy: { order: 'asc' }
          },
          triggers: {
            where: { isActive: true }
          },
          variables: {
            where: { isActive: true }
          }
        }
      });

      if (!workflow) {
        throw new Error(`Workflow ${workflowId} not found`);
      }

      if (workflow.status !== WorkflowStatus.ACTIVE) {
        throw new Error(`Workflow ${workflowId} is not active`);
      }

      // Check concurrency limits
      const runningExecutions = await this.prisma.workflowExecution.count({
        where: {
          workflowId,
          status: { in: [WorkflowExecutionStatus.RUNNING, WorkflowExecutionStatus.PENDING] }
        }
      });

      if (runningExecutions >= workflow.concurrencyLimit) {
        throw new Error(`Workflow concurrency limit exceeded (${workflow.concurrencyLimit})`);
      }

      // Create execution record
      const execution = await this.prisma.workflowExecution.create({
        data: {
          workflowId,
          organizationId: context.organizationId,
          executionId: this.generateExecutionId(),
          status: WorkflowExecutionStatus.PENDING,
          priority: workflow.priority,
          context: context.parameters || {},
          parameters: context.parameters || {},
          metadata: context.metadata || {},
          triggeredBy,
          triggerType: WorkflowTriggerType.MANUAL,
          createdBy: context.userId,
          startedAt: new Date()
        }
      });

      // Log execution start
      await this.logExecutionEvent(execution.id, LogLevel.INFO, 'Workflow execution started', {
        workflowId,
        workflowName: workflow.name
      });

      // Update workflow execution count
      await this.prisma.workflow.update({
        where: { id: workflowId },
        data: {
          executionCount: { increment: 1 },
          lastExecutedAt: new Date()
        }
      });

      // Execute workflow steps
      const result = await this.executeWorkflowSteps(execution.id, workflow.steps, context);

      // Update execution result
      const endTime = Date.now();
      const duration = endTime - startTime;

      await this.prisma.workflowExecution.update({
        where: { id: execution.id },
        data: {
          status: result.success ? WorkflowExecutionStatus.COMPLETED : WorkflowExecutionStatus.FAILED,
          completedAt: new Date(),
          duration,
          ...(result.output && { variables: result.output })
        }
      });

      // Update workflow success/failure count
      await this.prisma.workflow.update({
        where: { id: workflowId },
        data: {
          ...(result.success ? { successCount: { increment: 1 } } : { failureCount: { increment: 1 } })
        }
      });

      // Log execution completion
      await this.logExecutionEvent(
        execution.id,
        result.success ? LogLevel.INFO : LogLevel.ERROR,
        `Workflow execution ${result.success ? 'completed' : 'failed'}`,
        {
          duration,
          success: result.success,
          error: result.error
        }
      );

      return {
        success: result.success,
        executionId: execution.executionId,
        duration,
        output: result.output,
        error: result.error
      };

    } catch (error) {
      const endTime = Date.now();
      const duration = endTime - startTime;

      return {
        success: false,
        duration,
        error: error instanceof Error ? error.message : 'Unknown error'
      };
    }
  }

  /**
   * Execute workflow steps recursively
   */
  private async executeWorkflowSteps(
    executionId: string,
    steps: WorkflowStep[],
    context: WorkflowContext
  ): Promise<StepExecutionResult> {
    const results: StepExecutionResult[] = [];

    for (const step of steps) {
      try {
        // Execute step
        const stepResult = await this.executeStep(executionId, step, context);

        if (!stepResult.success) {
          return stepResult; // Fail fast on first error
        }

        results.push(stepResult);

        // Update context with step output
        if (stepResult.output) {
          context.parameters = { ...context.parameters, ...stepResult.output };
        }

      } catch (error) {
        return {
          success: false,
          error: error instanceof Error ? error.message : 'Step execution failed'
        };
      }
    }

    return {
      success: true,
      output: Object.assign({}, ...results.map(r => r.output || {}))
    };
  }

  /**
   * Execute a single workflow step
   */
  private async executeStep(
    executionId: string,
    step: WorkflowStep,
    context: WorkflowContext
  ): Promise<StepExecutionResult> {
    const startTime = Date.now();

    try {
      // Create step execution record
      const stepExecution = await this.prisma.workflowStepExecution.create({
        data: {
          executionId,
          stepId: step.id,
          status: WorkflowStepExecutionStatus.RUNNING,
          inputData: context.parameters,
          startedAt: new Date()
        }
      });

      // Log step start
      await this.logExecutionEvent(executionId, LogLevel.INFO, `Executing step: ${step.name}`, {
        stepId: step.id,
        stepType: step.stepType
      });

      // Execute step based on type
      let result: StepExecutionResult;

      switch (step.stepType) {
        case WorkflowStepType.ACTION:
          result = await this.executeActionStep(step, context);
          break;
        case WorkflowStepType.DECISION:
          result = await this.executeDecisionStep(step, context);
          break;
        case WorkflowStepType.PARALLEL:
          result = await this.executeParallelStep(step, context);
          break;
        case WorkflowStepType.SUB_WORKFLOW:
          result = await this.executeSubWorkflowStep(step, context);
          break;
        case WorkflowStepType.APPROVAL:
          result = await this.executeApprovalStep(step, context);
          break;
        case WorkflowStepType.NOTIFICATION:
          result = await this.executeNotificationStep(step, context);
          break;
        case WorkflowStepType.API_CALL:
          result = await this.executeApiCallStep(step, context);
          break;
        case WorkflowStepType.DATABASE_OPERATION:
          result = await this.executeDatabaseStep(step, context);
          break;
        default:
          result = await this.executeCustomStep(step, context);
      }

      // Update step execution
      const endTime = Date.now();
      const duration = endTime - startTime;

      await this.prisma.workflowStepExecution.update({
        where: { id: stepExecution.id },
        data: {
          status: result.success ? WorkflowStepExecutionStatus.COMPLETED : WorkflowStepExecutionStatus.FAILED,
          outputData: result.output,
          completedAt: new Date(),
          duration,
          ...(result.error && { errorMessage: result.error })
        }
      });

      // Log step completion
      await this.logExecutionEvent(
        executionId,
        result.success ? LogLevel.INFO : LogLevel.ERROR,
        `Step ${step.name} ${result.success ? 'completed' : 'failed'}`,
        {
          stepId: step.id,
          duration,
          success: result.success,
          error: result.error
        }
      );

      return result;

    } catch (error) {
      const endTime = Date.now();
      const duration = endTime - startTime;

      return {
        success: false,
        error: error instanceof Error ? error.message : 'Step execution failed',
        duration
      };
    }
  }

  /**
   * Execute different types of steps
   */
  private async executeActionStep(step: WorkflowStep, context: WorkflowContext): Promise<StepExecutionResult> {
    // Implementation for action steps
    // This would execute custom business logic
    return { success: true, output: { actionResult: 'completed' } };
  }

  private async executeDecisionStep(step: WorkflowStep, context: WorkflowContext): Promise<StepExecutionResult> {
    // Implementation for decision steps
    // This would evaluate conditions and determine next steps
    return { success: true, output: { decision: 'approved' }, nextSteps: ['next-step-id'] };
  }

  private async executeParallelStep(step: WorkflowStep, context: WorkflowContext): Promise<StepExecutionResult> {
    // Implementation for parallel steps
    // This would execute multiple steps concurrently
    return { success: true, output: { parallelResults: [] } };
  }

  private async executeSubWorkflowStep(step: WorkflowStep, context: WorkflowContext): Promise<StepExecutionResult> {
    // Implementation for sub-workflow steps
    // This would execute another workflow as a step
    return { success: true, output: { subWorkflowResult: {} } };
  }

  private async executeApprovalStep(step: WorkflowStep, context: WorkflowContext): Promise<StepExecutionResult> {
    // Implementation for approval steps
    // This would create approval requests
    return { success: true, output: { approvalStatus: 'pending' } };
  }

  private async executeNotificationStep(step: WorkflowStep, context: WorkflowContext): Promise<StepExecutionResult> {
    // Implementation for notification steps
    // This would send notifications
    return { success: true, output: { notificationSent: true } };
  }

  private async executeApiCallStep(step: WorkflowStep, context: WorkflowContext): Promise<StepExecutionResult> {
    // Implementation for API call steps
    // This would make HTTP requests to external APIs
    return { success: true, output: { apiResponse: {} } };
  }

  private async executeDatabaseStep(step: WorkflowStep, context: WorkflowContext): Promise<StepExecutionResult> {
    // Implementation for database operation steps
    // This would perform database operations
    return { success: true, output: { databaseResult: {} } };
  }

  private async executeCustomStep(step: WorkflowStep, context: WorkflowContext): Promise<StepExecutionResult> {
    // Implementation for custom steps
    // This would execute custom step logic
    return { success: true, output: { customResult: {} } };
  }

  /**
   * Log workflow execution events
   */
  private async logExecutionEvent(
    executionId: string,
    level: LogLevel,
    message: string,
    details?: any
  ): Promise<void> {
    await this.prisma.workflowExecutionLog.create({
      data: {
        executionId,
        level,
        message,
        details,
        timestamp: new Date()
      }
    });
  }

  /**
   * Generate unique execution ID
   */
  private generateExecutionId(): string {
    return `wf_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
  }

  /**
   * Get workflow execution status
   */
  async getExecutionStatus(executionId: string): Promise<WorkflowExecution | null> {
    return this.prisma.workflowExecution.findUnique({
      where: { executionId },
      include: {
        workflow: true,
        stepExecutions: {
          include: {
            step: true
          }
        },
        logs: {
          orderBy: { timestamp: 'asc' }
        }
      }
    });
  }

  /**
   * Cancel workflow execution
   */
  async cancelExecution(executionId: string, reason?: string): Promise<boolean> {
    const execution = await this.prisma.workflowExecution.findUnique({
      where: { executionId }
    });

    if (!execution) {
      return false;
    }

    if (![WorkflowExecutionStatus.PENDING, WorkflowExecutionStatus.RUNNING].includes(execution.status)) {
      return false;
    }

    await this.prisma.workflowExecution.update({
      where: { executionId },
      data: {
        status: WorkflowExecutionStatus.CANCELLED,
        completedAt: new Date(),
        errorMessage: reason || 'Execution cancelled by user'
      }
    });

    await this.logExecutionEvent(executionId, LogLevel.WARN, 'Workflow execution cancelled', { reason });

    return true;
  }

  /**
   * Retry failed workflow execution
   */
  async retryExecution(executionId: string): Promise<WorkflowExecutionResult> {
    const execution = await this.prisma.workflowExecution.findUnique({
      where: { executionId },
      include: {
        workflow: {
          include: {
            steps: {
              where: { isActive: true },
              orderBy: { order: 'asc' }
            }
          }
        }
      }
    });

    if (!execution) {
      return { success: false, error: 'Execution not found' };
    }

    if (execution.status !== WorkflowExecutionStatus.FAILED) {
      return { success: false, error: 'Can only retry failed executions' };
    }

    if (execution.retryCount >= execution.maxRetries) {
      return { success: false, error: 'Maximum retry attempts exceeded' };
    }

    // Update retry count
    await this.prisma.workflowExecution.update({
      where: { executionId },
      data: {
        retryCount: { increment: 1 },
        status: WorkflowExecutionStatus.RETRYING
      }
    });

    // Retry execution
    return this.executeWorkflow(execution.workflowId, {
      organizationId: execution.organizationId || undefined,
      userId: execution.createdBy || undefined,
      parameters: execution.parameters as Record<string, any>,
      metadata: execution.metadata as Record<string, any>
    }, execution.triggeredBy || undefined);
  }
}